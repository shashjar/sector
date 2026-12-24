import {
  distances, workloadLimit, type Aim, type FocusReview, type Objective, type Sample,
} from "@/lib/practice/flight/landingLesson/focus";
import { field } from "../../avionics/styles";
import { time } from "../outbound/ArrivalChanges";
import type { FlightReview } from "../room/types";

type Visit = FocusReview["visits"][number];
type Pass = Visit["approaches"][number];
const aimName = { blocks: "Broad blocks", numbers: "Digits 2 and 7" };
const motion = { unsure: "Unsure", rise: "Rise", steady: "Stay still", fall: "Fall" };
const summary = "min-h-11 cursor-pointer py-3 font-medium text-[#acf2ff]";
const columns = "grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] items-start gap-4";
const rule = "border-t border-border py-2";
const dim = "text-text-dim";

type Setup = { value: Objective; onChange: (o: Objective) => void };

export function ObjectivePicker({ value, onChange }: Setup) {
  return <label className="grid min-w-0 gap-1 @max-[26rem]:col-span-full">
    Watch on Runway 27
    <select className={field + " bg-surface"} value={value.aim}
      onChange={e => onChange({ ...value, aim: e.currentTarget.value as Aim })}>
      <option value="blocks">{aimName.blocks}</option>
      <option value="numbers">{aimName.numbers}</option>
    </select>
  </label>;
}

