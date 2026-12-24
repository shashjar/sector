// Fictional chart plane in metres east and north of Alder Bend. The
// public points locate landmarks, never the airplane. All positions
// including diverted branches use the same fixed frame.
import { solveLeg } from "../../navlog";
import type { Checkpoint } from "../../route";
import { field, type Point } from "../fixtures/localLesson";
import { freeze } from "../fixtures/localLesson/freeze";
import { landmarkRadiusM } from "../pilotage";
import { stepMs } from "../session";
import { mill, origin } from "./copper/field";

export const nm = 1852;
export type Destination = "alder" | "copper";
export type Fix = "viaduct" | "quarry" | "southFork" | "mill";
type Landmark = Pick<Checkpoint, "name" | "reason"> & { point: Point };
const { dam, quarry } = field.landmarks;
export const sites = freeze({
  dam: { name: "Dam", reason: "Supplied cruise start", point: dam },
  viaduct: { name: "Viaduct", reason: "Recheck track before turning for the quarry", point: [dam[0], dam[1] + 5400] },
  quarry: { name: "Quarry", reason: "Report to Alder Bend Tower", point: quarry },
  southFork: { name: "South Fork", reason: "Recheck position before continuing toward Mill", point: [-8 * nm, -14 * nm] },
  mill: { name: "Mill", reason: "Report to Copper Lake Tower", point: mill },
} as const satisfies Record<Fix | "dam", Landmark>);
export const routes = freeze({ alder: ["viaduct", "quarry"], copper: ["southFork", "mill"] } as const);

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const station = (d: Destination): Point => d === "alder" ? [0, 0] : origin;
export function stationRange(point: Point, d: Destination) {
  return distance(point, station(d));
}
function course(a: Point, b: Point) {
  const value = Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI;
  return (value + 360) % 360;
}
export function bearing(point: Point, d: Destination) {
  const distanceNm = stationRange(point, d) / nm;
  const degreesTrue = distanceNm ? course(point, station(d)) : null;
  return {
    distanceNm, degreesTrue,
    magnetic: degreesTrue === null ? null : (degreesTrue + 360 - field.variationEastDeg) % 360,
  };
}

// Reference only. Steady, level 45 m/s with 18 L/h. A turn, a climb,
// taxi and a reserve cannot be silently charged as straight cruise.
export function forecast(from: Point, fix: Fix) {
  const to = sites[fix].point;
  const distanceNm = distance(from, to) / nm;
  const degreesTrue = course(from, to);
  const literPerGal = 3.785411784;
  const solved = solveLeg({
    distanceNm, course: degreesTrue, tasKt: 45 * 3600 / nm, windFrom: 0, windKt: 0, flowGph: 18 / literPerGal,
  });
  if (solved.kind !== "solved") return null;
  const { minutes, heading, fuelGal } = solved.triangle.values;
  return { degreesTrue, magnetic: (heading + 360 - field.variationEastDeg) % 360, distanceNm, minutes, fuelL: fuelGal * literPerGal };
}

export type Observation = Readonly<{
  tick: number;
  point: Point;
  fuelL: number;
  distanceM: number;
}>;
export type Estimate = Readonly<{
  fix: Fix;
  eastNm: number;
  northNm: number;
  minutes: number;
  fuelL: number;
}>;
export type Mark = Readonly<{ fix: Fix; seen: boolean }>;
type When<T> = T & Readonly<{ tick: number }>;
type Evidence<T> = Readonly<{ input: When<T>; sample: Observation }>;
type Leg = Readonly<{
  fix: Fix;
  closest: Observation;
  rangeM: number;
  passed: boolean;
}>;
type Plan = Readonly<{
  destination: Destination;
  start: Observation;
  first: Leg;
  second: Leg;
  complete: boolean;
}>;
export type Log = Readonly<{
  now: Observation;
  plan: Plan;
  previous: Plan | null;
  decision: { tick: number; reason: string } | null;
  estimates: readonly Evidence<Estimate>[];
  marks: readonly Evidence<Mark>[];
  track: readonly Observation[];
}>;

function route(destination: Destination, start: Observation): Plan {
  const [one, two] = routes[destination];
  function leg(fix: Fix): Leg {
    return { fix, closest: start, rangeM: distance(start.point, sites[fix].point), passed: false };
  }
  return { destination, start, first: leg(one), second: leg(two), complete: false };
}

export function beginLog(tick: number, point: Point, fuelL: number, destination: Destination = "alder"): Log {
  const now = { tick, point, fuelL, distanceM: 0 };
  return { now, plan: route(destination, now), previous: null, decision: null, estimates: [], marks: [], track: [now] };
}

export function divert(log: Log, reason: string): Log {
  if (log.decision || typeof reason !== "string" || !reason.trim() || reason.length > 320) return log;
  return {
    ...log, previous: log.plan, plan: route("copper", log.now), decision: { tick: log.now.tick, reason },
    track: log.track.at(-1) === log.now ? log.track : [...log.track, log.now],
  };
}

