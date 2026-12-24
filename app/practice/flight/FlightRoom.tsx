import { Component, Suspense, createContext, useContext, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { stepMs, type Session } from "@/lib/practice/flight/session";
import { DecisionRetry, RetryOrientation } from "./retry";
import styles from "./room/clock.module.css";
import { PracticeSettings, StepStrip, useClockActivation } from "./room/Clock";
import { begin, blocked } from "./room/attempt";
import { stations, type Attempt, type FlightLesson } from "./room/types";

export type { FlightControls, FlightLesson, FlightReview } from "./room/types";

const key = "inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-md border border-border-strong px-[12px] py-[5px] text-sm font-medium hover:bg-surface-2";
const primary = "min-h-[44px] cursor-pointer rounded-md bg-accent-bright px-[16px] py-[8px] text-sm font-semibold text-bg hover:bg-[#ffcd68]";
const heading = "font-medium tracking-tight text-[#edf3f8]";

export class Slot extends Component<{
  name: string;
  children?: ReactNode;
  placeholder?: (message: ReactNode, unavailable: boolean) => ReactNode;
  onFailure?: () => void;
}> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFailure?.(); }
  render() {
    const { name, children, placeholder } = this.props;
    const unavailable = this.state.failed || !children;
    const message = unavailable
      ? <p role={placeholder ? "alert" : "status"} className="text-sm text-accent-bright">{name} unavailable</p>
      : <p role="status" className="text-sm text-text-dim">Loading {name}…</p>;
    const fallback = placeholder ? placeholder(message, unavailable) : message;
    if (unavailable) return fallback;
    return <Suspense fallback={fallback}>{children}</Suspense>;
  }
}

export function clock(tick: number) {
  const seconds = Math.floor(tick * stepMs / 1000);
  return [Math.floor(seconds / 60), seconds % 60].map(value => String(value).padStart(2, "0")).join(":");
}

export function exactClock(tick: number) {
  return clock(tick) + "." + String((tick * stepMs % 1000) / 10).padStart(2, "0");
}

const interruptions = {
  invalid: "The rehearsal can’t continue with invalid lesson data.",
  full: "The rehearsal reached its limit for queued events.",
  conflict: "A conflict in this step needs review.",
};

function message<S, C, R>({ controls, reason, review, timing }: Attempt<S, C, R>) {
  if (review) return "Stopped";
  if (controls.running && controls.steps) return timing?.remaining ? "Advancing" : "Ready";
  if (controls.running) return "Running";
  if (controls.editing) return <>Paused<span className="@max-[15rem]/toolbar:hidden"> to type</span></>;
  if (reason === "hidden" || reason === "blur") return "Paused while away";
  if (reason === "lag") return "Paused after delay";
  if (reason === "input-limit") return "Paused · too many inputs, pending changes cancelled";
  if (blocked(reason)) return "Paused for review";
  return "Paused";
}

// Keep the optional setup mounted across updates to the lesson options.
// Only a user gesture inside it may select an alternative initial state.
function Preparation<W, C, D>({ render, enter }: {
  render: NonNullable<FlightLesson<W, C, D, unknown>["prepare"]>;
  enter: (factory: (id: string) => Session<W, C, D>) => void;
}) {
  return render(enter);
}

// When a lazy lesson replaces its placeholder, restore the most recent
// keyboard target. The pilot may have moved to the exit while waiting.
export const LessonFocus = createContext<RefObject<"exit" | "lesson" | null> | null>(null);

function Toolbar({ children, pace, leave, wide }: { children?: ReactNode; pace?: ReactNode; leave?: () => void; wide?: boolean }) {
  const restoreRef = useContext(LessonFocus);
  const back = useRef<HTMLAnchorElement>(null);
  useLayoutEffect(() => {
    if (restoreRef?.current === "exit" && document.activeElement === document.body) {
      back.current?.focus({ preventScroll: true });
    }
  }, [restoreRef]);
  return (
    <header className="@container/toolbar shrink-0 border-b border-border bg-surface">
      <div className={styles.bar + " mx-auto flex min-h-14 flex-wrap items-center justify-between gap-x-2 gap-y-1 px-[12px] py-[5px] sm:px-6" + (wide ? "" : " max-w-5xl")}>
        <div className={styles.identity + " flex flex-wrap items-center justify-between gap-x-2" +
          (pace ? " w-full @min-[40rem]/toolbar:w-auto" : children ? " w-full @min-[31rem]/toolbar:w-auto" : " flex-1")}>
          <Link ref={back} onFocus={() => { if (restoreRef) restoreRef.current = "exit"; }}
            href="/practice" prefetch={false} aria-label="All practice" title="All practice"
            className="inline-flex min-h-[44px] min-w-[44px] items-center text-xs text-text-dim hover:text-text sm:text-sm"
            onNavigate={event => { if (leave) { event.preventDefault(); leave(); } }}>
            ←<span className="ml-1 @max-[15rem]/toolbar:hidden">All practice</span>
          </Link>
          <span className="rounded border border-accent/40 bg-accent-wash px-2 py-1 font-mono text-[0.65rem] tracking-wider text-accent-bright uppercase">Simulation</span>
          {pace}
        </div>
        {children}
      </div>
    </header>
  );
}

