import { useContext, useState } from "react";
import type { ArrivalTrial, Guide, InboundCommand, InboundView } from "@/lib/practice/flight/inboundPhase";
import { key, field, primary } from "../avionics/styles";
import { Watch } from "./diversion/Card";
import { ExitPlan } from "./Finish";
import { nameOf } from "./home/ExitChart";
import { clock, type FlightControls } from "./FlightRoom";
import type { Controls } from "./outbound/FlightDeck";
import { ClockButton } from "./room/Clock";

type Arrival = Extract<Controls, { stage: "inbound" }>;
export const assist: Record<Guide | "climb", string> = {
  off: "Manual", quarry: "Quarry", join: "Join", downwind: "Downwind",
  base: "Base", final: "Final", flare: "Flare", climb: "Climb", crosswind: "Crosswind",
};

// Keep this action available even when the selected station is busy or a
// draft has the keyboard. Give the call editor no submission or reset event.
export function GoAround({ seat, running, send }: FlightControls<InboundView, InboundCommand>) {
  if (seat.stage !== "inbound" || seat.seat.limitation || seat.seat.arrival.landed) return null;
  return <ClimbAction going={seat.seat.arrival.goingAround} running={running} send={send} />;
}

export function ClimbAction({ running, send, going }: Pick<FlightControls<InboundView, InboundCommand>, "running" | "send"> & { going: boolean }) {
  return <button type="button" disabled={going}
    className="min-h-[44px] rounded-md border border-[#cf8b5e] bg-[#3a241b] px-[10px] text-sm font-semibold text-[#ffcfac] hover:bg-[#503122] disabled:opacity-75"
    onPointerDown={e => e.preventDefault()}
    onKeyDown={e => { if (e.key === "Enter" && e.repeat) e.preventDefault(); }}
    onClick={() => send({ kind: "goAround" })}>
    {going ? "Going around" : running ? "Go around" : "Go around and resume"}
  </button>;
}

export function StandbyPriority({ controls }: { controls: Arrival }) {
  const { seat, running, send } = controls;
  if (seat.arrival.goingAround || seat.limitation || seat.arrival.landed) return null;
  return <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
    <ClimbAction running={running} send={send} going={false} />
    <span className="text-xs text-text-dim">Leaves standby unchanged.</span>
  </div>;
}

export function ReturnChoice({ controls }: { controls: Extract<Controls, { canReturn: boolean }> }) {
  const [trial, set] = useState<ArrivalTrial>("normal");
  const changing = useContext(Watch);
  const { canReturn, submitting, running, send } = controls;
  return <>
    {changing ? <p>Return to Alder Bend · Following traffic</p> : <label className="block">Return to Alder Bend
      <select className={field + " mt-1"} value={trial} onChange={e => set(e.currentTarget.value as ArrivalTrial)}>
        <option value="normal">Following traffic</option>
        <option value="amended">Amended entry</option>
        <option value="occupied">Runway occupied</option>
      </select>
    </label>}
    <p className="text-text-dim">Use Chart to find the quarry and review the pattern. Check the weather again before calling Tower. Fly yourself or ask for help one leg at a time.</p>
    <ClockButton className={primary + " w-full"} disabled={!canReturn || submitting}
      onClick={() => send({ kind: "inbound", trial })}>{running ? "Begin return" : "Begin return and resume"}</ClockButton>
    {!canReturn && <p role="status">Finish the current radio exchange before returning.</p>}
  </>;
}

export function ArrivalStrip({ controls }: { controls: Arrival }) {
  const { input, seat: { arrival } } = controls;
  const { guide, availableGuide, positionHelp, leg } = arrival;
  const active = guide === "off" ? "Manual"
    : guide === "join" && leg === "downwind" ? "Assist · Downwind"
    : arrival.armed
      ? "Armed · " + assist[guide]
      : "Assist · " + assist[guide];
  return <div role="group" aria-label="Leg assistance"
    className="flex flex-wrap items-center justify-between gap-1 border-t border-border bg-surface px-2 py-1 text-sm">
    <div className="flex flex-wrap items-center gap-x-2">
      {leg !== "joining" && <span className="capitalize">{leg}</span>}
      <span className="text-[#a8f4fb]">{active}</span>
      {controls.planned && <span className="text-text-dim">Exit · {nameOf(controls.planned)}</span>}
      {positionHelp !== "off" && (positionHelp !== "between" || leg === "downwind" || leg === "joining") && <span className="text-accent-bright" role="status">
        Fix aid · {positionHelp === "between" ? "Between points" : positionHelp}
      </span>}
    </div>
    <div className="flex flex-wrap gap-1">
      {availableGuide.map(name => <button key={name} type="button" className={key}
        disabled={!input} onClick={() => input?.enqueue({ kind: "guide", leg: name })}>
        {name === "off" ? "Take control" : "Assist · " + assist[name]}
      </button>)}
    </div>
  </div>;
}

