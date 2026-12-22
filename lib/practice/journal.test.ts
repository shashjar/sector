import { describe, expect, it } from "vitest";
import { createEntry, journalFieldLimit, openItems, parseJournal, setItemDone } from "./journal";

const draft = { well: "  A\nB ", surprise: "  ", repeat: "\n A \n\nB\r\nA\n  " };
const entry = createEntry(draft)!;

describe("practice journal", () => {
  it("saves only entered notes and local metadata, keeping each nonblank line separate", () => {
    expect(createEntry({ ...draft, callsign: "N734SP", goals: "Lesson goal" } as typeof draft)).toEqual({
      id: expect.any(String), savedAt: expect.any(Number), well: "A\nB", surprise: "",
      repeat: [{ text: "A", done: false }, { text: "B", done: false }, { text: "A", done: false }],
    });
    expect(createEntry({ well: " ", surprise: "\n", repeat: "\r\n\t" })).toBeNull();
    expect(createEntry({ well: "", surprise: "Key point", repeat: "" })?.repeat).toEqual([]);
  });

  it("marks individual lines done without moving or duplicating similar items and can reopen them", () => {
    const original = [createEntry(draft)!, entry];
    const after = setItemDone(original, entry.id, 0, true);
    const items = openItems(after);
    expect(items).toHaveLength(5);
    expect(items.slice(3)).toEqual([
      { id: entry.id, index: 1, text: "B", done: false },
      { id: entry.id, index: 2, text: "A", done: false },
    ]);
    expect(openItems(original)).toHaveLength(6);
    expect(setItemDone(after, entry.id, 0, true)).toEqual(after);
    expect(setItemDone(after, entry.id, 0, false)).toEqual(original);
  });

  it("round-trips a journal and distinguishes missing keys from storage failures", () => {
    expect(parseJournal(JSON.stringify([entry]))).toEqual([entry]);
    expect(parseJournal(null)).toEqual([]);
    expect(parseJournal(undefined)).toBeNull();
    expect(parseJournal("")).toBeNull();
    expect(parseJournal("{")).toBeNull();
  });

  it("rejects an incomplete journal so saving won't silently discard older notes", () => {
    for (const value of [
      null, {}, [entry, {}], [entry, entry], [{ ...entry, repeat: [{ done: "no" }] }],
      [{ ...entry, unknown: true }], [{ ...entry, savedAt: Number.MAX_SAFE_INTEGER }],
      [{ ...entry, well: "a".repeat(journalFieldLimit + 1) }],
    ]) expect(parseJournal(JSON.stringify(value))).toBeNull();
  });
});
