// A crew-flown trace for the private decision exercise. Only commanded
// segments advance. Every point, turn and stop comes from the surface solver.
import { foxtrotStop } from "../clearances";
import { field, trainer, type Point } from "../fixtures/localLesson";
import { contact } from "../ground-route/measure";
import { stepIndications } from "../indications";
import { stepMs } from "../session";
import { stepSurface, surfaceAt, sweptBounds, type SurfaceControls, type SurfaceState, type SurfaceSweep } from "../surface";
import { stepSystems } from "../systems";
import { onRunway, type Aircraft } from "./transfer";

export type Exit = "D" | "E";
export type Stand = "park" | "alternate";
const { points, links, turnRadiusM } = field;
const { coastMps2, brakeMps2, taxiMps } = trainer.surface;
const seconds = stepMs / 1000;
const quarter = turnRadiusM * Math.PI / 2;
export const stands = { park: points.park, alternate: [points.park[0] - 24, points.park[1]] } as const;
export const exitTurn = { D: links.d27.turns[0], E: links.e27.turns[0] };
export const joinTurn = { D: links.dF.turns[0], E: links.eF.turns[0] };
export const exitStop = { D: points.dClear, E: points.eClear };

export function at(s: SurfaceState, point: Point, heading: number) {
  return Math.hypot(s.eastM - point[0], s.northM - point[1]) <= 0.1
    && Math.abs(s.headingTrueDeg - heading) <= 0.05 && s.pitchDeg === 0;
}

export function stoppedExit({ state, corners }: ReturnType<typeof surfaceAt>): Exit | null {
  if (state.speedMps !== 0 || corners.length !== 4) return null;
  for (const way of ["D", "E"] as const) {
    const [center, line] = field.holds[way === "D" ? "d27" : "e27"].line;
    if (at(state, exitStop[way], 180) && corners.every(([x, y]) =>
      y < line - 1e-8 && y >= joinTurn[way][0][1] && Math.abs(x - center) <= field.taxiwayWidthM / 2)) return way;
  }
  return null;
}

type Turn = Readonly<{ startM: number; direction: -1 | 1 }>;
type Plan = Readonly<{
  area: "runway" | "exit" | "taxi";
  targetM: number;
  turns: readonly Turn[];
  finish: "approach" | "pass" | "rolling" | "stop" | "brake";
  slowMps2?: number;
}>;
const straight = { turns: [] } as const;
export const plans = {
  rollout(s: SurfaceState, way: Exit, pass: boolean): Plan {
    return {
      area: "runway", ...straight, targetM: s.eastM - exitTurn[way][0][0],
      finish: pass ? "pass" : "approach", slowMps2: way === "D" ? 0.52 : 0.8,
    };
  },
  leave(s: SurfaceState, way: Exit): Plan {
    const [entry, , out] = exitTurn[way];
    const startM = s.eastM - entry[0];
    const line = field.holds[way === "D" ? "d27" : "e27"].line[1];
    return {
      area: "exit", targetM: startM + quarter + out[1] + s.northM - (line + 1),
      turns: [{ startM, direction: -1 }], finish: "rolling",
    };
  },
  clear(s: SurfaceState, way: Exit): Plan {
    return { area: "exit", ...straight, targetM: s.northM - exitStop[way][1], finish: "stop" };
  },
  south(s: SurfaceState, way: Exit): Plan {
    return { area: "taxi", ...straight, targetM: s.northM - joinTurn[way][0][1], finish: "rolling" };
  },
  west(way: Exit, wrong: boolean): Plan {
    // A left input here has no authored continuation. Brake immediately
    // through the first 5 m on the wrong heading and preserve the deviation.
    return {
      area: "taxi", targetM: quarter + joinTurn[way][2][0] - foxtrotStop[0],
      turns: [{ startM: 0, direction: wrong ? -1 : 1 }], finish: wrong ? "brake" : "stop",
    };
  },
  home(s: SurfaceState, stand: Stand): Plan {
    const [first, last] = links.fHome.turns;
    const one = s.eastM - first[0][0];
    const two = one + quarter + first[2][1] - last[0][1];
    return {
      area: "taxi", targetM: two + quarter + stands[stand][0] - last[2][0], finish: "stop",
      turns: [{ startM: one, direction: -1 }, { startM: two, direction: -1 }],
    };
  },
  brake(area: Plan["area"]): Plan {
    return { area, ...straight, targetM: Infinity, finish: "brake" };
  },
};

