import { beforeStart, beginChecklist, type Observations } from "../checklists";
import { cockpitSeat, parkingNotice, releaseCockpit, startCockpit, stepCockpit, type CockpitState, type ParkingDecline } from "../cockpit";
import { changeCom } from "../com";
import { field } from "../fixtures/localLesson";
import { groundWeather } from "../ground";
import { startTrack, type Track } from "../ground-route";
import { instrumentSeat, panelReading, startIndications, type Indications } from "../indications";
import { observeStation, startStation, type GroundStation } from "../parkedLesson";
import { atWest } from "../parking/stand";
import { coldHandoff, type Preflight } from "../preflight";
import { onPad, runupCard, type Axes, type Changed, type Runup, type Sample } from "../runup";
import { stepSurface } from "../surface";
import { lastHeard } from "./brief";
import { acknowledged, stoppedAt } from "./route";
import type { RampEntry, RampSeat, Trial } from "./types";

export type World = Pick<RampSeat, "starter" | "checklist" | "briefs" | "events" | "omittedEvents" | "runupReview" | "turning">
  & Readonly<{
    runup: Runup | null;
    trial: Trial;
    preflight: Preflight | null;
    handoff: RampSeat["preflight"];
    cold: boolean;
    airplane: CockpitState;
    instruments: Indications;
    station: GroundStation;
    track: Track;
    wait: Readonly<{ until: number; eligible: boolean }> | null;
    limit: string | null;
    parkingDecline?: ParkingDecline;
    // Between commands and the next physical observation only.
    pulse?: keyof Axes;
    changed?: readonly Changed[];
    avionicsChanged?: boolean;
  }>;

export function checks(airplane: CockpitState, instruments: Indications): Observations {
  const rpm = instruments.gauges.rpm.value;
  return {
    parkingBrake: airplane.manual.parkingBrake, avionics: airplane.systems.controls.avionics,
    rpm: rpm === null ? null : Math.round(rpm),
  };
}

export function initial(entry: RampEntry): World {
  if (!entry || !["cold", "ready"].includes(entry.kind)
    || !["normal", "holdBefore18", "charlieStop"].includes(entry.trial)) throw new RangeError("Unknown ramp study");
  const cold = entry.kind === "cold";
  const preflight = cold && entry.preflight ? structuredClone(entry.preflight) : null;
  const handoff = preflight && coldHandoff(preflight);
  if (preflight && !handoff) throw new RangeError("Preflight has no cold study handoff");
  const track = startTrack();
  const airplane = startCockpit(entry.kind);
  const instruments = startIndications({
    tick: 0, systems: airplane.systems, weather: groundWeather,
    motion: { kind: "surface", ...track.aircraft, curvatureRadPerM: 0 },
  });
  return openRamp({ cold, trial: entry.trial, preflight, handoff, track, airplane, instruments, station: startStation("ramp") });
}

// A new taxi record can begin on the existing aircraft and receiver.
export function openRamp(start: Pick<World, "cold" | "trial" | "preflight" | "handoff" | "track" | "airplane" | "instruments" | "station">): World {
  const { cold, airplane, instruments } = start;
  return {
    ...start,
    checklist: cold ? beginChecklist(beforeStart, checks(airplane, instruments)) : null,
    starter: "idle", runup: null, runupReview: null, wait: null, limit: null,
    events: [], omittedEvents: 0, briefs: [], turning: false,
  };
}

// Independent fixture selection only. Keep the clock, heard traffic,
// notes and unresolved cold record. No simulated or inferred engine start.
export function readyStudy(w: World): World {
  const { aircraft } = w.track;
  if (!w.cold || w.changed || w.starter === "cranking" || w.airplane.pending.ignition === "start"
    || aircraft.speedMps || aircraft.eastM !== field.points.park[0] || aircraft.northM !== field.points.park[1]) return w;
  const airplane = startCockpit("ready");
  const instruments = startIndications({
    tick: w.track.tick, systems: airplane.systems, weather: groundWeather,
    motion: { kind: "surface", ...aircraft, curvatureRadPerM: 0 },
  }, changeCom(w.instruments.stack.com, { kind: "power", powered: true }));
  return { ...w, cold: false, airplane, instruments, changed: undefined };
}

export function sample(w: World): Sample {
  const { pitch, roll, rudder, trim } = w.airplane.manual;
  return {
    tick: w.track.tick, axes: { pitch, roll, rudder }, trim, pilot: !w.airplane.assist && !w.turning,
    surface: w.track.aircraft, systems: w.airplane.systems, instruments: w.instruments,
  };
}

export function release(w: World): World {
  const airplane = releaseCockpit(w.airplane);
  const starter = w.starter === "cranking" ? "interrupted" : w.starter;
  const next = { ...w, airplane, turning: false, starter, changed: undefined, pulse: undefined, avionicsChanged: undefined };
  return w.runup && !w.runup.limit && !w.runupReview ? { ...next, runup: { ...w.runup, current: sample(next) } } : next;
}

