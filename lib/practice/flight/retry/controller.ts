// One private checkpoint and at most four stopped attempts in a comparison.
// The host retains its clock and device lifetimes. Only model data can fork.
import { freeze } from "../fixtures/localLesson/freeze";
import { ordered, type Stopped } from "../review/contact";
import { stampTime } from "../review";
import { checkpoint, fork, historyLimit, queueLimit, stepMs, type Checkpoint, type Session } from "../session";

const retryLimit = 3;
type Orientation = Readonly<{ label: string; context: string }>;
export type RetryPoint = Orientation & Readonly<{ attemptNumber: number; tick: number }>;
export type RetryOffer = Readonly<{ point: RetryPoint; remaining: number; unavailable: string | null }>;
export type Attempt<S> = Stopped<S> & Readonly<{
  from: RetryPoint | null;
  checkpoint: RetryPoint;
  assistance: string;
}>;

export function assistance(from: RetryPoint | null) {
  return from
    ? `Decision retry. Calls and actions through ${stampTime(from.tick)} come from attempt ${from.attemptNumber}.`
    : "Started at lesson entry. No decision retry.";
}

// structuredClone can silently turn a browser object into an empty record.
// Accept plain model data only. References shared by station and radio are
// intentionally preserved in one graph, including in-progress transmissions.
function dataOnly(value: unknown, seen = new Set<object>()): boolean {
  if (typeof value === "number") return Number.isFinite(value);
  if (value == null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value !== "object") return false;
  if (seen.has(value)) return true;
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null && !Array.isArray(value)) return false;
  seen.add(value);
  return Object.values(value).every(child => dataOnly(child, seen));
}

function complete<W, C, D>(s: Session<W, C, D>) {
  const { history, tick, branch, pending, randomState } = s;
  if (s.truncated || s.reason === "invalid" || s.reason === "full" || history.length > historyLimit || s.commands.length || pending.length > queueLimit
    || !Number.isSafeInteger(tick * stepMs) || !Number.isSafeInteger(tick) || tick < 0
    || !Number.isSafeInteger(branch + 1) || branch < 0 || randomState >>> 0 !== randomState
    || !ordered({ history, tick, attemptNumber: branch + 1, truncated: 0, seat: null })) return false;
  if (history.some((e, i) => e.run !== s.run || e.ordinal !== (history[i - 1]?.tick === e.tick ? history[i - 1].ordinal + 1 : 1))) return false;
  const due = new Set<string>();
  for (const event of pending) {
    const id = `${event.tick}/${event.id}`;
    if (due.has(id) || !event.id.trim() || !Number.isSafeInteger(event.tick) || event.tick <= tick
      || !["withdraw", "normal", "receive"].includes(event.phase)) return false;
    due.add(id);
  }
  return dataOnly([s.world, history, pending]);
}

/**
 * Create once at entry. Call capture on published samples. Offer only on
 * explicit Stop, then pass the exact paused session and choice back to retry.
 * A full restart or an unrelated entry fork gets a fresh controller.
 */
export function createRetries<W, C, D, S>(
  initial: Session<W, C, D>, observe: (world: W) => S,
  decide: (session: Session<W, C, D>) => Orientation | null,
) {
  type Flight = Session<W, C, D>;
  const { run } = initial;
  let owner = initial.model;
  let branch = initial.branch;
  let saved: { point: RetryPoint; image: Checkpoint<W, C, D>; prefix: Flight["history"] } | null = null;
  let issued: { paused: Flight; choice: RetryOffer } | null = null;
  let attempts: readonly Attempt<S>[] = [];
  let lastTick = initial.tick;
  let retained = initial.history.length;

  function current(s: Flight) {
    return owner && s.model === owner && s.run === run && s.branch === branch && s.world !== null;
  }

  function capture(s: Flight) {
    if (!current(s) || s.tick < lastTick) return;
    lastTick = s.tick;
    retained = Math.max(retained, s.history.length);
    if (issued && issued.paused !== s) issued = null;
    if (saved || s.commands.length || s.truncated) return;
    try {
      const target = decide(s);
      if (!target?.label.trim() || !target.context.trim() || !complete(s)) return;
      const image = checkpoint(s);
      if (!image) return;
      const point = Object.freeze({
        label: target.label, context: target.context, tick: s.tick, attemptNumber: s.branch + 1,
      });
      saved = { point, image, prefix: s.history };
    } catch {
      // A missing checkpoint never interrupts the simulation.
    }
  }

  function valid(s: Flight) {
    try {
      // An immutable session appends evidence. Each fork gets a detached
      // prefix whose event objects become the reference for that branch.
      return saved && s.history.length >= retained && saved.prefix.every((e, i) => s.history[i] === e) && complete(s);
    } catch {
      return false;
    }
  }

  function offer(s: Flight): RetryOffer | null {
    if (!current(s) || s.status !== "paused" || !saved || s.tick < lastTick || s.tick <= saved.point.tick) return null;
    if (issued?.paused === s) return issued.choice;
    const remaining = retryLimit - attempts.length;
    const unavailable = !remaining ? "All three decision retries used. Review the attempts or start again."
      : valid(s) ? null : "Incomplete evidence. Start again to practice this decision.";
    const choice = Object.freeze({ point: saved.point, remaining, unavailable });
    issued = { paused: s, choice };
    return choice;
  }

  function retry(s: Flight, choice: RetryOffer) {
    if (!current(s) || !saved || !issued || issued.paused !== s || issued.choice !== choice || choice.unavailable
      || s.world === null || !valid(s)) return null;
    try {
      const session = fork(s, saved.image);
      if (!session) return null;
      const from = attempts.length ? saved.point : null;
      const previous: Attempt<S> = {
        ...structuredClone({ seat: observe(s.world), history: s.history }),
        tick: s.tick, truncated: s.truncated, attemptNumber: branch + 1, checkpoint: saved.point,
        from, assistance: assistance(from),
      };
      freeze(previous);
      branch = session.branch;
      lastTick = session.tick;
      retained = session.history.length;
      saved = { ...saved, prefix: session.history };
      issued = null;
      attempts = Object.freeze([...attempts, previous]);
      return { session, previous, from: saved.point };
    } catch {
      return null;
    }
  }

  function dispose() {
    owner = saved = issued = null;
    attempts = [];
  }
  return { capture, offer, retry, previous: () => attempts, dispose };
}