// Speed management belongs only to this supplied trace. Anticipate the
// exit and leave the pilot the turn. A passed exit can never be reversed.
function demand(s: SurfaceState, plan: Plan, leftM: number) {
  const v = s.speedMps;
  if (plan.finish === "pass") return { throttle: 0, brake: 0 };
  if (plan.finish === "brake") return { throttle: 0, brake: 1 };
  if (plan.finish === "approach" && v > taxiMps) {
    const slowing = Math.min(plan.slowMps2!, (v - taxiMps) / seconds);
    return slowing < coastMps2 ? { throttle: (coastMps2 - slowing) / trainer.surface.fullDriveMps2, brake: 0 }
      : { throttle: 0, brake: (slowing - coastMps2) / brakeMps2 };
  }
  // Enter the stop at about 8 m. Use the measured remaining distance,
  // including any fraction after an arc, and hold the computed pressure.
  if (plan.finish === "stop" && leftM <= 8) {
    return { throttle: 0, brake: (v * v / (2 * leftM) - coastMps2) / brakeMps2 };
  }
  return { throttle: v < taxiMps - 1e-8 ? 0.60 : 0.10, brake: 0 };
}

function steering(turns: readonly Turn[], distance: number) {
  for (const turn of turns) {
    if (distance < turn.startM) return { rudder: 0, boundary: turn.startM, next: turn.direction };
    if (distance < turn.startM + quarter) return { rudder: turn.direction, boundary: turn.startM + quarter, next: 0 };
  }
  return { rudder: 0, boundary: Infinity, next: 0 };
}

function split(s: SurfaceState, pedal: ReturnType<typeof steering>, controls: SurfaceControls, distance: number) {
  const full = stepSurface(s, controls);
  if (!full.ok || s.parkingBrake) return null;
  const beforeM = pedal.boundary - distance;
  if (full.sweep.distanceM <= beforeM) return { surface: full.state, pieces: [full.sweep] };
  // The authored tangents are separated by at least 20 m. Steering
  // changes at most once in a tick, with one engine and energy update.
  const v = s.speedMps;
  const end = Math.sqrt(v ** 2 + 2 * full.sweep.accelerationMps2 * beforeM);
  const fraction = (2 * beforeM / (v + end)) / seconds;
  const first = stepSurface(s, controls, fraction);
  if (!first.ok) return null;
  const last = stepSurface(first.state, { ...controls, rudder: pedal.next }, 1 - fraction);
  return last.ok ? { surface: last.state, pieces: [first.sweep, last.sweep] } : null;
}

export type Trace = Readonly<{
  aircraft: Aircraft;
  distanceM: number;
  last: SurfaceSweep | null;
  entered18: number | null;
  cleared18: number | null;
  cleared27: number | null;
  unresolved: string | null;
}>;

function initial(aircraft: Aircraft): Trace {
  return { aircraft, distanceM: 0, last: null, entered18: null, cleared18: null, cleared27: null, unresolved: null };
}

