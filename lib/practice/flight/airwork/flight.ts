import { startCom } from "../com";
import { observeAir, stepAir, type AirControls, type AirSample, type AirState } from "../dynamics";
import { field } from "../fixtures/localLesson";
import {
  instrumentLimit, instrumentSeat, panelReading, startIndications, stepIndications, type Indications,
} from "../indications";
import { runningSystems, stepSystems, type TrainerSystems } from "../systems";
import { prepareWeather, sightLimit, type Weather } from "../weather";
import { calm } from "../weather/fixtures";

// A committed physical sample. A future departure needs a navigated
// transition to the practice area before this isolated lesson can start.
export type Flight = Readonly<{
  tick: number; air: AirSample; systems: TrainerSystems; weather: Weather;
  controls: AirControls; indications: Indications;
}>;

export const targetFt = 3300;
export const lessonTicks = 2400;
const height = (ft: number) => (ft - field.elevationFtMsl) * 0.3048;

export function overDam(): Flight {
  const timeline = prepareWeather(calm);
  if (!timeline.ok) throw new Error(timeline.path);
  const weather = timeline.timeline[0];
  const controls = { throttle: 0.5 };
  // Settle the running fixture at cruise, then assign the specified stores
  // at the beginning of tick zero. Preparation takes no flight time.
  const systems = { ...stepSystems(runningSystems(), controls).state, fuelL: 72 };
  const settings = { pitch: 0, roll: 0, rudder: 0, trim: 0, drive: controls.throttle, flapsDeg: 0 };
  const start = observeAir({
    positionM: [...field.landmarks.dam, height(3000)], airspeedMps: 45,
    pathDeg: 0, courseTrueDeg: 0, pitchDeg: 3, bankDeg: 0, yawOffsetDeg: 0,
  }, settings, weather);
  if (start.kind !== "airborne") throw new Error(start.reason);
  const air = start.sample;
  const indications = startIndications({
    tick: 0, motion: { kind: "air", ...air }, systems, weather,
  }, startCom("cruise"));
  return { tick: 0, air, systems, weather, indications, controls: settings };
}

function inArea({ positionM: [x, y, z] }: AirState) {
  const [left, bottom, right, top] = field.practice.bounds;
  const [low, high] = field.practice.altitudeFtMsl;
  return x >= left && x <= right && y >= bottom && y <= top && z >= height(low) && z <= height(high);
}

// Intersect the entire step with the closed shelf. Two endpoints outside
// can still cut a corner. Boundary decisions use unrounded geometry.
export function crossesShelf(start: AirState, end: AirState) {
  const [left, bottom, right, top] = field.shelf.bounds;
  const [low, high] = field.shelf.altitudeFtMsl;
  let first = 0, last = 1;
  const slabs = [[left, right], [bottom, top], [height(low), height(high)]];
  for (const [i, [min, max]] of slabs.entries()) {
    const a = start.positionM[i], delta = end.positionM[i] - a;
    if (!delta) {
      if (a < min || a > max) return false;
    } else {
      const t = (min - a) / delta, u = (max - a) / delta;
      first = Math.max(first, Math.min(t, u));
      last = Math.min(last, Math.max(t, u));
      if (last < first) return false;
    }
  }
  return true;
}

export function outside(flight: Flight) {
  const { air, weather } = flight;
  return sightLimit(weather, 0, air.positionM[2], air.positionM[2]) === "possible";
}

export type Demand = Pick<AirControls, "pitch" | "roll" | "drive" | "trim">;
type Step = { flight: Flight; stop: null } | { flight: Flight; stop: string; attempted: AirState | null };

export function advance(old: Flight, demand: Demand): Step {
  const reject = (stop: string, attempted: AirState | null = null): Step => ({ flight: old, stop, attempted });
  const limit = instrumentLimit(instrumentSeat(old.indications));
  if (limit || old.weather.observation.altimeterInHg !== 29.92) return reject(limit ?? "Matched pressure unavailable");
  if (!outside(old)) return reject("Outside reference unavailable");
  if (!inArea(old.air)) return reject("Outside the practice area");
  if (![demand.drive, demand.pitch, demand.roll, demand.trim].every(Number.isFinite)
    || demand.drive < 0 || demand.drive > 1) return reject("Unsupported control input");
  if (old.systems.flapsDeg !== 0 || old.systems.controls.flapsDeg !== 0) return reject("Only flaps up supported");
  const engine = stepSystems(old.systems, { throttle: demand.drive });
  if (engine.state.engine.kind !== "running") return reject("Engine power unavailable");
  const controls: AirControls = { ...demand, drive: engine.drive, rudder: 0, flapsDeg: 0 };
  const result = stepAir(old.air, controls, old.weather);
  if (result.kind === "unsupported") return reject("Model limit · " + result.reason, result.attempted);
  if (result.kind === "intersection") return reject("Surface contact", result.sample);
  const air = result.sample;
  if (!inArea(air)) return reject("Practice area boundary", air);
  if (crossesShelf(old.air, air)) return reject("Practice shelf boundary", air);
  const tick = old.tick + 1;
  const indications = stepIndications(old.indications, {
    tick, motion: { kind: "air", ...air }, systems: engine.state, weather: old.weather,
  });
  const flight = { tick, air, systems: engine.state, weather: old.weather, indications, controls };
  if (!outside(flight)) return reject("Outside reference unavailable", air);
  if (!reading(flight)) return reject("Required instrument unavailable", air);
  if (air.slow || air.highAlpha) return {
    flight, stop: air.slow ? "Low speed cue" : "High angle of attack cue", attempted: air,
  };
  return { flight, stop: null };
}

export function reading(flight: Flight) {
  const { tick, controls, indications, air } = flight;
  const p = panelReading(instrumentSeat(indications));
  if (!p || p.airspeedKt === null || p.headingMagDeg === null || p.pitchDeg === null || p.bankDeg === null) {
    return null;
  }
  return {
    tick, altitude: p.altitudeFtMsl, speed: p.airspeedKt, vertical: p.verticalFpm, heading: p.headingMagDeg,
    pitch: p.pitchDeg, bank: p.bankDeg, rpm: p.rpm, ball: p.ball, power: controls.drive, trim: controls.trim,
    pull: controls.pitch, roll: controls.roll,
    // The visible scene uses the physical pose. Never replace lagged gauges
    // with these values in the scan, the trend detector or the debrief.
    pose: { positionM: air.positionM, headingTrueDeg: air.headingTrueDeg, pitchDeg: air.pitchDeg, bankDeg: air.bankDeg },
  };
}
export function sample(flight: Flight) {
  const point = reading(flight);
  if (!point) throw new Error("Airwork requires the supported flight instruments");
  return point;
}
export type Sample = ReturnType<typeof sample>;
