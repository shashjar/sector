// Scripted, text-only Alder Bend. See flight/{contracts,field,evidence}.md and
// radio.md. The host owns the clock, actual COM routes, coverage and airtime.
// Pilot controls cannot issue instructions, report motion or deliver calls.
import { spellOut } from "../../phonetics";
import type { Field } from "../atis";
import { mhz, parseChannel } from "../avionics";
import { MAX_CALL_LENGTH, otherGroundAddress, parseCall } from "./calls";
import {
  checkAction, clearances, closeMovement, consume, deliver, issue, readClearance,
  type ClearanceLedger, type GroundPose,
} from "./clearances";
import { field, services, start, trainer, weather } from "./fixtures/localLesson";
import { compareReadback, radioRequest, type ReadbackProgress, type ReadbackResult } from "./readback";
import { stepMs } from "./session";
import { prepareWeather, type Weather } from "./weather";

export const copyFields = ["code", "time", "wind", "altimeter", "runway", "notice"] as const satisfies readonly Field[];
export const noteLimit = 160;
export type GroundNotes = Readonly<Record<typeof copyFields[number], string>>;
type Report = Weather["report"];
type Revision = "G1" | "G2" | "G3" | "charlieStop";
type Source = "pilot" | "ground" | "atis";
type Turn = Readonly<{ sequence: number }>;
type Place = "park" | "west" | "clear" | "east" | "c";
type Copy = Readonly<{ tick: number; notes: GroundNotes; reportId: number | null }>;
type Line = Readonly<{
  tick: number; id: number; source: Source | "gap"; text: string; channelKHz: number; partial?: true;
}>;
type Attempt = Pick<ReadbackResult, "outcome" | "attempt"> & Readonly<{ id: number; revision: Revision }>;

export type GroundReceipt =
  | { status: "received" | "blocked" | "missed" }
  | { status: "partial"; spans: readonly (readonly [number, number])[] };

// Controller data only. Stable id for journal/replay, object identity for
// delivery. A checkpoint clones the world and its scheduled events together.
export type GroundTransmission = Line & Readonly<{
  source: Source;
  revision?: Revision;
  report?: Report;
  replyTo?: number;
  heardRevision?: number;
}>;

export type GroundCommand =
  | { kind: "copy"; turn: Turn; notes: GroundNotes; reportId?: number | null }
  | { kind: "call"; turn: Turn; text: string };

export type GroundEvent =
  | Extract<GroundCommand, { kind: "copy" }>
  | (Extract<GroundCommand, { kind: "call" }> & { channelKHz: number | null })
  | { kind: "broadcast" | "update" }
  | { kind: "delivery"; transmission: GroundTransmission; receipt: GroundReceipt }
  | { kind: "arrive"; place: Exclude<Place, "park">; pose: GroundPose }
  | { kind: "amend"; revision: "G2" | "G3" }
  | { kind: "amend"; revision: "charlieStop"; pose: GroundPose };

export type GroundWorld = Readonly<{
  tick: number;
  turn: Turn;
  profile: "parked" | "ramp";
  position: Place | "between" | "b";
  notice: string | null;
  journal: readonly Line[];
  copies: readonly Copy[];
  attempts: readonly Attempt[];
  ledger: ClearanceLedger;
  progress: ReadbackProgress | null;
  weather: Report;
  heard: Readonly<{ id: number; report: Report }> | null;
  reported: number | null;
  requested: boolean;
  located: boolean;
  progressive: boolean;
  serial: number;
  // A continuing visit can inherit high radio IDs from an earlier flight.
  // Only this visit's allocations spend the new bounded record.
  serialBase?: number;
  lastGround: number;
  lastPrompt: string | null;
  updateDue: boolean;
  pending: Readonly<Record<Source, GroundTransmission | null>>;
}>;

const ground = services.ground.channelKHz;
// Continuous ATIS occupies five slots a minute, even while unmonitored.
// A ground journey needs a longer, still bounded log than a desk exercise.
const limit = { parked: 96, ramp: 320 } as const;

function full(world: GroundWorld) {
  return world.serial - (world.serialBase ?? 0) >= limit[world.profile];
}

