// Isolated text exercise. The simulated crew handles radio and speed.
// Decisions freeze time, never motion state. Only a brake command brakes.
// No time elapses during a scripted turn on the radio in this fixture.
import type { Attempt } from "../../taxi";
import { beforeCharlie, clearances, closeMovement, deliver, G1, issue, readClearance, type ClearanceLedger } from "../clearances";
import { field, instructions, trainer } from "../fixtures/localLesson";
import { groundWords } from "../ground";
import { compareReadback } from "../readback";
import { stepMs } from "../session";
import { stepSurface, type SurfaceControls, type SurfaceState } from "../surface";
import { assessTaxi, startTrack, type Movement, type Track } from ".";
import { recordBrief, type Brief } from "./brief";

export type Trial = "normal" | "holdBefore18" | "charlieStop";
export type Decision = "ramp" | "alpha" | "near18" | "clear" | "fork" | "bravo" | "near27";
export type Command = "repeat" | "brake" | "ahead" | "left" | "review" | { brief: Attempt };
type Revision = Brief["revision"];
export type Drill = Readonly<{
  trial: Trial;
  ledger: ClearanceLedger;
  track: Track;
  events: readonly Movement[];
  briefs: readonly Brief[];
  decision: Decision;
  end: "review" | "limit" | "uncertain" | null;
}>;

const crew = {
  G1: "Runway 27 via Alpha, cross 18 on Alpha, Bravo, hold short of Runway 27, N734KT.",
  G2: "Alpha, hold short of Runway 18, N734KT.",
  charlieStop: "Via Alpha, Charlie, hold short of 27 at Charlie, N734KT.",
} as const;

function receive(ledger: ClearanceLedger, revision: Revision, transmission: number) {
  const instruction = clearances[revision];
  const next = deliver(ledger, instruction, "received", transmission);
  if (next === ledger) return ledger;
  return compareReadback(next, { ...instruction, transmission, text: crew[revision] }).ledger;
}

export function startDrill(trial: Trial): Drill {
  return {
    trial, ledger: receive(issue([], G1), "G1", 1), track: startTrack(), decision: "ramp",
    events: [], briefs: [], end: null,
  };
}

function finish(state: Drill, end: NonNullable<Drill["end"]>): Drill {
  return { ...state, end, ledger: closeMovement(state.ledger) };
}

function heard(ledger: ClearanceLedger): Revision | null {
  const cue = readClearance(ledger);
  if (cue.status !== "received" || !cue.acknowledged) return null;
  for (const id of ["G1", "G2", "charlieStop"] as const) {
    if (cue.instruction === clearances[id]) return id;
  }
  return null;
}

function repeat(state: Drill): Drill {
  const { ledger, track } = state;
  const active = ledger.find(row => !row.retiredBy && row.instruction.scope === "movement");
  const revision = active?.instruction === clearances.G2 ? "G2"
    : active?.instruction === clearances.charlieStop ? "charlieStop" : null;
  const request = compareReadback(ledger, { ...G1, text: "Ground, N734KT, say again." });
  if (!revision || request.outcome !== "repeat"
    || (revision === "charlieStop" && !beforeCharlie(track.aircraft))) return finish(state, "uncertain");
  const next = receive(ledger, revision, 2);
  return heard(next) === revision ? { ...state, ledger: next } : finish(state, "uncertain");
}

/** No ledger or future script at the seat. Even a brake event recorded
 * during a gap must not disclose the new instruction in review. */
export function observeDrill(state: Drill) {
  const { decision, track, briefs, end } = state;
  const revision = heard(state.ledger);
  const cue = revision ? { revision, words: groundWords[revision] } : null;
  const incomplete = readClearance(state.ledger).status === "clarify";
  const diverted = state.events.at(-1)?.kind === "deviation";
  const phase = end ? "ended" : diverted ? "diverted" : incomplete ? "gap"
    : !cue ? "unresolved" : briefs.at(-1)?.revision === revision ? "move" : "brief";
  const events = end ? state.events.map(event => ({
    ...event, revision: event.received && briefs.some(brief => brief.revision === event.revision)
      ? event.revision : null,
  })) : [];
  return { decision, track, briefs, end, cue, phase, events } as const;
}

