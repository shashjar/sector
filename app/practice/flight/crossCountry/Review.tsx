import { useState } from "react";
import { mhz } from "@/lib/practice/avionics";
import type { CrossReview, CrossView } from "@/lib/practice/flight/crossCountry";
import { sites, nm } from "@/lib/practice/flight/crossCountry/navigation";
import { primary, key } from "../../avionics/styles";
import type { FlightReview } from "../FlightRoom";
import { FinalState } from "../home/FinalState";
import { contactTime, time } from "../outbound/ArrivalChanges";
import { Arrival, Sample, Turn } from "../outbound/Review";
import { airports, degrees, elapsed, Plate } from "./Chart";
import { PastPlan } from "./Transit";

const disclosure = "min-h-11 cursor-pointer py-3 text-sm font-medium text-[#acf2ff]";
const status = { within: "Inside ¼ NM", missed: "Outside ¼ NM", open: "Still open", discontinued: "Discontinued" };
const at = (tick: number | null) => tick == null ? "No record" : time(tick);
type Leg = CrossReview["navigation"]["legs"][number];
type Figures = NonNullable<Leg["observed"]>;
type Props = { seat: CrossView; record: CrossReview };

function numbers({ distanceNm, minutes, fuelL }: Figures) {
  return distanceNm.toFixed(2) + " NM · " + elapsed(minutes) + " · " + fuelL.toFixed(2) + " L";
}

function LegCard({ leg }: { leg: Leg }) {
  const { observed, forecast, station, closest, fix } = leg;
  const within = leg.status === "within";
  return <section className="space-y-2 border-t border-border py-3" aria-label={sites[fix].name + " comparison"}>
    <h4 className="flex flex-wrap items-baseline justify-between gap-1 font-medium">
      {sites[fix].name}
      <span className={within ? "text-[#acf2ff]" : "text-[#f3c580]"}>{status[leg.status]}</span>
    </h4>
    <dl className="space-y-1 tabular-nums">
      <div className="flex flex-wrap justify-between gap-x-3">
        <dt className="text-text-dim">Plan{forecast && " · " + degrees(forecast.magnetic)}</dt>
        <dd>{forecast ? numbers(forecast) : "No solution"}</dd>
      </div>
      <div className="flex flex-wrap justify-between gap-x-3">
        <dt className="text-text-dim">Measured</dt>
        <dd>{observed ? numbers(observed) : "No measured leg"}</dd>
      </div>
    </dl>
    {(within || observed) && <p className="text-xs leading-5 text-text-dim">
      Closest at {time(closest.tick)} · {leg.missNm.toFixed(2)} NM from {sites[fix].name}.
      {" "}{station.magnetic === null ? "Over the field" : airports[leg.destination] + " bore " + degrees(station.magnetic)
        + " at " + station.distanceNm.toFixed(2) + " NM"}.
    </p>}
  </section>;
}

function Navigation({ record }: Pick<Props, "record">) {
  const { navigation, decision, center } = record;
  return <section aria-label="Navigation comparison" className="space-y-3">
    <h3 className="text-base font-semibold">How close was your estimate?</h3>
    <div className="grid gap-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div>
        <Plate history={navigation.track} returnLeg={record.destination === "copper" && !decision} />
        <p className="mt-3 text-text-dim">Leg times are minutes and seconds. The white line joins recorded positions. It can cut corners. Measurements use the full sample history.</p>
      </div>
      <div>
        {navigation.legs.map(leg => <div key={leg.fix}>
          {leg.fix === "southFork" && decision && <p className="mb-2 py-2 text-[#f3c580]">
            {time(decision.tick)} · Diverted. First leg to South Fork recalculated from the actual turn decision.
          </p>}
          <LegCard leg={leg} />
        </div>)}
        <p className="text-xs leading-5 text-text-dim">
          Plan uses direct courses at 45 m/s and 18 L/h. Measurement starts at the first position or closest prior pass. Turns and changes in power count. A close pass alone can’t confirm a sighting.
        </p>
      </div>
    </div>
    {navigation.estimates.length > 0 && <div>
      <h4 className="mb-2 font-medium">Your estimates · From Alder Bend, east and north in NM</h4>
      <ol className="space-y-3">
        {navigation.estimates.map((e, i) => <li key={i} className="space-y-1 border-l-2 border-[#3f6f7a] pl-3">
          <p>{time(e.tick)} · {sites[e.fix].name} · You placed yourself at ({e.eastNm}, {e.northNm})</p>
          <p className="text-text-dim">
            Measured ({e.sample.point.map(m => (m / nm).toFixed(2)).join(", ")}) · {e.errorNm.toFixed(2)} NM apart
          </p>
          <p>To go · Your estimate {elapsed(e.minutes)} and {e.fuelL.toFixed(2)} L</p>
          <p className="text-text-dim">{e.observed ? "To closest pass · " + numbers(e.observed) : "No later pass within ¼ NM to compare."}</p>
        </li>)}
      </ol>
    </div>}
    {navigation.marks.map((m, i) => <p key={i}>
      {time(m.tick)} · {sites[m.fix].name} · {m.seen ? "Marked in sight" : "Not seen"} · {m.rangeNm.toFixed(2)} NM away when marked
    </p>)}
    {center.history.length > 0 && <details>
      <summary className={disclosure}>Heading assistance · {center.history.length} changes</summary>
      {center.history.map((h, i) => <p key={i}>
        {time(h.tick)} · {h.magnetic === null ? "Released" : degrees(h.magnetic)} · {h.reason}
      </p>)}
    </details>}
  </section>;
}

