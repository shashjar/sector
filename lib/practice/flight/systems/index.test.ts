import { describe, expect, it } from "vitest";
import { trainer } from "../fixtures/localLesson";
import {
  coldSystems, releaseStarter, runningSystems, stepSystems, type SystemsControls, type TrainerSystems,
} from ".";

// Independent desk cases in docs/product/flight/trainer.md, configuration A.
const start = {
  battery: true, alternator: true, ignition: "start", fuelValve: true, mixture: "run",
} as const;
function advance(s: TrainerSystems, ticks: number, changes: Partial<SystemsControls> = {}) {
  for (let i = 0; i < ticks; i++) s = stepSystems(s, i === 0 ? changes : {}).state;
  return s;
}

describe("Trainer A bench · starter interlock", () => {
  it("spends the twentieth interval cranking, then cuts the starter and reaches the ready fixture at 61 s", () => {
    const cold = coldSystems();
    expect(cold).toMatchObject({
      engine: { kind: "stopped" }, engineRpm: 0, flowLph: 0, oilPsi: 0,
      mainPowered: false, avionicsPowered: false, alternatorWarning: null, batteryAh: 8, fuelL: 80,
    });
    const cranking = advance(cold, 19, start);
    expect(cranking).toMatchObject({
      engine: { kind: "cranking", ticks: 19, fueledTicks: 19 }, engineRpm: 240, flowLph: 6,
      oilPsi: 0, busV: 24, mainPowered: true, avionicsPowered: false, alternatorWarning: true,
    });
    const idle = stepSystems(cranking).state;
    expect(idle).toMatchObject({
      engine: { kind: "running" }, engineRpm: 750, flowLph: 6, oilPsi: 50,
      busV: 28, alternatorWarning: false, avionicsPowered: false, controls: { ignition: "start" },
    });
    expect(idle.batteryAh).toBeCloseTo(8 - 94 / 3600, 11);
    expect(idle.fuelL).toBeCloseTo(80 - 6 / 3600, 11);
    const ready = advance(releaseStarter(idle), 1200, { avionics: true });
    expect(ready.controls).toEqual(runningSystems().controls);
    expect(ready).toMatchObject({ batteryAh: trainer.ready.batteryAh, engineRpm: 750, busV: 28, avionicsPowered: true });
    expect(ready.fuelL).toBeCloseTo(trainer.ready.fuelL, 5);
    expect(cold).toEqual(coldSystems());
  });

  it("cannot backdate thrust to the final crank or keep drawing starter current with the key held", () => {
    const final = stepSystems(advance(coldSystems(), 19, start), { throttle: 1 });
    expect(final).toMatchObject({ drive: 0, state: { engineRpm: 2550, flowLph: 30, oilPsi: 60 } });
    const next = stepSystems(final.state);
    expect(next.drive).toBe(1);
    expect(next.state.batteryAh - final.state.batteryAh).toBeCloseTo(2 / 72000, 12);
    expect(final.state.fuelL - next.state.fuelL).toBeCloseTo(30 / 72000, 12);
  });

  it("releasing at 0.95 s cancels a start before the next interval", () => {
    const cranking = advance(coldSystems(), 19, start);
    const released = releaseStarter(cranking);
    expect(released).toMatchObject({
      engine: { kind: "stopped", reason: "released" }, engineRpm: 0, flowLph: 0,
      controls: { ...start, ignition: "run" }, batteryAh: cranking.batteryAh, fuelL: cranking.fuelL,
    });
    expect(stepSystems(cranking, { ignition: "run" }).state.engine).toEqual(released.engine);
    expect(advance(released, 20).engine.kind).toBe("stopped");
    expect(advance(released, 19, start).engine.kind).toBe("cranking");
    expect(advance(released, 20, start).engine.kind).toBe("running");
  });

  it.each([0, 19])("requires a new press after losing power at tick %i", ticks => {
    const unpowered = stepSystems(advance(coldSystems(), ticks, start), { ...start, battery: false });
    expect(unpowered).toMatchObject({
      poweredFraction: 0, state: { engine: { kind: "stopped", reason: "no-power" }, engineRpm: 0 },
    });
    const restored = advance(unpowered.state, 21, { battery: true });
    expect(restored).toMatchObject({ engineRpm: 0, busV: 24, fuelL: unpowered.state.fuelL });
    expect(advance(releaseStarter(restored), 20, start).engine.kind).toBe("running");
  });

  it("does not let a closed valve or an interrupted mixture count toward 20 good intervals", () => {
    const held = advance(coldSystems(), 20, { ...start, fuelValve: false });
    expect(held).toMatchObject({
      engine: { kind: "cranking", reason: "valve-closed", fueledTicks: 0 }, fuelL: 80, flowLph: 0,
    });
    const interrupted = stepSystems(advance(held, 19, { fuelValve: true }), { mixture: "cutoff" }).state;
    expect(interrupted.engine).toMatchObject({ ticks: 40, fueledTicks: 0, reason: "mixture-cutoff" });
    const last = advance(interrupted, 19, { mixture: "run" });
    expect(last.engine).toMatchObject({ ticks: 59, fueledTicks: 19 });
    expect(stepSystems(last).state.engine.kind).toBe("running");
  });

  it("times out at 3 s and rejects another 20 good ticks until release", () => {
    const timeout = advance(coldSystems(), 60, { ...start, mixture: "cutoff" });
    expect(timeout).toMatchObject({
      engine: { kind: "stopped", reason: "timeout" }, engineRpm: 0, fuelL: 80, busV: 24,
    });
    expect(timeout.batteryAh).toBeCloseTo(8 - 94 * 3 / 3600, 11);
    const held = advance(timeout, 20, { mixture: "run" });
    expect(held.engine).toEqual(timeout.engine);
    expect(held.fuelL).toBe(80);
    expect(timeout.batteryAh - held.batteryAh).toBeCloseTo(4 / 3600, 11);
    expect(advance(releaseStarter(held), 20, start).engine.kind).toBe("running");
  });

  it.each([
    [{ ignition: "off" }, "ignition-off"],
    [{ ignition: "start", mixture: "cutoff" }, "mixture-cutoff"],
    [{ ignition: "start", fuelValve: false }, "valve-closed"],
  ] as const)("stops drive immediately for %o and cannot restart on restoration", (change, reason) => {
    const running = runningSystems();
    const shutdown = stepSystems(running, { ...change, throttle: 0.5 });
    expect(shutdown).toMatchObject({
      drive: 0, state: { engine: { kind: "stopped", reason }, engineRpm: 0, flowLph: 0, oilPsi: 0,
        fuelL: running.fuelL, busV: 24, avionicsPowered: true },
    });
    const restored = advance(shutdown.state, 22, {
      ...start, ignition: change.ignition === "off" ? "run" : "start",
    });
    expect(restored.engine.kind).toBe("stopped");
    expect(advance(releaseStarter(restored), 20, start).engine.kind).toBe("running");
  });
});

