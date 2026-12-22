import { readFileSync } from "node:fs";
import distance from "@turf/distance";
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import { expect, it } from "vitest";

import { guideLayers } from "@/components/scope/GuideLayers";
import { extensionGeometry, guideBounds, RING_RADII, ringGeometry, runwayAxes, type Extension } from "./mapGuides";
import type { RunwayData } from "./runwayIndex";

const collection: RunwayData["collection"] = JSON.parse(readFileSync("public/data/runways.geojson", "utf8"));
const [r12, r30] = runwayAxes(collection, "KSQL");
const guide: Extension = { ...r30, length: 5, interval: 1 };
const extensionEnd = (extension: Extension) => extensionGeometry(extension).features.at(-1)!.geometry.coordinates as number[];

it("draws closed rings at the requested distances from the airport, even across the date line", () => {
  const origin: [number, number] = [179.99, 68];
  const radii = RING_RADII[2];
  const data = ringGeometry({ airport: "TEST", origin, radii });
  const lines = data.features.map((item) => item.geometry).filter((geometry) => geometry.type === "LineString");
  expect(lines).toHaveLength(3);
  for (const [index, { coordinates }] of lines.entries()) {
    expect(coordinates[0]).toEqual(coordinates.at(-1));
    for (const point of coordinates) {
      expect(distance(origin, point, { units: "nauticalmiles" })).toBeCloseTo(radii[index], 6);
    }
  }
  const [[west, south], [east, north]] = guideBounds(data)!;
  expect(east).toBeGreaterThan(180);
  expect(east - west).toBeLessThan(2);
  expect(north - south).toBeCloseTo(2 / 3, 2);
  expect(guideBounds({ type: "FeatureCollection", features: [] })).toBeNull();
});

it("projects outward from each runway end along the surveyed line", () => {
  expect(r12.end).toBe("12");
  expect(r30.end).toBe("30");
  expect(r12.outward).toBeGreaterThan(300);
  expect(r30.outward).toBeGreaterThan(110);
  expect(r30.outward).toBeLessThan(150);
  for (const axis of [r12, r30]) {
    const opposite = axis === r12 ? r30 : r12;
    const end = extensionEnd({ ...guide, ...axis });
    const nm = (a: number[], b: number[]) => distance(a, b, { units: "nauticalmiles" });
    expect(nm(axis.origin, end)).toBeCloseTo(5, 6);
    expect(nm(opposite.origin, end)).toBeCloseTo(5 + nm(opposite.origin, axis.origin), 6);
  }
});

it("places exact half-mile markers with an identified far end", () => {
  const [line, ...markers] = extensionGeometry({ ...guide, length: 3, interval: 0.5 }).features;
  expect(line.geometry.coordinates[0]).toEqual(r30.origin);
  expect(markers.map((m) => m.properties?.label))
    .toEqual(["0.5 NM", "1 NM", "1.5 NM", "2 NM", "2.5 NM", "30 · 3 NM"]);
  for (const [i, mark] of markers.entries()) {
    expect(distance(r30.origin, mark.geometry.coordinates as number[], { units: "nauticalmiles" }))
      .toBeCloseTo((i + 1) / 2, 6);
  }
});

it("handles date-line crossing, parallels and unsupported geometry", () => {
  const end = extensionEnd({ ...guide, outward: 90, origin: [179.99, 0] });
  expect(end[0]).toBeGreaterThan(180);
  expect(end[0]).toBeLessThan(181);
  expect(runwayAxes(collection, "KSFO").map(({ end }) => end)).toEqual(expect.arrayContaining(["28L", "28R"]));
  expect(runwayAxes(collection, "KD23")).toEqual([]);
  const runway = collection.features.find(({ properties }) => properties.airport === "KSQL")!;
  expect(runwayAxes({ ...collection, features: [runway, runway] }, "KSQL")).toEqual([]);
  const invalid = { ...runway, properties: { ...runway.properties, designator: "12L/30L" } };
  expect(runwayAxes({ ...collection, features: [invalid] }, "KSQL")).toEqual([]);
});

it("validates the guide style", () => {
  expect(validateStyleMin({
    version: 8,
    glyphs: "/fonts/{fontstack}/{range}.pbf",
    sources: { "airport-guides": { type: "geojson", data: extensionGeometry(guide) } },
    layers: guideLayers,
  })).toEqual([]);
});
