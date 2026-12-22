import { useId } from "react";

import type { TunerState } from "@/components/scope/useTuner";

type Props = Pick<TunerState, "volume" | "setVolume">;

function Speaker({ level }: { level: number }) {
  return (
    <svg
      width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor"
      strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
    >
      <path d="M2 7h3l5-4v14l-5-4H2z" />
      {!level ? <path d="m13.5 8 4 4m0-4-4 4" /> : (
        <>
          <path d="M13 7a4.5 4.5 0 0 1 0 6" />
          {level > 50 && <path d="M15.5 4.5a8 8 0 0 1 0 11" />}
        </>
      )}
    </svg>
  );
}

export function VolumeControl({ volume, setVolume }: Props) {
  const id = useId();
  const { percent, muted } = volume;
  const level = muted ? 0 : percent;
  const description = `Live radio volume, ${muted ? "muted" : level + "%"}`;
  const action = muted ? "Unmute live radio" : "Mute live radio";
  const buttonClass = `grid size-9 shrink-0 place-items-center rounded border hover:bg-surface-2 ${
    muted ? "border-accent/60 text-accent-bright" : "border-border-strong text-text"
  }`;

  const controls = (
    <>
      <button
        type="button"
        aria-label={action}
        title={muted ? `Restore live radio to ${percent}%` : action}
        onClick={() => setVolume({ percent, muted: !muted })}
        className={buttonClass}
      >
        <Speaker level={level} />
      </button>
      <input
        type="range"
        min="0"
        max="100"
        aria-label="Live radio volume"
        aria-valuetext={muted ? "Muted" : level + "%"}
        title={description}
        value={level}
        onChange={(event) => {
          const next = event.currentTarget.valueAsNumber;
          setVolume({ percent: next || percent, muted: next === 0 });
        }}
        className="h-9 min-w-0 flex-1 cursor-pointer accent-accent lg:w-24 lg:flex-none"
      />
    </>
  );

  return (
    <>
      <div role="group" aria-label="Live radio" className="hidden shrink-0 items-center gap-2 lg:flex">
        {controls}
      </div>
      <button
        type="button"
        popoverTarget={id}
        aria-label={description}
        title={description}
        className={`${buttonClass} lg:hidden`}
      >
        <Speaker level={level} />
      </button>
      <section
        id={id}
        popover="auto"
        aria-label="Live radio controls"
        className="fixed inset-auto bottom-[calc(5.75rem+env(safe-area-inset-bottom))] left-2 m-0 w-60 max-w-[calc(100vw-1rem)] rounded-lg border border-border-strong bg-surface p-3 text-xs text-text shadow-xl min-[720px]:right-64 min-[720px]:bottom-[calc(3.25rem+env(safe-area-inset-bottom))] min-[720px]:left-auto lg:hidden"
      >
        <div className="flex items-center justify-between">
          <span className="font-medium">Live radio</span>
          <span className="tnum text-accent-bright">{muted ? "Muted" : level + "%"}</span>
        </div>
        <div className="mt-1 flex items-center gap-3">{controls}</div>
        <p className="mt-1 text-text-dim">Capture and replay are unaffected.</p>
      </section>
    </>
  );
}
