import { expect, it } from "vitest";
import { observeHome, reviewHome, startHome, type Phase } from "../homePhase";
import { frame, resume, stepMs, submit } from "../session";
import { scanHome } from "./home";
import { prepareCruise } from "./cruise";

it("flies the complete supplied departure to an unassisted, paused cruise", () => {
  const replay = prepareCruise("cruise");
  let next = replay.next();
  let slices = 0;
  while (!next.done) {
    slices++;
    next = replay.next();
  }
  const s = next.value;
  const v = observeHome(s.world!);
  const r = reviewHome(s.world!);
  expect(v.stage).toBe("cruise");
  if (v.stage !== "cruise") return;
  // Supplied taxi through T9404 + 8203 ordinary input/flight samples.
  expect(slices).toBeGreaterThanOrEqual(54);
  expect(s).toMatchObject({ tick: 17607, status: "paused", commands: [], branch: 0 });
  expect(v).toMatchObject({
    supplied: true, planned: null, canReturn: false,
    seat: {
      releaseAt: 13047, inFlight: true, turning: false, leveling: false,
      notebook: { marks: [], addresses: [], plan: null, climbBrief: null, skipped: null },
      ground: { busy: false }, busy: [], limitation: null,
    },
  });
  const panel = v.seat.reading.readings;
  expect(panel.headingMagDeg).toBeCloseTo(267);
  expect(panel.altitudeFtMsl).toBeCloseTo(3030, 0);
  expect(panel.airspeedKt).toBeCloseTo(85.4, 1);
  expect(Math.abs(panel.verticalFpm!)).toBeLessThan(5);
  expect(panel.fuelL).toBeCloseTo(76.465, 2);
  expect(r.tower.filter(t => t.status === "missed").every(t => t.text === null)).toBe(true);
  expect(r.tower.filter(t => t.status === "received").map(t => t.speaker)).toEqual(["You", "Tower", "You", "Tower"]);
  expect(r.arrival).toBeNull();
  expect(r.home).toBeNull();
  expect(scanHome(v).task?.id).toBe("cruise");
  const running = resume(s, 0);
  const plan = submit(running, running.ticket, { kind: "return", text: "Check the weather." }).session!;
  const planned = frame(plan, stepMs);
  const returning = observeHome(planned.world!);
  expect(returning.stage).toBe("return");
  // A written plan can also be made while climbing or turning.
  expect(scanHome(returning).task).toBeNull();
  const begin = submit(planned, planned.ticket, { kind: "inbound", trial: "normal" }).session!;
  const arrived = observeHome(frame(begin, stepMs * 2).world!);
  expect(arrived.stage).toBe("inbound");
  if (arrived.stage !== "inbound") return;
  const assistance = scanHome({
    ...arrived, seat: {
      ...arrived.seat, leveling: true, arrival: { ...arrived.seat.arrival, guide: "off", positionHelp: "between" },
    },
  });
  expect(assistance.aids).toEqual([{ type: "control", name: "Level wings" }, { type: "control", name: "Fix aid" }]);
  expect(assistance.task).toBeNull();
  // A terminal projection clears "armed" even if the guide never engaged.
  const selected = { ...arrived.seat.arrival, guide: "base", armed: true } as const;
  expect(scanHome({ ...arrived, seat: { ...arrived.seat, arrival: selected } }).aids)
    .toEqual([{ type: "armed", name: "base" }]);
  const inactive = { ...selected, armed: false };
  expect(scanHome({
    ...arrived, seat: { ...arrived.seat, arrival: inactive, limitation: "Stopped for a limitation" },
  }).aids).toEqual([]);
  expect(scanHome({
    ...arrived, seat: { ...arrived.seat, arrival: { ...inactive, landed: true } },
  }).aids).toEqual([]);

  // Project each supported after-landing phase with an existing surface sample.
  const ramp = observeHome(startHome("stand", { kind: "ready", trial: "normal" }).world!);
  if (ramp.stage !== "ramp") throw new Error("Wrong start");
  const surface = ramp.seat.surface;
  const names = (phase: Phase, end: "unsupported" | null = null) => scanHome({
    stage: "home", supplied: true, planned: "D",
    seat: {
      ...v.seat, surface, endChecks: null, motion: "taxi", inFlight: false,
      home: { phase, end, beganAt: 0, passedDelta: false, brief: null },
    },
  }).aids.map(a => a.name);
  expect(names("rollout")).toEqual(["rollout"]);
  expect(names("exit")).toEqual(["runway exit"]);
  expect(names("taxi")).toEqual(["taxi to Foxtrot"]);
  expect(names("parking")).toEqual(["taxi to stand"]);
  expect(names("braking")).toEqual(["braking"]);
  expect(names("stopped")).toEqual([]);
  expect(names("foxtrot")).toEqual([]);
  expect(names("shutdown")).toEqual([]);
  expect(names("rollout", "unsupported")).toEqual([]);
});
