// Fictional Alder Bend, revision 1. Positions are meters east and north
// of the field. Each recording is a steady solution, never a pilot input.
import { solveLeg, turn } from "../../navlog";
import { observeAir, type AirControls } from "../dynamics";
import { field, weather, type Point } from "../fixtures/localLesson";
import { prepareWeather } from "../weather";

export const nm = 1852;
export const altitudeFtMsl = 3000;
export const visibilitySm = 35;
const heightM = (altitudeFtMsl - field.elevationFtMsl) * 0.3048;
export const tasMps = 45;
export const tasKt = tasMps * 3600 / nm;
export const landmarkRadiusM = 0.25 * nm;
export const exercises = ["crosswind", "calm"] as const;
export type Exercise = typeof exercises[number];
export const diversion: Point = [-11 * nm, -4 * nm]; // Chart mark D, no airport.
const { bridge, dam, quarry } = field.landmarks;
const deg = 180 / Math.PI;
const difference = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1];
const leg = difference(quarry, dam);
const lengthM = Math.hypot(...leg);
const along: Point = [leg[0] / lengthM, leg[1] / lengthM];
const right: Point = [along[1], -along[0]];
const course = Math.atan2(...along) * deg;
const controls: AirControls = { drive: 0.5, pitch: 0, roll: 0, rudder: 0, trim: 0, flapsDeg: 0 };

export function offsets(a: Point, b: Point) {
  const d = difference(a, b);
  return { alongNm: dot(d, along) / nm, rightNm: dot(d, right) / nm };
}

export function recording(exercise: Exercise) {
  if (!exercises.includes(exercise)) throw new RangeError("Unknown landmark recording");
  const wind = exercise === "calm" ? weather.wind : { kind: "directional", fromTrueDeg: 0, speedKt: 12 } as const;
  const plan = prepareWeather({ startUtcSec: 18 * 3600, issues: [{ tick: 0, conditions: { ...weather, wind, visibilitySm } }] });
  if (!plan.ok) throw new RangeError("Unsupported weather");
  const sky = plan.timeline[0];
  // Straight and level, uncorrected. At this trim the rates are zero, so
  // analytic positions also give the exact fractions between 50 ms ticks.
  const flight = observeAir({
    positionM: [...dam, heightM], courseTrueDeg: course, airspeedMps: tasMps,
    pathDeg: 0, pitchDeg: 3, bankDeg: 0, yawOffsetDeg: 0,
  }, controls, sky);
  if (flight.kind !== "airborne") throw new RangeError(flight.reason);
  const { sample } = flight;
  const velocity: Point = [sample.groundMps[0], sample.groundMps[1]];
  const at = (seconds: number): Point => [dam[0] + seconds * velocity[0], dam[1] + seconds * velocity[1]];
  // Bridge exactly left of the nose, independent of crabbing or drift.
  // Closest to the quarry instead uses the direction of ground travel.
  const abeamSec = dot(difference(bridge, dam), along) / dot(velocity, along);
  const closestSec = dot(leg, velocity) / dot(velocity, velocity);
  const abeam = at(abeamSec), nearest = at(closestSec);
  const missM = Math.hypot(...difference(nearest, quarry));
  const speedKt = Math.hypot(...velocity) * 3600 / nm;
  const headingTrue = sample.headingTrueDeg;
  const trackTrue = Math.atan2(...velocity) * deg;
  const log = solveLeg({
    course, distanceNm: lengthM / nm, tasKt, flowGph: (6 + 24 * controls.drive) / 3.785411784,
    windFrom: wind.kind === "calm" ? 0 : wind.fromTrueDeg, windKt: wind.kind === "calm" ? 0 : wind.speedKt,
  });
  if (log.kind !== "solved") throw new RangeError("Unsupported wind triangle");

  function sight(seconds: number) {
    const point = at(seconds);
    const [e, n] = difference(bridge, point);
    const relativeDeg = turn(Math.atan2(e, n) * deg, headingTrue);
    return {
      weather: sky, relativeDeg,
      pose: {
        positionM: [point[0], point[1], heightM], headingTrueDeg: headingTrue,
        pitchDeg: sample.pitchDeg, bankDeg: sample.bankDeg,
      },
    } as const;
  }

  return {
    exercise, wind, headingTrue, trackTrue, speedKt, abeam, abeamSec, nearest, closestSec,
    missM, missed: missM > landmarkRadiusM, driftNm: offsets(abeam, dam).rightNm,
    correctedHeadingTrue: log.triangle.values.heading,
    sights: [sight(0), sight(120), sight(abeamSec)],
  } as const;
}
export type Recording = ReturnType<typeof recording>;

/** Inclusive intersection with the exercise box. Check the full straight
 * segment, including a corner touch or a zero-length point. No terrain,
 * climbs or authority inferred from a level-line comparison. */
export function shelfOnLeg(start: Point, end: Point, levelFtMsl: number): boolean | null {
  if (!Number.isFinite(levelFtMsl) || [start, end].some(p =>
    !Array.isArray(p) || p.length !== 2 || !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) return null;
  const { bounds, altitudeFtMsl: [floor, ceiling] } = field.shelf;
  if (levelFtMsl < floor || levelFtMsl > ceiling) return false;
  let enter = 0, leave = 1;
  for (const axis of [0, 1]) {
    const lo = bounds[axis], hi = bounds[axis + 2];
    const change = end[axis] - start[axis];
    if (change === 0) {
      if (start[axis] < lo || start[axis] > hi) return false;
    } else {
      const a = (lo - start[axis]) / change, b = (hi - start[axis]) / change;
      enter = Math.max(enter, Math.min(a, b));
      leave = Math.min(leave, Math.max(a, b));
      if (enter > leave) return false;
    }
  }
  return true;
}
