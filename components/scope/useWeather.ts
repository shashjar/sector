"use client";

import distance from "@turf/distance";
import { useEffect, useState } from "react";
import type maplibregl from "maplibre-gl";
import type { MapRef } from "react-map-gl/maplibre";

import {
  favoredRunway,
  observationFreshness,
  type FlightCategory,
  type Observation,
  type RunwayEnd,
  type RunwayWind,
} from "@/lib/metar";
import { loadRunwayIndex } from "@/lib/runwayIndex";

import { AIRPORT_SOURCE } from "./layers";

const POLL_INTERVAL_MS = 120_000;
const MAX_STATIONS = 80;

export type WeatherStatus = "loading" | "ok" | "unreachable";

export interface WeatherState {
  status: WeatherStatus;
  now: number;
  byIcao: Map<string, Observation>;
  /** The reporting station nearest the centre of the view, if any. */
  focused: Observation | null;
  focusedName: string | null;
  focusedRunway: RunwayWind | null;
}

const INITIAL: WeatherState = {
  status: "loading",
  now: 0,
  byIcao: new Map(),
  focused: null,
  focusedName: null,
  focusedRunway: null,
};

interface Station {
  icao: string;
  ident: string;
  name: string;
  distanceNm: number;
}

function nearestStations(map: maplibregl.Map) {
  const centre = map.getCenter();
  const origin: [number, number] = [centre.lng, centre.lat];
  const seen = new Set<string>();
  const candidates: Station[] = [];
  for (const feature of map.querySourceFeatures(AIRPORT_SOURCE)) {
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
  return candidates.sort((a, b) => a.distanceNm - b.distanceNm).slice(0, MAX_STATIONS);
}

/** Keep the bar and MapLibre feature state on the same observation clock. */
export function watchWeather(map: maplibregl.Map, update: (weather: WeatherState) => void) {
  let stations: Station[] = [];
  let observations = new Map<string, Observation>();
  let colors = new Map<string, FlightCategory>();
  let runways = new Map<string, RunwayEnd[]>();
  let status: WeatherStatus = "loading";
  let inFlight: AbortController | undefined;

  function paint(next: Map<string, FlightCategory>) {
    if (!map.getSource(AIRPORT_SOURCE)) return;
    for (const id of colors.keys()) {
      if (!next.has(id)) map.removeFeatureState({ source: AIRPORT_SOURCE, id }, "category");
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
    let focused: Observation | null = null;
    let focusedName: string | null = null;
    let focusedRunway: RunwayWind | null = null;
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
      if (!focused) {
        focused = report;
        focusedName = station.name;
        if (current) {
          focusedRunway = favoredRunway(
            report.windDirDeg,
            report.windSpeedKt,
            runways.get(station.ident) ?? [],
          );
        }
      }
    }
    paint(next);
    update({ status, now, byIcao, focused, focusedName, focusedRunway });
  }

  async function poll(moved = false) {
    const previous = stations;
    stations = map.getSource(AIRPORT_SOURCE) ? nearestStations(map) : [];
    // A pan can change focus without changing the set of stations. Keep the
    // regular two-minute refresh and avoid a duplicate request in that case.
    if (moved && status === "ok" && stations.length === previous.length) {
      const ids = new Set(previous.map((station) => station.icao));
      if (stations.every((station) => ids.has(station.icao))) {
        publish();
        return;
      }
    }

    inFlight?.abort();
    if (stations.length === 0) {
      observations.clear();
      status = "ok";
      publish();
      return;
    }

    const controller = new AbortController();
    inFlight = controller;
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
    publish();
    if (status === "ok" && observations.size > 0 && runways.size === 0) {
      const index = await loadRunwayIndex();
      if (signal.aborted) return;
      runways = index;
      publish();
    }
  }

  // Retry once airport features have tiled, even if the initial view was empty.
  function onSourceData(event: maplibregl.MapSourceDataEvent) {
    if (event.isSourceLoaded && event.sourceId === AIRPORT_SOURCE && !stations.length) {
      void poll();
    }
  }

  const onMove = () => poll(true);
  void poll();
  const interval = setInterval(poll, POLL_INTERVAL_MS);
  const clock = setInterval(publish, 30_000);
  map.on("moveend", onMove);
  map.on("sourcedata", onSourceData);
  return () => {
    clearInterval(interval);
    clearInterval(clock);
    map.off("moveend", onMove);
    map.off("sourcedata", onSourceData);
    inFlight?.abort();
    // MapLibre drops its style (and all feature state) when the map unmounts.
    if (map.style) paint(new Map());
  };
}

export function useWeather(mapRef: React.RefObject<MapRef | null>, ready: boolean) {
  const [weather, setWeather] = useState(INITIAL);
  useEffect(() => {
    const map = mapRef.current?.getMap();
    if (ready && map) return watchWeather(map, setWeather);
  }, [mapRef, ready]);
  return weather;
}
