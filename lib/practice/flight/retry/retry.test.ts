import { expect, it } from "vitest";
import { checkAction, G1 } from "../clearances";
import { changeGround } from "../ground";
import { observeParked, startParked, type ParkedCommand } from "../parkedLesson";
import { observeRamp, reference, startRamp, type RampCommand } from "../rampPhase";
import { createSession, exit, frame, parked, pause, reset, resume, step, stepMs, submit, type Session } from "../session";
import { createRetries, retryTraces, westDecision } from ".";

const request = "Alder Bend Ground, Skyhawk 734KT at West ramp, request taxi with Alfa.";
const readback = "Runway 27 via Alpha, cross 18 at Alpha, Bravo, hold short of runway 27, N734KT.";
const repeat = "Ground, N734KT, say again.";
const transfer = { kind: "com", action: { kind: "transfer", com: 1 } } as const;
const listen = [
  { kind: "com", action: { kind: "transfer", com: 2 } },
  { kind: "com", action: { kind: "monitor", com: 2, on: true } },
] as const;
type Desk = ReturnType<typeof startParked>;

function run<W, C, D>(s: Session<W, C, D>, ticks: number, ...commands: NoInfer<C>[]) {
  let active = resume(s, 0);
  for (const command of commands) active = submit(active, active.ticket, command).session!;
  for (let i = 0; i < ticks && active.status === "running"; i++) active = frame(active, active.anchor / 1000 + stepMs);
  return active;
}

function say(s: Desk, text: string): ParkedCommand {
  return { kind: "call", text, turn: s.world!.ground.turn };
}

function desk() {
  const entry = startParked("radio");
  const retries = createRetries(entry, observeParked, westDecision);
  const supplied = run(entry, 184, ...listen, { kind: "note", after: 0, text: "Initial plan" });
  const heard = run(supplied, 420, say(supplied, request));
  const sent = run(heard, 1, say(heard, readback));
  let point = sent;
  while (point.world!.ground.pending.pilot && point.tick < 800) point = run(point, 1);
  expect(point.pending.map(p => p.tick)).toEqual([point.tick + 20, point.tick + 100]);
  retries.capture(point);
  return { retries, point, entry };
}

function read(s: Desk) {
  return { seat: observeParked(s.world!), tick: s.tick, history: s.history, truncated: s.truncated, attemptNumber: s.branch + 1 };
}

