import { beforeAll, expect, it } from "vitest";
import { landingSnapshot, type InboundSession } from "../inboundPhase";
import { control, Pilot, words } from "../inboundPhase/replay";
import { checkpoint, fork, frame, pause, resume, stepMs, submit } from "../session";
import { observeHome, practiceHome, reviewHome, startHome, type Exit, type HomeCommand, type HomeSession, type Switch } from ".";

const clear = "Clear of Runway 27 at Echo, N734KT.";
const handoff = "Ground 121.700, N734KT.";
const request = "Alder Bend Ground, Skyhawk 734KT, clear of Runway 27 at Echo, request taxi to West ramp.";
const readback = "Taxi to West ramp via Echo Foxtrot, N734KT.";
const brief = { kind: "taxiBrief", exit: "E", via: "F" } as const;
const taxi = { kind: "surface", action: "taxi" } as const;
const park = { kind: "surface", action: "park" } as const;
const stop = { kind: "surface", action: "brake" } as const;
const swap = { kind: "com", action: { kind: "transfer", com: 1 } } as const;
const mic = (com: 1 | 2): HomeCommand => ({ kind: "com", action: { kind: "mic", com } });
const select = (exit: Exit | null): HomeCommand => ({ kind: "finish", exit });
const toggle = (control: Switch): HomeCommand => ({ kind: "shutdown", action: { kind: "switch", control } });

class Flight {
  constructor(public session: HomeSession) {}
  get tick() { return this.session.tick; }
  get world() { return this.session.world!; }
  get home() { return this.world.home!; }
  get radio() { return this.home.radio; }
  get pose() { return this.home.aircraft.surface; }
  get review() { return reviewHome(this.world).home!; }
  get seat() {
    const result = observeHome(this.world);
    if (result.stage !== "home") throw new Error("Expected surface view at " + this.tick);
    return result.seat;
  }
  run(n: number, ...commands: HomeCommand[]) {
    for (const command of commands) this.session = submit(this.session, this.session.ticket, command).session!;
    for (let i = 0; i < n && this.session.status === "running"; ++i) {
      this.session = frame(this.session, this.session.anchor / 1000 + stepMs);
    }
  }
  until(done: () => boolean) {
    for (let i = 0; i < 3600; i++) {
      if (done()) return;
      if (this.session.status !== "running") break;
      this.run(1);
    }
    throw new Error("Missing observation at " + this.tick + " " + this.home?.phase + " " + this.home?.limitation);
  }
  say(text: string): HomeCommand { return { kind: "call", text, turn: this.seat.ground.turn }; }
  quiet() {
    this.until(() => !this.radio.tower.pending.pilot && !this.radio.tower.pending.tower && !this.radio.route.pending);
  }
  call(text: string) {
    this.run(1, this.say(text));
    this.quiet();
  }
  check(index: number): HomeCommand {
    return { kind: "shutdown", action: { kind: "check", index, revision: this.home.sheet!.revision } };
  }
}

// Failures branch off an actual acknowledged final and measured later
// decisions. The continuity suite also drives this host from engine off.
function airborne(p: Pilot) {
  const s = startHome(p.session.run, { kind: "ready", trial: "normal" });
  return resume({
    ...s, tick: p.tick, randomState: p.session.randomState, pending: p.session.pending, history: p.session.history,
    world: { ...s.world!, previous: p.world },
  }, 0);
}

let departure: InboundSession;
let final: HomeSession, wheels: HomeSession, echo: HomeSession, ground: HomeSession, ready: HomeSession, stand: HomeSession;
beforeAll(() => {
  const p = new Pilot();
  p.depart();
  departure = p.session;
  p.plan();
  p.begin("normal");
  p.quarry();
  p.join();
  p.midfield();
  p.call(words.midpoint);
  p.call(words.unseen);
  p.approach();
  p.cleared();
  final = airborne(p);
  const f = new Flight(final);
  f.run(1, select("E"));
  f.until(() => !!f.home);
  wheels = f.session;
  f.until(() => f.home.phase === "stopped");
  echo = f.session;
  f.call(clear);
  f.call(handoff);
  f.run(1, swap, mic(1));
  ground = f.session;
  f.call(request);
  f.call(readback);
  f.run(1, brief);
  ready = f.session;
  f.run(1, taxi);
  f.until(() => f.home.phase === "foxtrot");
  f.run(1, park);
  f.until(() => !!f.home.sheet);
  stand = f.session;
}, 120_000);

