// Test-only, downstream of each committed sample of the existing engine-off
// continuity fixture. Neither enablement nor device events reach the commands.
import { expect } from "vitest";
import type { HomeCommand, HomeSession } from "../homePhase";
import { privateTalk } from "../ptt";
import { frame, submit } from "../session";
import { connectAdapters } from "../session/adapters";
import { initialVoice, voiceSession, type VoiceState } from ".";
import { syntheticRig } from "./synthetic";

export function voiceTrace() {
  const { rig, probe } = syntheticRig();
  const session = voiceSession(rig);
  const owner = new AbortController();
  const read = connectAdapters({ voice: session.adapter }, { signal: owner.signal, run: "west", branch: 0 })!;
  let state: VoiceState = initialVoice;
  const leave = session.mount(next => { state = next; });
  let atFoxtrot: HomeSession | undefined;
  let handoff: HomeSession | undefined;
  let take: AbortSignal | undefined;
  return {
    observe(flight: HomeSession) {
      const { tick, world } = flight;
      read([{ world: world!, tick }]);
      if (!state.listening && state.signal) session.listen();
      if (world?.home?.phase === "foxtrot") atFoxtrot ??= flight;
      const tower = world?.home?.radio.tower;
      if (tower?.instruction?.script === "handoff" && tower.pending.tower) handoff ??= flight;
      if (tick === 40922) {
        // The amended run starts its pilot-initiated go-around next tick.
        const lease = take = state.signal!;
        probe.set({ take: "ask" });
        const pad = privateTalk(lease, rig.privateReply, () => {}, mode => session.claim(lease, mode));
        pad.arm(true);
        expect(pad.start("switch")).toBe(true);
      }
      if (tick === 40923) {
        probe.late();
        expect(take?.aborted).toBe(true);
        expect(probe.read().clips).toBe(0);
      }
    },
    finish(amended: boolean) {
      owner.abort();
      leave();
      const result = probe.read();
      expect(result).toMatchObject({ captures: amended ? 1 : 0, replays: 0, speaking: false, pending: false });
      expect(result.spoken.map(line => line.replace("Skyhawk seven tree four Kilo Tango, ", ""))).toEqual([
        "Runway two seven, taxi via Alpha, Bravo. Cross Runway one eight at Alpha. Hold short of Runway two seven.",
        ...(amended ? [
          "amended taxi instructions, taxi via Alpha, hold short of Runway one eight.",
          "cross Runway one eight at Alpha, taxi via Alpha, Bravo. Hold short of Runway two seven at Bravo.",
        ] : []),
        "hold short of Runway two seven.",
        "Runway two seven, line up and wait.",
        "Runway two seven, cleared for takeoff.",
        ...(amended ? ["continue."] : []),
        "Runway two seven, cleared to land.",
        "contact Ground one two one point seven zero zero.",
        "taxi to West ramp via " + (amended ? "Delta" : "Echo") + ", Foxtrot.",
      ]);
      interrupt(handoff!, "handoff");
      interrupt(atFoxtrot!, "foxtrot");
    },
  };
}

// Independent forks off the actual exit and Foxtrot stops. Preserve the
// original typed route and assertions through shutdown.
function interrupt(flight: HomeSession, point: "handoff" | "foxtrot") {
  const { rig, probe } = syntheticRig();
  const session = voiceSession(rig);
  const owner = new AbortController();
  const read = connectAdapters({ voice: session.adapter }, { signal: owner.signal, run: "fork", branch: 1 })!;
  const leave = session.mount(() => {});
  const feed = () => read([{ world: flight.world!, tick: flight.tick }]);
  const radio = () => flight.world!.home!.radio;
  function advance(...inputs: HomeCommand[]) {
    for (const input of inputs) flight = submit(flight, flight.ticket, input).session!;
    for (let i = 0; i < 700; i++) {
      flight = frame(flight, (flight.tick + 1) * 50);
      feed();
      const { tower, route } = radio();
      if (!tower.pending.pilot && !tower.pending.tower && !route.pending) return;
    }
    throw new Error("Radio did not settle at " + point);
  }
  feed();
  session.listen();
  if (point === "handoff") {
    probe.set({ playback: "hold" });
    advance();
    expect(probe.read().speaking).toBe(true);
    const turn = radio().turn;
    advance({ kind: "com", action: { kind: "transfer", com: 1 } }, { kind: "com", action: { kind: "mic", com: 1 } });
    probe.late();
    expect(probe.read()).toMatchObject({
      speaking: false, cancels: 1,
      spoken: ["Skyhawk seven tree four Kilo Tango, contact Ground one two one point seven zero zero."],
    });
    expect(radio().turn).toBe(turn);
    expect(radio().route.issued).toBeNull();
  } else {
    advance({ kind: "call", text: "Taxi to West ramp via Delta, N734KT.", turn: radio().turn });
    advance({ kind: "call", text: "Ground, say again, N734KT.", turn: radio().turn });
    expect(radio().route.readback).toBeNull();
    expect(probe.read().spoken).toEqual([
      "Skyhawk seven tree four Kilo Tango, verify remaining route and destination.",
      "Skyhawk seven tree four Kilo Tango, taxi to West ramp via Foxtrot.",
    ]);
  }
  owner.abort();
  leave();
}
