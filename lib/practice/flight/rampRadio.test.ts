import { describe, expect, it } from "vitest";
import { checkAction, clearances, G1 } from "./clearances";
import { changeCom, startCom } from "./com";
import { changeGround, groundWeather } from "./ground";
import { assessTaxi, startTrack, type Track } from "./ground-route";
import { amendStation, changeStation, observeStation, reconcileStation, startStation, type GroundStation } from "./parkedLesson";
import { stepSurface } from "./surface";

const com = changeCom(changeCom(startCom(), { kind: "transfer", com: 2 }), { kind: "monitor", com: 2, on: true });
const cue = (s: GroundStation) => observeStation(s, com);
const atWest = { ...startTrack().aircraft, eastM: -68.75 };

// Real airtime. End each exchange when neither own nor Ground is speaking.
function advance(s: GroundStation, ticks = 1) {
  for (let i = 0; i < ticks; i++) s = changeStation(s, { source: "step" }, s.air.tick + 1, com).world;
  return s;
}

function exchange(s: GroundStation, text?: string) {
  if (text) {
    const command = { kind: "call", turn: s.ground.turn, text } as const;
    s = changeStation(s, { source: "pilot", command }, s.air.tick + 1, com).world;
  }
  const start = s.air.tick;
  while (s.ground.pending.pilot || s.ground.pending.ground) {
    if (s.air.tick - start > 1000) throw new Error("Ground did not resolve");
    const next = changeStation(s, { source: "step" }, s.air.tick + 1, com);
    expect(next.schedule?.some(e => e.event === "amend")).toBeFalsy();
    s = next.world;
  }
  return s;
}

const received = advance(startStation("ramp"), 184);
const taxi = exchange(received, "Alder Bend Ground, N734KT at West ramp, request taxi with Alfa.");
const readback = exchange(taxi, "Runway 27 via Alpha, cross 18 at Alpha, Bravo, hold short of 27, N734KT.");
const rolling = { ...atWest, eastM: -180, speedMps: 4, parkingBrake: false };
const changed = amendStation(readback, readback.air.tick + 1, com, "G2", rolling);
const partial = exchange(changed);
const repeated = exchange(partial, "Ground, N734KT, say again.");
const revised = exchange(repeated, "Alpha, hold short Runway 18, N734KT.");

function assessed(s: GroundStation, p = atWest, leg: Track["leg"] = "park") {
  const step = stepSurface(p, { drive: 0.1, brake: 0, rudder: 0 });
  if (!step.ok) throw new Error("Missing physical step");
  return assessTaxi({ ...startTrack(), aircraft: p, tick: s.air.tick - 1, leg }, s.ground.ledger, s.air.tick, [step.sweep]);
}

describe("Ground on the moving ramp", () => {
  it("preserves the report, keeps the parked timer out of taxi and retires the crossing before delivery", () => {
    expect(groundWeather.report).toEqual(received.ground.weather);
    expect(cue(received).captions.at(-1)?.text).toMatch(/Alfa.*1800Z.*Bird activity near the river/);
    expect(readback.ground.ledger[0].acknowledged).toBe(true);
    expect(changeStation(readback, { source: "model", event: "amend" }, readback.air.tick + 1, com).world).toBe(readback);
    expect(changed.ground.ledger[0].retiredBy).toBe("G2");
    expect(cue(changed)).toEqual(cue(readback));
    expect(cue(partial).captions.findLast(c => c.channelKHz === 121700)?.text).toMatch(/Alpha, … Runway 18/);
    expect(partial.ground.ledger[1].delivery).toBe("partial");
    expect(revised.ground.ledger[1].acknowledged).toBe(true);
    expect(cue(revised).canBrief).toBe(false);
  });

  it("requires current motion evidence for the hold, then a new transmission and a repair", () => {
    const fake = { kind: "arrive", place: "west", pose: { ...atWest, eastM: -70 } } as const;
    expect(changeGround(revised.ground, fake, revised.air.tick)).toBe(revised.ground);
    const result = assessed(revised);
    const west = reconcileStation(revised, result);
    expect(west.ground.position).toBe("west");
    expect(west.ground.ledger[1].next).toBe(1);
    expect(reconcileStation(west, result)).toBe(west);
    const later = advance(revised);
    expect(reconcileStation(later, result)).toBe(later);
    const stale = assessed(readback);
    expect(reconcileStation(changed, stale)).toBe(changed);
    const moving = reconcileStation(revised, assessed(revised, { ...rolling, eastM: -69 }));
    expect(moving.ground.position).toBe("between");
    expect(amendStation(moving, moving.air.tick + 1, com, "G3", atWest)).toBe(moving);
    expect(amendStation(west, west.air.tick + 1, com, "G3", rolling)).toBe(west);
    const g3 = exchange(amendStation(west, west.air.tick + 1, com, "G3", atWest));
    const missing = exchange(g3, "Via Alpha Bravo, hold short of 27 at Bravo, N734KT");
    expect(missing.ground.ledger[2].acknowledged).toBe(false);
    const corrected = exchange(missing, "Cross runway 18 at Alpha, N734KT");
    expect(checkAction(corrected.ground.ledger, clearances.G3, G1.actions[1])).toBe("available");
    expect(checkAction(corrected.ground.ledger, G1, G1.actions[1])).toBe("not-issued");
  });

  it("keeps a long, finite log on the ramp and withdraws movement at capacity", () => {
    let s = readback;
    const command = { kind: "copy", notes: { time: "", wind: "", runway: "", notice: "", code: "", altimeter: "" } } as const;
    for (let i = s.ground.serial; i < 320; i++) {
      expect(cue(s).ground.ended).toBe(false);
      s = changeStation(s, { source: "pilot", command: { ...command, turn: s.ground.turn } }, s.air.tick + 1, com).world;
    }
    expect(cue(s).ground.ended).toBe(true);
    expect(s.air.pending).toEqual([]);
    expect(s.ground.ledger[0].retiredBy).toBeTruthy();
  });
});
