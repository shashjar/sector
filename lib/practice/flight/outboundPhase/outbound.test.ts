import { beforeAll, expect, it } from "vitest";
import { clearances, issue } from "../clearances";
import { departureAuthority } from "../departureRadio";
import { startupTicks } from "../indications/gauges";
import type { ControlAction } from "../input";
import { checkpoint, exit, fork, frame, pause, resume, stepMs, submit } from "../session";
import {
  observeOutbound, practiceOutbound, returnSnapshot, reviewOutbound, startBravo, startOutbound,
  type DepartureTrial, type OutboundCommand, type OutboundSession,
} from ".";

const ready = "Alder Bend Tower, Skyhawk 734KT, holding short of Runway 27 at Bravo, ready for departure, request west departure.";
const hold = "Hold short of Runway 27, N734KT.";
const lineup = "Runway 27, line up and wait, N734KT.";
const go = "Runway 27, cleared for takeoff, N734KT.";
function control(...actions: ControlAction[]): OutboundCommand {
  return { kind: "control", frame: { source: "keyboard", actions } };
}
const throttle = (value: number) => control({ kind: "set", control: "throttle", value });
const trim = (value: number) => control({ kind: "set", control: "trim", value });
const yoke = (controlName: "pitch" | "roll", value: number) =>
  control(value ? { kind: "hold", control: controlName, value } : { kind: "release", control: controlName });

// Reuse the unmodified prefix of deterministic branches. Every prefix
// itself comes from the same submitted controls, air time and session steps.
let base: OutboundSession, late: OutboundSession, lifted: OutboundSession, overBridge: OutboundSession;
beforeAll(() => {
  base = startBravo("example");
  const p = new Pilot(base);
  p.direct();
  late = p.s;
  p.taxi();
  p.rotate();
  lifted = p.s;
  p.bridge();
  overBridge = p.s;
}, 30_000);

class Pilot {
  s: OutboundSession;
  constructor(s = base) { this.s = s; }
  get world() { return this.s.world!; }
  get plane() { return this.world.outbound!.plane; }
  get radio() { return this.world.outbound!.radio; }
  get view() { return observeOutbound(this.world); }
  get tick() { return this.s.tick; }
  get age() { return this.tick - this.world.outbound!.beganAt; }
  get review() { return reviewOutbound(this.world); }
  run(n: number, ...actions: OutboundCommand[]) {
    if (this.s.status !== "running") this.s = resume(this.s, 0);
    for (const c of actions) this.s = submit(this.s, this.s.ticket, c).session!;
    for (let i = 0; i < n && this.s.status === "running"; ++i) this.s = frame(this.s, this.s.anchor / 1000 + stepMs);
  }
  start(trial: DepartureTrial = "normal") {
    this.run(1, { kind: "continue", trial });
    this.s = pause(this.s);
  }
  tune() {
    this.run(1, { kind: "com", action: { kind: "transfer", com: 2 } },
      { kind: "com", action: { kind: "mic", com: 2 } });
  }
  quiet() {
    for (let i = 0; i < 600; ++i) {
      const { pilot, tower } = this.radio.tower.pending;
      if (!pilot && !tower) return;
      if (this.s.status !== "running") throw new Error("Interrupted exchange");
      this.run(1);
    }
    throw new Error("No end to this transmission");
  }
  call(text: string) {
    this.run(1, { kind: "call", text, turn: this.view.seat.ground.turn });
    this.quiet();
  }
  waitForRelease(trial: DepartureTrial = "normal") {
    this.start(trial);
    this.tune();
    this.call(ready);
    this.call(hold);
    this.run(2300 - this.age);
    const addressed = this.review.tower.find(t => t.addressedTo === "other")!;
    this.run(1, { kind: "address", tick: addressed.finished!, answer: "other" });
    this.call(lineup);
  }
  taxiUntilStop() {
    this.run(200, throttle(.3));
    this.run(149, throttle(.1));
    this.run(158, { kind: "turn", active: true });
    this.run(50, throttle(0), control({ kind: "hold", control: "brake", value: 1 }));
  }
  taxi() {
    this.taxiUntilStop();
    this.run(1, control({ kind: "release", control: "brake" }));
    this.quiet();
  }
  direct(trial: DepartureTrial = "normal") {
    this.start(trial);
    this.run(2100);
    this.tune();
    this.call(ready);
    this.call(go);
  }
  rotate() {
    this.run(340, throttle(1));
    this.run(38, yoke("pitch", 1));
  }

  bridge() {
    this.run(300);
    this.run(4060, yoke("pitch", 0), trim(.875));
    this.run(200, throttle(.5), trim(0));
  }

  checkSync() {
    const { sample } = this.plane.vehicle;
    const { seat } = this.view;
    expect(sample.indications.tick).toBe(this.tick);
    expect(this.radio.air.tick).toBe(this.tick);
    expect(this.world.outbound!.traffic.targets.tick).toBe(this.tick);
    expect(seat.picture?.tick).toBe(this.tick);
    expect(seat.picture?.pose.positionM.slice(0, 2)).toEqual(sample.indications.positionM);
    expect(seat.com).toEqual(seat.reading.readings.com);
    expect(seat.settings.controls.throttle).toBe(sample.systems.controls.throttle);
  }
}