it("keeps the original end at touchdown by default, withdraws the choice on go-around and accepts an explicit opt-in only", () => {
  const f = new Flight(final);
  f.run(1, select("D"));
  f.run(1, select(null));
  f.run(2000);
  expect(f.session.status).toBe("paused");
  expect(f.tick).toBe(wheels.tick);
  expect(f.home).toBeNull();
  expect(landingSnapshot(f.world.previous)).toBeTruthy();
  expect(f.review).toBeNull();

  const late = new Flight(final);
  late.run(wheels.tick - 1 - late.tick, select("D"));
  late.run(1, { kind: "goAround" }, select("E"));
  expect(late.world.planned).toBeNull();
  expect(late.home).toBeNull();
  expect(late.world.previous.inbound!.pattern.end?.reason).toBe("contact during go-around");
  expect(late.world.previous.inbound!.radio.tower.touchdown).toBe("unresolved");
  expect(landingSnapshot(late.world.previous)).toBeNull();
});

it("uses the one committed contact remainder, retains radio chronology and advances hardware once", () => {
  const f = new Flight(wheels);
  const previous = landingSnapshot(f.world.previous)!;
  expect(f.home.aircraft).toBe(previous.aircraft);
  expect(f.home.traffic).toBe(previous.traffic);
  expect(f.home.radio.air).toBe(previous.radio.air);
  expect(f.home.contact.fraction).toBeCloseTo(.110672, 5);
  expect(f.pose.eastM).toBeCloseTo(644.95209, 4);
  expect(f.home.distanceM).toBeCloseTo(f.home.contact.eastM - f.pose.eastM, 8);
  const { systems, surface } = f.home.aircraft;
  f.run(1);
  expect(f.home.aircraft.indications.tick).toBe(wheels.tick + 1);
  expect(f.pose.speedMps).toBeCloseTo(surface.speedMps - .01, 10);
  expect(f.home.aircraft.systems.fuelL).toBeLessThan(systems.fuelL);
  expect(f.review.flapsDeg).toBe(systems.flapsDeg);
  expect(Object.keys(f.seat.home).sort()).toEqual(["beganAt", "brief", "end", "passedDelta", "phase"]);
  expect(f.seat.targets).toBe(f.home.traffic.targets);
  expect(f.seat.surface).toBe(f.pose);
  expect(f.seat.endChecks).toBeNull();
});

it("offers an earlier exit only while enough braking space remains, and never turns through traffic", () => {
  const f = new Flight(wheels);
  f.run(1, select("D"));
  expect(f.world.planned).toBe("D");
  f.until(() => f.home.phase === "exit");
  f.run(1, select("E"));
  expect(f.world.planned).toBe("E");
  f.until(() => f.home.passedDelta);
  f.run(1, select("D"));
  expect(f.world.planned).toBe("E");
  expect(f.seat.notice).toContain("Too late");
  f.until(() => f.home.phase === "stopped");
  expect(f.home.exit).toBe("E");

  const fast = new Flight(wheels);
  fast.run(160);
  fast.run(1, select("D"));
  expect(fast.pose.eastM).toBeGreaterThan(0); // Still well before Delta.
  expect(fast.seat.notice).toContain("Too late");
  expect(fast.world.planned).toBe("E");

  // Last possible choice before contact. Stopping behind the leader
  // still requires the hold, regardless of the earlier plan.
  const d = new Flight(final);
  d.run(wheels.tick - d.tick - 1, select("E"));
  d.run(1, select("D"));
  expect(d.home.planned).toBe("D");
  expect(d.home.contact.tick).toBe(wheels.tick);
  d.until(() => d.pose.headingTrueDeg < 269);
  d.run(1, select("E"));
  expect(d.world.planned).toBe("D");
  expect(d.seat.notice).toContain("already committed");
  d.until(() => d.home.phase === "stopped");
  d.call(clear.replace("Echo", "Delta"));
  d.call(handoff);
  d.run(1, swap, mic(1));
  d.call(request.replace("Echo", "Delta"));
  expect(d.radio.route.issued).toBeNull();
  expect(d.home.end).toBe("unresolved");
  expect(d.pose.speedMps).toBe(0);
  expect(d.review.calls.at(-1)?.text).toContain("hold position");
  expect(d.review.authorized).toEqual([]);
}, 15000);

