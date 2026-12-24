"use client";

import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { field as airport } from "@/lib/practice/flight/fixtures/localLesson";
import {
  altitudeFtMsl, changeTrial, compareTrial, diversion, exercises, issue, nm, pin, recording, startTrial, tasKt, tasMps, visibilitySm,
  type Action, type Exercise, type Recording, type Trial,
} from "@/lib/practice/flight/pilotage";
import { field, heading, help, key, label, primary } from "../../avionics/styles";
import { Chart } from "./Chart";
import { Review, Timing } from "./Review";
import { Sighting } from "./Sighting";

const legs = { crosswind: recording("crosswind"), calm: recording("calm") };
const names = { crosswind: "Crosswind", calm: "Calm" };
const responses = { help: "Ask for help", return: "Find the dam", divert: "Divert to D" };
const { bridge, dam, quarry } = airport.landmarks;
const landmarks = { Dam: dam, Bridge: bridge, Quarry: quarry, D: diversion };
const [west, south, east, north] = airport.shelf.bounds;
const levels = airport.shelf.altitudeFtMsl.map(n => n.toLocaleString("en-US"));

function Notes() {
  return <details className="text-sm">
    <summary className="min-h-11 cursor-pointer content-center font-medium text-accent-bright">
      Chart coordinates and limits
    </summary>
    <p>Distances west and south of Alder Bend in nautical miles.</p>
    <dl className="my-2 font-mono text-sm">
      {Object.entries(landmarks).map(([name, [e, n]]) => <div key={name} className="flex flex-wrap justify-between gap-x-3">
        <dt>{name}</dt><dd>{-e / nm} W · {-n / nm} S</dd>
      </div>)}
    </dl>
    <p>The striped shelf covers {-east / nm}–{-west / nm} NM west and {-north / nm}–{-south / nm} NM south,
      from {levels[0]} to {levels[1]} ft above mean sea level (MSL).
      Edges count. D is a practice mark.</p>
    <p>Trainer A flies at {tasMps} m/s true airspeed (TAS). Visibility is {visibilitySm} statute miles. Left views
      use simulated optical magnification. Use the pilot’s notes if the bridge is hard to distinguish.</p>
    <p className={help + " mt-2"}>Fictional Alder Bend and Trainer A · Revision 1. Simplified scenery. True bearings clockwise
      from north. The clock advances only between recorded views. Unsaved estimates clear on exit.</p>
  </details>;
}

type LogProps = { trial: Trial; flight: Recording; dispatch: (a: Action) => void };

function Log({ trial, flight, dispatch }: LogProps) {
  const [error, setError] = useState(false);
  const { draft, prediction } = trial;
  function edit(name: keyof Trial["draft"]) {
    return {
      value: draft[name],
      onChange: (ev: { target: { value: string } }) => dispatch({ kind: "edit", field: name, value: ev.target.value }),
    };
  }
  function send(event: FormEvent) {
    event.preventDefault();
    if (issue(trial)) return setError(true);
    dispatch({ kind: prediction ? "submit" : "predict" });
  }

  return <form className="@container min-w-0 space-y-3 text-sm" onSubmit={send}>
    <h2 className={heading}>{prediction ? "Where were you at the call?" : "Predict the bridge call"}</h2>
    <Sighting flight={flight} timed={!!prediction} />
    {prediction ? <>
      <p>Your heading estimate was {prediction.heading}°T. How does the clock fit your estimate?</p>
      <div className="grid gap-2 @min-[15rem]:grid-cols-2">
        <label>NM west<input className={field} inputMode="decimal" maxLength={6} {...edit("west")} /></label>
        <label>NM south<input className={field} inputMode="decimal" maxLength={6} {...edit("south")} /></label>
      </div>
      <fieldset className="min-w-0">
        <legend>Your next move</legend>
        <div className="flex flex-wrap gap-1">
          {Object.entries(responses).map(([value, text]) =>
            <button key={value} type="button" className={key + " grow"} aria-pressed={draft.choice === value}
              onClick={() => dispatch({ kind: "edit", field: "choice", value })}>{text}</button>)}
        </div>
      </fieldset>
      {draft.choice === "divert" && <label className="block">Level to test at D · ft MSL
        <input className={field} inputMode="numeric" maxLength={4} {...edit("level")} />
        <span className={help}>Compare a straight line at 2,000–4,500 ft against the shelf. D is a practice mark.</span>
      </label>}
      <label className="block">Explain the drift or your uncertainty
        <textarea rows={2} className={field + " block py-2"} maxLength={300} {...edit("reason")} />
      </label>
    </> : <>
      <p>The pilot aims straight from the dam toward the quarry and holds that heading without wind correction.</p>
      <p>Predict the heading and the time from the dam until the bridge is directly off the left wing.</p>
      <div className="grid gap-2 @min-[15rem]:grid-cols-2">
        <label>Heading °T<input className={field} inputMode="decimal" maxLength={6} {...edit("heading")} /></label>
        <label>Elapsed time<input className={field} placeholder="m:ss or sec" maxLength={7} {...edit("elapsed")} /></label>
      </div>
      <p className={help}>Use degrees true. Enter minutes and seconds (m:ss) or total seconds.</p>
    </>}
    {error && issue(trial) && <p role="alert" className="text-sm text-accent-bright">{issue(trial)}</p>}
    <button className={primary + " w-full"} type="submit">
      {prediction ? "Compare my estimate" : "Log prediction"}
    </button>
  </form>;
}

