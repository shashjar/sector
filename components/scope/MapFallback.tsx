"use client";

import { useEffect } from "react";

export type MapStatus = "loading" | "ready" | "unavailable";
export type MapFailure = "webgl" | "startup";

/** react-maplibre mounts children only when the map exists. The ref is
 * attached before effects run. Its load event can wait on remote tiles,
 * which should never prevent weather and traffic from polling. */
export function MapReady({ onStatus }: { onStatus: (status: MapStatus) => void }) {
  useEffect(() => { onStatus("ready"); }, [onStatus]);
  return null;
}

export function MapFallback({ reason, onRetry }: { reason: MapFailure; onRetry: () => void }) {
  return (
    <div className="flex h-full overflow-y-auto px-4 pt-14 pb-2">
      <div className="m-auto max-w-sm items-center gap-5 text-center [@media(max-height:440px)]:flex [@media(max-height:440px)]:max-w-xl [@media(max-height:440px)]:text-left">
        <svg viewBox="0 0 32 32" className="mx-auto mb-3 size-10 text-text-dim [@media(max-height:440px)]:hidden" aria-hidden="true"
          stroke="currentColor" fill="none" strokeWidth="1.4" strokeLinejoin="round">
          <path d="m3 7 9-4 9 4 8-4v22l-8 4-9-4-9 4Z M12 3v22 M21 7v22" />
          <circle cx="24" cy="23" r="7" className="fill-scope-void stroke-accent" />
          <path d="M24 19v5m0 1.5V27" className="stroke-accent" />
        </svg>
        <div role="status">
          <h2 className="text-base font-medium">Map unavailable</h2>
          <p className="mt-2 text-sm leading-snug text-text-dim">
            {reason === "webgl"
              ? "WebGL couldn’t start. Check that graphics acceleration is enabled in your browser, or try another browser."
              : "The map couldn’t start. Check your connection and try again."}
          </p>
          <p className="mt-2 text-sm leading-snug">You can still search airports and listen to receivers.</p>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded border border-accent/50 bg-accent-wash px-4 text-sm font-medium text-accent-bright hover:border-accent [@media(max-height:440px)]:mt-0"
        >
          <svg viewBox="0 0 20 20" className="size-4" aria-hidden="true" stroke="currentColor" fill="none" strokeWidth="1.6">
            <path d="M3 9a7 7 0 1 1 1.5 5M3 3v6h6" />
          </svg>
          Retry map
        </button>
      </div>
    </div>
  );
}