it("flies the measured hold, traffic delay, runway, both landmarks and an actual climb on one clock", () => {
  const p = new Pilot();
  expect(p.view).toMatchObject({ stage: "ramp", supplied: true, canContinue: true });
  expect(practiceOutbound(p.world)).toBe("the 27 hold");
  const { station, airplane, track } = p.world.ramp;
  expect(p.tick).toBe(9404);
  p.waitForRelease();
  expect(p.view.stage).toBe("hold");
  expect(p.view.seat.surface).toEqual(track.aircraft);
  expect(p.view.seat.notes).toEqual(station.notes);
  expect(p.review.ground.ground.copies).toEqual(station.ground.copies);
  expect(p.review.tower.map(t => [t.speaker, t.revision, t.finished])).toEqual([
    ["You", null, 9570], ["Tower", "towerHold", 9646], ["You", "towerHold", 9714],
    ["Tower", null, 10080], ["Traffic", null, 10156], ["Tower", "towerLineUp", 11401],
    ["You", "towerLineUp", 11782],
  ]);
  expect(p.review.tower[3].addressedTo).toBe("other");
  expect(p.review.tower[4].addressedTo).toBeNull(); // Traffic is calling Tower.
  expect(departureAuthority(p.radio.tower)).toEqual({ entry: "lineUpAndWait", roll: false });
  expect(p.review.events[2]).toMatchObject({ tick: 11317, detail: "N347KT passed the west end" });
  p.checkSync();

  p.taxi();
  expect(p.view.stage).toBe("aligned");
  expect(p.view.seat.surface?.eastM).toBeCloseTo(860 - (31.6 - 10 * Math.PI) - 5);
  expect(p.review.events.slice(3, 5).map(t => t.tick)).toEqual([11908, 12339]);
  expect(departureAuthority(p.radio.tower).roll).toBe(false);
  p.call(go);
  expect(departureAuthority(p.radio.tower).roll).toBe(true);
  expect(p.view.seat.surface?.speedMps).toBe(0);
  p.checkSync();

  const before = p.plane.vehicle.sample;
  p.rotate();
  const released = p.plane.vehicle.sample;
  expect(p.plane.releaseAt).toBe(12862);
  expect(p.plane.rollAt).toBe(12485);
  expect(departureAuthority(p.radio.tower)).toEqual({ entry: null, roll: false });
  expect(p.review.tower.at(-1)).toMatchObject({ speaker: "Tower", addressedTo: "other", finished: 12612 });
  expect(released.weather).toBe(before.weather);
  expect(released.indications.positionM[0]).toBeCloseTo(854.815926536 - 1.8 * 18.9 ** 2 / 2);
  expect(p.view.seat.picture?.pose.positionM[2]).toBe(0);
  expect(released.systems.fuelL).toBeCloseTo(before.systems.fuelL - 30 * 18.9 / 3600);
  expect(before.systems.fuelL).toBeLessThan(airplane.systems.fuelL);
  const ids = p.view.seat.ground.journal.filter(t => t.source === "pilot").map(t => t.id);
  expect(ids.every((id, i) => !i || id > ids[i - 1])).toBe(true);
  p.checkSync();

  p.bridge();
  expect(p.tick).toBe(17422);
  expect(p.view.stage).toBe("cruise");
  expect(p.review.events.at(-1)?.altitudeFtMsl).toBeCloseTo(3029.392);
  expect(p.view.seat.reading.readings.headingMagDeg).toBeCloseTo(267);
  p.checkSync();
  p.run(20, { kind: "mark", landmark: "bridge", seen: true }, yoke("roll", -1));
  p.run(260, yoke("roll", 0));
  p.run(20, yoke("roll", 1));
  p.run(5280, yoke("roll", 0));
  expect(p.tick).toBe(23002);
  expect(p.view.seat.reading.readings.headingMagDeg).toBeCloseTo(202.54);
  expect(p.review.landmarks.map(l => l.withinTick)).toEqual([17219, 22814]);
  expect(p.review.landmarks[1].distanceM).toBeCloseTo(100.908);
  expect(p.review.events.at(-1)?.altitudeFtMsl).toBeCloseTo(2994.724);
  p.checkSync();

  p.run(1, { kind: "mark", landmark: "dam", seen: true },
    { kind: "climbBrief", text: "Clear the area, 3,300, leave room below shelf.", shelfFt: 3500 },
    { kind: "beginClimb" });
  expect(p.view.stage).toBe("exercise");
  p.run(160, throttle(.85), yoke("pitch", 14 / 36));
  p.run(369, yoke("pitch", 0), trim(14 / 24));
  expect(p.review.events.at(-1)?.altitudeFtMsl).toBeCloseTo(3267.458);
  p.run(40, { kind: "level" }, yoke("pitch", -14 / 36));
  expect(p.world.outbound!.nav.recovered).toBeNull();
  p.run(360, yoke("pitch", 0), throttle(.5), trim(0));
  expect(p.review.events.at(-1)?.altitudeFtMsl).toBeCloseTo(3296.679);
  expect(p.world.outbound!.nav.recovered).toBeGreaterThan(23532 + 100);
  expect(returnSnapshot(p.world)).toBeNull();
  p.run(1, { kind: "return", text: "Left turn east. New ATIS, check traffic and contact Tower." });
  expect(p.view.stage).toBe("return");
  expect(p.review.unresolved).toEqual([]);
  const snapshot = returnSnapshot(p.world)!;
  expect(snapshot.flight).toBe(p.plane.vehicle.sample);
  expect(snapshot.radio).toBe(p.radio);
  expect(snapshot.traffic).toBe(p.world.outbound!.traffic);
  expect(snapshot.flight.systems.fuelL).toBeCloseTo(74.784, 2);
  expect(p.s.truncated).toBe(0);
  p.checkSync();
}, 30_000);

