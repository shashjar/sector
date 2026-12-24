import { describe, expect, it, vi } from "vitest";
import type { CockpitCommand } from "@/lib/practice/flight/cockpit";
import type { Actuation, ControlAction } from "@/lib/practice/flight/input";
import { observeRamp, startRamp } from "@/lib/practice/flight/rampPhase";
import { frame, resume, stepMs, submit } from "@/lib/practice/flight/session";
import { applyStep } from "./binding";

const key = (action: ControlAction): CockpitCommand => ({
  kind: "control", frame: { source: "keyboard", actions: [action] },
});

function manual() {
  const interval = new AbortController();
  const pause = vi.fn(() => interval.abort());
  const enqueue = vi.fn<(command: CockpitCommand) => boolean>(() => true);
  const hold = vi.fn<(on: CockpitCommand, off: CockpitCommand) => boolean>(() => true);
  const input = { signal: interval.signal, pause, enqueue };
  const station = { input, tick: 30, steps: { ticks: 10, hold } };
  return { station, interval, pause, hold, enqueue };
}

describe("one deliberate action at the controls", () => {
  it.each(["pitch", "roll", "brake", "rudder", "start", "transmit"] as const)(
    "hands the clock both ends of a %s input", control => {
      const { station, hold, enqueue } = manual();
      const action = { kind: "hold" as const, control, value: 1 };
      applyStep(station, action, "keyboard");
      expect(hold.mock.calls).toEqual([[key(action), key({ kind: "release", control })]]);
      expect(enqueue).not.toHaveBeenCalled();
    },
  );

  it("sends exactly one setting and never invents an extra release", () => {
    const { station, hold, enqueue } = manual();
    const actions: Actuation[] = [
      { kind: "trim", step: -1 }, { kind: "set", control: "throttle", value: .27 },
      { kind: "set", control: "parkingBrake", value: false }, { kind: "set", control: "ignition", value: "run" },
    ];
    for (const action of actions) applyStep(station, action, "touch");
    expect(enqueue.mock.calls).toEqual(actions.map(a => [{ kind: "control", frame: { source: "touch", actions: [a] } }]));
    expect(hold).not.toHaveBeenCalled();
  });

  it("suspends on refusal and declines another pulse from an earlier interval or a paused seat", () => {
    const { station, hold, enqueue, pause } = manual();
    const action: Actuation = { kind: "hold", control: "pitch", value: -1 };
    hold.mockReturnValue(false);
    applyStep(station, action, "activation");
    applyStep(station, action, "keyboard");
    applyStep({ ...station, input: null }, action, "touch");
    expect(hold.mock.calls).toEqual([[
      { kind: "control", frame: { actions: [action], source: "activation" } },
      { kind: "control", frame: { actions: [{ kind: "release", control: "pitch" }], source: "activation" } },
    ]]);
    expect(enqueue).not.toHaveBeenCalled();
    expect(pause).toHaveBeenCalledOnce();
  });

  it("keeps malformed movements out of the clock", () => {
    const { station, hold, enqueue, pause } = manual();
    applyStep(station, { kind: "hold", control: "roll", value: 1.1 }, "touch");
    expect(hold).not.toHaveBeenCalled();
    expect(enqueue).not.toHaveBeenCalled();
    expect(pause).toHaveBeenCalledOnce();
  });

  it("reaches the disputed start boundary at one second even during a longer pulse", () => {
    let session = resume(startRamp("cold", { kind: "cold", trial: "normal" }), 0);
    const samples: string[] = [];
    const advance = (cmd: CockpitCommand, ticks = 1) => {
      session = submit(session, session.ticket, cmd).session!;
      for (let i = 0; i < ticks && session.status === "running"; i++) {
        session = frame(session, session.anchor / 1000 + stepMs);
        samples.push(session.world!.starter);
      }
      return true;
    };
    const station = {
      tick: 0, input: { signal: new AbortController().signal, enqueue: advance, pause: vi.fn() },
      steps: { ticks: 60, hold: (on: CockpitCommand, off: CockpitCommand) => {
        advance(on, 60);
        return session.status !== "running" || advance(off);
      } },
    };
    applyStep(station, { kind: "set", control: "battery", value: true }, "touch");
    applyStep(station, { kind: "set", control: "fuelValve", value: true }, "touch");
    applyStep(station, { kind: "set", control: "mixture", value: "run" }, "touch");
    applyStep(station, { kind: "hold", control: "start", value: 1 }, "touch");
    expect(session.tick).toBe(64); // three settings, then 60 + 1 ticks
    expect(samples.slice(3, 22)).toEqual(Array(19).fill("cranking"));
    expect(samples.slice(22)).toEqual(Array(42).fill("withheld"));
    expect(observeRamp(session.world!)).toMatchObject({ starter: "withheld", phase: "cold" });
    expect(session.world!.airplane.systems.engine.kind).toBe("stopped");
  });
});
