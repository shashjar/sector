import { expect, it } from "vitest";
import { clearances } from "../clearances";
import { checkpoint, createSession, fork, frame, parked, pause, resume, type Model, type Session } from "../session";
import { climbSnapshot, stepTakeoff, type Takeoff } from ".";
import { beginFlight, compare, decide, observeFlight, phase, type Choice, type Drill } from "./drill";

function repeat(d: Drill, choice: Choice, count: number) {
  for (let i = 0; i < count; i++) d = decide(d, choice);
  return d;
}

it("separates a hold from unauthorized movement, a pause from rest, and retry from continuation", () => {
  const lined = beginFlight("C");
  const held = decide(lined, "hold");
  expect(phase(held)).toBe("held");
  expect(held.plane.roll).toBeNull();
  expect(held.plane.tick).toBe(80);
  expect(decide(held, "roll")).toBe(held);
  const moved = decide(lined, "roll");
  expect(moved.plane.tick).toBe(1);
  expect(observeFlight(moved)).toMatchObject({ phase: "disputed", choices: ["reject"] });
  expect(moved.plane.motion).toMatchObject({ surface: { speedMps: 0.09 } });
  expect(decide(moved, "rotate")).toBe(moved);
  expect(phase(decide(moved, "reject"))).toBe("stopped");
  expect(lined).toEqual(beginFlight("C"));
});

it("keeps the partial-power fixture out of the seat, then shows the actual onset through the controls and lag", () => {
  const normal = decide(beginFlight("A"), "roll");
  const b = decide(beginFlight("B"), "roll");
  expect(observeFlight(b)).toEqual({ ...observeFlight(normal), flight: "B" });
  const cap = stepTakeoff(b.plane, b.plane.input, {
    weather: b.plane.weather, traffic: "clear", authority: null, throttleLimit: 0.25,
  });
  expect(cap.power).toEqual({ requested: 1, applied: 0.25, drive: 0.25 });
  expect(cap.systems.engineRpm).toBe(1200);
  expect(cap.indications.gauges.rpm.value).toBeGreaterThan(1200);
  const d = decide(b, "roll");
  const seat = observeFlight(d);
  expect(seat.request).toBe(1);
  expect(seat.lever).toBe(0.25);
  expect(seat.seat?.controls.throttle).toBe(0.25);
  expect(seat.seat?.indications.rpm).toBeCloseTo(1200, 0);
  expect(seat.seat?.indications).toEqual(seat.readings);
  expect(seat.seat?.tick).toBe(d.plane.tick);
  expect(seat).not.toHaveProperty("authority");
  expect(seat).not.toHaveProperty("decisions");
  expect(compare(d)).toBeNull();
});

it("never restarts the roll for a late reply, even with an intervening attempt to pull", () => {
  const roll = repeat(beginFlight("B"), "roll", 3);
  const brake = decide(roll, "reject");
  expect(observeFlight(brake)).toMatchObject({ seconds: 14, phase: "braking", choices: ["brake"], request: 0, brake: 1 });
  expect(brake.response).toContain("when able");
  expect(brake.plane.motion).toMatchObject({ surface: { speedMps: 6.4 } });
  expect(decide(brake, "roll")).toBe(brake);
  expect(decide(brake, "rotate")).toBe(brake);
  expect(compare(brake)).toBeNull();
  const stop = decide(brake, "brake");
  expect(phase(stop)).toBe("stopped");
  expect(decide(stop, "roll")).toBe(stop);
  const comparison = compare(stop)!;
  expect(comparison).toMatchObject({
    seconds: 12, speedMps: 9.6, remainingM: 1676.4, reject: { kind: "stopped", remainingM: 1647.6, seconds: 18 },
    continue: { kind: "overrun", seconds: 90.5 },
  });
  expect(comparison.continue?.remainingM).toBeCloseTo(-1.5375, 8);
  const alternate = repeat(roll, "rotate", 30);
  expect(alternate.plane.release).toBeNull();
  expect(alternate.plane.crossed18).toBe(true);
  expect(alternate.plane.end?.kind).toBe("overrun");
  expect(compare(alternate)).toEqual(comparison);
  expect(stop.response).toBe(brake.response);
  expect(stop.plane.crossed18).toBe(false);
});

