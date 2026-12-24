// SEC-044. Fictional, parked, typed turns from docs/product/radio.md.
// One fixed radio. No motion, voice, devices or availability assumptions.
import { MAX_CALL_LENGTH, parseCall } from "./calls";
import { deliver, G1, issue, type ClearanceLedger } from "./clearances";
import { compareReadback, type ReadbackProgress, type ReadbackResult } from "./readback";
import { createSession, parked, type Evidence, type Model, type Session } from "./session";

const maxCalls = 24;
const replyTicks = 19; // Pilot commits at 1, Ground at 20. No speech duration model.
const instruction = "Skyhawk 734KT, Runway 27, taxi via Alpha, Bravo. Cross Runway 18 at Alpha. Hold short of Runway 27.";
const noReply = "No reply for N734KT. Check the station and your identification.";
const standby = "Standing by. Make your next call when ready.";

type Stamp = Readonly<{ tick: number; turn: number }>;
type Details = ReadbackProgress["confirmed"];
const details: Details = ["runway", "taxiway", "cross", "holdShort"];
type Message = Stamp & Readonly<{ source: "pilot" | "ground"; text: string; unsettled?: Details }>;
type Attempt = Stamp & Pick<ReadbackResult, "outcome" | "attempt"> & Readonly<{ revision: string }>;
export type ContactSeat = typeof parked.world & Readonly<{
  turn: number;
  pending: boolean;
  phase: "request" | "position" | "readback" | "matched" | "ended";
  notice: string | null;
  journal: readonly Message[];
  attempts: readonly Attempt[];
}>;

export type ContactWorld = Readonly<{
  seat: ContactSeat;
  ledger: ClearanceLedger;
  progress: ReadbackProgress | null;
}>;
export type ContactCommand = Readonly<{ kind: "call"; text: string; turn: number }>;
type Reply =
  | { kind: "instruction" | "repeat" }
  | { kind: "prompt"; text: string; phase: "request" | "position" | "readback" };
export type ContactEvent = Readonly<{ turn: number; reply: Reply }>;
export type ContactSession = Session<ContactWorld, ContactCommand, ContactEvent>;

function prompt(text: string, phase: "request" | "position" | "readback"): Reply {
  return { kind: "prompt", text, phase };
}

// A string is a quiet simulation notice, never a line attributed to Ground.
function opening(seat: ContactSeat, text: string): Reply | string {
  const call = parseCall(text);
  const awaitingPosition = seat.phase === "position";
  const phase = awaitingPosition ? "position" : "request";
  const addressed = call.station === seat.station || call.station === "Ground"
    || (awaitingPosition && !call.station);
  if (!addressed || call.aircraft !== seat.callsign || call.issues.some(i => i.kind === "station")) return noReply;
  if (call.issues.some(i => i.reason === "negated")) {
    return prompt("Skyhawk 734KT, verify position and request.", "request");
  }
  if (call.intent === "standby") return standby;
  if (call.intent === "unable") return prompt("Skyhawk 734KT, say intentions.", "request");

  if (call.intent === "clarification" && !call.issues.length
    && call.fields.every(f => f.kind === "aircraft" || f.kind === "station")
    && /\b(say\s+again|repeat)\b/i.test(text)) {
    const last = seat.journal.findLast(message => message.source === "ground");
    return last ? prompt(last.text, phase) : "No Ground call to repeat yet.";
  }

  const request = call.intent === "request";
  const report = awaitingPosition && (call.intent === "report" || call.intent === "correction");
  const extra = call.fields.some(f => !["aircraft", "station", "request", "position"].includes(f.kind));
  if (extra || call.issues.length || (!request && !report)) {
    // An unknown location or ambiguous request cannot be completed from the seat label.
    if (awaitingPosition || call.issues.some(i => i.kind === "position")) {
      return prompt(awaitingPosition ? "Skyhawk 734KT, verify position."
        : "Skyhawk 734KT, verify position and request.", phase);
    }
    return prompt("Skyhawk 734KT, say again.", phase);
  }
  if (!call.position) return prompt("Skyhawk 734KT, say position.", "position");
  if (call.position !== seat.position) return prompt("Skyhawk 734KT, verify position.", "position");
  return { kind: "instruction" };
}

function finish(seat: ContactSeat): ContactSeat {
  if (seat.turn < maxCalls || seat.phase === "matched" || seat.pending) return seat;
  return { ...seat, phase: "ended", notice: `This attempt reached ${maxCalls} calls. Review or try again.` };
}

