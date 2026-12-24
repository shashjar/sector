import { describe, expect, it } from "vitest";
import { clearances } from "../clearances";
import { calm, forecast, from } from "../dynamics/bench";
import { field, trainer, weather } from "../fixtures/localLesson";
import { startIndications } from "../indications";
import { runningSystems, stepSystems } from "../systems";
import { prepareWeather } from "../weather";
import { beginFlight } from "./drill";
import { climbSnapshot, remainingRunwayM, startTakeoff, stepTakeoff, type Conditions, type Input, type Takeoff } from ".";

const authority = { instruction: clearances.takeoff, available: true };
const runway: Conditions = { weather: calm, traffic: "clear", authority };
const full: Input = { throttle: 1, pitch: 0, rudder: 0, brake: 0 };
const pull: Input = { ...full, pitch: 1 };
const reject: Input = { ...full, reject: true };
const surface = { eastM: 860, northM: 0, headingTrueDeg: 270, pitchDeg: 0, speedMps: 0, parkingBrake: false };

function lineup(s = surface, systems = runningSystems()) {
  const initial = { tick: 3, surface: s, systems, weather: calm };
  const motion = { kind: "surface" as const, ...s, curvatureRadPerM: 0 };
  return { ...initial, indications: startIndications({ ...initial, motion }) };
}

function step(s: Takeoff, control = pull, count = 1, conditions: Conditions = { ...runway, weather: s.weather }) {
  for (let i = 0; i < count; i++) s = stepTakeoff(s, control, conditions);
  return s;
}

function ground(s: Takeoff) {
  if (s.motion.kind !== "surface") throw new Error("Expected surface");
  return s.motion.surface;
}

describe("authority at first measured movement", () => {
  const { instruction } = authority;
  it.each([
    [null, "absent"],
    [{ ...authority, instruction: { ...instruction, actions: [{ ...instruction.actions[0], runway: "09" }] } }, "other runway"],
    [{ ...authority, instruction: { ...instruction, aircraft: "N743KT" } }, "other aircraft"],
    [{ ...authority, instruction: { ...instruction, channelKHz: 121700 } }, "other station"],
    [{ ...authority, instruction: clearances.towerLineUp }, "line up and wait"],
    [{ ...authority, instruction: clearances.land }, "unresolved"],
    [{ ...authority, instruction: clearances.cancelTakeoff }, "unresolved"],
    [{ ...authority, available: false }, "unresolved"],
    [{ ...authority, instruction: clearances.towerTakeoff }, "takeoff"],
    [authority, "takeoff"],
  ] as const)("preserves %s independently of subsequent words", (grant, permission) => {
    const held = step(beginFlight("A").plane, { ...full, throttle: 0, brake: 1 }, 24);
    expect(held.roll).toBeNull();
    const move = step(held, full, 1, { ...runway, authority: grant });
    expect(move.roll).toEqual({ tick: 25, permission, traffic: "clear", configuration: [] });
    expect(ground(move).eastM).toBe(859.99775);
    expect(step(move).roll).toBe(move.roll);
  });

  it("captures brake creep, moving flaps, unknown traffic and a missing grant separately", () => {
    const systems = stepSystems(runningSystems(), { flapsDeg: 10 }).state;
    const start = startTakeoff(lineup({ ...surface, parkingBrake: true }, systems));
    if (!start.ok) throw new Error(start.reason);
    const creep = step(start.state, full, 40, { ...runway, authority: null, traffic: "unknown" });
    expect(ground(creep).eastM).toBeCloseTo(859.2, 8);
    expect(creep.roll).toEqual({
      tick: 4, configuration: ["parking brake set", "flaps not up"], permission: "absent", traffic: "unknown",
    });
  });

  it("makes no climb handoff even if the airplane physically launches without permission or into traffic", () => {
    for (const conditions of [{ ...runway, authority: null }, { ...runway, traffic: "occupied" as const }]) {
      const plane = step(beginFlight("A").plane, pull, 400, conditions);
      expect(plane.release?.tick).toBe(378);
      expect(climbSnapshot(plane)).toBeNull();
    }
  });
});