function Handoff({ record }: Pick<Props, "record">) {
  const { center, destination, decision } = record;
  return <section className="space-y-3 border-t border-border pt-4" aria-label="Center and weather">
    <h3 className="text-base font-semibold">What reached your radio in cruise?</h3>
    {center.information.map(info => <div key={info.destination + info.issuedAt}>
      <p>{airports[info.destination]} · Issued {time(info.issuedAt)}</p>
      <p className="text-text-dim">First complete receipt · {at(info.firstHeard)} · Linked copy · {at(info.firstCopy)}</p>
    </div>)}
    <p className="text-xs leading-5 text-text-dim">Elapsed time since 1800Z. A saved page can still be incomplete. A shared information letter doesn’t transfer between fields.</p>
    {center.handoffs.map((h, i) => <p key={i}>
      {airports[h.destination]} · Handoff heard {time(h.tick)} · Read back {time(h.acknowledged)}
      {decision && h.acknowledged <= decision.tick && " · Retired on diversion"}
    </p>)}
    <p>{center.transfer
      ? "Center exchange complete for " + airports[destination] + ". A frequency change gives no landing or taxi authority."
      : "No completed handoff for " + airports[destination] + "."}</p>
    {(record.arrival || record.copper) && <p>Changed to the arrival exercise at {time(center.tick)}.</p>}
    {center.calls.length > 0 && <details>
      <summary className={disclosure}>{center.calls.some(call => call.speaker === "Tower") ? "Tower and Center" : "Center"} calls and reception ({center.calls.length})</summary>
      <ol className="space-y-3">
        {center.calls.map((call, i) => <li key={i}>
          <p className="font-mono text-xs text-[#acf2ff]">
            {time(call.tick)}{call.finished && "–" + time(call.finished)} · {mhz(call.channelKHz)} · {call.speaker} · {call.status}
          </p>
          {call.text && <p className="whitespace-pre-wrap">{call.text}</p>}
        </li>)}
      </ol>
    </details>}
  </section>;
}

