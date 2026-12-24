import { describe, expect, it, vi } from "vitest";
import { scheduleAirtime, startAirtime, stepAirtime, type Transmission } from "../airtime";
import { changeCom, startCom } from "../com";
import { changeDeparture, departureAuthority, startDeparture } from "../departureRadio";
import { groundWords } from "../ground";
import { controllerInterval, type ControllerLine, type ControllerOrder, type VoiceFrame } from ".";

const ground = startCom();
const tower = changeCom(ground, { kind: "mic", com: 2 });
const start = startAirtime();
const taxi = { id: 1, source: "ground", channelKHz: 121700, text: groundWords.G1, revision: "G1" } as const;
const amended = { ...taxi, id: 2, revision: "G2", text: groundWords.G2 } as const;
const handoff = { id: 22, source: "tower", channelKHz: 119850, text: "Skyhawk 734KT, contact Ground 121.700.", issued: 19 } as const;
const arrival = { script: "handoff", id: 19 } as const;

function send<T extends Omit<Transmission, "tick">>(tx: T, air = start, com = ground) {
  const tick = air.tick + 1;
  return stepAirtime(scheduleAirtime(air, { ...tx, tick }, com, { duration: 1 }), tick, com);
}

function listen() {
  const lifetime = new AbortController();
  const stop = vi.fn();
  const play = vi.fn<(line: ControllerLine, settle: (outcome: "ended" | "failed") => void) => () => void>(() => stop);
  const update = controllerInterval(start, lifetime.signal, play);
  return { lifetime, update, stop, play };
}

describe("fixed words, complete delivery and active order", () => {
  it.each(["G1", "G2", "G3", "charlieStop"] as const)("speaks only the approved Alder Bend %s", revision => {
    const frame = send({ ...taxi, text: groundWords[revision], revision });
    const { update, play } = listen();
    update(frame, ground, revision);
    update(frame, ground, revision);
    expect(play).toHaveBeenCalledTimes(1);
    const line = play.mock.calls[0][0];
    expect(line.caption).toBe(frame.air.history[0]);
    expect(line.caption.text).toBe(groundWords[revision]);
    expect(line).toMatchObject({ speaker: "Alder Bend Ground", id: revision });
    expect(line.spoken).toMatch(/^Skyhawk seven tree four Kilo Tango, /);
    expect(line.spoken).not.toMatch(/\d/);
    if (revision === "G2") expect(line.spoken).toBe("Skyhawk seven tree four Kilo Tango, amended taxi instructions, taxi via Alpha, hold short of Runway one eight.");
  });

  it("binds departure words to Tower's delivered order and cannot authorize a roll", () => {
    const initial = startDeparture("occupied");
    const called = changeDeparture(initial, {
      kind: "call", turn: initial.turn, channelKHz: 119850,
      text: "Alder Bend Tower, Skyhawk 734KT, holding short of Runway 27 at Bravo, ready for departure, request west departure.",
    }, 1);
    const issued = changeDeparture(called, {
      kind: "delivery", transmission: called.pending.pilot!, receipt: { status: "received" },
    }, 2);
    const tx = issued.pending.tower!;
    const frame = send(tx, stepAirtime(start, 1, tower).air, tower);
    const { update, play } = listen();
    expect(tx.revision).toBe("towerHold");
    update(frame, tower, tx.revision);
    expect(play.mock.calls[0][0]).toMatchObject({
      speaker: "Alder Bend Tower", spoken: "Skyhawk seven tree four Kilo Tango, hold short of Runway two seven.",
    });
    expect(departureAuthority(issued)).toEqual({ entry: null, roll: false });
    expect(issued.heard).toBeNull();
  });

  it("retains all six frequency digits and the issue ID on a repeat", () => {
    const { update, play } = listen();
    const frame = send(handoff, start, tower);
    update(frame, tower, { ...arrival, id: 18 });
    expect(play).not.toHaveBeenCalled();
    const repeat = send({ ...handoff, id: 23 }, frame.air, tower);
    update(repeat, tower, arrival);
    expect(play.mock.calls[0][0]).toEqual({
      id: "handoff", speaker: "Alder Bend Tower", caption: repeat.captions[0],
      spoken: "Skyhawk seven tree four Kilo Tango, contact Ground one two one point seven zero zero.",
    });
  });

  it("withholds unlisted, similar, pilot, wrong-source, unaired and duplicate text", () => {
    const other = taxi.text.replace("734", "743");
    const frames: VoiceFrame[] = [
      send({ ...taxi, source: "pilot" }), send({ ...taxi, source: "other" }), send({ ...taxi, source: "tower" }),
      send({ ...taxi, source: "atis" }), send({ ...taxi, text: other }), send({ ...taxi, text: taxi.text + " Read my draft." }),
      send({ ...taxi, text: taxi.text.replace("27", "27R") }), send({ ...amended, text: taxi.text }),
      send({ ...taxi, channelKHz: 119850 }, start, tower),
    ];
    const full = send(taxi);
    frames.push({ ...full, deliveries: [] }, { ...full, requests: [] },
      { ...full, captions: [{ ...full.captions[0] }] }, { ...full, air: { ...full.air, history: [] } });
    for (const frame of frames) {
      const attempt = listen();
      attempt.update(frame, frame.captions[0]?.channelKHz === 119850 ? tower : ground, "G1");
      expect(attempt.play).not.toHaveBeenCalled();
    }
    for (const order of [null, "G2", "constructor", "__proto__", "Learner draft"] as ControllerOrder[]) {
      const { update, play } = listen();
      update(full, ground, order);
      expect(play).not.toHaveBeenCalled();
    }
  });

  it("never fills a masked word from the transmitted original or pending text", () => {
    const { update, play } = listen();
    const first = scheduleAirtime(start, { ...taxi, tick: 1 }, ground, { duration: 2 });
    const pending = stepAirtime(first, 1, ground);
    update(pending, ground, "G1");
    const loss = stepAirtime(pending.air, 2, ground, () => false);
    update(loss, ground, "G1");
    expect(loss.captions[0].notice).toBe("Transmission interrupted");
    expect(play).not.toHaveBeenCalled();
  });
});

