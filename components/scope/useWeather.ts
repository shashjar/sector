"use client";

import distance from "@turf/distance";
import { useEffect, useMemo, useRef, useState } from "react";
import type maplibregl from "maplibre-gl";
import type { MapRef } from "react-map-gl/maplibre";

import type { AirportIndex } from "@/lib/airportIndex";
import type { LonLat } from "@/lib/airspace";
import {
  observationFreshness,
  runwayWinds,
  type FlightCategory,
  type Observation,
  type RunwayEnd,
  type RunwayWinds,
} from "@/lib/metar";
import { loadRunwayIndex } from "@/lib/runwayIndex";
import { retryAfterMs } from "@/lib/trafficRetry";

import { AIRPORT_SOURCE } from "./layers";
import type { MapStatus } from "./MapFallback";

const POLL_INTERVAL_MS = 120_000;
const MAX_STATIONS = 80;
// Reserve the other 40 slots in the weather endpoint for the selected area.
const MAX_NEARBY = 40;
export const WEATHER_RADIUS_NM = 30;

export type WeatherStatus = "no-directory" | "loading" | "ok" | "unreachable" | "rate-limited";

export interface WeatherState {
  status: WeatherStatus;
  now: number;
  byIcao: Map<string, Observation>;
  /** The reporting station nearest the selection, otherwise the map centre. */
  focused: Observation | null;
  history: Observation[];
  focusedName: string | null;
  focusedRunways: RunwayWinds | null;
  targetIdent: string | null;
  /** Null when there is no selection or the report is from the field itself. */
  distanceNm: number | null;
}

const INITIAL: WeatherState = {
  status: "loading",
  now: 0,
  byIcao: new Map(),
  focused: null,
  history: [],
  focusedName: null,
  focusedRunways: null,
  targetIdent: null,
  distanceNm: null,
};

interface Station {
  icao: string;
  ident: string;
  name: string;
  distanceNm: number;
}

function nearestStations(origin: LonLat, features: GeoJSON.Feature[]) {
  const seen = new Set<string>();
  const candidates: Station[] = [];
  for (const feature of features) {
    const icao = feature.properties?.icao;
    const ident = feature.properties?.ident;
    if (typeof icao !== "string" || icao === "" || seen.has(icao)) continue;
    if (typeof ident !== "string" || ident === "") continue;
    if (feature.geometry.type !== "Point") continue;
    seen.add(icao);
    candidates.push({
      icao,
      ident,
      name: typeof feature.properties?.name === "string" ? feature.properties.name : icao,
      distanceNm: distance(origin, feature.geometry.coordinates as [number, number], {
        units: "nauticalmiles",
      }),
    });
  }
  return candidates.sort((a, b) => a.distanceNm - b.distanceNm);
}

interface WeatherTarget {
  ident: string;
  nearby: Station[];
}

/** Use the airport index, since even a nearby station can be outside the map tiles. */
export function weatherTarget(airports: AirportIndex | null, ident: string | null): WeatherTarget | null {
  if (!airports || !ident) return null;
  const airport = airports.byIdent.get(ident);
  if (!airport) return null;
  const nearby = nearestStations(airport.position, airports.collection.features)
    .filter((station) => station.distanceNm <= WEATHER_RADIUS_NM)
    .slice(0, MAX_NEARBY);
  return { ident, nearby };
}

// A ready map can have no tiled features yet. The local directory is already
// complete. Read its visible stations without waiting for the renderer or
// mistaking padded, off-screen tiles for the current view.
function viewportStations(map: maplibregl.Map, airports: AirportIndex) {
  const { lng, lat } = map.getCenter();
  const bounds = map.getBounds();
  const west = bounds.getWest(), east = bounds.getEast();
  const south = bounds.getSouth(), north = bounds.getNorth();
  const span = east < west ? east + 360 - west : east - west;
  const visible = airports.collection.features.filter(({ geometry }) => {
    const [x, y] = geometry.coordinates;
    // MapLibre can return a view in a neighboring copy of the world.
    const offset = ((x - west) % 360 + 360) % 360;
    return y >= south && y <= north && offset <= span;
  });
  return nearestStations([lng, lat], visible).slice(0, MAX_STATIONS);
}

