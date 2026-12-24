// docs/product/flight/contracts.md. No wall clock, browser handles or effect callbacks.
// The host supplies monotonic frame times. Only committed ticks reach the model.
export const stepMs = 50;
// Reserve separate capacity for pilot actions even when the schedule is full.
export const queueLimit = 64;
export const historyLimit = 1024;
export const maxFrameMs = 250;

export type Evidence = Readonly<{
  source: "pilot" | "controller" | "radio" | "aircraft" | "coach" | "session";
  kind: string;
  entity: string;
  data?: Readonly<Record<string, string | number | boolean | null>>;
  cause?: EventId;
}>;
type EventId = Readonly<{ run: string; branch: number; tick: number; ordinal: number }>;
export type JournalEntry = Evidence & EventId;

// A scheduled item is unique by tick and id. A new receiver/turn invalidates
// reception work only. An unheard withdrawal still takes effect in the model.
export type Due<D> = Readonly<{
  tick: number;
  id: string;
  phase: "withdraw" | "normal" | "receive";
  event: D;
}>;
type Action<C, D> =
  | { source: "pilot"; command: C }
  | { source: "model"; event: D }
  | { source: "step" };
type Change<W, D> = Readonly<{
  world: W;
  evidence?: readonly Evidence[];
  schedule?: readonly Due<D>[];
  invalidateReception?: boolean;
  suspend?: boolean;
}>;

/** Pure transitions over immutable local data. Only the model can schedule
 * events. It owns domain validation, e.g. rejecting a superseded revision. */
export type Model<W, C = never, D = never> = Readonly<{
  scenario: string;
  revision: number;
  content: string;
  contentRevision: number;
  seed: number;
  world: W;
  tick?: number;
  schedule?: readonly Due<D>[];
  release?: (world: W) => W;
  change: (world: W, action: Action<C, D>, tick: number, draw: () => number) => Change<W, D>;
}>;

type Interruption = "typing" | "manual" | "hidden" | "blur" | "input-limit";
type Reason = Interruption | "ready" | "lag" | "retry" | "step" | "conflict" | "invalid" | "full";
type Ticket = Readonly<{ sequence: number }>;
export type Session<W, C = never, D = never> = Readonly<{
  run: string;
  branch: number;
  parent: Readonly<{ branch: number; tick: number }> | null;
  tick: number;
  status: "running" | "paused" | "exited";
  reason: Reason | null;
  world: W | null;
  history: readonly JournalEntry[];
  truncated: number;
  ticket: Ticket;
  // Session internals. A view should receive only the observations for its seat.
  model: Model<W, C, D> | null;
  visit: string;
  restart: number;
  anchor: number;
  randomState: number;
  pending: readonly Due<D>[];
  commands: readonly C[];
}>;

function validate<D>(pending: readonly Due<D>[], tick: number) {
  if (!pending.length) return;
  if (pending.length > queueLimit) return "full";
  const seen = new Set<string>();
  for (const item of pending) {
    const key = `${item.tick}/${item.id}`;
    if (!Number.isSafeInteger(item.tick) || item.tick <= tick || !item.id.trim() || seen.has(key)
      || !["withdraw", "normal", "receive"].includes(item.phase)) return "invalid";
    seen.add(key);
  }
}

export function createSession<W, C, D>(run: string, model: Model<W, C, D>): Session<W, C, D> {
  const { seed, tick = 0, schedule = [] } = model;
  if (!run.trim() || !model.scenario.trim() || !model.content.trim() || model.world == null
    || ![tick, model.revision, model.contentRevision].every(n => Number.isSafeInteger(n) && n >= 0)
    || (seed >>> 0) !== seed || validate(schedule, tick)) throw new Error("Invalid rehearsal fixture");
  return {
    run, visit: run, restart: 0, branch: 0, parent: null, tick,
    // A new model identity binds checkpoints to a single run, even across tabs.
    model: Object.freeze({ ...model }), world: model.world,
    status: "paused", reason: "ready", anchor: 0, randomState: seed,
    history: [], truncated: 0, ticket: { sequence: 0 }, pending: schedule, commands: [],
  };
}

const nextTicket = (previous: Ticket) => ({ sequence: previous.sequence + 1 });

