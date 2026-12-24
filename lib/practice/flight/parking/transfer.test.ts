import { expect, it } from "vitest";
import { observeAir, stepAir, type AirControls, type AirState } from "../dynamics";
import { calm, cruise, forecast, from, neutral } from "../dynamics/bench";
import { startIndications, stepIndications } from "../indications";
import { runningSystems, stepSystems } from "../systems";
import { practiceTouchdown } from "./fixture";
import { enterRollout, type Touchdown } from "./transfer";

const brake = { releasePitch: true, brake: 1 };
const air: AirState = {
  ...cruise, positionM: [659, 0.087, 0.02], courseTrueDeg: 270, airspeedMps: 32, pathDeg: -1, pitchDeg: 7,
};

it("keeps the precise velocity and attitude at tick end without inventing time on the wheels", () => {
  const input = practiceTouchdown();
  const result = enterRollout(input, brake);
  if (!result.ok) throw new Error(result.reason);
  expect(result.sweep).toBeNull();
  const { surface, systems, indications } = result.aircraft;
  expect(surface).toMatchObject({ pitchDeg: 7, eastM: 650, speedMps: 30, parkingBrake: false });
  expect(systems).toBe(input.systems);
  expect(indications.tick).toBe(1);
  expect(indications.gauges.verticalFpm.target).toBe(0);
  expect(indications.gauges.verticalFpm.value).toBeLessThan(-180);
  expect(indications.positionM).toEqual([650, 0]);
});

it("applies the delivered drive and headwind once while power and flap position change at contact", () => {
  const weather = forecast(from(270, 5));
  const prior = runningSystems();
  const controls = { ...neutral, drive: 0.4, pitch: 1 };
  const hit = stepAir(air, controls, weather, "approach");
  if (hit.kind !== "intersection") throw new Error(hit.kind);
  const start = observeAir(air, controls, weather, "approach");
  if (start.kind !== "airborne") throw new Error(start.reason);
  const priorIndications = startIndications({ tick: 43, motion: { kind: "air", ...start.sample }, weather, systems: prior });
  const { state: systems } = stepSystems(prior, { throttle: 0.4, flapsDeg: 20, battery: true, avionics: false });
  const input = { ...practiceTouchdown(), priorIndications, controls, systems, weather, contact: hit, tick: 44 };
  const partial = enterRollout(input, { releasePitch: true, brake: 0.5 });
  if (!partial.ok) throw new Error(partial.reason);
  const { aircraft, sweep } = partial;
  const dt = hit.remainingSec;
  const v = -hit.sample.groundMps[0];
  expect(sweep?.durationSec).toBeCloseTo(dt, 15);
  expect(aircraft.surface.northM).toBe(0.087);
  expect(aircraft.surface.eastM).toBeCloseTo(hit.sample.positionM[0] - v * dt + 0.05 * dt ** 2, 11);
  expect(aircraft.surface.speedMps).toBeCloseTo(v - 0.10 * dt, 11);
  expect(aircraft.surface.pitchDeg).toBeCloseTo(hit.sample.pitchDeg - dt * 4, 11);
  expect(aircraft.systems.fuelL).toBeCloseTo(prior.fuelL - 15.6 / 72000, 12);
  expect(aircraft.systems.flapsDeg).toBe(0.25);
  expect(aircraft.indications.gauges.flapsDeg.target).toBe(0.25);
  expect(aircraft.indications.stack.com.powered).toBe(false);
  expect(aircraft.indications.tick).toBe(44);
  expect(enterRollout({ ...input, controls: { ...controls, drive: 0.39 } }, brake).ok).toBe(false);
  expect(enterRollout({ ...input, controls: { ...controls, flapsDeg: 0.25 } }, brake).ok).toBe(false);
});

it("reproduces the documented flare, including the small positive height at step 40", () => {
  let systems = runningSystems();
  for (let t = 0; t < 80; t++) systems = stepSystems(systems, { throttle: 0.1, flapsDeg: 20 }).state;
  const controls: AirControls = { ...neutral, drive: 0.1, trim: 0.272006, pitch: 0.60, flapsDeg: 20 };
  const initial: AirState = { ...air, positionM: [711.498, 0, 2.462709], pathDeg: -3, pitchDeg: 4.798631 };
  const start = observeAir(initial, controls, calm, "approach");
  if (start.kind !== "airborne") throw new Error(start.reason);
  let current = start.sample;
  let priorIndications = startIndications({ tick: 0, systems, weather: calm, motion: { kind: "air", ...current } });
  for (let tick = 1; tick <= 40; tick++) {
    const step = stepAir(current, controls, calm, "approach");
    if (step.kind !== "airborne") throw new Error(step.kind);
    current = step.sample;
    systems = stepSystems(systems).state;
    priorIndications = stepIndications(priorIndications, { tick, systems, weather: calm, motion: { kind: "air", ...current } });
  }
  expect(current.positionM[2]).toBeGreaterThan(0);
  const contact = stepAir(current, controls, calm, "approach");
  if (contact.kind !== "intersection") throw new Error(contact.kind);
  const transfer = enterRollout({
    ...practiceTouchdown(), tick: 41, contact, controls, priorIndications, systems: stepSystems(systems).state,
  }, { releasePitch: true, brake: 0 });
  if (!transfer.ok) throw new Error(transfer.reason);
  expect(transfer.sweep?.durationSec).toBeCloseTo(0.049999778397, 11);
  expect(transfer.aircraft.surface.speedMps).toBeCloseTo(29.351094445, 8);
  expect(transfer.aircraft.surface.eastM).toBeCloseTo(648.53245, 5);
  expect(transfer.aircraft.systems.fuelL).toBeCloseTo(systems.fuelL - 8.4 / 72000, 11);
});

it("withholds stale intervals, false clearance, unsupported contacts and doubtful boundaries", () => {
  const input = practiceTouchdown();
  const { contact, weather } = input;
  const sample = (change: Partial<typeof contact.sample>) => ({ contact: { ...contact, sample: { ...contact.sample, ...change } } });
  const invalid: Partial<Touchdown>[] = [
    { tick: 0 }, { tick: 2 }, { tick: NaN }, { runway: "18" }, { authority: "unresolved" },
    { traffic: "occupied" }, { traffic: "unknown" }, { contact: { ...contact, remainingSec: 0.05 } },
    { contact: { ...contact, airFraction: NaN } }, { contact: { ...contact, blockedBy: "recontact" } },
    { weather: { ...weather, tick: 2 } }, { weather: forecast(from(274, 4)) },
    { weather: { ...weather, observation: { ...weather.observation, altimeterInHg: null } } },
    sample({ pitchDeg: 11 }), sample({ airspeedMps: 39 }), sample({ positionM: [650, 0, 0.001] }),
    sample({ groundMps: [-29, 0, -1] }), sample({ bankDeg: 0.01 }), sample({ headingTrueDeg: 90 }),
    sample({ positionM: [650, 9.6, 0] }), sample({ positionM: [-898, 0, 0] }), sample({ positionM: [894, 0, 0] }),
    { contact: { ...contact, airFraction: 0.5, remainingSec: 0.025, sample: { ...contact.sample, positionM: [-897.9, 0, 0] } } },
  ];
  for (const patch of invalid) expect(enterRollout({ ...input, ...patch }, brake).ok).toBe(false);
  expect(enterRollout(input, { ...brake, brake: -0.1 }).ok).toBe(false);
});
