import { describe, expect, it } from "vitest";
import { compare, examples, gaps, moveStation, newStation, target, type Station } from "./walkaround";

function fixture(): Station {
  return newStation({ width: 1200, height: 600, blob: new Blob([]) });
}

describe("walkaround exercise", () => {
  it("requires a view name and every guide field without inventing observations", () => {
    const item = fixture();
    expect(gaps(item)).toEqual(["station name", "location on the photo", "observation", "reason", "reference"]);
    item.name = "Test view";
    item.guide = { inspect: "Detail", reason: "Explanation", source: "  " };
    expect(gaps(item)).toEqual(["location on the photo", "reference"]);
    item.guide.source = "Aircraft reference";
    for (const clue of ["marked", "line", "stain"] as const) {
      expect(gaps({ ...item, clue })).toEqual(["location on the photo"]);
      expect(gaps({ ...item, clue, point: { x: 0, y: 1 } })).toEqual([]);
    }
    expect(gaps({ ...item, clue: "none" })).toEqual([]);
    expect(compare(item, "none")).toBe("unsure");
  });

  it("compares the exact displayed target in image space for portrait and landscape media", () => {
    const point = { x: 0.5, y: 0.5 };
    const item = { ...fixture(), point };
    expect(compare(item, point)).toBe("matched");
    expect(compare(item, { x: 0.555, y: 0.5 })).toBe("matched");
    expect(compare(item, { x: 0.556, y: 0.5 })).toBe("missed");
    expect(compare(item, { x: 0.5, y: 0.61 })).toBe("matched");
    item.picture = { kind: "photo", photo: { width: 600, height: 1200, blob: new Blob([]) } };
    expect(compare(item, { x: 0.5, y: 0.61 })).toBe("missed");
    expect(compare(item, { x: 0.61, y: 0.5 })).toBe("matched");
    expect(compare(item, "unsure")).toBe("unsure");
    expect(compare(item, "none")).toBe("missed");
  });

  it("never treats an unmarked exercise as evidence of a safe airplane", () => {
    const item: Station = { ...fixture(), clue: "none", point: { x: 0, y: 0 } };
    expect(target(item)).toBeNull();
    expect(compare(item, "none")).toBe("unmarked");
    expect(compare(item, "unsure")).toBe("unsure");
    expect(compare(item, { x: 0, y: 0 })).toBe("extra");
  });

  it("keeps the clue, guide and view together while changing the order", () => {
    expect(examples.every(item => !gaps(item).length)).toBe(true);
    const moved = moveStation(examples, 2, 0);
    expect(moved.map(item => item.clue)).toEqual(["line", "stain", "none"]);
    expect(moved[0]).toBe(examples[2]);
    expect(moveStation(moved, 0, 2)).toEqual(examples);
    expect(moveStation(examples, 0, -1)).toBe(examples);
    expect(moveStation(examples, 1, 3)).toBe(examples);
  });
});
