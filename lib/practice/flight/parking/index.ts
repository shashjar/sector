// Isolated, paused decisions. A simulated crew flies only the chosen trace
// and supplies the calls. No timing, language or separation score.
import { mhz } from "../../avionics";
import type { Attempt } from "../checklists";
import {
  acknowledge, checkAction, clearances, closeMovement, consume, deliver, foxtrotStop, issue, readClearance,
  type ClearanceLedger,
} from "../clearances";
import { routeCom } from "../com";
import { field, services, trainer, type LinkId } from "../fixtures/localLesson";
import { contact } from "../ground-route/measure";
import { changeInstruments, instrumentSeat, panelReading } from "../indications";
import type { SeatSnapshot } from "../interior/seat";
import { surfaceAt, sweptBounds } from "../surface";
import { practiceTouchdown } from "./fixture";
import {
  at, exitTurn, followTrace, joinTurn, plans, stands, stoppedExit, type Exit, type Stand, type Trace,
} from "./motion";
import { beginShutdown, changeShutdown, shutdownChecks, switches, switchPosition, type ShutdownAction } from "./shutdown";
import { enterRollout, type Aircraft, type Touchdown } from "./transfer";

export { enterRollout, type Touchdown };
export type Trial = "A" | "B";
type Phase = "rollout" | "delta" | "missed" | "echo" | "boundary" | "tower" | "handoff" | "request"
  | "brief" | "ready" | "turn" | "gap" | "amend" | "foxtrot" | "shutdown";
export type Command = "slow" | "coast" | "delta" | "echo" | "continue" | "report" | "ground" | "request"
  | "viaF" | "viaA" | "taxi" | "right" | "left" | "repeat" | "briefPark" | "briefAlternate"
  | Stand | "tune" | "brake" | "end" | ShutdownAction;
type Event = Readonly<{ tick: number; message: string; surface: Aircraft["surface"]; distanceM: number }>;
type End = "incomplete" | "secured" | "unresolved" | "missed" | "wrong turn" | "wrong stand" | "braked";
export type Parking = Readonly<{
  aircraft: Aircraft;
  trial: Trial;
  ledger: ClearanceLedger;
  phase: Phase;
  way: Exit | null; // Approach to an exit, never itself a clearance.
  exit: Exit | null; // Measured, stopped, wholly clear.
  stand: Stand | null;
  sheet: Attempt | null;
  distanceM: number;
  entered18: number | null;
  cleared18: number | null;
  cleared27: number | null;
  completed: readonly LinkId[]; // Measured endpoints reached, independent of authorization.
  events: readonly Event[];
  end: End | null;
}>;

function record(s: Parking, message: string): Parking {
  const { tick, surface } = s.aircraft;
  return { ...s, events: [...s.events, { tick, message, surface, distanceM: s.distanceM }] };
}

function finish(s: Parking, end: End, message: string): Parking {
  return record({ ...s, ledger: closeMovement(s.ledger), end }, message);
}

// Use enterRollout on its own for general supported contacts. This narrow
// assisted exercise begins before Delta and follows the authored axes only.
export function acceptTouchdown(input: Touchdown, trial: Trial) {
  const start = enterRollout(input, { releasePitch: true, brake: 0 });
  if (!start.ok) return start;
  if (trial !== "A" && trial !== "B") return { ok: false, reason: "unknown trace" } as const;
  const { aircraft } = start;
  const { surface, systems } = aircraft;
  if (surface.eastM <= field.points.delta[0] || Math.abs(surface.northM) > 0.1
    || systems.engine.kind !== "running") return { ok: false, reason: "outside assisted trace" } as const;
  const box = [
    surface.eastM - trainer.noseM, surface.northM - trainer.halfSpanM,
    surface.eastM + trainer.tailM, surface.northM + trainer.halfSpanM,
  ] as const;
  const entered18 = contact(start.sweep ? sweptBounds(start.sweep) : box, "18") === "clear" ? null : aircraft.tick;
  const cleared18 = entered18 && contact(box, "18") === "clear" ? aircraft.tick : null;
  const state = record({
    aircraft, trial, ledger: [], phase: "rollout", way: null, exit: null, stand: null, sheet: null,
    distanceM: start.sweep?.distanceM ?? 0, entered18, cleared18, cleared27: null, completed: [], events: [], end: null,
  }, "Assume landing clearance. No traffic.");
  return { ok: true, state } as const;
}

