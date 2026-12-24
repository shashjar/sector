// Verifier only. Scripted pilot inputs use the public session path. This
// file is not imported by the lesson or by the cockpit presentation.
import type { Switch } from "../homePhase";
import { position } from "../inboundPhase/geometry";
import { words } from "../inboundPhase/replay";
import { frame, resume, stepMs, submit } from "../session";
import { centerWords, observeCrossCountry, startCrossCountry, type CrossCommand, type CrossSession, type Trial, type World } from ".";
import { copperWords } from "./copper/words";

export abstract class CruisePilot {
  abstract get tick(): number;
  abstract get world(): World;
  abstract get status(): CrossSession["status"];
  abstract run(count: number, ...commands: CrossCommand[]): void;

  get seat() { return observeCrossCountry(this.world).seat; }
  get transit() {
    const { active } = this.world;
    if (active.stage !== "transit") throw new Error("Expected cruise at " + this.tick);
    return active.flight;
  }
  get alder() {
    const { active } = this.world;
    if (active.stage !== "alder") throw new Error("Expected Alder at " + this.tick + " " + this.seat.notice);
    return active.landing;
  }
  get copper() {
    const { active } = this.world;
    if (active.stage !== "copper") throw new Error("Expected Copper at " + this.tick + " " + this.seat.notice);
    return active.landing;
  }

