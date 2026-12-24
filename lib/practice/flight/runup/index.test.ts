import { describe, expect, it } from "vitest";
import { calm } from "../dynamics/bench";
import { startIndications, stepIndications } from "../indications";
import { frame, pause, reset, resume, submit } from "../session";
import { stepSurface } from "../surface";
import { advanceBench, runupSeat, runupSession, type Bench, type Command } from "./bench";
import {
  beginRunup, checks, checkStatus, observed, observeRunup, recordRunup, reviewRunup, stops, type Check,
} from ".";

const drill = (s: Bench) => s.world!.drill;
const sample = (s: Bench) => drill(s).current;
const status = (s: Bench, key: Check) => checkStatus(drill(s), key);
const result = (s: Bench) => reviewRunup(drill(s), "continue");
const input = (s: Bench, command: Command) => advanceBench(s, 1, command);
const demand = (s: Bench, value: number) => input(s, { kind: "throttle", value });
const mark = (s: Bench, check: Check) => input(s, { kind: "record", check, tick: s.tick });

function beforePower(s = runupSession("steady")) {
  for (const check of ["brake", "configuration", "area", "brief"] as const) s = mark(s, check);
  for (const stop of stops) s = input(s, { kind: "move", stop });
  return mark(s, "controls");
}
function loaded(start?: Bench) {
  const s = input(demand(beforePower(start), 0.5), { kind: "defer" });
  return advanceBench(s, 98);
}
function idle(s: Bench) {
  return advanceBench(demand(s, 0), 99);
}
function finish(start?: Bench) {
  return mark(idle(mark(loaded(start), "power")), "idle");
}
function queued(s: Bench, c: Command): Bench {
  const result = submit(s, s.ticket, c);
  if (!result.session) throw new Error(result.error);
  return result.session;
}

