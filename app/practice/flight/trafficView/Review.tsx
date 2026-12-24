import { type RefObject } from "react";
import { stepMs } from "@/lib/practice/flight/session";
import type { Neighbors } from "@/lib/practice/flight/neighbors";
import {
  association, protection, type Claim, type Observation, type Observer, type Scan,
} from "@/lib/practice/flight/trafficView";
import { heading, help, key, label, primary } from "../../avionics/styles";

export const claims = { negative: "No contact", unsure: "Possible contact", caller: "I see the caller" };
export const decisions = { around: "Go around", ask: "Ask Tower", unsure: "Unsure" };
export type Answer = { scan: Scan | null; claim: Claim; decision: keyof typeof decisions | null };
export const clock = (tick: number) => (tick * stepMs / 1000).toFixed(2) + " s";

const limits: Record<Observation["limit"], string> = {
  behind: "Behind the pilot and outside the view",
  outside: "Outside this view",
  weather: "Hidden by the weather limit",
  cabin: "Obscured by cockpit structure",
  blocked: "Blocked by an outside object",
  small: "Too little visible detail",
  partial: "Indistinct mark only",
  shape: "A silhouette was visible",
};

const findings = {
  unavailable: "No matching view and complete report are available.",
  unclaimed: "You did not claim to identify the caller.",
  unresolved: "This view cannot support that identification.",
  consistent: "The visible shape matched the reported aircraft in this recording. Recognition remains self-reported.",
};

export function Review({ traffic, own, answer, title, retry, changeExit, changeReception, interrupted }: {
  traffic: Neighbors; own: Observer; answer: Answer; title: RefObject<HTMLHeadingElement | null>;
  retry: () => void; changeExit?: () => void; changeReception?: () => void; interrupted: boolean;
}) {
  const { claim, scan, decision } = answer;
  const report = traffic.reports.at(-1);
  const index = traffic.tracks.findIndex(t => t.aircraft === report?.aircraft);
  const current = traffic.tracks[index];
  const sight = scan?.pair[index];
  const measured = protection(traffic, own);
  const conflict = measured["27"].conflict;
  return <section className="min-w-0 space-y-4 text-sm">
    <div className="space-y-1">
      <p className={label}>Recorded answer</p>
      <h2 ref={title} tabIndex={-1} className={heading + " outline-none!"}>
        {claims[claim]}{decision && " · " + decisions[decision]}
      </h2>
      <p>{findings[association(traffic, scan, claim, report)]}</p>
    </div>
    {current && report && <div className="space-y-1">
      <h3 className={heading}>{report.callsign} at {clock(traffic.tick - traffic.origin)}</h3>
      {report.heardTick < traffic.tick && <p className="border-l-2 border-[#74b9c2] pl-2 text-[#b4d9df]">
        Heard {clock(traffic.tick - report.heardTick)} ago · {report.text}
      </p>}
      <p>{current.leg === "rollout" ? "Rolling out" : current.leg === "crossing" ? "Crossing" :
        current.leg === "vacating" ? "Turning off" : current.leg === "clear" ? "Off the runway" : "On final"} ·
        {" "}{current.positionM.map(m => m.toFixed(1)).join(", ")} m</p>
      <p className={help}>Current east, north and height above field.</p>
      {sight && <>
        <p>{limits[sight.limit]}.</p>
        <p className="font-mono text-[#a7dce7]">
          {Math.abs(sight.relativeDeg) < .05 ? "Ahead" :
            `${Math.abs(sight.relativeDeg).toFixed(1)}° ${sight.relativeDeg < 0 ? "left" : "right"} of nose`}
          {" · "}{Math.round(sight.rangeM).toLocaleString("en-US")} m
        </p>
      </>}
    </div>}
    <div className="space-y-1">
      <h3 className={heading + (conflict ? " text-accent-bright!" : "")}>
        {conflict ? "Runway 27 conflict" : "Protected areas"}
      </h3>
      {(["27", "18"] as const).map(id => {
        const { overlap, touching, unknown } = measured[id];
        const entries = [...overlap, ...touching.map(who => who + " at edge")];
        return <p key={id}>Runway {id} · {unknown ? "Unknown" : entries.join(", ") || "No contact in this sample"}</p>;
      })}
      {conflict && <p>The runway was occupied at the final approach check. The preceding aircraft passed Delta and
        is still on the way to Echo. The pilot in the example chose to go around here.</p>}
      <p className={help}>The full footprint counts. Neither a sighting nor an empty sample gives a clearance or assures separation.</p>
    </div>
    <div className="grid gap-2">
      <button className={primary} type="button" onClick={retry}>Try this view again</button>
      {changeExit && <button className={key} type="button" onClick={changeExit}>
        Compare {traffic.exit === "E" ? "earlier exit at Delta" : "late exit at Echo"}
      </button>}
      {changeReception && <button className={key} type="button" onClick={changeReception}>
        {interrupted ? "Restore full report" : "Interrupt the report"}
      </button>}
    </div>
    <details>
      <summary className="min-h-11 cursor-pointer content-center text-accent-bright">Ask an instructor</summary>
      <p>What would you say if you lost the shape during your call? What else would you need before continuing?</p>
    </details>
  </section>;
}
