"use client";

import { useCallback, useEffect, useState } from "react";
import type { Transmission } from "./useSegmenter";

export const REPLAY_SPEEDS = [0.5, 0.75, 1, 1.25] as const;
export type ReplaySpeed = typeof REPLAY_SPEEDS[number];

export interface Replay {
  playingId: string | null;
  selectedId: string | null;
  player: HTMLAudioElement | null;
  speed: ReplaySpeed;
  setSpeed: (speed: ReplaySpeed) => void;
  setPracticing: (active: boolean) => void;
  toggle: (clip: Transmission) => void;
  seek: (clip: Transmission, offset: number) => void;
}

/** Keep mutable media operations outside React state. */
function createPlayer(clip: Transmission, speed: ReplaySpeed, offset: number) {
  const audio = new Audio(clip.audioUrl);
  audio.defaultPlaybackRate = speed;
  audio.playbackRate = speed;
  if (offset > 0) audio.currentTime = offset;
  return {
    audio,
    setSpeed(value: number) { audio.playbackRate = value; },
    seek(time: number) { audio.currentTime = time; },
    dispose() {
      audio.onended = audio.onpause = audio.onerror = null;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    },
  };
}

/** One active clip shared by the transcript and aircraft history. */
export function useReplay(clips: Transmission[], duckGain: GainNode | null): Replay {
  const [speed, setSpeed] = useState<ReplaySpeed>(1);
  const [practicing, setPracticing] = useState(false);
  const [current, setCurrent] = useState<{ clip: Transmission; player: ReturnType<typeof createPlayer> | null } | null>(null);
  const selected = current && clips.includes(current.clip) ? current : null;
  if (current && !selected) setCurrent(null);
  const player = selected?.player ?? null;
  const gain = practicing ? 0 : player ? 0.15 : 1;

  useEffect(() => {
    if (!duckGain || gain === 1) return;
    // This dedicated gain is normally unity, independent of listening volume.
    duckGain.gain.setTargetAtTime(gain, duckGain.context.currentTime, 0.01);
    return () => {
      duckGain.gain.setTargetAtTime(1, duckGain.context.currentTime, 0.05);
    };
  }, [duckGain, gain]);

  useEffect(() => {
    player?.setSpeed(speed);
  }, [player, speed]);

  // Release the browser's decoder as well as pausing on eviction or retune.
  useEffect(() => {
    return player?.dispose;
  }, [player]);

  const play = useCallback((clip: Transmission, offset = 0) => {
    player?.audio.pause();
    const next = createPlayer(clip, speed, offset);

    // A late error, play rejection or pause cannot stop a different clip.
    const clear = () => setCurrent((value) => value?.player === next ? { clip, player: null } : value);
    next.audio.onended = next.audio.onpause = next.audio.onerror = clear;
    setCurrent({ clip, player: next });
    void next.audio.play().catch(clear);
  }, [player, speed]);

  const toggle = useCallback((clip: Transmission) => {
    if (player && selected?.clip === clip) {
      player.audio.pause();
      setCurrent({ clip, player: null });
    } else play(clip);
  }, [player, selected, play]);

  const seek = useCallback((clip: Transmission, offset: number) => {
    if (!Number.isFinite(offset)) return;
    const time = Math.min(Math.max(0, offset), clip.durationSec);
    if (player && selected?.clip === clip) player.seek(time);
    else play(clip, time);
  }, [player, selected, play]);

  return {
    playingId: selected?.player ? selected.clip.id : null,
    selectedId: selected?.clip.id ?? null,
    player: player?.audio ?? null, speed, setSpeed, setPracticing, toggle, seek,
  };
}
