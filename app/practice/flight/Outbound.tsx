"use client";

import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import {
  observeHome, practiceHome, prepareHomeBravo, reviewHome, startHomeBravo, startHome,
  type HomeCommand, type HomeView, type World,
} from "@/lib/practice/flight/homePhase";
import type { Adapters } from "@/lib/practice/flight/session/adapters";
import type { Mode } from "@/lib/practice/flight/coach";
import { prepareCruise } from "@/lib/practice/flight/learning/cruise";
import { scanHome } from "@/lib/practice/flight/learning/home";
import { Setup } from "./room/Clock";
import { initial, type Pace } from "./room/pace";
import type { DepartureTrial } from "@/lib/practice/flight/outboundPhase";
import { Brake } from "./Finish";
import { GoAround } from "./Inbound";
import { Sight, type ReadSight } from "./trafficView/sight";
import { LocalRoom } from "./diversion";
import { Brief } from "./diversion/Card";
import type { FlightControls } from "./FlightRoom";
import { PreflightLink } from "./GroundLesson";
import { RampSeat } from "./ramp/RampSeat";
import { FlightDeck } from "./outbound/FlightDeck";
import { Guide } from "./outbound/Guide";
import { Plan } from "./outbound/Plan";
import { Review } from "./outbound/Review";

type Voice = { adapter: NonNullable<Adapters<World>["voice"]>; panel: (cockpit: boolean) => ReactNode };
const Trial = createContext<{ trial: DepartureTrial; voice?: Voice["panel"] }>({ trial: "normal" });
const entries = [
  ["bravo", "Bravo example"], ["cruise", "Cruise example"], ["ready", "West ramp"], ["cold", "Cold cockpit"],
] as const;
type Entry = typeof entries[number][0];

function Priority(controls: FlightControls<HomeView, HomeCommand>) {
  const view = controls.seat;
  if (view.stage === "home") return <Brake {...controls} seat={view.seat} />;
  return <GoAround {...controls} seat={view} />;
}

function Station(controls: FlightControls<HomeView, HomeCommand>) {
  const { seat: view, running, editing, submitting, send } = controls;
  const { trial, voice } = useContext(Trial);
  // Keep the physical stack, gaze, unfinished drafts and held controls
  // mounted when the learner commits the return plan.
  if (view.stage === "home") return <FlightDeck {...controls} voice={voice} stage="home" seat={view.seat} planned={view.planned} />;
  if (view.stage === "inbound") return <FlightDeck {...controls} voice={voice} stage="inbound" seat={view.seat} planned={view.planned} />;
  if (view.stage !== "ramp") {
    return <FlightDeck {...controls} voice={voice} seat={view.seat} stage={view.stage} canReturn={view.canReturn} />;
  }
  const next = view.canContinue && !running && !editing && !submitting;
  return <RampSeat {...controls} voice={voice} seat={view.seat} departure={<>
    {next && <p className="basis-full text-sm leading-5 text-[#ffda99]">
      The next exercise adds traffic on 27. Your position stays fixed. The hold line gap changes to the seat’s distance from the runway centerline ({Math.abs(view.seat.surface.northM).toFixed(1)} m).
    </p>}
    <button type="button" disabled={!next}
      className="min-h-11 rounded-md bg-accent-bright px-3 py-2 text-sm font-semibold text-bg disabled:opacity-60"
      onClick={() => send({ kind: "continue", trial }, "step")}>Continue to Tower</button>
    {!next && <p className="text-xs text-text-dim">{view.canContinue ? "Pause before the handoff."
      : !view.seat.runupReview || view.seat.runupReview.incomplete ? "The Bravo pad check was incomplete. Review and try again from the ramp."
      : "Hold at idle, neutral trim, flaps up and controls centered. Finish the Ground exchange."}</p>}
  </>} />;
}

