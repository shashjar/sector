// Trainer A rev 1 on fictional Alder Bend 27. See flight/trainer.md
// “Between models”. These are exercise boundaries, not aircraft limits.
import { clearances, type Instruction } from "../clearances";
import { observeAir, stepAir, type AirControls, type AirSample, type AirState, type Intersection } from "../dynamics";
import { loadFactor } from "../dynamics/limits";
import { field, services, start, trainer, weather as baseline } from "../fixtures/localLesson";
import { channels, startIndications, stepIndications, type Indications, type InstrumentFrame } from "../indications";
import { stepMs } from "../session";
import { stepSurface, sweptBounds, type SurfaceState } from "../surface";
import { stepSystems, type TrainerSystems } from "../systems";
import { indicatedAltitudeFt, windLimit, type Weather } from "../weather";

const { p27, p18 } = field.strips;
const [west, east] = p27.ends;
const { rotationMps, rotationDegPerSec, maxPitchDeg } = trainer.departure;
const dt = stepMs / 1000;
const halfWidth = p27.widthM / 2;
const radians = Math.PI / 180;

// Controller evidence at the instant of first movement. The host separately
// handles entry, consumes its grant once and preserves independent holds.
export type RollAuthority = Readonly<{
  instruction: Instruction;
  available: boolean;
}> | null;
export type Conditions = Readonly<{
  weather: Weather | null;
  authority: RollAuthority;
  traffic: "clear" | "occupied" | "unknown";
  throttleLimit?: number;
}>;
export type Input = Readonly<{
  throttle: number;
  pitch: number;
  brake: number;
  rudder: number;
  reject?: boolean;
}>;
type Power = Readonly<{ requested: number; applied: number; drive: number }>;
type Ground = Readonly<{ kind: "surface"; surface: SurfaceState; curvatureRadPerM: number }>;
type Air = Readonly<{ kind: "air"; air: AirSample }>;
type Snapshot = Readonly<{ tick: number; systems: TrainerSystems; indications: Indications; weather: Weather }>;
export type ClimbSnapshot = Snapshot & Readonly<{ air: AirSample; controls: AirControls }>;

export type Takeoff = Snapshot & Readonly<{
  motion: Ground | Air;
  input: Input;
  power: Power;
  roll: Readonly<{
    tick: number; permission: ReturnType<typeof permission>; configuration: ReturnType<typeof configuration>;
    traffic: Conditions["traffic"];
  }> | null;
  release: Readonly<{ tick: number; surface: SurfaceState; air: AirSample }> | null;
  rejected: Readonly<{ tick: number; speedMps: number; remainingM: number }> | null;
  maxOffsetM: number;
  crossed18: boolean; // Any surface overlap with the protected intersection.
  end: Readonly<{
    kind: "stopped" | "overrun" | "edge" | "recontact" | "unsupported";
    reason: string; tick: number;
    attempted?: AirState | SurfaceState | null;
    contact?: Intersection;
  }> | null;
}>;

function permission(authority: RollAuthority) {
  if (!authority) return "absent";
  const { instruction: ref } = authority;
  if (ref.aircraft !== start.callsign) return "other aircraft";
  if (ref.station !== services.tower.station || ref.channelKHz !== services.tower.channelKHz) return "other station";
  if (ref.actions[0] && ref.actions[0].runway !== east.runway) return "other runway";
  if (ref === clearances.towerLineUp || ref === clearances.lineUp) return "line up and wait";
  if ((ref !== clearances.takeoff && ref !== clearances.towerTakeoff) || authority.available !== true) return "unresolved";
  return "takeoff";
}

function configuration(aircraft: SurfaceState, systems: TrainerSystems) {
  const flags: string[] = [];
  if (aircraft.parkingBrake) flags.push("parking brake set");
  if (systems.flapsDeg !== 0 || systems.controls.flapsDeg !== 0) flags.push("flaps not up");
  if (systems.engine.kind !== "running") flags.push("engine stopped");
  return flags;
}

function checkWeather(weather: Weather | null, tick: number) {
  if (!weather || weather.tick > tick) return "weather unavailable";
  const limit = windLimit(weather);
  if (limit) return limit;
  if (weather.motion.kind !== "steady" || !weather.motion.windSupportsRunway27
    || weather.motion.vector[0] < 0 || weather.motion.vector[1] !== 0) return "wind alignment";
  if (indicatedAltitudeFt(weather, 0, 29.92) === null) return "pressure mismatch";
  const { runway, visibilitySm, sky } = weather.observation;
  if (runway !== east.runway || weather.view.kind !== "daylight" || visibilitySm === null
    || visibilitySm < baseline.visibilitySm || sky !== "clear") return "outside exercise conditions";
}

