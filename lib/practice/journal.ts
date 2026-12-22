import * as z from "zod/mini";

export const journalKey = "sector.practice.ksql.journal.v1";
export const journalFieldLimit = 1200;
export type JournalDraft = { well: string; surprise: string; repeat: string };

const note = z.string().check(z.maxLength(journalFieldLimit));
const entry = z.strictObject({
  id: z.string().check(z.minLength(1)),
  savedAt: z.int().check(z.gte(0), z.lte(8_640_000_000_000_000)),
  well: note,
  surprise: note,
  repeat: z.array(z.strictObject({ text: note.check(z.minLength(1)), done: z.boolean() })),
});
const journal = z.array(entry);
export type JournalEntry = z.infer<typeof entry>;

// Treat an unreadable or partially corrupted journal differently from a new one.
// Never overwrite notes we couldn't load, even if only one entry is damaged.
export function parseJournal(raw: string | null | undefined): JournalEntry[] | null {
  if (raw === null) return [];
  if (raw === undefined) return null;
  try {
    const entries = journal.parse(JSON.parse(raw));
    return new Set(entries.map((item) => item.id)).size === entries.length ? entries : null;
  } catch {
    return null;
  }
}

export function createEntry(draft: JournalDraft): JournalEntry | null {
  const well = draft.well.trim();
  const surprise = draft.surprise.trim();
  const repeat = draft.repeat.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!well && !surprise && !repeat.length) return null;
  return {
    id: crypto.getRandomValues(new Uint32Array(3)).join("-"),
    savedAt: Date.now(),
    well,
    surprise,
    repeat: repeat.map((text) => ({ text, done: false })),
  };
}

// Repeat items keep their original positions even when completed. Two identical
// lines in different entries (or even the same entry) remain independent.
export function setItemDone(entries: JournalEntry[], id: string, index: number, done: boolean) {
  return entries.map((item) => item.id !== id ? item : {
    ...item,
    repeat: item.repeat.map((task, i) => i === index ? { ...task, done } : task),
  });
}

export function openItems(entries: JournalEntry[]) {
  return entries.flatMap((item) => item.repeat.flatMap((task, index) =>
    task.done ? [] : [{ id: item.id, index, ...task }]
  ));
}
