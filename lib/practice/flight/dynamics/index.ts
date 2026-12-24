// Synthetic Trainer A, revision 1. See docs/product/flight/trainer.md.
// ENU meters above the field plane, course clockwise from true north.
// The air path, aircraft nose and track over the ground can all differ.
import { trainer } from "../fixtures/localLesson";
import type { Position } from "../projection";
import { stepMs } from "../session";
import { groundVelocity, windLimit, type Velocity, type Weather } from "../weather";
import { contactLimit, envelope, excessLoadAt, hitsRidge, loadFactor, releaseLimit, validControls, validState } from "./limits";

const radians = Math.PI / 180;
const gravity = 9.81;
const seconds = stepMs / 1000;
const wrap = (deg: number) => (deg < 0 ? deg + 360 : deg) % 360;

export type AirState = Readonly<{
  positionM: Position;
  airspeedMps: number;
  pathDeg: number;
  courseTrueDeg: number;
  pitchDeg: number;
  bankDeg: number;
  yawOffsetDeg: number;
}>;
export type AirControls = Readonly<{
  pitch: number; roll: number; rudder: number; trim: number;
  /** This interval's delivered shaft drive and start-of-step physical extension. */
  drive: number; flapsDeg: number;
}>;
export type FlightPhase = "departure" | "flight" | "approach";

export type AirSample = AirState & Readonly<{
  headingTrueDeg: number;
  headingRateDegPerSec: number;
  airMps: Velocity;
  groundMps: Velocity;
  alphaDeg: number;
  loadFactor: number;
  slow: boolean;
  highAlpha: boolean;
}>;
type Limit = NonNullable<ReturnType<typeof envelope> | ReturnType<typeof releaseLimit>>
  | "invalid state" | "invalid controls" | "wind unavailable" | "changing wind" | "gusts" | "wind limit" | "terrain";
type Unsupported = Readonly<{ kind: "unsupported"; reason: Limit; attempted: AirState | null }>;
type Airborne = Readonly<{ kind: "airborne"; sample: AirSample }>;
export type Intersection = Readonly<{
  kind: "intersection";
  sample: AirSample;
  airFraction: number;
  remainingSec: number;
  blockedBy: ReturnType<typeof contactLimit>;
}>;
export type AirStep = Airborne | Intersection | Unsupported;

function unsupported(reason: Limit, attempted: AirState | null = null): Unsupported {
  return { kind: "unsupported", reason, attempted };
}

// Copy just the state. A previous sample may also carry stale measurements.
function copyState(s: AirState): AirState {
  const { positionM, airspeedMps, pathDeg, courseTrueDeg, pitchDeg, bankDeg, yawOffsetDeg } = s;
  return Object.freeze({
    positionM: Object.freeze([...positionM] as const), airspeedMps, pathDeg, courseTrueDeg, pitchDeg, bankDeg, yawOffsetDeg,
  });
}

function courseRate(s: AirState, n: number, rudder: number) {
  return gravity * n * Math.sin(s.bankDeg * radians) / (s.airspeedMps * Math.cos(s.pathDeg * radians)) / radians
    + rudder * 1.5;
}
const yawRate = (s: AirState, rudder: number) => (3 * rudder - s.yawOffsetDeg) / 0.5;

// Only the prepared weather timeline owns wind changes and the speed limit.
function measure(state: AirState, controls: AirControls, weather: Weather | null): Airborne | Unsupported {
  if (!validState(state)) return unsupported("invalid state");
  const s = copyState(state);
  if (!validControls(controls)) return unsupported("invalid controls", s);
  if (!weather) return unsupported("wind unavailable", s);
  const issue = windLimit(weather);
  if (issue) return unsupported(issue, s);
  const limit = envelope(s, controls.flapsDeg);
  if (limit) return unsupported(limit, s);
  if (hitsRidge(s.positionM, s.positionM)) return unsupported("terrain", s);

  const { airspeedMps, pathDeg, courseTrueDeg } = s;
  const horizontal = airspeedMps * Math.cos(pathDeg * radians);
  // Exact cardinal axes keep an aligned runway transfer free of lateral drift.
  const airMps: Velocity = [
    courseTrueDeg % 180 === 0 ? 0 : horizontal * Math.sin(courseTrueDeg * radians),
    courseTrueDeg % 180 === 90 ? 0 : horizontal * Math.cos(courseTrueDeg * radians),
    airspeedMps * Math.sin(pathDeg * radians),
  ];
  const groundMps = groundVelocity(weather, airMps);
  if (!groundMps) return unsupported("wind unavailable", s);
  const alphaDeg = s.pitchDeg - pathDeg;
  const n = loadFactor(s, controls.flapsDeg);
  const sample: AirSample = Object.freeze({
    ...s, airMps: Object.freeze(airMps), groundMps: Object.freeze(groundMps),
    headingTrueDeg: wrap(courseTrueDeg + s.yawOffsetDeg),
    headingRateDegPerSec: courseRate(s, n, controls.rudder) + yawRate(s, controls.rudder),
    alphaDeg, loadFactor: n, slow: airspeedMps <= trainer.airborne.slowMps, highAlpha: alphaDeg >= 12,
  });
  return { kind: "airborne", sample };
}

