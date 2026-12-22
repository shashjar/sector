"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import type { ErrorEvent, Map as MapLibreMap } from "maplibre-gl";
import type { MapLayerMouseEvent } from "react-map-gl/maplibre";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { MapRef } from "react-map-gl/maplibre";
import Map, {
  Layer,
  NavigationControl,
  ScaleControl,
  Source,
} from "react-map-gl/maplibre";

import {
  BASEMAP_ORDER,
  BASEMAPS,
  rasterLayer,
  buildStyle,
  type BasemapId,
} from "@/lib/basemaps";
import { DEFAULT_ZOOM } from "@/lib/constants";
import { readMapView, rememberMapView, type MapView } from "@/lib/mapView";
import { parseMapLink, type MapLink } from "@/lib/mapLink";
import type { Feed } from "@/lib/feeds";
import type { AirportCollection } from "@/lib/airportIndex";
import type { LonLat } from "@/lib/airspace";

import { buildChartIcons } from "./chartIcons";
import { chartLayers, CHART_SOURCES } from "./chartLayers";
import { MapCredits } from "./MapCredits";
import { ShareMap, ShareMapButton } from "./ShareMap";
import { ClearGuides, GuideLayers } from "./GuideLayers";
import type { AirportGuides } from "./useAirportGuides";
import { ChartKey } from "./ChartKey";
import { MapFallback, MapReady, type MapFailure, type MapStatus } from "./MapFallback";
import { RadarLayer, RadarToggle, useRadar } from "./Radar";
import { TrailsLayer, TrailsToggle } from "./TrailsLayer";
import { BasemapSwitcher } from "./BasemapSwitcher";
import {
  AIRPORT_PICK,
  AIRPORT_LABEL,
  airportPickLayer,
  AIRPORT_SOURCE,
  airportLabelLayer,
  airportRingHaloLayer,
  airportRingLayer,
  airportWeatherLayers,
  feedBadgeLayer,
  RUNWAY_SOURCE,
  RUNWAY_END_SOURCE,
  runwayEndLayer,
  runwayLayers,
  selectionLayer,
  TRAFFIC_LAYER,
  TRAFFIC_LABEL_LAYER,
  TRAFFIC_SOURCE,
  trafficLabelLayer,
  trafficLayer,
} from "./layers";
import { buildTargetIcons } from "./trafficIcon";
import { useRunways } from "./useRunways";
import type { AircraftSelection, TrafficFrames } from "./useTraffic";

/**
 * Number of failed basemap tiles before we tell the user the ground is
 * missing rather than letting them wonder.
 */
const COVERAGE_GAP_THRESHOLD = 4;
const STYLE = buildStyle();
for (const name of CHART_SOURCES) {
  STYLE.sources[`chart-${name}`] = { type: "geojson", data: `/data/chart/${name}.geojson` };
}
const EMPTY_LINES: GeoJSON.FeatureCollection<GeoJSON.LineString> = { type: "FeatureCollection", features: [] };

interface ScopeProps {
  guides: AirportGuides;
  airports: AirportCollection;
  mapRef: React.RefObject<MapRef | null>;
  initialCenter?: LonLat;
  airportIdent?: string;
  feed: Feed | null;
  onOfferFeed: (feed: Feed | null) => void;
  onStatus: (status: MapStatus) => void;
  onSelectAirport: (airport: { ident: string; name: string } | null) => void;
  onSelectAircraft: (aircraft: AircraftSelection) => void;
  traffic: TrafficFrames;
}

function camera(map: MapRef, basemap: BasemapId): MapView {
  const { lng, lat } = map.getCenter().wrap();
  return {
    longitude: lng, latitude: lat, zoom: map.getZoom(), pitch: map.getPitch(),
    bearing: map.getBearing(), basemap,
  };
}

const subscribe = () => () => {};

// Resolve the device's camera before constructing MapLibre. An effect that
// jumps to a saved position later can override a search and poll the wrong area.
export function Scope(props: ScopeProps) {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  return hydrated ? <MapScene {...props} /> : null;
}