describe("observation card for Trainer A", () => {
  it("records a half-demand hold, actual idle recovery and two reports as different evidence", () => {
    const s = loaded();
    expect(s.tick).toBe(111);
    expect(sample(s).surface).toMatchObject({ eastM: 880, northM: -150, parkingBrake: true, speedMps: 0 });
    expect(drill(s).firstMotion).toBeNull();
    const g = sample(s).instruments.gauges;
    expect(g.rpm.value).toBeCloseTo(1650 - 900 * Math.exp(-5 / 0.4), 8);
    expect(g.oilPsi.value).toBeCloseTo(55 - 5 * Math.exp(-5 / 2), 8);
    expect(status(s, "area")).toBe("Self-reported");
    expect(status(s, "brief")).toBe("Self-reported");
    expect(status(s, "power")).toBe("Open");
    const recorded = mark(s, "power");
    expect(result(recorded).remaining).toEqual(["idle"]);
    expect(drill(recorded).power).toMatchObject({ tick: 111, rpm: 1650, oilPsi: 55, returned: false });
    const transition = demand(recorded, 0);
    expect(status(transition, "idle")).toBe("Incomplete");
    expect(drill(transition).power?.returned).toBe(true);
    const after = advanceBench(transition, 99);
    expect(result(after).incomplete).toBe(true);
    expect(observed(sample(after))).toMatchObject({ throttle: 0, rpm: 750, oilPsi: 50 });
    const end = mark(after, "idle");
    expect(end.tick).toBe(213);
    expect(result(end)).toEqual({
      decision: "continue", remaining: [], incomplete: false, comparison: "Bench observations recorded",
    });
    expect(end.history.some(e => e.kind === "defer")).toBe(true);
    expect(runupSeat(drill(end))?.controls.parkingBrake).toBe(true);
  });

  it("never substitutes a setting, an unobserved control stop or a missed report for a check", () => {
    for (const omitted of checks) {
      let s = runupSession("steady");
      for (const check of ["brake", "configuration", "area", "brief"] as const) if (check !== omitted) s = mark(s, check);
      for (const stop of stops) if (omitted !== "controls" || stop !== "leftPedal") s = input(s, { kind: "move", stop });
      s = mark(s, "controls");
      s = advanceBench(input(demand(s, 0.5), { kind: "defer" }), 98);
      s = idle(omitted === "power" ? s : mark(s, "power"));
      if (omitted !== "idle") s = mark(s, "idle");
      expect(result(s).remaining).toContain(omitted);
      expect(result(s).incomplete).toBe(true);
    }
    const s = advanceBench(input(demand(beforePower(), 0.5), { kind: "defer" }), 38);
    expect(sample(s).systems.engineRpm).toBe(1650);
    expect(observed(sample(s))).toMatchObject({ rpm: 1644, oilPsi: 53 });
    expect(drill(mark(s, "power")).power).toBeNull();
  });

  it("reopens only the changed configuration and preserves a waiting call across blur", () => {
    const half = demand(beforePower(), 0.5);
    const stale = input(half, { kind: "avionics", value: false });
    const s = pause(queued(resume(stale, 0), { kind: "defer" }), "blur");
    expect(frame(s, 60000)).toBe(s);
    expect(drill(s).call).toBe("pending");
    const reboot = input(s, { kind: "avionics", value: true });
    expect(status(reboot, "configuration")).toBe("Mismatch");
    const ready = advanceBench(reboot, 19);
    expect(status(ready, "configuration")).toBe("Recheck");
    expect(status(mark(ready, "configuration"), "configuration")).toBe("Recheck");
    const recovered = mark(input(ready, { kind: "defer" }), "configuration");
    for (const key of ["brake", "configuration", "controls"] as const) expect(status(recovered, key)).toBe("Verified");
    expect(status(recovered, "area")).toBe("Self-reported");
    expect(drill(recovered).call).toBe("deferred");
    expect(recordRunup(drill(recovered), { kind: "record", tick: 0, check: "power" })).toBe(drill(recovered));
  });

  it("invalidates changed-away-and-back settings in a single interval and after a completed hold", () => {
    const done = finish();
    for (const control of ["avionics", "parkingBrake"] as const) {
      let s = resume(done, 0);
      s = queued(queued(s, { kind: control, value: false }), { kind: control, value: true });
      s = pause(frame(s, 50));
      expect(status(s, control === "avionics" ? "configuration" : "brake")).toBe("Recheck");
      expect(result(s).incomplete).toBe(true);
      expect(status(s, "controls")).toBe("Verified");
    }
    const changed = demand(done, 0.5);
    expect(drill(changed).power).toBeNull();
    expect(result(idle(changed)).remaining).toEqual(["power", "idle"]);
  });

  it("holds a hidden freeze or unavailable comparison open even when the visible number agrees", () => {
    const s = loaded(), at = sample(s), { instruments } = at;
    for (const value of [1650, null]) {
      const rpm = { ...instruments.gauges.rpm, tick: 1, frozen: true, value };
      const altered = { ...at, instruments: { ...instruments, gauges: { ...instruments.gauges, rpm } } };
      const snapshot = { ...drill(s), current: altered };
      const recorded = recordRunup(snapshot, { kind: "record", tick: at.tick, check: "power" });
      if (value === null) expect(recorded.power).toBeNull();
      else {
        expect(checkStatus(recorded, "power")).toBe("Recorded");
        const end = mark(idle({ ...s, world: { ...s.world!, drill: recorded } }), "idle");
        expect(result(end).incomplete).toBe(true);
      }
    }
    const dark = input(runupSession("steady"), { kind: "avionics", value: false });
    const retuned = advanceBench(input(demand(dark, 0.5), { kind: "avionics", value: true }), 40);
    expect(drill(retuned).call).toBe("quiet");
  });

  it("does not silently validate a recorded frozen gauge after it thaws", () => {
    const ready = idle(mark(loaded(), "power"));
    for (const freeze of ["flaps", "oil", "rpm"] as const) {
      const s = advanceBench(ready, 1), at = sample(s);
      const instruments = stepIndications(sample(ready).instruments, {
        tick: at.tick, weather: calm, systems: at.systems,
        motion: { kind: "surface", ...at.surface, curvatureRadPerM: 0 },
      }, [freeze]);
      const step = stepSurface(at.surface, { drive: 0, brake: 0, rudder: 0 });
      if (!step.ok) throw new Error(step.reason);
      const frozen = observeRunup(drill(ready), { ...at, instruments }, step.sweep);
      const recorded = mark({ ...s, world: { ...s.world!, drill: frozen } }, "idle");
      const key = freeze === "flaps" ? "configuration" : "idle";
      expect(status(recorded, key)).toBe("Verified"); // No hidden fault hint in the seat
      expect(result(recorded).remaining).toEqual([key]);
      expect(result(recorded).incomplete).toBe(true);
    }
  });

  it("accepts a gradual return on the throttle detents, reopening the check on a reversal", () => {
    const at = mark(loaded(), "power");
    let s = at;
    for (let percent = 45; percent > 0; percent -= 5) {
      s = demand(s, percent / 100);
      expect(drill(s).power?.returned).toBe(false);
      expect(result(s).remaining).toEqual(["idle"]);
    }
    expect(result(mark(idle(s), "idle")).incomplete).toBe(false);
    expect(drill(demand(s, 0.1)).power).toBeNull();
  });
});

