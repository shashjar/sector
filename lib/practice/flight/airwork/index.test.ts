import { describe, expect, it } from "vitest";
import { checkpoint, fork, frame, pause, resume, submit } from "../session";
import type { ControlAction } from "../input";
import { model, observe, start, type Command } from ".";
import { advance, crossesShelf, lessonTicks, overDam, sample } from "./flight";
import { example } from "./examples";

type Run = ReturnType<typeof start>;
const begin = () => resume(start("airwork"), 0);
const send = (run: Run, command: Command) => submit(run, run.ticket, command).session!;
const control = (run: Run, ...actions: ControlAction[]) =>
  send(run, { kind: "control", frame: { source: "keyboard", actions } });
function runFor(run: Run, ticks: number, batch = 5) {
  while (ticks > 0 && run.status === "running") {
    const n = Math.min(ticks, batch);
    run = frame(run, run.anchor / 1000 + n * 50);
    ticks -= n;
  }
  return run;
}
const trim = (steps: number) => ({ kind: "set", control: "trim", value: steps / 24 } as const);
const power = { kind: "set", control: "throttle", value: 0.85 } as const;

describe("entry over the dam", () => {
  it("begins at a settled 3,000 ft with no clearance or fuel charged for preparation", () => {
    const flight = overDam();
    const { point, seat } = observe(model().world);
    expect(flight.air.positionM).toEqual([-14816, -11112, expect.closeTo(883.92, 9)]);
    expect(flight.systems.fuelL).toBe(72);
    expect(point).toMatchObject({ tick: 0, heading: 357, altitude: expect.closeTo(3000, 9), vertical: 0, rpm: 1650 });
    expect(point.speed).toBeCloseTo(87.47, 2);
    expect(seat?.controls).toMatchObject({ parkingBrake: false, throttle: 0.5, trim: 0, pitch: 0, roll: 0 });
    const after = runFor(begin(), 1200).world!.flight;
    expect(after.air.positionM).toEqual([-14816, -8412, expect.closeTo(883.92, 9)]);
    expect(after.systems.fuelL).toBeCloseTo(71.7, 9);
  });

  it("keeps the yoke spring independent of trim and cancels an uncommitted input on pause", () => {
    const before = runFor(control(begin(), power, { kind: "hold", control: "pitch", value: 14 / 36 }), 160);
    const point = sample(before.world!.flight);
    const stopped = pause(control(before, trim(14)));
    expect(stopped.world!.demand).toMatchObject({ pitch: 0, trim: 0, drive: 0.85 });
    expect(frame(stopped, 99999)).toBe(stopped);
    expect(observe(stopped.world!).seat?.controls.pitch).toBe(0);
    const manual = runFor(control(before, { kind: "release", control: "pitch" }, trim(14)), 60);
    const released = runFor(resume(stopped, 99999), 60);
    expect(point.pitch).toBeCloseTo(7, 1);
    expect(sample(manual.world!.flight).pitch).toBeCloseTo(7, 1);
    expect(sample(released.world!.flight).pitch).toBeLessThan(4);
  });

  it("preserves a bank until the pilot levels it and shows heading drift through north", () => {
    const bank = runFor(control(begin(), { kind: "hold", control: "roll", value: 0.2 }), 20);
    const held = runFor(control(bank, { kind: "release", control: "roll" }), 120);
    expect(held.world!.flight.air.bankDeg).toBeCloseTo(4);
    const flat = runFor(control(held, { kind: "hold", control: "roll", value: -0.2 }), 20);
    const point = sample(runFor(control(flat, { kind: "release", control: "roll" }), 40).world!.flight);
    expect(point.bank).toBeCloseTo(0, 1);
    expect(point.heading).toBeGreaterThan(1);
    expect(point.heading).toBeLessThan(6);
  });

  it("records the first control response after a measured loss and separates a level-off mark", () => {
    const climbing = runFor(control(begin(), power, trim(14)), 199);
    const point = checkpoint(climbing)!;
    const high = runFor(send(climbing, { kind: "challenge" }), 110);
    expect(high.world!.raised?.tick).toBe(199);
    expect(high.world!.decline!.tick).toBeGreaterThan(200);
    expect(high.world!.response).toBeNull();
    const marked = runFor(send(high, { kind: "level" }), 1);
    expect(marked.world!.response).toBeNull();
    expect(marked.world!.level?.tick).toBe(309);
    const reacted = runFor(control(marked, trim(14)), 180);
    expect(reacted.world!.response).toMatchObject({ when: { tick: 310 }, text: "Trim 14" });
    expect(reacted.history.map(e => e.kind)).toEqual(["control", "request", "setup", "trend", "decision", "control"]);
    const restored = fork(pause(reacted), point)!;
    const normal = runFor(resume(restored, 100000), 291, 1);
    expect(normal.world).toEqual(runFor(climbing, 291).world);
    expect(normal.world!.raised).toBeNull();
    expect(reacted.world!.flight.systems.fuelL).toBeLessThan(restored.world!.flight.systems.fuelL);
  });

  it("reconstructs the outside pose without substituting it for the lagged instrument or the pilot’s action", () => {
    const entered = runFor(control(begin(), power, trim(14)), 10);
    const point = observe(entered.world!).point;
    expect(point.pose.pitchDeg).toBe(entered.world!.flight.air.pitchDeg);
    expect(point.pose.pitchDeg).toBeGreaterThan(point.pitch);
    const climbing = runFor(entered, 190);
    const manual = runFor(send(control(climbing, trim(24)), { kind: "challenge" }), 100);
    expect(manual.world!.raised).toBeNull();
    expect(manual.world!.decline).not.toBeNull();
    expect(manual.world!.response).toBeNull();
    expect(manual.world!.trail[1]).toEqual(point);
    expect(manual.history.some(e => e.source === "coach")).toBe(false);
  });

  it("rejects unsupported control frames without moving a held yoke or corrupting a committed setting", () => {
    const held = runFor(control(begin(), power, { kind: "hold", control: "pitch", value: 1 / 3 }), 20);
    for (const frame of [null, {}, { source: "activation", actions: [null] },
      { source: "pointer", actions: [trim(14), trim(25)] },
      { source: "unknown", actions: [trim(14)] }, { source: "keyboard", actions: [{ kind: "unknown" }] }]) {
      const rejected = runFor(send(held, { kind: "control", frame } as unknown as Command), 1);
      expect(rejected.reason).toBe("conflict");
      expect(rejected.world!.demand).toMatchObject({ drive: 0.85, pitch: 0, trim: 0 });
      expect(rejected.world!.flight).toBe(held.world!.flight);
      expect(rejected.world!.response).toBeNull();
    }
  });
});

