import { Component, Suspense, createContext, useContext, useLayoutEffect, useRef, useState, type ComponentType, type ReactNode, type RefObject } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import type { Attempt as PriorDecision, RetryOffer, RetryPoint, createRetries } from "@/lib/practice/flight/retry";
import { DecisionRetry, RetryOrientation } from "./retry";
import { connectAdapters, type Adapters } from "@/lib/practice/flight/session/adapters";
import { checkpoint, exit, fork, frame, pause, resume, sampleFrame, stepMs, submit, type Checkpoint, type JournalEntry, type Session } from "@/lib/practice/flight/session";

type Snapshot<S> = Readonly<{ seat: S; tick: number; attemptNumber: number; from?: RetryPoint }>;
type Observation<S> = Snapshot<S> & Readonly<{ signal: AbortSignal }>;
// One span of continuous, synchronous pilot input. A radio turn may end
// during a hold. Pausing or replacing the seat always ends this binding.
type PilotInput<C> = Readonly<{
  signal: AbortSignal;
  enqueue: (command: C) => boolean;
  pause: () => void;
}>;
export type FlightControls<S, C> = Observation<S> & Readonly<{
  running: boolean;
  input: PilotInput<C> | null;
  editing: boolean;
  submitting: boolean;
  edit: () => void;
  cancel: () => void;
  resume: () => void;
  /** A deliberate step commits one action from pause and stays paused. */
  send: (command: C, timing?: "step") => boolean;
  review: () => void;
  retry?: () => void;
}>;
type Comparison<R> = Readonly<{ comparison?: R }>;
export type FlightReview<S, R = unknown> = Observation<S> & Comparison<R> & Readonly<{
  history: readonly JournalEntry[];
  truncated: number;
  previous: readonly (Snapshot<S> & Comparison<R>)[];
  decisions?: readonly PriorDecision<S>[];
}>;
const stations = ["view", "panel", "radio", "coach", "voice"] as const;
type Station = (typeof stations)[number];

// A client entry registers its local model and lazy adapters here. No lookup
// by URL. The controller's world and future events never reach a pilot slot.
export type FlightLesson<W, C, D, S, R = unknown> = Readonly<{
  title: string;
  briefing: string;
  start: (id: string) => Session<W, C, D>;
  /** Optional replay of a supplied prefix, in bounded chunks before entry. */
  replay?: { label: string; prepare: (id: string) => Generator<void, Session<W, C, D>> };
  observe: (world: W) => S;
  /** Disabled unless the lesson supplies a read-only adapter. */
  adapters?: Adapters<W>;
  /** Optional current-view observation. At most one sample per rendered
   * frame, never carried over to a later tick or substituted for input. */
  measure?: (view: S) => C | null;
  /** Optional detached evidence. Only evaluated on stop or for a retired
   * attempt. Never spread the controller world into active pilot props. */
  compare?: (world: W) => R;
  retryFromEntry?: boolean;
  decision?: (session: Session<W, C, D>) => ReturnType<typeof createRetries<W, C, D, S>>;
  /** First eligible committed sample at a named point. Never supplied by the view. */
  practicePoint?: (world: W) => string | null;
  chooser?: ReactNode;
  /** Optional preflight may enter the same room with a confirmed initial study. */
  prepare?: (enter: (factory: (id: string) => Session<W, C, D>) => void) => ReactNode;
  illustration?: ReactNode;
  instruments?: ComponentType<{ seat: S }>;
  /** Full-width active seat. Keeps the common clock, pause, exit and review. */
  workspace?: ComponentType<FlightControls<S, C>>;
  /** One immediate pilot action, even when a radio draft is open. */
  priority?: ComponentType<FlightControls<S, C>>;
  /** The seated view already shows a specific alert and a path to review. */
  reportsConflict?: (seat: S) => boolean;
  slots: Partial<Record<Station, ComponentType<FlightControls<S, C>>>> & { review?: ComponentType<FlightReview<S, R>> };
}>;

