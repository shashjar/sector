import { record } from "@/lib/practice/flight/learning";
import type { RetryOffer, RetryPoint } from "@/lib/practice/flight/retry";
import { connectAdapters } from "@/lib/practice/flight/session/adapters";
import { checkpoint, exit, fork, frame, pause, resume, sampleFrame, stepMs, submit, type Checkpoint, type Session } from "@/lib/practice/flight/session";
import { advanceSteps, initial, release, valid, wallClock, type Movement } from "./pace";
import type { Attempt, FlightControls, FlightLesson, FlightReview, PilotInput, TimeControls } from "./types";

export function blocked(reason: Session<unknown>["reason"]) {
  return reason === "invalid" || reason === "full" || reason === "conflict";
}

// One synchronous owner per explicit entry. React can batch renders without
// replaying a command or allowing a stale callback to use a later ticket.
export function begin<W, C, D, S, R>(lesson: FlightLesson<W, C, D, S, R>, render: (value: Attempt<S, C, R>) => void) {
  let session = lesson.start(crypto.randomUUID());
  const suppliedThrough = lesson.learning?.supplied ? session.tick : undefined;
  const entry = lesson.retryFromEntry && checkpoint(session);
  let point: { label: string; saved: Checkpoint<W, C, D> } | undefined;
  let original: { end: Checkpoint<W, C, D>; point: typeof point } | undefined;
  let study = lesson.learning && record(lesson.learning, session.run, session.branch, session.tick);
  let previous: FlightReview<S, R>["previous"] = [];
  let decisions = lesson.decision?.(session);
  let from: RetryPoint | undefined;
  const lifetime = new AbortController();
  let turn = new AbortController();
  let device: ReturnType<typeof connect> | null = null;
  let animation: number | undefined;
  let editing = false;
  let stopped = false;
  let failed: Attempt<S, C, R>["failed"];

  let settings = lesson.timing && valid(lesson.timing) ? lesson.timing : initial;
  let movement: Movement<C> | null = null;

  // Preserve ordinary live command batching. In a deliberate interval
  // each edit gives the pilot one sample, without running away afterward.
  function pilot(s: typeof session, command: C, work: Movement<C> = { left: 1 }) {
    const active = release(s, movement);
    const next = submit(active, active.ticket, command).session;
    if (!next) {
      publish(pause(active, "input-limit"));
      return false;
    }
    if (settings.pace === "steps") {
      movement = work;
      publish(next);
    } else if (s === session) {
      session = next;
    } else publish(next);
    return true;
  }

  function connect(start: number) {
    const owner = new AbortController();
    const { signal } = owner;
    const current = () => device?.owner === owner && !signal.aborted && !lifetime.signal.aborted;
    const input: PilotInput<C> = {
      signal,
      enqueue(command) {
        if (!current() || document.hidden || stopped || session.status !== "running") return false;
        // Each originating gesture gets one ticket, even when several
        // pointers move before React commits or the lesson ticks.
        return pilot(session, command);
      },
      pause() { if (current()) interrupt("manual"); },
    };
    return { owner, input, time: wallClock(start, settings.pace), deliver: undefined as ReturnType<typeof connectAdapters<W>> };
  }

  function disconnect() {
    const expired = device?.owner;
    device = null;
    movement = null;
    if (animation !== undefined) cancelAnimationFrame(animation);
    animation = undefined;
    return expired;
  }

  function schedule(view: S) {
    if (settings.pace === "steps" && !movement) return;
    if (animation === undefined && device) {
      const { signal } = device.input;
      const { deliver, time } = device;
      animation = requestAnimationFrame(() => {
        if (signal.aborted) return;
        animation = undefined;
        if (settings.pace === "steps") {
          if (!movement) return;
          // There is no presentation-based sighting credit in steps.
          const result = advanceSteps(session, movement);
          movement = result.pending;
          publish(result.session, session.ticket !== result.session.ticket);
          deliver?.(result.samples);
          return;
        }
        // A measured view belongs to just the first interval of this
        // frame. Keep pilot commands ahead of it and never displace one.
        // If less than a tick elapsed, discard the provisional ticket too.
        const observation = lesson.measure?.(view);
        const batch = observation == null ? session
          : submit(session, session.ticket, observation).session ?? session;
        const now = time(performance.now());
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
    const entering = next.status === "running" && !device ? connect(next.anchor / 1000) : null;
    if (entering) device = entering;
    const endedTurn = invalidate ? turn : null;
    if (invalidate) turn = new AbortController();
    const wasRunning = session.status === "running";
    session = next;
    decisions?.capture(next);
    const { signal } = turn;
    const snapshot = { suppliedThrough, seat: lesson.observe(next.world), tick: session.tick, attemptNumber: session.branch + 1, from };
    const action = stopped ? "Stopped" : wasRunning && next.status === "paused" ? editing ? "Draft" : "Paused" : null;
    const orientation = study?.sample(snapshot.seat, next.tick, settings.pace, editing, action);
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
      // Always retain the original for comparison with up to four
      // recent branches. Discard every reference on exit or restart.
      const prior = study && previous.length === 5 ? [previous[0], ...previous.slice(-3)] : previous.slice(-4);
      previous = [...prior, {
        suppliedThrough, seat: lesson.observe(session.world), comparison: lesson.compare?.(session.world), learning: study?.review(),
        tick: session.tick, attemptNumber: session.branch + 1, from,
      }];
      if (study && lesson.learning) {
        study = record({
          ...lesson.learning, mode: study.mode(),
          supplied: restored.parent ? "Restored from Try " + (restored.parent.branch + 1) : undefined,
        }, restored.run, restored.branch, restored.tick);
      }
      from = origin;
      editing = stopped = false;
      failed = undefined;
      publish(restored);
    }
    const retry = (saved: Checkpoint<W, C, D>) => () => {
      if (!current() || document.hidden || session.world === null) return;
      const restored = fork(pause(session), saved);
      if (!restored) return;
      if (study && stopped && !previous.length) {
        const end = checkpoint(session);
        if (end) original = { end, point };
      }
      if (saved === entry) point = undefined;
      if (original && saved === original.end) point = original.point;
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
    const timing: TimeControls | undefined = lesson.timing && !stopped ? {
      settings, remaining: movement?.left ?? 0,
      configure(value) {
        if (!canAct() || !valid(value) || session.commands.length) return;
        const changing = settings.pace !== value.pace;
        settings = { ...value };
        // Switching modes retires the active input lease. It must never
        // start the clock or turn a held key into a fresh press.
        publish(changing ? pause(session) : session);
      },
      advance(single) {
        if (!canAct() || editing || settings.pace !== "steps" || movement || session.status !== "running") return;
        movement = { left: single ? 1 : settings.advance };
        publish(session);
      },
      stop() {
        if (!canAct() || !movement) return;
        const next = release(session, movement);
        movement = next.commands.length ? { left: 1 } : null;
        publish(next);
      },
    } : undefined;

    const controls: FlightControls<S, C> = {
      ...observation, running: session.status === "running", input: device?.input ?? null,
      steps: settings.pace === "steps" ? {
        ticks: settings.hold,
        hold(command, off) {
          if (!canAct() || editing || session.status !== "running") return false;
          return pilot(session, command, { left: settings.hold, release: { command: off } });
        },
      } : undefined,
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
        if (!single && settings.pace === "steps") {
          editing = false;
          return pilot(active, command);
        }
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
      failed, timing,
      original: stopped && original ? {
        attempt: original.end.branch + 1, tick: original.end.tick, returnTo: retry(original.end),
      } : undefined,
      guidance: study && orientation && !stopped ? study.guide(orientation, act => {
        if (!canAct()) return;
        act();
        publish(pause(session));
      }) : undefined,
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
        ...observation, comparison: lesson.compare?.(next.world), learning: study?.review(),
        explain: study ? text => {
          if (current() && stopped && !document.hidden) study?.explain(text);
        } : undefined,
        restored: session.parent ? { attemptNumber: session.parent.branch + 1, tick: session.parent.tick } : undefined,
        history: session.history, truncated: session.truncated, previous, decisions: decisions?.previous(),
      } : null,
      pause: () => { if (current()) interrupt("manual"); },
    });
    // Opening an adapter can synchronously lose focus or even hide the page.
    // Make this owner and session interruptible before calling either slot.
    if (entering && device === entering) {
      entering.deliver = connectAdapters<W>(lesson.adapters, {
        run: next.run, branch: next.branch, signal: entering.input.signal,
      }, { world: next.world, tick: next.tick });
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
    original = undefined;
    point = undefined;
    study = undefined;
    decisions?.dispose();
    session = exit(session);
  };
}
