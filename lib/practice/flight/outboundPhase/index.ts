// One in-memory flight, one clock. Reported words, permission and physical
// control stay separate, including the transition between two stations.
import { observeRamp, practiceHold, startRamp, type RampCommand, type RampEntry, type RampSession } from "../rampPhase";
import type { World as Ramp } from "../rampPhase/state";
import { createSession, type Evidence, type Model, type Session } from "../session";
import { recordedRamp } from "./bravo";
import { advance, begin, command, neutral, ready, review, stage, view, type Sortie } from "./sortie";
import type { OutboundCommand, OutboundEvent, OutboundReview, OutboundView } from "./types";

export type * from "./types";
export type World = Readonly<{ ramp: Ramp; supplied: boolean; outbound: Sortie | null }>;
export type OutboundSession = Session<World, OutboundCommand, OutboundEvent>;

function continuing(c: OutboundCommand): c is RampCommand {
  return !["continue", "address", "reject", "wingsLevel", "mark", "climbBrief", "beginClimb", "level", "skip", "return"].includes(c.kind);
}

function wrap(r: RampSession, supplied: boolean): OutboundSession {
  const original = r.model!;
  const model: Model<World, OutboundCommand, OutboundEvent> = {
    ...original, content: "outbound-" + (supplied ? "example" : original.content),
    world: { ramp: r.world!, outbound: null, supplied }, tick: r.tick, schedule: r.pending,
    release(world) {
      if (world.outbound) return { ...world, outbound: neutral(world.outbound) };
      return { ...world, ramp: original.release?.(world.ramp) ?? world.ramp };
    },
    change(world, action, tick, draw) {
      const { ramp, outbound } = world;
      if (!outbound) {
        if (action.source === "pilot" && action.command.kind === "continue") {
          const { trial } = action.command;
          if (!["normal", "power", "cancel"].includes(trial) || !ready(ramp)) return { world };
          return {
            world: { ...world, outbound: begin(ramp, trial, tick) },
            evidence: [{ source: "session", kind: "handoff", entity: "Bravo", data: { supplied } }],
          };
        }
        const delegated = action.source !== "pilot" ? action :
          continuing(action.command) ? { source: action.source, command: action.command } : null;
        if (!delegated) return { world };
        const result = original.change(ramp, delegated, tick, draw);
        return { ...result, world: result.world === ramp ? world : { ...world, ramp: result.world } };
      }
      if (outbound.limitation) return { world, suspend: true };
      // Handoff is itself the command for this interval. A queued ramp
      // callback must never begin moving the plane or enter a Tower turn.
      if (action.source === "model" || (action.source === "pilot" && tick === outbound.beganAt)) return { world };
      const next = action.source === "step" ? advance(outbound, tick) : command(outbound, action.command, tick);
      if (next === outbound) return { world };
      const evidence: Evidence[] = [];
      if (action.source === "pilot") {
        const c = action.command;
        const declined = next.parkingDecline;
        evidence.push(declined && declined !== outbound.parkingDecline ? declined.evidence
          : { source: "pilot", kind: c.kind, entity: "own" });
      }
      for (const event of next.events.slice(outbound.events.length)) {
        evidence.push({ source: "aircraft", kind: "measurement", entity: event.detail, data: { observed: event.tick } });
      }
      return { world: { ...world, outbound: next }, evidence, suspend: !!next.limitation };
    },
  };
  return { ...createSession(r.run, model), history: r.history, randomState: r.randomState };
}

export function startOutbound(run: string, entry: RampEntry) {
  return wrap(startRamp(run, entry), false);
}

export function* prepareBravo(run: string): Generator<void, OutboundSession> {
  return wrap(yield* recordedRamp(run), true);
}

export function startBravo(run: string): OutboundSession {
  const replay = prepareBravo(run);
  let result = replay.next();
  while (!result.done) result = replay.next();
  return result.value;
}

export function observeOutbound({ ramp, supplied, outbound }: World): OutboundView {
  return outbound ? { supplied, stage: stage(outbound), seat: view(outbound) }
    : { supplied, stage: "ramp", seat: observeRamp(ramp), canContinue: ready(ramp) };
}

export function practiceOutbound({ ramp, outbound }: World): string | null {
  if (outbound) return null;
  const hold = practiceHold(ramp);
  return hold === "west" ? "the 18 hold" : hold === "b" && ready(ramp) ? "the 27 hold" : null;
}

export function reviewOutbound({ ramp, supplied, outbound }: World): OutboundReview {
  const result = outbound ? review(outbound) : {
    trial: null, tower: [], events: [], landmarks: [], unresolved: ["Outbound rehearsal not begun."],
  };
  return { supplied, ground: observeRamp(ramp), ...result };
}

export function returnSnapshot({ outbound }: World) {
  const v = outbound?.plane.vehicle;
  if (!outbound || !outbound.nav.book.plan || outbound.limitation || v?.mode !== "air") return null;
  return { flight: v.sample, notebook: outbound.nav.book, radio: outbound.radio, traffic: outbound.traffic };
}
