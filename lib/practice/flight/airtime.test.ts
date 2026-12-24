import { describe, expect, it, vi } from "vitest";
import {
  createPlayback, discardAirtime, repeatRequest, replayCaption, scheduleAirtime, startAirtime, stepAirtime,
  type Airtime, type Caption, type Transmission,
} from "./airtime";
import { changeCom, startCom, type ComState } from "./com";
import {
  acknowledge, checkAction, clearances, consume, deliver, G1, G2, issue, readClearance, type ClearanceLedger,
} from "./clearances";
import {
  checkpoint, createSession, exit, fork, frame, parked, pause, queueLimit, resume, submit, type Model,
} from "./session";

const ready = startCom();
const swap = (state: ComState, com: 1 | 2 = 1) => changeCom(state, { kind: "transfer", com });
const dual = changeCom(swap(ready, 2), { kind: "monitor", com: 2, on: true });
const ground: Transmission = { source: "ground", id: 1, tick: 1, channelKHz: 121700, text: "Hold 18" };
const other: Transmission = { ...ground, source: "other", text: "Skyhawk 743KT" };
const pilot: Transmission = { ...ground, source: "pilot", text: "Private learner response" };
const atis: Transmission = { ...ground, source: "atis", channelKHz: 124600, text: "wind 090 clear" };
const one = { duration: 1 };

function through(air: Airtime, tick: number, com = ready) {
  while (air.tick + 1 < tick) air = stepAirtime(air, air.tick + 1, com).air;
  return stepAirtime(air, tick, com);
}

describe("numbered 50 ms steps and whole words", () => {
  it.each([
    [8, "… 18", [[5, 7]]],
    [9, "Hold …", [[0, 4]]],
    [24, "Hold …", [[0, 4]]],
    [25, "Hold 18", null],
  ] as const)("occupies [1,25) with the number starting at 9, competing call at %i", (start, text, spans) => {
    const base = scheduleAirtime(startAirtime(), ground, ready);
    const result = through(scheduleAirtime(base, other, ready, { start, ...one }), 24);
    expect(result.deliveries[0]).toEqual({
      transmission: ground, start: 1, end: 25, receipt: spans ? { status: "partial", spans } : { status: "received" },
    });
    expect(result.deliveries[0].transmission).toBe(ground);
    expect(result.captions[0].text).toBe(text);
    if (start === 25) expect(through(result.air, 25).deliveries[0].receipt.status).toBe("received");
  });

  it("withholds a clipped token including punctuation and keeps UTF-16 offsets through replay", () => {
    const tx = { ...ground, text: "A🛩  18, Bravo." };
    const air = scheduleAirtime(startAirtime(), tx, ready, { duration: 6 });
    const result = through(scheduleAirtime(air, other, ready, { start: 3, ...one }), 6);
    expect(result.deliveries[0].receipt).toEqual({ status: "partial", spans: [[0, 3], [9, 15]] });
    const [caption] = result.captions;
    expect(caption).toEqual({
      tick: 6, channelKHz: 121700, text: "A🛩 … Bravo.", notice: "Transmission interrupted",
    });
    expect(replayCaption(result.air, caption)).toBe(caption);
    expect(repeatRequest(caption)).toBe("Alder Bend Ground, Skyhawk 734KT, say again");
    expect(JSON.stringify([result.air.history, result.requests])).not.toContain("18,");
    expect(result.requests[0].caption).toBe(caption);
  });

  it("drops every word touched by a fractional collision, even with more words than ticks", () => {
    const air = scheduleAirtime(startAirtime(), atis, dual, { duration: 2 });
    const first = stepAirtime(air, 1, dual);
    const end = stepAirtime(first.air, 2, dual, () => false);
    expect(end.deliveries[0].receipt).toEqual({ status: "partial", spans: [[0, 4]] });
    expect(end.captions[0].text).toBe("wind …");
    expect(end.requests).toEqual([]);
    expect(repeatRequest(end.captions[0])).toBeNull();
  });

  it.each([pilot, other])("one blocked signal reveals neither caller when $source overlaps Ground", tx => {
    const first = scheduleAirtime(startAirtime(), ground, ready, one);
    const end = stepAirtime(scheduleAirtime(first, tx, ready, one), 1, ready);
    expect(end.busy).toEqual([121700]);
    expect(end.deliveries.map(d => d.receipt.status)).toEqual(["blocked", "blocked"]);
    expect(end.captions).toEqual([{ tick: 1, channelKHz: 121700, text: "", notice: "Transmission blocked" }]);
    expect(end.requests).toEqual([]);
    expect(replayCaption(end.air, end.captions[0])).toEqual(end.captions[0]);
    expect(end.air.pending).toEqual([]);
  });

  it.each([true, false])("keeps a fragment and just one notice for a shared gap, traffic first %s", trafficFirst => {
    const slots = trafficFirst ? [other, ground] : [ground, other];
    let air = startAirtime();
    for (const tx of slots) air = scheduleAirtime(air, tx, ready,
      tx === other ? { start: 2, duration: 1 } : { duration: 2 });
    const end = through(air, 2);
    expect(end.deliveries).toHaveLength(2);
    expect(end.captions).toEqual([
      { tick: 2, channelKHz: 121700, notice: "Transmission interrupted", text: "Hold …" },
    ]);
    expect(end.requests.map(r => r.caption)).toEqual(end.captions);
  });
});

