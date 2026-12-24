// Sector Trainer A, docs/product/flight/{trainer,field}.md. Local meters on
// dry level pavement. This interval knows nothing about routes or authority.
import { field, start, trainer, type Point } from "../fixtures/localLesson";
import { stepMs } from "../session";
import type { SystemsStep } from "../systems";

export type SurfaceState = Readonly<{
  eastM: number;
  northM: number;
  headingTrueDeg: number;
  speedMps: number;
  pitchDeg: number;
  parkingBrake: boolean;
}>;

export type SurfaceControls = Pick<SystemsStep, "drive"> & Readonly<{
  rudder: number; // Right positive
  brake: number; // Linked toes
  setParkingBrake?: boolean; // One request. Omit to retain the latch.
  pitchRateDegPerSec?: number; // Supplied by the departure or rollout model
}>;

export type SurfaceSweep = Readonly<{
  start: SurfaceState;
  durationSec: number;
  movingSec: number;
  distanceM: number;
  accelerationMps2: number; // While moving, zero speed is a hard stop
  pitchRateDegPerSec: number;
  curvatureRadPerM: number; // Steering sampled at interval start
  nosewheelDeg: number;
}>;

export type SurfaceStep =
  | Readonly<{ ok: true; state: SurfaceState; sweep: SurfaceSweep; parkingRejected: boolean }>
  | Readonly<{ ok: false; reason: "state" | "controls" | "interval" | "speed" | "pitch" | "steering" }>;

const limits = trainer.surface;
const radians = Math.PI / 180;
const wheelbase = trainer.noseWheel[0];
const cornerOffsets = [
  [trainer.noseM, -trainer.halfSpanM], [trainer.noseM, trainer.halfSpanM],
  [-trainer.tailM, trainer.halfSpanM], [-trainer.tailM, -trainer.halfSpanM],
] as const;

export function startSurface(): SurfaceState {
  const [eastM, northM] = field.points[start.place];
  return {
    eastM, northM, headingTrueDeg: start.headingTrueDeg, speedMps: start.speedMps,
    pitchDeg: trainer.ready.pitchDeg, parkingBrake: start.parkingBrake,
  };
}

function inRange(value: number, low: number, high: number) {
  return Number.isFinite(value) && value >= low && value <= high;
}

// On the straight taxi fixture, repeated additions of 0.20 m would put the
// tail past the line on tick 681. Add integer millionths only if both
// operands round-trip exactly. Do not snap the pose to a grid.
function add(value: number, change: number) {
  const a = Math.round(value * 1e6);
  const b = Math.round(change * 1e6);
  return a / 1e6 === value && b / 1e6 === change && Number.isSafeInteger(a + b)
    ? (a + b) / 1e6 : value + change;
}

function forward(heading: number): Point {
  switch (heading) {
    case 0: return [0, 1];
    case 90: return [1, 0];
    case 180: return [0, -1];
    case 270: return [-1, 0];
    default: return [Math.sin(heading * radians), Math.cos(heading * radians)];
  }
}

function along(start: SurfaceState, curvature: number, distance: number) {
  const [e, n] = forward(start.headingTrueDeg);
  // Chord at the midpoint heading. No difference of nearly equal cosines
  // or very distant turn center when the pilot barely moves the pedals.
  const half = curvature * distance / 2;
  const chord = half === 0 ? distance : distance * (Math.sin(half) / half);
  const f = chord * Math.cos(half);
  const r = chord * Math.sin(half);
  let heading = start.headingTrueDeg + 2 * half / radians;
  if (heading < 0) heading += 360;
  if (heading >= 360) heading -= 360;
  return {
    eastM: add(start.eastM, e * f + n * r),
    northM: add(start.northM, n * f - e * r),
    headingTrueDeg: heading,
  };
}

function travel(speed: number, acceleration: number, elapsed: number) {
  if (speed === 0 && acceleration <= 0) return { movingSec: 0, distanceM: 0, speedMps: 0 };
  // For exact whole milliseconds and mm/s, compute the trapezoid in those
  // units. This keeps the last braked step at rest and on the intended line.
  const ms = elapsed * 1000;
  const initial = Math.round(speed * 1000);
  const delta = acceleration * ms;
  if (initial / 1000 === speed && Number.isInteger(ms) && Number.isInteger(delta) && initial + delta >= 0) {
    return { movingSec: elapsed, distanceM: (2 * initial + delta) * ms / 2e6, speedMps: (initial + delta) / 1000 };
  }
  const stopSec = acceleration < 0 ? speed / -acceleration : Infinity;
  const movingSec = Math.min(elapsed, stopSec);
  const speedMps = elapsed >= stopSec ? 0 : Math.max(0, speed + acceleration * elapsed);
  return { movingSec, distanceM: (speed + speedMps) * movingSec / 2, speedMps };
}

function stateAt(sweep: SurfaceSweep, elapsed: number, motion: ReturnType<typeof travel>): SurfaceState {
  const { start, pitchRateDegPerSec } = sweep;
  const { distanceM, speedMps } = motion;
  return {
    ...along(start, sweep.curvatureRadPerM, distanceM), speedMps,
    pitchDeg: Math.max(0, add(start.pitchDeg, pitchRateDegPerSec * elapsed)),
    parkingBrake: start.parkingBrake,
  };
}

/** Advance one committed tick, or just the remaining fraction after contact.
 * Withhold the whole physical update on failure, including the systems step. */
