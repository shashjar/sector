// Fictional, typed turns only. See docs/product/radio.md and
// docs/experiments/readback-cases.md. This script still needs instructor review.
import { mayBeSameRunway, otherGroundAddress, parseCall, type CallField, type ParsedCall } from "./calls";
import { acknowledge, clearances, G1, G2, readClearance, type ClearanceLedger, type Instruction } from "./clearances";
import { field as alderBend } from "./fixtures/localLesson";

type Kind = CallField["kind"];
type Detail = Omit<CallField, "start" | "end" | "superseded">;
type Status = "equivalent" | "missing" | "conflicting" | "uncertain";
export type ReadbackField = Readonly<{
  field: Kind | "wording" | "order";
  status: Status;
  spans: readonly CallField[];
}>;

export type ReadbackTurn = Readonly<{
  text: string;
  station: string;
  channelKHz: number;
  revision: string;
  transmission?: number;
}>;

type RequiredField = "runway" | "taxiway" | "cross" | "holdShort";
export type ReadbackProgress = Readonly<{
  // Even a new attempt with the same scripted revision has a different receipt.
  receipt: ClearanceLedger[number];
  confirmed: readonly RequiredField[];
}>;

type Outcome = "matched" | "repair" | "clarify" | "repeat" | "unable" | "standby" | "other" | "withheld";
// Keep the model-only ledger and progress off the seat. Fields describe
// this attempt alone, so a repair never rewrites an earlier omission.
export type ReadbackResult = Readonly<{
  ledger: ClearanceLedger;
  outcome: Outcome;
  prompt: string | null;
  progress: ReadbackProgress | null;
  attempt: { call: ParsedCall; fields: readonly ReadbackField[] };
}>;

function compareTerm(expected: Detail, heard: CallField): Status {
  if (expected.kind === "station" && expected.value === G1.station && heard.value === "Ground") return "equivalent";
  if (heard.value !== expected.value) {
    // Omission of a scripted side leaves the designator incomplete.
    if (/^\d+[LRC]$/.test(expected.value) && heard.value === expected.value.slice(0, -1)) return "missing";
    return "conflicting";
  }
  if (heard.action !== expected.action || heard.unit !== expected.unit || heard.target !== expected.target) {
    return "conflicting";
  }
  if (heard.at && heard.at !== expected.at) return "conflicting";
  // The script names the crossing location. The stop need not repeat the
  // taxiway, but an explicitly supplied location must agree.
  if (expected.kind === "cross" && expected.at && !heard.at) return "missing";
  return "equivalent";
}

function compareGroup(expected: Detail[], heard: CallField[]): Status {
  if (heard.length > expected.length) return "conflicting";
  for (let i = 0; i < heard.length; i++) {
    const status = compareTerm(expected[i], heard[i]);
    if (status !== "equivalent") return status;
  }
  return heard.length === expected.length ? "equivalent" : "missing";
}

/** Evidence for one reply, including the isolated radio examples. Unlisted
 * words remain visible alongside any recognizable details. No acknowledgment. */
export function readbackFields(expected: readonly Detail[], call: ParsedCall): ReadbackField[] {
  const active = call.fields.filter(field => !field.superseded);
  const names = new Set([...expected, ...active].map(field => field.kind));
  const result: ReadbackField[] = [];
  for (const field of names) {
    const wanted = expected.filter(term => term.kind === field);
    const spans = active.filter(term => term.kind === field);
    if (field === "station" && !spans.length) continue;
    // In the isolated Birch hold, a bare "28R" identifies the runway.
    // Leave the separate hold action missing. A route can name two runways.
    if (field === "runway" && !wanted.length && !names.has("taxiway") && !names.has("cross")) {
      const hold = expected.find(term => term.kind === "holdShort");
      if (hold) wanted.push({ kind: "runway", value: hold.value });
    }
    const uncertain = call.issues.some(issue => issue.kind === field)
      || (field === "holdShort" && !spans[0]?.at && call.fields.some(term =>
        term.kind === field && term.superseded && term.at && term.at !== wanted[0]?.at,
      ));
    const status = uncertain ? "uncertain" : compareGroup(wanted, spans);
    result.push({ field, status, spans });
  }
  if (call.issues.length || (call.intent !== "readback" && call.intent !== "correction")) {
    result.push({ field: "wording", status: "uncertain", spans: [] });
  }
  return result;
}

