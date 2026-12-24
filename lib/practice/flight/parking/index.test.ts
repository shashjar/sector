import { describe, expect, it } from "vitest";
import { clearances, readClearance } from "../clearances";
import { changeCom } from "../com";
import { observeAir } from "../dynamics";
import { forecast, from } from "../dynamics/bench";
import { startIndications } from "../indications";
import { stepSystems } from "../systems";
import { field, routes, trainer } from "../fixtures/localLesson";
import { stepSurface, surfaceAt } from "../surface";
import { acceptTouchdown, beginParking, decide, observeParking, type Command, type Parking } from ".";
import { practiceTouchdown } from "./fixture";
import { followTrace, plans, stoppedExit } from "./motion";
import type { Switch } from "./shutdown";

const run = (s: Parking, ...commands: Command[]) => commands.reduce(decide, s);
const move = (s: Parking, ...controls: Switch[]) => controls.reduce((state, control) => decide(state, { kind: "switch", control }), s);
const check = (s: Parking, index: number) => decide(s, { kind: "check", index, revision: s.sheet!.revision });
const verify = (s: Parking) => check(check(check(s, 0), 1), 2);
const settle = { kind: "settle" } as const;
const toFork: Command[] = ["report", "ground", "request", "viaF", "taxi"];

function close(at: Parking, x: number, y: number, heading: number, speed: number) {
  const { surface, indications, tick } = at.aircraft;
  expect(surface.eastM).toBeCloseTo(x, 7);
  expect(surface.northM).toBeCloseTo(y, 7);
  expect(surface.headingTrueDeg).toBeCloseTo(heading, 7);
  expect(surface.speedMps).toBe(speed);
  expect(indications.tick).toBe(tick);
  expect(indications.positionM).toEqual([surface.eastM, surface.northM]);
}

const start = beginParking();
const delta = decide(start, "slow");
const nose = decide(delta, "delta");
const hold = decide(nose, "continue");
const fork = run(hold, ...toFork);
const join = decide(fork, "right");
const stand = decide(join, "park");
const missed = decide(beginParking("B"), "coast");
const echo = decide(missed, "continue");
const vacatedEcho = run(echo, "echo", "continue");
const gap = run(vacatedEcho, ...toFork, "right");
const changed = run(gap, "repeat", "briefAlternate");
const alternate = decide(changed, "alternate");

