import { clearances, type Instruction } from "../clearances";
import { observeAir, stepAir, type AirControls, type AirState, type Intersection } from "../dynamics";
import { field, weather as baseline } from "../fixtures/localLesson";
import { channels, startIndications, stepIndications, type Indications } from "../indications";
import { stepMs } from "../session";
import { stepSystems, type TrainerSystems } from "../systems";
import type { ClimbSnapshot } from "../takeoff";
import { windLimit, type Weather } from "../weather";
import { insideStrip, measureRoute, type Route } from "./geometry";

export type Flight = ClimbSnapshot;
export type Conditions = Readonly<{
  // Supplied by the host. Never infer a clearance from a call, a reported
  // position, an empty-looking runway or a previous circuit.
  authority: Readonly<{ instruction: Instruction } & (
    | { available: boolean; disputed?: false }
    | { available: false; disputed: true }
  )> | null;
  traffic: "clear" | "occupied" | "unknown";
  withdrawn: boolean;
}>;
export type Touchdown = Readonly<{
  tick: number;
  contact: Intersection;
  weather: Weather;
  systems: TrainerSystems;
  controls: AirControls;
  priorIndications: Indications;
  runway: string;
  authority: "authorized" | "unresolved";
  traffic: Conditions["traffic"];
}>;
export type Input = Readonly<{
  throttle: number;
  pitch: number;
  roll: number;
  trim: number;
  rudder: number;
  flapsDeg: 0 | 10 | 20;
  goAround?: boolean;
}>;

type Permission = "none" | "land" | "disputed" | "unavailable" | "withdrawn" | "closed";
type End =
  | { kind: "unsupported"; reason: string; attempted: AirState | null }
  | { kind: "intersection"; tick: number; contact: Intersection; reason: string | null; transfer: Touchdown | null };

export type Pattern = Readonly<{
  /** Last completed airborne interval. A split step belongs to end.transfer. */
  flight: Flight;
  route: Route;
  permission: Permission;
  traffic: Conditions["traffic"];
  identified: string | null;
  going: Readonly<{ tick: number; heightM: number }> | null;
  end: End | null;
}>;

const runway = field.pattern.runway;

function snapshotLimit(f: Flight) {
  const { tick, weather, controls, air, systems, indications } = f;
  if (!Number.isSafeInteger(tick) || tick < 0 || !Number.isSafeInteger((tick + 1) * stepMs)
    || indications.tick !== tick) return "inconsistent tick";
  if (!weather || weather.tick > tick || windLimit(weather) || weather.motion.kind !== "steady"
    || !weather.motion.windSupportsRunway27 || weather.motion.vector[0] < 0 || weather.motion.vector[1] !== 0
    || weather.observation.runway !== runway || weather.observation.altimeterInHg !== 29.92
    || weather.view.kind !== "daylight" || weather.observation.sky !== "clear"
    || (weather.observation.visibilitySm ?? 0) < baseline.visibilitySm) return "unsupported weather";
  if (systems.engine.kind !== "running" || systems.controls.throttle !== controls.drive
    || systems.flapsDeg !== controls.flapsDeg) return "inconsistent controls";
  const measured = observeAir(air, controls, weather, "approach");
  if (measured.kind !== "airborne" || air.positionM[2] <= 0) return "unsupported entry";
  const s = measured.sample;
  if (s.headingTrueDeg !== air.headingTrueDeg || s.headingRateDegPerSec !== air.headingRateDegPerSec
    || s.alphaDeg !== air.alphaDeg || s.loadFactor !== air.loadFactor
    || s.slow !== air.slow || s.highAlpha !== air.highAlpha
    || s.airMps.some((v, i) => v !== air.airMps[i] || s.groundMps[i] !== air.groundMps[i])) {
    return "inconsistent motion";
  }
  const expected = startIndications({ tick, systems, weather, motion: { kind: "air", ...s } });
  if (channels.some(c => expected.gauges[c].target !== indications.gauges[c].target)
    || expected.volts !== indications.volts || expected.positionM.some((v, i) => v !== indications.positionM[i])) {
    return "inconsistent instruments";
  }
}

function permission(state: Pattern, current: Conditions): Permission {
  if (state.going || state.end) return "closed";
  if (state.permission === "withdrawn" || current.withdrawn !== false) return "withdrawn";
  if (state.permission === "unavailable") return "unavailable";
  // A request for confirmation suspends only an already active grant.
  // Contact while disputed is unresolved. A separate withdrawal, an
  // ambiguous input or loss of final/traffic closes this circuit.
  const wasActive = state.permission === "land" || state.permission === "disputed";
  const held = current.authority?.disputed;
  if (held !== undefined && held !== false) {
    return held === true && wasActive && current.authority?.instruction === clearances.land
      && current.authority.available === false && current.traffic === "clear" && state.route.leg === "final"
      ? "disputed" : "withdrawn";
  }
  const available = current.authority?.instruction === clearances.land && current.authority.available === true;
  if (available && current.traffic === "clear" && state.route.leg === "final") return "land";
  if (wasActive) return "withdrawn";
  // A one-shot offer missed off final cannot become available by waiting.
  // Distinguish it from a clearance that was actually received and lost.
  return available ? "unavailable" : "none";
}

