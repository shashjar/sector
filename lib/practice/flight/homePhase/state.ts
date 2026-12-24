import type { Attempt } from "../checklists";
import type { ParkingDecline } from "../cockpit";
import { foxtrotStop } from "../clearances";
import { field, services, trainer } from "../fixtures/localLesson";
import { contact } from "../ground-route/measure";
import type { landingSnapshot } from "../inboundPhase";
import { moveTraffic, type Traffic } from "../inboundPhase/traffic";
import { observeGround } from "../ground";
import {
  at, exitTurn, finished, joinTurn, plans, stands, startLeg, stepLeg, stoppedExit, type Exit, type Leg,
} from "../parking/motion";
import { beginShutdown, endChecks, stepStand, switches, type Switch } from "../parking/shutdown";
import { onRunway, type Aircraft } from "../parking/transfer";
import { stepMs } from "../session";
import { surfaceAt } from "../surface";
import type { SystemsControls } from "../systems";
import { advanceRadio, close, handoff, permitted, used, type Radio } from "./radio";
import type { Brief, Contact, Ending, Milestone, Phase } from "./types";
import { interruptsTaxi } from "./words";

export type Home = Readonly<{
  beganAt: number;
  contact: Contact;
  aircraft: Aircraft;
  traffic: Traffic;
  radio: Radio;
  planned: Exit;
  phase: Phase;
  leg: Leg | null;
  brake: number;
  brakeHeld: boolean;
  interruptedTaxi: boolean;
  requested: "brake" | "taxi" | "park" | null;
  rudder: number;
  look: number;
  pending: {
    settings: Partial<SystemsControls>;
    trim: number;
    parkingBrake: boolean;
    touched: readonly Switch[];
  } | null;
  exit: Exit | null;
  passedDelta: boolean;
  distanceM: number;
  entered18: number | null;
  cleared18: number | null;
  cleared27: number | null;
  briefs: readonly Brief[];
  events: readonly Milestone[];
  sheet: Attempt | null;
  end: Ending | null;
  notice: string | null;
  limitation: string | null;
  parkingDecline?: ParkingDecline;
}>;

export function record(w: Home, detail: string): Home {
  const { aircraft: { tick, surface, systems }, distanceM } = w;
  return { ...w, events: [...w.events, { tick, surface, fuelL: systems.fuelL, distanceM, detail }] };
}

export function stop(w: Home, end: Ending, detail: string) {
  return record({ ...w, end, radio: close(w.radio), limitation: end === "secured" ? null : detail, notice: null }, detail);
}

const { taxiMps, coastMps2 } = trainer.surface;
const margin = taxiMps * stepMs / 1000;

// Keep the approach trace's authored deceleration. Include one slow
// interval for the transition to the turn. No late snap to a tangent.
function rollout(aircraft: Aircraft, exit: Exit) {
  const { surface: s } = aircraft;
  const delta = s.eastM - exitTurn.D[0][0];
  const plan = plans.rollout(s, exit, false);
  const slowingM = (vSquared: number) => Math.max(0, vSquared - taxiMps ** 2) / (2 * plan.slowMps2!);
  if (plan.targetM <= slowingM(s.speedMps ** 2) + margin) return null;
  if (exit === "E" && delta >= 0) {
    // Reserve a whole interval at approach speed in case Delta's tangent
    // falls between ticks. When coasting won't fit, begin slowing now.
    const vSquared = s.speedMps ** 2 - 2 * coastMps2 * delta;
    const reserve = s.speedMps * stepMs / 1000 + margin;
    if (vSquared > taxiMps ** 2 && plan.targetM - delta > slowingM(vSquared) + reserve) {
      return startLeg(aircraft, plans.rollout(s, "D", true));
    }
  }
  return startLeg(aircraft, plan);
}

export function start(snapshot: NonNullable<ReturnType<typeof landingSnapshot>>, planned: Exit): Home {
  const { aircraft, traffic, contact: transfer } = snapshot;
  const { tick, surface: s } = aircraft;
  const { sample, airFraction } = transfer.contact;
  const [eastM, northM] = sample.positionM;
  const { halfSpanM, tailM, noseM } = trainer;
  const box = [s.eastM - noseM, s.northM - halfSpanM, eastM + tailM, s.northM + halfSpanM] as const;
  const overlap = contact(box, "18") !== "clear";
  const leg = rollout(aircraft, planned);
  const w = record({
    aircraft, radio: handoff(snapshot.radio), traffic, beganAt: tick, planned, phase: "rollout",
    contact: { tick, fraction: airFraction, eastM, speedMps: -sample.groundMps[0], sinkMps: -sample.groundMps[2] },
    entered18: overlap ? tick : null, cleared18: null, cleared27: null,
    brake: 0, brakeHeld: false, interruptedTaxi: false, requested: null, rudder: 0, look: 0, pending: null, leg, exit: null, passedDelta: false,
    distanceM: eastM - s.eastM, briefs: [], events: [], sheet: null, end: null, notice: null, limitation: null,
  }, "Assisted rollout · " + (planned === "D" ? "Delta" : "Echo"));
  if (!onRunway(s) || Math.abs(northM) > 0.1 || s.eastM <= field.points.delta[0] || !leg
    || aircraft.systems.engine.kind !== "running" || traffic.status !== "clear") {
    return stop(w, "unsupported", "Contact outside the assisted rollout limits.");
  }
  return w;
}