const prompts = {
  runway: "Skyhawk 734KT, verify departure runway.",
  taxiway: "Skyhawk 734KT, read back taxi route.",
  cross: "Skyhawk 734KT, read back crossing and location.",
  holdShort: "Skyhawk 734KT, read back hold short instruction.",
} as const;

function required(field: ReadbackField["field"]): field is RequiredField {
  return Object.hasOwn(prompts, field);
}

// The crossing splits Alpha into two physical segments.
// Read back Alpha once. Runway 18 on G2 is solely the stop.
function groundDetails(instruction: Instruction): Detail[] {
  const details: Detail[] = [
    { kind: "aircraft", value: instruction.aircraft },
    { kind: "station", value: instruction.station },
  ];
  const actions = instruction.actions;
  if (instruction.revision === G1.revision) details.push({ kind: "runway", value: actions[0].runway });
  const route = new Set(actions.filter(term => term.kind === "taxi").map(term => term.at));
  for (const value of route) details.push({ kind: "taxiway", value });
  for (const { kind, runway, at } of actions) {
    if (kind === "cross" || kind === "holdShort") details.push({ kind, value: runway, at });
  }
  return details;
}

// G1 permits a list of taxiways followed by the crossing, or the crossing
// between Alpha and Bravo. A hold ends either route. Partial replies may omit fields.
function ordered(call: ParsedCall, revision: string) {
  const terms = call.fields.filter(field => !field.superseded && required(field.kind));
  const firstRoute = terms.findIndex(field => field.kind === "taxiway");
  const crossing = terms.findIndex(field => field.kind === "cross");
  if (terms.some((field, i) =>
    (field.kind === "runway" && i !== 0) ||
    (field.kind === "holdShort" && i !== terms.length - 1)
  )) return false;
  if (crossing < 0 || firstRoute < 0) return true;
  // At the new west stop G3 can start with the crossing itself.
  if (firstRoute > crossing) return revision === clearances.G3.revision;
  // "Alpha, Bravo. Cross 18" lists the route. "Bravo THEN cross 18"
  // puts the crossing after a turn that can only happen once clear.
  const bravo = terms.find(field => field.kind === "taxiway" && field.value === "B");
  return !bravo || !/\bthen\b/i.test(call.text.slice(bravo.end, terms[crossing].start));
}

// Only a standalone request can bypass comparison. With a disputed action
// ("stand by, cross 19"), retain the words and reopen that detail instead.
export function radioRequest(call: ParsedCall) {
  if (call.issues.length || call.fields.some(f => f.kind !== "aircraft" && f.kind !== "station")) return null;
  const request = call.fields.reduceRight((text, field) =>
    text.slice(0, field.start) + " " + text.slice(field.end), call.text).replace(/[,.;!]/g, " ").trim();
  if (call.intent === "standby" && /^stand\s*by$/i.test(request)) return "standby";
  if (call.intent === "clarification" && /^(say\s+again|repeat)\s*\??$/i.test(request)) return "repeat";
  return null;
}

// At Alder Bend 18 and 36 share pavement. Either end can put a prior
// action in doubt. Only the originally assigned end can satisfy it.
function disputesAction(call: ParsedCall, opposite: "cross" | "holdShort", runway: string) {
  // The parser recognized the action but couldn't establish which runway.
  if (call.issues.some(i => i.kind === opposite && i.reason === "unrecognized")) return true;
  const strip = Object.values(alderBend.strips).find(s => s.ends.some(end => end.runway === runway));
  return call.fields.some(f => !f.superseded && f.kind === opposite && (strip
    ? strip.ends.some(end => mayBeSameRunway(end.runway, f.value))
    : mayBeSameRunway(runway, f.value)));
}

/** Model boundary. Keep attempts in the host's bounded turn history. Supply
 * actual transmit routing and the revision open at submission. The session
 * rejects stale run, branch and turn tickets, including a pre-repeat draft. */
