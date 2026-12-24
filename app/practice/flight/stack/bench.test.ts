import { describe, expect, it } from "vitest";
import { routeCom } from "@/lib/practice/flight/com";
import type { InstrumentCommand } from "@/lib/practice/flight/indications";
import { checkpoint, createSession, fork, frame, pause, resume, submit } from "@/lib/practice/flight/session";
import { model, observe } from "./bench";

const start = () => resume(createSession("test", model()), 0);
const tune = { kind: "turn", id: "com2-inner", direction: 1 } as const;
const transfer = { kind: "press", id: "com2-transfer" } as const;
const monitor = { kind: "press", id: "monitor2" } as const;
const queue = (s: ReturnType<typeof start>, action: InstrumentCommand) =>
  submit(s, s.ticket, { kind: "instrument", action }).session!;

describe("parked radio lesson", () => {
  it("keeps ordering and distinct visible outcomes within the same tick", () => {
    const initial = start();
    const scheduled = queue(queue(queue(initial, tune), transfer), monitor);
    expect(scheduled.history).toEqual([]);
    expect(frame(scheduled, 49)).toBe(scheduled);
    const result = frame(scheduled, 50);
    expect(result.history.map(e => [e.tick, e.ordinal, e.entity, e.data?.transmit, e.data?.receive])).toEqual([
      [1, 1, "COM 2 kHz +", "1 · 122.450", "1 · 122.450"],
      [1, 2, "Transfer COM 2", "1 · 122.450", "1 · 122.450"],
      [1, 3, "Monitor COM 2", "1 · 122.450", "1 · 122.450 / 2 · 124.600"],
    ]);
    const seat = observe(result.world!);
    expect(seat.seat?.indications.com).toBe(seat.reading.readings.com);
    expect(seat.reading.positions["com2-inner"]).toBe(15);
    expect(routeCom(seat.reading.readings.com).receive.map(r => r.channelKHz)).toEqual([122450, 124600]);
    const reverse = frame(queue(queue(initial, transfer), tune), 50);
    expect(observe(reverse.world!).reading.readings.com.radio[2]).toEqual({ active: 124575, standby: "119.875" });
  });

  it("cancels late gestures, restores the committed selector and preserves the journal prefix", () => {
    const tuned = frame(queue(start(), tune), 50);
    const point = checkpoint(tuned)!;
    const pending = queue(tuned, transfer);
    const interrupted = pause(pending);
    const again = resume(interrupted, 1000);
    expect(submit(again, pending.ticket, { kind: "instrument", action: transfer })).toEqual({ error: "stale" });
    const alternate = frame(queue(again, monitor), 1050);
    expect(routeCom(alternate.world!.instruments.stack.com).receive[1].channelKHz).toBe(119850);
    const retry = fork(pause(alternate), point)!;
    expect(retry.history).toEqual(tuned.history);
    expect(observe(retry.world!).reading.positions["com2-inner"]).toBe(15);
    const committed = frame(queue(resume(retry, 2000), transfer), 2050);
    expect(committed.history.at(-1)).toMatchObject({ branch: 1, tick: 2, entity: "Transfer COM 2" });
    expect(committed.world!.instruments.stack.com.radio[2].active).toBe(124600);
  });

  it("suspends unsupported hardware without inventing a change in the lesson", () => {
    for (const action of [null, { kind: "press", id: "com1-outer" }, { kind: "press", id: "toString" },
      { kind: "turn", id: "mic", direction: 10 }, { kind: "com", action: { kind: "power", powered: false } }]) {
      const initial = start();
      const result = frame(queue(initial, action as InstrumentCommand), 50);
      expect(result.status).toBe("paused");
      expect(result.world!.instruments.stack).toBe(initial.world!.instruments.stack);
      expect(result.history.map(e => e.kind)).toEqual(["suspended"]);
    }
  });

  it("withholds an incompatible fixed-pressure panel and preserves independent observations", () => {
    const initial = start();
    const { cockpit, instruments } = initial.world!;
    const altitude = { ...instruments.gauges.altitudeFtMsl, value: null };
    const gauges = { ...instruments.gauges, altitudeFtMsl: altitude };
    const world = { cockpit, instruments: { ...instruments, gauges } };
    const result = frame(queue({ ...initial, world }, transfer), 50);
    expect(result.status).toBe("paused");
    expect(result.world!.instruments.stack).toBe(instruments.stack);
    const view = observe(result.world!);
    expect(view.seat).toBeNull();
    expect(view.reading.readings.rpm).toBeGreaterThan(0);
    expect(view.reading.readings.com.powered).toBe(true);
  });
});
