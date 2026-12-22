"use client";

import { useSyncExternalStore } from "react";
import { Layer, Source, type LayerProps } from "react-map-gl/maplibre";
import { selectionLayer } from "./layers";
import type { TrafficFrames } from "./useTraffic";

const dots: LayerProps = {
  id: "aircraft-trails",
  type: "circle",
  beforeId: selectionLayer.id,
  paint: {
    "circle-radius": ["case", ["get", "selected"], 2.3, 1.6],
    "circle-color": ["case", ["get", "selected"], "#f0a202", "#dce6f0"],
    "circle-opacity": ["*", ["get", "freshness"], ["case", ["get", "selected"], 1, 0.75]],
    "circle-stroke-color": "#070a0e",
    "circle-stroke-width": 0.8,
    "circle-stroke-opacity": ["*", ["get", "freshness"], 0.8],
  },
};

export function TrailsLayer({ traffic }: { traffic: TrafficFrames }) {
  const data = useSyncExternalStore(traffic.subscribe, traffic.getTrails, traffic.getTrails);
  return data && (
    <Source id="aircraft-trails" type="geojson" data={data}>
      <Layer {...dots} />
    </Source>
  );
}
