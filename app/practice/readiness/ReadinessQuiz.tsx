"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  aircraftName, blankPlan, questions, roles, rules, times, type Plan, type Question, type Response, type Responses,
} from "@/lib/practice/readiness";
import { Ask, Debrief, Feedback } from "./Review";
import { Setup } from "./Setup";
import { card, hint, kicker, note, secondary } from "./styles";

interface Session {
  all: Question[];
  active: Question[];
  index: number;
  round: number;
  revealed: boolean;
  responses: Responses;
}

function Scenario({ plan }: { plan: Plan }) {
  return (
    <aside className={`${card} grid gap-2`}>
      <p className={kicker}>Your scenario</p>
      <p className="font-mono text-sm">{aircraftName(plan)}</p>
      <p className="text-sm">{plan.flight}</p>
      <p className={note}>{roles[plan.role]} · {rules[plan.rules]} · {times[plan.time]}</p>
      {plan.conditions.trim() && <p className={hint}>{plan.conditions}</p>}
      {plan.saved && <p className={`border-t border-border pt-2 ${hint}`}>Study copy · {plan.saved.flags} profile flags. Verify details separately.</p>}
    </aside>
  );
}

export function ReadinessQuiz() {
  const [plan, setPlan] = useState(blankPlan);
  const [session, setSession] = useState<Session | null>(null);
  const pane = useRef<HTMLDivElement>(null);
  const current = session?.active[session.index];
  const response = current ? session?.responses[current.id] : undefined;
  const page = !session ? "setup" : !current ? "summary" : `${current.id}-${session.revealed ? "feedback" : "question"}`;
  const hasNotes = Object.values(session?.responses ?? {}).some(item => !!item.note.trim());

  useLayoutEffect(() => {
    pane.current?.scrollTo(0, 0);
    pane.current?.focus({ preventScroll: true });
  }, [page]);

  useEffect(() => {
    if (!hasNotes) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasNotes]);

  function leave() {
    return !session || !Object.keys(session.responses).length || confirm("Leave this quiz and clear your answers and instructor questions?");
  }

  function start() {
    const all = questions(plan);
    setSession({ all, active: all, index: 0, round: 0, responses: {}, revealed: false });
  }

  function change(value: Response) {
    if (!session || !current) return;
    setSession({ ...session, revealed: true, responses: { ...session.responses, [current.id]: value } });
  }

  function retry(active: Question[]) {
    if (!session) return;
    // Keep earlier notes and untouched topics. Reveal the new comparison
    // only after the learner makes a new choice in this round.
    setSession({ ...session, active, round: session.round + 1, index: 0, revealed: false });
  }

  return (
    <main className="flex h-dvh flex-col bg-bg text-text">
      <header className="shrink-0 border-b border-border bg-surface">
        <div className="mx-auto flex min-h-14 max-w-5xl flex-wrap items-center gap-3 px-3 sm:px-8">
          <Link className="py-2 text-sm text-text-dim hover:text-text" href="/practice" prefetch={false}
            onNavigate={event => { if (!leave()) event.preventDefault(); }}>← All practice</Link>
          <span className="hidden border-l border-border pl-4 font-mono text-xs tracking-[.22em] sm:block">SECTOR</span>
          {session && (
            <button className={`ml-auto ${secondary}`} onClick={() => { if (leave()) setSession(null); }}>Edit scenario</button>
          )}
        </div>
      </header>
      <div ref={pane} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto focus-visible:outline-none">
        <div className="mx-auto max-w-5xl px-3 py-5 wrap-anywhere sm:px-8 sm:py-8">
          {!session ? <Setup plan={plan} change={setPlan} start={start} /> : (
            <div className="grid items-start gap-5 md:grid-cols-[15rem_1fr] md:gap-7">
              <div className="grid min-w-0 gap-4">
                <h1 className="sr-only">Readiness quiz</h1>
                {current && (
                  <div>
                    <p className={kicker}>{session.round ? "Retry" : "Question"} {session.index + 1} of {session.active.length}</p>
                    <div className="mt-2 flex gap-1" aria-hidden="true">
                      {session.active.map((question, i) => (
                        <span className={`h-1 flex-1 rounded-full ${i <= session.index ? "bg-accent" : "bg-border-strong"}`} key={question.id} />
                      ))}
                    </div>
                  </div>
                )}
                <div className="hidden md:block"><Scenario plan={plan} /></div>
                <details className="md:hidden">
                  <summary className="cursor-pointer text-sm text-text-dim">{aircraftName(plan)} · View scenario</summary>
                  <div className="mt-2"><Scenario plan={plan} /></div>
                </details>
              </div>
              {!current ? <Debrief questions={session.all} responses={session.responses} retry={retry} />
                : !session.revealed || !response ? (
                  <Ask question={current} round={session.round}
                    answer={choice => change({ choice, revisit: false, note: response?.note ?? "" })} />
                ) : (
                  <Feedback question={current} response={response} change={change} last={session.index === session.active.length - 1}
                    next={() => setSession({ ...session, index: session.index + 1, revealed: false })} />
                )}
            </div>
          )}
          <p className={`mt-6 max-w-2xl border-t border-border pt-4 ${hint}`}>
            Ground study only. Sector doesn’t determine fitness, legality or airworthiness. Check current rules, aircraft records and conditions with your instructor and qualified professionals.
          </p>
        </div>
      </div>
    </main>
  );
}
