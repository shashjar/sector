import { beforeAll, expect, it } from "vitest";
import { arrivalAuthority, changeArrival } from "../arrivalRadio";
import { clearances, checkAction } from "../clearances";
import { copyFields } from "../ground";
import { returnSnapshot } from "../outboundPhase";
import { briefLimit, noteVersions } from "../parkedLesson";
import { checkpoint, exit, fork, frame, pause, resume, submit } from "../session";
import type { Observation, Scan } from "../trafficView";
import {
  landingSnapshot, observeInbound, practiceInbound, reviewInbound, startInbound,
  type InboundCommand, type InboundSession,
} from ".";
import { position } from "./geometry";
import { control, Pilot, words } from "./replay";

let bridge: InboundSession, full: InboundSession, handoff: InboundSession, quarry: InboundSession;
let report: InboundSession, sequence: InboundSession, downwind: InboundSession, base: InboundSession;
let final: InboundSession, heard: InboundSession, cleared: InboundSession, last: InboundSession, landed: InboundSession;

// Branch from the same unmodified prefix, never from assigned altitude,
// heading, clock, fuel, reception or clearance. All occurrences come
// from some combination of commands and actual observed motion.
beforeAll(() => {
  const p = new Pilot();
  p.depart();
  const q = new Pilot(p.session);
  q.exercise();
  q.plan();
  full = q.session;
  p.plan();
  bridge = p.session;
  p.begin("normal");
  handoff = p.session;
  p.quarry();
  quarry = p.session;
  p.join();
  p.midfield();
  report = p.session;
  p.call(words.midpoint);
  sequence = p.session;
  p.call(words.unseen);
  downwind = p.session;
  p.run(1, { kind: "identify", runway: "27" }, { kind: "guide", leg: "base" });
  p.until(() => p.inbound.pattern.route.leg === "base");
  base = p.session;
  p.run(1, { kind: "guide", leg: "final" });
  p.until(() => p.inbound.pattern.route.leg === "final");
  final = p.session;
  p.run(1);
  p.quiet();
  heard = p.session;
  p.cleared();
  cleared = p.session;
  p.until(() => {
    const { positionM, groundMps } = p.air;
    return positionM[2] + groundMps[2] * .05 <= 0;
  });
  last = p.session;
  p.finish();
  landed = p.session;
}, 120_000);

function seat(p: Pilot) {
  const v = observeInbound(p.world);
  if (v.stage !== "inbound") throw new Error("No approach");
  return v.seat;
}
function review(p: Pilot) { return reviewInbound(p.world).arrival!; }
function open(p: Pilot) {
  const tower = p.inbound.radio.tower;
  return checkAction(tower.ledger, clearances.land, clearances.land.actions[0]);
}
function aligned(p: Pilot) {
  const { picture, reading, settings, com, targets } = seat(p);
  expect([targets.tick, picture?.tick, p.inbound.radio.air.tick, p.inbound.plane.vehicle.sample.tick])
    .toEqual([p.tick, p.tick, p.tick, p.tick]);
  expect(settings.controls).toEqual(picture?.controls);
  expect(com).toEqual(reading.readings.com);
  expect(picture?.pose.positionM.slice(0, 2)).toEqual(p.inbound.plane.vehicle.sample.indications.positionM);
}

it("cannot enter from the ramp or from a pilot-provided position or clearance", () => {
  const p = new Pilot(startInbound("west", { kind: "ready", trial: "normal" }));
  p.run(1, { kind: "inbound", trial: "normal" }, { kind: "identify", runway: "27" }, { kind: "guide", leg: "final" });
  expect(observeInbound(p.world)).toMatchObject({ stage: "ramp", supplied: false, canReturn: false });
  expect(landingSnapshot(p.world)).toBeNull();
  expect(reviewInbound(p.world).arrival).toBeNull();
});