it("repeats just the modeled amendment, including an overlap, then compares two different decisions", () => {
  const { retries, point } = desk();
  const heard = pause(run(point, 223));
  const caption = "Skyhawk 734KT, amended taxi instructions, taxi via Alpha, … Runway 18.";
  expect(read(heard).seat.captions.at(-1)?.text).toBe(caption);
  const offer = retries.offer(heard)!;
  expect(offer).toMatchObject({ point: { tick: point.tick, attemptNumber: 1 }, remaining: 3, unavailable: null });
  expect(offer.point.context).toContain("121.700");
  expect(JSON.stringify(offer)).not.toMatch(/amend|hold short|G[12]|743KT/i);
  const { session, previous } = retries.retry(heard, offer)!;
  expect(previous.seat).toEqual(read(heard).seat);
  expect(previous.history).not.toBe(heard.history);
  expect(previous.seat.notes).not.toBe(heard.world!.notes);
  expect(previous.from).toBeNull();
  expect(Object.isFrozen(previous.seat.notes)).toBe(true);
  expect(session).toMatchObject({ tick: point.tick, branch: 1, status: "paused", reason: "retry", parent: { tick: point.tick, branch: 0 } });
  expect(session.pending).toEqual(point.pending);
  expect(session.world).toEqual(point.world);
  expect(session.world!.air.origin).not.toBe(point.world!.air.origin);
  expect(session.world!.ground.turn).not.toBe(point.world!.ground.turn);
  expect(retries.retry(heard, offer)).toBeNull();
  expect(submit(resume(session, 0), point.ticket, transfer).error).toBe("stale");
  const stale = run(session, 1, say(point, repeat));
  expect(stale.world!.ground.pending.pilot).toBeNull();
  const unchanged = pause(run(stale, 222));
  expect(unchanged.world).toEqual(heard.world);
  expect(unchanged.history.filter(e => e.data?.revision === "G2")).toEqual([
    expect.objectContaining({ branch: 1, tick: point.tick + 100, kind: "issue" }),
  ]);
  expect(unchanged.history.map(e => ({ ...e, branch: 0 }))).toEqual(heard.history);

  const second = retries.retry(unchanged, retries.offer(unchanged)!)!;
  expect(second.session.parent).toEqual({ branch: 0, tick: point.tick });
  const away = pause(run(second.session, 223, transfer));
  expect(away.world!.ground.ledger.at(-1)?.delivery).toBe("missed");
  expect(checkAction(away.world!.ground.ledger, G1, G1.actions[0])).not.toBe("available");
  expect(JSON.stringify(read(away).seat)).not.toMatch(/amended|hold short of runway 18/i);
  expect(previous.seat.captions.at(-1)?.text).toBe(caption);
  const on = run(away, 1, transfer);
  const repaired = pause(run(on, 260, say(on, repeat)));
  expect(read(repaired).seat.captions.at(-1)?.text).toContain("hold short of Runway 18");
  const traces = retryTraces(read(repaired), retries.previous());
  expect(traces.map(t => t?.title)).toEqual(["Attempt 3", "Attempt 2", "Attempt 1"]);
  expect(traces[0]?.assistance).toContain("Decision retry");
  expect(traces[2]?.assistance).toContain("Started at lesson entry");
  expect(traces[1]?.focus).toBe(heard.tick);
  expect(traces[0]?.cues.some(c => c.text === repeat)).toBe(true);
  expect(traces[1]?.cues.some(c => c.text === repeat)).toBe(false);
  expect(retries.previous().map(t => t.assistance)).toEqual([previous.assistance, second.previous.assistance]);
});

it("retains the full comparison at the cap, rejects an old offer and drops all private state on disposal", () => {
  const { retries, point, entry } = desk();
  let stopped = pause(run(point, 2));
  for (let n = 3; n; --n) {
    const offer = retries.offer(stopped)!;
    expect(offer.remaining).toBe(n);
    expect(retries.retry(stopped, { ...offer })).toBeNull();
    const result = retries.retry(stopped, offer)!;
    expect(retries.retry(result.session, offer)).toBeNull();
    stopped = pause(run(result.session, 2));
  }
  const limit = retries.offer(stopped)!;
  expect(limit.unavailable).toMatch(/three/);
  expect(retries.retry(stopped, limit)).toBeNull();
  expect(retries.previous()).toHaveLength(3);
  expect(retries.offer(reset(stopped))).toBeNull();
  expect(retries.offer(exit(stopped))).toBeNull();
  retries.dispose();
  retries.capture(point);
  expect(retries.previous()).toEqual([]);
  expect(retries.retry(stopped, limit)).toBeNull();
  expect(retries.offer(pause(run(entry, 1)))).toBeNull();
});

