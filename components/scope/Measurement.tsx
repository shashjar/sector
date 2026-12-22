import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Layer, Source, type MapRef } from "react-map-gl/maplibre";
import type { LayerSpecification } from "maplibre-gl";

import type { LonLat } from "@/lib/airspace";
import { bearingLabel, distanceLabel, measure, measurementGeometry, type MeasurePoints } from "@/lib/measure";
import { ShareMapButton } from "./ShareMap";

const source = "measurement";
const color = "#ffc056";
const halo = "#070a0e";

export const measurementLayers: LayerSpecification[] = [
  {
    id: "measurement-halo", type: "line", source, filter: ["==", ["geometry-type"], "LineString"],
    paint: { "line-color": halo, "line-width": 4.5, "line-opacity": 0.75 },
  },
  {
    id: "measurement-line", type: "line", source, filter: ["==", ["geometry-type"], "LineString"],
    paint: { "line-color": color, "line-width": 2 },
  },
  {
    id: "measurement-marks", type: "circle", source, filter: ["==", ["geometry-type"], "Point"],
    paint: {
      "circle-radius": 4.5, "circle-color": color, "circle-stroke-color": halo, "circle-stroke-width": 2,
    },
  },
  {
    id: "measurement-labels", type: "symbol", source, filter: ["==", ["geometry-type"], "Point"],
    layout: {
      "text-field": ["get", "label"], "text-font": ["Noto Sans Bold"], "text-size": 13,
      "text-variable-anchor": ["bottom", "left", "right", "top"], "text-radial-offset": 0.8,
    },
    paint: { "text-color": color, "text-halo-color": halo, "text-halo-width": 2 },
  },
];

export function MeasurementLayer({ points }: { points: MeasurePoints }) {
  const data = useMemo(() => measurementGeometry(points), [points]);
  return (
    <Source type="geojson" id={source} data={data}>
      {measurementLayers.map((layer) => <Layer key={layer.id} {...layer} />)}
    </Source>
  );
}

export function useMeasurement(mapRef: React.RefObject<MapRef | null>, airportIdent?: string) {
  const [points, setPoints] = useState<MeasurePoints | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const begin = () => {
    setPoints([]);
    mapRef.current?.getCanvas().focus({ preventScroll: true });
  };
  const close = useCallback(() => {
    setPoints(null);
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
  }, []);
  const mark = useCallback((point: LonLat) => {
    setPoints((current) => {
      if (!current || current.length === 2) return current;
      if (!current.length) return [point];
      return [current[0], point];
    });
  }, []);
  const markCenter = useCallback(() => {
    const center = mapRef.current?.getCenter().wrap();
    if (center) mark([center.lng, center.lat]);
  }, [mapRef, mark]);

  // A new airport opened from search takes priority over placing points.
  if (airportIdent && points) setPoints(null);

  const active = points !== null;
  useEffect(() => {
    if (!active) return;
    function key(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.repeat ||
          document.querySelector("dialog[open], :popover-open")) return;
      if (event.target instanceof HTMLElement && (event.target.isContentEditable ||
          event.target.closest("input,textarea,select,[role=textbox]"))) return;
      if (event.key === "Escape") close();
      if (event.key === "Enter" && event.target === mapRef.current?.getCanvas()) {
        event.preventDefault();
        markCenter();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [active, close, mapRef, markCenter]);

  return { points, trigger, begin, close, mark, markCenter };
}

type Measurement = ReturnType<typeof useMeasurement>;

export function MapTools({ measurement, airportOpen, onBegin }: {
  measurement: Measurement;
  airportOpen: boolean;
  onBegin: () => void;
}) {
  const { points, trigger, begin, close, markCenter } = measurement;
  if (!points) {
    return (
      <div className={`absolute right-2 bottom-20 grid gap-1 [@media(max-height:420px)_and_(min-width:520px)]:right-60 [@media(max-height:420px)_and_(min-width:520px)]:bottom-2 ${airportOpen ? "@max-[640px]:hidden" : ""}`}>
        <button
          type="button"
          ref={trigger}
          aria-label="Measure distance and bearing"
          title="Measure distance and true bearing"
          className="grid size-9 place-items-center rounded border border-border-strong bg-surface/95 text-text shadow hover:bg-surface-2"
          onClick={() => { onBegin(); begin(); }}
        >
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden="true">
            <g transform="rotate(-45 10 10)"><rect x="1" y="6" width="18" height="8" rx="1" /><path d="M5 6v3m5-3v4m5-4v3" /></g>
          </svg>
        </button>
        <ShareMapButton />
      </div>
    );
  }

  const result = points.length === 2 ? measure(...points) : null;
  const next = points.length ? "B" : "A";
  return (
    <>
      {!result && (
        <svg className="pointer-events-none absolute top-1/2 left-1/2 -translate-1/2 text-accent-bright" width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <path d="M14 2v9m0 6v9M2 14h9m6 0h9" stroke={halo} strokeWidth="4" />
          <path d="M14 2v9m0 6v9M2 14h9m6 0h9" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      )}
      <div
        role="group"
        aria-label="Distance and true bearing"
        className="absolute bottom-10 left-3 flex max-w-[calc(100%-4rem)] items-center gap-1 rounded-md border border-border-strong bg-surface/95 py-1 pr-1 pl-2.5 text-xs shadow-xl @min-[540px]:left-1/2 @min-[540px]:-translate-x-1/2
          @min-[620px]:[@media(max-height:440px)]:bottom-2 @min-[620px]:[@media(max-height:440px)]:left-28 @min-[620px]:[@media(max-height:440px)]:translate-x-0"
      >
        <div role="status" className="tnum mr-1 min-w-0 font-medium">
          {result ? (
            <>
              <span className="hidden text-text-dim @min-[380px]:inline">A → B · </span>
              <span className="sr-only">Distance from A to B </span>{distanceLabel(result.miles)}
              <span className="ml-2 text-accent-bright" title="Initial bearing from A to B in degrees true">
                <span className="sr-only">Initial true bearing </span>
                {result.degreesTrue === null ? <span aria-label="Unavailable">—</span> : bearingLabel(result.degreesTrue)}
              </span>
            </>
          ) : (
            <span>Choose point {next}<span className="sr-only"> or pan with the arrow keys and press Enter to use the map center.</span></span>
          )}
        </div>
        <button
          type="button"
          onClick={result ? begin : markCenter}
          aria-label={result ? "Measure again" : `Mark point ${next} at map center`}
          className="h-9 shrink-0 rounded px-2 font-medium text-accent-bright hover:bg-accent-wash"
        >
          {result ? "Again" : "Use center"}
        </button>
        <button type="button" aria-label="Close measurement" title="Close measurement (Esc)" onClick={close}
          className="size-9 shrink-0 rounded text-sm hover:bg-surface-2">✕</button>
      </div>
    </>
  );
}
