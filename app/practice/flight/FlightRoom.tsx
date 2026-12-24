import { Component, Suspense, useLayoutEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { checkpoint, exit, fork, frame, pause, resume, stepMs, submit, type JournalEntry, type Session } from "@/lib/practice/flight/session";

type Snapshot<S> = Readonly<{ seat: S; tick: number; attemptNumber: number }>;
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
  send: (command: C) => boolean;
  review: () => void;
  retry?: () => void;
}>;
export type FlightReview<S> = Observation<S> & Readonly<{
  history: readonly JournalEntry[];
  truncated: number;
  previous: readonly Snapshot<S>[];
}>;
const stations = ["view", "panel", "radio", "coach", "voice"] as const;
type Station = (typeof stations)[number];

// A client entry registers its local model and lazy adapters here. No lookup
// by URL. The controller's world and future events never reach a pilot slot.
export type FlightLesson<W, C, D, S> = Readonly<{
  title: string;
  briefing: string;
  start: (id: string) => Session<W, C, D>;
  observe: (world: W) => S;
  retryFromEntry?: boolean;
  chooser?: ReactNode;
  illustration?: ReactNode;
  instruments?: ComponentType<{ seat: S }>;
  /** Full-width active seat. Keeps the common clock, pause, exit and review. */
  workspace?: ComponentType<FlightControls<S, C>>;
  slots: Partial<Record<Station, ComponentType<FlightControls<S, C>>>> & { review?: ComponentType<FlightReview<S>> };
}>;

type Attempt<S, C> = {
  run: string;
  controls: FlightControls<S, C>;
  reason: Session<unknown>["reason"];
  review: FlightReview<S> | null;
  pause: () => void;
};

// One synchronous owner per explicit entry. React can batch renders without
// replaying a command or allowing a stale callback to use a later ticket.
function begin<W, C, D, S>(lesson: FlightLesson<W, C, D, S>, render: (value: Attempt<S, C>) => void) {
  let session = lesson.start(crypto.randomUUID());
  const entry = lesson.retryFromEntry && checkpoint(session);
  let previous: readonly Snapshot<S>[] = [];
  const lifetime = new AbortController();
  let turn = new AbortController();
  let device: { owner: AbortController; input: PilotInput<C> } | null = null;
  let animation: number | undefined;
  let editing = false;
  let stopped = false;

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
    return { owner, input };
  }

  function disconnect() {
    const expired = device?.owner;
    device = null;
    if (animation !== undefined) cancelAnimationFrame(animation);
    animation = undefined;
    return expired;
  }

  function schedule() {
    if (animation === undefined && device) {
      const { signal } = device.input;
      animation = requestAnimationFrame(() => {
        if (signal.aborted) return;
        animation = undefined;
        const next = frame(session, performance.now());
        if (next === session) schedule();
        else publish(next, session.ticket !== next.ticket);
      });
    }
  }

  function interrupt(reason: "manual" | "hidden" | "blur") {
    publish(pause(session, reason));
  }

  function publish(next: typeof session, invalidate = true) {
    if (lifetime.signal.aborted || next.world === null) return;
    const endedInput = next.status !== "running" ? disconnect() : null;
    if (next.status === "running") device ??= connect();
    const endedTurn = invalidate ? turn : null;
    if (invalidate) turn = new AbortController();
    session = next;
    const { signal } = turn;
    const snapshot = { seat: lesson.observe(next.world), tick: session.tick, attemptNumber: session.branch + 1 };
    const observation = { ...snapshot, signal };
    const current = () => turn.signal === signal && !signal.aborted && !lifetime.signal.aborted;
    const available = () => current() && !document.hidden && !stopped;
    const canAct = () => available() && !blocked(session.reason);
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
      send(command) {
        if (!canAct()) return false;
        const active = resume(session, performance.now());
        const result = submit(active, active.ticket, command);
        if (!result.session) return false;
        editing = false;
        publish(result.session);
        return true;
      },
      review() {
        if (!available()) return;
        stopped = true;
        interrupt("manual");
      },
      retry: entry ? () => {
        if (!current() || document.hidden || session.world === null) return;
        const next = fork(pause(session), entry);
        if (!next) return;
        // Capture only the last committed pilot view. No commands, drafts,
        // callbacks or undelivered events can follow a learner into a retry.
        previous = [...previous.slice(-4), {
          seat: lesson.observe(session.world), tick: session.tick, attemptNumber: session.branch + 1,
        }];
        editing = stopped = false;
        publish(next);
      } : undefined,
    };
    render({
      run: session.run + "/" + session.branch, reason: session.reason, controls,
      review: stopped ? { ...observation, history: session.history, truncated: session.truncated, previous } : null,
      pause: () => { if (current()) interrupt("manual"); },
    });
    schedule();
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
    session = exit(session);
  };
}