  until(ready: () => boolean, limit = 16_000) {
    for (let i = 0; i <= limit; i++) {
      if (ready()) return;
      if (this.status !== "running") break;
      this.run(1);
    }
    throw new Error(JSON.stringify({ tick: this.tick, at: this.world.log.now, status: this.status,
      stage: this.world.active.stage, limit: this.seat.limitation, note: this.seat.notice, reply: this.seat.captions.at(-1) }));
  }
  say(text: string): CrossCommand { return { kind: "call", turn: this.seat.ground.turn, text }; }
  quiet() {
    this.until(() => {
      const { active } = this.world;
      if (active.stage === "transit") return !active.flight.radio.pilot && !active.flight.radio.prompt;
      if (active.stage === "copper") return !active.landing.radio.pilot;
      const { previous: { inbound }, home } = active.landing;
      const { pending } = (home ?? inbound).radio.tower;
      return !pending.pilot && !pending.tower && !home?.radio.route.pending;
    }, 800);
  }
  call(text: string) { this.run(1, this.say(text)); this.quiet(); }
  tune(value: string, com: 1 | 2 = 1) {
    this.run(1, { kind: "com", action: { kind: "standby", value, com } },
      { kind: "com", action: { kind: "transfer", com } },
      { kind: "com", action: { kind: "monitor", com, on: true } });
  }
  copy(code: string) {
    this.run(1, { kind: "copy", turn: this.seat.ground.turn, reportId: this.seat.ground.reportId,
      notes: { code, time: "", wind: "calm", altimeter: "29.92", runway: "27", notice: "" } });
  }
  viaduct() {
    this.run(1, { kind: "estimate", fix: "viaduct", eastNm: -8, northNm: -6, minutes: 2, fuelL: .6 });
    this.tune("124.600", 2);
    this.run(2100 - this.tick);
    this.copy(this.world.trial === "normal" ? "Alfa" : "Bravo");
    this.run(2290 - this.tick);
    if (this.world.trial === "normal") this.call(centerWords.alder);
    this.run(2400 - this.tick);
  }
  continue() {
    this.run(1, { kind: "checkpoint", fix: "viaduct", seen: true },
      { kind: "estimate", fix: "quarry", eastNm: -8, northNm: -3, minutes: 3.5, fuelL: 1.1 });
    this.tune("119.850");
    this.run(1, { kind: "arrival" });
  }
  quarry() {
    this.run(1, { kind: "finish", exit: "E" }, { kind: "descent", text: "Descend toward 1,100 ft MSL." },
      { kind: "guide", leg: "quarry" });
    this.until(() => !!this.alder.previous.inbound.quarry);
  }
  echo() {
    this.call(words.inbound + " with information Alfa.");
    this.run(1, { kind: "guide", leg: "join" }, this.say(words.entry));
    this.quiet();
    this.until(() => position(this.alder.previous.inbound.pattern).point === "midpoint");
    this.call(words.midpoint);
    this.call(words.unseen);
    this.run(1, { kind: "identify", runway: "27" }, { kind: "guide", leg: "base" });
    this.until(() => this.alder.previous.inbound.pattern.route.leg === "base");
    this.run(1, { kind: "guide", leg: "final" });
    this.until(() => this.alder.previous.inbound.pattern.route.leg === "final");
    this.run(1);
    this.quiet();
    this.run(1, { kind: "guide", leg: "flare" }, this.say(words.land));
    this.quiet();
    this.until(() => this.alder.home?.phase === "stopped");
  }
  west() {
    this.call("Clear of Runway 27 at Echo, N734KT.");
    this.call("Ground 121.700, N734KT.");
    this.tune("121.700");
    this.call("Alder Bend Ground, Skyhawk 734KT, clear of Runway 27 at Echo, request taxi to West ramp.");
    this.call("Taxi to West ramp via Echo Foxtrot, N734KT.");
    this.run(1, { kind: "taxiBrief", exit: "E", via: "F" }, { kind: "surface", action: "taxi" });
    this.until(() => this.alder.home?.phase === "foxtrot");
    this.run(1, { kind: "surface", action: "park" });
    this.until(() => !!this.alder.home?.sheet);
  }
  divert(correct = false) {
    this.run(1, { kind: "checkpoint", fix: "viaduct", seen: true },
      { kind: "divert", reason: "Field closing. Return toward Copper." }, { kind: "course", magnetic: 177 },
      { kind: "estimate", fix: "southFork", eastNm: -8, northNm: -3, minutes: 8, fuelL: 2.4 });
    this.tune("125.325", 2);
    this.call(centerWords.divert);
    if (correct) {
      this.run(3850 - this.tick);
      this.run(1, { kind: "course", magnetic: 180 },
        { kind: "estimate", fix: "southFork", eastNm: -7.4, northNm: -4, minutes: 7, fuelL: 2.1 });
    }
    this.until(() => this.transit.radio.heard?.destination === "copper");
    this.call(centerWords.copper);
    this.run(11_600 - this.tick);
    this.copy("Alfa");
    this.run(12_000 - this.tick);
  }
  mill() {
    this.run(1, { kind: "checkpoint", fix: "southFork", seen: false }, { kind: "course", magnetic: null },
      { kind: "estimate", fix: "mill", eastNm: -8, northNm: -14, minutes: 5, fuelL: 1.5 });
    this.tune("118.650");
    this.run(1, { kind: "arrival" });
    this.run(1, { kind: "guide", leg: "quarry" });
    this.until(() => !!this.copper.millAt);
  }
  lima() {
    this.call(copperWords.inbound);
    this.until(() => !!this.copper.radio.grant?.heard);
    this.call(copperWords.entry);
    this.run(1, { kind: "guide", leg: "join" });
    this.until(() => !!this.copper.pattern.route.downwind);
    this.run(1, { kind: "guide", leg: "base" });
    this.until(() => !!this.copper.pattern.route.base);
    this.run(1, { kind: "guide", leg: "final" });
    this.until(() => !!this.copper.pattern.route.final);
    this.call(copperWords.final);
    this.until(() => this.copper.radio.grant?.order === "land" && !!this.copper.radio.grant.heard);
    this.call(copperWords.land);
    this.run(1, { kind: "identify", runway: "27" }, { kind: "guide", leg: "flare" });
    this.until(() => !!this.copper.wheels);
    this.until(() => !!this.copper.radio.grant?.heard);
    this.call(copperWords.exit);
    this.run(1, { kind: "surface", action: "taxi" });
    this.until(() => this.copper.wheels?.phase === "clear");
  }
  lake() {
    this.tune("121.950");
    this.call(copperWords.clear);
    this.until(() => !!this.copper.radio.grant?.heard);
    this.call(copperWords.taxi);
    this.run(1, { kind: "surface", action: "park" });
    this.until(() => this.copper.wheels?.phase === "shutdown");
  }
  shutdown() {
    const set = (control: Switch) => this.run(1, { kind: "shutdown", action: { kind: "switch", control } });
    for (const c of ["parkingBrake", "trim", "flapsDeg", "avionics", "mixture", "ignition", "fuelValve"] as const) set(c);
    this.until(() => {
      const { active } = this.world;
      return (active.stage === "alder" ? this.alder.home!.aircraft : this.copper.wheels!.aircraft).systems.flapsDeg === 0;
    });
    set("battery");
    set("alternator");
    const checks = () => {
      const seat = this.seat;
      if (!("endChecks" in seat)) throw new Error("Missing checks");
      return seat.endChecks!;
    };
    this.until(() => checks().rows.every(r => r.state === "Open"), 400);
    for (let index = 0; index < 3; index++) {
      this.run(1, { kind: "shutdown", action: { kind: "check", index, revision: checks().revision } });
    }
  }
}

export class Pilot extends CruisePilot {
  session: CrossSession;
  afterStep?: (world: World, tick: number) => void;
  constructor(trial: Trial = "normal") {
    super();
    this.session = resume(startCrossCountry("synthetic-" + trial, trial, "Compare time over the viaduct. Check Airport information."), 0);
  }
  get tick() { return this.session.tick; }
  get world() { return this.session.world!; }
  get status() { return this.session.status; }
  run(count: number, ...commands: CrossCommand[]) {
    for (const c of commands) {
      const result = submit(this.session, this.session.ticket, c);
      if (!result.session) throw new Error("Rejected input at " + this.tick);
      this.session = result.session;
    }
    for (let i = 0; i < count && this.session.status === "running"; ++i) {
      this.session = frame(this.session, this.session.anchor / 1000 + stepMs);
      this.afterStep?.(this.world, this.tick);
    }
  }
}
