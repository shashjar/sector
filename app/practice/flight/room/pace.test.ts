import { expect, it } from "vitest";
import {
  createSession, frame, pause, resume, stepMs, submit, type Model, type Session,
} from "@/lib/practice/flight/session";
import { advanceSteps, initial, release, valid, wallClock } from "./pace";

type Control = "pull" | "center" | "reject";
type World = { held: boolean; ticks: number; stopped: boolean };
type Flight = Session<World, Control>;
const model: Model<World, Control> = {
  scenario: "clock", revision: 1, content: "timing", contentRevision: 1, seed: 42,
  world: { held: false, ticks: 0, stopped: false },
  release: world => ({ ...world, held: false }),
  change(world, action) {
    if (action.source === "step") {
      return { world: { ...world, ticks: world.ticks + Number(world.held) }, suspend: world.stopped };
    }
    if (action.source !== "pilot") return { world };
    return {
      world: { ...world, held: action.command === "pull", stopped: action.command === "reject" },
      evidence: [{ source: "pilot", entity: "own", kind: action.command }],
    };
  },
};
const start = () => resume(createSession("flight", model), 20);
const submitOne = (s: Flight, command: Control) => submit(s, s.ticket, command).session!;
const pull = { left: 338, release: { command: "center" as Control } };

it("runs 338 intervals of pitch with one explicit release, exactly like wall time", () => {
  let reference: Flight = submitOne(start(), "pull");
  for (let i = 1; i <= 338; i++) reference = frame(reference, 20 + i * stepMs);
  reference = frame(submitOne(reference, "center"), 20 + 339 * stepMs);
  let result = advanceSteps(submitOne(start(), "pull"), pull);
  const trace = [...result.samples];
  while (result.pending) {
    result = advanceSteps(result.session, result.pending);
    expect(result.samples.length).toBeLessThanOrEqual(21);
    trace.push(...result.samples);
  }
  expect(result.session).toEqual(reference);
  expect(trace.map(row => row.tick)).toEqual(Array.from({ length: 339 }, (_, i) => i + 1));
  expect(trace.every(({ tick, world }) => world.held === (tick <= 338))).toBe(true);
  expect(reference.world).toEqual({ held: false, ticks: 338, stopped: false });
});

it("ends a hold once on preemption and never advances a paused or suspended branch", () => {
  const first = advanceSteps(submitOne(start(), "pull"), pull);
  expect(first.session.tick).toBe(20);
  const interrupted = pause(first.session, "blur");
  expect(interrupted.world?.held).toBe(false);
  expect(advanceSteps(interrupted, first.pending!)).toEqual({ session: interrupted, samples: [], pending: null });
  const reject = submitOne(release(first.session, first.pending), "reject");
  const next = advanceSteps(reject, { left: 700 });
  expect(next.pending).toBeNull();
  expect(next.session.tick).toBe(21);
  expect(next.session.reason).toBe("conflict");
  expect(next.session.history.map(row => row.kind)).toEqual(["pull", "center", "reject", "suspended"]);
  expect(next.session.world).toEqual({ held: false, ticks: 20, stopped: true });
});

it("halves elapsed time without weakening the frame limit or losing fractional frames", () => {
  const time = wallClock(20, "half");
  let flight = start();
  for (let i = 1; i <= 60; i++) flight = frame(flight, time(20 + i * 1000 / 60));
  expect(flight.tick).toBe(10);
  const late = frame(flight, time(1270.01));
  expect(late.reason).toBe("lag");
  expect(late.tick).toBe(10);
  expect(frame(start(), wallClock(20, "half")(270)).tick).toBe(2);
  expect(frame(start(), wallClock(20, "live")(270)).tick).toBe(5);
  expect(frame(start(), wallClock(20, "half")(19)).reason).toBe("lag");
});

it("rejects invalid control or clock intervals before they reach the model", () => {
  for (const count of [1, 2, 5, 20, 338, 400]) {
    expect(valid({ pace: "steps", hold: count, advance: 1200 })).toBe(true);
  }
  for (const count of [0, -1, 0.2, 400.01, 401, Infinity, NaN]) {
    expect(valid({ ...initial, hold: count })).toBe(false);
  }
  for (const count of [0, -1, 0.2, 1201, NaN]) expect(valid({ ...initial, advance: count })).toBe(false);
});
