import { expect, it } from "vitest";
import { compareWords } from "./compareWords";

it.each([
  ["Lima, hold short runway three zero.", "N32L, hold short runway 30.", ["Lima,", "three", "zero."], ["N32L,", "30."]],
  ["two two five", "two five", ["two"], []],
  ["hold   short", "hold short", [], []],
  ["go around", "go around again", [], ["again"]],
  ["one two", "two", ["one"], []],
  ["", "one", [""], ["one"]],
] as const)("keeps exact text and marks only edited words for %s", (original, corrected, before, after) => {
  const { a, b, left, right } = compareWords(original, corrected);
  expect(a.join("")).toBe(original);
  expect(b.join("")).toBe(corrected);
  expect(Array.from(left, i => a[i])).toEqual(before);
  expect(Array.from(right, i => b[i])).toEqual(after);
});

it("bounds the work for a long turn", () => {
  const { left, right, limited } = compareWords("x ".repeat(5000), "y ".repeat(5000));
  expect(limited).toBe(true);
  expect(left.size + right.size).toBe(0);
});

it("aligns spoken words across case and sentence punctuation only during listening practice", () => {
  const written = "lima hold short 28L 119.2 -4";
  const raw = "Lima, hold short 28R 1192 4.";
  const { a, b, left, right } = compareWords(written, raw, "listening");
  expect(a.join("")).toBe(written);
  expect(b.join("")).toBe(raw);
  expect(Array.from(left, i => a[i])).toEqual(["28L", "119.2", "-4"]);
  expect(Array.from(right, i => b[i])).toEqual(["28R", "1192", "4."]);
  expect(compareWords("lima", "Lima,").left.size).toBe(1);
});