const verify = "Skyhawk 734KT, verify current airport information.";
const repeat = "Skyhawk 734KT, say again.";
const noReply = "No reply for N734KT. Check the frequency, station and aircraft identification.";
export const groundWords: Readonly<Record<Revision, string>> = Object.freeze({
  G1: "Skyhawk 734KT, Runway 27, taxi via Alpha, Bravo. Cross Runway 18 at Alpha. Hold short of Runway 27.",
  G2: "Skyhawk 734KT, amended taxi instructions, taxi via Alpha, hold short of Runway 18.",
  G3: "Skyhawk 734KT, cross Runway 18 at Alpha, taxi via Alpha, Bravo. Hold short of Runway 27 at Bravo.",
  charlieStop: "Skyhawk 734KT, amended taxi instructions, taxi via Alpha, Charlie. Hold short of Runway 27 at Charlie.",
});

export function groundConditions(updateTick?: number) {
  const issues = [{ tick: 0, conditions: { ...weather, notice: "Bird activity near the river." } }];
  const update = { tick: updateTick, conditions: { ...weather, revision: 2, notice: "Bird activity near the departure end of Runway 27." } };
  const result = prepareWeather({ startUtcSec: 18 * 3600, issues: updateTick ? [...issues, update] : issues });
  if (!result.ok) throw new Error("Invalid Alder Bend broadcast");
  return result.timeline.at(-1)!;
}

export const groundWeather = groundConditions();

// The two authored broadcasts have calm winds and one active runway. Keep
// their code and time bound to the issue, even if a loop ends after a change.
function broadcast(current: Report) {
  const letter = spellOut(current.code, true).replace(/^./, char => char.toUpperCase());
  return "Alder Bend information " + letter + ". " + current.time + ". Wind calm. Altimeter "
    + current.altimeterInHg!.toFixed(2) + ". Runway " + current.runway + " in use. " + current.notice;
}

export function startGround(profile: GroundWorld["profile"] = "parked"): GroundWorld {
  return {
    profile, tick: 0, turn: { sequence: 0 }, position: "park", notice: null,
    journal: [], copies: [], attempts: [], ledger: [], progress: null,
    weather: groundWeather.report, heard: null, reported: null, requested: false, located: false,
    progressive: false, serial: 0, lastGround: 0, lastPrompt: null, updateDue: false,
    pending: { pilot: null, ground: null, atis: null },
  };
}

function latestReport(world: GroundWorld) {
  const last = world.journal.findLast(line => line.source !== "pilot" && line.channelKHz === services.atis.channelKHz);
  return last && last.id === world.heard?.id ? last.id : null;
}

export function observeGround(world: GroundWorld) {
  const { turn, position, journal, copies, attempts, notice, pending } = world;
  const active = readClearance(world.ledger);
  return {
    turn, position, journal, copies, attempts, notice,
    busy: !!(pending.pilot || pending.ground), ended: full(world), reportId: latestReport(world),
    matched: active.status === "received" && active.acknowledged,
  } as const;
}
export type GroundSeat = ReturnType<typeof observeGround>;

function transmit(world: GroundWorld, data: Omit<GroundTransmission, "id" | "tick">): GroundWorld {
  const transmission = { ...data, id: world.serial + 1, tick: world.tick };
  return { ...world, serial: transmission.id, pending: { ...world.pending, [data.source]: transmission } };
}

function respond(world: GroundWorld, text: string, revision?: Revision) {
  const settled = text === verify || world.reported === world.weather.revision;
  const next = world.updateDue && settled ? { ...world, updateDue: false } : world;
  return transmit(next, { source: "ground", channelKHz: ground, text, revision });
}

// Finish the current call, then resolve any disputed movement instruction
// before prompting for an update. Never replace a safety message with ATIS.
function checkUpdate(world: GroundWorld) {
  if (!world.updateDue || world.pending.ground || world.pending.pilot || full(world)) return world;
  const active = readClearance(world.ledger);
  if (active.status !== "none" && !(active.status === "received" && active.acknowledged)) return world;
  return respond(world, verify);
}

function instruct(world: GroundWorld, revision: Revision, pose?: GroundPose) {
  const ledger = issue(world.ledger, clearances[revision], pose);
  if (ledger === world.ledger) return world;
  // A replacement retires the previous route before either transmission can
  // arrive. No obsolete pending Ground prompt can deliver after this point.
  return respond({ ...world, ledger, progress: null, progressive: false }, groundWords[revision], revision);
}

// A loop finishing while the pilot is speaking cannot turn a guess into a
// report. Compare against the issue heard before TX and still current now.
function currentCode(world: GroundWorld, tx: GroundTransmission, code: string) {
  return tx.heardRevision === world.weather.revision && code === world.weather.code;
}

