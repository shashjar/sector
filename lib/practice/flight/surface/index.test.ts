import { describe, expect, it } from "vitest";
import { field, trainer } from "../fixtures/localLesson";
import { runningSystems, stepSystems } from "../systems";
import {
  startSurface, stepSurface, surfaceAt, sweptBounds,
  type SurfaceControls, type SurfaceState,
} from ".";

const ramp = startSurface();
const idle = { drive: 0, rudder: 0, brake: 0 };
const steady = { ...idle, drive: 0.1 };
const fullBrake = { ...idle, brake: 1 };
const west = { ...ramp, parkingBrake: false, eastM: -70, speedMps: 4 };
const rollout = { ...west, eastM: 650, northM: 0, headingTrueDeg: 270, speedMps: 30 };

// Desk vectors in docs/product/flight/{trainer,field}.md. Unless stated,
// use 1e−8 m, m/s, degrees, seconds or smaller. No tolerance grants entry.
function near(actual: number, expected: number, tolerance = 1e-8) {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance);
}

function advance(state: SurfaceState, inputs: SurfaceControls, count = 1, fraction = 1) {
  let step = stepSurface(state, inputs, fraction);
  for (let i = 1; i < count && step.ok; i++) step = stepSurface(step.state, inputs);
  if (!step.ok) throw new Error(step.reason);
  return step;
}

describe("one physical step from delivered shaft output and the two pedals", () => {
  it("uses the drive actually supplied for this interval, even with full throttle selected", () => {
    const engine = runningSystems();
    const normal = stepSystems(engine, { throttle: 1 });
    const starved = stepSystems(runningSystems({ fuelL: 0.0001 }), { throttle: 1 });
    expect(starved.state.controls.throttle).toBe(1);
    expect(starved.fuelDepletedAt).toBeGreaterThan(0);
    expect(starved.fuelDepletedAt).toBeLessThan(1);
    const move = (drive: number) => advance(ramp, { ...idle, drive, setParkingBrake: false });
    expect(move(normal.drive).state.speedMps).toBe(0.09);
    expect(move(starved.drive).state.speedMps).toBe(0);
  });

  it("holds at rest without pivoting through 80% drive, then creeps under full power", () => {
    for (const drive of [0, 0.5, 0.8]) {
      const step = advance(ramp, { ...idle, drive, rudder: 1 }, 100);
      expect(step.state).toEqual(ramp);
      expect(step.sweep.movingSec).toBe(0);
      expect(step.sweep.distanceM).toBe(0);
      near(step.sweep.nosewheelDeg, 4.57392126);
    }
    const creep = advance(ramp, { ...idle, drive: 1 }, 40);
    expect(creep.state.parkingBrake).toBe(true);
    near(creep.state.eastM, -599.2);
    near(creep.state.speedMps, 0.8);
    const coast = advance(creep.state, { ...idle, setParkingBrake: false });
    expect(coast.state.parkingBrake).toBe(false);
    near(coast.state.speedMps, 0.79);
  });

  it("rejects a moving latch request without dropping the toe brakes or delaying the stop", () => {
    const initial = { ...west, speedMps: 0.02 };
    const result = advance(initial, { ...fullBrake, setParkingBrake: true });
    expect(result.parkingRejected).toBe(true);
    expect(result.state.parkingBrake).toBe(false);
    expect(result.state.speedMps).toBe(0);
    near(result.sweep.movingSec, 0.0125);
    near(result.sweep.distanceM, 0.000125);
    near(surfaceAt(result.sweep, 0.125).state.speedMps, 0.01);
    expect(surfaceAt(result.sweep, 0.25).state).toEqual(result.state);
    expect(advance(result.state, idle).state.parkingBrake).toBe(false);
    expect(advance(result.state, { ...idle, setParkingBrake: true }).state.parkingBrake).toBe(true);
  });

  it("releases, accelerates, checks the brakes, coasts or stops without reversing", () => {
    const accelerated = advance(ramp, { ...idle, drive: 0.3, setParkingBrake: false }, 200).state;
    expect(accelerated).toEqual({ ...west, eastM: -580 });
    const checked = advance(accelerated, fullBrake, 5).state;
    near(checked.speedMps, 3.6);
    near(checked.eastM, -579.05);
    for (const [action, ticks, meters] of [[idle, 400, 40], [fullBrake, 50, 5]] as const) {
      const stopped = advance(accelerated, action, ticks).state;
      near(stopped.eastM, -580 + meters);
      expect(stopped.speedMps).toBe(0);
      expect(advance(stopped, { ...action, rudder: -1 }, 100).state).toEqual(stopped);
    }
    const delayed = advance(west, steady, 100).state;
    expect(advance(delayed, fullBrake, 50).state.eastM).toBe(-45);
  });

  it("reproduces the unrotated reject on 27 without any implicit lift", () => {
    const rolling = advance({ ...rollout, eastM: 860, speedMps: 0 }, { ...idle, drive: 1 }, 400);
    near(rolling.state.speedMps, 36);
    near(rolling.state.eastM, 500);
    const stop = advance(rolling.state, fullBrake, 450);
    near(stop.state.eastM, 95);
    expect(stop.state.speedMps).toBe(0);
    expect(surfaceAt(stop.sweep, 1).wheels).toMatchObject({ noseDown: true, mainsDown: true });
  });
});

