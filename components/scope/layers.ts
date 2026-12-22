import type { ExpressionSpecification, LineLayerSpecification, SymbolLayerSpecification } from "maplibre-gl";
import type { LayerProps } from "react-map-gl/maplibre";

import { AIRPORTS_WITH_FEEDS } from "@/lib/feeds";

import { DOT_ICON, DOT_ICON_SELECTED, TARGET_ICON, TARGET_ICON_SELECTED } from "./trafficIcon";

/**
 * Map layer definitions for Sector's own data.
 */
const RUNWAY = "#c2cede";
const AIRPORT_RING = "#c8d3dd"; // --text
const HALO = "#070a0e"; // --bg
const LABEL = "#e4ecf3";
const TARGET_LABEL = "#dce6f0";
const ACCENT = "#f0a202"; // --accent

/**
 * Flight-category colours, matching --vfr/--mvfr/--ifr/--lifr.
 */
const CATEGORY_COLOR: ExpressionSpecification = [
  "match",
  ["coalesce", ["feature-state", "category"], "NONE"],
  "VFR",
  "#3fb950",
  "MVFR",
  "#58a6ff",
  "IFR",
  "#f85149",
  "LIFR",
  "#d2a8ff",
  // Airports with no station, or a station that has not reported, keep the
  // neutral ring.
  AIRPORT_RING,
];

export const AIRPORT_SOURCE = "airports";
export const RUNWAY_SOURCE = "runways";
export const RUNWAY_END_SOURCE = "runway-ends";
export const AIRPORT_LAYER = "airport-rings";

/**
 * Marker size in pixels. Independent of airport size on purpose.
 */
const RING_RADIUS: ExpressionSpecification = ["interpolate", ["linear"], ["zoom"], 6, 3, 12, 7, 16, 12];

/**
 * Which airports are visible at which zoom, at a given peak opacity.
 */
const ringOpacity = (peak: number): ExpressionSpecification => [
  "step",
  ["zoom"],
  ["match", ["get", "size"], "large", peak, 0],
  7,
  ["match", ["get", "size"], ["large", "medium"], peak, 0],
  9,
  peak,
];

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
  paint: {
    "circle-color": "rgba(0,0,0,0)",
    "circle-stroke-color": CATEGORY_COLOR,
    "circle-stroke-width": RING_WIDTH,
    "circle-radius": RING_RADIUS,
    "circle-stroke-opacity": ringOpacity(1),
  },
};

/**
 * Airport identifiers.
 */
export const airportLabelLayer: LayerProps = {
  id: "airport-labels",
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
    "icon-ignore-placement": true,
    "icon-size": ["interpolate", ["linear"], ["zoom"], 7, 0.6, 12, 0.85, 16, 1.1],
  },
  paint: {
    "icon-opacity": ["get", "freshness"],
  },
};

/**
 * Aircraft data blocks.
 */
export const trafficLabelLayer: LayerProps = {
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
    "text-offset": ["case", ["get", "selected"], ["literal", [1.9, 0]], ["literal", [1.1, 0]]],
    "text-anchor": "left",
    "text-justify": "left",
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
  filter: ["in", ["get", "ident"], ["literal", AIRPORTS_WITH_FEEDS]],
  paint: {
    "circle-color": ACCENT,
    "circle-radius": ["interpolate", ["linear"], ["zoom"], 7, 1.6, 12, 2.6, 16, 4],
    "circle-stroke-color": HALO,
    "circle-stroke-width": 1,
  },
};
