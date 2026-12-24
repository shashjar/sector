import { describe, expect, it } from "vitest";
import {
  checkpoint, createSession, exit, fork, frame, historyLimit, parked, parkedSession, pause,
  queueLimit, reset, resume, step, submit, type Due, type Model, type Session,
} from ".";

// Hand values in docs/product/flight/contracts.md. These probes stand in for
// separate authority, reception and motion consumers. No production dialogue.
type World = Readonly<{
  authority: "G1" | "G2";
  received: "G1";
  blocked: boolean;
  distanceM: number;
  speedMps: number;
}>;
type Signal = "reissue-old" | "amend" | "blocked";
const boundary: Model<World, "retune", Signal> = {
  ...parked, tick: 598,
  world: { authority: "G1", received: "G1", blocked: false, distanceM: 0.20, speedMps: 2 },
  schedule: [
    { tick: 600, id: "g1", phase: "normal", event: "reissue-old" },
    { tick: 600, id: "signal", phase: "receive", event: "blocked" },
    { tick: 600, id: "g2", phase: "withdraw", event: "amend" },
  ],
  change(world, action) {
    if (action.source === "pilot") return { world, invalidateReception: true };
    if (action.source === "model") {
      switch (action.event) {
        case "amend":
          return {
            world: { ...world, authority: "G2" },
            evidence: [{ source: "controller", entity: "own", kind: "replace" }],
          };
        case "blocked":
          return {
            world: { ...world, blocked: true },
            evidence: [{ source: "radio", entity: "own", kind: "blocked" }],
          };
        case "reissue-old":
          // A grant applied too soon would leave a spurious journal entry.
          return world.authority === "G2" ? { world } : {
            world, evidence: [{ source: "controller", entity: "own", kind: "reissue" }],
          };
      }
    }
    const distanceM = world.distanceM - world.speedMps / 20;
    return {
      world: { ...world, distanceM },
      evidence: [{ source: "aircraft", entity: "own", kind: "position", data: { distanceM } }],
      suspend: distanceM <= 0 && world.authority === "G2",
    };
  },
};

function queued<W, C, D>(s: Session<W, C, D>, command: NoInfer<C>): Session<W, C, D> {
  const result = submit(s, s.ticket, command);
  if (!result.session) throw new Error(result.error);
  return result.session;
}

