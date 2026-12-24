import type { ComponentType } from "react";
import { exactClock as time } from "../FlightRoom";
import { receipt, type Stop, type Try } from "./Sequence";

export { Sequence } from "./Sequence";

function Contrast({ entry }: { entry: Try }) {
  const c = entry.comparison;
  if (!c) return null;
  const { work: w, saved } = c;
  return <div className="space-y-1">
    <p className="font-medium">Try {entry.attemptNumber} · {c.firstTower ? "Called" : "Stopped"} {time(c.tick)}</p>
    <p>{receipt(c)}</p>
    <p>{saved ? (saved.deferred ? "Deferred " : "Saved ") + time(saved.tick) + " · "
      + (saved.values.code || "No identifier") + (w.stale ? " · Superseded" : "") : "No saved copy"}</p>
    <p>{w.deferrals.length ? "Deferred · " + w.deferrals.map(d => d.reason || "Reason unknown").join(" / ")
      : "No deferral recorded"}</p>
    <p>{w.traffic === "resolved" ? "Traffic update received" : w.traffic === "open" ? "Traffic still open" :
      w.traffic === "pending" ? "Traffic call in progress" : w.traffic === "incomplete" ? "Traffic call incomplete" : "No completed traffic call"}</p>
    {entry.learning?.explanation && <p className="text-[#a8f4fb]">Next try · {entry.learning.explanation}</p>}
  </div>;
}

export function ComparisonList({ review, Attempt }: { review: Stop; Attempt: ComponentType<{ entry: Try }> }) {
  if (!review.previous.length) return null;
  return <section aria-label="Compare attempts" className="space-y-2 border-t border-border pt-4 text-sm [overflow-wrap:anywhere]">
    <h2 className="text-lg font-medium">What changed?</h2>
    <div className="grid gap-4 sm:grid-cols-2">
      <Contrast entry={review.previous.at(-1)!} />
      <Contrast entry={review} />
    </div>
    {review.previous.toReversed().map(p => <details key={p.attemptNumber} className="border-t border-border">
      <summary className="min-h-11 cursor-pointer py-3">Earlier attempt {p.attemptNumber}</summary>
      <Attempt entry={p} />
    </details>)}
  </section>;
}

const choices = ["Change when I listen", "Protect the working channel", "Choose a cue to resume", "Recheck a changed report", "Keep my plan open"];

export function NextTry({ review }: { review: Stop }) {
  if (!review.explain) return null;
  return <section className="space-y-2 border-t border-border pt-4 text-sm">
    <h2 className="text-lg font-medium">What could wait?</h2>
    <p>What would bring you back to it? Pick one change to compare on your next try.</p>
    <label className="flex flex-wrap items-center gap-2">My next try
      <select className="min-h-11 min-w-0 max-w-full rounded-md border border-border-strong bg-surface px-2"
        defaultValue={review.learning?.explanation ?? ""} onChange={event => review.explain?.(event.currentTarget.value)}>
        <option value="" disabled>Choose a focus · Optional</option>
        {choices.map(c => <option key={c}>{c}</option>)}
      </select>
    </label>
    <p className="text-xs text-text-dim">This choice stays in the comparison until you restart or leave. It never changes a control.</p>
  </section>;
}
