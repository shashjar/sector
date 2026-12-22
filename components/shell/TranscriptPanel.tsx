"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";

import { useTranscriptScroll } from "./useTranscriptScroll";

import type { Replay } from "@/components/scope/useReplay";
import type { SegmenterState } from "@/components/scope/useSegmenter";
import type { FlagClip, ManualTranscription, TranscriptEntry } from "@/components/scope/useTranscripts";
import type { TranscriptionMode } from "@/components/scope/useTranscriptionMode";
import type { TunerState } from "@/components/scope/useTuner";
import type { AircraftSelection } from "@/components/scope/useTraffic";
import { EMPTY_FILTER, filterTranscript, type TranscriptFilter } from "./filterTranscript";
import { LevelMeter } from "./LevelMeter";
import { ReplayBar } from "./ReplayBar";
import { PracticeLink } from "./PracticeLink";
import { readbackPairs } from "./readbacks";
import { TranscriptSearch } from "./TranscriptSearch";
import { TransmissionCard } from "./TransmissionCard";
import { usePreferences } from "./preferences";
import { SessionBookmarks, useBookmarks, type Bookmarks } from "./SessionBookmarks";

const pauseMessage: Partial<Record<TranscriptionMode, string>> = {
  unconfigured: "AI Gateway is not configured.",
  access_denied: "AI Gateway denied access.",
  unavailable: "Transcription is unavailable.",
  rate_limited: "Transcription rate limit reached.",
};

interface TranscriptPanelProps {
  onFlag: FlagClip;
  onListenFirstChange: (value: boolean) => void;
  manual?: ManualTranscription;
  startGuide?: () => void;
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
}

/** A stopped receiver retains its clips and search. A different feed
 * starts with an empty search and follows the latest transmission. */
export function TranscriptPanel(props: TranscriptPanelProps) {
  const mount = props.tuner.feed?.mount ?? props.segmenter.transmissions[0]?.mount;
  const bookmarks = useBookmarks(props.transcripts);
  return <ReceiverPanel key={mount} bookmarks={bookmarks} {...props} />;
}