it("requires the measured stop and preserves open restrictions, supplied origin and the committed sample", () => {
  const fresh = new Pilot(startOutbound("west", { kind: "ready", trial: "normal" }));
  fresh.start();
  expect(fresh.view).toMatchObject({ stage: "ramp", supplied: false, canContinue: false });
  expect(fresh.review.trial).toBeNull();
  const old = base.world!.ramp, { station } = old;
  const ground = { ...station.ground, ledger: issue(station.ground.ledger, clearances.holdAlpha) };
  const ramp = { ...old, station: { ...station, ground } };
  const p = new Pilot({ ...base, world: { ramp, supplied: true, outbound: null } });
  p.run(1, { kind: "continue", trial: "normal" }, throttle(1));
  expect(p.tick).toBe(9405);
  expect(p.radio.ground.ledger).toBe(ground.ledger);
  expect(p.radio.tower.ledger).toEqual([ground.ledger.at(-1)]);
  expect(p.review.supplied).toBe(true);
  expect(p.view.seat.settings.controls.throttle).toBe(0);
  expect(p.view.seat.surface).toEqual(ramp.track.aircraft);
  expect(p.view.seat.captions).toEqual(station.captions);
  p.checkSync();
});

it("withholds a partial reply, accepts a repeat after retuning and rejects a previous branch draft", () => {
  const p = new Pilot();
  p.start();
  p.tune();
  const swap = { kind: "com", action: { kind: "transfer", com: 2 } } as const;
  p.run(178, { kind: "call", text: ready, turn: p.view.seat.ground.turn });
  const old = p.view.seat.ground.turn;
  const point = checkpoint(p.s)!;
  p.run(80, swap);
  expect(p.review.tower.at(-1)).toMatchObject({ status: "partial", text: "Skyhawk …" });
  expect(p.view.seat.captions.at(-1)?.text).toBe("Skyhawk …");
  expect(JSON.stringify(p.view)).not.toContain("Skyhawk 734KT, hold short of Runway 27.");
  p.run(1, swap);
  p.call(hold);
  expect(p.radio.tower.ledger[0].acknowledged).toBe(false);
  p.call("Tower, N734KT, say again.");
  p.call(hold);
  expect(p.radio.tower.ledger[0].acknowledged).toBe(true);

  p.s = fork(pause(p.s), point)!;
  expect(p.s.branch).toBe(1);
  p.run(1, { kind: "call", text: hold, turn: old });
  p.quiet();
  expect(p.review.tower).toHaveLength(2);
  expect(p.review.tower.at(-1)?.status).toBe("received");
  expect(p.radio.tower.ledger[0].acknowledged).toBe(false);
  p.call(hold);
  expect(p.radio.tower.ledger[0].acknowledged).toBe(true);
});

it("keeps a late check-in independent of missed neighbor words and never spends a spoken clearance", () => {
  const p = new Pilot(late);
  expect(p.review.tower.slice(0, 2).map(t => [t.status, t.text])).toEqual([["missed", null], ["missed", null]]);
  expect(JSON.stringify(p.view)).not.toContain("347KT, Runway 27");
  expect(p.review.unresolved).toContain("No complete call for another aircraft identified.");
  expect(departureAuthority(p.radio.tower)).toEqual({ entry: "takeoff", roll: false });
  expect(p.view.seat.surface).toEqual(base.world!.ramp.track.aircraft);
  p.taxi();
  expect(departureAuthority(p.radio.tower).roll).toBe(true);
  expect(p.view.stage).toBe("aligned");
  expect(p.review.tower.filter(t => t.revision === "towerLineUp")).toHaveLength(0);
  p.run(81, throttle(1));
  expect(p.view.seat.busy).toContain(119850);
  expect(p.view.seat.surface?.speedMps).toBeCloseTo(1.8 * 4.05);
  p.run(1, { kind: "reject" });
  expect(p.view.stage).toBe("rejecting");
  expect(p.view.seat.settings.controls.brake).toBe(1);
  p.run(200, throttle(1));
  expect(p.view.stage).toBe("stopped");
  expect(p.view.seat.surface?.speedMps).toBe(0);
  expect(p.radio.tower.position).toBe("stopped");
  expect(p.review.unresolved.join(" ")).toContain("Rejected takeoff");
  expect(returnSnapshot(p.world)).toBeNull();
  expect(resume(p.s, 0)).toBe(p.s);
  p.checkSync();
});

