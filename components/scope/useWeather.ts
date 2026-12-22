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

import { AIRPORT_SOURCE } from "./layers";

const POLL_INTERVAL_MS = 120_000;
const MAX_STATIONS = 80;
// Reserve the other 40 slots in the weather endpoint for the selected area.
const MAX_NEARBY = 40;
export const WEATHER_RADIUS_NM = 30;

export type WeatherStatus = "loading" | "ok" | "unreachable";

export interface WeatherState {
  status: WeatherStatus;
  now: number;
  byIcao: Map<string, Observation>;
  /** The reporting station nearest the selection, otherwise the map centre. */
  focused: Observation | null;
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

/** Keep the bar and MapLibre feature state on the same observation clock. */
export function watchWeather(map: maplibregl.Map, update: (weather: WeatherState) => void) {
  let target: WeatherTarget | null = null;
  let viewport: Station[] = [];
  let stations: Station[] = [];
  let observations = new Map<string, Observation>();
  let colorSource: maplibregl.Source | undefined;
  let colors = new Map<string, FlightCategory>();
  let runways = new Map<string, RunwayEnd[]>();
  let status: WeatherStatus = "loading";
  let inFlight: AbortController | undefined;

  function paint(next: Map<string, FlightCategory>) {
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
      focusedName: station?.name ?? null,
      targetIdent: target?.ident ?? null,
      distanceNm: offField ? station.distanceNm : null,
    });
  }

  async function poll(moved = false) {
    const previous = stations;
    const { lng, lat } = map.getCenter();
    viewport = map.getSource(AIRPORT_SOURCE)
      ? nearestStations([lng, lat], map.querySourceFeatures(AIRPORT_SOURCE)).slice(0, MAX_STATIONS)
      : [];
    const visible = new Set(viewport.map((station) => station.icao));
    stations = viewport.concat(target?.nearby.filter((station) => !visible.has(station.icao)) ?? []);
    // A pan can change focus without changing the set of stations. Keep the
    // regular two-minute refresh and avoid a duplicate request in that case.
    if (moved && (status === "ok" || inFlight) && stations.length === previous.length) {
      const ids = new Set(previous.map((station) => station.icao));
      if (stations.every((station) => ids.has(station.icao))) {
        publish();
        return;
      }
    }

    inFlight?.abort();
    if (stations.length === 0) {
      inFlight = undefined;
      observations.clear();
      status = "ok";
      publish();
      return;
    }

    const controller = new AbortController();
    inFlight = controller;
    if (moved) publish();
    const { signal } = controller;
    try {
      const response = await fetch(
        `/api/wx?ids=${stations.map((station) => station.icao).join(",")}`,
        { signal, cache: "no-store" },
      );
      if (!response.ok) throw new Error(`weather: HTTP ${response.status}`);
      const payload = (await response.json()) as { observations: Observation[] };
      if (signal.aborted) return;
      observations = new Map(payload.observations.map((o) => [o.icao, o]));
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

  // Retry once airport features have tiled, even if the initial view was empty.
  function onSourceData(event: maplibregl.MapSourceDataEvent) {
    if (event.isSourceLoaded && event.sourceId === AIRPORT_SOURCE && !viewport.length) {
      void poll(true);
    }
  }

  const onMove = () => poll(true);
  void poll();
  const interval = setInterval(poll, POLL_INTERVAL_MS);
  const clock = setInterval(publish, 30_000);
  map.on("moveend", onMove);
  map.on("sourcedata", onSourceData);
  function stop() {
    clearInterval(interval);
    clearInterval(clock);
    map.off("moveend", onMove);
    map.off("sourcedata", onSourceData);
    inFlight?.abort();
    // MapLibre drops its style (and all feature state) when the map unmounts.
    if (map.style) paint(new Map());
  }
  function setTarget(next: WeatherTarget | null) {
    if (next === target) return;
    target = next;
    return poll(true);
  }
  return { stop, setTarget };
}

export function useWeather(
  mapRef: React.RefObject<MapRef | null>,
  ready: boolean,
  airports: AirportIndex | null,
  targetIdent: string | null,
) {
  const [weather, setWeather] = useState(INITIAL);
  const target = useMemo(() => weatherTarget(airports, targetIdent), [airports, targetIdent]);
  const watcher = useRef<ReturnType<typeof watchWeather> | null>(null);
  useEffect(() => {
    const map = mapRef.current?.getMap();
    if (!ready || !map) return;
    watcher.current = watchWeather(map, setWeather);
    return () => {
      watcher.current?.stop();
      watcher.current = null;
    };
  }, [mapRef, ready]);
  useEffect(() => {
    void watcher.current?.setTarget(target);
  }, [target, ready]);
  // A click can change the target one render before the effect runs.
  return weather.targetIdent === (target?.ident ?? null) ? weather : INITIAL;
}
