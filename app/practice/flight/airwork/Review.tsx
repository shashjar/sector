import { useState } from "react";
import type { View } from "@/lib/practice/flight/airwork";
import type { FlightReview } from "../FlightRoom";
import { Trace } from "./Trace";
import { Compare } from "./Compare";
import { bearing, caption, feet, heading, key, primary, seconds } from "./common";

function Reflection() {
  const [note, write] = useState("");
  const [clearing, report] = useState("Not reported");
  const [show, reveal] = useState(false);
  return (
    <>
      <section className="space-y-2 text-sm">
        <h3 className={heading + " text-lg"}>What did you notice?</h3>
        <p className="text-text-dim">Your account stays here until you retry or leave. The simulation can’t verify a lookout.</p>
        {show ? (
          <div className="space-y-1 rounded-lg border border-border bg-surface p-3">
            <p className={caption}>Self-report</p>
            <p>Clearing plan · {clearing}</p>
            <p className="whitespace-pre-wrap">{note.trim() || "I’m unsure."}</p>
          </div>
        ) : (
          <>
            <label className="block">
              Clearing plan before entry
              <select className="mt-1 block min-h-[44px] w-full rounded-md border border-border-strong bg-surface px-2 text-base"
                value={clearing} onChange={event => report(event.currentTarget.value)}>
                <option>Not reported</option>
                <option>I described a plan</option>
                <option>I had a concern</option>
                <option>I skipped it</option>
              </select>
            </label>
            <label className="block">
              How did airspeed change? What did you do, and why stop here?
              <textarea className="mt-1 block w-full rounded-md border border-border-strong bg-surface p-2 text-base"
                autoComplete="off" spellCheck={false} maxLength={500} rows={3}
                value={note} onChange={event => write(event.currentTarget.value)} />
            </label>
            <button className={note.trim() ? primary : key} onClick={() => reveal(true)}>
              {note.trim() ? "Compare flights" : "I’m unsure · Show comparisons"}
            </button>
          </>
        )}
      </section>
      {show && <Compare />}
    </>
  );
}

export function Review({ seat, attemptNumber, previous }: FlightReview<View>) {
  const prior = previous.at(-1);
  return (
    <div className="max-w-3xl space-y-4">
      <h2 className={heading + " text-lg"}>Straight climb · Attempt {attemptNumber}</h2>
      {seat.stopped && <p className="text-accent-bright">{seat.stopped}. The trace ends at the last supported reading.</p>}
      <Trace view={seat} />
      {prior && <details className="rounded-lg border border-border px-3">
        <summary className="min-h-[44px] cursor-pointer content-center text-sm font-medium">Previous attempt · {seconds(prior.seat.point.tick)}
          {" "}· {feet(prior.seat.point.altitude)} ft · {bearing(prior.seat.point.heading)}M</summary>
        <div className="space-y-3 pb-3">
          <Trace view={prior.seat} />
        </div>
      </details>}
      <Reflection />
    </div>
  );
}
