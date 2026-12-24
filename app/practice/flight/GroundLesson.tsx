"use client";

import { useReducer, useRef, useState, type ReactNode } from "react";
import { beginPreflight, changePreflight, type Preflight as Plan } from "@/lib/practice/flight/preflight";
import { observeRamp, practiceHold, startRamp, type RampEntry, type Trial } from "@/lib/practice/flight/rampPhase";
import { FlightRoom } from "./FlightRoom";
import { Preflight } from "./preflight/Preflight";
import { RampSeat } from "./ramp/RampSeat";
import { RampReview } from "./ramp/Review";

// The setup is disposed on entry. Private preflight notes reach the cold
// study only through the explicit, validated handoff in the decision view.
export function PreflightLink({ enabled, onCold }: { enabled: boolean; onCold: (preflight: Plan) => void }) {
  const [state, dispatch] = useReducer(changePreflight, "A" as const, beginPreflight);
  const dialog = useRef<HTMLDialogElement>(null);
  const [seen, visit] = useState(false);
  return (
    <>
      {seen && <p className="mb-2 text-sm text-text-dim">
        Entering separately clears this preflight. {enabled ? "Open the cold cockpit from your decision to carry it forward."
          : "Choose Cold cockpit to return to your preflight."}
      </p>}
      {enabled && <button className="mr-4 min-h-[44px] rounded text-sm text-[#a8f4fb] underline underline-offset-4"
        type="button" onClick={() => { visit(true); dialog.current?.showModal(); }}>
        {seen ? "Resume preflight" : "Include preflight"}
      </button>}
      <dialog ref={dialog} aria-label="West ramp preflight" className="fixed inset-0 h-dvh max-h-none w-full max-w-none bg-bg text-text">
        <Preflight state={state} dispatch={dispatch} back={() => dialog.current?.close()}
          onCold={() => onCold(state)} />
      </dialog>
    </>
  );
}

const trials = [
  ["holdBefore18", "Changed crossing"],
  ["charlieStop", "Change near the fork"],
  ["normal", "Original route"],
] as const;
const key = "flex min-h-[44px] min-w-0 flex-1 basis-36 cursor-pointer items-center gap-2 rounded-md border border-border p-2 text-sm text-text-dim has-checked:border-[#76cfd8] has-checked:bg-[#103339] has-checked:text-[#a8f4fb] has-focus-visible:outline-2 has-focus-visible:outline-accent-bright";

export default function GroundLesson({ chooser }: { chooser: ReactNode }) {
  const [kind, begin] = useState<RampEntry["kind"]>("cold");
  const [trial, vary] = useState<Trial>("holdBefore18");
  const options = (
    <div className="mt-4 space-y-4">
      {chooser}
      <fieldset>
        <legend className="mb-2 text-sm text-text-dim">Entry point</legend>
        <div className="flex flex-wrap gap-2">
          {(["cold", "ready"] as const).map(id => (
            <label key={id} className={key}>
              <input type="radio" className="size-4 shrink-0 cursor-pointer accent-[#a8f4fb]" name="entry" checked={kind === id} onChange={() => begin(id)} />
              {id === "cold" ? "Cold cockpit" : "Already running"}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex flex-wrap items-center gap-2 text-sm text-text-dim">Ground scenario
        <select className="min-h-[44px] min-w-0 grow basis-44 rounded-md border border-border-strong bg-surface px-[6px] text-text sm:px-3"
          value={trial} onChange={event => vary(event.currentTarget.value as Trial)}>
          {trials.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
        </select>
      </label>
    </div>
  );
  return (
    <FlightRoom lesson={{
      title: "Alder Bend", chooser: options,
      briefing: "Copy ATIS, call Ground and draw your route. Control the airplane through a crossing, a turn and a stop before Runway 27. Allow 15–25 minutes.",
      illustration: <Orientation cold={kind === "cold"} />,
      start: id => startRamp(id, { kind, trial }),
      prepare: enter => <PreflightLink enabled={kind === "cold"}
        onCold={preflight => enter(id => startRamp(id, { kind: "cold", trial, preflight }))} />,
      retryFromEntry: true,
      observe: observeRamp,
      practicePoint: world => {
        const point = practiceHold(world);
        return point === "west" ? "the 18 hold" : point === "b" ? "the 27 hold" : null;
      },
      workspace: RampSeat,
      reportsConflict: seat => !!seat.limitation,
      slots: { review: RampReview },
    }} />
  );
}

function Orientation({ cold }: { cold: boolean }) {
  return (
    <section aria-label="Trainer A orientation" className="space-y-4 border-l border-border-strong pl-5 text-sm leading-relaxed">
      <p className="font-mono text-xs tracking-wider text-[#a8f4fb]">N734KT · West ramp · Trainer A</p>
      {cold && <p>A pre-start item is disputed. Explore an interrupted start with the engine off. Select the separate running example to taxi.</p>}
      <p>Taxi speed is in metres per second. The exercise supports turns up to 4 m/s. Try the controls at rest. The diagram shows your pencil line and cannot steer.</p>
      <p>Keep an eye on signs and speed when Ground calls. Typing pauses time. If you missed words, ask for a repeat.</p>
      <p className="text-text-dim">This fictional study ends before runway entry. No takeoff or aircraft-specific procedures.</p>
    </section>
  );
}