it("transfers both return points without resetting the aircraft, interrupting ATIS or advancing twice", () => {
  for (const s of [bridge, full]) {
    const p = new Pilot(s);
    const snapshot = returnSnapshot(p.world.previous)!;
    const { flight, radio, notebook } = snapshot;
    const { tick, air, systems } = flight;
    expect(air.positionM[0]).toBeCloseTo(s === bridge ? -9244.056 : -15803.174, 2);
    expect(tick).toBe(s === bridge ? 17423 : 23933);
    expect(practiceInbound(p.world)).toBe("the return plan");
    const draft = p.say(words.inbound);
    const atis = radio.ground.pending.atis;
    expect(atis).toBeTruthy();
    p.run(1, { kind: "inbound", trial: "normal" }, draft, { kind: "guide", leg: "quarry" });
    aligned(p);
    const { pattern, traffic, plane } = p.inbound;
    expect(plane.vehicle.sample).toBe(pattern.flight);
    expect(pattern.flight.tick).toBe(tick + 1);
    expect(pattern.flight.systems.fuelL).toBeCloseTo(systems.fuelL - 18 * .05 / 3600, 9);
    expect(pattern.flight.systems.batteryAh).toBe(systems.batteryAh);
    air.positionM.forEach((coordinate, i) =>
      expect(p.air.positionM[i]).toBeCloseTo(coordinate + .05 * air.groundMps[i], 11));
    expect(p.inbound.notebook).toBe(notebook);
    expect(p.inbound.radio.ground.pending.atis).toBe(atis);
    expect(p.inbound.radio.air.pending.some(row => row.transmission === atis)).toBe(true);
    expect(p.inbound.radio.tower.journal).toEqual([]);
    expect(seat(p).beganAt).toBe(9405);
    expect(seat(p).arrival).toMatchObject({
      beganAt: tick + 1, guide: "off", positionHelp: "off", identified: null, circuit: 1, descentFull: false,
    });
    expect(review(p).assisted).toBe(false);
    expect(traffic.targets.shapes).toHaveLength(3);
    expect(traffic.targets.shapes.slice(0, 2)).toEqual(traffic.previous.targets.shapes);
    expect(traffic.targets.shapes[0]).toEqual(snapshot.traffic.targets.shapes[0]);
    expect(traffic.targets.shapes[1].positionM[0]).toBeLessThan(snapshot.traffic.targets.shapes[1].positionM[0]);
    expect(traffic.leader.positionM[0] - p.air.positionM[0]).toBeGreaterThan(16093.44);
    p.run(1, draft); // old Tower turn, after transition
    expect(p.inbound.radio.tower.journal).toEqual([]);
    expect(reviewInbound(p.world).unresolved.length > 0).toBe(s === bridge);
    expect(p.inbound.pattern.permission).toBe("none");
  }
});

it("synchronizes the early return, actual negative-contact report, explicit release and fractional landing", () => {
  const p = new Pilot(landed), r = review(p);
  const done = landingSnapshot(p.world)!;
  expect(p.session.status).toBe("paused");
  expect(seat(p).arrival.landed).toBe(true);
  expect(seat(p).limitation).toBeNull();
  aligned(p);
  expect(r.unresolved).toEqual([]);
  expect(r.assisted).toBe(true);
  expect(r.information).toMatchObject({
    firstHeard: 184, firstCopy: 185, currentHeard: 184, currentCopy: 185, changed: null, acknowledged: "A", contact: 21303,
  });
  expect(r.calls.filter(row => row.speaker === "Tower").map(row => row.finished)).toEqual([
    21518, 26068, 26180, 27101, 28343, 29394,
  ]);
  expect(r.trafficReports).toEqual([
    { tick: 26069, circuit: 1, finished: 26104, claim: "unseen", supported: false, visibleFrom: null, lostAt: null },
  ]);
  expect(r.calls.find(row => row.finished === 28343)?.text).toMatch(/preceding traffic clear/);
  expect(r.calls.find(row => row.finished === 27101)?.text).toMatch(/Base at your discretion, Runway 27/);
  expect(p.inbound.radio.tower.base).toEqual({ sequenced: 25952, received: 27101 });
  expect(r.events.find(row => row.detail === "Preceding aircraft · clear")?.tick).toBe(28284);
  expect(r.permissions.map(row => [row.tick, row.state])).toEqual([
    [17424, "open"], [29318, "issued"], [29394, "heard"], [29462, "acknowledged"], [31051, "used"],
  ]);
  expect(r.touchdown?.reason).toBeNull();
  const { contact, aircraft } = done;
  expect(contact.tick).toBe(31051);
  expect(contact.priorIndications.tick).toBe(contact.tick - 1);
  expect(aircraft.indications.tick).toBe(contact.tick);
  expect(aircraft.systems).toBe(contact.systems);
  const { sample, remainingSec, airFraction } = contact.contact;
  expect(airFraction).toBeGreaterThan(0);
  expect(airFraction).toBeLessThan(1);
  expect(remainingSec).toBeCloseTo(.05 * (1 - airFraction), 12);
  const [x, y] = sample.positionM;
  const speed = -sample.groundMps[0];
  const acceleration = 2 * contact.controls.drive - .2;
  expect(speed).toBeCloseTo(29.064, 3);
  expect(-sample.groundMps[2]).toBeGreaterThan(.8);
  expect(-sample.groundMps[2]).toBeLessThan(1.2);
  expect(aircraft.surface.eastM).toBeCloseTo(x - speed * remainingSec - acceleration * remainingSec ** 2 / 2, 9);
  expect(aircraft.surface.northM).toBe(y);
  expect(Math.abs(y)).toBeLessThan(.1);
  expect(aircraft.surface.headingTrueDeg).toBe(270);
  expect(open(p)).toBe("used");
  expect(p.inbound.radio.tower.ledger.at(-1)?.next).toBe(1);
  expect(p.inbound.radio.tower.touchdown).toBe("authorized");
  expect(resume(p.session, 1)).toBe(p.session);
  const ids = seat(p).ground.journal.filter(line => line.source === "pilot").map(line => line.id);
  expect(ids.length).toBeGreaterThan(10);
  expect(ids.every((n, i) => !i || ids[i - 1] < n)).toBe(true);
});

