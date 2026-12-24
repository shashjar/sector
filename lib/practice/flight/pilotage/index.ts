import { turn } from "../../navlog";
import type { Point } from "../fixtures/localLesson";
import { diversion, nm, offsets, shelfOnLeg, type Exercise, type Recording } from "./recording";

export { recording, exercises, nm, tasKt, tasMps, altitudeFtMsl, visibilitySm, diversion, landmarkRadiusM } from "./recording";
export type { Exercise, Recording } from "./recording";

export const choices = {
  help: "Pause and ask for help",
  return: "Reorient toward the dam",
  divert: "Consider a diversion to D",
} as const;

export const chart = { westNm: 13, southNm: 8 } as const;
export type Prediction = Readonly<{ heading: number; seconds: number }>;
export type Estimate = Prediction & Readonly<{
  point: Point;
  reason: string;
  choice: keyof typeof choices;
  levelFt: number | null;
}>;
type Draft = Readonly<{
  heading: string; elapsed: string; west: string; south: string;
  choice: string; reason: string; level: string;
}>;

const blank: Draft = { heading: "", elapsed: "", west: "", south: "", choice: "", reason: "", level: "" };
export type Trial = Readonly<{
  exercise: Exercise;
  draft: Draft;
  prediction: Prediction | null;
  submitted: Estimate | null;
  original: Estimate | null;
}>;

export const startTrial = (exercise: Exercise): Trial => ({ exercise, draft: blank, prediction: null, submitted: null, original: null });

function number(raw: string, max: number) {
  if (typeof raw !== "string" || !/^\d{1,4}(?:\.\d{1,2})?$/.test(raw.trim())) return null;
  const n = Number(raw);
  return n >= 0 && n <= max ? n : null;
}

function elapsed(raw: string) {
  const clock = /^(\d{1,2}):([0-5]\d)$/.exec(raw.trim());
  const seconds = clock ? Number(clock[1]) * 60 + Number(clock[2]) : number(raw, 1800);
  return seconds !== null && seconds > 0 && seconds <= 1800 ? seconds : null;
}

export function pin({ west, south }: Pick<Draft, "west" | "south">): Point | null {
  const w = number(west, chart.westNm), s = number(south, chart.southNm);
  return w === null || s === null ? null : [-w * nm, -s * nm];
}

export function issue(s: Trial) {
  const { draft } = s;
  if (!s.prediction) {
    if (number(draft.heading, 360) === null) return "Enter a true heading from 0 to 360°.";
    if (elapsed(draft.elapsed) === null) return "Use m:ss or seconds, up to 30 minutes.";
    return null;
  }
  if (!pin(draft)) return "Mark the chart or enter 0–13 NM west and 0–8 NM south.";
  if (!Object.hasOwn(choices, draft.choice)) return "Choose what you would do next.";
  const level = number(draft.level, 4500);
  if (draft.choice === "divert" && (level === null || !Number.isInteger(level) || level < 2000)) {
    return "Choose a whole number from 2,000 to 4,500 ft MSL for this exercise.";
  }
  if (draft.reason.length > 300 || !draft.reason.trim()) return "Give a short reason, even if you are uncertain.";
  return null;
}

export type Action =
  | { kind: "edit"; field: keyof Draft; value: string }
  | { kind: "pin"; point: Point }
  | { kind: "predict" | "submit" | "revise" };

export function changeTrial(s: Trial, a: Action): Trial {
  if (s.submitted) return a.kind === "revise" ? { ...s, prediction: null, submitted: null } : s;
  const { draft } = s;
  switch (a.kind) {
    case "edit":
      if (!Object.hasOwn(blank, a.field) || typeof a.value !== "string"
        || a.value.length > (a.field === "reason" ? 300 : 20)
        || ["heading", "elapsed"].includes(a.field) === !!s.prediction) return s;
      return { ...s, draft: { ...draft, [a.field]: a.value } };
    case "pin": {
      const [e, n] = a.point;
      if (!s.prediction || !(e <= 0 && e >= -chart.westNm * nm && n <= 0 && n >= -chart.southNm * nm)) return s;
      return { ...s, draft: { ...draft, west: (-e / nm).toFixed(2), south: (-n / nm).toFixed(2) } };
    }
    case "predict":
      if (s.prediction || issue(s)) return s;
      return { ...s, prediction: { heading: Number(draft.heading), seconds: elapsed(draft.elapsed)! } };
    case "submit": {
      if (!s.prediction || issue(s)) return s;
      const submitted: Estimate = {
        ...s.prediction, point: pin(draft)!, reason: draft.reason.trim(), choice: draft.choice as Estimate["choice"],
        levelFt: draft.choice === "divert" ? Number(draft.level) : null,
      };
      return { ...s, submitted, original: s.original ?? submitted };
    }
    default: return s;
  }
}

// Review only. Errors are the learner's estimate minus the recorded sample.
// Left/right and ahead/behind use the original chart line, never the drifted track.
export function compareTrial(s: Trial, r: Recording) {
  const mine = s.submitted;
  if (!mine || s.exercise !== r.exercise) return null;
  return {
    mine, original: mine === s.original ? null : s.original, flight: r,
    ...offsets(mine.point, r.abeam),
    headingDelta: turn(mine.heading, r.headingTrue), secondsDelta: mine.seconds - r.abeamSec,
    touchesShelf: mine.levelFt === null ? null : shelfOnLeg(r.abeam, diversion, mine.levelFt),
  } as const;
}
export type Comparison = NonNullable<ReturnType<typeof compareTrial>>;
