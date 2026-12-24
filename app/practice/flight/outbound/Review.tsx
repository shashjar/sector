import { useState, type ReactNode } from "react";
import { mhz } from "@/lib/practice/avionics";
import type { HomeReview, HomeView, RadioRecord } from "@/lib/practice/flight/homePhase";
import type { ArrivalReview } from "@/lib/practice/flight/inboundPhase";
import type { Checkpoint, OutboundReview, OutboundSeat } from "@/lib/practice/flight/outboundPhase";
import { field, key, primary } from "../../avionics/styles";
import { DecisionView, LearningReview } from "../DecisionView";
import { type FlightReview } from "../FlightRoom";
import { FinalState } from "../home/FinalState";
import { RampReview } from "../ramp/Review";
import { ArrivalChanges, contactTime, time } from "./ArrivalChanges";

type Props = FlightReview<HomeView, HomeReview>;
const disclosure = "min-h-11 cursor-pointer py-3 text-sm text-[#acf2ff]";
const fmt = (n: number | null) => n === null ? "—" : String(Math.round(n));

export function Sample({ event }: { event: Checkpoint }) {
  return <li className="space-y-1 border-l-2 border-[#3f6f7a] pl-3">
    <p><span className="mr-2 font-mono text-[#acf2ff]">{time(event.tick)}</span>{event.detail}</p>
    <p className="text-text-dim">Indicated {fmt(event.indicatedFtMsl)} ft MSL · {fmt(event.airspeedKt)} kt · {fmt(event.headingMagDeg)}°M</p>
    <p className="text-text-dim">Measured {fmt(event.altitudeFtMsl)} ft MSL · E {event.eastM.toFixed(1)} m · N {event.northM.toFixed(1)} m</p>
    <p className="text-text-dim">{event.channelKHz ? "TX " + mhz(event.channelKHz) : "No transmitter"} · {event.fuelL.toFixed(2)} L remaining</p>
  </li>;
}

export function Turn({ call, seat, suppliedThrough = -1 }: { call: RadioRecord; seat: OutboundSeat; suppliedThrough?: number }) {
  const { speaker, status, addressedTo, tick, finished, revision } = call;
  const mark = speaker !== "You" && call.text && seat.notebook.addresses.find(a => a.tick === finished);
  return <li className="space-y-1">
    <p className="font-mono text-xs text-[#acf2ff]">
      {time(tick)}{finished && "–" + time(finished)} · {mhz(call.channelKHz)} · {speaker === "You" && tick <= suppliedThrough ? "Example pilot" : speaker} · {status}
    </p>
    {call.text && <p className="whitespace-pre-wrap wrap-anywhere">{call.text}</p>}
    {(addressedTo || speaker === "Traffic") && <p className="text-text-dim">
      {speaker === "Traffic" ? "From another aircraft" : addressedTo === "own" ? "Addressed to us" : "Addressed to another aircraft"}{mark && " · You marked “" + mark.answer + "”"}
    </p>}
    {revision && <p className="text-xs text-text-dim">Script revision · {revision}</p>}
  </li>;
}