it("won't back-date a clear report to a position before the tail crossed or a stop still in progress", () => {
  const f = new Flight(wheels);
  f.until(() => f.pose.northM < -62);
  expect(f.home.cleared27).toBeNull();
  f.call(clear);
  expect(f.radio.tower.phase).toBe("rollout");
  f.until(() => f.tick === echo.tick - 1);
  expect(f.home.cleared27).toBeTruthy();
  expect(f.pose.speedMps).toBeGreaterThan(0);
  f.call(clear);
  expect(f.pose.speedMps).toBe(0);
  expect(f.radio.tower.phase).toBe("rollout");
  expect(f.review.calls.some(c => c.speaker === "Tower")).toBe(false);
  expect(practiceHome(f.world)).toBe("the exit stop");
  f.call(clear);
  expect(f.radio.tower.phase).toBe("handoff");
}, 15000);

const volume = (volume: number): HomeCommand => ({ kind: "com", action: { kind: "volume", volume } });
it("requires a received Tower handoff, correct readback on Tower, then a position-bound Ground request", () => {
  const f = new Flight(echo);
  f.run(1, swap, mic(1));
  f.call(request);
  f.run(1, brief, taxi);
  expect(f.radio.tower.phase).toBe("rollout");
  expect(f.radio.route.issued).toBeNull();
  expect(f.pose.speedMps).toBe(0);
  f.run(1, mic(2), volume(0));
  f.call(clear);
  expect(f.radio.tower.phase).toBe("handoff");
  expect(f.radio.tower.heard).toBeNull();
  expect(f.review.calls.findLast(c => c.speaker === "Tower")).toMatchObject({ status: "missed", text: null });
  f.run(1, volume(35));
  f.call(handoff);
  expect(f.radio.tower.phase).toBe("handoff");
  f.call("Tower, say again, N734KT.");
  expect(f.radio.tower.heard).not.toBeNull();
  f.call("Ground 121.800, N734KT.");
  expect(f.radio.tower.phase).toBe("handoff");
  f.call(handoff);
  f.run(1, mic(1));
  for (const bad of [request.replace("Echo", "Delta"), request.replace("734", "743"), readback]) f.call(bad);
  expect(f.radio.route.issued).toBeNull();
  f.call(request);
  expect(f.radio.route.heard).toBe(f.tick);
  expect(f.radio.route.readback).toBeNull();
});

it("queries a wrong exit or unclear request without supplying the missing position or a route", () => {
  const f = new Flight(ground);
  const badExit = request.replace("Echo", "Delta");
  for (const other of [
    badExit.replace("734", "743"), badExit.replace("Ground", "Tower"),
    request.replace("Alder Bend", "Anotherfield"), readback,
  ]) {
    f.call(other);
    expect(f.radio.route.journal).toHaveLength(0);
  }
  f.call(badExit);
  expect(f.review.calls.at(-1)).toMatchObject({
    speaker: "Ground", text: "Skyhawk 734KT, verify position.", status: "received", revision: null,
  });
  expect(f.radio.tower.phase).toBe("ground");
  expect(f.radio.route).toMatchObject({ issued: null, heard: null, readback: null });
  f.run(1, brief, taxi);
  expect(f.pose.speedMps).toBe(0);
  f.call("Ground, Skyhawk 734KT, request taxi.");
  expect(f.review.calls.at(-1)).toMatchObject({
    speaker: "Ground", text: "Skyhawk 734KT, say position and request.", status: "received",
  });
  f.run(1, volume(0));
  f.call(badExit);
  expect(f.review.calls.at(-1)).toMatchObject({ speaker: "Ground", text: null, status: "missed" });
  expect(f.radio.route.issued).toBeNull();
  f.run(1, volume(35));
  f.call(request);
  expect(f.radio.route.heard).toBe(f.tick);
  expect(f.radio.route.readback).toBeNull();
  f.call(readback);
  f.run(1, taxi);
  expect(f.pose.speedMps).toBeGreaterThan(0);
});