/** Private stepped recording. Only the chart receives the reviewed path.
 * Switching wind retains separate answers in memory until the host unmounts. */
export default function Pilotage() {
  const [id, select] = useState<Exercise>("crosswind");
  const [trials, update] = useState(() => ({ crosswind: startTrial("crosswind"), calm: startTrial("calm") }));
  const panel = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const trial = trials[id], flight = legs[id];
  const stage = trial.submitted ? 3 : trial.prediction ? 2 : 1;
  const review = compareTrial(trial, flight);
  function dispatch(a: Action) {
    update(prev => ({ ...prev, [id]: changeTrial(prev[id], a) }));
  }
  useLayoutEffect(() => {
    panel.current!.scrollTop = 0;
    title.current!.focus({ preventScroll: true });
  }, [stage, id]);

  return <main className="flex h-dvh min-w-0 flex-col bg-bg text-text [overflow-wrap:anywhere]">
    <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-3 py-2 text-xs sm:px-6">
      <strong className="shrink-0 font-mono tracking-wide whitespace-nowrap text-accent-bright uppercase">Simulation</strong>
      <span className="hidden text-text-dim sm:inline">Alder Bend · Trainer A · Fictional field</span>
      <span className="font-mono text-text-dim">{stage} / 3<span className="hidden sm:inline"> · {stage === 1 ? "Predict" : stage === 2 ? "Locate" : "Review"}</span></span>
    </header>
    <section ref={panel} aria-label="Pilotage exercise" className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto grid max-w-[78rem] items-start gap-4 px-3 py-3 sm:p-6 lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-6">
        <section aria-label="Alder Bend chart" className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className={label}>{trial.original && !review ? "Revision after review" : "Pilotage · Alder Bend"}</p>
              <h1 ref={title} tabIndex={-1} className="text-xl font-semibold tracking-tight text-[#f0f5fa] outline-none! sm:text-2xl">
                {stage === 1 ? "Dam to quarry" : stage === 2 ? "Mark your position" : "Track review"}
              </h1>
            </div>
            <div role="group" aria-label="Wind recording" className="flex flex-wrap gap-1">
              {exercises.map(name => <button key={name} className={key + " px-4!"} aria-pressed={name === id}
                type="button" onClick={() => select(name)}>{names[name]}</button>)}
            </div>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-[#b5cbd2] sm:text-sm">
            <span>{flight.wind.kind === "calm" ? "Calm wind" :
              "Wind from " + String(flight.wind.fromTrueDeg).padStart(3, "0") + "°T · " + flight.wind.speedKt + " kt"}</span>
            <span>{tasKt.toFixed(1)} kt TAS</span>
            <span>{altitudeFtMsl.toLocaleString("en-US")} ft MSL</span>
          </div>
          {stage === 2 && trial.prediction && <Timing mine={trial.prediction} seconds={flight.abeamSec} />}
          <Chart estimate={trial.prediction && pin(trial.draft)} review={review}
            mark={stage === 2 ? point => dispatch({ kind: "pin", point }) : undefined} />
          <Notes />
        </section>
        <div className="min-w-0 rounded-xl border border-border-strong bg-surface p-3 sm:p-4">
          {review ? <Review review={review} revise={() => dispatch({ kind: "revise" })} />
            : <Log key={id + stage} flight={flight} trial={trial} dispatch={dispatch} />}
        </div>
      </div>
    </section>
  </main>;
}
