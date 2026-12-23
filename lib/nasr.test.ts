import { expect, it } from "vitest";
import { cycleWarning, nasrAt, primary, upcoming } from "./nasr";

it("ships adjacent chart and frequency snapshots at the same 09:01 UTC boundary", () => {
  for (const { chart, frequencies, start, end } of [primary, upcoming]) {
    expect(chart.effectiveDate).toEqual(frequencies.effectiveDate);
    expect(chart.nextEffectiveDate).toEqual(frequencies.nextEffectiveDate);
    expect(chart.url).toBe(frequencies.url);
    expect(end - start).toBe(28 * 86_400_000);
    expect(new Date(start).toISOString()).toBe(chart.effectiveDate + "T09:01:00.000Z");
  }
  expect(primary.end).toBe(upcoming.start);
  expect(nasrAt(primary.end - 1)).toBe(primary);
  expect(nasrAt(primary.end)).toBe(upcoming);
  expect(nasrAt(primary.end + 1)).toBe(upcoming);
});

it("labels out-of-window dates including an older open tab and a future device clock", () => {
  expect(cycleWarning(primary, primary.start - 1)).toBe("Before cycle");
  expect(cycleWarning(primary, primary.start)).toBeNull();
  expect(cycleWarning(primary, primary.end - 1)).toBeNull();
  expect(cycleWarning(primary, primary.end)).toBe("Past cycle");
  expect(cycleWarning(upcoming, primary.end)).toBeNull();
});

it("retains the last pair and marks it expired from the exact end of coverage", () => {
  expect(nasrAt(upcoming.end - 1)).toBe(upcoming);
  expect(cycleWarning(upcoming, upcoming.end - 1)).toBeNull();
  for (const now of [upcoming.end, upcoming.end + 1]) {
    const cycle = nasrAt(now);
    expect(cycle).toBe(upcoming);
    expect(cycleWarning(cycle, now)).toBe("Past cycle");
  }
});
