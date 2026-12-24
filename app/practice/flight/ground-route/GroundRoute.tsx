"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Diagram } from "@/app/practice/taxi/Diagram";
import { EditControls, Routes } from "@/app/practice/taxi/controls";
import type { Attempt, TraceProps } from "@/lib/practice/taxi";
import { field, trainer } from "@/lib/practice/flight/fixtures/localLesson";
import { planningField, type Brief } from "@/lib/practice/flight/ground-route/brief";
import { changeDrill, observeDrill, startDrill, type Command, type Decision, type Trial } from "@/lib/practice/flight/ground-route/drill";
import { stepMs } from "@/lib/practice/flight/session";
import { Overhead } from "./Overhead";
import { Review } from "./Review";

type View = ReturnType<typeof observeDrill>;
type Dispatch = (command: Command) => void;
const columns = "grid items-start gap-3 sm:gap-5 lg:grid-cols-[1.15fr_1fr] lg:gap-8";
const primary = "min-h-11 cursor-pointer rounded-lg bg-accent-bright px-4 py-2 text-sm font-semibold text-bg hover:bg-[#ffcd68] disabled:cursor-not-allowed disabled:opacity-50";
const button = "min-h-11 cursor-pointer rounded-lg border border-border-strong bg-surface px-4 py-2 text-sm font-medium hover:bg-surface-2";
const quiet = "min-h-11 cursor-pointer text-sm text-text-dim underline underline-offset-4 hover:text-text";

function Sketch({ revision, send }: { revision: Brief["revision"]; send: Dispatch }) {
  const [attempt, setAttempt] = useState<Attempt>([]);
  const trace: TraceProps = { field: planningField(revision), attempt, phase: "edit", append: action => setAttempt([...attempt, action]) };
  return (
    <div className={columns}>
      <Diagram {...trace} />
      <section aria-label="Drawing only">
        <p className="mb-3 text-sm text-text-dim">
          {revision === "charlieStop" ? "Start your new line at the next junction." : "Trace from West ramp."}
          {" "}Mark your stop. The dot follows your pencil.
        </p>
        <EditControls {...trace} undo={() => setAttempt(attempt.slice(0, -1))} reset={() => setAttempt([])} />
        <div className="mt-4 flex flex-wrap gap-x-5">
          <button className={primary} disabled={!attempt.length} onClick={() => send({ brief: attempt })}>Save my sketch</button>
          <button className={quiet} onClick={() => send("review")}>End attempt</button>
        </div>
        <Routes {...trace} />
      </section>
    </div>
  );
}

const station: Record<Decision, string> = {
  ramp: "West ramp", alpha: "Eastbound on Alpha", near18: "Approaching Runway 18",
  clear: "East of Runway 18", fork: "Approaching Charlie", bravo: "Approaching Bravo", near27: "Approaching Runway 27",
};
const ahead: Record<Exclude<Decision, "bravo">, string> = {
  ramp: "Taxi along Alpha", alpha: "Approach Runway 18", near18: "Cross Runway 18 on Alpha",
  clear: "Approach the junction", fork: "Stay on Alpha", near27: "Roll past the 27 line",
};

function title({ decision, phase, cue, track }: View) {
  if (phase === "ended") return "Review your taxi";
  if (phase === "diverted") return track.leg === "c1" ? "Turning onto Charlie" : "Beyond the junction";
  if (phase === "brief") return cue?.revision === "G1" ? "Plan the taxi" : "Rebrief the change";
  return station[decision];
}

function distance({ track, decision }: View) {
  const { eastM, northM } = track.aircraft;
  const { holds, points } = field;
  if (decision === "clear") return (points.east[0] - eastM).toFixed(0) + " m to the junction.";
  if (decision === "fork" || decision === "bravo") {
    const turn = decision === "fork" ? points.east : points.corner;
    return (turn[0] - eastM).toFixed(0) + " m to the junction.";
  }
  if (decision === "near18" || decision === "near27" || decision === "alpha") {
    const remaining = decision === "near27" ? holds.b27.line[1] - northM : holds.a18w.line[0] - eastM;
    return (remaining - trainer.noseM).toFixed(1) + " m from nose to holding line.";
  }
  return null;
}

function elapsed(tick: number) {
  const seconds = Math.floor(tick * stepMs / 1000);
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, "0")).join(":");
}

function Maneuvers({ seat, send }: { seat: View; send: Dispatch }) {
  const { phase, decision, track } = seat;
  return (
    <section aria-label="Choose a maneuver" className="space-y-3">
      {phase === "gap" ? (
        <p id="blocked" className="border-l-2 border-accent-bright pl-3 text-sm">Transmission blocked. Your crew can ask Ground to repeat.</p>
      ) : phase === "diverted" ? (
        <p className="text-sm">The exercise paused at the fork. You can brake here or review while rolling.</p>
      ) : phase === "unresolved" ? <p>Unable to confirm the instruction. End for review.</p> : null}
      {decision === "ramp" && <p className="text-sm">Choose turns, crossings and braking. The simulated crew sets speed. Time pauses between choices.</p>}
      {(phase === "move" || phase === "gap") && distance(seat) && <p className="text-sm text-text-dim">{distance(seat)}</p>}
      <div className="grid gap-2">
        {phase === "move" && (decision === "fork" || decision === "bravo") &&
          <button className={button} onClick={() => send("left")}>Turn left onto {decision === "fork" ? "Charlie" : "Bravo"}</button>}
        {phase === "move" && decision !== "bravo" &&
          <button className={decision === "ramp" ? primary : button} onClick={() => send("ahead")}>{ahead[decision]}</button>}
        {track.aircraft.speedMps > 0 && <button className={button} onClick={() => send("brake")}>Brake to a stop</button>}
        {phase === "gap" && <button className={button} onClick={() => send("repeat")}>Ask Ground to repeat</button>}
      </div>
      <button className={quiet} onClick={() => send("review")}>End attempt</button>
    </section>
  );
}

