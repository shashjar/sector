import { beforeAll, expect, it } from "vitest";
import { acknowledge, checkAction, clearances, consume, deliver, G1, issue } from "../clearances";
import { field } from "../fixtures/localLesson";
import { changeGround, groundWords, observeGround } from "../ground";
import { advance, type Home } from "../homePhase/state";
import { moveTraffic } from "../inboundPhase/traffic";
import { atWest } from "../parking/stand";
import type { RampCommand } from "../rampPhase";
import { beginTurnaround, changeTurnaround, observeTurnaround, readyAtBravo, releaseTurnaround, type Bravo } from "./ground";
import { bravoWitness, westWitness } from "./ground.witness";

let west: Home;
let bravo: Bravo;
let onPad: Bravo;
let crossing: Bravo;
let start: Bravo;

function begin(home: Home) {
  const w = beginTurnaround(home, "home", home.aircraft.tick + 1);
  if (typeof w === "string") throw new Error(w);
  return w;
}

const draw = () => { throw new Error("Unexpected random draw"); };
function command(w: Bravo, command: RampCommand) {
  return changeTurnaround(w, { source: "pilot", command }, w.ramp.track.tick + 1, draw).world;
}
function step(w: Bravo) {
  return changeTurnaround(w, { source: "step" }, w.ramp.track.tick + 1, draw).world;
}

// One cruise → Echo → West trace feeds both normal and damaged handoffs.
// Audit the taxi independently on every committed 50 ms sample.
beforeAll(() => {
  west = westWitness();
  start = begin(west);
  let { tick, surface, systems: { fuelL } } = west.aircraft;
  let x = west.traffic.targets.shapes[1].positionM[0];
  bravo = bravoWitness("pattern", west, w => {
    const { track, station, instruments, airplane } = w.ramp;
    const { targets } = w.traffic;
    ++tick;
    if (tick !== track.tick || tick !== station.air.tick || tick !== targets.tick || tick !== instruments.tick) {
      throw new Error("Clocks differ at " + tick);
    }
    x += 2.25; // 45 m/s eastbound
    const s = track.aircraft;
    if (targets.shapes[1].positionM[0] !== x || Math.hypot(s.eastM - surface.eastM, s.northM - surface.northM) > .200001) {
      throw new Error("Position jump at " + tick);
    }
    surface = s;
    fuelL -= (6 + 24 * airplane.systems.controls.throttle) / 72000;
    if (Math.abs(fuelL - airplane.systems.fuelL) > 1e-8) throw new Error("Energy mismatch at " + tick);
    if (tick === 24322) crossing = w;
    if (tick === 29564) onPad = w;
  });
}, 60_000);

it("keeps the aircraft, prior traffic, pilot history and actuator travel while starting a new Ground turn", () => {
  const { aircraft, radio, traffic } = west;
  const { ramp } = start;
  const { station } = ramp;
  expect(aircraft.tick).toBe(21085);
  expect(ramp.airplane.systems).toBe(aircraft.systems);
  expect(beginTurnaround({ ...west, look: -1 }, "pattern", aircraft.tick + 1)).toMatchObject({ ramp: { airplane: { look: 0 } } });
  expect(ramp.airplane.manual.trim).toBe(aircraft.trim);
  expect(aircraft.trim).toBeCloseTo(.542141744);
  expect(ramp.track.aircraft).toBe(aircraft.surface);
  expect(ramp.instruments).toBe(aircraft.indications);
  expect(station.air).toBe(radio.air);
  expect(station.captions).toBe(radio.captions);
  expect(station.notes).toBe(radio.notes);
  expect(station.ground.heard).toBe(radio.ground.heard);
  expect(station.ground.copies).toBe(radio.ground.copies);
  expect(station.ground.journal).toEqual(expect.arrayContaining([...radio.ground.journal]));
  expect(station.ground.journal.some(row => row.text.startsWith("Taxi to West ramp via Echo"))).toBe(true);
  expect(station.ground.turn.sequence).toBe(radio.turn.sequence + 1);
  expect(station.ground.ledger).toEqual([]);
  expect(observeTurnaround(start)).toMatchObject({ cue: null, phase: "ramp", ground: { position: "park" } });
  expect(observeTurnaround(start).targets).toBe(traffic.targets);
  expect(command(start, { kind: "call", text: "N734KT", turn: radio.turn }).ramp.station).toBe(station);
  expect(command(start, { kind: "readyStudy" })).toBe(start);
  const first = step(start);
  expect(first.ramp.station.ground.position).toBe("park");
  expect(first.ramp.airplane.systems.flapsDeg).toBe(20);
  const moving = step(command(first, {
    kind: "control", frame: { source: "activation", actions: [{ kind: "set", control: "flapsDeg", value: 0 }] },
  }));
  expect(moving.ramp.airplane.systems.controls.flapsDeg).toBe(0);
  expect(moving.ramp.airplane.systems.flapsDeg).toBeGreaterThan(19);
  expect(moving.ramp.airplane.systems.flapsDeg).toBeLessThan(20);
  expect(releaseTurnaround(moving).ramp.airplane.systems).toBe(moving.ramp.airplane.systems);
});

