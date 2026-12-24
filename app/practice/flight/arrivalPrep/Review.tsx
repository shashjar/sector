import { mhz } from "@/lib/practice/avionics";
import { items, labels, line, type Comparison, type Seat } from "@/lib/practice/flight/arrivalPrep";
import { ComparisonList, NextTry, Sequence } from "../workload";
import { exactClock as clock, type FlightReview } from "../FlightRoom";
import { Reception } from "./Channel";
import { Record } from "./Pad";

function time(tick: number | null) { return tick === null ? "—" : clock(tick); }

function Evidence({ c }: { c: Comparison }) {
  const { current, heard, saved } = c;
  const plan = saved?.plan;
  const stale = c.work.stale;
  const named = heard[0] !== null;
  const timing = [
    ["ATIS tuned", c.firstTuned], ["Selected for RX", c.firstMonitor],
    ["First whole line", c.firstReceived], ["Tower staged", c.firstStaged],
  ] as const;
  return <div className="grid min-w-0 gap-4 border-t border-border pt-4 text-sm lg:grid-cols-2 lg:gap-8">
    <dl className="col-span-full grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-3">
      {timing.map(([label, tick]) => <div key={label} className="min-w-0">
        <dt className="text-xs text-text-dim">{label}</dt><dd className="font-mono">{time(tick)}</dd>
      </div>)}
    </dl>
    <section className="@container min-w-0 rounded-lg border border-border-strong bg-surface p-3">
      <h3 className="text-base font-medium">At {c.firstTower ? "first Tower call" : "stop"} · {clock(c.tick)}</h3>
      <p className="mt-1 text-text-dim">Destination issued {current.values.code} at {current.values.time}.
        {stale && " The values predate this issue or still refer to the earlier report."}
        {!named && " This receiver never completed its identification line by then."}</p>
      <div aria-hidden="true" className="mt-3 hidden grid-cols-[1fr_1fr_5.25em] gap-2 font-mono text-xs text-text-dim @min-[14rem]:grid">
        <span>Your copy</span><span>Issued</span><span>Heard</span>
      </div>
      {items.map(k => {
        const copied = saved?.values[k].trim();
        const when = heard[line[k]];
        return <div key={k} className="mt-2 border-t border-border pt-2">
          <p className="text-xs text-text-dim">{labels[k]}</p>
          <div className="grid gap-1 text-xs [overflow-wrap:anywhere] @min-[14rem]:grid-cols-[1fr_1fr_5.25em] @min-[14rem]:gap-2 @min-[18rem]:text-sm">
            <span><span className="@min-[14rem]:sr-only">Your copy · </span>{copied || "Blank"}</span>
            <span className="text-[#a8f4fb]"><span className="@min-[14rem]:sr-only">Issued · </span>{current.values[k]}</span>
            <span className="font-mono"><span className="@min-[14rem]:sr-only">Heard · </span>{when === null ? "No full line" : clock(when)}</span>
          </div>
        </div>;
      })}
      <p className="mt-3 text-xs leading-relaxed text-text-dim">Heard shows the first complete line from this issue. Fragments stay in the received log. Reception alone can’t establish understanding.</p>
    </section>
    <div className="min-w-0 space-y-4">
      <p className="leading-relaxed">{plan === "wait" ? "You chose to reconsider."
        : !plan ? "There’s no recorded arrival decision."
        : current.values.runway !== plan ? "Your plan for " + plan + " needs another look."
        : "The planned and reported runway numbers agree."} {current.values.runway === "18"
        ? "A 27 arrival would use different geometry from 18. Revisit the approach direction, expected entry and workload. This model supports flight on 27 only."
        : "Confirm current conditions and how you would join."} ATIS grants no clearance.</p>
      <section className="space-y-2">
        <h3 className="text-base font-medium">Working channel to Tower</h3>
        <p>{!c.handoff ? "No completed handoff transmission." : c.handoff.receipt.status !== "received" ?
          "Handoff unresolved. The working instruction did not reach you intact." : c.reply ?
          "The script received a matching contact readback on the working channel."
          : "Instruction heard. No matching contact readback established in this narrow script."}</p>
        <p>{!c.contact ? c.firstTower ? "Tower call unfinished." : "No transmission on Tower."
          : c.contact.receipt.status === "received" ? "Your words reached Tower. No reply or arrival authority was modeled."
            : "Complete delivery to Tower is unresolved."}</p>
        <details>
          <summary className="min-h-11 cursor-pointer py-3 text-text-dim">Station record · includes missed calls</summary>
          {c.working.map(({ start, transmission: tx, receipt }) => <div key={start + tx.kind}
            className="space-y-1 border-t border-border py-2 [overflow-wrap:anywhere]">
            <div className="font-mono text-xs text-text-dim">{clock(start)} · {mhz(tx.channelKHz)} · {tx.kind === "pilot" ? "You" : "Station"} · {receipt.status}</div>
            <p>{tx.text}</p>
          </div>)}
        </details>
      </section>
    </div>
  </div>;
}

