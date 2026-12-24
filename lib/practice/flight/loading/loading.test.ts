import { describe, expect, it } from "vitest";
import { compareConditions, conditions, logs, reconcile, reference } from "./records";
import { cruise, phases, plannedL, ramp, relativeToMark, solution, type Bag } from "./sheet";
import { fields, question, startSheet, submit } from "./study";

describe("P1 hand checks", () => {
  it("adds the fuel once and moves only the bag's mass and moment", () => {
    // The empty aircraft already contains four unusable litres.
    // 76 × 3/4 = 57 kg, 57 × 1.4 = 79.8 kg·m. Fixed rows sum
    // to 910 kg and 1,032 kg·m before the bag and usable fuel.
    expect(solution(8)).toEqual({
      usableL: 76, mass: 975, moment: 1131, cg: 1.16, reserveL: 9, parkedL: 61,
    });
    expect(ramp(8).load.map(r => r.moment)).toEqual([714, 192, 126, 19.2, 79.8]);
    // Added 20 kg, 48 kg·m. Derived independently in whole kg·mm.
    const b = solution(28);
    expect(b).toEqual({ ...solution(8), mass: 995, moment: 1179, cg: 1179 / 995 });
    expect(b.cg * 1000).toBeCloseTo(1184.92462311558, 8);
    expect(b.cg.toFixed(3)).toBe("1.185");
    expect(relativeToMark(b.mass, b.moment)).toBe("ahead of");
    expect(() => ramp(0 as Bag)).toThrow(/baggage/);
  });

  it("distinguishes either side of the ruler despite identical display rounding", () => {
    for (const [moment, expected] of [[1184.99, "ahead of"], [1185, "at"], [1185.01, "aft of"]] as const) {
      expect((moment / 1000).toFixed(3)).toBe("1.185");
      expect(relativeToMark(1000, moment)).toBe(expected);
    }
    expect(relativeToMark(0, 0)).toBeNull();
    expect(relativeToMark(10, NaN)).toBeNull();
    // 902 × 1.185 exceeds 1068.87 by one binary unit in JavaScript.
    expect(relativeToMark(902, 1068.87)).toBe("at");
    expect(relativeToMark(902, 1068.869999)).toBe("ahead of");
    expect(relativeToMark(902, 1068.870001)).toBe("aft of");
  });

  it("counts taxi once, converts the navlog leg back to litres and keeps reserve on board", () => {
    expect(cruise).toEqual({ minutes: 20, litres: 6 });
    expect(phases.map(p => p.litres)).toEqual([2, 4, 6, 3]);
    expect(plannedL).toBe(15);
    expect(solution(28).parkedL - solution(28).reserveL).toBe(52);
    expect(reconcile(logs.meter)).toEqual({
      kind: "recorded", usedL: 16, remainingL: 60, differenceL: 1, beyondReserveL: 51,
    });
  });
});

describe("observations and assumptions", () => {
  it("distinguishes an absent reading, no count, reserve and depletion", () => {
    expect(reconcile(logs.blank).kind).toBe("missing");
    expect(reconcile(logs.zero)).toMatchObject({ usedL: 0, remainingL: 76 });
    expect(reconcile(logs.atReserve)).toMatchObject({ remainingL: 9, beyondReserveL: 0 });
    expect(reconcile(logs.belowReserve)).toMatchObject({ remainingL: 8, beyondReserveL: -1 });
    expect(reconcile(logs.dry)).toMatchObject({ usedL: 76, remainingL: 0, beyondReserveL: -9 });
    expect(reconcile(logs.missing).kind).toBe("withheld");
  });

  it.each([76.0001, -0.0001, NaN, Infinity])("does not round or clamp an impossible reading %s", reading => {
    const record = reconcile({ reading, unit: "L" });
    expect(record.kind).toBe("withheld");
    expect(record).not.toHaveProperty("remainingL");
  });

  it("compares only printed dry conditions and never produces an aircraft result", () => {
    expect(compareConditions(reference)).toEqual({ kind: "compared", changeFt: 0, changeM: 0 });
    expect(compareConditions(conditions.warmer)).toEqual({ kind: "compared", changeFt: 1500, changeM: 0 });
    expect(compareConditions(conditions.shorter)).toEqual({ kind: "compared", changeFt: 0, changeM: -600 });
    expect(compareConditions(conditions.both)).toEqual({ kind: "compared", changeFt: 1500, changeM: -600 });
    for (const note of [conditions.units, conditions.wet, conditions.high,
      { ...reference, lengthM: 1200.0001 }, { ...reference, lengthM: null },
      { ...reference, densityFt: Infinity }, { ...reference, densityFt: 99.9999 }]) {
      expect(compareConditions(note).kind).toBe("withheld");
    }
  });

  it("does not accept reversed, shifted or extended reference ranges", () => {
    for (const pair of [[1800, 1200], [1200, 1200], [0, 1800], [1200, 1850]] as const) {
      expect(compareConditions(reference, { densityFt: [100, 1600], lengthM: pair })).toMatchObject({
        kind: "withheld", reason: expect.stringMatching(/Conflicting/),
      });
    }
  });
});

describe("a learner's copy", () => {
  it("asks about a matched quantity without grading unknowns or unrelated estimates", () => {
    const ask = (parkedL: string, usableL = "") => {
      const draft = startSheet();
      const sheet = submit({ ...draft, draft: { ...draft.draft, parkedL, usableL, mass: "900" } });
      if (sheet.page !== "compare") throw new Error("Expected a comparison");
      return question(sheet);
    };
    expect(ask("52")).toContain("outside the reserve");
    expect(ask("63")).toContain("without start and taxi");
    expect(ask("52", "80")).toContain("unusable");
    expect(ask("")).toBeNull();
    expect(ask("52.01")).toBeNull();
    expect(ask("61")).toBeNull();
  });

  it("withholds the working until an attempt, records uncertainty and clears it on a new sheet", () => {
    const first = startSheet();
    expect(submit(first)).toMatchObject({ page: "estimate", error: { field: "usableL" } });
    const next = submit({ ...first, draft: { ...first.draft, mass: "0", cg: " .75 " } });
    expect(next).toMatchObject({ page: "compare", bag: 8, attempt: {
      usableL: null, mass: 0, moment: null, cg: 0.75, parkedL: null, reserveL: null,
    } });
    const second = startSheet(28);
    expect(second).not.toHaveProperty("attempt");
    expect(fields.every(f => second.draft[f.name] === "")).toBe(true);
    expect(submit(second).page).toBe("estimate");
  });

  it.each(["?", "-10", "0 L", "1,131", "1e3", "3.4.5", "NaN", ".", "1.1234567"])("retains and flags %s", value => {
    const entry = startSheet();
    const draft = { ...entry.draft, usableL: "76", moment: value };
    expect(submit({ ...entry, draft })).toMatchObject({ page: "estimate", draft, error: { field: "moment" } });
  });
});
