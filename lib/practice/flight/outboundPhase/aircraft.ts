import { advance, crossesShelf, reading, type Demand, type Flight } from "../airwork/flight";
import { clearances } from "../clearances";
import { cockpitSeat, commandCockpit, releaseCockpit, stepCockpit, type CockpitCommand, type CockpitState } from "../cockpit";
import { changeDeparture, departureAuthority, type Departure } from "../departureRadio";
import { stepAir } from "../dynamics";
import { groundWeather } from "../ground";
import { changeInstruments, instrumentSeat, panelReading, stepIndications, type Indications, type InstrumentCommand } from "../indications";
import { startupTicks } from "../indications/gauges";
import type { World as Ramp } from "../rampPhase/state";
import { stepMs } from "../session";
import type { SurfaceState } from "../surface";
import { stepSystems } from "../systems";
import { climbSnapshot, startTakeoff, stepTakeoff, type Takeoff } from "../takeoff";
import { canTurn, lineup } from "./lineup";

type Taxi = Pick<Flight, "tick" | "weather" | "systems" | "indications"> & { surface: SurfaceState };
type Motion =
  | { mode: "taxi"; sample: Taxi }
  | { mode: "runway"; sample: Takeoff }
  | { mode: "air"; sample: Flight };
export type Plane = Omit<CockpitState, "systems"> & Readonly<{
  vehicle: Motion;
  enteredAt: number | null;
  rollAt: number | null;
  releaseAt: number | null;
  reject: boolean;
  limited: boolean;
  leveling: boolean;
  turning: boolean;
}>;

export function transfer(ramp: Ramp): Plane {
  const { airplane: { systems, ...controls }, track, instruments } = ramp;
  return {
    ...controls, turning: false, reject: false, limited: false, leveling: false,
    enteredAt: null, rollAt: null, releaseAt: null,
    vehicle: { mode: "taxi", sample: {
      tick: track.tick, surface: track.aircraft, weather: groundWeather, indications: instruments, systems,
    } },
  };
}

export function onSurface({ vehicle }: Plane) {
  if (vehicle.mode === "taxi") return vehicle.sample.surface;
  return vehicle.mode === "runway" && vehicle.sample.motion.kind === "surface" ? vehicle.sample.motion.surface : null;
}

function hardware(p: Plane): CockpitState {
  const { look, assist, manual, pending, vehicle } = p;
  return { look, assist, manual, pending, systems: vehicle.sample.systems };
}

export function release(p: Plane): Plane {
  const { manual, look, pending } = releaseCockpit(hardware(p));
  return { ...p, manual, look, pending, turning: false, leveling: false };
}

export function adjust(p: Plane, action: InstrumentCommand): Plane {
  const v = p.vehicle;
  const indications = changeInstruments(v.sample.indications, action);
  if (indications === v.sample.indications) return p;
  function update<T extends { indications: Indications }>(s: T) { return { ...s, indications }; }
  const vehicle: Motion = v.mode === "taxi" ? { mode: v.mode, sample: update(v.sample) }
    : v.mode === "air" ? { mode: v.mode, sample: update(v.sample) } : { mode: v.mode, sample: update(v.sample) };
  return { ...p, vehicle };
}

export function pilotControl(p: Plane, command: CockpitCommand, options?: { inboundFlaps: true }) {
  const vehicle = p.vehicle, surface = onSurface(p);
  const next = commandCockpit(hardware(p), command, surface?.speedMps ?? 1);
  if (!next) return null;
  if (command.kind === "handoff") return p;
  const { pending, manual, look } = next;
  // Keep the isolated flight models' actual control domains. An unavailable
  // function can never leave a spring held. Releases are always accepted.
  for (const a of command.frame.actions) {
    if (a.kind === "hold" && (a.control === "start" || (!surface && ["brake", "rudder"].includes(a.control)))) return p;
    if (a.kind === "set" && a.control === "flapsDeg" && vehicle.mode === "air" && options?.inboundFlaps === true) continue;
    if (a.kind === "set" && a.control !== "throttle" && a.control !== "trim"
      && !(surface && a.control === "parkingBrake") && vehicle.mode !== "taxi") return p;
    if (!surface && a.kind === "set" && a.control === "parkingBrake") return p;
    if (vehicle.mode === "runway" && (a.kind === "trim" || (a.kind === "set" && a.control === "trim"))) return p;
  }
  const turning = p.turning && !command.frame.actions.some(a =>
    a.kind === "neutral" || ("control" in a && a.control === "rudder"));
  const leveling = p.leveling && !command.frame.actions.some(a =>
    a.kind === "neutral" || ("control" in a && a.control === "roll"));
  return { ...p, pending, manual, look, turning, leveling };
}

export function canSteer(p: Plane) {
  return p.vehicle.mode === "taxi" && !p.turning && !p.manual.rudder && canTurn(p.vehicle.sample.surface);
}

