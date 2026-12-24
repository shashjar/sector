// SEC-048 · Fictional Alder Bend. Original words adapted from lesson.ts
// "sequence" through "taxi-back". All wording and exercise requirements
// await instructor review. This model judges neither spacing nor a safe flight.
import { mhz, parseChannel } from "../avionics";
import type { Receipt, Transmission } from "./airtime";
import { MAX_CALL_LENGTH, parseCall } from "./calls";
import {
  acknowledge, checkAction, clearances, closeMovement, consume, deliver, issue, type ClearanceLedger,
} from "./clearances";
import { departed, type Departure } from "./departureRadio";
import { field, services, start, traffic } from "./fixtures/localLesson";
import { radioRequest } from "./readback";
import { stepMs } from "./session";
import type { surfaceAt } from "./surface";

const { tower, ground } = services;
const { land } = clearances;
export const straightInCallsign = "N374KT";
const script = {
  entry: "enter left downwind Runway 27, report midfield.",
  abeam: "change of instructions, enter left downwind Runway 27, report abeam the numbers.",
  rejoin: "make left traffic Runway 27, report midfield downwind.",
  sequence: "number two, follow the Skyhawk on final. Report traffic in sight.",
  look: "continue downwind, report traffic in sight.",
  continue: "continue.",
  approach: "traffic ahead. Base at your discretion, Runway 27.",
  clearBase: "preceding traffic clear. Base at your discretion, Runway 27.",
  occupied: "continue. Traffic on Runway 27.",
  release: "preceding traffic clear, continue.",
  land: "Runway 27, cleared to land.",
  goAround: "go around.",
  handoff: "contact Ground 121.700.",
} as const;

type Script = keyof typeof script;
type Phase = "inbound" | "entry" | "report" | "sequence" | "continue" | "land" |
  "goAround" | "rollout" | "handoff" | "ground" | "requested";
type Leader = "unknown" | "final" | "occupied" | "clear";
type Exit = "D" | "E";
type Fix =
  | { point: "quarry" | "unknown" }
  | { point: "midpoint" | "abeam"; runway: string; side: "left" | "right" }
  | { point: "final"; runway: string };
type Position = Readonly<Fix | { point: "climb" | "rollout" }>;
type Turn = Readonly<{ sequence: number }>;
type Instruction = Readonly<{ id: number; script: Script }>;
// The first sample identifies an uninterrupted run. Two acquisitions on
// the same tick must still be distinct after an intervening explicit loss.
type Sighting = Readonly<{ first: Readonly<{ tick: number }>; tick: number }>;
type Snapshot = Readonly<{ position: Position; sighting: Sighting | null; exit: Exit | null; stopped: boolean }>;

export type ArrivalTransmission = Transmission & Readonly<{
  source: "pilot" | "tower";
  circuit: number;
  replyTo: number | null;
  issued?: number;
  heard: number | null;
  atKey?: Snapshot;
  heardCode?: string;
}>;
type RecordEntry = Readonly<{
  transmission: ArrivalTransmission;
  finished?: number;
  receipt?: Receipt | { status: "discarded" };
  report?: ReturnType<typeof interpret>;
}>;

// Review/controller data. Each circuit owns its own ledger, even if the
// landing words are identical. A new circuit cannot resurrect a prior grant.
export type Arrival = Snapshot & Readonly<{
  departure?: true; // Closed traffic from an actual takeoff, no Quarry contact.
  leader: typeof traffic[0]["callsign"] | typeof straightInCallsign;
  base: Readonly<{ sequenced: number; received: number | null }> | null;
  tick: number;
  phase: Phase;
  traffic: Leader;
  sequence: Readonly<{ aircraft: string; report: "seen" | "unseen" | null; supported: boolean }> | null;
  ledger: ClearanceLedger;
  previous: readonly ClearanceLedger[];
  instruction: Instruction | null;
  heard: number | null;
  disputed: boolean;
  goAround: "pilot" | "tower" | null;
  touchdown: null | "authorized" | "unresolved";
  turn: Turn;
  pending: Readonly<Record<"pilot" | "tower", ArrivalTransmission | null>>;
  journal: readonly RecordEntry[];
  ended: boolean;
}>;