function MapScene({
  airports, guides, mapRef, initialCenter, airportIdent, feed, onOfferFeed, onStatus, onSelectAirport, onSelectAircraft, traffic,
}: ScopeProps) {
  const [shared, setShared] = useState(() => parseMapLink(window.location.hash));
  const [initial] = useState(() => shared?.view ?? readMapView());
  const [failure, setFailure] = useState<MapFailure | null>(null);
  const [basemapId, setBasemapId] = useState(initial.basemap);
  const pending = useRef<MapView | null>(null);
  const runways = useRunways();
  const radar = useRadar();
  const chart = basemapId === "aeronautical";
  const [chartError, setChartError] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [coverageGap, setCoverageGap] = useState(false);
  const tileFailures = useRef(0);

  const basemap = BASEMAPS[basemapId];

  // A pasted fragment can navigate within an existing tab. Use jumpTo so a
  // link never animates across the globe or waits for a tile to load.
  useEffect(() => {
    function receive() {
      const link = parseMapLink(window.location.hash);
      if (!link) return;
      const { longitude, latitude, zoom, bearing, pitch, basemap } = link.view;
      mapRef.current?.jumpTo({ center: [longitude, latitude], zoom, bearing, pitch });
      setBasemapId(basemap);
      setShared(link);
    }
    window.addEventListener("hashchange", receive);
    return () => window.removeEventListener("hashchange", receive);
  }, [mapRef]);

  useEffect(() => {
    if (!shared) return;
    rememberMapView(shared.view);
    onOfferFeed(shared.feed ?? null);
  }, [shared, onOfferFeed]);

  // Only resolve a shared identifier against local data, and only once.
  // Closing the airport panel must not reopen it on subsequent renders.
  const opened = useRef<MapLink | null>(null);
  useEffect(() => {
    if (!shared?.airport || opened.current === shared || !airports.features.length) return;
    opened.current = shared;
    const match = airports.features.find(({ properties }) => properties.ident === shared.airport);
    if (match) {
      const { ident, name } = match.properties;
      onSelectAirport({ ident, name });
    }
  }, [shared, airports, onSelectAirport]);

  const flushView = useCallback(() => {
    if (pending.current) rememberMapView(pending.current);
    pending.current = null;
  }, []);

  // Save on settled movements, and also when leaving mid-pan for practice.
  useEffect(() => {
    window.addEventListener("pagehide", flushView);
    return () => {
      window.removeEventListener("pagehide", flushView);
      flushView();
    };
  }, [flushView]);

  const resetCoverage = useCallback(() => {
    tileFailures.current = 0;
    setCoverageGap(false);
  }, []);

  const selectBasemap = useCallback(
    (id: BasemapId) => {
      resetCoverage();
      setBasemapId(id);
      const map = mapRef.current;
      if (map) {
        pending.current = camera(map, id);
        flushView();
      }
    },
    [mapRef, resetCoverage, flushView],
  );

  const handleError = useCallback((event: ErrorEvent) => {
    // react-maplibre reports import and constructor failures with no map.
    // Errors emitted by an existing map (including tiles) have a target.
    const { target, sourceId } = event as ErrorEvent & { target?: MapLibreMap | null; sourceId?: string };
    if (target === null) {
      setFailure(/webgl/i.test(event.error?.message ?? "") ? "webgl" : "startup");
      onStatus("unavailable");
      return;
    }
    if (sourceId?.startsWith("radar-")) return;
    if (sourceId?.startsWith("chart-")) setChartError(true);
    if (sourceId?.startsWith("base-")) {
      if (sourceId !== `base-${basemapId}`) return;
      tileFailures.current += 1;
      if (tileFailures.current >= COVERAGE_GAP_THRESHOLD) setCoverageGap(true);
      return;
    }

    // Anything that is not a basemap tile is a genuine fault — unparseable
    // GeoJSON, a rejected layer, a missing glyph range.
    console.error("[scope]", sourceId ? `source "${sourceId}":` : "", event.error ?? event);
  }, [basemapId, onStatus]);

  const registerIcons = useCallback((event: { target: MapLibreMap }) => {
    const map = event.target;
    if (map.hasImage("fix")) return;
    for (const icon of [...buildTargetIcons(), ...buildChartIcons()]) {
      if (!map.hasImage(icon.id)) {
        map.addImage(icon.id, icon.data, { pixelRatio: icon.pixelRatio });
      }
    }
  }, []);

  const handleClick = useCallback(
    (event: MapLayerMouseEvent) => {
      // Prefer the actual symbol to a neighboring data block.
      const target = event.features?.find((f) => f.layer.id === TRAFFIC_LAYER)
        ?? event.features?.find((f) => f.layer.id === TRAFFIC_LABEL_LAYER);
      const { id, callsign } = target?.properties ?? {};
      if (typeof id === "string" && typeof callsign === "string") {
        onSelectAircraft({ id, callsign });
        return;
      }

      // Hit areas overlap at low zoom. Pick by screen distance, never the
      // order of tiles, while honoring a direct click on an identifier.
      let feature = event.features?.find((f) => f.layer.id === AIRPORT_LABEL);
      if (!feature) {
        let distance = Infinity;
        for (const candidate of event.features ?? []) {
          if (candidate.layer.id !== AIRPORT_PICK || candidate.geometry.type !== "Point") continue;
          const point = event.target.project(candidate.geometry.coordinates as LonLat);
          const delta = Math.hypot(point.x - event.point.x, point.y - event.point.y);
          if (delta < distance) {
            distance = delta;
            feature = candidate;
          }
        }
      }
      const ident = feature?.properties?.ident;
      if (typeof ident !== "string") {
        onSelectAirport(null);
        return;
      }
      const name = feature?.properties?.name;
      onSelectAirport({ ident, name: typeof name === "string" ? name : ident });
    },
    [onSelectAirport, onSelectAircraft],
  );

  // Retry mounts a fresh map. Keep the rest of the cockpit, including
  // the selected airport, weather and any live audio, running throughout.
  if (failure) return <MapFallback reason={failure} onRetry={() => setFailure(null)} />;

  return (
    <div className="relative h-full w-full">
      <Map
        initialViewState={{
          longitude: initialCenter?.[0] ?? initial.longitude,
          latitude: initialCenter?.[1] ?? initial.latitude,
          zoom: initialCenter ? Math.max(DEFAULT_ZOOM, initial.zoom) : initial.zoom,
          pitch: initial.pitch,
          bearing: initial.bearing,
        }}
        mapStyle={STYLE}
        attributionControl={false}
        ref={mapRef}
        onError={handleError}
        onMoveStart={resetCoverage}
        onMove={(event) => { pending.current = { ...event.viewState, basemap: basemapId }; }}
        onMoveEnd={flushView}
        onStyleData={registerIcons}
        onLoad={(event) => {
          registerIcons(event);
        }}
        interactiveLayerIds={[AIRPORT_PICK, AIRPORT_LABEL, TRAFFIC_LAYER, TRAFFIC_LABEL_LAYER]}
        onClick={handleClick}
        onMouseEnter={() => setHovering(true)}
        onMouseLeave={() => setHovering(false)}
        cursor={hovering ? "pointer" : "auto"}
        style={{ width: "100%", height: "100%" }}
      >
        <MapReady onStatus={onStatus} />
        {BASEMAP_ORDER.map((id) => <Layer key={id} {...rasterLayer(id, basemapId)} />)}
        <RadarLayer radar={radar} />
        {CHART_SOURCES.flatMap((name) => chartLayers(name, chart)).map((layer) => (
          <Layer key={layer.id} {...layer} />
        ))}
        <GuideLayers guides={guides} />
        {/* Runways are suppressed on the sectional, which already draws them. */}
        <Source id={RUNWAY_SOURCE} type="geojson" data={runways.data?.collection ?? EMPTY_LINES}>
          {runwayLayers(!basemap.drawsOwnRunways).map((layer) => <Layer key={layer.id} {...layer} />)}
        </Source>
        <Source id={RUNWAY_END_SOURCE} type="geojson" data={runways.data?.endpoints ?? EMPTY_LINES}>
          <Layer {...runwayEndLayer(!basemap.drawsOwnRunways)} />
        </Source>

        <Source
          id={AIRPORT_SOURCE}
          type="geojson"
          data={airports}
          promoteId="ident"
        >
          <Layer {...airportPickLayer} />
          <Layer {...airportRingHaloLayer} />
          <Layer {...airportRingLayer} />
          {airportWeatherLayers.map((layer) => <Layer key={layer.id} {...layer} />)}
          <Layer {...airportLabelLayer} />
          <Layer {...feedBadgeLayer} />
        </Source>

        <TrafficLayer traffic={traffic} />
        <TrailsLayer traffic={traffic} />

        <NavigationControl position="bottom-right" showCompass={false} />
        <ScaleControl position="bottom-left" unit="nautical" />
      </Map>

      <MapCredits basemap={basemapId} radar={!!radar.snapshot} />
      <ChartKey basemap={basemapId} failed={chartError} />
      <ClearGuides guides={guides} />
      <ShareMapButton className={`absolute right-2 bottom-20 [@media(max-height:420px)_and_(min-width:520px)]:right-60 [@media(max-height:420px)_and_(min-width:520px)]:bottom-2 ${airportIdent ? "@max-[640px]:hidden" : ""}`} />
      <ShareMap getSnapshot={() => ({
        view: mapRef.current ? camera(mapRef.current, basemapId) : { ...initial, basemap: basemapId },
        airport: airportIdent,
        feed: feed ?? undefined,
      })} />

      <div className="pointer-events-none absolute inset-x-3 top-14 flex flex-col items-start @min-[740px]:top-3 @min-[740px]:items-end">
        <BasemapSwitcher value={basemapId} onChange={selectBasemap} />
        <div className="mt-2 flex w-full items-start justify-between gap-2">
          <TrafficStatus traffic={traffic} />
          <TrailsToggle traffic={traffic} />
          <RadarToggle radar={radar} />
        </div>
        <div className="pointer-events-auto mt-1 self-start">
          {coverageGap ? (
            <div className="max-w-xs rounded border border-border-strong bg-surface/95 px-3 py-2 backdrop-blur-sm">
              <p className="text-[0.8rem] text-text">
                No {basemap.label.toLowerCase()} coverage here
              </p>
              <p className="mt-0.5 text-[0.75rem] leading-snug text-text-dim">
                {basemapId === "sectional"
                  ? "FAA charts cover the United States only. Satellite works worldwide."
                  : "This area has no tiles at the current zoom."}
              </p>
              {basemapId !== "satellite" ? (
                <button
                  type="button"
                  onClick={() => selectBasemap("satellite")}
                  className="mt-1.5 font-mono text-[0.68rem] uppercase tracking-[0.08em] text-accent hover:text-accent-bright"
                >
                  Switch to satellite
                </button>
              ) : null}
            </div>
          ) : null}

          {runways.failed && !basemap.drawsOwnRunways && (
            <button type="button" onClick={runways.retry} className="mt-2 block rounded bg-surface p-2 text-xs text-accent">
              Runways unavailable · Try again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function TrafficLayer({ traffic }: { traffic: TrafficFrames }) {
  const features = useSyncExternalStore(traffic.subscribe, traffic.getFeatures, traffic.getFeatures);
  return (
    <Source id={TRAFFIC_SOURCE} type="geojson" data={features}>
      <Layer {...selectionLayer} />
      <Layer {...trafficLayer} />
      <Layer {...trafficLabelLayer} />
    </Source>
  );
}

function TrafficStatus({ traffic }: { traffic: TrafficFrames }) {
  const { status, count } = useSyncExternalStore(traffic.subscribe, traffic.getBadge, traffic.getBadge);
  if (status === "ok") {
    return (
      <p className="inline-block shrink-0 rounded border border-border bg-surface/90 px-2 py-1 font-mono text-[0.68rem] uppercase tracking-[0.1em] text-text-dim backdrop-blur-sm">
        {count} contact{count === 1 ? "" : "s"}
      </p>
    );
  }

  const message = {
    loading: ["Acquiring traffic", "Asking the receiver network for this area."],
    empty: [
      "No aircraft in view",
      "Coverage comes from volunteer receivers, so quiet areas may simply be unheard rather than empty.",
    ],
    "too-wide": [
      "Zoomed out too far for traffic",
      "The feed serves a 250 nm radius at most. Zoom in to see contacts.",
    ],
    unreachable: [
      "Traffic feed unreachable",
      "Showing the last known picture. Retrying every few seconds.",
    ],
    "rate-limited": [
      "Traffic feed cooling down",
      "The provider is limiting requests. Traffic will resume automatically; old contacts fade out while waiting.",
    ],
  }[status];

  return (
    <div className="pointer-events-auto min-w-0 max-w-xs rounded border border-border-strong bg-surface/95 px-2 py-1.5 backdrop-blur-sm">
      <p className="text-xs text-text" title={message[1]}>{message[0]}</p>
      <p className="mt-0.5 hidden text-[0.75rem] leading-snug text-text-dim @min-[580px]:[@media(min-height:441px)]:block">{message[1]}</p>
    </div>
  );
}