const latch = { kind: "set", control: "parkingBrake", value: true } as const;
const park = control(latch);
const parkingMessage = "Stop before setting the parking brake.";

it("declines a park tap on entry and on the takeoff roll without disturbing authority, rejection or braking", () => {
  const p = new Pilot(late);
  p.run(1, throttle(.3));
  p.run(1, park);
  expect(p.view.seat).toMatchObject({ motion: "taxi", notice: parkingMessage, surface: { parkingBrake: false } });
  expect(p.s.history.at(-1)).toMatchObject({ tick: p.tick, kind: "declined", entity: "parkingBrake" });
  expect(departureAuthority(p.radio.tower).entry).toBe("takeoff");
  p.run(60);
  expect(p.view.seat).toMatchObject({ notice: null });

  const roll = new Pilot(late);
  roll.taxi();
  roll.run(80, throttle(1));
  roll.run(1, park, { kind: "reject" });
  expect(roll.view.stage).toBe("rejecting");
  expect(roll.view.seat).toMatchObject({
    motion: "runway", notice: parkingMessage, settings: { controls: { parkingBrake: false, brake: 1 } },
  });
  expect(roll.view.seat.surface?.speedMps).toBeCloseTo(7.12);
  roll.run(150);
  expect(roll.view.stage).toBe("stopped");
  expect(roll.view.seat).toMatchObject({ motion: "runway", surface: { speedMps: 0, parkingBrake: false } });
  roll.checkSync();
});

it("isolates a late park switch over liftoff, preserving a held yoke and a separate release", () => {
  const p = new Pilot(lifted);
  expect(p.view.seat).toMatchObject({ motion: "runway", surface: null });
  p.run(1, park);
  expect(p.view.seat).toMatchObject({ surface: null, notice: parkingMessage, settings: { controls: { pitch: 1 } } });
  expect(p.s.history.find(e => e.tick === p.tick && e.kind === "declined")).toMatchObject({
    entity: "parkingBrake", data: { speedMps: null },
  });
  p.run(300);
  p.run(1, park, yoke("pitch", 0), trim(.875));
  expect(p.view.seat).toMatchObject({
    motion: "air", notice: parkingMessage, settings: { controls: { pitch: 0, trim: .875, parkingBrake: false } },
  });
  const baseline = new Pilot(lifted);
  baseline.run(301);
  baseline.run(1, yoke("pitch", 0), trim(.875));
  expect(p.plane).toEqual(baseline.plane);
  p.checkSync();
});

it("keeps malformed frames and mixed releases outside the parking interlock", () => {
  for (const invalid of [
    { kind: "control", frame: { source: "invalid", actions: [latch] } } as unknown as OutboundCommand,
    control({ ...latch, value: 1 } as unknown as ControlAction),
    control(latch, { kind: "release", control: "brake" }),
    control({ kind: "release", control: "pitch" }, latch),
  ]) {
    const p = new Pilot(late);
    p.run(5, throttle(.3), yoke("pitch", .5));
    p.run(1, invalid);
    expect(p.s.reason).toBe("conflict");
    expect(p.view.seat.limitation).toMatch(/Unsupported control/);
    expect(p.plane.manual.pitch).toBe(0);
    expect(p.s.history.some(e => e.kind === "declined")).toBe(false);
  }
});

it("withdraws at the readback even when the radio misses the entire cancellation", () => {
  const p = new Pilot();
  p.waitForRelease("cancel");
  p.taxi();
  p.run(68, { kind: "call", text: go, turn: p.view.seat.ground.turn });
  expect(p.radio.tower.pending.tower?.revision).toBe("cancelTowerTakeoff");
  expect(departureAuthority(p.radio.tower).roll).toBe(false);
  const atCancel = checkpoint(p.s)!;
  const clipped = new Pilot(p.s);
  clipped.run(45);
  clipped.run(85, { kind: "com", action: { kind: "transfer", com: 2 } });
  const heard = clipped.review.tower.at(-1)!;
  expect(heard).toMatchObject({ status: "partial", text: "Skyhawk 734KT, cancel takeoff …" });
  expect(clipped.view.seat.captions).toContainEqual(expect.objectContaining({ tick: heard.finished, text: heard.text }));
  expect(JSON.stringify(clipped.view)).not.toContain("Say intentions");
  expect(departureAuthority(clipped.radio.tower).roll).toBe(false);
  p.run(120, { kind: "com", action: { kind: "transfer", com: 2 } });
  expect(p.review.tower.at(-1)).toMatchObject({ status: "missed", text: null });
  expect(JSON.stringify(p.view)).not.toContain("cancel takeoff clearance");
  expect(p.view.seat.surface?.speedMps).toBe(0);
  p.run(1, throttle(1));
  expect(p.view.stage).toBe("stopped");
  expect(p.radio.tower.premature).toBe("roll");
  expect(p.view.seat.surface?.speedMps).toBeCloseTo(.09);
  expect(p.review.events.at(-2)?.detail).toContain("without confirmed departure");

  p.s = fork(p.s, atCancel)!;
  p.run(120);
  expect(p.review.tower.at(-1)?.text).toContain("cancel takeoff clearance");
  p.call("Takeoff clearance cancelled, N734KT.");
  expect(p.radio.tower.ledger.at(-1)?.acknowledged).toBe(true);
  expect(departureAuthority(p.radio.tower).roll).toBe(false);
  expect(p.view.seat.surface?.speedMps).toBe(0);
  p.checkSync();
}, 15_000);