export type ArrivalEvent =
  | { kind: "call"; text: string; turn: Turn; channelKHz: number | null; heardCode?: string }
  | { kind: "delivery"; transmission: ArrivalTransmission; receipt: Receipt; currentCode?: string }
  | { kind: "position"; fix: Fix }
  | { kind: "traffic"; traffic: Leader }
  | { kind: "sighting"; aircraft: string; acquired: boolean | null }
  | { kind: "amend" | "towerGoAround" | "releaseSequence" | "continueApproach" | "occupiedFinal"; current: Instruction }
  | { kind: "land"; current: Instruction; aircraft: string; runway: string }
  | { kind: "pilotGoAround" | "climb" }
  | { kind: "touchdown"; runway: string; supported?: boolean }
  | { kind: "surface"; sample: ReturnType<typeof surfaceAt> };

export function startArrival(encounter: "standalone" | "return" = "standalone"): Arrival {
  return {
    leader: encounter === "return" ? straightInCallsign : traffic[0].callsign, base: null,
    tick: 0, phase: "inbound", position: { point: "unknown" }, traffic: "unknown",
    sequence: null, sighting: null, ledger: [], previous: [], instruction: null, heard: null,
    disputed: false, goAround: null, touchdown: null, exit: null, stopped: false, turn: { sequence: 0 },
    pending: { pilot: null, tower: null }, journal: [], ended: false,
  };
}

// Pair with the audible captions from SEC-049. Never show pending slots,
// the comparison, the controller's traffic picture or the answer in the seat.
export function observeArrival({ turn, pending, journal, ended }: Arrival) {
  const calls = journal.flatMap(({ transmission: { source, tick, channelKHz, text } }) =>
    source === "pilot" ? [{ tick, channelKHz, text }] : []);
  return { turn, calls, transmitting: !!pending.pilot, ended };
}

function onFinal(state: Arrival) {
  return state.position.point === "final" && state.position.runway === field.pattern.runway;
}

export function arrivalAuthority(state: Arrival) {
  return !state.ended && state.phase === "land" && state.heard !== null && !state.disputed
    && onFinal(state) && state.traffic === "clear"
    && checkAction(state.ledger, land, land.actions[0]) === "available";
}

// Match the complete residual phrase, never a bag of keywords. The shared
// parser supplies original identification spans, phonetics and ambiguity.
// Its surface grammar cannot recognize all pattern terms, so leave every
// other word in place for the narrow exercise grammar below.
const phrases = [
  ["inbound", /^(?:over|at) (?:the )?quarry inbound (?:for )?(?:a )?full[ -]stop(?: with (?:information )?(alfa|alpha|bravo))?$/],
  ["entry", /^(?:enter(?:ing)? )?left downwind (?:runway )?27 report midfield(?: downwind)?$/],
  ["abeam", /^(?:enter(?:ing)? )?left downwind (?:runway )?27 report abeam(?: the numbers)?$/],
  ["rejoin", /^(?:make )?left traffic (?:runway )?27 report midfield(?: downwind)?$/],
  ["midpoint", /^midfield left downwind (?:runway )?27 (?:request )?full[ -]stop$/],
  ["numbers", /^left downwind (?:runway )?27 abeam(?: the numbers)? (?:request )?full[ -]stop$/],
  ["unseen", /^(?:negative contact|traffic (?:not in sight|lost)|lost traffic|looking for traffic)$/],
  ["seen", /^traffic in sight number (?:two|2) (?:will )?follow(?: request full[ -]stop)?$/],
  ["continue", /^continu(?:e|ing)$/],
  ["land", /^(?:(?:runway )?27 cleared to land|cleared to land (?:runway )?27)$/],
  ["goAround", /^going around(?: (?:runway )?27)?(?: traffic on the runway)?$/],
  ["clear", /^clear of (?:runway )?27 at (delta|echo)$/],
  ["taxi", /^clear of (?:runway )?27 at (delta|echo) request taxi to (?:the )?west ramp$/],
] as const;
type Intent = typeof phrases[number][0] | "handoff" | "repeat" | "other" | "unclear" | "unidentified";