export function Prediction({ value, onChange }: Setup) {
  return <>
    <p>Use the midpoint between the {value.aim === "blocks" ? "two broad white blocks" : "2 and 7"} as a visual reference only. Watch for movement as you close in.</p>
    <label className="grid gap-1">How do you expect it to move in the windshield?
      <select className={field} value={value.expectation}
        onChange={e => onChange({ ...value, expectation: e.currentTarget.value as Objective["expectation"] })}>
        {Object.entries(motion).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    <label className="grid gap-1">If traffic interrupts your weather copy, what can wait? What will remind you to come back?
      <textarea className={field + " py-2"} rows={2} autoComplete="off" spellCheck={false}
        value={value.workload} maxLength={workloadLimit} onChange={e => onChange({ ...value, workload: e.currentTarget.value })} />
    </label>
  </>;
}

function Plan({ objective: o, previous = false }: { objective: Objective; previous?: boolean }) {
  return <div className={previous ? dim : undefined}>
    <p>{previous ? "Previous plan" : "Your plan"} · {aimName[o.aim]} · {motion[o.expectation]}</p>
    {!!o.workload.trim() && <p className="whitespace-pre-wrap">{o.workload}</p>}
  </div>;
}

function Work({ visit: { work, transit, since } }: { visit: Visit }) {
  const { firstHeard, firstNote, firstCall, handoff } = work;
  const gap = firstCall && firstNote !== undefined ? firstNote - firstCall.tick : null;
  const when = (at?: number) => at === undefined ? "No record" : time(at);
  return <div className="space-y-1 tabular-nums">
    <p className={dim}>First sample on this {transit ? "leg" : "circuit"} · {time(since)}</p>
    <p>ATIS received · {when(firstHeard)}<br />First linked note · {when(firstNote)}</p>
    {transit && <p>Center transfer acknowledged · {when(handoff)}</p>}
    <p>First Tower call {transit ? "during arrival" : "in the circuit"} · {when(firstCall?.tick)}{firstCall && " · " + firstCall.status}</p>
    {gap !== null && <p className="text-[#acf2ff]">{gap === 0 ? "Note and call in the same step"
      : "Note saved " + time(Math.abs(gap)) + (gap < 0 ? " before" : " after") + " that call"}</p>}
  </div>;
}

function deg(n: number | null, places = 1) {
  if (n === null) return "—";
  // Avoid displaying negative zero for a settled bank.
  return Number(n.toFixed(places)).toFixed(places) + "°";
}

function Instruments({ sample: s }: { sample: Sample }) {
  const speed = (n: number | null) => n === null ? "—" : n.toFixed(1) + " kt";
  return <section className={rule + " tabular-nums"}>
    <h5 className="font-medium">{s.at} NM · {time(s.tick)}</h5>
    <p>Heading {deg(s.headingTrueDeg)} · Track {deg(s.trackTrueDeg)} true</p>
    <p>Pitch {deg(s.pitchDeg)} · Bank {deg(s.bankDeg)} · {speed(s.airspeedKt)}</p>
    <p>Throttle {Math.round(100 * s.throttle)}% · Flaps selected {s.flapSelectionDeg}° · Extended {deg(s.flapsDeg)}</p>
    <p className={dim}>Indicated · Pitch {deg(s.indicatedPitchDeg)} · {speed(s.indicatedKt)} · Flaps {deg(s.flapReadingDeg)}</p>
    <p className={dim}>Guide · {s.guide}{s.leveling && " · Wings level assist on"}</p>
  </section>;
}

function direction({ changeDeg }: Pass) {
  if (changeDeg === null) return "Incomplete comparison";
  const delta = Math.abs(changeDeg).toFixed(2);
  return delta === "0.00" ? "<0.01° change" : delta + "° " + (changeDeg > 0 ? "higher" : "lower");
}

function stop(v: Visit) {
  return v.destination === "copper" ? "Copper Lake" : v.transit ? "Alder Bend" : "Alder Bend · Taxi-back circuit";
}

function Attempt({ pass, visit }: { pass: Pass; visit: Visit }) {
  const { traffic, goAround, samples, end } = pass;
  return <section className="space-y-1">
    <h5 className="font-medium">Approach {pass.circuit}
      {goAround !== undefined && " · Go-around " + time(goAround)}
      {end === "contact" && " · Touchdown"}
      {end === "unresolved" && " · Unresolved contact"}
      {end === "limit" && " · Model limit"}
    </h5>
    {traffic && <p>Last traffic report · {time(traffic.finished)} · {traffic.claim === "unseen" ? "Negative contact"
      : "In sight · " + (traffic.supported ? "View supported during call" : "View unconfirmed")}</p>}
    {!samples.length ? <p className={dim}>No final samples on this approach.</p> : (
      <label className="grid gap-1 py-1">Your recollection · Optional
        <select defaultValue="" className={field + " max-w-md"}
          aria-label={"Your recollection · Optional · " + stop(visit) + " · Approach " + pass.circuit}>
          <option value="">Leave blank</option>
          <option>Rose</option>
          <option>Stayed still</option>
          <option>Fell</option>
          <option>Reversed</option>
          <option>No view</option>
        </select>
      </label>
    )}
  </section>;
}

function angle(pass: Pass, at: Sample["at"]) {
  const s = pass.samples.find(s => s.at === at);
  return s ? s.angleDeg === null ? "No angle" : deg(s.angleDeg, 2) : "No sample";
}

function Angles({ visit, pass, prior, shared }: { visit: Visit; pass: Pass; prior?: Pass; shared?: number }) {
  return <div className="min-w-0">
    <table className="w-full table-fixed text-right tabular-nums">
      <caption className="pb-2 text-left font-medium">{stop(visit)} · Approach {pass.circuit}
        {shared && <span className="block text-[#acf2ff]">Shared from Try {shared}</span>}
      </caption>
      <thead className={dim}>
        <tr>
          <th className="w-1/5 text-left font-normal" scope="col">NM</th>
          <th className="font-normal" scope="col">{prior ? "Now" : "Angle"}</th>
          {prior && <th className="font-normal" scope="col" aria-label="Prior trial">Prior</th>}
        </tr>
      </thead>
      <tbody>
        {distances.map(at => <tr className="border-t border-border" key={at}>
          <th className="py-1 text-left font-normal" scope="row">{at}</th>
          <td>{angle(pass, at)}</td>
          {prior && <td>{angle(prior, at)}</td>}
        </tr>)}
        <tr className="border-t border-border align-top">
          <th className="py-2 text-left font-medium" scope="row">Net</th>
          <td className="py-2 text-[#acf2ff]">{direction(pass)}</td>
          {prior && <td className="py-2 text-text-dim">{direction(prior)}</td>}
        </tr>
      </tbody>
    </table>
    <details>
      <summary className={summary}>Aircraft and instruments</summary>
      <p className={dim}>The panel may lag. A dash marks an unavailable, frozen or off-scale reading.</p>
      {pass.samples.map(s => <Instruments key={s.at} sample={s} />)}
      {!!prior?.samples.length && <details>
        <summary className={summary}>Previous aircraft readings</summary>
        {prior.samples.map(s => <Instruments key={s.at} sample={s} />)}
      </details>}
    </details>
  </div>;
}

export function ApproachReview({ review, previous, restored }: {
  review: FocusReview; previous?: FocusReview; restored?: FlightReview<unknown>["restored"];
}) {
  const { visits, objective } = review;
  const sourceTry = (tick?: number) => restored && tick !== undefined && tick <= restored.tick ? restored.attemptNumber : undefined;
  const sameAim = previous?.objective.aim === objective.aim;
  const earlier = (v: Visit) => previous?.visits.find(p => p.destination === v.destination && p.transit === v.transit);
  const sampled = visits.flatMap(v => v.approaches.filter(p => p.samples.length).map(pass => ({ v, pass })));
  return <section className="min-w-0 space-y-3 text-sm leading-5 wrap-anywhere" aria-label="Landing objective">
    <h3 className="text-base font-medium">The gap on Runway 27</h3>
    <div className={columns}>
      <Plan objective={objective} />
      {previous && <Plan objective={previous.objective} previous />}
    </div>
    {previous && !sameAim && <p>The reference changed. Compare workload separately.</p>}
    {!visits.length && <p>No arrival recorded.</p>}
    {!!sampled.length && <p>What do you recall about the midpoint between the markings as you closed in?</p>}
    <div className={columns}>
      {visits.map(v => <section key={v.since} className={rule + " min-w-0 space-y-2"}>
        <h4 className="text-base font-medium">{stop(v)}</h4>
        {!v.approaches.length && <p className={dim}>No approach recorded on this leg.</p>}
        {v.approaches.map(pass => <Attempt key={pass.circuit} pass={pass} visit={v} />)}
        {v.turn && <p className="whitespace-pre-wrap text-text-dim">West ramp · {time(v.turn.tick)} · {v.turn.reason}</p>}
      </section>)}
    </div>
    {!!sampled.length && <details className="border-t border-border">
      <summary className={summary}>Compare the fixed view</summary>
      <p className="mb-3">From the left seat, looking straight ahead. Negative angles are below the nose axis. Distances are from the threshold.</p>
      <div className={columns}>
        {sampled.map(({ v, pass }) => {
          // Equal readings can come from two flights. Only a checkpoint
          // after the actual samples makes this a shared observation.
          const shared = sourceTry(pass.samples.at(-1)?.tick);
          const prior = !shared && sameAim ? earlier(v)?.approaches.find(p => p.circuit === pass.circuit) : undefined;
          return <Angles key={v.since + "-" + pass.circuit} visit={v} pass={pass} prior={prior} shared={shared} />;
        })}
      </div>
      <p className={dim}>Net compares 1 NM with 0.2 NM and needs all three angles. The model excludes lines outside the central view, behind the nose or beyond visibility. Your actual view and motion between samples are unknown.</p>
      <p className="mt-2">Could pitch or bank explain what you saw? Pick one cue for your next approach.</p>
    </details>}
    {!!visits.length && <details className="border-t border-border">
      <summary className={summary}>Weather and Tower workload</summary>
      <p className={dim}>Elapsed minutes and seconds. The first nonempty note may link to a later ATIS on this visit. Call status describes delivery only. It cannot confirm a clearance.</p>
      {visits.map((v, index) => {
        // Contact closes an arrival. A diversion closes the abandoned
        // transit when the next visit begins, even without an approach.
        const shared = sourceTry(v.approaches.at(-1)?.contactAt ?? visits[index + 1]?.since);
        const prior = shared ? undefined : earlier(v);
        return <section key={v.since} className="py-2">
          <h4 className="mb-2 font-medium">{stop(v)}</h4>
          {shared && <p className="text-[#acf2ff]">Shared from Try {shared}</p>}
          <div className={columns}>
            <div>{prior && <p>Now</p>}<Work visit={v} /></div>
            {prior && <div><p>Previous</p><Work visit={prior} /></div>}
          </div>
        </section>;
      })}
      <p>Which task would you move earlier?</p>
    </details>}
    {previous && <details className="border-t border-border">
      <summary className={summary}>Previous trial · All approaches</summary>
      {!previous.visits.length && <p>No arrival recorded.</p>}
      {previous.visits.map(v => <section className={rule} key={v.since}>
        <h4 className="font-medium">{stop(v)}</h4>
        <Work visit={v} />
        {v.approaches.map(p => <p key={p.circuit}>Approach {p.circuit} · {p.goAround !== undefined && "Go-around · "}{direction(p)}</p>)}
      </section>)}
    </details>}
    {(review.truncated || previous?.truncated) && <p>Record limit reached. Later visits or attempts may be missing.</p>}
  </section>;
}
