import { observeChecklist } from "../checklists";
import { commandCockpit, stepCockpit } from "../cockpit";
import { routeCom } from "../com";
import { services } from "../fixtures/localLesson";
import { groundWeather } from "../ground";
import { stepIndications } from "../indications";
import { amendStation, changeStation, reconcileStation } from "../parkedLesson";
import { interruptRunup, observeRunup } from "../runup";
import type { Due, Evidence, Model } from "../session";
import { acknowledged, measureTaxi, trigger } from "./route";
import { canIssueG3, canWait, checks, sample, type World } from "./state";
import { steer } from "./steering";
import type { RampCommand, RampEvent } from "./types";

type Update = ReturnType<Model<World, RampCommand, RampEvent>["change"]>;
function unsupported(w: World, limit: string): Update {
  return { world: { ...w, limit }, suspend: true };
}

function engine(w: World) {
  // Independent cranking study only. Interrupt before an actual start,
  // including a later restart attempt. No scripted switch sequence.
  const e = w.airplane.systems.engine;
  const withhold = e.kind === "cranking" && e.fueledTicks >= 19;
  const input = withhold ? commandCockpit(w.airplane, {
    kind: "control", frame: { source: "activation", actions: [{ kind: "release", control: "start" }] },
  }, w.track.aircraft.speedMps)! : w.airplane;
  const { state, drive } = stepCockpit(input);
  const starter = withhold ? "withheld" : state.systems.engine.kind === "cranking" ? "cranking"
    : w.starter === "cranking" ? "interrupted" : w.starter;
  return { state, drive, starter } as const;
}

function runupStep(w: World, before: World, sweep: Parameters<typeof observeRunup>[2]) {
  if (!w.runup || w.runupReview) return w;
  let runup = observeRunup(w.runup, sample(w), sweep, before.changed);
  if (runup.limit) return { ...w, runup, limit: "Run-up observation interrupted outside its supported area." };
  // A local attention cue only, with the same audibility constraint as the
  // isolated bench. It supplies neither controller words nor new authority.
  const com = w.instruments.stack.com;
  if (runup.call === "quiet" && !before.airplane.systems.controls.throttle && w.airplane.systems.controls.throttle > 0
    && !w.station.ground.pending.pilot && routeCom(com).receive.some(p => p.channelKHz === services.ground.channelKHz)) {
    runup = interruptRunup(runup);
  }
  if (!before.pulse) return { ...w, runup };
  // A named stop button samples exactly one interval. Release its own
  // axis only. Never release a separate contact, brake or radio control.
  const airplane = commandCockpit(w.airplane, {
    kind: "control", frame: { source: "activation", actions: [{ kind: "release", control: before.pulse }] },
  }, w.track.aircraft.speedMps)!;
  const next = { ...w, airplane };
  return { ...next, runup: { ...runup, current: sample(next) } };
}

export function advance(w: World, tick: number): Update {
  const { state: airplane, drive, starter } = engine(w);
  const { rudder, brake, parkingBrake } = airplane.manual;
  const motion = steer(w.track.aircraft, { drive, rudder, brake, setParkingBrake: parkingBrake }, w.turning);
  if (!motion) return unsupported(w, "Motion beyond the supported range. Last complete sample shown.");
  const { sweeps, surface } = motion;
  const instruments = stepIndications(w.instruments, {
    tick, systems: airplane.systems, weather: groundWeather,
    motion: { kind: "surface", ...surface, curvatureRadPerM: sweeps.at(-1)!.curvatureRadPerM },
  });
  const moved = sweeps.some(s => s.distanceM > 0);
  const evidence: Evidence[] = [];
  const com = instruments.stack.com;
  let { station, wait } = w;
  // A grant is separate from the prior hold. Reject a resumed roll or an
  // outstanding call even on the last tick of the deliberate wait.
  if (wait) {
    if (moved || !canWait({ ...w, wait: null })) wait = null;
    else if (!wait.eligible || !canIssueG3(w)) {
      wait = tick >= wait.until ? null : { ...wait, eligible: false };
    } else if (tick >= wait.until) {
      station = amendStation(station, tick, com, "G3", surface);
      if (station === w.station) return unsupported(w, "The next Ground exchange could not be established.");
      evidence.push({ source: "controller", kind: "issue", entity: "own", data: { revision: "G3", replaces: "G2" } });
      wait = null;
    }
  }
  const radio = changeStation(station, { source: "step" }, tick, com);
  if (radio.world.air.tick !== tick) return unsupported(w, "The radio exercise has ended.");
  const assessment = measureTaxi(w.track, radio.world.ground.ledger, tick, sweeps);
  const { track } = assessment;
  if (track.tick !== tick) return unsupported(w, "A complete movement sample is unavailable.");
  station = reconcileStation(radio.world, assessment);
  if (station.ground.ledger !== assessment.ledger) return unsupported(w, "The movement record changed during this step.");

  let limit = radio.suspend ? "End of the radio record." : assessment.suspend ? "Review the taxi path and the last call." : null;
  if (moved && w.station.ground.position === "park" && !acknowledged(w.station.ground.ledger, "G1")) {
    limit = "Movement began before the ramp exchange was resolved.";
  }
  const schedule: Due<RampEvent>[] = [...(radio.schedule ?? [])];
  const amendment = trigger(w.trial, w.track, track);
  if (!limit && amendment) schedule.push({ tick: tick + 1, event: amendment, phase: "withdraw", id: amendment });
  const changes = w.changed ?? [];
  const checklist = w.cold && w.checklist ? observeChecklist(w.checklist, checks(airplane, instruments), [
    ...(changes.includes("brake") ? ["parkingBrake" as const] : []),
    ...(w.avionicsChanged ? ["avionics" as const] : []),
  ]) : w.checklist;
  // Preserve measured effects without disclosing an unheard supersession.
  const events = assessment.events.map(({ kind, place, sample }) => {
    const { eastM, northM, speedMps } = sample?.to ?? surface;
    return { tick, kind, place, eastM, northM, speedMps };
  });
  const retained = events.length ? [...w.events, ...events].slice(-256) : w.events;
  const world = runupStep({
    ...w, airplane, starter, instruments, station, track, checklist, limit, wait, turning: motion.turning,
    parkingDecline: surface.speedMps ? w.parkingDecline : undefined,
    events: retained, omittedEvents: w.omittedEvents + w.events.length + events.length - retained.length,
    pulse: undefined, changed: undefined, avionicsChanged: undefined,
  }, w, sweeps[0]);
  evidence.push(...(radio.evidence ?? []));
  for (const event of events) evidence.push({
    source: "aircraft", entity: event.place, kind: event.kind,
    data: { eastM: event.eastM, northM: event.northM, speedMps: event.speedMps },
  });
  if (starter !== w.starter) evidence.push({ source: "aircraft", kind: starter, entity: "starter" });
  if (com.powered !== w.instruments.stack.com.powered) evidence.push({
    source: "aircraft", kind: "radio-power", entity: "stack", data: { on: com.powered },
  });
  if (world.runup?.callTick && world.runup.callTick === tick) evidence.push({ source: "radio", kind: "cue", entity: "own" });
  return { world, evidence, schedule, suspend: !!world.limit };
}