it("keeps plan, chosen runway and explicit position support independent of a controller response", () => {
  const p = new Pilot(report);
  expect(seat(p).arrival).toMatchObject({ positionHelp: "midfield", identified: null });
  expect(seat(p).arrival.descent?.text).toContain("1,100");
  p.run(1, { kind: "identify", runway: "09" }, { kind: "positionHelp", enabled: false });
  expect(seat(p).arrival.positionHelp).toBe("off");
  expect(review(p).identifications.at(-1)).toMatchObject({ runway: "09" });
  expect(review(p).events.at(-1)?.detail).toBe("Last measured sample");
  expect(review(p).events.at(-2)?.detail).toBe("Position help · Off");
  expect(p.inbound.radio.tower.phase).toBe("report");
  p.run(240);
  expect(position(p.inbound.pattern).point).toBe("unknown");
  p.call(words.midpoint);
  expect(p.inbound.radio.tower.phase).toBe("report");
  expect(seat(p).captions.at(-1)?.text).toMatch(/verify position/);
});

it("suspends input, permits manual override and cannot infer a leg or touchdown from elapsed time", () => {
  const p = new Pilot(handoff);
  const { air, tick } = p;
  p.session = pause(p.session, "typing");
  expect(frame(p.session, 3000)).toBe(p.session);
  expect(p.tick).toBe(tick);
  expect(p.air).toBe(air);
  p.run(1, { kind: "guide", leg: "flare" });
  expect(p.inbound.guide).toBe("quarry");
  p.run(1, control({ kind: "set", control: "throttle", value: .55 }));
  expect(p.inbound.guide).toBe("off");
  expect(review(p).assisted).toBe(true);
  expect(seat(p).settings.controls.throttle).toBe(.55);
  p.run(1, control({ kind: "set", control: "flapsDeg", value: 10 }));
  expect(p.inbound.limitation).toContain("airspeed");
  expect(landingSnapshot(p.world)).toBeNull();

  const q = new Pilot(base);
  q.run(1400);
  expect(q.inbound.pattern.route.final).toBeUndefined();
  expect(q.inbound.pattern.route.overshoot).toBeDefined();
  expect(q.air.positionM[1]).toBeGreaterThan(0);
  expect(q.inbound.radio.tower.ledger).toEqual([]);
  const r = new Pilot(heard);
  r.call(words.land);
  r.finish();
  expect(r.inbound.pattern.end?.reason).toBe("contact sink");
  expect(landingSnapshot(r.world)).toBeNull();
});

