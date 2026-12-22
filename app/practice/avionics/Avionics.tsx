"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { discrepancy, exercise, freshPanel, sections, type Panel, type Section } from "@/lib/practice/avionics";
import { Navigator } from "./Navigator";
import { Radios } from "./Radios";
import { Transponder } from "./Transponder";
import { help, key, label, primary } from "./styles";

const sources = [
  ["COM · GNC 255 §2.1", "https://static.garmin.com/pumac/190-01182-01_e.pdf#page=13"],
  ["Audio · GMA 340 p. 4", "https://static.garmin.com/pumac/GMA340AudioPanel_PilotsGuide.pdf#page=4"],
  ["Transponder · GTX 327", "https://static.garmin.com/pumac/190-00187-00_D.pdf#page=4"],
  ["FAA AIM · 4-1-20", "https://www.faa.gov/air_traffic/publications/aim_html/chap4_section_1.html"],
  ["GPS · FAA AIM Ch. 1", "https://www.faa.gov/Air_traffic/Publications/atpubs/aim_html/chap1_section_1.html"],
];

function References() {
  return (
    <details className="mt-5 border-t border-border py-3">
      <summary className="min-h-11 cursor-pointer py-2 text-sm text-text-dim">Trainer limits and references</summary>
      <p className={help + " max-w-3xl"}>
        This trainer combines simplified controls. Assignments are fictional and never transmitted.
        GPS checks only the order of practice labels. It has no navigation database or position source.
        Use your aircraft’s approved documents and installed equipment guides with your instructor.
      </p>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-3 text-xs">
        {sources.map(([name, url]) => (
          <a key={url} href={url} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-accent-bright">{name} ↗</a>
        ))}
      </div>
    </details>
  );
}

