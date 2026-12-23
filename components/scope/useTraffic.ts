"use client";

import distance from "@turf/distance";
import type maplibregl from "maplibre-gl";
import { useCallback, useEffect, useRef, useState } from "react";
import type { MapRef } from "react-map-gl/maplibre";

import { MAX_QUERY_RADIUS_NM, type Aircraft, type TrafficPicture } from "@/lib/adsb";
import type { LonLat } from "@/lib/airspace";
import { CALLSIGN_RADIUS_NM } from "@/lib/candidates";
import { clockOffset } from "@/lib/trafficClock";
import { retryAfterMs } from "@/lib/trafficRetry";
import { matchesTrafficFilters, type TrafficFilters } from "@/lib/trafficFilters";
import {
  deadReckon,
  livePositionAge,
  TARGET_FADE_AFTER_SEC,
  TARGET_STALE_AFTER_SEC,
} from "@/lib/aviation";
import { createTrails } from "./trails";

/** How often to ask the feed for a new picture. */
const POLL_INTERVAL_MS = 5000;

/**
 * How often dead-reckoned positions are recomputed.
 *
 * Not every frame. An aircraft at 200 knots covers about 1.7 screen pixels per
 * second at the default zoom, so five updates a second is already smoother than
 * the eye can resolve, and it keeps the source from being rewritten sixty times
 * a second for no visible gain.
 */
const INTERPOLATE_INTERVAL_MS = 200;

export type TrafficStatus =
  | "loading"
  | "ok"
  | "empty"
  | "too-wide"
  | "rate-limited"
  | "unconfigured"
  | "access-denied"
  | "unreachable";

const EMPTY: GeoJSON.FeatureCollection<GeoJSON.Point> = {
  type: "FeatureCollection",
  features: [],
};

/**
 * Format a data block the way a controller's scope does: identity on the first
 * line, then altitude in hundreds of feet, vertical trend, and groundspeed.
 *
 * "130 ↑ 310" is thirteen thousand feet, climbing, three hundred and ten knots.
 */
interface DataBlock {
  /** Callsign line, then altitude — everything before the arrow. */
  primary: string;
  /** The climb/descent arrow alone, so the layer can size it separately. */
  trend: string;
  /** Groundspeed, with the space that separates it from the arrow. */
  secondary: string;
}

function dataBlock(aircraft: Aircraft): DataBlock {
  if (aircraft.onGround) {
    return { primary: `${aircraft.callsign}\nGND`, trend: "", secondary: "" };
  }

  const altitude =
    aircraft.altitudeFt !== null
      ? String(Math.round(aircraft.altitudeFt / 100)).padStart(3, "0")
      : "";
  const rate = aircraft.verticalRateFpm ?? 0;
  // Below 100 fpm an aircraft is level for display purposes
  const trend = rate > 100 ? "↑" : rate < -100 ? "↓" : "";
  const speed =
    aircraft.groundSpeedKt !== null ? String(Math.round(aircraft.groundSpeedKt)) : "";

  if (altitude === "" && trend === "" && speed === "") {
    return { primary: aircraft.callsign, trend: "", secondary: "" };
  }

  return {
    primary: `${aircraft.callsign}\n${altitude}${altitude && trend ? " " : ""}`,
    trend,
    secondary: `${speed && (trend || altitude) ? " " : ""}${speed}`,
  };
}

export type AircraftSelection = Pick<Aircraft, "id" | "callsign">;

export interface Contact {
  aircraft: Aircraft;
  position: LonLat;
  ageSec: number;
}

function project(aircraft: Aircraft, fetchedAt: number, now: number): Contact | null {
  const ageSec = livePositionAge(aircraft, fetchedAt, now);
  if (ageSec === null) return null;
  const position = deadReckon(
    [aircraft.lon, aircraft.lat],
    aircraft.trackDeg,
    aircraft.groundSpeedKt,
    // The report was already this old. Time since the fetch alone draws it behind.
    ageSec,
  );
  return { aircraft, position, ageSec };
}

/** A transcript may point outside the viewport, even when map traffic is zoomed out. */
export function findContact(
  id: string,
  view: TrafficPicture | null,
  field: TrafficPicture | null,
  now: number,
): Contact | null {
  const pictures = field && (!view || field.fetchedAt > view.fetchedAt)
    ? [field, view] : [view, field];
  for (const picture of pictures) {
    const aircraft = picture?.aircraft.find((target) => target.id === id);
    if (picture && aircraft) return project(aircraft, picture.fetchedAt, now);
  }
  return null;
}

