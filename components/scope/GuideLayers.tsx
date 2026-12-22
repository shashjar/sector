import { Layer, Source } from "react-map-gl/maplibre";
import type { LayerSpecification } from "maplibre-gl";

import type { AirportGuides } from "./useAirportGuides";

const color = "#76e7dc";
const ringColor = "#f2ce94";
const halo = "#07151c";
const source = "airport-guides";

export const guideLayers: LayerSpecification[] = [
  {
    id: "guide-halo", type: "line", source,
    filter: ["==", ["geometry-type"], "LineString"],
    paint: { "line-color": halo, "line-width": 3.5, "line-opacity": 0.7 },
  },
  {
    id: "ring-line", type: "line", source,
    filter: ["all", ["has", "ring"], ["==", ["geometry-type"], "LineString"]],
    paint: { "line-color": ringColor, "line-width": 1.2 },
  },
  {
    id: "ring-labels", type: "symbol", source, minzoom: 6,
    filter: ["all", ["has", "ring"], ["==", ["geometry-type"], "Point"]],
    layout: {
      "text-field": ["get", "label"], "text-font": ["Noto Sans Bold"], "text-size": 11, "text-padding": 4,
    },
    paint: { "text-color": ringColor, "text-halo-color": halo, "text-halo-width": 2 },
  },
  {
    id: "extension-line", type: "line", source,
    filter: ["all", ["!", ["has", "ring"]], ["==", ["geometry-type"], "LineString"]],
    paint: { "line-color": color, "line-width": 1.6, "line-dasharray": [5, 2] },
  },
  {
    id: "extension-marks", type: "circle", source, minzoom: 8,
    filter: ["all", ["!", ["has", "ring"]], ["==", ["geometry-type"], "Point"]],
    paint: {
      "circle-radius": 2.5, "circle-color": color, "circle-stroke-width": 1.5, "circle-stroke-color": halo,
    },
  },
  {
    id: "extension-labels", type: "symbol", source, minzoom: 8,
    filter: ["all", ["!", ["has", "ring"]], ["==", ["geometry-type"], "Point"]],
    layout: {
      "text-field": ["get", "label"], "text-font": ["Noto Sans Bold"], "text-size": 11,
      "text-anchor": ["get", "anchor"], "text-radial-offset": 0.7, "symbol-sort-key": ["get", "priority"],
      "text-padding": 3,
    },
    paint: { "text-color": color, "text-halo-color": halo, "text-halo-width": 2 },
  },
];

export function GuideLayers({ guides }: { guides: AirportGuides }) {
  return (
    <Source id={source} type="geojson" data={guides.data}>
      {guideLayers.map((layer) => <Layer key={layer.id} {...layer} />)}
    </Source>
  );
}

export function ClearGuides({ guides }: { guides: AirportGuides }) {
  const { centerline, rings } = guides;
  const airport = centerline?.airport ?? rings?.airport;
  if (!airport) return null;
  const items = [
    centerline && `runway ${centerline.end} centerline`,
    rings && "distance rings",
  ].filter(Boolean);
  return (
    <button
      type="button"
      aria-label={`Clear ${airport} ${items.join(" and ")}`}
      onClick={guides.clear}
      className="absolute bottom-20 left-3 flex h-9 items-center gap-2 rounded border border-border-strong bg-surface/95 px-2.5 text-xs text-[#76e7dc] shadow hover:bg-surface-2 @min-[440px]:bottom-10 @min-[440px]:left-52"
    >
      {airport}{centerline && ` · RWY ${centerline.end}`}{rings && " · Rings"} <span aria-hidden="true">✕</span>
    </button>
  );
}
