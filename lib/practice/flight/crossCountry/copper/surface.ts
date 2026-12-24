import type { Attempt } from "../../checklists";
import type { HomeCommand } from "../../homePhase";
import { trainer } from "../../fixtures/localLesson";
import { stepIndications } from "../../indications";
import type { Plane } from "../../outboundPhase/aircraft";
import { at, finished, plans, startLeg, stepLeg, type Leg } from "../../parking/motion";
import {
  beginShutdown, changeShutdown, endChecks, moveSwitch, stepStand, switches, type Switch,
} from "../../parking/shutdown";
import type { Aircraft } from "../../parking/transfer";
import { stepSystems } from "../../systems";
import { contact } from "../../trafficView";
import { copperField } from "./field";
import { confirmed, type Radio } from "./radio";
import type { Phase } from "./types";

const { lima } = copperField;
const deceleration = .52;
type Action = Extract<HomeCommand, { kind: "surface" }>["action"];
export type Wheels = Readonly<{
  phase: Exclude<Phase, "arrival">;
  aircraft: Aircraft;
  exitSelected: boolean;
  brakeHeld: boolean;
  action: Action | null;
  leg: Leg | null;
  sheet: Attempt | null;
  touched: readonly Switch[];
  clearedAt: number | null;
  stoppedAt: number | null;
  parkedAt: number | null;
}>;

export function rollout(aircraft: Aircraft): Wheels | null {
  const { surface: s } = aircraft;
  const targetM = s.eastM - lima.entry[0];
  const slowingM = (s.speedMps ** 2 - trainer.surface.taxiMps ** 2) / (2 * deceleration);
  if (Math.abs(s.northM) > .1 || targetM <= slowingM + 12 || aircraft.systems.engine.kind !== "running") return null;
  return {
    phase: "rollout", aircraft, exitSelected: false, brakeHeld: false, action: null, sheet: null, touched: [],
    clearedAt: null, stoppedAt: null, parkedAt: null,
    leg: startLeg(aircraft, { area: "runway", turns: [], targetM, finish: "approach", slowMps2: deceleration }),
  };
}

export function checks(s: Wheels | null) {
  return s && endChecks(s.aircraft, s.sheet, at(s.aircraft.surface, lima.stand, 180));
}

export function select(s: Wheels, action: Action): Wheels {
  return { ...s, action: s.action && s.action !== action ? "brake" : action };
}

export function shutdown(s: Wheels, p: Plane, a: Extract<HomeCommand, { kind: "shutdown" }>["action"]) {
  const { aircraft, sheet } = s;
  if (!sheet) return null;
  if (a.kind !== "switch") {
    if (a.kind !== "aside" && a.kind !== "resume" && a.kind !== "check") return null;
    return { wheels: { ...s, sheet: changeShutdown({ aircraft, sheet }, a).sheet }, plane: p };
  }
  const id = a.control;
  if (!Object.hasOwn(switches, id)) return null;
  const manual = id === "parkingBrake" ? { ...p.manual, parkingBrake: !p.manual.parkingBrake }
    : id === "trim" ? { ...p.manual, trim: 0 } : p.manual;
  const pending = { ...p.pending, ...moveSwitch({ ...aircraft.systems.controls, ...p.pending }, id) };
  const touched = [...new Set([...s.touched, id])];
  return { wheels: { ...s, touched }, plane: { ...p, manual, pending } };
}