describe("scope of the practice box", () => {
  it("checks the closed shelf even when the segment cuts an edge between two outside points", () => {
    const { air } = overDam();
    const here = (x: number, z: number) => ({ ...air, positionM: [x, -10000, z] as const });
    const at = (3500 - 100) * 0.3048;
    expect(crossesShelf(here(-18521, at - 1), here(-18519, at + 1))).toBe(true);
    expect(crossesShelf(here(-18521, at - 1), here(-18519, at + 0.999))).toBe(false);
    expect(crossesShelf(here(-18520, at), here(-18520, at))).toBe(true);
    expect(crossesShelf(here(-18520, at - 0.001), here(-18520, at - 0.001))).toBe(false);
  });

  it("holds time, stores and the previous supported reading on an unsupported transition", () => {
    const f = overDam();
    const outside = { ...f, air: { ...f.air, positionM: [-14816, -3705, 883.92] as const } };
    const result = advance(outside, f.controls);
    expect(result.stop).toBe("Practice area boundary");
    expect(result.flight).toBe(outside);
    if (result.stop !== null) expect(result.attempted?.positionM[1]).toBeGreaterThan(-3704);
    const weather = { ...f.weather, observation: { ...f.weather.observation, altimeterInHg: 30 } };
    expect(advance({ ...f, weather }, f.controls).stop).toBe("Matched pressure unavailable");
    expect(advance(f, { ...f.controls, drive: NaN }).stop).toBe("Unsupported control input");
    const bad = runFor(control(begin(), trim(10), { kind: "set", control: "ignition", value: "off" }), 1);
    expect(bad.reason).toBe("conflict");
    expect(bad.world!.flight.tick).toBe(0);
    expect(bad.world!.demand.trim).toBe(0);
  });

  it("bounds unrecorded time, samples and retries without rolling past a limit", () => {
    const cap = runFor(begin(), lessonTicks + 100);
    expect(cap.status).toBe("paused");
    expect(cap.world!.stopped).toBe("Two-minute exercise boundary");
    expect(cap.world!.trail).toHaveLength(241);
    expect(cap.world!.flight.tick).toBe(lessonTicks);
    expect(resume(cap, 999999)).toBe(cap);
    const bank = runFor(control(begin(), { kind: "hold", control: "roll", value: 1 }), 200);
    expect(bank.status).toBe("paused");
    expect(bank.world!.flight.air.bankDeg).toBe(30);
    expect(bank.world!.demand.roll).toBe(0);
    expect(bank.history.at(-2)?.kind).toBe("limit");
  });
});

describe("comparisons use indicated trends through the transition", () => {
  it("ends with the same displayed altitude and distinct four-second speed trends", () => {
    const steady = example("steady"), high = example("high");
    expect([steady.at, high.at].map(p => Math.round(p.altitude))).toEqual([3300, 3300]);
    expect(steady.at.tick).toBe(585);
    expect(high.at.tick).toBe(499);
    expect(steady.at.speed - steady.before.speed).toBeCloseTo(-0.06, 2);
    expect(high.at.speed - high.before.speed).toBeCloseTo(-1.85, 2);
    expect(high.at.power).toEqual(steady.at.power);
    expect(high.at.pitch - steady.at.pitch).toBeCloseTo(2.5, 2);
  });

  it("keeps the recorded lag after easing down, including the heading cross-check", () => {
    const early = example("early"), late = example("late");
    for (const row of [early, late]) {
      const [two, five, ten, twenty] = row.recovery;
      expect(two.pitch).toBeLessThan(4.1);
      expect(two.vertical).toBeGreaterThan(530);
      expect(five.vertical).toBeGreaterThan(260);
      expect(ten.vertical).toBeGreaterThan(75);
      expect(twenty.vertical).toBeLessThan(25);
      expect(row.recovery.map(p => p.heading)).toEqual([357, 357, 357, 357]);
      expect(two.speed).toBeGreaterThan(twenty.speed);
    }
    expect(early.recovery[2].altitude).toBeCloseTo(3298.18, 2);
    expect(late.recovery[2].altitude).toBeCloseTo(3328.31, 2);
  });
});