it("replays a new readback, the full 18 crossing and a stationary run-up before the limiting hold", () => {
  const { track, events, station, airplane, runupReview } = bravo.ramp;
  expect(track).toMatchObject({ tick: 30307, leg: "b", passage: { revision: "G1", cleared: true } });
  expect(track.aircraft.northM).toBeCloseTo(-69.815926536, 8);
  expect(airplane.systems.fuelL).toBeCloseTo(66.395993406, 8);
  expect(events.at(-1)).toMatchObject({ tick: 30306, kind: "hold", place: "b27" });
  expect(station.air.pending[0].transmission).toBe(station.ground.pending.atis);
  expect(station.ground.journal.findLast(line => line.source === "ground")?.text).toBe(groundWords.G1);
  expect(station.ground.journal.findLast(line => line.source === "pilot")?.text).toBe(
    "Runway 27 via Alpha, cross 18 at Alpha, Bravo, hold short of runway 27, N734KT.");
  expect(station.air.lastId.other).toBe(west.radio.air.lastId.other! + 1);
  expect(station.air.lastId.pilot).toBeGreaterThan(west.radio.air.lastId.pilot!);
  expect(crossing.ramp.track.aircraft.eastM).toBeCloseTo(-62, 8);
  expect(crossing.ramp.station.ground.ledger[0].next).toBe(1);
  expect(events.find(e => e.kind === "tail-clear")).toMatchObject({ tick: 24964, place: "a18e" });
  expect(onPad.ramp.track.aircraft.northM).toBeCloseTo(-150.015926536, 8);
  expect(onPad.ramp.track.aircraft.eastM - onPad.traffic.targets.shapes[0].positionM[0] - 10.8).toBeCloseTo(5.2);
  expect(runupReview).toMatchObject({ decision: "continue", incomplete: false });
  expect(checkAction(station.ground.ledger, G1, G1.actions[4])).toBe("restricted");
  expect(readyAtBravo(bravo)).toBe(true);
});

it("rejects early, moving, held, mismatched, interrupted, partially consumed or already secured arrivals", () => {
  const { radio, aircraft, sheet } = west;
  const { surface } = aircraft;
  const [row] = radio.route.ledger;
  for (const change of [
    { end: "stopped-early" }, { end: "secured" }, { phase: "foxtrot" }, { exit: null },
    { brakeHeld: true }, { sheet: null }, { sheet: { ...sheet!, interrupted: true } },
    { sheet: { ...sheet!, marks: ["verified", null, null] } },
    { aircraft: { ...aircraft, surface: { ...surface, speedMps: .001 } } },
    { aircraft: { ...aircraft, surface: { ...surface, eastM: -599.8999 } } },
    { aircraft: { ...aircraft, surface: { ...surface, headingTrueDeg: 90.051 } } },
    { radio: { ...radio, route: { ...radio.route, readback: radio.route.heard } } },
    { radio: { ...radio, route: { ...radio.route, ledger: [{ ...row, next: 2 }] } } },
    { radio: { ...radio, route: { ...radio.route, ledger: [{ ...row, delivery: "partial" }] } } },
    { radio: { ...radio, air: { ...radio.air, tick: radio.air.tick - 1 } } },
    { radio: { ...radio, ground: { ...radio.ground, weather: { ...radio.ground.weather, runway: null } } } },
    { aircraft: { ...aircraft, weather: { ...aircraft.weather, observation: { ...aircraft.weather.observation, wind: null } } } },
    { traffic: { ...west.traffic, exit: "E" } },
  ] satisfies Partial<Home>[]) {
    expect(typeof beginTurnaround({ ...west, ...change }, "home", aircraft.tick + 1)).toBe("string");
  }
  expect(typeof beginTurnaround(west, "pattern", aircraft.tick)).toBe("string");
  expect(atWest({ ...surface, northM: -260.09999 })).toBe(true);
});

it("accepts the corresponding Delta ledger only when the leader stayed on Echo", () => {
  // Isolated authority boundary, distinct from the flown Echo trace.
  const { inDelta } = clearances;
  const [eastM, northM] = field.points.dClear;
  const issued = issue([], inDelta, { eastM, northM, headingTrueDeg: 180, speedMps: 0 });
  let ledger = acknowledge(deliver(issued, inDelta, "received"), inDelta);
  for (const action of inDelta.actions) ledger = consume(ledger, inDelta, action);
  const { radio, aircraft } = west;
  const delta: Home = {
    ...west, planned: "D", exit: "D", radio: { ...radio, route: { ...radio.route, ledger } },
  };
  expect(typeof beginTurnaround(delta, "home", aircraft.tick + 1)).toBe("string");
  const traffic = moveTraffic({ ...west.traffic, exit: "E" }, aircraft.tick, aircraft.weather);
  expect(begin({ ...delta, traffic }).ramp.track.aircraft).toBe(aircraft.surface);
});