describe("the actual landing roll", () => {
  it("checks both runway footprints and compares stopping distance independently", () => {
    // a = −0.52 m/s² for 50 s, then 4 m/s. First occupied at x ≤ 62,
    // first clear at x < −66.2. Seat at 650 − 30t + 0.26t².
    const x = (tick: number) => 650 - 30 * (tick - 1) / 20 + 0.26 * ((tick - 1) / 20) ** 2;
    expect(delta.entered18).toBe(502);
    expect(delta.cleared18).toBe(676);
    expect(x(501)).toBeGreaterThan(62);
    expect(x(502)).toBeLessThan(62);
    expect(x(675)).toBeGreaterThan(-66.2);
    expect(x(676)).toBeLessThan(-66.2);
    close(delta, -229.8, 0, 270, 4);
    expect(delta.ledger).toHaveLength(0);
    const brake = decide(start, "brake");
    close(brake, 650 - 30 ** 2 / 3.2, 0, 270, 0);
    expect(brake.distanceM).toBeCloseTo(281.25, 9);
    expect(brake.aircraft.tick).toBe(376);
    expect(brake.end).toBe("braked");
    expect(brake.cleared27).toBeNull();
    expect(decide(brake, "ground")).toBe(brake);
  });

  it("retains speed at a decision, rejects an early report and clears the whole tail before stopping", () => {
    const y = nose.aircraft.surface.northM;
    expect(y - trainer.noseM).toBeLessThan(-60);
    expect(y + trainer.tailM).toBeGreaterThan(-60);
    expect(nose.cleared27).toBeNull();
    expect(nose.exit).toBeNull();
    const early = decide(nose, "report");
    expect(early.aircraft).toBe(nose.aircraft);
    expect(observeParking(early).message).toContain("tail");
    expect(decide(early, "ground")).toBe(early);
    const brake = decide(early, "brake");
    expect(brake.distanceM - nose.distanceM).toBeCloseTo(5, 10);
    expect(brake.cleared27).toBeNull();
    const end = decide(nose, "end");
    expect(end.aircraft.surface.speedMps).toBe(4);
    expect(end.end).toBe("incomplete");
    close(hold, -250, -80, 180, 0);
    expect(hold.cleared27).toBe(1540);
    const firstClear = nose.aircraft.tick + Math.floor((y + trainer.tailM + 60) / 0.2) + 1;
    expect(hold.cleared27).toBe(firstClear);
    expect(hold.distanceM).toBeCloseTo(880 + 10 * Math.PI + 60, 7);
    expect(hold.exit).toBe("D");
    expect(hold.events).toEqual(decide(nose, "continue").events);
  });

  it("withholds an exit for a touching, missing or untrustworthy rectangle", () => {
    const resting = stepSurface(hold.aircraft.surface, { rudder: 0, drive: 0, brake: 1 });
    if (!resting.ok) throw new Error(resting.reason);
    const sample = surfaceAt(resting.sweep, 1);
    expect(stoppedExit(sample)).toBe("D");
    for (const y of [-60, -60.00000000001, NaN]) {
      expect(stoppedExit({ ...sample, corners: [[-250, y], ...sample.corners.slice(1)] })).toBeNull();
    }
    expect(stoppedExit({ ...sample, corners: [] })).toBeNull();
    expect(stoppedExit({ ...sample, state: { ...sample.state, speedMps: 0.001 } })).toBeNull();
  });

  it("cannot reverse a missed turn or fabricate a third one", () => {
    close(missed, -231.1, 0, 270, 23.4);
    expect(missed.aircraft.tick).toBe(661);
    const tooLate = decide(missed, "delta");
    expect(tooLate.aircraft).toBe(missed.aircraft);
    expect(tooLate.exit).toBeNull();
    expect(missed.aircraft.surface.speedMps ** 2 / trainer.surface.lateralMps2).toBeGreaterThan(680);
    const both = decide(echo, "continue");
    expect(both.aircraft.surface.eastM).toBeLessThan(field.points.echo[0]);
    expect(both.end).toBe("missed");
    expect(both.ledger).toHaveLength(0);
    expect(decide(both, "echo")).toBe(both);
    close(vacatedEcho, -600, -80, 180, 0);
    expect(vacatedEcho.exit).toBe("E");
    expect(vacatedEcho.distanceM - hold.distanceM).toBeCloseTo(350, 8);
    expect(run(delta, "continue", "echo", "continue").exit).toBe("E");
  });

  it("preserves a coasting stop before Delta under headwind and supports the longer slow taxi", () => {
    const input = practiceTouchdown();
    const weather = forecast(from(270, 10));
    const measured = observeAir({ ...input.contact.sample, airspeedMps: 28.1 }, input.controls, weather, "approach");
    if (measured.kind !== "airborne") throw new Error(measured.reason);
    const accepted = acceptTouchdown({
      ...input, weather, contact: { ...input.contact, sample: measured.sample },
    }, "A");
    if (!accepted.ok) throw new Error(accepted.reason);
    const stopped = decide(accepted.state, "coast");
    expect(stopped.end).toBe("unresolved");
    expect(stopped.aircraft.surface.speedMps).toBe(0);
    expect(stopped.aircraft.surface.eastM).toBeGreaterThan(field.points.delta[0]);
    expect(stopped.completed).toEqual([]);
    expect(decide(stopped, "continue")).toBe(stopped);
    const reached = decide(accepted.state, "slow");
    expect(reached.phase).toBe("delta");
    expect(reached.aircraft.tick).toBeGreaterThan(2500);
    expect(run(reached, "delta", "continue").exit).toBe("D");
  });

  it("counts initial occupancy on the intersecting strip even during the contact fraction", () => {
    const t = practiceTouchdown();
    const contact = { ...t.contact, sample: { ...t.contact.sample, positionM: [-66.2, 0, 0] as const } };
    const touch = acceptTouchdown({ ...t, contact }, "A");
    if (!touch.ok) throw new Error(touch.reason);
    expect(touch.state.entered18).toBe(1);
    expect(touch.state.cleared18).toBeNull();
    const brake = acceptTouchdown({ ...t, contact: { ...contact, sample: { ...contact.sample, positionM: [281, 0, 0] } } }, "A");
    if (!brake.ok) throw new Error(brake.reason);
    const ended = observeParking(decide(brake.state, "brake"));
    expect(ended.entered18).not.toBeNull();
    expect(ended.cleared18).toBeNull();
    expect(ended.cleared27).toBeNull();
    const clear = acceptTouchdown({ ...t, contact: { ...contact, remainingSec: 0.025, airFraction: 0.5 } }, "A");
    if (!clear.ok) throw new Error(clear.reason);
    expect(clear.state.entered18).toBe(1);
    expect(clear.state.cleared18).toBe(1);
  });

  it("retains measured offsets and refuses to invent a path or power", () => {
    const input = practiceTouchdown();
    const contact = { ...input.contact, sample: { ...input.contact.sample, positionM: [643.256, 0.072, 0] as const } };
    const accepted = acceptTouchdown({ ...input, contact }, "A");
    if (!accepted.ok) throw new Error(accepted.reason);
    expect(accepted.state.aircraft.surface.northM).toBe(0.072);
    close(run(accepted.state, "slow", "delta", "continue"), -250, -80, 180, 0);
    const off = { ...contact, sample: { ...contact.sample, positionM: [643, 0.11, 0] as const } };
    expect(acceptTouchdown({ ...input, contact: off }, "A").ok).toBe(false);
    const dry = { ...start.aircraft, systems: { ...input.systems, fuelL: 0.000001 } };
    const blocked = followTrace(dry, plans.rollout(dry.surface, "D", false));
    expect(blocked.unresolved).toContain("power");
    expect(blocked.aircraft).toBe(dry);
  });
});

