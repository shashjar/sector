import { expect, it } from "vitest";

import type { Transmission } from "@/components/scope/useSegmenter";
import type { TranscriptEntry, TranscriptTurn } from "@/components/scope/useTranscripts";
import { readbackPairs } from "./readbacks";

const first: Transmission = {
  id: "a", receivedAt: 1000, durationSec: 2, audioUrl: "blob:a", mount: "ksql_twr",
  captureRevision: 4, replayOnly: false, candidates: null, reason: "silence",
};
const last = { ...first, id: "b", receivedAt: 4000, audioUrl: "blob:b" };
const hold = {
  type: "hold_short", runway: "30", headingDeg: null, altitudeFt: null, speedKt: null,
  squawk: null, frequencyMhz: null,
} as const;
const call: TranscriptTurn = {
  speaker: "controller", original: "November one two Papa, hold short runway 30.",
  match: "matched", callsign: "N12P", aircraftId: "a13abc", confidence: 0.98,
  corrected: null, runwayUnverified: false, callsignQuote: "November one two Papa", instructions: [hold],
};
const reply: TranscriptTurn = {
  ...call, speaker: "aircraft", original: "Holding short runway 30, November one two Papa.",
  instructions: [{ ...hold, type: "readback" }],
};
const entry = (turn: TranscriptTurn): TranscriptEntry => ({ status: "done", raw: turn.original, grounded: [turn] });
const entries = (a = call, b = reply) => new Map([["b", entry(b)], ["a", entry(a)]]);
const clips = [first, last];

it("pairs both recordings in capture order, independently of completion order", () => {
  const pairs = readbackPairs(clips, entries());
  expect(pairs.get("a")).toEqual({ instruction: { clip: first, turn: call }, reply: { clip: last, turn: reply } });
  expect(pairs.get("a")).toBe(pairs.get("b"));
});

it("recognizes a repeated verified heading and rejects contradictions", () => {
  const heading = { ...hold, runway: null, type: "heading", headingDeg: 230 } as const;
  const order = { ...call, instructions: [heading], original: "November one two Papa, fly heading 230" };
  const response = { ...reply, instructions: [heading], original: "Heading 230, November one two Papa" };
  expect(readbackPairs(clips, entries(order, response)).size).toBe(2);
  for (const headingDeg of [null, 320]) {
    expect(readbackPairs(clips, entries(order, { ...response, instructions: [{ ...heading, headingDeg }] })).size).toBe(0);
  }
});

it.each<Partial<TranscriptTurn>>([
  { match: "ambiguous" }, { match: "low_confidence" }, { confidence: 0.89 }, { aircraftId: undefined },
  { callsign: "N13P" }, { aircraftId: "def456" }, { callsignQuote: undefined }, { speaker: "controller" },
  { original: "Unable, holding short runway 30" }, { original: "Runway 30, cleared for takeoff" },
  { original: "Hold short runway 30?" }, { instructions: [{ ...hold, runway: "12" }] },
  { instructions: [{ ...hold, type: "taxi" }] }, { instructions: [] }, { instructions: [hold, hold] },
  { runwayUnverified: true }, { instructionUnverified: true },
])("omits uncertain, mixed or inconsistent turns %o", change => {
  expect(readbackPairs(clips, entries(call, { ...reply, ...change })).size).toBe(0);
});

it.each<Partial<Transmission>>([
  { mount: "other" }, { captureRevision: null }, { captureRevision: 5 }, { receivedAt: 11001 },
  { receivedAt: 1001 }, { reason: "max-length" }, { noisePaused: true },
])("breaks the exchange across capture boundaries %o", change => {
  expect(readbackPairs([first, { ...last, ...change }], entries()).size).toBe(0);
});

it("never joins across hidden clips, flags, multi-turn clips, missing text or eviction", () => {
  expect(readbackPairs([first, { ...first, id: "hidden" }, last], entries()).size).toBe(0);
  expect(readbackPairs([last], entries()).size).toBe(0);
  for (const change of [{ flag: "Transcript error" }, { grounded: [reply, reply] }, { raw: "" }] as const) {
    const list = entries();
    Object.assign(list.get("b")!, change);
    expect(readbackPairs(clips, list).size).toBe(0);
  }
});