export function beginParking(trial: Trial = "A") {
  const start = acceptTouchdown(practiceTouchdown(), trial);
  if (!start.ok) throw new Error(start.reason);
  return start.state;
}

function moved(s: Parking, trace: Trace): Parking {
  const completed = [...s.completed];
  if (s.phase === "rollout" || s.phase === "delta" || s.phase === "missed" || s.phase === "echo") {
    const { eastM } = trace.aircraft.surface;
    if (eastM <= field.points.delta[0] && !completed.includes("roll")) completed.push("roll");
    if (eastM <= field.points.echo[0] && !completed.includes("missDelta")) completed.push("missDelta");
  }
  const next = {
    ...s, aircraft: trace.aircraft, distanceM: s.distanceM + trace.distanceM, completed,
    entered18: s.entered18 ?? trace.entered18, cleared18: s.cleared18 ?? trace.cleared18,
    cleared27: s.cleared27 ?? trace.cleared27,
  };
  return trace.unresolved ? finish(next, "unresolved", trace.unresolved) : next;
}

export const exitName = { D: "Delta", E: "Echo" } as const;

function approach(s: Parking, way: Exit, pass = false) {
  const next = moved(s, followTrace(s.aircraft, plans.rollout(s.aircraft.surface, way, pass)));
  if (next.end) return next;
  const { eastM, speedMps } = next.aircraft.surface;
  if (speedMps === 0) return finish(next, "unresolved", "Stopped on 27 before the turn. No onward movement supplied.");
  if (eastM < exitTurn[way][0][0] || speedMps > trainer.surface.taxiMps) {
    if (way === "E") return finish(next, "missed", "Both exits passed. The modeled route ends here.");
    return record({ ...next, phase: "missed" }, "Passed Delta on 27. No turn initiated.");
  }
  return record({ ...next, phase: way === "D" ? "delta" : "echo" },
    way === "E" ? "Continued on 27 to Echo." : "Slowed on 27 approaching Delta.");
}

function leave(s: Parking, way: Exit) {
  const { surface } = s.aircraft;
  const ahead = surface.eastM - exitTurn[way][0][0];
  if (ahead < 0 || ahead > 0.21 || surface.speedMps <= 0 || surface.speedMps > trainer.surface.taxiMps || surface.pitchDeg !== 0
    || surface.headingTrueDeg !== 270) return record(s, "This turn needs more room. Continue the rollout.");
  const next = moved(s, followTrace(s.aircraft, plans.leave(surface, way)));
  return next.end ? next : record({ ...next, phase: "boundary", way }, "Turned left onto " + exitName[way] + ".");
}

function clear(s: Parking, way: Exit) {
  const trace = followTrace(s.aircraft, plans.clear(s.aircraft.surface, way));
  const next = moved(s, trace);
  if (next.end) return next;
  const exit = trace.last && stoppedExit(surfaceAt(trace.last, 1));
  if (!next.cleared27 || exit !== way) return finish(next, "unresolved", "No confirmed stop clear of 27.");
  return record({ ...next, phase: "tower", exit, completed: [...next.completed, exit === "D" ? "d27" : "e27"] }, "Stopped beyond the line on " + exitName[exit] + ".");
}

function twoWay({ indications }: Aircraft, channelKHz: number) {
  const route = routeCom(indications.stack.com);
  return route.transmit?.channelKHz === channelKHz && route.receive.some(p => p.channelKHz === channelKHz);
}

