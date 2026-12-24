"use client";

import { memo, useId, useState } from "react";

import { AIRPORT_SYMBOLS } from "@/components/scope/airportSymbols";
import { briefingLinks } from "@/lib/briefingLinks";
import { reportAge } from "@/lib/reportAge";
import { WEATHER_RADIUS_NM, type WeatherState } from "@/components/scope/useWeather";
import {
  HPA_PER_INHG,
  observationFreshness,
  presentWeather,
  skyWithoutCeiling,
  type CloudLayer,
  type FlightCategory,
  type Observation,
} from "@/lib/metar";
import { RunwaySummary, WindTable } from "./RunwayWinds";
import { RecentMetars } from "./RecentMetars";
import { TafPanel } from "./TafPanel";
import { usePreferences } from "./preferences";

const CATEGORY_CLASS: Record<FlightCategory, string> = {
  VFR: "text-vfr",
  MVFR: "text-mvfr",
  IFR: "text-ifr",
  LIFR: "text-lifr",
  UNKNOWN: "text-text-dim",
};

function wind(observation: Observation): string {
  if (observation.windSpeedKt === null) return "unknown";
  if (observation.windSpeedKt === 0) return "calm";
  const direction = observation.windDirDeg === null
    ? observation.windVariable ? "variable" : "direction unknown"
    : String(observation.windDirDeg).padStart(3, "0") + "°";
  const gust = observation.windGustKt !== null ? `G${observation.windGustKt}` : "";
  return `${direction} at ${observation.windSpeedKt}${gust} kt`;
}

function visibility(observation: Observation): string {
  if (observation.visibilitySm === null) return "unknown";
  return `${observation.visibilitySm}${observation.visibilityAtLeast ? "+" : ""} SM`;
}

function ceiling(observation: Observation): string {
  return observation.ceilingFt === null
    ? skyWithoutCeiling(observation.clouds)
    : `${observation.ceilingFt.toLocaleString()} ft`;
}

const COVERS: Record<string, string> = {
  FEW: "Few", SCT: "Scattered", BKN: "Broken", OVC: "Overcast",
  OVX: "Vertical visibility", VV: "Vertical visibility",
};

// https://aviationweather.gov/help/data/#metar
function layer({ cover, baseFt }: CloudLayer) {
  if (cover === "SKC") return "Clear";
  if (cover === "CLR") return "No clouds detected at or below 12,000 ft";
  const height = baseFt !== null && baseFt >= 0 ? `${baseFt.toLocaleString()} ft` : "height unknown";
  return `${COVERS[cover] ?? "Unknown cover"} ${height}`;
}

function observedAt(epoch: number, timeZone?: string) {
  return new Date(epoch).toLocaleString("en-US", {
    month: "short", day: "numeric", hourCycle: "h23", hour: "2-digit", minute: "2-digit",
    timeZone, timeZoneName: "short",
  });
}