describe("two independent COM paths", () => {
  it("loses a linked reply on power interruption, but can hear an independent future call", () => {
    const air = scheduleAirtime(startAirtime(), ground, ready, { start: 2, ...one });
    const off = changeCom(ready, { kind: "power", powered: false });
    const back = changeCom(off, { kind: "power", powered: true });
    const both = scheduleAirtime(air, { ...ground, id: 2 }, ready, { start: 3, duration: 1, mode: "broadcast" });
    const gap = stepAirtime(stepAirtime(both, 1, off).air, 2, back);
    expect(gap.deliveries[0].receipt.status).toBe("missed");
    expect(gap.requests).toEqual([]);
    const recovered = stepAirtime(gap.air, 3, back);
    expect(recovered.captions.map(c => c.text)).toEqual([ground.text]);
  });

  it("can miss a scheduled reply across a retune but pick up the next complete broadcast words", () => {
    const first = scheduleAirtime(startAirtime(), ground, ready, { start: 2, duration: 5 });
    const both = scheduleAirtime(first, atis, ready, { start: 2, duration: 6 });
    const away = swap(ready);
    const before = through(both, 2, away);
    const back = changeCom(swap(swap(away), 2), { kind: "monitor", com: 2, on: true });
    const reply = through(before.air, 6, back);
    expect(reply.deliveries[0].receipt.status).toBe("missed");
    expect(reply.captions).toEqual([]);
    const broadcast = stepAirtime(reply.air, 7, back);
    expect(broadcast.captions[0].text).toBe("… 090 clear");
    expect(broadcast.deliveries[0].receipt).toEqual({ status: "partial", spans: [[5, 8], [9, 14]] });
    expect(broadcast.air.history).toEqual(broadcast.captions);
  });

  it("hears a future broadcast after tuning before it starts and loses only the colliding channel", () => {
    let air = scheduleAirtime(startAirtime(), atis, ready, { start: 2, ...one });
    air = scheduleAirtime(air, pilot, ready, { start: 2, ...one });
    air = scheduleAirtime(air, other, ready, { start: 2, ...one });
    const end = through(stepAirtime(air, 1, ready).air, 2, dual);
    expect(end.deliveries.map(d => d.receipt.status)).toEqual(["received", "blocked", "blocked"]);
    expect(end.requests.map(r => r.caption.text)).toEqual([atis.text]);
    expect(end.busy).toEqual([121700, 124600]);
  });

  it("continues one addressed reply on the surviving receiver without duplicating it", () => {
    const both = swap(changeCom(dual, { kind: "standby", com: 2, value: "121.700" }), 2);
    const wait = scheduleAirtime(startAirtime(), ground, both, { duration: 2 });
    const first = stepAirtime(wait, 1, both);
    expect(first.busy).toEqual([121700]);
    const second = stepAirtime(first.air, 2, swap(both));
    expect(second.deliveries.map(d => d.receipt.status)).toEqual(["received"]);
    expect(second.captions.map(c => c.text)).toEqual([ground.text]);
    expect(second.requests).toHaveLength(1);
  });

  it("silencing reception leaves transmit active, but a lost transmitter cannot rekey itself", () => {
    const muted = changeCom(ready, { kind: "volume", volume: 0 });
    const call = scheduleAirtime(startAirtime(), pilot, muted, { duration: 3 });
    expect(through(call, 3, muted).deliveries[0].receipt.status).toBe("received");
    const cut = stepAirtime(stepAirtime(call, 1, muted).air, 2, changeCom(muted, { kind: "power", powered: false }));
    const back = stepAirtime(scheduleAirtime(cut.air, { ...other, tick: 3 }, ready, one), 3, ready);
    expect(back.deliveries.map(d => d.receipt.status)).toEqual(["partial", "received"]);
    expect(back.captions.map(c => c.text)).toEqual([other.text]);
    expect(JSON.stringify(back.requests)).not.toContain("learner");
  });

  it("excludes out-of-range carriers but local transmit still masks the receiver", () => {
    const call = scheduleAirtime(startAirtime(), ground, ready, one);
    const distant = stepAirtime(scheduleAirtime(call, other, ready, one), 1, ready, tx => tx !== other);
    expect(distant.deliveries.map(d => d.receipt.status)).toEqual(["received", "missed"]);
    const keyed = stepAirtime(scheduleAirtime(call, pilot, ready, one), 1, ready, tx => tx !== pilot);
    expect(keyed.deliveries.map(d => d.receipt.status)).toEqual(["blocked", "missed"]);
    expect(keyed.requests).toEqual([]);
  });
});