export function replan(w: Home, exit: Exit) {
  const { surface: s } = w.aircraft;
  if (w.phase !== "rollout" && !(w.phase === "exit" && s.headingTrueDeg === 270)) {
    return { ...w, notice: w.exit ? "Exit already taken." : "Exit turn already committed. Brake to stop." };
  }
  const leg = rollout(w.aircraft, exit);
  if (!leg) return { ...w, notice: "Too late to change exits. Keeping the previous plan." };
  return record({ ...w, leg, planned: exit, phase: "rollout", notice: null }, "Changed exit · " + exit);
}

// Resolve commands once after all input for the tick. Either order of
// brake and taxi holds the airplane. A fresh call blocks a taxi start too.
export function motion(w: Home, action: NonNullable<Home["requested"]>): Home {
  if (w.phase === "braking") return w;
  return { ...w, requested: w.requested && w.requested !== action ? "brake" : action };
}

function resolve(w: Home): Home {
  const { requested, phase, radio } = w;
  // A new Ground call from the pilot during an assisted leg suspends
  // that assistance. Brake on key-down. Waiting for the transmission
  // to finish could take us through a turn or all the way to the stand.
  const call = radio.queued;
  if ((phase === "taxi" || phase === "parking") && call?.channelKHz === services.ground.channelKHz
    && interruptsTaxi(call.text)) {
    const stopping = brake({ ...w, requested: null, interruptedTaxi: true,
      radio: { ...radio, route: { ...radio.route, readback: null } } });
    return { ...stopping, notice: "New Ground call during assisted taxi. Braking to stop." };
  }
  if (!requested) return w;
  const next = { ...w, requested: null };
  if (requested === "brake" || w.brakeHeld) {
    return w.leg ? brake(next) : { ...next, notice: "Holding position." };
  }
  return taxi(next, requested === "park");
}

function brake(w: Home): Home {
  if (w.phase === "braking" || !w.leg) return w;
  // An emergency stop is a latched request. Do not release the brakes on
  // blur or while typing. Do not infer a physical stop from a paused clock.
  const leg = startLeg(w.aircraft, plans.brake(w.leg.plan.area));
  return { ...w, leg, phase: "braking", radio: close(w.radio), notice: "Braking to a stop." };
}

function taxi(w: Home, toStand: boolean): Home {
  const { aircraft, radio, exit } = w;
  const gate = toStand ? "foxtrot" : "stopped";
  const brief = w.briefs.at(-1);
  if (w.phase !== gate || !exit) return { ...w, notice: "Check the stop and the next leg before moving." };
  if (!brief || brief.exit !== exit || brief.via !== "F") {
    return { ...w, notice: "Hold position. Check your brief against the exit and the taxi route." };
  }
  if (!permitted(radio, exit, toStand ? 2 : 0) || exit === w.traffic.exit || radio.tower.pending.pilot || radio.queued) {
    return { ...w, notice: "Hold position. Verify the Ground exchange and readback." };
  }
  const plan = toStand ? plans.home(aircraft.surface, "park") : plans.south(aircraft.surface, exit);
  return { ...w, leg: startLeg(aircraft, plan), phase: toStand ? "parking" : "taxi", notice: null };
}

function nextLeg(w: Home, leg: Leg): Home {
  const { aircraft, planned, phase, exit, radio } = w;
  const { surface: s } = aircraft;
  const invalid = () => stop(w, "unresolved", "Measured position or remaining route unresolved.");
  const begin = (phase: Phase, plan: Leg["plan"]) => ({ ...w, phase, leg: startLeg(aircraft, plan) });
  const rest = { ...w, leg: null };
  if (phase === "braking") return w.interruptedTaxi
    ? stop(rest, "unresolved", "Assisted taxi stopped for a new Ground call. Further movement unresolved.")
    : stop(rest, "stopped-early", "Braked to a stop. Further movement unresolved.");
  if (phase === "rollout") {
    if (leg.plan.finish === "pass") {
      const next = rollout(aircraft, "E");
      return next ? { ...w, leg: next } : invalid();
    }
    if (s.eastM < exitTurn[planned][0][0] || s.speedMps > taxiMps || !s.speedMps || s.pitchDeg !== 0) return invalid();
    return record(begin("exit", plans.leave(s, planned)), "Turning off 27");
  }
  if (phase === "exit") {
    if (leg.plan.finish === "rolling") return begin("exit", plans.clear(s, planned));
    const measured = leg.trace.last && stoppedExit(surfaceAt(leg.trace.last, 1));
    if (measured !== planned || !w.cleared27) return invalid();
    return record({ ...rest, phase: "stopped", exit: measured, notice: null }, "Stopped clear · " + measured);
  }
  if (!exit || !permitted(radio, exit, phase === "parking" ? 2 : leg.plan.finish === "rolling" ? 0 : 1)) return invalid();
  if (phase === "taxi") {
    if (leg.plan.finish === "rolling") {
      if (!at(s, joinTurn[exit][0], 180)) return invalid();
      return record({ ...begin("taxi", plans.west(exit, false)), radio: used(radio, exit, 0) }, "Turn onto Foxtrot");
    }
    if (s.speedMps || !at(s, foxtrotStop, 270)) return invalid();
    return record({ ...rest, radio: used(radio, exit, 1), phase: "foxtrot" }, "Stopped on Foxtrot");
  }
  if (phase !== "parking" || s.speedMps || !at(s, stands.park, 90)) return invalid();
  return record({
    ...rest, phase: "shutdown", radio: used(radio, exit, 2), sheet: beginShutdown(aircraft),
  }, "Stopped at West ramp stand");
}