/** A failed map leaves station lookup and polling available through the airport index. */
export function watchWeather(
  map: maplibregl.Map | null,
  update: (weather: WeatherState) => void,
  airports: AirportIndex,
) {
  let phase: "starting" | "active" | "stopped" = "starting";
  let target: WeatherTarget | null = null;
  let viewport: Station[] = [];
  let stations: Station[] = [];
  let observations = new Map<string, Observation>();
  let history: Record<string, Observation[]> = {};
  let colorSource: maplibregl.Source | undefined;
  let colors = new Map<string, FlightCategory>();
  let runways = new Map<string, RunwayEnd[]>();
  let status: WeatherStatus = "loading";
  let inFlight: AbortController | undefined;
  let cooldownUntil = 0;
  let lastRequested = -Infinity;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function schedule(delay: number) {
    clearTimeout(timer);
    if (!document.hidden) timer = setTimeout(poll, Math.min(delay, 2_147_483_647));
  }

  function paint(next: Map<string, FlightCategory>) {
    if (!map) return;
    const source = map.getSource(AIRPORT_SOURCE);
    if (!source) return;
    if (source !== colorSource) {
      colorSource = source;
      colors.clear();
    }
    for (const id of colors.keys()) {
      // MapLibre 5.24 can throw when coalescing a property deletion for a
      // newly replaced feature. The airport color expression coalesces null.
      if (!next.has(id)) map.setFeatureState({ source: AIRPORT_SOURCE, id }, { category: null });
    }
    for (const [id, category] of next) {
      if (colors.get(id) !== category) {
        map.setFeatureState({ source: AIRPORT_SOURCE, id }, { category });
      }
    }
    colors = next;
  }

  function publish() {
    const now = Date.now();
    const byIcao = new Map<string, Observation>();
    const next = new Map<string, FlightCategory>();
    for (const station of stations) {
      const report = observations.get(station.icao);
      if (!report) continue;
      const freshness = observationFreshness(report.observedAt, now);
      if (freshness === "expired") continue;
      byIcao.set(station.icao, report);
      const current = status === "ok" && freshness === "current";
      if (current && report.category !== "UNKNOWN") {
        next.set(station.ident, report.category);
      }
    }
    paint(next);
    const station = (target?.nearby ?? viewport).find((candidate) => byIcao.has(candidate.icao));
    const focused = station ? byIcao.get(station.icao) ?? null : null;
    const offField = target && station && target.ident !== station.ident;
    // Wind and runway geometry must refer to the same field. Off-field
    // observations are context only, even when the stations are very close.
    const focusedRunways = !offField && station && focused && status === "ok"
      && observationFreshness(focused.observedAt, now) === "current"
      ? runwayWinds(focused, runways.get(station.ident) ?? [])
      : null;
    update({
      status: !focused && inFlight ? "loading" : status,
      now, byIcao, focused, focusedRunways,
      history: focused ? (history[focused.icao] ?? []).filter((report) =>
        report.icao === focused.icao && observationFreshness(report.observedAt, now) !== "expired",
      ) : [],
      focusedName: station?.name ?? null,
      targetIdent: target?.ident ?? null,
      distanceNm: offField ? station.distanceNm : null,
    });
  }

  async function poll(reason: "timer" | "move" | "resume" = "timer") {
    if (phase !== "active" || document.hidden) return;
    const previous = stations;
    viewport = map ? viewportStations(map, airports) : [];
    const visible = new Set(viewport.map((station) => station.icao));
    stations = viewport.concat(target?.nearby.filter((station) => !visible.has(station.icao)) ?? []);
    const now = Date.now();
    if (now < cooldownUntil) {
      schedule(cooldownUntil - now);
      publish();
      return;
    }
    // A pan can change focus without changing stations, and a brief tab switch
    // should not cause two identical requests back to back.
    const reuse = reason === "move" || (reason === "resume" && now - lastRequested < 30_000);
    if (reason !== "timer" && (inFlight || (reuse && status === "ok")) && stations.length === previous.length) {
      const ids = new Set(previous.map((station) => station.icao));
      if (stations.every((station) => ids.has(station.icao))) {
        if (reason === "resume") schedule(Math.max(0, lastRequested + POLL_INTERVAL_MS - now));
        publish();
        return;
      }
    }

    inFlight?.abort();
    schedule(POLL_INTERVAL_MS);
    if (stations.length === 0) {
      inFlight = undefined;
      observations.clear();
      history = {};
      status = "ok";
      publish();
      return;
    }

    const controller = new AbortController();
    lastRequested = now;
    inFlight = controller;
    if (reason !== "timer") publish();
    const { signal } = controller;
    try {
      const response = await fetch(
        `/api/wx?ids=${stations.map((station) => station.icao).join(",")}`,
        { signal, cache: "no-store" },
      );
      if (signal.aborted) return;
      if (response.status === 429) {
        const delay = retryAfterMs(response.headers.get("retry-after"), POLL_INTERVAL_MS);
        cooldownUntil = Date.now() + delay;
        schedule(delay);
        status = "rate-limited";
        inFlight = undefined;
        publish();
        return;
      }
      if (!response.ok) throw new Error(`weather: HTTP ${response.status}`);
      const payload = (await response.json()) as {
        observations: Observation[];
        history?: Record<string, Observation[]>;
      };
      if (signal.aborted) return;
      observations = new Map(payload.observations.map((o) => [o.icao, o]));
      history = payload.history ?? {};
      status = "ok";
    } catch {
      if (signal.aborted) return;
      // Keep previous readings for context, clearly marked as a failed refresh.
      status = "unreachable";
    }
    if (status === "ok" && observations.size > 0 && runways.size === 0) {
      publish();
      const index = await loadRunwayIndex();
      if (signal.aborted) return;
      runways = index;
    }
    inFlight = undefined;
    publish();
  }

  // The report can arrive before its map source. Repaint from the latest
  // snapshot on source creation or replacement without another provider call.
  function onSourceData(event: maplibregl.MapSourceDataEvent) {
    if (phase === "active" && event.isSourceLoaded && event.sourceId === AIRPORT_SOURCE
      && map?.getSource(AIRPORT_SOURCE) !== colorSource) {
      publish();
    }
  }

  function onVisibility() {
    if (document.hidden) clearTimeout(timer);
    else void poll("resume");
  }
  const onMove = () => poll("move");
  // Let the target effect run in the same setup before requesting stations.
  // A discarded Strict Mode setup makes no station request.
  const firstPoll = Promise.resolve().then(() => {
    if (phase === "stopped") return;
    phase = "active";
    return poll("move");
  });
  const clock = setInterval(() => { if (!document.hidden) publish(); }, 30_000);
  document.addEventListener("visibilitychange", onVisibility);
  map?.on("moveend", onMove);
  map?.on("sourcedata", onSourceData);
  map?.on("remove", stop);
  function stop() {
    if (phase === "stopped") return;
    phase = "stopped";
    document.removeEventListener("visibilitychange", onVisibility);
    clearTimeout(timer);
    clearInterval(clock);
    map?.off("moveend", onMove);
    map?.off("sourcedata", onSourceData);
    map?.off("remove", stop);
    inFlight?.abort();
    // MapLibre drops its style (and all feature state) when the map unmounts.
    if (map?.style && colors.size) paint(new Map());
  }
  function setTarget(next: WeatherTarget | null) {
    if (phase === "stopped" || next === target) return;
    target = next;
    return phase === "starting" ? firstPoll : poll("move");
  }
  return { stop, setTarget };
}

export function useWeather(
  mapRef: React.RefObject<MapRef | null>,
  mapStatus: MapStatus,
  airports: AirportIndex | null,
  targetIdent: string | null,
  directoryFailed: boolean,
) {
  const [weather, setWeather] = useState(INITIAL);
  const target = useMemo(() => weatherTarget(airports, targetIdent), [airports, targetIdent]);
  const watcher = useRef<ReturnType<typeof watchWeather> | null>(null);
  useEffect(() => {
    if (mapStatus === "loading" || !airports) return;
    const map = mapStatus === "ready" ? mapRef.current?.getMap() : null;
    if (map === undefined) return;
    watcher.current = watchWeather(map, setWeather, airports);
    return () => {
      watcher.current?.stop();
      watcher.current = null;
    };
  }, [mapRef, mapStatus, airports]);
  useEffect(() => {
    void watcher.current?.setTarget(target);
  }, [target, mapStatus]);
  if (directoryFailed) return { ...INITIAL, status: "no-directory" as const };
  // A click can change the target one render before the effect runs.
  return weather.targetIdent === (target?.ident ?? null) ? weather : INITIAL;
}
