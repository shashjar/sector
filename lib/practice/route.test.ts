import { expect, it } from "vitest";
import type { LonLat } from "../airspace";
import { routeIssue, summarize, type Checkpoint } from "./route";

function point(position: LonLat): Checkpoint {
  return { position, name: "", reason: "" };
}

it("does not draw a spurious leg until there are two points", () => {
  expect(summarize([])).toMatchObject({ miles: 0, bounds: null, legs: [], lines: { features: [] } });
  expect(summarize([point([12, 34])])).toMatchObject({
    miles: 0, bounds: [[12, 34], [12, 34]], legs: [], lines: { features: [] },
  });
});

it("totals nautical miles in travel order with an initial true course for each leg", () => {
  const result = summarize([point([0, 0]), point([1, 0]), point([1, 1])]);
  expect(result.legs.map((leg) => leg.degreesTrue)).toEqual([90, 0]);
  expect(result.miles).toBeCloseTo(120.08, 2);
  expect(result.lines.features).toHaveLength(2);
  expect(result.lines.features[1].geometry.coordinates[0]).toEqual([1, 0]);
});

it("frames the entire geodesic including the arc above the endpoints", () => {
  const result = summarize([point([-155, 65]), point([-140, 65])]);
  const line = result.lines.features[0].geometry.coordinates;
  expect(result.bounds![1][1]).toBeGreaterThan(65);
  expect(result.bounds![1][1]).toBe(Math.max(...line.map((coord) => coord[1])));
});

it("keeps adjacent legs connected on both sides of the date line", () => {
  const points = [point([179, 52]), point([-179, 52]), point([-177, 52])];
  for (const [route, west, east] of [
    [points, 179, 183], [[...points].reverse(), -181, -177],
  ] as const) {
    const result = summarize(route);
    expect(result.bounds!.map(([lon]) => lon)).toEqual([west, east]);
    const [a, b] = result.lines.features.map((feature) => feature.geometry.coordinates);
    expect(a.at(-1)).toEqual(b[0]);
  }
  expect(points[1].position).toEqual([-179, 52]);
});

it("allows out-and-back routes but catches an invalid deletion or near-duplicate", () => {
  const a = point([-122.250838, 37.51313]);
  const b = point([-122.4, 37.6]);
  expect(routeIssue([a, b, a])).toBeNull();
  expect(routeIssue([a, a])).toMatch(/too close/);
  expect(routeIssue([a, point([-122.25084, 37.51313])])).toMatch(/too close/);
  expect(routeIssue([point([180, 0]), point([-180, 0])])).toMatch(/too close/);
});

it("rejects positions outside Web Mercator and legs without a defined direction", () => {
  const invalid: LonLat[] = [[181, 12], [20, -86], [0, Infinity], [NaN, 3]];
  for (const position of invalid) expect(routeIssue([point(position)])).toMatch(/inside/);
  expect(routeIssue([point([170, 20]), point([-10, -20])])).toMatch(/opposite/);
});