type RequiredSurface = "Cockpit" | "Radio";
type Attempt<S, C, R> = {
  failed?: RequiredSurface;
  fail: (surface: RequiredSurface) => void;
  run: string;
  controls: FlightControls<S, C>;
  reason: Session<unknown>["reason"];
  review: FlightReview<S, R> | null;
  choice?: { offer: RetryOffer; onRetry: (offer: RetryOffer) => void };
  practice?: { label: string; tick: number; retry: () => void };
  pause: () => void;
};

// One synchronous owner per explicit entry. React can batch renders without
// replaying a command or allowing a stale callback to use a later ticket.
function begin<W, C, D, S, R>(lesson: FlightLesson<W, C, D, S, R>, render: (value: Attempt<S, C, R>) => void) {
  let session = lesson.start(crypto.randomUUID());
  const entry = lesson.retryFromEntry && checkpoint(session);
  let point: { label: string; saved: Checkpoint<W, C, D> } | undefined;
  let previous: FlightReview<S, R>["previous"] = [];
  let decisions = lesson.decision?.(session);
  let from: RetryPoint | undefined;
  const lifetime = new AbortController();
  let turn = new AbortController();
  let device: ReturnType<typeof connect> | null = null;
  let animation: number | undefined;
  let editing = false;
  let stopped = false;
  let failed: RequiredSurface | undefined;

  function connect() {
    const owner = new AbortController();
    const { signal } = owner;
    const current = () => device?.owner === owner && !signal.aborted && !lifetime.signal.aborted;
    const input: PilotInput<C> = {
      signal,
      enqueue(command) {
        if (!current() || document.hidden || stopped || session.status !== "running") return false;
        // Each originating gesture gets one ticket, even when several
        // pointers move before React commits or the lesson ticks.
        const result = submit(session, session.ticket, command);
        if (!result.session) {
          publish(pause(session, "input-limit"));
          return false;
        }
        // The next tick publishes the result. Movement itself neither
        // changes the radio turn nor sets its pending submission indicator.
        session = result.session;
        return true;
      },
      pause() { if (current()) interrupt("manual"); },
    };
    return { owner, input, deliver: undefined as ReturnType<typeof connectAdapters<W>> };
  }

  function disconnect() {
    const expired = device?.owner;
    device = null;
    if (animation !== undefined) cancelAnimationFrame(animation);
    animation = undefined;
    return expired;
  }

  function schedule(view: S) {
    if (animation === undefined && device) {
      const { signal } = device.input;
      const { deliver } = device;
      animation = requestAnimationFrame(() => {
        if (signal.aborted) return;
        animation = undefined;
        // A measured view belongs to just the first interval of this
        // frame. Keep pilot commands ahead of it and never displace one.
        // If less than a tick elapsed, discard the provisional ticket too.
        const observation = lesson.measure?.(view);
        const batch = observation == null ? session
          : submit(session, session.ticket, observation).session ?? session;
        const now = performance.now();
        const observed = deliver && sampleFrame(batch, now);
        const next = observed ? observed.session : frame(batch, now);
        if (next === batch) schedule(view);
        else {
          publish(next, batch.ticket !== next.ticket);
          // A pause, replacement or terminal sample ends this lease first.
          if (observed) deliver?.(observed.samples);
        }
      });
    }
  }

  function interrupt(reason: "manual" | "hidden" | "blur") {
    publish(pause(session, reason));
  }

  function publish(next: typeof session, invalidate = true) {
    if (lifetime.signal.aborted || next.world === null) return;
    const endedInput = next.status !== "running" ? disconnect() : null;
    const entering = next.status === "running" && !device ? connect() : null;
    if (entering) device = entering;
    const endedTurn = invalidate ? turn : null;
    if (invalidate) turn = new AbortController();
    session = next;
    decisions?.capture(next);
    const { signal } = turn;
    const snapshot = { seat: lesson.observe(next.world), tick: session.tick, attemptNumber: session.branch + 1, from };
    const observation = { ...snapshot, signal };
    const current = () => turn.signal === signal && !signal.aborted && !lifetime.signal.aborted;
    const available = () => current() && !document.hidden && !stopped;
    const canAct = () => available() && !blocked(session.reason);
    // Only keep the latest distinct point in this run. Retry never restores
    // a live input or reaches forward into a discarded branch.
    const label = !stopped && !editing && lesson.practicePoint?.(next.world);
    if (label && label !== point?.label) {
      const saved = checkpoint(next);
      if (saved) point = { label, saved };
    }
    function replace(restored: typeof session, origin?: RetryPoint) {
      if (session.world === null) return;
      previous = [...previous.slice(-4), {
        seat: lesson.observe(session.world), comparison: lesson.compare?.(session.world),
        tick: session.tick, attemptNumber: session.branch + 1, from,
      }];
      from = origin;
      editing = stopped = false;
      failed = undefined;
      publish(restored);
    }
    const retry = (saved: Checkpoint<W, C, D>) => () => {
      if (!current() || document.hidden || session.world === null) return;
      const restored = fork(pause(session), saved);
      if (!restored) return;
      if (saved === entry) point = undefined;
      decisions?.dispose();
      decisions = lesson.decision?.(restored);
      replace(restored);
    };
    const offer = stopped && decisions?.offer(session);
    function onRetry(choice: RetryOffer) {
      if (!current() || document.hidden || !stopped) return;
      const result = decisions?.retry(session, choice);
      if (result) replace(result.session, result.from);
    }
    const controls: FlightControls<S, C> = {
      ...observation, running: session.status === "running", input: device?.input ?? null,
      editing, submitting: !!session.commands.length,
      edit() {
        if (!canAct() || editing) return;
        editing = true;
        publish(pause(session, "typing"));
      },
      cancel() {
        if (!available() || !editing) return;
        editing = false;
        publish(session);
      },
      resume() {
        if (!canAct() || session.status !== "paused") return;
        editing = false;
        publish(resume(session, performance.now()));
      },
      send(command, timing) {
        const single = timing === "step";
        if (!canAct() || (single && (editing || session.status !== "paused"))) return false;
        // Supply one 50 ms interval on the session clock for a deliberate
        // handoff. A new mounted station must not start its own clock.
        const active = resume(session, single ? 0 : performance.now());
        const result = submit(active, active.ticket, command);
        if (!result.session) return false;
        editing = false;
        publish(single ? pause(frame(result.session, stepMs)) : result.session);
        return true;
      },
      review() {
        if (!available()) return;
        stopped = true;
        interrupt("manual");
      },
      retry: entry ? retry(entry) : undefined,
    };
    render({
      failed,
      // The whole working surface has gone away. Stop even if a blur
      // or a newer tick expired the last rendered input in this branch.
      // A failed optional view still has its own local fallback.
      fail(surface) {
        if (stopped || lifetime.signal.aborted || session.run !== next.run || session.branch !== next.branch) return;
        failed = surface;
        stopped = true;
        editing = false;
        interrupt("manual");
      },
      choice: offer ? { offer, onRetry } : undefined,
      practice: stopped && point ? { label: point.label, tick: point.saved.tick, retry: retry(point.saved) } : undefined,
      run: session.run + "/" + session.branch, reason: session.reason, controls,
      review: stopped ? {
        ...observation, comparison: lesson.compare?.(next.world),
        history: session.history, truncated: session.truncated, previous, decisions: decisions?.previous(),
      } : null,
      pause: () => { if (current()) interrupt("manual"); },
    });
    // Opening an adapter can synchronously lose focus or even hide the page.
    // Make this owner and session interruptible before calling either slot.
    if (entering && device === entering) {
      entering.deliver = connectAdapters(lesson.adapters, {
        run: next.run, branch: next.branch, signal: entering.input.signal,
      });
    }
    if (current()) schedule(snapshot.seat);
    // Abort listeners run synchronously. A release may itself pause the
    // current input, so never overwrite state after notifying listeners.
    endedInput?.abort();
    endedTurn?.abort();
  }

  const { signal } = lifetime;
  window.addEventListener("blur", () => interrupt("blur"), { signal });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) interrupt("hidden");
  }, { signal });
  publish(session);
  return () => {
    lifetime.abort();
    disconnect()?.abort();
    turn.abort();
    previous = [];
    decisions?.dispose();
    session = exit(session);
  };
}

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

