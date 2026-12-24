// Gated, fictional cruise. One aircraft and one airtime owner throughout.
// Center can transfer a frequency, never issue arrival or ground authority.
import type { Exit, HomeCommand, HomeEvent, HomeSeat } from "../homePhase";
import { compare as parkingReview, view as parkingSeat } from "../homePhase/view";
import type { InboundSeat } from "../inboundPhase";
import { compare as arrivalReview, view as arrivalSeat } from "../inboundPhase/view";
import type { OutboundSeat } from "../outboundPhase";
import { createSession, type Model } from "../session";
import { changeAlder, enter, releaseAlder, type Arrival } from "./arrival";
import { advanceCopper, commandCopper, observeCopper, releaseCopper, reviewCopper, type CopperView } from "./copper";
import {
  beginLog, divert, estimate, mark, measureLog, reviewNavigation, submitted,
  type Estimate, type Log, type Mark,
} from "./navigation";
import { changePlan, type Radio } from "./radio";
import { advanceTransit, releaseTransit, startTransit, transitCommand, transitSeat, type Transit } from "./transit";
import { weatherHistory, type Trial } from "./weather";

export { centerWords, working } from "./center";
export { sites, routes, nm, type Destination, type Estimate, type Fix } from "./navigation";
export type { Trial } from "./weather";

type PlanCommand =
  | { kind: "course"; magnetic: number | null }
  | ({ kind: "estimate" } & Estimate)
  | ({ kind: "checkpoint" } & Mark)
  | { kind: "divert"; reason: string }
  | { kind: "arrival" };
export type CrossCommand = HomeCommand | PlanCommand;
type Transition = Readonly<{
  tick: number;
  calls: Radio["calls"];
  transfer: Radio["transfer"];
  handoffs: Radio["handoffs"];
  information: ReturnType<typeof weatherHistory>;
  copies: Radio["desk"]["copies"];
  history: Transit["history"];
}>;
type Active = { stage: "transit"; flight: Transit } | (Arrival & { transition: Transition });
export type World = Readonly<{ beganAt: number; trial: Trial; brief: string; log: Log; active: Active }>;
type Exercise = Model<World, CrossCommand, HomeEvent>;

function release(w: World): World {
  const { active } = w;
  switch (active.stage) {
    case "transit": return { ...w, active: { ...active, flight: releaseTransit(active.flight) } };
    case "alder": return { ...w, active: { ...active, landing: releaseAlder(active.landing) } };
    case "copper": return { ...w, active: { ...active, landing: releaseCopper(active.landing) } };
  }
}

function snapshot(active: Active) {
  if (active.stage === "alder") return active.landing.home?.aircraft ?? active.landing.previous.inbound.plane.vehicle.sample;
  return (active.stage === "transit" ? active.flight : active.landing).plane.vehicle.sample;
}

function measured(w: World): World {
  const sample = snapshot(w.active);
  const { tick, systems } = sample;
  if (tick === w.log.now.tick) return w;
  if ("air" in sample) {
    const [x, y] = sample.air.positionM;
    return { ...w, log: measureLog(w.log, tick, [x, y], systems.fuelL) };
  }
  if ("surface" in sample) {
    const { eastM, northM } = sample.surface;
    return { ...w, log: measureLog(w.log, tick, [eastM, northM], systems.fuelL) };
  }
  throw new Error("Unexpected takeoff phase in cruise");
}

function transition(flight: Transit, tick: number, beganAt: number): Transition {
  const { calls, transfer, handoffs, desk } = flight.radio;
  return { tick, calls, transfer, handoffs, copies: desk.copies, history: flight.history, information: weatherHistory(desk, beganAt) };
}

function transit(w: World, flight: Transit, c: CrossCommand, tick: number): World {
  const { log, trial, beganAt } = w;
  const active = (s: Transit): Active => ({ stage: "transit", flight: s });
  switch (c.kind) {
    case "estimate": return { ...w, log: estimate(log, c) };
    case "checkpoint": return { ...w, log: mark(log, c) };
    case "divert": {
      if (log.plan.destination === "copper") return w;
      const changed = divert(log, c.reason);
      if (log === changed) return w;
      return { ...w, log: changed, active: active({ ...flight, radio: changePlan(flight.radio), notice: null }) };
    }
    case "arrival": {
      const route = enter(flight, log.plan.destination, trial, tick, beganAt);
      return { ...w, active: typeof route === "string" ? active({ ...flight, notice: route })
        : { ...route, transition: transition(flight, tick, beganAt) } };
    }
    default: {
      const next = transitCommand(flight, c, tick, log.plan.destination);
      return next === flight ? w : { ...w, active: active(next) };
    }
  }
}

function landing(c: CrossCommand): c is HomeCommand {
  return !["course", "estimate", "checkpoint", "divert", "arrival"].includes(c.kind);
}