function interpret(text: string, channel: number): { intent: Intent; exit?: Exit; code?: string } {
  const call = parseCall(text);
  if (!call.aircraft) return { intent: "unidentified" };
  if (call.aircraft !== start.callsign) return { intent: "other" };
  const names = call.fields.filter(f => f.kind === "aircraft" || f.kind === "station");
  function remaining(withStation: boolean) {
    const parts: string[] = [];
    let cursor = 0;
    for (const field of names) {
      if (withStation && field.kind === "station") continue;
      parts.push(text.slice(cursor, field.start));
      cursor = field.end;
    }
    parts.push(text.slice(cursor));
    // Never join a phrase across an embedded station or identification.
    const body = parts.filter(part => /[^\s,.]/.test(part));
    return body.length !== 1 ? "" : body[0].toLowerCase().replace(/[,\s]+/g, " ")
      .trim().replace(/\.$/, "").trim().replace(/\btwo seven\b/g, "27");
  }
  // In an explicit handoff readback "Ground" names the destination.
  // A bare address on the wrong radio is not such an acknowledgment.
  const handoff = /^(?:(over to|contact) )?ground(?: (\d{3}\.\d{1,3}))?$/.exec(remaining(true));
  if (channel === tower.channelKHz && handoff && (handoff[1] || handoff[2])) {
    return { intent: !handoff[2] || parseChannel(handoff[2]) === ground.channelKHz ? "handoff" : "unclear" };
  }
  const service = channel === tower.channelKHz ? tower : ground;
  if (call.station && call.station !== service.station && call.station !== service.station.split(" ").at(-1)) return { intent: "other" };
  if (call.issues.some(i => i.kind === "station")) return { intent: "unclear" };
  if (radioRequest(call) === "repeat") return { intent: "repeat" };
  const body = remaining(false);
  for (const [intent, pattern] of phrases) {
    const match = pattern.exec(body);
    if (!match) continue;
    if ((intent === "taxi" || intent === "inbound") && !call.station) return { intent: "unclear" };
    if (intent === "inbound") return { intent, code: match[1]?.[0].toUpperCase() };
    return match[1] ? { intent, exit: match[1] === "delta" ? "D" : "E" } : { intent };
  }
  return { intent: "unclear" };
}

function finish(state: Arrival, tx: ArrivalTransmission, patch: Partial<RecordEntry>): Arrival {
  const journal = state.journal.map(row => row.transmission === tx ? { ...row, finished: state.tick, ...patch } : row);
  return { ...state, journal, pending: { ...state.pending, [tx.source]: null } };
}

function discard(state: Arrival, source: "pilot" | "tower"): Arrival {
  const tx = state.pending[source];
  return tx ? finish(state, tx, { receipt: { status: "discarded" } }) : state;
}

function send(state: Arrival, source: "pilot" | "tower", text: string, channelKHz: number, order?: Script, heardCode?: string): Arrival {
  state = discard(state, source);
  const { instruction, position, exit, sighting, stopped } = state;
  const id = state.journal.length + 1;
  // A requested retransmission has a fresh radio ID. A withdrawal queued
  // against the original instruction must still apply after that repeat.
  const current = order && order !== instruction?.script ? { id, script: order } : instruction;
  const transmission: ArrivalTransmission = Object.freeze({
    id, source, text, channelKHz, circuit: state.previous.length + 1, tick: state.tick,
    replyTo: instruction?.id ?? null, issued: order ? current?.id : undefined, heard: state.heard,
    atKey: source === "pilot" ? { position, sighting, exit, stopped } : undefined, heardCode,
  });
  const next = {
    ...state, instruction: current, heard: order ? null : state.heard,
    pending: { ...state.pending, [source]: transmission }, journal: [...state.journal, { transmission }],
  };
  if (id < 64) return next;
  return { ...discard(discard(next, "tower"), "pilot"), ended: true, ledger: closeMovement(next.ledger) };
}

function instruct(state: Arrival, phase: Phase, order: Script) {
  return send({ ...state, phase }, "tower", "Skyhawk 734KT, " + script[order], tower.channelKHz, order);
}

// Use the same left-traffic instruction as a re-entry, in a fresh ledger.
// This is an issued transmission. Neither reception nor acceptance follows
// from starting the circuit, and the old takeoff cannot grant a landing.
export function closedTraffic(state: Arrival, takeoff: Departure, tick: number): Arrival | null {
  if (state.tick !== tick - 1 || state.ended || state.phase !== "inbound" || state.journal.length
    || state.ledger.some(r => r.instruction.scope === "movement") || !departed(takeoff, "pattern")) return null;
  return instruct({ ...state, tick, departure: true }, "entry", "rejoin");
}

function verify(state: Arrival, detail: string) {
  return send(state, "tower", "Skyhawk 734KT, " + detail + ".", tower.channelKHz);
}

