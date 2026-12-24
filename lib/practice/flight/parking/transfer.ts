// SEC-063 → 064. The caller owns landing recognition, traffic, authority
// and the full interval's energy. Retain its contact evidence on rejection.
import { observeAir, type AirControls, type Intersection } from "../dynamics";
import { contactLimit } from "../dynamics/limits";
import { field, trainer, weather as baseline } from "../fixtures/localLesson";
import { stepIndications, type Indications } from "../indications";
import { stepMs } from "../session";
import { stepSurface, type SurfaceState, type SurfaceSweep } from "../surface";
import type { TrainerSystems } from "../systems";
import type { Weather } from "../weather";

export type Touchdown = Readonly<{
  tick: number;
  contact: Intersection;
  weather: Weather;
  systems: TrainerSystems; // end of this tick
  controls: AirControls; // delivered drive and start-of-step extension
  priorIndications: Indications; // tick − 1
  runway: string;
  authority: "authorized" | "unresolved";
  traffic: "clear" | "occupied" | "unknown";
}>;
export type Aircraft = Readonly<{
  tick: number;
  weather: Weather;
  systems: TrainerSystems;
  indications: Indications;
  trim: number;
  surface: SurfaceState;
}>;
type Remainder = Readonly<{ brake: number; releasePitch: boolean }>;

const seconds = stepMs / 1000;
const { ends: [west, east], widthM } = field.strips.p27;
export function onRunway(s: SurfaceState) {
  // Aligned westbound only, including the entire safety rectangle.
  return s.headingTrueDeg === east.courseTrueDeg && Math.abs(s.northM) + trainer.halfSpanM < widthM / 2
    && s.eastM - trainer.noseM > west.threshold[0] && s.eastM + trainer.tailM < east.threshold[0];
}

function transferLimit(t: Touchdown, remainder: Remainder) {
  const { tick, contact, weather, systems, controls, priorIndications } = t;
  if (t.runway !== east.runway || t.authority !== "authorized") return "landing unresolved";
  if (t.traffic !== "clear") return "traffic unresolved";
  if (!Number.isSafeInteger(tick) || !Number.isSafeInteger(tick * stepMs) || tick < 1
    || priorIndications.tick !== tick - 1) return "inconsistent tick";
  const { sample, airFraction, remainingSec } = contact;
  if (contact.kind !== "intersection" || contact.blockedBy !== null || sample.positionM[2] !== 0
    || !(airFraction >= 0 && airFraction <= 1 && remainingSec >= 0 && remainingSec <= seconds)
    || ((remainingSec === 0) !== (airFraction === 1))
    || Math.abs(airFraction * seconds + remainingSec - seconds) > 1e-14) return "unsupported intersection";
  if (!(Number.isFinite(remainder.brake) && remainder.brake >= 0 && remainder.brake <= 1)
    || typeof remainder.releasePitch !== "boolean") return "invalid remainder controls";
  if (!weather || weather.tick > tick || weather.observation.runway !== east.runway
    || weather.view.kind !== "daylight" || weather.observation.sky !== "clear"
    || (weather.observation.visibilitySm ?? 0) < baseline.visibilitySm || weather.observation.altimeterInHg !== 29.92
    || weather.motion.kind !== "steady" || !weather.motion.windSupportsRunway27) return "unsupported weather";
  const measured = observeAir(sample, controls, weather, "approach");
  if (measured.kind !== "airborne" || contactLimit(measured.sample, "approach", true)
    || sample.headingTrueDeg !== measured.sample.headingTrueDeg
    || measured.sample.groundMps.some((v, i) => sample.groundMps[i] !== v)) return "unsupported contact";
  const { engine, flapsDeg, controls: settings } = systems;
  // A final full interval can expend the remaining fuel at its endpoint.
  const drive = controls.drive === settings.throttle && (engine.kind === "running"
    || (engine.kind === "stopped" && engine.reason === "empty-tank"));
  if ((!drive && !(engine.kind === "stopped" && controls.drive === 0))
    || priorIndications.gauges.flapsDeg.target !== controls.flapsDeg
    || !Number.isFinite(flapsDeg) || flapsDeg < 0 || flapsDeg > 20
    || (flapsDeg - controls.flapsDeg) * (settings.flapsDeg - flapsDeg) < 0
    || !(Math.abs(flapsDeg - controls.flapsDeg) <= 5 * seconds)
    || (flapsDeg !== controls.flapsDeg && observeAir(sample, { ...controls, flapsDeg }, weather, "approach").kind !== "airborne")) {
    return "inconsistent systems";
  }
}

/** Finish one verified contact interval. No re-stepping fuel or flap travel,
 * no steering during the transfer and no invented wheel time at tick end. */
export function enterRollout(input: Touchdown, remainder: Remainder):
  | { ok: true; aircraft: Aircraft; sweep: SurfaceSweep | null }
  | { ok: false; reason: string } {
  const limit = transferLimit(input, remainder);
  if (limit) return { ok: false, reason: limit };
  const { tick, systems, weather, contact: { sample, remainingSec } } = input;
  let surface: SurfaceState = {
    eastM: sample.positionM[0], northM: sample.positionM[1], headingTrueDeg: sample.headingTrueDeg,
    speedMps: -sample.groundMps[0], pitchDeg: sample.pitchDeg, parkingBrake: false,
  };
  if (!onRunway(surface)) return { ok: false, reason: "pavement limit" };
  let sweep: SurfaceSweep | null = null;
  if (remainingSec > 0) {
    const result = stepSurface(surface, {
      drive: input.controls.drive, rudder: 0, brake: remainder.brake,
      pitchRateDegPerSec: remainder.releasePitch ? -trainer.contact.lowerDegPerSec : 0,
    }, remainingSec / seconds);
    if (!result.ok || !onRunway(result.state)) return { ok: false, reason: "unsupported rollout" };
    surface = result.state;
    sweep = result.sweep;
  }
  const indications = stepIndications(input.priorIndications, {
    tick, systems, weather, motion: { kind: "surface", ...surface, curvatureRadPerM: 0 },
  });
  return { ok: true, aircraft: { tick, systems, indications, weather, surface, trim: input.controls.trim }, sweep };
}