function opening(world: GroundWorld, call: ReturnType<typeof parseCall>, tx: GroundTransmission): GroundWorld {
  if (call.intent === "unable" || call.issues.some(i => i.reason === "negated")) {
    return respond({ ...world, requested: false, located: false, reported: null }, "Skyhawk 734KT, say intentions.");
  }
  if (call.issues.length || !["request", "report", "correction"].includes(call.intent)
    || call.fields.some(f => !["station", "aircraft", "position", "request", "atis"].includes(f.kind))) {
    const disputed = call.fields.some(f => f.kind === "atis") || call.issues.some(i => i.kind === "atis");
    const next = disputed ? { ...world, reported: null } : world;
    if (call.issues.some(i => i.kind === "position") || call.position) {
      return respond({ ...next, located: false }, "Skyhawk 734KT, verify position and request.");
    }
    return respond(next, repeat);
  }

  const code = call.fields.find(f => f.kind === "atis")?.value;
  const current = world.weather;
  const reported = !code ? world.reported
    : currentCode(world, tx, code) ? current.revision : null;
  const located = world.position === "park" && (call.position ? call.position === startPosition : world.located);
  const next = { ...world, reported, requested: call.intent === "request" || world.requested, located };
  if (!next.requested) return respond(next, "Skyhawk 734KT, say request.");
  if (!located) return respond(next, call.position ? "Skyhawk 734KT, verify position." : "Skyhawk 734KT, say position.");
  if (reported !== current.revision) return respond(next, verify);
  return instruct(next, "G1");
}

const startPosition = "West ramp";
// A progressive request must identify the actual place. Recognize a small
// set of whole locations and re-parse everything else, including negatives.
function progressive(world: GroundWorld, text: string) {
  const body = text.replace(/\brequest(?:ing)?\s+progressive\s+taxi\b/i, " ");
  const locations: readonly [Place, RegExp][] = [
    ["park", /\b(?:at\s+)?west\s+ramp\b/i],
    ["west", /\bholding\s+short\s+(?:of\s+)?(?:runway\s+)?18\s+(?:on|at)\s+alpha\b/i],
    ["clear", /\bclear\s+of\s+(?:runway\s+)?18\s+on\s+alpha\b/i],
    ["east", /\balpha\s+at\s+charlie\b/i],
  ];
  const site = locations.find(([, pattern]) => pattern.test(body));
  const rest = parseCall(site ? body.replace(site[1], " ") : body);
  const known = (world.progressive || body !== text) && site?.[0] === world.position && !rest.issues.length
    && rest.aircraft === start.callsign && rest.intent === "unknown"
    && rest.fields.every(f => f.kind === "station" || f.kind === "aircraft");
  if (!known) return respond({ ...world, progressive: true }, "Skyhawk 734KT, verify position.");
  const next = { ...world, progressive: false };
  const row = world.ledger.find(entry => !entry.retiredBy && entry.instruction.scope === "movement");
  const action = row?.instruction.actions[row.next];
  if (!row || !action || action.kind !== "taxi" || action.from !== world.position
    || checkAction(world.ledger, row.instruction, action) !== "available") {
    return respond(next, "Skyhawk 734KT, verify taxi instructions.");
  }
  return respond(next, action.at === "C" ? "Skyhawk 734KT, turn left on Charlie."
    : "Skyhawk 734KT, next segment is Alpha.");
}

