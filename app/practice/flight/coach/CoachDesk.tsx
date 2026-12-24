"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { act, desk, open, pulse, result, textLimit, type Action, type Desk, type Exercise, type Result } from "@/lib/practice/flight/coach/bench";
import { field, key, primary } from "../../avionics/styles";
import { clock } from "../FlightRoom";
import { Review } from "./Review";
import { label, note, Radio, Seat } from "./Seat";

type Visit = { exercise: Exercise; run: string; previous?: Result };
const main = "@container h-dvh overflow-y-auto bg-bg text-text [overflow-wrap:anywhere] [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-offset-1 [&_:focus-visible]:outline-accent-bright";
const marker = <span className="text-sm font-medium text-accent-bright">Simulation</span>;
const sticky = "sticky top-0 z-10 flex min-h-[48px] flex-wrap items-center justify-between gap-x-2 border-b border-border bg-surface px-2 sm:px-4";
const small = " min-h-[44px]! min-w-[44px] px-1!";
const wrap = "mx-auto w-full max-w-5xl px-3 py-3 sm:p-6";

function Brief({ start }: { start: (exercise: Exercise) => void }) {
  return (
    <main className={main}>
      <header className={sticky}>{marker}</header>
      <div className="mx-auto max-w-2xl space-y-5 px-3 py-6 sm:px-6 sm:py-12">
        <p className={label}>Alder Bend · Skyhawk N734KT</p>
        <h1 className="text-3xl font-medium tracking-tight">What needs your attention?</h1>
        <p>Start paused, with the controls and radio to yourself. Choose Guided in the exercise for instructor questions.
          Hints and examples wait for your own attempt.</p>
        <section className="space-y-2 border-t border-border pt-4">
          <h2 className="text-lg font-semibold">West ramp</h2>
          <p className={note}>The previous crew requested taxi. Read back what you heard. Listen for a correction,
            then try again. The airplane stays parked.</p>
          <button className={key} onClick={() => start("ramp")}>Read back Ground</button>
        </section>
        <section className="space-y-2 border-t border-border pt-4">
          <h2 className="text-lg font-semibold">Cruise</h2>
          <p className={note}>COM 1 is on the working station, COM 2 monitors arrival weather.
            Decide what to copy and when to put the note down. Two weather excerpts and a traffic call are supplied.
            No visual traffic search or reply is modeled.</p>
          <button className={key} onClick={() => start("cruise")}>Manage the weather copy</button>
        </section>
        <p className="text-xs text-text-dim">Fictional field · Text only · Instructor review pending · No stored history</p>
      </div>
    </main>
  );
}

function Editor({ view, draft, write, send }: {
  view: Desk["view"]; draft: string; write: (value: string) => void; send: (a: Action) => void;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => { input.current?.focus({ preventScroll: true }); }, []);
  const call = view.kind === "ramp";
  return (
    <section className="mx-auto max-w-2xl space-y-3">
      <label className="block text-sm font-medium">
        {call ? "Your call" : "Weather copy"}
        <textarea className={field + " mt-1 block py-1.5"} rows={2} ref={input} maxLength={textLimit}
          value={draft} onChange={e => write(e.currentTarget.value)} spellCheck={false} autoComplete="off" />
      </label>
      <div className="flex flex-wrap gap-1.5">
        <button className={primary + small} disabled={!draft.trim()} onClick={() => send({ kind: "commit", text: draft })}>
          {call ? "Send" : "Save copy"}
        </button>
        <button className={key + small} onClick={() => send({ kind: "cancel" })}>Cancel</button>
      </div>
      <p className={note}>
        {call ? "Send starts the call and pauses. Choose Listen or Resume for the response." : "Your note stays private. Time stays paused."}
        {" "}Cancel keeps the draft.
      </p>
      {view.assist && <p className="text-sm text-accent-bright">Assist centers pitch and roll. Close the editor to take controls.</p>}
      <Radio view={view} />
    </section>
  );
}

