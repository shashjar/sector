import { useState } from "react";
import { Board } from "@/app/practice/walkaround/Board";
import type { Point } from "@/lib/practice/panel";
import { observePreflight } from "@/lib/practice/flight/preflight";
import {
  facts, registrations, response, station, type Flight,
} from "@/lib/practice/flight/preflight/lesson";
import { heading, key, label, primary } from "../../avionics/styles";
import { card, column, muted, quiet, row, split, summary, type Step } from "./shared";

function describe(flight: Flight) {
  return flight === "B"
    ? "A dark patch and several small spots lie on the pavement to the left of the tire."
    : "The wheel rests on even gray pavement with no distinct mark beside the tire.";
}

function Wheel({ state, dispatch }: Step) {
  const [point, mark] = useState<Point>();
  const { flight, report } = state;
  const pick = report && typeof report === "object" ? report : point;
  return (
    <div className={column}>
      <div className="[&_button]:min-h-11 [&_button]:min-w-11 [&>div>div]:flex-wrap">
        <Board station={station(flight)} guess={pick} pick={!report ? mark : undefined} />
      </div>
      {report ? state.phase === "record" && (
        <div className={card}>
          <p className={label}>Your observation · Self-reported</p>
          <p>{observePreflight(state).report}</p>
          <p className={muted}>The drawing cannot identify a cause or establish the condition of the airplane.</p>
        </div>
      ) : (
        <>
          <span role="status" className="sr-only">{point ? "Mark placed. Record mark to continue." : ""}</span>
          <div className={row}>
            <button type="button" className={key} disabled={!point}
              onClick={() => point && dispatch({ kind: "observe", report: point })}>Record mark</button>
            <button type="button" className={key}
              onClick={() => dispatch({ kind: "observe", report: "none" })}>Nothing to flag</button>
            <button type="button" className={key}
              onClick={() => dispatch({ kind: "observe", report: "unsure" })}>Unsure</button>
          </div>
          <details className="border-y border-border">
            <summary className={summary}>Read a description</summary>
            <p className="pb-2 text-sm">{describe(flight)}</p>
            <button type="button" className={key + " mb-3"}
              onClick={() => dispatch({ kind: "observe", report: "described" })}>Report a ground mark</button>
          </details>
        </>
      )}
    </div>
  );
}

function Passenger({ dispatch }: Step) {
  return (
    <div className={card}>
      <p className={label}>From the back seat</p>
      <blockquote className="text-xl leading-relaxed text-white">“Can you look at this video? Could we do a second landing like that?”</blockquote>
      <p>You just recorded your observation. The aircraft record is still open to check.</p>
      <div className={row}>
        {(["pause", "wait"] as const).map(answer => (
          <button key={answer} type="button" className={key}
            onClick={() => dispatch({ kind: "reply", answer })}>{response[answer]}</button>
        ))}
      </div>
    </div>
  );
}

function Records({ state, dispatch }: Step) {
  const { record } = observePreflight(state);
  return (
    <>
      <div className={card}>
        <p className={label}>Resume · Left wheel</p>
        <p>{state.passenger === "pause"
          ? "After a pause, pick up where you stopped. You recorded your observation before the video."
          : "The passenger will wait. Your observation is recorded."}</p>
        <p className={heading}>Which aircraft record applies?</p>
        <div className={row}>
          {registrations.map(aircraft => (
            <button type="button" key={aircraft} aria-pressed={record?.aircraft === aircraft}
              className={key + " min-w-24 font-mono"}
              onClick={() => dispatch({ kind: "consult", aircraft })}>{aircraft}</button>
          ))}
        </div>
        <div role="status">
          {record && (
            <div className="space-y-2 border-t border-border pt-3">
              <p className={label}>Training log · {record.id}</p>
              <p className={record.applies ? "text-[#a8f4fb]" : "text-accent-bright"}>
                {record.applies ? "Matches this airplane" : "Different airplane · Flying " + facts.callsign}
              </p>
              <p>{record.detail}</p>
            </div>
          )}
        </div>
      </div>
      <p className={muted}>Take an unexplained finding to your instructor and maintenance. Reading a log cannot resolve a discrepancy.</p>
    </>
  );
}

export function Inspection({ state, dispatch }: Step) {
  const { phase } = state;
  return (
    <div className={split}>
      <div className={column}>
        {phase === "inspect" ? (
          <>
            <p className="text-white">Check the wheel and pavement. Mark anything you would raise with your instructor or use the description.</p>
            <p className={muted}>One view cannot establish airworthiness.</p>
          </>
        ) : phase === "passenger" ? <Passenger state={state} dispatch={dispatch} /> :
          <Records state={state} dispatch={dispatch} />}
        {phase !== "inspect" && <div className={row}>
          <button type="button" className={phase === "record" ? primary : quiet}
            onClick={() => dispatch({ kind: "visit", phase: "decision" })}>
            {phase === "record" ? "Review the plan" : "Decide now"}
          </button>
          <button type="button" className={quiet}
            onClick={() => dispatch({ kind: "visit", phase: "brief" })}>Review brief</button>
        </div>}
      </div>
      <div className={column}>
        <Wheel key={phase} state={state} dispatch={dispatch} />
        {phase === "inspect" && <div className={row}>
          <button type="button" className={quiet}
            onClick={() => dispatch({ kind: "visit", phase: "decision" })}>Decide now</button>
          <button type="button" className={quiet}
            onClick={() => dispatch({ kind: "visit", phase: "brief" })}>Review brief</button>
        </div>}
      </div>
    </div>
  );
}