// A previous phase can legitimately leave either receiver retuned or muted.
// At a measured stop the player may ask for tuning help, never a free call.
function tuning({ end, phase, aircraft }: Parking) {
  if (end || aircraft.surface.speedMps !== 0) return null;
  const target = phase === "tower" ? { com: 2, station: "Tower", channelKHz: services.tower.channelKHz } as const
    : phase === "request" ? { com: 1, station: "Ground", channelKHz: services.ground.channelKHz } as const : null;
  if (!target || twoWay(aircraft, target.channelKHz)) return null;
  const { com, station, channelKHz } = target;
  return { com, channelKHz, label: `COM ${com} · ${station} ${mhz(channelKHz)}` };
}

function tune(s: Parking): Parking {
  const target = tuning(s);
  if (!target) return s;
  const { com, channelKHz, label } = target;
  let { indications } = s.aircraft;
  const { radio, audio } = indications.stack.com;
  if (radio[com].active !== channelKHz) {
    indications = changeInstruments(indications, { kind: "com", action: { kind: "standby", com, value: mhz(channelKHz) } });
    indications = changeInstruments(indications, { kind: "com", action: { kind: "transfer", com } });
  }
  indications = changeInstruments(indications, { kind: "com", action: { kind: "mic", com } });
  if (!audio.volume) indications = changeInstruments(indications, { kind: "com", action: { kind: "volume", volume: 35 } });
  const aircraft = { ...s.aircraft, indications };
  if (!twoWay(aircraft, channelKHz)) {
    return finish({ ...s, aircraft }, "unresolved", "Radio unavailable after assisted tuning. No contact made.");
  }
  return record({ ...s, aircraft }, "Assisted tuning · " + label + (audio.volume ? "." : ". Volume raised to 35%."));
}

// Supplied, complete handoff and route receipts are separate assumptions.
// The route always starts at the measured exit, even if Delta was planned.
function request(s: Parking, exit: Exit) {
  if (!twoWay(s.aircraft, services.ground.channelKHz)) return record(s, "Check the Ground radio path.");
  const instruction = exit === "D" ? clearances.inDelta : clearances.inEcho;
  const issued = issue(s.ledger, instruction, s.aircraft.surface);
  if (issued === s.ledger) return finish(s, "unresolved", "No verified route from this stop.");
  return record({ ...s, phase: "brief", ledger: deliver(issued, instruction, "received") },
    "Ground · N734KT, taxi to West ramp stand via " + exitName[exit] + ", Foxtrot.");
}

function readBack(s: Parking, command: "viaF" | "viaA" | "briefPark" | "briefAlternate") {
  const cue = readClearance(s.ledger);
  if (cue.status !== "received" || !twoWay(s.aircraft, services.ground.channelKHz)) return s;
  const revised = cue.instruction === clearances.altDelta || cue.instruction === clearances.altEcho;
  const correct = revised ? command === "briefAlternate" : command === "viaF";
  if (!correct) return record(s, revised
    ? "Read back the original stand. Verify the new stopping point." : "Read back Alpha. Verify the taxiway.");
  const ledger = acknowledge(s.ledger, cue.instruction);
  return record({ ...s, ledger, phase: revised ? "foxtrot" : "ready" },
    revised ? "Read back the alternate stand." : "Read back Foxtrot to West ramp.");
}

function received(s: Parking) {
  const cue = readClearance(s.ledger);
  return cue.status === "received" ? cue.instruction : null;
}

