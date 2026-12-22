import { generateObject } from "ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { normalizeResponse } from "@/lib/adsb";
import { buildCandidateSet } from "@/lib/candidates";
import { findFeed } from "@/lib/feeds";
import { spokenForms } from "@/lib/phonetics";
import { POST } from "./route";

vi.mock("ai", () => ({ generateObject: vi.fn() }));

beforeEach(() => {
  vi.stubEnv("AI_GATEWAY_API_KEY", "test");
  vi.mocked(generateObject).mockResolvedValue({
    object: { transmissions: [] },
  } as unknown as Awaited<ReturnType<typeof generateObject>>);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

const MAX_BYTES = 128 * 1024;
const aircraft = {
  aircraftId: "~abcd12", callsign: "N5432L", type: "C172",
  altitudeFt: 650, onGround: false, spoken: ["stale alias"],
};
const runway = { designator: "30", headingTrue: 320.25, spoken: ["stale runway"] };
const frequency = { role: "Ground", mhz: 121.6 };
const candidates = {
  airport: "KSQL", facility: "KSQL Tower", callsigns: [aircraft],
  runways: [runway], frequencies: [frequency],
};
const valid = { transcript: "  Five four three two lima.  ", candidates };
const url = "http://localhost/api/ground";

function send(body: unknown) {
  return POST(new Request(url, { method: "POST", body: JSON.stringify(body) }));
}

function upload(chunks: Uint8Array[], length?: string) {
  const cancel = vi.fn();
  const pull = vi.fn((controller: ReadableStreamDefaultController<Uint8Array>) => {
    const chunk = chunks.shift();
    if (chunk) controller.enqueue(chunk);
    else controller.close();
  });
  const request = new Request(url, {
    method: "POST",
    body: new ReadableStream({ pull, cancel }, { highWaterMark: 0 }),
    duplex: "half",
    headers: length ? { "Content-Length": length } : {},
  } as RequestInit);
  return { request, cancel, pull };
}

describe("grounding body limit", () => {
  it("accepts the byte limit and decodes UTF-8 across chunk boundaries", async () => {
    const json = JSON.stringify({ ...valid, transcript: "Heading 270°" });
    const body = new TextEncoder().encode(json.padEnd(MAX_BYTES - 1));
    expect(body.length).toBe(MAX_BYTES);
    const split = body.indexOf(0xc2) + 1;
    const { request } = upload([body.slice(0, split), body.slice(split)]);
    expect((await POST(request)).status).toBe(200);
    expect(vi.mocked(generateObject).mock.calls[0][0].prompt).toContain("Heading 270°");
    expect(request.body?.locked).toBe(false);
  });

  it.each([undefined, "1"])("cancels overflow with Content-Length %s before parsing", async (length) => {
    const { request, cancel, pull } = upload([
      new Uint8Array(MAX_BYTES), new Uint8Array([1]), new Uint8Array([2]),
    ], length);
    expect((await POST(request)).status).toBe(413);
    expect(pull).toHaveBeenCalledTimes(2);
    expect(cancel).toHaveBeenCalledOnce();
    expect(request.body?.locked).toBe(false);
    expect(generateObject).not.toHaveBeenCalled();
  });

  it("rejects declared overflow before the first read", async () => {
    const { request, cancel, pull } = upload([], String(MAX_BYTES + 1));
    expect((await POST(request)).status).toBe(413);
    expect(pull).not.toHaveBeenCalled();
    expect(cancel).toHaveBeenCalledOnce();
    expect(generateObject).not.toHaveBeenCalled();
  });

  it.each([
    { error: new Error("internal read failure"), status: 400 },
    { error: new DOMException("aborted", "AbortError"), status: 499 },
  ])("returns $status for a failed read", async ({ error, status }) => {
    const { request, pull } = upload([]);
    pull.mockImplementation(() => { throw error; });
    const response = await POST(request);
    expect(response.status).toBe(status);
    expect(await response.text()).not.toContain(error.message);
    expect(request.body?.locked).toBe(false);
    expect(generateObject).not.toHaveBeenCalled();
  });

  it.each([undefined, "", "{", new Uint8Array([0xff])])("rejects missing or malformed JSON", async (body) => {
    expect((await POST(new Request(url, { method: "POST", body }))).status).toBe(400);
    expect(generateObject).not.toHaveBeenCalled();
  });
});

describe("grounding request validation", () => {
  it.each([
    ["P28A", "ambiguous"], ["C172", "matched"],
  ])("checks a spoken model and grouped suffix against a second %s", async (type, match) => {
    const original = "Archer thirty-two Lima, hold short.";
    const proposal = {
      original, speaker: "controller", confidence: 1, callsign: "N5432L",
      callsignAsHeard: "Archer thirty-two Lima", instructions: [],
    };
    vi.mocked(generateObject).mockResolvedValueOnce({
      object: { transmissions: [proposal] },
    } as Awaited<ReturnType<typeof generateObject>>);
    const callsigns = [
      { ...aircraft, type: "P28A", spoken: spokenForms("N5432L", "P28A") },
      { ...aircraft, aircraftId: "abc123", type, callsign: "N8732L", spoken: spokenForms("N8732L", type) },
    ];
    const response = await send({ transcript: original, candidates: { ...candidates, callsigns } });
    expect(response.status).toBe(200);
    const [result] = (await response.json()).transmissions;
    expect(result).toMatchObject({ match, callsign: match === "matched" ? "N5432L" : null });
    if (match === "ambiguous") expect(result.corrected).toBeNull();
  });

  it("accepts a live-style snapshot with a dot-prefixed flight ID and registration", async () => {
    const feed = findFeed("ksfo_twr")!;
    const snapshot = buildCandidateSet({ mount: feed.mount, receivedAt: 1000 }, feed, {
      ident: feed.airport, position: [-122.37, 37.62], runways: [], frequencies: [],
    }, {
      fetchedAt: 1000,
      aircraft: normalizeResponse({ ac: [
        { hex: "abc123", flight: ".N123AB ", r: "N123AB", t: "A321", lat: 37.62, lon: -122.37, alt_baro: "ground" },
        { hex: "~abcd12", lat: 37.62, lon: -122.37 },
      ] }),
    });
    expect(snapshot?.callsigns.map((item) => item.callsign)).toEqual([".N123AB", "N123AB", "~abcd12"]);
    expect((await send({ ...valid, candidates: snapshot })).status).toBe(200);
    const prompt = vi.mocked(generateObject).mock.calls[0][0].prompt;
    expect(prompt).toContain("Aircraft 1: .N123AB");
    expect(prompt).toContain("Aircraft 1: N123AB");
  });

  it("trims the transcript and rebuilds pronunciations from the identifiers", async () => {
    expect((await send(valid)).status).toBe(200);
    const prompt = vi.mocked(generateObject).mock.calls[0][0].prompt;
    expect(prompt).toContain('\nFive four three two lima.\n');
    expect(prompt).toContain("cessna three two lima");
    expect(prompt).toContain("three zero");
    expect(prompt).not.toContain("stale");
  });

  it("accepts nullable metadata and absent traffic", async () => {
    const empty = { airport: null, facility: null, callsigns: [], runways: [], frequencies: [] };
    expect((await send({ ...valid, candidates: empty })).status).toBe(200);
    expect((await send({
      ...valid, candidates: { ...empty, callsigns: [{ ...aircraft, altitudeFt: null, type: null, onGround: true }] },
    })).status).toBe(200);
  });

  it.each([
    null, [], {}, { ...valid, transcript: 123 }, { ...valid, transcript: " " },
    { ...valid, transcript: "x".repeat(4097) }, { ...valid, candidates: null },
    { ...valid, instructions: [] },
  ])("rejects malformed top-level data (#%#)", async (body) => {
    expect((await send(body)).status).toBe(400);
    expect(generateObject).not.toHaveBeenCalled();
  });

  it.each([
    { airport: "KSQL\nExtra" }, { facility: 1 }, { facility: "Tower\nInjected" }, { extra: true },
    { runways: undefined }, { frequencies: {} }, { callsigns: null },
    { callsigns: [null] }, { callsigns: Array(513).fill({}) },
    { callsigns: [{ ...aircraft, aircraftId: "invalid" }] },
    { callsigns: [{ ...aircraft, callsign: "" }] },
    { callsigns: [{ ...aircraft, type: 1 }] },
    { callsigns: [{ ...aircraft, onGround: "true" }] },
    { callsigns: [{ ...aircraft, altitudeFt: "ground" }] },
    { callsigns: [{ ...aircraft, spoken: ["ok", {}] }] },
    { callsigns: [{ ...aircraft, spoken: Array(21).fill("zero") }] },
    { callsigns: [{ ...aircraft, extra: true }] },
    { runways: [{ ...runway, headingTrue: -1 }] },
    { runways: [{ ...runway, designator: 30 }] },
    { runways: [{ ...runway, spoken: null }] },
    { frequencies: [{ ...frequency, role: [] }] },
    { frequencies: [{ ...frequency, mhz: "121.6" }] },
    { frequencies: [{ ...frequency, mhz: 234 }] },
  ])("rejects invalid candidate data before matching (#%#)", async (fields) => {
    const response = await send({ ...valid, candidates: { ...candidates, ...fields } });
    expect(response.status).toBe(400);
    expect(generateObject).not.toHaveBeenCalled();
  });
});