it("refuses incomplete evidence, malformed schedules and uncloneable data even with valid labels", () => {
  const { retries, entry, point } = desk();
  const stopped = pause(run(point, 223));
  retries.capture(stopped);
  const offered = retries.offer(stopped)!;
  expect(retries.offer({ ...stopped, model: { ...stopped.model!, contentRevision: 2 } })).toBeNull();
  const fresh = desk();
  expect(retries.offer(pause(run(fresh.point, 223)))).toBeNull(); // Same labels and run ID, separate visit.
  for (const bad of [
    { ...stopped, truncated: 1 }, { ...stopped, history: stopped.history.slice(1) },
    { ...stopped, history: stopped.history.slice(0, -1) },
    { ...stopped, history: [] }, { ...stopped, randomState: -1 },
  ]) {
    const invalid = retries.offer(bad)!;
    expect(invalid.unavailable).toMatch(/Incomplete/);
    expect(retries.retry(bad, invalid)).toBeNull();
  }
  expect(retries.retry(stopped, offered)).toBeNull();
  for (const bad of [
    { ...point, truncated: 1 }, { ...point, randomState: 3.4 },
    { ...point, pending: [...point.pending, point.pending[0]] },
    { ...point, pending: [{ ...point.pending[0], tick: point.tick }] },
    { ...point, world: { ...point.world!, device: new AbortController().signal } },
    { ...point, world: { ...point.world!, callback: () => {} } },
  ]) {
    const refused = createRetries(entry, observeParked, () => ({ label: "West", context: "Parked" }));
    refused.capture(bad);
    expect(refused.offer(stopped)).toBeNull();
  }
  const queued = createRetries(entry, observeParked, westDecision);
  queued.capture(submit(point, point.ticket, transfer).session!);
  expect(queued.offer(stopped)).toBeNull();
  expect(retries.offer(point)).toBeNull();
  retries.dispose();
  expect(retries.retry(stopped, offered)).toBeNull();
});

it("invalidates a saved device closure immediately upon resume, reset or exit", () => {
  const { point, retries } = desk();
  const stopped = pause(run(point, 4));
  const choice = retries.offer(stopped)!;
  const late = () => retries.retry(stopped, choice);
  retries.capture(resume(stopped, 0));
  expect(late()).toBeNull();
  expect(retries.offer(reset(stopped))).toBeNull();
  expect(retries.offer(exit(stopped))).toBeNull();
  const updated = retries.offer(stopped)!;
  retries.dispose();
  expect(retries.retry(stopped, updated)).toBeNull();
  expect(retries.previous()).toHaveLength(0);
});

it("rebinds an in-flight reply to the new receiver and declines the old transmission object", () => {
  const entry = startParked("radio");
  const heard = run(entry, 184, ...listen);
  const call = run(heard, 1, say(heard, request));
  let pending = call;
  while (!pending.world!.ground.pending.ground && pending.tick < 450) pending = run(pending, 1);
  const old = pending.world!.ground.pending.ground!;
  expect(old.revision).toBe("G1");
  const retries = createRetries(entry, observeParked, () => ({ label: "Awaiting Ground", context: "West ramp" }));
  retries.capture(pending);
  const initial = pause(run(pending, 200));
  const restored = retries.retry(initial, retries.offer(initial)!)!.session;
  const w = restored.world!;
  const fresh = w.ground.pending.ground;
  expect(fresh).not.toBe(old);
  expect(w.air.pending.some(slot => slot.transmission === fresh)).toBe(true);
  expect(changeGround(w.ground, { kind: "delivery", transmission: old, receipt: { status: "received" } }, restored.tick + 1))
    .toBe(w.ground);
  expect(run(restored, 200).world).toEqual(initial.world);
});

it("restores the 599 checkpoint and random variation without importing the suspended attempt", () => {
  const fixture = createSession<{ distanceM: number; withdrawal: number | null }, "stale", "replace">("crossing", {
    ...parked, tick: 598, world: { distanceM: .2, withdrawal: null },
    schedule: [{ tick: 600, phase: "withdraw", id: "amend", event: "replace" }],
    change(world, action, tick, draw) {
      if (action.source === "model") return { world: { ...world, withdrawal: draw() }, evidence: [
        { source: "controller", kind: "withdraw", entity: "G1" },
      ] };
      const distanceM = world.distanceM - .1;
      draw();
      return { world: { ...world, distanceM }, suspend: tick === 600 };
    },
  });
  const retries = createRetries(fixture, s => s.distanceM, () => ({ label: "Alpha", context: "2 m/s" }));
  const mark = step(fixture);
  retries.capture(mark);
  const first = step(mark);
  const second = retries.retry(first, retries.offer(first)!)!.session;
  expect(second.randomState).toBe(mark.randomState);
  expect(second.randomState).not.toBe(fixture.randomState);
  expect(submit(resume(second, 0), first.ticket, "stale").error).toBe("stale");
  const repeated = step(second);
  expect(repeated.world).toEqual(first.world);
  expect(repeated.world!.distanceM).toBe(0);
  expect(repeated.history.filter(e => e.kind === "withdraw")).toEqual([
    expect.objectContaining({ tick: 600, branch: 1, ordinal: 1 }),
  ]);
});