describe("one surface to air transfer", () => {
  it.each([
    ["A", 378, 34.02, 34.02, 321.489],
    ["D", 323, 29.07, 34.07, 234.74025],
  ] as const)("preserves velocity, position, attitude, indication lag and energy in %s", (flight, tick, v, V, distance) => {
    const start = beginFlight(flight).plane;
    const before = step(start, pull, tick - 1);
    expect(ground(before).speedMps).toBeCloseTo(v - 0.09, 8);
    expect(before.release).toBeNull();
    const released = step(before);
    const { surface: contact, air } = released.release!;
    expect(released.release?.tick).toBe(tick);
    expect(climbSnapshot(released)).toBeNull();
    expect(contact.eastM).toBeCloseTo(field.points.line27[0] - distance, 8);
    expect(air.positionM).toEqual([contact.eastM, contact.northM, 0]);
    expect(air.groundMps).toEqual([-contact.speedMps, 0, 0]);
    expect(air.airspeedMps).toBeCloseTo(V, 8);
    expect(air.headingTrueDeg).toBe(contact.headingTrueDeg);
    expect(air.pitchDeg).toBe(contact.pitchDeg);
    expect(air.pitchDeg).toBe(9);
    expect(air.loadFactor).toBeCloseTo(V ** 2 * 14 / 16200, 9);
    expect(released.indications.tick).toBe(tick);
    expect(released.indications.gauges.airspeedKt.value).toBeLessThan(V * 3600 / 1852);
    expect(released.systems.fuelL).toBeCloseTo(trainer.ready.fuelL - tick * 0.05 * 30 / 3600, 8);
    const sample = climbSnapshot(step(released, pull, 5))!;
    expect(sample.tick).toBe(tick + 5);
    expect(sample.air.positionM[2]).toBeGreaterThan(0);
    expect(sample.air.groundMps[2]).toBeGreaterThan(0);
    expect(sample.controls).toMatchObject({ drive: 1, pitch: 1, trim: 0 });
    expect(sample.indications.tick).toBe(sample.tick);
    if (flight === "A") expect(sample.air.positionM[2]).toBeCloseTo(0.003664653, 8);
    expect(climbSnapshot(step(released, pull, 400))!.air.positionM[2]).toBeCloseTo(flight === "A" ? 49.086 : 49.337, 3);
  });

  it("raises the nose only on the first interval starting at or above the threshold", () => {
    const below = step(beginFlight("A").plane, pull, 333);
    expect(ground(below).speedMps).toBe(29.97);
    const above = step(below);
    expect(ground(above).pitchDeg).toBe(0);
    expect(ground(step(above)).pitchDeg).toBe(0.25);
  });

  it("preserves a fractional recontact without taking an extra tick or manufacturing a landing", () => {
    const release = step(beginFlight("A").plane, pull, 378);
    const before = step(release, full, 2);
    const stopped = step(before, full);
    expect(stopped.end).toMatchObject({ tick: 381, kind: "recontact", contact: { blockedBy: "recontact" } });
    expect(stopped.end?.contact?.airFraction).toBeCloseTo(0.0115283, 6);
    expect(stopped.end?.contact?.sample.positionM[2]).toBe(0);
    expect(stopped.motion).toBe(before.motion);
    expect(stopped.systems).toBe(before.systems);
    expect(step(stopped)).toBe(stopped);
    expect(climbSnapshot(stopped)).toBeNull();
  });
});

it("rejects at 20 s, ignores late roll inputs and brakes to rest over another 405 m", () => {
  const rolling = step(beginFlight("A").plane, full, 400);
  expect(ground(rolling)).toMatchObject({ speedMps: 36, eastM: 500, pitchDeg: 0 });
  const braking = step(rolling, reject);
  expect(braking.rejected).toEqual({ tick: 401, speedMps: 36, remainingM: 1398 });
  const almost = step(braking, pull, 448);
  expect(ground(almost).speedMps).toBe(0.08);
  const stopped = step(almost, full);
  expect(stopped.end).toMatchObject({ tick: 850, kind: "stopped" });
  expect(ground(stopped)).toMatchObject({ speedMps: 0, eastM: 95 });
  expect(stopped.input).toMatchObject({ throttle: 0, brake: 1 });
  expect(remainingRunwayM(ground(stopped))).toBe(993);
  expect(step(stopped)).toBe(stopped);
});

it("keeps geometry separate from approval, including a tiny alignment error and a swept edge", () => {
  const aligned = beginFlight("A").plane;
  const tiny = step(aligned, { ...full, rudder: 0.0001 }, 1);
  const lifted = step(tiny, pull, 380);
  expect(lifted.end).toMatchObject({ kind: "unsupported", reason: "alignment" });
  expect(lifted.release).toBeNull();
  const off = step(aligned, { ...full, rudder: 1 }, 400);
  expect(off.end?.kind).toBe("edge");
  expect(off.maxOffsetM).toBeGreaterThan(4);
  expect(off.maxOffsetM).toBeLessThan(15);
});

it("suspends inconsistent snapshots, unsupported wind, settings, observations and over-speed", () => {
  expect(startTakeoff({ ...lineup(), tick: 11 }).ok).toBe(false);
  expect(startTakeoff({ ...lineup(), weather: forecast(from(270, 4)) }).ok).toBe(false);
  expect(startTakeoff(lineup({ ...surface, northM: 9.6 })).ok).toBe(false);
  const start = beginFlight("A").plane;
  for (const w of [null, forecast(null), forecast(from(269.999, 5)), forecast(from(90, 5)), forecast(from(270, 5))]) {
    const next = step(start, full, 1, { ...runway, weather: w });
    expect(next.end?.kind).toBe("unsupported");
    expect(next.motion).toBe(start.motion);
  }
  for (const bad of [{ daylight: false }, { visibilitySm: 1 }, { sky: null }, { runway: null }, { altimeterInHg: 30 }]) {
    const issue = prepareWeather({ startUtcSec: 0, issues: [{ tick: 0, conditions: { ...weather, ...bad } }] });
    if (!issue.ok) throw new Error(issue.path);
    expect(startTakeoff({ ...lineup(), weather: issue.timeline[0] }).ok).toBe(false);
  }
  expect(step(start, { ...full, brake: NaN }).end?.kind).toBe("unsupported");
  expect(step(start, full, 1, { ...runway, throttleLimit: 2 }).end?.kind).toBe("unsupported");
  expect(step(start, full, 467).end).toMatchObject({ kind: "unsupported", reason: "speed" });
});

it("distinguishes throttle travel from drive with insufficient fuel", () => {
  const start = startTakeoff(lineup(surface, runningSystems({ fuelL: 0.0001 })));
  if (!start.ok) throw new Error(start.reason);
  const failed = step(start.state, full);
  expect(failed.power).toEqual({ requested: 1, applied: 1, drive: 0 });
  expect(failed.roll).toBeNull();
  expect(failed.systems.engine.kind).toBe("stopped");
});

it("cannot reuse the same authorization after an unannounced physical stop", () => {
  const rolling = step(beginFlight("A").plane, full, 80);
  const stopped = step(rolling, { ...full, throttle: 0, brake: 1 }, 90);
  expect(stopped.end?.kind).toBe("stopped");
  expect(stopped.rejected).toBeNull();
  expect(step(stopped, pull)).toBe(stopped);
});
