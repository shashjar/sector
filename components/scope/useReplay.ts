"use client";

import { useCallback, useEffect, useState } from "react";
import type { Transmission } from "./useSegmenter";

export interface Replay {
  playingId: string | null;
  toggle: (clip: Transmission) => void;
}

/** One active clip shared by the transcript and aircraft history. */
export function useReplay(clips: Transmission[], duckGain: GainNode | null): Replay {
  const [current, setCurrent] = useState<{ clip: Transmission; player: HTMLAudioElement } | null>(null);
  const active = current && clips.includes(current.clip) ? current : null;
  const duck = active !== null;

  useEffect(() => {
    if (!duckGain || !duck) return;
    // This dedicated gain is normally unity, independent of listening volume.
    duckGain.gain.setTargetAtTime(0.15, duckGain.context.currentTime, 0.01);
    return () => {
      duckGain.gain.setTargetAtTime(1, duckGain.context.currentTime, 0.05);
    };
  }, [duckGain, duck]);

  // Also stop on eviction, retune or unmount.
  useEffect(() => {
    if (!active) return;
    return () => active.player.pause();
  }, [active]);

  const toggle = useCallback((clip: Transmission) => {
    active?.player.pause();
    if (active?.clip === clip) {
      setCurrent(null);
      return;
    }

    // A late failure or pause from one clip cannot stop the next.
    const player = new Audio(clip.audioUrl);
    const clear = () => setCurrent((value) => value?.player === player ? null : value);
    player.onended = player.onpause = player.onerror = clear;
    setCurrent({ clip, player });
    void player.play().catch(clear);
  }, [active]);

  return { playingId: active?.clip.id ?? null, toggle };
}
