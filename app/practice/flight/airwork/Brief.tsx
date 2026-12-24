import { briefPrompts, type BriefKey } from "@/lib/practice/maneuvers";
import { targetFt } from "@/lib/practice/flight/airwork/flight";
import { caption, climb, feet, heading, source } from "./common";

const points: readonly BriefKey[] = ["clearing", "outside", "scan", "recovery"];

export function Source() {
  return (
    <p className="text-sm leading-relaxed text-text-dim">
      {source.book} · {source.edition} · Ch. {source.chapter}, {source.topic}. Fictional Trainer A
      settings apply only here. Review {climb.manual.toLowerCase()} with your instructor
      and the applicable airplane manual.
    </p>
  );
}

export function Brief() {
  return (
    <section aria-label="Climb brief" className="mt-3 max-w-3xl space-y-3 text-sm leading-relaxed">
      <p className="text-base">{climb.focus} Fly north over the practice lake in calm daylight.</p>
      <div className="flex flex-wrap justify-between gap-3 rounded-lg border border-border bg-surface p-3">
        {[["Start", "3,000 ft"], ["Level at", feet(targetFt) + " ft"], ["Aim near", "87 kt"], ["Heading", "357°M"]].map(([name, target]) => (
          <div key={name}>
            <p className={caption}>{name}</p>
            <p className={"mt-0.5 font-mono text-lg" + (name === "Level at" ? " text-accent-bright" : "")}>{target}</p>
          </div>
        ))}
      </div>
      <p><strong className={heading}>Say your clearing plan aloud.</strong> {climb.brief.clearing}
        {" "}Brief an escape option. Traffic detection and a clearing maneuver are outside this exercise.</p>
      <p>{climb.brief.outside} Compare airspeed, magnetic heading, coordination, engine indications and altitude trend.
        Say when you’ll start easing out of the climb. Altitudes are above mean sea level.</p>
      <p><strong className={heading}>Discontinue</strong> if you lose the horizon, the scan breaks down,
        speed keeps falling or you’re unsure. The simulation stops at its limits or after two minutes.</p>
      <p className="text-text-dim">Once climbing, you can request a trim change below the yoke controls.
        Watch the nose and cross-check the panel. Marking level-off records a decision only.</p>
      <details className="rounded-md border border-border px-3">
        <summary className="min-h-[44px] cursor-pointer content-center font-medium">Instructor questions and source</summary>
        <ul className="mb-3 list-disc space-y-1 pl-5 text-text-dim">
          {points.map(id => <li key={id}>{briefPrompts[id].ask}</li>)}
        </ul>
        <div className="pb-3"><Source /></div>
      </details>
    </section>
  );
}