/** Capture s.ticket once at the origin of the action. Object identity prevents
 * a callback from a different tab, attempt or already submitted turn. */
export function submit<W, C, D>(s: Session<W, C, D>, ticket: Ticket, command: NoInfer<C>) {
  if (ticket !== s.ticket) return { error: "stale" } as const;
  if (s.status !== "running") return { error: "inactive" } as const;
  if (s.commands.length >= queueLimit) return { error: "full" } as const;
  const session = { ...s, commands: [...s.commands, command], ticket: nextTicket(ticket) };
  return { session } as const;
}

function stop<W, C, D>(s: Session<W, C, D>, reason: Reason): Session<W, C, D> {
  if (s.status !== "running") return s;
  const world = s.model?.release && s.world !== null ? s.model.release(s.world) : s.world;
  return { ...s, world, status: "paused", reason, commands: [], ticket: nextTicket(s.ticket), anchor: 0 };
}

export function pause<W, C, D>(s: Session<W, C, D>, reason: Interruption = "manual") {
  return stop(s, reason);
}

// Use integer microseconds so repeated fractional frame times cannot drift
// relative to an equal interval sampled in one frame.
const micros = (ms: number) => Math.round(ms * 1000);

const blocked = (reason: Reason | null) => reason === "conflict" || reason === "invalid" || reason === "full";

export function resume<W, C, D>(s: Session<W, C, D>, nowMs: number): Session<W, C, D> {
  if (s.status !== "paused" || blocked(s.reason)
    || !Number.isSafeInteger(micros(nowMs)) || nowMs < 0) return s;
  return { ...s, status: "running", reason: null, anchor: micros(nowMs), ticket: nextTicket(s.ticket) };
}

function advance<W, C, D>(s: Session<W, C, D>): Session<W, C, D> {
  const { model } = s;
  const tick = s.tick + 1;
  if (!model || s.world === null || !Number.isSafeInteger(tick)) return stop(s, "invalid");

  let world: W = s.world;
  let randomState = s.randomState;
  // One 32-bit LCG draw per requested variation, never per render.
  function draw() {
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
    return randomState / 2 ** 32;
  }

  let ticket = s.ticket;
  let pending = s.pending.filter(item => item.tick > tick);
  const entries: JournalEntry[] = [];
  let suspend = false;
  let failure: "invalid" | "full" | undefined;
  function record(event: Evidence) {
    entries.push({ ...event, run: s.run, branch: s.branch, tick, ordinal: entries.length + 1 });
  }
  const apply = (action: Action<C, D>) => {
    if (failure) return;
    const result = model.change(world, action, tick, draw);
    if (result.world == null) {
      failure = "invalid";
      return;
    }
    world = result.world;
    if (result.invalidateReception) {
      ticket = nextTicket(ticket);
      pending = pending.filter(item => item.phase !== "receive");
    }
    if (result.schedule) {
      if (result.schedule.length + pending.length > queueLimit) {
        failure = "full";
        return;
      }
      pending.push(...result.schedule);
    }
    result.evidence?.forEach(record);
    if (result.suspend) suspend = true;
  };

  // Stable within each group. Already scheduled world events predate inputs
  // for this next step. Resolve tuning and turn changes before delivery.
  const due = s.pending.filter(item => item.tick === tick);
  const process = (phase: Due<D>["phase"]) => {
    for (const item of due) {
      if (phase === "receive" && ticket !== s.ticket) break;
      if (item.phase === phase) apply({ source: "model", event: item.event });
    }
  };
  process("withdraw");
  process("normal");
  for (const command of s.commands) apply({ source: "pilot", command });
  process("receive");
  apply({ source: "step" });

  // A tick is atomic. Losing a scheduled restriction is worse than stopping.
  const error = failure ?? validate(pending, tick);
  if (error) return stop(s, error);
  if (suspend) record({ source: "session", kind: "suspended", entity: "lesson" });
  const log = entries.length ? [...s.history, ...entries] : s.history;
  const lost = Math.max(0, log.length - historyLimit);
  const next = {
    ...s, tick, world, randomState, pending, ticket, commands: [],
    history: lost ? log.slice(lost) : log, truncated: s.truncated + lost,
    anchor: s.anchor + micros(stepMs),
  };
  return suspend ? stop(next, "conflict") : next;
}

