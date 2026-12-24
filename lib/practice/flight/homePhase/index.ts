// Only a deliberate exit plan joins the wheels to this phase. The
// original, shorter exercise retains its contact boundary.
import {
  landingSnapshot, observeInbound, practiceInbound, prepareInboundBravo, reviewInbound, startInbound,
  type InboundCommand, type InboundSession, type World as Previous,
} from "../inboundPhase";
import type { RampEntry } from "../rampPhase";
import { createSession, type Evidence, type Model, type Session } from "../session";
import { command } from "./controls";
import { advance, replan, start, type Home } from "./state";
import type { Exit, ExitChoice, HomeCommand, HomeEvent, HomeReview, HomeView } from "./types";
import { compare, view } from "./view";

export type * from "./types";
export type Landing = NonNullable<Previous["inbound"]>;
type Source = Pick<Previous, "inbound">;
export type LandingFlow<P extends Source> = Readonly<{
  previous: P;
  planned: Exit | null;
  choices: readonly ExitChoice[];
  omittedChoices: number;
  home: Home | null;
}>;
export type World = LandingFlow<Previous>;
export type HomeSession = Session<World, HomeCommand, HomeEvent>;

function delegates(c: HomeCommand): c is InboundCommand {
  return !["finish", "surface", "taxiBrief", "shutdown"].includes(c.kind);
}

// Preserve the latest decisions without ever disabling End at touchdown.
const choiceLimit = 32;

function choose<P extends Source>(w: LandingFlow<P>, exit: Exit | null, tick: number): LandingFlow<P> {
  const { inbound } = w.previous;
  if (!inbound || inbound.limitation || inbound.go || inbound.pattern.going
    || (exit !== "D" && exit !== "E" && exit !== null) || exit === w.planned) return w;
  if (w.home && !exit) return w;
  const home = w.home && exit ? replan(w.home, exit) : null;
  const planned = home ? home.planned : exit;
  const dropped = w.choices.length === choiceLimit ? 1 : 0;
  return {
    ...w, planned, home, omittedChoices: w.omittedChoices + dropped,
    choices: [...w.choices.slice(dropped), { tick, exit, accepted: planned === exit }],
  };
}

// Shared ending after an approach. The supplied source owns exactly
// one prior sample and need not claim a West ramp departure.
type Input = Parameters<Model<World, HomeCommand, HomeEvent>["change"]>[1];

export function continueLanding<P extends Source>(w: LandingFlow<P>, action: Input, tick: number, draw: () => number,
  change: Model<P, InboundCommand, HomeEvent>["change"]): ReturnType<Model<LandingFlow<P>, HomeCommand, HomeEvent>["change"]> {
  const { previous, planned, home } = w;
  if (home?.end) return { world: w, suspend: true };
  if (action.source === "pilot" && action.command.kind === "finish") {
    const world = choose(w, action.command.exit, tick);
    if (world === w) return { world };
    return {
      world, evidence: [{ source: "pilot", kind: "finish", entity: "exit", data: {
        exit: action.command.exit, accepted: action.command.exit === world.planned,
      } }],
    };
  }
  if (!home) {
    const input = action.source !== "pilot" ? action : delegates(action.command)
      ? { source: action.source, command: action.command } : null;
    if (!input) return { world: w };
    const result = change(previous, input, tick, draw);
    const inbound = result.world.inbound;
    // Authority is withdrawn at issue in the pattern model. Changing
    // this visible plan then would signal an unheard transmission.
    const clear = inbound?.go || inbound?.pattern.going || inbound?.limitation;
    const world = { ...w, previous: result.world, planned: clear ? null : planned };
    const contact = action.source === "step" && world.planned && landingSnapshot(result.world);
    if (!contact || !inbound || !world.planned) return { ...result, world };
    // The entire fractional contact step, including fuel and gauges,
    // is already committed. No second call to the rollout solver.
    const next = start(contact, world.planned);
    return {
      ...result, world: { ...world, previous: { ...result.world, inbound: { ...inbound, notice: null } }, home: next },
      suspend: !!next.end, evidence: [...result.evidence ?? [], {
        source: "session", kind: "handoff", entity: "rollout", data: { exit: world.planned, assisted: true },
      }],
    };
  }
  if (action.source === "model") return { world: w };
  const next = action.source === "step" ? advance(home, tick) : command(home, action.command, tick);
  if (next === home) return { world: w };
  const evidence: Evidence[] = [];
  if (action.source === "pilot") {
    const decline = next.parkingDecline;
    evidence.push(decline && decline !== home.parkingDecline ? decline.evidence
      : { source: "pilot", kind: action.command.kind, entity: "own" });
  }
  for (const event of next.events.slice(home.events.length)) {
    evidence.push({ source: "aircraft", kind: "measurement", entity: event.detail, data: { observed: event.tick } });
  }
  return { world: { ...w, home: next }, evidence, suspend: !!next.end };
}

export function releaseLanding<P extends Source>(w: LandingFlow<P>, release: (previous: P) => P): LandingFlow<P> {
  if (w.home) return { ...w, home: { ...w.home, look: 0, pending: null, brakeHeld: false, requested: null } };
  return { ...w, previous: release(w.previous) };
}

function wrap(session: InboundSession): HomeSession {
  const original = session.model!;
  const model: Model<World, HomeCommand, HomeEvent> = {
    ...original, content: "home-" + original.content, tick: session.tick, schedule: session.pending,
    world: { previous: session.world!, home: null, planned: null, choices: [], omittedChoices: 0 },
    release(w) {
      return releaseLanding(w, previous => original.release?.(previous) ?? previous);
    },
    change(w, action, tick, draw) {
      return continueLanding(w, action, tick, draw, original.change);
    },
  };
  return { ...createSession(session.run, model), history: session.history, randomState: session.randomState };
}

export function startHome(run: string, entry: RampEntry) {
  return wrap(startInbound(run, entry));
}

export function* prepareHomeBravo(run: string): Generator<void, HomeSession> {
  return wrap(yield* prepareInboundBravo(run));
}

export function startHomeBravo(run: string) {
  const replay = prepareHomeBravo(run);
  let result = replay.next();
  while (!result.done) result = replay.next();
  return result.value;
}

export function observeHome({ previous, planned, home }: World): HomeView {
  return home ? { stage: "home", supplied: previous.previous.supplied, planned: home.planned, seat: view(home, previous.inbound!) }
    : { ...observeInbound(previous), planned };
}

export function reviewHome({ previous, home, choices, omittedChoices }: World): HomeReview {
  return { ...reviewInbound(previous), home: home && compare(home, choices, omittedChoices) };
}

export function practiceHome({ previous, home }: World) {
  if (!home) return practiceInbound(previous);
  if (home.end) return null;
  return home.phase === "stopped" ? "the exit stop" : home.phase === "shutdown" ? "the West ramp stand" : null;
}
