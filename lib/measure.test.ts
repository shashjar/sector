import { expect, it } from "vitest";
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";

import { measurementLayers } from "@/components/scope/Measurement";
import { bearingLabel, distanceLabel, measure, measurementGeometry } from "./measure";

it("reports initial true bearing and nautical miles in the order the marks were set", () => {
  const east = measure([0, 0], [1, 0]);
  expect(east.miles).toBeCloseTo(60.04, 2);
  expect(east.degreesTrue).toBe(90);
  expect(measure([1, 0], [0, 0]).degreesTrue).toBe(270);
  expect(measure([0, 0], [0, 1]).degreesTrue).toBe(0);
  expect(measure([0, 1], [0, 0]).degreesTrue).toBe(180);
  expect(bearingLabel(359.9)).toBe("000°T");
  expect(bearingLabel(9.1)).toBe("009°T");
  expect(distanceLabel(5.73)).toBe("5.73 NM");
  expect(distanceLabel(0.002)).toBe("<0.01 NM");
});

it("leaves bearing undefined for coincident and antipodal points", () => {
  expect(measure([1, 1], [1, 1]).degreesTrue).toBeNull();
  expect(measure([180, 0], [-180, 0]).degreesTrue).toBeNull();
  expect(measure([20, -45], [-160, 45]).degreesTrue).toBeNull();
  expect(measurementGeometry([[1, 2], [1, 2]]).features).toHaveLength(2);
});

it("renders a sampled great circle with a short date-line crossing", () => {
  const data = measurementGeometry([[170, 60], [-170, 60]]);
  expect(data.features.map((feature) => feature.properties?.label)).toEqual(["A", "B", undefined]);
  const { geometry } = data.features[2];
  if (geometry.type !== "LineString") throw new Error("Missing path");
  const line = geometry.coordinates;
  expect(line[0]).toEqual([170, 60]);
  expect(line.at(-1)).toEqual([190, 60]);
  expect(line[Math.floor(line.length / 2)][1]).toBeGreaterThan(60);
  expect(line.every(([longitude]) => longitude >= 170 && longitude <= 190)).toBe(true);
});

it("validates the map renderer with a first mark and no line", () => {
  const data = measurementGeometry([[10, 20]]);
  expect(data.features).toHaveLength(1);
  expect(validateStyleMin({
    version: 8,
    glyphs: "/fonts/{fontstack}/{range}.pbf",
    sources: { measurement: { type: "geojson", data } },
    layers: measurementLayers,
  })).toEqual([]);
});