// Keep the simulation label, exit and other lessons reachable if an
// optional lesson takes a long time to load or its bundle is missing.
export function LessonPlaceholder({ chooser, children }: { chooser: ReactNode; children: ReactNode }) {
  return (
    <main className="fixed inset-0 flex h-dvh flex-col wrap-anywhere">
      <Toolbar />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <section className="mx-auto max-w-5xl px-3 py-3 sm:px-6 [@media(min-height:800px)_and_(min-width:640px)]:py-8">
          <div className="@container max-w-[30rem]">
            <p className="label">Flight rehearsal · Preview</p>
            <h1 className={heading + " mt-3 text-3xl sm:text-4xl"}>Alder Bend</h1>
            {chooser}
            <div className="mt-4">{children}</div>
            <p className="mt-1 text-sm text-text-dim">You can choose another lesson.</p>
          </div>
        </section>
      </div>
    </main>
  );
}

export function FlightRoom<W, C, D, S, R = unknown>({ lesson }: { lesson: FlightLesson<W, C, D, S, R> }) {
  const [attempt, setAttempt] = useState<Attempt<S, C, R> | null>(null);
  const [briefing, setBriefing] = useState(0);
  const [loading, setLoading] = useState<"pending" | "failed" | null>(null);
  const entry = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const [confirm, setConfirm] = useState<"leave" | "restart" | null>(null);
  const dispose = useRef<(() => void) | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const restoreToggle = useRef(false);
  const { slots, instruments: Instruments, prepare } = lesson;
  const { controls, review, run } = attempt ?? {};
  const toggleEvents = useClockActivation(event => {
    if (!attempt || !controls) return;
    restoreToggle.current = event.detail === 0;
    if (controls.running) attempt.pause();
    else controls.resume();
  });
  const stopEvents = useClockActivation(() => controls?.review());
  const stopped = !!review;
  const Workspace = !stopped && controls ? lesson.workspace : undefined;
  const Priority = Workspace ? lesson.priority : undefined;
  const required = !controls ? null : review ? "review" : "radio";
  const absent = [...stations, "review" as const].filter(name => !slots[name] && name !== required);

  function clear() {
    dispose.current?.();
    dispose.current = null;
    setAttempt(null);
    setConfirm(null);
    setLoading(null);
  }
  function start(factory = lesson.start) {
    clear();
    const prefix = lesson.replay;
    if (!prefix || factory !== lesson.start) {
      dispose.current = begin({ ...lesson, start: factory }, setAttempt);
      return;
    }
    // Never mount a partial aircraft. The replay is an independent, paused
    // example, not time spent by the person at the controls. Closing the
    // briefing, navigating back or cancelling retires every later callback.
    const chunks = prefix.prepare(crypto.randomUUID());
    let id: number;
    const stop = () => cancelAnimationFrame(id);
    const advance = () => {
      if (dispose.current !== stop) return;
      try {
        const next = chunks.next();
        if (!next.done) {
          id = requestAnimationFrame(advance);
          return;
        }
        dispose.current = begin({ ...lesson, start: () => next.value }, setAttempt);
        setLoading(null);
      } catch {
        dispose.current = null;
        setLoading("failed");
      }
    };
    setLoading("pending");
    dispose.current = stop;
    id = requestAnimationFrame(advance);
  }

  useLayoutEffect(() => {
    if (loading === "pending") cancel.current?.focus({ preventScroll: true });
    if (loading === "failed") entry.current?.focus({ preventScroll: true });
  }, [loading]);

  // Reset both the room and setup fields owned by the lesson before
  // the browser freezes this document for back/forward navigation.
  const hide = useEffectEvent(() => flushSync(() => {
    clear();
    lesson.forgetBriefing?.();
    setBriefing(value => value + 1);
  }));
  useLayoutEffect(() => {
    window.addEventListener("pagehide", hide);
    return () => {
      window.removeEventListener("pagehide", hide);
      dispose.current?.();
    };
  }, []);

  useLayoutEffect(() => {
    if (confirm) dialog.current?.showModal();
    else dialog.current?.close();
  }, [confirm]);

  useLayoutEffect(() => {
    if (restoreToggle.current) toggle.current?.focus({ preventScroll: true });
    restoreToggle.current = false;
  }, [controls?.running]);

  useLayoutEffect(() => {
    if (!run) return;
    title.current?.focus({ preventScroll: true });
    // A seated lesson uses a visually hidden title. Scrolling it into
    // view can leave a phone below the windshield after a long briefing.
    content.current?.scrollTo({ top: 0 });
  }, [run, stopped]);

  function request(action: "leave" | "restart") {
    attempt?.pause();
    setConfirm(action);
  }

  return (
    <main className="fixed inset-0 flex h-dvh flex-col wrap-anywhere">
      <Toolbar wide={!!Workspace} leave={attempt ? () => request("leave") : undefined}
        pace={attempt?.timing && !blocked(attempt.reason) &&
          <PracticeSettings pause={attempt.pause} timing={attempt.timing} guide={attempt.guidance} />}>
        {attempt && controls && (
          <>
            <div className={"flex flex-wrap items-center gap-x-[6px] text-xs text-text-dim sm:ml-auto" +
              (controls.editing ? "" : " @max-[22rem]/toolbar:flex-col")}>
              <span role="status">{message(attempt)}</span>
              <span role="timer" className="font-mono text-text">{controls.steps ? exactClock(controls.tick) : clock(controls.tick)}</span>
            </div>
            <div className={styles.actions + " ml-auto flex flex-wrap gap-1 sm:ml-0"}>
              {review ? <button className={key} onClick={() => request("restart")}>Restart</button> : (
                <>
                  {Priority && <Priority {...controls} />}
                  {/* Losing a held key on pointer down can pause the flight.
                      Never send the ensuing click to the new Resume button. */}
                  <button key={controls.running ? "pause" : "resume"} ref={toggle}
                    className={key + " disabled:cursor-auto disabled:opacity-60" + (controls.editing ? " [@media(max-height:480px)]:hidden" : "")}
                    disabled={controls.editing || blocked(attempt.reason)}
                    {...toggleEvents}>{controls.running ? "Pause" : "Resume"}</button>
                  <button className={key} {...stopEvents}>Stop</button>
                </>
              )}
            </div>
          </>
        )}
      </Toolbar>
      <div ref={content} className={"min-h-0 flex-1 overflow-y-auto" + (Workspace ? " flex flex-col" : "")}>
        {controls?.running && controls.steps && !controls.editing && attempt?.timing && <StepStrip timing={attempt.timing} />}
        <div className={Workspace ? "min-h-[min(180px,48dvh)] flex-1" : "mx-auto max-w-5xl px-3 py-3 sm:px-6 [@media(min-height:800px)_and_(min-width:640px)]:py-8"}>
          {!controls ? (
            <section key={briefing} className="flex flex-wrap items-start gap-x-6 gap-y-2">
              <div className="@container min-w-0 flex-[1_1_22rem]">
                <p className="label">Flight rehearsal · Preview</p>
                <h1 className={heading + " mt-3 text-3xl sm:text-4xl"}>{lesson.title}</h1>
                <div inert={loading === "pending"}>{lesson.chooser}</div>
                <p className="mt-3 max-w-md text-sm leading-relaxed">{lesson.briefing}</p>
                <p className="my-4 max-w-md text-sm leading-relaxed text-text-dim">Entering practice stops live listening. No microphone or live data. Leaving clears your work.</p>
                <div inert={loading === "pending"}>
                  {prepare && <Preparation render={prepare} enter={start} />}
                  <button ref={entry} className={primary} onClick={() => start()}>Enter simulation</button>
                </div>
                {loading === "pending" && <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span role="status" className="text-sm">{lesson.replay?.label}</span>
                  <button ref={cancel} className={key} onClick={() => {
                    clear();
                    requestAnimationFrame(() => entry.current?.focus());
                  }}>Cancel preparation</button>
                </div>}
                {loading === "failed" && <p role="alert" className="mt-3 text-sm text-accent-bright">
                  Couldn’t prepare the example. Try again or choose another start.
                </p>}
              </div>
              {lesson.illustration && <div className="my-auto min-w-0 flex-[1_1_21rem]">{lesson.illustration}</div>}
            </section>
          ) : (
            <section key={run} className={Workspace ? "flex h-full flex-col" : "space-y-3 sm:space-y-4"}>
              <h1 ref={title} tabIndex={-1} className={Workspace ? "sr-only" : heading + " scroll-mt-[12px] text-xl sm:scroll-mt-8 sm:text-2xl"}>{stopped ? "Rehearsal stopped" : lesson.title}</h1>
              {attempt && !review && blocked(attempt.reason) &&
                !(Workspace && attempt.reason === "conflict" && lesson.reportsConflict?.(controls.seat)) && (
                  <p role="alert" className="bg-surface px-3 py-2 text-sm text-accent-bright">
                    {interruptions[attempt.reason]} Choose Stop to review this attempt, then Restart to begin again.
                  </p>
                )}
              {attempt?.reason === "lag" && attempt.timing && !stopped && !controls.steps &&
                <p role="status" className="shrink-0 bg-surface px-3 py-1.5 text-sm text-text">
                  Check controls before resuming. For manual timing without 3D, choose{" "}
                  <strong className="font-medium text-accent-bright">{attempt.guidance?.coach.mode === "guided" ? "Guide" : "Pace"} → Text steps</strong>.
                </p>}
              {attempt?.reason === "retry" && !stopped && controls.from && <RetryOrientation point={controls.from} />}
              {!Workspace && Instruments && <Slot name="Instruments"><Instruments seat={controls.seat} /></Slot>}
              {Workspace ? (
                <Slot name="Cockpit" onFailure={() => attempt?.fail("Cockpit")}><Workspace {...controls} /></Slot>
              ) : review ? (
                <>
                  {attempt?.failed && <p role="alert" className="text-sm text-accent-bright">
                    {attempt.failed} unavailable. Flight stopped. Review the last recorded actions or restart.
                  </p>}
                  {attempt?.choice && <DecisionRetry {...attempt.choice} />}
                  <Slot name="Review">{slots.review && <slots.review {...review} />}</Slot>
                  {attempt?.practice && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      <button className={key} onClick={attempt.practice.retry}>Practice from {attempt.practice.label}</button>
                      <p className="text-sm text-text-dim">Paused at {clock(attempt.practice.tick)} · Same radio, notes and position</p>
                    </div>
                  )}
                  {attempt?.original && <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <button className={key} onClick={attempt.original.returnTo}>Return to original</button>
                    <p className="text-sm text-text-dim">Continue in a new try where Try {attempt.original.attempt} stopped · {clock(attempt.original.tick)}</p>
                  </div>}
                  {controls.retry ? (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      <button className={primary} onClick={controls.retry}>Try again</button>
                      <p className="text-sm text-text-dim">{review.decisions?.length
                        ? "Start at entry. Keep the summaries and clear the decision comparison."
                        : review.learning ? "Keep the original and four recent tries. Restart clears them."
                        : "Keep the last five attempts here. Restart clears them."}</p>
                    </div>
                  ) : <p className="text-sm text-text-dim">Restart for a fresh attempt or return to practice.</p>}
                </>
              ) : (
                <>
                  {stations.map(name => {
                    const Adapter = slots[name];
                    if (!Adapter && name !== "radio") return null;
                    return (
                      <Slot key={name} name={name[0].toUpperCase() + name.slice(1)}
                        onFailure={name === "radio" ? () => attempt?.fail("Radio") : undefined}>
                        {Adapter && <Adapter {...controls} />}
                      </Slot>
                    );
                  })}
                </>
              )}
            </section>
          )}
          {!Workspace && <div className="mt-6 border-t border-border pt-3 text-xs leading-relaxed text-text-dim">
            <p>Fictional field · Instructor review pending · For study only</p>
            {!lesson.workspace && absent.length > 0 && <details>
              <summary className="min-h-11 cursor-pointer content-center text-text">Lesson limits</summary>
              <p>Unavailable in this preview · {absent.join(", ")}</p>
            </details>}
          </div>}
        </div>
      </div>
      <dialog ref={dialog} aria-labelledby="discard-title" aria-describedby="discard-detail" onCancel={() => setConfirm(null)}
        className="m-auto w-[min(92vw,23rem)] max-w-none rounded-lg border border-border-strong bg-surface p-[16px] text-text backdrop:bg-black/70">
        <h2 id="discard-title" className={heading + " text-xl"}>{confirm === "restart" ? "Start again?" : "Leave now?"}</h2>
        <p id="discard-detail" className="my-3 text-sm">You’ll lose all calls, drafts and attempts in this rehearsal.</p>
        <div className="flex flex-wrap gap-2">
          <button className={key} onClick={() => setConfirm(null)}>Stay</button>
          {confirm === "restart"
            ? <button className={primary} onClick={() => start()}>Start again</button>
            : <Link className={key} href="/practice" prefetch={false} onNavigate={clear}>Discard and leave</Link>}
        </div>
      </dialog>
    </main>
  );
}
