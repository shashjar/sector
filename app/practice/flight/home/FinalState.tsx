import type { ReactNode } from "react";
import type { FinishReview } from "@/lib/practice/flight/homePhase";
import { switches, type Switch } from "@/lib/practice/flight/parking/shutdown";
import { contactTime, time } from "../outbound/ArrivalChanges";
import { nameOf } from "./ExitChart";

const outcome: Record<FinishReview["end"], string> = {
  continued: "West ramp · Continued before shutdown",
  secured: "West ramp · Airplane secured",
  "stopped-early": "Stopped early · Flight incomplete",
  unresolved: "Unresolved · Flight incomplete",
  unsupported: "Outside model coverage · Flight incomplete",
};
const disclosure = "mb-2 min-h-11 cursor-pointer py-3 text-sm text-[#acf2ff]";
const show = (tick: number | null) => tick === null ? "No record" : time(tick);
const speed = (value: number) => (value * 3600 / 1852).toFixed(1) + " kt GS";

export function FinalState({ record, children }: { record: FinishReview; children: ReactNode }) {
  const { end, contact, surface, exit, calls, choices, briefs, authorized, route } = record;
  return <section aria-label="Return to parking" className="space-y-3 border-b border-border pb-3">
    <h3 className="text-base font-semibold">{outcome[end]}</h3>
    <p className="text-text-dim">The simulated pilot handled ground movement. Consider when you made each decision and what you had heard.</p>
    <div className="space-y-2 rounded-lg border border-border bg-surface p-3">
      <p>Wheel contact · {contactTime(contact)} · {speed(contact.speedMps)}</p>
      <p>{record.passedDelta && "Passed Delta · "}{exit ? "Stopped at " + nameOf(exit) : "Exit stop unconfirmed"}</p>
      <p>Last sample · {show(record.tick)} · {speed(surface.speedMps)} · {record.fuelL.toFixed(2)} L · Engine {record.engine}</p>
      {record.unresolved.length > 0 && <ul className="list-disc space-y-1 pl-4 marker:text-[#efbd76]">
        {record.unresolved.map(point => <li key={point}>{point}</li>)}
      </ul>}
    </div>
    <details>
      <summary className={disclosure}>Exit choice and position</summary>
      {record.omittedChoices > 0 && <p className="text-text-dim">Earlier choices omitted · {record.omittedChoices}</p>}
      <p className="mb-2 text-text-dim">Exit choices take effect at the start of a step.</p>
      <ul className="space-y-2">
        {choices.map((choice, index) => <li key={index}>
          <span className="font-mono text-xs text-[#acf2ff]">{time(choice.tick - 1)} </span>
          {choice.exit ? nameOf(choice.exit) : "End at touchdown"}{!choice.accepted && " · Unavailable"}
        </li>)}
      </ul>
      <p className="mt-2">Final plan · {nameOf(record.planned)}</p>
      <p>Runway 18 on landing roll · Entered {show(record.entered18)} · Cleared {show(record.cleared18)}</p>
      <p>Whole airplane clear of 27 · {show(record.cleared27)}</p>
      <p className="my-2 text-text-dim">Travel after contact · {record.distanceM.toFixed(1)} m · Positions at step end</p>
      <ol className="space-y-2">
        {record.events.map(({ tick, surface, detail, fuelL }, index) => <li className="border-l-2 border-[#3f6f7a] pl-3" key={index}>
          <span className="font-mono text-xs text-[#acf2ff]">{time(tick)} </span>{detail}
          <p className="text-text-dim">E {surface.eastM.toFixed(1)} m · N {surface.northM.toFixed(1)} m · {speed(surface.speedMps)} · {fuelL.toFixed(2)} L</p>
        </li>)}
      </ol>
    </details>
    <details>
      <summary className={disclosure}>Tower and Ground after landing ({calls.length})</summary>
      {calls.length ? <ol className="space-y-3">{children}</ol> : <p>No calls recorded.</p>}
      <h4 className="mt-4 font-semibold">Taxi brief</h4>
      {briefs.length ? briefs.map((brief, i) => <p key={i}>{time(brief.tick - 1)} · {nameOf(brief.exit)} via {brief.via === "F" ? "Foxtrot" : "Alpha"} to West ramp</p>)
        : <p>No route brief recorded.</p>}
      <h4 className="mt-3 font-semibold">Latest Ground exchange</h4>
      {route.held !== null ? <p>Hold position · {time(route.held)}</p> : <>
        <p>Route issued · {show(route.issued)}</p>
        <p>Received in full · {show(route.heard)}</p>
        <p>Readback matched · {show(route.readback)}</p>
      </>}
      {authorized.map((row, i) => <p key={i} className="mt-2 text-text-dim">
        Movement record · {row.delivery} · {row.next} of 3 legs used
        {row.retiredBy && " · Closed"}
      </p>)}
    </details>
    <details>
      <summary className={disclosure}>Controls and end checks</summary>
      <dl className="grid grid-cols-2 gap-2">
        {(Object.keys(switches) as Switch[]).map(id => <div key={id}>
          <dt className="text-text-dim">{switches[id]}</dt>
          <dd>{record.positions[id]}</dd>
        </div>)}
        <div><dt className="text-text-dim">Actual flaps</dt><dd>{record.flapsDeg.toFixed(1)}°</dd></div>
      </dl>
      <div className="mt-3 border-t border-border pt-2">
        {record.checks.length ? record.checks.map(row => <p key={row.title}>{row.title} · {row.state}</p>)
          : <p>End checks never started.</p>}
      </div>
    </details>
  </section>;
}
