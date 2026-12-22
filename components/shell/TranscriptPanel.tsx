"use client";

import { useCallback, useLayoutEffect, useRef } from "react";

import type { Replay } from "@/components/scope/useReplay";
import type { SegmenterState } from "@/components/scope/useSegmenter";
import type { TranscriptEntry } from "@/components/scope/useTranscripts";
import type { TranscriptionMode } from "@/components/scope/useTranscriptionMode";
import type { TunerState } from "@/components/scope/useTuner";
import type { AircraftSelection } from "@/components/scope/useTraffic";
import { TransmissionCard } from "./TransmissionCard";

const STICK_THRESHOLD_PX = 48;
const pauseMessage: Partial<Record<TranscriptionMode, string>> = {
  unconfigured: "AI Gateway is not configured.",
  unavailable: "Transcription is unavailable.",
  rate_limited: "Transcription rate limit reached.",
};

/**
 * Right region of the app. One card per transmission, oldest at the top.
 */
export function TranscriptPanel({
  visible = true,
  overlay = false,
  onClose,
  tuner,
  replay,
  onSelectAircraft,
  segmenter,
  transcripts,
  transcriptionMode,
  onTranscribingChange,
}: {
  visible?: boolean;
  overlay?: boolean;
  onClose?: () => void;
  tuner: TunerState;
  replay: Replay;
  onSelectAircraft: (aircraft: AircraftSelection) => void;
  segmenter: SegmenterState;
  transcripts: Map<string, TranscriptEntry>;
  transcriptionMode: TranscriptionMode;
  onTranscribingChange: (transcribing: boolean) => void;
}) {
  const { transmissions, level, capturing, error } = segmenter;
  const reason = pauseMessage[transcriptionMode];

  const queued = transmissions.filter((clip) => transcripts.get(clip.id)?.status === "queued").length;

  const listRef = useRef<HTMLOListElement | null>(null);
  /**
   * Whether to follow new arrivals.
   *
   * True while the user is at the bottom. Scrolling up to re-read something
   * turns it off, so a new transmission never yanks the view away mid-sentence
   * — and returning to the bottom turns it back on.
   */
  const stick = useRef(true);

  const onScroll = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    const distance = list.scrollHeight - list.scrollTop - list.clientHeight;
    stick.current = distance <= STICK_THRESHOLD_PX;
  }, []);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || !stick.current) return;
    list.scrollTop = list.scrollHeight;
  }, [transmissions.length, visible]);

  return (
    <aside
      id="transmissions"
      aria-label="Transmissions"
      hidden={!visible}
      onKeyDown={(event) => { if (event.key === "Escape") onClose?.(); }}
      className={`${visible ? "flex" : "hidden"} ${overlay ? "absolute inset-0 z-30" : "w-[340px] border-l"} shrink-0 flex-col border-border bg-surface`}
    >
      <div className="flex h-11 shrink-0 items-center justify-between gap-1 border-b border-border px-2">
        <span className="label flex min-w-0 items-center gap-1">
          <button
            type="button"
            aria-label="Hide transcript"
            onClick={onClose}
            className="flex size-8 shrink-0 items-center justify-center rounded text-text hover:bg-surface-2"
          >
            <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d={overlay ? "M4 4l12 12M16 4 4 16" : "M6 4l6 6-6 6"} />
            </svg>
          </button>
          <span className="truncate">Transmissions</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <TranscribeSwitch mode={transcriptionMode} onChange={onTranscribingChange} />
          {tuner.feed ? <LevelMeter level={level} capturing={capturing} /> : null}
        </span>
      </div>

      {reason ? (
        <div role="status" id="transcription-status" className="shrink-0 border-b border-border bg-accent-wash px-3 py-2 text-xs leading-relaxed text-text">
          <span className="font-medium text-accent-bright">Replay only</span> · {reason}
          <p className="text-text-dim">New clips stay on this device. Turn on Transcribe to try again.</p>
        </div>
      ) : null}

      {transcriptionMode === "enabled" && tuner.feed && segmenter.noisePaused && (
        <div role="status" className="shrink-0 border-b border-border bg-accent-wash px-3 py-2 text-xs leading-relaxed text-text">
          <span className="font-medium text-accent-bright">Steady noise detected · uploads paused</span>
          <p className="text-text-dim">Replay continues. New clips will upload automatically when speech returns.</p>
        </div>
      )}

      {queued > 0 ? (
        <div role="status" className="shrink-0 border-b border-border bg-accent-wash px-3 py-1.5 text-xs text-accent-bright">
          Transcription behind live audio · {queued} queued
        </div>
      ) : null}

      {transmissions.length > 0 ? (
        <ol
          ref={listRef}
          onScroll={onScroll}
          className="flex min-h-0 flex-1 flex-col overflow-y-auto"
        >
          {transmissions.map((transmission) => (
            <TransmissionCard
              key={transmission.id}
              transmission={transmission}
              transcript={transcripts.get(transmission.id)}
              playing={replay.playingId === transmission.id}
              onToggle={replay.toggle}
              onSelectAircraft={onSelectAircraft}
            />
          ))}
        </ol>
      ) : !tuner.feed ? (
        <Empty
          title="Nothing tuned"
          body="Open airport search to browse receivers, or pick an airport with an amber dot on the map."
        />
      ) : error ? (
        <Empty
          title="Cannot process audio"
          body={`The browser refused to build the audio graph: ${error}. Playback still works; splitting does not.`}
        />
      ) : tuner.status === "live" ? (
        <Empty title="Listening" body="The first captured transmission will appear here." />
      ) : (
        <Empty
          title={tuner.status === "unavailable" ? "Feed unavailable"
            : tuner.status === "blocked" ? "Playback blocked"
              : tuner.status === "dropped" ? "Reconnecting" : "Connecting"}
          body={tuner.status === "blocked" ? "Select Start listening to allow playback."
            : "Waiting for audio from " + tuner.feed.label + "."}
        />
      )}
    </aside>
  );
}