function targetFeature(
  { aircraft, position, ageSec }: Contact,
  selected: boolean,
): GeoJSON.Feature<GeoJSON.Point> {
  return {
    type: "Feature",
    id: aircraft.id,
    geometry: { type: "Point", coordinates: position },
    properties: {
      id: aircraft.id,
      callsign: aircraft.callsign,
      ...dataBlock(aircraft),
      track: aircraft.trackDeg ?? 0,
      hasTrack: aircraft.trackDeg !== null,
      onGround: aircraft.onGround,
      selected,
      freshness: ageSec <= TARGET_FADE_AFTER_SEC
        ? 1
        : (TARGET_STALE_AFTER_SEC - ageSec) / (TARGET_STALE_AFTER_SEC - TARGET_FADE_AFTER_SEC),
    },
  };
}

export function trafficFeatures(
  picture: TrafficPicture | null,
  now: number,
  selected: Contact | null = null,
): GeoJSON.FeatureCollection<GeoJSON.Point> {
  const { aircraft: targets, fetchedAt } = picture ?? { aircraft: [], fetchedAt: now };
  const features = [];
  for (const aircraft of targets) {
    if (aircraft.id === selected?.aircraft.id) continue;
    const contact = project(aircraft, fetchedAt, now);
    if (contact) features.push(targetFeature(contact, false));
  }
  // Include just the selected field contact while the viewport catches up.
  if (selected) features.push(targetFeature(selected, true));
  return { type: "FeatureCollection", features };
}

interface Circle {
  center: LonLat;
  radius: number;
}

function viewport(map: maplibregl.Map): Circle | null {
  const { lng, lat } = map.getCenter();
  const center: LonLat = [lng, lat];
  const bounds = map.getBounds();
  const corner = [bounds.getEast(), bounds.getNorth()];
  const radius = Math.ceil(distance(center, corner, { units: "nauticalmiles" }));
  return radius > MAX_QUERY_RADIUS_NM ? null : { center, radius: Math.max(1, radius) };
}

function coversField(query: Circle, field: LonLat) {
  const separation = distance(query.center, field, { units: "nauticalmiles" });
  return separation + CALLSIGN_RADIUS_NM <= query.radius;
}

/** Enlarge overlapping views just enough to include the whole matching circle. */
function planQuery(view: Circle | null, field: LonLat | null, fieldTurn: boolean) {
  if (!field) return view && { query: view, forMap: true };
  if (view) {
    const separation = distance(view.center, field, { units: "nauticalmiles" });
    const radius = Math.max(view.radius, Math.ceil(separation + CALLSIGN_RADIUS_NM));
    if (separation <= view.radius + CALLSIGN_RADIUS_NM && radius <= MAX_QUERY_RADIUS_NM) {
      return { query: { center: view.center, radius }, forMap: true };
    }
    if (!fieldTurn) return { query: view, forMap: true };
  }
  return { query: { center: field, radius: CALLSIGN_RADIUS_NM }, forMap: false };
}

interface MapTraffic {
  status: TrafficStatus;
  picture: TrafficPicture | null;
}