const { points, turnRadiusM } = field;
const { taxiMps, coastMps2, brakeMps2 } = trainer.surface;
const brakeDistance = taxiMps ** 2 / (2 * (coastMps2 + brakeMps2));
const alphaTrigger = instructions.find(script => script.revision === "G2")!.trigger!.xM;
const charlieTrigger = instructions.find(script => script.revision === "charlieStop")!.trigger!.xM;
// Freeze with the directional sign ahead, inside the authored candidate
// range. A left command includes the remaining straight to the tangent.
const nextEast = {
  ramp: ["alpha", alphaTrigger], alpha: ["near18", points.west[0] - brakeDistance],
  near18: ["clear", charlieTrigger], clear: ["fork", field.signs.C.point[0] - 30], fork: ["bravo", field.signs.B.point[0] - 30],
} as const;
const roll = { drive: 0.10, brake: 0, rudder: 0 };
const accelerate = { ...roll, drive: 0.30, setParkingBrake: false };
const brake = { ...roll, drive: 0, brake: 1 };
const left = { ...roll, rudder: -1 };

// Turn exactly a quarter circle at 4 m/s. The 158th tick finishes
// steering then rolls straight under the same authority snapshot.
const turnTicks = Math.PI * turnRadiusM / (2 * taxiMps * stepMs / 1000);
function maneuver(start: SurfaceState, controls: SurfaceControls, turning: number) {
  if (turning <= 0) {
    const step = stepSurface(start, controls);
    return step.ok ? [step.sweep] : [];
  }
  const arc = stepSurface(start, left, Math.min(turning, 1));
  if (!arc.ok) return [];
  if (turning >= 1) return [arc.sweep];
  const straight = stepSurface(arc.state, roll, 1 - turning);
  return straight.ok ? [arc.sweep, straight.sweep] : [];
}

function arrive(state: Drill, decision: Decision): Drill {
  const revision = decision === "alpha" && state.trial === "holdBefore18" ? "G2"
    : decision === "clear" && state.trial === "charlieStop" ? "charlieStop" : null;
  if (!revision) return { ...state, decision };
  const change = clearances[revision];
  const next = issue(state.ledger, change, state.track.aircraft);
  if (next === state.ledger) return finish(state, "uncertain");
  return { ...state, decision, ledger: deliver(next, change, "blocked") };
}

// At most 580 m per decision, with a small budget for acceleration.
// Preserve each event's evidence, not thousands of empty clock frames.
function move(state: Drill, command: "brake" | "ahead" | "left"): Drill {
  let { track, ledger } = state;
  const { decision } = state;
  const tangent = decision === "fork" ? points.east[0] : points.corner[0];
  let turning = command === "left" ? turnTicks : 0;
  const events = [...state.events];
  const snapshot = () => ({ ...state, events, track, ledger });
  for (let i = 0; i < 3200; i++) {
    const controls = command === "brake" ? brake : track.aircraft.speedMps < taxiMps ? accelerate : roll;
    const arc = turning > 0 && track.aircraft.eastM >= tangent;
    const pieces = maneuver(track.aircraft, controls, arc ? turning : 0);
    if (arc) turning--;
    const step = assessTaxi(track, ledger, track.tick + 1, pieces);
    events.push(...step.events);
    track = step.track;
    ledger = step.ledger;
    if (step.suspend) {
      if (step.events.every(event => event.kind === "deviation")) return snapshot();
      return finish(snapshot(), "limit");
    }
    const { eastM, northM, speedMps } = track.aircraft;
    if (command === "brake") {
      if (speedMps !== 0) continue;
      // A missed or unintended turn needs a new plan, never a snap back.
      if (state.events.at(-1)?.kind === "deviation" || decision === "near27" || events.at(-1)?.kind === "hold") {
        return finish(snapshot(), "limit");
      }
      return snapshot();
    }
    if (command === "left") {
      if (northM >= points.b[1] - brakeDistance) return arrive(snapshot(), "near27");
    } else if (decision !== "near27" && decision !== "bravo") {
      const [next, x] = nextEast[decision];
      if (eastM >= x) return arrive(snapshot(), next);
    }
  }
  return finish(snapshot(), "uncertain");
}

export function changeDrill(state: Drill, command: Command): Drill {
  const { phase, cue, decision } = observeDrill(state);
  if (state.end) return state;
  if (command === "review") return finish(state, "review");
  if (command === "repeat" && phase === "gap") return repeat(state);
  if (command === "brake" && state.track.aircraft.speedMps > 0) return move(state, "brake");
  if (phase === "brief" && cue && typeof command === "object") {
    const brief = recordBrief(cue.revision, state.track.tick, command.brief);
    return brief ? { ...state, briefs: [...state.briefs, brief] } : state;
  }
  if (phase !== "move") return state;
  if (command === "left" && (decision === "fork" || decision === "bravo")) return move(state, command);
  if (command === "ahead" && decision !== "bravo") return move(state, command);
  return state;
}
