import { expect, it, vi } from "vitest";
import { scheduleAirtime, startAirtime, stepAirtime, type Transmission } from "../airtime";
import { changeCom, startCom } from "../com";
import { controllerInterval, taxiOrder, type ControllerOrder } from "../controllerSpeech";
import { groundWords } from "../ground";
import { voiceFrame } from "./observation";

const ground = startCom();
const cases = [
  ["D", "route", "taxi to West ramp via Delta, Foxtrot."],
  ["E", "route", "taxi to West ramp via Echo, Foxtrot."],
  ["D", "hold", "hold position, traffic ahead."],
  ["E", "verify", "verify taxi route and destination."],
  ["E", "position", "verify position."],
  ["D", "request", "say position and request."],
  ["F", "remaining", "taxi to West ramp via Foxtrot."],
  ["F", "confirm", "verify remaining route and destination."],
] as const;

it.each(cases)("allows only the current, exact %s · %s receipt", (stop, script, words) => {
  const text = "Skyhawk 734KT, " + words;
  const tx = { id: 61, tick: 1, source: "ground", channelKHz: 121700, text, script } as const;
  const origin = startAirtime();
  function play(order: ControllerOrder, tag = String(script)) {
    const speak = vi.fn(() => () => {});
    const update = controllerInterval(origin, new AbortController().signal, speak);
    const transmission = { ...tx, script: tag };
    const frame = stepAirtime(scheduleAirtime(origin, transmission, ground, { duration: 1 }), 1, ground);
    update(frame, ground, order);
    update(frame, ground, order);
    return speak.mock.calls.length;
  }
  expect(play(taxiOrder(tx.id, text, stop))).toBe(1);
  expect(play(taxiOrder(tx.id - 1, text, stop))).toBe(0);
  expect(play(taxiOrder(tx.id, text, stop), "unrelated")).toBe(0);
  expect(play(taxiOrder(tx.id, text, stop === "F" ? "E" : "F"))).toBe(0);
  expect(play(taxiOrder(tx.id, text + " Continue.", stop))).toBe(0);
  expect(play(taxiOrder(tx.id, text.replace("734", "743"), stop))).toBe(0);
  if (script === "route") expect(play(taxiOrder(tx.id, text, stop === "D" ? "E" : "D"))).toBe(0);
});

it("fails closed for clipped, blocked, missed, pilot and simultaneous controller deliveries", () => {
  const tx: Transmission = { id: 1, tick: 1, source: "ground", channelKHz: 121700, text: "Skyhawk 734KT, verify position." };
  const tower = changeCom(ground, { kind: "monitor", com: 2, on: true });
  const air = scheduleAirtime(startAirtime(), tx, tower, { duration: 2 });
  const first = stepAirtime(air, 1, tower).air;
  expect(first.controller).toBeUndefined();
  const clipped = stepAirtime(first, 2, tower, () => false);
  expect(clipped.deliveries[0].receipt.status).toBe("partial");
  expect(clipped.air.controller).toBeUndefined();
  const missed = stepAirtime(scheduleAirtime(startAirtime(), tx, tower, { duration: 1 }), 1, tower, () => false);
  expect(missed.air.controller).toBeUndefined();
  const blocked = scheduleAirtime(air, { ...tx, source: "other" }, tower, { duration: 2 });
  const end = stepAirtime(stepAirtime(blocked, 1, tower).air, 2, tower);
  expect(end.captions[0].notice).toMatch(/blocked/);
  expect(end.air.controller).toBeUndefined();
  const pilot = scheduleAirtime(startAirtime(), { ...tx, source: "pilot" }, tower, { duration: 1 });
  expect(stepAirtime(pilot, 1, tower).air.controller).toBeUndefined();
  const parallel = scheduleAirtime(air, { ...tx, channelKHz: 119850, source: "tower" }, tower, { duration: 2 });
  const both = stepAirtime(stepAirtime(parallel, 1, tower).air, 2, tower);
  expect(both.captions).toHaveLength(2);
  expect(both.air.controller).toBeUndefined();
  const received = stepAirtime(first, 2, tower).air;
  expect(received.controller?.request.caption).toBe(received.history[0]);
  expect(stepAirtime(received, 3, tower).air.controller).toBeUndefined();
});

it("withdraws an active landing prompt on a go-around before new words can arrive", () => {
  const com = changeCom(ground, { kind: "mic", com: 2 });
  const initial = startAirtime();
  const tx = { id: 41, tick: 1, source: "tower", channelKHz: 119850,
    text: "Skyhawk 734KT, Runway 27, cleared to land.", issued: 7 } as const;
  const receipt = stepAirtime(scheduleAirtime(initial, tx, com, { duration: 1 }), 1, com).air;
  const stop = vi.fn();
  const play = vi.fn(() => stop);
  const update = controllerInterval(initial, new AbortController().signal, play);
  const sample = { com, heard: receipt.controller!, tick: 1, station: "inbound", busy: [119850],
    order: { script: "land", id: 7 } as const };
  update(voiceFrame(sample, initial.origin), com, sample.order);
  expect(play).toHaveBeenCalledTimes(1);
  update(voiceFrame({ ...sample, tick: 2, heard: null, busy: [] }, initial.origin), com, { script: "goAround", id: 8 });
  expect(stop).toHaveBeenCalledTimes(1);
  update(voiceFrame(sample, initial.origin), com, sample.order);
  expect(play).toHaveBeenCalledTimes(1);
});

it.each([
  [119850, true], [124600, false],
] as const)("compares an approved Ground line against a monitored %i kHz carrier", (frequency, interrupts) => {
  const com = changeCom(frequency === 119850 ? ground : changeCom(ground, { kind: "transfer", com: 2 }),
    { kind: "monitor", com: 2, on: true });
  const initial = startAirtime();
  const groundCall = { id: 1, tick: 1, source: "ground", channelKHz: 121700, revision: "G1", text: groundWords.G1 } as const;
  const queued = scheduleAirtime(initial, groundCall, com, { duration: 1 });
  const other: Transmission = { id: 1, tick: 2, source: "other", channelKHz: frequency, text: "Another aircraft." };
  const first = stepAirtime(queued, 1, com);
  const second = stepAirtime(scheduleAirtime(first.air, other, com, { duration: 3 }), 2, com);
  const stop = vi.fn();
  const play = vi.fn(() => stop);
  const owner = new AbortController();
  const update = controllerInterval(initial, owner.signal, play);
  update(first, com, "G1");
  expect(play).toHaveBeenCalledTimes(1);
  expect(second.busy).toEqual([frequency]);
  update(second, com, "G1");
  expect(stop).toHaveBeenCalledTimes(interrupts ? 1 : 0);
  owner.abort();
});
