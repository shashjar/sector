// One local, fixed-step rehearsal. The host owns wall time, interruption,
// draft editing and checkpoints. It never supplies an aircraft position,
// controller event, receipt or claimed use of a crossing as pilot input.
import { amendStation, changeStation } from "../parkedLesson";
import { createSession, parked, type Evidence, type Model } from "../session";
import { pilot } from "./controls";
import { initial, release, type World } from "./state";
import { advance } from "./step";
import type { RampCommand, RampEntry, RampEvent } from "./types";

export { compareBrief, planningField, reference } from "./brief";
export { observeRamp, practiceHold } from "./state";
export type { Brief, RampEntry, RampCommand, RampEvent, RampSeat, Revision, Trial } from "./types";

function record(c: RampCommand): Evidence {
  const base = { source: "pilot", kind: c.kind, entity: "own" } as const;
  switch (c.kind) {
    case "control": {
      const a = c.frame.actions[0];
      return { ...base, entity: "control" in a ? a.control : a.kind, data: {
        input: a.kind, value: "value" in a ? a.value : null, source: c.frame.source,
      } };
    }
    case "handoff": return { ...base, entity: "yoke", data: { owner: c.yoke } };
    case "turn": return { ...base, entity: "rudder", data: { active: c.active } };
    case "runup": return { ...base, entity: c.action.kind === "record" ? c.action.check : c.action.kind };
    case "instrument": case "com": case "checklist": return { ...base, entity: c.action.kind };
    case "decision": return { ...base, entity: c.decision };
    default: return base;
  }
}

export const change: Model<World, RampCommand, RampEvent>["change"] = (world, action, tick) => {
  if (world.limit) return { world, suspend: true };
  if (action.source === "step") return advance(world, tick);
  const com = world.instruments.stack.com;
  if (action.source === "model") {
    const { event } = action;
    if (event === "traffic") {
      const radio = changeStation(world.station, { source: "model", event }, tick, com);
      return { ...radio, world: { ...world, station: radio.world } };
    }
    // Only the two authored spatial triggers withdraw an earlier grant.
    // G3 is instead conditional on remaining stopped through the wait.
    if (event !== "G2" && event !== "charlieStop") return { world };
    const station = amendStation(world.station, tick, com, event, world.track.aircraft);
    if (station === world.station) return {
      world: { ...world, limit: "Outside the supported Ground exercise. Review the last measured position." }, suspend: true,
    };
    return {
      world: { ...world, station },
      evidence: [{ source: "controller", kind: "issue", entity: "own", data: { revision: event, replaces: "G1" } }],
    };
  }
  const { command } = action;
  if (command.kind === "call" || command.kind === "copy" || command.kind === "note") {
    if (world.cold && command.kind !== "note") return { world };
    const radio = changeStation(world.station, { source: "pilot", command }, tick, com);
    return { ...radio, world: { ...world, station: radio.world } };
  }
  const next = pilot(world, command, tick);
  if (next.parkingDecline && next.parkingDecline !== world.parkingDecline) {
    return { world: next, evidence: [next.parkingDecline.evidence] };
  }
  if (next.limit && command.kind === "control") return { world: next, suspend: true };
  return next === world ? { world } : { world: next, evidence: [record(command)], suspend: !!next.limit };
};

export function startRamp(run: string, entry: RampEntry) {
  return createSession<World, RampCommand, RampEvent>(run, {
    ...parked, content: "ramp-" + entry.kind + "-" + entry.trial,
    world: initial(entry), change, release,
  });
}

export type RampSession = ReturnType<typeof startRamp>;
