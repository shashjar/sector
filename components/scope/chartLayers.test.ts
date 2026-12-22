import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import { expect, it } from "vitest";

import { BASEMAP_ORDER, buildStyle, DEFAULT_BASEMAP } from "@/lib/basemaps";
import { CHART_SOURCES, chartLayers } from "./chartLayers";

it("defaults to the Aeronautical chart and keeps layer switch order", () => {
  expect(DEFAULT_BASEMAP).toBe("aeronautical");
  expect(BASEMAP_ORDER).toEqual(["aeronautical", "sectional", "satellite", "street"]);
});

it.each([true, false])("uses valid chart layers when visibility is %s", (visible) => {
  const style = buildStyle();
  for (const name of CHART_SOURCES) {
    style.sources[`chart-${name}`] = { type: "geojson", data: `/data/chart/${name}.geojson` };
    const layers = chartLayers(name, visible);
    expect(layers.every((layer) => layer.layout?.visibility === (visible ? "visible" : "none"))).toBe(true);
    style.layers.push(...layers);
  }
  expect(validateStyleMin(style)).toEqual([]);
});