type Boundary = { air: Airtime; ledger: ClearanceLedger; beforeLineCm: number };

// At 29.90 s the nose is 20 cm from the line. The controller acts before
// reception and motion. The radio cannot restore a retired instruction.
it.each([G2, clearances.cancelG1])("a blocked $revision still retires the crossing at 30.00 s", amendment => {
  const granted = acknowledge(deliver(issue([], G1), G1, "received"), G1);
  const ledger = consume(granted, G1, G1.actions[0]);
  const withdrawal = { ...ground, tick: 600, text: amendment === G2 ? "Hold short of Runway 18." : "Cancel crossing." };
  const model: Model<Boundary, "clarify", "withdraw" | "compete"> = {
    ...parked, tick: 598, world: { air: startAirtime(598), ledger, beforeLineCm: 20 },
    schedule: [
      { phase: "normal", tick: 600, event: "compete", id: "pilot" },
      { phase: "withdraw", tick: 600, event: "withdraw", id: "replace" },
    ],
    change(world, action, tick) {
      if (action.source === "pilot") return { world };
      if (action.source === "model") {
        if (action.event === "withdraw") {
          return {
            world: { ...world, ledger: issue(world.ledger, amendment),
              air: scheduleAirtime(world.air, withdrawal, ready, one) },
            evidence: [{ source: "controller", kind: "withdrawal", entity: "own" }],
          };
        }
        return { world: { ...world, air: scheduleAirtime(world.air, { ...pilot, tick }, ready, one) } };
      }
      const { air, deliveries } = stepAirtime(world.air, tick, ready);
      const result = deliveries.find(d => d.transmission.source === "ground");
      const beforeLineCm = world.beforeLineCm - 10;
      return {
        world: { air, beforeLineCm, ledger: result ? deliver(world.ledger, amendment, result.receipt.status) : world.ledger },
        suspend: beforeLineCm === 0,
        evidence: result ? [
          { source: "radio", kind: result.receipt.status, entity: "own" },
          { source: "aircraft", kind: "line", entity: "own" },
        ] : [],
      };
    },
  };
  const initial = resume(createSession("M", model), 0);
  const near = frame(initial, 50);
  const before = checkpoint(near)!;
  expect(near.world!.beforeLineCm).toBe(10);
  expect(readClearance(near.world!.ledger)).toMatchObject({ status: "received", acknowledged: true });
  const at = frame(near, 100);
  expect(at.world).toEqual(frame(initial, 100).world);
  expect(at.history.map(e => e.kind)).toEqual(["withdrawal", "blocked", "line", "suspended"]);
  expect(at).toMatchObject({ tick: 600, status: "paused", reason: "conflict", world: { beforeLineCm: 0 } });
  const { air, ledger: stopped } = at.world!;
  expect(stopped[0].retiredBy).toBe(amendment.revision);
  expect(acknowledge(stopped, amendment)).toBe(stopped);
  expect(checkAction(stopped, G1, G1.actions[1])).toBe("clarify");
  expect(readClearance(stopped).status).toBe("clarify");
  const [gap] = air.history;
  expect(replayCaption(air, gap)).toEqual({ tick: 600, channelKHz: 121700, text: "", notice: "Transmission blocked" });
  expect(at.history).toHaveLength(4);

  // A fork restores one scheduled attempt. The prior branch's handles are stale.
  const branch = resume(fork(at, before)!, 1000);
  expect(submit(branch, at.ticket, "clarify").error).toBe("stale");
  const retry = frame(branch, 1050);
  expect(retry.world).toEqual(at.world);
  expect(replayCaption(retry.world!.air, gap)).toBeNull();
  expect(exit(retry)).toMatchObject({ world: null, pending: [], history: [] });

  // Independent desk continuation after an explicit clarification at rest.
  // It tests delivery, without resuming the suspended motion session.
  const request = { ...pilot, tick: 601, id: 2, text: repeatRequest(gap)! };
  const sent = through(scheduleAirtime(air, request, ready, one), 601);
  expect(sent.deliveries[0].receipt.status).toBe("received");
  const fresh = through(scheduleAirtime(sent.air, { ...withdrawal, tick: 602, id: 2 }, ready, one), 602);
  const next = deliver(stopped, amendment, fresh.deliveries[0].receipt.status, 2);
  expect(fresh.captions[0].text).toBe(withdrawal.text);
  expect(next[1]).toMatchObject({ transmission: 2, delivery: "received", acknowledged: false });
  expect(checkAction(acknowledge(next, amendment), G1, G1.actions[1])).toBe("not-issued");
  expect(readClearance(stopped).status).toBe("clarify");
});

