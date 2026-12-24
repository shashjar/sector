import { useState, type ReactNode } from "react";
import type { Review as Result } from "@/lib/practice/flight/landingLesson/view";
import type { FlightReview } from "../FlightRoom";
import { RadioRecord } from "../ParkedLesson";
import { Record as Trip } from "../crossCountry/Review";
import { finding } from "../ground-route/Review";
import { FinalState } from "../home/FinalState";
import { ArrivalChanges, contactTime, time } from "../outbound/ArrivalChanges";
import { Sample, Turn } from "../outbound/Review";
import { ApproachReview } from "./Focus";

type Stage = Result["last"];
type Phase<K extends Stage["kind"]> = Extract<Stage, { kind: K }>;
const summary = "min-h-11 cursor-pointer py-3 font-medium text-[#acf2ff]";
const dim = "text-text-dim";
const line = "border-t border-border";

// Use each stage's own last measurement. An entry sample can repeat the
// preceding stage's final pose. Distances, fuel and clocks are never summed.
function last(s: Stage) {
  switch (s.kind) {
    case "route": return s.record.navigation.last;
    case "taxi": return s.record;
    case "depart": return s.record.events.at(-1);
    case "circuit": return s.home ?? s.arrival.events.at(-1);
  }
}

function leg(s: Stage) {
  switch (s.kind) {
    case "route": return s.homeward ? "Return to Copper Lake" : s.record.destination === "copper"
      ? "Diversion to Copper Lake" : "Dam to Alder Bend";
    case "taxi": return s.plan.route === "pattern" ? "Taxi for closed traffic" : "Taxi for the flight home";
    case "depart": return s.record.route === "pattern" ? "Departure for closed traffic" : "West departure";
    case "circuit": return "Alder Bend circuit";
  }
}

function finish(s: Stage) {
  if (s.kind === "taxi") return s.record.ready ? "At Bravo · Tower handoff pending" : "Ended during taxi preparation or movement";
  if (s.kind === "depart") return s.seat.inFlight ? "Review ends after liftoff" : "Departure incomplete";
  const { home, arrival } = s.kind === "route" ? s.record : s;
  if (home?.end === "secured") return "West ramp · Airplane secured";
  if (home?.end === "continued") return "West ramp · Continued before shutdown";
  if (home?.phase === "shutdown") return "West ramp · Shutdown incomplete";
  if (home) return "Alder Bend · Return to parking incomplete";
  if (arrival?.touchdown) return "Alder Bend · Contact unresolved";
  const going = s.kind === "route" ? s.seat.stage === "inbound" && s.seat.seat.arrival.goingAround
    : "arrival" in s.seat && s.seat.arrival.goingAround;
  if (going) return "Alder Bend · Ended during go-around";
  if (s.kind === "route" && s.record.copper) {
    const c = s.record.copper;
    if (c.end === "secured") return "Lake apron · Airplane secured";
    if (c.end === "go-around") return "Copper Lake · Positive climb after go-around";
    if (c.parkedAt !== null) return "Lake apron · Shutdown incomplete";
    if (c.touchdown) return "Copper Lake · Return to parking incomplete";
    if (s.seat.stage === "copper" && s.seat.seat.copper.goingAround) return "Copper Lake · Ended during go-around";
  }
  return leg(s) + " · Flight incomplete";
}

function Question({ checks: { event, enabled } }: Pick<Result, "checks">) {
  if (!event) return <p>{enabled ? "Question planned but never delivered" : "Question off"}</p>;
  return <div className="tabular-nums">
    <p>{time(event.tick)} · Question after verifying “{event.verified}”</p>
    {event.resumed === null ? <p>No return to the checks recorded.</p> :
      <p>{time(event.resumed)} · Resumed · {event.next ? "First open group was “" + event.next + "”" : "No open group recorded"}</p>}
  </div>;
}

function Taxi({ stage: { record, plan }, through }: { stage: Phase<"taxi">; through: number }) {
  const seat = record.ground;
  // Keep the history needed to resolve a copied source. Only this taxi's
  // calls, captions and notes belong in its visible log.
  const recent = (line: { tick: number }) => line.tick > through;
  const ground = {
    ...seat.ground, copies: seat.ground.copies.filter(recent),
    journal: seat.ground.journal.filter(row => row.source !== "pilot" || recent(row)),
  };
  return <div className="space-y-2">
    <p className="whitespace-pre-wrap">Why continue · {plan.reason}</p>
    <p className="whitespace-pre-wrap">Revised plan · {plan.next}</p>
    {seat.limitation && <p>{seat.limitation}</p>}
    <p>Bravo run-up · {seat.runupReview?.comparison ?? "No decision recorded"}</p>
    {seat.omittedEvents > 0 && <p>Earlier movements omitted · {seat.omittedEvents}</p>}
    <ol className="space-y-1">
      {seat.events.map((e, i) => <li key={i}>{time(e.tick)} · {finding(e)}</li>)}
    </ol>
    <details>
      <summary className={summary}>Ground exchange and notes</summary>
      <RadioRecord compare seat={{ ...seat, ground, captions: seat.captions.filter(recent), notes: seat.notes.filter(recent) }} />
    </details>
  </div>;
}

