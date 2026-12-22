import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import { expect, it } from "vitest";

import { BASEMAP_ORDER, buildStyle, rasterLayer } from "./basemaps";

it.each(BASEMAP_ORDER)("switches to %s without replacing map sources", (active) => {
  const style = buildStyle();
  const layers = BASEMAP_ORDER.map((id) => rasterLayer(id, active));
  style.layers.push(...layers);
  expect(validateStyleMin(style)).toEqual([]);
  expect(layers.filter((layer) => layer.layout?.visibility === "visible").map((layer) => layer.source))
    .toEqual([`base-${active}`]);
});
