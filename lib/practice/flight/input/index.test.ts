import { describe, expect, it } from "vitest";
import { engage, move, release, type Actuation, type Captures, type Origin, type Spring } from ".";

const key = (id: string): Origin => ({ id, source: "keyboard" });
const touch = (id: number): Origin => ({ id, source: "touch" });
const hold = (control: Spring, value = 1): Actuation => ({ kind: "hold", control, value });
const brake = hold("brake");
const battery = { kind: "set", control: "battery", value: true } as const;

describe("ownership and ordered release", () => {
  it("keeps independent steering and brake holds when the pilot stops looking left", () => {
    const b = key("KeyB"), r = key("ArrowRight"), look = touch(1);
    const braking = engage([], b, [brake])!;
    const turning = engage(braking.captures, r, [hold("rudder", 0.8)])!;
    const all = engage(turning.captures, look, [hold("look", -1)])!;
    expect(all.captures).toHaveLength(3);
    const ahead = release(all.captures, look)!;
    expect(ahead.captures).toEqual(turning.captures);
    expect(ahead.frame).toEqual({ source: "touch", actions: [{ kind: "release", control: "look" }] });
    expect(release(ahead.captures, r)!.captures).toEqual(braking.captures);
    expect(release(ahead.captures, look)).toBeNull();
  });

  it("rejects an entire yoke gesture when an axis is taken, preserving all existing owners", () => {
    const owner = touch(1);
    const roll = engage([], owner, [hold("roll")])!;
    const pair = [hold("pitch"), hold("roll")];
    expect(engage(roll.captures, touch(2), pair)).toBeNull();
    expect(engage(roll.captures, key("ArrowDown"), [hold("pitch")])).not.toBeNull();
    expect(engage(roll.captures, touch(1), [brake])).toBeNull();
    expect(move(roll.captures, owner, [hold("pitch")])).toBeNull();
    const yoke = engage([], owner, pair)!;
    expect(move(yoke.captures, owner, [hold("pitch"), hold("roll", 2)])).toBeNull();
    expect(move(yoke.captures, owner, [hold("roll")])).toBeNull();
    const change = [hold("pitch", 0.4), hold("roll", -0.25)];
    expect(move(yoke.captures, owner, change)?.frame?.actions).toEqual(change);
    expect(release(yoke.captures, owner)?.frame?.actions).toEqual([
      { kind: "release", control: "pitch" }, { kind: "release", control: "roll" },
    ]);
  });

  it("retains a starter release and a fresh press even when both precede one physical step", () => {
    const press = key("Space"), again = key("Space");
    const held = engage([], press, [hold("start")])!;
    expect(engage(held.captures, again, [hold("start")])).toBeNull();
    expect(engage(held.captures, touch(4), [{ kind: "set", control: "ignition", value: "off" }])).toBeNull();
    const up = release(held.captures, press)!;
    const resumed = engage(up.captures, again, [hold("start")])!;
    expect([held, up, resumed].flatMap(r => r.frame!.actions)).toEqual([
      hold("start"), { kind: "release", control: "start" }, hold("start"),
    ]);
    expect(release(resumed.captures, press)).toBeNull();
  });

  it("centers the view alone, then neutralizes remaining springs without changing the battery", () => {
    const braking = engage([], touch(1), [brake])!;
    const looking = engage(braking.captures, touch(2), [hold("look")])!;
    const reset = engage(looking.captures, key("KeyV"), [{ kind: "reset-view" }])!;
    expect(reset.frame?.actions).toEqual([{ kind: "release", control: "look" }, { kind: "reset-view" }]);
    const latched = engage(reset.captures, key("Enter"), [battery])!;
    const neutral = engage(latched.captures, touch(3), [{ kind: "neutral" }])!;
    expect(neutral.captures).toEqual([]);
    expect(neutral.frame?.actions).toEqual([{ kind: "release", control: "brake" }, { kind: "neutral" }]);
  });
});

