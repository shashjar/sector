import type { ExpressionSpecification, FilterSpecification, LineLayerSpecification, SymbolLayerSpecification } from "maplibre-gl";
import type { LayerProps } from "react-map-gl/maplibre";

import { AIRPORTS_WITH_FEEDS } from "@/lib/feeds";

import { AIRPORT_RING, AIRPORT_SYMBOLS } from "./airportSymbols";
import { DOT_ICON, DOT_ICON_SELECTED, TARGET_ICON, TARGET_ICON_SELECTED } from "./trafficIcon";

/**
 * Map layer definitions for Sector's own data.
 */
const RUNWAY = "#c2cede";
const HALO = "#070a0e"; // --bg
const LABEL = "#e4ecf3";
const TARGET_LABEL = "#dce6f0";
const ACCENT = "#f0a202"; // --accent

export const AIRPORT_SOURCE = "airports";
export const RUNWAY_SOURCE = "runways";
export const RUNWAY_END_SOURCE = "runway-ends";
export const AIRPORT_LAYER = "airport-rings";
export const AIRPORT_PICK = "airport-pick";
export const AIRPORT_LABEL = "airport-labels";

/**
 * Marker size in pixels. Independent of airport size on purpose.
 */
const RING_RADIUS: ExpressionSpecification = ["interpolate", ["linear"], ["zoom"], 6, 3, 12, 7, 16, 12];

// Filter small fields out of both symbol layout and hit testing at low zooms.
const hasFeed: FilterSpecification = ["in", ["get", "ident"], ["literal", AIRPORTS_WITH_FEEDS]];
const visibleAirport: FilterSpecification = [
  "any",
  ["==", ["get", "size"], "large"],
  ["all", [">=", ["zoom"], 7], ["any", ["==", ["get", "size"], "medium"], hasFeed]],
  [">=", ["zoom"], 9],
];

const category: ExpressionSpecification = ["coalesce", ["feature-state", "category"], "UNKNOWN"];
const ringOpacity = (peak: number): ExpressionSpecification => [
  "case", ["in", category, ["literal", Object.keys(AIRPORT_SYMBOLS)]], 0, peak,
];

// Feature state can change paint, but not icon layout. Filtering to ICAO
// fields keeps the static symbol layers small. Weather refreshes toggle their
// opacity without replacing the airport source or affecting label collisions.
export const airportWeatherLayers: SymbolLayerSpecification[] = Object.keys(AIRPORT_SYMBOLS)
  .map((code) => ({
    id: `airport-${code}`,
    type: "symbol",
    source: AIRPORT_SOURCE,
    filter: ["all", visibleAirport, ["==", ["typeof", ["get", "icao"]], "string"]],
    layout: {
      "icon-image": ["case", ["get", "hasTower"], `airport-${code}-tower`, `airport-${code}`],
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
      "icon-size": ["interpolate", ["linear"], ["zoom"], 6, 0.65, 12, 1, 16, 1.5],
    },
    paint: { "icon-opacity": ["case", ["==", category, code], 1, 0] },
  }));

/** Towered fields read heavier: that is where a controller is, and where there is something to hear. */
const RING_WIDTH: ExpressionSpecification = ["case", ["get", "hasTower"], 2, 1.4];

/** Keep surveyed lines readable over bright imagery. Only projected lines are dashed. */
export function runwayLayers(visible: boolean): LineLayerSpecification[] {
  const base = {
    type: "line" as const,
    source: RUNWAY_SOURCE,
    minzoom: 10,
    layout: { visibility: visible ? "visible" as const : "none" as const },
  };
  const surveyed: ExpressionSpecification = ["==", ["get", "surveyed"], true];
  const width: ExpressionSpecification = ["interpolate", ["linear"], ["zoom"], 10, 0.8, 13, 2, 16, 4];
  return [
    {
      ...base,
      id: "runway-casing",
      filter: surveyed,
      paint: {
        "line-color": HALO,
        "line-opacity": 0.65,
        "line-width": ["interpolate", ["linear"], ["zoom"], 10, 1.8, 13, 4, 16, 7],
      },
    },
    {
      ...base,
      id: "runway-lines",
      filter: surveyed,
      paint: { "line-color": RUNWAY, "line-width": width },
    },
    {
      ...base,
      id: "runway-approximate",
      filter: ["==", ["get", "surveyed"], false],
      paint: { "line-color": "#ffe0a8", "line-width": width, "line-dasharray": [4, 3] },
    },
  ];
}

/** Keep the number on its threshold. Collision detection protects nearby traffic labels. */
export function runwayEndLayer(visible: boolean): SymbolLayerSpecification {
  return {
    id: "runway-end-labels",
    source: RUNWAY_END_SOURCE,
    type: "symbol",
    minzoom: 12,
    layout: {
      visibility: visible ? "visible" : "none",
      "text-field": ["get", "ident"],
      "text-font": ["Noto Sans Bold"],
      "text-size": ["interpolate", ["linear"], ["zoom"], 12, 11, 15, 14],
      "text-padding": 1.5,
    },
    paint: {
      "text-color": "#ffffff",
      "text-halo-color": HALO,
      "text-halo-width": 2.5,
    },
  };
}

/**
 * A dark ring drawn underneath the marker.
 */
