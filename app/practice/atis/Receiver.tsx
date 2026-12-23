import { useState } from "react";
import type { usePracticeVoice } from "@/components/practice/usePracticeVoice";

export type Player = ReturnType<typeof usePracticeVoice>;

function Antenna() {
  return (
    <svg viewBox="0 0 44 44" width="44" height="44" fill="none" stroke="currentColor" strokeWidth="1.65"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-accent-bright">
      <circle cx="22" cy="16" r="2.4" fill="currentColor" />
      <path d="M16 10a8.5 8.5 0 0 0 0 12M28 10a8.5 8.5 0 0 1 0 12M12 6a14.2 14.2 0 0 0 0 20M32 6a14.2 14.2 0 0 1 0 20M15 38l7-22 7 22M17 33h10" />
    </svg>
  );
}

const step = "flex min-h-11 w-[44px] shrink-0 items-center justify-center rounded-lg border border-border-strong text-text hover:bg-surface-2 disabled:opacity-40";

export function Receiver({ player, lines }: { player: Player; lines: string[] }) {
  const { play, stop, line, error, slow, setSlow } = player;
  const playing = line !== null;
  // Null plays the entire report. Keep a selected line after it finishes so
  // a learner can replay the same phrase without revealing its text.
  const [selected, setSelected] = useState<number | null>(null);
  const position = line ?? selected;

  function playLine(index: number) {
    setSelected(index);
    play(index, true);
  }

  return (
    <section aria-label="Simulated broadcast" className="rounded-xl border border-border-strong bg-surface p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <Antenna />
        <div>
          <h2 className="text-lg font-medium text-[#edf3f8]">Juniper Field</h2>
          <p className="text-xs text-text-dim">Fictional airport · Device voice</p>
        </div>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <div className="flex flex-1 gap-1" aria-hidden="true">
          {lines.map((_, i) => <div key={i} className={"h-1 flex-1 rounded-sm " + (position !== null && i <= position ? "bg-accent-bright" : "bg-border-strong")} />)}
        </div>
        <span className="font-mono text-xs text-text-dim tnum">{position !== null ? position + 1 : 0} / {lines.length}</span>
      </div>
      <div className="mt-3 flex items-center gap-1.5">
        {selected !== null && (
          <button type="button" className={step} aria-label="Play previous line" disabled={selected === 0}
            onClick={() => playLine(selected - 1)}>
            <span aria-hidden="true">←</span>
          </button>
        )}
        <button type="button" onClick={() => playing ? stop() : selected === null ? play() : playLine(selected)}
          className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-accent-bright px-1 py-2 text-sm font-semibold text-bg hover:bg-[#ffcd68]">
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="currentColor" className="shrink-0">
            <path d={playing ? "M2 2h10v10H2z" : "M2 1v12l11-6z"} />
          </svg>
          {playing ? "Stop" : selected === null ? "Play ATIS" : "Play line " + (selected + 1)}
        </button>
        {selected !== null && (
          <button type="button" className={step} aria-label="Play next line" disabled={selected === lines.length - 1}
            onClick={() => playLine(selected + 1)}>
            <span aria-hidden="true">→</span>
          </button>
        )}
      </div>
      <div className="mt-1 flex flex-wrap justify-between gap-x-3 text-sm">
        <label className="flex min-h-11 items-center gap-2">
          <input className="size-4 shrink-0 accent-accent" type="checkbox" checked={selected !== null}
            onChange={event => {
              stop();
              setSelected(event.target.checked ? line ?? 0 : null);
            }} />
          One line at a time
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input className="size-4 accent-accent" type="checkbox" disabled={playing} checked={slow} onChange={event => setSlow(event.target.checked)} />
          Slower
        </label>
      </div>
      {error && <p role="status" className="mt-3 text-sm text-accent-bright">{error}</p>}
      <details className="text-sm">
        <summary className="min-h-11 cursor-pointer py-3 text-text-dim hover:text-text">Broadcast text</summary>
        <p className="leading-6">{lines.map((text, i) => (
          <span key={i} className={i === line ? "bg-accent-wash text-accent-bright" : ""}>{text} </span>
        ))}</p>
      </details>
    </section>
  );
}
