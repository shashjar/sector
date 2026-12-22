import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import { verifyTransmissions } from "@/app/api/ground/verify";
import { TransmissionCard } from "@/components/shell/TransmissionCard";
import type { CallsignCandidate, CandidateSet } from "@/lib/candidates";
import { GroundingResponse } from "@/lib/grounding";
import { withRecentCallsigns } from "./recentCallsigns";
import type { Transmission } from "./useSegmenter";
import type { TranscriptEntry, TranscriptTurn } from "./useTranscripts";

const target: CallsignCandidate = {
  aircraftId: "abc123", callsign: "N5432L", type: "C172", spoken: [], altitudeFt: 500, onGround: false,
};
const other = { ...target, aircraftId: "def456", callsign: "N8732L" };
const candidates: CandidateSet = {
  callsigns: [target], airport: "KSQL", facility: "KSQL Tower", runways: [], frequencies: [],
};

function clip(id: string, receivedAt: number, overrides?: Partial<Transmission>): Transmission {
  return {
    id, receivedAt, mount: "ksql_twr", durationSec: 3, reason: "silence", audioUrl: "blob:clip",
    replayOnly: false, captureRevision: 1, candidates, ...overrides,
  };
}

// Use the real server verifier and serialized response schema. The client
// links only verified callsigns to their captured aircraft address.
function turn(phrase: string, proposed: CallsignCandidate | null, original = phrase + ", hold."): TranscriptTurn {
  const result = verifyTransmissions(original, [{
    speaker: "controller", original, callsignAsHeard: phrase, callsign: proposed?.callsign ?? null,
    confidence: 0.9, instructions: [],
  }], { ...candidates, callsigns: [proposed ?? target] });
  const [verified] = GroundingResponse.parse({ transmissions: result }).transmissions;
  return verified.match === "matched" ? { ...verified, aircraftId: proposed?.aircraftId } : verified;
}

function done(...grounded: TranscriptTurn[]): TranscriptEntry {
  return { status: "done", raw: grounded.map((t) => t.original).join(" "), grounded };
}

const full = turn("Cessna five four three two Lima", target);
const short = turn("Tree two Lima", null);
const first = clip("a", 1000);
const next = clip("b", 13000);

it("a flagged exchange contributes neither verified links nor a suggested reply", () => {
  const original: TranscriptEntry = { ...done(full), flag: "Incorrect callsign" };
  const entries = new Map([[first.id, original], [next.id, done(short)]]);
  const reviewed = withRecentCallsigns([first, next], entries);
  expect(reviewed.get(first.id)).toEqual({ status: "done", raw: original.raw, flag: original.flag });
  expect(reviewed.get(next.id)?.grounded?.[0].suggestion).toBeUndefined();
  expect(original.grounded?.[0].callsign).toBe(target.callsign);
});

function result(previous = full, current = short, a = first, b = next) {
  const entries = new Map([[b.id, done(current)], [a.id, done(previous)]]);
  return withRecentCallsigns([a, b], entries).get(b.id)!.grounded![0];
}

it("uses capture order even when the short call finished first and preserves the original", () => {
  const current = result();
  expect(current).toMatchObject({
    match: "unmatched", callsign: null, confidence: 0, corrected: null, original: short.original,
    suggestion: { callsign: target.callsign, elapsedSec: 12, sameClip: false },
  });
  expect(current.aircraftId).toBeUndefined();
  expect(short.suggestion).toBeUndefined();
  const html = renderToStaticMarkup(createElement(TransmissionCard, {
    transmission: next, transcript: done(current), playing: false, onToggle: vi.fn(), onSelectAircraft: vi.fn(),
  }));
  expect(html).toContain("Suggested · N5432L?");
  expect(html).toContain("Original");
  expect(html).toContain(short.original);
  expect(html).toContain("12s earlier on this feed");
  expect(html).not.toContain("Show N5432L on the map");
});

it("allows an earlier full turn from this clip but never looks ahead", () => {
  const entries = new Map([[first.id, done(short, full, short)]]);
  const turns = withRecentCallsigns([first], entries).get(first.id)!.grounded!;
  expect(turns[0].suggestion).toBeUndefined();
  expect(turns[2].suggestion).toMatchObject({ sameClip: true, callsign: "N5432L" });
});