it("hides a missed taxi clearance, rejects a guess and stale draft, then supports a real repair", () => {
  const f = new Flight(ground);
  f.run(1, volume(0));
  f.call(request);
  const draft = f.say(readback);
  expect(f.radio.route.issued).not.toBeNull();
  expect(f.radio.route.heard).toBeNull();
  expect(f.review.calls.at(-1)).toMatchObject({ speaker: "Ground", text: null, status: "missed" });
  expect(JSON.stringify(f.seat)).not.toContain("Foxtrot");
  f.run(1, volume(35), draft);
  f.quiet();
  expect(f.radio.route.heard).toBe(f.tick);
  f.run(1, draft);
  expect(f.radio.tower.pending.pilot).toBeNull();
  for (const wrong of [
    readback.replace("Echo", "Delta"), readback.replace("734", "743"),
    "Taxi to West ramp via Echo, N734KT.", "Taxi to West ramp via Echo Foxtrot cross 18, N734KT.",
    "Taxi to West ramp via Echo correction Delta Foxtrot, N734KT.", "Alder Bend Tower, " + readback,
  ]) {
    f.call(wrong);
    expect(f.radio.route.readback).toBeNull();
  }
  f.run(1, brief, taxi);
  expect(f.pose.speedMps).toBe(0);
  expect(f.seat.notice).toContain("readback");
  f.call(readback);
  expect(f.radio.route.readback).toBe(f.tick);
  f.run(1, taxi);
  expect(f.pose.speedMps).toBeGreaterThan(0);
  expect(f.home.phase).toBe("taxi");
});

it("withholds taxi through a disputed readback, incorrect brief or attempted shortcut", () => {
  const f = new Flight(ready);
  f.run(1, park);
  expect(f.seat.notice).toContain("next leg");
  f.run(1, { ...brief, via: "A" }, taxi);
  expect(f.seat.notice).toContain("brief");
  expect(f.pose.speedMps).toBe(0);
  f.call("Ground, say again, N734KT.");
  f.run(1, brief, taxi);
  expect(f.pose.speedMps).toBe(0);
  expect(f.radio.route.readback).toBeNull();
  expect(f.review.briefs.map(c => c.via)).toEqual(["F", "A", "F"]);
  f.call(readback);
  f.run(1, taxi);
  expect(f.pose.speedMps).toBeGreaterThan(0);
});

it("rejects a same-tick taxi conflicting with a new call or a held brake, in either input order", () => {
  const held = control({ kind: "hold", control: "brake", value: 1 });
  const release = control({ kind: "release", control: "brake" });
  const waiting = new Flight(ready);
  waiting.run(1, held);
  waiting.run(1, taxi);
  expect(waiting.pose.speedMps).toBe(0);
  waiting.run(1, release, taxi);
  expect(waiting.pose.speedMps).toBeGreaterThan(0);
  for (const input of [stop, held, new Flight(ready).say("Ground, say again, N734KT.")]) {
    for (const pair of [[taxi, input], [input, taxi]]) {
      const f = new Flight(ready);
      f.run(2, ...pair, release);
      expect(f.pose.speedMps).toBe(0);
      expect(f.home.phase).toBe("stopped");
      expect(f.home.end).toBeNull();
      expect(f.radio.route.ledger[0].next).toBe(0);
    }
  }
});

it("keeps an emergency stop latched through release, a pause and an unrelated command", () => {
  const f = new Flight(wheels);
  const from = f.pose;
  f.run(1, control({ kind: "hold", control: "brake", value: .5 }));
  expect(f.home.phase).toBe("braking");
  expect(f.pose.speedMps).toBeLessThan(from.speedMps);
  const paused = pause(f.session, "hidden");
  expect(frame(paused, 5000)).toBe(paused);
  expect(paused.world!.home!.aircraft.surface.speedMps).toBeGreaterThan(0);
  f.session = resume(paused, 0);
  f.run(1, control({ kind: "release", control: "brake" }), taxi);
  f.until(() => !!f.home.end);
  expect(f.home.end).toBe("stopped-early");
  expect(f.pose.speedMps).toBe(0);
  expect(f.pose.eastM).toBeCloseTo(from.eastM - from.speedMps ** 2 / (2 * 1.6), 6);
  expect(f.review.unresolved).toContain("Shutdown unresolved.");
  expect(f.seat.endChecks).toBeNull();
});