// A stop command wins in either order. No fresh readback in the interval
// can unlock a turn or departure from rest on that same interval.
function resolve(s: Wheels, r: Radio) {
  const { aircraft, leg, phase, action } = s;
  const { surface: here } = aircraft;
  const next = { ...s, action: null };
  // A fresh call on the controlling channel revokes that order at key
  // down. Retuning after physical clearance does not stop the exit roll.
  const interrupted = phase === "taxi" && !confirmed(r, "taxi") || phase === "exit" && !confirmed(r, "exit");
  const selected = (action === "taxi" || s.exitSelected) && confirmed(r, "exit");
  const missed = phase === "rollout" && !selected && here.eastM - lima.entry[0] <= 10;
  if (leg && phase !== "braking" && (action === "brake" || interrupted || missed)) {
    return { ...next, phase: "braking" as const, leg: startLeg(aircraft, plans.brake(leg.plan.area)) };
  }
  if (phase === "rollout") return { ...next, exitSelected: selected };
  if (action === "park" && !s.brakeHeld && phase === "clear" && !r.pilot && confirmed(r, "taxi") && !here.speedMps && at(here, lima.clear, 180)) {
    return { ...next, phase: "taxi" as const, leg: startLeg(aircraft, {
      area: "taxi", turns: [], targetM: here.northM - lima.stand[1], finish: "stop",
    }) };
  }
  return next;
}

function finish(s: Wheels): Wheels | null {
  const { aircraft, phase } = s;
  const { surface: here, tick } = aircraft;
  const stop = { ...s, leg: null };
  if (phase === "braking") return here.speedMps === 0 ? stop : null;
  if (phase === "rollout") {
    const startM = here.eastM - lima.entry[0];
    if (startM < 0 || !s.exitSelected || here.speedMps !== trainer.surface.taxiMps || here.pitchDeg) return null;
    const plan: Leg["plan"] = {
      area: "exit", finish: "stop", turns: [{ startM, direction: -1 }],
      targetM: startM + lima.radiusM * Math.PI / 2 + lima.out[1] - lima.clear[1] + here.northM,
    };
    return { ...s, phase: "exit", leg: startLeg(aircraft, plan) };
  }
  if (here.speedMps !== 0 || s.clearedAt === null) return null;
  if (phase === "exit" && at(here, lima.clear, 180)) return { ...stop, phase: "clear", stoppedAt: tick, exitSelected: false };
  if (phase === "taxi" && at(here, lima.stand, 180)) {
    const sheet = beginShutdown(aircraft);
    return { ...stop, phase: "shutdown", sheet: { ...sheet, card: { ...sheet.card, section: "Lake apron" } }, parkedAt: tick };
  }
  return null;
}

export function stepWheels(previous: Wheels, plane: Plane, radio: Radio): Wheels | null {
  const s = resolve(previous, radio);
  const aircraft = { ...s.aircraft, indications: plane.vehicle.sample.indications };
  if (s.leg) {
    // Use the common surface solver and real arc sweeps. Its Alder-only
    // 18 overlap observations have no corresponding strip here.
    const leg = stepLeg(s.leg, aircraft.indications);
    if (leg.trace.unresolved) return null;
    const next = { ...s, leg, aircraft: leg.trace.aircraft, clearedAt: s.clearedAt ?? leg.trace.cleared27 };
    return finished(leg) ? finish(next) : next;
  }
  if (s.sheet) {
    const { trim, parkingBrake } = plane.manual;
    const next = stepStand({ aircraft, sheet: s.sheet }, plane.pending, trim, parkingBrake, s.touched);
    return { ...s, ...next, touched: [] };
  }
  const { surface, weather } = aircraft;
  const { eastM, northM, headingTrueDeg } = surface;
  if (s.phase !== "clear" || surface.speedMps || !at(surface, lima.clear, 180)
    || contact({ positionM: [eastM, northM, 0], headingTrueDeg }, "27") !== "outside") return null;
  const { state: systems, drive } = stepSystems(aircraft.systems, { throttle: 0 });
  if (drive !== 0 || systems.engine.kind !== "running") return null;
  const tick = aircraft.tick + 1;
  const indications = stepIndications(aircraft.indications, {
    tick, weather, systems, motion: { kind: "surface", ...surface, curvatureRadPerM: 0 },
  });
  return { ...s, aircraft: { ...aircraft, tick, systems, indications } };
}
