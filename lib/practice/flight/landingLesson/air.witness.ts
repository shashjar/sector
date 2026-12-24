// Verifier only. A host starts each stage and commits its first sample.
// This script submits ordinary pilot inputs and never supplies a receipt,
// changes the clock, edits a pose or gives itself a clearance.
import { centerWords, type CrossCommand, type World } from "../crossCountry";
import type { Alder } from "../crossCountry/arrival";
import { homeWords } from "../crossCountry/homeRadio";
import { CruisePilot } from "../crossCountry/replay";
import { departureAuthority } from "../departureRadio";
import type { HomeCommand } from "../homePhase";
import { position } from "../inboundPhase/geometry";
import { words } from "../inboundPhase/replay";
import type { ControlAction } from "../input";
import type { OutboundCommand } from "../outboundPhase";
import type { DepartureRun } from "./air";

type Drive<S, C> = { run(ticks: number, ...commands: { station: S; command: C }[]): void };
type Depart = Drive<"depart", OutboundCommand> & { depart(): DepartureRun };
type Turn = Drive<"circuit", HomeCommand> & { turn(): Alder };
type Route = Drive<"route", CrossCommand> & { route(): World };

const ready = "Alder Bend Tower, Skyhawk 734KT, holding short of Runway 27 at Bravo, ready for departure, request ";
export const requests = { pattern: ready + "left closed traffic.", home: ready + "west departure." };
export const go = "Runway 27, cleared for takeoff, N734KT.";
export const control = (...actions: ControlAction[]) => ({ kind: "control", frame: { source: "keyboard", actions } } as const);
export const power = (value: number) => control({ kind: "set", control: "throttle", value });
export const trim = (value: number) => control({ kind: "set", control: "trim", value });
export const tune = (value: string, com: 1 | 2 = 1) => [
  { kind: "com", action: { kind: "standby", com, value } },
  { kind: "com", action: { kind: "transfer", com } },
  { kind: "com", action: { kind: "monitor", com, on: true } },
] as const;

export function departPilot(p: Depart) {
  const sample = () => p.depart().sortie;
  const run = (ticks: number, ...ops: OutboundCommand[]) =>
    p.run(ticks, ...ops.map(command => ({ station: "depart" as const, command })));
  function radio() {
    run(1, ...tune("119.850"), { kind: "com", action: { kind: "mic", com: 1 } });
  }
  function call(text: string) {
    run(1, { kind: "call", turn: sample().radio.tower.turn, text });
    for (let i = 0; i < 600; i++) {
      const { pilot, tower } = sample().radio.tower.pending;
      if (!pilot && !tower) return;
      run(1);
    }
    throw new Error("Unresolved transmission on departure.");
  }
  function roll() {
    call(requests[p.depart().route]);
    call(go);
    run(200, power(.3));
    run(149, power(.1));
    run(158, { kind: "turn", active: true });
    run(50, power(0), control({ kind: "hold", control: "brake", value: 1 }));
    run(1, control({ kind: "release", control: "brake" }));
    if (!departureAuthority(sample().radio.tower).roll) throw new Error(sample().limitation ?? "No roll");
  }
  function lift() {
    roll();
    run(340, power(1));
    run(338, control({ kind: "hold", control: "pitch", value: 1 }));
    run(1, control({ kind: "release", control: "pitch" }), trim(.875));
  }
  return { radio, call, roll, lift };
}

export function flyDeparture(p: Depart) {
  const d = departPilot(p);
  d.radio();
  d.lift();
  if (p.depart().route === "home") {
    p.run(4059);
    p.run(200, { station: "depart", command: power(.5) }, { station: "depart", command: trim(0) });
  }
}

export function flyCircuit(p: Turn, options: { goAround?: boolean; onFinal?(): void } = {}) {
  const approach = () => p.turn().previous.inbound;
  const radio = () => (p.turn().home ?? approach()).radio;
  const run = (ticks: number, ...ops: HomeCommand[]) =>
    p.run(ticks, ...ops.map(command => ({ station: "circuit" as const, command })));
  function until(test: () => boolean) {
    for (let n = 0; n < 9000; n++) {
      if (test()) return;
      const limit = p.turn().home?.limitation ?? approach().limitation;
      if (limit) throw new Error(limit);
      run(1);
    }
    throw new Error("Missing circuit condition at " + radio().air.tick);
  }
  const say = (text: string): HomeCommand => ({ kind: "call", turn: radio().turn, text });
  function quiet() {
    until(() => {
      const { pilot, tower } = radio().tower.pending;
      return !pilot && !tower && !p.turn().home?.radio.route.pending;
    });
  }
  function call(text: string) { run(1, say(text)); quiet(); }
  function circuit() {
    call(words.rejoin);
    run(1, { kind: "finish", exit: "E" }, { kind: "guide", leg: "crosswind" });
    until(() => approach().pattern.flight.air.positionM[1] < -800);
    run(1, { kind: "guide", leg: "downwind" });
    until(() => position(approach().pattern).point === "midpoint");
    call(words.midpoint);
    run(1, { kind: "identify", runway: "27" }, { kind: "guide", leg: "base" });
    until(() => approach().pattern.route.leg === "base");
    run(1, { kind: "guide", leg: "final" });
    until(() => approach().pattern.route.leg === "final");
    run(1);
    quiet();
    run(1, { kind: "guide", leg: "flare" }, say(words.land));
    quiet();
    options.onFinal?.();
  }
  run(1, { kind: "descent", text: "Plan 1,100 ft MSL on downwind. Recheck on final." });
  quiet();
  circuit();
  if (options.goAround) {
    run(240, { kind: "goAround" });
    call(words.go);
    circuit();
  }
  until(() => p.turn().home?.phase === "stopped");
  call("Clear of Runway 27 at Echo, N734KT.");
  call("Ground 121.700, N734KT.");
  run(1, ...tune("121.700"));
  call("Alder Bend Ground, Skyhawk 734KT, clear of Runway 27 at Echo, request taxi to West ramp.");
  call("Taxi to West ramp via Echo Foxtrot, N734KT.");
  run(1, { kind: "taxiBrief", exit: "E", via: "F" }, { kind: "surface", action: "taxi" });
  until(() => p.turn().home?.phase === "foxtrot");
  run(1, { kind: "surface", action: "park" });
  until(() => !!p.turn().home?.sheet);
}

// No second simulator. Delegate the established Mill arrival to this
// same flight's clock, actual ATIS receipt, avionics and route samples.
export function homePilot(p: Route) {
  return new class extends CruisePilot {
    get world() { return p.route(); }
    get tick() { return this.world.log.now.tick; }
    get status() { return this.seat.limitation ? "paused" as const : "running" as const; }
    run(n: number, ...ops: CrossCommand[]) {
      p.run(n, ...ops.map(command => ({ station: "route" as const, command })));
    }
  }();
}

export function flyHome(p: Route, beforeMill?: () => void) {
  const c = homePilot(p);
  c.call(homeWords.change);
  c.call(homeWords.readback);
  c.tune("122.450");
  c.tune("125.325", 2);
  c.call(homeWords.contact);
  c.run(1, { kind: "course", magnetic: 186 },
    { kind: "estimate", fix: "southFork", eastNm: -5.5, northNm: 0, minutes: 10, fuelL: 3 });
  c.until(() => c.transit.radio.heard?.destination === "copper");
  c.call(centerWords.copper);
  c.until(() => !!c.transit.radio.desk.copperAt);
  c.copy("Alfa");
  c.until(() => c.world.log.now.point[1] <= -14 * 1852);
  beforeMill?.();
  c.mill();
  c.lima();
  c.lake();
}