function receivedPilot(world: GroundWorld, transmission: GroundTransmission): GroundWorld {
  const { text, id, channelKHz, replyTo } = transmission;
  if (channelKHz !== ground) return { ...world, notice: noReply };
  if (world.pending.ground || replyTo !== world.lastGround) {
    return { ...world, notice: "A call overlapped or changed. Check what you heard and ask again." };
  }
  const call = parseCall(text);
  if (otherGroundAddress(call, services.ground.station, start.callsign)
    || (!call.station && !world.lastGround)) return { ...world, notice: noReply };
  const active = world.ledger.find(entry => !entry.retiredBy && entry.instruction.scope === "movement");
  // An unclear address can dispute an open readback, never start another exchange.
  const unclear = !call.aircraft || call.issues.some(issue => issue.kind === "station");
  if (unclear && (active?.delivery !== "received" || active.acknowledged)) return { ...world, notice: noReply };
  const request = unclear ? null : radioRequest(call);
  if (request === "standby") return { ...world, notice: "Standing by. Make your next call when ready." };
  if (request === "repeat") {
    if (active?.acknowledged) {
      if (world.reported !== world.weather.revision) return respond(world, verify);
      if (world.lastPrompt) return respond(world, world.lastPrompt);
      // A consumed crossing must never be spoken again as a new instruction.
      if (active.next) return respond(world, "Skyhawk 734KT, verify position and request.");
    }
    if (active) {
      const revision = active.instruction.revision as Revision;
      return respond(world, groundWords[revision], revision);
    }
    return respond(world, !world.requested ? "Skyhawk 734KT, say request."
      : world.located ? verify : "Skyhawk 734KT, say position.");
  }

  if (!active) return opening(world, call, transmission);
  if (active.delivery !== "received") return { ...world, notice: "Check what you heard. Ask Ground to say again." };
  const information = call.fields.find(f => f.kind === "atis");
  if (information && call.aircraft && !call.issues.length && call.intent === "report"
    && call.fields.every(f => ["station", "aircraft", "atis"].includes(f.kind))) {
    const current = currentCode(world, transmission, information.value);
    return respond({ ...world, reported: current ? world.weather.revision : null }, current ? "Skyhawk 734KT, roger." : verify);
  }

  if (!unclear && (/\bprogressive\b/i.test(text) || world.progressive)) {
    // A request does not settle an unconfirmed route or preserve partial
    // credit across a conflicting action. Leave the next readback usable.
    if (!active.acknowledged) return respond({ ...world, progress: null }, "Skyhawk 734KT, verify taxi instructions.");
    return progressive(world, text);
  }

  const revision = active.instruction.revision as Revision;
  const result = compareReadback(world.ledger, {
    text, station: services.ground.station, channelKHz, revision, transmission: active.transmission,
  }, world.progress);
  const { outcome, attempt, ledger, progress } = result;
  const attempts = [...world.attempts, { id, revision, attempt, outcome }];
  const next = { ...world, ledger, progress, attempts };
  if (result.prompt) return respond(next, result.prompt);
  if (outcome === "matched") {
    return world.reported === world.weather.revision ? next : respond(next, verify);
  }
  return { ...next, notice: "No new instruction. Check the most recent call." };
}

// Half-open UTF-16 spans. Keep complete non-whitespace tokens, punctuation
// included. Do not join a clipped identifier, infer a number or count a
// 'partial' covering all words as valid. Invalid input withholds everything.
function fragment(text: string, spans: readonly (readonly [number, number])[]) {
  if (!Array.isArray(spans) || !spans.length || spans.length > text.length) return "";
  let end = 0;
  const ranges: [number, number][] = [];
  for (const span of spans) {
    if (!Array.isArray(span) || span.length !== 2) return "";
    const [a, b] = span;
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < end || b <= a || b > text.length) return "";
    if (ranges.length && a === end) ranges[ranges.length - 1][1] = b;
    else ranges.push([a, b]);
    end = b;
  }
  const words = Array.from(text.matchAll(/\S+/g), match =>
    ranges.some(([a, b]) => a <= match.index && b >= match.index + match[0].length) ? match[0] : null);
  if (!words.includes(null) || !words.some(Boolean)) return "";
  return words.filter((word, i) => word || words[i - 1] !== null).map(word => word ?? "…").join(" ");
}

function resolve(world: GroundWorld, tx: GroundTransmission, receipt: GroundReceipt): GroundWorld {
  const { id, source, text, channelKHz, revision } = tx;
  let next: GroundWorld = { ...world, pending: { ...world.pending, [source]: null } };
  if (source === "pilot") {
    if (receipt.status !== "received") return { ...next, notice: "Call interrupted. Wait and try again." };
    return receivedPilot(next, tx);
  }
  if (source === "ground") {
    const active = readClearance(world.ledger);
    const lastPrompt = !revision && active.status === "received" && active.acknowledged ? text : null;
    next = { ...next, lastGround: id, lastPrompt, turn: { sequence: world.turn.sequence + 1 } };
    if (revision) {
      const row = world.ledger.find(entry => entry.instruction.revision === revision)!;
      next = { ...next, ledger: deliver(world.ledger, clearances[revision], receipt.status, row.transmission + 1) };
    }
  }
  if (receipt.status === "missed") return next;
  const caption = receipt.status === "received" ? text : receipt.status === "partial" ? fragment(text, receipt.spans) : "";
  const line: Line = {
    id, tick: world.tick, source: caption ? source : "gap", channelKHz, text: caption || "Transmission blocked",
    ...(receipt.status === "partial" && caption ? { partial: true } : {}),
  };
  next = { ...next, journal: [...world.journal, line] };
  if (source === "atis" && receipt.status === "received" && tx.report) {
    return { ...next, heard: { id, report: tx.report } };
  }
  return next;
}

