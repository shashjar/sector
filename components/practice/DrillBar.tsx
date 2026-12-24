import { useEffect, useState } from "react";
import { drillSeconds, type Drill } from "@/lib/practice/drill";

export function DrillBar({ drill, setExpired, end }: {
  drill: Drill;
  setExpired: (expired: boolean) => void;
  end: () => void;
}) {
  const [paused, setPaused] = useState(false);
  const [seconds, setSeconds] = useState(drillSeconds);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      const ms = drill.remaining();
      setSeconds(Math.ceil(ms / 1000));
      if (!ms) setExpired(true);
      else if (!paused && !document.hidden) timer = setTimeout(refresh, Math.ceil(ms % 1000 || 1000));
    }
    function sync() {
      clearTimeout(timer);
      drill.setRunning(!paused && !document.hidden);
      refresh();
    }
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", sync);
      drill.setRunning(false);
    };
  }, [drill, paused, setExpired]);

  return (
    <div className="shrink-0 border-b border-border bg-surface">
      <div className="mx-auto flex min-h-[52px] max-w-[65rem] flex-wrap items-center justify-between gap-x-[6px] px-[8px] text-xs @2xl:px-8 @2xl:text-sm">
        <span className="font-mono text-accent-bright">
          <span className="@max-2xs:sr-only">Drill · </span>
          <span role="timer" aria-label="Time remaining">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>
        </span>
        <p role="status" className="min-w-0 flex-1 text-text-dim @max-2xs:text-center">
          {!seconds ? (
            <><span className="@max-2xs:sr-only">Finish this decision </span><span className="@max-2xs:inline-block @max-2xs:first-letter:uppercase">at your pace.</span></>
          ) : paused && <span className="sr-only @2xl:not-sr-only">Timer paused</span>}
        </p>
        {seconds > 0 && (
          <button className="min-h-[44px] rounded px-[6px] hover:bg-surface-2" onClick={() => setPaused(!paused)}>
            {paused ? "Resume" : "Pause"}<span className="@max-2xs:sr-only"> timer</span>
          </button>
        )}
        <button className="min-h-[44px] rounded-lg border border-border-strong px-[8px] hover:bg-surface-2 @2xl:px-3" onClick={end}>End drill</button>
      </div>
    </div>
  );
}