describe("motion continues through interruptions", () => {
  it("accepts the whole stopped rectangle on the pad without snapping or changing heading", () => {
    const base = runupSession("steady"), sample0 = sample(base);
    function position(eastM: number, northM: number, headingTrueDeg: number) {
      const surface = { ...sample0.surface, eastM, northM, headingTrueDeg };
      const instruments = startIndications({
        tick: 0, systems: sample0.systems, weather: calm,
        motion: { kind: "surface", ...surface, curvatureRadPerM: 0 },
      });
      return { ...sample0, surface, instruments };
    }
    for (const start of [position(880, -151, 0), position(879.28, -154.2, 21.7), position(881, -130, 270)]) {
      const s = beginRunup(start);
      expect(s.origin).toEqual(start.surface);
      const completed = finish({ ...base, world: { ...base.world!, drill: s } });
      expect(sample(completed).surface).toEqual(start.surface);
      expect(result(completed).incomplete).toBe(false);
      const step = stepSurface(start.surface, { drive: 0, rudder: 0, brake: 0 });
      if (!step.ok) throw new Error(step.reason);
      const next = { ...start, tick: 1, instruments: { ...start.instruments, tick: 1 } };
      const still = observeRunup(s, next, step.sweep);
      expect(still.firstMotion).toBeNull();
      expect(still.limit).toBeNull();
      expect(still.current.surface).toEqual(start.surface);
      const jump = { ...next, surface: { ...next.surface, northM: next.surface.northM + 1 },
        instruments: { ...next.instruments, positionM: [next.surface.eastM, next.surface.northM + 1] as const } };
      expect(observeRunup(s, jump, step.sweep).limit).toBe("gap");
    }
    for (const offPad of [
      position(900, -150, 0), position(880, -121.99, 0), position(880, -185, 0),
      position(862, -150, 45), position(880, -100, 0),
    ]) expect(() => beginRunup(offPad)).toThrow();
    const wrongCenter = { ...sample0, surface: position(880, -151, 0).surface };
    expect(() => beginRunup(wrongCenter)).toThrow();
  });

  it("measures 0.80 m on the brake at two seconds, then another 0.20 m before stopping", () => {
    const first = runupSession("interrupted");
    expect(first.tick).toBe(1);
    expect(drill(first)).toMatchObject({ call: "pending", callTick: 1, distanceM: 0.0005, firstMotion: 1 });
    const moving = advanceBench(first, 39);
    expect(observed(sample(moving))).toMatchObject({
      rpm: 2538, oilPsi: 56, parkingBrake: true, speedMps: 0.8, throttle: 1,
    });
    expect(sample(moving).surface.northM).toBe(-149.2);
    expect(drill(moving).distanceM).toBeCloseTo(0.8, 10);
    expect(sample(moving).systems.fuelL).toBeCloseTo(79.89833 - 30 / 1800, 10);
    const stopped = advanceBench(demand(moving, 0), 9);
    expect(stopped.tick).toBe(50);
    expect(sample(stopped).surface).toMatchObject({ northM: -149, speedMps: 0 });
    expect(drill(stopped).distanceM).toBeCloseTo(1, 10);
    expect(drill(stopped).call).toBe("pending");
    expect(reviewRunup(drill(stopped), "discontinue").comparison).toBe("Exercise discontinued");
    const recheck = advanceBench(demand(input(stopped, { kind: "defer" }), 0.5), 100);
    expect(status(recheck, "power")).toBe("Movement");
    expect(result(mark(recheck, "power")).incomplete).toBe(true);
    expect(reset(stopped).world).toEqual(first.world);
  });

  it("gives identical evidence at irregular frame intervals and a suspended foreground", () => {
    const base = runupSession("steady");
    const expected = advanceBench(demand(base, 1), 39);
    for (const intervals of [[17], [250], [73, 94, 133]]) {
      let now = 0, j = 0, s = queued(resume(base, now), { kind: "throttle", value: 1 });
      const until = (tick: number) => {
        const end = now + (tick - s.tick) * 50;
        while (now < end) {
          now = Math.min(end, now + intervals[j++ % intervals.length]);
          s = frame(s, now);
        }
      };
      until(10);
      const before = s;
      s = pause(queued(s, { kind: "throttle", value: 0 }), "blur");
      expect(s.commands).toEqual([]);
      expect(frame(s, now += 30_000)).toBe(s);
      expect(submit(resume(s, now), before.ticket, { kind: "defer" })).toEqual({ error: "stale" });
      s = resume(s, now);
      until(40);
      expect(s.world).toEqual(expected.world);
      expect(s.history).toEqual(expected.history);
    }
    const lag = frame(resume(expected, 0), 251);
    expect(lag.reason).toBe("lag");
    expect(lag.world).toEqual(expected.world);
  });

  it("holds the last complete sample when the nose would leave the pad", () => {
    let s = runupSession("interrupted");
    s = advanceBench(advanceBench(advanceBench(s, 100), 100), 35);
    expect(s.tick).toBe(236);
    const before = sample(s);
    expect(before.surface.northM + 2).toBeCloseTo(-120.152, 9);
    const blocked = advanceBench(s, 1);
    expect(drill(blocked).limit).toBe("pad");
    expect(sample(blocked)).toEqual(before);
    expect(result(blocked).incomplete).toBe(true);
    expect(advanceBench(blocked, 1)).toBe(blocked);
  });

  it("rejects unsupported starts and gaps, including a mismatched sweep from a different aircraft", () => {
    const s = finish(), current = sample(s);
    expect(() => beginRunup({ ...current, surface: { ...current.surface, speedMps: 1 } })).toThrow();
    const next = sample(advanceBench(s, 1));
    const step = stepSurface(current.surface, { drive: 0, brake: 0, rudder: 0 });
    if (!step.ok) throw new Error(step.reason);
    const missed = observeRunup(drill(s), { ...next, tick: next.tick + 1 }, step.sweep);
    const wrong = observeRunup(drill(s), next, { ...step.sweep, start: { ...current.surface, eastM: 864 } });
    for (const result of [missed, wrong]) {
      expect(result.limit).toBe("gap");
      expect(reviewRunup(result, "continue").incomplete).toBe(true);
    }
  });
});
