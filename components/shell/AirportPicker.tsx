"use client";

import { feedsFor, isPublishedFrequency, type Feed } from "@/lib/feeds";
import { ShareMapButton } from "@/components/scope/ShareMap";
import type { AirportGuides } from "@/components/scope/useAirportGuides";
import { useContext } from "react";
import { NasrContext } from "@/components/NasrContext";
import { useNow } from "@/components/useNow";
import { cycleWarning } from "@/lib/nasr";
import airportData from "@/public/data/airspace.meta.json";
import type { Frequency, LonLat } from "@/lib/airspace";
import { PracticeLink } from "./PracticeLink";
import { AirportRunways } from "./AirportRunways";
import { DistanceRings } from "./DistanceRings";
import { AirportProcedures } from "./AirportProcedures";
import { toggleFavorite, useSavedAirports } from "./savedAirports";

export interface SelectedAirport {
  ident: string;
  name: string;
}

interface AirportPickerProps {
  guides: AirportGuides;
  mapReady: boolean;
  hasClips: boolean;
  airport: SelectedAirport;
  elevation: number | null;
  position?: LonLat;
  frequencies: Frequency[] | null | undefined;
  tunedMount: string | null;
  onTune: (feed: Feed) => void;
  onClose: () => void;
}

/**
 * What you can hear at an airport, and what is published there.
 */
export function AirportPicker({
  guides,
  mapReady,
  hasClips,
  airport,
  elevation,
  position,
  frequencies,
  tunedMount,
  onTune,
  onClose,
}: AirportPickerProps) {
  const cycle = useContext(NasrContext);
  const frequencyData = cycle.frequencies;
  const warning = cycleWarning(cycle, useNow(60_000));
  const feeds = feedsFor(airport.ident);
  const published = frequencies?.filter(isPublishedFrequency);
  const favorite = useSavedAirports().favorites.includes(airport.ident);
  const favoriteLabel = favorite ? `Remove ${airport.ident} from favorites` : `Add ${airport.ident} to favorites`;

  return (
    <section
      aria-label={`${airport.ident} airport details`}
      className="absolute bottom-3 left-3 z-10 max-h-[calc(100%-4.25rem)] w-80 max-w-[calc(100%-1.5rem)] overscroll-contain overflow-y-auto rounded border border-border-strong bg-surface/95 backdrop-blur-sm"
    >
      <header className="sticky top-0 flex items-start justify-between gap-2 border-b border-border bg-surface px-3 py-2">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[0.82rem] text-text">{airport.ident}</p>
          <p className="line-clamp-2 text-[0.75rem] leading-snug text-text-dim">{airport.name}</p>
        </div>
        <button
          type="button"
          onClick={() => toggleFavorite(airport.ident)}
          aria-label={favoriteLabel}
          title={favoriteLabel}
          aria-pressed={favorite}
          className="grid size-9 shrink-0 place-items-center rounded text-text-dim hover:bg-surface-2 hover:text-accent aria-pressed:text-accent"
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" fill={favorite ? "currentColor" : "none"}>
            <path d="m12 2 3.1 6.5 7.1 1-5.1 5 .9 7-6-3.4-6 3.4 .9-7-5.1-5 7.1-1Z" />
          </svg>
        </button>
        {mapReady && <ShareMapButton className="shrink-0 @min-[640px]:hidden" />}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex size-9 shrink-0 items-center justify-center rounded text-sm text-text-dim hover:bg-surface-2 hover:text-text"
        >
          ✕
        </button>
      </header>

      <div className="px-3 py-2">
        <p className="label mb-1.5">Live audio</p>
        {feeds.length > 0 ? (
          <ul className="flex flex-col gap-1">
            {feeds.map((feed) => {
              const tuned = feed.mount === tunedMount;
              return (
                <li key={feed.mount}>
                  <button
                    type="button"
                    onClick={() => onTune(feed)}
                    aria-pressed={tuned}
                    className={`flex w-full items-baseline justify-between gap-2 rounded border px-2 py-1.5 text-left transition-colors ${
                      tuned
                        ? "border-accent bg-accent-wash text-accent"
                        : "border-border text-text hover:border-border-strong hover:bg-surface-2"
                    }`}
                  >
                    <span className="truncate text-[0.8rem]">{feed.label}</span>
                    <span className="shrink-0 font-mono text-[0.66rem] uppercase tracking-[0.08em] text-text-faint">
                      {tuned ? "tuned" : "listen"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-[0.78rem] leading-snug text-text-dim">
            No receiver here. Look for airports carrying an amber dot.
          </p>
        )}
      </div>

      {airport.ident === "KSQL" && (
        <div className="px-3 pb-3"><PracticeLink listening={!!tunedMount || hasClips} /></div>
      )}

      <AirportRunways ident={airport.ident} elevation={elevation} guides={mapReady ? guides : null} onClose={onClose} />
      {mapReady && position && (
        <DistanceRings airport={airport.ident} position={position} guides={guides} onClose={onClose} />
      )}
      <AirportProcedures ident={airport.ident} />

      <div className="border-t border-border px-3 py-3">
        <p className="label mb-2.5">Frequencies · MHz</p>
        {warning && <p className="mb-2 text-xs text-accent-bright">{warning} · Check current FAA frequencies.</p>}
        {published?.length ? (
          <ul className="flex flex-col gap-1.5">
            {published.map((frequency) => (
              <li
                key={`${frequency.type}-${frequency.mhz}`}
                className="flex items-baseline justify-between gap-2 text-[0.78rem]"
              >
                <span className="min-w-0 text-text-dim wrap-anywhere">{frequency.description}</span>
                <span className="tnum shrink-0 font-mono text-text">
                  {frequency.mhz.toFixed(3)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-text-dim" role="status">
            {frequencies === undefined ? "Loading frequencies…"
              : frequencies === null ? "Frequency list unavailable. Reopen this airport to retry."
                : "No matching FAA channels in this snapshot."}
          </p>
        )}
        <a href={frequencyData.url} className="mt-3 inline-block text-xs text-text-dim underline underline-offset-2 hover:text-text" target="_blank" rel="noreferrer">
          {frequencyData.source} · {frequencyData.effectiveDate}
        </a>
      </div>
      <p className="border-t border-border px-3 py-2.5 text-xs leading-relaxed text-text-dim">
        Airport and runway data from{" "}
        <a href="https://ourairports.com/data/" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-text">
          OurAirports
        </a>
        {" "}· downloaded <time dateTime={airportData.updatedAt}>{airportData.updatedAt.slice(0, 10)}</time>
      </p>
    </section>
  );
}