describe("Ground must issue a new route", () => {
  it("waits through handoff, request and readback, including a wrong readback and receiver loss", () => {
    const tower = decide(hold, "report");
    const mic = decide(tower, "ground");
    expect(observeParking(tower).radio?.channelKHz).toBe(119850);
    expect(observeParking(mic).radio?.channelKHz).toBe(121700);
    const request = decide(mic, "request");
    const wrong = decide(request, "viaA");
    expect(wrong.ledger.at(-1)?.acknowledged).toBe(false);
    for (const state of [hold, tower, mic, request, wrong]) {
      expect(decide(state, "taxi")).toBe(state);
      expect(state.aircraft.tick).toBe(hold.aircraft.tick);
    }
    const { indications } = mic.aircraft;
    const com = changeCom(indications.stack.com, { kind: "volume", volume: 0 });
    const silent = { ...mic.aircraft, indications: { ...indications, stack: { ...indications.stack, com } } };
    expect(decide({ ...mic, aircraft: silent }, "request").ledger).toHaveLength(0);
    const repaired = run(wrong, "viaF", "taxi");
    close(repaired, -250, -120, 180, 4);
    expect(repaired.ledger[0].instruction).toBe(clearances.inDelta);
  });

  it("offers a separate stopped radio repair for retuned, muted contact without changing authority", () => {
    const input = practiceTouchdown();
    const { priorIndications: prior } = input;
    let com = changeCom(prior.stack.com, { kind: "mic", com: 1 });
    com = changeCom(com, { kind: "volume", volume: 0 });
    for (const id of [1, 2] as const) com = changeCom(com, { kind: "transfer", com: id });
    const priorIndications = { ...prior, stack: { ...prior.stack, com } };
    const accepted = acceptTouchdown({ ...input, priorIndications }, "A");
    if (!accepted.ok) throw new Error(accepted.reason);
    const landing = accepted.state;
    expect(decide(landing, "tune")).toBe(landing);
    const stopped = run(landing, "slow", "delta", "continue", "report");
    expect(observeParking(stopped).tune).toContain("Tower 119.850");
    const repaired = decide(stopped, "tune");
    expect(repaired.phase).toBe("tower");
    expect(repaired.aircraft.surface).toBe(stopped.aircraft.surface);
    expect(repaired.aircraft.indications.stack.com.audio.volume).toBe(35);
    expect(decide(repaired, "tune")).toBe(repaired);
    const ready = run(repaired, "report", "ground", "request");
    expect(observeParking(ready).tune).toContain("Ground 121.700");
    const tuned = decide(ready, "tune");
    expect(tuned.phase).toBe("request");
    expect(tuned.ledger).toHaveLength(0);
    expect(tuned.aircraft.tick).toBe(stopped.aircraft.tick);
    expect(decide(tuned, "request").phase).toBe("brief");
  });

  it.each([{ kind: "power", powered: false }, { kind: "receiver", com: 2, available: false }] as const)(
    "ends unresolved if assisted tuning cannot restore $kind", action => {
      const { indications } = hold.aircraft;
      const com = changeCom(indications.stack.com, action);
      const aircraft = { ...hold.aircraft, indications: { ...indications, stack: { ...indications.stack, com } } };
      const after = decide({ ...hold, aircraft }, "tune");
      expect(after.end).toBe("unresolved");
      expect(after.ledger).toHaveLength(0);
      expect(observeParking(after).tune).toBeUndefined();
      expect(decide(after, "report")).toBe(after);
    });

  it("retires a disputed instruction at the bounded history limit", () => {
    let state = run(hold, "report", "ground", "request");
    for (let i = 0; i < 130; i++) state = decide(state, "viaA");
    expect(state.end).toBe("incomplete");
    expect(state.events.length).toBe(128);
    expect(state.ledger[0]).toMatchObject({ retiredBy: "attempt-ended", next: 0 });
    expect(decide(state, "viaF")).toBe(state);
    expect(state.aircraft.surface).toBe(hold.aircraft.surface);
  });

  it("preserves a wrong pedal input and stops before granting any westbound progress", () => {
    const left = decide(fork, "left");
    expect(left.end).toBe("wrong turn");
    // Wrong quarter-turn input through v²/(2a) = 5 m, θ = 5/20.
    close(left, -250 + 20 * (1 - Math.cos(0.25)), -120 - 20 * Math.sin(0.25), 180 - 0.25 * 180 / Math.PI, 0);
    expect(left.ledger[0]).toMatchObject({ retiredBy: "attempt-ended", next: 1 });
    expect(left.cleared27).toBe(hold.cleared27);
    expect(decide(left, "right")).toBe(left);
    expect(left.events.slice(0, fork.events.length)).toEqual(fork.events);
  });

  it("starts at the exit actually taken and retires the old assignment before a blocked call", () => {
    close(join, -640, -140, 270, 0);
    close(gap, -640, -140, 270, 0);
    expect(join.distanceM).toBeCloseTo(gap.distanceM, 8);
    expect(gap.ledger[0].instruction).toBe(clearances.inEcho);
    expect(gap.ledger[0]).toMatchObject({ retiredBy: "altEcho", next: 2 });
    expect(readClearance(gap.ledger).status).toBe("clarify");
    expect(decide(gap, "park")).toBe(gap);
    const closed = decide(gap, "end");
    for (const state of [gap, closed]) {
      expect(observeParking(state).clearance).toBeUndefined();
      expect(JSON.stringify(observeParking(state))).not.toMatch(/alternate|altEcho|24 m before/);
    }
    const repeat = decide(gap, "repeat");
    expect(repeat.ledger[1]).toMatchObject({ transmission: 2, delivery: "received", acknowledged: false });
    expect(decide(repeat, "briefPark").phase).toBe("amend");
    expect(decide(repeat, "viaF")).toBe(repeat);
    expect(changed.ledger[1].acknowledged).toBe(true);
    expect(changed.aircraft).toBe(gap.aircraft);
    const old = decide(changed, "park");
    expect(old.end).toBe("wrong stand");
    expect(old.sheet).toBeNull();
    expect(old.completed).toEqual(routes.echo);
    expect(old.ledger[1].next).toBe(0);
    close(old, -600, -260, 90, 0);
  });

  it("takes four physical quarter turns to either assigned spot and never crosses 18 again", () => {
    close(stand, -600, -260, 90, 0);
    close(alternate, -624, -260, 90, 0);
    expect(stand.distanceM).toBeCloseTo(880 + 60 + 40 + 350 + 100 + 80 + 120 + 40 * Math.PI, 8);
    expect(alternate.distanceM).toBeCloseTo(stand.distanceM - 24, 8);
    expect(stand.completed).toEqual(routes.delta);
    expect(alternate.completed).toEqual(routes.echo.slice(0, -1));
    expect(alternate.completed).not.toContain("fDE");
    expect(stand.ledger[0].next).toBe(3);
    expect(alternate.ledger[1].next).toBe(1);
    expect(alternate.cleared18).toBe(missed.cleared18);
    expect(alternate.aircraft.surface.eastM - trainer.tailM).toBeGreaterThan(-638);
    expect(alternate.aircraft.surface.eastM + trainer.noseM).toBeLessThan(stand.aircraft.surface.eastM - trainer.tailM);
    expect(run(hold, ...toFork, "right", "park")).toEqual(stand);
  });
});

