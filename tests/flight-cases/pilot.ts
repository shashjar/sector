// Authored pilot inputs for the fictional Trainer A only. The starting
// engine is the public West ramp choice. No supplied Bravo/Cruise replay,
// direct model calls, patched turns, injected delivery or T20 bypass.
import { observeHome, reviewHome, startHome, type HomeCommand, type HomeSession, type World } from "@/lib/practice/flight/homePhase";
import type { ControlAction } from "@/lib/practice/flight/input";
import { record } from "@/lib/practice/flight/learning";
import { scanHome } from "@/lib/practice/flight/learning/home";
import { resume, sampleFrame, submit } from "@/lib/practice/flight/session";

export const request = "Alder Bend Ground, Skyhawk 734KT at West ramp, request taxi with Alfa.";
export const taxi = "Runway 27 via Alpha, cross 18 at Alpha, Bravo, hold short of runway 27, N734KT.";
export const departure = "Runway 27, cleared for takeoff, N734KT.";
export const inbound = "Alder Bend Tower, Skyhawk 734KT, over the quarry inbound full stop with information Alfa.";
export const control = (...actions: ControlAction[]): HomeCommand =>
  ({ kind: "control", frame: { source: "keyboard", actions } });
export const power = (value: number) => control({ kind: "set", control: "throttle", value });
export const park = (value: boolean) => control({ kind: "set", control: "parkingBrake", value });
const brake = control({ kind: "hold", control: "brake", value: 1 });
const release = control({ kind: "release", control: "brake" });
const turn = { kind: "turn", active: true } as const;

export function west(trial: "normal" | "holdBefore18" = "normal") {
  return startHome("west-safety", { kind: "ready", trial });
}

export class Pilot {
  session: HomeSession;
  readonly lesson;
  get tick() { return this.session.tick; }
  get world() { return this.session.world!; }
  get ramp() { return this.world.previous.previous.ramp; }
  get tower() { return this.world.previous.previous.outbound!.radio.tower; }
  get approach() { return this.world.previous.inbound!; }
  get position() { return this.approach.pattern.flight.air.positionM; }
  get home() { return this.world.home!; }
  get view() { return observeHome(this.world); }
  get review() { return reviewHome(this.world); }

  constructor(start = west(), private seed = 0,
    private readonly watch: (w: World, tick: number) => void = () => {}, guided = false) {
    this.session = resume(start, 0);
    this.lesson = record({ mode: guided ? "guided" : "independent", scan: scanHome },
      start.run, start.branch, start.tick);
    this.lesson.sample(this.view, this.tick, "live", false, null);
  }