export function startTakeoff(input: Omit<Snapshot, "weather"> & { surface: SurfaceState; weather: Weather | null }) {
  const { tick, surface, indications, systems, weather } = input;
  const limit = checkWeather(weather, tick);
  if (!weather || limit) return { ok: false, reason: limit ?? "weather unavailable" } as const;
  if (!Number.isSafeInteger(tick * stepMs) || !Number.isSafeInteger(tick) || tick < 0
    || indications.tick !== tick || indications.positionM[0] !== surface.eastM || indications.positionM[1] !== surface.northM
    || !Number.isFinite(surface.eastM) || !Number.isFinite(surface.northM) || surface.headingTrueDeg !== east.courseTrueDeg
    || surface.speedMps !== 0 || surface.pitchDeg !== 0 || typeof surface.parkingBrake !== "boolean"
    || Math.abs(surface.northM) + trainer.halfSpanM >= halfWidth
    || surface.eastM + trainer.tailM >= east.threshold[0] || surface.eastM - trainer.noseM <= west.threshold[0]) {
    return { ok: false, reason: "unsupported lineup" } as const;
  }
  // Targets must describe this plane and this instant. Values may lag.
  const initial = startIndications({ tick, systems, weather, motion: { kind: "surface", ...surface, curvatureRadPerM: 0 } });
  if (channels.some(c => initial.gauges[c].target !== indications.gauges[c].target) || initial.volts !== indications.volts
    || systems.engine.kind === "cranking") return { ok: false, reason: "inconsistent snapshot" } as const;
  const throttle = systems.controls.throttle;
  const state: Takeoff = {
    tick, indications, systems, weather, motion: { kind: "surface", surface: { ...surface }, curvatureRadPerM: 0 },
    input: { throttle, pitch: 0, brake: 0, rudder: 0 },
    power: { requested: throttle, applied: throttle, drive: systems.engine.kind === "running" ? throttle : 0 },
    roll: null, release: null, rejected: null, crossed18: false, maxOffsetM: Math.abs(surface.northM), end: null,
  };
  return { ok: true, state } as const;
}

/** Signed distance from the forward-most point of the full rectangle.
 * The flight model carries no ground stopping distance after release. */
export function remainingRunwayM(aircraft: SurfaceState) {
  if (aircraft.headingTrueDeg === 270) return aircraft.eastM - trainer.noseM - west.threshold[0];
  const a = aircraft.headingTrueDeg * radians;
  const eastward = Math.sin(a);
  const offset = Math.min(trainer.noseM * eastward, -trainer.tailM * eastward)
    - trainer.halfSpanM * Math.abs(Math.cos(a));
  return aircraft.eastM + offset - west.threshold[0];
}

function frame(m: Ground | Air): InstrumentFrame["motion"] {
  return m.kind === "air" ? { kind: "air", ...m.air }
    : { kind: "surface", ...m.surface, curvatureRadPerM: m.curvatureRadPerM };
}

function airControls(input: Input, drive: number, flapsDeg: number): AirControls {
  return { pitch: input.pitch, roll: 0, rudder: input.rudder, trim: 0, drive, flapsDeg };
}

function suspend(s: Takeoff, reason: string, attempted?: AirState | SurfaceState | null, contact?: Intersection): Takeoff {
  return { ...s, end: { kind: contact ? "recontact" : "unsupported", reason, tick: s.tick + 1, attempted, contact } };
}

function along(surface: SurfaceState, headwindMps: number) {
  return surface.speedMps - headwindMps * Math.sin(surface.headingTrueDeg * radians);
}

function rotation(aircraft: SurfaceState, flapsDeg: number, input: Input, headwindMps: number) {
  const rotate = flapsDeg === 0 && along(aircraft, headwindMps) >= rotationMps;
  const target = rotate ? maxPitchDeg * Math.max(input.pitch, 0) : 0;
  return Math.max(-rotationDegPerSec, Math.min(rotationDegPerSec, (target - aircraft.pitchDeg) / dt));
}

function usable(command: Input) {
  const { throttle, pitch, brake, rudder, reject } = command;
  return [throttle, pitch, brake, rudder].every(Number.isFinite) && throttle >= 0 && throttle <= 1
    && brake >= 0 && brake <= 1 && Math.abs(pitch) <= 1 && Math.abs(rudder) <= 1
    && (reject === undefined || typeof reject === "boolean");
}

/** Exactly one 50 ms interval. A rejection keeps idle demand and braking
 * through the stop. A controller response never releases that latch. */
