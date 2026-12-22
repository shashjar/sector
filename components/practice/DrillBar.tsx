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
      <div className="mx-auto flex min-h-12 max-w-[65rem] flex-wrap items-center justify-between gap-x-2 px-2 text-xs sm:px-8 sm:text-sm">
        <span className="font-mono text-accent-bright">
          Drill · <span role="timer" aria-label="Time remaining">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>
        </span>
        <p role="status" className="min-w-0 flex-1 text-text-dim">
          {!seconds ? "Finish this decision at your pace." : paused ? <span className="sr-only sm:not-sr-only">Timer paused</span> : ""}
        </p>
        {seconds > 0 && (
          <button className="min-h-10 rounded px-1.5 hover:bg-surface-2" onClick={() => setPaused(!paused)}>
            {paused ? "Resume timer" : "Pause timer"}
          </button>
        )}
        <button className="min-h-9 rounded-lg border border-border-strong px-2 hover:bg-surface-2 sm:px-3" onClick={end}>End drill</button>
      </div>
    </div>
  );
}
