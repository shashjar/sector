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

export function TrailsToggle({ traffic }: { traffic: TrafficFrames }) {
  const enabled = useSyncExternalStore(traffic.subscribe, traffic.trailsEnabled, traffic.trailsEnabled);
  return (
    <button
      type="button"
      aria-label="Aircraft trails"
      aria-pressed={enabled}
      title="Show reported aircraft positions from the last minute. Older dots fade."
      onClick={traffic.toggleTrails}
      className="pointer-events-auto ml-auto flex shrink-0 cursor-pointer items-center gap-1.5 rounded border border-border-strong bg-surface/95 px-2 py-1.5 text-xs text-text hover:bg-surface-2 aria-pressed:border-accent"
    >
      <svg viewBox="0 0 18 18" width="16" height="16" fill="currentColor" aria-hidden="true" className={enabled ? "text-accent-bright" : "text-text-dim"}>
        <circle cx="2" cy="14" r="1" opacity=".5" /><circle cx="6" cy="12" r="1.35" opacity=".75" />
        <circle cx="10" cy="9" r="1.7" /><path d="m11 3 6-2-2 6-1-3z" />
      </svg>
      <span className="hidden @min-[450px]:inline">Trails</span>
    </button>
  );
}