export function estimate(log: Log, value: Estimate): Log {
  const { fix, eastNm, northNm, minutes, fuelL } = value;
  if (log.estimates.length >= 24 || !routes[log.plan.destination].some(point => point === fix)
    || ![eastNm, northNm, minutes, fuelL].every(Number.isFinite)
    || Math.abs(eastNm) > 100 || Math.abs(northNm) > 100 || minutes < 0 || minutes > 120 || fuelL < 0 || fuelL > 100) return log;
  const input = { fix, eastNm, northNm, minutes, fuelL, tick: log.now.tick };
  return { ...log, estimates: [...log.estimates, { input, sample: log.now }] };
}

export function mark(log: Log, value: Mark): Log {
  const { fix, seen } = value;
  if (log.marks.length >= 24 || typeof seen !== "boolean" || !routes[log.plan.destination].some(point => point === fix)) return log;
  const input = { fix, seen, tick: log.now.tick };
  return { ...log, marks: [...log.marks, { input, sample: log.now }] };
}

// Use the closest committed sample. At 45 m/s the samples are 2.25 m
// apart. A learner mark is not a position measurement and cannot move
// this timestamp. Passing the perpendicular alone is no sighting.
function measure(leg: Leg, start: Point, now: Observation): Leg {
  const point = sites[leg.fix].point;
  const rangeM = distance(point, now.point);
  const passed = leg.passed || (now.point[0] - point[0]) * (point[0] - start[0])
    + (now.point[1] - point[1]) * (point[1] - start[1]) >= 0;
  if (rangeM < leg.rangeM) return { ...leg, rangeM, closest: now, passed };
  return leg.passed === passed ? leg : { ...leg, passed };
}

export function measureLog(log: Log, tick: number, point: Point, fuelL: number): Log {
  const { now: before, plan, track } = log;
  const now = { tick, point, fuelL, distanceM: before.distanceM + distance(before.point, point) };
  // The second leg starts at the closest first pass. A sample on the
  // way to that pass cannot count as the closest second-leg position.
  // Follow the entire first visit to the reporting point, then close the
  // log there. The pattern or taxi cannot repair an earlier miss.
  const arrived = plan.second.rangeM <= landmarkRadiusM;
  const first = arrived ? plan.first : measure(plan.first, plan.start.point, now);
  const target = sites[plan.second.fix].point;
  const complete = plan.complete || (arrived && distance(now.point, target) > landmarkRadiusM);
  const second = complete ? plan.second : first.closest === now
    ? { ...plan.second, closest: now, rangeM: distance(now.point, target), passed: false }
    : measure(plan.second, sites[first.fix].point, now);
  const same = first === plan.first && second === plan.second && complete === plan.complete;
  return {
    ...log, now, plan: same ? plan : { ...plan, first, second, complete },
    track: tick - track.at(-1)!.tick >= 200 && track.length < 512 ? [...track, now] : track,
  };
}

export function submitted(log: Log) {
  return {
    destination: log.plan.destination, decision: log.decision,
    estimates: log.estimates.map(item => item.input), marks: log.marks.map(item => item.input),
  };
}

function difference(from: Observation, to: Observation) {
  return {
    minutes: (to.tick - from.tick) * stepMs / 60_000, fuelL: from.fuelL - to.fuelL,
    distanceNm: (to.distanceM - from.distanceM) / nm,
  };
}
export function reviewNavigation(log: Log) {
  const plans = log.previous ? [log.previous, log.plan] : [log.plan];
  const legs = plans.flatMap(plan => [plan.first, plan.second].map(leg => {
    const first = leg === plan.first;
    const from = first ? plan.start : plan.first.closest;
    const within = leg.rangeM <= landmarkRadiusM;
    const passed = leg.passed || (first && plan.second.rangeM <= landmarkRadiusM);
    const observed = (within || passed) && leg.closest.tick > from.tick ? difference(from, leg.closest) : null;
    return {
      destination: plan.destination, fix: leg.fix, closest: leg.closest, missNm: leg.rangeM / nm,
      from, observed, forecast: forecast(first ? plan.start.point : sites[plan.first.fix].point, leg.fix),
      status: within ? "within" : passed ? "missed" : plan === log.previous ? "discontinued" : "open",
      station: bearing(leg.closest.point, plan.destination),
    } as const;
  }));
  return {
    legs, elapsed: difference(plans[0].start, log.now), last: log.now,
    track: log.track.at(-1) === log.now ? log.track : [...log.track, log.now],
    estimates: log.estimates.map(({ input, sample }) => {
      const leg = legs.find(l => l.fix === input.fix)!;
      const observed = leg.status === "within" && leg.closest.tick >= sample.tick ? difference(sample, leg.closest) : null;
      return { ...input, sample, observed, errorNm: distance(sample.point, [input.eastNm * nm, input.northNm * nm]) / nm };
    }),
    marks: log.marks.map(({ input, sample }) =>
      ({ ...input, sample, rangeNm: distance(sample.point, sites[input.fix].point) / nm })),
  };
}