export function stepSurface(state: SurfaceState, controls: SurfaceControls, tickFraction = 1): SurfaceStep {
  if (!inRange(tickFraction, 0, 1)) return { ok: false, reason: "interval" };
  const durationSec = stepMs * tickFraction / 1000;
  if (durationSec === 0) return { ok: false, reason: "interval" };
  if (!state || ![state.eastM, state.northM].every(x => Number.isFinite(x) && Number.isSafeInteger(Math.round(x * 1e6)))
    || !Number.isFinite(state.headingTrueDeg) || state.headingTrueDeg < 0 || state.headingTrueDeg >= 360
    || typeof state.parkingBrake !== "boolean") return { ok: false, reason: "state" };
  if (!inRange(state.speedMps, 0, limits.maxMps)) return { ok: false, reason: "speed" };
  if (!inRange(state.pitchDeg, 0, trainer.contact.pitchDeg[1])) return { ok: false, reason: "pitch" };
  if (!controls || !inRange(controls.drive, 0, 1) || !inRange(controls.rudder, -1, 1)
    || !inRange(controls.brake, 0, 1)
    || (controls.setParkingBrake !== undefined && typeof controls.setParkingBrake !== "boolean")) {
    return { ok: false, reason: "controls" };
  }
  const { drive, brake, rudder, setParkingBrake, pitchRateDegPerSec = 0 } = controls;
  const rate = trainer.departure.rotationDegPerSec;
  if (!inRange(pitchRateDegPerSec, -rate, rate)) return { ok: false, reason: "pitch" };
  if (state.pitchDeg > 0 || pitchRateDegPerSec > 0) {
    if (state.parkingBrake || state.speedMps === 0) return { ok: false, reason: "pitch" };
    if (rudder !== 0) return { ok: false, reason: "steering" };
  }

  const speed = state.speedMps;
  const parkingRejected = setParkingBrake === true && !state.parkingBrake && speed > 0;
  const parkingBrake = !parkingRejected && (setParkingBrake ?? state.parkingBrake);
  // The coefficients are authored in tenths. At exactly 80% drive against
  // full brakes, subtracting 0.2 and 1.4 as floats would cause motion.
  const a = (10 * limits.fullDriveMps2 * drive - 10 * limits.coastMps2
    - 10 * limits.brakeMps2 * (parkingBrake ? 1 : brake)) / 10;
  const motion = travel(speed, a, durationSec);
  const curvatureRadPerM = rudder / Math.max(limits.turnRadiusM, speed ** 2 / limits.lateralMps2);
  const sweep: SurfaceSweep = {
    start: {
      eastM: state.eastM, northM: state.northM, headingTrueDeg: state.headingTrueDeg,
      speedMps: speed, pitchDeg: state.pitchDeg, parkingBrake,
    },
    durationSec, movingSec: motion.movingSec, distanceM: motion.distanceM,
    pitchRateDegPerSec, accelerationMps2: a, curvatureRadPerM,
    nosewheelDeg: Math.atan(wheelbase * curvatureRadPerM) / radians,
  };
  const next = stateAt(sweep, durationSec, motion);
  if (next.speedMps > limits.maxMps) return { ok: false, reason: "speed" };
  if (next.pitchDeg > trainer.contact.pitchDeg[1] || (next.pitchDeg > 0 && next.speedMps === 0)) {
    return { ok: false, reason: "pitch" };
  }
  return { ok: true, state: next, sweep, parkingRejected };
}

function offset(translation: Pick<SurfaceState, "eastM" | "northM" | "headingTrueDeg">, f: number, r: number): Point {
  const [e, n] = forward(translation.headingTrueDeg);
  return [translation.eastM + f * e + r * n, translation.northM + f * n - r * e];
}

/** Query a validated sweep in elapsed time, including the stationary
 * remainder after a stop. A pitched nose never shrinks the safety envelope. */
export function surfaceAt(sweep: SurfaceSweep, elapsedFraction: number) {
  if (!inRange(elapsedFraction, 0, 1)) throw new RangeError("Outside the surface interval");
  const elapsed = elapsedFraction * sweep.durationSec;
  const state = stateAt(sweep, elapsed, travel(sweep.start.speedMps, sweep.accelerationMps2, elapsed));
  const pitch = state.pitchDeg * radians;
  return {
    state, nose: offset(state, trainer.noseM, 0), tail: offset(state, -trainer.tailM, 0),
    corners: cornerOffsets.map(([f, r]) => offset(state, f, r)) as readonly Point[],
    wheels: {
      mainsDown: true,
      left: offset(state, 0, trainer.mains[0][1]), right: offset(state, 0, trainer.mains[1][1]),
      noseDown: state.pitchDeg === 0,
      nose: offset(state, wheelbase * Math.cos(pitch), 0), noseHeightM: wheelbase * Math.sin(pitch),
    },
  } as const;
}

/** Extents over the whole rectangle between samples, [west, south, east,
 * north] in meters. An overlap is a candidate for the route model to check. */
export function sweptBounds(sweep: SurfaceSweep) {
  const { start, distanceM, curvatureRadPerM: k } = sweep;
  const end = along(start, k, distanceM);
  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity;
  function include([x, y]: Point) {
    west = Math.min(west, x);
    south = Math.min(south, y);
    east = Math.max(east, x);
    north = Math.max(north, y);
  }
  for (const [f, r] of cornerOffsets) {
    include(offset(start, f, r));
    include(offset(end, f, r));
    if (k === 0) continue;
    // Each corner's tangent is (1 − kr) forward plus kf right. Its east
    // or north derivative can vanish only at a cardinal tangent. This
    // bounded tick turns by < 1°, so at most one such point lies inside.
    const tangent = start.headingTrueDeg * radians + Math.atan2(k * f, 1 - k * r);
    const cardinal = Math.round(tangent / (Math.PI / 2)) * (Math.PI / 2);
    const distance = (cardinal - tangent) / k;
    if (distance > 0 && distance < distanceM) include(offset(along(start, k, distance), f, r));
  }
  return [west, south, east, north] as const;
}