describe("rehearsal clock", () => {
  it("starts the parked flight at rest and releases exactly one step on request", () => {
    const s = parkedSession("R");
    expect(s).toMatchObject({
      tick: 0, status: "paused", history: [], pending: [], randomState: 7,
      world: {
        callsign: "N734KT", otherCallsign: "N743KT", station: "Alder Bend Ground", channelKHz: 121700,
        position: "West ramp", speedMps: 0, parkingBrake: true, transmitter: 1,
      },
    });
    expect(frame(s, 1e6)).toBe(s);
    const one = step(s);
    expect(one).toMatchObject({ tick: 1, status: "paused", reason: "step", world: s.world, randomState: 7 });
    const live = resume(one, 1e6);
    expect(frame(live, 1e6 + 49)).toBe(live);
    expect(step(live)).toBe(live);
    expect(frame(live, 1e6 + 50).tick).toBe(2);
  });

  it("retires a crossing before reception and motion, even in a frame spanning both steps", () => {
    const start = resume(createSession("M", boundary), 0);
    const regular = frame(frame(start, 50), 100);
    for (const times of [[100], [10, 15, 51, 97, 100], [250]]) {
      expect(times.reduce(frame, start)).toEqual(regular);
    }
    expect(regular).toMatchObject({
      tick: 600, status: "paused", reason: "conflict", pending: [],
      world: { authority: "G2", received: "G1", blocked: true, distanceM: 0, speedMps: 2 },
    });
    expect(regular.history.map(e => [e.tick, e.ordinal, e.kind])).toEqual([
      [599, 1, "position"], [600, 1, "replace"], [600, 2, "blocked"], [600, 3, "position"], [600, 4, "suspended"],
    ]);
    expect(resume(regular, 101)).toBe(regular);
    expect(step(regular)).toBe(regular);
    expect(pause(regular, "blur")).toBe(regular);
    expect(checkpoint(regular)).toBeNull();
  });

  it("does not let an amendment at 601 rewrite movement at 600", () => {
    const later = boundary.schedule!.map(item => ({ ...item, tick: 601 }));
    const start = resume(createSession("M", { ...boundary, schedule: later }), 0);
    const atLine = frame(start, 100);
    expect(atLine.world).toMatchObject({ authority: "G1", distanceM: 0 });
    const amended = frame(atLine, 150);
    expect(amended.world).toMatchObject({ authority: "G2", distanceM: -0.1 });
    expect(amended.history.slice(0, 2)).toEqual(atLine.history);
  });

  it("drops old reception work when retuning before or during delivery, retaining the withdrawal", () => {
    const start = resume(createSession("M", boundary), 0);
    for (const session of [start, frame(start, 50)]) {
      const tuning = queued(session, "retune");
      const amended = frame(tuning, 100);
      expect(amended.world).toMatchObject({ authority: "G2", blocked: false, received: "G1" });
      expect(submit(amended, tuning.ticket, "retune")).toEqual({ error: "stale" });
    }
  });

  it("restores C paused with one G2 pending, preserves A and rejects a late A reply", () => {
    const before = frame(resume(createSession("M", boundary), 0), 50);
    const mark = checkpoint(before)!;
    expect(mark).toMatchObject({ tick: 599, branch: 0 });
    const original = frame(before, 100);
    const retry = fork(original, mark)!;
    expect(retry).toMatchObject({
      status: "paused", tick: 599, parent: { branch: 0, tick: 599 }, branch: 1,
      world: { authority: "G1", distanceM: 0.1 }, history: before.history,
    });
    expect(retry.pending).not.toBe(before.pending);
    const running = resume(retry, 10_000);
    expect(submit(running, before.ticket, "retune")).toEqual({ error: "stale" });
    const again = frame(running, 10_050);
    expect(again.world).toEqual(original.world);
    expect(again.history.map(e => [e.run, e.branch, e.kind])).toEqual([
      ["M", 0, "position"], ["M", 1, "replace"], ["M", 1, "blocked"], ["M", 1, "position"], ["M", 1, "suspended"],
    ]);
    expect(original.history.every(e => e.branch === 0)).toBe(true);
    expect(fork(original, { ...mark, tick: 598 })).toBeNull();
    expect(fork(original, structuredClone(mark))).toBeNull();
    expect(fork(running, mark)).toBeNull();
  });

  it.each([NaN, Infinity, -1, 69, 321, 3_600_000])("pauses on invalid or stalled time %s", now => {
    const s = resume(createSession("M", boundary), 70);
    const stalled = frame(s, now);
    expect(stalled).toMatchObject({ status: "paused", tick: 598, reason: "lag" });
    expect(frame(stalled, 1e7)).toBe(stalled);
    expect(resume(stalled, NaN)).toBe(stalled);
    expect(frame(resume(stalled, 1e7), 1e7 + 50).tick).toBe(599);
  });
});

type Controls = Readonly<{ held: boolean; latched: boolean; pending: boolean; sample?: number }>;
type Input = "hold" | "latch" | "call" | "draw";
const controls: Model<Controls, Input, "reply"> = {
  ...parked,
  world: { held: false, latched: false, pending: false },
  release: world => ({ ...world, held: false }),
  change(world, action, tick, draw) {
    if (action.source === "step") return { world };
    if (action.source === "model") return {
      world: { ...world, pending: false },
      evidence: [{ source: "radio", kind: "reply", entity: "own" }],
    };
    const evidence = [{ source: "pilot", kind: action.command, entity: "own" }] as const;
    switch (action.command) {
      case "hold": return { world: { ...world, held: true }, evidence };
      case "latch": return { world: { ...world, latched: !world.latched }, evidence };
      case "draw": return { world: { ...world, sample: draw() }, evidence };
      case "call": return {
        world: { ...world, pending: true }, evidence,
        schedule: [{ tick: tick + 2, phase: "receive", id: "response", event: "reply" }],
      };
    }
  },
};