it("does not complete on a stand, an engine stop or three stale or interrupted checks", () => {
  const f = new Flight(stand);
  expect(practiceHome(f.world)).toBe("the West ramp stand");
  expect(f.review.end).toBe("unresolved");
  const landingFlaps = f.review.flapsDeg;
  expect(f.review.positions.trim).toBe("Off center");
  f.run(1, toggle("parkingBrake"), toggle("flapsDeg"), toggle("trim"));
  expect(f.review.flapsDeg).toBeGreaterThan(0);
  expect(f.review.flapsDeg).toBeLessThan(landingFlaps);
  expect(f.seat.endChecks?.controls.flapsDeg).toBe(0);
  expect(f.review.positions.trim).toBe("Centered");
  const stale = f.check(0);
  f.run(1, stale);
  expect(f.seat.endChecks?.rows[0].state).toBe("Verified");
  f.run(1, toggle("parkingBrake"), toggle("parkingBrake"));
  expect(f.pose.parkingBrake).toBe(true);
  expect(f.seat.endChecks?.rows[0].state).toBe("Recheck");
  f.run(85, stale, { kind: "shutdown", action: { kind: "aside" } });
  f.run(85, toggle("mixture"), toggle("fuelValve"), toggle("ignition"), toggle("avionics"), toggle("alternator"), toggle("battery"));
  expect(f.seat.endChecks).toMatchObject({ ready: false, interrupted: true, rpm: 0 });
  expect(f.home.aircraft.systems.engine.kind).toBe("stopped");
  f.run(1, f.check(0), f.check(1), f.check(2));
  expect(f.seat.endChecks?.rows.map(row => row.state)).not.toContain("Verified");
  expect(f.home.end).toBeNull();
  f.run(1, { kind: "shutdown", action: { kind: "resume" } });
  for (const i of [0, 1, 2]) f.run(1, f.check(i));
  expect(f.home.end).toBe("secured");
  expect(f.seat.endChecks?.ready).toBe(true);
  expect(f.review.authorized).toMatchObject([{ next: 3, acknowledged: true }]);
  expect(f.review.unresolved).toEqual([]);
  expect(practiceHome(f.world)).toBeNull();
});

it("preserves an in-air route on retry without reusing the prior ticket, draft or clipped words", () => {
  const f = new Flight(ground);
  f.run(1, f.say(request));
  f.until(() => !!f.radio.route.pending);
  const routeStart = checkpoint(f.session)!;
  const stale = f.say(readback);
  const ticket = f.session.ticket;
  f.run(30);
  f.run(1, volume(0));
  f.quiet();
  const partial = f.review.calls.at(-1)!;
  expect(partial).toMatchObject({ speaker: "Ground", status: "partial" });
  expect(partial.text).toContain("…");
  expect(JSON.stringify([f.seat, f.review])).not.toContain("Foxtrot");
  expect(f.review.route).toMatchObject({ heard: null, readback: null });
  const failed = f.review;
  f.session = resume(fork(pause(f.session), routeStart)!, 0);
  expect(submit(f.session, ticket, stale)).toEqual({ error: "stale" });
  f.run(1, stale);
  expect(f.radio.tower.pending.pilot).toBeNull();
  f.quiet();
  expect(f.review.calls.at(-1)).toMatchObject({ status: "received", text: expect.stringContaining("Foxtrot") });
  expect(f.review.authorized).toMatchObject([{ acknowledged: false }]);
  f.call(readback);
  expect(f.review.route.readback).toBe(f.tick);
  expect(failed.route.readback).toBeNull();
  expect(failed.calls.at(-1)).toEqual(partial);
});