export function Arrival({ record, seat, continued }: { record: ArrivalReview; seat: OutboundSeat; continued: boolean }) {
  const { information: info, touchdown, unresolved } = record;
  const at = (tick: number | null) => tick == null ? "Not recorded" : time(tick);
  const timeline = [
    ["First complete ATIS", at(info.firstHeard)], ["First saved copy", at(info.firstCopy)],
    ...(info.changed !== null ? [["Information changed", at(info.changed)]] : []),
    ["Current report received", at(info.currentHeard)], ["Copy linked to this report", at(info.currentCopy)],
    ["Inbound call", at(info.contact)], ["Information acknowledged", info.acknowledged ?? "Unconfirmed"],
  ];
  return <section className="space-y-4" aria-label="Arrival record">
    <h3 className="text-base font-semibold">Return to Alder Bend · {record.circuits === 1 ? "1 circuit" : record.circuits + " circuits"}</h3>
    <div className="space-y-2 rounded-lg border border-border bg-surface p-4">
      {touchdown ? <>
        <p className="font-medium">{touchdown.reason ? "Surface contact · Review required" : continued ? "Touchdown · Assisted rollout" : "Touchdown · Rollout not flown"}</p>
        <p>At {contactTime(touchdown)} · {fmt(touchdown.speedMps * 3600 / 1852)} kt airspeed · {fmt(touchdown.sinkMps * 60 / 0.3048)} ft/min down</p>
        {touchdown.reason && <p>{touchdown.reason}</p>}
      </> : <p>Stopped before contact.</p>}
      {unresolved.length > 0 && <ul className="list-disc space-y-1 pl-4 marker:text-[#efbd76]">
        {unresolved.map(point => <li key={point}>{point}</li>)}
      </ul>}
      {record.assisted &&
        <p className="text-text-dim">Flight assistance was used. Review your decisions separately from aircraft handling.</p>}
    </div>
    <ArrivalChanges record={record} />
    <div className="grid gap-4 md:grid-cols-2">
      <div className="space-y-2">
        <h4 className="font-medium">What did you plan?</h4>
        {record.plans.map((item, i) => <p className="whitespace-pre-wrap" key={i}>{time(item.tick)} · {item.text}</p>)}
        {record.identifications.map((item, i) => <p key={i}>
          {time(item.tick)} · Circuit {item.circuit} · Runway {item.runway ?? "unsure"}
        </p>)}
      </div>
      <div className="min-w-0">
        <h4 className="mb-2 font-medium">Weather and first contact</h4>
        <dl className="space-y-1">
          {timeline.map(([name, value]) => <div key={name} className="flex flex-wrap justify-between gap-x-2">
            <dt>{name}</dt><dd className="font-mono text-[#acf2ff]">{value}</dd>
          </div>)}
        </dl>
        {record.copies.length > 0 && <details>
          <summary className={disclosure}>Saved ATIS notes · {record.copies.length}</summary>
          {record.copies.map(({ tick, notes }, i) => <p key={i} className="mb-2 whitespace-pre-wrap">
            {time(tick)} · {Object.values(notes).filter(Boolean).join(" · ") || "Blank copy"}
          </p>)}
          <p className="text-text-dim">The link records which broadcast you copied. The contents are yours and may be incomplete.</p>
        </details>}
      </div>
    </div>
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <section>
        <h4 className="mb-3 font-semibold">Arrival calls and reception</h4>
        <ol className="space-y-4">
          {record.calls.map((call, i) => <Turn key={i} call={call} seat={seat} />)}
        </ol>
        {!record.calls.length && <p>No arrival calls recorded.</p>}
      </section>
      <section>
        <h4 className="mb-1 font-semibold">Flight path and assistance</h4>
        <p className="mb-3 text-sm text-text-dim">Samples show the end of each recorded 0.05 s step. Contact can occur within the step.</p>
        <ol className="space-y-4">
          {record.events.map((event, i) => <Sample key={i} event={event} />)}
        </ol>
      </section>
    </div>
  </section>;
}

function Evidence({ record, seat, suppliedThrough }: { record: OutboundReview; seat: OutboundSeat; suppliedThrough?: number }) {
  const { tower, events, unresolved, landmarks } = record;
  return <div className="space-y-5">
    <div className="space-y-2 rounded-lg border border-border bg-surface p-4">
      <h3 className="font-semibold">Open questions</h3>
      {unresolved.length ? <ul className="list-disc space-y-1 pl-4 marker:text-[#efbd76]">
        {unresolved.map(q => <li key={q}>{q}</li>)}
      </ul> : <p>The modeled observations are present. Discuss your words, visual scan and decisions with an instructor.</p>}
      {landmarks.map(p => <p key={p.landmark}>
        <span className="capitalize">{p.landmark}</span> · closest {(p.distanceM / 1852).toFixed(2)} NM at {time(p.closestTick)}
        {p.withinTick !== null && " · reached ¼ NM at " + time(p.withinTick)}
      </p>)}
      <p className="text-xs text-text-dim">A pass measures proximity only. Sightings and plans are self-reports. No assessment of traffic clearance or airworthiness.</p>
    </div>
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <section className="min-w-0">
        <h3 className="text-base font-semibold">Calls and reception</h3>
        <p className="mb-3 text-text-dim">Original pilot words and received captions. A script revision can change without being heard.</p>
        <ol className="space-y-4">
          {tower.map((call, i) => <Turn key={i} call={call} seat={seat} suppliedThrough={suppliedThrough} />)}
        </ol>
        {!tower.length && <p>No departure calls recorded.</p>}
      </section>
      <section className="min-w-0">
        <h3 className="text-base font-semibold">At the airplane</h3>
        <p className="mb-3 text-text-dim">Recorded points on the same clock. A dash means no reading on scale.</p>
        <ol className="space-y-4">
          {events.map((event, i) => <Sample key={i} event={event} />)}
        </ol>
      </section>
    </div>
    <p className="border-t border-border pt-4 text-text-dim">Alder Bend departure and Trainer A study model · Instructor review pending. What did you hear that changed your next action?</p>
  </div>;
}

