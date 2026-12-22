"use client";

import { useNow } from "@/components/useNow";
import type { TunerState } from "@/components/scope/useTuner";
import { VolumeControl } from "./VolumeControl";

/**
 * Bottom region. The transport for the tuned feed, and it persists across
 * panning so moving the scope never drops audio.
 */
interface TunerBarProps {
  tuner: TunerState;
  onRecenter: () => void;
  panelControl?: React.ReactNode;
}

export function TunerBar({ tuner, onRecenter, panelControl }: TunerBarProps) {
  return (
    <footer className="flex shrink-0 flex-wrap items-center gap-x-1.5 gap-y-1 border-t border-border bg-surface px-2 pt-1.5 pb-[max(.375rem,env(safe-area-inset-bottom))] min-[720px]:flex-nowrap min-[720px]:gap-3 sm:px-4">
      {tuner.feed ? <Transport tuner={tuner} onRecenter={onRecenter} /> : <Idle />}

      <p className="ml-auto shrink-0 text-[0.7rem] leading-tight text-text-dim max-[420px]:hidden">
        <span className="hidden lg:inline">Audio via </span>
        <a
          href="https://www.liveatc.net"
          target="_blank"
          rel="noopener noreferrer"
          className="text-text-dim underline decoration-border underline-offset-2 hover:text-text"
        >
          LiveATC.net
        </a>
      </p>
      <div className="shrink-0 max-[420px]:ml-auto">{panelControl}</div>
    </footer>
  );
}

function Idle() {
  return (
    <div className="flex min-w-0 flex-1 items-baseline gap-2">
      <span className="shrink-0 text-[0.82rem] text-text-dim">No frequency tuned</span>
      <span className="hidden truncate text-[0.82rem] text-text-dim min-[750px]:inline">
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
    <>
      <div className="flex min-w-0 basis-full items-center gap-2 px-1 min-[720px]:basis-auto min-[720px]:px-0">
        <span className="flex shrink-0 items-center gap-1.5">
          <span
            className={`inline-block h-2 w-2 rounded-full ${state.dot}`}
            aria-hidden="true"
          />
          <span className={`font-mono text-[0.68rem] tracking-[0.06em] ${state.tone}`}>
            {state.text.toUpperCase()}
          </span>
        </span>
        <span className="min-w-0 truncate text-[0.82rem] text-text" title={tuner.feed?.label}>
          {tuner.feed?.label}
        </span>
        {elapsed !== null && tuner.status === "live" ? (
          <span className="tnum ml-auto shrink-0 text-xs text-text-dim">
            {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
          </span>
        ) : null}
        {tuner.status === "unavailable" || tuner.status === "blocked" ? (
          <button
            type="button"
            onClick={tuner.retry}
            className="ml-auto h-8 shrink-0 rounded px-1 text-xs font-medium text-accent hover:text-accent-bright"
          >
            {tuner.status === "blocked" ? "Start listening" : "Try again"}
          </button>
        ) : null}
      </div>

      <button
        type="button"
        onClick={tuner.stop}
        className="flex h-9 shrink-0 items-center gap-1.5 rounded border border-border-strong px-2.5 text-xs text-text hover:bg-surface-2"
      >
        <span aria-hidden="true" className="size-2 rounded-[1px] bg-current" />
        Stop
      </button>

      <VolumeControl volume={tuner.volume} setVolume={tuner.setVolume} />

      <button
        type="button"
        onClick={onRecenter}
        aria-label={`Recenter map on ${tuner.feed?.airport}`}
        className="flex h-9 shrink-0 items-center gap-1.5 rounded border border-border-strong px-2.5 text-xs text-accent hover:bg-accent-wash hover:text-accent-bright"
      >
        <svg aria-hidden="true" width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
          <circle cx="10" cy="10" r="6" />
          <path d="M10 1v5m0 8v5M1 10h5m8 0h5" />
        </svg>
        <span className="max-[360px]:hidden">Recenter</span>
      </button>
    </>
  );
}
