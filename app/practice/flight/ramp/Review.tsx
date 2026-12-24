import { status } from "@/lib/practice/flight/checklists";
import { compareBrief, planningField, reference, type RampSeat } from "@/lib/practice/flight/rampPhase";
import { ReviewLink } from "../review/ReviewLink";
import { clock, type FlightReview } from "../FlightRoom";
import { RadioRecord } from "../ParkedLesson";
import { finding, SketchReview } from "../ground-route/Review";
import { Overhead } from "../ground-route/Overhead";
import { titles } from "../runup/RunupCard";
import { motion, speed } from "./motion";
import { LandingBrief } from "./LandingBrief";

type Attempt = Pick<FlightReview<RampSeat>, "seat" | "tick" | "attemptNumber">;
const small = "font-mono text-xs text-text-dim";
const detail = "min-h-[44px] cursor-pointer py-3 text-sm text-[#acf2ff]";

function Summary({ seat, tick, attemptNumber }: Attempt) {
  const { surface, briefs, events, checklist, runup, runupReview } = seat;
  const { location, measure } = motion(surface);
  const issue = events.find(e => ["contact", "incursion", "uncertain", "deviation"].includes(e.kind));
  const incursion = events.find(e => e.kind === "incursion" && e.tick === issue?.tick);
  const last = events.at(-1);
  const moving = surface.speedMps > 0;
  const headline = incursion ?? issue ?? (moving ? null : last);
  return (
    <article className="space-y-4">
      <p className={small}>Try {attemptNumber} · N734KT · {clock(tick)} · {location}</p>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
        <div>
          <h2 className="text-lg font-medium text-white">{headline ? finding(headline)
            : moving ? "Still moving when practice ended" : "No taxi event recorded."}</h2>
          <p className="mt-2 font-mono text-sm text-text-dim">{measure} · {speed(surface.speedMps)} m/s</p>
          {moving && <p className="mt-2 text-sm text-[#ffda99]">
            {issue && "Still moving. "}Ending practice freezes the airplane. It doesn’t demonstrate a stop.
          </p>}
          {seat.limitation && <p className="mt-3 text-sm text-accent-bright">{seat.limitation}</p>}
          {seat.omittedEvents > 0 && <p className="mt-3 text-sm text-accent-bright">Incomplete movement record · {seat.omittedEvents} earlier events omitted.</p>}
          <p className="mt-3 text-sm">Which words set the limit at each runway? Compare the instructions with your line and actual movements.</p>
          {seat.hold === "c" && <p className="mt-2 text-sm">The Charlie branch ends here. No departure or run-up is modeled on Charlie.</p>}
        </div>
        <Overhead aircraft={surface} />
      </div>
      {events.length > 0 && <details>
        <summary className={detail}>Movement record · {events.length}</summary>
        <ol className="space-y-3 text-sm">
          {events.map((e, i) => (
            <li key={i} className="border-l border-border-strong pl-3">
              <p className={small}>{clock(e.tick)} · E {e.eastM.toFixed(2)} m · N {e.northM.toFixed(2)} m · {speed(e.speedMps)} m/s</p>
              {finding(e)}
            </li>
          ))}
        </ol>
      </details>}
      {briefs.length ? briefs.map((b, i) =>
        <SketchReview key={i} revision={b.revision} tick={b.tick} result={compareBrief(b)}
          trace={{ phase: "review", field: planningField(b.revision), attempt: b.attempt, reference: reference(b.revision) }} />)
        : <p className="text-sm text-text-dim">No route drawing saved.</p>}
      {seat.hold === "b" && !runup && (
        <p className="text-sm text-accent-bright">Bravo run-up not attempted. This stop has no practice restart.
          Try again and stop at the Bravo pad before the hold.</p>
      )}
      {runup && <>
        <h2 className="font-semibold">Bravo run-up · {runupReview?.comparison ?? "No decision"}</h2>
        <p className={small}>Travel {runup.distanceM.toFixed(2)} m · Interruption {runup.call}</p>
        {runupReview?.remaining.length ? <p className="text-sm">Unresolved · {runupReview.remaining.map(check => titles[check]).join(", ")}</p> : null}
        <dl className="grid grid-cols-2 gap-1 text-sm">{Object.entries(runup.status).map(([id, value]) =>
          <div key={id}><dt>{titles[id as keyof typeof titles]}</dt><dd className="text-text-dim">{value}</dd></div>)}</dl>
      </>}
      {checklist && <details>
        <summary className={detail}>Cold study · Starter {seat.starter}</summary>
        {seat.preflight && <LandingBrief study={seat.preflight} />}
        <p className="my-2 whitespace-pre-wrap text-sm">{checklist.draft || "No memory notes saved."}</p>
        <dl className="text-sm">{checklist.card.items.map(({ title }, i) => (
          <div className="flex flex-wrap justify-between gap-2 border-t border-border py-2" key={i}>
            <dt>{title}</dt><dd>{status(checklist, i)}</dd>
          </div>
        ))}</dl>
        <p className="mt-3 text-sm text-text-dim">Only the cold study supports these checks. The running example has independent settings.</p>
      </details>}
      <RadioRecord seat={seat} compare />
    </article>
  );
}

export function RampReview(review: FlightReview<RampSeat>) {
  const { seat, previous, tick, attemptNumber } = review;
  return (
    <div className="space-y-5">
      <ReviewLink from="ground" attempt={{ seat, attemptNumber, tick: review.tick, history: review.history, truncated: review.truncated }} />
      <Summary seat={seat} tick={tick} attemptNumber={attemptNumber} />
      {previous.toReversed().map(snapshot => (
        <details key={snapshot.attemptNumber}>
          <summary className={detail}>Earlier attempt {snapshot.attemptNumber}</summary>
          <Summary {...snapshot} />
        </details>
      ))}
      <p className="text-xs text-text-dim">Alder Bend exercise · FAA AIM Change 3, July 9, 2026, §§ 4-2 and 4-3-18 · Discuss with an instructor. No flight credit.</p>
    </div>
  );
}