describe("rollout and split intervals", () => {
  it.each([
    [1, 375, 18.75, 281.25],
    [0.5, 667, 100 / 3, 500],
    [0, 3000, 150, 2250],
  ])("stops at idle from 30 m/s with brake %s on extended level pavement", (brake, ticks, seconds, distance) => {
    const { sweep, state } = advance(rollout, { ...idle, brake }, ticks);
    expect(sweep.start.speedMps).toBeGreaterThan(0);
    expect(state.speedMps).toBe(0);
    near((ticks - 1) / 20 + sweep.movingSec, seconds);
    near(state.eastM, 650 - distance);
    expect(state.northM).toBe(0);
  });

  it("passes Delta between ticks 659 and 660 when coasting, unable to turn in 20 m", () => {
    const coast = advance(rollout, idle, 660);
    near(coast.sweep.start.eastM, -229.92975);
    near(coast.state.eastM, -231.1);
    const crossing = surfaceAt(coast.sweep, 0.0600178560749);
    near(crossing.state.eastM, field.points.delta[0]);
    near(crossing.state.speedMps, Math.sqrt(548));
    const turn = advance(crossing.state, { ...idle, rudder: -1 });
    near(-1 / turn.sweep.curvatureRadPerM, 685);
    const fast = advance(rollout, { ...fullBrake, rudder: 1 });
    near(1 / fast.sweep.curvatureRadPerM, 1125);
    near(fast.sweep.nosewheelDeg, 0.0814872759);
    expect(fast.state.speedMps).toBe(29.92);
  });

  it("accepts only the remaining 35% of a contact tick and keeps the full envelope", () => {
    const flare = { ...rollout, speedMps: 29.35, pitchDeg: 8.84 };
    const { state, sweep } = advance(flare, { ...fullBrake, pitchRateDegPerSec: -4 }, 1, 0.35);
    expect(sweep.durationSec).toBe(0.0175);
    near(state.eastM, 649.48662);
    near(state.speedMps, 29.322);
    near(state.pitchDeg, 8.77);
    const contact = surfaceAt(sweep, 0);
    expect(contact.state).toEqual(flare);
    expect(contact.nose).toEqual([648, 0]);
    expect(contact.tail).toEqual([656.2, 0]);
    expect(contact.wheels).toMatchObject({ left: [650, -1.1], right: [650, 1.1], mainsDown: true, noseDown: false });
    near(contact.wheels.noseHeightM, 1.6 * Math.sin(8.84 * Math.PI / 180));
    expect(surfaceAt(sweep, 1).state).toEqual(state);
    const lower = advance(state, { ...fullBrake, pitchRateDegPerSec: -4 }, 44);
    expect(surfaceAt(lower.sweep, 0).wheels.noseDown).toBe(false);
    expect(surfaceAt(lower.sweep, 1).wheels.noseDown).toBe(true);
  });
});