// A missed G3 cannot change the visible availability of waiting. A drawing
// must include the pilot's chosen stop. Its correctness is for review.
export function canWait(w: World) {
  const { ground } = w.station;
  const line = w.briefs.at(-1);
  return !w.limit && !w.wait && ground.position === "west" && stoppedAt(w.track) === "west"
    && line?.revision === "G2" && line.attempt.at(-1)?.kind === "stop" && lastHeard(ground)?.revision === "G2"
    && ground.ledger.some(row => row.instruction.revision === "G2" && row.acknowledged)
    && !ground.pending.pilot && !w.airplane.manual.ptt;
}

// Controller side only. Neither this result nor a retry point should be
// used to signal a pending transmission or a change of authority.
export function canIssueG3(w: World) {
  const { ground } = w.station;
  return acknowledged(ground.ledger, "G2") && !ground.pending.pilot && !ground.pending.ground;
}

/** Host only. The session separately checks the history, branch and inputs.
 * Never overwrite the original hold with an already issued crossing. */
export function practiceHold(w: World) {
  const { ground } = w.station;
  if (w.limit || w.omittedEvents || w.wait || w.turning || w.airplane.manual.ptt
    || ground.pending.pilot || ground.pending.ground) return null;
  const line = w.briefs.at(-1);
  const west = canWait(w) && canIssueG3(w);
  const bravo = ground.position === "b" && stoppedAt(w.track) === "b"
    && w.runupReview?.decision === "continue" && !w.runupReview.incomplete
    && (line?.revision === "G1" || line?.revision === "G3") && line.attempt.at(-1)?.kind === "stop"
    && acknowledged(ground.ledger, line.revision);
  if (!west && !bravo) return null;
  // A fork releases foot pressure but retains throttle and park. A stop
  // dependent on a held input would roll on the first unattended tick.
  const { state, drive } = stepCockpit(releaseCockpit(w.airplane));
  const { brake, rudder, parkingBrake } = state.manual;
  const first = stepSurface(w.track.aircraft, { drive, brake, rudder, setParkingBrake: parkingBrake });
  if (!first.ok || first.sweep.distanceM || first.state.speedMps) return null;
  return west ? "west" as const : "b" as const;
}

export function canTurn(w: World) {
  const { headingTrueDeg: heading } = w.track.aircraft;
  return !w.limit && !w.cold && (!w.runup || !!w.runupReview) && !w.turning
    && !w.airplane.manual.rudder && heading > 1e-12 && heading <= 90;
}

export function canRunup(w: World) {
  const p = w.track.aircraft;
  if (w.limit || w.cold || w.runup || w.track.leg !== "b1" || p.speedMps || p.pitchDeg
    || w.airplane.systems.engine.kind !== "running" || w.airplane.assist || w.turning) return false;
  const { pitch, roll, rudder } = w.airplane.manual;
  if (pitch || roll || rudder) return false;
  const stopped = stepSurface(p, { drive: 0, brake: 0, rudder: 0 });
  return stopped.ok && onPad(stopped.sweep);
}

export function observeRamp(w: World): RampSeat {
  const { track, airplane, instruments, station, turning, starter, checklist, briefs, events, runup, runupReview } = w;
  const surface = track.aircraft, hold = stoppedAt(track);
  const pilot = cockpitSeat(airplane);
  const settings = turning ? { ...pilot, controls: { ...pilot.controls, rudder: -1 } } : pilot;
  const reading = instrumentSeat(instruments);
  const indications = panelReading(reading);
  const parked = atWest(surface);
  return {
    ...observeStation(station, instruments.stack.com), canBrief: false,
    preflight: w.handoff,
    parkingNotice: parkingNotice(w.parkingDecline, track.tick),
    settings, reading, surface, hold, checklist, starter, turning, runup: runup && runupCard(runup), runupReview, briefs, events,
    picture: indications && {
      tick: track.tick, weather: groundWeather, controls: settings.controls, indications,
      pose: {
        positionM: [surface.eastM, surface.northM, 0], headingTrueDeg: surface.headingTrueDeg, pitchDeg: 0, bankDeg: 0,
      },
    },
    omittedEvents: w.omittedEvents, cue: lastHeard(station.ground), canWait: canWait(w), waiting: !!w.wait,
    canTurn: canTurn(w), canRunup: canRunup(w),
    phase: w.limit ? "suspended" : w.cold ? "cold" : runup && !runupReview ? "runup"
      : hold ? "hold" : parked ? "ramp" : "taxi",
    limitation: w.limit ?? (w.cold ? beforeStart.limitation! : null),
  };
}
