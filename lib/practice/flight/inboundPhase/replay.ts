// Synthetic verifier input only. Never imported by the exercise. No
// classroom answers, sighting claims, movement or authority are supplied
// by the live host. Every replayed command uses the normal pilot interface.
import type { ControlAction } from "../input";
import { frame, pause, resume, stepMs, submit } from "../session";
import { observeInbound, startInboundBravo, type ArrivalTrial, type InboundCommand, type InboundSession } from ".";
import { position } from "./geometry";

export const words = {
  inbound: "Alder Bend Tower, Skyhawk 734KT, over the quarry inbound full stop",
  entry: "Enter left downwind Runway 27, report midfield, N734KT.",
  revised: "Enter left downwind Runway 27, report abeam the numbers, N734KT.",
  midpoint: "Midfield left downwind Runway 27, full stop, N734KT.",
  abeam: "Left downwind Runway 27 abeam the numbers, full stop, N734KT.",
  unseen: "Negative contact, N734KT.",
  seen: "Traffic in sight number two, will follow, N734KT.",
  go: "Going around, N734KT.",
  rejoin: "Left traffic Runway 27, report midfield downwind, N734KT.",
  land: "Runway 27, cleared to land, N734KT.",
  repeat: "Say again, N734KT.",
};

export function control(...actions: ControlAction[]): InboundCommand {
  return { kind: "control", frame: { source: "keyboard", actions } };
}
const throttle = (value: number) => control({ kind: "set", control: "throttle", value });
const trim = (value: number) => control({ kind: "set", control: "trim", value });
const yoke = (axis: "pitch" | "roll", value: number) =>
  control(value ? { kind: "hold", control: axis, value } : { kind: "release", control: axis });

export class Pilot {
  constructor(public session: InboundSession = startInboundBravo("scripted")) {}
  get world() { return this.session.world!; }
  get inbound() { return this.world.inbound!; }
  get air() { return this.inbound.pattern.flight.air; }
  get tick() { return this.session.tick; }
  get seat() { return observeInbound(this.world).seat; }
  input(...commands: InboundCommand[]) {
    if (this.session.status === "paused") this.session = resume(this.session, 0);
    for (const c of commands) {
      const result = submit(this.session, this.session.ticket, c);
      if (!result.session) throw new Error("Input rejected at tick " + this.tick);
      this.session = result.session;
    }
  }
  run(count: number, ...commands: InboundCommand[]) {
    this.input(...commands);
    for (let i = 0; i < count && this.session.status === "running"; i++) {
      this.session = frame(this.session, this.session.anchor / 1000 + stepMs);
    }
  }
  until(condition: () => boolean, bound = 9_000) {
    for (let i = 0; i <= bound; i++) {
      if (condition()) return;
      if (this.session.status !== "running") break;
      this.run(1);
    }
    throw new Error("Observation missing at " + this.tick + " · " + (this.inbound?.limitation ?? this.inbound?.guide));
  }
  say(text: string): InboundCommand {
    return { kind: "call", text, turn: this.seat.ground.turn };
  }
  quiet() {
    this.until(() => {
      const { pending } = (this.inbound ?? this.world.previous.outbound!).radio.tower;
      return !pending.pilot && !pending.tower;
    }, 600);
  }
  call(text: string) {
    this.run(1, this.say(text));
    this.quiet();
  }
  // Recorded SEC-069 controls. Exercise and early variants share the
  // entire powered departure, including the hold for the other airplane.
  depart() {
    this.run(1, { kind: "continue", trial: "normal" });
    this.session = pause(this.session);
    this.run(1, { kind: "com", action: { kind: "transfer", com: 2 } }, { kind: "com", action: { kind: "mic", com: 2 } });
    this.call("Alder Bend Tower, Skyhawk 734KT, holding short of Runway 27 at Bravo, ready for departure, request west departure.");
    this.call("Hold short of Runway 27, N734KT.");
    this.run(11705 - this.tick);
    this.run(1, { kind: "address", tick: 10080, answer: "other" });
    this.call("Runway 27, line up and wait, N734KT.");
    this.run(200, throttle(.3));
    this.run(149, throttle(.1));
    this.run(158, { kind: "turn", active: true });
    this.run(50, throttle(0), control({ kind: "hold", control: "brake", value: 1 }));
    this.run(1, control({ kind: "release", control: "brake" }));
    this.quiet();
    this.call("Runway 27, cleared for takeoff, N734KT.");
    this.run(340, throttle(1));
    this.run(338, yoke("pitch", 1));
    this.run(4060, yoke("pitch", 0), trim(.875));
    this.run(200, throttle(.5), trim(0));
  }
  exercise() {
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
  plan() {
    this.run(1, { kind: "return", text: "Check the current information before calling from the quarry." });
    this.session = pause(this.session);
  }
  begin(trial: ArrivalTrial) {
    this.run(1, { kind: "inbound", trial });
    this.session = pause(this.session);
    this.run(1, { kind: "positionHelp", enabled: true },
      { kind: "descent", text: "Descend toward 1,100 ft MSL for the pattern. Reassess on final." },
      { kind: "com", action: { kind: "standby", com: 1, value: "124.600" } },
      { kind: "com", action: { kind: "transfer", com: 1 } },
      { kind: "com", action: { kind: "monitor", com: 1, on: true } },
      { kind: "guide", leg: "quarry" });
  }
  quarry() {
    this.until(() => !!this.inbound.quarry);
  }
  join(code = "Alfa") {
    this.call(words.inbound + " with information " + code + ".");
    this.run(1, { kind: "guide", leg: "join" }, this.say(words.entry));
    this.quiet();
  }
  midfield() {
    this.until(() => position(this.inbound.pattern).point === "midpoint");
  }
  approach() {
    this.run(1, { kind: "identify", runway: "27" }, { kind: "guide", leg: "base" });
    this.until(() => this.inbound.pattern.route.leg === "base");
    this.run(1, { kind: "guide", leg: "final" });
    this.until(() => this.inbound.pattern.route.leg === "final");
  }
  cleared() {
    if (this.inbound.pattern.route.final?.tick === this.tick) this.run(1); // New measured leg.
    this.quiet();
    this.run(1, { kind: "guide", leg: "flare" }, this.say(words.land));
    this.quiet();
  }
  go() {
    this.run(240, { kind: "goAround" });
    this.call(words.go);
    this.call(words.rejoin);
    this.run(1, { kind: "guide", leg: "crosswind" });
    this.until(() => this.air.positionM[1] < -800);
    this.run(1, { kind: "guide", leg: "downwind" });
    this.midfield();
    this.call(words.midpoint);
  }
  finish() {
    this.until(() => !!this.inbound.pattern.end);
  }
}