function Departure({ record, seat }: Phase<"depart">) {
  return <>
    {record.unresolved.map((item, i) => <p key={i}>{item}</p>)}
    <p>Roll · {seat.rollAt === null ? "No record" : time(seat.rollAt)}</p>
    <details>
      <summary className={summary}>Departure calls · {record.tower.length}</summary>
      <ol className="space-y-3">{record.tower.map((call, i) => <Turn key={i} call={call} seat={seat} />)}</ol>
    </details>
    <details>
      <summary className={summary}>Movement and controls</summary>
      <ol className="space-y-3">{record.events.map((event, i) => <Sample key={i} event={event} />)}</ol>
    </details>
  </>;
}

// A closed-traffic departure does not need an inbound call at Quarry.
function Circuit({ arrival, home, seat }: Phase<"circuit">) {
  return <div className="space-y-3">
    {arrival.assisted && <p>Flight assistance used. Review decisions separately from handling.</p>}
    {arrival.plans.map((plan, i) => <p className="whitespace-pre-wrap" key={i}>{time(plan.tick)} · {plan.text}</p>)}
    {arrival.unresolved.map((item, i) => <p key={i}>{item}</p>)}
    <ArrivalChanges record={arrival} />
    <details>
      <summary className={summary}>Circuit calls · {arrival.calls.length}</summary>
      <ol className="space-y-3">{arrival.calls.map((call, i) => <Turn key={i} call={call} seat={seat} />)}</ol>
    </details>
    <details>
      <summary className={summary}>Flight path and assistance</summary>
      <ol className="space-y-3">{arrival.events.map((event, i) => <Sample key={i} event={event} />)}</ol>
    </details>
    {home && <FinalState record={home}>
      {home.calls.map((call, i) => <Turn key={i} call={call} seat={seat} />)}
    </FinalState>}
  </div>;
}

function StageDetails({ stage, through }: { stage: Stage; through: number }) {
  switch (stage.kind) {
    case "route": return <Trip record={stage.record} seat={stage.seat} />;
    case "taxi": return <Taxi stage={stage} through={through} />;
    case "depart": return <Departure {...stage} />;
    case "circuit": return <Circuit {...stage} />;
  }
}

// A previous flight can contain hundreds of captions. Mount a stage only
// on deliberate disclosure. Retain its nested controls on later toggles.
function StageRow({ title, children }: { title: ReactNode; children: ReactNode }) {
  const [opened, open] = useState(false);
  return <li className={line}>
    <details onToggle={e => { if (e.currentTarget.open) open(true); }}>
      <summary className={summary}>{title}</summary>
      {opened && <div className="pb-3">{children}</div>}
    </details>
  </li>;
}

function Timeline({ result }: { result: Result }) {
  const stages = [...result.stages, result.last];
  return <ol>
    {stages.map((stage, i) => {
      const end = last(stage);
      const record = stage.kind === "circuit" ? result.comparison.visits.find(v => !v.transit)
        : stage.kind === "route" ? result.comparison.visits.find(v => v.transit && v.destination === stage.record.destination)
        : undefined;
      const contact = stage.kind === "circuit" ? stage.arrival.touchdown : stage.kind === "route"
        ? stage.record.copper?.touchdown ?? stage.record.arrival?.touchdown : null;
      return <StageRow key={i} title={<>
        {i + 1} · {leg(stage)}
        {end && <span className="block font-normal text-text-dim tabular-nums">
          Through {time(end.tick)} · {end.fuelL.toFixed(2)} L left
        </span>}
        {record?.approaches.map(p => p.goAround !== undefined &&
          <span className="block font-normal text-text" key={p.circuit}>Go-around · {time(p.goAround)}</span>)}
        {contact && <span className="block font-normal text-text">Wheel contact · {contactTime(contact)}</span>}
        {i < stages.length - 1 && (stage.kind === "route" || stage.kind === "circuit") &&
          <span className="block font-normal text-text">{finish(stage)}</span>}
      </>}>
        <StageDetails stage={stage} through={i === 0 ? -1 : last(stages[i - 1])?.tick ?? Infinity} />
      </StageRow>;
    })}
  </ol>;
}

export function Review({ result, previous, restored }: {
  result: Result; previous: Result | null; restored?: FlightReview<unknown>["restored"];
}) {
  return <div className="min-w-0 space-y-4 text-sm leading-5 wrap-anywhere">
    <h2 className="text-xl font-medium">{finish(result.last)}</h2>
    {restored && restored.tick > 0 && <p className="border-l-2 border-[#6caaa9] pl-3">
      Resumed at {time(restored.tick)} from Try {restored.attemptNumber}. Earlier calls and measurements come from that flight.
    </p>}
    <ApproachReview review={result.comparison} previous={previous?.comparison} restored={restored} />
    <details className={line}>
      <summary className={summary}>End checks · What brought you back?</summary>
      <Question checks={result.checks} />
      {previous && <div className={dim + " mt-2"}><p>Previous trial</p><Question checks={previous.checks} /></div>}
      <p className="mt-2">If a switch changed during the interruption, which observation would you repeat?</p>
    </details>
    <section>
      <h3 className="mb-2 text-base font-medium">Flight timeline</h3>
      <p className={dim + " mb-2"}>Elapsed minutes and seconds from cruise. One hour reads 60:00.00. Open a stage for calls, decisions and aircraft measurements.</p>
      <Timeline result={result} />
    </section>
    {previous && <details className={line}>
      <summary className={summary}>Previous flight · {finish(previous.last)}</summary>
      <Timeline result={previous} />
    </details>}
    <p className={dim}>Fictional rehearsal. Discuss the decisions with an instructor. No flight credit.</p>
  </div>;
}