export function instruments(p: Plane) {
  const { sample } = p.vehicle;
  const surface = onSurface(p);
  const shown = cockpitSeat(hardware(p));
  const controls = p.reject ? { ...shown.controls, brake: 1, rudder: 0, pitch: 0 } :
    p.turning ? { ...shown.controls, rudder: -1 } :
    p.leveling && "air" in sample ? { ...shown.controls, roll: sample.controls.roll } : shown.controls;
  const reading = instrumentSeat(sample.indications);
  const indications = panelReading(reading);
  const pose = surface ? {
    positionM: [surface.eastM, surface.northM, 0] as const, headingTrueDeg: surface.headingTrueDeg,
    pitchDeg: surface.pitchDeg, bankDeg: 0,
  } : "air" in sample ? sample.air : "motion" in sample && sample.motion.kind === "air" ? sample.motion.air : null;
  return {
    surface, settings: { ...shown, controls }, reading,
    picture: indications && pose && {
      tick: sample.tick, weather: sample.weather, controls, indications,
      pose: { positionM: pose.positionM, headingTrueDeg: pose.headingTrueDeg, pitchDeg: pose.pitchDeg, bankDeg: pose.bankDeg },
    },
  };
}

export function prepareTaxi(p: Plane) {
  if (p.vehicle.mode !== "taxi") return null;
  const old = p.vehicle.sample;
  const { state, drive } = stepCockpit(hardware(p));
  const { rudder, brake, parkingBrake } = state.manual;
  const result = lineup(old.surface, { drive, rudder, brake, setParkingBrake: parkingBrake }, p.turning);
  if (!result) return null;
  const { surface, curvatureRadPerM } = result;
  const tick = old.tick + 1;
  const indications = stepIndications(old.indications, {
    tick, systems: state.systems, weather: old.weather, motion: { kind: "surface", ...surface, curvatureRadPerM },
  });
  return { ...result, sample: { tick, weather: old.weather, systems: state.systems, indications, surface } };
}

type Result = Readonly<{ plane: Plane; tower: Departure; limit: string | null; events: string[] }>;

export function enter(p: Plane, tower: Departure, move: ReturnType<typeof prepareTaxi>): Result {
  if (!move) return { plane: p, tower, limit: "Unsupported surface input. Last complete sample shown.", events: [] };
  const { sample, aligned, turning, contact27 } = move;
  const { tick, surface, systems } = sample;
  let limit = move.limit;
  const events: string[] = [];
  let plane: Plane = { ...p, vehicle: { mode: "taxi", sample }, pending: {}, turning };
  // The radio can observe physical alignment before the electrical
  // checks pass. Keep switch control at rest, never a free taxi interval
  // after alignment. A movement here consumes or disputes the roll.
  const recovering = tower.position === "aligned";
  const { entry, roll } = departureAuthority(tower);
  if (recovering && surface.speedMps > 0) {
    plane = { ...plane, rollAt: tick };
    tower = changeDeparture(tower, { kind: "roll", runway: "27" }, tick);
    events.push("First roll · " + (roll ? "takeoff" : "unresolved"));
    limit = "Roll began before electrical recovery. Review the first displacement.";
  }
  if (contact27 && p.enteredAt === null) {
    plane = { ...plane, enteredAt: tick };
    events.push(entry ? "27 boundary · " + entry : "27 boundary · Entry unresolved");
    if (!entry) limit = "Reached the protected area without confirmed entry. Review your last exchange.";
  }
  if (!recovering && plane.enteredAt !== null && !entry) limit ??= "Entry became unresolved. Review position and instructions.";
  if (systems.engine.kind !== "running") limit ??= "Engine no longer running. Review the last sample.";
  if (!contact27 && p.enteredAt !== null && surface.speedMps === 0) limit ??= "Left the supported entry.";
  if (limit || !aligned) return { plane, tower, limit, events };

  if (!recovering) {
    tower = changeDeparture(tower, { kind: "aligned", runway: "27" }, tick);
    events.push("Stopped and aligned on 27");
  }
  const { mainTicks, stack } = sample.indications;
  if (p.manual.trim !== 0 || systems.flapsDeg || systems.controls.flapsDeg) {
    limit = "This departure requires flaps up and neutral trim at alignment.";
  } else if (systems.faults.alternatorFailed) {
    limit = "Charging unavailable. This exercise requires working electrical power.";
  } else if (systems.alternatorWarning !== false || mainTicks !== startupTicks || !stack.com.powered) {
    if (!recovering) events.push("Electrical checks incomplete");
  } else {
    const start = startTakeoff(sample);
    if (!start.ok) limit = "Unsupported alignment · " + start.reason;
    else {
      plane = { ...plane, vehicle: { mode: "runway", sample: start.state } };
      if (recovering) events.push("Electrical checks restored");
    }
  }
  return { plane, tower, limit, events };
}

