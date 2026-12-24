// SEC-047 · Simulation, fictional Alder Bend v1. Original words adapted
// from lesson.ts "ready". This narrow exchange and all US phraseology
// need instructor review. No separation, performance or abort criteria.
import { mhz, parseChannel } from "../avionics";
import type { Receipt, Transmission } from "./airtime";
import { MAX_CALL_LENGTH, parseCall, type ParsedCall } from "./calls";
import {
  acknowledge, checkAction, clearances, closeMovement, consume, deliver, issue, type ClearanceLedger,
} from "./clearances";
import { services, start } from "./fixtures/localLesson";
import { radioRequest } from "./readback";
import { stepMs } from "./session";

const { tower } = services;
const takeoff = "Skyhawk 734KT, Runway 27, cleared for takeoff.";
const cancel = "Skyhawk 734KT, cancel takeoff clearance. Say intentions when able.";
const scripts = {
  towerHold: "Skyhawk 734KT, hold short of Runway 27.",
  towerLineUp: "Skyhawk 734KT, Runway 27, line up and wait.",
  takeoff, towerTakeoff: takeoff,
  cancelLineUp: "Skyhawk 734KT, cancel line up and wait. Say intentions when able.",
  cancelTakeoff: cancel, cancelTowerTakeoff: cancel,
} as const;
type Revision = keyof typeof scripts;
type Occupancy = "clear" | "occupied" | "unknown"; // Other traffic, including any crossing conflict.
type Position = "short" | "aligned" | "rolling" | "rejecting" | "stopped";
type Turn = Readonly<{ sequence: number }>;

export type DepartureTransmission = Transmission & Readonly<{
  source: "pilot" | "tower";
  revision: Revision | null;
  receipt: number | null; // Exact full instruction heard before the pilot keyed.
}>;
type Entry = Readonly<{
  transmission: DepartureTransmission;
  finished?: number;
  status?: Receipt["status"] | "discarded";
  spans?: Extract<Receipt, { status: "partial" }>["spans"];
  interpretation?: ReturnType<typeof interpret>;
}>;

// Controller and review only. The seat gets observeDeparture() plus
// SEC-049 audible captions. Never render the pending slots or ledger.
export type Departure = Readonly<{
  tick: number;
  // Only the continuing lesson needs a specific departure request. A
  // plan on the card does not tell Tower which way the pilot wants to go.
  itinerary?: { route: "pattern" | "home"; requestedAt: number | null };
  position: Position;
  traffic: Occupancy;
  ledger: ClearanceLedger;
  journal: readonly Entry[];
  turn: Turn;
  pending: Readonly<Record<"pilot" | "tower", DepartureTransmission | null>>;
  heard: number | null;
  disputed: boolean;
  premature: "entry" | "roll" | null;
  ended: boolean;
}>;

export type DepartureEvent =
  | { kind: "call"; text: string; turn: Turn; channelKHz: number | null }
  | { kind: "delivery"; transmission: DepartureTransmission; receipt: Receipt }
  | { kind: "traffic"; traffic: Occupancy }
  | { kind: "lineUp" | "takeoff" }
  | { kind: "cancel"; revision: string }
  | { kind: "aligned" | "roll"; runway: string }
  | { kind: "reject" | "stopped" };

export function startDeparture(traffic: Occupancy = "unknown"): Departure {
  return {
    tick: 0, position: "short", traffic, ledger: [], journal: [], turn: { sequence: 0 },
    pending: { pilot: null, tower: null }, heard: null, disputed: false, premature: null, ended: false,
  };
}

export function observeDeparture({ turn, pending, journal, ended }: Departure) {
  const calls = journal.flatMap(({ transmission: { source, tick, channelKHz, text } }) =>
    source === "pilot" ? [{ tick, channelKHz, text }] : []);
  return { turn, calls, transmitting: !!pending.pilot, ended };
}

/** A plan or a readback alone cannot initiate the next controller exchange.
 * The physical host checks the positive climb and actual aircraft as well. */