describe("swept bounds, not just the end pose", () => {
  it("keeps the nose at the 18 line on tick 40 and the tail at its far boundary on 681", () => {
    const before = advance(west, steady, 39);
    const first = advance(before.state, steady);
    expect(sweptBounds(before.sweep)[2]).toBe(-60.2);
    expect(sweptBounds(first.sweep)[2]).toBe(field.holds.a18w.line[0]);
    const last = advance(west, steady, 681);
    expect(surfaceAt(last.sweep, 1).tail).toEqual([field.holds.a18e.line[0], -260]);
    const past = advance(last.state, steady);
    expect(sweptBounds(past.sweep)[0]).toBe(60); // still touching at the start
    expect(surfaceAt(past.sweep, 1).tail).toEqual([60.2, -260]);
    expect(sweptBounds(advance(past.state, steady).sweep)[0]).toBeGreaterThan(60);
    const tick600 = advance({ ...west, eastM: -62.2, speedMps: 2 }, steady, 2);
    expect(surfaceAt(tick600.sweep, 0).nose).toEqual([-60.1, -260]);
    expect(surfaceAt(tick600.sweep, 1).nose).toEqual([-60, -260]);
  });

  it("shows an early stop or a touch on either axis, including Bravo and Charlie", () => {
    const onAlpha = advance({ ...west, eastM: -75 }, fullBrake, 50);
    expect(onAlpha.state).toEqual({ ...west, speedMps: 0 });
    expect(sweptBounds(onAlpha.sweep)[2]).toBe(-68);
    for (const [place, hold] of [["b", "b27"], ["c", "c27"]] as const) {
      const [eastM, northM] = field.points[place];
      const inbound = { ...west, headingTrueDeg: 0, eastM, northM: northM - 5 };
      expect(sweptBounds(advance(inbound, fullBrake, 50).sweep)[3]).toBe(-68);
      const touch = advance({ ...inbound, northM: -67 }, fullBrake, 50);
      expect(sweptBounds(touch.sweep)[3]).toBe(field.holds[hold].line[1]);
      expect(touch.state.speedMps).toBe(0);
    }
    const justBeyond = advance({ ...west, eastM: -62.02 }, steady);
    expect(surfaceAt(justBeyond.sweep, 0.1).nose[0]).toBe(-60);
    expect(sweptBounds(justBeyond.sweep)[2]).toBeGreaterThan(-60);
    const vacating = advance({ ...west, eastM: -250, northM: -59, headingTrueDeg: 180 }, steady);
    const wheels = surfaceAt(vacating.sweep, 0);
    expect(wheels.nose[1]).toBeLessThan(-60);
    expect(wheels.tail[1]).toBe(-52.8);
  });

  it("tracks left and right steering and wraps a turn through north", () => {
    const fork = { ...west, eastM: 280 };
    for (const rudder of [-1, 1]) {
      const turn = advance(fork, { ...steady, rudder }, 100);
      near(turn.state.eastM, 296.829419696);
      near(turn.state.northM, -260 - rudder * 9.19395388264);
      near(turn.state.headingTrueDeg, 90 + rudder * 57.2957795131);
      near(turn.sweep.nosewheelDeg, rudder * 4.57392126);
      expect(turn.sweep.curvatureRadPerM).toBe(rudder / 20);
    }
    const end = advance(fork, { ...steady, rudder: -1 }, 158);
    const tangent = surfaceAt(end.sweep, (Math.PI / 2 - 1.57) * 100);
    near(tangent.state.eastM, 300);
    near(tangent.state.northM, -240);
    near(Math.min(tangent.state.headingTrueDeg, 360 - tangent.state.headingTrueDeg), 0);
    near(end.state.headingTrueDeg, 359.47266837);
    const back = advance(end.state, { ...steady, rudder: 1 });
    near(back.state.headingTrueDeg, 0.04562616446);
  });

  it("finds the outside rear corner's apex during a turn, between both end poses", () => {
    const approach = { ...west, eastM: 880, northM: -20, headingTrueDeg: 0 };
    const { sweep } = advance(approach, { ...steady, rudder: -1 }, 24);
    const peak = 860 + Math.hypot(25.4, 6.2);
    const east = sweptBounds(sweep)[2];
    near(east, peak, 1e-10);
    for (const t of [0, 1]) expect(surfaceAt(sweep, t).corners[2][0]).toBeLessThan(east - 0.000004);
    const apex = surfaceAt(sweep, 0.941285789171);
    near(apex.corners[2][0], peak, 1e-10);
    near(apex.corners[2][1], -20);
    near(Math.hypot(apex.state.eastM - 860, apex.state.northM + 20), 20);
    const accelerated = advance({ ...approach, speedMps: 0 }, { ...steady, drive: 1, rudder: -1 });
    // At constant acceleration from rest, half the time means 1/4 of the arc.
    const midway = surfaceAt(accelerated.sweep, 0.5).state;
    near(360 - midway.headingTrueDeg, (360 - accelerated.state.headingTrueDeg) / 4);
  });

  it("preserves tiny steering in both directions without subtracting two large radii", () => {
    for (const rudder of [1e-10, -1e-10]) {
      const { state } = advance({ ...west, eastM: 0, northM: 0, headingTrueDeg: 0 }, { ...steady, rudder });
      near(state.northM, 0.2, 1e-15);
      near(state.eastM, rudder * 0.001, 1e-25);
      expect(state.headingTrueDeg).toBeLessThan(360);
    }
  });

  it("bounds every corner through a turn, including a partial stop and all four quadrants", () => {
    for (let headingTrueDeg = 0; headingTrueDeg < 360; headingTrueDeg += 3) {
      for (const [speedMps, rudder] of [[0.06, 1], [4, 1], [4, -1], [31, -0.7]] as const) {
        const { sweep } = advance({ ...west, headingTrueDeg, speedMps }, { ...fullBrake, rudder });
        const [w, s, e, n] = sweptBounds(sweep);
        for (let i = 0; i <= 20; i++) {
          const { corners } = surfaceAt(sweep, i / 20);
          for (const [x, y] of corners) {
            if (x < w || x > e || y < s || y > n) throw new Error("Missed a corner in the sweep");
          }
        }
      }
    }
  });
});

