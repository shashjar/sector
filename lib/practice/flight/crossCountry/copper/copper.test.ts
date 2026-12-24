import { PerspectiveCamera } from "three";
import { beforeAll, expect, it } from "vitest";
import { overDam } from "../../airwork/flight";
import { scheduleAirtime, startAirtime } from "../../airtime";
import { startCockpit } from "../../cockpit";
import { observeAir } from "../../dynamics";
import type { HomeCommand, Switch } from "../../homePhase";
import { changeInstruments, instrumentSeat, startIndications, type InstrumentCommand } from "../../indications";
import type { Plane } from "../../outboundPhase/aircraft";
import { forward, project, setCamera, viewport, worldPoint } from "../../projection";
import { copperBroadcastText, copperIssue } from "../copperWeather";
import { advanceCopper, commandCopper, observeCopper, reviewCopper, startCopper, type Copper, type CopperEntry } from ".";
import { globalPoint, localPoint, mill as millFix, origin } from "./field";
import { encounter } from "./traffic";
import { copperWords } from "./words";

function entry(east = -8, north = -14, courseTrueDeg = 180): CopperEntry {
  const f = overDam();
  const initial = observeAir({
    ...f.air, positionM: [east * 1852, north * 1852, f.air.positionM[2]], courseTrueDeg,
  }, f.controls, f.weather);
  if (initial.kind !== "airborne") throw new Error("Invalid flight");
  const air = initial.sample;
  const indications = startIndications({ ...f, motion: { kind: "air", ...air } }, f.indications.stack.com);
  const { manual, pending, assist, look } = startCockpit("ready");
  const plane: Plane = {
    manual: { ...manual, parkingBrake: false }, pending, assist, look, reject: false, limited: false,
    enteredAt: null, rollAt: null, releaseAt: null, leveling: false, turning: false,
    vehicle: { mode: "air", sample: { ...f, air, indications } },
  };
  return {
    plane, air: startAirtime(), busy: [], captions: [], submitted: [], notes: [],
    issue: copperIssue, heardAt: null, turn: { sequence: 34 },
  };
}

class Pilot {
  constructor(public w = startCopper(entry())!) {}
  get seat() { return observeCopper(this.w).seat; }
  get tick() { return this.w.radio.air.tick; }
  input(c: HomeCommand) { this.w = commandCopper(this.w, c, this.tick + 1); }
  step() {
    const tick = this.tick + 1;
    const old = this.w.plane.vehicle.sample;
    this.w = advanceCopper(this.w, tick);
    if (this.w.limitation) return;
    const { indications, systems, tick: actual } = this.w.plane.vehicle.sample;
    const [x, y] = indications.positionM, [e, n] = old.indications.positionM;
    if (actual !== tick || tick !== indications.tick || this.w.traffic.targets.tick !== tick ||
      this.w.radio.air.tick !== tick || !(Math.hypot(x - e, y - n) <= 58 * .05)) throw new Error("Discontinuity at " + tick);
    const controls = systems.controls;
    const burns = old.systems.engine.kind === "running" && controls.mixture === "run" && controls.fuelValve && controls.ignition !== "off";
    const debit = burns ? (6 + 24 * controls.throttle) / 72000 : 0;
    if (Math.abs(old.systems.fuelL - systems.fuelL - debit) > 1e-10) throw new Error("Fuel mismatch at " + tick);
  }
  wait(ready: (w: Copper) => boolean) {
    for (let i = 0; i < 16000; i++) {
      if (ready(this.w)) return;
      if (this.w.ended) break;
      this.step();
    }
    const w = this.w;
    throw new Error(JSON.stringify({
      tick: this.tick, at: w.pattern.flight.air.positionM, course: w.pattern.flight.air.courseTrueDeg,
      route: w.pattern.route, phase: w.wheels?.phase, exit: w.wheels?.exitSelected, here: w.wheels?.aircraft.surface,
      grant: w.radio.grant, notes: w.radio.notice, limitation: w.limitation,
    }));
  }
  tune(value: string) {
    this.input({ kind: "com", action: { kind: "standby", com: 1, value } });
    this.input({ kind: "com", action: { kind: "transfer", com: 1 } });
  }
  send(text: string) { this.input({ kind: "call", turn: this.seat.ground.turn, text }); }
  say(key: keyof typeof copperWords) {
    this.send(copperWords[key]);
    this.wait(w => !w.radio.pilot);
  }
}

