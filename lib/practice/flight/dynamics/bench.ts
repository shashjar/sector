// Test inputs for the independent checks in docs/product/flight/trainer.md.
import { field, weather } from "../fixtures/localLesson";
import { prepareWeather, type Weather } from "../weather";
import { stepAir, type AirControls, type AirSample, type AirState, type FlightPhase } from ".";

export const cruise: AirState = {
  positionM: [...field.landmarks.dam, 883.92], airspeedMps: 45, pathDeg: 0, courseTrueDeg: 0,
  pitchDeg: 3, bankDeg: 0, yawOffsetDeg: 0,
};
export const neutral: AirControls = { drive: 0.5, pitch: 0, roll: 0, rudder: 0, trim: 0, flapsDeg: 0 };
export const from = (fromTrueDeg: number, mps: number) => ({
  kind: "directional" as const, fromTrueDeg, speedKt: mps * 3600 / 1852,
});

export function forecast(...winds: Weather["observation"]["wind"][]) {
  const issues = winds.map((wind, tick) => ({ tick, conditions: { ...weather, wind, revision: tick + 1 } }));
  const plan = prepareWeather({ startUtcSec: 0, issues });
  if (!plan.ok) throw new Error(plan.path);
  return plan.timeline.at(-1)!;
}
export const calm = forecast(weather.wind);

export function fly(
  ticks: number, start: Partial<AirState> = {}, controls: Partial<AirControls> = {},
  weather = calm, phase: FlightPhase = "flight",
): AirSample {
  const c = { ...neutral, ...controls };
  let sample: AirSample | undefined;
  for (let i = 1; i <= ticks; i++) {
    const step = stepAir(sample ?? { ...cruise, ...start }, c, weather, phase);
    if (step.kind === "unsupported") throw new Error(i + ": " + step.reason);
    if (step.kind === "intersection") throw new Error("Intersection at " + i);
    sample = step.sample;
  }
  if (!sample) throw new Error("Missing sample");
  return sample;
}
