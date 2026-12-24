import { Diagram, edge, place } from "@/app/practice/taxi/Diagram";
import { Routes } from "@/app/practice/taxi/controls";
import type { Movement } from "@/lib/practice/flight/ground-route";
import { compareBrief, planningField, reference, type Brief } from "@/lib/practice/flight/ground-route/brief";
import { groundWords } from "@/lib/practice/flight/ground";
import { field, type Action, type Feedback, type TraceProps } from "@/lib/practice/taxi";

function step(action: Action) {
  if (action.kind === "stop") return "a stop at " + place(field, action.at).label;
  const leg = edge(field, action.edge);
  if (leg.to === "corner") return "Alpha to the Bravo junction";
  if (leg.crosses) return "a crossing of Runway " + leg.crosses;
  return leg.via + " toward Runway " + (leg.to === "west" ? "18" : "27");
}

function Paper({ brief }: { brief: Brief }) {
  const { revision, attempt } = brief;
  const trace: TraceProps = { phase: "review", field: planningField(revision), attempt, reference: reference(revision) };
  return <SketchReview trace={trace} result={compareBrief(brief)} tick={brief.tick} revision={revision} />;
}

export function SketchReview({ trace, result, tick, revision }: {
  trace: Extract<TraceProps, { phase: "review" }>; result: Feedback; tick: number; revision: keyof typeof groundWords;
}) {
  const { attempt } = trace;
  const action = result.kind === "difference" ? attempt[result.index] : null;
  return (
    <div className="mt-4 border-t border-border pt-4 text-sm">
      <h3 className="label mb-2">{revision === "G1" ? "Original sketch" : "Revised sketch"} · Tick {tick}</h3>
      {result.kind === "difference" ? (
        <p>{action ? `At step ${result.index + 1}, your drawing shows ${step(action)}.` : `Your line ends before step ${result.index + 1}.`}
          {" "}The script calls for {step(trace.reference[result.index])}.</p>
      ) : result.kind === "match" ? <p>Your drawing matches this instruction.</p> : <p>Couldn’t compare this drawing.</p>}
      <details>
        <summary className="min-h-11 cursor-pointer py-3 text-text-dim">Compare lines</summary>
        <blockquote className="mb-3 border-l-2 border-[#85dbe5] pl-3 text-[#bce8ed]">{groundWords[revision]}</blockquote>
        <Diagram {...trace} />
        <Routes {...trace} />
      </details>
    </div>
  );
}

const locations: Record<Movement["place"], string> = {
  park: "Alpha west of 18", west: "Alpha before 18", clear: "Alpha east of 18", east: "Charlie junction",
  a2: "Alpha beyond Charlie", c1: "Charlie", corner: "Bravo junction", b1: "Bravo",
  b: "Bravo before 27", c: "Charlie before 27",
  a18w: "18 west line on Alpha", a18e: "18 east line on Alpha", b27: "27 line on Bravo",
  c27: "27 line on Charlie", p18: "18 protected area", p27: "27 protected area",
};

export function finding(event: Pick<Movement, "kind" | "place">) {
  const where = locations[event.place];
  switch (event.kind) {
    case "deviation": return event.place === "a2" ? "You continued past the Charlie turn. Ground had replaced the route to Bravo."
      : "You turned onto Charlie. Ground’s route stayed on Alpha to Bravo.";
    case "contact": return "The aircraft footprint touched the " + where + ". Treat the line as occupied and review with an instructor.";
    case "incursion": return "Simulated incursion at the " + where + ". The footprint entered without matching authority.";
    case "uncertain": return "Unresolved at " + where + ". Review the position and instructions with an instructor.";
    case "hold": return "You stopped short of the " + where + ". New instructions are required to continue.";
    case "stopped": return "You braked to a stop on " + where + ".";
    case "reached": return "Reached " + where + ".";
    case "crossing": return "Began the authorized crossing at the " + where + ".";
    case "tail-clear": return "The tail cleared the " + where + ".";
  }
}

function revisionName(event: Movement) {
  if (!event.revision) return "No complete receipt";
  return event.revision === "charlieStop" ? "Charlie amendment" : event.revision;
}

export function Review({ briefs, events }: { briefs: readonly Brief[]; events: readonly Movement[] }) {
  const first = events.find(event => ["deviation", "contact", "incursion", "uncertain"].includes(event.kind));
  const last = events.at(-1);
  const entry = events.find(event => event.kind === "incursion" && event.tick === first?.tick);
  const key = entry ?? first ?? (last?.kind === "hold" || last?.kind === "stopped" ? last : null);
  return (
    <section aria-label="Comparison">
      <h2 className="label mb-2">Actual taxi</h2>
      {key ? <p className="text-sm">{finding(key)} <span className="text-text-dim">Tick {key.tick} · {revisionName(key)}</span></p>
        : <p className="text-sm">No final hold was recorded in this attempt.</p>}
      {!!events.length && (
        <details>
          <summary className="min-h-11 cursor-pointer py-3 text-sm text-text-dim">Movement record</summary>
          <ol className="space-y-3 text-sm">
            {events.map((event, i) => {
              const { sample } = event;
              const pose = sample?.to;
              return (
                <li key={i} className="border-l border-border-strong pl-3">
                  <div className="text-xs text-text-dim">Tick {event.tick} · {revisionName(event)}</div>
                  {finding(event)}
                  {pose && <div className="font-mono text-xs text-text-dim">
                    E {pose.eastM.toFixed(2)} m · N {pose.northM.toFixed(2)} m · <span className="whitespace-nowrap">{pose.headingTrueDeg.toFixed(1)}°T · {pose.speedMps.toFixed(2)} m/s</span>
                  </div>}
                </li>
              );
            })}
          </ol>
        </details>
      )}
      {briefs.map(brief => <Paper key={brief.revision} brief={brief} />)}
      <p className="mt-3 text-sm">Which words set the limit at each runway? Discuss the stop with your instructor.</p>
      <p className="mt-2 text-xs text-text-dim">Exercise reference · U.S. FAA AIM Change 3, July 9, 2026 · §§ 4-3-18 and 2-3-5. Instructor review pending.</p>
    </section>
  );
}
