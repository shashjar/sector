import { expect, it } from "vitest";
import { indicatedAltitudeFt } from "../weather";
import { observeAir, stepAir, type AirState } from ".";
import { calm, cruise, fly, forecast, from, neutral } from "./bench";

const rad = Math.PI / 180;

it("holds the airborne fixture over the lake for 60 s without inventing energy", () => {
  const result = fly(1200);
  expect(result).toMatchObject({
    ...cruise, positionM: [-14816, -8412, 883.92], headingTrueDeg: 0, headingRateDegPerSec: 0,
    airMps: [0, 45, 0], groundMps: [0, 45, 0], alphaDeg: 3, loadFactor: 1, slow: false, highAlpha: false,
  });
  expect(indicatedAltitudeFt(calm, result.positionM[2], 29.92)).toBeCloseTo(3000, 10);
  expect(result.airspeedMps * 3600 / 1852).toBeCloseTo(87.47, 2);
});

it("trades speed for height under pull or trim and loses both under reduced drive", () => {
  const pull = fly(100, {}, { pitch: 1 / 3 });
  expect(pull).toEqual(fly(100, {}, { trim: 0.5 }));
  expect(pull.airspeedMps).toBeCloseTo(43.173641, 5);
  expect(pull.positionM[2] - 883.92).toBeCloseTo(6.957806, 5);
  expect(pull.pitchDeg).toBeCloseTo(5.982238, 5);
  expect(fly(1, pull).pitchDeg).toBeLessThan(pull.pitchDeg);
  const reduced = fly(100, {}, { drive: 0.25 });
  expect(reduced.airspeedMps).toBeCloseTo(43.020520, 5);
  expect(reduced.positionM[2] - 883.92).toBeCloseTo(-2.110006, 5);
});

it.each([
  [4, 6.980512, 0.840696, 0.578245, 2693.423172, 188.342638],
  [-3, -0.010964, 0.242470, -0.437445, 2696.299233, -141.307250],
])("tracks the constant-speed solution for a %d° path with rounded inputs", (pathDeg, pitchDeg, drive, trim, dx, dz) => {
  const result = fly(1200, { pathDeg, pitchDeg }, { drive, trim });
  expect(result.airspeedMps).toBeCloseTo(45, 4);
  expect(result.pathDeg).toBeCloseTo(pathDeg, 4);
  const altitudeChange = result.positionM[2] - 883.92;
  const north = result.positionM[1] + 11112;
  // Millimeter against the ideal path. Micrometers against the independent
  // integration of the six-decimal bench settings.
  expect(Math.abs(altitudeChange - 2700 * Math.sin(pathDeg * rad))).toBeLessThan(0.001);
  expect(Math.abs(north - 2700 * Math.cos(pathDeg * rad))).toBeLessThan(0.001);
  expect(altitudeChange).toBeCloseTo(dz, 5);
  expect(north).toBeCloseTo(dx, 5);
  expect(result.groundMps[2]).toBeCloseTo(45 * Math.sin(pathDeg * rad), 4);
});

it("needs more lift and power to sustain altitude in a bank and wraps on either side of north", () => {
  const bankDeg = 20;
  const rate = 9.81 * Math.tan(bankDeg * rad) / 45 / rad;
  for (const sense of [-1, 1]) {
    const offset = sense * -10;
    const turn = fly(200, { courseTrueDeg: offset < 0 ? 350 : 10, pitchDeg: 3.513422, bankDeg: sense * bankDeg },
      { drive: 0.539742, trim: 0.075635 });
    expect(turn.headingRateDegPerSec).toBeCloseTo(sense * rate, 4);
    expect(turn.headingTrueDeg).toBeCloseTo((360 + offset + sense * rate * 10) % 360, 4);
    expect(turn.loadFactor).toBeCloseTo(1 / Math.cos(bankDeg * rad), 5);
    expect(turn.positionM[2]).toBeCloseTo(883.92, 4);
    expect(turn.airspeedMps).toBeCloseTo(45, 4);
  }
  expect(fly(100, { bankDeg }).positionM[2] - 883.92).toBeCloseTo(-1.724265, 5);
});