export const airportRingHaloLayer: LayerProps = {
  id: "airport-ring-halo",
  type: "circle",
  source: AIRPORT_SOURCE,
  filter: visibleAirport,
  paint: {
    "circle-color": "rgba(0,0,0,0)",
    "circle-stroke-color": HALO,
    "circle-stroke-width": ["+", RING_WIDTH, 2] as ExpressionSpecification,
    "circle-radius": RING_RADIUS,
    "circle-stroke-opacity": ringOpacity(0.55),
  },
};

/**
 * Airport markers.
 */
export const airportRingLayer: LayerProps = {
  id: AIRPORT_LAYER,
  type: "circle",
  source: AIRPORT_SOURCE,
  filter: visibleAirport,
  paint: {
    "circle-color": "rgba(0,0,0,0)",
    "circle-stroke-color": AIRPORT_RING,
    "circle-stroke-width": RING_WIDTH,
    "circle-radius": RING_RADIUS,
    "circle-stroke-opacity": ringOpacity(1),
  },
};

// Use the same visibility filter as the visible rings. The transparent
// circle expands the target without obscuring nearby traffic and taxiways.
export const airportPickLayer: LayerProps = {
  id: AIRPORT_PICK,
  type: "circle",
  source: AIRPORT_SOURCE,
  filter: visibleAirport,
  paint: { "circle-radius": 20, "circle-color": "transparent" },
};

/**
 * Airport identifiers.
 */
export const airportLabelLayer: LayerProps = {
  id: AIRPORT_LABEL,
  type: "symbol",
  source: AIRPORT_SOURCE,
  minzoom: 9,
  layout: {
    "text-field": ["get", "ident"],
    "text-font": ["Noto Sans Bold"],
    "text-size": ["interpolate", ["linear"], ["zoom"], 9, 10, 14, 12],
    "text-variable-anchor": ["top", "bottom", "left", "right"],
    "text-radial-offset": 1.15,
    "text-padding": 4,
  },
  paint: {
    "text-color": LABEL,
    "text-halo-color": HALO,
    "text-halo-width": 1.4,
    "text-halo-blur": 0.2,
  },
};

export const TRAFFIC_SOURCE = "traffic";
export const TRAFFIC_LAYER = "traffic-targets";
export const TRAFFIC_LABEL_LAYER = "traffic-labels";

export const selectionLayer: LayerProps = {
  id: "traffic-selection",
  type: "circle",
  source: TRAFFIC_SOURCE,
  filter: ["==", ["get", "selected"], true],
  paint: {
    "circle-radius": 13,
    "circle-color": HALO,
    "circle-opacity": ["*", 0.65, ["get", "freshness"]],
    "circle-stroke-width": 2,
    "circle-stroke-color": ACCENT,
    "circle-stroke-opacity": ["get", "freshness"],
  },
};

/**
 * Aircraft.
 */
export const trafficLayer: LayerProps = {
  id: TRAFFIC_LAYER,
  type: "symbol",
  source: TRAFFIC_SOURCE,
  layout: {
    "icon-image": [
      "case", ["get", "hasTrack"],
      ["case", ["get", "selected"], TARGET_ICON_SELECTED, TARGET_ICON],
      ["case", ["get", "selected"], DOT_ICON_SELECTED, DOT_ICON],
    ],
    "icon-rotate": ["get", "track"],
    "icon-rotation-alignment": "map",
    "icon-allow-overlap": true,
    // Always show the aircraft, but reserve space so labels avoid its symbol.
    "icon-ignore-placement": false,
    "icon-padding": 0,
    "icon-size": ["interpolate", ["linear"], ["zoom"], 7, 0.6, 12, 0.85, 16, 1.1],
  },
  paint: {
    "icon-opacity": ["get", "freshness"],
  },
};

/**
 * Aircraft data blocks.
 */
export const trafficLabelLayer: SymbolLayerSpecification = {
  id: TRAFFIC_LABEL_LAYER,
  type: "symbol",
  source: TRAFFIC_SOURCE,
  minzoom: 9,
  layout: {
    "text-field": [
      "format",
      ["get", "primary"],
      {},
      ["get", "trend"],
      { "font-scale": 1.45 },
      ["get", "secondary"],
      {},
    ],
    "text-font": ["Noto Sans Bold"],
    "text-size": 10,
    "symbol-sort-key": ["case", ["get", "selected"], 0, 1],
    "text-variable-anchor": ["left", "right", "top", "bottom"],
    "text-radial-offset": ["case", ["get", "selected"], 2, 1.6],
    "text-justify": "auto",
    "text-padding": 3,
    "text-line-height": 1.15,
    "text-optional": true,
  },
  paint: {
    "text-color": ["case", ["get", "selected"], ACCENT, TARGET_LABEL],
    "text-halo-color": HALO,
    "text-halo-width": 1.5,
    "text-opacity": ["get", "freshness"],
  },
};

/**
 * Which airports have a feed.
 */
export const feedBadgeLayer: LayerProps = {
  id: "airport-feed-badge",
  type: "circle",
  source: AIRPORT_SOURCE,
  minzoom: 7,
  filter: hasFeed,
  paint: {
    "circle-color": ACCENT,
    "circle-radius": ["interpolate", ["linear"], ["zoom"], 7, 1.6, 12, 2.6, 16, 4],
    "circle-stroke-color": HALO,
    "circle-stroke-width": 1,
  },
};
