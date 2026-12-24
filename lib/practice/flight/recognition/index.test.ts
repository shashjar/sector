import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { changeCom, startCom } from "../com";
import { compareReadback } from "../readback";
import { G1, G2, deliver, issue } from "../clearances";
import { reviewTake, fixtureProfile, type DraftStub, type PrivateTake, type Turn } from ".";

beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date", "performance"] }));
afterEach(() => vi.useRealTimers());

const missing = "Runway 27 via Alpha, cross 18 on Alpha, Bravo, N734KT.";
const complete = missing.replace("Bravo,", "Bravo, hold short of Runway 27,");
const result = { kind: "final", speaker: "pilot", text: missing, uncertain: [] };

function mount(options: { profile?: object; noStub?: boolean; durationMs?: number;
  source?: PrivateTake["source"]; at?: Partial<Turn> } = {}) {
  const life = new AbortController();
  const at: Turn = {
    run: "west", branch: 0, aircraft: "N734KT", station: "Alder Bend Ground", channelKHz: 121700,
    radio: startCom(), take: {}, receipt: {}, turn: { sequence: 3 }, revision: "G1", ...options.at,
  };
  const latest = { value: at };
  const expiresMs = Date.now() + 60_000;
  const inspect = vi.fn((): unknown => ({ ...fixtureProfile, expiresMs, ...options.profile }));
  const request = vi.fn<DraftStub["request"]>();
  const replay = vi.fn<PrivateTake["replay"]>();
  const discard = vi.fn();
  const stage = vi.fn(() => true);
  const review = reviewTake({
    at, current: () => latest.value, source: options.source ?? "pilot", signal: life.signal,
    durationMs: options.durationMs ?? 20_000, replay, discard,
  }, options.noStub ? undefined : { inspect, request });
  function deliver(value: unknown = result) {
    const [ticket, , callback] = request.mock.calls[0];
    callback(ticket, value);
  }
  return { review, inspect, stage, replay, life, latest, request, discard, deliver };
}

it("requires an isolated test double, keeps playback independent and never takes a request without consent", () => {
  const { review, request, replay } = mount({ noStub: true });
  expect(review.read().phase).toBe("fallback");
  review.request();
  review.replay();
  expect(replay).toHaveBeenCalledOnce();
  review.discard();
  expect(replay.mock.calls[0][0].aborted).toBe(true);
  expect(request).not.toHaveBeenCalled();
  const prepared = mount();
  prepared.review.replay();
  prepared.review.request();
  expect(prepared.request).not.toHaveBeenCalled();
  prepared.replay.mock.calls[0][1]();
  expect(prepared.request).not.toHaveBeenCalled();
});

it("rejects unproved, copied, changed or expired capability and every missing resource claim", () => {
  for (const key of Object.keys(fixtureProfile)) {
    const { review, request } = mount({ profile: { [key]: undefined } });
    review.request();
    expect(request).not.toHaveBeenCalled();
  }
  for (const profile of [
    { approved: false }, { offline: false }, { marker: Symbol("synthetic review") }, { engine: "updated" },
    { expiresMs: Date.now() }, { device: "unknown" }, { locale: "en" }, { runtime: "2" }, { model: "1" },
    { peakMiB: 129 }, { extraBatteryPoints: 3 }, { controlP95Ms: 101 }, { frameP95Ms: 35 },
    { draftP95Ms: 1501 }, { draftP95Ms: NaN }, { remote: true },
  ]) expect(mount({ profile }).review.read().phase).toBe("fallback");
  for (const source of ["overlap", "unknown"] as const) expect(mount({ source }).review.read().phase).toBe("fallback");
  for (const durationMs of [0, -1, 20_001, Infinity, NaN]) expect(mount({ durationMs }).review.read().phase).toBe("closed");
});

it("withholds a draft when approval disappears before request, delivery or confirmation", () => {
  for (const step of [0, 1, 2]) {
    const { inspect, review, deliver, stage } = mount();
    if (step > 0) review.request();
    if (step > 1) deliver();
    inspect.mockImplementation(() => { throw new Error("not available"); });
    if (step === 0) review.request();
    if (step === 1) deliver();
    expect(review.confirm(missing, stage)).toBe(false);
    expect(stage).not.toHaveBeenCalled();
    expect(review.read().phase).toBe("fallback");
    expect(review.read().proposal).toBeUndefined();
  }
});

