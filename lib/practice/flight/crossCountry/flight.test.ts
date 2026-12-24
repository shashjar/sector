import { expect, it } from "vitest";
import { control } from "../inboundPhase/replay";
import { checkpoint, fork, pause, resume } from "../session";
import { centerWords, observeCrossCountry, practiceCrossCountry, reviewCrossCountry, type Trial } from ".";
import { copperField, globalPoint, localPoint } from "./copper/field";
import { Pilot } from "./replay";

// An independent running total using the authored idle and power rates,
// not the displayed flow or the model's fuel delta. Check every 50 ms
// across both handoffs, fractional touchdown and the parked switches.
function audited(trial: Trial) {
  const p = new Pilot(trial);
  let liters = 72, distanceM = 0, last = p.world.log.now;
  p.afterStep = ({ active, log }, tick) => {
    const a = active.stage === "alder" ? active.landing.home ?? active.landing.previous.inbound
      : active.stage === "copper" ? active.landing : active.flight;
    const s = "aircraft" in a ? a.aircraft : a.plane.vehicle.sample;
    const { indications, systems } = s;
    if (tick !== last.tick + 1 || tick !== s.tick || tick !== indications.tick || tick !== a.radio.air.tick
      || tick !== a.traffic.targets.tick || tick !== log.now.tick) throw new Error("Clock drift at " + tick);
    const [x, y] = indications.positionM;
    const step = Math.hypot(x - last.point[0], y - last.point[1]);
    if (step > 3 || Math.hypot(x - log.now.point[0], y - log.now.point[1]) > 1e-6) throw new Error("Jump at " + tick);
    distanceM += step;
    if (systems.engine.kind === "running") liters -= (6 + 24 * systems.controls.throttle) / 72_000;
    if (Math.abs(liters - systems.fuelL) > 1e-8 || log.now.fuelL !== systems.fuelL
      || Math.abs(distanceM - log.now.distanceM) > 1e-6) throw new Error("Energy or distance mismatch at " + tick);
    last = log.now;
  };
  return p;
}

it("flies the planned legs to Alder Bend, stops at Echo and shuts down on the actual West ramp", () => {
  const p = audited("normal");
  p.viaduct();
  const { now } = p.world.log;
  expect(now.point).toEqual([-14816, -5712]);
  expect(now.fuelL).toBeCloseTo(71.4, 9);
  expect(p.transit.radio.transfer).toMatchObject({ destination: "alder", tick: 2284, acknowledged: 2390 });
  const stale = p.say(centerWords.repeat);
  const prior = p.transit.radio.air.origin;
  p.continue();
  expect(p.alder.previous.inbound.radio.air.origin).toBe(prior);
  expect(p.alder.previous.inbound.radio.tower.ledger).toHaveLength(0);
  expect(p.alder.previous.inbound.traffic.targets.shapes[1].positionM[0]).toBe(-14816 + (p.tick - 1030) * 2.25);
  p.run(0, stale);
  p.quarry();
  expect(p.seat.ground.busy).toBe(false);
  p.echo();
  p.west();
  p.shutdown();
  const { center, navigation, home, arrival, copper, unresolved } = reviewCrossCountry(p.world);
  expect(p.session.status).toBe("paused");
  expect(unresolved).toEqual([]);
  expect(copper).toBeNull();
  expect(center.information[0]).toEqual({ destination: "alder", issuedAt: 0, firstHeard: 424, firstCopy: 2101 });
  expect(navigation.legs.map(leg => [leg.fix, leg.status])).toEqual([["viaduct", "within"], ["quarry", "within"]]);
  expect(navigation.legs[1].observed?.distanceNm).toBeCloseTo(5.34947, 4);
  expect(navigation.legs[1].observed?.minutes).toBeCloseTo(3.75667, 4);
  expect(navigation.legs[1].observed?.fuelL).toBeCloseTo(.820897, 5);
  expect(arrival?.permissions.map(x => x.state)).toEqual(["open", "issued", "heard", "acknowledged", "used"]);
  expect(home?.authorized).toMatchObject([{ delivery: "received", acknowledged: true, next: 3 }]);
  expect(home).toMatchObject({ end: "secured", exit: "E", engine: "stopped" });
  expect(navigation.last.point[0]).toBeCloseTo(-600, 6);
  expect(navigation.last.point[1]).toBeCloseTo(-260, 6);
  expect(navigation.last.fuelL).toBeCloseTo(67.489593, 5);
}, 60_000);