const change: Model<ContactWorld, ContactCommand, ContactEvent>["change"] = (world, action, tick) => {
  const { seat } = world;
  if (action.source === "step" || seat.phase === "matched" || seat.phase === "ended") return { world };

  if (action.source === "model") {
    const { turn, reply } = action.event;
    if (!seat.pending || turn !== seat.turn) return { world };
    const journal: Message[] = [...seat.journal, {
      source: "ground", text: reply.kind === "prompt" ? reply.text : instruction, tick, turn,
      // Snapshot only field names on receipt. A later repair clears progress,
      // and omissions on this turn alone cannot describe what carried over.
      ...(reply.kind === "prompt" && seat.phase === "readback"
        ? { unsettled: details.filter(field => !world.progress?.confirmed.includes(field)) }
        : {}),
    }];
    let ledger = world.ledger;
    const evidence: Evidence[] = [];
    if (reply.kind === "instruction") {
      // Issuance and reception coincide only in this fully audible fixture.
      ledger = deliver(issue(ledger, G1), G1, "received");
      evidence.push({ source: "controller", kind: "issue", entity: "own", data: { turn, revision: G1.revision } });
    }
    evidence.push({ source: "radio", kind: "received", entity: "own", data: { turn, kind: reply.kind } });
    const phase = reply.kind === "prompt" ? reply.phase : "readback";
    return {
      world: { ...world, ledger, seat: finish({ ...seat, pending: false, phase, journal }) },
      evidence, invalidateReception: true,
    };
  }

  const { command } = action;
  if (seat.pending || !command || command.kind !== "call" || command.turn !== seat.turn || seat.journal.at(-1)?.tick === tick
    || typeof command.text !== "string" || command.text.length > MAX_CALL_LENGTH || !command.text.trim()) return { world };

  const { text } = command;
  const turn = seat.turn + 1;
  let { attempts } = seat;
  let phase: ContactSeat["phase"] = seat.phase;
  let { progress, ledger } = world;
  let response: Reply | string | null;
  if (phase === "readback") {
    const revision = G1.revision;
    const result = compareReadback(ledger, {
      text, revision, station: seat.station, channelKHz: seat.channelKHz,
    }, progress);
    const { attempt, outcome } = result;
    ledger = result.ledger;
    progress = result.progress;
    attempts = [...attempts, { tick, turn, revision, attempt, outcome }];
    if (outcome === "matched") {
      phase = "matched";
      response = null;
    } else if (outcome === "repeat") response = { kind: "repeat" };
    else if (outcome === "standby") response = standby;
    else response = result.prompt ? prompt(result.prompt, "readback") : noReply;
  } else {
    response = opening(seat, text);
  }

  const reply = response && typeof response !== "string" ? response : null;
  const next = finish({
    ...seat, turn, phase, attempts, pending: !!reply, notice: typeof response === "string" ? response : null,
    journal: [...seat.journal, { source: "pilot", text, turn, tick }],
  });
  return {
    world: { seat: next, ledger, progress },
    evidence: [{ source: "pilot", kind: "call", entity: "own", data: { turn, phase: seat.phase } }],
    schedule: reply ? [{ tick: tick + replyTicks, id: "ground-" + turn, phase: "receive", event: { turn, reply } }] : [],
    invalidateReception: true,
  };
};

export function startContact(id: string): ContactSession {
  const seat: ContactSeat = {
    ...parked.world, phase: "request", turn: 0, pending: false, notice: null, journal: [], attempts: [],
  };
  return createSession<ContactWorld, ContactCommand, ContactEvent>(id, {
    ...parked, world: { seat, ledger: [], progress: null }, change,
  });
}

export function observeContact(world: ContactWorld): ContactSeat {
  return world.seat;
}

type ComparedReply = Stamp & Pick<Attempt, "outcome"> & {
  text: string;
  fields: Attempt["attempt"]["fields"];
  ground: Message | undefined;
  open: Details | undefined;
  reopened: Details;
  interruptedBy?: Pick<Message, "tick" | "text">;
};

/** Stopped comparison only. The journal is bounded to 24 pairs. A repeat,
 * standby, unidentified call or another aircraft cannot unlock an example. */
export function contactReadbacks(seat: ContactSeat) {
  let prior = details;
  const replies: ComparedReply[] = [];
  for (const { turn, tick, outcome, attempt } of seat.attempts) {
    const ground = seat.journal.find(line => line.turn === turn && line.source === "ground" && line.tick > tick);
    const open = outcome === "matched" ? [] : ground?.unsettled;
    const reopened = open?.filter(field => !prior.includes(field)) ?? [];
    if (open) prior = open;
    const { call, fields } = attempt;
    const detail = call.fields.some(f => !f.superseded && details.some(field => field === f.kind));
    const previous = replies.at(-1);
    const followUp = previous && outcome === "clarify" && call.issues.length > 0;
    if (call.aircraft === seat.callsign && ["matched", "repair", "clarify"].includes(outcome) && (detail || followUp)) {
      replies.push({ turn, tick, text: call.text, outcome, fields, ground, open, reopened });
    } else if (previous && reopened.length && open?.length === details.length) {
      // Ground has now replied to an intervening call that withdrew all
      // progress. Explain the break without counting it as a pilot readback.
      previous.interruptedBy = { tick, text: call.text };
    }
  }
  return replies;
}