describe("no backlog across radio or session boundaries", () => {
  it("interrupts on new channel activity even without another eligible call", () => {
    const { update, play, stop } = listen();
    const first = send(taxi);
    update(first, ground, "G1");
    const other = send({ ...taxi, source: "other", text: "Skyhawk 743KT." }, first.air);
    update(other, ground, "G1");
    expect(stop).toHaveBeenCalledOnce();
    expect(play).toHaveBeenCalledOnce();
    expect(other.air.history.map(c => c.text)).toEqual([taxi.text, "Skyhawk 743KT."]);
  });

  it("cancels before the first audible sign of a replacement, then ignores late failure", () => {
    const { update, play, stop, lifetime } = listen();
    const frame = send(taxi);
    update(frame, ground, "G1");
    const quiet = stepAirtime(frame.air, 2, ground);
    update(quiet, ground, "G2");
    expect(quiet.busy).toEqual([]);
    expect(stop).toHaveBeenCalledOnce();
    const newer = send(amended, quiet.air);
    update(newer, ground, "G2");
    play.mock.calls[0][1]("failed");
    update(frame, ground, "G1");
    expect(play.mock.calls.map(([line]) => line.id)).toEqual(["G1", "G2"]);
    lifetime.abort();
    expect(stop).toHaveBeenCalledTimes(2);
    update(send({ ...amended, id: 3 }, newer.air), ground, "G2");
    expect(play).toHaveBeenCalledTimes(2);
  });

  it("does not resume an old channel generation or play an assisted look-back", () => {
    const { update, play, stop } = listen();
    const first = send(taxi);
    update(first, ground, "G1");
    const swap = { kind: "transfer", com: 1 } as const;
    const back = changeCom(changeCom(ground, swap), swap);
    update(first, back, "G1");
    expect(stop).toHaveBeenCalledOnce();
    const repeat = send({ ...taxi, id: 2 }, first.air, back);
    update(repeat, back, "G1");
    expect(play).toHaveBeenCalledTimes(2);
    const resumed = controllerInterval(repeat.air, new AbortController().signal, play);
    resumed(repeat, back, "G1");
    resumed(send(taxi, startAirtime(2)), back, "G1");
    expect(play).toHaveBeenCalledTimes(2);
  });
});
