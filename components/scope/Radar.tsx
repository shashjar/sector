"use client";

import { useEffect, useState } from "react";
import type maplibregl from "maplibre-gl";
import { Layer, Source, useMap } from "react-map-gl/maplibre";

import { capabilitiesUrl, imageTime, radarFrame, radarRegion } from "@/lib/radar";

const REFRESH_MS = 5 * 60_000;
const MAX_AGE_MS = 20 * 60_000;

type Frame = ReturnType<typeof radarFrame>;
type Snapshot = {
  status: "Loading" | "Outside coverage" | "Unavailable" | "Stale" | "Ready";
  frame?: Frame;
  ageMin?: number;
};

export function watchRadar(map: maplibregl.Map, update: (value: Snapshot) => void) {
  let region: ReturnType<typeof radarRegion>;
  let frame: Frame | undefined;
  let request: AbortController | undefined;
  let loaded = false;
  let nextRefresh = 0;

  function clear(status: Snapshot["status"]) {
    frame = undefined;
    loaded = false;
    update({ status });
  }

  function publish() {
    if (!frame) return;
    const age = Date.now() - frame.time;
    if (age < 0 || age >= MAX_AGE_MS) return clear("Stale");
    update({ status: loaded ? "Ready" : "Loading", frame, ageMin: Math.floor(age / 60_000) });
  }

  async function refresh() {
    if (document.hidden) return;
    const current = radarRegion(map.getCenter());
    if (region !== current) {
      request?.abort();
      region = current;
      nextRefresh = 0;
      if (current) clear("Loading");
    }
    if (!current) return clear("Outside coverage");
    publish();
    if (Date.now() < nextRefresh) return;
    nextRefresh = Date.now() + REFRESH_MS;
    request?.abort();
    request = new AbortController();
    const { signal } = request;
    try {
      const response = await fetch(capabilitiesUrl(current), {
        signal: AbortSignal.any([signal, AbortSignal.timeout(12_000)]),
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      if (!response.ok) throw new Error("Radar metadata unavailable");
      const time = imageTime(await response.text());
      if (signal.aborted) return;
      if (frame?.time !== time) {
        frame = radarFrame(current, time);
        loaded = false;
      }
      publish();
    } catch {
      if (!signal.aborted) clear("Unavailable");
    } finally {
      if (!signal.aborted) request = undefined;
    }
  }

  function onVisibility() {
    if (!document.hidden) {
      void refresh();
    } else if (request) {
      request.abort();
      request = undefined;
      nextRefresh = 0;
    }
  }

  function onTile(event: maplibregl.MapSourceDataEvent) {
    if (!loaded && frame && event.sourceId === frame.id && event.tile && event.isSourceLoaded) {
      loaded = true;
      publish();
    }
  }

  function onError(event: maplibregl.ErrorEvent & { sourceId?: string }) {
    if (frame && event.sourceId === frame.id) clear("Unavailable");
  }

  void refresh();
  const clock = setInterval(refresh, 30_000);
  map.on("moveend", refresh);
  map.on("sourcedata", onTile);
  map.on("error", onError);
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    request?.abort();
    clearInterval(clock);
    map.off("moveend", refresh);
    map.off("sourcedata", onTile);
    map.off("error", onError);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}

export function useRadar() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const toggle = () => setSnapshot((current) => current ? null : { status: "Loading" });
  return { snapshot, setSnapshot, toggle };
}

type Props = { radar: ReturnType<typeof useRadar> };

export function RadarLayer({ radar: { snapshot, setSnapshot } }: Props) {
  // This child mounts when MapLibre is available, even if the toggle was
  // pressed while the browser was still downloading the map library.
  const { current } = useMap();
  const enabled = snapshot !== null;
  useEffect(() => {
    if (enabled && current) return watchRadar(current.getMap(), (next) => {
      setSnapshot((active) => active ? next : null);
    });
  }, [current, enabled, setSnapshot]);
  const frame = snapshot?.frame;
  if (!frame) return null;
  // A new source for each scan avoids cross-fading old tiles under a new time.
  return (
    <Source
      key={frame.id}
      id={frame.id}
      type="raster"
      tiles={[frame.tile]}
      bounds={frame.region.bounds}
      tileSize={512}
      maxzoom={8}
      attribution="NOAA / NWS MRMS"
    >
      <Layer
        id={frame.id}
        type="raster"
        beforeId="chart-tint"
        paint={{ "raster-opacity": 0.72, "raster-fade-duration": 0, "raster-resampling": "nearest" }}
      />
    </Source>
  );
}

export function RadarToggle({ radar: { snapshot, toggle } }: Props) {
  const frame = snapshot?.frame;
  const time = frame && new Date(frame.time).toISOString().slice(11, 16) + "Z";
  return (
    <button
      type="button"
      aria-label="Weather radar"
      aria-pressed={!!snapshot}
      title="NOAA/NWS radar reflectivity at map center. Delayed, with possible coverage gaps. For study only."
      onClick={toggle}
      className="pointer-events-auto flex shrink-0 max-w-[55%] cursor-pointer items-center gap-1.5 rounded border border-border-strong bg-surface/95 px-2 py-1.5 text-xs text-text hover:bg-surface-2 aria-pressed:border-accent"
    >
      <svg viewBox="0 0 18 18" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.25" aria-hidden="true" className={snapshot ? "text-accent-bright" : "text-text-dim"}>
        <circle cx="9" cy="9" r="7.5" /><circle cx="9" cy="9" r="4" />
        <path d="M9 9l5-5a7 7 0 0 1 2 5Z" fill="currentColor" />
      </svg>
      <span className={snapshot ? "hidden @min-[450px]:inline" : undefined}>Radar</span>
      {snapshot && (
        <span role="status" className="tnum text-[0.7rem] text-accent-bright @min-[450px]:text-xs">
          {frame && snapshot.status === "Ready"
            ? <>{frame.region.label} {time}<span className="hidden @min-[390px]:inline"> · {snapshot.ageMin}m ago</span></>
            : snapshot.status}
        </span>
      )}
    </button>
  );
}
