import { expect, it } from "vitest";
import { evaluate } from "./evaluate";
import { radioNoise } from "./fixtures";
import { labels } from "./corpus";
import { radioLabels } from "./radio";

const sha256 = "a".repeat(64);
const label = labels.find(l => l.id === "leading-zero-noisy")!;
const base = { id: label.id, speech: "speech", sha256, seconds: 4 };
const raw = { ...base, raw: "test", speechMs: 300, cost: "0.002" };
const instruction = {
  type: "line_up_and_wait", runway: "1R", headingDeg: null, altitudeFt: null,
  speedKt: null, squawk: null, frequencyMhz: null,
};
const turn = {
  match: "matched", callsign: "AAL816", confidence: 1, original: "test", corrected: null,
  speaker: "controller", runwayUnverified: false, instructions: [instruction],
};
const matched = { ...base, grounding: "ground", groundMs: 700, turns: [turn], cost: "0.003" };
const score = (rows: unknown[], expected = label) =>
  evaluate(rows, [expected], new Map([[label.id, sha256]]), "speech", "ground");

it("counts verified labels, equivalent runway numbers, both stage times and costs", () => {
  const result = score([raw, matched]);
  expect(result).toMatchObject({ p50ms: 1000, cost: 0.005, unpriced: 0, issues: [] });
  expect(result.metrics.runway.correct).toBe(1);
  expect(result.matching).toEqual({ requests: 1, cost: 0.003, unpriced: 0, p50ms: 700, p95ms: 700 });
});

it("scores pilot readbacks as negative controls for a controller clearance", () => {
  const readback = labels.find(l => l.id === "readback-clean")!;
  const outcome = (type: string) => evaluate([
    { ...raw, id: readback.id },
    { ...matched, id: readback.id, turns: [{ ...turn, instructions: [{ ...instruction, type }] }] },
  ], [readback], new Map([[readback.id, sha256]]), "speech", "ground");
  expect(outcome("readback").metrics.action).toMatchObject({ negative: 1, falsePositive: 0 });
  expect(outcome("landing_clearance").metrics.action.falsePositive).toBe(1);
});

it("keeps the new radio sample separate and excludes disputed actions from hold statistics", () => {
  const extra = radioLabels("extended");
  expect(new Set([...radioLabels("radio"), ...extra].map(l => l.id)).size).toBe(76);
  const disputed = extra.find(l => l.action === "skip")!;
  const result = evaluate([raw, matched], [{ ...disputed, id: label.id }], new Map([[label.id, sha256]]), "speech", "ground");
  expect(result.metrics.hold).toMatchObject({ positive: 0, negative: 0 });
  expect(result.metrics.action).toEqual(result.metrics.hold);
});

it("does not give credit for the wrong side, conflicting instructions or low confidence", () => {
  const result = score([raw, { ...matched, turns: [{
    ...turn, match: "low_confidence", instructions: [instruction, { ...instruction, runway: "1L", type: "hold_short" }],
  }] }]);
  expect(result.metrics.callsign.withheld).toBe(1);
  expect(result.metrics.runway.wrong).toBe(1);
  expect(result.metrics.action.wrong).toBe(1);
  expect(result.metrics.hold.falsePositive).toBe(1);
});

it("counts false clearances even when an aircraft says it is ready for takeoff", () => {
  const result = score([raw, { ...matched, turns: [{
    ...turn, speaker: "aircraft", instructions: [{ ...instruction, type: "takeoff_clearance" }],
  }] }], { ...label, action: null });
  expect(result.metrics.action.falsePositive).toBe(1);
});

it("counts empty recognitions and verification failures without treating missing data as success", () => {
  const blank = score([{ ...raw, raw: "", cost: undefined }, { ...matched, groundMs: null, turns: [] }]);
  expect(blank).toMatchObject({ missingText: 1, unpriced: 1, metrics: { action: { withheld: 1 } } });
  expect(blank.matching).toMatchObject({ requests: 0, p50ms: null, p95ms: null });
  expect(score([raw, { ...matched, turns: null }]).failedMatch).toBe(1);
  for (const invalid of [[raw], [raw, matched, matched], [raw, { ...matched, sha256: "b".repeat(64) }]]) {
    expect(() => score(invalid)).toThrow("inconsistent");
  }
});

it("adds reproducible noise to identical samples without modifying the original", () => {
  const input = new Float32Array(1600);
  const copy = radioNoise(input, 16000, 1);
  expect(copy).toEqual(radioNoise(input, 16000, 1));
  expect(copy).not.toEqual(radioNoise(input, 16000, 2));
  expect(input.every(n => n === 0)).toBe(true);
  expect(copy.some(n => Math.abs(n) > 0.01)).toBe(true);
});