export type Sample<W> = Readonly<{ world: W; tick: number }>;

/** Pause if more than 250 ms have accumulated since the last committed tick.
 * A frame that cannot advance one full step returns the very same object. */
export function frame<W, C, D>(s: Session<W, C, D>, nowMs: number) {
  return advanceFrame(s, nowMs);
}

export function sampleFrame<W, C, D>(s: Session<W, C, D>, nowMs: number) {
  const samples: Sample<W>[] = [];
  return { session: advanceFrame(s, nowMs, samples), samples };
}

function advanceFrame<W, C, D>(s: Session<W, C, D>, nowMs: number, samples?: Sample<W>[]) {
  if (s.status !== "running") return s;
  const now = micros(nowMs);
  const elapsed = now - s.anchor;
  if (!Number.isSafeInteger(now) || elapsed < 0 || elapsed > micros(maxFrameMs)) return stop(s, "lag");
  while (s.status === "running" && now - s.anchor >= micros(stepMs)) {
    const before = s.tick;
    s = advance(s);
    // At most five samples. Never invoke an adapter inside the integrator
    // or publish a step that failed to commit.
    if (samples && s.tick !== before && s.world !== null) samples.push({ tick: s.tick, world: s.world });
  }
  return s;
}

/** Deliberate single step while paused. No real time elapses. */
export function step<W, C, D>(s: Session<W, C, D>) {
  if (s.status !== "paused") return s;
  const active = resume(s, 0);
  return active === s ? s : stop(advance(active), "step");
}

// Opaque and in-memory only. An isolated copy lets a retry share the exact
// evidence prefix without retaining a live session, held inputs or callbacks.
const restore = Symbol("restore");
type Snapshot<W, C, D> = Pick<Session<W, C, D>, "tick" | "branch" | "world" | "pending" | "history" | "randomState">;
export type Checkpoint<W, C = never, D = never> = Readonly<{
  tick: number;
  branch: number;
  [restore]: (model: Model<W, C, D>) => Snapshot<W, C, D> | null;
}>;

export function checkpoint<W, C, D>(s: Session<W, C, D>): Checkpoint<W, C, D> | null {
  const { model, tick, branch, history, randomState, pending } = s;
  if (!model || s.world === null || s.commands.length || s.truncated || blocked(s.reason)) return null;
  const world = model.release ? model.release(s.world) : s.world;
  const image = structuredClone({ tick, branch, history, randomState, pending, world });
  return Object.freeze({
    tick, branch,
    [restore]: (owner: Model<W, C, D>) => owner === model ? structuredClone(image) : null,
  });
}

export function fork<W, C, D>(s: Session<W, C, D>, point: Checkpoint<W, C, D>): Session<W, C, D> | null {
  if (!s.model || s.status !== "paused" || !point || point.branch > s.branch
    || (point.branch === s.branch && point.tick > s.tick)) return null;
  const image = point[restore]?.(s.model);
  if (!image || point.tick !== image.tick || point.branch !== image.branch) return null;
  return {
    ...s, ...image, branch: s.branch + 1, parent: { branch: image.branch, tick: image.tick },
    reason: "retry", anchor: 0, ticket: nextTicket(s.ticket), commands: [], truncated: 0,
  };
}

export function reset<W, C, D>(s: Session<W, C, D>): Session<W, C, D> {
  if (!s.model) return s;
  const restart = s.restart + 1;
  return { ...createSession(`${s.visit}/${restart}`, s.model), visit: s.visit, restart };
}

export function exit<W, C, D>(s: Session<W, C, D>): Session<W, C, D> {
  return {
    ...s, status: "exited", reason: null, anchor: 0, model: null, world: null, ticket: nextTicket(s.ticket),
    history: [], truncated: 0, commands: [], pending: [],
  };
}

export const parked = {
  scenario: "alder-bend", revision: 1, content: "west", contentRevision: 1, seed: 7,
  world: {
    callsign: "N734KT", otherCallsign: "N743KT", station: "Alder Bend Ground", channelKHz: 121700,
    position: "West ramp", speedMps: 0, parkingBrake: true, transmitter: 1,
  },
} as const;

export const parkedSession = (run: string) =>
  createSession<typeof parked.world, never, never>(run, { ...parked, change: world => ({ world }) });
