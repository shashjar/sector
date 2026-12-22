import { describe, expect, it } from "vitest";
import { blankLeg, example, removeLeg, review, totals, type Entry } from "./entry";
import { bearing, delta, display } from "./format";

const entry: Entry = {
  ...example.entry, correction: "14", side: "left", heading: "076", groundspeedKt: "88",
  minutes: "150", fuelGal: "20",
};
const first = { to: "Overlook", entry, review: review(entry) };

describe("navigation log entry", () => {
  it("requires a manual attempt for every answer and doesn't mistake blanks for calm", () => {
    const incomplete = review(example.entry);
    expect(incomplete.kind).toBe("invalid");
    if (incomplete.kind === "invalid") {
      expect(Object.keys(incomplete.errors)).toEqual(["correction", "heading", "groundspeedKt", "minutes", "fuelGal"]);
    }
    expect(review({ ...entry, windKt: "" })).toMatchObject({ errors: { windKt: expect.any(String) } });
    expect(review({ ...entry, windFrom: "" })).toMatchObject({ errors: { windFrom: expect.any(String) } });
    expect(review({ ...entry, side: "" })).toMatchObject({ errors: { side: expect.any(String) } });
  });

  it("accepts calm without direction, fractional minutes and a zero correction without a side", () => {
    expect(review({
      ...entry, correction: "0", side: "", minutes: ".5", windFrom: "", windKt: "0",
    })).toMatchObject({
      kind: "checked", answers: { correction: 0, minutes: 0.5 }, input: { windKt: 0 }, triangle: { values: { groundspeedKt: 120 } },
    });
  });

  it("flags unreachable courses without forcing invented answers", () => {
    expect(review({ ...example.entry, windKt: "240" })).toMatchObject({ kind: "blocked", reason: "crosswind" });
  });

  it("rejects out-of-range directions, invalid speeds, negative values, units and ambiguous number formats", () => {
    for (const [field, value] of Object.entries({
      course: "361", heading: "376", correction: "100", minutes: "2:05", fuelGal: "-1",
      tasKt: "0", distanceNm: "2 NM", windFrom: "-50", windKt: "1e2", flowGph: "1,500", groundspeedKt: " ",
    })) {
      expect(review({ ...entry, [field]: value })).toMatchObject({ kind: "invalid", errors: { [field]: expect.any(String) } });
    }
  });

  it("keeps environmental conditions but never carries a calculation to a new course", () => {
    const next = blankLeg(first);
    expect(next.entry).toMatchObject({ tasKt: "120", windKt: "40", windFrom: "045", flowGph: "8" });
    for (const key of ["correction", "heading", "groundspeedKt", "minutes", "fuelGal", "distanceNm", "course"] as const) {
      expect(next.entry[key]).toBe("");
    }
    expect(next.review).toBeUndefined();
    const last = { ...first, to: "Shore" };
    const rerouted = removeLeg([first, { ...first, to: "River" }, last], 0);
    expect(rerouted).toEqual([{ ...next, to: "River" }, last]);
  });

  it("shows only complete route totals and sums time and fuel before rounding", () => {
    expect(totals([first, blankLeg()])).toBeNull();
    expect(totals([first, { ...first, review: review({ ...entry, windKt: "240" }) }])).toBeNull();
    const total = totals([first, first, first])!;
    expect(total).toMatchObject({ distanceNm: 660, enteredMinutes: 450, enteredFuel: 60 });
    expect(total.minutes).toBeCloseTo(448.295, 3);
    expect(total.fuelGal).toBeCloseTo(59.773, 3);
  });

  it("formats wraparound headings, tiny differences and left/right corrections", () => {
    expect(bearing(359.99)).toBe("000.0");
    expect(bearing(4)).toBe("004.0");
    expect(display("correction", -2.5)).toBe("2.5 L");
    expect(display("correction", 2.5)).toBe("2.5 R");
    expect(delta("heading", -0.4)).toBe("−0.4");
    expect(delta("fuelGal", 0.079)).toBe("+0.08");
    expect(delta("heading", 1e-14)).toBe("0");
  });
});
