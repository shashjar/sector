"use client";

import {
  observationFreshness,
  skyWithoutCeiling,
  type FlightCategory,
  type Observation,
  type RunwayWind,
  type RunwayWinds,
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
  return `${direction} @ ${Math.round(observation.windSpeedKt)}${gust} kt`;
}

function ceiling(observation: Observation): string {
  if (observation.ceilingFt !== null) {
    return `${observation.ceilingFt.toLocaleString()} ft`;
  }
  return skyWithoutCeiling(observation.clouds);
}

function component(speed: number, gust: number | null): string {
  const peak = gust === null ? "" : `G${Math.abs(gust).toFixed(1)}`;
  return `${Math.abs(speed).toFixed(1)}${peak} kt`;
}

function along(end: RunwayWind): string {
  const speed = component(end.headwindKt, end.gustHeadwindKt);
  if (end.headwindKt === 0) return speed;
  return `${speed} ${end.headwindKt > 0 ? "headwind" : "tailwind"}`;
}

function across(end: RunwayWind): string {
  return component(end.crosswindKt, end.gustCrosswindKt);
}

function RunwayComponents({ winds, icao }: { winds: RunwayWinds; icao: string }) {
  const { ends, favored } = winds;
  const group = favored.length ? favored : ends;
  // Only use a shared summary when all the displayed values agree.
  const summaries = new Set(group.map((end) =>
    (end.headwindKt === 0 ? "" : along(end) + " · ") + across(end) + " crosswind",
  ));
  const summary = summaries.size === 1 ? [...summaries][0] : "View components";
  return (
    <>
      <button
        type="button"
        popoverTarget="runway-winds"
        className="flex shrink-0 items-baseline gap-1.5 whitespace-nowrap rounded px-1.5 py-1 text-[0.82rem] hover:bg-surface-2"
        title="Show wind components for every runway. Runway use is unknown."
      >
        {favored.length ? (
          <>
            <span className="label">Wind favors</span>
            <span className="tnum text-text">RWY {favored.map((end) => end.ident).join(" / ")}</span>
          </>
        ) : <span className="label">No wind preference</span>}
        <span className="tnum text-[0.78rem] text-text-dim">{summary}</span>
        <span aria-hidden="true" className="text-accent">▾</span>
      </button>
      <div
        id="runway-winds"
        popover="auto"
        className="fixed inset-x-0 top-12 bottom-auto mx-auto mt-0 max-h-[calc(100dvh-4rem)] max-w-[calc(100vw-1rem)] overflow-auto rounded-lg border border-border-strong bg-surface p-4 text-text shadow-xl"
      >
        <table className="tnum w-full whitespace-nowrap text-right text-[0.8rem]">
          <caption className="mb-3 text-left">
            <span className="font-mono">{icao}</span> · Wind components
            <span className="mt-1 block text-xs text-text-dim">
              Runway use unknown{ends.some((end) => end.gustHeadwindKt !== null) ? " · G = gust at reported wind direction" : ""}
            </span>
          </caption>
          <thead className="label">
            <tr>
              <th className="pb-2 text-left">Runway</th>
              <th className="pb-2 pl-4">Along</th>
              <th className="pb-2 pl-4">Crosswind</th>
            </tr>
          </thead>
          <tbody>
            {ends.map((end) => (
              <tr key={end.ident} className="border-t border-border">
                <th scope="row" className="py-1.5 text-left font-mono font-normal">
                  {end.ident}
                  {favored.includes(end) ? <span className="ml-2 font-sans text-xs text-accent-bright">Wind favored</span> : null}
                </th>
                <td className="pl-4">{along(end)}</td>
                <td className="pl-4">{across(end)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function WeatherBar({ weather }: { weather: WeatherState }) {
  const { focused, focusedName, focusedRunways, status, now } = weather;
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
          runways={focusedRunways}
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
  runways,
  ageMin,
  stale,
  failed,
}: {
  observation: Observation;
  name: string | null;
  runways: RunwayWinds | null;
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

      {runways && !failed && !stale ? (
        <RunwayComponents winds={runways} icao={observation.icao} />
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