export function stepTakeoff(s: Takeoff, command: Input, conditions: Conditions): Takeoff {
  if (s.end) return s;
  const { weather, authority, traffic, throttleLimit = 1 } = conditions;
  const tick = s.tick + 1;
  const limit = checkWeather(weather, tick);
  if (limit || weather?.motion.kind !== "steady") return suspend(s, limit ?? "wind unavailable");
  const headwind = weather.motion.vector[0];
  if (s.weather.motion.kind !== "steady" || s.weather.motion.vector[0] !== headwind) return suspend(s, "changing wind");
  if (!Number.isSafeInteger(tick * stepMs) || !usable(command)
    || !Number.isFinite(throttleLimit) || throttleLimit < 0 || throttleLimit > 1) return suspend(s, "invalid input");

  let { motion, roll, release, rejected, crossed18 } = s;
  let end: Takeoff["end"] = null;
  if (command.reject && motion.kind === "surface" && !rejected) {
    const { surface } = motion;
    rejected = { tick, speedMps: surface.speedMps, remainingM: remainingRunwayM(surface) };
  }
  const input: Input = rejected ? { throttle: 0, brake: 1, pitch: 0, rudder: 0, reject: true } : { ...command };
  const applied = Math.min(input.throttle, throttleLimit);
  const { state: systems, drive } = stepSystems(s.systems, { throttle: applied });
  const power = { requested: input.throttle, applied, drive };
  const flaps = s.systems.flapsDeg;
  const controls = airControls(input, drive, flaps);
  let maxOffsetM = s.maxOffsetM;

  if (motion.kind === "surface") {
    const from = motion.surface;
    const step = stepSurface(from, {
      drive, rudder: input.rudder, brake: input.brake, pitchRateDegPerSec: rotation(from, flaps, input, headwind),
    });
    if (!step.ok) return suspend(s, step.reason);
    const { state: surface, sweep } = step;
    if (!roll && sweep.distanceM > 0) {
      roll = { tick, permission: permission(authority), configuration: configuration(from, s.systems), traffic };
    }
    const [x0, y0, x1, y1] = sweptBounds(sweep);
    crossed18 ||= x0 <= p18.protected[2] && x1 >= p18.protected[0] && y0 <= p18.protected[3] && y1 >= p18.protected[1];
    maxOffsetM = Math.max(maxOffsetM, Math.abs(surface.northM));
    motion = { kind: "surface", surface, curvatureRadPerM: sweep.curvatureRadPerM };

    if (x0 < west.threshold[0]) end = { kind: "overrun", reason: "footprint beyond runway end", tick };
    else if (y0 <= -halfWidth || y1 >= halfWidth || x1 >= east.threshold[0] || x0 === west.threshold[0]) {
      end = { kind: "edge", reason: "footprint reached pavement edge", tick };
    } else if ((roll || rejected) && surface.speedMps === 0) end = { kind: "stopped", reason: "stopped on runway", tick };
    else if (surface.pitchDeg > 0 && flaps === 0 && systems.flapsDeg === 0) {
      const candidate: AirState = {
        positionM: [surface.eastM, surface.northM, 0], airspeedMps: along(surface, headwind),
        pathDeg: 0, courseTrueDeg: surface.headingTrueDeg, pitchDeg: surface.pitchDeg, bankDeg: 0, yawOffsetDeg: 0,
      };
      if (loadFactor(candidate, 0) > 1) {
        // The surface owns this entire interval. Initialize, never advance,
        // the air model using the new pitch, speed and exact same position.
        const lifted = observeAir(candidate, controls, weather, "departure");
        if (lifted.kind === "unsupported") return suspend(s, lifted.reason, candidate);
        motion = { kind: "air", air: lifted.sample };
        release = { tick, surface, air: lifted.sample };
      }
    }
  } else {
    if (command.reject || input.brake !== 0) return suspend(s, "ground input after release");
    const next = stepAir(motion.air, controls, weather, "departure");
    if (next.kind === "unsupported") return suspend(s, next.reason, next.attempted);
    if (next.kind === "intersection") return suspend(s, "recontact", next.sample, next);
    maxOffsetM = Math.max(maxOffsetM, Math.abs(next.sample.positionM[1]));
    if (systems.flapsDeg !== flaps) {
      const checked = observeAir(next.sample, { ...controls, flapsDeg: systems.flapsDeg }, weather, "departure");
      if (checked.kind === "unsupported") return suspend(s, checked.reason, checked.attempted);
      motion = { kind: "air", air: checked.sample };
    } else motion = { kind: "air", air: next.sample };
  }
  const indications = stepIndications(s.indications, { tick, systems, weather, motion: frame(motion) });
  return { tick, systems, weather, input, indications, motion, power, roll, release, rejected, maxOffsetM, crossed18, end };
}

export function climbSnapshot(s: Takeoff): ClimbSnapshot | null {
  if (s.end || s.motion.kind !== "air" || s.motion.air.positionM[2] <= 0 || s.motion.air.groundMps[2] <= 0
    || s.roll?.permission !== "takeoff" || s.roll.traffic !== "clear" || s.roll.configuration.length) return null;
  return {
    tick: s.tick, air: s.motion.air, systems: s.systems, indications: s.indications, weather: s.weather,
    controls: airControls(s.input, s.power.drive, s.systems.flapsDeg),
  };
}
