"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import {
  blankInputs, compareLimits, measureKeys, reportKeys, reports, type Inputs, type Measure, type ReportId,
} from "@/lib/practice/minimums";
import { ComparisonGrid, type Column } from "./ComparisonGrid";
import { ComparisonNotes, Discussion, type Answers } from "./Discussion";

const primary = "min-h-11 rounded-lg bg-accent-bright px-4 text-sm font-semibold text-[#161207] hover:bg-[#ffcd68]";
const secondary = "min-h-11 rounded-lg border border-border-strong px-3 text-sm hover:bg-surface-2";

function Sources() {
  return (
    <section className="mt-6 border-t border-border pt-5 text-xs leading-relaxed text-text-dim">
      <h2 className="mb-2 text-sm text-text">FAA study references</h2>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <a href="https://www.faa.gov/sites/faa.gov/files/2022-06/risk_management_handbook_2A.pdf"
          target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-text">
          Risk Management Handbook · FAA-H-8083-2A · Ch. 2–3 ↗
        </a>
        <a href="https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/aviation_instructors_handbook/16_aih_appendix_d.pdf"
          target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-text">
          Personal Minimums Checklist · FAA-H-8083-9B · App. D ↗
        </a>
        <a href="https://www.faa.gov/sites/faa.gov/files/2022-11/PAVE_0.pdf"
          target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-text">
          PAVE checklist ↗
        </a>
      </div>
    </section>
  );
}

export function Minimums() {
  const pane = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<ReportId>("initial");
  const [scenarios, setScenarios] = useState<Partial<Record<ReportId, Inputs>>>({});
  const [limits, setLimits] = useState({ personal: blankInputs, instructor: blankInputs });
  const [discuss, setDiscuss] = useState(false);
  const [answers, setAnswers] = useState<Partial<Record<ReportId, Answers>>>({});
  const report = reports[selected];
  const scenario = scenarios[selected] ?? report.values;
  const edited = measureKeys.some((key) => scenario[key] !== report.values[key]);
  const entries = { scenario, ...limits };
  const { rows } = compareLimits(scenario, limits.personal, limits.instructor);

  function change(column: Column, key: Measure, value: string) {
    if (column === "scenario") {
      setScenarios({ ...scenarios, [selected]: { ...scenario, [key]: value } });
    } else {
      setLimits({ ...limits, [column]: { ...limits[column], [key]: value } });
    }
  }

  function switchView() {
    setDiscuss(!discuss);
    pane.current?.scrollTo(0, 0);
    requestAnimationFrame(() => pane.current?.focus({ preventScroll: true }));
  }

  return (
    <main className="flex h-dvh flex-col">
      <header className="shrink-0 border-b border-border bg-surface">
        <div className="mx-auto flex min-h-14 max-w-[68rem] flex-wrap items-center justify-between gap-x-2 px-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/practice" prefetch={false} className="py-2 text-xs text-text-dim hover:text-text sm:text-sm">← All practice</Link>
            <span className="hidden border-l border-border pl-4 font-mono text-xs tracking-[.18em] sm:block">SECTOR</span>
            <span className="rounded border border-accent/40 bg-accent-wash px-2 py-1 font-mono text-[0.65rem] tracking-wider text-accent-bright uppercase">Simulation</span>
          </div>
          <button className="rounded-lg border border-border-strong px-2 py-2 text-xs hover:bg-surface-2 sm:px-3 sm:text-sm"
            onClick={switchView}>{discuss ? "Edit values" : "Discuss"}</button>
        </div>
      </header>
      <div ref={pane} tabIndex={-1} className="relative min-h-0 flex-1 overflow-y-auto focus:outline-none">
        <div className="mx-auto max-w-[68rem] px-3 py-6 sm:px-6 sm:py-9">
          <h1 className="text-3xl font-medium tracking-tight text-[#edf3f8] sm:text-4xl">
            {discuss ? "Discuss the lesson" : "Compare your minimums"}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-text-dim">
            Rehearse a fictional day VFR lesson with an instructor in a single-engine airplane. No live weather or flight recommendation.
          </p>
          <div className="mt-5 grid items-start gap-4 lg:grid-cols-[17.5rem_1fr] lg:gap-6">
            <aside className="grid min-w-0 gap-4 lg:sticky lg:top-5">
              <div className="rounded-xl border border-border-strong bg-surface p-4">
                {discuss ? (
                  <h2 className="text-lg font-medium text-[#92e6eb]">{report.title}{edited && " · Edited"}</h2>
                ) : (
                  <label className="block text-sm font-medium">
                    Simulated scenario
                    <select value={selected} className="mt-2 block min-h-11 w-full rounded-lg border border-border-strong bg-bg px-2 text-base sm:text-sm"
                      onChange={(event) => setSelected(event.target.value as ReportId)}>
                      {reportKeys.map((id) => <option value={id} key={id}>{reports[id].title}</option>)}
                    </select>
                  </label>
                )}
                <p className="mt-3 text-sm leading-relaxed">{report.story}</p>
                {!discuss && selected !== "custom" && (edited ? (
                  <button className="mt-2 min-h-10 text-sm text-accent-bright underline underline-offset-4"
                    onClick={() => setScenarios({ ...scenarios, [selected]: report.values })}>Restore example values</button>
                ) : <p className="mt-2 text-xs leading-relaxed text-text-dim">Edit the scenario numbers to try a variation.</p>)}
              </div>
              <div className={discuss ? "grid gap-4" : "hidden lg:grid lg:gap-4"}>
                <ComparisonNotes rows={rows} />
                <button className={discuss ? secondary : primary} onClick={switchView}>
                  {discuss ? "Back to comparisons" : "Discuss scenario"}
                </button>
              </div>
            </aside>
            {discuss ? (
              <Discussion rows={rows} answers={answers[selected] ?? {}} change={(next) => setAnswers({ ...answers, [selected]: next })}
                inputs={JSON.stringify(entries)} pressure={report.ask} />
            ) : (
              <>
                <ComparisonGrid rows={rows} editor={{ entries, change }} />
                <div className="grid gap-4 lg:hidden">
                  <ComparisonNotes rows={rows} />
                  <button className={primary} onClick={switchView}>Discuss scenario</button>
                </div>
              </>
            )}
          </div>
          <p className="mt-5 text-xs leading-relaxed text-text-dim">Review your limits and answers with your instructor. Reloading this page clears all entries.</p>
          <Sources />
        </div>
      </div>
    </main>
  );
}