it("revises the plan on the heard closure, flies two measured legs and stops at the Copper stand", () => {
  const p = audited("closure");
  p.viaduct();
  expect(p.transit.radio.transfer).toBeNull();
  expect(p.seat.ground.copies[0].notes.code).toBe("Bravo");
  const origin = p.transit.radio.air.origin;
  p.divert(true);
  expect(p.seat.ground.copies.map(x => x.notes.code)).toEqual(["Alfa"]);
  expect(p.transit.radio.transfer).toMatchObject({ destination: "copper", tick: 7256, acknowledged: 7356 });
  p.mill();
  expect(p.copper.radio.air.origin).toBe(origin);
  expect(p.copper.radio.grant).toBeNull();
  expect(p.seat.ground.copies.map(x => x.notes.code)).toEqual(["Alfa"]);
  expect(p.copper.radio.air.tick).toBe(p.tick);
  p.lima();
  p.lake();
  p.shutdown();
  const { navigation, center, copper, arrival, home, unresolved, decision } = reviewCrossCountry(p.world);
  expect(p.session.status).toBe("paused");
  expect(unresolved).toEqual([]);
  expect(home).toBeNull();
  expect(arrival).toBeNull();
  expect(decision?.tick).toBe(2400);
  expect(center.handoffs.map(row => row.destination)).toEqual(["copper"]);
  expect(center.history.map(row => row.magnetic)).toEqual([177, 180, null]);
  expect(center.copies.map(page => page.destination)).toEqual(["alder", "copper"]);
  expect(center.information).toEqual([
    { destination: "alder", issuedAt: 0, firstHeard: 424, firstCopy: null },
    { destination: "alder", issuedAt: 1200, firstHeard: 1392, firstCopy: 2101 },
    { destination: "alder", issuedAt: 4800, firstHeard: null, firstCopy: null },
    { destination: "copper", issuedAt: 0, firstHeard: 7408, firstCopy: 11601 },
  ]);
  expect(navigation.legs.map(leg => leg.status)).toEqual(["within", "discontinued", "within", "within"]);
  const [, , fork, mill] = navigation.legs;
  expect(fork.from.tick).toBe(2400);
  expect(fork.missNm).toBeCloseTo(.118447, 5);
  expect(fork.observed?.distanceNm).toBeCloseTo(11.90559, 4);
  expect(fork.observed?.minutes).toBeCloseTo(8.17, 5);
  expect(fork.observed?.fuelL).toBeCloseTo(2.43826, 4);
  expect(mill.observed?.distanceNm).toBeCloseTo(7.07054, 4);
  expect(mill.observed?.fuelL).toBeCloseTo(1.20351, 4);
  expect(navigation.estimates.filter(e => e.fix === "southFork").map(e => e.tick)).toEqual([2400, 3850]);
  expect(navigation.marks.at(-1)).toMatchObject({ tick: 12000, seen: false });
  expect(copper?.landingAt).toBeLessThan(copper!.touchdown!.tick);
  expect(copper?.touchdown?.xM).toBeGreaterThan(600);
  expect(copper?.touchdown?.xM).toBeLessThan(700);
  expect(copper?.stoppedAt).toBeLessThan(copper!.taxiAt!);
  expect(copper?.taxiAt).toBeLessThan(copper!.parkedAt!);
  expect(copper?.end).toBe("secured");
  const [east, north] = localPoint(navigation.last.point);
  expect(east).toBeCloseTo(-460, 6);
  expect(north).toBeCloseTo(-220, 6);
  expect(navigation.last.point).toEqual(globalPoint(copperField.lima.stand));
  expect(navigation.last.fuelL).toBeCloseTo(64.553395, 5);
}, 60_000);