type Stop = FlightReview<Seat, Comparison>;
type Try = Stop["previous"][number];

function Attempt({ entry, other }: { entry: Try; other?: Try }) {
  const { seat, comparison, tick, attemptNumber } = entry;
  const note = seat.notes.at(-1);
  const calls = seat.keyed ? [...seat.calls, seat.keyed] : seat.calls;
  return <section className="grid min-w-0 gap-x-8 gap-y-4 text-sm lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
    <div className="min-w-0 space-y-3">
      <p className="font-mono text-xs text-[#a8f4fb]">Attempt {attemptNumber} · {clock(tick)} · {seat.notes.length} saved</p>
      {note ? <Record note={note} /> : <p>No page saved. Unsubmitted drafts stay out of review.</p>}
      {seat.notes.length > 1 && <details>
        <summary className="min-h-11 cursor-pointer py-3 text-text-dim">Earlier pages · {seat.notes.length - 1}</summary>
        {seat.notes.slice(0, -1).map(n => <div key={n.tick} className="my-3"><Record note={n} /></div>)}
      </details>}
      {calls.map(c => <div className="border-l-2 border-border-strong pl-3 [overflow-wrap:anywhere]" key={c.tick}>
        <p className="text-xs text-text-dim">You · {clock(c.tick)} · {mhz(c.channelKHz)} {c === seat.keyed && "· Unfinished"}</p>
        <p className="whitespace-pre-wrap">{c.text}</p>
      </div>)}
      <Reception seat={seat} />
    </div>
    {comparison && <Sequence entry={entry} comparison={comparison} other={other} />}
    {comparison && <details className="col-span-full">
      <summary className="min-h-11 cursor-pointer py-3 font-medium text-accent-bright">Compare with the broadcast</summary>
      <Evidence c={comparison} />
    </details>}
  </section>;
}

export function Review(review: Stop) {
  return <div className="space-y-4">
    <Attempt entry={review} other={review.previous.at(-1)} />
    <ComparisonList review={review} Attempt={Attempt} />
    <NextTry review={review} />
    <details className="rounded-lg border border-border bg-surface px-3">
      <summary className="min-h-11 cursor-pointer py-3">One way to try again</summary>
      <div className="space-y-2 pb-4 leading-relaxed text-text-dim">
        <p>In the dual-receiver example, keep MIC 1 on the working channel. Stage Tower on COM 1 standby. Turn COM 2 standby up one fine step and swap it active. Select MON 2.</p>
        <p>Copy in gaps or wait if traffic needs attention. What changes if the traffic call goes unresolved? What would bring you back to the copy?</p>
        <p>Only after hearing the handoff, one example reply is “Contact Alder Bend Tower 119.850, Skyhawk 734KT.” Check the active transmitter before calling.</p>
        <p>Fictional text exercise. Ask an instructor about your handling, phrasing and priorities.</p>
      </div>
    </details>
  </div>;
}