function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
      <p className="text-[0.9rem] text-text-dim">{title}</p>
      <p className="text-[0.82rem] leading-relaxed text-text-faint">{body}</p>
    </div>
  );
}

/**
 * A live level meter.
 */
function LevelMeter({ level, capturing }: { level: number; capturing: boolean }) {
  return (
    <span className="flex items-center gap-1.5" title={capturing ? "Receiving" : "Quiet"}>
      <span className="flex h-3 w-9 items-end overflow-hidden rounded-sm bg-surface-2">
        <span
          className={`h-full transition-[width] duration-100 ${capturing ? "bg-accent" : "bg-border-strong"}`}
          style={{ width: `${Math.round(level * 100)}%` }}
        />
      </span>
    </span>
  );
}

/**
 * Transcription on or off.
 */
function TranscribeSwitch({
  mode,
  onChange,
}: {
  mode: TranscriptionMode;
  onChange: (value: boolean) => void;
}) {
  const value = mode === "enabled";
  const checking = mode === "checking";
  return (
    <button
      type="button"
      role="switch"
      aria-label="Transcribe"
      aria-checked={value}
      disabled={checking}
      aria-describedby={pauseMessage[mode] ? "transcription-status" : undefined}
      onClick={() => onChange(!value)}
      title={
        value
          ? "Transcribe new clips and match traffic. Switch off to cancel pending requests and keep new clips local."
          : "Transmissions are captured for replay only — no transcription, no model calls. Click to resume."
      }
      className="flex items-center gap-1.5 rounded px-1 py-1 transition-colors hover:bg-surface-2"
    >
      <span
        className={`relative flex h-3.5 w-6 shrink-0 items-center rounded-full transition-colors ${
          value ? "bg-accent" : "bg-border-strong"
        }`}
      >
        <span
          className={`absolute h-2.5 w-2.5 rounded-full bg-surface transition-transform ${
            value ? "translate-x-[0.75rem]" : "translate-x-[0.125rem]"
          }`}
        />
      </span>
      <span className={`label ${value ? "text-text" : "text-text-faint"}`}>
        {checking ? "Checking…" : "Transcribe"}
      </span>
    </button>
  );
}
