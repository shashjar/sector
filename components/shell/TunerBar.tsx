"use client";

import { useNow } from "@/components/useNow";
import type { SegmenterState } from "@/components/scope/useSegmenter";
import type { TunerState } from "@/components/scope/useTuner";
import type { Feed } from "@/lib/feeds";
import { VolumeControl } from "./VolumeControl";

/**
 * Bottom region. The transport for the tuned feed, and it persists across
 * panning so moving the scope never drops audio.
 */
interface TransportProps {
  tuner: TunerState;
  segmenter: SegmenterState;
  onRecenter: () => void;
}

interface TunerBarProps extends TransportProps {
  panelControl?: React.ReactNode;
  offeredFeed?: Feed | null;
  onListen?: (feed: Feed) => void;
  onDismissOffer?: () => void;
}

export function TunerBar({ tuner, segmenter, onRecenter, panelControl, offeredFeed, onListen, onDismissOffer }: TunerBarProps) {
  return (
    <footer className="flex shrink-0 flex-wrap items-center gap-x-1.5 gap-y-1 border-t border-border bg-surface px-2 pt-1.5 pb-[max(.375rem,env(safe-area-inset-bottom))] min-[720px]:flex-nowrap min-[720px]:gap-3 sm:px-4">
      {tuner.feed ? (
        <Transport tuner={tuner} segmenter={segmenter} onRecenter={onRecenter} />
      ) : offeredFeed && onListen && onDismissOffer ? (
        <div className="flex min-w-0 basis-full items-center gap-2 min-[720px]:basis-auto">
          <div className="mr-auto min-w-0 text-[0.82rem] leading-tight">
            <p className="text-[0.72rem] text-text-dim">Shared receiver · Off</p>
            <p className="truncate" title={offeredFeed.label}>{offeredFeed.label}</p>
          </div>
          <button type="button" onClick={() => onListen(offeredFeed)} aria-label={`Listen to ${offeredFeed.label}`}
            title="Start the radio with your current transcription settings"
            className="h-9 shrink-0 rounded border border-accent/60 bg-accent-wash px-3 text-xs font-medium text-accent-bright hover:border-accent">
            Listen
          </button>
          <button type="button" onClick={onDismissOffer} aria-label="Dismiss shared receiver"
            className="size-9 shrink-0 rounded text-sm hover:bg-surface-2">✕</button>
        </div>
      ) : <Idle />}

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

// Replay history outlives a stop. A retry keeps the same listening session,
// but tuning the same receiver again must start with a clean activity clock.
function speechActivity(tuner: TunerState, segmenter: SegmenterState, now: number) {
  const { feed, tunedAt } = tuner;
  if (!feed || tunedAt === null || !now) return null;
  const clip = segmenter.transmissions.findLast((entry) =>
    entry.mount === feed.mount && entry.receivedAt >= tunedAt && !entry.noisePaused);
  if (!clip) {
    if (segmenter.noisePaused) return "Steady noise detected";
    if (tuner.status !== "live") return null;
    return segmenter.error ? "Speech detection unavailable" : "No speech detected yet";
  }
  const seconds = Math.max(0, Math.floor((now - clip.receivedAt) / 1000));
  if (seconds < 2) return "Possible speech just now";
  const age = seconds < 60 ? `${seconds}s`
    : seconds < 3600 ? `${Math.floor(seconds / 60)}m` : `${Math.floor(seconds / 3600)}h`;
  return `Possible speech ${age} ago`;
}

function Transport({ tuner, segmenter, onRecenter }: TransportProps) {
  const now = useNow(1000);
  const state = STATE_COPY[tuner.status];
  const activity = speechActivity(tuner, segmenter, now);

  const elapsed =
    now === 0 || tuner.tunedAt === null
      ? null
      : Math.max(0, Math.floor((now - tuner.tunedAt) / 1000));

  return (
    <>
      {/* Keep the adjacent transport buttons still as the activity label changes. */}
      <div className="flex h-9 min-w-0 basis-full items-center gap-2 px-1 min-[720px]:basis-72 min-[720px]:px-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2 leading-tight">
            <span role="status" className="flex shrink-0 items-center gap-1.5">
              <span
                className={`inline-block h-2 w-2 rounded-full ${state.dot}`}
                aria-hidden="true"
              />
              <span className={`font-mono text-[0.68rem] tracking-[0.06em] ${state.tone}`}>
                {state.text.toUpperCase()}
                {tuner.backup && tuner.status === "live" && " · BACKUP"}
              </span>
            </span>
            <span className="truncate text-[0.82rem] text-text" title={tuner.feed?.label}>
              {tuner.feed?.label}
            </span>
          </div>
          {activity && (
            <p
              className="tnum mt-0.5 truncate text-[0.72rem] leading-tight text-text-dim"
              title="Estimated from captured audio. Noise can trigger detection. No transcript is required."
            >
              {activity}
            </p>
          )}
        </div>
        {elapsed !== null && tuner.status === "live" ? (
          <span className="tnum ml-auto shrink-0 text-xs text-text-dim" title="Time tuned">
            <span className="sr-only">Time tuned </span>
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