  // Independent frame producer. Seed zero means one 50 ms tick per
  // callback. Otherwise batch up to five ticks, never crossing an input.
  run(count: number, ...commands: HomeCommand[]) {
    for (const command of commands) {
      const result = submit(this.session, this.session.ticket, command);
      if (!result.session) throw Error("Input refused at " + this.tick + ": " + command.kind);
      this.session = result.session;
    }
    const end = this.tick + count;
    while (this.tick < end) {
      if (this.seed) this.seed = this.seed * 48271 % 2147483647;
      const n = Math.min(end - this.tick, 1 + this.seed % 5);
      const { session, samples } = sampleFrame(this.session, this.session.anchor / 1000 + 50 * n);
      if (!samples.length) throw Error("No progress at " + this.tick + ", " +
        (this.view.seat.limitation ?? session.reason));
      for (const { world, tick } of samples) {
        this.watch(world, tick);
        if (tick % 20 === 0 && tick !== end) this.lesson.sample(observeHome(world), tick, "live", false, null);
      }
      this.session = session;
    }
    if (commands.length || count > 1 || end % 20 === 0) this.lesson.sample(this.view, this.tick, "live", false, commands[0]?.kind ?? null);
  }
  guide() {
    return this.lesson.guide(this.lesson.sample(this.view, this.tick, "live", false, null), update => update());
  }
  until(test: () => boolean, bound = 9000) {
    for (let n = 0; n < bound && !test(); n++) this.run(1);
    if (!test()) throw Error("Missing observation at " + this.tick);
  }
  say(text: string): HomeCommand {
    return { kind: "call", turn: this.view.seat.ground.turn, text };
  }
  listen() {
    this.until(() => {
      const { pilot, ground } = this.ramp.station.ground.pending;
      const p = this.home?.radio.tower.pending ?? this.approach?.radio.tower.pending
        ?? this.world.previous.previous.outbound?.radio.tower.pending;
      return !pilot && !ground && !p?.pilot && !p?.tower && !this.home?.radio.route.pending;
    }, 800);
  }
  call(text: string, ...actions: HomeCommand[]) {
    this.run(1, ...actions, this.say(text));
    this.listen();
  }
  weather() {
    this.run(184, { kind: "com", action: { kind: "transfer", com: 2 } },
      { kind: "com", action: { kind: "monitor", com: 2, on: true } });
    const { turn, reportId } = this.view.seat.ground;
    this.run(1, { kind: "copy", turn, reportId, notes: {
      code: "Alfa", time: "1800Z", wind: "Calm", altimeter: "29.92", runway: "27", notice: "Birds by river",
    } });
  }
  brief(revision: "G1" | "G2" | "G3" = "G1") {
    this.run(1, { kind: "sketch", turn: this.view.seat.ground.turn, attempt: [
      ...(revision === "G3" ? [] : [{ kind: "trace" as const, edge: "a1" }]),
      ...(revision === "G2" ? [{ kind: "stop" as const, at: "west" }] : [
        ...["x18", "a2", "b1"].map(edge => ({ kind: "trace" as const, edge })), { kind: "stop" as const, at: "b" },
      ]),
    ] });
  }
  alpha() {
    this.weather();
    this.call(request);
    this.call(taxi);
    this.brief();
    this.run(200, park(false), power(.3));
  }
  westStop() {
    this.alpha();
    this.run(2525, power(.1));
    this.run(50, power(0), brake);
    this.run(1, release, park(true));
  }
  toBravo(amended = false) {
    if (amended) {
      this.westStop();
      this.call("Ground, N734KT, say again.");
      this.call("Alpha, hold short of runway 18, N734KT.");
      this.brief("G2");
      this.run(301, { kind: "wait" });
      this.call("Cross Runway 18 at Alpha, taxi via Alpha, Bravo, hold short of 27 at Bravo, N734KT.");
      this.brief("G3");
      this.run(200, park(false), power(.3));
      this.run(4550, power(.1));
    } else {
      this.alpha();
      this.run(7200, power(.1));
    }
    this.run(158, turn);
    this.run(424);
    this.run(50, power(0), brake);
    this.run(1, release, park(true));
    this.run(1, { kind: "beginRunup" });
    const check = (check: "brake" | "configuration" | "area" | "brief" | "controls" | "power" | "idle") =>
      this.run(1, { kind: "runup", action: { kind: "record", check, tick: this.tick } });
    check("brake");
    check("configuration");
    check("area");
    check("brief");
    for (const stop of ["pull", "push", "left", "right", "rightPedal", "leftPedal"] as const) {
      this.run(1, { kind: "runup", action: { kind: "move", stop } });
    }
    check("controls");
    this.run(1, power(.5));
    this.run(99, { kind: "runup", action: { kind: "defer" } });
    check("power");
    this.run(100, power(0));
    check("idle");
    this.run(1, { kind: "decision", decision: "continue" });
    this.run(200, park(false), power(.3));
    this.run(276, power(.1));
    this.run(50, power(0), brake);
    this.run(1, release);
  }
  lineUp(trial: "normal" | "cancel" | "power") {
    this.run(1, { kind: "continue", trial });
    const began = this.tick;
    this.run(1, { kind: "com", action: { kind: "transfer", com: 2 } }, { kind: "com", action: { kind: "mic", com: 2 } });
    this.call("Alder Bend Tower, Skyhawk 734KT, holding short of Runway 27 at Bravo, ready for departure, request west departure.");
    this.call("Hold short of Runway 27, N734KT.");
    this.run(began + 2300 - this.tick);
    this.run(1, { kind: "address", tick: began + 675, answer: "other" });
    this.call("Runway 27, line up and wait, N734KT.");
    this.run(200, power(.3));
    this.run(149, power(.1));
    this.run(158, turn);
    this.run(50, power(0), brake);
    this.run(1, release);
    this.listen();
  }
  depart() {
    this.call(departure);
    this.run(340, power(1));
    this.run(338, control({ kind: "hold", control: "pitch", value: 1 }));
    this.run(4060, control({ kind: "release", control: "pitch" }), control({ kind: "set", control: "trim", value: .875 }));
    this.run(200, power(.5), control({ kind: "set", control: "trim", value: 0 }));
    // Deliberately decline visual confirmation. A measured pass is still
    // required for the climb. Keep both uncertainties in the final review.
    this.run(20, { kind: "mark", landmark: "bridge", seen: false }, control({ kind: "hold", control: "roll", value: -1 }));
    this.run(260, control({ kind: "release", control: "roll" }));
    this.run(20, control({ kind: "hold", control: "roll", value: 1 }));
    this.run(5280, control({ kind: "release", control: "roll" }));
    this.run(1, { kind: "mark", landmark: "dam", seen: false },
      { kind: "climbBrief", text: "3,300 ft, keep below the shelf.", shelfFt: 3500 }, { kind: "beginClimb" });
    this.run(160, power(.85), control({ kind: "hold", control: "pitch", value: 14 / 36 }));
    this.run(369, control({ kind: "release", control: "pitch" }), control({ kind: "set", control: "trim", value: 14 / 24 }));
    this.run(40, { kind: "level" }, control({ kind: "hold", control: "pitch", value: -14 / 36 }));
    this.run(360, control({ kind: "release", control: "pitch" }), power(.5), control({ kind: "set", control: "trim", value: 0 }));
    this.run(1, { kind: "return", text: "Check the current weather before calling from the quarry." });
  }
  quarry(trial: "normal" | "occupied" | "amended") {
    this.run(1, { kind: "inbound", trial });
    this.run(1, { kind: "positionHelp", enabled: true },
      { kind: "descent", text: "Review the descent and leave time to identify the runway." },
      { kind: "com", action: { kind: "standby", com: 1, value: "124.600" } },
      { kind: "com", action: { kind: "transfer", com: 1 } },
      { kind: "com", action: { kind: "monitor", com: 1, on: true } },
      { kind: "guide", leg: "quarry" });
    this.until(() => Math.hypot(this.position[0] + 5556, this.position[1] + 7408) <= 463);
  }
  final() {
    this.call(inbound);
    this.call("Enter left downwind Runway 27, report midfield, N734KT.", { kind: "guide", leg: "join" });
    this.toFinal(true);
  }
  rejoin() {
    this.run(239);
    this.call("Going around, N734KT.");
    this.call("Left traffic Runway 27, report midfield downwind, N734KT.");
    this.run(1, { kind: "guide", leg: "crosswind" });
    this.until(() => this.position[1] < -800);
    this.run(1, { kind: "guide", leg: "downwind" });
    this.until(() => this.approach.pattern.route.leg === "downwind");
  }
  toFinal(first: boolean, exit: "D" | "E" = "E") {
    this.until(() => this.position[0] >= 0);
    this.call("Midfield left downwind Runway 27, full stop, N734KT.");
    if (first) this.call("Negative contact, N734KT.");
    this.run(1, { kind: "identify", runway: "27" }, { kind: "guide", leg: "base" });
    this.until(() => this.approach.pattern.route.leg === "base");
    this.run(1, { kind: "guide", leg: "final" });
    this.until(() => this.approach.pattern.route.leg === "final");
    this.run(1, { kind: "finish", exit });
    this.listen();
  }
  rollOut() {
    this.call("Runway 27, cleared to land, N734KT.", { kind: "guide", leg: "flare" });
    this.until(() => this.home?.phase === "stopped");
  }
  requestTaxi(exit: "D" | "E") {
    const name = exit === "D" ? "Delta" : "Echo";
    this.rollOut();
    this.call("Clear of Runway 27 at " + name + ", N734KT.");
    this.call("Ground 121.700, N734KT.");
    this.run(1, { kind: "com", action: { kind: "transfer", com: 1 } }, { kind: "com", action: { kind: "mic", com: 1 } });
    this.call("Alder Bend Ground, N734KT, clear of Runway 27 at " + name + ", request taxi to West ramp.");
  }
  toStand(exit: "D" | "E") {
    this.requestTaxi(exit);
    this.call("Taxi to West ramp via " + (exit === "D" ? "Delta" : "Echo") + " Foxtrot, N734KT.");
    this.run(1, { kind: "taxiBrief", exit, via: "F" });
    this.run(1, { kind: "surface", action: "taxi" });
    this.until(() => this.home.phase === "foxtrot");
    this.run(1, { kind: "surface", action: "park" });
    this.until(() => this.home.phase === "shutdown");
  }
  secure() {
    for (const control of ["parkingBrake", "flapsDeg", "trim", "mixture", "fuelValve",
      "ignition", "avionics", "alternator", "battery"] as const) {
      this.run(control === "flapsDeg" || control === "battery" ? 80 : 1, { kind: "shutdown", action: { kind: "switch", control } });
    }
    for (const index of [0, 1, 2]) {
      this.run(1, { kind: "shutdown", action: { kind: "check", index, revision: this.home.sheet!.revision } });
    }
  }
}
