// Test-only mechanical study for Trainer A. The released cold exercise
// withholds start. No pre-start procedure, checklist credit or sign-off.
import { expect, it } from "vitest";
import { observeChecklist } from "../checklists";
import { stepCockpit } from "../cockpit";
import { groundWeather } from "../ground";
import { landingSnapshot } from "../inboundPhase";
import { position } from "../inboundPhase/geometry";
import { control, words } from "../inboundPhase/replay";
import { stepIndications } from "../indications";
import { changeStation, reconcileStation } from "../parkedLesson";
import { practiceHold } from "../rampPhase";
import { measureTaxi } from "../rampPhase/route";
import { checks, type World as Ramp } from "../rampPhase/state";
import { steer } from "../rampPhase/steering";
import { stops } from "../runup";
import { createSession, frame, reset, resume, submit } from "../session";
import { voiceTrace } from "../voiceSession/trace";
import { observeHome, reviewHome, startHome, type Exit, type HomeCommand as Command, type Switch } from ".";

type Trace = ReturnType<typeof startHome>;
const inputs = [
  control({ kind: "set", control: "battery", value: true }),
  control({ kind: "set", control: "alternator", value: true }),
  control({ kind: "set", control: "fuelValve", value: true }),
  control({ kind: "set", control: "mixture", value: "run" }),
  control({ kind: "hold", control: "start", value: 1 }),
];

// One test-only interval at the source-dependent gate. See trainer.md
// T20. Retain the cold record and integrate the actual starter, gauges,
// radios and surface for that interval. Never select a supplied example.
function benchInterval(r: Ramp): Ramp {
  expect(r).toMatchObject({
    cold: true, starter: "cranking", track: { tick: 19, aircraft: { speedMps: 0, parkingBrake: true } },
    airplane: { systems: { engine: { kind: "cranking", fueledTicks: 19 } } },
  });
  const { state: airplane, drive } = stepCockpit(r.airplane);
  const { rudder, brake, parkingBrake } = airplane.manual;
  const { surface, sweeps } = steer(r.track.aircraft, { drive, rudder, brake, setParkingBrake: parkingBrake }, false)!;
  expect(surface).toEqual(r.track.aircraft);
  const instruments = stepIndications(r.instruments, {
    tick: 20, systems: airplane.systems, weather: groundWeather,
    motion: { kind: "surface", ...surface, curvatureRadPerM: 0 },
  });
  const radio = changeStation(r.station, { source: "step" }, 20, instruments.stack.com);
  const measured = measureTaxi(r.track, radio.world.ground.ledger, 20, sweeps);
  expect(radio.suspend || measured.suspend || measured.events.length || radio.schedule?.length).toBeFalsy();
  return {
    ...r, airplane, instruments, station: reconcileStation(radio.world, measured), track: measured.track,
    starter: "idle", cold: false, checklist: observeChecklist(r.checklist!, checks(airplane, instruments)),
  };
}

function mechanical(s: Trace): Trace {
  const model = s.model!;
  return createSession(s.run, {
    ...model, content: "test-only-" + model.content,
    change(world, action, tick, draw) {
      if (action.source !== "step" || tick !== 20) return model.change(world, action, tick, draw);
      const previous = world.previous.previous;
      return {
        world: { ...world, previous: {
          ...world.previous, previous: { ...previous, ramp: benchInterval(previous.ramp) },
        } },
        evidence: [{ source: "session", kind: "test-only-bench", entity: "Trainer A" }],
      };
    },
  });
}

const throttle = (value: number) => control({ kind: "set", control: "throttle", value });
const trim = (value: number) => control({ kind: "set", control: "trim", value });
const parking = (value: boolean) => control({ kind: "set", control: "parkingBrake", value });
const brake = control({ kind: "hold", control: "brake", value: 1 });
const release = control({ kind: "release", control: "brake" });
const yoke = (axis: "pitch" | "roll", value: number) =>
  control(value ? { kind: "hold", control: axis, value } : { kind: "release", control: axis });

// Committed observations, never used to trigger a control or a call.
// Left column is normal/Echo. Right is amended/occupied/Delta.
const ticks = {
  started: [20, 20], ready: [1220, 1220], bravo: [10845, 11674], release: [14303, 15132],
  plan: [18864, 26203], go: [null, 40922], wheels: [32492, 50238], clear: [34378, 52091],
  foxtrot: [35429, 54892], stand: [37223, 56686], secured: [37393, 56856],
};

