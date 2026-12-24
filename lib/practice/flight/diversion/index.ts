// Changing plan is an explicit opt-in around a single SEC-071 flight.
// Reuse its command, clock, radio, aircraft and traffic transitions.
import type { GroundWorld } from "../ground";
import {
  observeHome, practiceHome, reviewHome, type HomeCommand, type HomeEvent, type HomeSession, type World as Flight,
} from "../homePhase";
import { scene } from "../inboundPhase/view";
import { createSession, type Model, type Session } from "../session";
import { hold, revise, station, type Issue } from "./boundary";
import { schedule } from "./lesson";

type Report = GroundWorld["journal"][number];
type Request = Readonly<{ tick: number; end: number; result?: Report | null }>;
const requestLimit = 24;
// Normal 12 s loop. Capture the next whole slot, even if the listener
// started mid-word. Missing audio cannot signal a change via its duration.
const cycle = 240;
export type Command = HomeCommand | { kind: "requestUpdate" };
type Choice = "beginClimb" | "skip" | "return" | "inbound" | "discussion";
type Decision = Readonly<{
  choice: Choice;
  tick: number;
  report: Report | null;
  fragment: Report | null;
  copy: GroundWorld["copies"][number] | null;
}>;
export type World = Readonly<{
  flight: Flight;
  schedule: ReturnType<typeof schedule> | null;
  issue: Issue | null;
  requests: readonly Request[];
  choices: readonly Decision[];
  held: boolean;
}>;
export type DiversionSession = Session<World, Command, HomeEvent>;

function evidence(flight: Flight, choice: Choice, tick: number): Decision {
  const { journal, copies } = station(flight)!;
  const latest = journal.findLast(row => row.source === "atis");
  return {
    choice, tick, report: journal.findLast(row => row.source === "atis" && !row.partial) ?? null,
    fragment: latest?.partial ? latest : null, copy: copies.at(-1) ?? null,
  };
}

function request(w: World, tick: number): World {
  const { flight, requests } = w;
  const previous = requests.at(-1);
  if (requests.length >= requestLimit || (previous && tick <= previous.end) || flight.home
    || (flight.previous.inbound ?? flight.previous.previous.outbound)?.plane.vehicle.mode !== "air") return w;
  const end = Math.ceil((tick - 1) / cycle) * cycle + cycle;
  return { ...w, requests: [...requests, { tick, end }] };
}

function receive(requests: readonly Request[], flight: Flight, tick: number) {
  const last = requests.at(-1);
  if (!last || last.end !== tick) return requests;
  const result = station(flight)!.journal.findLast(row => row.source === "atis" && row.tick > tick - cycle);
  return [...requests.slice(0, -1), { ...last, result: result ?? null }];
}

function delegated(w: World, flight: Flight, c: HomeCommand, tick: number): World {
  const world = { ...w, flight };
  if (c.kind === "inbound") {
    const { previous } = flight;
    const { inbound } = previous;
    if (!inbound || w.flight.previous.inbound) return world;
    // Handoff carries both the original receipt and the revision boundary.
    if (w.issue) world.flight = {
      ...flight, previous: { ...previous, inbound: { ...inbound, radio: { ...inbound.radio, changed: w.issue } } },
    };
  } else if (c.kind === "beginClimb" || c.kind === "skip" || c.kind === "return") {
    const before = w.flight.previous.previous.outbound?.nav.book;
    if (before === flight.previous.previous.outbound?.nav.book) return world;
  } else return world;
  // Actions precede this interval's deliveries. Record only evidence
  // visible at the last committed tick. Each accepted choice occurs once.
  return { ...world, choices: [...w.choices, evidence(w.flight, c.kind, tick - 1)] };
}

