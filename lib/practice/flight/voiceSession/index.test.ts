import { afterEach, expect, it, vi } from "vitest";
import { startHome, type HomeCommand } from "../homePhase";
import { initial, privateTalk, type Display } from "../ptt";
import { frame, resume, submit } from "../session";
import { connectAdapters } from "../session/adapters";
import { initialVoice, voiceSession } from ".";
import { syntheticRig } from "./synthetic";

const ask = "Alder Bend Ground, Skyhawk 734KT at West ramp, request taxi with Alfa.";
const transfer: HomeCommand = { kind: "com", action: { kind: "transfer", com: 1 } };
const towerMic: HomeCommand[] = [
  { kind: "com", action: { kind: "transfer", com: 2 } },
  { kind: "com", action: { kind: "mic", com: 2 } },
];
const taxi = "Skyhawk seven tree four Kilo Tango, Runway two seven, taxi via Alpha, Bravo. Cross Runway one eight at Alpha. Hold short of Runway two seven.";

// Use the real starter lesson model, receiver, commands and 50 ms steps.
// The observer cannot reach submit, inspect pilot drafts or write the world.
class Crew {
  flight = resume(startHome("radio", { kind: "ready", trial: "normal" }), 0);
  hidden = false;
  mock = syntheticRig(() => this.hidden);
  voice = voiceSession(this.mock.rig);
  state = initialVoice;
  report = (state: typeof initialVoice) => { this.state = state; };
  leave = this.voice.mount(this.report);
  owner = new AbortController();
  read = connectAdapters({ voice: this.voice.adapter }, { run: this.flight.run, branch: 0, signal: this.owner.signal })!;
  get station() { return this.flight.world!.previous.previous.ramp.station; }
  get seen() { return this.mock.probe.read(); }
  get pilot() { return this.station.ground.journal.filter(row => row.source === "pilot"); }
  feed() { this.read([{ world: this.flight.world!, tick: this.flight.tick }]); }
  step(count = 1, ...inputs: HomeCommand[]) {
    for (const input of inputs) this.flight = submit(this.flight, this.flight.ticket, input).session!;
    for (let i = 0; i < count; ++i) {
      this.flight = frame(this.flight, (this.flight.tick + 1) * 50);
      this.feed();
    }
  }
  constructor(monitorGround = false) {
    this.step(184,
      { kind: "com", action: { kind: "monitor", com: 1, on: monitorGround } },
      { kind: "com", action: { kind: "transfer", com: 2 } },
      { kind: "com", action: { kind: "monitor", com: 2, on: true } });
  }
  say(text = ask) {
    this.step(1, { kind: "call", text, turn: this.station.ground.turn });
    for (let i = 0; i < 600; i++) {
      if (!this.station.ground.pending.pilot && !this.station.ground.pending.ground) return;
      this.step();
    }
    throw new Error("Call did not settle");
  }
  pad() {
    const { signal } = this.state;
    let view: Display = initial;
    const pad = privateTalk(signal, this.mock.rig.privateReply, next => { view = next; }, mode => this.voice.claim(signal, mode));
    pad.arm(true);
    return { ...pad, get view() { return view; } };
  }
}

afterEach(() => vi.useRealTimers());

it("mounts the current receiver without replaying a receipt on that exact tick", () => {
  const c = new Crew(true);
  c.say();
  expect(c.station.air.controller).toBeDefined();
  const previous = c.state.signal!;
  c.owner.abort();
  const owner = new AbortController();
  c.read = connectAdapters({ voice: c.voice.adapter }, { signal: owner.signal, run: c.flight.run, branch: 0 },
    { world: c.flight.world!, tick: c.flight.tick })!;
  expect(c.state.signal?.aborted).toBe(false);
  expect(previous.aborted).toBe(true);
  c.voice.listen();
  c.feed();
  c.leave();
  const unmount = c.voice.mount(c.report);
  expect(c.state.signal?.aborted).toBe(false);
  expect(c.state.listening).toBe(false);
  c.voice.listen();
  c.feed();
  expect(c.seen).toMatchObject({ spoken: [], captures: 0 });
  c.say("Ground, N734KT, say again.");
  expect(c.seen.spoken).toEqual([taxi]);
  unmount();
  owner.abort();
});

it("does not manufacture receiver power for a cold opening", () => {
  const start = startHome("cold", { kind: "cold", trial: "normal" });
  const { rig, probe } = syntheticRig();
  const voice = voiceSession(rig);
  const owner = new AbortController();
  connectAdapters({ voice: voice.adapter }, { signal: owner.signal, run: start.run, branch: 0 },
    { world: start.world!, tick: start.tick });
  const report = vi.fn();
  const leave = voice.mount(report);
  expect(report).toHaveBeenCalledExactlyOnceWith({ signal: null, listening: false, status: "Radio off." });
  voice.listen();
  expect(probe.read()).toMatchObject({ spoken: [], captures: 0 });
  leave();
  owner.abort();
});