export function departed(s: Departure, route: "pattern" | "home") {
  const row = active(s);
  const revision = revisionOf(s);
  if (revision !== "takeoff" && revision !== "towerTakeoff") return false;
  // A fork has its own object graph. Verify the authored runway action,
  // station, caller and consumed cursor, independent of object identity.
  const issued = clearances[revision];
  const receipt = s.journal.find(row => row.transmission.id === s.heard);
  return !!row && !s.ended && !s.premature && !s.disputed && s.position === "rolling"
    && s.itinerary?.route === route && s.itinerary.requestedAt !== null
    && receipt?.status === "received" && receipt.transmission.source === "tower"
    && receipt.transmission.revision === revision && receipt.transmission.channelKHz === issued.channelKHz
    && row.instruction.source === issued.source && row.instruction.replaces === issued.replaces
    && row.instruction.actions.length === issued.actions.length
    && row.delivery === "received" && row.acknowledged && row.next === issued.actions.length
    && checkAction(s.ledger, issued, issued.actions[0]) === "used";
}

function active(state: Departure) {
  return state.ledger.find(entry => !entry.retiredBy && entry.instruction.scope === "movement");
}

function revisionOf(state: Departure): Revision | null {
  const ref = active(state)?.instruction;
  return ref && ref.station === tower.station && ref.channelKHz === tower.channelKHz && ref.aircraft === start.callsign
    && Object.hasOwn(scripts, ref.revision) ? ref.revision as Revision : null;
}

/** Movement host only, after withdrawals and delivery. Authority never starts
 * the airplane. Direct takeoff includes entry, but the roll needs alignment. */
export function departureAuthority(state: Departure): { entry: "takeoff" | "lineUpAndWait" | null; roll: boolean } {
  const revision = revisionOf(state);
  if (!revision) return { entry: null, roll: false };
  const ref = clearances[revision];
  const action = ref.actions[0];
  const available = !state.ended && !state.premature && !state.disputed && state.heard !== null
    && state.traffic === "clear" && (action?.kind === "lineUpAndWait" || action?.kind === "takeoff")
    && checkAction(state.ledger, ref, action) === "available";
  return {
    entry: available && state.position === "short" && action.from === "b" ? action.kind : null,
    roll: available && state.position === "aligned" && action.kind === "takeoff",
  };
}

// Recognize one complete action outside the common parser. Replace it
// with punctuation to preserve original offsets and prevent splicing a
// callsign or runway across an embedded phrase. Unknown residue withholds.
const phrases = [
  ["ready", /\bready\s+for\s+departure(?:[\s,]+request(?:ing)?\s+(?:a\s+)?west(?:bound)?\s+departure)?\b/i],
  ["lineUpAndWait", /\bline\s*up\s+and\s+wait\b/i],
  ["takeoff", /\bcleared\s+for\s+take[ -]?off\b/i],
  ["cancelled", /\btake[ -]?off\s+clearance\s+cancell?ed\b/i],
  ["reject", /\b(?:rejecting\s+take[ -]?off|take[ -]?off\s+rejected)\b/i],
] as const;

const requests = {
  pattern: /\bready\s+for\s+departure[\s,]+request(?:ing)?\s+left\s+closed\s+traffic\b/i,
  home: /\bready\s+for\s+departure[\s,]+request(?:ing)?\s+(?:a\s+)?west(?:bound)?\s+departure\b/i,
};

function interpret(text: string, itinerary?: Departure["itinerary"]) {
  for (const [verb, pattern] of phrases) {
    const spoken = itinerary && verb === "ready" ? requests[itinerary.route] : pattern;
    const match = spoken.exec(text);
    if (!match) continue;
    const span = { start: match.index, end: match.index + match[0].length };
    const call = parseCall(text.replace(spoken, ",".padEnd(match[0].length)));
    return { action: classify(verb, call), span, fields: call.fields, issues: call.issues };
  }
  const call = parseCall(text);
  return { action: classify(undefined, call), fields: call.fields, issues: call.issues };
}

type Verb = typeof phrases[number][0];
type Intent = Verb | "holdShort" | "other" | "unidentified" | "repeat" | "unclear";
function classify(action: Verb | undefined, call: ParsedCall): Intent {
  if (!call.aircraft) return "unidentified";
  if (call.aircraft !== start.callsign || (call.station && call.station !== tower.station && call.station !== "Tower")) return "other";
  if (!action && radioRequest(call) === "repeat") return "repeat";
  if (call.issues.length || /\bcorrection\b/i.test(call.text)
    || call.intent === "unable" || call.intent === "clarification" || call.intent === "standby") return "unclear";
  const details = call.fields.filter(field => field.kind !== "station" && field.kind !== "aircraft");
  if ((action === "reject" || action === "cancelled") && !details.length) return action;
  const [runway] = details;
  if (details.length !== 1 || runway.value !== "27" || (runway.at && runway.at !== "B")) return "unclear";
  if (runway.kind === "holdShort") {
    if (!action) return "holdShort";
    return action === "ready" && call.station && runway.at === "B" ? "ready" : "unclear";
  }
  if (runway.kind !== "runway" || /\btaxi/i.test(call.text.slice(runway.start, runway.end))) return "unclear";
  return action && action !== "ready" ? action : "unclear";
}