function Debrief({ seat, reset }: { seat: View; reset: (next: boolean) => void }) {
  const [revealed, setRevealed] = useState(false);
  const result = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (revealed) result.current?.focus();
  }, [revealed]);
  return (
    <div>
      {seat.end === "uncertain" && <p className="mb-3">Position or timing unresolved. Get fresh instructions before continuing.</p>}
      {revealed ? <div ref={result} tabIndex={-1} style={{ outlineColor: "#63808c", outlineWidth: 1, outlineOffset: 5 }}><Review briefs={seat.briefs} events={seat.events} /></div>
        : !!seat.briefs.length && (
          <>
            <p className="mb-3 text-sm">Where did Ground’s instructions change what you expected to do?</p>
            <button className={primary} onClick={() => setRevealed(true)}>Compare sketch and taxi</button>
          </>
        )}
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
        <button className={button} onClick={() => reset(false)}>Try again</button>
        <button className={quiet} onClick={() => reset(true)}>Next case</button>
      </div>
    </div>
  );
}

const trials: Trial[] = ["charlieStop", "holdBefore18", "normal"];

export function GroundRoute() {
  const [world, setWorld] = useState(() => startDrill(trials[0]));
  const pane = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const seat = observeDrill(world);
  const { track, phase, cue } = seat;
  const { speedMps, headingTrueDeg } = track.aircraft;
  const send: Dispatch = command => setWorld(changeDrill(world, command));
  const reset = (next: boolean) => setWorld(startDrill(next ? trials[(trials.indexOf(world.trial) + 1) % trials.length] : world.trial));

  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true });
    pane.current?.scrollTo(0, 0);
  }, [world]);

  return (
    <main ref={pane} className="h-dvh scroll-pt-14 overflow-y-auto wrap-anywhere">
      <header className="sticky top-0 z-10 border-b border-border bg-surface">
        <div className="mx-auto flex min-h-11 max-w-[70rem] flex-wrap items-center gap-x-3 px-3 text-xs sm:px-6">
          <span className="rounded border border-accent/40 bg-accent-wash px-2 py-1 font-mono text-accent-bright uppercase">Simulation</span>
          <span>Alder Bend <span className="block text-text-dim sm:ml-2 sm:inline">Fictional field</span></span>
          <span className="ml-auto font-mono text-text-dim">N734KT</span>
        </div>
      </header>
      <div className="mx-auto max-w-[70rem] px-3 py-3 sm:px-6 sm:py-7">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1 sm:mb-4">
          <h1 ref={heading} tabIndex={-1} aria-describedby={phase === "gap" ? "motion blocked" : "motion"}
            style={{ outlineColor: "#63808c", outlineWidth: 1, outlineOffset: 3 }}
            className="text-xl font-medium tracking-tight text-[#edf3f8] sm:text-3xl">{title(seat)}</h1>
          <p id="motion" className="font-mono text-xs text-text-dim sm:text-sm">
            {phase === "ended" ? "Ended" : "Paused"} · {speedMps ? (speedMps * 3600 / 1852).toFixed(1) + " kt" : "Stopped"}
            {" · "}{String(Math.round(headingTrueDeg) % 360).padStart(3, "0")}°T · {elapsed(track.tick)}
          </p>
        </div>
        {cue && (
          <div className="mb-3 sm:mb-5">
            <p className="label mb-1">Ground · 121.700 · Read back by crew</p>
            <blockquote className="border-l-2 border-[#85dbe5] pl-3 text-sm text-[#bce8ed] sm:text-lg">{cue.words}</blockquote>
          </div>
        )}
        {phase === "brief" && cue?.revision !== "G1" && (
          <p className="mb-3 text-sm">Aircraft · {station[seat.decision]} · {distance(seat)}</p>
        )}
        {phase === "brief" && cue ? <Sketch revision={cue.revision} send={send} /> : (
          <div className={columns}>
            <Overhead aircraft={track.aircraft} />
            {phase === "ended" ? <Debrief seat={seat} reset={reset} /> : <Maneuvers seat={seat} send={send} />}
          </div>
        )}
        {phase !== "brief" && (
          <details className="mt-3 max-w-xl text-sm text-text-dim">
            <summary className="min-h-11 cursor-pointer py-3">About this view</summary>
            <p>North is up. The dashed box shows the aircraft footprint. Signs are enlarged.
              Left and right arrows refer to the approaching pilot. The crew handles speed and radio.
              Time pauses at decisions. Braking takes distance.</p>
          </details>
        )}
        <p className="mt-3 text-xs leading-5 text-text-dim">Instructor review pending. This attempt stays in this tab. Leaving clears it.</p>
      </div>
    </main>
  );
}
