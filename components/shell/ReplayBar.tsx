import { useEffect, useRef, useState } from "react";
import { REPLAY_SPEEDS, type Replay } from "@/components/scope/useReplay";
import type { Transmission } from "@/components/scope/useSegmenter";

/** Subscribe only while a clip is playing. Seeking should not redraw the map
 * or the list of cards, even while scrubbing a long transmission. */
function useProgress(player: Replay["player"]) {
  const [progress, setProgress] = useState<{ source: Replay["player"]; time: number } | null>(null);
  useEffect(() => {
    if (!player) return;
    function update() {
      if (player) setProgress({ source: player, time: player.currentTime });
    }
    const interval = setInterval(update, 80);
    return () => {
      clearInterval(interval);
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
    <div role="group" aria-label="Clip playback" className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-0.5 border-t border-border-strong bg-surface px-2 py-1.5">
      <div className="flex w-full items-center justify-between gap-1 @min-[530px]:w-auto @min-[530px]:gap-2">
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
      <div className="flex h-6 min-w-40 flex-1 items-center gap-2 px-1 @min-[530px]:min-w-0
        @min-[530px]:@max-[670px]:grid @min-[530px]:@max-[670px]:h-8 @min-[530px]:@max-[670px]:grid-rows-[20px_12px] @min-[530px]:@max-[670px]:gap-0">
        {/* React onChange also handles the range's final change event, which can
            carry the previous progress tick and undo the listener’s seek. */}
        <input aria-label="Seek within clip" type="range" min="0" max={clip.durationSec} step={0.05}
          value={time} aria-valuetext={`${time.toFixed(1)} of ${clip.durationSec.toFixed(1)} seconds`}
          onInput={(event) => replay.seek(clip, event.currentTarget.valueAsNumber)}
          className="h-6 w-full min-w-0 flex-1 cursor-pointer accent-accent" />
        <span className="tnum min-w-16 text-right text-[0.7rem] text-text-dim @min-[530px]:@max-[670px]:text-center">{time.toFixed(1)} / {clip.durationSec.toFixed(1)}s</span>
      </div>
      <ReplayMark key={clip.id} clip={clip} replay={replay} />
    </div>
  );
}

/** The clip key clears the offset on selection changes, including eviction.
 * Stopping playback leaves the same clip selected. */
function ReplayMark({ clip, replay }: { clip: Transmission; replay: Replay }) {
  const [offset, setOffset] = useState<number | null>(null);
  const mark = useRef<HTMLButtonElement>(null);
  const player = replay.playingId === clip.id ? replay.player : null;
  const label = offset === null ? "Mark" : "Move mark";

  function markHere() {
    if (!player) return;
    // Read the player on demand. The progress indicator can be a tick behind.
    const time = player.currentTime;
    if (Number.isFinite(time) && time >= 0 && time < clip.durationSec) setOffset(time);
  }

  return (
    <div className={`flex items-center gap-1 text-xs ${offset === null ? "" : "grow justify-between @min-[530px]:grow-0"}`}>
      <button type="button" ref={mark} onClick={markHere} aria-disabled={!player}
        aria-label={offset === null ? "Mark current position" : "Move mark to current position"}
        title={player ? `${label} at current position` : "Play the clip to mark a position"}
        className="flex h-8 min-w-8 items-center justify-center gap-1 rounded px-1.5 text-text hover:bg-surface-2 aria-disabled:text-text-faint">
        <svg aria-hidden="true" width="12" height="14" viewBox="0 0 12 14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
          <path d="M3 1h6L6 5z" fill="currentColor" />
          <path d="M6 5v8M1 8v4m2.5-3v3m5-3v3M11 8v4" />
        </svg>
        <span className={offset === null ? "" : "@min-[530px]:@max-[620px]:hidden"}>{label}</span>
      </button>
      <span className="sr-only" aria-live="polite">
        {offset !== null && `Marked at ${offset.toFixed(1)} seconds`}
      </span>
      {offset !== null && (
        <>
          <button type="button" className="tnum h-8 rounded border border-accent/60 px-2 text-accent-bright hover:bg-accent-wash"
            onClick={() => replay.seek(clip, offset)}>
            Play from {offset.toFixed(1)}s
          </button>
          <button type="button" aria-label="Clear replay mark"
            className="h-8 rounded px-2 text-text-dim hover:bg-surface-2 hover:text-text"
            onClick={() => { setOffset(null); mark.current?.focus(); }}>
            Clear
          </button>
        </>
      )}
    </div>
  );
}