it("keeps an in-progress ATIS exactly once, refuses a cloned or missing slot and cannot rescue a lost word", () => {
  let home = west;
  while (home.aircraft.tick < 21151) home = advance(home, home.aircraft.tick + 1);
  const { radio, aircraft } = home;
  const [slot] = radio.air.pending;
  const next = begin(home);
  expect(next.ramp.station.air.pending[0]).toBe(slot);
  expect(slot.transmission).toBe(radio.ground.pending.atis);
  for (const pending of [[], [{ ...slot, transmission: { ...slot.transmission } }], [slot, slot]]) {
    const bad = { ...home, radio: { ...radio, air: { ...radio.air, pending } } };
    expect(typeof beginTurnaround(bad, "pattern", aircraft.tick + 1)).toBe("string");
  }
  function finish(w: Bravo) {
    while (w.ramp.track.tick < slot.end - 1) w = step(w);
    return w.ramp.station.ground;
  }
  const full = finish(next);
  expect(full.heard?.id).toBe(slot.transmission.id);
  expect(full.journal.filter(row => row.id === slot.transmission.id)).toHaveLength(1);
  const muted = command(next, { kind: "com", action: { kind: "monitor", com: 2, on: false } });
  const clipped = finish(command(step(muted), { kind: "com", action: { kind: "monitor", com: 2, on: true } }));
  expect(clipped.heard).toBe(radio.ground.heard);
  expect(clipped.journal.at(-1)).toMatchObject({ id: slot.transmission.id, partial: true });
});

it("never revives prior G1 or the consumed landing route and gives the new visit a bounded record", () => {
  const { radio, aircraft } = west;
  const old = { source: "ground", id: 90, text: groundWords.G1, tick: 100, channelKHz: 121700 } as const;
  const ground = { ...radio.ground, journal: [old, ...radio.ground.journal] };
  const continued = begin({ ...west, radio: { ...radio, ground } });
  expect(observeTurnaround(continued).cue).toBeNull();
  const early = step(command(continued, {
    kind: "control", frame: { source: "activation", actions: [{ kind: "set", control: "throttle", value: .3 }] },
  }));
  expect(early.ramp.limit).toContain("before the ramp exchange");
  const record = continued.ramp.station.ground;
  const last = { ...record, serial: record.serialBase! + 319 };
  expect(observeGround(last).ended).toBe(false);
  const final = changeGround(last, { kind: "broadcast" }, aircraft.tick + 1);
  expect(observeGround(final).ended).toBe(true);
  expect(final.pending.atis).toBeNull();
});

it("refuses a stale target, incomplete run-up, a changed control or lost broadcast at Bravo", () => {
  const { ramp, traffic } = bravo;
  const stale = { ...traffic, targets: { ...traffic.targets, tick: traffic.targets.tick - 1 } };
  expect(readyAtBravo({ ...bravo, traffic: stale })).toBe(false);
  expect(observeTurnaround({ ...bravo, traffic: stale }).picture).toBeNull();
  expect(readyAtBravo({ ...bravo, ramp: { ...ramp, runupReview: null } })).toBe(false);
  expect(readyAtBravo({ ...bravo, ramp: { ...ramp, omittedEvents: 1 } })).toBe(false);
  expect(readyAtBravo(step(command(bravo, {
    kind: "control", frame: { source: "keyboard", actions: [{ kind: "hold", control: "brake", value: 1 }] },
  })))).toBe(false);
  expect(readyAtBravo(command(bravo, {
    kind: "control", frame: { source: "activation", actions: [{ kind: "set", control: "trim", value: .1 }] },
  }))).toBe(false);
  const station = { ...ramp.station, air: { ...ramp.station.air, pending: [] } };
  expect(readyAtBravo({ ...bravo, ramp: { ...ramp, station } })).toBe(false);
});

it("quarantines stale steps and keeps independent restrictions across both transfers", () => {
  const missed = changeTurnaround(start, { source: "step" }, start.ramp.track.tick + 2, draw);
  expect(missed.suspend).toBe(true);
  expect(missed.world.ramp.track).toBe(start.ramp.track);
  expect(missed.world.traffic).toBe(start.traffic);
  const { radio } = west;
  const hold = clearances.holdAlpha;
  const ledger = deliver(issue(radio.route.ledger, hold), hold, "received");
  const transfer = begin({ ...west, radio: { ...radio, route: { ...radio.route, ledger } } });
  expect(transfer.ramp.station.ground.ledger).toEqual([ledger.at(-1)]);
  const { ramp } = bravo;
  const { station } = ramp;
  const { ground } = station;
  const restricted = { ...ground, ledger: deliver(issue(ground.ledger, hold), hold, "received") };
  expect(readyAtBravo({ ...bravo, ramp: { ...ramp, station: { ...station, ground: restricted } } })).toBe(false);
});