export function changingPlan(session: HomeSession): DiversionSession {
  if (!session.model || !session.world || session.world.previous.previous.outbound) {
    throw new Error("Choose Changing plan before the Tower handoff");
  }
  const original = session.model;
  const model: Model<World, Command, HomeEvent> = {
    ...original, content: "change-" + original.content, tick: session.tick, schedule: session.pending,
    world: { flight: session.world!, schedule: null, issue: null, requests: [], choices: [], held: false },
    release(w) {
      return { ...w, flight: original.release?.(w.flight) ?? w.flight };
    },
    change(w, action, tick, draw) {
      if (w.held) return { world: w, suspend: true };
      if (action.source === "pilot") {
        const c = action.command;
        if (c.kind === "requestUpdate") {
          const world = request(w, tick);
          return world === w ? { world } : {
            world, evidence: [{ source: "pilot", kind: c.kind, entity: "ATIS" }],
          };
        }
        if ((c.kind === "continue" || c.kind === "inbound") && c.trial !== "normal") return { world: w };
        const result = original.change(w.flight, { source: "pilot", command: c }, tick, draw);
        return { ...result, world: delegated(w, result.world, c, tick) };
      }
      let { flight, issue } = w;
      if (action.source === "step" && tick === w.schedule?.update.tick) {
        issue = { tick, lastOldId: station(flight)!.serial };
        flight = revise(flight, w.schedule.update, issue);
      }
      const result = original.change(flight, action, tick, draw);
      flight = result.world;
      if (action.source !== "step") return { ...result, world: { ...w, flight } };
      const releaseAt = flight.previous.previous.outbound?.plane.releaseAt;
      const timeline = w.schedule ?? (releaseAt ? schedule(releaseAt) : null);
      const held = !result.suspend && timeline !== null && tick + 1 >= timeline.closesAt;
      const requests = receive(w.requests, flight, tick);
      const world = { ...w, flight: held ? hold(flight, tick) : flight, held, requests, issue, schedule: timeline };
      return !held ? { ...result, world } : {
        ...result, world, suspend: true, evidence: [...result.evidence ?? [],
          { source: "session", kind: "boundary", entity: "Alder Bend" }],
      };
    },
  };
  return { ...createSession(session.run, model), history: session.history, randomState: session.randomState };
}

export function observePlan(w: World) {
  const view = observeHome(w.flight);
  // Keep even the outbound renderer on the same calm, ten-mile scene.
  // The weather object itself contains the as-yet unheard notice.
  if (view.stage !== "ramp" && view.stage !== "inbound" && view.stage !== "home" && view.seat.picture) {
    return {
      ...view, seat: { ...view.seat, picture: { ...view.seat.picture, weather: scene } },
      request: w.requests.at(-1) ?? null, full: w.requests.length >= requestLimit,
    };
  }
  return { ...view, request: w.requests.at(-1) ?? null, full: w.requests.length >= requestLimit };
}

export function comparePlan(w: World) {
  const { flight, choices, requests, held } = w;
  const { home, previous } = flight;
  const touchdown = previous.inbound?.wheels?.tick ?? null;
  const vehicle = previous.previous.outbound?.plane.vehicle;
  const record = {
    choices: !choices.length && vehicle?.mode === "air"
      ? [evidence(flight, "discussion", vehicle.sample.tick)] : choices,
    requests, touchdown, cleared: home?.cleared27 ?? null, held,
    // A boundary may be discussed after the stop. Never disclose a future
    // closure or fill a clipped receipt on a stopped or retried branch.
    closedAt: held ? w.schedule!.closesAt : null,
    releaseAt: w.schedule?.releaseAt ?? null,
  };
  return { ...reviewHome(flight), record };
}

export function practicePlan({ flight, schedule }: World) {
  if (!schedule) return practiceHome(flight);
  const { outbound } = flight.previous.previous;
  return outbound && !outbound.limitation && !outbound.nav.book.plan
    && outbound.plane.vehicle.sample.tick >= schedule.releaseAt + 3000 ? "the outbound check" : null;
}