describe("physical travel and discrete controls", () => {
  it("retains the key owner across RUN and spring START and releases only at the spring", () => {
    const origin = touch(4);
    const run = { kind: "set", control: "ignition", value: "run" } as const;
    const keyIn = engage([], origin, [run])!;
    const held = move(keyIn.captures, origin, [hold("start")])!;
    expect(engage(held.captures, key("Space"), [run])).toBeNull();
    expect(move(held.captures, touch(4), [run])).toBeNull();
    expect(move(held.captures, origin, [hold("transmit")])).toBeNull();
    expect(move(held.captures, origin, [battery])).toBeNull();
    expect(release(held.captures, origin, false)?.frame?.actions).toEqual([{ kind: "release", control: "start" }]);
    expect(engage(held.captures, touch(5), [{ kind: "neutral" }])?.frame?.actions).toEqual([
      { kind: "release", control: "start" }, { kind: "neutral" },
    ]);
    const latched = move(held.captures, origin, [run])!;
    expect(engage(latched.captures, key("Space"), [hold("start")])).toBeNull();
    expect(release(latched.captures, origin)?.frame).toBeNull();
    expect(release(keyIn.captures, origin)?.frame).toBeNull();
  });

  it("latches only on a completed tap and permits a fresh owner after cancellation", () => {
    const a = touch(1);
    const waiting = engage([], a, [battery], true)!;
    expect(waiting.frame).toBeNull();
    expect(engage(waiting.captures, key("Enter"), [battery])).toBeNull();
    expect(move(waiting.captures, a, [battery])).toBeNull();
    const canceled = release(waiting.captures, a, false)!;
    expect(canceled).toEqual({ captures: [], frame: null });
    const b = touch(1);
    const next = engage(canceled.captures, b, [battery], true)!;
    expect(release(next.captures, a)).toBeNull();
    expect(release(next.captures, b)?.frame?.actions).toEqual([battery]);
  });

  it("maps pointer, key, touch and semantic activation to the same latches and steps", () => {
    const actions: Actuation[] = [
      battery, { kind: "set", control: "mixture", value: "run" },
      { kind: "set", control: "fuelValve", value: true }, { kind: "set", control: "flapsDeg", value: 20 },
      { kind: "set", control: "throttle", value: 0.63 }, { kind: "set", control: "trim", value: -0.9 },
      { kind: "trim", step: -1 }, { kind: "trim", step: 1 },
    ];
    for (const source of ["pointer", "keyboard", "touch", "activation"] as const) {
      for (const action of actions) {
        const origin = { id: 1, source };
        const pressed = engage([], origin, [action])!;
        expect(pressed.frame).toEqual({ source, actions: [action] });
        expect(engage(pressed.captures, origin, [action])).toBeNull();
        expect(release(pressed.captures, origin)).toEqual({ captures: [], frame: null });
      }
    }
  });

  it("rejects invalid or conflicting input without capturing the source", () => {
    const invalid: unknown[] = [
      [], [hold("pitch", NaN)], [hold("roll", 1.2)], [hold("rudder", -1.2)], [hold("brake", -0.4)],
      [hold("start", 0)], [hold("transmit", 0.5)], [hold("pitch"), hold("pitch")],
      [{ kind: "hold", control: "ignition", value: 1 }], [{ kind: "set", control: "pitch", value: true }],
      [{ kind: "set", control: "throttle", value: 90 }], [{ kind: "set", control: "flapsDeg", value: 5 }],
      [{ kind: "trim", step: 2 }], [battery, brake], [{ kind: "release", control: "start" }], [null],
    ];
    const before: Captures = [];
    for (const list of invalid) expect(engage(before, touch(1), list as Actuation[])).toBeNull();
    expect(before).toEqual([]);
    expect(engage([], touch(1), [brake], true)).toBeNull();
  });
});
