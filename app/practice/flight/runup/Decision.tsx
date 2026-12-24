import { observed, reviewRunup, type Decision, type Runup } from "@/lib/practice/flight/runup";
import { stepMs } from "@/lib/practice/flight/session";
import { help, label, primary } from "../../avionics/styles";
import { button, titles } from "./RunupCard";
import type { BenchHost } from "./useBench";

const time = (tick: number) => (tick * stepMs / 1000).toFixed(2) + " s";
export const measure = (n: number) => n > 0 && n < 0.01 ? "<0.01" : n.toFixed(2);

export function Pause({ host }: { host: BenchHost }) {
  const { drill, pausedBy } = host;
  const p = observed(drill.current);
  return (
    <>
      <h2 className="text-xl font-semibold">Paused at {time(drill.current.tick)}</h2>
      {pausedBy === "lag" && <p className="text-sm text-accent-bright">Clock interrupted. No catch-up time added.</p>}
      <p className="text-sm">You have the controls. The throttle stays at {100 * p.throttle}%.
        The handle is {p.parkingBrake ? "set" : "released"}.</p>
      <p className={help}>{drill.current.instruments.stack.com.powered
        ? "Ground · COM 1 · 121.700 MHz · MIC 1" : "Stack dark"}</p>
      {drill.call !== "quiet" && <p>Call {drill.call} · No reply sent</p>}
      <button type="button" className={primary} onClick={host.resumeSteps}>Resume in steps</button>
      <button type="button" className={button} onClick={() => host.decide("discontinue")}>Discontinue</button>
    </>
  );
}

function Evidence({ drill, decision }: { drill: Runup; decision: Decision }) {
  const { comparison, remaining } = reviewRunup(drill, decision);
  const p = observed(drill.current);
  return (
    <>
      {!drill.limit && <p className={label}>Your decision · {decision === "continue" ? "Continue" : "Discontinue"}</p>}
      <h2 className="text-xl font-semibold">{drill.limit ? "Exercise suspended" : comparison}</h2>
      {drill.limit && <p className="text-accent-bright">{drill.limit === "pad"
        ? "The next step would leave the run-up pad." : "A continuous observation was lost."} Last committed sample shown.</p>}
      <dl className="grid gap-2 text-sm">
        <div>
          <dt className={label}>Brake hold</dt>
          <dd>{drill.firstMotion === null ? "No travel observed during this sample." :
            "First movement at " + time(drill.firstMotion) + " · " + measure(drill.distanceM) +
            " m traveled. A later stop cannot establish an uninterrupted hold."}</dd>
          {p.speedMps > 0 && <dd className="text-accent-bright">Still moving at {measure(p.speedMps)} m/s. Review pauses time only.</dd>}
        </div>
        <div>
          <dt className={label}>Power</dt>
          <dd>{drill.power?.supported
            ? time(drill.power.tick) + " · 50% · " + drill.power.rpm + " rpm · " + drill.power.oilPsi + " psi"
            : "No current half-power comparison."}</dd>
          <dd>{time(drill.current.tick)} · {100 * p.throttle}% · {p.rpm ?? "—"} rpm · {p.oilPsi ?? "—"} psi</dd>
        </div>
        <div>
          <dt className={label}>Interruption</dt>
          <dd>{drill.callTick === null ? "No cue received." :
            time(drill.callTick) + " · Call " + drill.call + " · No reply sent."}</dd>
        </div>
      </dl>
      {remaining.length > 0 && <p className="text-sm text-accent-bright">Still open · {remaining.map(i => titles[i]).join(", ")}</p>}
      <p className={help}>Trainer A, revision 1. At full demand even a set handle can allow movement.
        Control freedom, the area behind and briefing quality remain unverified. No departure or readiness judgment.</p>
      <p className="text-sm">Ask an instructor how to recover your place while keeping watch for movement.</p>
    </>
  );
}

export function Comparison({ host, decision }: { host: BenchHost; decision: Decision }) {
  return (
    <>
      <Evidence drill={host.drill} decision={decision} />
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" className={primary} onClick={() => host.retry()}>Retry same case</button>
        <button type="button" className={button} onClick={() => host.retry(host.variation === "steady" ? "interrupted" : "steady")}>
          {host.variation === "steady" ? "Try interrupted case" : "Try from idle"}
        </button>
      </div>
      {host.variation === "steady" && <p className={help}>The interrupted case starts with full demand already selected.</p>}
    </>
  );
}
