// No ticks, storage or dispatch. An observation belongs to one exercise and
// cannot be erased by consulting a record or editing the original plan.
import { compare, type Pick } from "../../walkaround";
import { start } from "../fixtures/localLesson";
import {
  facts, fields, plans, prompts, registrations, requests, response, station, wheelRecord,
  type Field, type Flight, type outcomes, type Registration,
} from "./lesson";

type Report = Pick | "described";
type Phase = "brief" | "inspect" | "passenger" | "record" | "decision" | "review";
type Notes = Readonly<Record<Field, string>>;
type Request = keyof typeof requests;
type Reasoning = Readonly<{
  notes: Notes;
  report: Report | null;
  passenger: keyof typeof response | null;
  record: Registration | null;
  plan: keyof typeof plans;
  reason: string;
}>;
type Decision = Reasoning & Readonly<{
  request: Request;
  outcome: keyof typeof outcomes;
  unresolved: readonly string[];
}>;
export type Preflight = Reasoning & Readonly<{
  flight: Flight;
  phase: Phase;
  full: boolean;
  receivedRevision: boolean;
  history: readonly Decision[];
}>;
export type PreflightAction =
  | { kind: "detail" }
  | { kind: "note"; field: Field; text: string }
  | { kind: "visit"; phase: Exclude<Phase, "review"> }
  | { kind: "observe"; report: Report }
  | { kind: "reply"; answer: keyof typeof response }
  | { kind: "consult"; aircraft: Registration }
  | { kind: "plan"; plan: keyof typeof plans }
  | { kind: "reason"; text: string }
  | { kind: "decide"; request: Request };

export const noteLimit = 200;
export const historyLimit = 5;
export function beginPreflight(flight: Flight): Preflight {
  if (flight !== "A" && flight !== "B") throw new RangeError("Unknown training flight");
  return {
    flight, phase: "brief", full: false, receivedRevision: false,
    notes: { objective: "", prepare: "", defer: "", stop: "" },
    report: null, passenger: null, record: null, plan: "open", reason: "", history: [],
  };
}

function reportDetail(report: Report | null) {
  if (!report) return "Not inspected";
  if (report === "described") return "I reported a mark from the description.";
  return report === "none" ? "I saw nothing to flag." :
    report === "unsure" ? "I was unsure." : "I marked an area.";
}

// A recorded observation and a comparison are different evidence. Never
// turn a match into a diagnosis or announce the result while still looking.
function comparison(s: Preflight) {
  if (s.phase !== "review" || !s.report || !s.passenger || s.history.at(-1)?.request === "defer") return null;
  const spot = "A dark patch lies to the left of the tire. Its origin is unknown.";
  const clear = "This view shows no distinct spot. A drawing cannot rule out a discrepancy.";
  if (s.report === "described") return s.flight === "B" ? spot : clear;
  switch (compare(station(s.flight), s.report)) {
    case "matched": return "Your mark overlaps the patch. Its origin is unknown.";
    case "missed": return "Look again. " + spot;
    case "unsure": return s.flight === "B" ? spot : clear;
    default: return clear;
  }
}

export function observePreflight(s: Preflight) {
  const record = s.record && wheelRecord(s.flight, s.record);
  const unresolved: string[] = [];
  const missing = fields.filter(f => !s.notes[f].trim()).map(f => prompts[f].label.toLowerCase());
  if (missing.length) unresolved.push("Still to brief — " + missing.join(", ") + ".");
  if (!s.report) unresolved.push("The left wheel has not been inspected.");
  else if (s.report !== "none") unresolved.push("Your wheel concern needs instructor and maintenance review.");
  if (s.report && !s.passenger) unresolved.push("Passenger interruption still to address.");
  if (!record?.applies) unresolved.push("Consult the left wheel record for " + facts.callsign + ".");
  else if (record.query) unresolved.push("The aircraft record has an open question. No resolution in this exercise.");
  if (!s.receivedRevision) unresolved.push("Review the latest training notice.");
  else if (s.plan !== "single") unresolved.push("Reconsider the second landing under L2.");
  if (!s.reason.trim()) unresolved.push("Give your reason for starting practice.");
  return {
    record, report: reportDetail(s.report), comparison: comparison(s), unresolved,
    last: s.history.at(-1), next: !s.report ? "inspect" : !s.passenger ? "passenger" : "record",
  } as const;
}

function validReport(r: Report) {
  if (r === "none" || r === "unsure" || r === "described") return true;
  return r && typeof r === "object" && [r.x, r.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1);
}

function validText(value: string) {
  return typeof value === "string" && value.length <= noteLimit;
}

export function changePreflight(s: Preflight, a: PreflightAction): Preflight {
  const { phase } = s;
  switch (a.kind) {
    case "visit": {
      const latest = s.history.at(-1);
      if (phase === "review" && (latest?.outcome === "canceled" || latest?.outcome === "requested")) return s;
      if (a.phase === "brief" || a.phase === "decision" || a.phase === observePreflight(s).next) {
        return { ...s, phase: a.phase, receivedRevision: s.receivedRevision || a.phase === "decision" };
      }
      return s;
    }
    case "detail":
      return phase === "brief" ? { ...s, full: !s.full } : s;
    case "note":
      return phase === "brief" && fields.includes(a.field) && validText(a.text)
        ? { ...s, notes: { ...s.notes, [a.field]: a.text } } : s;
    case "observe":
      return phase === "inspect" && !s.report && validReport(a.report)
        ? { ...s, phase: "passenger", report: typeof a.report === "object" ? { x: a.report.x, y: a.report.y } : a.report }
        : s;
    case "reply":
      return phase === "passenger" && typeof a.answer === "string" && Object.hasOwn(response, a.answer)
        ? { ...s, phase: "record", passenger: a.answer } : s;
    case "consult":
      return phase === "record" && registrations.includes(a.aircraft) ? { ...s, record: a.aircraft } : s;
    case "plan":
      return phase === "decision" && typeof a.plan === "string" && Object.hasOwn(plans, a.plan) ? { ...s, plan: a.plan } : s;
    case "reason":
      return phase === "decision" && validText(a.text) ? { ...s, reason: a.text } : s;
    case "decide": {
      if (phase !== "decision" || typeof a.request !== "string" || !Object.hasOwn(requests, a.request)) return s;
      const { notes, report, passenger, record, plan, reason } = s;
      const { unresolved } = observePreflight(s);
      const decision: Decision = {
        notes, report, passenger, record, plan, reason, unresolved, request: a.request,
        outcome: a.request === "cancel" ? "canceled" : a.request === "defer" ? "deferred" :
          unresolved.length ? "unresolved" : "requested",
      };
      return { ...s, phase: "review", history: [...s.history, decision].slice(-historyLimit) };
    }
    default: return s;
  }
}

// A host may open the cold study. Never issue an engine or controller action.
export function coldHandoff(s: Preflight) {
  if (s.phase !== "review") return null;
  const { last, unresolved } = observePreflight(s);
  if (last?.outcome !== "requested" || unresolved.length) return null;
  const { tick, paused, speedMps, parkingBrake, authority, callsign, place } = start;
  return {
    flight: s.flight, decision: last, limitation: facts.limitation,
    startUtcSec: facts.decisionUtcSec,
    tick, paused, speedMps, parkingBrake, authority, callsign, place, configuration: "cold",
  } as const;
}