type Report = ReturnType<typeof interpret>;
function respond(state: Arrival, tx: ArrivalTransmission, { intent, exit, code }: Report, currentCode?: string): Arrival {
  const { phase, instruction, heard } = state;
  const then = tx.atKey!;
  if (intent === "other" || state.pending.tower || tx.circuit !== state.previous.length + 1
    || tx.replyTo !== (instruction?.id ?? null) || tx.heard !== heard) return state;
  if (tx.channelKHz === ground.channelKHz) {
    return phase === "ground" && intent === "taxi" && exit && exit === then.exit && exit === state.exit
      && state.stopped && then.stopped ? { ...state, phase: "requested" } : state;
  }
  if (intent === "unidentified") {
    if (phase === "report" && state.departure && then.position.point === "unknown") {
      return { ...state, phase: "entry" };
    }
    return phase === "land" ? { ...state, disputed: true } : state;
  }
  if (intent === "repeat" && instruction && phase !== "requested") {
    const reset = phase === "report" ? "entry" : phase === "ground" ? "handoff" : phase;
    return instruct(phase === "land" ? { ...state, disputed: true } : state, reset, instruction.script);
  }
  // An actual climb precedes this report. A pilot who never heard the
  // Tower go-around can still report the maneuver and get a fresh entry.
  if (phase === "goAround") {
    if (intent !== "goAround" || then.position.point !== "climb" || state.position.point !== "climb") return state;
    return instruct({
      ...state, ledger: state.ledger.filter(row => row.instruction.scope === "restriction"),
      previous: [...state.previous, state.ledger], sighting: null,
      disputed: false, sequence: null, goAround: null, base: null,
    }, "entry", "rejoin");
  }
  if (instruction && heard === null) return state;

  switch (phase) {
    case "inbound":
      if (code && (tx.heardCode !== code || currentCode !== code)) return verify(state, "verify current airport information");
      return intent === "inbound" && then.position.point === "quarry"
        ? instruct(state, "entry", "entry") : verify(state, "say position and intentions");
    case "entry":
      return instruction?.script === intent ? { ...state, phase: "report" }
        : verify(state, "verify entry and reporting point");
    case "report": {
      const fix = then.position;
      if (state.departure && fix.point === "unknown"
        && (intent === "unclear" || intent === "entry" || intent === "abeam")) {
        return verify({ ...state, phase: "entry" }, "verify entry and reporting point");
      }
      const abeam = instruction?.script === "abeam";
      if (intent !== (abeam ? "numbers" : "midpoint") || fix.point !== (abeam ? "abeam" : "midpoint")
        || fix.side !== field.pattern.turn || fix.runway !== field.pattern.runway) {
        return verify(state, state.departure ? "verify position, runway and intentions" : "verify position and runway");
      }
      if (state.traffic !== "final") return instruct(state, "continue", "continue");
      const base = state.leader === straightInCallsign ? { sequenced: state.tick, received: null } : null;
      const sequence = { aircraft: state.leader, report: null, supported: false };
      return instruct({ ...state, base, sequence }, "sequence", "sequence");
    }
    case "sequence":
    case "continue": {
      if (!state.sequence || state.traffic === "clear") return state;
      if (intent !== "unseen" && intent !== "seen") return state;
      // A reported sighting is never proof of acquiring this target.
      const supported = intent === "seen" && then.sighting?.tick === tx.tick
        && state.sighting?.tick === state.tick && then.sighting.first === state.sighting.first;
      const sequence = { ...state.sequence, report: intent, supported };
      // A later sighting report cannot silently reimpose a previous
      // downwind instruction after a base turn was already released.
      if (state.base?.received) return { ...state, sequence };
      if (intent === "unseen") return instruct({ ...state, sequence }, "sequence", "look");
      return supported ? instruct({ ...state, sequence }, "continue", "continue") : { ...state, sequence };
    }
    case "land":
      return intent === "land" ? { ...state, ledger: acknowledge(state.ledger, land), disputed: false }
        : verify({ ...state, disputed: true }, "verify runway and instruction");
    case "rollout":
      if (state.touchdown !== "authorized" || !state.stopped || !then.stopped || !state.exit) return state;
      return intent === "clear" && exit === state.exit && exit === then.exit
        ? instruct(state, "handoff", "handoff") : verify(state, "verify position");
    case "handoff":
      return intent === "handoff" ? { ...state, phase: "ground" } : verify(state, "verify handoff");
    default: return state;
  }
}

