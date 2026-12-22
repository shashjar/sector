import "maplibre-gl/dist/maplibre-gl.css";

import { useCallback, useEffect, useState, type RefObject } from "react";
import Map, { Layer, Marker, NavigationControl, ScaleControl, Source, type MapRef } from "react-map-gl/maplibre";
import type { ErrorEvent, StyleSpecification } from "maplibre-gl";
import type { LonLat } from "@/lib/airspace";
import { BASEMAPS, rasterLayer } from "@/lib/basemaps";
import { DEFAULT_AIRPORT, DEFAULT_CENTER } from "@/lib/constants";
import { distanceLabel, measure } from "@/lib/measure";
import { pointTitle, type Checkpoint, type RouteSummary } from "@/lib/practice/route";
import { AirportJump } from "./AirportJump";
import { Sources } from "./Sources";

// Only the FAA raster layer. Native service levels 8–12 are one above the
// equivalent MapLibre zoom since the FAA's tile size is 256 instead of 512.
const sectional = BASEMAPS.sectional;
const style: StyleSpecification = {
  version: 8,
  sources: {
    "base-sectional": {
      type: "raster", tileSize: 256, tiles: [sectional.tiles], minzoom: 8, maxzoom: sectional.maxZoom,
      attribution: sectional.attribution,
    },
  },
  layers: [
    { id: "ground", type: "background", paint: { "background-color": "#0d1721" } },
    rasterLayer("sectional", "sectional"),
  ],
};

const control = "min-h-10 rounded-lg border border-border-strong px-3 text-sm hover:bg-surface-2 disabled:opacity-50";
const origin: LonLat = [DEFAULT_CENTER.lon, DEFAULT_CENTER.lat];

interface ChartProps {
  cameraRef: RefObject<MapRef | null>;
  points: Checkpoint[];
  summary: RouteSummary;
  selected: number;
  moving: boolean;
  issue: string;
  place: (position: LonLat, name?: string) => void;
  select: (index: number) => void;
  removeLast: () => void;
  cancelMove: () => void;
}