describe("suspend unsupported transitions without a replacement pose", () => {
  it("rejects bad coordinates, invalid controls, unsupported speeds and partial time", () => {
    const bad = [
      { eastM: NaN }, { northM: Infinity }, { speedMps: -1 }, { speedMps: 42.1 }, { pitchDeg: -1 },
      { pitchDeg: 10.1 }, { headingTrueDeg: 360 }, { headingTrueDeg: -1 }, { headingTrueDeg: Infinity },
    ];
    for (const change of bad) expect(stepSurface({ ...west, ...change }, idle).ok).toBe(false);
    for (const change of [{ brake: 1.1 }, { drive: -0.01 }, { rudder: 1.01 }, { pitchRateDegPerSec: NaN }]) {
      expect(stepSurface(west, { ...idle, ...change }).ok).toBe(false);
    }
    const tooFast = stepSurface({ ...west, speedMps: 42 }, { ...idle, drive: 1 });
    expect(tooFast).toEqual({ ok: false, reason: "speed" });
    for (const t of [-1, 0, 1.01, NaN]) expect(stepSurface(west, idle, t).ok).toBe(false);
    const { sweep } = advance(west, idle);
    for (const t of [-1, 1.01, Infinity, NaN]) expect(() => surfaceAt(sweep, t)).toThrow(RangeError);
    expect(stepSurface(west, { ...idle, setParkingBrake: 1 } as unknown as SurfaceControls).ok).toBe(false);
    expect(west).toMatchObject({ eastM: -70, headingTrueDeg: 90, speedMps: 4, parkingBrake: false });
  });

  it("keeps pitch and steering within the supported contact geometry", () => {
    const flare = { ...rollout, pitchDeg: trainer.contact.pitchDeg[1] };
    expect(stepSurface(flare, { ...idle, rudder: 1 })).toEqual({ ok: false, reason: "steering" });
    expect(stepSurface(flare, { ...idle, pitchRateDegPerSec: 5 })).toEqual({ ok: false, reason: "pitch" });
    expect(stepSurface(ramp, { ...idle, pitchRateDegPerSec: 5 }).ok).toBe(false);
    expect(stepSurface(rollout, { ...idle, pitchRateDegPerSec: 6 }).ok).toBe(false);
    const rotation = advance(rollout, { ...idle, pitchRateDegPerSec: 5 });
    expect(surfaceAt(rotation.sweep, 0).wheels.noseDown).toBe(true);
    expect(surfaceAt(rotation.sweep, 1).wheels).toMatchObject({ mainsDown: true, noseDown: false });
    expect(rotation.state.pitchDeg).toBe(0.25);
    expect(advance({ ...west, speedMps: 42 }, steady).state.speedMps).toBe(42);
  });

  it("detaches the sweep from subsequent edits to an input pose", () => {
    const mutable = { ...rollout };
    const { sweep } = advance(mutable, fullBrake);
    mutable.speedMps = 0;
    mutable.parkingBrake = true;
    expect(surfaceAt(sweep, 0).state).toEqual(rollout);
  });
});