function alignedWind(weather: Weather | null) {
  return weather?.motion.kind === "steady" && weather.motion.windSupportsRunway27
    && weather.motion.vector[0] >= 0 && weather.motion.vector[1] === 0;
}

/** Evaluate instantaneous truth for a paused or running bench. Only a
 * released aircraft can start a non-descending step at pavement height. */
export function observeAir(
  state: AirState, controls: AirControls, weather: Weather | null, phase: FlightPhase = "flight",
): Airborne | Unsupported {
  const result = measure(state, controls, weather);
  if (result.kind === "airborne" && result.sample.positionM[2] === 0 && result.sample.pathDeg >= 0) {
    const issue = releaseLimit(result.sample, phase, alignedWind(weather), controls.flapsDeg);
    if (issue) return unsupported(issue, result.sample);
  }
  return result;
}

/** One simultaneous Euler step. No control, state or vector from the
 * end of this interval contributes to another rate in the same step. */
function advance(s: AirSample, c: AirControls, dt: number, intersection: boolean): AirState {
  const [x, y, z] = s.positionM, [vx, vy, vz] = s.groundMps;
  const { airspeedMps: v, loadFactor: n } = s;
  const q = (v / 45) ** 2;
  const drag = 0.4 * q + 0.6 * n * n / q + 0.35 * c.flapsDeg / 20 + 0.04 * c.rudder ** 2;
  const acceleration = 2 * c.drive - drag - gravity * Math.sin(s.pathDeg * radians);
  const pathRate = gravity * (n * Math.cos(s.bankDeg * radians) - Math.cos(s.pathDeg * radians)) / v / radians;
  const demand = 3 + 9 * c.pitch + 6 * c.trim + 1.5 * (c.drive - 0.5);
  const pitchRate = Math.max(-8, Math.min(8, demand - s.pitchDeg));
  return {
    positionM: [x + vx * dt, y + vy * dt, intersection ? 0 : z + vz * dt],
    airspeedMps: v + acceleration * dt,
    pathDeg: s.pathDeg + pathRate * dt,
    courseTrueDeg: wrap(s.courseTrueDeg + courseRate(s, n, c.rudder) * dt),
    pitchDeg: s.pitchDeg + pitchRate * dt,
    bankDeg: s.bankDeg + 20 * c.roll * dt,
    yawOffsetDeg: s.yawOffsetDeg + yawRate(s, c.rudder) * dt,
  };
}

/** Call once per committed tick. Stop at ANY intersection. The sample
 * retains pre-contact vertical speed. Nothing here advances the wheels. */
export function stepAir(
  state: AirState, controls: AirControls, weather: Weather | null, phase: FlightPhase = "flight",
): AirStep {
  const current = observeAir(state, controls, weather, phase);
  if (current.kind === "unsupported") return current;
  const { sample } = current;
  const z = sample.positionM[2], vz = sample.groundMps[2];
  const endZ = z + vz * seconds;
  const crossing = vz < 0 && endZ <= 0;
  const dt = endZ < 0 ? Math.min(seconds, z / -vz) : seconds;
  const next = advance(sample, controls, dt, crossing);
  const peak = excessLoadAt(sample, next, controls.flapsDeg);
  if (peak !== null) return unsupported("load", copyState(advance(sample, controls, dt * peak, false)));
  if (hitsRidge(sample.positionM, next.positionM)) return unsupported("terrain", copyState(next));
  if (!crossing) return observeAir(next, controls, weather, phase);
  // A descending position segment can end with a nonnegative new path
  // angle. Preserve the intersection and block transfer on the measured sink.
  const result = measure(next, controls, weather);
  if (result.kind === "unsupported") return result;
  return {
    kind: "intersection", sample: result.sample, airFraction: dt / seconds, remainingSec: seconds - dt,
    blockedBy: contactLimit(result.sample, phase, alignedWind(weather)),
  };
}