it("respects a busy, muted or suspended receiver on remount between steps", () => {
  const c = new Crew(true);
  c.leave();
  c.step(110, { kind: "call", text: ask, turn: c.station.ground.turn });
  expect(c.station.busy).toContain(121700);
  const unmount = c.voice.mount(c.report);
  expect(c.state.signal?.aborted).toBe(false);
  expect(c.pad().start("switch")).toBe(false);
  unmount();
  c.step(1, { kind: "com", action: { kind: "volume", volume: 0 } });
  const leave = c.voice.mount(c.report);
  expect(c.state.signal).toBeNull();
  expect(c.state.status).toMatch(/volume/);
  leave();
  c.owner.abort();
  c.voice.mount(c.report);
  expect(c.state).toEqual(initialVoice);
});

it("protects Ground on MON 1 for every occupied tick with MIC 2 on Tower", () => {
  const c = new Crew(true);
  c.step(108, { kind: "call", text: ask, turn: c.station.ground.turn });
  expect(c.station.ground.pending.ground?.revision).toBe("G1");
  c.step(1, ...towerMic);
  c.voice.listen();
  const pad = c.pad();
  expect(c.flight.tick).toBe(293);
  expect(c.station.busy).toEqual([121700]);
  expect(pad.start("switch")).toBe(false);
  expect(pad.view.note).toMatch(/Radio busy/);
  c.step(178);
  expect(c.voice.claim(c.state.signal, "playback")).toBe(false);
  c.step();
  expect(c.flight.tick).toBe(472);
  expect(c.seen).toMatchObject({ captures: 0, clips: 0, spoken: [taxi] });
  expect(c.pad().start("switch")).toBe(false);
  c.step();
  expect(c.pad().start("switch")).toBe(true);
  c.owner.abort();
});

it("discards an active private replay on a monitored carrier without waiting for a controller receipt", async () => {
  const c = new Crew(true);
  c.say();
  c.say("Runway 27 via Alpha, cross 18 at Alpha, Bravo, hold short of runway 27, N734KT.");
  c.step(1, ...towerMic);
  const pad = c.pad();
  pad.start("switch");
  await Promise.resolve();
  pad.stop();
  await Promise.resolve();
  pad.replay();
  c.step(18);
  expect(c.seen).toMatchObject({ clips: 1, players: 1 });
  c.step(); // First interval of the unrelated 743KT transmission.
  expect(c.station.busy).toEqual([121700]);
  expect(c.station.air.controller).toBeUndefined();
  expect(c.seen).toMatchObject({ clips: 0, players: 0 });
  c.owner.abort();
});

it("leaves a monitored ATIS loop available alongside private practice", () => {
  const c = new Crew();
  c.step(57);
  expect(c.station.busy).toEqual([124600]);
  const pad = c.pad();
  expect(pad.start("switch")).toBe(true);
  c.step(20);
  expect(c.seen.clips).toBe(1);
  c.owner.abort();
});

it("keeps the complete typed turn identical, with no ambient activation or retroactive playback", () => {
  const typed = new Crew(), listening = new Crew();
  listening.voice.listen();
  typed.say();
  listening.say();
  listening.feed();
  typed.voice.listen();
  typed.feed();
  typed.step();
  listening.step();
  expect(listening.seen.spoken).toEqual([taxi]);
  expect(typed.seen).toMatchObject({ spoken: [], captures: 0 });
  expect(listening.station).toEqual(typed.station);
  expect(listening.flight.history).toEqual(typed.flight.history);
  expect(listening.pilot).toHaveLength(1);
  expect(listening.station.ground.ledger[0]).toMatchObject({ delivery: "received", acknowledged: false });
  listening.say("Ground, N734KT, say again.");
  expect(listening.seen.spoken).toEqual([taxi, taxi]);
  expect(listening.station.ground.ledger).toHaveLength(1);
});

it("cancels exactly once on retune and ignores late callbacks and reused captions", () => {
  const c = new Crew();
  c.mock.probe.set({ playback: "hold" });
  c.voice.listen();
  c.say();
  const previous = c.state.signal!;
  expect(c.seen.speaking).toBe(true);
  expect(c.pad().start("switch")).toBe(false);
  c.step(1, transfer);
  expect(c.seen).toMatchObject({ cancels: 1, speaking: false });
  expect(previous.aborted).toBe(true);
  expect(c.state).toMatchObject({ listening: false, status: expect.stringContaining("Radio changed") });
  c.mock.probe.late();
  c.voice.listen();
  c.step(1, transfer);
  c.voice.listen();
  c.step();
  expect(c.seen.spoken).toEqual([taxi]);
  c.owner.abort();
  expect(c.state).toEqual(initialVoice);
  c.mock.probe.late();
  c.feed();
  expect(c.seen.cancels).toBe(1);
});

it("falls back on a stalled submission and accepts the next fresh call", () => {
  vi.useFakeTimers();
  const c = new Crew();
  c.mock.probe.set({ playback: "stall" });
  c.voice.listen();
  c.say();
  expect(c.seen.pending).toBe(true);
  vi.advanceTimersByTime(2001);
  expect(c.state.status).toMatch(/too slow/);
  expect(c.seen).toMatchObject({ pending: false, cancels: 1 });
  c.mock.probe.late();
  c.mock.probe.set({ playback: "complete" });
  c.voice.listen();
  c.say("Ground, N734KT, say again.");
  expect(c.seen.spoken).toEqual([taxi, taxi]);
  expect(c.state.listening).toBe(true);
  c.owner.abort();
});