/** A single poll budget and cooldown serve both the map and the radio. */
export function watchTraffic(
  map: maplibregl.Map,
  update: (state: MapTraffic) => void,
  updateField?: (picture: TrafficPicture | null) => void,
) {
  let field: LonLat | null = null;
  let matching: TrafficPicture | null = null;
  let lastView: { query: Circle; picture: TrafficPicture } | null = null;
  let displayed: TrafficPicture | null = null;
  let tooWide = false;
  let fieldTurn = true;
  let inFlight: AbortController | null = null;
  let nextPollAt = 0;
  let backoffMs = 30_000;
  let clockAheadMs = 0;
  let clockOrigin = Date.now() - performance.now();

  // A wall-clock correction invalidates every timestamp converted using the
  // old clock. Clear both consumers together, even during a provider outage.
  function checkClock() {
    const origin = Date.now() - performance.now();
    if (Math.abs(origin - clockOrigin) <= 1000) return;
    clockOrigin = origin;
    clockAheadMs = 0;
    lastView = null;
    matching = null;
    updateField?.(null);
    if (displayed) {
      displayed = null;
      update({ status: "loading", picture: null });
    }
  }

  async function poll() {
    if (document.hidden) return;
    checkClock();
    const view = viewport(map);
    const wasTooWide = tooWide;
    tooWide = view === null;
    if (tooWide !== wasTooWide) {
      displayed = null;
      update({ status: tooWide ? "too-wide" : "loading", picture: null });
    }

    // A pan or retune cannot undo an upstream request already sent.
    if (inFlight || performance.now() < nextPollAt) return;
    const plan = planQuery(view, field, fieldTurn);
    if (!plan) return;
    const { query, forMap } = plan;
    const [lon, lat] = query.center;
    // Alternate disjoint areas even on errors so neither starves the other.
    fieldTurn = !field || !coversField(query, field);
    const sentAt = Date.now();
    const sentOrigin = clockOrigin;
    // Interval and Retry-After are elapsed durations, independent of wall time.
    nextPollAt = performance.now() + POLL_INTERVAL_MS;
    const controller = new AbortController();
    inFlight = controller;

    try {
      const response = await fetch(
        `/api/traffic?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&radius=${query.radius}`,
        { signal: controller.signal },
      );
      const receivedAt = Date.now();
      if (controller.signal.aborted) return;
      if (response.status === 429) {
        const delay = retryAfterMs(response.headers.get("retry-after"), backoffMs);
        nextPollAt = Math.max(nextPollAt, performance.now() + delay);
        backoffMs = Math.min(backoffMs * 2, 5 * 60_000);
        if (!tooWide) update({ status: "rate-limited", picture: displayed });
        return;
      }
      if (response.status === 502 || response.status === 503) {
        const details = await response.json().catch(() => null);
        if (controller.signal.aborted) return;
        if (details?.code === "unconfigured" || details?.code === "access_denied") {
          // Neither setup problem will improve with rapid retries.
          nextPollAt = performance.now() + 60_000;
          const status = details.code === "unconfigured" ? "unconfigured" : "access-denied";
          if (!tooWide) update({ status, picture: displayed });
          return;
        }
      }
      if (!response.ok) throw new Error(`traffic: HTTP ${response.status}`);
      const picture = (await response.json()) as TrafficPicture;
      if (controller.signal.aborted) return;
      checkClock();
      if (clockOrigin !== sentOrigin) return;
      if (!Array.isArray(picture.aircraft) || !Number.isFinite(picture.fetchedAt)) {
        throw new Error("Invalid traffic picture");
      }
      backoffMs = 30_000;
      // Everything downstream compares this with the device clock, including
      // callsign matching. Convert it once, here.
      clockAheadMs = clockOffset(clockAheadMs, {
        sentAt, receivedAt, fetchedAt: picture.fetchedAt, headers: response.headers,
      });
      picture.fetchedAt += clockAheadMs;

      // Check the current field again after the await. Only complete coverage
      // can replace a good picture, including a successful empty response.
      if (field && coversField(query, field)) {
        matching = picture;
        updateField?.(matching);
      }
      if (!forMap || !view) return;
      lastView = { query, picture };
      if (tooWide) return;
      displayed = picture;
      if (query.radius > view.radius) {
        const aircraft = picture.aircraft.filter(({ lon, lat }) =>
          distance(view.center, [lon, lat], { units: "nauticalmiles" }) <= view.radius,
        );
        displayed = { ...picture, aircraft };
      }
      update({ status: displayed.aircraft.length ? "ok" : "empty", picture: displayed });
    } catch {
      if (!controller.signal.aborted && forMap && !tooWide) {
        update({ status: "unreachable", picture: displayed });
      }
    } finally {
      inFlight = null;
    }
  }

  void poll();
  const interval = setInterval(poll, POLL_INTERVAL_MS);
  map.on("moveend", poll);
  document.addEventListener("visibilitychange", poll);
  return {
    setField(position: LonLat | null) {
      field = position;
      matching = field && lastView && coversField(lastView.query, field) ? lastView.picture : null;
      updateField?.(matching);
      fieldTurn = !matching;
      void poll();
    },
    checkClock,
    pictureFor(position: LonLat) {
      checkClock();
      if (!field || position[0] !== field[0] || position[1] !== field[1]) return null;
      return matching;
    },
    stop() {
      clearInterval(interval);
      map.off("moveend", poll);
      document.removeEventListener("visibilitychange", poll);
      inFlight?.abort();
    },
  };
}

