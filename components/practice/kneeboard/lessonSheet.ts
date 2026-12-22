import { buildLesson } from "@/lib/practice/lesson";
import diagrams from "@/public/data/procedures/sql/diagrams.json";

export function sheetEdition(now: number) {
  const active = diagrams.find(({ start, end }) => Date.parse(start) <= now && now < Date.parse(end));
  if (active) return { diagram: active, status: "active" as const };
  const archive = diagrams.findLast(({ end }) => Date.parse(end) <= now);
  if (archive) return { diagram: archive, status: "expired" as const };
  return { diagram: diagrams[0], status: "future" as const };
}

// Use the same examples as the lesson, with blanks to speak from the top of the sheet.
const script = buildLesson({ airplane: "", callsign: "[ID]", ramp: "[ramp]", goals: "" });
export const calls = [
  ["request-taxi", "Request taxi"],
  ["ready", "Ready for departure"],
  ["go-around-call", "Traffic on the runway · in the climb"],
  ["report", "Rejoin · midfield report"],
].map(([id, title]) => {
  const step = script.find((step) => step.id === id);
  if (step?.mode !== "say") throw new Error(`Missing practice call: ${id}`);
  return { title, example: step.example };
});
