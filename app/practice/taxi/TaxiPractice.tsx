"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { clearance, compareTaxi, field, type Attempt, type Feedback, type TraceProps } from "@/lib/practice/taxi";
import { Diagram, edge, place } from "./Diagram";
import { EditControls, Routes } from "./controls";

const primary = "mt-4 min-h-11 cursor-pointer rounded-lg bg-accent-bright px-4 py-2 text-sm font-semibold text-bg hover:bg-[#ffcd68]";
const heading = "text-xl font-medium tracking-tight text-[#edf3f8]";
type Comparison = Extract<Feedback, { kind: "match" | "difference" }>;

function explanation(result: Comparison) {
  if (result.kind === "match") return "You marked the crossing of 18 on Alpha and stopped on Bravo before 27.";

  const expected = clearance.reference[result.index];
  const segment = expected.kind === "trace" && edge(field, expected.edge);
  const next = !segment ? "a stop on Bravo before 27" : segment.crosses
    ? `a crossing of ${segment.crosses} on ${segment.via}`
    : `the segment to ${place(field, segment.to).label}`;
  switch (result.reason) {
    case "turn": return "Your line turns onto Charlie. The script stays on Alpha to Bravo.";
    case "unscripted-crossing": return "Your line crosses 27. The excerpt names a crossing of 18 only. The example ends on Bravo before 27.";
    case "early-stop": return `Your stop ends the drawing here. The next part of the script is ${next}. A pause for safety is a separate decision.`;
    case "missing-stop": return "The line reaches Bravo before 27 without a stop marker. The example ends with a stop there.";
    case "partial": return `Your line ends before ${next} in the script.`;
    case "omitted-segment": return `Your line skips ${next} in the script.`;
  }
}

function References() {
  return (
    <div className="mt-4 border-t border-border pt-3 text-xs leading-relaxed text-text-dim">
      <p>U.S. towered airport simulation · FAA AIM, Change 3, effective July 9, 2026</p>
      <div className="flex flex-wrap gap-x-5">
        {[
          ["§4-3-18 · Runway crossings", "chap4_section_3.html"],
          ["§2-3-5 · Holding positions", "chap2_section_3.html"],
        ].map(([title, section]) => (
          <a key={section} className="inline-flex min-h-11 items-center gap-1 underline underline-offset-4 hover:text-text"
            href={`https://www.faa.gov/air_traffic/publications/atpubs/aim_html/${section}`} target="_blank" rel="noreferrer">
            {title}
            <svg aria-hidden="true" width="12" height="12" viewBox="0 0 16 16">
              <path d="M3 13L13 3M4 3H13V12" stroke="currentColor" strokeWidth="1.5" fill="none" />
            </svg>
          </a>
        ))}
      </div>
      <p>This compares one drawing with a script. It gives no clearance or assessment of flight readiness.</p>
    </div>
  );
}

