import { describe, expect, it } from "vitest";
import { routeCom } from "@/lib/practice/flight/com";
import type { Actuation } from "@/lib/practice/flight/input";
import { checkpoint, fork, frame, pause, resume, step, submit } from "@/lib/practice/flight/session";
import { observeSeated, startSeated, type SeatCommand } from "./model";

type Flight = ReturnType<typeof startSeated>;
const initial = startSeated("ramp");
const read = (s: Flight) => observeSeated(s.world!);
const call = (s: Flight, text: string) => ({ kind: "call", text, turn: read(s).ground.turn } as const);
const control = (...actions: Actuation[]): SeatCommand => ({ kind: "control", frame: { source: "touch", actions } });
const switchRadio = (value: boolean) => control({ kind: "set", control: "avionics", value });
const request = "Alder Bend Ground, Skyhawk 734KT at West ramp, request taxi with Alfa.";

function run(s: Flight, ticks: number, ...commands: SeatCommand[]) {
  let a = resume(s, 0);
  for (const command of commands) a = submit(a, a.ticket, command).session!;
  for (let tick = 1; tick <= ticks; ++tick) a = frame(a, tick * 50);
  return pause(a);
}

function finishCall(s: Flight, text: string) {
  let next = run(s, 1, call(s, text));
  const ceiling = s.tick + 1000;
  while (next.world!.station.ground.pending.pilot || next.world!.station.ground.pending.ground) {
    const previous = next;
    next = step(previous);
    if (next.tick > ceiling || next.tick === previous.tick) throw new Error("No response");
  }
  return next;
}

const weather = run(initial, 184,
  { kind: "instrument", action: { kind: "press", id: "com2-transfer" } },
  { kind: "com", action: { kind: "monitor", com: 2, on: true } },
);
const received = finishCall(weather, request);
const complete = finishCall(received, "Runway 27 via Alpha, cross 18 at Alpha, Bravo, hold short 27, Skyhawk 734KT.");

describe("one left seat, no taxi", () => {
  it("reads the same radio and run clock through the panel, caption and reply", () => {
    const view = read(weather);
    expect(view.picture?.indications.com).toBe(view.com);
    expect(view.reading.readings.com).toBe(view.com);
    expect(view.picture?.tick).toBe(weather.tick);
    expect(view.picture?.pose).toMatchObject({ positionM: [-600, -260, 0], headingTrueDeg: 90 });
    expect(view.captions[0]).toMatchObject({ tick: 184, channelKHz: 124600, notice: null });
    expect(routeCom(view.com).transmit).toEqual({ channelKHz: 121700, com: 1 });
    expect(view).not.toHaveProperty("station");
    expect(view.ground).not.toHaveProperty("ledger");
    expect(view.reading).not.toHaveProperty("gauges");
    expect(read(received).captions.at(-1)?.text).toContain("Cross Runway 18 at Alpha");
    expect(complete.pending.map(e => e.phase)).toContain("withdraw");
  });

  it("loses a transmission at the actual bus cut, retains the standby and waits for power", () => {
    const during = run(weather, 10, call(weather, request));
    expect(read(during).ground.busy).toBe(true);
    expect(read(during).interrupted).toBe(false);
    const dark = run(during, 1, switchRadio(false));
    const seat = read(dark);
    expect(seat.interrupted).toBe(true);
    expect(seat.picture?.controls.avionics).toBe(false);
    expect(seat.picture?.indications.com.powered).toBe(false);
    expect(seat.reading.main).toBe("ready");
    expect(routeCom(seat.com)).toEqual({ transmit: null, receive: [] });
    const starting = run(dark, 19, switchRadio(true));
    expect(read(starting).reading.avionics).toBe("starting");
    expect(read(starting).settings.controls.avionics).toBe(true);
    const lit = step(starting);
    expect(read(lit).interrupted).toBe(true);
    expect(read(lit).reading.avionics).toBe("ready");
    expect(read(lit).com.radio[1]).toEqual(read(weather).com.radio[1]);
    const end = run(lit, 220);
    expect(read(end).interrupted).toBe(false);
    expect(end.world!.station.ground.ledger).toEqual([]);
    expect(read(end).captions.some(c => c.channelKHz === 121700)).toBe(false);
    expect(read(finishCall(end, request)).captions.at(-1)?.text).toContain("Cross Runway 18");
  });

  it("never labels a powerless call as sent or turns restoration into a delivery", () => {
    const dark = run(weather, 1, switchRadio(false));
    const attempted = run(dark, 1, call(dark, request));
    expect(read(attempted).ground.notice).toMatch(/not sent/i);
    expect(read(attempted).ground.journal).toBe(read(dark).ground.journal);
    expect(read(attempted).ground.turn).toBe(read(dark).ground.turn);
    expect(read(run(attempted, 400, switchRadio(true))).captions.some(c => c.channelKHz === 121700)).toBe(false);
  });

  it("withdraws even in silence, keeps the missing instruction private and permits clarification", () => {
    const before = run(complete, 99);
    const missed = run(before, 124, switchRadio(false));
    expect(missed.world!.station.ground.ledger.map(row => row.retiredBy)).toEqual(["G2", null]);
    expect(JSON.stringify(read(missed))).not.toMatch(/amended taxi|hold short of (runway )?18/i);
    const back = run(missed, 20, switchRadio(true));
    const repeated = finishCall(back, "Ground, N734KT, say again.");
    expect(read(repeated).captions.at(-1)?.text).toMatch(/hold short of Runway 18/i);
    const wrong = finishCall(repeated, "Cross 18 at Alpha, Skyhawk 734KT.");
    expect(read(wrong).canBrief).toBe(false);
    const repaired = finishCall(wrong, "Alpha, hold short of 18, N734KT.");
    expect(read(repaired).canBrief).toBe(true);
    expect(read(repaired).picture?.pose).toEqual(read(initial).picture?.pose);
  });

  it("clears springs on interruption, preserves latches and retries without callbacks or drafts", () => {
    const active = resume(weather, 0);
    const held = frame(submit(active, active.ticket, control({ kind: "hold", control: "brake", value: 1 })).session!, 50);
    expect(read(held).settings.controls.brake).toBe(1);
    const pending = submit(held, held.ticket, switchRadio(false)).session!;
    const typed = pause(pending, "typing");
    expect(read(typed).settings.controls.brake).toBe(0);
    expect(read(typed).com.powered).toBe(true);
    expect(frame(typed, 2000)).toBe(typed);
    const retry = fork(typed, checkpoint(initial)!)!;
    expect(retry).toMatchObject({ tick: 0, status: "paused", commands: [], pending: [] });
    expect(read(retry).captions).toEqual([]);
    expect(read(retry).com.radio[2].active).not.toBe(124600);
    expect(read(run(retry, 1, call(weather, request))).ground.journal).toEqual([]);
  });
});