export function Avionics() {
  const [panel, setPanel] = useState(freshPanel);
  const [guided, setGuided] = useState(true);
  const [step, setStep] = useState(0);
  const [section, setSection] = useState<Section>("radios");
  const [feedback, setFeedback] = useState("");
  const [hint, setHint] = useState(false);
  const [revision, setRevision] = useState(0);
  const pane = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const complete = step === exercise.length;
  const goal = exercise[Math.min(step, exercise.length - 1)];

  function top() {
    pane.current?.scrollTo(0, 0);
    requestAnimationFrame(() => pane.current?.focus({ preventScroll: true }));
  }

  function check() {
    const issue = discrepancy(panel, step);
    if (issue) {
      setSection(issue.panel);
      setFeedback(issue.message);
    } else {
      setHint(false);
      setFeedback("");
      setStep(step + 1);
      setSection(exercise[step + 1]?.panel ?? "radios");
    }
    top();
  }

  function change(next: Panel) {
    setPanel(next);
    setFeedback("");
    if (complete && discrepancy(next, exercise.length - 1)) setStep(exercise.length - 1);
  }

  function reset() {
    dialog.current?.close();
    setRevision(revision + 1);
    setPanel(freshPanel());
    setStep(0);
    setSection("radios");
    setFeedback("");
    setHint(false);
    top();
  }

  return (
    <main className="flex h-dvh flex-col">
      <header className="shrink-0 border-b border-border bg-surface">
        <div className="mx-auto flex min-h-14 max-w-[72rem] items-center gap-3 px-3 sm:px-6">
          <Link href="/practice" prefetch={false} className="py-2 text-xs text-text-dim hover:text-text sm:text-sm">← All practice</Link>
          <span className="hidden border-l border-border pl-3 font-mono text-xs tracking-[.18em] sm:block">SECTOR</span>
          <span className="rounded border border-accent/40 bg-accent-wash px-2 py-1 font-mono text-[0.65rem] tracking-wider text-accent-bright uppercase">Simulation</span>
          <button className="ml-auto min-h-11 px-1 text-sm text-text-dim hover:text-text" onClick={() => dialog.current?.showModal()}>Reset</button>
        </div>
      </header>
      <div ref={pane} tabIndex={-1} className="relative min-h-0 flex-1 scroll-pt-16 overflow-y-auto focus:outline-none lg:scroll-pt-36">
        <div className="mx-auto max-w-[72rem] px-3 py-2 sm:px-6 sm:py-6">
          <div className="grid grid-cols-[1fr_auto] items-center gap-x-2">
            <h1 className="text-xl font-medium tracking-tight text-[#edf3f8] sm:text-3xl">Avionics practice</h1>
            <div className="flex gap-2 sm:row-span-2">
              {[true, false].map(value => (
                <div key={String(value)} className={guided === value ? "hidden sm:block" : ""}>
                  <button className={key} aria-pressed={guided === value} onClick={() => {
                    setGuided(value);
                    setFeedback("");
                    if (value) setSection(goal.panel);
                  }}>{value ? "Guided" : "Free practice"}</button>
                </div>
              ))}
            </div>
            <p className={help + " col-span-2 sm:col-span-1 sm:mt-1"}>Fictional exercise. No live radio, mic access or navigation.</p>
          </div>
          {guided && (
            <section className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-strong bg-surface p-3 sm:mt-4 sm:p-4 [@media(min-width:1024px)_and_(min-height:600px)]:sticky lg:top-2 lg:z-10"
              aria-label="Guided exercise">
              <div className="min-w-60 flex-1" aria-live="polite">
                <h2 className={label + " text-accent-bright!"}>
                  {complete ? "Exercise complete" : "Step " + (step + 1) + " of " + exercise.length + " · " + goal.title}
                </h2>
                <p className="mt-1 text-sm leading-relaxed">
                  {complete ? "The panel matches the final exercise settings. Explain what changed and confirm the loaded route aloud." : goal.task}
                </p>
                {!complete && hint && <p className={help + " mt-2 text-[#92e6eb]"}>{goal.hint}</p>}
                {feedback && <p className="mt-1 text-sm text-accent-bright">{feedback}</p>}
              </div>
              {complete ? (
                <button className={primary} onClick={reset}>Repeat exercise</button>
              ) : (
                <div className="hidden items-center gap-3 lg:flex">
                  <button className="min-h-11 px-2 text-sm text-text-dim hover:text-text" aria-expanded={hint}
                    onClick={() => setHint(!hint)}>{hint ? "Hide hint" : "Show hint"}</button>
                  <button className={primary} onClick={check}>Check step</button>
                </div>
              )}
            </section>
          )}
          <div className="sticky top-0 z-10 -mx-1 mt-2 grid grid-cols-[1fr_1.5fr_1fr] gap-1 bg-bg p-1 pb-2 lg:hidden">
            {(Object.keys(sections) as Section[]).map(id => (
              <button key={id} className={key} aria-pressed={section === id} onClick={() => { setSection(id); top(); }}>
                {sections[id]}
              </button>
            ))}
          </div>
          <div key={revision} className="mt-1 grid items-start gap-3 lg:mt-4 lg:grid-cols-2 lg:gap-4">
            <div className={section === "radios" ? "min-w-0" : "hidden min-w-0 lg:block"}>
              <Radios panel={panel} change={change} />
            </div>
            <div className="grid min-w-0 gap-3">
              <div className={section === "xpdr" ? "min-w-0" : "hidden min-w-0 lg:block"}>
                <Transponder xpdr={panel.xpdr} change={xpdr => change({ ...panel, xpdr })} />
              </div>
              <div className={section === "gps" ? "min-w-0" : "hidden min-w-0 lg:block"}>
                <Navigator gps={panel.gps} change={gps => change({ ...panel, gps })} />
              </div>
            </div>
          </div>
          <References />
        </div>
      </div>
      {guided && !complete && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-t border-border bg-surface px-3 py-2 lg:hidden">
          <button className="min-h-11 text-sm text-text-dim" onClick={top}>↑ Step {step + 1}/{exercise.length}</button>
          <button className="min-h-11 text-sm text-text-dim" aria-expanded={hint}
            onClick={() => { setHint(!hint); top(); }}>{hint ? "Hide hint" : "Show hint"}</button>
          <button className={primary} onClick={check}>Check step</button>
        </div>
      )}
      <dialog ref={dialog} aria-labelledby="reset-heading" className="m-auto w-96 max-w-[94vw] rounded-xl border border-border-strong bg-surface p-5 text-text backdrop:bg-black/70">
        <h2 className="text-lg font-medium" id="reset-heading">Reset the panel?</h2>
        <p className="mt-2 text-sm leading-relaxed">This clears the GPS plan, restores all controls and restarts the guided exercise.</p>
        <div className="mt-5 flex justify-end gap-3">
          <button className={key} onClick={() => dialog.current?.close()}>Cancel</button>
          <button className={primary} onClick={reset}>Reset panel</button>
        </div>
      </dialog>
    </main>
  );
}
