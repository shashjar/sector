import { expect, it } from "vitest";
import { Pilot } from "../../crossCountry/replay";
import { initial } from "../../pattern/fixtures";
import type { Pose } from "../../projection";
import { beginFocus, compareFocus, defaultObjective, noteFocus, validObjective, workloadLimit, type Aim } from ".";
import { reference, sample, station } from "./geometry";

function fly(p: Pilot, aim: Aim) {
  let f = beginFocus({ ...defaultObjective, aim }, p.tick);
  p.afterStep = ({ active, log }, tick) => {
    if (active.stage === "transit") {
      f = noteFocus(f, tick, { kind: "transit", destination: log.plan.destination, radio: active.flight.radio });
    } else if (active.stage === "alder") {
      const flight = active.landing.previous.inbound;
      if (flight.plane.vehicle.sample.tick === tick) f = noteFocus(f, tick, { kind: "alder", flight });
    } else {
      f = noteFocus(f, tick, { kind: "copper", flight: active.landing });
    }
  };
  return () => f;
}

it("keeps received information, a learner note, a handoff, a Tower call and traffic evidence separate", () => {
  const p = new Pilot();
  const record = fly(p, "blocks");
  p.viaduct();
  p.continue();
  p.quarry();
  p.echo();
  const { visits } = compareFocus(record());
  expect(visits).toHaveLength(1);
  expect(visits[0].work).toMatchObject({
    firstHeard: 424, firstNote: 2101, handoff: 2390, firstCall: { status: "received" },
  });
  const row = visits[0].approaches[0];
  expect(row.traffic).toEqual({ claim: "unseen", finished: 11387, supported: false });
  expect(row.samples.map(s => s.tick)).toEqual([15014, 15594, 15942]);
  expect(row.changeDeg).toBeCloseTo(0.19586, 4);
  expect(row.samples[0]).toMatchObject({ guide: "flare", flapSelectionDeg: 20, flapsDeg: 20 });
  expect(row.samples[0].indicatedPitchDeg).not.toBe(row.samples[0].pitchDeg);
  expect(row.end).toBe("contact");
  expect(row.samples.map(s => s.at)).toEqual([1, 0.5, 0.2]);
}, 60_000);

it("separates the branches and samples Copper from the runway-local air state", () => {
  const p = new Pilot("closure");
  const record = fly(p, "numbers");
  p.viaduct();
  p.divert(true);
  p.mill();
  p.lima();
  const { visits } = compareFocus(record());
  expect(visits.map(v => v.destination)).toEqual(["alder", "copper"]);
  expect(visits[0].approaches).toEqual([]);
  expect(visits[0].work).toMatchObject({ firstHeard: 424, firstNote: 2101 });
  expect(visits[1].work).toMatchObject({
    firstHeard: 7408, firstNote: 11601, handoff: 7356, firstCall: { status: "received" },
  });
  const row = visits[1].approaches[0];
  expect(row.samples.map(s => s.tick)).toEqual([27019, 27598, 27946]);
  expect(row.changeDeg).toBeCloseTo(-1.00755, 4);
  expect(row.samples.map(s => s.at)).toEqual([1, 0.5, 0.2]);
  expect(row.end).toBe("contact");
}, 60_000);

it("preserves an early go-around without filling in final or inferring movement", () => {
  const p = new Pilot();
  const record = fly(p, "blocks");
  p.viaduct();
  p.continue();
  p.run(1, { kind: "goAround" });
  expect(compareFocus(record()).visits[0].approaches).toMatchObject([{ goAround: p.tick, samples: [], changeDeg: null }]);
}, 30_000);

it("uses the fixed seated eye, excludes the glare shield, weather, off-axis and behind", () => {
  const { weather } = initial("final");
  const pose: Pose = { positionM: [673.5, 0, 8.3], headingTrueDeg: 270, pitchDeg: 0, bankDeg: 0 };
  // Blocks are 100 m ahead and 10 m below the seated eye. The numerals are behind.
  expect(reference("blocks", pose, weather)).toBeCloseTo(-5.710593, 5);
  expect(reference("numbers", pose, weather)).toBeNull();
  expect(reference("blocks", { ...pose, pitchDeg: 16 }, weather)).toBeNull();
  expect(reference("blocks", { ...pose, headingTrueDeg: 240 }, weather)).toBeNull();
  expect(reference("blocks", pose, { ...weather, view: { kind: "daylight", rangeM: 95, ceilingFtMsl: null } })).toBeNull();
  expect(reference("blocks", { ...pose, positionM: [711.498, 0, 2.462709], pitchDeg: 4.798631 }, weather))
    .toBeCloseTo(-6.522187, 5);
});

it("rejects impossible objectives and snapshots the learner’s own plan", () => {
  const o = { ...defaultObjective, workload: "w".repeat(workloadLimit) };
  const focus = beginFocus(o, 0);
  o.workload += "x";
  expect(focus.objective.workload).toHaveLength(workloadLimit);
  expect(validObjective(o)).toBe(false);
  expect(() => beginFocus({ ...defaultObjective, aim: "wheels" as Aim }, 0)).toThrow();
  expect(validObjective({ ...defaultObjective, expectation: "land" as "rise" })).toBe(false);
  expect(() => beginFocus(defaultObjective, -1)).toThrow();
});

it("accepts a crossing up to five metres past the gate and refuses missed gates", () => {
  expect(station(2752.001)).toBeUndefined();
  expect(station(2752)).toBe(1);
  expect(station(1821)).toBe(0.5);
  expect(station(1820.999)).toBeUndefined();
  expect(station(1269)).toBe(0.2);
});

it("distinguishes physical state from the handle and an unavailable or frozen indication", () => {
  const flight = initial("final");
  const { systems, indications } = flight;
  const g = indications.gauges;
  const s = sample(0.2, "blocks", {
    ...flight,
    systems: { ...systems, controls: { ...systems.controls, flapsDeg: 10 } },
    indications: { ...indications, gauges: {
      ...g, flapsDeg: { ...g.flapsDeg, value: 15 },
      pitchDeg: { ...g.pitchDeg, tick: null, value: null },
      airspeedKt: { ...g.airspeedKt, frozen: true },
    } },
  }, "off", true);
  expect(s).toMatchObject({
    flapSelectionDeg: 10, flapsDeg: 20, flapReadingDeg: 15, indicatedKt: null,
    indicatedPitchDeg: null, guide: "off", leveling: true,
  });
  expect(s.airspeedKt).toBeCloseTo(62.203, 3);
  expect(s.pitchDeg).toBeCloseTo(4.7986, 3);
});

it("starts a fresh visit at a successful turnaround and refuses stale evidence", () => {
  const p = new Pilot();
  const record = fly(p, "blocks");
  p.viaduct();
  p.continue();
  const first = record(), flight = p.alder.previous.inbound;
  const turned = noteFocus(first, p.tick + 1, { kind: "turn", reason: "Check workload on another circuit." });
  expect(noteFocus(turned, turned.tick + 1, { kind: "alder", flight })).toBe(turned);
  p.run(2);
  const second = noteFocus(turned, p.tick, { kind: "alder", flight: p.alder.previous.inbound });
  expect(second.visits[0].work.firstHeard).toBe(424);
  expect(second.visits[0].turn?.tick).toBe(turned.tick);
  expect(second.visits[1]).toMatchObject({ transit: false, work: {}, approaches: [{ circuit: 1, samples: [] }] });
  expect(first.visits[0].turn).toBeUndefined();
  expect(noteFocus(second, p.tick, { kind: "turn", reason: "duplicate" })).toBe(second);
}, 30_000);
