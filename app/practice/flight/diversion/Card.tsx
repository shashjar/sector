import { createContext, useContext } from "react";
import { observePlan, type Command } from "@/lib/practice/flight/diversion";
import { exercise, utc } from "@/lib/practice/flight/diversion/lesson";
import { key } from "../../avionics/styles";
import { clock, type FlightControls } from "../FlightRoom";

export type Controls = FlightControls<ReturnType<typeof observePlan>, Command>;
export const Watch = createContext<Controls | null>(null);

export function Brief() {
  return <section aria-label="Two ways to rehearse" className="mt-3 space-y-2 text-sm leading-relaxed">
    <p>{exercise.briefing} {exercise.decision}</p>
    {exercise.branches.map(branch => <p key={branch.choice} className="border-l-2 border-[#427983] pl-2">
      <b className="font-medium text-[#acf2ff]">{branch.choice}</b> · {branch.outcome}
    </p>)}
  </section>;
}

export function Update() {
  const controls = useContext(Watch);
  if (!controls || controls.seat.stage === "ramp" || controls.seat.stage === "home"
    || !controls.seat.seat.inFlight || controls.seat.seat.limitation) return null;
  const { seat: { request, full }, tick, input, submitting, review } = controls;
  const pending = request && request.result === undefined;
  const report = request?.result;
  return <section aria-label="Destination check" className="space-y-1 border-b border-border pb-3 sm:space-y-2">
    <h2 className="flex flex-wrap justify-between gap-2 font-semibold">
      Changing plan <span className="font-mono font-normal text-[#acf2ff]">Alder Bend · {utc(tick)}</span>
    </h2>
    <p className="text-text-dim" id="atis-request">
      Monitor 124.600 on Radio for ATIS.
      <span className="sr-only"> Wait for the next ATIS cycle. Your tuning stays as set.</span>
    </p>
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <button className={key} aria-describedby="atis-request"
        disabled={!input || submitting || !!pending || full}
        onClick={() => input?.enqueue({ kind: "requestUpdate" })}>Request update</button>
      <button className="min-h-11 text-[#acf2ff] underline" disabled={submitting}
        onClick={review}>Stop to discuss</button>
    </div>
    <div role="status">
      {pending ? <p>Waiting for the next cycle · up to 24 s of flight time</p>
        : report ? <p><span className="font-mono text-[#acf2ff]">
          {report.partial ? "Partial ATIS" : "ATIS heard"} · {clock(report.tick)} </span>{report.text}</p>
        : request ? <p>No ATIS words received for this request. Check Radio.</p> : null}
      {full && <p>Request log full. Radio still works.</p>}
    </div>
  </section>;
}
