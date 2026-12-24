import { describe, expect, it } from "vitest";
import { startCom } from "../com";
import { observeAir, stepAir, type AirControls, type AirState } from "../dynamics";
import { calm, cruise, fly, forecast, from, neutral } from "../dynamics/bench";
import { coldSystems, runningSystems, stepSystems } from "../systems";
import {
  channels, instrumentLimit, instrumentSeat, panelReading, startIndications, stepIndications,
  type InstrumentFrame,
} from ".";

const level: InstrumentFrame = {
  tick: 0, motion: { kind: "air", ...fly(1) }, weather: calm,
  systems: stepSystems(runningSystems({ fuelL: 72 }), { throttle: 0.5 }).state,
};
const ramp = {
  kind: "surface" as const, eastM: -600, northM: -260, headingTrueDeg: 90, pitchDeg: 0,
  speedMps: 0, curvatureRadPerM: 0,
};

function trace(initial: AirState, c: AirControls, count: number, initialPower = c.drive) {
  const settled = { ...c, drive: initialPower };
  const first = observeAir(initial, settled, calm);
  if (first.kind !== "airborne") throw new Error(first.reason);
  let air = first.sample;
  let systems = runningSystems();
  for (let i = 0; i < 80; i++) systems = stepSystems(systems, {
    throttle: initialPower, flapsDeg: c.flapsDeg === 20 ? 20 : 0,
  }).state;
  let model = startIndications({ tick: 0, motion: { kind: "air", ...air }, systems, weather: calm });
  for (let tick = 1; tick <= count; tick++) {
    const next = stepSystems(systems, { throttle: c.drive });
    const step = stepAir(air, { ...c, drive: next.drive, flapsDeg: systems.flapsDeg }, calm);
    if (step.kind !== "airborne") throw new Error("Left flight at " + tick);
    air = step.sample;
    systems = next.state;
    model = stepIndications(model, { tick, motion: { kind: "air", ...air }, systems, weather: calm });
  }
  return { g: model.gauges, p: instrumentSeat(model).readings };
}

