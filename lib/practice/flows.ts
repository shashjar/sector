import * as z from "zod/mini";

export const flowKey = "sector.practice.flows.v1";
export const maxLines = 100;
export const lineLimit = 500;
export const noteLimit = 400;
export const titleLimit = 100;
export const sourceLimit = 200;

const bounded = (length: number) => z.string().check(z.maxLength(length));
const required = (length: number) => bounded(length).check(z.regex(/\S/));
const checklistLine = required(lineLimit).check(z.regex(/^[^\r\n]+$/));
const index = z.int().check(z.gte(0));
const sheet = z.strictObject({
  title: required(titleLimit),
  aircraft: required(titleLimit),
  source: required(sourceLimit),
  revision: required(titleLimit),
  section: bounded(titleLimit),
  items: z.array(checklistLine).check(z.minLength(1), z.maxLength(maxLines)),
});

const recall = z.strictObject({
  stage: z.literal("recall"),
  // Preserve partially typed lines, spaces and the selection on pause.
  items: z.array(bounded(lineLimit).check(z.regex(/^[^\r\n]*$/))).check(z.minLength(1), z.maxLength(maxLines)),
  cursor: z.strictObject({ row: index, start: index, end: index }),
});

// Every comparison is a learner's judgment. There is no text matching or
// automatic decision that the content of a checklist is correct.
export const labels = {
  recalled: "Recalled",
  changed: "Different or unsure",
  missed: "Missed",
  extra: "Extra",
} as const;
const review = z.strictObject({
  stage: z.literal("review"),
  items: z.array(checklistLine).check(z.maxLength(maxLines)),
  decisions: z.array(z.strictObject({
    kind: z.enum(["recalled", "changed", "missed", "extra"]),
    note: bounded(noteLimit),
  })).check(z.maxLength(maxLines * 2)),
  note: bounded(noteLimit),
});
const record = z.strictObject({
  id: required(100),
  savedAt: z.int().check(z.gte(0), z.lte(8_640_000_000_000_000)),
  sheet,
  round: z.nullable(z.discriminatedUnion("stage", [recall, review])),
});
const archive = z.array(record);

export type Sheet = z.infer<typeof sheet>;
export type Recall = z.infer<typeof recall>;
export type Review = z.infer<typeof review>;
export type Decision = Review["decisions"][number];
export type Round = Recall | Review;
export type SavedFlow = z.infer<typeof record>;

export function emptySheet(): Sheet {
  return { title: "", aircraft: "", source: "", revision: "", section: "", items: [""] };
}

export function cleanItems(items: string[]) {
  return items.map(item => item.trim()).filter(Boolean);
}

/** Split a multi-line paste in place without silently truncating a line or
 * dropping any following checklist entries. Textareas normalize CRLF to LF. */
export function editLine(items: string[], index: number, text: string, caret: number) {
  const lines = text.split("\n");
  if (items.length + lines.length - 1 > maxLines) {
    return { error: `Keep each exercise to ${maxLines} lines. That change wasn’t applied.` };
  }
  if (lines.some(line => line.length > lineLimit)) {
    return { error: `Use up to ${lineLimit} characters per line. That change wasn’t applied.` };
  }
  const before = text.slice(0, caret).split("\n");
  return {
    items: [...items.slice(0, index), ...lines, ...items.slice(index + 1)],
    row: index + before.length - 1,
    offset: before[before.length - 1].length,
  };
}

export function prepareSheet(draft: Sheet): Sheet | null {
  const result = sheet.safeParse({
    title: draft.title.trim(), aircraft: draft.aircraft.trim(), source: draft.source.trim(),
    revision: draft.revision.trim(), section: draft.section.trim(), items: cleanItems(draft.items),
  });
  return result.success ? result.data : null;
}

export function sameSheet(a: Sheet, b: Sheet) {
  return a.title === b.title && a.aircraft === b.aircraft && a.source === b.source &&
    a.revision === b.revision && a.section === b.section &&
    a.items.length === b.items.length && a.items.every((line, i) => line === b.items[i]);
}

export function beginRecall(): Recall {
  return { stage: "recall", items: [""], cursor: { row: 0, start: 0, end: 0 } };
}

export function holdPlace(attempt: Recall, cursor: Recall["cursor"]): Recall {
  // A tab can become hidden between removing a line and focusing the next
  // one. Keep the saved selection valid even during that frame.
  const row = Math.min(cursor.row, attempt.items.length - 1);
  const end = Math.min(cursor.end, attempt.items[row].length);
  const start = Math.min(cursor.start, end);
  return { ...attempt, cursor: { row, start, end } };
}

export function beginReview(attempt: Recall): Review {
  return { stage: "review", items: cleanItems(attempt.items), decisions: [], note: "" };
}

/** A missing checklist item advances only the reference. An extra remembered
 * item advances only recall. Keep both orders intact, including duplicates. */
export function compare(sheet: Sheet, attempt: Review) {
  let reference = 0;
  let memory = 0;
  const pairs = attempt.decisions.map(decision => ({
    ...decision,
    reference: decision.kind === "extra" ? null : reference++,
    memory: decision.kind === "missed" ? null : memory++,
  }));
  const complete = reference === sheet.items.length && memory === attempt.items.length;
  return { reference, memory, pairs, complete };
}

export function recordDecision(sheet: Sheet, attempt: Review, kind: Decision["kind"]): Review {
  const { reference, memory } = compare(sheet, attempt);
  if (kind !== "extra" && reference >= sheet.items.length) return attempt;
  if (kind !== "missed" && memory >= attempt.items.length) return attempt;
  const decision = { kind, note: attempt.note.trim() };
  return { ...attempt, decisions: [...attempt.decisions, decision], note: "" };
}

export function undoDecision(attempt: Review): Review {
  const previous = attempt.decisions.at(-1);
  return previous ? { ...attempt, decisions: attempt.decisions.slice(0, -1), note: previous.note } : attempt;
}

export function parseFlows(raw: string | null): SavedFlow[] | null {
  if (raw === null) return [];
  try {
    const result = archive.safeParse(JSON.parse(raw));
    if (!result.success) return null;
    const ids = new Set<string>();
    for (const { id, sheet, round } of result.data) {
      if (ids.has(id)) return null;
      ids.add(id);
      if (round?.stage === "recall") {
        const { row, start, end } = round.cursor;
        if (row >= round.items.length || end < start || end > round.items[row].length) return null;
      }
      if (round?.stage === "review") {
        const { reference, memory } = compare(sheet, round);
        if (reference > sheet.items.length || memory > round.items.length) return null;
      }
    }
    return result.data;
  } catch {
    return null;
  }
}
