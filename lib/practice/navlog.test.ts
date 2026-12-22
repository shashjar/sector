import { describe, expect, it } from "vitest";
import { differences, solveLeg, turn, type Conditions } from "./navlog";

const example: Conditions = {
  distanceNm: 220, course: 90, tasKt: 120, windFrom: 45, windKt: 40, flowGph: 8,
};

function solve(change: Partial<Conditions> = {}) {
  const result = solveLeg({ ...example, ...change });
  if (result.kind !== "solved") throw new Error(result.kind);
  return result.triangle;
}

describe("wind triangle", () => {
  it("matches the FAA handbook's graphical example to plotting precision", () => {
    const { values } = solve();
    expect(Math.round(values.correction)).toBe(-14);
    expect(Math.round(values.heading)).toBe(76);
    expect(Math.round(values.groundspeedKt)).toBe(88);
    expect(values.minutes).toBeCloseTo(150, -1);
    expect(values.fuelGal).toBeCloseTo(20, 0);
    expect(values.minutes).toBeCloseTo(60 * 220 / values.groundspeedKt, 10);
    expect(values.fuelGal).toBeCloseTo(8 * 220 / values.groundspeedKt, 10);
  });

  it("keeps headwind, calm, and tailwind collinear even when north wraps", () => {
    const calm = solve({ course: 360, windKt: 0, distanceNm: 60 }).values;
    expect(calm).toEqual({ correction: 0, heading: 0, groundspeedKt: 120, minutes: 30, fuelGal: 4 });
    expect(solve({ course: 0, windFrom: 360 }).values.groundspeedKt).toBe(80);
    const tail = solve({ course: 360, windFrom: 180 });
    expect(tail.values.groundspeedKt).toBe(160);
    expect(tail.values.heading).toBe(0);
  });

  it("points into wind on both sides and uses the forward airspeed component", () => {
    const left = solve({ course: 5, windFrom: 275, windKt: 60 });
    const right = solve({ course: 355, windFrom: 85, windKt: 60 });
    expect(left.values.correction).toBeCloseTo(-30);
    expect(left.values.heading).toBeCloseTo(335);
    expect(right.values.correction).toBeCloseTo(30);
    expect(right.values.heading).toBeCloseTo(25);
    expect(right.values.groundspeedKt).toBeCloseTo(Math.sqrt(120 ** 2 - 60 ** 2));
    expect(right.values.groundspeedKt).toBeCloseTo(left.values.groundspeedKt);
  });

  it("distinguishes an uncancellable crosswind from no progress along track", () => {
    for (const [windFrom, windKt, reason] of [
      [0, 121, "crosswind"], [180, 121, "crosswind"], [0, 120, "progress"],
      [90, 120, "progress"], [90, 140, "progress"], [45, 120, "progress"],
    ] as const) {
      expect(solveLeg({ ...example, windFrom, windKt })).toMatchObject({ kind: "blocked", reason });
    }
    // With a tailwind component, the crosswind limit can still give positive GS.
    const tangent = solve({ windFrom: 240, windKt: 240 });
    expect(tangent.values.correction).toBe(90);
    expect(tangent.values.groundspeedKt).toBeCloseTo(240 * Math.cos(Math.PI / 6));
  });

  it("reconstructs track and groundspeed by adding independent north/east velocity vectors", () => {
    for (const course of [0, 5, 87, 175, 280, 358, 360]) {
      for (const windFrom of [0, 45, 135, 270, 310]) {
        const { values } = solve({ course, windFrom });
        for (const project of [Math.sin, Math.cos]) {
          const components = (angle: number) => project(angle * Math.PI / 180);
          expect(120 * components(values.heading) + 40 * components(windFrom + 180))
            .toBeCloseTo(values.groundspeedKt * components(course), 9);
        }
      }
    }
  });

  it("rejects nonphysical or nonfinite inputs", () => {
    for (const change of [
      { course: 361 }, { distanceNm: 0 }, { tasKt: 0 }, { tasKt: Number.NaN },
      { windKt: -1 }, { windFrom: -5 }, { flowGph: Infinity }, { flowGph: 0 },
      { flowGph: Number.MAX_VALUE },
    ]) expect(solveLeg({ ...example, ...change }).kind).toBe("invalid");
  });

  it("compares headings across north and does not wrap signed corrections", () => {
    expect(turn(359, 1)).toBe(-2);
    expect(turn(1, 359)).toBe(2);
    expect(turn(360, 0)).toBe(0);
    const reference = { ...solve().values, correction: -90, heading: 0 };
    expect(differences({ ...reference, correction: 90, heading: 359 }, reference)).toEqual({
      correction: 180, heading: -1, groundspeedKt: 0, minutes: 0, fuelGal: 0,
    });
  });
});
