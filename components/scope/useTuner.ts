"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { Feed } from "@/lib/feeds";
import { playFeed, type Playback, type Receiver } from "./radio";
import { liveLevel, readVolume, saveVolume, type LiveVolume } from "./volume";

export interface TunerState extends Playback {
  feed: Feed | null;
  /** Time first tuned, across reconnects. */
  tunedAt: number | null;
  tune: (feed: Feed) => void;
  stop: () => void;
  retry: () => void;
  volume: LiveVolume;
  setVolume: (volume: LiveVolume) => void;
}

const IDLE: Playback = { worklet: null, duckGain: null, error: null, status: "idle" };

export function useTuner(): TunerState {
  const receiver = useRef<Receiver | null>(null);
  const [volume, setPreference] = useState(readVolume);
  const [feed, setFeed] = useState<Feed | null>(null);
  const [tunedAt, setTunedAt] = useState<number | null>(null);
  const [playback, setPlayback] = useState(IDLE);

  // Start Web Audio in the click handler so it has the user's playback permission.
  const connect = useCallback((target: Feed) => {
    receiver.current?.stop();
    receiver.current = playFeed(target, setPlayback, liveLevel(volume));
  }, [volume]);

  const setVolume = useCallback((next: LiveVolume) => {
    receiver.current?.setVolume(liveLevel(next));
    setPreference(next);
    saveVolume(next);
  }, []);

  const tune = useCallback((target: Feed) => {
    setFeed(target);
    setTunedAt(Date.now());
    connect(target);
  }, [connect]);

  const stop = useCallback(() => {
    receiver.current?.stop();
    receiver.current = null;
    setPlayback(IDLE);
    setFeed(null);
    setTunedAt(null);
  }, []);

  const retry = useCallback(() => {
    if (feed) connect(feed);
  }, [connect, feed]);

  useEffect(() => () => receiver.current?.stop(), []);

  return { feed, tunedAt, ...playback, tune, stop, retry, volume, setVolume };
}