it("holds completed clearances to one measured, supported contact and closes them on an immediate go", () => {
  const p = new Pilot(last);
  expect(arrivalAuthority(p.inbound.radio.tower)).toBe(true);
  p.run(1, { kind: "goAround" });
  expect(p.inbound.pattern.end?.reason).toBe("contact during go-around");
  expect(open(p)).not.toBe("available");
  expect(landingSnapshot(p.world)).toBeNull();
  expect(p.inbound.radio.tower.touchdown).toBe("unresolved");
  const q = new Pilot(last);
  q.run(1, { kind: "identify", runway: "09" });
  expect(q.inbound.pattern.end?.reason).toBe("runway not identified");
  expect(q.inbound.radio.tower.touchdown).toBe("unresolved");
  expect(review(q).identifications.map(value => value.runway)).toEqual(["27", "09"]);
  const r = new Pilot(final);
  r.run(1);
  expect(r.inbound.radio.tower.pending.tower?.text).toContain("cleared to land");
  r.run(1, { kind: "goAround" });
  expect(r.inbound.radio.air.pending.some(slot => slot.transmission.source === "tower")).toBe(false);
  r.run(120);
  expect(JSON.stringify(seat(r))).not.toContain("cleared to land");
  expect(r.inbound.radio.tower.journal.at(-1)?.receipt?.status).toBe("discarded");
});

it("cannot backdate a readback ending on the exact fractional contact tick", () => {
  const p = new Pilot(heard);
  p.run(1, { kind: "guide", leg: "flare" });
  p.run(31051 - p.tick - 68); // 6 tokens, 5 digits, one 68-step carrier.
  p.call(words.land);
  expect(p.tick).toBe(31051);
  expect(p.inbound.radio.tower.touchdown).toBe("unresolved");
  expect(p.inbound.radio.tower.ledger.at(-1)?.acknowledged).toBe(false);
  expect(p.inbound.pattern.end?.reason).toBe("landing authority unresolved");
  expect(landingSnapshot(p.world)).toBeNull();
  expect(review(p).calls.at(-1)).toMatchObject({ finished: 31051, status: "received", text: words.land });
});

const volume = (volume: number): InboundCommand => ({ kind: "com", action: { kind: "volume", volume } });
const turnBase: InboundCommand = { kind: "guide", leg: "base" };

function missedBase(how: "blocked" | "partial" | "missed") {
  const p = new Pilot(downwind);
  p.run(27001 - p.tick);
  if (how === "partial") p.run(32);
  if (how === "blocked") p.run(1, p.say("Alder Bend Tower, Skyhawk 734KT, verify traffic ahead, still looking for the traffic."));
  else p.run(1, volume(0));
  p.quiet();
  const attempt = review(p).calls.find(r => r.finished === 27101);
  expect(attempt?.status).toBe(how);
  expect(attempt?.text ?? "").not.toContain("Base at your discretion");
  expect(JSON.stringify(seat(p))).not.toContain("Base at your discretion");
  expect(p.inbound.radio.tower.base?.received).toBeNull();
  p.run(1, volume(35));
  return p;
}

it.each(["missed", "blocked", "partial"] as const)("requires a fresh release after %s words on downwind", how => {
  const p = missedBase(how);
  p.call(words.repeat);
  expect(p.inbound.radio.tower.base?.received).toBe(p.tick);
  expect(seat(p).captions.at(-1)?.text).toContain("Base at your discretion, Runway 27.");
  expect(p.inbound.radio.tower.ledger).toEqual([]);
  expect(p.inbound.radio.tower.sequence).toMatchObject({ report: "unseen", supported: false });
  p.approach();
  expect(open(p)).not.toBe("available");
  p.cleared();
  p.finish();
  expect(landingSnapshot(p.world)).toBeTruthy();
}, 30_000);

it("compares the first actual turn with the preceding receipt, not the arm time or same-step release", () => {
  const reference = new Pilot(downwind);
  reference.run(1, turnBase);
  reference.until(() => reference.air.bankDeg < -5);
  const missed = missedBase("missed");
  // The requested repeat takes 36 pilot steps + 100 controller steps.
  for (const margin of [0, 1]) {
    const p = new Pilot(missed.session);
    p.run(reference.tick - p.tick - 136 - margin, turnBase);
    p.run(136 + margin, p.say(words.repeat));
    expect(p.tick).toBe(reference.tick);
    expect(p.inbound.radio.tower.base?.received).toBe(p.tick - margin);
    expect(p.inbound.limitation).toBe(margin ? null : "Base turn unresolved. Check what you received before turning.");
    expect(landingSnapshot(p.world)).toBeNull();
  }
  const late = new Pilot(missed.session);
  late.run(1400, turnBase);
  expect(late.tick).toBe(reference.tick);
  expect(late.inbound.limitation).toContain("Base turn unresolved");
  expect(late.inbound.radio.tower.ledger).toEqual([]);
  // With no turn ordered, hold the downwind. Measured runway vacancy
  // triggers a new call, not a clearance to land or a change of course.
  missed.run(28500 - missed.tick);
  expect(missed.inbound.pattern.route.base).toBeUndefined();
  expect(missed.inbound.radio.tower.ledger).toEqual([]);
  expect(review(missed).calls.at(-1)?.text).toMatch(/traffic clear. Base at your discretion/);
  expect(missed.inbound.radio.tower.base?.received).toBeGreaterThan(28284);
});

