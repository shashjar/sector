import { expect, it } from "vitest";
import type { LonLat } from "../airspace";
import {
  analyzeTrack, coordinates, formatNotes, gapReason, nearestLeg, planLegs, stamp, type Sample,
} from "./debrief";
import { decimal, parseTime } from "./gpx";
import { height, nearestPixel, trackPlot, width } from "./trackPlot";

function sample(position: LonLat, time: number | null, breakBefore?: string): Sample {
  return { position, time, breakBefore, elevationM: null };
}
function legs(...points: LonLat[]) {
  return planLegs(points.map((position, i) => ({ name: String(i + 1), position })));
}

it("parses signed metric GPX decimals and rejects blank, non-decimal and non-finite values", () => {
  expect(decimal(" +02.75 ", "elevation")).toBe(2.75);
  expect(decimal("-.45", "longitude")).toBe(-0.45);
  for (const raw of [null, "", " ", ".", "1,2", "0x03", "1e1", "NaN", "Infinity", "9".repeat(500)]) {
    expect(() => decimal(raw, "coordinate")).toThrow(/decimal/);
  }
});

it("normalizes explicit time offsets and preserves missing times", () => {
  expect(parseTime(undefined, "")).toBeNull();
  expect(parseTime("2024-02-29T23:59:59.123456-05:00", "")).toBe(Date.UTC(2024, 2, 1, 4, 59, 59, 123));
  expect(parseTime("2025-01-02T04:00:00+04:00", "")).toBe(parseTime("2025-01-02T00:00:00Z", ""));
  expect(stamp(sample([0, 0], 0))).toBe("1970-01-01 00:00:00 UTC");
  expect(stamp(sample([0, 0], null))).toBe("Time unavailable");
});

it("rejects rolled dates and ambiguous local timestamps", () => {
  for (const time of ["", "2026-02-29T10:00:00Z", "2025-06-31T00:00:00Z", "2025-01-01T00:00:00",
    "2025-01-01T24:00:00Z", "2025-01-01T01:00:00+15:00", "2100-02-29T00:00:00Z"]) {
    expect(() => parseTime(time, "point 2")).toThrow(/point 2/);
  }
});

it("never bridges a new segment, missing times or reversed, repeated or sparse timestamps", () => {
  const start = sample([0, 0], 0);
  expect(gapReason(start, sample([1, 1], 30_000))).toBeNull();
  expect(gapReason(start, sample([1, 1], 31_000))).toMatch(/31 s/);
  expect(gapReason(start, sample([1, 1], 1_000, "New segment"))).toBe("New segment");
  expect(gapReason(start, sample([1, 1], null))).toMatch(/missing/);
  expect(gapReason(sample([1, 1], null), start)).toMatch(/missing/);
  expect(gapReason(start, sample([1, 1], -1))).toMatch(/backward/);
  expect(gapReason(start, sample([1, 1], 0))).toMatch(/Repeated/);
});

it("distinguishes unknown distance from a stationary recording", () => {
  const a = sample([0, 0], 0);
  expect(analyzeTrack([a, sample([0, 0], 5_000)]).miles).toBe(0);
  expect(analyzeTrack([a, sample([2, 3], null)]).miles).toBeNull();
  const track = analyzeTrack([a, sample([1, 0], 500), sample([55, 0], 90_000), sample([56, 0], 93_000)]);
  expect(track.gaps).toEqual([2]);
  expect(track.miles).toBeCloseTo(120.08, 2);
});

it("selects the nearest finite leg, including points beyond either end", () => {
  const route = legs([0, 0], [1, 0], [1, 2]);
  expect(nearestLeg([0.5, 0], route)!.miles).toBeCloseTo(0, 6);
  expect(nearestLeg([0.5, 0.25], route)!.miles).toBeCloseTo(15.01, 2);
  expect(nearestLeg([0.95, 1], route)!.index).toEqual(1);
  expect(nearestLeg([-1, 0], route)!.miles).toBeCloseTo(60.04, 2);
  expect(nearestLeg([1, 3], route)!.miles).toBeCloseTo(60.04, 2);
  expect(nearestLeg([0, 0], [])).toBeNull();
  expect(() => legs([0, 0], [0, 0])).toThrow(/distinct/);
  expect(() => legs([0, 0], [180, 0])).toThrow(/opposite/);
});

it("projects short crossings of the date line and leaves recording gaps open", () => {
  const route = legs([179, 0], [-179, 0]);
  expect(nearestLeg([-180, 0.5], route)!.miles).toBeCloseTo(30.02, 2);
  const points = [sample([179, 0], 0), sample([180, 0], 10_000), sample([-179, 0], 120_000)];
  const chart = trackPlot(points, analyzeTrack(points), route)!;
  expect(chart.path.match(/M/g)).toHaveLength(2);
  expect(chart.path.match(/L/g)).toHaveLength(1);
  expect(chart.gaps.match(/M/g)).toHaveLength(1);
  expect(chart.pixels[1].x).toBeCloseTo(width / 2);
  expect(chart.pixels[1].y).toBeCloseTo(height / 2);
  expect(chart.pixels[2].x).toBeGreaterThan(chart.pixels[1].x);
  expect(nearestPixel(chart.pixels, { x: width / 2 + 1, y: 50 })).toBe(1);
});

it("avoids invalid sketch coordinates for stationary tracks or ambiguous antipodes", () => {
  const points = [sample([0, 0], 0), sample([0, 0], null)];
  expect(trackPlot(points, analyzeTrack(points), [])!.path).not.toMatch(/NaN|Infinity/);
  const opposite = [points[0], sample([180, 0], 0)];
  expect(trackPlot(opposite, analyzeTrack(opposite), [])).toBeNull();
});

it("exports notes against their original points with only actual gaps and explicit uncertainty flags", () => {
  const samples = [sample([-1, -2], 0), sample([1, 1], 1_000), sample([0, 0], 90_000)];
  expect(coordinates(samples[0].position)).toBe("2.00000°S · 1.00000°W");
  const text = formatNotes(samples, analyzeTrack(samples), { 0: { text: "Check this call.", gap: true } }, true);
  expect(text).toContain("Synthetic example");
  expect(text).toContain("Point 1 · 1970-01-01 00:00:00 UTC");
  expect(text).toContain("Context missing\nCheck this call.");
  expect(text).not.toContain("Point 2");
  expect(text).toContain("Point 3 · 1970-01-01 00:01:30 UTC");
  expect(text).toContain("Recording gap before this point · 89 s");
});