it("accepts one result at 1,999 ms, freezes the original, edits and stages once after a long human review", () => {
  const { review, request, deliver, stage, discard } = mount();
  review.request();
  review.request();
  review.replay();
  expect(request).toHaveBeenCalledOnce();
  const [, signal, callback] = request.mock.calls[0];
  callback(Symbol(), result);
  expect(review.read().phase).toBe("waiting");
  vi.advanceTimersByTime(1999);
  deliver();
  expect(signal.aborted).toBe(true);
  review.edit(complete);
  vi.advanceTimersByTime(45_000);
  deliver({ ...result, text: "Stale" });
  expect(review.read().proposal).toMatchObject({ text: missing, edited: complete });
  expect(review.confirm(missing, stage)).toBe(false);
  expect(review.confirm(complete, () => false)).toBe(false);
  expect(stage).not.toHaveBeenCalled();
  expect(review.confirm(complete, stage)).toBe(true);
  expect(review.confirm(complete, stage)).toBe(false);
  expect(stage.mock.calls).toEqual([[complete]]);
  expect(discard).toHaveBeenCalledOnce();
  expect(review.read().proposal).toBeUndefined();
  expect(vi.getTimerCount()).toBe(0);
  // Only the fixture's separate explicit textual comparison reaches Ground.
  const ledger = deliverG1();
  expect(compareReadback(ledger, { ...G1, text: missing }).outcome).toBe("repair");
  expect(compareReadback(ledger, { ...G1, text: complete }).outcome).toBe("matched");
  expect(ledger[0].acknowledged).toBe(false);
});

const deliverG1 = () => deliver(issue([], G1), G1, "received");

it("never silently fixes the aircraft in an amended hold", () => {
  const ledger = deliver(issue(deliverG1(), G2), G2, "received");
  const text = "Alpha, hold short of 18, N743KT.";
  const { review, stage, deliver: respond } = mount({ at: { revision: "G2" } });
  review.request();
  respond({ ...result, text });
  expect(review.confirm(text, stage)).toBe(true);
  expect(stage).toHaveBeenCalledWith(text);
  expect(compareReadback(ledger, { ...G2, text }).outcome).toBe("other");
  expect(compareReadback(ledger, { ...G2, text: text.replace("743", "734") }).outcome).toBe("matched");
});

it("times out at exactly 2,000 ms even if a blocked page receives the callback before its timer", () => {
  for (const blocked of [true, false]) {
    const { review, request, deliver, stage } = mount();
    review.request();
    if (blocked) vi.setSystemTime(Date.now() + 2000);
    else vi.advanceTimersByTime(2000);
    deliver();
    expect(request.mock.calls[0][1].aborted).toBe(true);
    expect(review.read()).toMatchObject({ phase: "fallback", note: expect.stringMatching(/timed out/) });
    expect(review.confirm(missing, stage)).toBe(false);
    review.replay();
    expect(review.read().playing).toBe(true);
    review.discard();
    expect(vi.getTimerCount()).toBe(0);
  }
});

it("does not show or truncate spoofed, ambiguous, oversized or malformed results", () => {
  for (const value of [
    { kind: "abstain" }, { speaker: "controller" }, { speaker: "overlap" }, { speaker: undefined },
    { kind: "interim" }, { text: "" }, { text: "   " }, { text: "x".repeat(1001) },
    { text: "\u202e27" }, { uncertain: undefined }, { uncertain: new Array(1_000_000) },
    { uncertain: [{ start: 1, end: 99 }] },
    { uncertain: [{ start: 0, end: 1 }, { start: 0, end: 2 }] },
    { uncertain: [{ start: 3.5, end: 4 }] }, { uncertain: [{ start: 1, end: 1 }] },
    { text: "🛩", uncertain: [{ start: 0, end: 1 }] }, { extra: "untrusted" },
  ]) {
    const { review, deliver } = mount();
    review.request();
    deliver({ ...result, ...value });
    deliver();
    expect(review.read().phase).toBe("fallback");
    expect(review.read().proposal).toBeUndefined();
  }
});

it("preserves uncertain runway sides and validates edits without rewriting or silently clipping them", () => {
  const { review, deliver, stage } = mount();
  const text = "Hold short of Runway 28 left, N246SP.";
  const start = text.indexOf("left");
  const uncertain = [{ start, end: start + 4 }];
  review.request();
  deliver({ ...result, text, uncertain });
  uncertain[0].start = 0;
  for (const bad of ["  ", "\u202e28", "a".repeat(1001)]) {
    review.edit(bad);
    expect(review.confirm(bad, stage)).toBe(false);
  }
  review.edit(text.replace("left", "right"));
  expect(review.read().proposal).toEqual({ text, edited: text.replace("left", "right"), uncertain: [{ start, end: start + 4 }] });
});

