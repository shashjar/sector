"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { createDrill, type Drill } from "@/lib/practice/drill";
import { buildLesson, type LessonSetup } from "@/lib/practice/lesson";
import { captureAttempt, startTimeline, type DecisionState, type Timeline } from "@/lib/practice/timeline";
import { Decision } from "./Decision";
import { DrillBar } from "./DrillBar";
import { JournalBrief, JournalDialog, usePracticeJournal } from "./Journal";
import { QuestionDialog } from "./Question";
import { defaultSetup, Mode, primaryButton, secondaryButton, Setup } from "./Setup";
import { TimelineDialog } from "./Timeline";

export function PracticeRoom() {
  const [setup, setSetup] = useState(defaultSetup);
  const [guided, setGuided] = useState(true);
  const [drill, setDrill] = useState<Drill | null>(null);
  const [expired, setExpired] = useState(false);
  const [index, setIndex] = useState(-1);
  const [attempt, setAttempt] = useState(0);
  const [timeline, setTimeline] = useState<Timeline | null>(null);
  const snapshot = useRef<() => DecisionState>(null);
  const [review, setReview] = useState<string[]>([]);
  const [completed, setCompleted] = useState<string[]>([]);
  const scroll = useRef<HTMLDivElement>(null);
  const journal = usePracticeJournal();
  const journalModal = useRef<HTMLDialogElement>(null);
  const openJournal = () => journalModal.current?.showModal();
  const lesson = useMemo(() => buildLesson(setup), [setup]);
  const phases = [...new Set(lesson.map((step) => step.phase))];
  const step = lesson[index];
  const phaseStart = (phase: string) => lesson.findIndex((item) => item.phase === phase);

  function go(position: number) {
    if (step && timeline && snapshot.current) {
      const item = captureAttempt(step, snapshot.current(), !!drill);
      setTimeline({ ...timeline, attempts: [...timeline.attempts, item] });
    }
    setIndex(position);
    setAttempt((n) => n + 1);
    scroll.current?.scrollTo(0, 0);
    requestAnimationFrame(() => scroll.current?.focus({ preventScroll: true }));
  }

  function start(next: LessonSetup, phase: string, timed: boolean) {
    const script = buildLesson(next);
    setSetup(next);
    setTimeline(startTimeline(next));
    setDrill(timed ? createDrill(phase) : null);
    setExpired(false);
    setReview([]);
    setCompleted([]);
    go(script.findIndex((item) => item.phase === phase));
  }

  function jump(position: number) {
    if (drill && !drill.remaining()) return;
    go(position);
  }

  function retryFromMemory(position: number) {
    setGuided(false);
    setDrill(null);
    setExpired(false);
    go(position);
  }

  return (
    <main className="flex h-dvh flex-col bg-bg text-text">
      <header className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-1 border-b border-border bg-surface px-2 sm:px-6">
        <div className="flex items-center gap-1.5 sm:gap-5">
          <Link href="/" className="rounded py-2 text-xs text-text-dim hover:text-text sm:text-sm" aria-label="Return to live map">
            ← Map
          </Link>
          <span className="hidden h-5 w-px bg-border sm:block" />
          <span className="hidden font-mono text-[0.78rem] tracking-[0.22em] sm:block">SECTOR</span>
          <span className="rounded border border-accent/40 bg-accent-wash px-2 py-1 font-mono text-[0.68rem] tracking-[0.1em] text-accent-bright uppercase">
            Simulation
          </span>
          <span className="hidden text-xs text-text-dim md:block">Scripted training · No live services</span>
        </div>
        <div className="flex items-center gap-1 sm:gap-3">
          <button className="rounded-lg border border-border-strong px-2 py-2 text-xs hover:bg-surface-2 sm:px-3 sm:text-sm"
            onClick={openJournal}>Journal</button>
          <QuestionDialog />
        </div>
      </header>
      {step && drill && <DrillBar drill={drill} setExpired={setExpired} end={() => go(lesson.length)} />}
      <JournalDialog modal={journalModal} journal={journal} />
      <div ref={scroll} tabIndex={-1} className="flex min-h-0 flex-1 flex-col overflow-y-auto focus:outline-none">
        {index === -1 ? (
          <Setup initial={setup} initialDrill={drill?.phase} guided={guided} setGuided={setGuided} phases={phases} start={start}
            briefing={(
              <>
                <JournalBrief journal={journal} />
                <div className="flex flex-wrap gap-x-4">
                  {timeline && <button className="min-h-10 text-sm text-text-dim underline underline-offset-4 hover:text-text"
                    onClick={() => go(lesson.length)}>Return to debrief</button>}
                  <TimelineDialog />
                  <Link href="/practice" prefetch={false} className="inline-flex min-h-10 items-center text-sm text-text-dim underline underline-offset-4 hover:text-text">
                    All practice
                  </Link>
                </div>
              </>
            )} />
        ) : step ? (
          <div className="mx-auto grid w-full max-w-[65rem] gap-6 px-4 pt-5 pb-12 sm:px-8 md:grid-cols-[13rem_1fr] md:gap-12 md:pt-10">
            <nav aria-label="Practice phases" className="self-start md:sticky md:top-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="min-w-0 font-mono text-sm wrap-anywhere text-text">KSQL · {setup.callsign}</p>
                <span className="tnum shrink-0 text-xs text-text-dim">{index + 1} / {lesson.length}</span>
              </div>
              <div className="mb-3 h-1 overflow-hidden rounded-full bg-border-strong" aria-hidden="true">
                <div className="h-full bg-accent" style={{ width: `${(index + 1) / lesson.length * 100}%` }} />
              </div>
              <div className="flex flex-wrap justify-between gap-2 md:block">
                <select aria-label="Jump to step" className="min-h-10 min-w-0 flex-1 rounded-lg max-[410px]:basis-full border border-border-strong bg-surface px-2 text-sm disabled:opacity-60 md:w-full" value={index}
                  disabled={expired} onChange={(event) => jump(+event.target.value)}>
                  {lesson.map((item, i) => <option key={item.id} value={i}>{i + 1}. {item.title}</option>)}
                </select>
                <div className={`my-4 hidden min-h-32 overflow-y-auto md:block ${drill ? "max-h-[calc(100dvh-26rem)]" : "max-h-[calc(100dvh-23rem)]"}`}>
                  {phases.map((phase) => {
                    const group = lesson.filter((item) => item.phase === phase);
                    return (
                      <button key={phase} disabled={expired} onClick={() => jump(phaseStart(phase))}
                        aria-current={phase === step.phase ? "step" : undefined}
                        className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-text-dim hover:bg-surface-2 disabled:opacity-60 aria-current:bg-accent-wash aria-current:text-accent-bright">
                        <span className="inline-block w-3" aria-hidden="true">{group.every((item) => completed.includes(item.id)) ? "✓" : "○"}</span>
                        {phase}
                        {group.some((item) => review.includes(item.id)) && <span className="ml-auto text-xs text-accent">★</span>}
                      </button>
                    );
                  })}
                </div>
                <Mode guided={guided} setGuided={setGuided} />
              </div>
              <div className="mt-2 flex justify-between text-xs text-text-dim">
                <button className="py-2 underline underline-offset-4 hover:text-text" onClick={() => go(-1)}>Edit setup</button>
                {!drill && <button className="py-2 underline underline-offset-4 hover:text-text" onClick={() => go(lesson.length)}>Debrief</button>}
              </div>
            </nav>
            <div className="min-w-0 max-w-2xl">
              {step.id === "brief" && <JournalBrief journal={journal} />}
              <Decision key={attempt} step={step} guided={guided} snapshot={snapshot} retry={() => go(index)}
                reviewed={() => {
                  if (!completed.includes(step.id)) setCompleted([...completed, step.id]);
                }}
                next={() => go(drill && !drill.remaining() ? lesson.length : index + 1)}
                nextLabel={expired || index === lesson.length - 1 ? drill ? "Finish drill" : "Finish practice" : "Continue"}
                marked={review.includes(step.id)}
                toggleMark={() => setReview(review.includes(step.id)
                  ? review.filter((id) => id !== step.id) : [...review, step.id])} />
              <p className="mt-7 text-xs leading-relaxed text-text-dim">
                {setup.airplane} · Scripted training only. Verify details against your aircraft manual and instructor’s guidance.
              </p>
            </div>
          </div>
        ) : (
          <section className="mx-auto my-auto w-full max-w-xl px-5 py-10">
            <span className="font-mono text-xs tracking-widest text-accent-bright uppercase">KSQL · {drill ? "Drill" : "Practice"} debrief</span>
            <h1 className="mt-3 text-3xl font-medium tracking-tight text-[#eef3f8]">What would you repeat?</h1>
            <p className="mt-4 text-base leading-relaxed wrap-anywhere">Your goal · {setup.goals}</p>
            <p className="mt-2 text-sm text-text-dim">
              {drill ? `Started at ${drill.phase} · ${completed.length} ${completed.length === 1 ? "decision" : "decisions"} reviewed.`
                : `${completed.length} of ${lesson.length} decisions completed in this rehearsal.`}
              {" "}No flight time or proficiency credit.
            </p>
            {timeline && (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <TimelineDialog active={{
                  timeline, change: setTimeline,
                  retry: (stepId) => retryFromMemory(lesson.findIndex((item) => item.id === stepId)),
                }} />
                <p className="min-w-32 flex-1 text-xs leading-relaxed text-text-dim">
                  Open to add notes or save. Unsaved work clears when you start a new session or leave.
                </p>
              </div>
            )}
            {review.length > 0 ? (
              <div className="my-6 grid gap-2">
                <h2 className="label">Marked for review</h2>
                {lesson.map((item, i) => review.includes(item.id) && (
                  <button key={item.id} className="flex justify-between gap-2 rounded-lg border border-border-strong bg-surface p-3 text-left text-sm hover:bg-surface-2"
                    onClick={() => retryFromMemory(i)}>
                    <span>{item.phase} · {item.title}</span><span className="text-accent-bright">Try from memory →</span>
                  </button>
                ))}
              </div>
            ) : <p className="mt-4 text-sm leading-relaxed">Use “Mark for review” during practice to revisit individual decisions here.</p>}
            <div className="my-5 border-y border-border py-4 text-sm leading-relaxed">
              <p className="mb-3">
                Compare your choices with your goal. Save anything to repeat for your next KSQL briefing.
                Use <strong>Question</strong> above for your instructor.
              </p>
              <button className={secondaryButton} onClick={openJournal}>Write journal entry</button>
            </div>
            <div className="flex flex-wrap gap-3">
              <button onClick={() => go(-1)} className={primaryButton}>Set up another practice</button>
              <Link href="/" className={secondaryButton}>Return to map</Link>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
