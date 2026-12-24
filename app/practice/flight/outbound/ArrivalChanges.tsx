import type { ArrivalReview } from "@/lib/practice/flight/inboundPhase";
import { stepMs } from "@/lib/practice/flight/session";

// Contact can occur inside the last step. Round before splitting the
// clock so 59.999 s cannot become a reading of 0:60.00.
export function time(tick: number) {
  const hundredths = Math.round(tick * stepMs / 10);
  const minutes = Math.floor(hundredths / 6000);
  return minutes + ":" + ((hundredths % 6000) / 100).toFixed(2).padStart(5, "0");
}

export function contactTime({ tick, fraction }: { tick: number; fraction: number }) {
  return time(tick - 1 + fraction);
}

const landing = {
  open: "No landing clearance",
  issued: "Tower issued a landing clearance",
  heard: "Clearance received in full",
  acknowledged: "Readback matched",
  disputed: "Check the clearance again",
  withdrawn: "Landing authority withdrawn",
  used: "Clearance used at touchdown",
  unresolved: "Unresolved at the end of this attempt",
} satisfies Record<ArrivalReview["permissions"][number]["state"], string>;

export function ArrivalChanges({ record }: { record: ArrivalReview }) {
  const { permissions, trafficReports } = record;
  return <div className="grid gap-4 md:grid-cols-2">
    <section>
      <h4 className="mb-2 font-medium">Landing clearance</h4>
      <ol className="space-y-2">
        {permissions.map(({ state, tick, circuit }, i) => <li key={i}>
          {permissions[i - 1]?.circuit !== circuit && <p className="mt-3 text-text-dim">Circuit {circuit}</p>}
          <span className="mr-2 font-mono text-[#acf2ff]">{state === "used" && record.touchdown?.tick === tick
            ? contactTime(record.touchdown) : time(tick)}</span>{landing[state]}
        </li>)}
      </ol>
    </section>
    <section>
      <h4 className="mb-2 font-medium">What could you see?</h4>
      {!trafficReports.length && <p>No traffic report recorded.</p>}
      <ol className="space-y-2">
        {trafficReports.map(({ tick, finished, claim, circuit, visibleFrom, lostAt, supported }, i) => <li key={i}>
          <p className="font-mono text-xs text-[#acf2ff]">{time(tick)}–{time(finished)} · Circuit {circuit}</p>
          {claim === "unseen" ? <p>You reported negative contact.</p> : <>
            <p>You reported traffic in sight. {supported ? "The view supported the report." : "The view could not confirm the report."}</p>
            {visibleFrom !== null && <p>Visible in the simulation from {time(visibleFrom)}.</p>}
            {lostAt !== null && <p>View lost at {time(lostAt)}.</p>}
          </>}
        </li>)}
      </ol>
      <p className="mt-2 text-text-dim">The simulation checks the view, which may include magnification. Only you know whether you recognized the traffic.</p>
    </section>
  </div>;
}