function stepMotion(w: Home) {
  if (w.sheet) {
    const p = w.pending;
    const next = stepStand({ aircraft: w.aircraft, sheet: w.sheet }, p?.settings, p?.trim, p?.parkingBrake, p?.touched);
    return { home: { ...w, ...next, pending: null, brake: 0 }, sample: null };
  }
  // Idling at the exit or on Foxtrot still consumes time and energy.
  const step = stepLeg(w.leg ?? startLeg(w.aircraft, plans.brake("taxi")), w.aircraft.indications);
  const { trace } = step;
  if (trace.unresolved || !trace.last) {
    return { home: stop(w, "unsupported", trace.unresolved ?? "Missing motion sample."), sample: null };
  }
  const sample = surfaceAt(trace.last, 1);
  const { aircraft } = trace;
  let home: Home = {
    ...w, aircraft, leg: w.leg ? step : null, brake: step.brake,
    rudder: Math.sign(trace.last.curvatureRadPerM),
    distanceM: w.distanceM + trace.distanceM - (w.leg?.trace.distanceM ?? 0),
    entered18: w.entered18 ?? trace.entered18, cleared18: w.cleared18 ?? trace.cleared18,
    cleared27: w.cleared27 ?? trace.cleared27,
  };
  if (w.phase === "rollout" && w.planned === "E" && !w.passedDelta && aircraft.surface.eastM < exitTurn.D[0][0]) {
    home = record({ ...home, passedDelta: true }, "Passed Delta · Continuing to Echo");
  }
  if (home.entered18 !== w.entered18) home = record(home, "Entered 18 on the 27 landing roll");
  if (home.cleared18 !== w.cleared18) home = record(home, "Entire aircraft clear of 18");
  if (home.cleared27 !== w.cleared27) home = record(home, "Entire aircraft clear of 27");
  if (w.leg && finished(step)) home = nextLeg(home, step);
  return { home, sample };
}

export function advance(w: Home, tick: number): Home {
  const decision = resolve(w);
  const { home, sample } = stepMotion(decision);
  if (home.aircraft.tick !== tick) return home;
  const traffic = moveTraffic(w.traffic, tick, home.aircraft.weather);
  const radio = advanceRadio(home.radio, tick, home.aircraft.indications.stack.com, traffic, sample, home.exit);
  let next: Home = { ...home, radio, traffic };
  if (next.end) return next;
  if (decision.phase !== w.phase) {
    next = record(next, decision.interruptedTaxi ? "New Ground call · Assistance braking"
      : decision.phase === "braking" ? "Emergency braking"
      : decision.phase === "taxi" ? "Assisted taxi · Foxtrot" : "Assisted taxi · West ramp");
  }
  if (w.pending?.touched.length) {
    next = record(next, "Changed · " + w.pending.touched.map(id => switches[id]).join(", "));
  }
  if (radio.tower.ended || observeGround(radio.ground).ended || next.events.length >= 255) {
    return stop(next, "unresolved", "End of the local exercise record.");
  }
  if (radio.route.held) return stop(next, "unresolved", "Holding position. No onward route around the traffic.");
  if (radio.route.issued === tick) next = record(next, "Ground issued a new route");
  if (radio.route.heard === tick) next = record(next, "Received Ground route");
  if (radio.route.readback === tick) next = record(next, "Matched Ground readback");
  if (next.sheet && !next.sheet.interrupted && next.phase === "shutdown" && !radio.tower.pending.pilot
    && radio.route.ledger.some(row =>
      row.instruction.scope === "movement" && !row.retiredBy && row.next === 3 && row.acknowledged)
    && endChecks(next.aircraft, next.sheet, at(next.aircraft.surface, stands.park, 90))?.ready) {
    return stop(next, "secured", "Trainer A end checks verified");
  }
  return next;
}
