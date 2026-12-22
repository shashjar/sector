import { useMemo } from "react";
import { Layer, Source } from "react-map-gl/maplibre";
import type { LayerSpecification } from "maplibre-gl";

import { extensionGeometry, type GuideFeatures } from "@/lib/mapGuides";
import type { AirportGuides } from "./useAirportGuides";

const color = "#76e7dc";
const halo = "#07151c";
const source = "airport-guides";
const empty: GuideFeatures = { type: "FeatureCollection", features: [] };

export const guideLayers: LayerSpecification[] = [
  {
    id: "extension-halo", type: "line", source,
    filter: ["==", ["geometry-type"], "LineString"],
    paint: { "line-color": halo, "line-width": 3.5, "line-opacity": 0.7 },
  },
  {
    id: "extension-line", type: "line", source,
    filter: ["==", ["geometry-type"], "LineString"],
    paint: { "line-color": color, "line-width": 1.6, "line-dasharray": [5, 2] },
  },
  {
    id: "extension-marks", type: "circle", source, minzoom: 8,
    filter: ["==", ["geometry-type"], "Point"],
    paint: {
      "circle-radius": 2.5, "circle-color": color, "circle-stroke-width": 1.5, "circle-stroke-color": halo,
    },
  },
  {
    id: "extension-labels", type: "symbol", source, minzoom: 8,
    filter: ["==", ["geometry-type"], "Point"],
    layout: {
      "text-field": ["get", "label"], "text-font": ["Noto Sans Bold"], "text-size": 11,
      "text-variable-anchor": ["right", "left", "top", "bottom"], "text-radial-offset": 0.7,
      "text-padding": 3,
    },
    paint: { "text-color": color, "text-halo-color": halo, "text-halo-width": 2 },
  },
];

export function GuideLayers({ guides }: { guides: AirportGuides }) {
  const { centerline } = guides;
  const data = useMemo(() => centerline ? extensionGeometry(centerline) : empty, [centerline]);
  return (
    <Source id={source} type="geojson" data={data}>
      {guideLayers.map((layer) => <Layer key={layer.id} {...layer} />)}
    </Source>
  );
}

export function ClearGuides({ guides }: { guides: AirportGuides }) {
  const { centerline } = guides;
  if (!centerline) return null;
  return (
    <button
      type="button"
      aria-label={`Clear ${centerline.airport} runway ${centerline.end} centerline`}
      onClick={guides.clear}
      className="absolute bottom-20 left-3 flex h-9 items-center gap-2 rounded border border-border-strong bg-surface/95 px-2.5 text-xs text-[#76e7dc] shadow hover:bg-surface-2 @min-[440px]:bottom-10 @min-[440px]:left-52"
    >
      {centerline.airport} · RWY {centerline.end} <span aria-hidden="true">✕</span>
    </button>
  );
}
