"use client";

import { useLayoutEffect, useRef } from "react";
import { noteLimit, observePreflight } from "@/lib/practice/flight/preflight";
import { facts, fields, mission, notice, outcomes, prompts } from "@/lib/practice/flight/preflight/lesson";
import { field, heading, key, label, primary } from "../../avionics/styles";
import { LoadingStudy } from "../loading/LoadingStudy";
import { Decide, Review, type Study } from "./Decision";
import { Inspection } from "./Inspection";
import { FullReview, Route } from "./Route";
import { column, muted, nextStep, quiet, row, split, type Step } from "./shared";

function Brief({ state, dispatch }: Step) {
  const { next } = observePreflight(state);
  const message = state.receivedRevision ? notice.revised : notice.initial;
  return (
    <div className={split}>
      <div className={column}>
        <Route />
        <div className="space-y-2 text-sm">
          <p className="font-mono text-[#a8f4fb]">1800Z · Calm · {facts.visibility} · Clear</p>
          <p>Daylight · Runway {facts.runway} only · Instructor and observer aboard. Assume 80 L total fuel. Usable fuel, loading and performance unknown.</p>
          <p>Rebrief a change with your instructor or stay on the ground. Diversion options unverified.</p>
          <p className="border-t border-border pt-3">
            <span className="font-medium text-accent-bright">Training office · {message.id} · {message.time}</span>
            <span className="mt-1 block">{message.text}</span>
          </p>
        </div>
      </div>
      <div className={column}>
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-white">Brief your return</h2>
          <p className={muted}>Pick one cue, such as the movement of your aiming point. Your notes stay in this exercise.</p>
        </div>
        {fields.map(name => (
          <label key={name} className={heading}>
            {prompts[name].question}
            <textarea rows={2} maxLength={noteLimit} autoComplete="off" spellCheck={false}
              className={field + " mt-1 block py-2 font-normal"}
              value={state.notes[name]}
              onChange={event => dispatch({ kind: "note", field: name, text: event.currentTarget.value })} />
          </label>
        ))}
        <LoadingStudy key={state.flight} />
        <div className={row}>
          <button type="button" className={primary} onClick={() => dispatch({ kind: "visit", phase: next })}>{nextStep[next]}</button>
          <button type="button" className={quiet} onClick={() => dispatch({ kind: "visit", phase: "decision" })}>Decide now</button>
        </div>
      </div>
    </div>
  );
}

const titles = {
  brief: mission.route,
  inspect: "Inspect the left wheel",
  passenger: "A passenger interrupts",
  record: "Return to the wheel",
  decision: "Would you ask to start?",
  review: "Review your decision",
};

export function Preflight({ state, dispatch, onCold, back }: Step & { onCold?: (study: Study) => void; back?: () => void }) {
  const top = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const { phase } = state;
  const { last } = observePreflight(state);
  useLayoutEffect(() => {
    title.current?.focus({ preventScroll: true });
    if (top.current) top.current.scrollTop = 0;
  }, [phase, state.flight]);
  return (
    <div className="flex h-dvh flex-col [overflow-wrap:anywhere]">
      <header className="shrink-0 border-b border-border bg-surface">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-2 px-3 py-2 text-sm sm:px-5">
          {back && <button type="button" className={key} onClick={back}>Setup</button>}
          <span><strong className="text-accent-bright">Simulation</strong><span className="hidden lg:inline"> · West ramp · Flight {state.flight}</span></span>
          <span className="text-text-dim">
            <span className="hidden lg:inline">Trainer A · </span>
            <span className="font-mono text-white">{facts.callsign}</span>
            <span className="hidden lg:inline"> · Engine off</span>
          </span>
        </div>
      </header>
      <section ref={top} aria-label="Preflight" className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto max-w-5xl space-y-5 px-3 pt-4 pb-12 sm:px-5 sm:pt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className={label}>Before start · Fictional lesson</p>
              <p className={label + " lg:hidden"}>West ramp · Flight {state.flight} · Engine off</p>
              <h1 tabIndex={-1} ref={title} className="mt-1 text-2xl font-semibold tracking-tight text-balance text-white outline-none! sm:text-3xl">
                {phase === "review" && last ? outcomes[last.outcome] : titles[phase]}
              </h1>
            </div>
            {phase === "brief" && (
              <div role="group" aria-label="Briefing depth" className={row}>
                <button type="button" className={key} aria-pressed={!state.full}
                  onClick={() => state.full && dispatch({ kind: "detail" })}>Quick brief</button>
                <button type="button" className={key} aria-pressed={state.full}
                  onClick={() => !state.full && dispatch({ kind: "detail" })}>Full review</button>
              </div>
            )}
          </div>
          {phase === "brief" && state.full && <FullReview />}
          {phase === "brief" ? <Brief state={state} dispatch={dispatch} />
            : phase === "decision" ? <Decide state={state} dispatch={dispatch} />
            : phase === "review" ? <Review state={state} dispatch={dispatch} onCold={onCold} />
            : <Inspection state={state} dispatch={dispatch} />}
        </div>
      </section>
    </div>
  );
}
