import { useState } from "react";
import { spokenCallsign, type LessonSetup } from "@/lib/practice/lesson";
import { PatternPreview } from "./Pattern";
import { openWithSetup, setupLimits, sheetPath } from "./kneeboard/transfer";

export const defaultSetup: LessonSetup = {
  airplane: "C172",
  callsign: "N734SP",
  ramp: "Transient parking",
  goals: "Keep the runway in sight and make concise calls.",
};

export const primaryButton = "inline-flex min-h-11 items-center justify-center gap-3 rounded-lg bg-accent-bright px-5 py-2.5 text-sm font-semibold text-[#161207] transition-colors hover:bg-[#ffcd68] disabled:cursor-not-allowed disabled:bg-border-strong disabled:text-text";
export const secondaryButton = "inline-flex min-h-11 items-center justify-center rounded-lg border border-border-strong px-4 py-2.5 text-sm text-text hover:bg-surface-2";
const fieldClass = "mt-1.5 block min-h-11 w-full min-w-0 rounded-lg border border-border-strong bg-bg px-[12px] py-[10px] text-base font-normal text-text @2xl:text-sm";

export function Mode({ guided, setGuided }: { guided: boolean; setGuided: (value: boolean) => void }) {
  return (
    <div className="flex min-w-0 rounded-lg border border-border-strong bg-bg p-0.5 @max-2xs:flex-col" role="group" aria-label="Practice mode">
      {[true, false].map((value) => (
        <button key={String(value)} type="button" aria-pressed={value === guided}
          onClick={() => setGuided(value)}
          className="min-h-9 flex-1 rounded-md px-2 py-1 text-sm text-text-dim hover:text-text @2xs:whitespace-nowrap aria-pressed:bg-surface-2 aria-pressed:text-accent-bright">
          {value ? "Guided" : "From memory"}
        </button>
      ))}
    </div>
  );
}

export function Setup({ initial, initialDrill, guided, setGuided, phases, start, briefing }: {
  initial: LessonSetup;
  initialDrill?: string;
  guided: boolean;
  setGuided: (guided: boolean) => void;
  phases: string[];
  start: (setup: LessonSetup, phase: string, timed: boolean) => void;
  briefing: React.ReactNode;
}) {
  const [values, setValues] = useState(initial);
  const [phase, setPhase] = useState(initialDrill ?? phases[0]);
  const [timed, setTimed] = useState(!!initialDrill);
  const [blocked, setBlocked] = useState(false);
  function field(key: keyof LessonSetup, label: string) {
    return (
      <label className="block min-w-0 text-sm">
        {label}
        <input type="text" className={fieldClass} maxLength={setupLimits[key]} required
          autoComplete="off" spellCheck={key === "ramp"}
          value={values[key]}
          onChange={(event) => setValues({ ...values, [key]: key === "callsign" ? event.target.value.toUpperCase() : event.target.value })} />
      </label>
    );
  }

  return (
    <div className="mx-auto grid w-full max-w-[68rem] flex-1 grid-cols-1 content-center items-center gap-6 px-4 py-6 wrap-anywhere @max-2xs:px-[12px] @2xl:px-8 @2xl:py-10 @3xl:grid-cols-[1fr_1.05fr] @3xl:gap-10 @5xl:gap-16">
      <div className="min-w-0">
        <p className="font-mono text-xs tracking-[0.14em] text-accent-bright uppercase">KSQL · San Carlos</p>
        <h1 className="mt-3 text-3xl font-medium tracking-tight text-[#edf3f8] @3xl:text-4xl @5xl:text-5xl">Fly the pattern</h1>
        <p className="my-4 max-w-md text-[0.95rem] leading-relaxed text-text">
          Chair-fly two circuits with your instructor. Rehearse the calls, sketch each turn and decide what to do when the plan changes.
        </p>
        <div className="hidden overflow-hidden rounded-xl border border-border-strong @3xl:block"><PatternPreview /></div>
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-text-dim">
          <span>RWY 30</span><span>Right traffic</span><span>Day · Tower open</span>
        </p>
        {briefing}
      </div>
      <form className="grid min-w-0 grid-cols-1 gap-4 rounded-2xl border border-border-strong bg-surface p-4 shadow-xl @max-2xs:px-[12px] @2xl:p-6" onSubmit={(event) => {
        event.preventDefault();
        start(values, phase, timed);
      }}>
        <h2 className="text-xl font-medium tracking-tight text-[#edf3f8]">Set up your lesson</h2>
        <div>
          <div className="grid grid-cols-1 gap-3 @2xs:grid-cols-2">
            {field("airplane", "Airplane")}
            {field("callsign", "Callsign")}
          </div>
          <p className="mt-2 min-h-4 text-xs leading-relaxed wrap-anywhere text-text-dim">
            {values.callsign.trim() && <>On the radio · {spokenCallsign(values.callsign, values.airplane)}</>}
          </p>
        </div>
        {field("ramp", "Starting ramp")}
        <div className="text-sm">
          <label>
            Instructor’s goals
            <textarea className={fieldClass} rows={2} required maxLength={setupLimits.goals} value={values.goals}
              onChange={(event) => setValues({ ...values, goals: event.target.value })} />
          </label>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs leading-relaxed text-text-dim">
            <button type="button" className="min-h-9 text-accent-bright hover:underline"
              onClick={() => setBlocked(!openWithSetup(values))}>
              Open kneeboard <span aria-hidden="true">↗</span>
            </button>
            <span>Copies these four fields to a new tab.</span>
          </div>
          {blocked && (
            <p role="alert" className="text-xs leading-relaxed">
              New tab blocked. Allow pop-ups or{" "}
              <a href={sheetPath} target="_blank" rel="noreferrer" className="underline">open a blank sheet</a>.
            </p>
          )}
        </div>
        <label className="text-sm">Start at
          <select className={fieldClass} value={phase} onChange={(event) => setPhase(event.target.value)}>
            {phases.map((name, index) => <option key={name} value={name}>{index || timed ? name : "Briefing · full lesson"}</option>)}
          </select>
        </label>
        <Mode guided={guided} setGuided={setGuided} />
        <div className="text-xs leading-relaxed text-text-dim">
          <p>{guided ? "See a prompt at each decision. Hints are optional." : "Work from the situation alone. Prompts and hints are hidden."}</p>
          <label className="my-1 flex min-h-10 cursor-pointer items-center gap-2 text-sm text-text">
            <input className="size-4 accent-accent-bright" type="checkbox" checked={timed} aria-describedby={timed ? "drill-details" : undefined}
              onChange={(event) => setTimed(event.target.checked)} />
            Five-minute drill
          </label>
          {timed && (
            <p id="drill-details" className="mb-3 text-text">
              Start at {phase} and continue for five minutes or until shutdown.
              The timer pauses when you switch tabs. Finish the last decision at your pace.
            </p>
          )}
          <p>Scripted fixed-wing practice only. Aircraft details personalize the script. Verify procedures and performance with your instructor and aircraft manual.</p>
        </div>
        <button type="submit" className={primaryButton} disabled={Object.values(values).some((value) => !value.trim())}>
          {timed ? "Start drill" : "Start practice"} <span aria-hidden="true">→</span>
        </button>
      </form>
    </div>
  );
}