// A superseded pending call never counts as heard. Keep why it ended
// alongside the controller evidence, separate from the receiver's own loss.
function discard(state: Departure, source: "tower" | "pilot"): Departure {
  const tx = state.pending[source];
  if (!tx) return state;
  const journal = state.journal.map<Entry>(entry => entry.transmission === tx
    ? { ...entry, finished: state.tick, status: "discarded" } : entry);
  return { ...state, journal, pending: { ...state.pending, [source]: null } };
}

function send(state: Departure, source: "pilot" | "tower", text: string, revision: Revision | null, channelKHz: number): Departure {
  state = discard(state, source);
  const transmission: DepartureTransmission = Object.freeze({
    source, id: state.journal.length + 1, tick: state.tick, text, channelKHz,
    revision, receipt: source === "pilot" ? state.heard : null,
  });
  const next = { ...state, pending: { ...state.pending, [source]: transmission }, journal: [...state.journal, { transmission }] };
  if (next.journal.length < 64) return next;
  return { ...discard(discard(next, "pilot"), "tower"), ended: true, ledger: closeMovement(next.ledger) };
}

function instruct(state: Departure, revision: Revision): Departure {
  const ledger = issue(state.ledger, clearances[revision]);
  if (ledger === state.ledger) return state;
  return send({ ...state, ledger, heard: null, disputed: false }, "tower", scripts[revision], revision, tower.channelKHz);
}

function withdraw(state: Departure): Departure {
  if (state.position !== "short" && state.position !== "aligned") return state;
  switch (revisionOf(state)) {
    case "takeoff": return instruct(state, "cancelTakeoff");
    case "towerTakeoff": return instruct(state, "cancelTowerTakeoff");
    case "towerLineUp": return instruct(state, "cancelLineUp");
    default: return state;
  }
}

function respond(state: Departure, tx: DepartureTransmission, words: Intent): Departure {
  if (words === "other" || state.pending.tower) return state;
  const revision = revisionOf(state);
  if (tx.revision !== revision || tx.receipt !== state.heard || state.position === "rolling") return state;
  // Don't answer an unidentified caller as our own. Suspend the exercise
  // on ambiguous identity until a clean, addressed readback resolves it.
  if (words === "unidentified") {
    const row = active(state);
    return row?.instruction.actions[row.next] && state.heard ? { ...state, disputed: true } : state;
  }
  // A consumed lineup cannot be replayed as an unspent entry while
  // the airplane is already on the runway waiting for a new instruction.
  if (revision === "towerLineUp" && state.position === "aligned") {
    return send(state, "tower", "Skyhawk 734KT, stand by.", null, tower.channelKHz);
  }
  if (words === "repeat" && revision) {
    return send({ ...state, heard: null, disputed: true }, "tower", scripts[revision], revision, tower.channelKHz);
  }
  if (state.position === "rejecting" || state.position === "stopped") {
    return words === "reject" ? send(state, "tower", "Skyhawk 734KT, say intentions when able.", null, tower.channelKHz) : state;
  }
  if (state.premature) return state;
  if (!revision && words === "ready" && state.position === "short") {
    if (state.itinerary) state = { ...state, itinerary: { ...state.itinerary, requestedAt: state.tick } };
    return instruct(state, state.traffic === "clear" ? "takeoff" : "towerHold");
  }
  const instruction = revision && clearances[revision];
  if (instruction && state.heard === null) return state;
  if (instruction && !instruction.actions.length) {
    return words === "cancelled" && revision !== "cancelLineUp"
      ? { ...state, ledger: acknowledge(state.ledger, instruction) } : state;
  }
  if (instruction && instruction.actions[0].kind === words) {
    return { ...state, ledger: acknowledge(state.ledger, instruction), disputed: false };
  }
  const prompt = instruction ? "Skyhawk 734KT, verify runway and instruction." : "Skyhawk 734KT, say position and request.";
  return send({ ...state, disputed: !!instruction }, "tower", prompt, null, tower.channelKHz);
}