function ReceiverPanel({
  startGuide,
  onFlag,
  bookmarks,
  onListenFirstChange,
  manual,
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
}: TranscriptPanelProps & { bookmarks: Bookmarks }) {
  const { transmissions, error } = segmenter;
  const { listenFirst } = usePreferences();
  const reason = pauseMessage[transcriptionMode];

  const queued = transmissions.filter((clip) => transcripts.get(clip.id)?.status === "queued").length;
  const searchButton = useRef<HTMLButtonElement>(null);
  const [filter, setFilter] = useState<TranscriptFilter | null>(null);
  const searchable = transmissions.some((clip) => transcripts.get(clip.id)?.raw);
  const pairs = useMemo(() => readbackPairs(transmissions, transcripts), [transmissions, transcripts]);
  const { clips, entries } = useMemo(
    () => filterTranscript(transmissions, transcripts, filter), [transmissions, transcripts, filter],
  );
  const hiddenReplay = replay.playingId && !entries.has(replay.playingId)
    ? transmissions.find((clip) => clip.id === replay.playingId) : null;
  const { listRef, onScroll, away, scrollToLatest, pauseFollow } = useTranscriptScroll(clips, entries, visible);

  return (
    <aside
      id="transmissions"
      aria-label="Transmissions"
      hidden={!visible}
      onKeyDown={(event) => {
        if (event.target instanceof Element && event.target.closest("dialog")) return;
        if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
        if (filter) {
          event.preventDefault();
          setFilter(null);
          searchButton.current?.focus();
        } else onClose?.();
      }}
      className={`${visible ? "flex" : "hidden"} ${overlay ? "absolute inset-0 z-30" : "w-[340px] border-l"} @container shrink-0 flex-col overflow-y-auto overscroll-contain border-border bg-surface`}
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
          {away ? (
            <button
              type="button"
              onClick={scrollToLatest}
              className="h-8 whitespace-nowrap rounded px-1 text-xs tracking-normal text-accent-bright hover:bg-surface-2"
            >
              <span>Latest<span className="hidden @min-[350px]:inline"> ↓</span></span>
            </button>
          ) : (
            <span className="tnum whitespace-nowrap">
              {filter ? "Search" : transmissions.length
                ? `${transmissions.length} ${transmissions.length === 1 ? "clip" : "clips"}`
                : tuner.worklet ? "Clips" : "Transmissions"}
            </span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-0.5 @min-[360px]:gap-1.5">
          <button
            type="button"
            aria-label="Listen first"
            aria-pressed={listenFirst}
            title="Listen first · Hide transcripts for listening practice"
            onClick={() => {
              setFilter(null);
              onListenFirstChange(!listenFirst);
            }}
            className="grid size-8 place-items-center rounded hover:bg-surface-2 aria-pressed:bg-accent-wash aria-pressed:text-accent-bright"
          >
            <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M2 12v-2a8 8 0 1 1 16 0v2" />
              <rect x="2" y="10" width="4" height="7" rx="1.5" /><rect x="14" y="10" width="4" height="7" rx="1.5" />
            </svg>
          </button>
          {!listenFirst && (searchable || filter) && (
            <button
              ref={searchButton}
              type="button"
              aria-expanded={!!filter}
              aria-label={filter ? "Close transcript search" : "Search transcript"}
              title={filter ? "Close search and clear filters" : "Search and filter the transcript"}
              onClick={() => setFilter(filter ? null : EMPTY_FILTER)}
              className="flex size-8 items-center justify-center rounded hover:bg-surface-2 aria-expanded:bg-accent-wash aria-expanded:text-accent-bright"
            >
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <circle cx="8" cy="8" r="5.5" />
                <path d="m12 12 5.5 5.5" />
              </svg>
            </button>
          )}
          <TranscribeSwitch mode={transcriptionMode} onChange={onTranscribingChange} />
          {tuner.worklet && visible ? <LevelMeter node={tuner.worklet} /> : null}
        </span>
      </div>

      {listenFirst && (
        <div className="flex shrink-0 items-center gap-2 border-b border-border bg-accent-wash px-3 py-1 text-xs">
          <strong className="font-medium text-accent-bright">Listen first</strong>
          <span>Self-check</span>
          <button type="button" className="ml-auto h-8 rounded px-1 underline underline-offset-2 hover:text-accent-bright"
            onClick={() => onListenFirstChange(false)}>Exit practice</button>
        </div>
      )}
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

      <SessionBookmarks bookmarks={bookmarks} clips={transmissions} replay={replay} />

      {filter && (
        <TranscriptSearch
          filter={filter}
          entries={transcripts}
          count={clips.length}
          total={transmissions.length}
          onChange={setFilter}
          onStopReplay={hiddenReplay ? () => replay.toggle(hiddenReplay) : undefined}
        />
      )}

      {clips.length > 0 ? (
        <ol
          ref={listRef}
          onScroll={onScroll}
          onFocusCapture={event => {
            if (event.target instanceof HTMLTextAreaElement) pauseFollow();
          }}
          className="flex min-h-12 flex-1 flex-col overflow-y-auto"
        >
          {clips.map((transmission) => (
            <TransmissionCard
              pair={pairs.get(transmission.id)}
              replay={replay}
              onFlag={onFlag}
              bookmarks={bookmarks}
              manual={manual}
              key={transmission.id}
              transmission={transmission}
              transcript={entries.get(transmission.id)}
              playing={replay.playingId === transmission.id}
              onToggle={replay.toggle}
              onSelectAircraft={onSelectAircraft}
            />
          ))}
        </ol>
      ) : filter && transmissions.length ? (
        <Empty title="No matching clips" body="Try different words or clear the filters." />
      ) : !tuner.feed ? (
        <Empty
          title="Nothing tuned"
          startGuide={startGuide}
          practice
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
      {visible && clips.length > 0 && !hiddenReplay && <ReplayBar clips={clips} replay={replay} />}
    </aside>
  );
}

function Empty({ title, body, practice, startGuide }: {
  title: string; body: string; practice?: boolean; startGuide?: () => void;
}) {
  return (
    <div className="flex min-h-20 flex-1 flex-col items-center justify-center-safe gap-2 overflow-auto px-6 py-3 text-center">
      <p className="text-[0.9rem] text-text-dim">{title}</p>
      <p className="text-[0.82rem] leading-relaxed text-text-faint">{body}</p>
      {startGuide && <button type="button" onClick={startGuide}
        className="min-h-10 shrink-0 rounded-md border border-border-strong px-4 text-[0.82rem] text-text hover:border-accent hover:text-accent-bright">
        Guide my first listen
      </button>}
      {practice && (
        <div className="mt-4 w-full max-w-72">
          <PracticeLink listening={false} />
          <Link href="/practice" prefetch={false} className="mt-1 inline-flex min-h-10 items-center gap-2 rounded text-[0.82rem] text-accent-bright hover:underline">
            All practice activities <span aria-hidden="true">→</span>
          </Link>
          <p className="mt-2 text-xs leading-relaxed text-text-dim">
            For study only. Traffic and weather can be delayed. Transcripts and runway suggestions may be wrong.
          </p>
        </div>
      )}
    </div>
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