it("withholds an old taxi readback after a conflict with missing or ambiguous identity", () => {
  for (const dispute of [
    "Taxi to West ramp via Delta Foxtrot.", "Unable, stand by.",
    "Taxi to West ramp via Echo Foxtrot, N734KT, N743KT.",
    "Alder Bend Ground, Tower, taxi to West ramp via Echo Foxtrot, N734KT.",
  ]) {
    const f = new Flight(ready);
    const history = f.review.route;
    f.call(dispute);
    expect(f.review.route, dispute).toEqual({ ...history, readback: null });
    expect(f.review.authorized).toMatchObject([{ acknowledged: true, next: 0 }]);
    expect(f.review.calls.at(-1)).toMatchObject({ speaker: "You", text: dispute });
    f.run(1, taxi);
    expect(f.pose.speedMps).toBe(0);
    f.call(readback);
    f.run(1, taxi);
    expect(f.pose.speedMps).toBeGreaterThan(0);
  }
  for (const other of ["Taxi via Delta Foxtrot, N743KT.", "Alder Bend Tower, stand by, N734KT."]) {
    const f = new Flight(ready);
    const history = f.review.route;
    f.call(other);
    expect(f.review.route, other).toEqual(history);
  }
});

it("requires a fresh position after an exit dispute, even when the original route was missed", () => {
  for (const heard of [false, true]) {
    const f = new Flight(ground);
    if (!heard) f.run(1, volume(0));
    f.call(request);
    if (!heard) f.run(1, volume(35));
    f.call(request.replace("Echo", "Delta"));
    expect(f.review.calls.at(-1)?.text).toBe("Skyhawk 734KT, verify position.");
    for (const words of [readback, "Ground, say again, N734KT."]) {
      f.call(words);
      expect(f.review.calls.at(-1)?.text).toBe("Skyhawk 734KT, verify position.");
      expect(f.radio.route.readback).toBeNull();
    }
    f.run(1, brief, taxi);
    expect(f.pose.speedMps).toBe(0);
    f.call(request);
    expect(f.radio.route.heard).toBe(f.tick);
    f.call(readback);
    f.run(1, taxi);
    expect(f.pose.speedMps).toBeGreaterThan(0);
  }
  const f = new Flight(ground);
  f.run(1, volume(0));
  f.call(request);
  f.run(1, volume(35));
  f.call("Unable, N734KT.");
  expect(f.radio.route.heard).toBeNull();
  expect(f.review.calls.at(-1)?.text).not.toMatch(/echo|foxtrot/i);
});

it("holds the last movement at Foxtrot until a heard repeat and a remaining-route readback", () => {
  const f = new Flight(ready);
  f.run(1, taxi);
  f.until(() => f.home.phase === "foxtrot");
  const saved = f.session;
  f.call("Taxi to West ramp via Delta, N734KT.");
  expect(f.review.calls.at(-1)?.text).toContain("verify remaining");
  f.run(1, park);
  expect(f.pose.speedMps).toBe(0);
  const repeat = "Ground, say again, N734KT.";
  const rest = "Taxi to West ramp via Foxtrot, N734KT.";
  // The exit instruction is still in history, but cannot answer a
  // dispute at the ramp. Matching the remaining route is not a repeat.
  f.call(rest);
  expect(f.radio.route.readback).toBeNull();
  f.run(1, park);
  expect(f.pose.speedMps).toBe(0);
  f.run(1, volume(0));
  f.call(repeat);
  expect(f.radio.route.heard).toBeNull();
  expect(f.review.calls.at(-1)).toMatchObject({ speaker: "Ground", status: "missed", text: null });
  f.run(1, volume(35), park);
  expect(f.pose.speedMps).toBe(0);
  f.call(repeat);
  expect(f.review.calls.at(-1)?.text).toBe("Skyhawk 734KT, taxi to West ramp via Foxtrot.");
  expect(f.radio.route.heard).toBe(f.tick);
  f.call(readback);
  expect(f.radio.route.readback).toBeNull();
  expect(f.review.authorized).toMatchObject([{ next: 2, acknowledged: true }]);
  f.call(rest);
  expect(f.radio.route.readback).toBe(f.tick);
  f.run(1, park);
  expect(f.pose.speedMps).toBeGreaterThan(0);
  f.until(() => !!f.home.sheet);
  expect(f.review.authorized).toMatchObject([{ next: 3, acknowledged: true }]);
  const unidentified = new Flight(saved);
  unidentified.call("Unable.");
  unidentified.call(rest);
  unidentified.run(1, park);
  expect(unidentified.pose.speedMps).toBe(0);
  const other = new Flight(saved);
  other.call("Unable, N743KT.");
  other.run(1, park);
  expect(other.pose.speedMps).toBeGreaterThan(0);
});