function receive(state: Departure, tx: DepartureTransmission, receipt: Receipt): Departure {
  const { source, revision } = tx;
  const { status } = receipt;
  const spans = receipt.status === "partial" ? receipt.spans : undefined;
  const interpretation = source === "pilot" && status === "received" && tx.channelKHz === tower.channelKHz
    ? interpret(tx.text, state.itinerary) : undefined;
  const journal = state.journal.map<Entry>(entry => entry.transmission === tx
    ? { ...entry, finished: state.tick, status, spans, interpretation } : entry);
  state = { ...state, pending: { ...state.pending, [source]: null }, journal };
  if (source === "pilot") return interpretation ? respond(state, tx, interpretation.action) : state;
  if (status !== "missed") state = { ...state, turn: { sequence: state.turn.sequence + 1 } };
  const row = active(state);
  if (!row || !revision || revision !== revisionOf(state)) return state;
  // A repeat after a good receipt has its own identity, even when the
  // ledger keeps the original delivery. No earlier draft can settle it.
  const ledger = deliver(state.ledger, row.instruction, status, row.transmission + 1);
  return { ...state, ledger, heard: status === "received" ? tx.id : null };
}

function movement(state: Departure, kind: "aligned" | "roll", runway: string): Departure {
  const { entry, roll } = departureAuthority(state);
  const row = active(state);
  const position = kind === "roll" ? "rolling" : "aligned";
  if (!row || runway !== "27" || !(kind === "roll" ? roll : entry)) {
    return {
      ...discard(state, "tower"), position, ledger: closeMovement(state.ledger),
      premature: state.premature ?? (kind === "roll" ? "roll" : "entry"),
    };
  }
  if (kind === "aligned" && entry === "takeoff") return { ...state, position };
  const ledger = consume(state.ledger, row.instruction, row.instruction.actions[row.next]);
  return { ...state, position, ledger };
}

/** Model inputs only. Route a pilot command through routeCom first. Apply
 * withdrawals and traffic before pilot input and SEC-049 receipts each tick.
 * Discard superseded slots by identity and schedule new pending replies.
 * Alignment, roll, rejection and stop are observations from the movement
 * host. None can be generated by a readback, replay or radio completion. */
export function changeDeparture(state: Departure, event: DepartureEvent, tick: number): Departure {
  if (!Number.isSafeInteger(tick) || !Number.isSafeInteger(tick * stepMs) || tick < state.tick) return state;
  const { pending, position } = state;
  const next = { ...state, tick };
  // An exhausted or disputed radio never prevents reporting physical events.
  switch (event.kind) {
    case "aligned": return position === "short" ? movement(next, event.kind, event.runway) : state;
    case "roll": return position === "short" || position === "aligned" ? movement(next, event.kind, event.runway) : state;
    case "reject": return position === "rolling" ? {
      ...discard(next, "tower"), position: "rejecting", ledger: closeMovement(state.ledger),
      turn: { sequence: state.turn.sequence + 1 },
    } : state;
    case "stopped": return position === "rejecting" ? { ...next, position: "stopped" } : state;
  }
  if (state.ended) return state;
  switch (event.kind) {
    case "cancel":
      if (event.revision !== revisionOf(state)) return state;
      return withdraw(next);
    case "traffic":
      if (event.traffic === state.traffic || !["clear", "occupied", "unknown"].includes(event.traffic)) return state;
      return event.traffic === "clear" ? { ...next, traffic: event.traffic } : withdraw({ ...next, traffic: event.traffic });
    case "lineUp":
      if (position !== "short" || state.traffic !== "clear" || state.disputed || pending.pilot || pending.tower) return state;
      return instruct(next, "towerLineUp");
    case "takeoff":
      if (position !== "aligned" || state.traffic !== "clear" || state.disputed || pending.pilot || pending.tower) return state;
      return instruct(next, "towerTakeoff");
    case "call": {
      const { text, turn, channelKHz } = event;
      if (turn !== state.turn || pending.pilot || typeof text !== "string" || !text.trim()
        || text.length > MAX_CALL_LENGTH || channelKHz === null || !Number.isInteger(channelKHz)
        || parseChannel(mhz(channelKHz)) !== channelKHz) return state;
      return send({ ...next, turn: { sequence: turn.sequence + 1 } }, "pilot", text, revisionOf(state), channelKHz);
    }
    case "delivery": {
      const { transmission: tx, receipt } = event;
      if (!tx || pending[tx.source] !== tx || !["received", "missed", "partial", "blocked"].includes(receipt?.status)) return state;
      return receive(next, tx, receipt);
    }
    default: return state;
  }
}