describe("bounded schedule and replay", () => {
  it("drops just the superseded object, ignores duplicate ids and refuses stale or malformed schedules", () => {
    const old = scheduleAirtime(startAirtime(), ground, dual, one);
    const both = scheduleAirtime(old, atis, dual, one);
    expect(discardAirtime(both, { ...ground })).toEqual(both);
    const air = discardAirtime(both, ground);
    expect(scheduleAirtime(air, ground, dual, one)).toBe(air);
    const end = through(air, 2, dual);
    expect(end.air.history.map(c => c.text)).toEqual([atis.text]);
    expect(scheduleAirtime(end.air, { ...atis }, dual, one)).toBe(end.air);
    expect(() => scheduleAirtime(end.air, other, dual, one)).toThrow();
    expect(() => stepAirtime(end.air, 2, dual)).toThrow();
    expect(() => stepAirtime(end.air, 4, dual)).toThrow();
    for (const tx of [{ ...other, channelKHz: 121701 }, { ...other, id: NaN }, { ...other, text: " " }]) {
      expect(() => scheduleAirtime(startAirtime(), tx, dual)).toThrow();
    }
    for (const duration of [0, 0.2, Infinity, 8193]) {
      expect(() => scheduleAirtime(startAirtime(), ground, dual, { duration })).toThrow();
    }
  });

  it("rejects overflow explicitly and evicts the oldest caption without restoring it on replay", () => {
    let air = startAirtime();
    for (let id = 1; id <= queueLimit; id++) {
      air = scheduleAirtime(air, { ...ground, id, tick: id }, ready, one);
    }
    const last = { ...ground, id: queueLimit + 1, tick: queueLimit + 1 };
    expect(() => scheduleAirtime(air, last, ready, one)).toThrow("Airtime queue full");
    const first = stepAirtime(air, 1, ready);
    const done = through(scheduleAirtime(first.air, last, ready, one), last.tick);
    expect(done.air.pending).toHaveLength(0);
    expect(done.air.history).toHaveLength(queueLimit);
    expect(done.air.truncated).toBe(1);
    expect(replayCaption(done.air, first.captions[0])).toBeNull();
  });
});

