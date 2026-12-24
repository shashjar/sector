import { weather } from "../fixtures/localLesson";
import { prepareWeather } from "../weather";

export type Trial = "cruise" | "revision" | "traffic" | "single" | "overlap";

// This destination report does not change conditions over the dam. Issue
// time, individual fields received and the pilot's own copy are independent.
const initial = { ...weather, notice: "Birds near river" };
const prepared = prepareWeather({ startUtcSec: 18 * 3600, issues: [
  { tick: 0, conditions: initial },
  { tick: 1201, conditions: { ...initial, revision: 2, runway: "18" } },
] });
if (!prepared.ok) throw new Error(prepared.path);

const reports = prepared.timeline.map(({ tick, report }) => {
  const values = {
    field: "Alder Bend", code: report.code === "A" ? "Alfa" : "Bravo", time: report.time,
    wind: "Calm", visibility: "10", sky: "Clear", setting: report.altimeterInHg!.toFixed(2),
    runway: report.runway!, notice: report.notice!,
  };
  const lines = [
    { start: 1, duration: 80, text: values.field + " information " + values.code + " " + values.time + "." },
    { start: 81, duration: 60, text: "Wind calm." },
    { start: 141, duration: 80, text: "Visibility ten. Sky clear." },
    { start: 221, duration: 60, text: "Altimeter " + values.setting + "." },
    { start: 281, duration: 60, text: "Runway " + values.runway + "." },
    { start: 341, duration: 60, text: values.notice + "." },
  ];
  return { tick, revision: report.revision, values, lines };
});

export function issue(trial: Trial, tick: number) {
  return reports[trial === "revision" && tick >= reports[1].tick ? 1 : 0];
}

export const labels = {
  field: "Field", code: "Information", time: "Time UTC", wind: "Wind", visibility: "Visibility SM",
  sky: "Sky", setting: "Altimeter inHg", runway: "Runway", notice: "Notice",
};
export type Item = keyof typeof labels;
export const items = Object.keys(labels) as Item[];
export const line: Record<Item, number> = {
  field: 0, code: 0, time: 0, wind: 1, visibility: 2, sky: 2, setting: 3, runway: 4, notice: 5,
};

export type Draft = Readonly<{
  values: Readonly<Record<Item, string>>;
  plan: "" | "27" | "18" | "wait";
  reason: string;
}>;
export type Note = Draft & Readonly<{ tick: number; deferred: boolean }>;
export const blank: Draft = {
  values: { field: "", code: "", time: "", wind: "", visibility: "", sky: "", setting: "", runway: "", notice: "" },
  plan: "", reason: "",
};
export const noteLimit = 24;

export function submitted(draft: Draft, deferred: boolean, tick: number): Note | null {
  if (!draft?.values || typeof deferred !== "boolean" || !["", "27", "18", "wait"].includes(draft.plan)
    || typeof draft.reason !== "string" || draft.reason.length > 240) return null;
  const values = { ...blank.values };
  for (const key of items) {
    const value = draft.values[key];
    if (typeof value !== "string" || value.length > 80) return null;
    values[key] = value;
  }
  return { tick, values, plan: draft.plan, reason: draft.reason, deferred };
}