class Flight {
  voice = voiceTrace();
  session: Trace;
  burn = 0;
  charge = 8 * 72000;
  flaps = 0;
  lastXY: readonly number[] = [-600, -260];
  calls: { tick: number; text: string; channelKHz: number }[] = [];
  channel = 121700;
  constructor(public amended: boolean) {
    const cold = startHome("west", { kind: "cold", trial: amended ? "holdBefore18" : "normal" });
    this.session = resume(mechanical(cold), 0);
  }
  get tick() { return this.session.tick; }
  get before() { return this.session.world!.previous; }
  get home() { return this.session.world!.home!; }
  get exit(): Exit { return this.amended ? "D" : "E"; }
  get ramp() { return this.before.previous.ramp; }
  get outbound() { return this.before.previous.outbound!; }
  get arrival() { return this.before.inbound!; }
  get seat() { return observeHome(this.session.world!).seat; }
  get air() { return this.arrival.pattern.flight.air; }
  get active() { return this.session.world!.home ?? this.before.inbound ?? this.before.previous.outbound; }
  get aircraft() {
    const active = this.active;
    return active && ("aircraft" in active ? active.aircraft : active.plane.vehicle.sample);
  }
  get systems() { return this.aircraft?.systems ?? this.ramp.airplane.systems; }

