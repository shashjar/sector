"use client";

import { useLayoutEffect, useMemo, useState } from "react";

import type { GroundedTransmission } from "@/lib/grounding";
import { groundTranscript } from "./groundTranscript";
import { withRecentCallsigns, type CallsignSuggestion } from "./recentCallsigns";
import type { Transmission } from "./useSegmenter";
import type { TranscriptionPause } from "./useTranscriptionMode";

const CONCURRENCY = 2;
const FAILURE_LIMIT = 3;
export const MAX_QUEUED = 8;

export type TranscriptStatus =
  | "queued"
  | "transcribing"
  | "grounding"
  | "done"
  | "failed"
  | "skipped"
  | "overflow";

export type TranscriptTurn = GroundedTransmission & {
  aircraftId?: string;
  suggestion?: CallsignSuggestion;
};

export interface TranscriptEntry {
  status: TranscriptStatus;
  raw?: string;
  grounded?: TranscriptTurn[];
  error?: string;
}

type Entries = Map<string, TranscriptEntry>;

/** One queue per listener. Only the current clip list may authorize new work. */
export function createTranscriptQueue(
  publish: (entries: Entries) => void,
  onPause: (reason: TranscriptionPause) => void,
) {
  const entries: Entries = new Map();
  const active = new Map<string, AbortController>();
  let waiting: Transmission[] = [];
  let failures = 0;
  let paused = false;

  function cancel(id: string, entry: TranscriptEntry) {
    active.get(id)?.abort();
    active.delete(id);
    if (entry.status === "grounding") entries.set(id, { status: "done", raw: entry.raw });
    else entries.set(id, { status: "skipped" });
  }

  function cancelPending() {
    waiting = [];
    for (const [id, entry] of entries) {
      if (active.has(id) || entry.status === "queued") cancel(id, entry);
    }
  }

  function pause(reason: TranscriptionPause) {
    // Stop dispatch synchronously, before React commits replay-only mode.
    paused = true;
    cancelPending();
    publish(new Map(entries));
    onPause(reason);
  }

  async function processClip(clip: Transmission, signal: AbortSignal): Promise<TranscriptEntry> {
    const audio = await fetch(clip.audioUrl, { signal });
    if (!audio.ok) return { status: "failed", error: "could not read the audio clip" };
    const blob = await audio.blob();
    // A completed read can race an abort. Check again at each upload boundary.
    signal.throwIfAborted();
    const response = await fetch("/api/transcribe", {
      method: "POST",
      headers: { "content-type": "audio/wav" },
      body: blob,
      signal,
    }).catch(() => null);
    const payload = await response?.json().catch(() => null);
    signal.throwIfAborted();
    if (!response?.ok || typeof payload?.text !== "string") {
      const status = response?.status;
      if (status === 429) pause("rate_limited");
      else if (status === 503) pause(payload?.code === "unconfigured" ? "unconfigured" : "unavailable");
      else if (status === 400 || status === 413 || status === 415) {
        failures = 0;
        return { status: "failed", error: "This clip cannot be transcribed. Replay is available." };
      } else if (++failures >= FAILURE_LIMIT) pause("unavailable");
      return { status: "failed", error: status === 504 ? "Transcription timed out." : "Transcription failed for this clip." };
    }

    failures = 0;
    const raw = payload.text.trim();
    if (!raw) return { status: "done", raw, grounded: [] };
    if (!clip.candidates) return { status: "done", raw, error: "Airport context unavailable for this clip" };
    entries.set(clip.id, { status: "grounding", raw });
    publish(new Map(entries));
    return groundTranscript(raw, clip.candidates, clip.mount, signal);
  }

  async function run(clip: Transmission, signal: AbortSignal) {
    let result: TranscriptEntry;
    try {
      result = await processClip(clip, signal);
    } catch {
      result = { status: "failed", error: "could not reach the transcription service" };
    }
    // Cancellation already released this slot. A late response must neither
    // overwrite a newer entry nor advance the queue a second time.
    if (signal.aborted) return;
    active.delete(clip.id);
    entries.set(clip.id, result);
    pump();
  }

  function pump() {
    while (active.size < CONCURRENCY && waiting.length) {
      const clip = waiting.shift()!;
      const controller = new AbortController();
      active.set(clip.id, controller);
      entries.set(clip.id, { status: "transcribing" });
      void run(clip, controller.signal);
    }
    publish(new Map(entries));
  }

  function sync(clips: Transmission[], enabled: boolean, mount: string | null) {
    if (!enabled) {
      failures = 0;
      paused = false;
    }
    // A retune commits before the segmenter's effect clears its old clips.
    const live = clips.filter((clip) => !mount || clip.mount === mount);
    const ids = new Set(live.map((clip) => clip.id));
    let changed = false;
    for (const [id, entry] of entries) {
      const removed = !ids.has(id);
      const disabled = !enabled && (active.has(id) || entry.status === "queued");
      if (!removed && !disabled) continue;

      cancel(id, entry);
      if (removed) entries.delete(id);
      changed = true;
    }

    // Rebuild in capture order. Completed, canceled and overflowed clips stay
    // in the replay list and never become eligible again on a later sync.
    waiting = [];
    for (const clip of live) {
      if (!entries.has(clip.id)) {
        changed = true;
        // Local noise protection is independent of service availability and
        // consent. Never resume old work when a clean clip arrives.
        if (clip.noisePaused) cancelPending();
        const eligible = enabled && !paused && !clip.replayOnly && !clip.noisePaused;
        entries.set(clip.id, { status: eligible ? "queued" : "skipped" });
      }
      if (entries.get(clip.id)?.status === "queued") waiting.push(clip);
    }

    if (!changed) return;
    const capacity = MAX_QUEUED + CONCURRENCY - active.size;
    while (waiting.length > capacity) {
      entries.set(waiting.shift()!.id, { status: "overflow" });
    }
    pump();
  }

  function dispose() {
    for (const controller of active.values()) controller.abort();
    active.clear();
    waiting = [];
    entries.clear();
  }

  return { sync, dispose };
}

export function useTranscripts(
  transmissions: Transmission[],
  enabled: boolean,
  mount: string | null,
  onPause: (reason: TranscriptionPause) => void,
): Entries {
  const [entries, setEntries] = useState<Entries>(new Map());
  const [queue] = useState(() => createTranscriptQueue(setEntries, onPause));

  // Invalidate work during the commit, before pending fetch callbacks can run.
  useLayoutEffect(() => queue.dispose, [queue]);
  useLayoutEffect(() => {
    queue.sync(transmissions, enabled, mount);
  }, [queue, transmissions, enabled, mount]);

  // Matching can finish out of order. Derive suggestions in capture order,
  // only when a clip or a result changes.
  return useMemo(() => withRecentCallsigns(transmissions, entries), [transmissions, entries]);
}
