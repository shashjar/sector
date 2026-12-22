"use client";

import { feedsFor, isAirbandFrequency, type Feed } from "@/lib/feeds";
import type { Frequency } from "@/lib/airspace";

export interface SelectedAirport {
  ident: string;
  name: string;
}

interface AirportPickerProps {
  airport: SelectedAirport;
  frequencies: Frequency[];
  tunedMount: string | null;
  onTune: (feed: Feed) => void;
  onClose: () => void;
}

/**
 * What you can hear at an airport, and what is published there.
 */
export function AirportPicker({
  airport,
  frequencies,
  tunedMount,
  onTune,
  onClose,
}: AirportPickerProps) {
  const feeds = feedsFor(airport.ident);
  const tunable = frequencies.filter((frequency) => isAirbandFrequency(frequency.mhz));

  return (
    <section
      aria-label={`${airport.ident} airport details`}
      className="absolute bottom-3 left-3 z-10 max-h-[calc(100%-7rem)] w-72 max-w-[calc(100%-1.5rem)] overflow-y-auto rounded border border-border-strong bg-surface/95 backdrop-blur-sm"
    >
      <header className="sticky top-0 flex items-start justify-between gap-2 border-b border-border bg-surface px-3 py-2">
        <div className="min-w-0">
          <p className="font-mono text-[0.82rem] text-text">{airport.ident}</p>
          <p className="truncate text-[0.75rem] text-text-dim">{airport.name}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="shrink-0 px-1 font-mono text-[0.8rem] text-text-faint hover:text-text"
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

      {tunable.length > 0 ? (
        <div className="border-t border-border px-3 py-2">
          <p className="label mb-1.5">Published frequencies</p>
          <ul className="flex flex-col gap-0.5">
            {tunable.map((frequency) => (
              <li
                key={`${frequency.type}-${frequency.mhz}`}
                className="flex items-baseline justify-between gap-2 text-[0.78rem]"
              >
                <span className="truncate text-text-dim">{frequency.description}</span>
                <span className="tnum shrink-0 font-mono text-text">
                  {frequency.mhz.toFixed(3)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
