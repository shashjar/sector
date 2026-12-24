import { afterEach, expect, it, vi } from "vitest";
import { createSession, type Model } from "@/lib/practice/flight/session";
import { begin } from "./attempt";
import type { Attempt } from "./types";
import { initial, type Pace } from "./pace";

type Seat = Readonly<{ brake: boolean; effort: number; channel: number; pending: number; heard: number }>;
type Command = "press" | "lift" | "call" | "tune" | "stop";
const model: Model<Seat, Command> = {
  scenario: "desk", revision: 1, content: "clock", contentRevision: 1, seed: 1,
  world: { brake: false, effort: 0, channel: 1, pending: 0, heard: 0 },
  change(world, action) {
    if (action.source === "step") return { world: {
      ...world, effort: world.effort + Number(world.brake), pending: Math.max(world.pending - 1, 0),
      heard: world.heard + Number(world.pending === 1),
    } };
    if (action.source !== "pilot") return { world };
    switch (action.command) {
      case "press": return { world: { ...world, brake: true } };
      case "lift": return { world: { ...world, brake: false } };
      case "call": return { world: { ...world, pending: 16 } };
      case "tune": return { world: { ...world, channel: 2 } };
      case "stop": return { world, suspend: true };
    }
  },
  release: world => ({ ...world, brake: false }),
};

function setup(pace: Pace) {
  const scheduled = new Map<number, () => void>();
  const win = new EventTarget();
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", Object.assign(new EventTarget(), { hidden: false }));
  let id = 0;
  let clock = 100.60049;
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  vi.stubGlobal("requestAnimationFrame", (fn: () => void) => {
    scheduled.set(++id, fn);
    return id;
  });
  vi.stubGlobal("cancelAnimationFrame", (key: number) => scheduled.delete(key));
  let current: Attempt<Seat, Command, Seat>;
  const measure = vi.fn(() => null);
  const dispose = begin({
    title: "Only here", briefing: "", slots: {},
    start: run => createSession(run, model), observe: world => world, compare: world => ({ ...world }),
    timing: { ...initial, pace, hold: 60 }, retryFromEntry: true, measure,
    practicePoint: w => w.pending ? "the call" : null,
    learning: {
      mode: "independent", scan: w => ({
        panel: String(w.effort), routing: String(w.channel), heard: null, phase: "Ground",
        task: null, handling: false, radio: !!w.pending, yoke: "pilot", aids: [],
      }),
    },
  }, next => { current = next; });
  return {
    get room() { return current; }, get seat() { return current.controls.seat; },
    get controls() { return current.controls; }, get time() { return current.timing!; },
    scheduled, dispose, win, measure,
    pulse(ms = 50) {
      clock += ms;
      const callbacks = [...scheduled.values()];
      scheduled.clear();
      callbacks.forEach(fn => fn());
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("one model and identical controls produce identical elapsed ticks and effort across three clocks", () => {
  const results = [];
  for (const pace of ["live", "half", "steps"] as const) {
    const x = setup(pace);
    x.controls.resume();
    const ticks = (n: number) => {
      for (let i = 0; i < n; i++) x.pulse(pace === "half" ? 100 : 50);
    };
    x.controls.input!.enqueue("tune");
    ticks(1);
    if (pace === "steps") {
      x.controls.steps!.hold("press", "lift");
      for (let i = 0; i < 5; i++) x.pulse(3000);
      expect(x.measure).not.toHaveBeenCalled();
      expect(x.scheduled.size).toBe(0);
    } else {
      x.controls.input!.enqueue("press");
      ticks(60);
      x.controls.input!.enqueue("lift");
      ticks(1);
    }
    results.push([x.controls.tick, x.seat]);
    x.dispose();
  }
  const expected = [62, { brake: false, effort: 60, channel: 2, pending: 0, heard: 0 }];
  expect(results).toEqual([expected, expected, expected]);
});

it("releases before another action, cancels remaining steps and rejects dormant callbacks", () => {
  const x = setup("steps");
  x.controls.resume();
  const input = x.controls.input!;
  x.controls.steps!.hold("press", "lift");
  x.pulse();
  expect(x.seat).toMatchObject({ brake: true, effort: 20 });
  input.enqueue("tune");
  x.pulse();
  expect(x.seat).toMatchObject({ brake: false, effort: 20, channel: 2 });
  x.controls.steps!.hold("press", "lift");
  x.pulse();
  x.time.stop();
  x.pulse();
  expect(x.seat).toMatchObject({ brake: false, effort: 40 });
  expect(x.scheduled.size).toBe(0);
  x.time.advance();
  const late = [...x.scheduled.values()][0];
  x.win.dispatchEvent(new Event("blur"));
  expect(input.signal.aborted).toBe(true);
  expect(x.scheduled.size).toBe(0);
  x.controls.resume();
  late();
  expect(x.controls.tick).toBe(42);
  expect(input.enqueue("call")).toBe(false);
  x.controls.input!.enqueue("stop");
  x.pulse();
  expect(x.room.reason).toBe("conflict");
  expect(x.scheduled.size).toBe(0);
  x.dispose();
});

it("a change of pace cannot clear an in-flight call or accelerate the next frame", () => {
  const x = setup("steps");
  x.controls.resume();
  x.controls.send("call");
  x.pulse();
  const retired = x.controls;
  x.time.configure({ ...initial, pace: "half" });
  expect(x.controls.running).toBe(false);
  x.pulse(6000);
  expect(x.seat.pending).toBe(15);
  expect(retired.steps!.hold("press", "lift")).toBe(false);
  x.controls.resume();
  x.pulse(100);
  expect(x.seat.pending).toBe(14);
  x.pulse(300);
  expect(x.room.reason).toBe("lag");
  expect(x.seat.pending).toBe(14);
  x.time.configure({ ...initial, pace: "steps", advance: 14 });
  x.controls.resume();
  x.time.advance();
  x.pulse();
  expect(x.seat).toMatchObject({ pending: 0, heard: 1 });
  expect(x.controls.tick).toBe(16);
  x.dispose();
});

it("restores the exact original end separately from the practice point, retaining the first explanation", () => {
  const x = setup("steps");
  x.controls.send("call");
  x.pulse();
  x.time.advance();
  x.pulse();
  x.controls.review();
  expect(x.room.practice?.tick).toBe(1);
  x.room.review!.explain!("One call was pending.");
  const first = x.room.practice!;
  first.retry();
  expect(x.controls.running).toBe(false);
  expect(x.seat).toMatchObject({ pending: 15, heard: 0 });
  first.retry();
  expect(x.controls.attemptNumber).toBe(2);
  x.controls.send("tune");
  x.pulse();
  x.controls.review();
  expect(x.seat.channel).toBe(2);
  expect(x.room.original?.tick).toBe(21);
  x.room.original!.returnTo();
  expect(x.controls.running).toBe(false);
  expect(x.controls.tick).toBe(21);
  expect(x.seat).toMatchObject({ pending: 0, heard: 1, channel: 1 });
  for (let i = 0; i < 8; i++) {
    x.controls.review();
    x.controls.retry!();
  }
  x.controls.review();
  const prior = x.room.review!.previous;
  expect(prior.map(p => p.attemptNumber)).toEqual([1, 7, 8, 9, 10]);
  expect(prior[0].learning?.explanation).toBe("One call was pending.");
  expect(x.room.practice).toBeUndefined();
  const old = x.room.original!;
  x.dispose();
  old.returnTo();
  expect(x.scheduled.size).toBe(0);
});