it("lets a pilot miss the fork, then fly the leg differently without copying the first attempt", () => {
  const p = new Pilot("closure");
  p.viaduct();
  const point = checkpoint(p.session)!;
  const stale = p.say(centerWords.divert);
  expect(practiceCrossCountry(p.world)).toBeTruthy();
  p.divert();
  p.run(500);
  const result = reviewCrossCountry(p.world);
  expect(result.navigation.legs[2].status).toBe("missed");
  expect(result.navigation.legs[2].missNm).toBeCloseTo(.613, 2);
  expect(result.navigation.legs[2].observed?.minutes).toBeGreaterThan(8);
  expect(result.navigation.estimates.at(-1)?.observed).toBeNull();
  expect(result.unresolved).toContain("A checkpoint was outside the measured pass window.");
  expect(practiceCrossCountry(p.world)).toBeNull();
  p.session = resume(fork(pause(p.session), point)!, 0);
  p.run(1, stale);
  expect(p.transit.radio.pilot).toBeNull();
  expect(p.world.log.plan.destination).toBe("alder");
  expect(p.world.log.now.fuelL).toBeCloseTo(71.39975, 8);
  expect(p.seat.ground.copies.map(c => c.notes.code)).toEqual(["Bravo"]);
  expect(JSON.stringify(observeCrossCountry(p.world).trip)).not.toMatch(/closest|transfer|missNm|observed|rangeM|issuedAt|firstHeard/);
}, 30_000);

it.each(["alder", "copper"])("releases a held glance at %s entry even when release arrives after the handoff", destination => {
  const p = new Pilot();
  p.viaduct();
  if (destination === "copper") {
    p.divert();
    p.run(1, { kind: "course", magnetic: null });
  }
  p.tune(destination === "copper" ? "118.650" : "119.850");
  p.run(1, control({ kind: "hold", control: "transmit", value: 1 }));
  p.run(1, { kind: "arrival" });
  expect(p.transit.plane.manual.ptt).toBe(true);
  expect(p.seat.notice).toMatch(/Transmit.*pause/);
  const handoff = p.transit.radio.transfer;
  if (destination === "alder") p.run(1, control({ kind: "release", control: "transmit" }));
  else p.session = resume(pause(p.session), 0);
  expect(p.transit.plane.manual.ptt).toBe(false);
  p.run(1, control({ kind: "hold", control: "look", value: 1 }));
  expect(p.transit.plane.look).toBe(1);
  expect(p.transit.radio.transfer).toBe(handoff);
  const { manual, vehicle } = p.transit.plane;
  p.run(1, { kind: "arrival" }, control({ kind: "release", control: "look" }));
  const plane = destination === "copper" ? p.copper.plane : p.alder.previous.inbound.plane;
  expect(plane.look).toBe(0);
  expect(plane.manual).toEqual(manual);
  expect(plane.vehicle.sample.tick).toBe(vehicle.sample.tick + 1);
  expect(plane.vehicle.sample.systems.controls).toEqual(vehicle.sample.systems.controls);
}, 30_000);

it("requires a deliberate takeover, the correct transmitter and a completed Center call", () => {
  const p = new Pilot();
  p.run(1, { kind: "arrival" });
  expect(p.transit.radio.transfer).toBeNull();
  p.viaduct();
  p.run(1, { kind: "arrival" });
  expect(p.seat.notice).toMatch(/transmitter/);
  p.tune("119.850");
  p.run(1, { kind: "course", magnetic: 357 }, { kind: "arrival" });
  expect(p.transit.course).toBe(357);
  expect(p.seat.notice).toMatch(/Take control/);
  p.run(1, control({ kind: "hold", control: "roll", value: .1 }));
  expect(p.transit.course).toBeNull();
  expect(p.transit.history.at(-1)?.reason).toBe("manual");
  p.run(1, { kind: "arrival" });
  expect(p.seat.notice).toMatch(/Take control/);
  p.run(1, control({ kind: "release", control: "roll" }));
  p.run(1, { kind: "arrival" }, { kind: "guide", leg: "quarry" });
  expect(p.alder.previous.inbound.guide).toBe("off");
}, 20_000);
