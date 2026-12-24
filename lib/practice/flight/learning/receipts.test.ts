import { expect, it } from "vitest";
import { observeHome, startHome, type HomeCommand } from "../homePhase";
import { frame, resume, stepMs, submit } from "../session";
import { record } from ".";
import { scanHome } from "./home";
import { navigation, receipts } from "./replay";

const lesson = { mode: "independent", scan: scanHome } as const;
const ramp = { kind: "ready", trial: "normal" } as const;

it("keeps Ground at T901 and ATIS at T904 under the actual T914 panel, even on immediate Stop", () => {
  let flight = resume(startHome("dual", ramp), 0);
  const trace = record(lesson, flight.run, flight.branch, flight.tick);
  const seat = () => observeHome(flight.world!);
  const sample = (action: string | null = null) => trace.sample(seat(), flight.tick, "steps", false, action);
  // Like the text controls, publish a panel at most one simulated second apart.
  function advance(ticks: number, command?: HomeCommand) {
    if (command) flight = submit(flight, flight.ticket, command).session!;
    for (let i = 1; i <= ticks; i++) {
      flight = frame(flight, flight.anchor / 1000 + stepMs);
      if (i === ticks || i % 20 === 0) sample();
    }
  }
  sample();
  advance(1, { kind: "com", action: { kind: "transfer", com: 2 } });
  advance(1, { kind: "com", action: { kind: "monitor", com: 2, on: true } });
  advance(611);
  advance(1, {
    kind: "call", turn: seat().seat.ground.turn,
    text: "Alder Bend Ground, Skyhawk 734KT at West ramp, request taxi with Alfa.",
  });
  expect(flight.tick).toBe(614);
  advance(300);
  const [ground, atis] = seat().seat.captions.slice(-2);
  expect(ground).toMatchObject({ tick: 901, channelKHz: 121700, text: expect.stringContaining("taxi via Alpha") });
  expect(atis).toMatchObject({ tick: 904, channelKHz: 124600, text: expect.stringContaining("information Alfa") });
  sample("Stopped");
  const { moments } = trace.review();
  expect(moments.filter(m => m.tick >= 901)).toEqual([expect.objectContaining({
    tick: 914, action: "Stopped", panel: scanHome(seat()).panel,
    earlier: [{ tick: 901, channel: "121.700", text: ground.text }],
    heard: { tick: 904, channel: "124.600", text: atis.text },
  })]);
  expect(receipts(moments.at(-1)!).map(r => r.tick)).toEqual([901, 904]);
  const markers = navigation(moments);
  expect(markers.at(-1)).toEqual({
    index: moments.length - 1, received: 901, label: expect.stringContaining("121.700 · Skyhawk 734KT"),
  });
  // One partial ATIS and one complete ATIS. Identical loops stay in the samples.
  expect(markers.filter(m => m.label.startsWith("124.600"))).toHaveLength(2);
  const retry = record(lesson, flight.run, 1, flight.tick);
  retry.sample(seat(), flight.tick, "steps", false, null);
  expect(retry.review().moments[0]).not.toHaveProperty("earlier");
});

it("retains each simultaneous audible fragment once, without filling a gap or duplicating the preceding sample", () => {
  const seat = observeHome(startHome("live", ramp).world!);
  if (seat.stage !== "ramp") throw new Error("Wrong start");
  const trace = record(lesson, "live", 0, 300);
  const prior = { tick: 300, channelKHz: 121700, text: "Previous", notice: null };
  const fragment = { tick: 303, channelKHz: 124600, text: "… calm", notice: "Transmission interrupted" } as const;
  const gap = { tick: 303, channelKHz: 121700, text: "", notice: "Transmission blocked" } as const;
  const sample = { ...seat, seat: { ...seat.seat, captions: [prior, fragment, gap] } };
  trace.sample({ ...seat, seat: { ...seat.seat, captions: [prior] } }, 300, "live", false, null);
  trace.sample(sample, 304, "live", false, null);
  trace.sample(sample, 304, "live", false, null);
  trace.sample(sample, 404, "live", false, null);
  const { moments } = trace.review();
  expect(moments).toHaveLength(3);
  expect(moments[1]).toMatchObject({
    earlier: [{ tick: 303, channel: "124.600", text: "Transmission interrupted · … calm" }],
    heard: { tick: 303, channel: "121.700", text: "Transmission blocked" },
  });
  expect(moments[2]).not.toHaveProperty("earlier");
  expect(navigation(moments)[1]).toEqual({ index: 1, received: 303, label: "121.700 · Transmission blocked" });
});