function Conditions({ observation }: { observation: Observation }) {
  const { observedAt: epoch, altimeterInHg, tempC, dewpointC, clouds, raw, wxString } = observation;
  const { fahrenheit, hpa } = usePreferences();
  const temperature = (value: number | null) => value === null ? "unknown"
    : fahrenheit ? `${Number((value * 1.8 + 32).toFixed(1))} °F` : `${value} °C`;
  const fields = [
    ["Wind (true)", wind(observation)],
    ["Visibility", visibility(observation)],
    ["Ceiling AGL", ceiling(observation)],
    ["Temperature", temperature(tempC)],
    ["Dew point", temperature(dewpointC)],
    ["Altimeter", altimeterInHg === null ? "unknown"
      : hpa ? `${Math.round(altimeterInHg * HPA_PER_INHG)} hPa` : `${altimeterInHg.toFixed(2)} inHg`],
  ];
  return (
    <>
      <time dateTime={new Date(epoch).toISOString()} className="tnum flex flex-wrap gap-x-3 text-xs text-text-dim">
        <span>Observed {observedAt(epoch, "UTC")}</span>
        <span>Your time {observedAt(epoch)}</span>
      </time>

      <dl className="tnum my-4 grid grid-cols-2 gap-x-3 gap-y-4 text-[0.82rem] min-[450px]:grid-cols-3">
        {fields.map(([label, value]) => (
          <div key={label}>
            <dt className="label mb-1">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
        <div className="col-span-full">
          <dt className="label mb-1">Sky (AGL)</dt>
          <dd>{clouds.length ? clouds.map(layer).join(" · ") : "unknown"}</dd>
        </div>
        {wxString && (
          <div className="col-span-full">
            <dt className="label mb-1">Present weather</dt>
            <dd>{presentWeather(wxString)}</dd>
          </div>
        )}
      </dl>

      <div className="rounded border border-border bg-bg p-3">
        <p className="label mb-1.5">Raw METAR</p>
        <code className="block select-text text-xs leading-relaxed wrap-anywhere">
          {raw || "Raw report unavailable"}
        </code>
      </div>
    </>
  );
}

interface WeatherBarProps {
  settings?: React.ReactNode;
  weather: WeatherState;
  tunedIdent?: string;
  pinned?: boolean;
  onPinChange?: (pinned: boolean) => void;
}

function WeatherStatus({ status, targetIdent }: WeatherState) {
  const [summary, detail] = {
    "no-directory": ["Weather stations unavailable", "Retry the airport directory to see conditions."],
    "rate-limited": ["Weather rate limited", "Retrying after the service cooldown."],
    unreachable: ["Weather unavailable", "The observation service is not responding. Retrying."],
    loading: ["Reading conditions", "Fetching the latest observations for this area."],
    ok: targetIdent
      ? [`No METAR within ${WEATHER_RADIUS_NM} NM of ${targetIdent}`, ""]
      : ["No reporting station in view", "Not every field has a weather station. Pan toward a larger airport."],
  }[status];
  return (
    <div className="flex min-w-0 flex-1 items-baseline gap-2 text-text-dim">
      <span className="max-w-full shrink-0 text-xs sm:text-[0.82rem]">{summary}</span>
      <span className="hidden truncate sm:inline">{detail}</span>
    </div>
  );
}

export const WeatherBar = memo(function WeatherBar({
  weather, tunedIdent, pinned = false, onPinChange, settings,
}: WeatherBarProps) {
  const { focused, focusedName, focusedRunways, status, now, targetIdent, distanceNm } = weather;
  const nearby = distanceNm === null ? null : `${distanceNm.toFixed(1)} NM from ${targetIdent}`;
  const reportId = useId();
  const [reportOpen, setReportOpen] = useState(false);
  const freshness = focused && observationFreshness(focused.observedAt, now);
  const warning = [
    status === "unreachable" && "Refresh failed · retrying",
    status === "rate-limited" && "Weather rate limited",
    freshness === "stale" && "Stale METAR",
  ].filter(Boolean).join(" · ");
  const runways = !warning && focusedRunways;

  const station = focused && (
    <span className="flex min-w-0 max-w-full items-center gap-2 whitespace-nowrap">
      <span className="font-mono">{focused.icao}</span>
      {warning ? (
        <span role="status" className="truncate text-xs text-ifr">{warning}</span>
      ) : (
        <span className={`flex items-center gap-1.5 font-mono text-xs tracking-wider ${CATEGORY_CLASS[focused.category]}`}>
          <svg width="17" height="17" viewBox="0 0 28 28" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round">
            {focused.category === "UNKNOWN"
              ? <circle cx="14" cy="14" r="8" />
              : <path d={AIRPORT_SYMBOLS[focused.category].path} />}
          </svg>
          {focused.category}
        </span>
      )}
    </span>
  );
  const age = focused && (
    <span className="tnum shrink-0 text-xs text-text-dim">
      {reportAge(focused.observedAt, now)}
    </span>
  );

  return (
    <header className="flex h-11 shrink-0 items-center gap-2 border-b border-border bg-surface px-2 text-[0.82rem] sm:gap-4 sm:px-4">
      {settings}
      <div className="h-4 w-px shrink-0 bg-border" aria-hidden="true" />

      {focused && freshness !== "expired" ? (
        <div className="@container min-w-0 flex-1">
          <button
            type="button"
            popoverTarget={reportId}
            className="tnum flex h-9 max-w-full cursor-pointer items-center gap-2 rounded px-1 hover:bg-surface-2 @min-[26rem]:gap-4"
            title="Full weather report and runway winds"
          >
            <span className="sr-only">Weather report for </span>
            <span className="flex min-w-0 flex-col items-start @min-[52rem]:flex-row @min-[52rem]:items-center @min-[52rem]:gap-3">
              {station}
              {nearby && <span className="max-w-full truncate text-[0.7rem] leading-tight text-accent-bright">{nearby}</span>}
            </span>
            <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 shrink-0 text-accent-bright">
              <path d="M3 6l5 5 5-5" stroke="currentColor" strokeWidth="1.7" fill="none" />
            </svg>
            {warning && <span className="hidden @min-[25rem]:inline">{age}</span>}
            {!warning && (
              <>
                <span className="hidden @min-[13rem]:inline">{age}</span>
                <span className="hidden gap-1.5 whitespace-nowrap @min-[26rem]:inline">
                  <span className="label">Wind</span> {wind(focused)}
                </span>
                <span className="hidden whitespace-nowrap @min-[36rem]:inline">
                  <span className="label">Vis</span> {visibility(focused)}
                </span>
                <span className="hidden whitespace-nowrap @min-[36rem]:inline">
                  <span className="label">Ceil</span> {ceiling(focused)}
                </span>
                {runways && <RunwaySummary winds={runways} />}
                {focused.wxString && (
                  <span className="hidden truncate @min-[56rem]:inline">
                    <span className="label">Wx</span> {focused.wxString}
                  </span>
                )}
                {focusedName && <span className="hidden truncate text-xs text-text-dim @min-[76rem]:inline">{focusedName}</span>}
              </>
            )}
          </button>

          <section
            id={reportId}
            popover="auto"
            onToggle={(event) => {
              if (event.currentTarget === event.target) setReportOpen(event.newState === "open");
            }}
            aria-label={`${focused.icao} weather report`}
            className="fixed inset-auto top-12 left-2 m-0 max-h-[calc(100dvh-3.5rem)] w-[31rem] max-w-[calc(100vw-1rem)] overflow-auto overscroll-contain rounded-lg border border-border-strong bg-surface p-3 text-text shadow-xl sm:left-24 sm:p-4"
          >
            <div className="sticky -top-3 z-10 -mx-3 mb-1 flex items-center justify-between gap-2 bg-surface px-3 sm:-top-4 sm:-mx-4 sm:px-4">
              <h2 className="flex min-w-0 flex-wrap items-center gap-2 text-base">{station}{age}</h2>
              <button
                type="button"
                popoverTarget={reportId}
                popoverTargetAction="hide"
                aria-label="Close weather report"
                className="size-8 shrink-0 cursor-pointer rounded text-text-dim hover:bg-surface-2 hover:text-text"
              >
                ✕
              </button>
            </div>
            {focusedName && <p className="mb-1 text-sm">{focusedName}</p>}
            {nearby && (
              <p className="mb-2 text-xs text-accent-bright">
                Reporting station {nearby}. Conditions at {targetIdent} may differ.
              </p>
            )}
            <Conditions observation={focused} />
            <RecentMetars key={`metars-${focused.icao}`} latest={focused} history={weather.history} now={now} />
            <TafPanel key={`taf-${focused.icao}`} station={focused.icao} now={now} active={reportOpen} />
            {runways && <div className="mt-2 border-t border-border pt-3"><WindTable winds={runways} /></div>}
            <div className="mt-3 border-t border-border pt-3 text-xs leading-relaxed text-text-dim">
              METAR and TAF data from{" "}
              <a className="text-text underline underline-offset-2" href={briefingLinks.weather}
                target="_blank" rel="noreferrer">NOAA Aviation Weather Center</a>.
              {" "}Reports can be delayed. For a full U.S. briefing, visit{" "}
              <a className="text-text underline underline-offset-2" href={briefingLinks.flightService}
                target="_blank" rel="noreferrer">Flight Service</a>.
            </div>
          </section>
        </div>
      ) : <WeatherStatus {...weather} />}
      {tunedIdent && onPinChange && (
        <button
          type="button"
          aria-pressed={pinned}
          aria-label={`Pin weather to ${tunedIdent}`}
          title={pinned ? "Follow the selected airport or map center" : `Keep weather on ${tunedIdent} while listening`}
          onClick={() => onPinChange(!pinned)}
          className="flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded border border-border-strong px-2 text-xs hover:bg-surface-2 aria-pressed:border-accent aria-pressed:bg-accent-wash aria-pressed:text-accent-bright"
        >
          <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M5 2h10l-2 2v4l3 3v1H4v-1l3-3V4Z" fill={pinned ? "currentColor" : "none"} />
            <path d="M10 12v6" />
          </svg>
          <span className="hidden min-[400px]:inline">{pinned ? "Pinned" : "Pin"}</span>
          <span className="hidden font-mono min-[360px]:inline">{tunedIdent}</span>
        </button>
      )}
    </header>
  );
});
