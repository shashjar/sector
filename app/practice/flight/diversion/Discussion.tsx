import type { comparePlan } from "@/lib/practice/flight/diversion";
import { exercise, utc } from "@/lib/practice/flight/diversion/lesson";
import { clock } from "../FlightRoom";
import { contactTime, time } from "../outbound/ArrivalChanges";

type Plan = ReturnType<typeof comparePlan>;
type Attempt = { attemptNumber: number; comparison?: Plan };
const action = { beginClimb: "Began airwork", skip: "Set airwork aside", return: "Planned return", inbound: "Began return", discussion: "Last sample" };

function Outcome({ comparison: { record, arrival } }: { comparison: Plan }) {
  if (record.closedAt) return <p>
    Scenario boundary · Runway 27 closes at {utc(record.closedAt)}.
    {" "}{record.cleared ? "Already clear of 27. The exercise ends here even off the runway."
      : record.touchdown ? "Touchdown recorded. The aircraft had not cleared 27."
      : "No supported landing. No alternate field is modeled."}
    {" "}Freezing the last sample has no effect on aircraft speed.
  </p>;
  if (record.cleared) return <p>Clear of 27 at {time(record.cleared)}.</p>;
  if (record.touchdown && arrival?.touchdown) return <p>Touchdown at {contactTime(arrival.touchdown)}. No confirmation the aircraft cleared 27.</p>;
  return <p>Rehearsal ended before a confirmed landing.</p>;
}

function Decisions({ data }: { data: Plan["record"] }) {
  if (!data.choices.length && !data.requests.length) return <p>No update request or airwork decision recorded.</p>;
  return <details>
    <summary className="min-h-11 cursor-pointer content-center text-[#acf2ff]">What had reached you?</summary>
    <ol className="space-y-3">
      {data.choices.map(({ choice, tick, report, fragment, copy }) => <li key={choice} className="border-l-2 border-[#427983] pl-3">
        <p className="font-medium">{action[choice]} · {time(tick)}</p>
        {report ? <p>Last complete ATIS · {time(report.tick)} · {report.text}</p> : <p>No complete ATIS received.</p>}
        {fragment && <p>Later fragment · {time(fragment.tick)} · {fragment.text}</p>}
        {copy && <p className="text-text-dim">Last notes · {time(copy.tick)} · {Object.values(copy.notes).filter(Boolean).join(" · ") || "Blank"}</p>}
      </li>)}
    </ol>
    {data.requests.map(({ tick, result }) => <p className="mt-2" key={tick}>
      Request at {time(tick)} · {result ? (result.partial ? "Partial" : "Received") + " at " + time(result.tick)
        : result === null ? "No words received" : "Cycle unfinished"}
    </p>)}
  </details>;
}

export function Discussion({ attempts }: { attempts: readonly Attempt[] }) {
  if (!attempts.some(({ comparison }) => comparison?.record.releaseAt != null)) return null;
  return <section aria-label="Changing plan comparison" className="space-y-3 border-y border-border py-4">
    <h3 className="text-base font-semibold">When did you change plans?</h3>
    <p className="text-text-dim">Compare return decisions from liftoff. Timing here applies to this simulation only.</p>
    {attempts.map(({ comparison, attemptNumber }) => {
      const release = comparison?.record.releaseAt;
      if (!comparison || !release) return null;
      const { record } = comparison;
      const plan = record.choices.find(item => item.choice === "return");
      return <div key={attemptNumber} className="space-y-1">
        <h4 className="font-medium text-[#acf2ff]">Try {attemptNumber} · {plan
          ? "Return planned " + clock(plan.tick - release) + " after liftoff"
          : "No return plan recorded"}</h4>
        <Outcome comparison={comparison} />
        <Decisions data={record} />
      </div>;
    })}
    <p>{exercise.branches[0].followUp} {exercise.branches[1].followUp}</p>
  </section>;
}