it("allows an immediate climb without radio while still downwind, preserving the measured course", () => {
  const p = missedBase("partial");
  const { courseTrueDeg, positionM } = p.air;
  p.run(200, volume(0), { kind: "goAround" });
  expect(p.inbound.radio.tower.phase).toBe("goAround");
  expect(p.inbound.pattern.going).toBeTruthy();
  expect(p.air.courseTrueDeg).toBeCloseTo(courseTrueDeg, 1);
  expect(p.air.positionM[2]).toBeGreaterThan(positionM[2]);
  expect(seat(p).arrival.availableGuide).not.toContain("crosswind");
  expect(review(p).assisted).toBe(true);
});

it("suspends an acknowledged grant through a repeat, ignoring stale receipts, stale readback and late repair", () => {
  const p = new Pilot(cleared);
  const stale = p.say(words.land);
  const tx = p.inbound.radio.tower.journal.findLast(row => row.transmission.source === "tower")!.transmission;
  p.run(36, p.say(words.repeat));
  const now = p.inbound.radio.tower;
  expect(now.pending.tower?.id).toBeGreaterThan(tx.id);
  expect(changeArrival(now, { kind: "delivery", transmission: tx, receipt: { status: "received" } }, p.tick)).toBe(now);
  p.quiet();
  expect(arrivalAuthority(p.inbound.radio.tower)).toBe(false);
  expect(p.inbound.pattern.permission).toBe("disputed");
  p.run(1, stale);
  expect(p.inbound.radio.tower.pending.pilot).toBeNull();
  const unrepaired = new Pilot(p.session);
  unrepaired.finish();
  expect(unrepaired.inbound.pattern.end?.reason).toBe("landing authority unresolved");
  expect(landingSnapshot(unrepaired.world)).toBeNull();
  const withdrawn = new Pilot(p.session);
  withdrawn.run(1, { kind: "goAround" });
  withdrawn.call(words.land);
  expect(withdrawn.inbound.pattern.permission).toBe("closed");
  expect(arrivalAuthority(withdrawn.inbound.radio.tower)).toBe(false);
  p.call(words.land);
  p.run(1);
  expect(p.inbound.pattern.permission).toBe("land");
  p.finish();
  expect(landingSnapshot(p.world)).toBeTruthy();
  expect(review(p).permissions.slice(-4).map(r => r.state)).toEqual(["acknowledged", "disputed", "acknowledged", "used"]);
});

it("shows selected turns as armed only while flying the preceding leg", () => {
  const p = new Pilot(downwind);
  expect(seat(p).arrival).toMatchObject({ unsure: false, armed: false });
  p.run(1, { kind: "identify", runway: null }, turnBase);
  expect(seat(p).arrival).toMatchObject({ unsure: true, identified: null, guide: "base", armed: true });
  p.until(() => p.air.positionM[0] >= 3400);
  expect(seat(p).arrival).toMatchObject({ guide: "base", armed: false });
  const q = new Pilot(cleared);
  expect(seat(q).arrival).toMatchObject({ guide: "flare", armed: true });
  q.until(() => q.air.positionM[2] <= 2.7);
  expect(seat(q).arrival).toMatchObject({ guide: "flare", armed: false });
});