export function PatternCard({ controls, plan }: { controls: Arrival; plan: () => void }) {
  const { seat: { arrival, limitation }, input, submitting } = controls;
  const { descent, circuit, landed, identified, goingAround, positionHelp } = arrival;
  const help = positionHelp !== "off";
  const active = !landed && !limitation;
  return <section aria-label="Arrival plan" className="space-y-3">
    <h2 className="flex flex-wrap items-center justify-between gap-2 text-base font-semibold">
      Alder Bend <span className="font-mono text-xs text-text-dim">
        {controls.circuit ? circuit === 1 ? "Closed traffic" : "Rejoin " + (circuit - 1) : "Circuit " + circuit}
      </span>
    </h2>
    {circuit > 1 && identified === null && active && <p className="text-sm text-[#f8cc83]">
      New circuit. Check the runway again and listen for a new clearance.
    </p>}
    {!descent && active && <p className="text-sm text-text-dim">
      {controls.circuit
        ? "Plan your descent from downwind. Recheck ATIS, the runway and the next call before turning."
        : "Find the quarry on Chart. Plan when to descend, check ATIS and decide what you need to hear from Tower."}
    </p>}
    {descent && <p className="whitespace-pre-wrap border-l-2 border-[#427983] pl-2">
      <span className="font-mono text-xs text-[#acf2ff]">{clock(descent.tick)} </span>{descent.text}
    </p>}
    <button className={key + " w-full"} disabled={!active || submitting || arrival.descentFull} onClick={plan}>
      {descent ? "Revise descent" : "Plan descent"}
    </button>
    {arrival.descentFull && <p role="status">Descent notes full. Earlier versions stay in review.</p>}
    <fieldset className="space-y-1" disabled={!input || !active || goingAround}>
      <legend>Which runway do you see?</legend>
      <div className="flex flex-wrap items-center gap-1">
        {(["09", "18", "27", "36", null] as const).map(runway =>
          <button key={runway ?? "unknown"} className={key + " min-w-fit flex-1 aria-pressed:border-accent-bright aria-pressed:text-accent-bright"}
            aria-pressed={runway === null ? arrival.unsure : runway === identified}
            onClick={() => input?.enqueue({ kind: "identify", runway })}>{runway ?? "Unsure"}</button>)}
      </div>
    </fieldset>
    <button className={key + " w-full"} disabled={!input || !active} aria-pressed={help}
      onClick={() => input?.enqueue({ kind: "positionHelp", enabled: !help })}>
      {help ? "Hide position help" : "Show position help"}
    </button>
    {active && <ExitPlan controls={controls} />}
    <details>
      <summary className="min-h-11 cursor-pointer py-2 text-[#acf2ff]">{controls.circuit ? "Flying this circuit" : "Flying the return"}</summary>
      <div className="space-y-3 text-text-dim">
        {controls.circuit ? <>
          <p>Listen for Tower. Read back the traffic direction, runway and reporting point before turning. A takeoff clearance never authorizes a landing.</p>
          <p>Arm Crosswind in a straight climb. On the southbound leg choose Downwind. At the reporting point, give your position, runway and full-stop request. Position help marks a fix as you pass it.</p>
        </> : <p>Check your copy against the latest ATIS. Use the chart for the quarry, listen for your entry and report the position you actually reach. Position help marks a fix as you pass it.</p>}
        <p>On Cockpit, use <b>Look closer</b> to search a small part of the view. Magnification narrows your scan. Return to the seat to check the instruments. Reporting traffic in sight records your words. A hidden, interrupted or indistinct view leaves the sighting unconfirmed.</p>
        <p>Choose each assisted leg separately. The simulated pilot moves power, trim, flaps and the yoke. Assistance pauses when you type and resumes with the clock. Moving any of those controls yourself ends the assist.</p>
        <p>A button means the pilot can fly the leg. It cannot tell you if the turn is authorized. {controls.circuit
          ? "In this circuit a simple “continue” leaves the base turn to you. Check for landing clearance separately."
          : "When number two, wait for the base instruction. After a go-around with no traffic ahead, a simple “continue” leaves the turn to you."} Arm flare assistance on final.</p>
        <p>If you go around, the simulated pilot starts the climb. Fly first and call when ready. Listen for re-entry, choose each leg and check the runway again. A new circuit needs its own clearance.</p>
        <p>Assistance and position help are recorded in this attempt. No handling or landing proficiency is assessed.</p>
      </div>
    </details>
  </section>;
}
