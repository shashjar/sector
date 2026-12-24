import { expect, it } from "vitest";
import { createSession, frame, parked, pause, reset, resume, submit, type Model, type Session } from "../session";
import { coldSystems, releaseStarter, stepSystems, type SystemsControls, type TrainerSystems } from ".";

// A consumer buffers input until the single physical step in a committed tick.
type Settings = Partial<SystemsControls>;
type Bench = { systems: TrainerSystems; pending: Settings };
type TestSession = Session<Bench, Settings>;
const model: Model<Bench, Settings> = {
  ...parked, content: "systems-bench", world: { systems: coldSystems(), pending: {} },
  release: w => ({ systems: releaseStarter(w.systems), pending: {} }),
  change(w, action) {
    if (action.source === "pilot") {
      const { ignition } = action.command;
      const systems = ignition === "run" || ignition === "off" ? releaseStarter(w.systems) : w.systems;
      return { world: { systems, pending: { ...w.pending, ...action.command } } };
    }
    return { world: { systems: stepSystems(w.systems, w.pending).state, pending: {} } };
  },
};
function input(s: TestSession, changes: Settings): TestSession {
  const accepted = submit(s, s.ticket, changes);
  if (!accepted.session) throw new Error(accepted.error);
  return accepted.session;
}
const start: Settings = {
  battery: true, alternator: true, fuelValve: true, mixture: "run", ignition: "start",
};

function replay(initial: TestSession, interrupt: boolean) {
  let now = 0;
  let s = resume(initial, now);
  const trace: number[][] = [];
  function record() {
    const { engineRpm, busV, batteryAh, fuelL } = s.world!.systems;
    trace.push([s.tick * 50, engineRpm, busV, +batteryAh.toFixed(6), +fuelL.toFixed(6)]);
  }
  function runTo(tick: number, changes: Settings = {}) {
    s = input(s, changes);
    const end = now + (tick - s.tick) * 50;
    while (now < end) {
      now = Math.min(end, now + (interrupt ? 17 : 250));
      s = frame(s, now);
    }
    record();
  }
  record();
  runTo(19, start);
  runTo(20);
  runTo(21, { ignition: "run", avionics: true });
  if (interrupt) {
    s = pause(s, "typing");
    now += 100_000;
    expect(frame(s, now)).toBe(s);
    s = resume(s, now);
  }
  runTo(22, { battery: false });
  runTo(23, { mixture: "cutoff" });
  runTo(24, { mixture: "run", battery: true });
  runTo(44, { ignition: "start" });
  return { trace, session: s };
}

it("reproduces the bench after reset, at different frame rates and across a long typing pause", () => {
  const original = replay(createSession("bench", model), false);
  // Elapsed simulation milliseconds, rpm, V, Ah and L. See README.md.
  expect(original.trace).toEqual([
    [0, 0, 0, 8, 80],
    [950, 240, 24, 7.975194, 79.998417],
    [1000, 750, 28, 7.973889, 79.998333],
    [1050, 750, 28, 7.973917, 79.998250],
    [1100, 750, 0, 7.973917, 79.998167],
    [1150, 0, 0, 7.973917, 79.998167],
    [1200, 0, 24, 7.973778, 79.998167],
    [2200, 750, 28, 7.946, 79.9965],
  ]);
  const repeated = replay(reset(original.session), true);
  expect(repeated.trace).toEqual(original.trace);
  expect(repeated.session.world).toEqual(original.session.world);
});

it("drops a held starter and pending action on blur without spending a tick or unlatching controls", () => {
  let s = input(resume(createSession("bench", model), 0), start);
  for (const now of [250, 500, 750, 950]) s = frame(s, now);
  const before = s.world!.systems;
  s = pause(input(s, { avionics: true }), "blur");
  expect(s.tick).toBe(19);
  expect(s.world!.systems).toMatchObject({
    batteryAh: before.batteryAh, fuelL: before.fuelL,
    engine: { kind: "stopped", reason: "released" },
    controls: { ...start, ignition: "run", avionics: false },
  });
  s = frame(resume(s, 9000), 9050);
  expect(s.tick).toBe(20);
  expect(s.world!.systems).toMatchObject({ engineRpm: 0, busV: 24, fuelL: before.fuelL, avionicsPowered: false });
});

it("respects release and repress during one frame without billing an extra interval", () => {
  let s = input(resume(createSession("bench", model), 0), start);
  for (const now of [250, 500, 750, 950]) s = frame(s, now);
  s = frame(input(input(s, { ignition: "run" }), { ignition: "start" }), 1000);
  expect(s.world!.systems.engine).toEqual({ kind: "cranking", ticks: 1, fueledTicks: 1, reason: null });
  expect(s.world!.systems.batteryAh).toBeCloseTo(8 - 94 / 3600, 11);
});