it("keeps wrong-station and out-of-turn calls out of the arrival answers", () => {
  const ground = (p: Pilot) => p.run(1,
    { kind: "com", action: { kind: "standby", com: 2, value: "121.700" } },
    { kind: "com", action: { kind: "transfer", com: 2 } });
  const p = new Pilot(quarry);
  ground(p);
  p.call(words.inbound.replace("Tower", "Ground") + " with information Alfa.");
  expect(p.inbound.radio.tower.phase).toBe("inbound");
  expect(review(p).calls.at(-1)).toMatchObject({ channelKHz: 121700, status: "received" });
  expect(review(p).information).toMatchObject({ contact: null, acknowledged: null });

  const q = new Pilot(quarry);
  q.call(words.inbound + ".");
  expect(q.inbound.radio.tower.phase).toBe("entry");
  q.call(words.inbound + " with information Alfa.");
  expect(review(q).information).toMatchObject({ contact: 21303, acknowledged: null });

  const r = new Pilot(sequence);
  ground(r);
  r.call(words.unseen);
  expect(review(r).calls.at(-1)).toMatchObject({ channelKHz: 121700, status: "received" });
  expect(review(r).trafficReports).toEqual([]);
});

it("supports, loses and reacquires the assigned silhouette independently of a pilot claim", () => {
  const p = new Pilot(sequence);
  sight(p);
  const record = review(p).trafficReports.at(-1)!;
  expect(record).toMatchObject({ claim: "seen", supported: true, lostAt: null });
  expect(record.visibleFrom).toBe(record.tick);
  expect(p.inbound.radio.tower.sequence?.supported).toBe(true);
  p.run(1);
  expect(p.inbound.radio.tower.sequence).toMatchObject({ report: "seen", supported: false });
  expect(review(p).events.at(-2)?.detail).toBe("Visual continuity lost");
  p.quiet();
  p.run(1, sample(p));
  expect(p.inbound.radio.tower.sequence?.supported).toBe(false);
  sight(p);
  expect(p.inbound.radio.tower.sequence?.supported).toBe(true);
  expect(review(p).trafficReports).toHaveLength(2);
});

function sample(p: Pilot, kind = "good", stale?: Scan["targets"]): InboundCommand {
  const shape: Observation = { cue: "Winged silhouette", relativeDeg: -35, rangeM: 2900, limit: "shape" };
  const hidden: Observation = { ...shape, cue: null, limit: "outside" };
  const partial: Observation = { ...shape, cue: "Indistinct", limit: "partial" };
  const targets = stale ?? p.inbound.traffic.targets;
  return { kind: "observe", scan: { targets, pair: [
    kind === "competing" ? partial : hidden, kind === "wrong" ? shape : hidden,
    kind === "partial" ? partial : kind === "wrong" ? hidden : shape,
  ] } };
}

function sight(p: Pilot, problem = "none") {
  const prior = p.inbound.traffic.targets;
  p.input(p.say(words.seen));
  for (let i = 0; i < 200; i++) {
    if (i === 9 && problem !== "none") {
      if (problem === "missing") p.run(1);
      else if (problem === "conflicting") p.run(1, sample(p), { kind: "observe", scan: null });
      else p.run(1, sample(p, problem, problem === "stale" ? prior : undefined));
    } else p.run(1, sample(p));
    if (!p.inbound.radio.tower.pending.pilot) return;
  }
  throw new Error("Pilot did not unkey");
}

it.each(["missing", "stale", "partial", "wrong", "competing", "conflicting"])(
  "withholds a reported sighting with one %s sample, keeping the claim and exact loss interval",
  problem => {
    const p = new Pilot(sequence);
    sight(p, problem);
    expect(review(p).trafficReports).toMatchObject([{
      tick: sequence.tick + 1, lostAt: sequence.tick + 10, claim: "seen", supported: false,
    }]);
    expect(p.inbound.radio.tower.sequence).toMatchObject({ report: "seen", supported: false });
    expect(p.inbound.radio.tower.phase).toBe("sequence");
    expect(p.inbound.radio.tower.ledger).toEqual([]);
  },
);

