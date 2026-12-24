// Fictional, tick-based radio exercise. The controller owns issue/withdrawal.
// Keep transmissions and receipts in its world. Project only heard captions.
import { mhz, parseChannel } from "../avionics";
import { receiveCom, routeCom, type ComRoute, type ComState } from "./com";
import { services } from "./fixtures/localLesson";
import { queueLimit, stepMs } from "./session";

export type Transmission = Readonly<{
  id: number; tick: number; channelKHz: number; text: string;
  source: "ground" | "tower" | "atis" | "other" | "pilot";
}>;
type Span = readonly [number, number];
export type Receipt =
  | { status: "received" | "blocked" | "missed" }
  | { status: "partial"; spans: readonly Span[] };

export type Caption = Readonly<{
  tick: number; channelKHz: number; text: string;
  notice: "Transmission blocked" | "Transmission interrupted" | null;
}>;
type Slot<T> = Readonly<{
  transmission: T;
  start: number; end: number;
  route: ComRoute;
  broadcast: boolean;
  words: readonly Span[];
  wordEnds: readonly number[];
  lost: readonly boolean[];
  inRange: boolean;
  unkeyed: boolean;
}>;
export type Airtime<T extends Transmission = Transmission> = Readonly<{
  // Session checkpoints clone this identity along with the pending slots.
  origin: object;
  tick: number;
  pending: readonly Slot<T>[];
  lastId: Partial<Readonly<Record<Transmission["source"], number>>>;
  history: readonly Caption[];
  truncated: number;
  // Optional observer evidence, valid only for the exact tick of delivery.
  // Keep the original request and receipt together through a checkpoint.
  controller?: Readonly<{ delivery: Delivery<T>; request: Request }>;
}>;
type Delivery<T> = Pick<Slot<T>, "transmission" | "start" | "end"> & { receipt: Receipt };
type Request = Readonly<{ caption: Caption; route: ComRoute }>;
type Timing = Readonly<{ start?: number; duration?: number; mode?: "reply" | "broadcast" }>;

function validTick(n: number) {
  return Number.isSafeInteger(n) && n >= 0 && Number.isSafeInteger(n * stepMs);
}

export function startAirtime<T extends Transmission = Transmission>(tick = 0): Airtime<T> {
  if (!validTick(tick)) throw new RangeError("Invalid airtime tick");
  return { origin: {}, tick, pending: [], lastId: {}, history: [], truncated: 0 };
}

/** Intervals occupy numbered session steps [start, end). Resolve at the
 * close of end−1. A new response can occupy end without an overlap. Keep
 * the original reference for delivery and checkpoint it with the controller. */
export function scheduleAirtime<T extends Transmission>(
  air: Airtime<T>, transmission: T, com: ComState, timing: Timing = {},
): Airtime<T> {
  const { tick, source, id, text, channelKHz } = transmission;
  if (!["pilot", "ground", "tower", "atis", "other"].includes(source) || !Number.isSafeInteger(id) || id < 0
    || !validTick(tick) || !Number.isInteger(channelKHz) || parseChannel(mhz(channelKHz)) !== channelKHz
    || typeof text !== "string" || !text.trim() || text.length > 1024) {
    throw new RangeError("Invalid transmission");
  }
  // Monotonic IDs per source make polling a controller's pending slot safe.
  if (id <= (air.lastId[source] ?? -1)) return air;
  if (air.pending.length >= queueLimit) throw new RangeError("Airtime queue full");
  if (timing.duration !== undefined && !Number.isInteger(timing.duration)) {
    throw new RangeError("Invalid airtime duration");
  }
  const words = Array.from(text.matchAll(/\S+/g), m => [m.index, m.index + m[0].length] as const);
  const start = timing.start ?? Math.max(air.tick + 1, tick);
  // Synthetic captions at 150 wpm, plus 0.2 s per digit. A fixture can
  // override the interval with an exact duration divided evenly among words.
  let elapsed = 0;
  const wordEnds = words.map(([a, b], i) => {
    if (timing.duration !== undefined) return (i + 1) * timing.duration / words.length;
    elapsed += 8 + 4 * (text.slice(a, b).match(/\d/g)?.length ?? 0);
    return elapsed;
  });
  const duration = wordEnds.at(-1)!;
  const end = start + duration;
  if (!validTick(start) || !validTick(end) || start <= air.tick || start < tick
    || tick < air.tick || !Number.isInteger(duration) || duration < 1 || duration > 8192
    || (timing.mode !== undefined && timing.mode !== "reply" && timing.mode !== "broadcast")) {
    throw new RangeError("Invalid airtime interval");
  }
  const broadcast = timing.mode ? timing.mode === "broadcast" : source === "atis" || source === "other";
  const slot = {
    transmission, start, end, route: routeCom(com), broadcast, words, wordEnds,
    lost: words.map(() => false), inRange: false, unkeyed: false,
  };
  return { ...air, pending: [...air.pending, slot], lastId: { ...air.lastId, [source]: id } };
}

