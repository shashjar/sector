"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";

import type { CandidateSet } from "@/lib/candidates";
import { createNoiseGuard } from "@/lib/noise";
import { encodeWav } from "@/lib/wav";

/** How many transmissions to keep. Older clips are revoked, not just dropped. */
const MAX_TRANSMISSIONS = 60;

export interface Transmission {
  id: string;
  /** When the transmission ended, which is when we learned about it. */
  receivedAt: number;
  durationSec: number;
  /** Object URL for replay. Revoked when the clip falls off the end. */
  audioUrl: string;
  /** Feed this came from, so a retune does not mix two fields together. */
  mount: string;
  /** Keep clips touching replay-only audio local even across batched updates. */
  replayOnly: boolean;
  /** Captured during a sustained-noise pause. Still available for local replay. */
  noisePaused?: boolean;
  /** Changes on retune, stop/start or a new transcription opt-in. */
  captureRevision?: number | null;
  /** Frozen on receipt, before another poll, retune or React batch. */
  candidates: CandidateSet | null;
  /** Why capture stopped — a stuck mic reads differently from a normal end. */
  reason: "silence" | "max-length";
}

export interface SegmenterState {
  transmissions: Transmission[];
  noisePaused?: boolean;
  /** Smoothed level, 0 to 1, for the meter. */
  level: number;
  /** True while a transmission is in progress. */
  capturing: boolean;
  /** Set when the audio graph could not be built at all. */
  error: string | null;
}

interface WorkletMessage {
  type: "transmission" | "level" | "open";
  revision?: number | null;
  samples?: Float32Array;
  sampleRate?: number;
  durationSec?: number;
  reason?: "silence" | "max-length";
  value?: number;
  open?: boolean;
}

/**
 * Split the tuned feed into individual transmissions.
 */
export function useSegmenter(
  node: AudioWorkletNode | null,
  mount: string | null,
  error: string | null,
  transcribing: boolean,
  getCandidates: (clip: Pick<Transmission, "mount" | "receivedAt">) => CandidateSet | null,
): SegmenterState {
  // A queued message can arrive after the listener turns transcription off
  // and back on. Each opt-in permits only audio captured in that period.
  const revision = useRef(0);
  useLayoutEffect(() => {
    if (!node) return;
    revision.current++;
    node.port.postMessage({ type: "transcription", revision: transcribing ? revision.current : null });
  }, [node, transcribing]);

  const snapshot = useEffectEvent((clip: Pick<Transmission, "mount" | "receivedAt">, captured?: number | null) => {
    const replayOnly = !transcribing || captured !== revision.current;
    return {
      replayOnly,
      captureRevision: replayOnly ? null : captured,
      candidates: replayOnly ? null : getCandidates(clip),
    };
  });
  const [transmissions, setTransmissions] = useState<Transmission[]>([]);
  const [noisePaused, setNoisePaused] = useState(false);
  const [level, setLevel] = useState(0);
  const [capturing, setCapturing] = useState(false);
  const urlsRef = useRef<string[]>([]);
  const counter = useRef(0);
  /** The feed the clips on screen came from, which outlives its connection. */
  const heldMount = useRef<string | null>(null);

  useEffect(() => {
    if (!mount) return;

    /*
     * Only a change of frequency invalidates what is on screen.
     */
    if (heldMount.current !== null && heldMount.current !== mount) {
      for (const url of urlsRef.current) URL.revokeObjectURL(url);
      urlsRef.current = [];
      setTransmissions([]);
    }
    heldMount.current = mount;

    if (!node) return;
    const observeNoise = createNoiseGuard();
    const receive = (event: MessageEvent<WorkletMessage>) => {
      const message = event.data;

      if (message.type === "level") {
        setLevel(Math.min(1, (message.value ?? 0) * 12));
        setCapturing(Boolean(message.open));
        return;
      }

      if (message.type === "open") {
        setCapturing(true);
        return;
      }

      if (message.type !== "transmission" || !message.samples) return;

      const receivedAt = Date.now();
      const sampleRate = message.sampleRate ?? node.context.sampleRate;
      const reason = message.reason ?? "silence";
      const noisy = observeNoise(message.samples, sampleRate, receivedAt, reason);
      setNoisePaused(noisy);
      const url = URL.createObjectURL(encodeWav(message.samples, sampleRate));
      urlsRef.current.push(url);
      if (urlsRef.current.length > MAX_TRANSMISSIONS) {
        URL.revokeObjectURL(urlsRef.current.shift()!);
      }
      const clip: Transmission = {
        id: `${mount}-${++counter.current}`,
        receivedAt,
        ...snapshot({ mount, receivedAt }, noisy ? null : message.revision),
        noisePaused: noisy,
        durationSec: message.durationSec ?? 0,
        audioUrl: url,
        mount,
        reason,
      };
      setTransmissions((previous) => [...previous, clip].slice(-MAX_TRANSMISSIONS));
    };

    node.port.addEventListener("message", receive);
    node.port.start();
    return () => {
      node.port.removeEventListener("message", receive);
      setNoisePaused(false);
      setCapturing(false);
      setLevel(0);
    };
  }, [node, mount]);

  useEffect(() => {
    const urls = urlsRef;
    return () => {
      for (const url of urls.current) URL.revokeObjectURL(url);
      urls.current = [];
    };
  }, []);

  return { transmissions, level, capturing, noisePaused, error };
}