it("stops assistance on a Ground dispute in motion without inventing a stop or an ATC instruction", () => {
  for (const leg of ["taxi", "parking"]) {
    const f = new Flight(ready);
    f.run(1, taxi);
    if (leg === "parking") {
      f.until(() => f.home.phase === "foxtrot");
      f.run(1, park);
    }
    f.run(100);
    expect(f.pose.speedMps).toBeGreaterThan(1);
    f.run(1, f.say("Taxi via Delta, cross Runway 18, N734KT."));
    expect(f.home.phase).toBe("braking");
    expect(f.pose.speedMps).toBeGreaterThan(0);
    f.session = resume(pause(f.session), 0);
    f.until(() => !!f.home.end);
    expect(f.pose.speedMps).toBe(0);
    expect(f.home.end).toBe("unresolved");
    expect(f.review.authorized).toMatchObject([{ next: leg === "taxi" ? 0 : 2, retiredBy: "attempt-ended" }]);
    expect(f.review.calls.at(-1)?.speaker).toBe("You");
  }
  const other = new Flight(ready);
  other.run(100, taxi);
  other.call("Stand by, N743KT.");
  expect(other.home.phase).toBe("taxi");
  expect(other.home.end).toBeNull();
});

it("keeps an acknowledgment historical while the new repeat is unheard and the current route is disputed", () => {
  const f = new Flight(ready);
  f.run(1, volume(0));
  f.call("Say again, N734KT.");
  expect(f.review.authorized).toMatchObject([{ acknowledged: true, next: 0 }]);
  expect(f.review.route).toMatchObject({ heard: null, readback: null });
  f.run(1, volume(35), taxi);
  expect(f.pose.speedMps).toBe(0);
  f.call("Ground, say again, N734KT.");
  f.run(8, f.say(readback)); // Exactly one complete word before unkeying.
  f.run(1, mic(2));
  f.quiet();
  expect(f.review.route.readback).toBeNull();
  expect(f.review.calls.at(-1)?.status).toBe("partial");
  f.run(1, mic(1), taxi);
  expect(f.pose.speedMps).toBe(0);
  f.call(readback);
  f.run(1, taxi);
  expect(f.pose.speedMps).toBeGreaterThan(0);
  f.run(50);
  f.run(1, stop);
  f.until(() => !!f.home.end);
  expect(f.home.end).toBe("stopped-early");
  expect(f.review.authorized).toMatchObject([{ next: 0, retiredBy: "attempt-ended" }]);
  expect(f.pose.speedMps).toBe(0);
});

it("protects the moving latch, blocks a start and preserves a real flap mismatch after early power loss", () => {
  const brake = control({ kind: "set", control: "parkingBrake", value: true });
  const rolling = new Flight(wheels);
  rolling.run(1, brake);
  expect(rolling.pose.parkingBrake).toBe(false);
  expect(rolling.seat.notice).toBe("Stop before setting the parking brake.");
  const f = new Flight(stand);
  f.run(1, brake, control({ kind: "set", control: "trim", value: 0 }),
    control({ kind: "set", control: "alternator", value: false }),
    control({ kind: "set", control: "battery", value: false }),
    control({ kind: "set", control: "flapsDeg", value: 0 }));
  expect(f.pose.parkingBrake).toBe(true);
  f.run(1, f.check(0));
  f.run(1, brake);
  expect(f.seat.endChecks?.rows[0].state).toBe("Verified");
  f.run(85, toggle("ignition"), toggle("mixture"), toggle("fuelValve"), toggle("avionics"));
  expect(f.seat.home).not.toHaveProperty("flapsDeg");
  expect(f.seat.endChecks?.flapReading).toBeNull();
  expect(f.review.flapsDeg).toBeGreaterThan(0);
  f.run(1, control({ kind: "hold", control: "start", value: 1 }));
  expect(f.home.aircraft.systems.controls.ignition).toBe("off");
  expect(f.seat.endChecks?.rows[1].state).toBe("Mismatch");
  f.run(85, toggle("battery"));
  expect(f.review.flapsDeg).toBe(0);
  f.run(1, toggle("battery"));
  f.run(1, f.check(1));
  f.run(1, f.check(2));
  expect(f.home.end).toBe("secured");
});