it("keeps a late rejection with an overrun distinct from the same command two seconds earlier", () => {
  const at80 = repeat(beginFlight("B"), "roll", 14);
  expect(at80.plane.tick).toBe(1600);
  const early = decide(decide(at80, "reject"), "brake");
  expect(observeFlight(early)).toMatchObject({ phase: "stopped", remainingM: 48.75 });
  const late = decide(decide(repeat(at80, "roll", 2), "reject"), "brake");
  expect(phase(late)).toBe("overrun");
  expect(late.plane.rejected?.speedMps).toBe(30.6);
  expect(compare(late)?.reject?.kind).toBe("overrun");
});

it("requires a deliberate pull, pauses at release and accepts different subsequent pitch choices", () => {
  const before = repeat(beginFlight("A"), "roll", 5);
  expect(before.plane.release).toBeNull();
  expect(decide(before, "pull")).toBe(before);
  const lift = repeat(before, "rotate", 2);
  expect(lift.plane.release?.tick).toBe(378);
  expect(lift.plane.tick).toBe(378);
  expect(decide(lift, "reject")).toBe(lift);
  expect(phase(decide(lift, "center"))).toBe("recontact");
  const pull = repeat(lift, "pull", 4);
  const ease = repeat(decide(lift, "pull"), "ease", 3);
  expect(phase(pull)).toBe("complete");
  expect(phase(ease)).toBe("complete");
  expect(climbSnapshot(pull.plane)!.air.positionM[2]).toBeGreaterThan(climbSnapshot(ease.plane)!.air.positionM[2]);
  expect(decide(pull, "pull")).toBe(pull);
  expect(repeat(beginFlight("A"), "roll", 14).plane.end?.reason).toBe("speed");
});

it("preserves a headwind release through a pause, different frame rates and checkpoint replay", () => {
  const model: Model<Takeoff> = {
    ...parked, content: "departure-test", world: beginFlight("D").plane,
    change(world) {
      return { world: stepTakeoff(world, { throttle: 1, pitch: 1, brake: 0, rudder: 0 }, {
        authority: world.roll ? null : { instruction: clearances.takeoff, available: true },
        traffic: "clear", weather: world.weather,
      }) };
    },
  };
  const run = (initial: Session<Takeoff>, t: number, duration: number, fpsMs: number) => {
    let session = resume(initial, t);
    for (let ms = fpsMs; ms < duration; ms += fpsMs) session = frame(session, t + ms);
    return pause(frame(session, t + duration));
  };
  const start = createSession("test", model);
  const point = run(start, 0, 16_100, 17);
  expect(point.world!.release).toBeNull();
  const saved = checkpoint(point)!;
  expect(frame(point, 116_100)).toBe(point);
  const resumed = run(point, 116_100, 10_050, 1000 / 60);
  const retry = run(fork(resumed, saved)!, 0, 10_050, 125);
  const continuous = run(start, 0, 26_150, 250);
  expect(continuous.world!.release?.tick).toBe(323);
  expect(continuous.world!.tick).toBe(523);
  expect(retry.branch).toBe(1);
  expect(resumed.world).toEqual(continuous.world);
  expect(retry.world).toEqual(continuous.world);
});

it("withholds a climb handoff after the yoke centers into a descent even with a rising VSI", () => {
  const released = repeat(repeat(beginFlight("A"), "roll", 5), "rotate", 2);
  const ended = decide(repeat(decide(released, "ease"), "pull", 2), "center");
  const { motion } = ended.plane;
  if (motion.kind !== "air") throw new Error("Expected flight");
  expect(motion.air.positionM[2]).toBeGreaterThan(0);
  expect(motion.air.groundMps[2]).toBeLessThan(0);
  expect(observeFlight(ended).readings.verticalFpm).toBeGreaterThan(0);
  expect(climbSnapshot(ended.plane)).toBeNull();
});
