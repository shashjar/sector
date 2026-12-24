import { expect, it } from "vitest";

import type { Transmission } from "@/components/scope/useSegmenter";
import type { TranscriptEntry, TranscriptTurn } from "@/components/scope/useTranscripts";
import { readbackPairs, turnDifference } from "./readbacks";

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

function turns(order: string, response: string, quote = "N264SP", headingDeg = 80) {
  const heading = { ...hold, type: "heading", runway: null, headingDeg } as const;
  const controller = {
    ...call, callsign: "N264SP", callsignQuote: "N264SP", instructions: [heading],
    original: order, corrected: "Turn right heading 080.",
  };
  const pilot = {
    ...reply, callsign: "N264SP", callsignQuote: quote, original: response,
    instructions: [{ ...heading, type: "readback" as const }],
  };
  return readbackPairs(clips, entries(controller, pilot));
}

it("marks just the opposite turn words without changing the original pair or using corrected text", () => {
  const a = "N264SP, turn left heading 080";
  const b = "Right heading zero eight zero, November two six four Sierra Papa.";
  const pair = turns(a, b, "November two six four Sierra Papa");
  const exchange = pair.get("a")!;
  expect(turnDifference(exchange)).toEqual({
    instruction: { start: a.indexOf("left"), word: "left" },
    reply: { start: 0, word: "Right" },
  });
  expect(pair.get("b")).toBe(exchange);
  expect(exchange.instruction).toMatchObject({ clip: first, turn: { original: a } });
  expect(exchange.reply).toMatchObject({ clip: last, turn: { original: b } });
});

it("also accepts the reverse contrast with a full radio-digit heading", () => {
  const a = "N264SP Turn RIGHT to heading tree fife niner.";
  const b = "N264SP, Turning left heading 359.";
  expect(turnDifference(turns(a, b, "N264SP", 359).get("a")!)).toEqual({
    instruction: { start: a.indexOf("RIGHT"), word: "RIGHT" },
    reply: { start: b.indexOf("left"), word: "left" },
  });
});

it.each([
  "Left heading 080", "Heading 080", "Right 080", "R heading 080", "Right heading 80",
  "Right heading 008", "Right heading 080 and heading 090", "Right heading 080 5",
  "Right heading 080, I mean left", "Left or right heading 080", "Right heading 080 or 090",
  "Right heading 080 [static]", "Right turn, report heading 080", "Right traffic heading 080",
  "Runway two eight right heading 080", "Right heading 080 N246SP", "Right heading zero eight oh",
])("leaves a likely pair available without a cue for %s", phrase => {
  const pairs = turns("N264SP, turn left heading 080.", phrase + ", N264SP.");
  expect(pairs.size).toBe(2);
  expect(turnDifference(pairs.get("a")!)).toBeUndefined();
});

it("withholds on an uncertain instruction or abbreviated ID and cannot revive a rejected pair", () => {
  const a = "N264SP, turn left heading 080";
  const b = "Right heading 080, N264SP";
  expect(turnDifference(turns(a + " …", b).get("a")!)).toBeUndefined();
  expect(turnDifference(turns(a, "Right heading 080, four Sierra Papa", "four Sierra Papa").get("a")!)).toBeUndefined();
  expect(turns(a, "Right heading 080, correction, left, N264SP").size).toBe(0);
  expect(turns(a, b + "?").size).toBe(0);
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
