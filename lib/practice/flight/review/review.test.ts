import { expect, it } from "vitest";
import { firstCall, forkExample } from "./examples";
import { contactReview } from "./contact";
import { compare, detach, moment, stampTime } from ".";

it("records the parked omission and later correction at the actual Ground clock", () => {
  const trace = contactReview(firstCall())!;
  expect(trace.times).toEqual([1, 20, 21, 40, 41, 60, 61]);
  expect(stampTime(trace.focus)).toBe("0:02.05");
  expect(moment(trace, 4)?.cues[0].text).toBe("Runway 27 via Alpha, cross 18 on Alpha, Bravo, Skyhawk 734KT.");
  expect(compare(trace, 4, " ")).toBeNull();
  expect(compare(trace, 4, "Unsure.")).toMatchObject({
    instruction: { tick: 40, ordinal: 1, revision: "G1" },
  });
  expect(compare(trace, 4, "Unsure.")?.then[0].text).toMatch(/missing/);
  expect(compare(trace, 4, "Unsure.")?.later[0]).toMatchObject({
    prompt: { tick: 60, text: "Skyhawk 734KT, read back hold short instruction." },
    original: { tick: 61, text: "Hold short of Runway 27, Skyhawk 734KT." },
    item: { text: expect.stringContaining("matches") },
  });
  expect(compare(trace, 2, "Unsure.")?.instruction).toBeUndefined();
  expect(JSON.stringify(moment(trace, 2))).not.toMatch(/Alpha|Bravo|hold short/i);
});

it("distinguishes an unfinished reply from a rejected attempt and keeps an omitted issue unknown", () => {
  const stopped = firstCall(true);
  const trace = contactReview(stopped)!;
  expect(trace.times).toEqual([1, 20, 21, 40, 41]);
  expect(moment(trace, 4)?.cues.map(c => c.kind)).toEqual(["words", "gap"]);
  expect(compare(trace, 4, "I need more time.")?.later).toEqual([]);
  expect(JSON.stringify(trace)).not.toContain("read back hold short instruction");
  const truncated = contactReview({ ...stopped, history: stopped.history.slice(-1), truncated: stopped.history.length - 1 })!;
  expect(truncated.omitted).toBeGreaterThan(0);
  expect(compare(truncated, 4, "?")?.instruction).toBeUndefined();
  expect(moment(truncated, 3)?.cues[0].kind).toBe("report");
});

it("does not replay, change a seat, retain a model reference or accept mixed journals", () => {
  const stopped = firstCall();
  const before = structuredClone(stopped);
  const trace = contactReview(stopped)!;
  for (const i of [5, 0, 3, 6, 3, 3, 0]) {
    moment(trace, i);
    compare(trace, i, "I was thinking ahead.");
  }
  expect(stopped).toEqual(before);
  expect(Object.isFrozen(stopped.seat)).toBe(false);
  expect(Object.isFrozen(trace.cues[0])).toBe(true);
  expect(trace).not.toHaveProperty("seat");
  expect(trace).not.toHaveProperty("ledger");
  expect(moment(trace, -1)).toBeNull();
  expect(compare(trace, trace.times.length, "?")).toBeNull();
  const history = stopped.history;
  expect(contactReview({ ...stopped, history: [...history].reverse() })).toBeNull();
  expect(contactReview({ ...stopped, history: [history[0], ...history] })).toBeNull();
  expect(contactReview({ ...stopped, history: [{ ...history[0], run: "elsewhere" }, ...history.slice(1)] })).toBeNull();
});

it("keeps a matched readback independent of choosing straight ahead", () => {
  const trace = forkExample(false)!;
  expect(trace.times).toEqual([3600, 3728, 3729, 4225, 4672]);
  expect(compare(trace, 0, "?")?.instruction?.revision).toBe("G1");
  const review = compare(trace, 3, "I missed the fork.")!;
  expect(review.instruction).toMatchObject({ tick: 3601, revision: "Charlie amendment" });
  expect(review.prior?.text).toContain("matched");
  expect(review.later.at(-1)?.item.text).toMatch(/passed the Charlie branch/);
  // x=100 + 4 m/s × time. Tail clears Charlie only beyond 300 + 8 + 6.2.
  for (const p of trace.path) {
    expect(p.eastM).toBeCloseTo(100 + .2 * (p.tick - 3600), 8);
    expect(p.speedMps).toBe(4);
  }
  expect(trace.path.at(-1)!.eastM).toBeGreaterThan(314.2);
  expect(trace.path.at(-1)!.eastM - .2).toBeLessThanOrEqual(314.2);
});

it("does not turn a pilot belief or a clear stop into evidence of reception", () => {
  const trace = forkExample(true)!;
  expect(trace.times).toEqual([3600, 3728, 3729, 3778]);
  expect(trace.cues.find(c => c.kind === "fragment")?.text).toContain("Alpha, … Hold short of Runway 27 at …");
  expect(trace.cues.find(c => c.kind === "note")?.text).toContain("I thought I heard Bravo");
  for (let i = 0; i < trace.times.length; ++i) expect(JSON.stringify(moment(trace, i))).not.toMatch(/Charlie|unresolved/);
  expect(compare(trace, 2, "I waited.")?.later[0].item.text).toContain("unresolved");
  const [before, press, end] = trace.path.slice(-3);
  expect(press.speedMps).toBeCloseTo(4 - .05 * 1.6, 9);
  expect(end.tick - before.tick).toBe(50);
  expect(end.eastM - before.eastM).toBeCloseTo(4 ** 2 / (2 * 1.6), 9);
  expect(end.eastM + 2).toBeLessThan(280);
  expect(end.speedMps).toBe(0);
});

it("rejects invalid, unordered, unbounded or executable input without retaining it", () => {
  const { times, ...trace } = structuredClone(contactReview(firstCall())!);
  const good = { ...trace, cues: [...trace.cues], findings: [...trace.findings], path: [...trace.path] };
  expect(detach(good)?.times).toEqual(times);
  const line = good.cues[0];
  const sample = { tick: 1, eastM: 0, northM: 0, speedMps: 4 };
  for (const change of [
    { end: 40 }, { end: Infinity }, { focus: 12 }, { omitted: -1 }, { cues: [] },
    { cues: [line, line, ...Array(2047).fill(line)] }, { cues: [...good.cues].reverse() },
    { path: [sample, sample] }, { path: [{ ...sample, speedMps: NaN }] },
    { path: [{ ...sample, speedMps: -1 }] }, { path: [{ ...sample, northM: Infinity }] },
    { findings: [{ ...good.findings[0], revision: undefined }] }, { seek() { throw new Error("Never call"); } },
  ]) expect(detach({ ...good, ...change })).toBeNull();
  for (const bad of [{ tick: 2.2 }, { tick: -1 }, { channelKHz: 121701 }, { text: "  " }, { ordinal: 0 }]) {
    expect(detach({ ...good, cues: [{ ...line, ...bad }, ...good.cues.slice(1)] })).toBeNull();
  }
});