it("forks a moving Trainer A before the measured amendment with its systems, checklist and contacts intact", () => {
  const initial = startRamp("moving", { kind: "cold", trial: "holdBefore18" });
  const retries = createRetries(initial, observeRamp, s => s.pending.some(e => e.event === "G2")
    ? { label: "Alpha", context: "Taxiing east" } : null);
  let ramp = run(initial, 1, { kind: "checklist", action: { kind: "reveal" } }, { kind: "checklist", action: { kind: "begin" } });
  ramp = run(ramp, 1, { kind: "readyStudy" });
  function call(text: string) {
    ramp = run(ramp, 1, { kind: "call", text, turn: observeRamp(ramp.world!).ground.turn });
    for (let i = 0; i < 600; ++i) {
      const { pilot, ground } = ramp.world!.station.ground.pending;
      if (!pilot && !ground) return;
      ramp = run(ramp, 1);
    }
    throw new Error("Unresolved radio call");
  }
  ramp = run(ramp, 424, ...listen);
  call(request);
  call(readback);
  const turn = observeRamp(ramp.world!).ground.turn;
  ramp = run(ramp, 1, { kind: "sketch", turn, attempt: reference("G1") });
  const control = (actions: Extract<RampCommand, { kind: "control" }>["frame"]["actions"]): RampCommand =>
    ({ kind: "control", frame: { source: "keyboard", actions } });
  ramp = run(ramp, 200, control([{ kind: "set", control: "parkingBrake", value: false }]),
    control([{ kind: "set", control: "throttle", value: .3 }]));
  ramp = run(ramp, 1998, control([{ kind: "set", control: "throttle", value: .1 }]));
  ramp = run(ramp, 1, control([{ kind: "hold", control: "transmit", value: 1 }]));
  for (let i = 0; i < 4 && !ramp.pending.some(e => e.event === "G2"); ++i) ramp = run(ramp, 1);
  const w = ramp.world!;
  expect(w.airplane.manual.ptt).toBe(true);
  expect(w.track.aircraft.eastM).toBeCloseTo(-180, 0);
  expect(w.checklist).not.toBeNull();
  expect(w.track.aircraft.speedMps).toBeCloseTo(4);
  retries.capture(ramp);
  const coasted = pause(run(ramp, 125));
  const restored = retries.retry(coasted, retries.offer(coasted)!)!.session;
  expect(restored.world).toEqual(pause(ramp).world);
  expect(restored.world!.airplane.manual.ptt).toBe(false);
  expect(restored.world!.station.air.origin).not.toBe(w.station.air.origin);
  expect(restored.world!.station.ground.ledger).toEqual(w.station.ground.ledger);
  const stop = pause(run(restored, 50, control([{ kind: "set", control: "throttle", value: 0 }]),
    control([{ kind: "hold", control: "brake", value: 1 }])));
  expect(stop.world!.track.aircraft.eastM - w.track.aircraft.eastM).toBeCloseTo(5);
  expect(stop.world!.track.aircraft.speedMps).toBe(0);
  expect(coasted.world!.track.aircraft.eastM - w.track.aircraft.eastM).toBeCloseTo(25);
  expect(stop.history.filter(e => e.data?.revision === "G2")).toHaveLength(1);
  expect(stop.world!.station.ground.ledger[0].retiredBy).toBe("G2");
}, 30_000);
