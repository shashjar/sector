import { useRef, useState } from "react";

import { BASEMAPS } from "@/lib/basemaps";
import { mapLinkUrl, type MapLink } from "@/lib/mapLink";

const ID = "share-map-view";

/** One popover, also reachable from the airport sheet on small maps. */
export function ShareMapButton({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      popoverTarget={ID}
      aria-label="Share map view"
      title="Share map view"
      className={`grid size-9 place-items-center rounded border border-border-strong bg-surface/95 text-text shadow hover:bg-surface-2 ${className}`}
    >
      <svg width="17" height="17" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 12V2M6 6l4-4 4 4M5 9H3v8h14V9h-2" />
      </svg>
    </button>
  );
}

function LinkOptions({ snapshot }: { snapshot: MapLink }) {
  const [airport, includeAirport] = useState(true);
  const [feed, includeFeed] = useState(true);
  const [result, setResult] = useState<{ url: string; message: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const { view } = snapshot;
  const url = mapLinkUrl(window.location, {
    view,
    airport: airport ? snapshot.airport : undefined,
    feed: feed ? snapshot.feed : undefined,
  });

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setResult({ url, message: "Link copied" });
    } catch {
      input.current?.focus();
      input.current?.select();
      setResult({ url, message: "Copy the selected link manually." });
    }
  }

  return (
    <>
      <p className="mt-1 text-xs leading-relaxed text-text-dim">
        Includes the map center, zoom and {BASEMAPS[view.basemap].label} layer.
      </p>
      <div className="my-2 text-[0.82rem]">
        {snapshot.airport && (
          <label className="flex min-h-9 cursor-pointer items-center gap-2">
            <input type="checkbox" checked={airport} className="size-4 accent-accent" onChange={(e) => includeAirport(e.target.checked)} />
            Open {snapshot.airport} airport details
          </label>
        )}
        {snapshot.feed && (
          <label className="flex min-h-9 cursor-pointer items-center gap-2">
            <input type="checkbox" checked={feed} className="size-4 accent-accent" onChange={(e) => includeFeed(e.target.checked)} />
            Offer {snapshot.feed.label} audio
          </label>
        )}
      </div>
      <p className="text-xs leading-relaxed text-text-dim">
        The radio stays off until the listener chooses to tune in. The link excludes clips and transcripts.
      </p>
      <input
        ref={input}
        type="text"
        aria-label="Map link"
        readOnly
        value={url}
        onFocus={(e) => e.currentTarget.select()}
        className="mt-3 h-9 w-full rounded border border-border-strong bg-scope-void px-2 font-mono text-xs"
      />
      <div className="mt-3 flex items-center gap-3">
        <button type="button" onClick={copy} className="h-9 shrink-0 rounded bg-accent-bright px-3 text-[0.82rem] font-medium text-bg hover:bg-accent">
          Copy link
        </button>
        <span role="status" className="text-xs text-text">{result?.url === url && result.message}</span>
      </div>
    </>
  );
}

export function ShareMap({ getSnapshot }: { getSnapshot: () => MapLink }) {
  const [snapshot, setSnapshot] = useState<MapLink | null>(null);
  return (
    <section
      popover="auto"
      id={ID}
      aria-label="Share map view"
      onBeforeToggle={(event) => setSnapshot(event.newState === "open" ? getSnapshot() : null)}
      className="fixed inset-0 m-auto h-fit max-h-[92dvh] w-[22rem] max-w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain rounded-lg border border-border-strong bg-surface p-4 text-text shadow-xl backdrop:bg-bg/60"
    >
      <header className="flex items-center justify-between">
        <h2 className="text-sm font-medium">Share map view</h2>
        <button type="button" popoverTarget={ID} popoverTargetAction="hide" aria-label="Close sharing" className="size-8 rounded hover:bg-surface-2">✕</button>
      </header>
      {snapshot && <LinkOptions snapshot={snapshot} />}
    </section>
  );
}