const key = "inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-md border border-border-strong px-[12px] py-[5px] text-sm font-medium hover:bg-surface-2";
const primary = "min-h-[44px] cursor-pointer rounded-md bg-accent-bright px-[16px] py-[8px] text-sm font-semibold text-bg hover:bg-[#ffcd68]";
const heading = "font-medium tracking-tight text-[#edf3f8]";

export class Slot extends Component<{ name: string; children?: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    const { name, children } = this.props;
    if (this.state.failed || !children) return <p className="text-sm text-text-dim">{name} unavailable</p>;
    return <Suspense fallback={<p role="status">Loading {name}…</p>}>{children}</Suspense>;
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

function message<S, C>({ controls, reason, review }: Attempt<S, C>) {
  if (review) return "Stopped";
  if (controls.running) return "Running";
  if (controls.editing) return <>Paused<span className="@max-[15rem]/toolbar:hidden"> to type</span></>;
  if (reason === "hidden" || reason === "blur") return "Paused while away";
  if (reason === "lag") return "Paused after delay";
  if (reason === "input-limit") return "Paused · too many inputs, pending changes cancelled";
  if (blocked(reason)) return "Paused for review";
  return "Paused";
}

export function FlightRoom<W, C, D, S>({ lesson }: { lesson: FlightLesson<W, C, D, S> }) {
  const [attempt, setAttempt] = useState<Attempt<S, C> | null>(null);
  const [confirm, setConfirm] = useState<"leave" | "restart" | null>(null);
  const dispose = useRef<(() => void) | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const restoreToggle = useRef(false);
  const { slots, instruments: Instruments } = lesson;
  const { controls, review, run } = attempt ?? {};
  const stopped = !!review;
  const Workspace = !stopped && controls ? lesson.workspace : undefined;
  const required = !controls ? null : review ? "review" : "radio";
  const absent = [...stations, "review" as const].filter(name => !slots[name] && name !== required);

  function clear() {
    dispose.current?.();
    dispose.current = null;
    setAttempt(null);
    setConfirm(null);
  }
  function start() {
    clear();
    dispose.current = begin(lesson, setAttempt);
  }

  useLayoutEffect(() => {
    // A restored document also starts on the briefing with no old form data.
    const hide = () => flushSync(clear);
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
    title.current?.scrollIntoView({ block: "start" });
  }, [run, stopped]);

  function request(action: "leave" | "restart") {
    attempt?.pause();
    setConfirm(action);
  }

  return (
    <main className="fixed inset-0 flex h-dvh flex-col wrap-anywhere">
      <header className="@container/toolbar shrink-0 border-b border-border bg-surface">
        <div className={"mx-auto flex min-h-14 flex-wrap items-center justify-between gap-x-2 gap-y-1 px-[12px] py-[5px] sm:px-6" + (Workspace ? "" : " max-w-5xl")}>
          <div className="flex w-full flex-wrap items-center justify-between gap-x-3 @min-[31rem]/toolbar:w-auto">
            <Link href="/practice" prefetch={false} aria-label="All practice" title="All practice"
              className="inline-flex min-h-[44px] min-w-[44px] items-center text-xs text-text-dim hover:text-text sm:text-sm"
              onNavigate={event => { if (attempt) { event.preventDefault(); request("leave"); } }}>
              ←<span className="ml-1 @max-[15rem]/toolbar:hidden">All practice</span>
            </Link>
            <span className="rounded border border-accent/40 bg-accent-wash px-2 py-1 font-mono text-[0.65rem] tracking-wider text-accent-bright uppercase">Simulation</span>
          </div>
          {attempt && controls ? (
            <>
              <div className="flex flex-wrap items-center gap-x-2 text-xs text-text-dim sm:ml-auto">
                <span role="status">{message(attempt)}</span>
                <span role="timer" className="font-mono text-text">{clock(controls.tick)}</span>
              </div>
              <div className="ml-auto flex flex-wrap gap-1 sm:ml-0">
                {review ? <button className={key} onClick={() => request("restart")}>Restart</button> : (
                  <>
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
          ) : <span className="text-xs text-text-dim sm:ml-auto">Preview</span>}
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className={Workspace ? "h-full" : "mx-auto max-w-5xl px-3 py-3 sm:px-6 sm:py-8"}>
          {!controls ? (
            <section className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <div className="min-w-0 flex-[1_1_22rem]">
                <p className="label">Flight rehearsal</p>
                <h1 className={heading + " mt-3 text-3xl sm:text-4xl"}>{lesson.title}</h1>
                {lesson.chooser}
                <p className="mt-3 max-w-md text-sm leading-relaxed">{lesson.briefing}</p>
                <p className="my-4 max-w-md text-sm leading-relaxed text-text-dim">Entering practice stops live listening. No microphone or live data. Leaving clears your work.</p>
                <button className={primary} onClick={start}>Enter simulation</button>
              </div>
              {lesson.illustration && <div className="min-w-0 flex-[1_1_21rem]">{lesson.illustration}</div>}
            </section>
          ) : (
            <section key={run} className={Workspace ? "flex h-full flex-col" : "space-y-3 sm:space-y-4"}>
              <h1 ref={title} tabIndex={-1} className={Workspace ? "sr-only" : heading + " scroll-mt-[12px] text-xl sm:scroll-mt-8 sm:text-2xl"}>{stopped ? "Rehearsal stopped" : lesson.title}</h1>
              {attempt && !review && blocked(attempt.reason) && (
                <p role="alert">{interruptions[attempt.reason]} Choose Stop to review this attempt, then Restart to begin again.</p>
              )}
              {!Workspace && Instruments && <Slot name="Instruments"><Instruments seat={controls.seat} /></Slot>}
              {Workspace ? (
                <Slot name="Cockpit"><Workspace {...controls} /></Slot>
              ) : review ? (
                <>
                  <Slot name="Review">{slots.review && <slots.review {...review} />}</Slot>
                  {controls.retry ? (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      <button className={primary} onClick={controls.retry}>Try again</button>
                      <p className="text-sm text-text-dim">Keep the last five attempts here. Restart clears them.</p>
                    </div>
                  ) : <p className="text-sm text-text-dim">Restart for a fresh attempt or return to practice.</p>}
                </>
              ) : (
                <>
                  {stations.map(name => {
                    const Adapter = slots[name];
                    if (!Adapter && name !== "radio") return null;
                    return (
                      <Slot key={name} name={name[0].toUpperCase() + name.slice(1)}>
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
            {!lesson.workspace && absent.length > 0 && <p>Unavailable in this preview · {absent.join(", ")}</p>}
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
            ? <button className={primary} onClick={start}>Start again</button>
            : <Link className={key} href="/practice" prefetch={false} onNavigate={clear}>Discard and leave</Link>}
        </div>
      </dialog>
    </main>
  );
}
