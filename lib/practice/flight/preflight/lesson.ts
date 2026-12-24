// Sector exercise W1. Every time, source and restriction here is fictional.
// The two runs change one observation and its corresponding equipment record.
import { buildBriefing } from "../../briefing";
import { formatReading, readValue } from "../../minimums";
import { sections } from "../../plan";
import { blankResponses, examples, type Station } from "../../walkaround";
import { beforeStart } from "../checklists";
import { field, start, weather } from "../fixtures/localLesson";

export type Flight = "A" | "B";
export const mission = buildBriefing({
  route: "Landing practice at Alder Bend",
  stops: "West ramp\nBridge\nPractice lake",
  inbound: "Quarry to Alder Bend. Request a full stop on 27. Consider a second circuit after landing.",
})!;

export const facts = {
  callsign: start.callsign,
  runway: weather.runway,
  pattern: field.pattern.altitudeFtMsl,
  visibility: formatReading("visibility", readValue("visibility", String(weather.visibilitySm))),
  pressure: weather.altimeterInHg,
  decisionUtcSec: 18 * 3600 + 5 * 60, // L2 effective at 1805Z. The field report is five minutes old.
  limitation: beforeStart.limitation,
};

export const prompts = {
  objective: { label: sections.objectives, question: "What do you want to notice on final?" },
  prepare: { label: "Preparation", question: "What could you prepare, and when?" },
  defer: { label: "When to wait", question: "What would make you put that task aside?" },
  stop: { label: "Stopping point", question: "What would make you end the lesson?" },
} as const;
export type Field = keyof typeof prompts;
export const fields = Object.keys(prompts) as Field[];

export const notice = {
  initial: { id: "L1", time: "1750Z", text: "Plan for two full stops with a taxi back between them." },
  revised: {
    id: "L2", time: "1805Z",
    text: "One full stop per training flight through 1915Z. No repeat circuits during the inspection window.",
  },
} as const;

export const response = {
  pause: "Pause and hear the passenger",
  wait: "Ask them to wait",
} as const;
export const plans = {
  single: "One full stop",
  repeat: "Keep both landings",
  open: "Still deciding",
} as const;
export const requests = {
  start: "Request a start",
  defer: "Postpone",
  cancel: "Cancel lesson",
} as const;
export const outcomes = {
  requested: "Start requested",
  unresolved: "Start still in question",
  deferred: "Lesson postponed",
  canceled: "Lesson canceled",
} as const;

const gear = examples.find(s => s.picture.kind === "illustration" && s.picture.scene === "gear")!;
export function station(flight: Flight): Station {
  return {
    picture: gear.picture, name: "Left wheel", guide: blankResponses(),
    clue: flight === "B" ? gear.clue : "none", point: flight === "B" ? gear.point : null,
  };
}

export const registrations = ["N743KT", start.callsign] as const;
export type Registration = (typeof registrations)[number];
export function wheelRecord(flight: Flight, aircraft: Registration) {
  const applies = aircraft === start.callsign;
  const query = applies && flight === "B";
  return {
    id: "W1-" + flight + "-" + aircraft, aircraft, applies, query,
    detail: query
      ? "Dark mark beside the left wheel. Origin unknown. Instructor and maintenance review pending."
      : "No left wheel discrepancy listed here. This record cannot establish the airplane’s condition.",
  } as const;
}
