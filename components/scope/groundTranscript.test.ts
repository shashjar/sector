import { afterEach, expect, it, vi } from "vitest";

import { groundTranscript } from "./groundTranscript";

const raw = "Seven bravo, hold short.";
const candidates = {
  airport: "KSFO", facility: "KSFO Ground", callsigns: [], runways: [], frequencies: [],
};

afterEach(() => {
  vi.unstubAllGlobals();
});

it.each([
  ["a network failure", () => Promise.reject(new TypeError("offline"))],
  ["an HTTP error", () => Response.json({ error: "internal details" }, { status: 502 })],
  ["unreadable JSON", () => new Response("<html>")],
  ["an unexpected payload", () => Response.json({ transmissions: "invalid" })],
  ["a malformed transmission", () => Response.json({ transmissions: [{ speaker: "aircraft" }] })],
] as const)("keeps a successful transcription after %s", async (_, respond) => {
  vi.stubGlobal("fetch", respond);
  expect(await groundTranscript(raw, candidates, "ksfo_gnd")).toEqual({
    status: "done", raw, error: "Traffic matching unavailable",
  });
});

it.each([
  [429, null, "rate limit reached"],
  [504, null, "timed out"],
  [503, "access_denied", "access denied"],
  [503, "unconfigured", "needs setup"],
  [503, "unexpected", "unavailable"],
] as const)("retains the transcript and explains %i %s", async (status, code, message) => {
  vi.stubGlobal("fetch", () => Response.json({ code, error: "private" }, { status }));
  expect(await groundTranscript(raw, candidates, "ksfo_gnd")).toEqual({
    status: "done", raw, error: `Traffic matching ${message}`,
  });
});

it("preserves raw text even when no transmissions are identified", async () => {
  vi.stubGlobal("fetch", () => Response.json({ transmissions: [] }));
  expect(await groundTranscript(raw, candidates, "ksfo_gnd")).toEqual({ status: "done", raw, grounded: [] });
});

it("does not apply runway context from a different airport", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  expect(await groundTranscript(raw, candidates, "ksql_twr")).toEqual({ status: "done", raw });
  expect(fetch).not.toHaveBeenCalled();
});

it("links only unique, verified turns to their captured address, ignoring IDs from the response", async () => {
  const candidate = {
    aircraftId: "abc123", callsign: "UAL123", type: null, spoken: [], altitudeFt: 1000, onGround: false,
  };
  const turn = {
    speaker: "controller", original: raw, corrected: raw, confidence: 0.9, instructions: [],
    callsign: candidate.callsign, match: "matched", runwayUnverified: false, aircraftId: "wrong",
  };
  vi.stubGlobal("fetch", () => Response.json({ transmissions: [
    turn,
    { ...turn, callsign: "n777bb" },
    { ...turn, match: "low_confidence" },
    { ...turn, match: "ambiguous" },
    { ...turn, callsign: "DUP" },
    { ...turn, callsign: "MISSING" },
  ] }));
  const result = await groundTranscript(raw, {
    ...candidates, callsigns: [
      candidate,
      { ...candidate, callsign: "N777BB" },
      { ...candidate, callsign: "DUP" },
      { ...candidate, callsign: "DUP", aircraftId: "abc456" },
    ],
  }, "ksfo_gnd");
  expect(result.grounded?.map((turn) => turn.aircraftId)).toEqual([
    "abc123", "abc123", undefined, undefined, undefined, undefined,
  ]);
});