function Attempt({ visit, start, close }: { visit: Visit; start: (e: Exercise, r: Result) => void; close: () => void }) {
  const [b, show] = useState(() => open(visit.exercise, visit.run));
  const [draft, write] = useState("");
  const current = useRef(b);
  const top = useRef<HTMLElement>(null);
  const transport = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  const { scene, editing, stopped } = b;
  const running = scene.clock.status === "running";
  const reading = desk(b);

  // Commit the current observation synchronously. An old button cannot
  // answer a new question while React is batching the next frame.
  const apply = useCallback((a: Action) => {
    const next = act(current.current, a);
    if (next === current.current) return;
    current.current = next;
    show(next);
    if (a.kind === "commit") write("");
  }, []);

  function send(a: Action) {
    const latest = current.current;
    if (a.kind !== "stop" && a.kind !== "pause"
      && (document.hidden || b.coach.ticket !== latest.coach.ticket || editing !== latest.editing
        || scene.clock.ticket !== latest.scene.clock.ticket)) return;
    apply(a);
  }

  useLayoutEffect(() => {
    top.current?.scrollTo({ top: 0 });
    if (!editing) top.current?.focus({ preventScroll: true });
  }, [editing, stopped]);
  useLayoutEffect(() => {
    if (refocus.current) transport.current?.focus({ preventScroll: true });
    refocus.current = false;
  }, [running]);

  useEffect(() => {
    if (!running) return;
    const controller = new AbortController();
    const { signal } = controller;
    const pause = () => apply({ kind: "pause" });
    window.addEventListener("blur", pause, { signal });
    window.addEventListener("pagehide", pause, { signal });
    document.addEventListener("visibilitychange", pause, { signal });
    let pending: number;
    function frame() {
      if (signal.aborted || current.current.scene.clock.status !== "running") return;
      if (document.hidden) return pause();
      const next = pulse(current.current, performance.now());
      if (next !== current.current) {
        current.current = next;
        show(next);
      }
      if (next.scene.clock.status === "running") pending = requestAnimationFrame(frame);
    }
    pending = requestAnimationFrame(frame);
    return () => { controller.abort(); cancelAnimationFrame(pending); };
  }, [running, apply]);

  return (
    <main ref={top} tabIndex={-1} aria-label="Workload practice" className={main + " outline-none"}
      style={{ scrollPaddingTop: "5rem" }}
      onKeyDownCapture={e => {
        if (e.repeat && e.key === "Enter" && e.target instanceof HTMLButtonElement) e.preventDefault();
        if (e.key === "Escape" && !e.nativeEvent.isComposing) send({ kind: editing ? "cancel" : "pause" });
      }}>
      <header className={sticky}>
        {marker}
        <span className="font-mono text-xs text-text-dim">
          <span className="hidden @min-[18rem]:inline">{clock(scene.clock.tick)} · </span>{stopped ? "Review" : running ? "Running" : "Paused"}
        </span>
        {!stopped && <div className="flex flex-wrap gap-1">
          {!editing && !reading.done && !reading.view.stop &&
            <button ref={transport} key={running ? "pause" : "play"} className={key + small} onClick={event => {
              refocus.current = event.detail === 0;
              send(running ? { kind: "pause" } : { kind: "play", now: performance.now() });
            }}>
              {running ? "Pause" : "Resume"}
            </button>}
          <button key="stop" className={key + small} onClick={() => send({ kind: "stop" })}>Stop</button>
        </div>}
      </header>
      <div className={wrap}>
        {scene.clock.reason === "lag" && !stopped &&
          <p role="status" className="mb-2 text-sm text-accent-bright">Paused after a slow frame. Check control ownership before resuming.</p>}
        {stopped ? <Review current={result(b, draft)} previous={visit.previous}
          retry={() => start(visit.exercise, result(b, draft))}
          vary={() => start("unresolved", result(b, draft))} close={close} />
          : editing ? <Editor view={reading.view} draft={draft} write={write} send={send} />
          : <Seat b={reading} send={send} draft={draft} />}
      </div>
    </main>
  );
}

export default function CoachDesk() {
  const [visit, enter] = useState<Visit>();
  function start(exercise: Exercise, previous?: Result) {
    enter({ exercise, run: crypto.randomUUID(), previous });
  }
  return visit ? <Attempt key={visit.run} visit={visit} start={start} close={() => enter(undefined)} />
    : <Brief start={start} />;
}