it("stops a direct departure cancellation short of the protected area unless the pilot actually enters", () => {
  const p = new Pilot();
  p.direct("cancel");
  expect(p.review.tower.at(-1)?.revision).toBe("cancelTakeoff");
  expect(departureAuthority(p.radio.tower).entry).toBeNull();
  expect(p.view.stage).toBe("hold");
  p.run(200, throttle(.3));
  expect(p.view.stage).toBe("stopped");
  const crossing = p.view.seat.surface!;
  expect(p.view.seat).toMatchObject({ motion: "taxi" });
  expect(crossing.northM + 2).toBeGreaterThanOrEqual(-60);
  expect(crossing.northM + 2).toBeLessThan(-59.8);
  expect(crossing.speedMps).toBeGreaterThan(0);
  expect(p.review.events.at(-2)?.detail).toMatch(/without confirmed entry/);
  expect(p.s.reason).toBe("conflict");
}, 15_000);

it("prevents borrowed authority and wrong-runway readback, then accepts a fresh complete correction", () => {
  const p = new Pilot();
  p.start();
  p.tune();
  p.run(780);
  const other = p.review.tower[0];
  p.run(1, { kind: "address", tick: other.finished!, answer: "own" });
  p.call(go);
  expect(departureAuthority(p.radio.tower).entry).toBeNull();
  expect(p.review.unresolved.join(" ")).toContain("No complete call");
  p.call(ready);
  p.call("Hold short of Runway 18, N734KT.");
  expect(p.radio.tower.disputed).toBe(true);
  expect(p.review.tower.at(-1)?.text).toContain("verify runway");
  p.run(2100 - p.age);
  expect(departureAuthority(p.radio.tower).entry).toBeNull();
  p.call(hold);
  expect(p.review.tower.at(-1)?.revision).toBe("towerLineUp");
  p.call(lineup);
  expect(departureAuthority(p.radio.tower)).toEqual({ entry: "lineUpAndWait", roll: false });
}, 15_000);

it("withholds calls through a dark or starting stack, then cuts off a keyed pilot on bus loss", () => {
  const p = new Pilot();
  const avionics = (value: boolean) => control({ kind: "set", control: "avionics", value });
  p.start();
  p.tune();
  p.run(1, avionics(false));
  const stale = p.view.seat.ground.turn;
  p.call(ready);
  expect(p.view.seat.ground.notice).toContain("not sent");
  expect(p.view.seat.ground.turn).toBe(stale);
  expect(p.review.tower).toHaveLength(0);
  p.run(startupTicks - 1, avionics(true));
  p.call(ready);
  expect(p.review.tower).toHaveLength(0);
  p.run(20, { kind: "call", text: ready, turn: stale });
  p.run(1, avionics(false));
  expect(p.view.seat.interrupted).toBe(true);
  p.run(155, avionics(true));
  expect(p.review.tower[0].status).toBe("partial");
  expect(p.radio.tower.ledger).toHaveLength(0);
  p.call(ready);
  expect(p.review.tower.at(-1)?.revision).toBe("towerHold");
  p.checkSync();
});

function electrical(name: "avionics" | "battery" | "alternator", value: boolean) {
  return control({ kind: "set", control: name, value });
}