export function TaxiPractice() {
  const [attempt, setAttempt] = useState<Attempt>([]);
  const [compared, setCompared] = useState(false);
  const firstChoice = useRef<HTMLButtonElement>(null);
  const feedback = useRef<HTMLHeadingElement>(null);
  const pane = useRef<HTMLDivElement>(null);
  const retrying = useRef(false);

  // Withhold the drawing if its inputs cannot be resolved. No correctness
  // feedback or scripted actions reach the controls while the learner edits.
  const result = compareTaxi(field, clearance, attempt);
  const review = compared && (result.kind === "match" || result.kind === "difference") ? result : null;
  const trace: TraceProps = review
    ? { field, attempt, phase: "review", reference: clearance.reference }
    : { field, attempt, phase: "edit", append: action => {
      setCompared(false);
      setAttempt([...attempt, action]);
    } };

  useLayoutEffect(() => {
    if (compared) {
      const target = feedback.current ?? firstChoice.current;
      target?.focus();
      target?.scrollIntoView({ block: "center" });
    } else if (retrying.current) {
      retrying.current = false;
      pane.current?.scrollTo(0, 0);
      firstChoice.current?.focus();
    }
  }, [compared]);

  function retry() {
    retrying.current = true;
    setAttempt([]);
    setCompared(false);
  }

  return (
    <main className="flex h-dvh flex-col wrap-anywhere">
      <header className="shrink-0 border-b border-border bg-surface">
        <div className="mx-auto flex min-h-14 max-w-[72rem] flex-wrap items-center gap-x-3 px-3 sm:px-6">
          <Link href="/practice#review" prefetch={false} className="py-3 text-xs text-text-dim hover:text-text sm:text-sm">← All practice</Link>
          <span className="hidden border-l border-border pl-3 font-mono text-xs tracking-[.18em] sm:block">SECTOR</span>
          <span className="rounded border border-accent/40 bg-accent-wash px-2 py-1 font-mono text-[0.65rem] tracking-wider text-accent-bright uppercase">Simulation</span>
          <span className="ml-auto text-xs text-text-dim">Preview</span>
        </div>
      </header>
      <div ref={pane} className="relative min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[72rem] px-3 py-3 sm:px-6 sm:py-6">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h1 className="text-xl font-medium tracking-tight text-[#edf3f8] sm:text-3xl">Taxi route</h1>
            <span className="text-xs text-text-dim sm:text-sm">Instructor review pending</span>
          </div>
          {result.kind === "uncertain" ? (
            <section className="mt-5">
              <h2 ref={feedback} tabIndex={-1} className={heading}>The drawing can’t be compared</h2>
              <p className="mt-2 text-sm">Review the exercise with your instructor before trying again.</p>
              {result.reason === "attempt" && <button type="button" className={primary} onClick={retry}>Reset route</button>}
            </section>
          ) : (
            <>
              <p className="mt-1 mb-4 text-sm text-text-dim">Which way would you trace from the ramp? Mark where you’d stop.</p>
              <p className="label leading-relaxed">Simulated Ground · Tower open</p>
              <blockquote className="mt-1 mb-4 border-l-2 border-[#78d9df] pl-3 text-sm leading-relaxed text-[#caf4f5] sm:text-lg">
                “{clearance.excerpt}”
              </blockquote>
              <div className="grid items-start gap-4 md:grid-cols-[1.2fr_1fr] md:gap-8">
                <div className="min-w-0 md:sticky md:top-3">
                  <Diagram {...trace} />
                </div>
                <div className="min-w-0">
                  {trace.phase === "edit" && (
                    <>
                      <EditControls {...trace} firstChoice={firstChoice} undo={() => setAttempt(attempt.slice(0, -1))} reset={() => setAttempt([])} />
                      <p role="status" className="mt-2 text-sm text-accent-bright empty:mt-0">
                        {compared && result.kind === "empty" && "Choose a segment from West ramp first."}
                      </p>
                    </>
                  )}
                  {review && (
                    <section>
                      <h2 ref={feedback} tabIndex={-1} className={heading} aria-describedby="taxi-explanation">
                        {review.kind === "match" ? "Your line matches this script" : `First difference at step ${review.index + 1}`}
                      </h2>
                      <p id="taxi-explanation" className="mt-1 text-sm leading-relaxed">{explanation(review)}</p>
                    </section>
                  )}
                  <Routes {...trace} />
                  {review ? (
                    <>
                      <p className="mt-4 text-sm leading-relaxed">Which words changed what you drew at each runway? Discuss with your instructor.</p>
                      <button type="button" className={primary} onClick={retry}>Try again</button>
                      <References />
                    </>
                  ) : (
                    <button type="button" className={primary} onClick={() => {
                      if (compared) firstChoice.current?.focus();
                      setCompared(true);
                    }}>Compare</button>
                  )}
                </div>
              </div>
            </>
          )}
          <p className="mt-5 text-xs text-text-dim">This exercise stays in this tab. Leaving clears your work.</p>
        </div>
      </div>
    </main>
  );
}
