"use client";

import {
  observationFreshness,
  skyWithoutCeiling,
  type FlightCategory,
  type Observation,
  type RunwayWind,
} from "@/lib/metar";
import type { WeatherState } from "@/components/scope/useWeather";

/** Matches the semantic tokens in globals.css. */
const CATEGORY_CLASS: Record<FlightCategory, string> = {
  VFR: "text-vfr",
  MVFR: "text-mvfr",
  IFR: "text-ifr",
  LIFR: "text-lifr",
  UNKNOWN: "text-text-faint",
};

const CATEGORY_DOT: Record<FlightCategory, string> = {
  VFR: "bg-vfr",
  MVFR: "bg-mvfr",
  IFR: "bg-ifr",
  LIFR: "bg-lifr",
  UNKNOWN: "bg-unknown",
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="flex items-baseline gap-1.5 whitespace-nowrap">
      <span className="label">{label}</span>
      <span className="tnum text-[0.82rem] text-text">{children}</span>
    </span>
  );
}

function wind(observation: Observation): string {
  if (observation.windSpeedKt === null) return "—";
  if (observation.windSpeedKt < 1) return "calm";
  const direction =
    observation.windDirDeg === null
      ? "variable"
      : String(Math.round(observation.windDirDeg)).padStart(3, "0");
  const gust =
    observation.windGustKt !== null ? `G${Math.round(observation.windGustKt)}` : "";
  return `${direction} @ ${Math.round(observation.windSpeedKt)}${gust}`;
}

function ceiling(observation: Observation): string {
  if (observation.ceilingFt !== null) {
    return `${observation.ceilingFt.toLocaleString()} ft`;
  }
  return skyWithoutCeiling(observation.clouds);
}

function runwayAdvice(favored: RunwayWind): string {
  const crosswind = Math.round(favored.crosswindKt);
  if (crosswind < 3) return "straight down the runway";
  if (crosswind >= 15) return `${crosswind} kt crosswind — strong`;
  return `${crosswind} kt crosswind`;
}

export function WeatherBar({ weather }: { weather: WeatherState }) {
  const { focused, focusedName, focusedRunway, status, now } = weather;
  const freshness = focused && observationFreshness(focused.observedAt, now);

  return (
    <header className="flex h-11 shrink-0 items-center gap-4 overflow-x-auto border-b border-border bg-surface px-4">
      <span className="shrink-0 font-mono text-[0.78rem] font-medium tracking-[0.22em] text-text">
        SECTOR
      </span>
      <div className="h-4 w-px shrink-0 bg-border" aria-hidden="true" />

      {focused && freshness !== "expired" ? (
        <Conditions
          observation={focused}
          name={focusedName}
          favored={focusedRunway}
          ageMin={Math.round((now - focused.observedAt) / 60_000)}
          stale={freshness === "stale"}
          failed={status === "unreachable"}
        />
      ) : (
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="text-[0.82rem] text-text-dim">
            {status === "unreachable"
              ? "Weather unavailable"
              : status === "loading"
                ? "Reading conditions"
                : "No reporting station in view"}
          </span>
          <span className="truncate text-[0.82rem] text-text-faint">
            {status === "unreachable"
              ? "The observation service is not responding. Retrying."
              : status === "loading"
                ? "Fetching the latest observations for this area."
                : "Not every field has a weather station. Pan toward a larger airport."}
          </span>
        </div>
      )}
    </header>
  );
}

function Conditions({
  observation,
  name,
  favored,
  ageMin,
  stale,
  failed,
}: {
  observation: Observation;
  name: string | null;
  favored: RunwayWind | null;
  ageMin: number;
  stale: boolean;
  failed: boolean;
}) {
  return (
    <div className="flex min-w-0 items-center gap-4">
      <span className="flex shrink-0 items-baseline gap-2">
        <span className="font-mono text-[0.82rem] text-text">{observation.icao}</span>
        {failed || stale ? (
          <span role="status" className="whitespace-nowrap text-[0.78rem] text-ifr">
            {failed && "Refresh failed · retrying"}
            {failed && stale && " · "}
            {stale && "Stale METAR"}
          </span>
        ) : (
          <span
            className={`flex items-center gap-1.5 font-mono text-[0.72rem] tracking-[0.1em] ${CATEGORY_CLASS[observation.category]}`}
          >
            <span
              className={`inline-block h-2 w-2 rounded-full ${CATEGORY_DOT[observation.category]}`}
              aria-hidden="true"
            />
            {observation.category}
          </span>
        )}
      </span>

      <Field label="Wind">{wind(observation)}</Field>
      <Field label="Vis">
        {observation.visibilitySm !== null ? `${observation.visibilitySm} SM` : "unknown"}
      </Field>
      <Field label="Ceil">{ceiling(observation)}</Field>

      {favored && !failed && !stale ? (
        <span className="flex items-baseline gap-1.5 whitespace-nowrap">
          <span className="label">Favors</span>
          <span className="tnum text-[0.82rem] text-text">RWY {favored.ident}</span>
          <span className="text-[0.78rem] text-text-dim">{runwayAdvice(favored)}</span>
        </span>
      ) : null}

      {observation.wxString ? (
        <Field label="Wx">{observation.wxString}</Field>
      ) : null}

      <span
        className={`shrink-0 whitespace-nowrap text-[0.75rem] ${stale ? "text-ifr" : "text-text-faint"}`}
        title={observation.raw}
      >
        {ageMin} min ago
      </span>

      {name ? (
        <span className="truncate text-[0.78rem] text-text-faint">{name}</span>
      ) : null}
    </div>
  );
}
