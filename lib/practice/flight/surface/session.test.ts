import { expect, it } from "vitest";
import {
  createSession, frame, parked, pause, reset, resume, stepMs, submit, type Model, type Session,
} from "../session";
import { runningSystems, stepSystems, type TrainerSystems } from "../systems";
import { startSurface, stepSurface, type SurfaceState } from ".";

// Isolated test stand at the Charlie approach. The host, not the motion
// reducer, owns control lifetimes, time, system integration and suspension.
type Input = { throttle?: number; rudder: number; brake: number; setParkingBrake?: boolean };
type World = { aircraft: SurfaceState; systems: TrainerSystems; input: Input };
type Bench = Session<World, Input>;
const released = { rudder: 0, brake: 0 };
const model: Model<World, Input> = {
  ...parked, content: "surface-bench",
  world: { aircraft: { ...startSurface(), eastM: 240 }, systems: runningSystems(), input: released },
  release: world => ({ ...world, input: released }),
  change(world, action) {
    if (action.source === "pilot") return { world: { ...world, input: action.command } };
    const { throttle, rudder, brake, setParkingBrake } = world.input;
    const { state: systems, drive } = stepSystems(world.systems, throttle === undefined ? {} : { throttle });
    const motion = stepSurface(world.aircraft, { drive, rudder, brake, setParkingBrake });
    if (!motion.ok) return {
      world, suspend: true,
      evidence: [{ source: "aircraft", kind: "unsupported", entity: "own", data: { drive, reason: motion.reason } }],
    };
    return { world: { aircraft: motion.state, systems, input: { rudder, brake } } };
  },
};

function push(s: Bench, command: Input) {
  const result = submit(s, s.ticket, command);
  if (!result.session) throw new Error(result.error);
  return result.session;
}

function replay(s: Bench, intervals: number[], interrupt: boolean) {
  let now = 0;
  let index = 0;
  const trace: number[][] = [];
  function record() {
    const { eastM, northM, headingTrueDeg, speedMps } = s.world!.aircraft;
    trace.push([s.tick, eastM, northM, headingTrueDeg, speedMps].map(n => +n.toFixed(6)));
  }
  function advanceTo(tick: number, command: Input) {
    s = push(s, command);
    const end = now + (tick - s.tick) * stepMs;
    while (now < end) {
      now = Math.min(end, now + intervals[index++ % intervals.length]);
      s = frame(s, now);
    }
    expect(s.tick).toBe(tick);
    record();
  }

  record();
  s = resume(s, now);
  advanceTo(200, { ...released, setParkingBrake: false, throttle: 0.3 });
  advanceTo(300, { ...released, throttle: 0.1 });
  advanceTo(350, { ...released, rudder: -1 });
  if (interrupt) {
    const before = s.world!;
    s = pause(push(s, { ...released, throttle: 1, brake: 1 }), "typing");
    now += 100_000;
    expect(frame(s, now)).toBe(s);
    expect(s.world).toEqual({ ...before, input: released });
    expect(s.commands).toEqual([]);
    s = resume(s, now);
  }
  advanceTo(400, { ...released, rudder: -1 });
  advanceTo(450, { ...released, brake: 1, throttle: 0 });
  return { trace, session: pause(s) };
}

it("repeats the same turn, brake and fuel trace at different rates and across interruption and reset", () => {
  const fast = replay(createSession("bench", model), [17], false);
  // Ticks, coordinates and heading independently solved in README.md.
  expect(fast.trace).toEqual([
    [0, 240, -260, 90, 0],
    [200, 260, -260, 90, 4],
    [300, 280, -260, 90, 4],
    [350, 289.588511, -257.551651, 61.35211, 4],
    [400, 296.82942, -250.806046, 32.70422, 4],
    [450, 299.530931, -246.598691, 32.70422, 0],
  ]);
  const liters = (10 * 13.2 + 10 * 8.4 + 2.5 * 6) / 3600;
  expect(fast.session.world!.systems.fuelL).toBeCloseTo(79.89833 - liters, 9);
  for (const intervals of [[250], [8, 42, 77, 201, 131]]) {
    const repeated = replay(reset(fast.session), intervals, true);
    expect(repeated.trace).toEqual(fast.trace);
    expect(repeated.session.world).toEqual(fast.session.world);
  }
});

it("records an attempted overspeed without spending fuel or jumping to the speed limit", () => {
  const aircraft = { ...model.world.aircraft, parkingBrake: false, speedMps: 41.99 };
  const s = createSession("limit", { ...model, world: { ...model.world, aircraft } });
  const stopped = frame(push(resume(s, 0), { ...released, throttle: 1 }), 50);
  expect(stopped.world).toEqual(s.world);
  expect(stopped.status).toBe("paused");
  expect(stopped.history[0]).toMatchObject({ kind: "unsupported", data: { drive: 1, reason: "speed" } });
  expect(resume(stopped, 100)).toBe(stopped);
});