describe("Trainer A · indicated values from physical samples", () => {
  it("settles the level fixture, then responds to the actual flap rather than its selector", () => {
    const initial = startIndications(level);
    const panel = panelReading(instrumentSeat(initial))!;
    expect(panel).toMatchObject({
      verticalFpm: 0, pitchDeg: 3, bankDeg: 0,
      headingMagDeg: 357, compassMagDeg: 357, turnRateDegPerSec: 0, ball: 0,
      rpm: 1650, oilPsi: 55, volts: 28, alternatorWarning: false, flapsDeg: 0,
    });
    expect(panel.altitudeFtMsl).toBeCloseTo(3000, 8);
    expect(panel.airspeedKt).toBeCloseTo(87.473, 3);
    expect(panel.fuelL).toBeCloseTo(72, 3);
    const { state: systems } = stepSystems(level.systems, { flapsDeg: 10, throttle: 0.25 });
    const result = stepIndications(initial, { ...level, systems, tick: 1 });
    expect(result.gauges.flapsDeg.target).toBe(0.25);
    expect(result.gauges.flapsDeg.value).toBeCloseTo(0.02379, 5);
    expect(result.gauges.fuelL.value).toBeCloseTo(panel.fuelL! - (12 / 72000) * (1 - Math.exp(-0.1)), 10);
    expect(result.gauges.rpm.value).toBeCloseTo(1597.124, 3);
  });

  it("matches an independent 60 s steady climb with a lagging altimeter", () => {
    const { p, g } = trace({ ...cruise, pathDeg: 4, pitchDeg: 6.980512 },
      { ...neutral, drive: 0.840696, trim: 0.578245 }, 1200);
    expect(p.verticalFpm).toBeCloseTo(617.92215, 4);
    expect(p.altitudeFtMsl).toBeCloseTo(3615.08275, 4);
    expect(g.altitudeFtMsl.target).toBeCloseTo(3617.92204, 4);
    expect(p.airspeedKt).toBeCloseTo(87.47301, 4);
    expect(p.pitchDeg).toBeCloseTo(6.98051, 4);
  });

  it("crosses north by the short arc in a 20° coordinated turn, with separate heading and compass lags", () => {
    const { p, g } = trace({ ...cruise, courseTrueDeg: 350, pitchDeg: 3.513422, bankDeg: 20 },
      { ...neutral, drive: 0.539742, trim: 0.075635 }, 200);
    expect(p.bankDeg).toBe(20);
    expect(p.ball).toBe(0);
    expect(p.turnRateDegPerSec).toBeCloseTo(9.81 * Math.tan(Math.PI / 9) * 180 / Math.PI / 45, 4);
    expect(g.headingMagDeg.target).toBeCloseTo(32.46163, 4);
    expect(p.headingMagDeg).toBeCloseTo(31.66132, 4);
    expect(p.compassMagDeg).toBeCloseTo(30.30031, 4);
    const opposite = stepIndications(startIndications({ ...level, motion: { ...ramp, headingTrueDeg: 4 } }),
      { ...level, tick: 1, motion: { ...ramp, headingTrueDeg: 2 } });
    expect(opposite.gauges.headingMagDeg.value).toBeCloseTo(0.5576, 4);
  });

  it("lag is not a fault when the go-around reverses vertical speed", () => {
    const initial: AirState = {
      ...cruise, positionM: [1800, 0, 60], courseTrueDeg: 270, airspeedMps: 32, pathDeg: -3, pitchDeg: 4.798631,
    };
    const controls = { ...neutral, pitch: 0.40, drive: 1, trim: 0.272006, flapsDeg: 20 };
    const first = trace(initial, controls, 1, 0.1);
    expect(first.p.rpm).toBeCloseTo(1120, 0);
    expect(first.p.pitchDeg).toBeCloseTo(4.8449, 4);
    expect(first.g.pitchDeg.target).toBeCloseTo(5.0078, 4);
    const { p, g } = trace(initial, controls, 40, 0.1);
    expect(p.altitudeFtMsl).toBeCloseTo(291.1033, 4);
    expect(p.airspeedKt).toBeCloseTo(63.37832, 4);
    expect(p.verticalFpm).toBeCloseTo(-241.4655, 4);
    expect(g.verticalFpm.target).toBeCloseTo(13.58773, 4);
    expect(g.verticalFpm.frozen).toBe(false);
    expect(g.verticalFpm.tick).toBe(40);
  });

  it("deflects the ball away from yaw and computes forward air on the ramp", () => {
    const slip = stepIndications(startIndications(level),
      { ...level, tick: 1, motion: { kind: "air", ...fly(1, { yawOffsetDeg: 3 }, { rudder: 1 }) } });
    expect(slip.gauges.ball.target).toBe(-1);
    expect(slip.gauges.ball.value).toBeCloseTo(-0.1175, 4);
    const weather = forecast(from(270, 5));
    const taxi = (headingTrueDeg: number, speedMps: number) => instrumentSeat(startIndications({
      ...level, motion: { ...ramp, speedMps, headingTrueDeg, curvatureRadPerM: -1 / 20 }, weather,
    })).readings;
    expect(taxi(90, 12).airspeedKt).toBeNull();
    expect(taxi(270, 12).airspeedKt).toBeCloseTo(17 * 3600 / 1852);
    expect(taxi(0, 10).airspeedKt).toBeCloseTo(10 * 3600 / 1852);
    expect(taxi(90, 4).turnRateDegPerSec).toBeCloseTo(-11.45916, 4);
    expect(taxi(90, 4).altitudeFtMsl).toBe(100);
    expect(instrumentSeat(startIndications({ ...level, motion: ramp })).pitotAvailable).toBe(true);
    expect(instrumentSeat(startIndications({ ...level, motion: ramp, weather: null })).pitotAvailable).toBe(false);
  });
});

