import { describe, expect, it } from "vitest";
import type { ControlAction, Spring } from "@/lib/practice/flight/input";
import { createSession, frame, parked, pause, resume, submit, type Model } from "@/lib/practice/flight/session";
import {
  cockpitSeat, commandCockpit, releaseCockpit, startCockpit, stepCockpit,
  type CockpitCommand, type CockpitState,
} from "./model";

const command = (...actions: ControlAction[]): CockpitCommand =>
  ({ kind: "control", frame: { source: "touch", actions } });
const hold = (control: Spring, value = 1): ControlAction => ({ kind: "hold", control, value });
const up = (control: Spring): ControlAction => ({ kind: "release", control });
const ready = () => startCockpit("ready");
function send(state: CockpitState, ...actions: ControlAction[]) {
  const next = commandCockpit(state, command(...actions), 0);
  if (!next) throw new Error("Unexpected rejection");
  return next;
}
function step(state: CockpitState, ticks = 1) {
  for (let t = 0; t < ticks; t++) state = stepCockpit(state).state;
  return state;
}
function crank() {
  let s = startCockpit("cold");
  s = send(s, { kind: "set", control: "mixture", value: "run" });
  s = send(s, { kind: "set", control: "fuelValve", value: true });
  s = send(s, { kind: "set", control: "battery", value: true });
  return send(s, hold("start"));
}

describe("Trainer A control positions", () => {
  it("never exposes hidden physical state through the seat", () => {
    expect(cockpitSeat(startCockpit("cold"))).toEqual({
      assist: null, look: 0, power: { volts: null, avionics: false },
      controls: {
        pitch: 0, roll: 0, rudder: 0, trim: 0, brake: 0, ptt: false, parkingBrake: true,
        battery: false, alternator: false, avionics: false, ignition: "off", fuelValve: false,
        throttle: 0, mixture: "cutoff", flapsDeg: 0,
      },
    });
    expect(cockpitSeat(ready()).power).toEqual({ volts: 28, avionics: true });
  });

  it("keeps the chosen setting separate from power and actual extension", () => {
    let s = send(ready(), { kind: "set", control: "flapsDeg", value: 20 });
    s = step(send(s, { kind: "set", control: "throttle", value: 0.5 }), 20);
    expect(s.systems.flapsDeg).toBe(5);
    s = step(send(s, { kind: "set", control: "battery", value: false }), 80);
    expect(cockpitSeat(s)).toMatchObject({
      controls: { flapsDeg: 20, alternator: true, avionics: true, throttle: 0.5 },
      power: { volts: null, avionics: false },
    });
    expect(s.systems).toMatchObject({ engineRpm: 1650, flapsDeg: 5 });
    s = step(send(s, { kind: "set", control: "battery", value: true }), 60);
    expect(s.systems.flapsDeg).toBe(20);
    s = step(send(s, { kind: "set", control: "flapsDeg", value: 0 }), 80);
    expect(s.systems.flapsDeg).toBe(0);
  });

  it("bounds pitch trim in both directions and keeps it through neutral and pause", () => {
    let s = ready();
    for (const direction of [1, -1, 1] as const) {
      for (let i = 0; i < 52; i++) s = send(s, { kind: "trim", step: direction });
      expect(cockpitSeat(s).controls.trim).toBe(direction);
    }
    s = send(send(send(s, hold("rudder", -0.7)), hold("look", 0.5)), hold("brake", 0.4));
    s = send(s, up("look"), { kind: "reset-view" });
    expect(cockpitSeat(s)).toMatchObject({ look: 0, controls: { rudder: -0.7, brake: 0.4 } });
    s = send(s, up("brake"), up("rudder"), { kind: "neutral" });
    expect(cockpitSeat(s).controls).toMatchObject({ rudder: 0, brake: 0, trim: 1 });
    expect(cockpitSeat(releaseCockpit(s))).toEqual(cockpitSeat(s));
  });

  it("accepts linked yoke and steering independently and releases both axes atomically", () => {
    let s = send(send(send(ready(), hold("roll", -0.75), hold("pitch", 0.3)), hold("rudder")), hold("transmit"));
    expect(cockpitSeat(s).controls).toMatchObject({ pitch: 0.3, roll: -0.75, rudder: 1, ptt: true });
    s = send(s, up("roll"), up("pitch"));
    expect(cockpitSeat(s).controls).toMatchObject({ pitch: 0, roll: 0, rudder: 1, ptt: true });
    expect(cockpitSeat(releaseCockpit(s))).toEqual(cockpitSeat(ready()));
  });

  it("hands off both yoke axes explicitly and retains the owner until returned", () => {
    const manual = send(send(ready(), hold("pitch", 0.2), hold("roll", 0.9)), hold("brake"));
    const assisted = commandCockpit(manual, { kind: "handoff", yoke: "assist" }, 0)!;
    expect(cockpitSeat(assisted)).toMatchObject({ assist: "yoke", controls: { pitch: 0, roll: 0, brake: 1 } });
    expect(cockpitSeat(releaseCockpit(assisted)).assist).toBe("yoke");
    for (const axis of ["pitch", "roll"] as const) {
      expect(commandCockpit(assisted, command(hold(axis)), 0)).toBeNull();
    }
    const pilot = commandCockpit(assisted, { kind: "handoff", yoke: "pilot" }, 0)!;
    expect(cockpitSeat(send(pilot, hold("roll", -1))).controls.roll).toBe(-1);
  });

  it("only latches the parking brake at rest", () => {
    const release = command({ kind: "set", control: "parkingBrake", value: false });
    const set = command({ kind: "set", control: "parkingBrake", value: true });
    const rolling = commandCockpit(ready(), release, 0)!;
    expect(cockpitSeat(rolling).controls.parkingBrake).toBe(false);
    for (const speed of [0.00001, -1, NaN]) expect(commandCockpit(rolling, set, speed)).toBeNull();
    expect(cockpitSeat(commandCockpit(rolling, set, 0)!).controls.parkingBrake).toBe(true);
  });

  it("rejects malformed frames without accepting a valid prefix", () => {
    const s = send(ready(), hold("brake"));
    for (const actions of [
      [], [hold("roll"), hold("roll")], [hold("pitch"), hold("roll", 1.01)], [up("brake"), up("start")],
      [up("brake"), up("brake")], [up("brake"), { kind: "reset-view" }], [up("brake"), hold("pitch")],
      [up("battery" as Spring)], [{ kind: "set", control: "throttle", value: NaN }],
    ] as ControlAction[][]) {
      expect(commandCockpit(s, command(...actions), 0)).toBeNull();
    }
    expect(cockpitSeat(s).controls.brake).toBe(1);
  });

  it("returns a clean rejection for malformed envelopes with a crank and brake held", () => {
    const s = step(send(crank(), hold("brake")));
    const frame = (actions: unknown, source: unknown = "pointer") => ({ kind: "control", frame: { source, actions } });
    for (const malformed of [
      null, false, {}, [], { kind: "handoff", yoke: "observer" }, { kind: "pause" },
      { kind: "control" }, { kind: "control", frame: null }, { kind: "control", frame: { source: "keyboard" } },
      frame(null), frame("actions"), frame({ length: 1 }), frame(Array(1)), frame([null]),
      frame([up("brake"), undefined]), frame([true]), frame([{}]), frame([{ kind: "override" }]),
      frame([{ kind: "set", control: "mixture", value: 1 }]), frame([up("brake")], "controller"),
    ]) {
      expect(commandCockpit(s, malformed as CockpitCommand, 0)).toBeNull();
      expect(cockpitSeat(s).controls).toMatchObject({ brake: 1, ignition: "start" });
    }
    expect(cockpitSeat(releaseCockpit(s)).controls).toMatchObject({ brake: 0, ignition: "run" });
  });
});