function receive(state: Arrival, tx: ArrivalTransmission, receipt: Receipt, currentCode?: string): Arrival {
  const report = tx.source === "pilot" && receipt.status === "received"
    && (tx.channelKHz === tower.channelKHz || tx.channelKHz === ground.channelKHz)
    ? interpret(tx.text, tx.channelKHz) : undefined;
  state = finish(state, tx, { receipt, report });
  if (tx.source === "pilot") return report ? respond(state, tx, report, currentCode) : state;
  if (receipt.status !== "missed") state = { ...state, turn: { sequence: state.turn.sequence + 1 } };
  if (!tx.issued || tx.issued !== state.instruction?.id) return state; // clarification prompt
  if (state.base && receipt.status === "received" && !state.base.received
    && (state.instruction.script === "approach" || state.instruction.script === "clearBase")) {
    state = { ...state, base: { ...state.base, received: state.tick } };
  }
  const row = state.ledger.at(-1);
  const ledger = state.phase === "land" && row
    ? deliver(state.ledger, land, receipt.status, row.transmission + 1) : state.ledger;
  return { ...state, ledger, heard: receipt.status === "received" ? tx.id : null };
}

function withdraw(state: Arrival): Arrival {
  const next = { ...state, goAround: "tower" as const, ledger: closeMovement(state.ledger) };
  return instruct(next, "goAround", "goAround");
}

// The movement host owns rollout continuity. Consume its measured corners,
// not a seat coordinate, paint line or the reported exit. Sensor uncertainty
// within 1e-8 m of the boundary remains unresolved as in ground-route/measure.
function vacated({ state, corners }: ReturnType<typeof surfaceAt>): Exit | null {
  if (corners.length !== 4 || !(state.headingTrueDeg > 90 && state.headingTrueDeg < 270)
    || !Number.isFinite(state.speedMps) || state.speedMps < 0) return null;
  for (const way of ["D", "E"] as const) {
    const [center, limit] = field.holds[way === "D" ? "d27" : "e27"].line;
    const beforeTurn = field.links[way === "D" ? "dF" : "eF"].turns[0][0][1];
    if (corners.every(([x, y]) => Math.abs(x - center) <= field.taxiwayWidthM / 2
      && y < limit - 1e-8 && y >= beforeTurn)) return way;
  }
  return null;
}

function rollout(state: Arrival, sample: ReturnType<typeof surfaceAt>): Arrival {
  const exit = vacated(sample);
  const stopped = sample.state.speedMps === 0 && sample.state.pitchDeg === 0;
  if (state.exit === exit && state.stopped === stopped) return state;
  const next = { ...state, exit, stopped, turn: { sequence: state.turn.sequence + 1 } };
  if (state.phase === "rollout") return next;
  // Movement after the stop invalidates a pending handoff or taxi request.
  return { ...discard(next, "tower"), phase: "rollout", instruction: null, heard: null };
}

/** Trusted model inputs only. Schedule withdrawals before other events,
 * then route pilot calls through COM and step SEC-049. Keep pending objects
 * together at checkpoint and discard superseded slots by identity. A fix
 * means a measured crossing of the named reporting point, not a drawn path.
 * Sample the assigned target before pilot input and reception on each tick.
 * Feed the committed climb, touchdown or exit evidence independently. */