describe("separate buses, motor travel and mechanical targets", () => {
  it("survives isolation, retains switch positions and resumes travel from its physical angle", () => {
    const moving = advance(runningSystems({ fuelL: 72 }), 12, { throttle: 0.5, flapsDeg: 20 });
    expect(moving.flapsDeg).toBe(3);
    const isolated = stepSystems(moving, { battery: false });
    expect(isolated).toMatchObject({
      poweredFraction: 0, drive: 0.5, state: {
        engineRpm: 1650, flowLph: 18, oilPsi: 55, batteryAh: 8,
        busV: 0, alternatorWarning: null, mainPowered: false, avionicsPowered: false, flapsDeg: 3,
        controls: { avionics: true, alternator: true, flapsDeg: 20 },
      },
    });
    const dark = advance(isolated.state, 1187);
    expect(dark.fuelL).toBeCloseTo(71.7, 10);
    expect(dark.flapsDeg).toBe(3);
    const restored = advance(dark, 28, { battery: true, avionics: false, flapsDeg: 10 });
    expect(restored).toMatchObject({ mainPowered: true, busV: 28, avionicsPowered: false, flapsDeg: 10 });
    expect(advance(restored, 42, { flapsDeg: 0 }).flapsDeg).toBe(0);
  });

  it("draws actual loads on alternator failure, then recharges only once with generation restored", () => {
    const failed = stepSystems(runningSystems(), { flapsDeg: 10 }, { alternatorFailed: true }).state;
    expect(failed).toMatchObject({ engineRpm: 750, busV: 24, alternatorWarning: true, avionicsPowered: true });
    const extended = advance(failed, 40);
    expect(8 - extended.batteryAh).toBeCloseTo((40 * 14 + 10) / 72000, 11);
    const quiet = stepSystems(extended, { avionics: false, alternator: false }, { alternatorFailed: false }).state;
    expect(extended.batteryAh - quiet.batteryAh).toBeCloseTo(4 / 72000, 11);
    const restored = stepSystems(quiet, { alternator: true }).state;
    expect(restored).toMatchObject({ busV: 28, alternatorWarning: false });
    expect(restored.batteryAh - quiet.batteryAh).toBeCloseTo(2 / 72000, 11);
  });
});