export default function RouteChart({ cameraRef, points, summary, selected, moving, issue, place, select, removeLast, cancelMove }: ChartProps) {
  const [revision, setRevision] = useState(0);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [gap, setGap] = useState(false);
  const [airport, setAirport] = useState({ name: DEFAULT_AIRPORT, position: origin });
  const [view, setView] = useState({ longitude: origin[0], latitude: origin[1], zoom: 9 });
  const overview = view.zoom < 7;
  const atAirport = measure([view.longitude, view.latitude], airport.position).miles < 1e-5;

  const connect = useCallback((map: MapRef | null) => {
    cameraRef.current = map;
    setReady(!!map);
    if (!map) return;
    map.getMap().keyboard.disableRotation();
    map.getMap().touchZoomRotate.disableRotation();
    map.getCanvas().setAttribute("aria-label", "Practice sectional. Pan with arrow keys. Press Enter to mark the center.");
  }, [cameraRef]);

  useEffect(() => {
    const canvas = cameraRef.current?.getCanvas();
    if (!canvas || !ready) return;
    const lost = () => setFailed(true);
    canvas.addEventListener("webglcontextlost", lost);
    return () => canvas.removeEventListener("webglcontextlost", lost);
  }, [cameraRef, ready, revision]);

  function fit() {
    const map = cameraRef.current;
    if (!map || !summary.bounds) return;
    if (points.length === 1) {
      map.jumpTo({ center: points[0].position, zoom: 10 });
      return;
    }
    const padding = Math.min(68, map.getContainer().clientHeight / 4, map.getContainer().clientWidth / 4);
    map.fitBounds(summary.bounds, { padding, maxZoom: 11, duration: 0 });
  }

  function markCenter() {
    const location = cameraRef.current?.getCenter().wrap();
    if (!location) return;
    const point: LonLat = [location.lng, location.lat];
    place(point, measure(point, airport.position).miles < 1e-5 ? airport.name : undefined);
  }

  function handleError(event: ErrorEvent) {
    const error = event as ErrorEvent & { target?: unknown; sourceId?: string };
    if (!error.target) setFailed(true);
    else if (error.sourceId === "base-sectional") setGap(true);
  }

  function retry() {
    setFailed(false);
    setGap(false);
    setRevision((n) => n + 1);
  }

  return (
    <>
      <div className="relative min-h-0 flex-1" onKeyDown={(event) => {
        if (event.key === "Escape" && moving) cancelMove();
        if (event.target !== cameraRef.current?.getCanvas() || event.key !== "Enter" || event.repeat || event.nativeEvent.isComposing) return;
        event.preventDefault();
        markCenter();
      }}>
        {failed ? (
          <div className="flex h-full items-center justify-center overflow-y-auto p-4 text-center text-sm">
            <div>
              <h2 className="font-medium text-text">Chart unavailable</h2>
              <p role="status" className="my-2 text-text-dim">Check WebGL and your connection. Your notes are still here.</p>
              <button className={control} onClick={retry}>Retry map</button>
            </div>
          </div>
        ) : (
          <>
            <Map key={revision} ref={connect} initialViewState={view}
              mapStyle={style} minZoom={1} maxZoom={13} maxPitch={0}
              attributionControl={false} doubleClickZoom={false} dragRotate={false} touchPitch={false}
              cursor="crosshair" onError={handleError}
              onClick={(event) => {
                const { lng, lat } = event.lngLat.wrap();
                place([lng, lat]);
              }}
              onMoveStart={() => setGap(false)}
              onMoveEnd={(event) => {
                const { lng, lat } = event.target.getCenter().wrap();
                setView({ latitude: lat, longitude: lng, zoom: event.viewState.zoom });
              }}>
              <NavigationControl position="top-right" showCompass={false} />
              <ScaleControl position="bottom-left" unit="nautical" maxWidth={88} />
              <Source id="route" type="geojson" data={summary.lines}>
                <Layer id="route-outline" type="line" paint={{ "line-color": "#05080b", "line-width": 6, "line-opacity": 0.9 }} />
                <Layer id="route-path" type="line" paint={{ "line-color": "#ffbb33", "line-width": 3 }} />
              </Source>
              {points.map((point, index) => (
                <Marker key={index} longitude={point.position[0]} latitude={point.position[1]}
                  ref={(marker) => {
                    // MapLibre otherwise makes the wrapper a second button.
                    marker?.getElement().setAttribute("role", "group");
                  }}
                  style={{ zIndex: index === selected ? 2 : 1 }}
                  onClick={(event) => {
                    event.originalEvent.stopPropagation();
                    select(index);
                  }}>
                  <button type="button" className="grid size-10 place-items-center rounded-full"
                    aria-label={`Edit checkpoint ${index + 1} · ${pointTitle(point, index)}`}>
                    <span className={`grid size-7 place-items-center rounded-full border-2 font-mono text-sm font-semibold shadow-md ${
                      index === selected ? "border-bg bg-accent-bright text-bg" : "border-accent-bright bg-bg text-white"
                    }`}>{index + 1}</span>
                  </button>
                </Marker>
              ))}
            </Map>
            {ready && (
              <AirportJump center={({ position, ident }) => {
                const map = cameraRef.current;
                if (!map) return;
                setAirport({ position, name: ident });
                map.jumpTo({ center: position, zoom: 10 });
                map.getCanvas().focus({ preventScroll: true });
              }} />
            )}
            <svg className="pointer-events-none absolute top-1/2 left-1/2 -translate-1/2" width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
              <path d="M16 0v11m0 10v11M0 16h11m10 0h11" stroke="#05080b" strokeWidth="4" />
              <path d="M16 0v11m0 10v11M0 16h11m10 0h11" stroke="white" strokeWidth="1.5" />
            </svg>
            <div className="absolute right-2 bottom-2 z-[3] max-w-[calc(100%-7rem)] rounded bg-bg/95 px-2 py-1 text-right text-xs leading-snug shadow">
              {overview ? <span role="status">Overview · Zoom in for charts</span> : gap ? (
                <button className="min-h-8 text-accent-bright" onClick={retry}>Missing chart tiles · Retry</button>
              ) : (
                <span className="tnum">{points.length} point{points.length !== 1 && "s"} · {distanceLabel(summary.miles)}</span>
              )}
            </div>
          </>
        )}
      </div>

      <div className="shrink-0 border-t border-border bg-surface px-3 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button disabled={!ready} onClick={markCenter}
            className="min-h-10 rounded-lg bg-accent-bright px-3 text-sm font-semibold text-[#161207] hover:bg-[#ffcd68] disabled:opacity-50">
            {moving ? "Move to center" : atAirport ? `Add ${airport.name}` : "Add center"}
          </button>
          <div className="flex gap-2">
            {moving ? <button className={control} onClick={cancelMove}>Cancel</button>
              : <button className={control} disabled={!points.length} onClick={removeLast}>Undo point</button>}
            <button className={control} disabled={!ready || !points.length} onClick={fit}>Fit route</button>
          </div>
        </div>
        <p role="status" className={`mt-1.5 text-xs leading-snug ${issue || moving ? "text-accent-bright" : "text-text-dim"}`}>
          {issue || (moving ? `Moving checkpoint ${selected + 1}. Choose its new position or cancel.`
            : "Tap the chart to add a checkpoint, or pan with arrow keys and press Enter.")}
        </p>
      </div>
      <Sources />
    </>
  );
}