let start: Copper, mill: Copper, joined: Copper, downwind: Copper, final: Copper, heard: Copper, cleared: Copper;
let last: Copper, landed: Copper, atTurn: Copper, beforeClear: Copper, clearedRunway: Copper;
let taxi: Copper, parked: Copper, secured: Copper;

beforeAll(() => {
  const p = new Pilot();
  start = p.w;
  p.input({ kind: "guide", leg: "quarry" });
  p.tune("125.325");
  p.wait(w => w.radio.heardAt !== null);
  p.tune("118.650");
  p.wait(w => w.millAt !== null);
  mill = p.w;
  p.say("inbound");
  p.wait(w => !!w.radio.grant?.heard);
  p.say("entry");
  joined = p.w;
  p.input({ kind: "guide", leg: "join" });
  p.wait(w => !!w.pattern.route.downwind);
  downwind = p.w;
  p.input({ kind: "guide", leg: "base" });
  p.wait(w => !!w.pattern.route.base);
  p.input({ kind: "guide", leg: "final" });
  p.wait(w => !!w.pattern.route.final);
  final = p.w;
  p.say("final");
  p.wait(w => w.radio.grant?.order === "land" && w.radio.grant.heard);
  heard = p.w;
  p.say("land");
  cleared = p.w;
  p.input({ kind: "identify", runway: "27" });
  p.input({ kind: "guide", leg: "flare" });
  p.wait(w => { if (w.wheels) return true; last = w; return false; });
  landed = p.w;
  p.wait(w => !!w.radio.grant?.heard);
  p.say("exit");
  p.input({ kind: "surface", action: "taxi" });
  p.wait(w => w.wheels?.phase === "exit");
  atTurn = p.w;
  p.wait(w => { if (w.wheels?.clearedAt) return true; beforeClear = w; return false; });
  p.wait(w => w.wheels?.phase === "clear");
  clearedRunway = p.w;
  p.tune("121.950");
  p.say("clear");
  p.wait(w => !!w.radio.grant?.heard);
  p.say("taxi");
  taxi = p.w;
  p.input({ kind: "surface", action: "park" });
  p.wait(w => w.wheels?.phase === "shutdown");
  parked = p.w;
  const switches: Switch[] = ["parkingBrake", "trim", "flapsDeg", "avionics", "mixture", "ignition", "fuelValve"];
  for (const control of switches) p.input({ kind: "shutdown", action: { kind: "switch", control } });
  p.wait(w => !!w.wheels && w.wheels.aircraft.systems.flapsDeg === 0);
  for (const control of ["battery", "alternator"] as const) p.input({ kind: "shutdown", action: { kind: "switch", control } });
  p.wait(() => p.seat.endChecks!.rows.every(r => r.state === "Open"));
  for (let index = 0; index < 3; index++) {
    p.input({ kind: "shutdown", action: { kind: "check", index, revision: p.seat.endChecks!.revision } });
  }
  p.step();
  secured = p.w;
}, 30000);

it("flies a measured South Fork arrival and stop with separate landing, exit and taxi exchanges", () => {
  const report = reviewCopper(secured);
  expect(report).toMatchObject({
    assisted: true, end: "secured", receivedAt: 208, millAt: 5748, entryAt: 6048, landingAt: 14630,
    touchdown: { tick: 16128 }, clearedAt: 18936, stoppedAt: 19045, taxiAt: 19353, parkedAt: 20133,
    endChecks: { ready: true, volts: null, rpm: 0 }, unresolved: [],
  });
  expect(report.calls.filter(c => c.speaker === "You").map(c => c.channelKHz))
    .toEqual([118650, 118650, 118650, 118650, 118650, 121950, 121950]);
  expect(report.calls.filter(c => c.revision).map(c => c.revision)).toEqual(["entry", "land", "exit", "taxi"]);
  expect(secured.radio.air.tick).toBe(20215);
  expect(secured.plane.vehicle.sample.systems.fuelL).toBeCloseTo(67.61570608, 7);
  expect(observeCopper(secured).seat.picture?.pose.positionM).toEqual([-7868, -31704, 0]);
  expect(secured.radio.grant).toBeNull();
  expect(advanceCopper(secured, 20216)).toBe(secured);
});

