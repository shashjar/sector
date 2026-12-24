import { useState } from "react";
import type { Exit, Phase } from "@/lib/practice/flight/homePhase";
import { key, primary } from "../avionics/styles";
import { clock } from "./FlightRoom";
import { ExitChart, nameOf } from "./home/ExitChart";
import type { Controls, HomeControls } from "./outbound/FlightDeck";
import { EndChecks } from "./parking/EndChecks";
import { SurfaceInset } from "./parking/SurfaceInset";

export const phaseTitle: Record<Phase, string> = {
  rollout: "Rollout", exit: "Runway exit", stopped: "Exit stop", taxi: "Taxi",
  foxtrot: "Foxtrot stop", parking: "Parking", shutdown: "West ramp", braking: "Braking",
};
const motion: Phase[] = ["rollout", "exit", "taxi", "parking", "braking"];
type Arrival = Extract<Controls, { stage: "inbound" }>;

export function Brake({ seat, running, send }: Pick<HomeControls, "seat" | "running" | "send">) {
  const { phase, end } = seat.home;
  if (end || !motion.includes(phase)) return null;
  return <StopAction braking={phase === "braking"} running={running} send={send} />;
}

export function StopAction({ braking, running, send }: Pick<HomeControls, "running" | "send"> & { braking: boolean }) {
  return <button type="button" disabled={braking}
    className="min-h-[44px] rounded-md border border-[#cf8b5e] bg-[#3a241b] px-[10px] text-sm font-semibold text-[#ffcfac] hover:bg-[#503122]"
    onPointerDown={e => e.preventDefault()}
    onKeyDown={e => { if (e.key === "Enter" && e.repeat) e.preventDefault(); }}
    onClick={() => send({ kind: "surface", action: "brake" })}>
    {braking ? "Braking" : running ? "Brake to stop" : "Brake and resume"}
  </button>;
}

function PlanButtons({ controls }: { controls: Arrival | HomeControls }) {
  const { planned, running, editing, submitting, send } = controls;
  const airborne = controls.stage === "inbound";
  return <fieldset disabled={editing || submitting || airborne && controls.seat.arrival.goingAround}>
    <legend className="mb-2 font-medium">{airborne ? "At touchdown" : "Change planned exit"}</legend>
    <div className="flex flex-wrap gap-1.5">
      {([null, "D", "E"] as const).map(id => (id || airborne) && <button key={id ?? "land"} type="button"
        className={key + " min-w-fit flex-1"} aria-pressed={planned === id}
        onClick={() => send({ kind: "finish", exit: id }, running ? undefined : "step")}>
        {id ? nameOf(id) : "End there"}
      </button>)}
    </div>
  </fieldset>;
}

export function ExitPlan({ controls }: { controls: Arrival }) {
  const { planned, seat: { arrival } } = controls;
  return <div className="space-y-2 border-t border-border pt-3">
    <PlanButtons controls={controls} />
    <p className="text-sm text-text-dim" role="status">
      {arrival.goingAround ? "Exit plan cleared. Choose again on the next approach."
        : planned ? "Simulated pilot will brake for " + nameOf(planned) + " and stop beyond the line. You handle the calls, taxi plan and shutdown."
        : "End at touchdown or choose an exit to continue through shutdown. An exit choice cannot authorize landing."}
    </p>
    <details>
      <summary className="min-h-11 cursor-pointer py-2 text-[#a8eff5]">Brief the exit and taxi</summary>
      <ExitChart planned={planned} />
      <p className="mt-2">Check the traffic ahead. The pilot can pass Delta for Echo if you plan it in time. No reversing or automatic switch to another exit. A go-around clears your choice.</p>
      <p className="mt-2 text-text-dim">On the ground, Brake to stop ends the movement exercise. Use Chart at the stop to check the whole airplane. Stay with Tower for the handoff.</p>
    </details>
  </div>;
}

function ExitUpdate({ controls }: { controls: HomeControls }) {
  const { home, surface } = controls.seat;
  if (home.end || home.phase !== "rollout" && !(home.phase === "exit" && surface.headingTrueDeg === 270)) return null;
  return <>
    <PlanButtons controls={controls} />
    <p className="text-text-dim">Changing exits needs room to slow. Brake to stop ends the exercise.</p>
  </>;
}

export function SurfaceChart({ controls }: { controls: HomeControls }) {
  const { planned, seat: { surface, home } } = controls;
  const boundary = Math.abs(surface.northM + 60) < 18;
  return <section className="space-y-3 text-sm leading-5" aria-label="Exit chart">
    <ExitChart planned={planned} surface={surface} />
    <p className="text-text-dim">Only your airplane is shown. Check outside for traffic.</p>
    <figure>
      <figcaption className="mb-1 font-semibold">Footprint · true scale</figcaption>
      <div className="overflow-hidden rounded-md border border-border-strong">
        <SurfaceInset surface={surface} boundary={boundary} />
      </div>
      <p className="mt-2 text-text-dim">The box includes nose, tail and both wings. Check it against the holding position marking. Shading marks the protected area.</p>
    </figure>
    <ExitUpdate controls={controls} />
    {home.phase === "stopped" && <p>Report where you stopped. After the handoff, compare the route you heard with this map and brief it on Card.</p>}
  </section>;
}

