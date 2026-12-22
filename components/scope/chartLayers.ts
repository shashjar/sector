import type { ExpressionSpecification, LayerSpecification, SymbolLayerSpecification } from "maplibre-gl";

export const CHART_SOURCES = ["airspace", "labels", "navaids", "fixes"] as const;
export type ChartSource = typeof CHART_SOURCES[number];

export const CLASS_COLORS = { B: "#5ab7ff", C: "#ee8abb", D: "#88ceff", E: "#e6a0d5" };
const classColor: ExpressionSpecification = [
  "match", ["get", "class"],
  "B", CLASS_COLORS.B, "C", CLASS_COLORS.C, "D", CLASS_COLORS.D, CLASS_COLORS.E,
];
const labelPaint = {
  "text-halo-color": "#08121b",
  "text-halo-width": 1.5,
};
const font = ["Noto Sans Bold"];

function boundary(type: keyof typeof CLASS_COLORS): LayerSpecification {
  const solid = type === "B" || type === "C";
  return {
    id: `class-${type}`,
    type: "line",
    source: "chart-airspace",
    minzoom: solid ? 5 : 7,
    filter: ["==", ["get", "class"], type],
    layout: { "line-join": "round" },
    paint: {
      "line-color": CLASS_COLORS[type],
      "line-width": ["interpolate", ["linear"], ["zoom"], 6, 0.9, 10, solid ? 2 : 1.6, 14, 2.6],
      "line-opacity": solid ? 0.85 : 0.95,
      ...(!solid && { "line-dasharray": [4, 3] }),
    },
  };
}

const airspace: LayerSpecification[] = [
  {
    id: "chart-tint",
    type: "fill",
    source: "chart-airspace",
    minzoom: 5,
    paint: { "fill-color": classColor, "fill-opacity": 0.055, "fill-antialias": false },
  },
  ...(["E", "D", "C", "B"] as const).map(boundary),
];

// Label points are precomputed inside each sector. A smaller shelf needs
// more zoom before its vertical limits can fit within the outline.
const limits: SymbolLayerSpecification = {
  id: "chart-limits",
  source: "chart-labels",
  type: "symbol",
  minzoom: 6,
  filter: [">=", ["zoom"], ["get", "minZoom"]],
  layout: {
    "text-field": ["get", "label"],
    "text-font": font,
    "text-size": ["interpolate", ["linear"], ["zoom"], 6, 10, 10, 12, 14, 14],
    "text-line-height": 1.05,
    "text-padding": 4,
  },
  paint: { ...labelPaint, "text-color": classColor },
};

function landmark(source: "navaids" | "fixes", detail: boolean): SymbolLayerSpecification {
  const nav = source === "navaids";
  const zoom = nav ? 10 : 12;
  return {
    id: `chart-${source}-${detail ? "detail" : "overview"}`,
    type: "symbol",
    source: `chart-${source}`,
    minzoom: detail ? zoom : nav ? 7 : 11,
    ...(!detail && { maxzoom: zoom }),
    ...(!nav && !detail && { filter: ["==", ["get", "vfr"], true] as ExpressionSpecification }),
    layout: {
      "icon-image": nav ? "navaid" : "fix",
      "icon-size": nav ? 1 : 0.8,
      "text-field": nav && detail
        ? ["format", ["get", "ident"], {}, "\n", {}, ["get", "frequency"], { "font-scale": 0.86 }]
        : ["get", "ident"],
      "text-font": font,
      "text-size": nav ? 11 : 10,
      "text-anchor": "top",
      "text-offset": [0, nav ? 0.9 : 0.7],
      "text-padding": nav ? 4 : 8,
      "text-line-height": 1.1,
    },
    paint: { ...labelPaint, "text-color": nav ? "#83e3e5" : "#c4cdd8" },
  };
}

const layers: Record<ChartSource, LayerSpecification[]> = {
  airspace,
  labels: [limits],
  navaids: [landmark("navaids", false), landmark("navaids", true)],
  fixes: [landmark("fixes", false), landmark("fixes", true)],
};

export function chartLayers(source: ChartSource, visible: boolean): LayerSpecification[] {
  return layers[source].map((layer) => ({
    ...layer, layout: { ...layer.layout, visibility: visible ? "visible" : "none" },
  } as LayerSpecification));
}