it.each(["32L", "Cessna thirty-two Lima", "Skyhawk 32 Lima"])(
  "recognizes %s against the registration, even with a distinct flight ID", (phrase) => {
    const b = { ...next, candidates: {
      ...candidates, callsigns: [{ ...target, callsign: "UAL123" }, target],
    } };
    expect(result(full, turn(phrase, null), first, b).suggestion?.callsign).toBe(target.callsign);
  },
);

it.each([
  { mount: "ksfo_twr" }, { captureRevision: 2 }, { captureRevision: undefined },
  { replayOnly: true }, { receivedAt: 999 }, { receivedAt: 91001 },
  { candidates: null }, { candidates: { ...candidates, airport: "KSFO" } },
  { candidates: { ...candidates, callsigns: [] } },
  { candidates: { ...candidates, callsigns: [target, other] } },
  { candidates: { ...candidates, callsigns: [{ ...target, aircraftId: "def456" }] } },
  { candidates: { ...candidates, callsigns: [{ ...target, callsign: "N9632L" }] } },
  { candidates: { ...candidates, runways: [{ designator: "32L", headingTrue: 310, spoken: [] }] } },
])("withholds suggestions across stale, conflicting or changed snapshots (#%#)", (fields) => {
  expect(result(full, short, first, { ...next, ...fields }).suggestion).toBeUndefined();
});

it("requires a verified high-confidence full registration, independent of the model correction", () => {
  const invalid = [
    { ...full, confidence: 0.89 }, { ...full, callsignQuote: undefined },
    { ...full, aircraftId: undefined }, turn("Three two Lima", target),
    { ...full, match: "low_confidence" as const },
  ];
  for (const prior of invalid) expect(result(prior).suggestion).toBeUndefined();
});

it("declines partial quotes, unsupported types, distinct IDs and other match decisions", () => {
  const invalid = [
    turn("32L", null, "Piper 32L, hold."), turn("32L", null, "Runway 32L, hold."),
    turn("32L", null, "Five four 32L, hold."), turn("Piper 32L", null),
    turn("N32L", null), turn("November three two Lima", null),
    turn("32L", target), turn("N5432L", null),
    { ...short, match: "rejected" as const }, { ...short, match: "ambiguous" as const },
    { ...short, match: "low_confidence" as const },
  ];
  for (const item of invalid) expect(result(full, item).suggestion).toBeUndefined();
});

it("never turns a bare heading or other numeric token into an aircraft", () => {
  const numeric = { ...target, callsign: "N12270" };
  const snapshot = { candidates: { ...candidates, callsigns: [numeric] } };
  const a = clip("a", 1, snapshot);
  const b = clip("b", 2, snapshot);
  const prior = turn("N12270", numeric);
  expect(result(prior, turn("270", null), a, b).suggestion).toBeUndefined();
  expect(result(prior, turn("Cessna 270", null), a, b).suggestion?.callsign).toBe("N12270");
});

it("never uses a suggestion to extend the 90-second window or survive source eviction", () => {
  const b = clip("b", 91000);
  const c = clip("c", 91001);
  const entries = new Map([["a", done(full)], ["b", done(short)], ["c", done(short)]]);
  const initial = withRecentCallsigns([first, b, c], entries);
  expect(initial.get("b")!.grounded![0].suggestion?.elapsedSec).toBe(90);
  expect(initial.get("c")!.grounded![0].suggestion).toBeUndefined();
  expect(withRecentCallsigns([b, c], entries).get("b")!.grounded![0].suggestion).toBeUndefined();
});

it("retains conflicting prior calls as a reason for uncertainty after a contact expires", () => {
  const conflicting = clip("other", 2000, { candidates: { ...candidates, callsigns: [other] } });
  const entries = new Map([
    ["a", done(full)], ["other", done(turn("N8732L", other))], ["b", done(short)],
  ]);
  expect(withRecentCallsigns([first, conflicting, next], entries).get("b")!.grounded![0].suggestion).toBeUndefined();
});