describe("commands, lifecycle and evidence", () => {
  it.each(["typing", "hidden", "blur", "manual"] as const)("freezes for %s without stale inputs", reason => {
    const start = resume(createSession("R", controls), 0);
    const inputs = queued(queued(queued(start, "hold"), "call"), "latch");
    const live = frame(inputs, 50);
    expect(live.history.map(e => e.kind)).toEqual(["hold", "call", "latch"]);
    expect(live.world?.held).toBe(true);
    const paused = pause(queued(live, "hold"), reason);
    expect(paused.world).toEqual({ held: false, latched: true, pending: true });
    expect(submit(paused, paused.ticket, "draw")).toEqual({ error: "inactive" });
    expect(frame(paused, 60_000)).toBe(paused);
    const active = resume(paused, 60_000);
    expect(submit(active, live.ticket, "draw")).toEqual({ error: "stale" });
    expect(frame(active, 60_050).world?.pending).toBe(true);
    const replied = frame(active, 60_100);
    expect(replied.world).toEqual({ held: false, latched: true, pending: false });
    expect(replied.history.at(-1)).toMatchObject({ tick: 3, kind: "reply" });
  });

  it("keeps two tabs independent and cannot reuse tickets or checkpoints after reset or exit", () => {
    const first = resume(createSession("R", controls), 0);
    const second = resume(createSession("R", controls), 0);
    const sent = queued(first, "call");
    expect(submit(sent, first.ticket, "call")).toEqual({ error: "stale" });
    expect(submit(second, first.ticket, "call")).toEqual({ error: "stale" });
    expect(checkpoint(sent)).toBeNull();
    const live = frame(sent, 50);
    const mark = checkpoint(live)!;
    expect(fork(pause(second), mark)).toBeNull();
    const fresh = reset(live);
    expect(fresh).toMatchObject({ tick: 0, history: [], pending: [], world: controls.world });
    expect(reset(fresh).run).not.toBe(fresh.run);
    expect(fork(fresh, mark)).toBeNull();
    expect(submit(resume(fresh, 50), live.ticket, "hold")).toEqual({ error: "stale" });
    const closed = exit(live);
    expect(closed).toMatchObject({ status: "exited", world: null, model: null, commands: [], pending: [], history: [] });
    expect(frame(closed, 1000)).toBe(closed);
    expect(resume(closed, 0)).toBe(closed);
    expect(fork(closed, mark)).toBeNull();
    expect(reset(closed)).toBe(closed);
  });

  it("draws seeded variations only on demand, retaining the next draw across branches", () => {
    const live = resume(createSession("R", controls), 0);
    const draw = queued(live, "draw");
    const first = frame(draw, 100);
    const fractional = Array.from({ length: 6 }, (_, i) => (i + 1) * 1000 / 60);
    expect(fractional.reduce(frame, draw)).toEqual(first);
    expect(first.world?.sample).toBe(1025555898 / 2 ** 32);
    const otherSeed = resume(createSession("R", { ...controls, seed: 8 }), 0);
    expect(frame(queued(otherSeed, "draw"), 100).randomState).not.toBe(first.randomState);
    const mark = checkpoint(first)!;
    const original = frame(queued(first, "draw"), 150);
    const retry = resume(fork(pause(original), mark)!, 0);
    expect(frame(queued(retry, "draw"), 50).world).toEqual(original.world);
    expect(original.world?.sample).toBe(3923423697 / 2 ** 32);
  });

  it("keeps an input that mimics a model event in the pilot channel", () => {
    const model: Model<number, { source: string; event: string }, string> = {
      ...parked, world: 0,
      change: (world, action) => ({
        world: action.source === "model" && action.event === "grant" ? 1 : world,
      }),
    };
    const live = resume(createSession("R", model), 0);
    const spoof = queued(live, { source: "model", event: "grant" });
    expect(frame(spoof, 50).world).toBe(0);
  });

  it("can still operate controls with a full schedule and forks with held actions neutral", () => {
    const schedule: Due<"reply">[] = Array.from({ length: queueLimit }, (_, i) =>
      ({ tick: i + 2, id: "reply", phase: "receive", event: "reply" }));
    const initial = createSession("R", { ...controls, schedule });
    const active = frame(queued(queued(resume(initial, 0), "hold"), "latch"), 50);
    expect(active.world).toMatchObject({ held: true, latched: true });
    const mark = checkpoint(active)!;
    expect(fork(initial, mark)).toBeNull();
    const retry = fork(pause(active), mark)!;
    expect(retry.world).toMatchObject({ held: false, latched: true });
    expect(retry.pending).toHaveLength(queueLimit);
  });

  it("agrees on a minute of seeded events at 15, 60 and 144 frames per second", () => {
    const model: Model<number> = {
      ...parked, world: 0,
      change: (world, action, tick, draw) => tick % 100 === 0 && action.source === "step" ? {
        world: draw(), evidence: [{ source: "aircraft", entity: "own", kind: "sample" }],
      } : { world },
    };
    const start = resume(createSession("R", model), 0);
    function run(hz: number) {
      let s = start;
      for (let f = 1; f <= hz * 60; f++) s = frame(s, f * 1000 / hz);
      return s;
    }
    const slow = run(15);
    expect(slow.tick).toBe(1200);
    expect(slow.history).toHaveLength(12);
    expect(run(60)).toEqual(slow);
    expect(run(144)).toEqual(slow);
  });

  it("refuses a full queue, then exposes exactly which events were truncated", () => {
    let s = resume(createSession("R", controls), 0);
    const frames = Math.ceil(historyLimit / queueLimit) + 1;
    for (let tick = 1; tick <= frames; tick++) {
      for (let i = 0; i < queueLimit; i++) s = queued(s, "latch");
      expect(submit(s, s.ticket, "call")).toEqual({ error: "full" });
      s = frame(s, tick * 50);
    }
    expect(s.history).toHaveLength(historyLimit);
    expect(s.truncated).toBe(frames * queueLimit - historyLimit);
    expect(s.history[0]).toMatchObject({ tick: 2, ordinal: 1 });
    expect(checkpoint(s)).toBeNull();
  });

  it("refuses invalid fixtures, duplicate events and past-due work without partial updates", () => {
    const item: Due<"reply"> = { tick: 1, id: "reply", event: "reply", phase: "receive" };
    for (const bad of [{ seed: -1 }, { seed: 2 ** 32 }, { revision: NaN }, { tick: 1.1 },
      { tick: 1, schedule: [item] }, { schedule: [item, item] }]) {
      expect(() => createSession("R", { ...controls, ...bad })).toThrow("Invalid rehearsal fixture");
    }
    const live = resume(createSession("R", controls), 0);
    const duplicate = frame(queued(queued(live, "call"), "call"), 50);
    expect(duplicate).toMatchObject({ status: "paused", reason: "invalid", history: [], tick: 0, pending: [] });
    const overflow = Array.from({ length: queueLimit + 1 }, (_, i) => ({ ...item, tick: i + 2 }));
    for (const [schedule, reason] of [[[item], "invalid"], [overflow, "full"]] as const) {
      const model: typeof controls = { ...controls, change: world => ({ world, schedule }) };
      expect(step(createSession("R", model))).toMatchObject({ status: "paused", reason, tick: 0, pending: [] });
    }
  });
});
