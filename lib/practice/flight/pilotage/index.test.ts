import { describe, expect, it } from "vitest";
import { stepAir, type AirState } from "../dynamics";
import { field, type Point } from "../fixtures/localLesson";
import { changeTrial, compareTrial, issue, pin, recording, startTrial, type Action, type Trial } from ".";
import { offsets, shelfOnLeg } from "./recording";

const calm = recording("calm"), windy = recording("crosswind");
const m = 1852;
const coords = (east: number, north: number): Point => [east * m, north * m];

describe("recorded dam-to-quarry leg", () => {
  // Independent ENU calculation. The direct path is (5,2) NM. Along
  // the nose, the left bridge projects to 27/sqrt(29) NM from the dam.
  it.each([
    [calm, 206.344659782, -3.344827586, -4.137931034, 68.198590514, 87.473002160, 221.629449396, 0, 68.198590514],
    [windy, 217.422166700, -3.094917050, -4.762707376, 75.842648462, 83.760649045, 229.395491686, 0.716326828, 60.880761986],
  ] as const)("matches independently calculated $0.exercise observations", (r, time, e, n, track, gs, closest, miss, steer) => {
    expect(r.headingTrue).toBeCloseTo(68.198590514, 8);
    expect(r.abeamSec).toBeCloseTo(time, 7);
    expect(r.abeam[0] / m).toBeCloseTo(e, 8);
    expect(r.abeam[1] / m).toBeCloseTo(n, 8);
    expect(r.trackTrue).toBeCloseTo(track, 8);
    expect(r.speedKt).toBeCloseTo(gs, 8);
    expect(r.closestSec).toBeCloseTo(closest, 7);
    expect(r.missM / m).toBeCloseTo(miss, 8);
    expect(r.missed).toBe(miss > 0.25);
    expect(r.correctedHeadingTrue).toBeCloseTo(steer, 8);
    expect(r.sights[0].relativeDeg).toBeCloseTo(-41.633539337, 8);
    expect(r.sights[1].relativeDeg).toBeCloseTo(r.exercise === "calm" ? -64.791062930 : -65.046869454, 8);
    expect(r.sights[2].relativeDeg).toBeCloseTo(-90, 10);
    expect(r.sights[2].pose.positionM[2]).toBeCloseTo(883.92, 10);
  });

  it("uses the same true wind once as the coupled 20 Hz trainer, including a fractional call", () => {
    for (const r of [calm, windy]) {
      const start = r.sights[0].pose;
      const controls = { pitch: 0, roll: 0, rudder: 0, drive: 0.5, flapsDeg: 0, trim: 0 };
      let p: AirState = { ...start, courseTrueDeg: start.headingTrueDeg, airspeedMps: 45, yawOffsetDeg: 0, pathDeg: 0 };
      const steps = Math.floor(r.abeamSec * 20);
      for (let i = 1; i <= steps + 1; i++) {
        const result = stepAir(p, controls, r.sights[0].weather);
        if (result.kind !== "airborne") throw new Error("Invalid trace at " + i);
        if (i > steps) {
          const f = r.abeamSec * 20 - steps;
          for (const axis of [0, 1]) {
            const interpolated = p.positionM[axis] * (1 - f) + result.sample.positionM[axis] * f;
            expect(interpolated).toBeCloseTo(r.abeam[axis], 6);
          }
        }
        p = result.sample;
      }
    }
    expect(windy.driftNm).toBeCloseTo(0.672904712876, 9);
    expect(calm.driftNm).toBeCloseTo(0, 9);
  });

  it("keeps right of course separate from ahead and behind", () => {
    const origin = field.landmarks.dam;
    const right = offsets(coords(-6, -11), origin);
    expect(right.alongNm).toBeCloseTo(0, 10);
    expect(right.rightNm).toBeCloseTo(Math.sqrt(29), 10);
    const back = offsets(origin, field.landmarks.quarry);
    expect(back.alongNm).toBeCloseTo(-Math.sqrt(29), 10);
    expect(back.rightNm).toBeCloseTo(0, 10);
  });
});