it("keeps bearings, full report identity, clock and expired world course across the translation", () => {
  expect(origin).toEqual([-7408, -31484]);
  expect(millFix).toEqual([-12964, -38892]);
  expect(localPoint(globalPoint([-460, -220]))).toEqual([-460, -220]);
  const [sx, sy] = start.plane.vehicle.sample.indications.positionM;
  const a = Math.atan2(millFix[0] - sx, millFix[1] - sy) * 180 / Math.PI;
  expect(a).toBeCloseTo(171.86989765, 6);
  expect(Math.hypot(origin[0] - sx, origin[1] - sy)).toBe(5 * 1852);
  const seen = start.plane.vehicle.sample.indications;
  const keys: InstrumentCommand[] = [
    { kind: "press", id: "navigator-add" }, { kind: "turn", id: "navigator-inner", direction: 1 },
    { kind: "press", id: "navigator-add" }, { kind: "press", id: "navigator-load" },
    { kind: "press", id: "navigator-act" }, { kind: "press", id: "navigator-src" },
  ];
  const active = keys.reduce(changeInstruments, seen);
  const v = start.plane.vehicle;
  if (v.mode !== "air") throw new Error();
  const initial: CopperEntry = {
    ...entry(), plane: { ...start.plane, vehicle: { mode: "air", sample: { ...v.sample, indications: { ...active, quarryPassed: true } } } },
  };
  const p = new Pilot(startCopper(initial)!);
  for (let i = 0; i < 3; i++) {
    expect(instrumentSeat(p.w.plane.vehicle.sample.indications).readings).toMatchObject({
      gpsPassed: true, leg: 0, gpsDistanceNm: null, gpsBearingMagDeg: null, deviation: null,
    });
    expect(p.seat.picture?.pose.positionM).toEqual([sx, sy - 2.25 * i, v.sample.air.positionM[2]]);
    p.step();
  }
  expect(advanceCopper(start, 2)).toMatchObject({ ended: true, limitation: expect.stringContaining("tick") });
});

it("rejects stale or foreign weather and retains only prior Copper receipts for copied pages", () => {
  const p = new Pilot();
  p.tune("125.325");
  p.wait(w => w.radio.heardAt === 208);
  p.step();
  const { plane, radio: { captions, air, heardAt } } = p.w;
  const input = { ...entry(), plane, captions, air, heardAt };
  const page = {
    tick: 209, reportId: 208, notes: { code: "Alfa", time: "1800Z", wind: "", altimeter: "", runway: "", notice: "" },
  };
  expect(startCopper({ ...input, copies: [page] })?.radio.copies).toEqual([page]);
  expect(startCopper({ ...input, copies: [{ ...page, tick: 208 }] })).toBeNull();
  expect(startCopper({ ...input, copies: [{ ...page, tick: 210 }] })).toBeNull();
  expect(startCopper({ ...input, copies: [{ ...page, reportId: 44 }] })).toBeNull();
  expect(startCopper({ ...input, copies: Array(17).fill(page) })).toBeNull();
  expect(startCopper({ ...input, captions: [{ ...captions[0], channelKHz: 124600 }] })).toBeNull();
  expect(startCopper({ ...input, captions: [{ ...captions[0], text: copperBroadcastText + " amended" }] })).toBeNull();
  const mixed = scheduleAirtime(air, { tick: 210, id: 3, source: "tower", text: "Skyhawk 734KT.", channelKHz: 119850 }, p.seat.com);
  expect(startCopper({ ...input, air: mixed })).toBeNull();
  for (const f of [entry(-9.01), entry(-4.99), entry(-8, -15.51), entry(-8, -12.49)]) expect(startCopper(f)).toBeNull();
});