describe("sample ownership and suspension", () => {
  it("drops power immediately, seeds at 20 powered ticks and never revives a stale sample", () => {
    const isolated = stepSystems(level.systems, { battery: false }).state;
    let model = stepIndications(startIndications(level), { ...level, tick: 1, systems: isolated }, ["heading"]);
    expect(instrumentSeat(model).readings).toMatchObject({
      rpm: 1650, oilPsi: 55, headingMagDeg: null, compassMagDeg: 357, bankDeg: null, pitchDeg: null,
      turnRateDegPerSec: null, ball: null, volts: null, fuelL: null, flapsDeg: null,
    });
    expect(model.stack.com.powered).toBe(false);
    const batteryOnly = stepSystems(isolated, { battery: true, alternator: false }).state;
    const motion = { ...ramp, headingTrueDeg: 180 };
    for (let tick = 2; tick <= 20; tick++) {
      model = stepIndications(model, { ...level, motion, systems: batteryOnly, tick }, ["heading"]);
      expect(instrumentSeat(model)).toMatchObject({
        main: "starting", avionics: "starting", readings: { volts: 24, alternatorWarning: true, headingMagDeg: null },
      });
    }
    model = stepIndications(model, { ...level, motion, systems: batteryOnly, tick: 21 }, ["heading"]);
    expect(model.gauges.headingMagDeg).toMatchObject({ value: 177, tick: 21, frozen: false });
    expect(model.stack.com.powered).toBe(true);
    model = stepIndications(model, {
      ...level, motion, systems: stepSystems(batteryOnly, { avionics: false }).state, tick: 22,
    });
    expect(instrumentSeat(model)).toMatchObject({ main: "ready", avionics: "off", readings: { headingMagDeg: 177 } });
    expect(model.stack.com.powered).toBe(false);
  });

  it("keeps the pilot blind to a held heading while tracking the unfrozen response for review", () => {
    let frozen = startIndications(level), working = frozen;
    for (let tick = 1; tick <= 100; tick++) {
      const input = { ...level, tick, motion: { ...ramp, headingTrueDeg: tick / 5 } };
      working = stepIndications(working, input);
      frozen = stepIndications(frozen, input, ["heading"]);
    }
    const seat = instrumentSeat(frozen);
    expect(seat.readings.headingMagDeg).toBe(357);
    expect(frozen.gauges.headingMagDeg).toMatchObject({
      target: 17, tick: 0, value: 357, frozen: true, working: working.gauges.headingMagDeg.value,
    });
    expect(frozen.gauges.headingMagDeg.working).toBeCloseTo(16.29584, 4);
    expect(seat.readings.compassMagDeg).toBeCloseTo(15.09842, 4);
    expect(JSON.stringify(seat)).not.toMatch(/target|frozen|working|fault|positionM|tick|signal/i);
    expect(panelReading(seat)?.headingMagDeg).toBe(357);
    const released = stepIndications(frozen, { ...level, tick: 101, motion: { ...ramp, headingTrueDeg: 20 } });
    expect(released.gauges.headingMagDeg.value).toBeCloseTo(1.42398, 4);
    expect(released.gauges.headingMagDeg.tick).toBe(101);
  });

  it("follows an idle start while the mechanical oil gauge can stick independently at zero", () => {
    let systems = coldSystems();
    let normal = startIndications({ ...level, systems, motion: ramp }), stuck = normal;
    for (let tick = 1; tick <= 219; tick++) {
      systems = stepSystems(systems, {
        ignition: tick <= 20 ? "start" : "run", battery: true, alternator: true, mixture: "run", fuelValve: true,
      }).state;
      const motion = { ...ramp };
      normal = stepIndications(normal, { ...level, systems, motion, tick });
      stuck = stepIndications(stuck, { ...level, systems, motion, tick }, ["oil"]);
      if (tick === 59) expect(normal.gauges.oilPsi.value).toBeCloseTo(31.60603, 4);
    }
    expect(stuck.gauges.oilPsi).toMatchObject({ tick: 0, target: 50, value: 0, working: normal.gauges.oilPsi.value });
    expect(stuck.gauges.oilPsi.working).toBeCloseTo(49.6631, 4);
    expect(instrumentSeat(stuck).readings.rpm).toBeCloseTo(750, 4);
  });

  it("never creates a false 29.92 altitude, even during a scripted freeze", () => {
    for (const weather of [null, { ...calm, observation: { ...calm.observation, altimeterInHg: 30.01 } }]) {
      const model = stepIndications(startIndications(level), { ...level, tick: 1, weather }, ["altitude"]);
      const seat = instrumentSeat(model);
      expect(instrumentLimit(seat)).toBe("Matched pressure unavailable");
      expect(panelReading(seat)).toBeNull();
      expect(seat.readings).toMatchObject({ altitudeFtMsl: null, rpm: 1650, verticalFpm: 0 });
      expect(model.stack.com.powered).toBe(true);
      const restored = stepIndications(model, { ...level, tick: 2 });
      expect(panelReading(instrumentSeat(restored))?.altitudeFtMsl).toBeCloseTo(3000);
    }
  });

  it("rejects skipped ticks, malformed motion and contradictory power", () => {
    const s = startIndications(level);
    for (const tick of [0, 1.5, 2, Number.NaN]) expect(() => stepIndications(s, { ...level, tick })).toThrow();
    for (const motion of [{ ...ramp, pitchDeg: NaN }, { ...ramp, speedMps: -1 }, { ...ramp, headingTrueDeg: 360 }]) {
      expect(() => startIndications({ ...level, motion })).toThrow();
    }
    expect(() => startIndications({ ...level, systems: { ...level.systems, busV: 0 } })).toThrow();
    expect(() => startIndications({ ...level, systems: coldSystems() }, startCom())).toThrow();
    expect(channels).toHaveLength(13);
  });
});
