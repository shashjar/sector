import * as z from "zod/mini";
import { field, trainer } from "../fixtures/localLesson";
import { freeze, type Immutable } from "../fixtures/localLesson/freeze";
import { stepMs } from "../session";

// Synthetic Alder Bend v1, docs/product/flight/{field,trainer,contracts}.md.
// METAR-like and navlog.ts inputs are FROM true, clockwise. Our ATIS reports
// FROM magnetic to tens. The sock and motion point downwind in true axes.
// Precision is a lesson convention pending instructor and publication review.
// Adding 360 to an already positive bearing can round a fractional crosswind
// onto the runway axis. Preserve in-range measurements exactly.
const bearing = (deg: number) => deg < 0 ? deg + 360 : deg % 360;
const maxWindKt = trainer.airborne.maxWindMps * 3600 / 1852;
const positiveKt = z.number().check(z.gt(0), z.lte(120));
const wind = z.nullable(z.union([
  z.strictObject({ kind: z.literal("calm") }),
  z.strictObject({
    kind: z.literal("directional"),
    fromTrueDeg: z.number().check(z.gte(0), z.lte(360)),
    speedKt: positiveKt, gustKt: z.optional(positiveKt),
  }).check(z.refine(w => w.gustKt === undefined || w.gustKt > w.speedKt)),
]));

const conditions = z.strictObject({
  revision: z.int().check(z.gte(1)),
  wind, daylight: z.nullable(z.boolean()), runway: z.nullable(z.enum(["27", "09", "18", "36"])),
  altimeterInHg: z.nullable(z.number().check(z.gte(25), z.lte(35), z.multipleOf(0.01))),
  visibilitySm: z.nullable(z.number().check(z.gte(0), z.lte(100))),
  sky: z.nullable(z.union([
    z.literal("clear"),
    z.strictObject({
      cover: z.enum(["few", "scattered", "broken", "overcast"]),
      baseFtAgl: z.int().check(z.gte(0), z.lte(60000)),
    }),
  ])),
  notice: z.optional(z.string().check(z.maxLength(160))),
});
const plan = z.strictObject({
  startUtcSec: z.int().check(z.gte(0), z.lt(86400)),
  // Each event is an authored broadcast issue, including deliberate reissues.
  // A new runway, observation (including loss), notice or day/night state
  // takes a new revision. Elapsed time, retuning and replay never issue one.
  issues: z.array(z.strictObject({
    tick: z.int().check(z.gte(0), z.lte(Math.floor(Number.MAX_SAFE_INTEGER / stepMs))),
    conditions,
  })).check(z.minLength(1), z.maxLength(64)),
});

type Conditions = z.infer<typeof conditions>;
type Wind = Conditions["wind"];
export type Velocity = readonly [eastMps: number, northMps: number, upMps: number];

function windReport(w: Wind) {
  if (w?.kind !== "directional") return w;
  const magnetic = bearing(w.fromTrueDeg - field.variationEastDeg);
  // North is 360 on the radio. Calm has no direction. Never derive drift
  // from the rounded value or turn a missing observation into calm.
  return {
    kind: w.kind, fromMagneticDeg: Math.round(magnetic / 10) * 10 || 360,
    speedKt: w.speedKt, gustKt: w.gustKt,
  };
}

function windsock(w: Wind) {
  if (w?.kind !== "directional") return w;
  return { kind: w.kind, towardTrueDeg: bearing(w.fromTrueDeg + 180), speedKt: w.speedKt };
}

function sameWind(a: Wind, b: Wind) {
  if (a?.kind !== "directional" || b?.kind !== "directional") return a?.kind === b?.kind;
  return a.fromTrueDeg === b.fromTrueDeg && a.speedKt === b.speedKt && a.gustKt === b.gustKt;
}

function airMotion(w: Wind, changed: boolean) {
  if (!w) return { kind: "suspend", reason: "wind unavailable" } as const;
  if (changed) return { kind: "suspend", reason: "changing wind" } as const;
  if (w.kind === "calm") return { kind: "steady", vector: [0, 0, 0], windSupportsRunway27: true } as const;
  if (w.gustKt !== undefined) return { kind: "suspend", reason: "gusts" } as const;
  if (w.speedKt > maxWindKt) return { kind: "suspend", reason: "wind limit" } as const;
  const speed = w.speedKt * 1852 / 3600;
  const radians = w.fromTrueDeg * Math.PI / 180;
  const east = w.fromTrueDeg % 180 === 0 ? 0 : -Math.sin(radians) * speed;
  const north = w.fromTrueDeg % 180 === 90 ? 0 : -Math.cos(radians) * speed;
  const vector: Velocity = [east, north, 0];
  // Trainer A supports wheel transfers on 27 only in calm or direct headwind.
  const windSupportsRunway27 = w.fromTrueDeg === field.strips.p27.ends[1].courseTrueDeg;
  return { kind: "steady", vector, windSupportsRunway27 } as const;
}

function visibility({ daylight, visibilitySm, sky }: Conditions) {
  if (daylight === null || visibilitySm === null || sky === null) return { kind: "unavailable" } as const;
  if (!daylight) return { kind: "unsupported" } as const;
  const ceiling = sky !== "clear" && (sky.cover === "broken" || sky.cover === "overcast") ? sky.baseFtAgl : null;
  return {
    kind: "daylight",
    rangeM: visibilitySm * 1609.344,
    ceilingFtMsl: ceiling === null ? null : field.elevationFtMsl + ceiling,
  } as const;
}

