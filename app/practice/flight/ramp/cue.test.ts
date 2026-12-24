import { expect, it } from "vitest";
import type { Caption } from "@/lib/practice/flight/airtime";
import { interruptedSince } from "./cue";
import { speed } from "./motion";

const cue = { revision: "G1", tick: 411, words: "Earlier instruction" } as const;
const clipped: Caption = {
  channelKHz: 121700, tick: 2954, text: "Skyhawk 734KT, amended … Runway 18.",
  notice: "Transmission interrupted",
};

it("keeps the incomplete Ground receipt through unrelated calls and resets at a new full route", () => {
  const calls: Caption[] = [clipped, {
    channelKHz: 121700, tick: 3094, text: "Skyhawk 743KT, stand by.", notice: null,
  }];
  expect(interruptedSince({ captions: calls, cue })).toBe(clipped);
  expect(interruptedSince({ captions: calls, cue: { ...cue, tick: 3210 } })).toBeUndefined();
  expect(interruptedSince({ captions: calls, cue: null })).toBeUndefined();
  const blocked = { ...clipped, tick: 3264, text: "", notice: "Transmission blocked" } as const;
  expect(interruptedSince({ captions: [...calls, blocked], cue })).toBe(blocked);
});

it("draws no inference about a missed change, a prior fragment or the other receiver", () => {
  expect(interruptedSince({ cue, captions: [] })).toBeUndefined();
  expect(interruptedSince({ cue, captions: [
    { ...clipped, tick: 388 }, { ...clipped, channelKHz: 124600 },
  ] })).toBeUndefined();
});

it("distinguishes a last trace of motion from a stop at the scale shown in review", () => {
  expect(speed(0)).toBe("0.00");
  expect(speed(0.0002)).toBe("<0.01");
  expect(speed(0.04, 1)).toBe("<0.1");
  expect(speed(0, 1)).toBe("0.0");
  expect(speed(4)).toBe("4.00");
});
