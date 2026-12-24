import { expect, it } from "vitest";
import { field } from "../fixtures/localLesson";
import { type Weather } from "../weather";
import { observeAir, stepAir, type AirState } from ".";
import { calm, cruise, forecast, from, neutral } from "./bench";

it.each<[Partial<AirState>, string]>([
  [{ airspeedMps: 27.999999 }, "airspeed"],
  [{ airspeedMps: 58.000001 }, "airspeed"],
  [{ bankDeg: 30.000001 }, "bank"],
  [{ bankDeg: -30.000001 }, "bank"],
  [{ courseTrueDeg: 360 }, "course"],
  [{ courseTrueDeg: -0.000001 }, "course"],
  [{ yawOffsetDeg: 3.000001 }, "yaw offset"],
  [{ pathDeg: 10.000001 }, "path"],
  [{ pathDeg: -10.000001 }, "path"],
  [{ pitchDeg: -8.000001 }, "pitch"],
  [{ pitchDeg: 14.000001 }, "pitch"],
  [{ pitchDeg: -3.000001 }, "angle of attack"],
  [{ pitchDeg: 14, pathDeg: -0.000001 }, "angle of attack"],
  [{ positionM: [0, 0, 1341.120001] }, "altitude"],
  [{ positionM: [0, 0, -0.000001] }, "altitude"],
  [{ airspeedMps: 28, pitchDeg: -2 }, "load"],
  [{ airspeedMps: 58 }, "load"],
])("declines %j before an input could rescue the sample", (change, reason) => {
  const state = { ...cruise, ...change };
  expect(stepAir(state, neutral, calm)).toEqual({ kind: "unsupported", reason, attempted: state });
});

it("warns at the inclusive thresholds, then reports attempted exits without clamping", () => {
  const start = { ...cruise, airspeedMps: 30, pitchDeg: 12 };
  expect(observeAir(start, neutral, calm)).toMatchObject({ sample: { slow: true, highAlpha: true } });
  expect(observeAir({ ...start, airspeedMps: 30.000001, pitchDeg: 11.999999 }, neutral, calm)).toMatchObject({
    sample: { slow: false, highAlpha: false },
  });
  expect(observeAir({ ...cruise, airspeedMps: 42 }, { ...neutral, flapsDeg: 0.25 }, calm).kind).toBe("airborne");
  expect(observeAir({ ...cruise, airspeedMps: 42.000001 }, { ...neutral, flapsDeg: 0.25 }, calm)).toMatchObject({
    kind: "unsupported", reason: "airspeed",
  });
  expect(stepAir({ ...cruise, bankDeg: 30 }, { ...neutral, roll: 1 }, calm)).toMatchObject({
    kind: "unsupported", reason: "bank", attempted: { bankDeg: 31 },
  });
  expect(stepAir({ ...cruise, airspeedMps: 28 }, { ...neutral, drive: 0 }, calm)).toMatchObject({
    kind: "unsupported", reason: "airspeed", attempted: { airspeedMps: expect.closeTo(27.980642, 5) },
  });
  const ceiling: AirState = { ...cruise, positionM: [0, 0, (4500 - field.elevationFtMsl) * 0.3048] };
  expect(stepAir(ceiling, neutral, calm).kind).toBe("airborne");
  expect(stepAir({ ...ceiling, pathDeg: 0.001 }, neutral, calm)).toMatchObject({
    kind: "unsupported", reason: "altitude",
  });
});

it("catches a load peak above 1.6 between two endpoints at 1.5999995", () => {
  const flight = { ...cruise, bankDeg: 20, pitchDeg: 7.799996 };
  const controls = { ...neutral, pitch: 0.6247066914962084, trim: 1 };
  expect(stepAir(flight, controls, calm)).toMatchObject({ kind: "unsupported", reason: "load" });
  expect(stepAir({ ...flight, pitchDeg: 7.799984 }, { ...controls, pitch: 0.6247031637944035 }, calm).kind)
    .toBe("airborne");
});

it("sweeps the conical ridge even when both 50 ms endpoints clear the summit", () => {
  const [x, y] = field.ridge.center;
  const peak = (field.ridge.peakFtMsl - field.elevationFtMsl) * 0.3048;
  const across = (z: number) => stepAir({ ...cruise, positionM: [x, y - 1, z] }, neutral, calm);
  expect(across(peak - 0.01)).toMatchObject({ kind: "unsupported", reason: "terrain" });
  expect(across(peak)).toMatchObject({ kind: "unsupported", reason: "terrain" });
  expect(across(peak + 0.000001).kind).toBe("airborne");
  const slope = (z: number) => observeAir({ ...cruise, positionM: [x + 926, y, z] }, neutral, calm);
  expect(slope(peak / 2)).toMatchObject({ kind: "unsupported", reason: "terrain" });
  expect(slope(peak / 2 + 0.000001).kind).toBe("airborne");
});

it("rejects nonfinite or malformed inputs, including a delivered power outside 0…1", () => {
  for (const key of Object.keys(neutral)) {
    expect(stepAir(cruise, { ...neutral, [key]: NaN }, calm)).toMatchObject({ reason: "invalid controls" });
  }
  for (const change of [{ pitch: 1.1 }, { trim: -2 }, { drive: -0.1 }, { drive: 1.1 }, { flapsDeg: 21 }]) {
    expect(stepAir(cruise, { ...neutral, ...change }, calm)).toMatchObject({ reason: "invalid controls" });
  }
  for (const value of [null, {}, { ...cruise, positionM: [0, 1] }, { ...cruise, pathDeg: Infinity },
    { ...cruise, positionM: [Number.MAX_VALUE, 1, 100] }, { ...cruise, positionM: [NaN, 2, 3] }]) {
    expect(stepAir(value as AirState, neutral, calm)).toEqual({
      kind: "unsupported", reason: "invalid state", attempted: null,
    });
  }
});

it("declines unknown, gusting, changed or excessive wind while honoring exact directional limits", () => {
  const wind = from(40, 5);
  const check = (weather: Weather | null, reason: string) =>
    expect(stepAir(cruise, neutral, weather)).toMatchObject({ kind: "unsupported", reason });
  check(null, "wind unavailable");
  check({ ...calm, observation: { ...calm.observation, wind: null } }, "wind unavailable");
  check({ ...calm, motion: { kind: "steady", vector: [NaN, 0, 0], windSupportsRunway27: true } }, "wind unavailable");
  // Stale motion from a calm step must not mask crosswind or excess wind.
  check({ ...forecast(wind), motion: calm.motion }, "wind unavailable");
  check({ ...forecast(from(270, 30)), motion: calm.motion }, "wind limit");
  const aligned = forecast(from(270, 5));
  if (aligned.motion.kind !== "steady") throw new Error("Expected a usable headwind");
  check({ ...aligned, motion: { ...aligned.motion, windSupportsRunway27: false } }, "wind unavailable");
  check(forecast(null), "wind unavailable");
  check(forecast(wind, from(40, 5.000001)), "changing wind");
  check(forecast({ ...wind, gustKt: 10 }), "gusts");
  check(forecast(from(270, 10.000001)), "wind limit");
  check({ ...calm, motion: { kind: "steady", vector: [100, 0, 0], windSupportsRunway27: true } }, "wind limit");
  for (let bearing = 0; bearing < 360; bearing++) {
    expect(stepAir(cruise, neutral, forecast(from(bearing, 10))).kind).toBe("airborne");
  }
});
