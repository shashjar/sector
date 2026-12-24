import { useMemo } from "react";
import { instrumentSeat } from "@/lib/practice/flight/indications";
import { stepMs } from "@/lib/practice/flight/session";
import { remainingRunwayM } from "@/lib/practice/flight/takeoff";
import { compare, type Choice, type Drill } from "@/lib/practice/flight/takeoff/drill";

const labels: Record<Choice, string> = {
  hold: "Stay stopped", roll: "Roll", reject: "Reject", brake: "Brake",
  rotate: "Rotate", pull: "Full pull", ease: "65% pull", center: "Center",
};
const time = (tick: number) => (tick * stepMs / 1000).toFixed(2) + " s";
const margin = (m: number) => Math.abs(m).toFixed(1) + (m < 0 ? " m past end" : " m ahead");

function result(r: NonNullable<ReturnType<typeof compare>>["reject"]) {
  if (!r) return "No supported result";
  return (r.kind === "stopped" ? "Stopped" : "Overrun") + " at " + r.seconds.toFixed(2) + " s · " + margin(r.remainingM);
}

export function FlightReview({ drill }: { drill: Drill }) {
  const { plane, decisions } = drill;
  const { roll, motion, rejected, release, end } = plane;
  const branch = useMemo(() => compare(drill), [drill]);
  const moved = roll?.permission === "takeoff" ? "Authorized at first motion on 27." : "Roll without takeoff authority.";
  return (
    <div className="tnum space-y-5 pb-8 text-sm leading-relaxed">
      <section className="space-y-1 border-t border-border pt-3">
        <h3 className="text-base font-medium text-white">{roll ? moved : "No takeoff roll."}</h3>
        {roll && <p>{roll.permission === "line up and wait" && "Line up and wait only. "}
          First motion at {time(roll.tick)}. Other traffic {roll.traffic}.
          {" "}Configuration at roll · {roll.configuration.join(", ") || "flaps up, engine running, parking brake released"}.
        </p>}
        {rejected && <p>Reject at {time(rejected.tick - 1)} · {rejected.speedMps.toFixed(2)} m/s on the ground · {margin(rejected.remainingM)}.</p>}
        {end && <p>Exercise ended · {end.reason}.</p>}
        {end?.contact && <p>Recontact during step {end.tick}. No landing or bounce modeled.</p>}
        {release && <p>Mains released at {time(release.tick)} · {release.air.airspeedMps.toFixed(2)} m/s through the air
          {" "}and {release.surface.speedMps.toFixed(2)} m/s over the ground.</p>}
        {motion.kind === "air" && <p>Last sample · {motion.air.positionM[2].toFixed(1)} m above the field
          {" "}· {(motion.air.groundMps[2] * 60 / 0.3048).toFixed(0)} ft/min measured.
          {" "}The lagged VSI showed {Math.round(instrumentSeat(plane.indications).readings.verticalFpm)} ft/min.</p>}
        {roll && <p>Largest centerline offset sampled · {plane.maxOffsetM.toFixed(2)} m.</p>}
      </section>
      {branch && (
        <section className="space-y-2 border-l-2 border-accent pl-3">
          <h3 className="text-base font-medium text-accent-bright">Same decision at {branch.seconds} s</h3>
          <p>The lever stopped at 25% after 4 s despite a full request. At this decision the trainer was moving at
            {" "}{branch.speedMps.toFixed(2)} m/s with {margin(branch.remainingM)}.</p>
          <p><strong>Idle and brake</strong><br />{result(branch.reject)}</p>
          <p><strong>Continue with full pull</strong><br />{result(branch.continue)}</p>
          <p className="text-text-dim">Both runs start from your snapshot. These are fictional outcomes. They establish no real stopping margin.</p>
        </section>
      )}
      <section>
        <h3 className="text-base font-medium text-white">Your decisions</h3>
        <p className="mt-1 text-text-dim">Elapsed time and dial readings at the end of each step. Ground distance is measured from the nose. Height is above the field.</p>
        <table className="mt-2 w-full text-right text-xs sm:text-sm">
          <thead className="text-text-dim">
            <tr><th className="py-2 text-left">Input</th><th>Time</th><th>IAS kt</th><th>RPM</th><th>Position</th></tr>
          </thead>
          <tbody>
            {decisions.map(({ choice, after }) => {
              const { readings: r } = instrumentSeat(after.indications);
              const m = after.motion;
              return (
                <tr key={after.tick + choice} className="border-t border-border">
                  <th scope="row" className="py-2 text-left font-medium">{labels[choice]}</th>
                  <td>{time(after.tick)}</td><td>{r.airspeedKt === null ? "Off scale" : Math.round(r.airspeedKt)}</td>
                  <td>{Math.round(r.rpm)}</td>
                  <td>{m.kind === "surface" ? margin(remainingRunwayM(m.surface)) : m.air.positionM[2].toFixed(1) + " m up"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <p className="text-text-dim">Simulation only · Trainer A, revision 1. No real performance data or instruction.</p>
    </div>
  );
}