export function changeArrival(state: Arrival, event: ArrivalEvent, tick: number): Arrival {
  if (!Number.isSafeInteger(tick) || !Number.isSafeInteger(tick * stepMs) || tick < state.tick) return state;
  const { pending, phase, instruction } = state;
  const next = { ...state, tick };
  // Neither the radio limit nor any unresolved turn may block the aircraft.
  switch (event.kind) {
    case "pilotGoAround": {
      if (state.touchdown || phase === "goAround") return state;
      // Withdraw now, including during an undelivered clearance or a
      // disputed readback. A later measured climb must precede re-entry.
      return {
        ...discard(next, "tower"), phase: "goAround", goAround: "pilot",
        ledger: closeMovement(state.ledger), instruction: null, heard: null,
        turn: { sequence: state.turn.sequence + 1 },
      };
    }
    case "climb": {
      if (state.touchdown || (phase === "goAround" && state.position.point === "climb")) return state;
      const physical = { ...next, position: { point: "climb" as const }, turn: { sequence: state.turn.sequence + 1 } };
      if (phase === "goAround") return physical;
      return {
        ...discard(physical, "tower"), phase: "goAround", goAround: "pilot",
        ledger: closeMovement(state.ledger), instruction: null, heard: null,
      };
    }
    case "touchdown": {
      if (state.touchdown) return state;
      const authorized = event.supported !== false && event.runway === land.actions[0].runway && arrivalAuthority(state);
      return {
        ...discard(next, "tower"), phase: "rollout", position: { point: "rollout" }, turn: { sequence: state.turn.sequence + 1 },
        touchdown: authorized ? "authorized" : "unresolved", instruction: null, heard: null,
        ledger: authorized ? consume(state.ledger, land, land.actions[0]) : closeMovement(state.ledger),
      };
    }
    case "surface": return state.touchdown ? rollout(next, event.sample) : state;
  }
  if (state.ended) return state;
  switch (event.kind) {
    case "position": {
      if (state.touchdown || phase === "goAround") return state;
      const measured = { ...next, position: { ...event.fix }, turn: { sequence: state.turn.sequence + 1 } };
      return phase === "land" && !onFinal(measured) ? withdraw(measured) : measured;
    }
    case "traffic": {
      if (state.touchdown || !["unknown", "final", "occupied", "clear"].includes(event.traffic)) return state;
      const gap = state.traffic !== "clear" && (!state.sighting || state.sighting.tick < tick - 1);
      const sighting = event.traffic === "unknown" || event.traffic === "clear" ? null : state.sighting;
      const sequence = (gap || event.traffic === "unknown") && state.sequence
        ? { ...state.sequence, supported: false } : state.sequence;
      const seen = { ...next, traffic: event.traffic, sighting, sequence };
      return phase === "land" && event.traffic !== "clear" ? withdraw(seen) : seen;
    }
    case "sighting": {
      if (state.touchdown || event.aircraft !== state.leader || state.traffic === "clear" || state.traffic === "unknown") return state;
      const acquired = event.acquired === true;
      if (!state.sighting && !acquired) return state;
      if (acquired && state.sighting && state.sighting.tick >= tick - 1) {
        return { ...next, sighting: { first: state.sighting.first, tick } };
      }
      const sighting = acquired ? { first: { tick }, tick } : null;
      const sequence = state.sequence ? { ...state.sequence, supported: false } : null;
      return { ...next, sighting, sequence, turn: { sequence: state.turn.sequence + 1 } };
    }
    case "continueApproach":
      if (state.leader !== straightInCallsign || !instruction || event.current !== instruction
        || (phase !== "sequence" && phase !== "continue") || !state.sequence || pending.pilot || pending.tower
        || !state.base || state.base.received || instruction.script === "approach"
        || (state.traffic !== "final" && state.traffic !== "occupied")) return state;
      // Supersede the previous downwind instruction, but retain the
      // unresolved sequence until independently measured runway vacancy.
      return instruct(next, "continue", "approach");
    case "occupiedFinal":
      if (!instruction || event.current !== instruction || !state.base?.received || phase !== "continue"
        || !onFinal(state) || state.traffic !== "occupied" || pending.pilot || pending.tower
        || instruction.script === "occupied") return state;
      return instruct(next, "continue", "occupied");
    case "releaseSequence":
      if (!instruction || event.current !== instruction || !state.sequence || state.traffic !== "clear"
        || (phase !== "sequence" && phase !== "continue")) return state;
      return instruct({ ...next, sequence: null }, "continue", state.base?.received === null ? "clearBase" : "release");
    case "amend":
      if (!instruction || event.current !== instruction || (phase !== "entry" && phase !== "report")
        || instruction.script === "abeam") return state;
      return instruct(next, "entry", "abeam");
    case "towerGoAround":
      if (!instruction || event.current !== instruction || state.touchdown || phase === "goAround") return state;
      return withdraw(next);
    case "land":
      if (!instruction || event.current !== instruction || phase !== "continue" || !state.heard
        || event.aircraft !== land.aircraft || event.runway !== land.actions[0].runway
        || pending.pilot || pending.tower || !onFinal(state) || state.traffic !== "clear"
        || state.base?.received === null || (state.sequence && !state.sequence.supported)) return state;
      return instruct({ ...next, ledger: issue(state.ledger, land) }, "land", "land");
    case "call": {
      const { text, turn, channelKHz } = event;
      if (pending.pilot || turn !== state.turn || typeof text !== "string" || !text.trim()
        || text.length > MAX_CALL_LENGTH || channelKHz === null || !Number.isInteger(channelKHz)
        || parseChannel(mhz(channelKHz)) !== channelKHz) return state;
      return send({ ...next, turn: { sequence: turn.sequence + 1 } }, "pilot", text, channelKHz, undefined, event.heardCode);
    }
    case "delivery": {
      const { transmission: tx, receipt } = event;
      if (!tx || pending[tx.source] !== tx || !["received", "missed", "blocked", "partial"].includes(receipt?.status)) return state;
      return receive(next, tx, receipt, event.currentCode);
    }
    default: return state;
  }
}