function FlightRecord({ seat, record, learning, explain, suppliedThrough, discussion }: {
  discussion?: ReactNode;
  suppliedThrough?: number;
  seat?: OutboundSeat; record: HomeReview; learning?: Props["learning"]; explain?: Props["explain"];
}) {
  const [text, change] = useState(learning?.explanation ?? "");
  const [show, reveal] = useState(false);
  const book = seat?.notebook;
  return <section className="space-y-4 text-sm leading-5 wrap-anywhere">
    {seat?.limitation && <p className="text-accent-bright">{seat.limitation}</p>}
    {book?.climbBrief && <p className="whitespace-pre-wrap">Your climb brief · {book.climbBrief.text} · Shelf {book.climbBrief.shelfFt === null ? "unknown" : book.climbBrief.shelfFt + " ft MSL"}</p>}
    {book?.plan && <p className="whitespace-pre-wrap">Your return plan · {book.plan.text}</p>}
    {seat && seat.notes.length > 0 && <details>
      <summary className={disclosure}>Kneeboard ({seat.notes.length})</summary>
      {seat.notes.map((n, i) => <p key={i} className="pb-2 whitespace-pre-wrap">{time(n.tick)} · {n.text}</p>)}
    </details>}
    <div className="max-w-xl space-y-2">
      <label className="block font-medium">Which cue changed your plan, and what did you do?
        <textarea className={field + " mt-2 block py-2 font-normal"} rows={2} spellCheck={false}
          readOnly={show || (!explain && !!learning?.explanation)} value={text} onChange={e => change(e.currentTarget.value)}
          autoComplete="off" maxLength={600} />
      </label>
      <button className={show ? key : primary} disabled={!text.trim()} aria-expanded={show}
        onClick={() => { if (!show) explain?.(text); reveal(!show); }}>{show ? "Hide flight record" : "Compare with flight record"}</button>
    </div>
    {show && discussion}
    {show && learning && <LearningReview record={learning} />}
    {show && seat && (record.arrival ? <>
      {record.home && <FinalState record={record.home}>
        {record.home.calls.map((call, i) => <Turn key={i} call={call} seat={seat} />)}
      </FinalState>}
      <Arrival record={record.arrival} seat={seat} continued={!!record.home} />
      <details><summary className={disclosure}>Departure and local exercise</summary>
        <Evidence seat={seat} record={record} suppliedThrough={suppliedThrough} />
      </details>
    </> : <Evidence seat={seat} record={record} suppliedThrough={suppliedThrough} />)}
  </section>;
}

export function Review(review: Props & { discussion?: ReactNode }) {
  const { comparison, seat, previous, tick, history, attemptNumber } = review;
  if (!comparison) return <p>Flight record unavailable.</p>;
  const groundEnd = seat.stage === "ramp" ? tick : seat.seat.beganAt - 1;
  const taxi = comparison.supplied && review.learning
    ? <p className="text-sm text-text-dim">The taxi, radio setup, notes and run-up at Bravo came with the example. Start from West ramp to try them yourself.</p>
    : <RampReview seat={comparison.ground} tick={groundEnd} attemptNumber={attemptNumber}
    signal={review.signal} truncated={review.truncated} history={history.filter(e => e.tick <= groundEnd)}
    previous={previous.flatMap(p => p.seat.stage === "ramp"
      ? [{ seat: p.seat.seat, tick: p.tick, attemptNumber: p.attemptNumber }] : [])} />;
  return <div className="space-y-4">
    <h2 className="text-xl font-semibold">Local flight · Try {attemptNumber} · {time(tick)}</h2>
    {review.learning && <DecisionView record={review.learning} />}
    {comparison.supplied && !review.learning && <p className="text-sm text-[#acf2ff]">Taxi through the Bravo stop was supplied. Only decisions after the handoff are yours.</p>}
    {review.truncated > 0 && <p className="text-sm text-accent-bright">History incomplete · {review.truncated} omitted entries.</p>}
    {seat.stage === "ramp" ? <>
      {review.learning && <FlightRecord record={comparison} discussion={review.discussion} learning={review.learning} explain={review.explain} />}
      {taxi}
    </> : <>
      <FlightRecord seat={seat.seat} discussion={review.discussion} suppliedThrough={review.suppliedThrough} record={comparison} learning={review.learning} explain={review.explain} />
      <details><summary className={disclosure}>Taxi through Bravo</summary>{taxi}</details>
    </>}
    {previous.toReversed().map(p => p.comparison && (p.learning || p.seat.stage !== "ramp") &&
      <details key={p.attemptNumber}>
        <summary className={disclosure}>Earlier {p.seat.stage === "ramp" ? "ground work" : p.comparison.arrival ? "flight" : "departure"} · Try {p.attemptNumber}</summary>
        {p.learning && <DecisionView record={p.learning} />}
        <FlightRecord suppliedThrough={p.suppliedThrough} seat={p.seat.stage === "ramp" ? undefined : p.seat.seat} record={p.comparison} learning={p.learning} />
      </details>)}
  </div>;
}
