"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { briefKeys, maneuvers, type Maneuver, type ManeuverId } from "@/lib/practice/maneuvers";
import { Graphic } from "./Graphic";
import { AircraftNotes, emptyRehearsal, Rehearsal, type Attempt } from "./Rehearsal";

function status(attempt: Attempt) {
  switch (attempt.stage) {
    case "brief": return "Brief · " + (attempt.question + 1) + " of " + briefKeys.length;
    case "picture": return "In the maneuver";
    case "pause": return "Paused";
    case "review": return "Self-check";
  }
}

export function Deck() {
  const [card, setCard] = useState<Maneuver | null>(null);
  const [attempts, setAttempts] = useState<Partial<Record<ManeuverId, Attempt>>>({});
  const pane = useRef<HTMLDivElement>(null);
  const offset = useRef(0);
  const attempt = (card && attempts[card.id]) || emptyRehearsal;

  function choose(next: Maneuver | null) {
    if (next) offset.current = pane.current?.scrollTop ?? 0;
    setCard(next);
    requestAnimationFrame(() => {
      if (!pane.current) return;
      pane.current.scrollTop = next ? 0 : offset.current;
      const selected = !next && card && pane.current.querySelector<HTMLButtonElement>(`[data-card="${card.id}"]`);
      (selected || pane.current).focus({ preventScroll: true });
      if (selected) selected.scrollIntoView({ block: "nearest" });
    });
  }

  function update(change: Partial<Attempt>) {
    if (!card) return;
    setAttempts((prev) => ({ ...prev, [card.id]: { ...(prev[card.id] ?? emptyRehearsal), ...change } }));
  }

  return (
    <main className="flex h-dvh flex-col">
      <header className="shrink-0 border-b border-border bg-surface">
        <div className="mx-auto flex min-h-14 max-w-[65rem] flex-wrap items-center justify-between gap-x-2 px-3 sm:px-6">
          <div className="flex items-center gap-4">
            {card ? <button className="min-h-11 text-xs text-text-dim hover:text-text sm:text-sm" onClick={() => choose(null)}>← Cards</button>
              : <Link href="/practice" prefetch={false} className="py-2 text-xs text-text-dim hover:text-text sm:text-sm">← All practice</Link>}
            <span className="hidden border-l border-border pl-4 font-mono text-xs tracking-[.18em] sm:block">SECTOR</span>
            <span className="rounded border border-accent/40 bg-accent-wash px-2 py-1 font-mono text-[0.65rem] tracking-wider text-accent-bright uppercase">Simulation</span>
          </div>
          {card && <AircraftNotes card={card} notes={attempt.aircraft} change={(aircraft) => update({ aircraft })} />}
        </div>
      </header>
      <div ref={pane} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto focus:outline-none">
        {card ? (
          <Rehearsal key={card.id} card={card} attempt={attempt} update={update} exit={() => choose(null)} />
        ) : (
          <div className="mx-auto max-w-[65rem] px-4 py-7 sm:px-6 sm:py-10">
            <h1 className="text-3xl font-medium tracking-tight text-[#edf3f8] sm:text-4xl">Maneuver cards</h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-text-dim sm:text-base">
              Brief a maneuver, picture what should happen and spot a developing error. Say your answers aloud or type them. The microphone stays off.
            </p>
            <p className="mt-2 text-xs leading-relaxed text-text-dim">
              For ground study with your instructor. Your answers and aircraft notes stay here until you leave this page.
            </p>
            <nav aria-label="Maneuvers" className="mt-6 grid gap-3 md:grid-cols-2 md:gap-4">
              {maneuvers.map((item) => {
                const previous = attempts[item.id];
                return (
                  <button key={item.id} data-card={item.id} aria-label={item.title} aria-describedby={item.id + "-focus"}
                    className="group flex items-center gap-3 rounded-xl border border-border-strong bg-surface p-3 text-left hover:border-accent/60 hover:bg-surface-2 sm:gap-4 sm:p-4"
                    onClick={() => choose(item)}>
                    <span className="w-[30%] max-w-[9.25rem] shrink-0"><Graphic id={item.id} decorative /></span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-1 text-[0.65rem]">
                        <span className="font-mono tracking-wider text-accent-bright uppercase">{item.family}</span>
                        <span className="text-sm text-text-dim group-hover:text-accent-bright" aria-hidden="true">→</span>
                      </span>
                      <span className="block text-base font-medium tracking-tight text-[#edf3f8] sm:text-lg">{item.title}</span>
                      <span id={item.id + "-focus"} className="mt-1 block text-xs leading-relaxed text-text-dim sm:text-sm">
                        {item.focus}
                        {previous && <span className="mt-1 block text-xs text-[#92e6eb]">{status(previous)}</span>}
                      </span>
                    </span>
                  </button>
                );
              })}
            </nav>
          </div>
        )}
      </div>
    </main>
  );
}