function ArrivalDetails({ seat: view, record }: Props) {
  const { copper, arrival, home } = record;
  const { seat } = view;
  if (arrival) return <>
    {home && <FinalState record={home}>
      {home.calls.map((call, i) => <Turn key={i} call={call} seat={seat} />)}
    </FinalState>}
    <details>
      <summary className={disclosure}>Alder Bend arrival and traffic</summary>
      <Arrival record={arrival} seat={seat} continued={!!home} />
    </details>
  </>;
  if (!copper) return null;
  const rows = [
    ["Entered arrival", copper.beganAt], ["Entered Mill window", copper.millAt],
    ["Entry read back", copper.entryAt], ["Landing readback", copper.landingAt],
    ["Clear of 27", copper.clearedAt], ["Stopped at Lima", copper.stoppedAt],
    ["Taxi readback", copper.taxiAt], ["Stopped at Lake apron", copper.parkedAt],
  ] as const;
  return <section className="space-y-3 border-t border-border pt-4" aria-label="Copper Lake arrival">
    <h3 className="text-base font-semibold">Copper Lake · Arrival and parking</h3>
    {copper.assisted && <p className="text-text-dim">Flight or ground assistance was used. Compare decisions separately from handling.</p>}
    <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
      {rows.map(([label, tick]) => <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-2">
        <dt>{label}</dt><dd className="font-mono text-[#acf2ff]">{at(tick)}</dd>
      </div>)}
    </dl>
    {copper.touchdown && <p>Surface contact · {contactTime(copper.touchdown)} · {(copper.touchdown.speedMps * 3600 / nm).toFixed(1)} kt along runway · {(copper.touchdown.sinkMps * 60 / .3048).toFixed(0)} ft/min down</p>}
    {copper.endChecks && <ul className="text-text-dim">
      {copper.endChecks.rows.map(row => <li key={row.title}>{row.title} · {row.state}</li>)}
    </ul>}
    <details>
      <summary className={disclosure}>Copper Lake calls and reception ({copper.calls.length})</summary>
      <ol className="space-y-3">{copper.calls.map((call, i) => <Turn key={i} call={call} seat={seat} />)}</ol>
      <p className="mt-3">Latest complete ATIS · {at(copper.receivedAt)}</p>
      {copper.copies.map((c, i) => <p key={i} className="whitespace-pre-wrap">
        {time(c.tick)} · {Object.values(c.notes).filter(Boolean).join(" · ")}
        {c.reportId === null && " · No complete broadcast linked"}
      </p>)}
    </details>
    <details>
      <summary className={disclosure}>Flight path and assistance</summary>
      <ol className="space-y-3">{copper.events.map((event, i) => <Sample key={i} event={event} />)}</ol>
    </details>
  </section>;
}

export function Record({ seat, record }: Props) {
  const [visible, show] = useState(false);
  const { navigation, destination, decision, unresolved, home, copper } = record;
  const outcome = home?.end === "secured" ? "West ramp · Airplane secured"
    : home?.end === "continued" ? "West ramp · Continued before shutdown"
    : copper?.end === "secured" ? "Lake apron · Airplane secured"
    : copper?.end === "go-around" ? "Stopped in a positive climb" : "Stopped · Flight incomplete";
  return <div className="space-y-4 text-sm leading-5 wrap-anywhere">
    <section className="space-y-2">
      <h3 className="text-base font-medium">{outcome}</h3>
      <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[#acf2ff]">
        <span>{navigation.elapsed.distanceNm.toFixed(2)} NM</span>
        <span>{time(navigation.last.tick)}</span>
        <span>{navigation.elapsed.fuelL.toFixed(2)} L used</span>
        <span>{navigation.last.fuelL.toFixed(2)} L left</span>
      </div>
      {record.brief && <p className="whitespace-pre-wrap">Your plan · {record.brief}</p>}
      {decision && <p className="whitespace-pre-wrap">{time(decision.tick)} · You chose {airports[destination]} · {decision.reason}</p>}
      <PastPlan trip={record} />
      <p>{decision ? "What changed your plan? How did you allow for the turn?" : "Which cue did you trust most when deciding to turn?"}</p>
      <button className={visible ? key : primary} aria-expanded={visible} onClick={() => show(!visible)}>
        {visible ? "Hide comparison" : "Compare track and estimates"}
      </button>
    </section>
    {visible && <>
      <Navigation record={record} />
      <Handoff record={record} />
      <ArrivalDetails seat={seat} record={record} />
      {!!unresolved.length && <section className="space-y-2 border-t border-border pt-4">
        <h3 className="text-base font-semibold">Still open</h3>
        <ul className="list-disc space-y-1 pl-5 marker:text-[#efbd76]">
          {unresolved.map((line, i) => <li key={i}>{line}</li>)}
        </ul>
      </section>}
      <p>Ask an instructor what would justify a position report if your clock and the outside view disagreed.</p>
    </>}
  </div>;
}

export function Review({ seat, comparison, attemptNumber, previous }: FlightReview<CrossView, CrossReview>) {
  return <div className="space-y-4">
    <h2 className="text-xl font-medium">Cross-country · Try {attemptNumber}</h2>
    {comparison ? <Record seat={seat} record={comparison} /> : <p>Flight record unavailable.</p>}
    {previous.toReversed().map(p => <details key={p.attemptNumber} className="border-t border-border">
      <summary className={disclosure}>Earlier try {p.attemptNumber} · {airports[p.seat.trip.destination]} · {time(p.tick)}</summary>
      {p.comparison ? <Record seat={p.seat} record={p.comparison} /> : <p>Record unavailable.</p>}
    </details>)}
    <p className="text-xs leading-5 text-text-dim">Fictional flight. Measurements describe this simulator. No proficiency check, clearance or flight credit.</p>
  </div>;
}