describe("depletion within the 50 ms interval", () => {
  it.each([0.13, 0.3, 0.7, 0.9])("delivers exactly 5 s at throttle %f without a spurious running tick", throttle => {
    const initial = runningSystems({ fuelL: (6 + 24 * throttle) * 100 / 72000 });
    const final = stepSystems(advance(initial, 99, { throttle }));
    expect(final).toMatchObject({
      drive: throttle, fuelDepletedAt: 1, state: { fuelL: 0, engine: { kind: "stopped", reason: "empty-tank" } },
    });
    expect(stepSystems(final.state).drive).toBe(0);
  });

  it("cannot borrow power to finish starting and burns only the fueled crank portion", () => {
    const penultimate = advance(coldSystems({ batteryAh: 94 * 19.5 / 72000 }), 19, start);
    const final = stepSystems(penultimate);
    expect(final).toMatchObject({
      batteryDepletedAt: 0.5, poweredFraction: 0.5, fuelDepletedAt: null, drive: 0,
      state: { batteryAh: 0, busV: 0, engine: { kind: "stopped", reason: "no-power" } },
    });
    expect(final.state.fuelL).toBeCloseTo(80 - 6 * 19.5 / 72000, 12);
    expect(advance(releaseStarter(final.state), 20, start).engineRpm).toBe(0);
  });

  it("can use exactly twenty intervals of battery, but cannot keep cranking on nineteen", () => {
    for (const ticks of [19, 20]) {
      const s = advance(coldSystems({ batteryAh: 94 * ticks / 72000 }), ticks, start);
      expect(s.batteryAh).toBe(0);
      expect(s.engine.kind).toBe(ticks === 19 ? "stopped" : "running");
      expect(s.busV).toBe(ticks === 19 ? 0 : 28);
    }
  });

  it.each([0, 0.5, 1])("cannot start with fuel for just 19 + %f intervals", fraction => {
    const held = advance(coldSystems({ fuelL: 6 * (19 + fraction) / 72000 }), 19, start);
    const last = stepSystems(held);
    expect(last.fuelDepletedAt).toBe(fraction || null);
    expect(last.state).toMatchObject({
      fuelL: 0, flowLph: 0, engine: { kind: "cranking", fueledTicks: 0, reason: "empty-tank" },
    });
    expect(advance(last.state, 40).engine).toMatchObject({ kind: "stopped", reason: "timeout" });
  });

  it("changes sources when fuel runs out in motion, accounts for partial charge and stops flaps on loss", () => {
    // First half generates 2 A. Its 1 A-tick of charge plus the initial 2.5
    // then carry the avionics and flap motor at 14 A for a quarter tick.
    const first = runningSystems({ fuelL: 15 / 72000, batteryAh: 2.5 / 72000 });
    const end = stepSystems(first, { throttle: 1, flapsDeg: 10 });
    expect(end).toMatchObject({
      fuelDepletedAt: 0.5, batteryDepletedAt: 0.75, poweredFraction: 0.75, drive: 0,
      state: { engine: { kind: "stopped", reason: "empty-tank" }, busV: 0,
        flapsDeg: 0.1875, batteryAh: 0, fuelL: 0 },
    });
    const still = stepSystems(end.state);
    expect(still).toMatchObject({
      fuelDepletedAt: null, batteryDepletedAt: null, poweredFraction: 0, drive: 0, state: end.state,
    });
  });

  it("resumes a partially powered motor and stops billing its 4 A at the detent", () => {
    const partial = stepSystems(runningSystems({ batteryAh: 7 / 72000 }), { alternator: false, flapsDeg: 10 });
    expect(partial).toMatchObject({ poweredFraction: 0.5, state: { engineRpm: 750, busV: 0, flapsDeg: 0.125 } });
    const after = advance(partial.state, 39, { alternator: true });
    expect(after.flapsDeg).toBe(9.875);
    const atDetent = stepSystems(after, { alternator: false }).state;
    expect(atDetent).toMatchObject({ flapsDeg: 10, busV: 24 });
    expect(after.batteryAh - atDetent.batteryAh).toBeCloseTo((10 + 4 / 2) / 72000, 12);
  });
});

it("rejects unsupported stores, unsafe units, invalid detents and malformed inputs before advancing", () => {
  expect(() => runningSystems({ fuelL: 0 })).toThrow();
  expect(() => coldSystems({ fuelL: 81 })).toThrow();
  expect(() => coldSystems({ batteryAh: -1 })).toThrow();
  expect(() => coldSystems({ batteryAh: 8.1 })).toThrow();
  const s = runningSystems();
  for (const change of [
    { throttle: -0.1 }, { throttle: 50 }, { throttle: NaN }, { throttle: Infinity },
    { flapsDeg: 15 }, { ignition: "both" }, { fuelL: 78 }, { alternator: "off" },
  ]) expect(() => stepSystems(s, change as Partial<SystemsControls>)).toThrow();
  const fault = { alternatorFailed: true };
  const state = stepSystems(s, {}, fault).state;
  fault.alternatorFailed = false;
  expect(state.faults.alternatorFailed).toBe(true);
  expect(Object.isFrozen(state.controls)).toBe(true);
  expect(s).toEqual(runningSystems());
});

it("leaves a detached checkpoint untouched and spends nothing while isolated and stopped", () => {
  const checkpoint = structuredClone(coldSystems({ batteryAh: 3.14, fuelL: 18.887 }));
  expect(stepSystems(checkpoint).state).toEqual(checkpoint);
  expect(Object.isFrozen(checkpoint.engine)).toBe(false);
  const held = structuredClone(advance(checkpoint, 20, start));
  expect(releaseStarter(held).controls.ignition).toBe("run");
  expect(held.controls.ignition).toBe("start");
  expect(Object.isFrozen(held.faults)).toBe(false);
});