describe("shutdown evidence", () => {
  const hardware = (s: Parking) => move(s, "parkingBrake", "mixture", "fuelValve", "ignition", "avionics", "alternator", "battery");
  const settled = decide(hardware(stand), settle);
  const verified = verify(settled);

  it("never treats a dark screen, a stopped engine or an incomplete check as secured", () => {
    const dark = move(stand, "battery");
    expect(dark.aircraft.systems.engine.kind).toBe("running");
    expect(dark.aircraft.systems.avionicsPowered).toBe(false);
    expect(check(dark, 2)).toBe(dark);
    const silent = decide(move(stand, "mixture"), settle);
    expect(silent.aircraft.systems.engine.kind).toBe("stopped");
    expect(check(silent, 1)).toBe(silent);
    const lagging = hardware(stand);
    expect(observeParking(lagging).checks?.rpm).toBeGreaterThan(0);
    expect(check(lagging, 1)).toBe(lagging);
    for (const s of [stand, dark, silent, lagging, settled, check(check(settled, 0), 1)]) {
      expect(decide(s, "end").end).toBe("incomplete");
    }
    expect(verified.sheet?.marks).toEqual(["verified", "verified", "verified"]);
    expect(decide(verified, "end").end).toBe("secured");
    expect(decide(verify(decide(hardware(alternate), settle)), "end").end).toBe("secured");
  });

  it("requires the actual trim and flap settings from the approach", () => {
    const contact = practiceTouchdown();
    const controls = { ...contact.controls, trim: 0.2, flapsDeg: 20 };
    const measured = observeAir(contact.contact.sample, controls, contact.weather, "approach");
    if (measured.kind !== "airborne") throw new Error(measured.reason);
    let prior = contact.systems;
    for (let i = 0; i < 80; i++) prior = stepSystems(prior, { flapsDeg: 20 }).state;
    const priorIndications = startIndications({
      tick: 0, weather: contact.weather, systems: prior, motion: { kind: "air", ...measured.sample },
    }, contact.priorIndications.stack.com);
    const accepted = acceptTouchdown({
      ...contact, controls, priorIndications, systems: stepSystems(prior).state,
      contact: { ...contact.contact, sample: measured.sample },
    }, "A");
    if (!accepted.ok) throw new Error(accepted.reason);
    const aircraft = run(accepted.state, "slow", "delta", "continue", ...toFork, "right", "park");
    expect(observeParking(aircraft).cockpit?.controls.trim).toBe(0.2);
    const stopped = decide(hardware(aircraft), settle);
    expect(check(stopped, 1)).toBe(stopped);
    const selected = decide(move(stopped, "trim", "flapsDeg"), settle);
    expect(selected.aircraft.systems.flapsDeg).toBe(20);
    expect(check(selected, 1)).toBe(selected);
    const powered = decide(move(selected, "battery"), settle);
    expect(powered.aircraft.systems.flapsDeg).toBe(0);
    expect(decide(verify(move(powered, "battery")), "end").end).toBe("secured");
  });

  it.each([["parkingBrake", 0], ["fuelValve", 1], ["battery", 2], ["alternator", 2]] as const)(
    "invalidates only the affected group when %s changes while set aside", (control, index) => {
      const paused = decide(verified, { kind: "aside" });
      expect(decide(paused, "end").end).toBe("incomplete");
      const interrupted = move(paused, control, control);
      expect(check(interrupted, index)).toBe(interrupted);
      const resumed = decide(interrupted, { kind: "resume" });
      expect(resumed.sheet?.marks.filter(m => m === "stale")).toHaveLength(1);
      expect(resumed.sheet?.marks[index]).toBe("stale");
      expect(decide(resumed, { kind: "check", index, revision: verified.sheet!.revision })).toBe(resumed);
      expect(decide(resumed, "end").end).toBe("incomplete");
      const end = decide(check(resumed, index), "end");
      expect(end.end).toBe("secured");
      expect(decide(end, { kind: "switch", control })).toBe(end);
    });
});