function snapshot(observation: Conditions, tick: number, utcSec: number, changed: boolean) {
  const { wind, revision, ...fields } = observation;
  const hh = String(Math.floor(utcSec / 3600) % 24).padStart(2, "0");
  const mm = String(Math.floor(utcSec / 60) % 60).padStart(2, "0");
  return freeze({
    tick, observation,
    report: {
      ...fields, revision, wind: windReport(wind), code: String.fromCharCode(65 + (revision - 1) % 26),
      day: Math.floor(utcSec / 86400), time: hh + mm + "Z",
    },
    sock: windsock(wind), view: visibility(observation), motion: airMotion(wind, changed),
  });
}

export type Weather = ReturnType<typeof snapshot>;
type Timeline = readonly Weather[];

/** Validate once, then sample by session tick without consulting a wall clock.
 * Each observation is complete. Null explicitly means unavailable, never inherit. */
export function prepareWeather(input: unknown): { ok: true; timeline: Timeline } | { ok: false; path: string } {
  const parsed = plan.safeParse(input);
  if (!parsed.success) return { ok: false, path: parsed.error.issues[0].path.join(".") || "weather" };
  const { startUtcSec, issues } = parsed.data;
  const timeline: Weather[] = [];
  let changed = false;
  for (const [i, { tick, conditions }] of issues.entries()) {
    if (i === 0 ? tick !== 0 : tick <= issues[i - 1].tick) return { ok: false, path: "issues." + i + ".tick" };
    if (conditions.revision !== i + 1) return { ok: false, path: "issues." + i + ".conditions.revision" };
    if (conditions.wind?.kind === "directional") conditions.wind.fromTrueDeg = bearing(conditions.wind.fromTrueDeg);
    // Compare unrounded values even if two broadcasts sound the same. An
    // interrupted flight needs a fresh model entry before applying a new wind.
    if (i && !sameWind(conditions.wind, issues[i - 1].conditions.wind)) changed = true;
    const utcSec = startUtcSec + Math.floor(tick * stepMs / 1000);
    timeline.push(snapshot(conditions, tick, utcSec, changed));
  }
  return { ok: true, timeline: Object.freeze(timeline) };
}

export function weatherAt(timeline: Timeline, tick: number): Weather | null {
  if (!Number.isSafeInteger(tick) || tick < 0) return null;
  return timeline.findLast(sample => sample.tick <= tick) ?? null;
}

/** A host can accidentally combine the observation from one step with
 * motion from another. Never use a stale calm vector to admit a transfer.
 * Compare the full, unrounded calculation, including the alignment flag. */
export function windLimit(weather: Weather) {
  const motion = weather.motion;
  if (motion?.kind === "suspend") return motion.reason;
  if (motion?.kind !== "steady" || !Array.isArray(motion.vector) || motion.vector.length !== 3
    || ![...motion.vector].every(Number.isFinite)) return "wind unavailable";
  const observed = weather.observation?.wind;
  if (observed?.kind === "directional") {
    if (![observed.speedKt, observed.fromTrueDeg].every(Number.isFinite) || observed.speedKt <= 0
      || observed.fromTrueDeg < 0 || observed.fromTrueDeg >= 360) return "wind unavailable";
  } else if (observed?.kind !== "calm") return "wind unavailable";
  const expected = airMotion(observed, false);
  if (expected.kind === "suspend") return expected.reason;
  if (expected.windSupportsRunway27 !== motion.windSupportsRunway27
    || expected.vector.some((v, i) => v !== motion.vector[i])) {
    return Math.hypot(...motion.vector) > trainer.airborne.maxWindMps ? "wind limit" : "wind unavailable";
  }
}

/** Airborne vector addition only. The windSupportsRunway27 flag describes
 * wind alignment alone. Separately check the actual runway, view, pressure,
 * aircraft state and controller record before any modeled wheel transfer. */
export function groundVelocity(weather: Weather, airMps: Velocity): Velocity | null {
  const { motion } = weather;
  if (motion.kind !== "steady" || airMps.length !== 3 || ![...airMps].every(Number.isFinite)) return null;
  return [airMps[0] + motion.vector[0], airMps[1] + motion.vector[1], airMps[2]];
}

// A matched inHg setting references mean sea level. No station pressure,
// density correction or invented reading with a mismatched setting.
export function indicatedAltitudeFt(weather: Weather, zM: number, settingInHg: number): number | null {
  if (!Number.isFinite(zM) || zM < 0 || !Number.isFinite(settingInHg) || weather.observation.altimeterInHg !== settingInHg) return null;
  const feet = field.elevationFtMsl + zM / 0.3048;
  return Number.isFinite(feet) ? feet : null;
}

/** Weather exclusion only. Projection, obstruction and actual recognition
 * remain independent. Treat the single modeled ceiling as an opaque layer. */
export function sightLimit(weather: Weather, rangeM: number, eyeZM: number, targetZM: number) {
  const { view } = weather;
  if (![rangeM, eyeZM, targetZM].every(n => Number.isFinite(n) && n >= 0)) return "unavailable";
  if (view.kind !== "daylight") return view.kind;
  if (rangeM > view.rangeM) return "beyond-range";
  if (view.ceilingFtMsl !== null && Math.max(eyeZM, targetZM) >= (view.ceilingFtMsl - field.elevationFtMsl) * 0.3048) {
    return "ceiling";
  }
  return "possible";
}

type Copy = Immutable<{ received: Weather["report"]; notes: string }>;

/** Pass the report actually received, captured at the start of this loop.
 * Show only the pilot's own words while copying. A later revision cannot edit either. */
export function copyWeather(received: Weather["report"], notes: string): Copy {
  return freeze({ received: structuredClone(received), notes });
}
