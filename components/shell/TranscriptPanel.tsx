"use client";

import { useCallback, useLayoutEffect, useRef } from "react";

import type { Replay } from "@/components/scope/useReplay";
import type { SegmenterState } from "@/components/scope/useSegmenter";
import type { TranscriptEntry } from "@/components/scope/useTranscripts";
import type { TunerState } from "@/components/scope/useTuner";
import type { AircraftSelection } from "@/components/scope/useTraffic";
import { TransmissionCard } from "./TransmissionCard";

const STICK_THRESHOLD_PX = 48;

/**
 * Right region of the app. One card per transmission, oldest at the top.
 */
export function TranscriptPanel({
  tuner,
  replay,
  onSelectAircraft,
  segmenter,
  transcripts,
  transcribing,
  onTranscribingChange,
}: {
  tuner: TunerState;
  replay: Replay;
  onSelectAircraft: (aircraft: AircraftSelection) => void;
  segmenter: SegmenterState;
  transcripts: Map<string, TranscriptEntry>;
  transcribing: boolean;
  onTranscribingChange: (transcribing: boolean) => void;
}) {
  const { transmissions, level, capturing, error } = segmenter;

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
  }, [transmissions.length]);

  return (
    <aside className="flex w-[340px] shrink-0 flex-col border-l border-border bg-surface">
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-border px-3">
        <span className="label truncate">Transmissions</span>
        <span className="flex shrink-0 items-center gap-2">
          <TranscribeSwitch value={transcribing} onChange={onTranscribingChange} />
          {tuner.feed ? <LevelMeter level={level} capturing={capturing} /> : null}
        </span>
      </div>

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
          body="Pick a feed from an airport on the scope. Transmissions appear here as they happen, split out one at a time."
        />
      ) : error ? (
        <Empty
          title="Cannot process audio"
          body={`The browser refused to build the audio graph: ${error}. Playback still works; splitting does not.`}
        />
      ) : (
        <Empty
          title="Listening"
          body="Nothing has been said yet."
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
      <span className="flex h-3 w-16 items-end overflow-hidden rounded-sm bg-surface-2">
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
  value,
  onChange,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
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
        Transcribe
      </span>
    </button>
  );
}