it("checks ownership on both receipt and confirmation, including lookalike tickets and a retune back", () => {
  const radio = changeCom(startCom(), { kind: "transfer", com: 1 });
  const returned = changeCom(radio, { kind: "transfer", com: 1 });
  expect(mount({ at: { radio } }).review.read().phase).toBe("closed");
  const changes: Partial<Turn>[] = [
    { run: "retry" }, { branch: 1 }, { aircraft: "N743KT" }, { station: "Tower" },
    { channelKHz: 119850 }, { radio }, { radio: returned },
    { radio: changeCom(startCom(), { kind: "power", powered: false }) },
    { revision: "G2" }, { turn: { sequence: 3 } }, { receipt: {} }, { take: {} },
  ];
  for (const change of changes) for (const beforeDelivery of [false, true]) {
    const { review, deliver, latest, stage, discard } = mount();
    review.request();
    if (!beforeDelivery) deliver();
    latest.value = { ...latest.value, ...change };
    if (beforeDelivery) deliver();
    expect(review.confirm(missing, stage)).toBe(false);
    expect(review.read().phase).toBe("closed");
    expect(discard).toHaveBeenCalledOnce();
    expect(stage).not.toHaveBeenCalled();
  }
});

it("rejects an old confirm click after both a pilot edit and a same-frequency receiver reset", () => {
  const { review, deliver, latest, stage } = mount();
  review.request();
  deliver();
  review.edit(complete);
  const off = changeCom(startCom(), { kind: "power", powered: false });
  latest.value = { ...latest.value, radio: changeCom(off, { kind: "power", powered: true }) };
  expect(review.confirm(missing, stage)).toBe(false);
  expect(review.read().phase).toBe("closed");
  expect(review.confirm(complete, stage)).toBe(false);
  expect(stage).not.toHaveBeenCalled();
  expect(review.read().proposal).toBeUndefined();
});

it("releases pending work, playback and private state on interruption, ignoring late callbacks", () => {
  for (const step of ["pending", "playing", "edited"]) {
    const { review, life, request, replay, discard, deliver } = mount();
    review.request();
    if (step !== "pending") { deliver(); review.edit(complete); }
    if (step === "playing") review.replay();
    life.abort();
    deliver();
    if (step === "playing") {
      expect(replay.mock.calls[0][0].aborted).toBe(true);
      replay.mock.calls[0][1](true);
    }
    expect(request.mock.calls[0][1].aborted).toBe(true);
    expect(discard).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
    expect(review.read()).toEqual({ phase: "closed", note: expect.any(String), playing: false });
  }
});

it("never revives an expired review under a replacement approval, even with the same version", () => {
  for (const replace of [false, true]) {
    const { review, inspect, stage, deliver } = mount();
    review.request();
    deliver();
    vi.advanceTimersByTime(60_000);
    if (replace) inspect.mockReturnValue({ ...fixtureProfile, expiresMs: Date.now() + 60_000 });
    expect(review.confirm(missing, stage)).toBe(false);
    expect(stage).not.toHaveBeenCalled();
    expect(review.read().phase).toBe("fallback");
  }
});

it("closes on a different selected COM even when tuned to the same channel", () => {
  const standby = changeCom(startCom(), { kind: "standby", com: 2, value: "121.700" });
  const tuned = changeCom(standby, { kind: "transfer", com: 2 });
  const { review, deliver, latest, stage } = mount({ at: { radio: tuned } });
  review.request();
  deliver();
  latest.value = { ...latest.value, radio: changeCom(tuned, { kind: "mic", com: 2 }) };
  expect(review.confirm(missing, stage)).toBe(false);
  expect(review.read().phase).toBe("closed");
});

it("handles an immediate result, abort callback, throwing source and reentrant staging without a second take", () => {
  const { review, request, discard, stage } = mount();
  request.mockImplementation((id, signal, reply) => {
    signal.addEventListener("abort", () => reply(id, { ...result, text: complete }));
    reply(id, result);
    throw new Error("already delivered");
  });
  review.request();
  expect(review.read().proposal?.text).toBe(missing);
  expect(review.confirm(missing, () => {
    expect(review.confirm(missing, stage)).toBe(false);
    return true;
  })).toBe(true);
  expect(stage).not.toHaveBeenCalled();
  expect(discard).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});

it("interruption during profile review cannot arm a disposed request", () => {
  const { review, inspect, request, life } = mount();
  const claim = inspect.mock.results[0].value;
  inspect.mockImplementationOnce(() => {
    life.abort();
    return claim;
  });
  review.request();
  expect(review.read().phase).toBe("closed");
  expect(request).not.toHaveBeenCalled();
});