export function roll(p: Plane, old: Takeoff, tower: Departure, reduced: boolean): Result {
  const ref = tower.ledger.find(r => !r.retiredBy && r.instruction.scope === "movement")?.instruction.revision;
  // Checkpoints use structured clones. Select the canonical script only
  // after validating the current ledger with departureAuthority.
  const instruction = ref === "towerTakeoff" ? clearances.towerTakeoff : ref === "takeoff" ? clearances.takeoff
    : ref === "towerLineUp" ? clearances.towerLineUp : null;
  const { brake, pitch, rudder, parkingBrake } = p.manual;
  const throttle = p.pending.throttle ?? old.power.requested;
  const motion = old.motion;
  const initial = motion.kind === "surface" && parkingBrake !== motion.surface.parkingBrake
    ? { ...old, motion: { ...motion, surface: { ...motion.surface, parkingBrake } } } : old;
  const next = stepTakeoff(initial, { throttle, brake, pitch, rudder, reject: p.reject }, {
    weather: old.weather, traffic: tower.traffic,
    authority: instruction && { instruction, available: departureAuthority(tower).roll },
    throttleLimit: reduced && old.roll && old.tick - old.roll.tick >= 79 ? .25 : 1,
  });
  const tick = next.tick;
  const events: string[] = [];
  let limit = next.end?.reason ?? null;
  if (!old.roll && next.roll) {
    tower = changeDeparture(tower, { kind: "roll", runway: "27" }, tick);
    events.push("First roll · " + next.roll.permission);
    if (next.roll.permission !== "takeoff" || next.roll.traffic !== "clear") {
      limit = "Roll began without confirmed departure authority and clear traffic.";
    } else if (next.roll.configuration.length) limit = "Roll began with " + next.roll.configuration.join(", ") + ".";
  }
  const limited = p.limited || next.power.requested > next.power.applied;
  if (limited && !p.limited) {
    events.push("Limited power · " + Math.round(next.power.requested * 100)
      + "% requested, " + Math.round(next.power.applied * 100) + "% applied");
  }
  if (next.rejected && !old.rejected) {
    tower = changeDeparture(tower, { kind: "reject" }, tick);
    events.push("Pilot rejected · Idle and braking");
  }
  if (next.end?.kind === "stopped") tower = changeDeparture(tower, { kind: "stopped" }, tick);
  if (next.release && !old.release) events.push("Mains released");
  const flight = climbSnapshot(next);
  if (flight) events.push("Positive climb");
  const vehicle: Motion = flight ? { mode: "air", sample: flight } : { mode: "runway", sample: next };
  const plane = { ...p, vehicle, limited, pending: {}, rollAt: next.roll?.tick ?? null, releaseAt: next.release?.tick ?? null };
  return { plane, tower, limit, events };
}

// Use the same physical sample through transit, the local exercise and
// recovery. Only the practice step has the bounded practice-area envelope.
export function fly(p: Plane, old: Flight, tower: Departure, exercise: boolean): Result {
  return { ...stepAirborne(p, old, exercise), tower, events: [] };
}

// The cruise fixture shares the flight model without inheriting a fictional
// departure clearance or a second station. Both phases use flaps up.
type AirStep = Pick<Result, "plane" | "limit">;
export function stepAirborne(p: Plane, old: Flight, exercise: boolean): AirStep {
  const { pitch, trim } = p.manual;
  // Explicit assistance only. Use the same 20°/s model as a full manual
  // input, easing just the last step. No heading or position target.
  const fullStep = 20 * stepMs / 1000;
  const roll = p.leveling ? Math.max(-1, Math.min(1, -old.air.bankDeg / fullStep)) : p.manual.roll;
  const demand: Demand = { pitch, roll, trim, drive: p.pending.throttle ?? old.systems.controls.throttle };
  const unchanged = (limit: string): AirStep => ({ plane: p, limit });
  const update = (sample: Flight, limit: string | null): AirStep => ({
    plane: {
      ...p, vehicle: { mode: "air", sample }, pending: {},
      leveling: p.leveling && Math.abs(sample.air.bankDeg) > 1e-10,
    }, limit,
  });
  if (exercise) {
    const result = advance(old, demand);
    return result.flight === old ? unchanged(result.stop ?? "Outside exercise limits") : update(result.flight, result.stop);
  }
  const { state: systems, drive } = stepSystems(old.systems, { throttle: demand.drive });
  if (systems.engine.kind !== "running") return unchanged("Engine power unavailable");
  const { weather } = old;
  const controls = { ...demand, drive, rudder: 0, flapsDeg: 0 };
  const result = stepAir(old.air, controls, weather);
  if (result.kind !== "airborne") return unchanged(result.kind === "intersection" ? "Recontact" : result.reason);
  const air = result.sample;
  if (crossesShelf(old.air, air)) return unchanged("Practice shelf boundary");
  const tick = old.tick + 1;
  const indications = stepIndications(old.indications, { tick, systems, weather, motion: { kind: "air", ...air } });
  const sample = { tick, systems, weather, controls, air, indications };
  if (!reading(sample)) return unchanged("Required indication unavailable");
  return update(sample, air.slow ? "Low speed cue" : air.highAlpha ? "High angle of attack cue" : null);
}