export default function Outbound({ chooser, voice }: { chooser: ReactNode; voice?: Voice }) {
  const [entry, startAt] = useState<Entry>("bravo");
  const [trial, select] = useState<DepartureTrial | "plan">("normal");
  const changing = !voice && (entry === "ready" || entry === "bravo") && trial === "plan";
  const [amend, setAmend] = useState(false);
  const [mode, setMode] = useState<Mode>("independent");
  const [pace, setPace] = useState<Pace>("live");
  const supplied = entry === "cruise" ? "Supplied taxi, departure and climb" : entry === "bravo" ? "Supplied taxi to Bravo" : undefined;
  const sight = useRef<ReadSight>(null);
  // Only the private local bench accepts the synthetic radio adapter.
  return <Trial value={{ trial: trial === "plan" ? "normal" : trial, voice: voice?.panel }}><Sight value={sight}>
    <LocalRoom enabled={changing} lesson={{
      title: "Beyond the pattern",
      timing: { ...initial, pace }, learning: { mode, scan: scanHome, supplied },
      briefing: "Work Tower, fly west and find the bridge and dam. Practice a climb or return early. Call inbound, sequence behind traffic and decide whether to land.",
      chooser: <>
        {chooser}
        <fieldset className="@container my-4 min-w-0">
          <legend className="mb-2 text-sm text-text-dim">Start from</legend>
          <div className="grid gap-1.5 @min-[18rem]:grid-cols-2">
            {entries.map(([value, name]) => <label key={value}
              className="flex min-h-[44px] min-w-0 cursor-pointer items-center gap-2 rounded-md border border-border px-2 py-2 text-sm text-text-dim has-checked:border-[#76cfd8] has-checked:bg-[#103339] has-checked:text-[#a8f4fb] has-focus-visible:outline-2 has-focus-visible:outline-accent-bright">
              <input type="radio" name="entry" checked={entry === value} className="size-4 shrink-0 cursor-pointer accent-[#a8f4fb]"
                onChange={() => { startAt(value); if ((value === "cold" || value === "cruise") && trial === "plan") select("normal"); }} />{name}
            </label>)}
          </div>
          <p className="mt-2 text-sm leading-5 text-text-dim">
            {entry === "cruise" ? "Paused westbound near the bridge. The taxi, departure and climb are supplied. Use Card to shorten the exercise and plan your return."
              : supplied ? "Start paused at the hold. The taxi, run-up, calls, notes and elapsed time are a supplied example."
              : entry === "cold" ? "Explore the interrupted start. A disputed item prevents starting. Use the separate running example to taxi."
              : "Copy ATIS, work Ground and stop at the Bravo pad for the run-up exercise before taxiing to the hold."}
          </p>
          {entry === "ready" && <label className="mt-1 flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={amend} onChange={e => setAmend(e.currentTarget.checked)} />
            Include a taxi amendment
          </label>}
        </fieldset>
        {entry !== "cruise" && <label className="flex flex-wrap items-center gap-2 text-sm text-text-dim">Departure
          <select className="min-h-11 min-w-0 grow basis-44 rounded-md border border-border-strong bg-surface px-[6px] text-text sm:px-3"
            value={trial} onChange={event => select(event.currentTarget.value as typeof trial)}>
            <option value="normal">Local flight</option>
            {!voice && <option value="plan" disabled={entry === "cold"}>Changing plan</option>}
            <option value="cancel">Tower cancels</option>
            <option value="power">Power reduction</option>
          </select>
        </label>}
        {changing && <Brief />}
        <Setup mode={mode} onMode={setMode} pace={pace} onPace={setPace} />
      </>,
      illustration: <div className="space-y-4 text-sm leading-relaxed">
        <p className="font-mono text-xs tracking-wider text-[#a8f4fb]">N734KT · Alder Bend · Trainer A</p>
        <Guide />
        <Plan />
        <p>Set up the airplane yourself. A call can’t move it. Check the controls before resuming. Typing pauses the clock.</p>
        <p className="text-text-dim">Fictional Trainer A. On return, you can ask a simulated pilot to fly one leg at a time. You own the radio, route and landing decision. End at touchdown or use Card on return to plan an assisted exit, taxi and shutdown.</p>
      </div>,
      start: id => entry === "bravo" || entry === "cruise" ? startHomeBravo(id) : startHome(id, { kind: entry, trial: entry === "ready" && amend ? "holdBefore18" : "normal" }),
      replay: entry === "cruise" ? { label: "Replaying taxi, departure and climb…", prepare: prepareCruise }
        : supplied ? { label: "Replaying the example taxi…", prepare: prepareHomeBravo } : undefined,
      prepare: enter => <PreflightLink enabled={entry === "cold"} onCold={preflight =>
        enter(id => startHome(id, { kind: "cold", trial: "normal", preflight }))} />,
      observe: observeHome, compare: reviewHome, practicePoint: practiceHome,
      adapters: voice && { voice: voice.adapter },
      priority: Priority,
      measure(view): HomeCommand | null {
        if (view.stage !== "inbound") return null;
        const scan = sight.current?.();
        return scan?.targets === view.seat.targets ? { kind: "observe", scan } : null;
      },
      reportsConflict: view => !!view.seat.limitation || (view.stage === "inbound" && view.seat.arrival.landed)
        || (view.stage === "home" && !!view.seat.home.end),
      retryFromEntry: true, workspace: Station, slots: { review: Review },
    }} />
  </Sight></Trial>;
}