  // Reconcile against controls every committed step, in amp-ticks and
  // (litres/hour)-ticks. No rounded fixture, flow meter or store feedback.
  audit() {
    const { tick, systems: s, aircraft, ramp } = this;
    const active = this.active;
    const radio = active?.radio ?? ramp.station;
    const panel = aircraft?.indications ?? ramp.instruments;
    if ((aircraft?.tick ?? ramp.track.tick) !== tick || panel.tick !== tick
        || radio.air.tick !== tick || (active && active.traffic.targets.tick !== tick)
        || this.session.truncated || ramp.omittedEvents || this.session.branch) {
      throw new Error("Clock or evidence discontinuity at " + tick);
    }
    const [x, y] = panel.positionM;
    // No single step can move farther than the model's 58 m/s in calm air.
    if (!(Math.hypot(x - this.lastXY[0], y - this.lastXY[1]) <= 58 * .05)) throw new Error("Pose jump at " + tick);
    this.lastXY = panel.positionM;
    const c = s.controls;
    const running = tick > 20 && c.mixture === "run" && c.fuelValve && c.ignition !== "off";
    this.burn += tick <= 20 ? 6 : running ? 6 + 24 * c.throttle : 0;
    const amps = !c.battery ? 0 : tick <= 20 ? -94 : running && c.alternator ? 2
      : -4 - (c.avionics ? 6 : 0) - (c.flapsDeg !== this.flaps ? 4 : 0);
    this.charge = Math.min(8 * 72000, this.charge + amps);
    if (c.battery) this.flaps += Math.sign(c.flapsDeg - this.flaps) / 4;
    if (!(Math.abs(s.fuelL - (80 - this.burn / 72000)) < 1e-7)
        || !(Math.abs(s.batteryAh - this.charge / 72000) < 1e-10) || s.flapsDeg !== this.flaps
        || s.engine.kind !== (tick < 20 ? "cranking" : tick === 20 || running ? "running" : "stopped")) {
      throw new Error("Energy discontinuity at " + tick + " " + JSON.stringify(s));
    }
  }
  run(count: number, ...commands: Command[]) {
    for (const c of commands) {
      const next = submit(this.session, this.session.ticket, c);
      if (!next.session) throw new Error("Rejected " + c.kind + " at " + this.tick);
      this.session = next.session;
    }
    for (let i = 0; i < count; i++) {
      const tick = this.tick + 1;
      this.session = frame(this.session, tick * 50);
      if (this.tick !== tick) throw new Error("Interrupted at " + this.tick + " " +
        (this.home?.limitation ?? this.arrival?.limitation ?? this.outbound?.limitation ?? this.ramp.limit ?? this.session.reason));
      this.audit();
      this.voice.observe(this.session);
    }
  }
  until(test: () => boolean, bound = 9000) {
    for (let i = 0; i < bound && !test(); i++) this.run(1);
    if (!test()) throw new Error("Missing observation at " + this.tick + " " + this.arrival?.guide);
  }
  say(text: string): Command {
    this.calls.push({ tick: this.tick + 1, text, channelKHz: this.channel });
    return { kind: "call", turn: this.seat.ground.turn, text };
  }
  quiet() {
    this.until(() => {
      const active = this.active;
      const { pilot, ground } = this.ramp.station.ground.pending;
      const p = active?.radio.tower.pending;
      return !pilot && !ground && !p?.pilot && !p?.tower && !this.home?.radio.route.pending;
    }, 800);
  }
  call(text: string) {
    this.run(1, this.say(text));
    this.quiet();
  }
  mark(label: keyof typeof ticks) {
    const calls = this.seat.ground.journal.filter(line => line.source === "pilot");
    expect(calls.map(({ tick, text, channelKHz }) => ({ tick, text, channelKHz }))).toEqual(this.calls);
    expect(new Set(calls.map(line => line.id)).size).toBe(this.calls.length);
    expect(this.tick, label).toBe(ticks[label][this.amended ? 1 : 0]);
  }
  start() {
    expect(this.systems).toMatchObject({ engine: { kind: "stopped" }, fuelL: 80, batteryAh: 8, busV: 0 });
    this.run(20, ...inputs);
    expect(this.systems.engineRpm).toBe(750);
    expect(this.systems.batteryAh).toBeCloseTo(8 - 94 / 3600, 10);
    expect(this.systems.fuelL).toBeCloseTo(80 - 6 / 3600, 9);
    this.mark("started");
    this.run(1200, control({ kind: "release", control: "start" }), control({ kind: "set", control: "avionics", value: true }));
    expect(this.systems).toMatchObject({ engineRpm: 750, busV: 28, batteryAh: 8, avionicsPowered: true });
    expect(this.systems.fuelL).toBeCloseTo(80 - 6 * 61 / 3600, 9);
    this.mark("ready");
  }
  sketch(revision: "G1" | "G2" | "G3") {
    const legs = revision === "G2" ? ["a1"] : revision === "G3" ? ["x18", "a2", "b1"] : ["a1", "x18", "a2", "b1"];
    this.run(1, { kind: "sketch", turn: this.seat.ground.turn, attempt: [
      ...legs.map(edge => ({ kind: "trace" as const, edge })), { kind: "stop", at: revision === "G2" ? "west" : "b" },
    ] });
    expect(this.ramp.briefs.at(-1)?.revision).toBe(revision);
  }
  taxi() {
    this.run(404, { kind: "com", action: { kind: "transfer", com: 2 } },
      { kind: "com", action: { kind: "monitor", com: 2, on: true } });
    const { turn, reportId } = this.seat.ground;
    expect(reportId).toEqual(expect.any(Number));
    this.run(1, { kind: "copy", turn, reportId,
      notes: { code: "Alfa", time: "1800Z", wind: "Calm", altimeter: "29.92", runway: "27", notice: "Birds by river" } });
    this.call("Alder Bend Ground, Skyhawk 734KT at West ramp, request taxi with Alfa.");
    this.call("Runway 27 via Alpha, cross 18 at Alpha, Bravo, hold short of runway 27, N734KT.");
    this.sketch("G1");
    this.run(200, parking(false), throttle(.3));
    if (this.amended) {
      this.run(2525, throttle(.1));
      this.run(50, throttle(0), brake);
      this.run(1, release, parking(true));
      expect(this.ramp.track.aircraft).toMatchObject({ eastM: -70, speedMps: 0 });
      expect(this.ramp.station.ground.ledger).toMatchObject([{ retiredBy: "G2" }, { acknowledged: false }]);
      this.call("Ground, N734KT, say again.");
      this.call("Alpha, hold short of runway 18, N734KT.");
      this.sketch("G2");
      expect(practiceHold(this.ramp)).toBe("west");
      this.run(301, { kind: "wait" });
      this.call("Cross Runway 18 at Alpha, taxi via Alpha, Bravo, hold short of 27 at Bravo, N734KT");
      this.sketch("G3");
      this.run(200, parking(false), throttle(.3));
    }
    this.run(this.amended ? 4550 : 7200, throttle(.1));
    expect(this.ramp.track.aircraft.eastM).toBeCloseTo(860, 7);
    expect(this.ramp.events.filter(e => e.kind === "crossing")).toHaveLength(1);
    this.run(158, { kind: "turn", active: true });
    this.run(424);
    this.run(50, throttle(0), brake);
    this.run(1, release, parking(true));
    this.run(1, { kind: "beginRunup" });
    const record = (check: "brake" | "configuration" | "area" | "brief" | "controls" | "power" | "idle") =>
      this.run(1, { kind: "runup", action: { kind: "record", check, tick: this.tick } });
    record("brake");
    record("configuration");
    record("area");
    record("brief");
    for (const stop of stops) this.run(1, { kind: "runup", action: { kind: "move", stop } });
    record("controls");
    this.run(1, throttle(.5));
    this.run(99, { kind: "runup", action: { kind: "defer" } });
    record("power");
    this.run(100, throttle(0));
    record("idle");
    this.run(1, { kind: "decision", decision: "continue" });
    this.run(200, parking(false), throttle(.3));
    this.run(276, throttle(.1));
    this.run(50, throttle(0), brake);
    this.run(1, release);
    expect(practiceHold(this.ramp)).toBe("b");
    expect(this.ramp.track.aircraft).toMatchObject({ eastM: expect.closeTo(880, 7), northM: expect.closeTo(-69.816, 3), speedMps: 0 });
    // Two or three 200-tick acceleration runs, cruise (including the
    // quarter turn and pad departure), 100 run-up intervals and the check itself.
    const cruise = (this.amended ? 2525 + 4550 : 7200) + 158 + 424 + 276;
    const powered = .3 * (this.amended ? 600 : 400) + .1 * cruise + .5 * 101;
    expect(this.systems.fuelL).toBeCloseTo(80 - (6 * this.tick + 24 * powered) / 72000, 8);
    this.mark("bravo");
  }
  depart() {
    this.run(1, { kind: "continue", trial: "normal" });
    const began = this.tick;
    this.run(1, { kind: "com", action: { kind: "transfer", com: 2 } }, { kind: "com", action: { kind: "mic", com: 2 } });
    this.channel = 119850;
    this.call("Alder Bend Tower, Skyhawk 734KT, holding short of Runway 27 at Bravo, ready for departure, request west departure.");
    this.call("Hold short of Runway 27, N734KT.");
    this.run(began + 2300 - this.tick);
    const other = this.outbound.radio.others[0];
    expect(other).toMatchObject({ speaker: "Tower", status: "received", finished: began + 675 });
    this.run(1, { kind: "address", tick: other.finished!, answer: "other" });
    this.call("Runway 27, line up and wait, N734KT.");
    this.run(200, throttle(.3));
    this.run(149, throttle(.1));
    this.run(158, { kind: "turn", active: true });
    this.run(50, throttle(0), brake);
    this.run(1, release);
    this.quiet();
    this.call("Runway 27, cleared for takeoff, N734KT.");
    const before = this.systems.fuelL;
    this.run(340, throttle(1));
    this.run(38, yoke("pitch", 1));
    const { vehicle, releaseAt } = this.outbound.plane;
    expect(releaseAt).toBe(this.tick);
    expect(vehicle).toMatchObject({ mode: "runway", sample: { motion: { kind: "air" } } });
    if (vehicle.mode === "runway" && vehicle.sample.motion.kind === "air") {
      const { air } = vehicle.sample.motion;
      expect(air.positionM[0]).toBeCloseTo(854.816 - 1.8 * 18.9 ** 2 / 2, 3);
      expect(air.groundMps[0]).toBeCloseTo(-34.02, 6);
    }
    expect(before - this.systems.fuelL).toBeCloseTo(30 * 18.9 / 3600, 8);
    this.mark("release");
    this.run(300);
    this.run(4060, yoke("pitch", 0), trim(.875));
    this.run(200, throttle(.5), trim(0));
    if (this.amended) {
      this.run(20, { kind: "mark", landmark: "bridge", seen: true }, yoke("roll", -1));
      this.run(260, yoke("roll", 0));
      this.run(20, yoke("roll", 1));
      this.run(5280, yoke("roll", 0));
      this.run(1, { kind: "mark", landmark: "dam", seen: true },
        { kind: "climbBrief", text: "3,300, leave room below shelf.", shelfFt: 3500 }, { kind: "beginClimb" });
      this.run(160, throttle(.85), yoke("pitch", 14 / 36));
      this.run(369, yoke("pitch", 0), trim(14 / 24));
      this.run(40, { kind: "level" }, yoke("pitch", -14 / 36));
      this.run(360, yoke("pitch", 0), throttle(.5), trim(0));
    }
    this.run(1, { kind: "return", text: "Check the current information before calling from the quarry." });
    this.mark("plan");
  }
  midfield() {
    this.until(() => position(this.arrival.pattern).point === "midpoint");
    this.call(words.midpoint);
  }
  approach(exit: Exit) {
    this.run(1, { kind: "identify", runway: "27" }, { kind: "guide", leg: "base" });
    this.until(() => this.arrival.pattern.route.leg === "base");
    this.run(1, { kind: "guide", leg: "final" });
    this.until(() => this.arrival.pattern.route.leg === "final");
    this.run(1, { kind: "finish", exit });
    this.quiet();
    expect(this.session.world!.planned).toBe(exit);
  }
  land() {
    this.run(1, { kind: "inbound", trial: this.amended ? "occupied" : "normal" });
    this.run(1, { kind: "positionHelp", enabled: true },
      { kind: "descent", text: "Descend toward 1,100 ft MSL for the pattern. Reassess on final." },
      { kind: "com", action: { kind: "standby", com: 1, value: "124.600" } },
      { kind: "com", action: { kind: "transfer", com: 1 } },
      { kind: "com", action: { kind: "monitor", com: 1, on: true } },
      { kind: "guide", leg: "quarry" });
    this.until(() => !!this.arrival.quarry);
    this.call(words.inbound + " with information Alfa.");
    this.run(1, { kind: "guide", leg: "join" }, this.say(words.entry));
    this.quiet();
    this.midfield();
    this.call(words.unseen);
    this.approach("E");
    if (this.amended) {
      this.until(() => this.air.positionM[0] < 1500);
      expect(this.arrival.traffic.leader.occupies).toContain("27");
      expect(this.arrival.radio.tower.ledger).toEqual([]);
      this.mark("go");
      const x = this.air.positionM[0];
      this.run(1, { kind: "goAround" });
      expect(this.session.world!.planned).toBeNull();
      expect(this.air.positionM[0]).toBeGreaterThan(x - 3);
      expect(this.air.positionM[0]).toBeLessThan(x);
      this.run(239);
      this.call(words.go);
      this.call(words.rejoin);
      this.run(1, { kind: "guide", leg: "crosswind" });
      this.until(() => this.air.positionM[1] < -800);
      this.run(1, { kind: "guide", leg: "downwind" });
      this.midfield();
      expect(this.arrival.radio.tower.previous).toHaveLength(1);
      expect(this.arrival.pattern.identified).toBeNull();
      expect(this.session.world!.planned).toBeNull();
      this.approach("D");
    }
    this.run(1, { kind: "guide", leg: "flare" }, this.say(words.land));
    this.quiet();
    this.until(() => !!this.arrival.wheels);
    this.mark("wheels");
    const { aircraft, contact } = landingSnapshot(this.before)!;
    const { sample, remainingSec, airFraction } = contact.contact;
    expect(contact).toMatchObject({
      tick: this.tick, priorIndications: { tick: this.tick - 1 }, authority: "authorized", runway: "27", traffic: "clear",
    });
    expect(aircraft.systems).toEqual(contact.systems);
    expect(aircraft.indications.tick).toBe(this.tick);
    // The wheels own only the remainder of this step. Independently
    // project from the raw intersection with no braking, turning or snap.
    const dt = .05 * (1 - airFraction);
    const speed = -sample.groundMps[0];
    const acceleration = 2 * contact.controls.drive - .2;
    const [x, y, z] = sample.positionM;
    expect(remainingSec).toBeCloseTo(dt, 12);
    expect(z).toBe(0);
    expect(speed).toBeGreaterThan(27);
    expect(speed).toBeLessThan(31);
    expect(aircraft.surface).toMatchObject({
      eastM: expect.closeTo(x - speed * dt - acceleration * dt * dt / 2, 8),
      northM: expect.closeTo(y, 8), speedMps: expect.closeTo(speed + acceleration * dt, 8),
      pitchDeg: expect.closeTo(Math.max(0, sample.pitchDeg - 4 * dt), 8), headingTrueDeg: 270,
    });
    expect(this.home.aircraft).toEqual(aircraft);
    expect(this.home).toMatchObject({ beganAt: this.tick, phase: "rollout", end: null });
    expect(this.home.distanceM).toBeCloseTo(x - aircraft.surface.eastM, 8);
  }
  clear() {
    // Seat position is insufficient. Independently check the leading
    // and trailing edges against the protected 60 m half-widths.
    const east = () => this.home.aircraft.surface.eastM;
    this.until(() => east() - 2 <= 60);
    expect(this.home.entered18).toBe(this.tick);
    this.until(() => east() + 6.2 < -60);
    expect(this.home.cleared18).toBe(this.tick);
    expect(this.home.radio.route.ledger).toEqual([]);
    if (!this.amended) {
      this.until(() => east() < -230);
      expect(this.home.passedDelta).toBe(true);
      expect(this.home.aircraft.surface.speedMps).toBeGreaterThan(20);
    }
    this.until(() => this.home.aircraft.surface.northM + 6.2 < -60);
    expect(this.home.cleared27).toBe(this.tick);
    expect(this.home.aircraft.surface.speedMps).toBeGreaterThan(0);
    expect(this.home.exit).toBeNull();
    this.until(() => this.home.phase === "stopped");
    expect(this.home.exit).toBe(this.exit);
    expect(this.home.aircraft.surface).toMatchObject({
      speedMps: 0, headingTrueDeg: expect.closeTo(180, 7), eastM: expect.closeTo(this.amended ? -250 : -600, 1), northM: expect.closeTo(-80, 1),
    });
    this.mark("clear");
    expect([this.home.entered18, this.home.cleared18, this.home.cleared27]).toEqual(
      this.amended ? [50763, 50962, 51982] : [32926, 33032, 34270],
    );
  }
  park() {
    const name = this.exit === "D" ? "Delta" : "Echo";
    this.call("Clear of Runway 27 at " + name + ", N734KT.");
    this.call("Ground 121.700, N734KT.");
    this.run(1, { kind: "com", action: { kind: "transfer", com: 1 } }, { kind: "com", action: { kind: "mic", com: 1 } });
    this.channel = 121700;
    this.call("Alder Bend Ground, N734KT, clear of Runway 27 at " + name + ", request taxi to West ramp.");
    expect(this.home.radio.route.ledger).toMatchObject([{ acknowledged: false, next: 0 }]);
    this.call("Taxi to West ramp via " + name + " Foxtrot, N734KT.");
    expect(this.home.radio.route.ledger).toMatchObject([{ acknowledged: true, next: 0 }]);
    this.run(1, { kind: "taxiBrief", exit: this.exit, via: "F" });
    this.run(1, { kind: "surface", action: "taxi" });
    this.until(() => this.home.phase === "foxtrot");
    expect(this.home.aircraft.surface).toMatchObject({
      speedMps: 0, headingTrueDeg: expect.closeTo(270, 7), eastM: expect.closeTo(-640, 1), northM: expect.closeTo(-140, 1),
    });
    expect(this.home.radio.route.ledger).toMatchObject([{ next: 2 }]);
    this.mark("foxtrot");
    this.run(1, { kind: "surface", action: "park" });
    this.until(() => this.home.phase === "shutdown");
    this.mark("stand");
    expect(this.home.radio.route.ledger).toMatchObject([{ next: 3 }]);
    expect(this.home.aircraft.surface).toMatchObject({
      speedMps: 0, headingTrueDeg: expect.closeTo(90, 7), eastM: expect.closeTo(-600, 1), northM: expect.closeTo(-260, 1),
    });
    // From raw intersection to stand. Both paths have four 20 m
    // quarter turns. Echo trades 350 m of Foxtrot for 350 m of runway.
    const [x, y] = landingSnapshot(this.before)!.contact.contact.sample.positionM;
    expect(this.home.distanceM).toBeCloseTo(x + y + 980 + 40 * Math.PI, 1);
  }
  secure() {
    const move = (control: Switch, ticks = 1) => this.run(ticks, { kind: "shutdown", action: { kind: "switch", control } });
    move("parkingBrake");
    move("flapsDeg", 80);
    move("trim");
    move("mixture");
    move("fuelValve");
    move("ignition");
    move("avionics");
    move("alternator");
    move("battery", 80);
    expect(this.systems).toMatchObject({ engine: { kind: "stopped" }, engineRpm: 0, flapsDeg: 0, busV: 0 });
    expect(this.home.end).toBeNull();
    expect(this.home.sheet!.marks).toEqual([null, null, null]);
    for (const index of [0, 1, 2]) {
      this.run(1, { kind: "shutdown", action: { kind: "check", index, revision: this.home.sheet!.revision } });
    }
    this.mark("secured");
    expect(this.home.end).toBe("secured");
    // Three ticks on battery with avionics on, then two with them off.
    expect(this.systems.batteryAh).toBeCloseTo(8 - (3 * 10 + 2 * 4) / 72000, 10);
    expect(this.systems.fuelL).toBeCloseTo(this.amended ? 67.471673833 : 72.619514263, 7);
    expect(this.ramp.checklist).toMatchObject({ marks: [null, null, null, null], stage: "recall" });
    expect(this.session).toMatchObject({ branch: 0, truncated: 0, status: "paused", commands: [], pending: [] });
    const review = reviewHome(this.session.world!);
    expect(review.supplied).toBe(false);
    expect(review.arrival).toMatchObject({ assisted: true, circuits: this.amended ? 2 : 1 });
    expect(review.arrival!.permissions.map(p => p.state)).toEqual([
      ...(this.amended ? ["open", "withdrawn"] : []), "open", "issued", "heard", "acknowledged", "used",
    ]);
    expect(review.home).toMatchObject({ assisted: true, end: "secured", tick: this.tick, unresolved: [] });
    expect(review.home!.choices.map(c => c.exit)).toEqual(this.amended ? ["E", "D"] : ["E"]);
    const reports = review.home!.calls.filter(c => c.speaker === "You");
    expect(reports.map(({ tick, text, channelKHz }) => ({ tick, text, channelKHz }))).toEqual(this.calls.slice(-4));
    expect(reports.every(c => c.status === "received")).toBe(true);
  }
  restart() {
    const next = resume(reset(this.session), 0);
    expect(next).toMatchObject({
      tick: 0, history: [], commands: [], pending: [],
      world: { home: null, planned: null, choices: [], previous: { inbound: null, previous: { outbound: null } } },
    });
    const initial = next.world!.previous.previous.ramp;
    expect(initial.airplane.systems).toMatchObject({ fuelL: 80, batteryAh: 8, engine: { kind: "stopped" } });
    expect(initial.station.ground).toMatchObject({ journal: [], ledger: [], copies: [] });
    expect(submit(next, this.session.ticket, { kind: "surface", action: "taxi" })).toEqual({ error: "stale" });
    const fresh = frame(next, 50).world!.previous.previous.ramp;
    expect(fresh.airplane.systems).toEqual(initial.airplane.systems);
    expect(fresh.track.aircraft).toEqual(initial.track.aircraft);
    expect(fresh.station.ground.journal.filter(c => c.source === "pilot")).toEqual([]);
  }
}

it("keeps the production cold exercise withheld under the same sustained inputs", () => {
  let s = resume(startHome("withheld", { kind: "cold", trial: "normal" }), 0);
  for (const input of inputs) s = submit(s, s.ticket, input).session!;
  for (let i = 1; i <= 40; ++i) s = frame(s, i * 50);
  expect(s.world!.previous.previous.ramp).toMatchObject({
    cold: true, starter: "withheld", airplane: { systems: { engine: { kind: "stopped" } } },
    checklist: { marks: [null, null, null, null], stage: "recall", card: { limitation: "Engine start withheld pending review." } },
  });
});

it.each([
  ["G1, early return, pass Delta and take Echo", false],
  ["G2 and G3, climb, go around and re-plan for Delta", true],
] as const)("one clock from engine off to engine off · %s", (_route, amended) => {
  const f = new Flight(amended);
  f.start();
  f.taxi();
  f.depart();
  f.land();
  f.clear();
  f.park();
  f.secure();
  f.voice.finish(amended);
  f.restart();
}, 120_000);