export function compareReadback(
  ledger: ClearanceLedger, turn: ReadbackTurn, previous: ReadbackProgress | null = null,
): ReadbackResult {
  const call = parseCall(turn.text);
  const receipt = ledger.find(entry => !entry.retiredBy && entry.instruction.scope === "movement");
  let progress = previous && previous.receipt === receipt ? previous : null;
  let fields: ReadbackField[] = [];
  function result(outcome: Outcome, prompt: string | null = null): ReadbackResult {
    return { ledger, outcome, prompt, progress, attempt: { call, fields } };
  }

  if (!receipt || receipt.acknowledged || turn.station !== G1.station || turn.channelKHz !== G1.channelKHz
    || receipt.instruction.station !== turn.station || receipt.instruction.channelKHz !== turn.channelKHz) {
    return result("withheld");
  }
  const other = otherGroundAddress(call, turn.station, receipt.instruction.aircraft);
  if (other === "station") return result("other");

  const heard = readClearance(ledger);
  const request = radioRequest(call);
  // A missed change can prompt a fresh request on this channel. It cannot
  // expose the revision, compare a guess or restore any earlier credit.
  if (heard.status === "clarify" && call.aircraft === receipt.instruction.aircraft && request === "repeat") {
    return result("repeat");
  }
  if (heard.status !== "received" || heard.instruction.revision !== turn.revision
    || (turn.transmission ?? 1) !== receipt.transmission
    || ![G1, G2, clearances.G3, clearances.charlieStop].some(s => s.revision === turn.revision)) return result("withheld");

  if (other === "aircraft") {
    fields = [{ field: "aircraft", status: "conflicting", spans: call.fields.filter(f => f.kind === "aircraft") }];
    return result("other");
  }
  // A refusal puts the route in doubt even when identification needs repair.
  if (call.intent === "unable" || call.issues.some(issue => issue.reason === "negated")) progress = null;
  if (!call.aircraft) {
    // A distinct aircraft cannot dispute our readback. An unidentified
    // pilot submitting a new action needs to establish the details again.
    if (call.fields.some(f => required(f.kind)) || call.issues.some(i => required(i.kind))) progress = null;
    const spans = call.fields.filter(f => f.kind === "aircraft");
    const uncertain = spans.length || call.issues.some(issue => issue.kind === "aircraft");
    fields = [{ field: "aircraft", status: uncertain ? "uncertain" : "missing", spans }];
    return result("clarify", "Say full aircraft identification.");
  }
  if (request) return result(request);
  if (call.intent === "unable") return result("unable", "Skyhawk 734KT, say intentions.");

  const expected = groundDetails(heard.instruction);
  fields = readbackFields(expected, call);
  if (!ordered(call, turn.revision)) fields.push({ field: "order", status: "conflicting", spans: call.fields });
  const needed = new Set(expected.map(f => f.kind).filter(required));
  const unexpected = fields.some(f => !expected.some(term => term.kind === f.field));
  const uncertain = fields.some(f => f.status === "uncertain");
  const confirmed = new Set(progress?.confirmed);
  for (const { field, spans, status } of fields) {
    if (!required(field)) continue;
    if (!unexpected && !uncertain && status === "equivalent") confirmed.add(field);
    else if (spans.length || status === "uncertain") confirmed.delete(field);
  }
  // The parser checks for opposite actions in one call. Across calls,
  // "hold short 18" also disputes a previously confirmed "cross 18".
  for (const { kind, value } of expected) {
    if (kind !== "cross" && kind !== "holdShort") continue;
    const opposite = kind === "cross" ? "holdShort" : "cross";
    if (disputesAction(call, opposite, value)) confirmed.delete(kind);
  }
  progress = confirmed.size ? { receipt, confirmed: [...confirmed] } : null;
  if (uncertain) return result("clarify", "Skyhawk 734KT, say again.");
  if (fields.some(f => f.field === "order")) return result("repair", "Skyhawk 734KT, verify taxi route in order.");
  if (unexpected && turn.revision === G2.revision && fields.some(f => f.field === "cross")) {
    return result("repair", "Skyhawk 734KT, verify revised hold short instruction.");
  }
  if (unexpected) return result("clarify", "Skyhawk 734KT, say again.");
  const conflict = fields.find(f => f.status === "conflicting");
  if (conflict && required(conflict.field)) return result("repair", prompts[conflict.field]);
  for (const field of needed) {
    if (!confirmed.has(field)) return result("repair", prompts[field]);
  }
  progress = null;
  return { ...result("matched"), ledger: acknowledge(ledger, heard.instruction) };
}