it("never attaches a new page for a clipped repeat to an older complete ATIS", () => {
  const p = new Pilot();
  p.tune("125.325");
  p.wait(w => w.radio.heardAt !== null);
  const original = p.seat.ground.reportId;
  expect(original).toBe(208);
  // Begin the next broadcast in range, then change frequency mid-sentence.
  p.wait(w => w.radio.air.tick === 340);
  p.tune("118.650");
  p.wait(w => w.radio.air.tick === 448);
  expect(p.seat.captions.at(-1)?.notice).toBeTruthy();
  expect(p.seat.ground.reportId).toBeNull();
  expect(reviewCopper(p.w).receivedAt).toBe(original);
  const notes = { code: "Alfa", time: "", wind: "", altimeter: "", runway: "", notice: "" };
  p.input({ kind: "copy", turn: p.seat.ground.turn, notes });
  p.step();
  // Deliberately retained drafts still carry the exact earlier receipt.
  p.input({ kind: "copy", turn: p.seat.ground.turn, notes, reportId: original });
  p.step();
  p.tune("125.325");
  p.wait(w => w.radio.air.tick === 688);
  expect(p.seat.ground.reportId).toBe(688);
  expect(p.seat.ground.copies.map(c => c.reportId)).toEqual([null, original]);
});

it("withholds a join on early, missed and wrong-station calls, and permits a deliberate repair", () => {
  const p = new Pilot(mill);
  p.input({ kind: "guide", leg: "join" });
  expect(p.w.guide).toBe("quarry");
  const stale = p.seat.ground.turn;
  p.tune("119.850");
  p.say("inbound");
  expect(p.w.radio.grant).toBeNull();
  p.tune("118.650");
  p.input({ kind: "call", turn: stale, text: copperWords.inbound });
  expect(p.w.radio.pilot).toBeNull();
  p.say("inbound");
  p.tune("119.850");
  p.tune("118.650");
  p.wait(w => !w.radio.air.pending.some(a => a.transmission.source === "tower"));
  expect(p.w.radio.grant?.heard).toBe(false);
  expect(p.seat.captions.at(-1)?.text).not.toContain("downwind");
  p.say("entry");
  expect(p.w.radio.entryAt).toBeNull();
  p.say("repeatTower");
  p.wait(w => !!w.radio.grant?.heard);
  p.say("entry");
  expect(p.w.radio.entryAt).toBe(p.tick);
});

it("omits the controller decision from the record for a missed or clipped clearance", () => {
  for (const delay of [0, 25]) {
    const p = new Pilot(final);
    p.say("final");
    const start = p.tick;
    p.wait(w => w.radio.air.tick === start + delay);
    p.tune("119.850");
    p.wait(w => !w.radio.air.pending.some(a => a.transmission.source === "tower"));
    const line = reviewCopper(p.w).calls.at(-1)!;
    expect(line.status).toBe(delay ? "partial" : "missed");
    expect(line.revision).toBeNull();
    expect(line.text).not.toEqual(expect.stringContaining("cleared to land"));
    expect(p.w.radio.grant?.heard).toBe(false);
  }
});

it("blocks wrong, uncertain and competing calls on the actual transmitter", () => {
  for (const text of [
    copperWords.land.replace("734KT", "734TK"), copperWords.land.replace("27", "09"),
    "Unable " + copperWords.land, copperWords.land + " Cross Runway 18.", "Cleared to land, Skyhawk 734KT.",
  ]) {
    const p = new Pilot(heard);
    p.send(text);
    p.wait(w => !w.radio.pilot);
    expect(p.w.radio.landingAt).toBeNull();
  }
  const p = new Pilot(heard);
  p.send(copperWords.land);
  p.step();
  p.tune("119.850");
  p.wait(w => !w.radio.pilot);
  expect(p.w.radio.landingAt).toBeNull();
  expect(p.w.radio.notice).toContain("interrupted");
  p.tune("118.650");
  p.say("land");
  expect(p.w.radio.landingAt).toBe(p.tick);
});

