import { expect, it } from "vitest";
import { checkpoint, createSession, fork, frame, parked, pause, resume, type Model, type Session } from "../session";
import { runningSystems, stepSystems, type TrainerSystems } from "../systems";
import { observeAir, stepAir, type AirState } from ".";
import { calm, cruise, neutral } from "./bench";

type World = { air: AirState; systems: TrainerSystems };
const climb: Model<World> = {
  ...parked, content: "climb-test",
  world: { air: { ...cruise, pitchDeg: 6.980512, pathDeg: 4 }, systems: runningSystems({ fuelL: 72 }) },
  change(w) {
    const { drive, state } = stepSystems(w.systems, { throttle: 0.840696 });
    const settings = { ...neutral, drive, trim: 0.578245, flapsDeg: w.systems.flapsDeg };
    const next = stepAir(w.air, settings, calm);
    if (next.kind !== "airborne") return { world: w, suspend: true };
    return { world: { air: next.sample, systems: state } };
  },
};

function run(initial: Session<World>, startMs: number, durationMs: number, frameMs: number) {
  let s = resume(initial, startMs);
  for (let elapsed = frameMs; elapsed < durationMs; elapsed += frameMs) s = frame(s, startMs + elapsed);
  return frame(s, startMs + durationMs);
}

it("preserves one minute of climb and fuel across frames, a pause and a branch retry", () => {
  const initial = createSession("A", climb);
  const direct = run(initial, 0, 60_000, 250);
  expect(direct.tick).toBe(1200);
  expect(direct.world!.air.positionM[2]).toBeCloseTo(1072.262638, 5);
  expect(direct.world!.systems.fuelL).toBeCloseTo(72 - (6 + 24 * 0.840696) / 60, 9);
  const paused = pause(run(initial, 0, 12_500, 17), "typing");
  expect(paused.tick).toBe(250);
  const point = checkpoint(paused)!;
  expect(frame(paused, 112_500)).toBe(paused);
  const resumed = run(paused, 112_500, 47_500, 1000 / 60);
  const retry = run(fork(pause(resumed), point)!, 0, 47_500, 125);
  expect(retry.branch).toBe(1);
  for (const s of [resumed, retry]) {
    expect(s.tick).toBe(1200);
    expect(s.world).toEqual(direct.world);
  }
});

it("spends no fuel or distance on lag or rejected motion", () => {
  const lag = frame(resume(createSession("B", climb), 0), 250.001);
  expect(lag.reason).toBe("lag");
  expect(lag.world).toBe(climb.world);
  const world = { ...climb.world, air: { ...climb.world.air, bankDeg: 31 } };
  const stopped = run(createSession("C", { ...climb, world }), 0, 250, 250);
  expect(stopped.tick).toBe(1);
  expect(stopped.reason).toBe("conflict");
  expect(stopped.world).toBe(world);
});

it("uses delivered drive even under a full throttle command with insufficient fuel", () => {
  const engine = stepSystems(runningSystems({ fuelL: 0.0001 }), { throttle: 1 });
  expect(engine.fuelDepletedAt).toBeCloseTo(0.24, 8);
  expect(engine.drive).toBe(0);
  const next = stepAir(cruise, { ...neutral, drive: engine.drive }, calm);
  expect(next).toMatchObject({ kind: "airborne", sample: { airspeedMps: 44.95 } });
});

it("keeps the selector distinct from moving flaps and checks the combined candidate before committing", () => {
  const old = runningSystems();
  const engine = stepSystems(old, { throttle: 0.5, flapsDeg: 20 });
  const controls = { ...neutral, drive: engine.drive, flapsDeg: old.flapsDeg };
  const next = stepAir(cruise, controls, calm);
  if (next.kind !== "airborne") throw new Error(next.kind);
  expect(next.sample.airspeedMps).toBe(45);
  expect(engine.state.flapsDeg).toBe(0.25);
  expect(observeAir(next.sample, { ...controls, flapsDeg: engine.state.flapsDeg }, calm)).toMatchObject({
    kind: "unsupported", reason: "airspeed",
  });
});