it("uses the prior full issue, refuses a stale claim and honors the new readback and measured reporting point", () => {
  const p = new Pilot(bridge);
  p.begin("amended");
  const old = seat(p).ground.copies[0];
  p.run(1210);
  expect(JSON.stringify(seat(p))).not.toContain("Bird activity near the departure end");
  expect(seat(p).ground.copies).toEqual([old]);
  expect(review(p).information.currentCopy).toBeNull();
  p.quarry();
  expect(review(p).information).toMatchObject({ changed: 18624, currentHeard: 18944, currentCopy: null });
  p.call(words.inbound + " with Alfa.");
  expect(p.inbound.radio.tower.phase).toBe("inbound");
  expect(seat(p).captions.at(-1)?.text).toMatch(/verify current airport information/);
  p.run(1, { kind: "copy", turn: p.seat.ground.turn, reportId: old.reportId, notes: old.notes });
  expect(review(p).information.currentCopy).toBeNull();
  p.run(1, { kind: "copy", turn: p.seat.ground.turn, notes: { ...old.notes, code: "Bravo", time: "", notice: "" } });
  expect(seat(p).ground.copies.at(-1)?.notes.notice).toBe("");
  expect(seat(p).ground.copies.at(-1)?.notes.time).toBe("");
  expect(review(p).information.currentCopy).toBe(p.tick);
  p.join("Bravo");
  expect(p.inbound.radio.tower.phase).toBe("report");
  p.run(255);
  const stale = p.say(words.entry);
  p.run(1, { kind: "com", action: { kind: "volume", volume: 0 } });
  p.quiet();
  expect(p.inbound.radio.tower.heard).toBeNull();
  expect(review(p).calls.at(-1)?.status).toBe("partial");
  expect(JSON.stringify(seat(p))).not.toContain("abeam the numbers");
  p.run(1, { kind: "com", action: { kind: "volume", volume: 35 } }, stale);
  expect(p.inbound.radio.tower.pending.pilot).toBeNull();
  p.call(words.repeat);
  expect(seat(p).captions.at(-1)?.text).toContain("report abeam the numbers");
  p.call(words.entry);
  expect(p.inbound.radio.tower.phase).toBe("entry");
  p.call(words.revised);
  p.midfield();
  p.call(words.midpoint);
  expect(p.inbound.radio.tower.phase).toBe("report");
  p.until(() => position(p.inbound.pattern).point === "abeam");
  p.call(words.abeam);
  p.call(words.unseen);
  p.approach();
  p.cleared();
  p.finish();
  expect(landingSnapshot(p.world)).toBeTruthy();
  expect(review(p).information.acknowledged).toBe("B");
}, 45_000);

it("stays with the real trajectory through occupied final, immediate go, later call, rejoin and new clearance", () => {
  const p = new Pilot(full);
  p.begin("occupied");
  p.quarry();
  p.join();
  p.midfield();
  p.run(84, p.say(words.midpoint));
  expect(p.tick).toBe(34089);
  expect(p.inbound.radio.tower.pending.tower?.text).toMatch(/on final/);
  // Sequence is issued 117.45 s before touchdown. The straight-in is
  // already descending west at 35 m/s, before its own final report.
  expect(p.inbound.traffic.leader).toMatchObject({
    leg: "final", headingTrueDeg: 270, verticalMps: -2, speedMps: 35,
    positionM: [expect.closeTo(650 + 35 * 117.45, 7), 0, expect.closeTo(2 * 117.45 - 2.5, 7)],
  });
  p.quiet();
  p.call(words.unseen);
  p.run(34829 - p.tick);
  expect(p.inbound.traffic.leader).toMatchObject({
    message: "final Runway 27", positionM: [expect.closeTo(3465.75, 7), 0, expect.any(Number)],
  });
  p.approach();
  p.until(() => p.air.positionM[0] < 1500);
  expect(p.inbound.radio.tower.phase).toBe("continue");
  expect(review(p).calls.some(r => r.text?.includes("continue. Traffic on Runway 27."))).toBe(true);
  expect(p.inbound.traffic.leader.occupies).toContain("27");
  expect(p.inbound.radio.tower.ledger).toEqual([]);
  expect(p.tick).toBe(38652);
  const before = p.inbound.pattern.flight;
  const unheard = new Pilot(p.session);
  unheard.run(220, { kind: "com", action: { kind: "volume", volume: 0 } });
  expect(unheard.inbound.radio.tower.goAround).toBe("tower");
  expect(seat(unheard).arrival.goingAround).toBe(false);
  expect(JSON.stringify(seat(unheard))).not.toContain("go around.");
  expect(unheard.air.positionM[2]).toBeLessThan(before.air.positionM[2]);

  p.go();
  expect(p.inbound.pattern.identified).toBeNull();
  expect(p.inbound.radio.tower.previous).toHaveLength(1);
  expect(p.inbound.radio.tower.ledger).toEqual([]);
  expect(p.inbound.traffic.leader.occupies).not.toContain("27");
  p.approach();
  p.cleared();
  p.finish();
  aligned(p);
  const r = review(p);
  expect(r.circuits).toBe(2);
  expect(r.events.filter(row => /go-around|New circuit/.test(row.detail)).map(row => row.tick)).toEqual([38652, 38696, 38928]);
  expect(r.permissions.map(row => [row.circuit, row.state])).toEqual([
    [1, "open"], [1, "withdrawn"], [2, "open"], [2, "issued"], [2, "heard"], [2, "acknowledged"], [2, "used"],
  ]);
  expect(r.calls.find(row => row.text === words.go)?.tick).toBe(38893);
  expect(r.calls.find(row => row.text === words.rejoin)?.finished).toBe(39112);
  expect(r.calls.find(row => row.text === words.land)?.finished).toBe(46379);
  expect(r.touchdown?.tick).toBe(47968);
  expect(landingSnapshot(p.world)?.aircraft.systems.fuelL).toBeLessThan(before.systems.fuelL);
  expect(reviewInbound(p.world).unresolved).toEqual([]);
}, 60_000);