/** Withdraw a superseded pending reply by identity. Never clear another channel. */
export function discardAirtime<T extends Transmission>(air: Airtime<T>, transmission: T): Airtime<T> {
  return { ...air, pending: air.pending.filter(s => s.transmission !== transmission) };
}

function receiptOf(slot: Slot<Transmission>): Receipt {
  if (!slot.inRange) return { status: "missed" };
  if (!slot.lost.includes(true)) return { status: "received" };
  const spans = slot.words.filter((_, i) => !slot.lost[i]);
  return spans.length ? { status: "partial", spans } : { status: "blocked" };
}

function heard(slot: Slot<Transmission>, receipt: Receipt, tick: number): Caption | null {
  const { source, channelKHz, text } = slot.transmission;
  if (source === "pilot" || receipt.status === "missed") return null;
  if (receipt.status === "received") return { tick, channelKHz, text, notice: null };
  if (receipt.status === "blocked") return { tick, channelKHz, text: "", notice: "Transmission blocked" };
  const parts = slot.words.map(([a, b], i) => slot.lost[i] ? null : text.slice(a, b));
  const fragment = parts.filter((p, i) => p || parts[i - 1] !== null).map(p => p ?? "…").join(" ");
  return { tick, channelKHz, text: fragment, notice: "Transmission interrupted" };
}

/** Run once after scheduled changes, withdrawals, tuning and pilot inputs.
 * Coverage says whether a carrier reaches the receiving end this step. In
 * the local bench all are in range unless the fixture explicitly changes it. */
export function stepAirtime<T extends Transmission>(
  air: Airtime<T>, tick: number, com: ComState, coverage: (tx: T) => boolean = () => true,
) {
  if (!validTick(tick) || tick !== air.tick + 1) throw new RangeError("Expected one radio step");
  const route = routeCom(com);
  const carriers = new Map<number, number>();
  const signals = air.pending.map(slot => {
    const tx = slot.transmission;
    const channel = tx.channelKHz;
    if (slot.start > tick) return { slot, channel, unkeyed: false, listening: false };
    const own = tx.source === "pilot";
    const keyed = !slot.unkeyed && route.transmit?.channelKHz === channel
      && slot.route.transmit?.channelKHz === channel && slot.route.transmit.com === route.transmit.com;
    const covered = coverage(tx) === true;
    // Keying the local transmitter blocks that channel at the seat even
    // when the station is too far away to hear the pilot.
    if (own ? keyed : covered) carriers.set(channel, (carriers.get(channel) ?? 0) + 1);
    const monitoring = slot.broadcast ? route.receive.some(p => p.channelKHz === channel)
      : receiveCom(com, slot.route, channel).length > 0;
    return { slot, channel, unkeyed: own && !keyed, listening: covered && (own ? keyed : monitoring) };
  });

  const pending: Slot<T>[] = [];
  const deliveries: Delivery<T>[] = [];
  const captions: Caption[] = [];
  const requests: Request[] = [];
  let controller: Airtime<T>["controller"];
  let competing = false;
  for (const { slot, channel, unkeyed, listening } of signals) {
    const { transmission, start, end, wordEnds } = slot;
    if (start > tick) {
      pending.push(slot);
      continue;
    }
    const lost = [...slot.lost];
    if (!listening || (carriers.get(channel) ?? 0) > 1) {
      // Half-open word intervals. Losing any part withholds the whole
      // token, including its punctuation. JS string offsets are UTF-16.
      const first = wordEnds.findIndex(t => t > tick - start);
      const last = wordEnds.findIndex(t => t >= tick + 1 - start);
      lost.fill(true, first, last + 1);
    }
    const updated = { ...slot, lost, inRange: slot.inRange || listening, unkeyed };
    if (tick + 1 < end) {
      pending.push(updated);
      continue;
    }
    const receipt = receiptOf(updated);
    const delivery = { transmission, start, end, receipt };
    deliveries.push(delivery);
    const caption = heard(updated, receipt, tick);
    if (!caption) continue;
    // A shared gap is one audible event. A fragment ending at the same
    // boundary carries the notice itself, regardless of schedule order.
    if (!caption.text && captions.some(c => c.channelKHz === channel)) continue;
    const gap = captions.findIndex(c => c.channelKHz === channel && !c.text);
    if (gap < 0) captions.push(caption);
    else captions[gap] = caption;
    if (caption.text && listening) {
      const request = { caption, route };
      requests.push(request);
      if (receipt.status === "received" && (transmission.source === "ground" || transmission.source === "tower")) {
        if (controller) competing = true;
        controller = { delivery, request };
      }
    }
  }
  const history = [...air.history, ...captions];
  const dropped = Math.max(0, history.length - queueLimit);
  const next: Airtime<T> = {
    ...air, tick, pending, history: history.slice(dropped), truncated: air.truncated + dropped,
    controller: competing ? undefined : controller,
  };
  const busy = route.receive.filter(p => carriers.has(p.channelKHz)).map(p => p.channelKHz);
  return { air: next, deliveries, captions, requests, busy: [...new Set(busy)] };
}

