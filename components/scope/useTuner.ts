"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { Feed } from "@/lib/feeds";
import { playFeed, type Playback } from "./radio";

export interface TunerState extends Playback {
  feed: Feed | null;
  /** Time first tuned, across reconnects. */
  tunedAt: number | null;
  tune: (feed: Feed) => void;
  stop: () => void;
  retry: () => void;
}

const IDLE: Playback = { worklet: null, error: null, status: "idle", transport: "direct" };

export function useTuner(): TunerState {
  const disconnect = useRef<(() => void) | null>(null);
  const [feed, setFeed] = useState<Feed | null>(null);
  const [tunedAt, setTunedAt] = useState<number | null>(null);
  const [playback, setPlayback] = useState(IDLE);

  // Start Web Audio in the click handler so it has the user's playback permission.
  const connect = useCallback((target: Feed) => {
    disconnect.current?.();
    disconnect.current = playFeed(target, setPlayback);
  }, []);

  const tune = useCallback((target: Feed) => {
    setFeed(target);
    setTunedAt(Date.now());
    connect(target);
  }, [connect]);

  const stop = useCallback(() => {
    disconnect.current?.();
    disconnect.current = null;
    setPlayback(IDLE);
    setFeed(null);
    setTunedAt(null);
  }, []);

  const retry = useCallback(() => {
    if (feed) connect(feed);
  }, [connect, feed]);

  useEffect(() => () => disconnect.current?.(), []);

  return { feed, tunedAt, ...playback, tune, stop, retry };
}