describe("fictional shelf, inclusive west 12…10 NM, south 6…2 NM", () => {
  it.each([[-12, -4, -1, 0], [-10, -4, 1, 0], [-11, -6, 0, -1], [-11, -2, 0, 1]])(
    "checks each side at (%s, %s), inside to 1 mm outside", (east, north, dx, dy) => {
      const [e, n] = coords(east, north);
      for (const d of [-0.001, 0, 0.001]) {
        const p: Point = [e + d * dx, n + d * dy];
        expect(shelfOnLeg(p, p, 3500)).toBe(d <= 0);
      }
    });

  it("counts a single corner, a coincident edge and both vertical boundaries", () => {
    const left = coords(-13, -5), top = coords(-11, -7);
    expect(shelfOnLeg(left, top, 3500)).toBe(true);
    expect(shelfOnLeg(top, left, 4500)).toBe(true);
    expect(shelfOnLeg(left, coords(-11, -7.001), 4500)).toBe(false);
    expect(shelfOnLeg(coords(-13, -2), coords(-9, -2), 4000)).toBe(true);
    for (const altitude of [3499, 3500, 3501, 4499, 4500, 4501]) {
      expect(shelfOnLeg(coords(-13, -4), coords(-9, -4), altitude)).toBe(altitude >= 3500 && altitude <= 4500);
    }
    expect(shelfOnLeg([NaN, 3], top, 4000)).toBeNull();
    expect(shelfOnLeg([] as unknown as Point, top, 4000)).toBeNull();
    expect(shelfOnLeg(left, top, Infinity)).toBeNull();
  });
});

function edit(field: keyof Trial["draft"], value: string): Action {
  return { kind: "edit", field, value };
}
const apply = (trial: Trial, ...actions: Action[]) => actions.reduce(changeTrial, trial);
const predict: Action = { kind: "predict" }, submit: Action = { kind: "submit" };
const initial = startTrial("crosswind");
const predicted = apply(initial, edit("heading", "70"), edit("elapsed", "3:20"), predict);
const placed = apply(predicted, { kind: "pin", point: coords(-4, -4) }, edit("reason", "Still unsure."));

describe("separate forecasts, observations and review", () => {
  it("never reveals a comparison from a partial attempt, stale submission or switched wind", () => {
    expect(apply(initial, submit, edit("west", "4"), { kind: "pin", point: [-1, -1] })).toBe(initial);
    expect(predicted.prediction).toEqual({ heading: 70, seconds: 200 });
    expect(apply(predicted, predict, edit("elapsed", "30"))).toBe(predicted);
    expect(apply(placed, submit)).toBe(placed);
    expect(compareTrial(placed, windy)).toBeNull();
    const chosen = apply(placed, edit("choice", "divert"));
    for (const level of ["", "2e3", "1999", "3500.1", "4501", "NaN"]) {
      expect(apply(chosen, edit("level", level), submit).submitted).toBeNull();
    }
    const recorded = apply(chosen, edit("level", "3500"), submit);
    expect(compareTrial(recorded, calm)).toBeNull();
    const result = compareTrial(recorded, windy)!;
    expect(result.headingDelta).toBeCloseTo(1.801409486, 7);
    expect(result.secondsDelta).toBeCloseTo(-17.4221667, 7);
    expect(result.alongNm).toBeCloseTo(-3 / Math.sqrt(29), 7);
    expect(result.rightNm).toBeCloseTo(-2 / Math.sqrt(29) - 0.672904713, 7);
    expect(result.touchesShelf).toBe(true);
    expect(apply(recorded, edit("reason", "Changed"), submit)).toBe(recorded);
    const revised = apply(recorded, { kind: "revise" });
    expect(compareTrial(revised, windy)).toBeNull();
    const latest = compareTrial(apply(revised, edit("heading", "68"), predict, edit("level", "3499"), submit), windy)!;
    expect(latest.original).toEqual(recorded.submitted);
    expect(latest.mine.heading).toBe(68);
    expect(latest.touchesShelf).toBe(false);
  });

  it("accepts uncertainty, rejects missing positions and never converts bad time or coordinates to zero", () => {
    for (const raw of ["", "3:60", "-3", "3:2", "0", "31:00", "3e2", "Infinity"]) {
      expect(apply(initial, edit("heading", "68"), edit("elapsed", raw), predict).prediction).toBeNull();
    }
    for (const heading of ["", "-2", "361", "68°M", "NaN", "065KT"]) {
      expect(apply(initial, edit("heading", heading), edit("elapsed", "206"), predict).prediction).toBeNull();
    }
    for (const point of [[1, -1], [NaN, -1], [-1, -Infinity], coords(-13.01, -8)] as const) {
      expect(apply(placed, { kind: "pin", point })).toBe(placed);
    }
    expect(pin({ west: "0", south: "" })).toBeNull();
    expect(pin({ west: "0", south: "8.001" })).toBeNull();
    expect(issue(apply(placed, edit("choice", "help"), edit("reason", "  ")))).toBeTruthy();
    expect(apply(placed, edit("choice", "help"), submit).submitted?.choice).toBe("help");
  });
});