it.each(["battery", "avionics", "alternator"] as const)("retains the %s switch while stopped and requires actual startup before roll", name => {
  const p = new Pilot(late);
  p.run(1, electrical(name, false));
  p.taxi();
  const { seat } = p.view;
  expect(p.view.stage).toBe("entry");
  expect(seat).toMatchObject({ notice: expect.stringContaining("Stay stopped") });
  expect(seat.surface?.speedMps).toBe(0);
  expect(seat.reading.main).toBe(name === "battery" ? "off" : "ready");
  expect(seat.reading.avionics).toBe(name === "alternator" ? "ready" : "off");
  expect(p.radio.tower.position).toBe("aligned");
  expect(departureAuthority(p.radio.tower).roll).toBe(true); // Controller permission alone is insufficient.
  p.checkSync();

  if (name !== "alternator") {
    p.run(startupTicks - 1, electrical(name, true));
    expect(p.view.seat.reading.avionics).toBe("starting");
    expect(p.view.stage).toBe("entry");
    // Applying power during the last startup interval still moves the
    // airplane before there was a usable instrument sample.
    const early = new Pilot(p.s);
    early.run(1, throttle(1));
    expect(early.view.stage).toBe("stopped");
    expect(early.view.seat).toMatchObject({ rollAt: early.tick });
    expect(early.view.seat.surface?.speedMps).toBeCloseTo(.09);
    expect(departureAuthority(early.radio.tower).roll).toBe(false);
    expect(early.review.events.at(-2)?.detail).toContain("before electrical recovery");
    early.checkSync();
    p.run(1);
  } else p.run(1, electrical(name, true));
  expect(p.view.stage).toBe("aligned");
  expect(p.view.seat).toMatchObject({ notice: null });
  expect(p.view.seat.surface).toEqual(seat.surface);
  expect(p.view.seat.reading).toMatchObject({ main: "ready", avionics: "ready" });
  expect(p.review.events.filter(t => t.detail.startsWith("Stopped and aligned"))).toHaveLength(1);
  p.run(1, throttle(1));
  expect(p.view.stage).toBe("rolling");
  p.checkSync();
});

it("lets a dark radio miss a real clearance while physically aligned, requiring a fresh repeat", () => {
  const p = new Pilot();
  p.waitForRelease();
  p.run(1, electrical("battery", false));
  p.taxi();
  expect(p.view.stage).toBe("entry");
  expect(p.radio.tower.position).toBe("aligned");
  expect(p.review.tower.at(-1)).toMatchObject({ revision: "towerTakeoff", status: "missed", text: null });
  expect(JSON.stringify(p.view)).not.toContain("734KT, Runway 27, cleared for takeoff");
  const premature = new Pilot(p.s);
  premature.run(1, throttle(1));
  expect(premature.view.stage).toBe("stopped");
  expect(premature.radio.tower.premature).toBe("roll");
  expect(premature.review.events.at(-3)?.detail).toContain("unresolved");

  p.run(startupTicks, electrical("battery", true));
  p.call(go);
  expect(departureAuthority(p.radio.tower).roll).toBe(false);
  p.call("Tower, N734KT, say again.");
  expect(p.review.tower.at(-1)).toMatchObject({ revision: "towerTakeoff", status: "received" });
  p.call(go);
  expect(departureAuthority(p.radio.tower).roll).toBe(true);
  p.checkSync();
}, 15_000);

it("closes the exercise when the charging fault cannot be recovered with a switch", () => {
  const { ramp, supplied, outbound } = late.world!;
  const { plane } = outbound!;
  const v = plane.vehicle;
  if (v.mode !== "taxi") throw new Error("Expected the late check-in at Bravo");
  const systems = { ...v.sample.systems, faults: { alternatorFailed: true } };
  const vehicle = { ...v, sample: { ...v.sample, systems } };
  const world = { ramp, supplied, outbound: { ...outbound!, plane: { ...plane, vehicle } } };
  const p = new Pilot({ ...late, world });
  p.taxiUntilStop();
  expect(p.view.stage).toBe("stopped");
  expect(p.view.seat.limitation).toContain("Charging unavailable");
  expect(p.view.seat.surface?.speedMps).toBe(0);
  expect(p.plane.rollAt).toBeNull();
  expect(resume(p.s, 0)).toBe(p.s);
});

it("separates throttle request, delivered drive and real deceleration while Tower is transmitting", () => {
  const p = new Pilot();
  p.direct("power");
  p.taxi();
  p.run(80, throttle(1));
  expect(p.view.seat.surface?.speedMps).toBeCloseTo(7.2);
  expect(p.view.seat.settings.controls.throttle).toBe(1);
  p.run(10);
  const v = p.plane.vehicle;
  if (v.mode !== "runway") throw new Error("Expected a ground roll");
  expect(v.sample.power).toEqual({ requested: 1, applied: .25, drive: .25 });
  expect(p.view.seat.settings.controls.throttle).toBe(.25);
  expect(p.view.seat.surface?.speedMps).toBeCloseTo(7.35);
  expect(p.view.seat.busy).toContain(119850);
  p.run(1, { kind: "reject" });
  expect(p.view.seat.surface?.speedMps).toBeCloseTo(7.27);
  expect(p.review.events.at(-3)?.detail).toContain("100% requested, 25% applied");
  expect(p.radio.tower.position).toBe("rejecting");
  p.run(110);
  expect(p.view.seat.surface?.speedMps).toBe(0);
  expect(p.review.tower.at(-1)?.text).toContain("stand by");
  expect(p.view.stage).toBe("stopped");
}, 15_000);