/** One display clock per map. Matching reads the original reports. */
export function createTrafficFrames() {
  let view: MapTraffic = { status: "loading", picture: null };
  let filters: TrafficFilters | null = null;
  let visible: TrafficPicture | null = null;
  let filteredIds: Set<string> | null = null;
  let field: TrafficPicture | null = null;
  let selectedId: string | null = null;
  let selected: Contact | null = null;
  let features = EMPTY;
  let history: ReturnType<typeof createTrails> | null = null;
  let trails: GeoJSON.FeatureCollection<GeoJSON.Point> | null = null;
  let badge = { status: view.status, count: 0 };
  const listeners = new Set<() => void>();

  // Keep the complete picture for matching, transcript selection and follow.
  // Filtering the reports only on a change also keeps distance calculations
  // out of the animation loop.
  function applyFilters(active: TrafficFilters | null) {
    visible = view.picture;
    filteredIds = null;
    if (active && view.picture) {
      const aircraft = view.picture.aircraft.filter(target => matchesTrafficFilters(target, active));
      visible = { ...view.picture, aircraft };
      filteredIds = new Set(aircraft.map(target => target.id));
    }
  }

  function locate(id: string) {
    return findContact(id, view.picture, field, Date.now())?.position;
  }

  function render() {
    const now = Date.now();
    selected = selectedId ? findContact(selectedId, view.picture, field, now) : null;
    trails = history?.frame(now, selectedId, filteredIds) ?? null;
    features = view.status === "too-wide" || (!visible?.aircraft.length && !selected)
      ? EMPTY
      : trafficFeatures(visible, now, selected);
    const count = features.features.length;
    const status = view.status === "empty" && count ? "ok" : view.status;
    if (count !== badge.count || status !== badge.status) badge = { count, status };
    for (const notify of listeners) notify();
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getBadge: () => badge,
    getFeatures: () => features,
    getFilters: () => filters,
    setFilters(next: TrafficFilters | null) {
      filters = next;
      applyFilters(next);
      render();
    },
    getTrails: () => trails,
    trailsEnabled: () => !!history,
    toggleTrails() {
      history = history ? null : createTrails();
      history?.observe(view.picture, Date.now());
      render();
    },
    getSelection: () => selected,
    locate,
    setView(next: MapTraffic) {
      const changed = next.picture !== view.picture;
      view = next;
      if (changed) {
        history?.observe(next.picture, Date.now());
        applyFilters(filters);
      }
      render();
    },
    setField(next: TrafficPicture | null) {
      field = next;
      if (selectedId) render();
    },
    select(id: string | null) {
      if (id === selectedId) return;
      selectedId = id;
      render();
    },
    tick() {
      // Once every position is stale there's nothing left to animate.
      if ((features.features.length || selected) && !document.hidden) render();
    },
  };
}

export type TrafficFrames = ReturnType<typeof createTrafficFrames>;

export function useTraffic(
  mapRef: React.RefObject<MapRef | null>,
  ready: boolean,
  position: LonLat | null,
  selectedId: string | null,
) {
  const [traffic] = useState(createTrafficFrames);
  const watcher = useRef<ReturnType<typeof watchTraffic> | null>(null);

  useEffect(() => {
    const map = mapRef.current?.getMap();
    if (!ready || !map) return;
    watcher.current = watchTraffic(map, traffic.setView, traffic.setField);
    const interval = setInterval(() => {
      watcher.current?.checkClock();
      traffic.tick();
    }, INTERPOLATE_INTERVAL_MS);
    document.addEventListener("visibilitychange", traffic.tick);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", traffic.tick);
      watcher.current?.stop();
      watcher.current = null;
    };
  }, [mapRef, ready, traffic]);

  useEffect(() => {
    watcher.current?.setField(position);
  }, [mapRef, ready, position]);

  useEffect(() => traffic.select(selectedId), [selectedId, traffic]);

  const pictureFor = useCallback(
    (field: LonLat) => watcher.current?.pictureFor(field) ?? null,
    [],
  );

  return { traffic, pictureFor, locate: traffic.locate };
}