it("keeps the exact contact fraction separate from radio completion, runway identification and the go-around", () => {
  const tick = landed.radio.air.tick;
  const duration = cleared.radio.air.tick - heard.radio.air.tick;
  for (const offset of [0, 1]) {
    const p = new Pilot(heard);
    p.input({ kind: "identify", runway: "27" });
    p.input({ kind: "guide", leg: "flare" });
    p.wait(w => w.radio.air.tick === tick - duration - offset);
    p.send(copperWords.land);
    p.wait(w => !!w.wheels || w.ended);
    expect(!!p.w.wheels).toBe(offset === 1);
    if (!offset) expect(p.w.limitation).toContain("landing authority");
  }
  const contact = landed.touchdown!;
  expect(contact.fraction).toBeCloseTo(.81867251, 6);
  const remainder = .05 * (1 - contact.fraction);
  const travel = contact.speedMps * remainder + .5 * (.1 * 2 - .2) * remainder ** 2;
  expect(landed.wheels!.aircraft.surface.eastM).toBeCloseTo(contact.xM - travel, 8);
  for (const runway of ["09", null] as const) {
    const p = new Pilot(last);
    p.input({ kind: "identify", runway });
    p.step();
    expect(p.w.wheels).toBeNull();
    expect(p.w.limitation).toContain("runway not identified");
  }
  for (const [from, end] of [[last, "unsupported"], [cleared, "go-around"]] as const) {
    const p = new Pilot(from);
    p.input({ kind: "goAround" });
    p.wait(w => w.ended);
    expect(p.w.end).toBe(end);
    expect(p.w.wheels).toBeNull();
    expect(p.w.radio.grant).toBeNull();
  }
});

it("keeps the go-around decision and withdrawal visible after a manual takeover", () => {
  const p = new Pilot(cleared);
  expect(p.seat.copper.goingAround).toBe(false);
  p.input({ kind: "goAround" });
  p.step();
  expect(p.seat.copper).toMatchObject({ goingAround: true, guide: "climb" });
  p.input({ kind: "control", frame: { source: "keyboard",
    actions: [{ kind: "set", control: "throttle", value: .85 }] } });
  p.step();
  expect(p.seat.copper).toMatchObject({ goingAround: true, guide: "off", availableGuide: [] });
  expect(p.w.radio.grant).toBeNull();
  const manual = p.w;
  p.input({ kind: "goAround" });
  expect(p.w).toBe(manual);
});

it("uses full traffic and ownship footprints at separate entry and exit instants", () => {
  expect(downwind.pattern.flight.air.positionM[0]).toBeLessThan(-1500);
  expect(final.pattern.route.midpoint?.tick).toBe(10945);
  const epoch = start.traffic.epoch;
  for (const [tick, status] of [[10361, "unknown"], [10362, "occupied"], [11652, "occupied"], [11653, "clear"]] as const) {
    const t = encounter(tick, epoch);
    expect(t.traffic).toBe(status);
    const [x, y, z] = t.targets.shapes[1].positionM;
    if (tick === 10362) expect([x, y, z]).toEqual([-6968, -31484, 0]);
    if (tick >= 11652) expect(y + 6.2 < -31544).toBe(status === "clear");
  }
  // At the leader’s actual contact a glance to the left includes it.
  // Frustum evidence alone does not establish recognition or a report.
  const viewer = new Pilot(downwind);
  viewer.wait(w => w.radio.air.tick === 10362);
  const { picture, targets } = viewer.seat;
  const area = viewport(320, 480), lens = new PerspectiveCamera();
  const point = worldPoint(targets.shapes[1].positionM);
  setCamera(lens, picture!.pose, forward, area);
  expect(project(lens, area, point)).toBeNull();
  setCamera(lens, picture!.pose, { ...forward, yawDeg: -50, downDeg: 8 }, area);
  expect(project(lens, area, point)?.rangeM).toBeLessThan(2600);
  expect(beforeClear.wheels!.aircraft.surface.northM + 6.2).toBeGreaterThan(-60);
  const p = new Pilot(beforeClear);
  p.step();
  expect(p.w.wheels!.aircraft.surface.northM + 6.2).toBeLessThan(-60);
  expect(p.w.wheels!.phase).toBe("exit");
  p.tune("121.950");
  p.say("clear");
  expect(p.w.wheels?.phase).toBe("clear");
  expect(p.w.radio.taxiAt).toBeNull();
});