it("retains an honest miss, interrupted controls and an early return with unfinished goals", () => {
  const p = new Pilot(overBridge);
  const atBridge = checkpoint(p.s)!;
  // Continue west without turning to the dam.
  p.run(5600, { kind: "note", after: 1, text: "Traffic check, request weather." },
    { kind: "instrument", action: { kind: "nav-standby", value: "112.300" } });
  p.run(1, { kind: "mark", landmark: "dam", seen: true },
    { kind: "climbBrief", text: "Climb to 3300.", shelfFt: 4000 }, { kind: "beginClimb" });
  expect(p.view.stage).toBe("cruise");
  expect(p.review.landmarks[1].withinTick).toBeNull();
  p.run(1, { kind: "skip" }, { kind: "return", text: "Missed my turn. Re-establish position before turning home." });
  const open = p.review.unresolved.join(" ");
  expect(open).toContain("Dam · No measured pass");
  expect(open).toContain("shelf floor");
  expect(open).toContain("Exercise skipped");
  expect(returnSnapshot(p.world)?.flight.indications.stack.nav.standby).toBe("112.300");
  expect(returnSnapshot(p.world)?.radio.notes.at(-1)?.text).toContain("Traffic check");
  p.checkSync();

  p.s = fork(pause(p.s), atBridge)!;
  p.run(5, yoke("roll", 1));
  const old = p.s;
  p.s = frame(p.s, p.s.anchor / 1000 + 251);
  expect(p.s.reason).toBe("lag");
  expect(p.plane.manual.roll).toBe(0);
  expect(p.tick).toBe(old.tick);
  expect(submit(resume(p.s, 0), old.ticket, throttle(0)).error).toBe("stale");
  p.run(1, { kind: "return", text: "Return early." });
  expect(p.review.unresolved.join(" ")).toContain("Climb exercise not started");
  expect(returnSnapshot(p.world)?.notebook.skipped).toBeNull();
  expect(exit(p.s)).toMatchObject({ history: [], commands: [], pending: [], world: null, model: null });
}, 30_000);

it("applies a same-tick cancellation before the first displacement without inventing a heard call", () => {
  const p = new Pilot();
  p.waitForRelease("cancel");
  p.taxi();
  p.run(67, { kind: "call", text: go, turn: p.view.seat.ground.turn });
  expect(p.radio.tower.pending.pilot?.text).toBe(go);
  p.run(1, throttle(1));
  expect(p.view.stage).toBe("stopped");
  expect(p.review.tower.at(-1)).toMatchObject({ revision: "cancelTowerTakeoff", status: "discarded", text: null });
  expect(p.radio.tower.premature).toBe("roll");
  expect(p.review.events.at(-2)?.tick).toBe(p.tick);
  expect(JSON.stringify(p.view)).not.toContain("cancel takeoff clearance");
}, 15_000);

it("supports buffered taxi and timing variations through rotation, climb and level flight", () => {
  const p = new Pilot(late);
  p.run(160, throttle(.3));
  p.run(231, throttle(.1));
  expect(p.view.seat.surface?.speedMps).toBeCloseTo(3.2);
  expect(p.view.seat.surface?.northM).toBeCloseTo(-20.056);
  p.run(202, { kind: "turn", active: true });
  p.run(45, throttle(0), control({ kind: "hold", control: "brake", value: 1 }));
  p.run(1, control({ kind: "release", control: "brake" }));
  expect(p.view.stage).toBe("aligned");
  const active = p.s;
  for (const [rotate, pitch, pull, adjustment] of [
    [330, .9, 320, .875], [340, 1, 300, .85], [360, 1, 300, .875], [340, 1, 360, .925],
  ]) {
    const student = new Pilot(active);
    student.run(rotate, throttle(1));
    student.run(1, yoke("pitch", pitch));
    while (!student.plane.releaseAt && student.s.status === "running" && student.tick < active.tick + 450) student.run(1);
    expect(student.plane.releaseAt).toBe(student.tick);
    student.run(pull);
    student.run(4360 - pull, yoke("pitch", 0), trim(adjustment));
    student.run(200, throttle(.5), trim(0));
    expect(student.view.stage).toBe("cruise");
    expect(Math.abs(student.review.events.at(-1)!.altitudeFtMsl - 3000)).toBeLessThan(100);
    student.checkSync();
  }
}, 30_000);