it("integrates every rate from one old sample with moving flaps and rudder", () => {
  const result = fly(1, {
    airspeedMps: 40, pathDeg: -2, courseTrueDeg: 359.99, pitchDeg: 4, bankDeg: 10, yawOffsetDeg: 0.4,
  }, { drive: 0.6, trim: -0.2, pitch: 0.1, roll: 0.25, rudder: 0.5, flapsDeg: 8 });
  expect(result.positionM[0]).toBeCloseTo(-14816.000348853, 8);
  expect(result.positionM[1]).toBeCloseTo(-11110.001218376, 8);
  expect(result.positionM[2]).toBeCloseTo(883.850201007, 8);
  expect(result.airspeedMps).toBeCloseTo(39.998689808, 8);
  expect(result.pathDeg).toBeCloseTo(-1.868445931, 8);
  expect(result.courseTrueDeg).toBeCloseTo(0.174596156, 8);
  expect(result.headingTrueDeg).toBeCloseTo(0.684596156, 8);
  expect(result.yawOffsetDeg).toBeCloseTo(0.51, 8);
  expect(result.pitchDeg).toBeCloseTo(3.9425, 8);
  expect(result.bankDeg).toBeCloseTo(10.25, 8);
  expect(fly(1, {}, { pitch: 1, trim: 1 }).pitchDeg).toBe(3.4);
  expect(fly(1, {}, { pitch: -1, trim: -1 }).pitchDeg).toBe(2.6);
  expect(fly(1, { airspeedMps: 40 }, { flapsDeg: 10 }).airspeedMps)
    .toBeLessThan(fly(1, { airspeedMps: 40 }).airspeedMps);
});

it("adds the true wind exactly once, without steering the nose or changing lift", () => {
  const wind = forecast(from(270, 5));
  for (const [courseTrueDeg, east, north] of [[270, -40, 0], [90, 50, 0], [0, 5, 45], [180, 5, -45]]) {
    const s = fly(200, { courseTrueDeg }, {}, wind);
    expect(s.headingTrueDeg).toBe(courseTrueDeg);
    expect(s.groundMps).toEqual([east, north, 0]);
    expect(s.positionM).toEqual([-14816 + 10 * east, -11112 + 10 * north, 883.92]);
    expect(s.airMps).toEqual([east - 5, north, 0]);
    if (courseTrueDeg === 0) {
      expect(Math.atan2(s.groundMps[0], s.groundMps[1]) / rad).toBeCloseTo(6.34, 2);
      expect(Math.hypot(...s.groundMps)).toBeCloseTo(45.277, 3);
    }
  }
  const { positionM, groundMps, ...other } = fly(100, {}, { pitch: 1 / 3 }, wind);
  const still = fly(100, {}, { pitch: 1 / 3 });
  expect(still).toMatchObject(other);
  expect(positionM[0]).toBe(still.positionM[0] + 25);
  expect(groundMps[2]).toBe(still.groundMps[2]);
});

it("leaves the submitted state intact and ignores stale indications on a previous sample", () => {
  const positionM: [number, number, number] = [...cruise.positionM];
  const input: AirState = { ...cruise, positionM };
  const original = observeAir(input, neutral, calm);
  if (original.kind !== "airborne") throw new Error(original.reason);
  const submitted = { ...original.sample, loadFactor: 99, headingTrueDeg: 123 };
  expect(stepAir(submitted, neutral, calm)).toEqual(stepAir(input, neutral, calm));
  expect(input).toEqual(cruise);
  positionM[0] = 0;
  expect(original.sample.positionM).toEqual(cruise.positionM);
  expect(Object.isFrozen(original.sample.groundMps)).toBe(true);
});