/** Replay has no command or controller channel. A branch owns its caption objects. */
export function replayCaption(air: Pick<Airtime, "history">, caption: Caption) {
  return air.history.includes(caption) ? caption : null;
}

/** A fresh pilot draft for the fictional Ground channel. Sending is explicit. */
export function repeatRequest(caption: Caption) {
  return caption.notice && caption.channelKHz === services.ground.channelKHz
    ? "Alder Bend Ground, Skyhawk 734KT, say again" : null;
}

/** Test seam only. The simulated player never sees controller or pilot data. */
export type FakePlayer = (caption: Caption, settle: (result: "ended" | "failed") => void) => () => void;
type Playback = { request: Request; cancel: () => void };
type Output = Pick<ReturnType<typeof stepAirtime>, "air" | "requests" | "busy">;

/** One outstanding request per audible channel, at most two, no backlog.
 * Bind a fresh lifetime on resume. Abort at pause, branch change or exit.
 * Call update only on committed frames, and again on retune if needed. */
export function createPlayback(initial: Pick<Airtime, "origin" | "tick">, signal: AbortSignal, play: FakePlayer) {
  const { origin } = initial;
  let tick = initial.tick;
  const active = new Map<number, Playback>();
  let closed = signal.aborted;
  let failures = 0;

  function stop(channel: number) {
    const item = active.get(channel);
    if (!item) return;
    // Cancellation may synchronously fire completion or throw.
    active.delete(channel);
    try { item.cancel(); } catch { failures++; }
  }
  function close() {
    closed = true;
    signal.removeEventListener("abort", close);
    for (const channel of active.keys()) stop(channel);
  }
  if (!closed) signal.addEventListener("abort", close, { once: true });

  function begin(request: Request) {
    const { caption } = request;
    const channel = caption.channelKHz;
    stop(channel);
    if (closed) return;
    const item: Playback = { request, cancel: () => {} };
    active.set(channel, item);
    const settle = (result: "ended" | "failed") => {
      if (active.get(channel) !== item) return;
      active.delete(channel);
      if (result === "failed") failures++;
    };
    try {
      item.cancel = play(caption, settle);
      if (closed) item.cancel();
    } catch {
      settle("failed");
    }
  }
  function update({ air, requests, busy }: Output, com: ComState) {
    if (closed || air.origin !== origin || air.tick < tick) return;
    const fresh = air.tick > tick;
    tick = air.tick;
    for (const [channel, { request }] of active) {
      const expired = (tick - request.caption.tick) * stepMs >= 20_000;
      if (expired) failures++;
      if (expired || (fresh && busy.includes(channel)) || !receiveCom(com, request.route, channel).length) {
        stop(channel);
      }
    }
    if (!fresh) return;
    for (const request of requests) {
      const { caption, route } = request;
      if (caption.tick === tick && caption.text && air.history.includes(caption)
        && receiveCom(com, route, caption.channelKHz).length) begin(request);
    }
  }
  return { update, close, get pending() { return active.size; }, get failures() { return failures; } };
}