it("withdraws an acknowledged landing immediately, retaining the old circuit and requiring another clearance", () => {
  const p = new Pilot(cleared);
  const stale = p.say(words.land);
  p.until(() => p.air.positionM[0] < 1500);
  expect(open(p)).toBe("available");
  p.go();
  expect(p.inbound.radio.tower.previous[0].at(-1)).toMatchObject({ acknowledged: true, next: 0, retiredBy: "attempt-ended" });
  p.run(1, stale);
  expect(p.inbound.radio.tower.pending.pilot).toBeNull();
  expect(p.inbound.radio.tower.ledger).toEqual([]);
  p.approach();
  p.cleared();
  p.finish();
  expect(landingSnapshot(p.world)).toBeTruthy();
  expect(review(p).permissions.filter(row => row.state === "acknowledged").map(row => row.circuit)).toEqual([1, 2]);
}, 30_000);

it("keeps verbal corrections and equipment actions independent from clearance, even on retry", () => {
  const p = new Pilot(quarry);
  const saved = checkpoint(p.session)!;
  const original = p.say(words.inbound + ".");
  p.run(1, original, { kind: "com", action: { kind: "mic", com: 1 } });
  p.quiet();
  expect(p.inbound.radio.notice).toMatch(/interrupted/);
  expect(p.inbound.radio.tower.phase).toBe("inbound");
  expect(review(p).information.acknowledged).toBeNull();
  const retried = fork(pause(p.session), saved)!;
  const branch = new Pilot(retried);
  branch.run(1, original, sample(p));
  expect(branch.inbound.radio.tower.journal).toEqual([]);
  expect(branch.inbound.radio.tower.sighting).toBeNull();
  branch.call(words.inbound + ".");
  expect(branch.inbound.radio.tower.phase).toBe("entry");
  expect(review(branch).information.acknowledged).toBeNull();
  expect(submit(branch.session, p.session.ticket, original).error).toBe("stale");
  expect(exit(branch.session).world).toBeNull();
});

it("leaves missing ATIS fields untouched and never lets full note histories block a go-around", () => {
  const p = new Pilot(downwind);
  const empty = { code: "", time: "", wind: "", altimeter: "", runway: "", notice: "" };
  p.run(1, { kind: "copy", turn: p.seat.ground.turn, notes: empty });
  expect(copyFields.every(key => p.seat.ground.copies.at(-1)?.notes[key] === "")).toBe(true);
  for (let i = 0; i <= noteVersions; i++) {
    p.run(1, { kind: "note", after: p.inbound.radio.notes.length, text: "note " + i },
      { kind: "descent", text: "plan " + i });
    // One descent note was already saved at handoff.
    expect(seat(p).arrival.descentFull).toBe(i + 2 >= noteVersions);
  }
  expect(seat(p).arrival.descent?.text).toBe("plan " + (noteVersions - 2));
  expect(p.inbound.radio.notes).toHaveLength(noteVersions);
  expect(p.inbound.plans).toHaveLength(noteVersions);
  p.run(1, { kind: "descent", text: "x".repeat(briefLimit + 1) }, { kind: "goAround" });
  expect(p.inbound.pattern.going).toBeTruthy();
  expect(p.inbound.radio.tower.phase).toBe("goAround");
  expect(p.inbound.plans).toHaveLength(noteVersions);
});