const change: Exercise["change"] = (w, action, tick, draw) => {
  const { active, beganAt, trial, log } = w;
  if (action.source === "model") return { world: w };
  if (active.stage === "transit") {
    const { flight } = active;
    if (flight.limitation) return { world: w, suspend: true };
    if (action.source === "pilot") {
      const world = transit(w, flight, action.command, tick);
      return { world, evidence: world === w ? [] : [
        { source: "pilot", kind: action.command.kind, entity: "cruise" },
      ] };
    }
    const next = advanceTransit(flight, tick, beganAt, trial, log.plan.destination);
    return { world: measured({ ...w, active: { ...active, flight: next } }), suspend: !!next.limitation };
  }
  // The handoff consumes its interval's input. A queued cruise callback
  // cannot send or activate a guide in the newly committed arrival.
  if (action.source === "pilot" && (tick === active.transition.tick || !landing(action.command))) return { world: w };
  if (active.stage === "alder") {
    const input = action.source === "step" ? action : landing(action.command) ? { ...action, command: action.command } : null;
    if (!input) return { world: w };
    const result = changeAlder(active.landing, input, tick, draw);
    const next: World = { ...w, active: { ...active, landing: result.world } };
    return { ...result, world: action.source === "step" ? measured(next) : next };
  }
  if (active.landing.ended) return { world: w, suspend: true };
  const next = action.source === "step" ? advanceCopper(active.landing, tick)
    : landing(action.command) ? commandCopper(active.landing, action.command, tick) : active.landing;
  const world: World = { ...w, active: { ...active, landing: next } };
  return {
    world: action.source === "step" ? measured(world) : world, suspend: next.ended,
    evidence: action.source === "pilot" && next !== active.landing
      ? [{ source: "pilot", kind: action.command.kind, entity: "copper" }] : [],
  };
};

// The extended lesson runs this same route under its one continuing
// clock. It never starts or pauses a child session between visits.
export { change as changeCrossCountry, release as releaseCrossCountry };

export function initialCrossCountry(trial: Trial = "normal", brief = ""): World {
  if (!["normal", "closure"].includes(trial) || typeof brief !== "string" || brief.length > 600) {
    throw new RangeError("Invalid fictional cruise entry");
  }
  const flight = startTransit();
  const { vehicle } = flight.plane;
  if (vehicle.mode !== "air") throw new Error("Missing airborne start");
  const { air, systems, tick } = vehicle.sample;
  const log = beginLog(tick, [air.positionM[0], air.positionM[1]], systems.fuelL);
  return { beganAt: tick, trial, brief, log, active: { stage: "transit", flight } };
}

export function startCrossCountry(run: string, trial: Trial = "normal", brief = "") {
  const world = initialCrossCountry(trial, brief);
  return createSession<World, CrossCommand, HomeEvent>(run, {
    scenario: "copper-alder", revision: 1, content: "cruise-" + trial, contentRevision: 1, tick: world.beganAt, seed: 1,
    world, change, release,
  });
}
export type CrossSession = ReturnType<typeof startCrossCountry>;

function trip({ beganAt, brief, log, active }: World) {
  const course = active.stage === "transit" ? active.flight.course : null;
  const copies = active.stage === "transit" ? active.flight.radio.desk.copies : active.transition.copies;
  return { ...submitted(log), brief, beganAt, course, copies };
}

export type CrossView = Readonly<{ trip: ReturnType<typeof trip> }> & (
  | { stage: "transit"; seat: OutboundSeat }
  | { stage: "inbound"; seat: InboundSeat; planned: Exit | null }
  | { stage: "home"; seat: HomeSeat; planned: Exit }
  | CopperView
);

export function observeCrossCountry(w: World): CrossView {
  const { active } = w;
  const briefing = trip(w);
  if (active.stage === "transit") {
    return { stage: "transit", seat: transitSeat(active.flight, w.beganAt, briefing.destination), trip: briefing };
  }
  if (active.stage === "copper") return { ...observeCopper(active.landing), trip: briefing };
  const { previous: { inbound }, planned, home } = active.landing;
  return home ? { stage: "home", seat: parkingSeat(home, inbound), planned: home.planned, trip: briefing }
    : { stage: "inbound", seat: arrivalSeat(inbound), planned, trip: briefing };
}

export function practiceCrossCountry(w: World) {
  const { active } = w;
  if (active.stage === "transit") {
    const { flight } = active;
    return !flight.limitation && !flight.radio.pilot && w.log.now.tick - w.beganAt >= 800 && !w.log.decision
      ? "cruise before contact" : null;
  }
  return null;
}

export function reviewCrossCountry(w: World, next?: { taxiAt: number }) {
  const { active } = w;
  const navigation = reviewNavigation(w.log);
  const center = active.stage === "transit" ? transition(active.flight, navigation.last.tick, w.beganAt) : active.transition;
  const alder = active.stage === "alder" ? active.landing : null;
  const arrival = alder && arrivalReview(alder.previous.inbound);
  const home = alder?.home ? parkingReview(alder.home, alder.choices, alder.omittedChoices, next) : null;
  const copper = active.stage === "copper" ? reviewCopper(active.landing) : null;
  const unresolved = [...arrival?.unresolved ?? [], ...home?.unresolved ?? [], ...copper?.unresolved ?? []];
  const activeLegs = navigation.legs.filter(leg => leg.status !== "discontinued");
  if (activeLegs.some(leg => !w.log.estimates.some(e => e.input.fix === leg.fix))) {
    unresolved.push("One or more legs have no position estimate.");
  }
  if (activeLegs.some(leg => leg.status === "missed")) unresolved.push("A checkpoint was outside the measured pass window.");
  if (!center.transfer) unresolved.push("No completed Center handoff.");
  if (active.stage === "transit" && active.flight.limitation) unresolved.push(active.flight.limitation);
  if (!home && !copper) unresolved.push("Parking not flown.");
  return { ...trip(w), trial: w.trial, navigation, center, arrival, home, copper, unresolved };
}
export type CrossReview = ReturnType<typeof reviewCrossCountry>;