/** Apply a new observation even between controls, including whilst paused.
 * A withdrawn or used grant cannot be restored within this exercise. */
export function supply(state: Pattern, current: Conditions): Pattern {
  if (state.end) return state;
  const next = permission(state, current);
  return next === state.permission && state.traffic === current.traffic
    ? state : { ...state, permission: next, traffic: current.traffic };
}

export function startPattern(flight: Flight, current: Conditions) {
  const reason = snapshotLimit(flight);
  if (reason) return { ok: false, reason } as const;
  const route = measureRoute({ leg: "joining" }, flight.air, flight.air, flight.tick, false);
  const state = supply({
    flight, route, permission: "none", traffic: "unknown", identified: null, going: null, end: null,
  }, current);
  return { ok: true, state } as const;
}

export function identify(state: Pattern, answer: string | null): Pattern {
  if (state.end || state.going) return state;
  return { ...state, identified: answer };
}

function contactResult(
  state: Pattern, contact: Intersection, systems: TrainerSystems, controls: AirControls,
): Pattern {
  const { flight, permission, identified, traffic } = state;
  const tick = flight.tick + 1;
  const reason = state.going ? "contact during go-around" : contact.blockedBy
    ?? (!insideStrip(contact.sample) ? "aircraft footprint outside runway"
    : traffic !== "clear" ? "traffic unresolved"
    : permission !== "land" ? "landing authority unresolved"
    : identified !== runway ? "runway not identified" : null);
  const transfer: Touchdown | null = reason === null ? {
    tick, contact, systems, controls, weather: flight.weather, priorIndications: flight.indications,
    runway, authority: "authorized", traffic,
  } : null;
  return { ...state, permission: "closed", end: { kind: "intersection", tick, contact, reason, transfer } };
}

/** One 50 ms interval. Withdrawals and the pilot's decision to go around
 * take precedence over contact, even if impact is within this step. */
export function stepPattern(previous: Pattern, input: Input, current: Conditions): Pattern {
  if (previous.end) return previous;
  let state = supply(previous, current);
  const old = state.flight;
  const stop = (reason: string, attempted: AirState | null = null): Pattern => ({
    ...state, permission: "closed", end: { kind: "unsupported", reason, attempted },
  });
  if (input?.goAround && !state.going) {
    state = { ...state, permission: "closed", going: { tick: old.tick, heightM: old.air.positionM[2] } };
  }
  if (!input || ![0, 10, 20].includes(input.flapsDeg) || !Number.isFinite(input.throttle)
    || input.throttle < 0 || input.throttle > 1
    || (input.goAround !== undefined && typeof input.goAround !== "boolean")) return stop("invalid input");
  const power = stepSystems(old.systems, { throttle: input.throttle, flapsDeg: input.flapsDeg });
  const systems = power.state;
  // An exact last interval still delivered its full drive. The surface
  // handoff can own its remaining fraction even when the tank ends empty.
  if (systems.engine.kind !== "running" && power.fuelDepletedAt !== 1) return stop("engine power unavailable");
  const controls: AirControls = {
    drive: power.drive, flapsDeg: old.systems.flapsDeg, pitch: input.pitch,
    roll: input.roll, trim: input.trim, rudder: input.rudder,
  };
  const { weather } = old;
  const result = stepAir(old.air, controls, weather, "approach");
  if (result.kind === "unsupported") return stop(result.reason, result.attempted);
  const endControls = { ...controls, flapsDeg: systems.flapsDeg };
  const end = controls.flapsDeg === systems.flapsDeg ? result : observeAir(result.sample, endControls, weather, "approach");
  if (end.kind === "unsupported") return stop(end.reason, result.sample);
  if (result.kind === "intersection") return contactResult(state, result, systems, controls);
  if (systems.engine.kind !== "running") return stop("engine power unavailable", result.sample);
  const air = end.sample;
  const tick = old.tick + 1;
  const indications = stepIndications(old.indications, { tick, weather, systems, motion: { kind: "air", ...air } });
  const flight: Flight = { tick, weather, systems, controls: endControls, air, indications };
  const route = measureRoute(state.route, old.air, air, tick, !!state.going);
  return supply({ ...state, flight, route }, current);
}

export function touchdown(state: Pattern) {
  return state.end?.kind === "intersection" ? state.end.transfer : null;
}

export function climbSnapshot(state: Pattern): Flight | null {
  const { air } = state.flight;
  return state.going && !state.end && air.positionM[2] > 0 && air.groundMps[2] > 0
    && !air.slow && !air.highAlpha ? state.flight : null;
}