it("bounds the event record and stops without credit when repeated switches exhaust it", () => {
  const f = new Flight(stand);
  for (let i = 0; i < 260 && !f.home.end; i++) f.run(1, toggle("parkingBrake"));
  expect(f.home.events).toHaveLength(256);
  expect(f.home.end).toBe("unresolved");
  expect(f.home.limitation).toContain("record");
  expect(f.session.status).toBe("paused");
  expect(f.seat.endChecks?.ready).toBe(false);
});

it("withdraws authority at issue without signaling a muted go-around through the pilot’s exit plan", () => {
  const p = new Pilot(departure);
  p.exercise();
  p.plan();
  p.begin("occupied");
  p.quarry();
  p.join();
  p.midfield();
  p.call(words.midpoint);
  p.call(words.unseen);
  p.approach();
  p.until(() => p.air.positionM[0] < 1500);
  const f = new Flight(airborne(p));
  f.run(1, select("D"), volume(0));
  f.until(() => !!f.world.previous.inbound!.radio.tower.goAround);
  const flight = f.world.previous.inbound!;
  expect(flight.radio.tower.goAround).toBe("tower");
  expect(flight.pattern.permission).toBe("withdrawn");
  expect(observeHome(f.world)).toMatchObject({ planned: "D", seat: { arrival: { goingAround: false } } });
  f.run(100, select("E"));
  expect(observeHome(f.world).planned).toBe("E");
  expect(JSON.stringify(observeHome(f.world))).not.toContain("go around.");
  const silent = new Flight(f.session);
  silent.run(2000);
  expect(silent.home).toBeNull();
  expect(silent.world.planned).toBeNull();
  expect(landingSnapshot(silent.world.previous)).toBeNull();
  f.run(1, { kind: "goAround" });
  expect(observeHome(f.world)).toMatchObject({ planned: null, seat: { arrival: { goingAround: true } } });
  expect(f.home).toBeNull();
}, 120_000);

it("never locks in an exit or counts a repeated selection when the review is full", () => {
  const f = new Flight(final);
  for (let i = 0; i < 34; ++i) f.run(1, select(i % 2 === 0 ? "D" : "E"));
  const choices = f.world.choices;
  const logged = () => f.session.history.filter(row => row.kind === "finish").length;
  expect(logged()).toBe(34);
  expect(choices).toHaveLength(32);
  expect(f.world.omittedChoices).toBe(2);
  f.run(1, select("E"), select("E"));
  expect(f.world.choices).toBe(choices);
  expect(logged()).toBe(34);
  f.run(wheels.tick - f.tick - 1);
  const end = new Flight(f.session);
  end.run(1, select(null));
  expect(end.session.status).toBe("paused");
  expect(end.world.planned).toBeNull();
  expect(end.world.omittedChoices).toBe(3);
  expect(end.home).toBeNull();
  expect(landingSnapshot(end.world.previous)).toBeTruthy();
  f.run(1, select("D"));
  expect(f.review.omittedChoices).toBe(3);
  expect(f.review.choices).toHaveLength(32);
  expect(f.review.choices.at(-1)).toEqual({ tick: wheels.tick, exit: "D", accepted: true });
});

it("rejects final verification if a switch moves in that tick, in either input order", () => {
  const f = new Flight(stand);
  f.run(85, toggle("parkingBrake"), toggle("trim"), toggle("flapsDeg"));
  f.run(85, toggle("mixture"), toggle("ignition"), toggle("fuelValve"),
    toggle("avionics"), toggle("alternator"), toggle("battery"));
  f.run(1, f.check(0));
  f.run(1, f.check(1));
  const last = f.check(2);
  const battery = toggle("battery");
  for (const commands of [[battery, last], [last, battery], [last, battery, battery]]) {
    const unsafe = new Flight(f.session);
    unsafe.run(1, ...commands);
    expect(unsafe.home.end).toBeNull();
    expect(unsafe.seat.endChecks?.ready).toBe(false);
    expect(unsafe.seat.endChecks?.rows[2].state).not.toBe("Verified");
    expect(unsafe.review.end).toBe("unresolved");
  }
  f.run(1, last);
  expect(f.home.end).toBe("secured");
});
