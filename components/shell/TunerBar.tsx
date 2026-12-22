"use client";

import { useNow } from "@/components/useNow";
import type { TunerState } from "@/components/scope/useTuner";

/**
 * Bottom region. The transport for the tuned feed, and it persists across
 * panning so moving the scope never drops audio.
 */
interface TunerBarProps {
  tuner: TunerState;
  onRecenter: () => void;
}

export function TunerBar({ tuner, onRecenter }: TunerBarProps) {
  return (
    <footer className="flex h-12 shrink-0 items-center justify-between gap-4 border-t border-border bg-surface px-4">
      {tuner.feed ? <Transport tuner={tuner} onRecenter={onRecenter} /> : <Idle />}

      <p className="shrink-0 text-[0.7rem] leading-tight text-text-faint">
        Audio via{" "}
        <a
          href="https://www.liveatc.net"
          target="_blank"
          rel="noopener noreferrer"
          className="text-text-dim underline decoration-border underline-offset-2 hover:text-text"
        >
          LiveATC.net
        </a>
      </p>
    </footer>
  );
}

function Idle() {
  return (
    <div className="flex min-w-0 items-baseline gap-2">
      <span className="text-[0.82rem] text-text-dim">No frequency tuned</span>
      <span className="truncate text-[0.82rem] text-text-faint">
        Search for an airport or browse receivers to listen
      </span>
    </div>
  );
}

const STATE_COPY: Record<
  TunerState["status"],
  { text: string; dot: string; tone: string }
> = {
  idle: { text: "Idle", dot: "bg-unknown", tone: "text-text-dim" },
  connecting: { text: "Connecting", dot: "bg-accent animate-pulse", tone: "text-text-dim" },
  live: { text: "Live", dot: "bg-vfr", tone: "text-text" },
  unavailable: { text: "Feed unavailable", dot: "bg-ifr", tone: "text-ifr" },
  blocked: { text: "Playback blocked", dot: "bg-ifr", tone: "text-ifr" },
  dropped: { text: "Reconnecting", dot: "bg-accent animate-pulse", tone: "text-accent" },
};

function Transport({ tuner, onRecenter }: TunerBarProps) {
  const now = useNow(1000);
  const state = STATE_COPY[tuner.status];

  const elapsed =
    now === 0 || tuner.tunedAt === null
      ? null
      : Math.max(0, Math.floor((now - tuner.tunedAt) / 1000));

  return (
    <div className="flex min-w-0 items-center gap-3">
      <button
        type="button"
        onClick={tuner.stop}
        className="shrink-0 rounded border border-border px-2 py-1 font-mono text-[0.68rem] uppercase tracking-[0.08em] text-text-dim hover:border-border-strong hover:text-text"
      >
        Stop
      </button>

      <span className="flex shrink-0 items-center gap-2">
        <span
          className={`inline-block h-2 w-2 rounded-full ${state.dot}`}
          aria-hidden="true"
        />
        <span className={`font-mono text-[0.72rem] tracking-[0.08em] ${state.tone}`}>
          {state.text.toUpperCase()}
        </span>
      </span>

      <span className="truncate font-mono text-[0.82rem] text-text">
        {tuner.feed?.label}
      </span>

      <button
        type="button"
        onClick={onRecenter}
        aria-label={`Recenter map on ${tuner.feed?.airport}`}
        className="flex shrink-0 items-center gap-1.5 rounded border border-border-strong px-2 py-1 font-mono text-[0.68rem] uppercase tracking-[0.08em] text-accent hover:bg-accent-wash hover:text-accent-bright"
      >
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
          <circle cx="10" cy="10" r="6" />
          <path d="M10 1v5m0 8v5M1 10h5m8 0h5" />
        </svg>
        Recenter
      </button>

      <span className="hidden shrink-0 text-[0.75rem] text-text-faint lg:inline">
        {tuner.feed?.positions}
      </span>

      {elapsed !== null && tuner.status === "live" ? (
        <span className="tnum shrink-0 text-[0.75rem] text-text-faint">
          {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
        </span>
      ) : null}

      {tuner.status === "unavailable" || tuner.status === "blocked" ? (
        <button
          type="button"
          onClick={tuner.retry}
          className="shrink-0 font-mono text-[0.68rem] uppercase tracking-[0.08em] text-accent hover:text-accent-bright"
        >
          {tuner.status === "blocked" ? "Start listening" : "Try again"}
        </button>
      ) : null}
    </div>
  );
}