it("cannot move on an incomplete, stale, contradicted or unconfirmed Ground exchange", () => {
  const p = new Pilot(clearedRunway);
  const here = p.w.plane.vehicle.sample.indications.positionM;
  p.input({ kind: "surface", action: "park" });
  p.step();
  p.say("clear");
  expect(p.w.radio.grant).toBeNull();
  p.tune("121.950");
  p.say("clear");
  p.wait(w => !!w.radio.grant?.heard);
  p.send("Taxi to West ramp via Foxtrot, Skyhawk 734KT.");
  p.wait(w => !w.radio.pilot);
  expect(p.w.radio.taxiAt).toBeNull();
  p.input({ kind: "surface", action: "park" });
  p.step();
  expect(p.w.plane.vehicle.sample.indications.positionM).toEqual(here);
  p.say("taxi");
  p.input({ kind: "surface", action: "park" });
  p.send("Confirm Lima, Skyhawk 734KT.");
  p.step();
  expect(p.w.plane.vehicle.sample.indications.positionM).toEqual(here);
  const stopped = new Pilot(atTurn);
  stopped.input({ kind: "surface", action: "brake" });
  stopped.wait(w => w.ended);
  expect(stopped.w.end).toBe("stopped");
  expect(stopped.w.wheels?.aircraft.surface.speedMps).toBe(0);
});

it("respects a held brake and never credits shutdown before checks and an actual stop", () => {
  const p = new Pilot(taxi);
  const control = (value: number): HomeCommand => ({ kind: "control", frame: {
    source: "touch", actions: [{ kind: "hold", control: "brake", value }],
  } });
  p.input(control(1));
  p.step();
  p.input({ kind: "surface", action: "park" });
  p.step();
  expect(p.w.wheels?.phase).toBe("clear");
  p.input(control(0));
  p.input({ kind: "surface", action: "park" });
  p.step();
  expect(p.w.wheels?.phase).toBe("taxi");
  const q = new Pilot(parked);
  q.input({ kind: "shutdown", action: { kind: "aside" } });
  q.step();
  expect(q.seat.endChecks).toMatchObject({ ready: false, interrupted: true });
  expect(q.w.ended).toBe(false);
});

it("allows time to finish the radio work and declines an infeasible assisted join", () => {
  for (const [east, north, heading] of [[-9, -15, 210], [-5, -13, 180], [-7.38715, -13.75756, 180]]) {
    const p = new Pilot(startCopper(entry(east, north, heading))!);
    p.input({ kind: "guide", leg: "quarry" });
    p.tune("125.325");
    p.wait(w => !!w.radio.heardAt);
    p.tune("118.650");
    p.wait(w => !!w.millAt);
    p.say("inbound");
    p.wait(w => !!w.radio.grant?.heard);
    p.say("entry");
    const finish = p.tick + 600;
    p.wait(w => w.radio.air.tick === finish);
    p.input({ kind: "guide", leg: "join" });
    expect(p.w.guide).toBe("join");
    p.wait(w => !!w.pattern.route.downwind);
    expect(p.w.pattern.flight.air.positionM[0]).toBeLessThan(-800);
  }
  const p = new Pilot(joined);
  p.wait(w => w.pattern.flight.air.positionM[1] < -9000);
  p.input({ kind: "guide", leg: "join" });
  expect(p.w.guide).toBe("quarry");
  expect(p.w.notice).toContain("Outside");
}, 30000);
