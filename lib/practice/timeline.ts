import * as z from "zod/mini";
import { lessonRevision, lessonSources, readingListRevision, type LessonSetup, type LessonStep } from "./lesson";

export const timelineKey = "sector.practice.ksql.timelines.v1";
export const noteLimit = 600;

const text = z.string();
const date = z.int().check(z.gte(0), z.lte(8_640_000_000_000_000));
const point = z.tuple([z.number().check(z.gte(0), z.lte(480)), z.number().check(z.gte(0), z.lte(360))]);
const sketch = z.strictObject({
  kind: z.literal("sketch"), name: text, start: point, end: point,
  stroke: z.array(point).check(z.maxLength(500)),
});
const response = z.discriminatedUnion("kind", [
  sketch,
  z.strictObject({ kind: z.literal("control"), selected: z.nullable(text), reference: text }),
  z.strictObject({ kind: z.literal("decision"), text }),
  z.strictObject({ kind: z.literal("call"), text }),
]);

// Snapshot the actual material seen at the time. Rebuilding a step from its
// current ID would silently change historical prompts, sources and feedback.
const attempt = z.strictObject({
  at: date,
  stepId: text,
  phase: text,
  title: text,
  scenario: text,
  radio: z.optional(z.strictObject({ speaker: text, text })),
  prompt: text,
  response,
  hint: z.nullable(text),
  review: text,
  example: z.optional(text),
  sources: z.array(z.strictObject({ title: text, url: text })),
  guided: z.boolean(),
  drill: z.boolean(),
  reviewed: z.boolean(),
  marked: z.boolean(),
  missed: z.boolean(),
  note: text.check(z.maxLength(noteLimit)),
});

const session = z.strictObject({
  id: text.check(z.minLength(1)),
  startedAt: date,
  lessonRevision: text,
  readingListRevision: text,
  setup: z.strictObject({ airplane: text, callsign: text, ramp: text, goals: text }),
  attempts: z.array(attempt).check(z.minLength(1)),
});
const archive = z.array(session);
export type Sketch = z.infer<typeof sketch>;
export type Attempt = z.infer<typeof attempt>;
export type Timeline = z.infer<typeof session>;
export type DecisionState = Pick<Attempt, "guided" | "marked" | "reviewed" | "missed" | "hint" | "response" | "prompt">;

export function startTimeline(setup: LessonSetup): Timeline {
  return {
    id: crypto.getRandomValues(new Uint32Array(3)).join("-"),
    startedAt: Date.now(), lessonRevision, readingListRevision, setup,
    attempts: [],
  };
}

export function captureAttempt(step: LessonStep, state: DecisionState, drill: boolean): Attempt {
  return {
    at: Date.now(),
    stepId: step.id,
    phase: step.phase,
    title: step.title,
    scenario: step.scenario,
    radio: step.radio,
    review: step.review,
    example: step.example,
    sources: step.sources.map((id) => lessonSources[id]),
    drill, note: "",
    ...state,
  };
}

export function parseTimelines(raw: string | null): Timeline[] | null {
  if (raw === null) return [];
  try {
    const items = archive.parse(JSON.parse(raw));
    return new Set(items.map((item) => item.id)).size === items.length ? items : null;
  } catch {
    return null;
  }
}

export function routeSummary({ attempts }: Timeline) {
  return attempts
    .filter((item, index) => item.phase !== attempts[index - 1]?.phase)
    .map((item) => item.phase).join(" → ");
}

// A saved reference may be historical or locally edited. Only navigate to
// recognized publishers, keeping old titles readable even if a link is unsafe.
export function trustedReference(url: string) {
  try {
    const target = new URL(url);
    return target.protocol === "https:" && !target.username && !target.password &&
      (target.origin === "https://www.faa.gov" || target.origin === "https://flysmcfriendly.com");
  } catch {
    return false;
  }
}
