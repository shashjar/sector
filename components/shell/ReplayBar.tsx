import { useEffect, useState } from "react";
import { REPLAY_SPEEDS, type Replay } from "@/components/scope/useReplay";
import type { Transmission } from "@/components/scope/useSegmenter";

/** Subscribe only while a clip is playing. Seeking should not redraw the map
 * or the list of cards, even while scrubbing a long transmission. */
function useProgress(player: HTMLAudioElement | null) {
  const [progress, setProgress] = useState<{ source: HTMLAudioElement; time: number } | null>(null);
  useEffect(() => {
    if (!player) return;
    function update() {
      if (player) setProgress({ source: player, time: player.currentTime });
    }
    const interval = setInterval(update, 80);
    player.addEventListener("seeking", update);
    return () => {
      clearInterval(interval);
      player.removeEventListener("seeking", update);
    };
  }, [player]);
  return progress && progress.source === player ? progress.time : 0;
}

const button = "grid size-8 shrink-0 place-items-center rounded hover:bg-surface-2 disabled:text-border-strong";

export function ReplayBar({ clips, replay }: { clips: Transmission[]; replay: Replay }) {
  const position = clips.findIndex((clip) => clip.id === replay.selectedId);
  const index = position < 0 ? clips.length - 1 : position;
  const clip = clips[index];
  const playing = clip?.id === replay.playingId;
  const time = useProgress(playing ? replay.player : null);
  if (!clip) return null;

  const stamp = new Date(clip.receivedAt).toISOString().slice(11, 19);
  return (
    <div role="group" aria-label="Clip playback" className="shrink-0 border-t border-border-strong bg-surface px-2 py-1.5 @min-[530px]:flex @min-[530px]:items-center @min-[530px]:gap-4">
      <div className="flex items-center justify-between gap-1 @min-[530px]:gap-3">
        <div className="flex shrink-0 items-center gap-0.5">
          <button type="button" className={button} disabled={!index} aria-label="Previous clip" title="Previous clip"
            onClick={() => replay.toggle(clips[index - 1])}>
            <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path d="M2 2h2v12H2zM14 2L5 8l9 6z" />
            </svg>
          </button>
          <button type="button" aria-label={playing ? "End selected clip" : "Play selected clip"}
            className={button + " border border-accent/60 text-accent-bright"} onClick={() => replay.toggle(clip)}>
            <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path d={playing ? "M3 3h10v10H3z" : "M4 2l10 6L4 14z"} />
            </svg>
          </button>
          <button type="button" className={button} disabled={index === clips.length - 1}
            aria-label="Next clip" title="Next clip" onClick={() => replay.toggle(clips[index + 1])}>
            <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path d="M12 2h2v12h-2zM2 2l9 6-9 6z" />
            </svg>
          </button>
        </div>
        <span className="tnum text-center font-mono text-[0.7rem] text-text-dim" title={`Clip ${index + 1} of ${clips.length} · UTC`}>
          {stamp}Z
        </span>
        <select aria-label="Replay speed" value={replay.speed}
          onChange={(event) => {
            const speed = REPLAY_SPEEDS.find((value) => String(value) === event.target.value);
            if (speed) replay.setSpeed(speed);
          }}
          className="h-8 rounded border border-border-strong bg-surface px-1 text-xs text-text">
          {REPLAY_SPEEDS.map((speed) => <option key={speed} value={speed}>{speed}×</option>)}
        </select>
      </div>
      <div className="flex h-6 flex-1 items-center gap-2 px-1">
        <input aria-label="Seek within clip" type="range" min="0" max={clip.durationSec} step={0.05}
          value={time} aria-valuetext={`${time.toFixed(1)} of ${clip.durationSec.toFixed(1)} seconds`}
          onChange={(event) => replay.seek(clip, event.currentTarget.valueAsNumber)}
          className="h-6 min-w-0 flex-1 cursor-pointer accent-accent" />
        <span className="tnum min-w-16 text-right text-[0.7rem] text-text-dim">{time.toFixed(1)} / {clip.durationSec.toFixed(1)}s</span>
      </div>
    </div>
  );
}