function advance(trace: Trace, plan: Plan, input: ReturnType<typeof demand>): Trace {
  const { aircraft, distanceM } = trace;
  const { surface, systems, weather } = aircraft;
  const tick = aircraft.tick + 1;
  const pedal = steering(plan.turns, distanceM);
  const energy = stepSystems(systems, { throttle: input.throttle });
  const result = split(surface, pedal, {
    drive: energy.drive, brake: input.brake, rudder: pedal.rudder,
    pitchRateDegPerSec: surface.pitchDeg > 0 ? -trainer.contact.lowerDegPerSec : 0,
  }, distanceM);
  if (!result || energy.state.engine.kind !== "running" || !Number.isSafeInteger(tick * stepMs)) {
    return { ...trace, unresolved: "Motion or power outside this exercise." };
  }
  if (plan.area === "runway" && !onRunway(result.surface)) {
    return { ...trace, unresolved: "Runway pavement limit." };
  }
  let { entered18, cleared18, cleared27 } = trace;
  let moved = 0;
  for (const sweep of result.pieces) {
    const box = sweptBounds(sweep);
    const overlap18 = contact(box, "18");
    const overlap27 = contact(box, "27");
    if (plan.area !== "runway" && overlap18 !== "clear"
      || plan.area === "taxi" && overlap27 !== "clear") return { ...trace, unresolved: "Runway protection limit." };
    // Runway 27's landing roll passes through 18. No taxi crossing is spent.
    if (overlap18 !== "clear") entered18 ??= tick;
    const end = sweptBounds({ ...sweep, start: surfaceAt(sweep, 1).state, distanceM: 0 });
    if (entered18 !== null && contact(end, "18") === "clear") cleared18 ??= tick;
    if (plan.area === "exit" && contact(end, "27") === "clear") cleared27 ??= tick;
    moved += sweep.distanceM;
  }
  const last = result.pieces.at(-1)!;
  const indications = stepIndications(aircraft.indications, {
    tick, systems: energy.state, weather,
    motion: { kind: "surface", ...result.surface, curvatureRadPerM: last.curvatureRadPerM },
  });
  return {
    aircraft: { tick, weather, systems: energy.state, surface: result.surface, indications, trim: aircraft.trim },
    last, distanceM: distanceM + moved, entered18, cleared18, cleared27, unresolved: null,
  };
}

// At 4 m/s even a contact at the threshold fits in this many steps.
const limit = 1 + Math.ceil((field.strips.p27.ends[1].threshold[0] - points.delta[0]) / (taxiMps * seconds));

type Demand = ReturnType<typeof demand>;

// The continuous host owns the clock, radio and traffic. Keep just enough
// of a chosen maneuver to advance through the NEXT interval, including
// the pressure selected for the measured stopping distance.
export type Leg = Readonly<{
  plan: Plan;
  trace: Trace;
  brake: number;
  held: Demand | null;
  steps: number;
}>;

export function startLeg(aircraft: Aircraft, plan: Plan): Leg {
  return { plan, trace: initial(aircraft), brake: 0, held: null, steps: 0 };
}

export function finished({ plan, trace, steps }: Leg) {
  if (trace.unresolved || (steps && trace.aircraft.surface.speedMps === 0)) return true;
  const remaining = plan.targetM - trace.distanceM;
  switch (plan.finish) {
    case "approach": return remaining < 0 || (remaining <= taxiMps * seconds && trace.aircraft.surface.speedMps <= taxiMps);
    case "pass": return remaining < 0;
    case "rolling": return remaining < 1e-8;
    default: return false;
  }
}

// A COM or instrument setting may have changed before the next interval.
// Keep the leg's physical sample, weather, fuel and clock authoritative.
export function stepLeg(leg: Leg, indications = leg.trace.aircraft.indications): Leg {
  if (finished(leg)) return leg;
  const { plan, held, steps } = leg;
  if (steps >= limit) return { ...leg, trace: { ...leg.trace, unresolved: "End of the supported trace." } };
  const { aircraft } = leg.trace;
  if (indications.tick !== aircraft.tick) return { ...leg, trace: { ...leg.trace, unresolved: "Instrument tick mismatch." } };
  const trace = indications === aircraft.indications ? leg.trace : { ...leg.trace, aircraft: { ...aircraft, indications } };
  const controls = held ?? demand(aircraft.surface, plan, plan.targetM - trace.distanceM);
  return {
    plan, trace: advance(trace, plan, controls), steps: steps + 1, brake: controls.brake,
    held: plan.finish === "stop" && controls.brake > 0 ? controls : null,
  };
}

/** Burst only through a chosen maneuver with constant external conditions.
 * Supply no future route or radio events. */
export function followTrace(aircraft: Aircraft, plan: Plan): Trace {
  let leg = startLeg(aircraft, plan);
  while (!finished(leg)) leg = stepLeg(leg);
  return leg.trace;
}
