"use client";

import { useId, useRef, useState, useSyncExternalStore } from "react";
import type { AirportCollection } from "@/lib/airportIndex";
import type { TrafficFrames } from "./useTraffic";
import { TrafficFilterForm } from "./TrafficFilterForm";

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
    "Retrying every few seconds. Older positions fade out.",
  ],
  unconfigured: [
    "Traffic setup required",
    "Sector’s shared cache needs attention. Retrying in one minute.",
  ],
  "access-denied": [
    "Traffic access denied",
    "The provider refused Sector’s request. Retrying in one minute.",
  ],
  "rate-limited": [
    "Traffic feed cooling down",
    "The provider is limiting requests. Traffic will resume automatically; old contacts fade out while waiting.",
  ],
} as const;

export function TrafficControls({ traffic, labels, setLabels, airports }: {
  traffic: TrafficFrames;
  airports: AirportCollection;
  labels: boolean;
  setLabels: (value: boolean) => void;
}) {
  const id = useId();
  const popover = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const { status, count } = useSyncExternalStore(traffic.subscribe, traffic.getBadge, traffic.getBadge);
  const trails = useSyncExternalStore(traffic.subscribe, traffic.trailsEnabled, traffic.trailsEnabled);
  const filters = useSyncExternalStore(traffic.subscribe, traffic.getFilters, traffic.getFilters);
  const details = status === "ok" ? null : message[status];
  const summary = details?.[0] ?? (filters ? `${count} shown` : `${count} contact${count === 1 ? "" : "s"}`);
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        aria-label={`Aircraft display · ${summary}${filters ? " · Filtered" : ""}`}
        title="Aircraft display · labels, trails and filters"
        className="pointer-events-auto mr-auto flex min-h-8 min-w-0 max-w-xs cursor-pointer items-center gap-2 rounded border border-border-strong bg-surface/95 px-2 py-1.5 text-left text-xs text-text hover:bg-surface-2
          @min-[520px]:@max-[740px]:[@media(max-height:440px)]:absolute @min-[520px]:@max-[740px]:[@media(max-height:440px)]:right-0
          @min-[520px]:@max-[740px]:[@media(max-height:440px)]:-top-11 @min-[520px]:@max-[740px]:[@media(max-height:440px)]:max-w-[calc(100%-22rem)]"
      >
        <svg viewBox="0 0 16 16" width="15" height="15" stroke="currentColor" fill="none" aria-hidden="true"
          className={`shrink-0 ${trails || !labels || filters ? "text-accent-bright" : "text-text-dim"}`}>
          <path d="M1 5h3m4 0h7M1 11h7m4 0h3" /><circle cx="6" cy="5" r="2" /><circle cx="10" cy="11" r="2" />
        </svg>
        <span>
          <span className={details ? undefined : "font-mono text-[0.68rem] uppercase tracking-[0.1em]"}>{summary}</span>
          {filters && <span className="ml-1 text-[0.68rem] text-accent-bright">Filtered</span>}
          {details && (
            <span className="mt-0.5 hidden leading-snug text-text-dim @min-[580px]:[@media(min-height:441px)]:block">
              {details[1]}
            </span>
          )}
        </span>
      </button>
      <section id={id} popover="auto" aria-label="Aircraft display" ref={popover}
        onToggle={event => setOpen(event.newState === "open")}
        className="pointer-events-auto fixed inset-0 m-auto h-fit max-h-[92dvh] w-96 max-w-[94vw] scroll-py-16 overflow-y-auto overscroll-contain rounded-xl border border-border-strong bg-surface text-sm text-text shadow-xl backdrop:bg-black/40">
        <header className="sticky top-0 flex items-center justify-between border-b border-border bg-surface px-4 py-2">
          <h2 className="font-medium">Aircraft display</h2>
          <button type="button" popoverTarget={id} popoverTargetAction="hide" aria-label="Close aircraft display"
            className="h-9 rounded px-2 text-xs text-accent-bright hover:bg-surface-2">Close</button>
        </header>
        <div className="space-y-3 p-4">
          {details && <p className="text-xs leading-relaxed text-text-dim">
            <span className="block font-medium text-text">{details[0]}</span>
            {details[1]}
          </p>}
          <label className="flex min-h-10 cursor-pointer items-center gap-4">
            <span className="flex-1">Aircraft data blocks
              <span className="mt-1 block text-xs text-text-dim">Show callsign, altitude and speed. Zoom in to see more labels.</span>
            </span>
            <input type="checkbox" checked={labels} onChange={e => setLabels(e.target.checked)}
              className="size-4 shrink-0 cursor-pointer accent-accent" />
          </label>
          <label className="flex min-h-10 cursor-pointer items-center gap-4">
            <span className="flex-1">Aircraft trails
              <span className="mt-1 block text-xs text-text-dim">Show reported positions from the last minute. Older dots fade.</span>
            </span>
            <input type="checkbox" checked={trails} onChange={traffic.toggleTrails}
              className="size-4 shrink-0 cursor-pointer accent-accent" />
          </label>
        </div>
        {open && (
          <TrafficFilterForm airports={airports} filters={filters} apply={next => {
            traffic.setFilters(next);
            popover.current?.hidePopover();
          }} />
        )}
      </section>
    </>
  );
}