function TaxiBrief({ controls }: { controls: HomeControls }) {
  const { seat: { home: { brief } }, input, submitting } = controls;
  const [exit, choose] = useState<Exit | null>(brief?.exit ?? null);
  const [via, route] = useState<"A" | "F" | null>(brief?.via ?? null);
  const changed = exit !== brief?.exit || via !== brief?.via;
  return <section aria-label="Taxi brief" className="space-y-3">
    <fieldset className="space-y-2" disabled={!input || submitting}>
      <legend className="mb-2">Leaving the runway on</legend>
      <div className="flex gap-2">
        {(["D", "E"] as const).map(id => <button className={key + " flex-1"} key={id}
          aria-pressed={exit === id} onClick={() => choose(id)}>{nameOf(id)}</button>)}
      </div>
    </fieldset>
    <fieldset disabled={!input || submitting}>
      <legend className="mb-2">Then via</legend>
      <div className="flex gap-2">
        {(["A", "F"] as const).map(id => <button className={key + " flex-1"} key={id}
          aria-pressed={via === id} onClick={() => route(id)}>{id === "A" ? "Alpha" : "Foxtrot"}</button>)}
      </div>
    </fieldset>
    <button className={key + " w-full"} disabled={!input || submitting || !exit || !via || !changed}
      onClick={() => exit && via && input?.enqueue({ kind: "taxiBrief", exit, via })}>
      {brief ? "Revise brief" : "Brief taxi"}
    </button>
    {brief && <p className="border-l-2 border-[#6caaa9] pl-2">
      <span className="font-mono text-xs text-[#a8f4fb]">{clock(brief.tick - 1)} </span>
      {nameOf(brief.exit)} · {brief.via === "F" ? "Foxtrot" : "Alpha"} · West ramp
    </p>}
    <button className={primary + " w-full"} disabled={!input || submitting || !brief || changed}
      onClick={() => input?.enqueue({ kind: "surface", action: "taxi" })}>Assist · Taxi</button>
    <p className="text-text-dim">Confirm the route first. The pilot will stop on Foxtrot before turning into the ramp. A Ground call while taxiing stops the assist and ends the exercise.</p>
  </section>;
}

export function FinishCard({ controls }: { controls: HomeControls }) {
  const { seat: { home, surface, endChecks }, input, submitting } = controls;
  const { phase, end } = home;
  return <section aria-label="After landing" className="space-y-3">
    <h2 className="text-base font-semibold">{end === "secured" ? "Airplane secured"
      : phase === "shutdown" ? "At West ramp" : "Return to West ramp"}</h2>
    {end === "secured" ? <>
      <dl aria-label="Final checks" className="divide-y divide-border rounded-md border border-border bg-surface px-3">
        {endChecks?.rows.map(row => <div key={row.title} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <dt>{row.title}</dt>
          <dd className="font-medium text-[#9fe3c6]">{row.state}</dd>
        </div>)}
      </dl>
      <p>The simulated pilot handled rollout and taxi. Which call or check took the most attention?</p>
      <p className="text-text-dim">Use Review flight to compare your decisions with the radio calls, route and final settings.</p>
    </> : end ? <p>{controls.seat.limitation}</p> : <>
      {!input && <p role="status" className="text-text-dim">Resume to work the controls.</p>}
      {phase === "stopped" ? <>
        <p>Use Chart to check your stop. Report clear to Tower, acknowledge the handoff and call Ground. Request West ramp and read back the route.</p>
        <TaxiBrief controls={controls} />
      </> : phase === "foxtrot" ? <>
        <p>Stopped on Foxtrot. Check Chart, your remaining route and the ramp. If in doubt, ask Ground to say again before moving.</p>
        <button className={primary + " w-full"} disabled={!input || submitting}
          onClick={() => input?.enqueue({ kind: "surface", action: "park" })}>Assist · Park</button>
        <p className="text-text-dim">A Ground call while parking stops the assist and ends the exercise.</p>
      </> : endChecks ? <fieldset className="min-w-0" disabled={!input}>
        <EndChecks checks={endChecks} brake={surface.parkingBrake}
          send={action => input?.enqueue({ kind: "shutdown", action })} />
      </fieldset> : <>
        <ExitUpdate controls={controls} />
        <p>Simulated pilot handling. Monitor the turn and use Chart to check position.</p>
      </>}
    </>}
  </section>;
}

// Remain visible when the pilot has the cockpit, chart or radio open.
export function AfterLanding({ controls, open }: { controls: HomeControls; open: (name: "Card" | "Chart") => void }) {
  const { seat: { surface, home }, planned } = controls;
  const { phase } = home;
  if (home.end) return null;
  const moving = motion.includes(phase);
  const chart = moving || phase === "stopped";
  return <div role="group" aria-label="Taxi assistance"
    className="flex flex-wrap items-center justify-between gap-1 border-t border-border bg-surface px-2 py-1 text-sm">
    <span className="font-mono text-xs text-[#a8f4fb]">
      {moving ? "Assist" : "Stopped"} · {(surface.speedMps * 3600 / 1852).toFixed(1)} kt GS
      {phase === "rollout" && (home.passedDelta ? " · Past Delta" : " · " + nameOf(planned))}
    </span>
    <div className="flex flex-wrap gap-1">
      {chart && <button className={key} onClick={() => open("Chart")}>Check position</button>}
      {!moving && <button className={key} onClick={() => open("Card")}>
        {phase === "shutdown" ? "End checks" : phase === "foxtrot" ? "Parking" : "Taxi brief"}
      </button>}
    </div>
  </div>;
}