function taxi(s: Parking, exit: Exit, selected: "taxi" | "right" | "left" | Stand): Parking {
  const instruction = received(s);
  const terms = instruction?.actions;
  const turn = selected === "right" || selected === "left";
  const action = selected === "taxi" ? terms?.[0] : turn ? terms?.[1] : terms?.at(-1);
  if (!instruction || !action || checkAction(s.ledger, instruction, action) !== "available") {
    return record(s, "Hold position. Verify the current Ground instructions.");
  }
  const plan = selected === "taxi" ? plans.south(s.aircraft.surface, exit)
    : turn ? plans.west(exit, selected === "left") : plans.home(s.aircraft.surface, selected);
  const next = moved(s, followTrace(s.aircraft, plan));
  if (next.end) return next;
  const pose = next.aircraft.surface;
  if (selected === "left") return finish(next, "wrong turn", "Turned left at Foxtrot. The crew braked on the wrong heading.");
  const point = selected === "taxi" ? joinTurn[exit][0] : turn ? foxtrotStop : stands[selected];
  if (!at(pose, point, selected === "taxi" ? 180 : turn ? 270 : 90)
    || (selected !== "taxi" && pose.speedMps !== 0)) return finish(next, "unresolved", "Position unresolved.");
  const completed = [...next.completed];
  if (selected === "park") completed.push("fHome");
  if (!turn && selected !== "taxi" && selected !== action.limit) {
    return finish({ ...next, completed }, "wrong stand", selected === "park"
      ? "Passed the alternate stand and stopped at the old spot." : "Stopped short of the assigned spot.");
  }
  const ledger = consume(s.ledger, instruction, action);
  if (selected === "taxi") return record({ ...next, ledger, phase: "turn" }, "Facing south. Which way is west?");
  if (selected === "right") {
    if (exit === "D") completed.push("dF", "fDE");
    else completed.push("eF");
    const hold = record({ ...next, completed, ledger, phase: "foxtrot" }, "Turned right and stopped on Foxtrot.");
    if (s.trial === "A") return hold;
    const revised = exit === "D" ? clearances.altDelta : clearances.altEcho;
    const issued = issue(ledger, revised, pose);
    if (issued === ledger) return finish(hold, "unresolved", "Hold for clarification.");
    return record({ ...hold, phase: "gap", ledger: deliver(issued, revised, "blocked") }, "Transmission blocked.");
  }
  return record({ ...next, completed, ledger, phase: "shutdown", stand: selected, sheet: beginShutdown(next.aircraft) },
    selected === "park" ? "Stopped at West ramp." : "Stopped at the alternate stand.");
}

function verified(s: Parking) {
  return !!s.stand && at(s.aircraft.surface, stands[s.stand], 90) && s.sheet && !s.sheet.interrupted
    && shutdownChecks({ aircraft: s.aircraft, sheet: s.sheet }).every(row => row.state === "Verified");
}

