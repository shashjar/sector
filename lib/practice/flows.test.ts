import { describe, expect, it } from "vitest";
import {
  beginRecall, beginReview, compare, editLine, emptySheet, holdPlace, lineLimit, maxLines,
  parseFlows, prepareSheet, recordDecision, sameSheet, undoDecision, type SavedFlow, type Sheet,
} from "./flows";

const sheet: Sheet = {
  title: "Training sequence", aircraft: "Classroom mockup", source: "Exercise notes",
  revision: "A", section: "Page 2", items: ["Alpha", "Bravo", "Charlie", "Alpha"],
};

describe("flow editor", () => {
  it("requires an explicit source, revision, exercise, aircraft and at least one reference item", () => {
    expect(prepareSheet(emptySheet())).toBeNull();
    for (const key of ["title", "aircraft", "source", "revision"]) {
      expect(prepareSheet({ ...sheet, [key]: "  " })).toBeNull();
    }
    expect(prepareSheet({ ...sheet, items: ["", " "] })).toBeNull();
    expect(prepareSheet({ ...sheet, items: ["第一", "  A   B—00 ", "", "第一"] })?.items)
      .toEqual(["第一", "A   B—00", "第一"]);
    expect(sameSheet(sheet, JSON.parse(JSON.stringify(sheet)))).toBe(true);
    expect(sameSheet(sheet, { ...sheet, revision: "B" })).toBe(false);
    expect(sameSheet(sheet, { ...sheet, items: sheet.items.slice().reverse() })).toBe(false);
  });

  it("inserts pasted rows without losing subsequent text and rejects overflow as a whole", () => {
    const items = ["First", "Next", "Last"];
    expect(editLine(items, 1, "Next\nNew suffix", 8)).toEqual({
      items: ["First", "Next", "New suffix", "Last"], row: 2, offset: 3,
    });
    expect(editLine(items, 1, "x".repeat(lineLimit + 1), 1)).toHaveProperty("error");
    expect(editLine(items, 0, "\n".repeat(maxLines), 0)).toHaveProperty("error");
    expect(items).toEqual(["First", "Next", "Last"]);
  });
});

describe("self-review", () => {
  it("realigns omissions and extras without skipping the next reference, including duplicate items", () => {
    let attempt = beginReview({ ...beginRecall(), items: ["Alpha", "Charlie", "Additional", "Alpha"] });
    attempt = recordDecision(sheet, attempt, "recalled");
    attempt = recordDecision(sheet, attempt, "missed");
    expect(compare(sheet, attempt)).toMatchObject({ reference: 2, memory: 1, complete: false });
    attempt = recordDecision(sheet, { ...attempt, note: " Check wording " }, "changed");
    attempt = recordDecision(sheet, attempt, "extra");
    expect(compare(sheet, attempt)).toMatchObject({ reference: 3, memory: 3, complete: false });
    attempt = recordDecision(sheet, attempt, "recalled");
    const review = compare(sheet, attempt);
    expect(review.complete).toBe(true);
    expect(review.pairs.map(p => [p.reference, p.memory])).toEqual([[0, 0], [1, null], [2, 1], [null, 2], [3, 3]]);
    expect(recordDecision(sheet, attempt, "extra")).toBe(attempt);
    const beforeNote = undoDecision(undoDecision(undoDecision(attempt)));
    expect(beforeNote.note).toBe("Check wording");
    expect(compare(sheet, beforeNote)).toMatchObject({ reference: 2, memory: 1 });
  });

  it("requires review of unmatched tails, even when nothing was remembered", () => {
    let empty = beginReview(beginRecall());
    expect(recordDecision(sheet, empty, "recalled")).toBe(empty);
    for (let i = 0; i < sheet.items.length; i++) empty = recordDecision(sheet, empty, "missed");
    expect(compare(sheet, empty).complete).toBe(true);

    const short = { ...sheet, items: ["A"] };
    let extra = beginReview({ ...beginRecall(), items: ["A", "B"] });
    extra = recordDecision(short, extra, "recalled");
    expect(compare(short, extra).complete).toBe(false);
    expect(recordDecision(short, extra, "changed")).toBe(extra);
    expect(compare(short, recordDecision(short, extra, "extra")).complete).toBe(true);
  });
});

describe("explicit flow saves", () => {
  const recall = { ...beginRecall(), items: ["one", "two ", "partial  "], cursor: { row: 2, start: 3, end: 6 } };
  const saved: SavedFlow = { id: "round 1", savedAt: 1_000, sheet, round: recall };

  it("round trips unfinished input, caret, decisions, notes and source revision", () => {
    const review = recordDecision(sheet, beginReview(recall), "changed");
    const entries = [saved, { ...saved, id: "round 2", round: { ...review, note: "Ask about this" } }];
    expect(parseFlows(JSON.stringify(entries))).toEqual(entries);
    expect(holdPlace({ ...recall, items: ["x"] }, recall.cursor).cursor).toEqual({ row: 0, start: 1, end: 1 });
    expect(parseFlows(null)).toEqual([]);
  });

  it("never silently replaces corrupt records with an empty archive", () => {
    expect(parseFlows("invalid")).toBeNull();
    expect(parseFlows(JSON.stringify([saved, saved]))).toBeNull();
    const wrongDecision = { ...beginReview(beginRecall()), decisions: [{ kind: "extra", note: "" }] };
    for (const round of [
      wrongDecision, { ...recall, cursor: { row: 99, start: 0, end: 0 } },
      { ...recall, cursor: { row: 1, start: 8, end: 12 } },
      { ...recall, cursor: { row: 2, start: 6, end: 1 } }, { stage: "unknown" },
    ]) expect(parseFlows(JSON.stringify([{ ...saved, round }]))).toBeNull();
  });
});