describe("Starter timing", () => {
  it("cannot spend a fraction of a tick on a quick press and release", () => {
    const s = step(send(crank(), up("start")));
    expect(s.systems).toMatchObject({ engineRpm: 0, fuelL: 80, controls: { ignition: "run" } });
  });

  it("breaks a 19-tick crank even if another key-down arrives before the next step", () => {
    let s = step(crank(), 19);
    expect(s.systems.engine).toMatchObject({ kind: "cranking", fueledTicks: 19 });
    s = step(send(send(s, up("start")), hold("start")));
    expect(s.systems.engine).toMatchObject({ kind: "cranking", fueledTicks: 1 });
    expect(step(s, 18).systems.engine.kind).toBe("cranking");
    const start = stepCockpit(step(s, 18));
    expect(start.drive).toBe(0);
    expect(start.state.systems.engine.kind).toBe("running");
    expect(step(send(start.state, up("start"))).systems.engine.kind).toBe("running");
  });

  it("cuts the engine on fuel or mixture changes and never starts it by simply restoring the switch", () => {
    for (const [off, on] of [
      [{ kind: "set", control: "fuelValve", value: false }, { kind: "set", control: "fuelValve", value: true }],
      [{ kind: "set", control: "mixture", value: "cutoff" }, { kind: "set", control: "mixture", value: "run" }],
      [{ kind: "set", control: "ignition", value: "off" }, { kind: "set", control: "ignition", value: "run" }],
    ] as const) {
      const dead = step(send(ready(), off));
      expect(step(send(dead, on), 40).systems.engineRpm).toBe(0);
    }
  });

  it("releases all springs and cancels uncommitted changes on pause before a fresh active span", () => {
    const model: Model<CockpitState, CockpitCommand> = {
      ...parked, world: step(crank(), 18), release: releaseCockpit,
      change: (world, a) => ({ world: a.source === "pilot"
        ? commandCockpit(world, a.command, 0)! : stepCockpit(world).state }),
    };
    let s = resume(createSession("key", model), 0);
    s = submit(s, s.ticket, command(hold("brake"))).session!;
    s = frame(s, 50);
    expect(s.world!.systems.engine).toMatchObject({ fueledTicks: 19 });
    s = submit(s, s.ticket, command({ kind: "set", control: "throttle", value: 1 })).session!;
    const old = s.ticket;
    s = pause(s);
    expect(cockpitSeat(s.world!).controls).toMatchObject({ brake: 0, ignition: "run", throttle: 0 });
    s = resume(s, 9999);
    expect(submit(s, old, command(hold("start"))).error).toBe("stale");
    expect(frame(s, 10099).world!.systems.engineRpm).toBe(0);
  });
});