// These are verified host observations, never pilot statements. Model only
// the named checkpoints needed by the two branches, no automatic motion.
function arrive(world: GroundWorld, place: Exclude<Place, "park">, pose: GroundPose) {
  const row = world.ledger.find(entry => !entry.retiredBy && entry.instruction.scope === "movement");
  const action = row?.instruction.actions[row.next];
  if (!row || !action || action.limit !== place || action.from !== world.position) return world;
  const [x, y] = field.points[place];
  if (pose.eastM !== x || pose.northM !== y || pose.headingTrueDeg !== (place === "c" ? 0 : 90)
    || !Number.isFinite(pose.speedMps) || pose.speedMps < 0 || pose.speedMps > trainer.surface.taxiMps
    || ((place === "west" || place === "c") && pose.speedMps !== 0)) return world;
  const ledger = consume(world.ledger, row.instruction, action);
  return ledger === world.ledger ? world : { ...world, ledger, position: place, lastPrompt: null };
}

function apply(world: GroundWorld, event: GroundEvent, tick: number): GroundWorld {
  if (!event || !Number.isSafeInteger(tick) || tick < world.tick || tick > Math.floor(Number.MAX_SAFE_INTEGER / stepMs)) return world;
  const now = { ...world, tick };
  const turn = { sequence: world.turn.sequence + 1 };
  switch (event.kind) {
    case "copy": {
      if (event.turn !== world.turn || !event.notes || copyFields.some(f => typeof event.notes[f] !== "string" || event.notes[f].length > noteLimit)) return world;
      const notes = Object.fromEntries(copyFields.map(f => [f, event.notes[f]])) as GroundNotes;
      // A cancelled draft can be resumed after a different broadcast. Never
      // relabel the student's old notes as a copy of the new report.
      const reportId = event.reportId === undefined ? latestReport(world) : event.reportId;
      if (reportId !== null && !world.journal.some(l => l.source === "atis" && l.id === reportId && !l.partial)) return world;
      const copy = { tick, notes, reportId };
      return { ...now, turn, copies: [...world.copies, copy], serial: world.serial + 1 };
    }
    case "call": {
      const { channelKHz, text } = event;
      if (event.turn !== world.turn || world.pending.pilot || typeof text !== "string"
        || !text.trim() || text.length > MAX_CALL_LENGTH) return world;
      if (channelKHz === null) return { ...now, notice: "Last call not sent. The radio had no power." };
      if (!Number.isInteger(channelKHz) || parseChannel(mhz(channelKHz)) !== channelKHz) return world;
      const line = { id: world.serial + 1, tick, source: "pilot" as const, text, channelKHz };
      return transmit({ ...now, turn, notice: null, journal: [...world.journal, line] },
        { ...line, heardRevision: world.heard?.report.revision, replyTo: world.pending.ground ? -1 : world.lastGround });
    }
    case "delivery":
      return event.transmission && event.receipt && event.transmission === world.pending[event.transmission.source]
        ? checkUpdate(resolve(now, event.transmission, event.receipt)) : world;
    case "broadcast":
      return world.pending.atis ? world : transmit(now, {
        source: "atis", channelKHz: services.atis.channelKHz, text: broadcast(world.weather), report: world.weather,
      });
    case "update": {
      if (world.weather.revision !== 1 || tick === 0) return world;
      const updateDue = world.requested && world.pending.ground?.text !== verify;
      return checkUpdate({ ...now, weather: groundConditions(tick).report, updateDue });
    }
    case "arrive":
      if (world.profile === "ramp" || !event.pose || !["west", "clear", "east", "c"].includes(event.place)) return world;
      return arrive(now, event.place, event.pose);
    case "amend":
      if (!["G2", "G3", "charlieStop"].includes(event.revision)) return world;
      if (event.revision === "G3" && world.position !== "west") return world;
      if (event.revision === "charlieStop" && world.position !== "clear") return world;
      return instruct(now, event.revision, event.revision === "charlieStop" ? event.pose : undefined);
    default:
      return world;
  }
}

/** Hitting the record bound stops the attempt on this transition. Retire
 * any remaining route before a host can consume it, even if a mandatory
 * amendment is due next. The host must discard withdrawn airtime slots. */
export function changeGround(world: GroundWorld, event: GroundEvent, tick: number): GroundWorld {
  if (full(world)) return world;
  const next = apply(world, event, tick);
  if (!full(next)) return next;
  return {
    ...next, ledger: closeMovement(next.ledger), progress: null, progressive: false, updateDue: false,
    lastPrompt: null, notice: null, pending: { pilot: null, ground: null, atis: null },
  };
}
