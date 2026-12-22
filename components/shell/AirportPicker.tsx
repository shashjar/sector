"use client";

import { feedsFor, isPublishedFrequency, type Feed } from "@/lib/feeds";
import { ShareMapButton } from "@/components/scope/ShareMap";
import type { AirportGuides } from "@/components/scope/useAirportGuides";
import { useContext } from "react";
import { NasrContext } from "@/components/NasrContext";
import { useNow } from "@/components/useNow";
import { cycleWarning } from "@/lib/nasr";
import { AirportSnapshot } from "@/components/ChartSources";
import { cycleAge } from "@/lib/chartAge";
import type { Frequency, LonLat } from "@/lib/airspace";
import { PracticeLink } from "./PracticeLink";
import { AirportReceivers, PublishedChannel } from "./AirportReceivers";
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
  const now = useNow(60_000);
  const warning = cycleWarning(cycle, now);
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

      <AirportReceivers ident={airport.ident} feeds={feeds} tunedMount={tunedMount} onTune={onTune} />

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
        {!!published?.length && !!feeds.length && <p className="mb-2 text-xs leading-snug text-text-dim">
          Select a highlighted frequency to listen. Mix includes other channels.
        </p>}
        {published?.length ? (
          <ul aria-label="FAA frequencies" className="flex flex-col gap-1.5">
            {published.map((frequency) => (
              <PublishedChannel key={`${frequency.type}-${frequency.mhz}`} frequency={frequency}
                feeds={feeds} tunedMount={tunedMount} onTune={onTune} />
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
        <p className="mt-1 text-xs text-text-dim">{cycleAge(cycle.start, cycle.end, now)}</p>
      </div>
      <p className="border-t border-border px-3 py-2.5 text-xs leading-relaxed text-text-dim">
        Airport and runway data from <AirportSnapshot />
      </p>
    </section>
  );
}