it("waits for an explicit rollout request and uses actual course and roll demand, even for tiny banks", () => {
  const p = new Pilot(lifted);
  p.run(300);
  const airborne = p.s;
  for (const bank of [-.95, -.1, -.0003, .001, .2, .97]) {
    const q = new Pilot(airborne);
    q.run(1, yoke("roll", bank));
    q.run(1, yoke("roll", 0));
    const before = q.plane.vehicle;
    if (before.mode !== "air") throw new Error("Expected flight");
    expect(before.sample.air.bankDeg).toBeCloseTo(bank, 10);
    q.run(1, { kind: "wingsLevel" });
    const after = q.plane.vehicle;
    if (after.mode !== "air") throw new Error("Expected flight");
    expect(after.sample.controls.roll).toBeCloseTo(-bank, 12);
    expect(after.sample.air.bankDeg).toBeCloseTo(0, 12);
    expect(after.sample.air.headingTrueDeg).toBeCloseTo(
      before.sample.air.headingTrueDeg + .05 * before.sample.air.headingRateDegPerSec, 8);
    expect(after.sample.controls.pitch).toBe(1);
    expect(after.sample.controls.drive).toBe(1);
    expect(after.sample.controls.trim).toBe(0);
    expect(q.review.events.slice(-3, -1).map(e => e.tick)).toEqual([q.tick - 1, q.tick]);
    expect(q.plane.leveling).toBe(false);
  }

  p.run(12, yoke("roll", -.8));
  p.run(1, yoke("roll", 0), { kind: "wingsLevel" });
  expect(p.plane.leveling).toBe(true);
  const active = p.s;
  p.run(1, yoke("roll", .3));
  expect(p.plane.leveling).toBe(false);
  expect(p.review.events.at(-2)?.detail).toContain("Manual input");
  p.s = pause(active);
  expect(p.plane.leveling).toBe(false);
  expect(p.review.events.at(-2)?.detail).toContain("Paused");
  p.s = active;
  p.run(1, { kind: "return", text: "Heading back." });
  expect(p.plane.leveling).toBe(false);
  expect(p.review.events.at(-2)?.detail).toContain("Return planned");
  p.s = active;
  p.run(1, throttle(NaN));
  expect(p.view.stage).toBe("stopped");
  expect(p.plane.leveling).toBe(false);
  expect(p.review.events.at(-2)?.detail).toContain("Limit");
});

it("permits hand-flown turns of different duration and bank without assigning a course", () => {
  const p = new Pilot(overBridge);
  const atBridge = p.s;
  // Use lagged instruments alone for timing. First release roll pressure
  // and hold that bank through the turn. Deliberately choose when to
  // return the wings to level. There is no dam or heading capture.
  for (const [ticks, heading, delay] of [[15, 204, 0], [17, 204, 2], [18, 205, 5], [20, 205, 3]]) {
    const q = new Pilot(atBridge);
    q.run(ticks, yoke("roll", -1));
    q.run(1, yoke("roll", 0));
    while (q.view.seat.reading.readings.headingMagDeg! > heading && q.tick < atBridge.tick + 600) q.run(1);
    q.run(delay);
    const rollout = q.tick;
    q.run(ticks, { kind: "wingsLevel" });
    expect(q.plane.leveling).toBe(false);
    expect(q.review.events.slice(-3, -1).map(e => e.tick)).toEqual([rollout, rollout + ticks]);
    q.run(atBridge.tick + 5740 - q.tick);
    const dam = q.review.landmarks[1];
    expect(dam.distanceM, "bank " + ticks).toBeLessThan(463);
    expect(q.review.unresolved).toContain("Dam · Visual identification unconfirmed.");
    expect(q.view.stage).toBe("cruise");
  }
}, 30_000);

it("does not validate a sighting retrospectively when the airplane later comes within range", () => {
  const p = new Pilot(lifted);
  p.run(10);
  p.run(1, { kind: "mark", landmark: "dam", seen: true });
  expect(p.review.unresolved.join(" ")).toContain("Dam · Reported beyond modeled visibility");
  expect(JSON.stringify(p.view)).not.toContain("beyond modeled visibility");
  p.bridge();
  expect(p.review.unresolved.join(" ")).toContain("Dam · Reported beyond modeled visibility");
  p.run(1, { kind: "mark", landmark: "dam", seen: true });
  expect(p.review.unresolved.join(" ")).not.toContain("beyond modeled visibility");
  expect(p.review.unresolved.join(" ")).toContain("Dam · No measured pass");
}, 15_000);

it("distinguishes release from positive climb and allows a return plan at the actual handoff", () => {
  const p = new Pilot(lifted);
  expect(p.view.seat).toMatchObject({ surface: null, releaseAt: p.tick, inFlight: false });
  p.run(1);
  expect(p.view.seat).toMatchObject({ surface: null, inFlight: false });
  p.run(1, { kind: "return", text: "Too soon." });
  expect(p.view.seat).toMatchObject({ inFlight: true, notebook: { plan: null } });
  p.run(1, { kind: "return", text: "Head back." });
  expect(returnSnapshot(p.world)?.notebook.plan?.text).toBe("Head back.");
});

it("cannot identify a silent gap, a fabricated time or an earlier Ground note as an audible Tower call", () => {
  const p = new Pilot();
  p.start();
  p.tune();
  p.run(599 - p.age);
  p.run(170, { kind: "call", text: ready, turn: p.view.seat.ground.turn });
  const gaps = p.view.seat.captions.filter(c => c.channelKHz === 119850);
  expect(gaps.map(c => c.text)).toEqual(["", ""]);
  const ticks = [p.view.seat.notes[0].tick, gaps[0].tick, gaps[1].tick, p.tick + 999];
  for (const tick of ticks) p.run(1, { kind: "address", answer: "other", tick });
  expect(p.world.outbound!.nav.book.addresses).toEqual([]);
  expect(p.review.unresolved).toContain("No complete call for another aircraft identified.");
});
