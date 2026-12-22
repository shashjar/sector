import { expect, it } from "vitest";
import { elapsedSince, cycleAge } from "./chartAge";
import { primary } from "./nasr";

const { start, end } = primary;
const hour = 3_600_000;

it("reports completed hours and days, including the first hour", () => {
  expect(elapsedSince(start, start)).toBe("less than 1 hour");
  expect(elapsedSince(start, start + hour - 1)).toBe("less than 1 hour");
  expect(elapsedSince(start, start + hour)).toBe("1 hour");
  expect(elapsedSince(start, start + 24 * hour - 1)).toBe("23 hours");
  expect(elapsedSince(start, start + 24 * hour)).toBe("1 day");
  expect(elapsedSince(start, start + 48 * hour)).toBe("2 days");
});

it("keeps future dates, missing clocks and invalid windows distinct from age zero", () => {
  expect(elapsedSince(start, start - 1)).toBeNull();
  expect(elapsedSince(start, 0)).toBeNull();
  expect(elapsedSince(NaN, start)).toBeNull();
  expect(cycleAge(start, end, start - 1)).toBe("Before cycle");
  expect(cycleAge(start, end, 0)).toBe("Cycle age unknown");
  expect(cycleAge(start, NaN, start)).toBe("Cycle age unknown");
  expect(cycleAge(end, start, end)).toBe("Cycle age unknown");
});

it("flags expired cycles at the exact switch and keeps reporting the old snapshot's age", () => {
  expect(cycleAge(start, end, start)).toBe("Cycle age · less than 1 hour");
  expect(cycleAge(start, end, end - 1)).toBe("Cycle age · 27 days");
  expect(cycleAge(start, end, end)).toBe("Past cycle · 28 days since start");
  expect(cycleAge(start, end, end + 48 * hour)).toBe("Past cycle · 30 days since start");
});
