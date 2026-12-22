import type { LonLat } from "../airspace";
import { measure } from "../measure";

export interface Sample {
  position: LonLat;
  time: number | null;
  elevationM: number | null;
  /** First usable sample in a new GPX segment or after a no-fix point. */
  breakBefore?: string;
}

export interface PlanPoint {
  position: LonLat;
  name: string;
}

export interface Flight {
  samples: Sample[];
  plan: PlanPoint[];
  skipped: number;
}

export interface Annotation {
  text: string;
  gap: boolean;
}

export type Notes = Record<number, Annotation>;

export const gapSeconds = 30;

export function gapReason(before: Sample, after: Sample) {
  if (after.breakBefore) return after.breakBefore;
  if (before.time === null || after.time === null) return "Time missing";
  const seconds = (after.time - before.time) / 1000;
  if (seconds <= 0) return seconds ? "Clock moved backward" : "Repeated time";
  if (seconds > gapSeconds) return `${seconds} s between samples`;
  return null;
}

/** Gaps cannot contribute an invented straight-line leg to the distance. */
export function analyzeTrack(samples: Sample[]) {
  let miles = 0;
  let legs = 0;
  const gaps: number[] = [];
  const breaks = samples.map((sample, i) => {
    if (i === 0) return null;
    const reason = gapReason(samples[i - 1], sample);
    if (reason) gaps.push(i);
    else {
      miles += measure(samples[i - 1].position, sample.position).miles;
      legs++;
    }
    return reason;
  });
  return { miles: legs ? miles : null, gaps, breaks };
}

export type Track = ReturnType<typeof analyzeTrack>;

export function planLegs(plan: PlanPoint[]) {
  return plan.slice(1).map((to, i) => {
    const from = plan[i];
    const leg = measure(from.position, to.position);
    if (leg.degreesTrue === null) throw new Error(`Plan leg ${i + 1} needs two distinct, non-opposite points.`);
    return { from, to, miles: leg.miles, course: leg.degreesTrue };
  });
}

export type Leg = ReturnType<typeof planLegs>[number];

const radians = Math.PI / 180;
const radiusNm = 6_371_008.8 / 1852; // Same spherical Earth and units as Turf in measure().

/** Project onto each finite great-circle arc. A projection beyond either
 * endpoint is outside that leg, so compare the actual endpoints instead. */
function distanceToLeg(point: LonLat, leg: Leg) {
  const start = measure(leg.from.position, point);
  if (start.degreesTrue !== null) {
    const d = start.miles / radiusNm;
    const angle = (start.degreesTrue - leg.course) * radians;
    const along = radiusNm * Math.atan2(Math.sin(d) * Math.cos(angle), Math.cos(d));
    if (along >= 0 && along <= leg.miles) {
      return radiusNm * Math.asin(Math.abs(Math.sin(d) * Math.sin(angle)));
    }
  }
  return Math.min(start.miles, measure(leg.to.position, point).miles);
}

/** A spatial comparison only. The nearest leg need not be the intended leg. */
export function nearestLeg(point: LonLat, legs: Leg[]) {
  let best: { index: number; miles: number } | null = null;
  for (const [index, leg] of legs.entries()) {
    const miles = distanceToLeg(point, leg);
    if (!best || miles < best.miles) best = { index, miles };
  }
  return best;
}

export function stamp(point: Sample) {
  return point.time === null ? "Time unavailable" :
    new Date(point.time).toISOString().replace("T", " ").replace(/(\.000)?Z$/, " UTC");
}

export function coordinates([lon, lat]: LonLat) {
  return `${Math.abs(lat).toFixed(5)}°${lat < 0 ? "S" : "N"} · ${Math.abs(lon).toFixed(5)}°${lon < 0 ? "W" : "E"}`;
}

/** Plain text, by explicit download only. Do not put coordinates in file names. */
export function formatNotes(samples: Sample[], track: Track, notes: Notes, example: boolean) {
  const rows = [
    "Sector · Flight debrief" + (example ? " · Synthetic example" : ""),
    "For review with an instructor. Track gaps are unobserved intervals.",
  ];
  for (const [i, point] of samples.entries()) {
    const note = notes[i];
    const gap = track.breaks[i];
    if (!gap && !note?.gap && !note?.text.trim()) continue;
    rows.push("", `Point ${i + 1} · ${stamp(point)}`, coordinates(point.position));
    if (gap) rows.push(`Recording gap before this point · ${gap}`);
    if (note?.gap) rows.push("Context missing");
    if (note?.text.trim()) rows.push(note.text.trim());
  }
  return rows.join("\n") + "\n";
}
