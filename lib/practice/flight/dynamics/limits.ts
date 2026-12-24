import { field, trainer } from "../fixtures/localLesson";
import type { Position } from "../projection";
import type { AirState, AirSample, AirControls, FlightPhase } from ".";

const { airborne, contact, mains } = trainer;
const { p27 } = field.strips;
const [west, east] = p27.ends;
const ridgeHeightM = (field.ridge.peakFtMsl - field.elevationFtMsl) * 0.3048;
const ceilingM = (4500 - field.elevationFtMsl) * 0.3048;
const between = (x: number, [lo, hi]: readonly [number, number]) => x >= lo && x <= hi;

export function validControls(c: AirControls) {
  return c && [c.pitch, c.roll, c.rudder, c.trim].every(n => Number.isFinite(n) && Math.abs(n) <= 1)
    && Number.isFinite(c.drive) && between(c.drive, [0, 1])
    && Number.isFinite(c.flapsDeg) && between(c.flapsDeg, [0, 20]);
}

export function validState(s: AirState) {
  return s && Array.isArray(s.positionM) && s.positionM.length === 3
    && [...s.positionM, s.airspeedMps, s.pathDeg, s.courseTrueDeg, s.pitchDeg, s.bankDeg, s.yawOffsetDeg]
      .every(Number.isFinite)
    && s.positionM.every(x => Math.abs(x) <= Number.MAX_SAFE_INTEGER);
}

export function envelope(s: AirState, flapsDeg: number) {
  if (!between(s.airspeedMps, airborne.airspeedMps) || (flapsDeg > 0 && s.airspeedMps > 42)) return "airspeed";
  if (s.courseTrueDeg < 0 || s.courseTrueDeg >= 360) return "course";
  if (Math.abs(s.yawOffsetDeg) > 3) return "yaw offset";
  if (Math.abs(s.bankDeg) > airborne.maxBankDeg) return "bank";
  if (Math.abs(s.pathDeg) > 10) return "path";
  if (!between(s.pitchDeg, [-8, 14])) return "pitch";
  if (!between(s.pitchDeg - s.pathDeg, [-3, 14])) return "angle of attack";
  if (!between(s.positionM[2], [0, ceilingM])) return "altitude";
  if (!between(loadFactor(s, flapsDeg), [0.2, 1.6])) return "load";
}

export function loadFactor(s: AirState, flapsDeg: number) {
  return (s.airspeedMps / 45) ** 2 * (s.pitchDeg - s.pathDeg + 5 + 3 * flapsDeg / 20) / 8;
}

// Along the Euler segment n is proportional to V² L, with L linear in alpha.
// Its derivative has the sign of 2 dV L + V dL. A maximum can hide between
// valid endpoints only where that expression changes from positive to negative.
export function excessLoadAt(s: AirSample, end: AirState, flapsDeg: number) {
  const v = s.airspeedMps, lift = s.alphaDeg + 5 + 3 * flapsDeg / 20;
  const dv = end.airspeedMps - v, dl = end.pitchDeg - end.pathDeg - s.alphaDeg;
  if (dv * dl >= 0) return null;
  const t = -(2 * dv * lift + v * dl) / (3 * dv * dl);
  return t > 0 && t < 1 && ((v + t * dv) / 45) ** 2 * (lift + t * dl) / 8 > 1.6 ? t : null;
}

// A 50 ms straight segment can pierce both sides of the peak between samples.
// At height z the cone occupies the disk of radius R(1 - z/H) when z <= H.
// Minimize horizontal distance squared minus radius squared on that interval.
export function hitsRidge(from: Position, to: Position) {
  const { center, radiusM } = field.ridge;
  const x = from[0] - center[0], y = from[1] - center[1];
  const dx = to[0] - from[0], dy = to[1] - from[1];
  if (Math.min(from[2], to[2]) > ridgeHeightM || Math.abs(x) > radiusM + Math.abs(dx)
    || Math.abs(y) > radiusM + Math.abs(dy)) return false;
  const r = radiusM * (1 - from[2] / ridgeHeightM);
  const dr = radiusM * (from[2] - to[2]) / ridgeHeightM;
  const start = from[2] > ridgeHeightM ? -r / dr : 0;
  const end = to[2] > ridgeHeightM ? -r / dr : 1;
  const a = dx * dx + dy * dy - dr * dr;
  const intersects = (t: number) => Math.hypot(x + t * dx, y + t * dy) <= Math.max(0, r + t * dr);
  if (intersects(start) || intersects(end)) return true;
  if (a <= 0) return false;
  const t = (r * dr - x * dx - y * dy) / a;
  return t > start && t < end && intersects(t);
}

// Physical limits only. Even both mains inside the strip says nothing about
// recognition, clearance, traffic, the rest of the footprint or a safe exit.
function alignment(s: AirSample, windSupportsRunway27: boolean) {
  if (!windSupportsRunway27) return "wind alignment";
  if (s.courseTrueDeg !== east.courseTrueDeg || s.bankDeg !== 0 || s.yawOffsetDeg !== 0
    || s.groundMps[1] !== 0) return "alignment";
  const [x, y] = s.positionM;
  if (x < west.threshold[0] || x > east.threshold[0]
    || mains.some(([, right]) => Math.abs(y + right) > p27.widthM / 2)) return "off runway";
}

export function releaseLimit(s: AirSample, phase: FlightPhase, windSupportsRunway27: boolean, flapsDeg: number) {
  if (phase !== "departure" || flapsDeg !== 0 || s.pitchDeg <= 0
    || (s.pathDeg === 0 && (s.loadFactor <= 1 || s.pitchDeg > trainer.departure.maxPitchDeg))) return "invalid release";
  return alignment(s, windSupportsRunway27);
}

export function contactLimit(s: AirSample, phase: FlightPhase, windSupportsRunway27: boolean) {
  if (phase === "departure") return "recontact";
  if (phase !== "approach") return "unexpected contact";
  const sink = -s.groundMps[2];
  if (sink <= 0 || sink > contact.maxSinkMps) return "contact sink";
  if (!between(s.airspeedMps, contact.airspeedMps)) return "contact airspeed";
  if (!between(s.pitchDeg, contact.pitchDeg)) return "contact pitch";
  return alignment(s, windSupportsRunway27) ?? null;
}
