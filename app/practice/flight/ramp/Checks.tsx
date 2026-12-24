import { useState } from "react";
import { changeChecklist, type Attempt, type Command } from "@/lib/practice/flight/checklists";
import { key, primary } from "../../avionics/styles";
import { Kneeboard } from "../checklists/Kneeboard";
import { RunupCard, titles } from "../runup/RunupCard";
import { LandingBrief } from "./LandingBrief";
import { HandlingNote, type Controls } from "./TaxiBar";

const note = "text-sm leading-relaxed text-text-dim";
const starter = {
  idle: "Starter idle", cranking: "Cranking", interrupted: "Cranking interrupted", withheld: "Start withheld",
};

// Hold draft input outside the fixed-step model. Neither caret travel nor
// a keystroke can spend a simulation tick. A deliberate action resumes it.
function ColdStudy({ controls, sheet }: { controls: Controls; sheet: Attempt }) {
  // A pause can cancel a submission before the first tick. Retire a
  // draft only when the model replaces the selection on commit or reset.
  const [scratch, set] = useState<{ from: Attempt["selection"]; edit: Extract<Command, { kind: "edit" }> }>();
  const draft = scratch?.from === sheet.selection ? scratch.edit : undefined;
  const { seat, input, editing, send, edit } = controls;
  const state = draft ? changeChecklist(sheet, draft) : sheet;
  function dispatch(action: Command) {
    if (action.kind === "edit") {
      if (changeChecklist(sheet, action) !== sheet) set({ from: sheet.selection, edit: action });
      if (!editing) edit();
      return;
    }
    send({ kind: "checklist", action, ...(draft && action.kind !== "restart" ? { draft } : {}) });
  }
  return (
    <section aria-label="Cold study" className="space-y-3">
      {!controls.editing && <>
        <h2 className="font-semibold text-text">Cold cockpit · {starter[seat.starter]}</h2>
        {seat.preflight && <LandingBrief study={seat.preflight} />}
        <p className={note}>A disputed pre-start indication prevents rehearsing the full sequence. Explore the switches and an interrupted crank independently.</p>
        <div className="space-y-2 rounded-lg border border-border bg-surface p-3">
          <p className={note}>Ready for radio practice? Switch to a separate engine-running example. This replaces the aircraft settings. Your saved notes and unfinished checks stay in review.</p>
          <button className={primary} disabled={seat.starter === "cranking" || controls.submitting || !!draft}
            onClick={() => controls.send({ kind: "readyStudy" })}>{input ? "Use running trainer" : "Use running trainer and resume"}</button>
        </div>
      </>}
      <div className="space-y-2" onFocus={event => { if (event.target instanceof HTMLTextAreaElement) edit(); }}>
        {(editing || (draft && !controls.submitting)) && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className={note} role="status">{editing ? "Paused for writing. A checklist action resumes time."
              : "Unsaved recall. Keep it before switching trainers."}</p>
            <button className={key} onClick={() => dispatch({ kind: "pause" })}>Keep and resume</button>
            {!editing && draft && <button className={key} onClick={() => set(undefined)}>Discard unsaved recall</button>}
          </div>
        )}
        <Kneeboard state={state} dispatch={dispatch} />
      </div>
    </section>
  );
}

export function Checks({ controls }: { controls: Controls }) {
  const { seat, input } = controls;
  const { checklist, runup, runupReview, canRunup, settings, reading: { readings } } = seat;
  if (seat.phase === "cold" && checklist) return <ColdStudy controls={controls} sheet={checklist} />;
  return (
    <section aria-label="Taxi checks" className="space-y-3">
      <h2 className="font-semibold">Run-up · Bravo pad</h2>
      <p className="font-mono text-sm text-[#acf2ff]">
        {readings.volts ?? "—"} V · Flaps {readings.flapsDeg === null ? "—" : Math.round(readings.flapsDeg) + "°"} · {settings.controls.trim ? "Trim offset" : "Trim centered"}
      </p>
      {runup && !runupReview ? (
        <fieldset className="min-w-0 space-y-3" disabled={!input}>
          {runup.call === "pending" ?
            <div className="flex flex-wrap items-center justify-between gap-1 rounded-md border border-accent/60 bg-accent-wash px-2 py-1">
              <span role="status" className="text-sm text-accent-bright">Practice interruption</span>
              <button className={key} onClick={() => input?.enqueue({ kind: "runup", action: { kind: "defer" } })}>Defer call</button>
            </div> :
            <p className={note}>{runup.call === "deferred" ? "Call deferred. No reply sent. " : ""}Record only what you observe. Watch the engine readings and the airplane.</p>}
          <div className="flex flex-wrap items-center gap-2">
            <button className={key} onClick={() => input?.enqueue({ kind: "runup", action: { kind: "throttle", value: 0.5 } })}>Throttle 50%</button>
            <p className="font-mono text-sm">Travel {runup.distanceM.toFixed(2)} m</p>
          </div>
          <RunupCard drill={runup} command={action => input?.enqueue({ kind: "runup", action })} continuous />
          <p className={note}>Unresolved checks or discontinuing end this attempt for review.</p>
          <div className="flex flex-wrap gap-2">
            <button className={primary} onClick={() => input?.enqueue({ kind: "decision", decision: "continue" })}>Continue taxi</button>
            <button className={key} onClick={() => input?.enqueue({ kind: "decision", decision: "discontinue" })}>Discontinue</button>
          </div>
        </fieldset>
      ) : runupReview ? (
        <div>
          <p>{runupReview.comparison}</p>
          <p className={note}>{runupReview.remaining.map(check => titles[check]).join(" · ")}</p>
          <p className={note}>This records a simulator exercise only. No clearance to enter a runway.</p>
        </div>
      ) : (
        <>
          <p className={note}>If your route goes via Bravo, stop completely on the pad before the 27 hold for the run-up. Center the controls and take the yoke. Charlie has no run-up exercise.</p>
          <button className={primary} disabled={!canRunup || !input}
            onClick={() => input?.enqueue({ kind: "beginRunup" })}>Begin run-up</button>
        </>
      )}
      <HandlingNote />
    </section>
  );
}