export function decide(s: Parking, command: Command): Parking {
  if (s.end) return s;
  if (s.events.length >= 127) return finish(s, "incomplete", "Exercise limit reached.");
  if (command === "end") return verified(s)
    ? finish(s, "secured", "All three Trainer A end checks verified.")
    : finish(s, "incomplete", "Exercise ended with shutdown unresolved.");
  if (command === "tune") return tune(s);
  if (command === "brake" && s.aircraft.surface.speedMps > 0) {
    const area = s.phase === "turn" ? "taxi" : s.way ? "exit" : "runway";
    const next = moved(s, followTrace(s.aircraft, plans.brake(area)));
    return next.end ? next : finish(next, "braked", "Braked to a stop. Further instructions unresolved.");
  }
  const { exit, phase, aircraft, sheet } = s;
  switch (phase) {
    case "rollout":
      if (command === "slow" || command === "coast") return approach(s, "D", command === "coast");
      break;
    case "missed": case "delta":
      if (command === "delta") return leave(s, "D");
      if (command === "continue") return approach(s, "E");
      break;
    case "echo":
      if (command === "echo") return leave(s, "E");
      if (command === "continue") return approach(s, "E", true);
      break;
    case "boundary":
      if (command === "report") return record(s, "Early report. The tail still occupies the runway.");
      if (command === "continue" && s.way) return clear(s, s.way);
      break;
    case "tower":
      if (command === "report" && exit) {
        if (!twoWay(aircraft, services.tower.channelKHz)) return record(s, "Check the Tower radio path.");
        return record({ ...s, phase: "handoff" }, "Tower · N734KT, contact Ground 121.700.");
      }
      break;
    case "handoff":
      if (command === "ground") {
        const indications = changeInstruments(aircraft.indications, { kind: "com", action: { kind: "mic", com: 1 } });
        return record({ ...s, phase: "request", aircraft: { ...aircraft, indications } }, "Handoff acknowledged. Selected COM 1.");
      }
      break;
    case "request":
      if (command === "request" && exit) return request(s, exit);
      break;
    case "brief":
      if (command === "viaF" || command === "viaA") return readBack(s, command);
      break;
    case "ready":
      if (command === "taxi" && exit) return taxi(s, exit, command);
      break;
    case "turn":
      if ((command === "right" || command === "left") && exit) return taxi(s, exit, command);
      break;
    case "gap":
      if (command === "repeat" && exit && twoWay(aircraft, services.ground.channelKHz)) {
        const revised = exit === "D" ? clearances.altDelta : clearances.altEcho;
        const ledger = deliver(s.ledger, revised, "received", 2);
        if (ledger !== s.ledger) return record({ ...s, phase: "amend", ledger },
          "Ground · N734KT, change parking. Take Foxtrot to the alternate stand, 24 m before the original spot.");
      }
      break;
    case "amend":
      if (command === "briefPark" || command === "briefAlternate") return readBack(s, command);
      break;
    case "foxtrot":
      if ((command === "park" || command === "alternate") && exit) return taxi(s, exit, command);
      break;
    case "shutdown":
      if (sheet && typeof command === "object" && command) {
        const next = changeShutdown({ aircraft, sheet }, command);
        if (next.aircraft === aircraft && next.sheet === sheet) return s;
        const { surface, systems, trim } = next.aircraft;
        const text = command.kind === "switch"
          ? switches[command.control] + " · " + switchPosition(systems.controls, surface.parkingBrake, trim, command.control)
          : command.kind === "check" ? "Verified " + sheet.card.items[command.index].title.toLowerCase() + "."
          : command.kind === "settle" ? "Waited 4 s." : command.kind === "aside" ? "Set checks aside." : "Resumed checks.";
        return record({ ...s, ...next }, text);
      }
      break;
  }
  return s;
}

/** Received words and measured motion only, including in disconnected
 * review. No controller ledger, unrevealed trial or future instructions. */
export function observeParking(s: Parking) {
  const { phase, end, exit, way, stand, events, sheet, aircraft, distanceM } = s;
  const { surface, systems, indications, tick } = aircraft;
  const message = events.at(-1)!.message;
  const panel = panelReading(instrumentSeat(indications));
  const cockpit: SeatSnapshot | null = panel && {
    tick, weather: aircraft.weather, indications: panel,
    pose: {
      positionM: [surface.eastM, surface.northM, 0], headingTrueDeg: surface.headingTrueDeg,
      pitchDeg: surface.pitchDeg, bankDeg: 0,
    },
    // Crew releases held controls at each decision, retaining the levers.
    controls: { ...systems.controls, parkingBrake: surface.parkingBrake, pitch: 0, roll: 0, rudder: 0, brake: 0, trim: aircraft.trim, ptt: false },
  };
  return {
    cockpit,
    phase, end, exit, way, stand, tick, message, surface, distanceM,
    radio: routeCom(indications.stack.com).transmit, tune: tuning(s)?.label,
    clearance: phase === "gap" ? undefined : events.findLast(e => e.message.startsWith("Ground ·"))?.message,
    entered18: s.entered18, cleared18: s.cleared18, cleared27: s.cleared27,
    history: end ? events : [],
    checks: sheet && {
      controls: systems.controls, trim: aircraft.trim, rpm: sheet.observed.rpm, volts: indications.volts, flapReading: indications.gauges.flapsDeg.value,
      rows: shutdownChecks({ sheet, aircraft }), revision: sheet.revision, interrupted: sheet.interrupted, ready: !!verified(s),
    },
  };
}
export type ParkingSeat = ReturnType<typeof observeParking>;
