import { createExpression, validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import type { LayerProps } from "react-map-gl/maplibre";
import type { StyleSpecification } from "maplibre-gl";
import { describe, expect, it } from "vitest";

import {
  AIRPORT_SOURCE,
  airportLabelLayer,
  airportPickLayer,
  airportRingHaloLayer,
  airportRingLayer,
  airportWeatherLayers,
  feedBadgeLayer,
  RUNWAY_SOURCE,
  RUNWAY_END_SOURCE,
  runwayEndLayer,
  runwayLayers,
  selectionLayer,
  TRAFFIC_SOURCE,
  trafficLabelLayer,
  trafficLayer,
} from "./layers";

/**
 * MapLibre validates layers at runtime and rejects invalid ones by firing an
 * error, not by throwing. A rejected layer simply never draws.
 */
function validate(layers: unknown[]) {
  const style = {
    version: 8,
    glyphs: "/fonts/{fontstack}/{range}.pbf",
    sources: {
      [AIRPORT_SOURCE]: { type: "geojson", data: "/data/airports.geojson" },
      [RUNWAY_SOURCE]: { type: "geojson", data: "/data/runways.geojson" },
      [RUNWAY_END_SOURCE]: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      [TRAFFIC_SOURCE]: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
    },
    layers,
  } as unknown as StyleSpecification;
  return validateStyleMin(style).map((error: { message: string }) => error.message);
}

const layoutOf = (layer: LayerProps): Record<string, unknown> | undefined =>
  (layer as { layout?: Record<string, unknown> }).layout;

describe("scope layers", () => {
  it("produces a style MapLibre accepts", () => {
    expect(
      validate([
        ...runwayLayers(true),
        runwayEndLayer(true),
        airportPickLayer,
        airportRingHaloLayer,
        airportRingLayer,
        ...airportWeatherLayers,
        feedBadgeLayer,
        airportLabelLayer,
      ]),
    ).toEqual([]);
  });

  it("shows exactly one matching symbol, reverting to the neutral ring on stale data", () => {
    const ring = (airportRingLayer as { paint: Record<string, unknown> }).paint["circle-stroke-opacity"];
    const opacity = [ring, ...airportWeatherLayers.map((layer) => layer.paint?.["icon-opacity"])]
      .map((value) => {
        const result = createExpression(value, "opacity");
        if (result.result === "error") throw result.value;
        return result.value;
      });
    for (const category of ["VFR", "MVFR", "IFR", "LIFR", "UNKNOWN", null, undefined]) {
      const visible = opacity.map((expression) =>
        expression.evaluate({ zoom: 10 }, { type: "Point", properties: {} }, { category }));
      expect(visible.filter(Boolean)).toHaveLength(1);
      const expected = airportWeatherLayers.findIndex((layer) => layer.id === `airport-${category}`);
      expect(visible[expected + 1]).toBe(1);
    }
  });

  it("keeps a small field visible whenever its receiver badge appears", () => {
    const result = createExpression((airportRingLayer as { filter: unknown }).filter, "filter");
    if (result.result === "error") throw result.value;
    const visible = (zoom: number, ident: string, size = "small") =>
      result.value.evaluate({ zoom }, { type: "Point", properties: { ident, size } });
    expect(visible(6, "KHWD")).toBe(false);
    expect(visible(7, "KHWD")).toBe(true);
    expect(visible(7, "KPAO", "medium")).toBe(true);
    expect(visible(8, "0Q3")).toBe(false);
    expect(visible(9, "0Q3")).toBe(true);
  });

  it("accepts the traffic layers, including the formatted data block", () => {
    expect(validate([selectionLayer, trafficLabelLayer, trafficLayer])).toEqual([]);
  });

  it("keeps markers clear of labels and gives the selected data block first choice of anchor", () => {
    expect(layoutOf(trafficLayer)).toMatchObject({ "icon-allow-overlap": true, "icon-ignore-placement": false });
    expect(trafficLabelLayer.layout?.["text-variable-anchor"]).toEqual(["left", "right", "top", "bottom"]);
    const result = createExpression(trafficLabelLayer.layout?.["symbol-sort-key"], "symbol-sort-key");
    if (result.result === "error") throw result.value;
    const priority = (selected: boolean) =>
      result.value.evaluate({ zoom: 12 }, { type: "Point", properties: { selected } });
    expect(priority(true)).toBeLessThan(priority(false));
  });

  it("chooses a dot only for an unknown track, including while selected", () => {
    const result = createExpression(layoutOf(trafficLayer)?.["icon-image"], "icon-image");
    if (result.result === "error") throw result.value;
    for (const selected of [false, true]) {
      for (const hasTrack of [false, true]) {
        const icon = result.value.evaluate({ zoom: 10 }, {
          type: "Point", properties: { selected, hasTrack, track: 0 },
        });
        const shape = hasTrack ? "chevron" : "dot";
        expect(icon).toBe(`target-${shape}${selected ? "-selected" : ""}`);
      }
    }
  });

  it("scales the vertical trend arrow above the digits beside it", () => {
    const field = layoutOf(trafficLabelLayer)?.["text-field"] as unknown[];
    expect(field[0]).toBe("format");
    expect(field).toContainEqual({ "font-scale": expect.any(Number) });
    const scale = field.find(
      (section): section is { "font-scale": number } =>
        typeof section === "object" && section !== null && "font-scale" in section,
    );
    expect(scale?.["font-scale"]).toBeGreaterThan(1);
  });

  it("stays valid with runways hidden on the sectional", () => {
    expect(validate([...runwayLayers(false), runwayEndLayer(false)])).toEqual([]);
  });

  it("hides runways only when the basemap draws its own", () => {
    for (const visible of [true, false]) {
      for (const layer of [...runwayLayers(visible), runwayEndLayer(visible)]) {
        expect(layer.layout?.visibility).toBe(visible ? "visible" : "none");
      }
    }
  });

  it("reserves dashes for approximate centerlines and leaves runway labels out of overview zooms", () => {
    for (const layer of runwayLayers(true)) {
      const dashed = !!layer.paint?.["line-dasharray"];
      expect(layer.filter).toEqual(["==", ["get", "surveyed"], !dashed]);
    }
    expect(runwayLayers(true).filter((layer) => layer.paint?.["line-dasharray"])).toHaveLength(1);
    expect(runwayEndLayer(true)).toMatchObject({
      source: RUNWAY_END_SOURCE,
      minzoom: 12,
      layout: { "text-field": ["get", "ident"], "text-font": ["Noto Sans Bold"] },
    });
  });

  it("rejects a zoom expression nested inside arithmetic", () => {
    const errors = validate([
      {
        id: "nested-zoom",
        type: "circle",
        source: AIRPORT_SOURCE,
        paint: {
          "circle-stroke-opacity": ["*", ["step", ["zoom"], 0, 9, 1], 0.55],
        },
      },
    ]);
    expect(errors.join(" ")).toContain("zoom");
  });

  it("labels every airport by its identifier", () => {
    expect(layoutOf(airportLabelLayer)).toMatchObject({
      "text-field": ["get", "ident"],
      // Must match a directory under public/fonts, or no text renders at all.
      "text-font": ["Noto Sans Bold"],
    });
  });
});