describe("fake playback has no delivery or pilot-command channel", () => {
  it("cancels old work on a typing pause and never replays a stale callback on resume or exit", () => {
    vi.useFakeTimers();
    try {
      const first = scheduleAirtime(startAirtime(), ground, ready, one);
      const repeat = { ...ground, id: 2, tick: 2, text: "Hold short of 18" };
      const air = scheduleAirtime(first, repeat, ready, { duration: 2 });
      const model: Model<ReturnType<typeof stepAirtime>> = {
        ...parked, world: { air, requests: [], captions: [], deliveries: [], busy: [] },
        change: (world, _, tick) => ({ world: stepAirtime(world.air, tick, ready) }),
      };
      const session = resume(createSession("R", model), 0);
      const a = new AbortController();
      const played: Caption[] = [];
      const canceled: Caption[] = [];
      const old = createPlayback(air, a.signal, (caption, settle) => {
        played.push(caption);
        setTimeout(() => settle("failed"), 100); // A late error after cancellation.
        return () => { canceled.push(caption); settle("ended"); };
      });
      const at50 = frame(session, 50);
      old.update(at50.world!, ready);
      old.update(at50.world!, ready);
      expect(old.pending).toBe(1);
      const editing = pause(at50, "typing");
      a.abort();
      expect(old.pending).toBe(0);
      vi.advanceTimersByTime(60_000);
      expect(frame(editing, 60_050)).toBe(editing);
      expect(old.failures).toBe(0);
      const b = new AbortController();
      const fresh = createPlayback(editing.world!.air, b.signal, caption => {
        played.push(caption);
        return () => { canceled.push(caption); };
      });
      const again = resume(editing, 60_050);
      fresh.update(at50.world!, ready);
      const at100 = frame(again, 60_100);
      fresh.update(at100.world!, ready);
      expect(fresh.pending).toBe(0);
      const at150 = frame(at100, 60_150);
      fresh.update(at150.world!, ready);
      old.update(at150.world!, ready);
      expect(fresh.pending).toBe(1);
      expect(played.map(c => [c.tick, c.text])).toEqual([[1, ground.text], [3, repeat.text]]);
      expect(at150.world!.air.history).toEqual(played);
      expect(exit(at150).world).toBeNull();
      b.abort();
      fresh.update(at150.world!, ready);
      expect(fresh.pending).toBe(0);
      expect(canceled).toEqual(played);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("rejects an old branch arriving at the same tick as a retry, before or after its new caption", () => {
    const a = scheduleAirtime(startAirtime(599), { ...ground, tick: 600 }, ready, one);
    const b = structuredClone(a);
    const play = vi.fn(() => vi.fn());
    const sink = createPlayback(b, new AbortController().signal, play);
    const old = stepAirtime(a, 600, ready);
    sink.update(old, ready);
    expect(play).not.toHaveBeenCalled();
    sink.update(stepAirtime(b, 600, ready), ready);
    sink.update(old, swap(ready));
    expect(play).toHaveBeenCalledOnce();
    expect(sink.pending).toBe(1);
    sink.close();
    expect(sink.pending).toBe(0);
  });

  it("bounds two independent channels and cancels only the lost path, even with stale completions", () => {
    const stops: number[] = [];
    const finish: ((result: "ended" | "failed") => void)[] = [];
    const air = scheduleAirtime(scheduleAirtime(startAirtime(), ground, dual, one), atis, dual, one);
    const sink = createPlayback(air, new AbortController().signal, (caption, settle) => {
      finish.push(settle);
      return () => { stops.push(caption.channelKHz); };
    });
    const first = stepAirtime(air, 1, dual);
    sink.update(first, dual);
    expect(sink.pending).toBe(2);
    const away = swap(dual);
    sink.update(first, away);
    expect(stops).toEqual([121700]);
    expect(sink.pending).toBe(1);
    const back = swap(away);
    const second = through(scheduleAirtime(first.air, { ...ground, id: 2, tick: 2 }, back, one), 2, back);
    sink.update(second, back);
    finish[0]("failed");
    sink.update(first, away);
    expect(sink.pending).toBe(2);
    expect(sink.failures).toBe(0);
    finish[1]("ended");
    finish[2]("failed");
    finish[2]("ended");
    expect(sink.pending).toBe(0);
    expect(sink.failures).toBe(1);
    expect(second.air.history).toHaveLength(3);
    sink.close();
  });

  it("retains captions after a rejected request and an unresponsive player", () => {
    const stop = vi.fn();
    const air = scheduleAirtime(scheduleAirtime(startAirtime(), ground, dual, one), atis, dual, one);
    const sink = createPlayback(air, new AbortController().signal, caption => {
      if (caption.channelKHz === 121700) throw new Error("Fake player unavailable");
      return stop;
    });
    let step = stepAirtime(air, 1, dual);
    sink.update(step, dual);
    expect(sink.failures).toBe(1);
    expect(sink.pending).toBe(1);
    for (let tick = 2; tick <= 400; tick++) {
      step = stepAirtime(step.air, tick, dual);
      sink.update(step, dual);
    }
    expect(stop).not.toHaveBeenCalled();
    step = stepAirtime(step.air, 401, dual);
    sink.update(step, dual);
    expect(stop).toHaveBeenCalledOnce();
    expect(sink.pending).toBe(0);
    expect(sink.failures).toBe(2);
    expect(step.air.history.map(c => c.text)).toEqual([ground.text, atis.text]);
    sink.close();
  });

  it("interrupts a playing caption immediately on local transmit and never plays the learner", () => {
    const stop = vi.fn();
    const play = vi.fn(() => stop);
    const air0 = scheduleAirtime(startAirtime(), ground, ready, one);
    const sink = createPlayback(air0, new AbortController().signal, play);
    const first = through(air0, 1);
    sink.update(first, ready);
    let air = scheduleAirtime(first.air, { ...pilot, tick: 2 }, ready, { duration: 2 });
    for (const tick of [2, 3]) {
      const onAir = stepAirtime(air, tick, ready);
      sink.update(onAir, ready);
      expect(sink.pending).toBe(0);
      air = onAir.air;
    }
    expect(stop).toHaveBeenCalledOnce();
    expect(play).toHaveBeenCalledOnce();
    expect(air.history).toEqual(first.captions);
    sink.close();
  });
});