it("does not compare private words, change a pilot turn or consume an unanswered clearance", async () => {
  const c = new Crew();
  c.say();
  c.step(3);
  const turn = c.station.ground.turn;
  const events = c.flight.history;
  const pad = c.pad();
  expect(c.seen.captures).toBe(0);
  expect(pad.start("switch")).toBe(true);
  await Promise.resolve();
  pad.stop();
  await Promise.resolve();
  pad.replay();
  expect(c.seen).toMatchObject({ replays: 1, clips: 1, players: 1 });
  expect(c.voice.claim(c.state.signal, "talk")).toBe(false);
  expect(c.station.ground.turn).toBe(turn);
  expect(c.flight.history).toBe(events);
  expect(c.pilot).toHaveLength(1);
  expect(c.station.ground.ledger[0].acknowledged).toBe(false);
  c.leave();
  c.step();
  expect(c.seen).toMatchObject({ clips: 0, players: 0 });
  expect(pad.view.phase).toBe("offline");
  c.voice.mount(c.report);
  c.step();
  pad.replay();
  expect(c.seen.replays).toBe(1);
});

it("recovers after denial, stops a pending grant on a live carrier, and rejects a hidden pane", async () => {
  const c = new Crew();
  c.mock.probe.set({ take: "deny" });
  const pad = c.pad();
  pad.start("switch");
  await Promise.resolve();
  expect(pad.view.note).toMatch(/unavailable/);
  c.mock.probe.set({ take: "ask" });
  pad.arm(true);
  pad.start("switch");
  expect(pad.view.phase).toBe("asking");
  c.voice.listen();
  c.say();
  c.mock.probe.late();
  await Promise.resolve();
  expect(c.seen).toMatchObject({ clips: 0, players: 0, spoken: [taxi] });
  expect(pad.view.phase).toBe("offline");
  c.hidden = true;
  c.step();
  expect(c.state.signal).toBeNull();
  c.voice.listen();
  c.say("Ground, N734KT, say again.");
  expect(c.seen.spoken).toEqual([taxi]);
});

it("closes an interrupted lease during synchronous device discovery", () => {
  const c = new Crew();
  expect(() => c.voice.mount(c.report)).toThrow();
  const original = c.mock.rig.controller.synth.getVoices;
  c.mock.rig.controller.synth.getVoices = () => { c.owner.abort(); return original(); };
  c.voice.listen();
  expect(c.state).toEqual(initialVoice);
  c.say();
  expect(c.seen.spoken).toEqual([]);
  expect(() => voiceSession({ ...c.mock.rig, confirmedTranscript: (() => {}) as never })).toThrow();
});

it("retires a saved take on the next carrier and stays silent through a muted transfer", async () => {
  const c = new Crew();
  const pad = c.pad();
  const first = c.state.signal!;
  pad.start("switch");
  await Promise.resolve();
  pad.stop();
  await Promise.resolve();
  expect(pad.view.phase).toBe("ready");
  c.say();
  expect(first.aborted).toBe(true);
  expect(c.seen).toMatchObject({ clips: 0, players: 0 });
  c.step(1, { kind: "com", action: { kind: "volume", volume: 0 } });
  expect(c.state.signal).toBeNull();
  expect(c.state.status).toMatch(/volume/);
  const still = c.pad();
  expect(still.start("switch")).toBe(false);
  c.step(1, transfer);
  expect(c.state.signal).toBeNull();
  c.step(1, { kind: "com", action: { kind: "volume", volume: 35 } });
  expect(c.state.signal?.aborted).toBe(false);
  expect(c.seen).toMatchObject({ clips: 0, players: 0 });
  c.voice.listen({ signal: first, listening: false });
  expect(c.state.listening).toBe(false);
  c.owner.abort();
});

it("does not resume a prior branch, panel or interrupted sample interval", () => {
  const c = new Crew();
  c.mock.probe.set({ playback: "hold" });
  c.leave();
  const remove = c.voice.mount(c.report);
  c.leave(); // late cleanup reuses the same React state setter
  c.step();
  c.voice.listen();
  c.say();
  expect(c.seen.speaking).toBe(true);
  c.read([{ world: c.flight.world!, tick: c.flight.tick + 2 }]);
  expect(c.seen.cancels).toBe(1);
  c.feed();
  c.voice.listen();
  c.owner.abort();
  const branch = new AbortController();
  const next = connectAdapters({ voice: c.voice.adapter }, { run: c.flight.run, branch: 1, signal: branch.signal })!;
  next([{ world: c.flight.world!, tick: c.flight.tick }]);
  c.voice.listen();
  c.feed();
  c.mock.probe.late();
  expect(c.seen.spoken).toEqual([taxi]);
  branch.abort();
  remove();
});
