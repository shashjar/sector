// One clock from West ramp or the measured, explicitly supplied Bravo
// example. The original departure stays available for detached review.
import {
  observeOutbound, practiceOutbound, prepareBravo, returnSnapshot, reviewOutbound, startOutbound,
  type OutboundCommand, type OutboundSession, type World as Previous,
} from "../outboundPhase";
import { touchdown } from "../pattern";
import type { RampEntry } from "../rampPhase";
import { createSession, type Evidence, type Model, type Session } from "../session";
import { begin, command, neutral, type Approach } from "./approach";
import type { Coverage } from "./radio";
import { advance, failed } from "./step";
import type { InboundCommand, InboundEvent, InboundReview, InboundView } from "./types";
import { compare, view } from "./view";

export type * from "./types";
export type World = Readonly<{ previous: Previous; inbound: Approach | null }>;
export type InboundSession = Session<World, InboundCommand, InboundEvent>;

function delegates(c: InboundCommand): c is OutboundCommand {
  return !["inbound", "descent", "identify", "positionHelp", "guide", "goAround", "observe"].includes(c.kind);
}

function canReturn(previous: Previous) {
  const snapshot = returnSnapshot(previous);
  return !!snapshot && !snapshot.radio.tower.pending.pilot && !snapshot.radio.tower.pending.tower;
}

type Input = Parameters<Model<World, InboundCommand, InboundEvent>["change"]>[1];

export function continueApproach<W extends Pick<World, "inbound">>(world: W, action: Input, tick: number, coverage?: Coverage) {
  const { inbound } = world;
  if (!inbound) return { world };
  if (inbound.limitation || inbound.wheels) return { world, suspend: true };
  if (action.source === "model" || (action.source === "pilot" && tick === inbound.beganAt)) return { world };
  let next = action.source === "step" ? advance(inbound, tick, coverage) : command(inbound, action.command, tick);
  if (next === inbound) return { world };
  if (action.source === "pilot" && next.limitation) next = failed(next, next.limitation);
  const evidence: Evidence[] = [];
  if (action.source === "pilot" && action.command.kind !== "observe") {
    const declined = next.parkingDecline;
    evidence.push(declined && declined !== inbound.parkingDecline ? declined.evidence
      : { source: "pilot", kind: action.command.kind, entity: "own" });
  }
  for (const event of next.events.slice(inbound.events.length)) {
    evidence.push({ source: "aircraft", kind: "measurement", entity: event.detail, data: { observed: event.tick } });
  }
  return { world: { ...world, inbound: next }, evidence, suspend: !!next.limitation || !!next.wheels };
}

function wrap(s: OutboundSession): InboundSession {
  const original = s.model!;
  const model: Model<World, InboundCommand, InboundEvent> = {
    ...original, content: "return-" + original.content,
    world: { previous: s.world!, inbound: null }, tick: s.tick, schedule: s.pending,
    release(world) {
      if (world.inbound) return { ...world, inbound: neutral(world.inbound) };
      return { ...world, previous: original.release?.(world.previous) ?? world.previous };
    },
    change(world, action, tick, draw) {
      const { previous, inbound } = world;
      if (!inbound) {
        if (action.source === "pilot" && action.command.kind === "inbound") {
          if (!previous.outbound || !canReturn(previous)) return { world };
          const inbound = begin(previous.outbound, action.command.trial, tick);
          if (!inbound) return { world };
          return {
            world: { previous, inbound },
            evidence: [{ source: "session", kind: "handoff", entity: "arrival", data: { supplied: previous.supplied } }],
          };
        }
        const delegated = action.source !== "pilot" ? action :
          delegates(action.command) ? { source: action.source, command: action.command } : null;
        if (!delegated) return { world };
        const result = original.change(previous, delegated, tick, draw);
        return { ...result, world: result.world === previous ? world : { previous: result.world, inbound: null } };
      }
      return continueApproach(world, action, tick);
    },
  };
  return { ...createSession(s.run, model), history: s.history, randomState: s.randomState };
}

export function startInbound(run: string, entry: RampEntry) {
  return wrap(startOutbound(run, entry));
}

export function* prepareInboundBravo(run: string): Generator<void, InboundSession> {
  return wrap(yield* prepareBravo(run));
}

export function startInboundBravo(run: string): InboundSession {
  const replay = prepareInboundBravo(run);
  let result = replay.next();
  while (!result.done) result = replay.next();
  return result.value;
}

export function observeInbound({ previous, inbound }: World): InboundView {
  return inbound ? { supplied: previous.supplied, stage: "inbound", seat: view(inbound) }
    : { ...observeOutbound(previous), canReturn: canReturn(previous) };
}

export function practiceInbound({ previous, inbound }: World): string | null {
  if (!inbound) return canReturn(previous) ? "the return plan" : practiceOutbound(previous);
  if (inbound.limitation || inbound.wheels) return null;
  if (inbound.pattern.route.downwind && !inbound.pattern.route.midpoint) return "downwind " + (inbound.radio.tower.previous.length + 1);
  return null;
}

export function reviewInbound({ previous, inbound }: World): InboundReview {
  return { ...reviewOutbound(previous), arrival: inbound && compare(inbound) };
}

// SEC-071 takes the committed wheels, never another fractional step.
// Keep the raw intersection with its prior indications for comparison.
export function landingSnapshot({ inbound }: Pick<World, "inbound">) {
  if (!inbound?.wheels || inbound.limitation || inbound.radio.tower.touchdown !== "authorized") return null;
  const contact = touchdown(inbound.pattern);
  return contact && {
    contact, aircraft: inbound.wheels, plane: inbound.plane, traffic: inbound.traffic,
    radio: inbound.radio, notebook: inbound.notebook,
  };
}