function blocked(reason: Session<unknown>["reason"]) {
  return reason === "invalid" || reason === "full" || reason === "conflict";
}

const interruptions = {
  invalid: "The rehearsal can’t continue with invalid lesson data.",
  full: "The rehearsal reached its limit for queued events.",
  conflict: "A conflict in this step needs review.",
};

function message<S, C, R>({ controls, reason, review }: Attempt<S, C, R>) {
  if (review) return "Stopped";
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

function Toolbar({ children, leave, wide }: { children?: ReactNode; leave?: () => void; wide?: boolean }) {
  const restoreRef = useContext(LessonFocus);
  const back = useRef<HTMLAnchorElement>(null);
  useLayoutEffect(() => {
    if (restoreRef?.current === "exit" && document.activeElement === document.body) {
      back.current?.focus({ preventScroll: true });
    }
  }, [restoreRef]);
  return (
    <header className="@container/toolbar shrink-0 border-b border-border bg-surface">
      <div className={"mx-auto flex min-h-14 flex-wrap items-center justify-between gap-x-2 gap-y-1 px-[12px] py-[5px] sm:px-6" + (wide ? "" : " max-w-5xl")}>
        <div className={"flex flex-wrap items-center justify-between gap-x-3" + (children ? " w-full @min-[31rem]/toolbar:w-auto" : " flex-1")}>
          <Link ref={back} onFocus={() => { if (restoreRef) restoreRef.current = "exit"; }}
            href="/practice" prefetch={false} aria-label="All practice" title="All practice"
            className="inline-flex min-h-[44px] min-w-[44px] items-center text-xs text-text-dim hover:text-text sm:text-sm"
            onNavigate={event => { if (leave) { event.preventDefault(); leave(); } }}>
            ←<span className="ml-1 @max-[15rem]/toolbar:hidden">All practice</span>
          </Link>
          <span className="rounded border border-accent/40 bg-accent-wash px-2 py-1 font-mono text-[0.65rem] tracking-wider text-accent-bright uppercase">Simulation</span>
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
        <section className="mx-auto max-w-5xl px-3 py-3 sm:px-6 sm:py-8">
          <div className="max-w-[30rem]">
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

  useLayoutEffect(() => {
    // A restored document also starts on the briefing with no old form data.
    const hide = () => flushSync(() => {
      clear();
      setBriefing(value => value + 1);
    });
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
      <Toolbar wide={!!Workspace} leave={attempt ? () => request("leave") : undefined}>
        {attempt && controls && (
          <>
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-text-dim sm:ml-auto">
              <span role="status">{message(attempt)}</span>
              <span role="timer" className="font-mono text-text">{clock(controls.tick)}</span>
            </div>
            <div className="ml-auto flex flex-wrap gap-1 sm:ml-0">
              {review ? <button className={key} onClick={() => request("restart")}>Restart</button> : (
                <>
                  {Priority && <Priority {...controls} />}
                  {/* Losing a held key on pointer down can pause the flight.
                      Never send the ensuing click to the new Resume button. */}
                  <button key={controls.running ? "pause" : "resume"} ref={toggle}
                    className={key + " disabled:cursor-auto disabled:opacity-60" + (controls.editing ? " [@media(max-height:480px)]:hidden" : "")}
                    disabled={controls.editing || blocked(attempt.reason)}
                    onKeyDown={event => { if (event.repeat && event.key === "Enter") event.preventDefault(); }}
                    onClick={event => {
                      restoreToggle.current = event.detail === 0;
                      if (controls.running) attempt.pause();
                      else controls.resume();
                    }}>{controls.running ? "Pause" : "Resume"}</button>
                  <button className={key} onClick={controls.review}>Stop</button>
                </>
              )}
            </div>
          </>
        )}
      </Toolbar>
      <div ref={content} className="min-h-0 flex-1 overflow-y-auto">
        <div className={Workspace ? "h-full" : "mx-auto max-w-5xl px-3 py-3 sm:px-6 sm:py-8"}>
          {!controls ? (
            <section key={briefing} className="flex flex-wrap items-start gap-x-6 gap-y-2">
              <div className="min-w-0 flex-[1_1_22rem]">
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
                  {controls.retry ? (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      <button className={primary} onClick={controls.retry}>Try again</button>
                      <p className="text-sm text-text-dim">{review.decisions?.length
                        ? "Start at entry. Keep the summaries and clear the decision comparison."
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
