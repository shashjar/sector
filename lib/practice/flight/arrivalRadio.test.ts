import { describe, expect, it } from "vitest";
import { discardAirtime, replayCaption, scheduleAirtime, startAirtime, stepAirtime, type Transmission } from "./airtime";
import {
  arrivalAuthority, changeArrival, observeArrival, startArrival,
  type Arrival, type ArrivalEvent, type ArrivalTransmission,
} from "./arrivalRadio";
import { changeCom, routeCom, startCom } from "./com";
import { stepSurface, surfaceAt } from "./surface";

// Original dialogue, fictional Alder Bend. No flight performance or
// separation conclusions follow from these supplied waypoints and times.
const inbound = "Alder Bend Tower, Skyhawk 734KT, over the quarry, inbound for a full stop.";
const entry = "Left downwind Runway 27, report midfield, N734KT.";
const report = "Midfield left downwind Runway 27, request full stop, N734KT.";
const follow = "Traffic in sight, number two, will follow, N734KT.";
const unseen = "Negative contact, N734KT.";
const readback = "Runway 27, cleared to land, N734KT.";
const going = "Tower, N734KT, going around Runway 27.";
const rejoin = "Left traffic Runway 27, report midfield downwind, N734KT.";
const clear = "Clear of Runway 27 at Delta, N734KT.";
const over = "Over to Ground, N734KT.";
const taxi = "Alder Bend Ground, Skyhawk 734KT, clear of Runway 27 at Delta, request taxi to West ramp.";
const repeat = "Tower, N734KT, say again.";
const quarry = { point: "quarry" } as const;
const midpoint = { point: "midpoint", side: "left", runway: "27" } as const;
const final = { point: "final", runway: "27" } as const;
const sight = { kind: "sighting", aircraft: "N743KT", acquired: true } as const;
const touchdown = { kind: "touchdown", runway: "27" } as const;
type Signal = ArrivalTransmission | (Transmission & { source: "other" });

function surface(northM: number, eastM = -250, speedMps = 0, headingTrueDeg = 180): ArrivalEvent {
  const pose = { eastM, northM, speedMps, headingTrueDeg, pitchDeg: 0, parkingBrake: false };
  const step = stepSurface(pose, { drive: 0, rudder: 0, brake: 1 });
  if (!step.ok) throw new Error(step.reason);
  return { kind: "surface", sample: surfaceAt(step.sweep, 0) };
}

class Radio {
  state = startArrival();
  com = changeCom(startCom(), { kind: "mic", com: 2 });
  air = startAirtime<Signal>();
  tracking = false;

  get seat() { return { ...observeArrival(this.state), captions: this.air.history }; }
  get cleared() { return arrivalAuthority(this.state); }
  get current() { return this.state.instruction!; }

  apply(event: ArrivalEvent, tick = this.air.tick + 1) {
    this.state = changeArrival(this.state, event, tick);
    const { pending } = this.state;
    for (const { transmission: tx } of this.air.pending) {
      if (tx.source !== "other" && pending[tx.source] !== tx) this.air = discardAirtime(this.air, tx);
    }
    for (const tx of Object.values(pending)) {
      if (tx) this.air = scheduleAirtime(this.air, tx, this.com);
    }
  }

  at(tick: number) {
    if (tick <= this.air.tick) throw new Error("Past tick");
    while (this.air.tick < tick - 1) {
      if (this.tracking) this.state = changeArrival(this.state, sight, this.air.tick + 1);
      const next = stepAirtime(this.air, this.air.tick + 1, this.com);
      this.air = next.air;
      for (const { transmission, receipt } of next.deliveries) {
        if (transmission.source !== "other") this.apply({ kind: "delivery", transmission, receipt }, this.air.tick);
      }
    }
  }
  finish(source: Signal["source"]) {
    const slot = this.air.pending.find(s => s.transmission.source === source);
    if (!slot) throw new Error("No pending " + source);
    this.at(slot.end);
  }
  competing(duration?: number) {
    const tick = this.air.tick + 1;
    this.air = scheduleAirtime(this.air, {
      tick, id: tick, channelKHz: 119850, source: "other", text: "Skyhawk 743KT, Runway 27, cleared to land.",
    }, this.com, { duration });
  }
  point(fix: Extract<ArrivalEvent, { kind: "position" }>["fix"]) { this.apply({ kind: "position", fix }); }
  traffic(traffic: Arrival["traffic"]) { this.apply({ kind: "traffic", traffic }); }
  watch(acquired: boolean | null = true) {
    this.tracking = acquired === true;
    this.apply({ ...sight, acquired });
  }
  grant(aircraft = "N734KT", runway = "27", current = this.current) {
    this.apply({ kind: "land", current, aircraft, runway });
  }
  call(text: string) {
    if (this.tracking) this.apply(sight);
    this.apply({ kind: "call", turn: this.state.turn, text, channelKHz: routeCom(this.com).transmit?.channelKHz ?? null });
  }
  say(text: string) {
    this.call(text);
    this.finish("pilot");
  }
  exchange(text: string) {
    this.say(text);
    this.finish("tower");
  }
  switchTo(com: 1 | 2) { this.com = changeCom(this.com, { kind: "mic", com }); }
}

function downwind(traffic: Arrival["traffic"] = "final", at?: number) {
  const b = new Radio();
  b.point(quarry);
  b.traffic(traffic);
  b.exchange(inbound);
  b.say(entry);
  if (at) b.at(at);
  b.point(midpoint);
  b.exchange(report);
  return b;
}

function approach() {
  const b = downwind("clear");
  b.point(final);
  b.grant();
  b.finish("tower");
  return b;
}

function landed() {
  const b = approach();
  b.say(readback);
  b.apply(touchdown);
  return b;
}

describe("a measured return from the quarry", () => {
  it("keeps sequence, sighting, explicit clearance, landing and Ground separate", () => {
    const b = new Radio();
    b.point(quarry);
    b.exchange(inbound);
    expect(b.seat.captions[0].text).toEqual("Skyhawk 734KT, enter left downwind Runway 27, report midfield.");
    b.say(entry);
    b.at(3700);
    b.traffic("final");
    b.point(midpoint);
    b.exchange(report);
    expect(b.state).toMatchObject({ sequence: { aircraft: "N743KT", report: null }, sighting: null, ledger: [] });
    b.watch();
    expect(b.state.sequence?.report).toBeNull();
    b.exchange(follow);
    expect(b.state).toMatchObject({ phase: "continue", sequence: { report: "seen", supported: true }, ledger: [] });
    b.at(6300);
    b.point(final);
    b.traffic("clear");
    expect(b.cleared).toBe(false);
    b.grant();
    expect(b.cleared).toBe(false);
    b.finish("tower");
    expect(b.cleared).toBe(false);
    b.say(readback);
    expect(b.cleared).toBe(true);
    b.at(8200);
    b.apply(touchdown);
    expect(b.state).toMatchObject({ phase: "rollout", touchdown: "authorized", ledger: [{ next: 1 }] });
    expect(b.cleared).toBe(false);
    b.at(9700);
    b.apply(surface(-80));
    expect(b.state).toMatchObject({ exit: "D", stopped: true, phase: "rollout" });
    b.exchange(clear);
    b.say(over);
    expect(b.state.phase).toBe("ground");
    expect(routeCom(b.com).transmit?.channelKHz).toBe(119850);
    b.switchTo(1);
    b.say(taxi);
    expect(b.state.phase).toBe("requested");
    expect(b.seat.calls.at(-1)).toMatchObject({ text: taxi, channelKHz: 121700 });
    expect(b.state.journal.map(row => row.finished)).toEqual([
      116, 208, 284, 3791, 3907, 3983, 4019, 6375, 6443, 9775, 9851, 9895, 10043,
    ]);
    expect(b.seat.captions.map(line => line.text)).toEqual([
      "Skyhawk 734KT, enter left downwind Runway 27, report midfield.",
      "Skyhawk 734KT, number two, follow the Skyhawk on final. Report traffic in sight.",
      "Skyhawk 734KT, continue.",
      "Skyhawk 734KT, Runway 27, cleared to land.",
      "Skyhawk 734KT, contact Ground 121.700.",
    ]);
  });

  it("lets the pilot go around for traffic after continue and report after workload permits", () => {
    const b = downwind("final", 3700);
    b.watch();
    b.exchange(follow);
    b.at(6300);
    b.point(final);
    b.traffic("occupied");
    b.grant();
    expect(b.cleared).toBe(false);
    b.at(6850);
    b.apply({ kind: "climb" });
    expect(b.state).toMatchObject({ goAround: "pilot", position: { point: "climb" } });
    expect(b.seat.calls.at(-1)?.text).toBe(follow);
    b.at(7450);
    b.exchange(going);
    expect(b.state).toMatchObject({ phase: "entry", position: { point: "climb" }, previous: [[]] });
    b.say(rejoin);
    b.at(10500);
    b.point(midpoint);
    b.traffic("clear");
    b.exchange(report);
    b.at(13100);
    b.point(final);
    expect(b.cleared).toBe(false);
    b.grant();
    b.finish("tower");
    b.say(readback);
    expect(b.cleared).toBe(true);
    b.at(15000);
    b.apply(touchdown);
    expect(b.state.touchdown).toBe("authorized");
    expect(b.state.journal.map(row => row.finished)).toEqual([
      116, 208, 284, 3791, 3907, 3983, 4019, 7517, 7617, 7701, 10591, 10627, 13175, 13243,
    ]);
    expect(b.seat.captions[3].text).toBe("Skyhawk 734KT, make left traffic Runway 27, report midfield downwind.");
  });

  it("withdraws on Tower's go-around order even if a blocked receiver misses it", () => {
    const b = approach();
    const old = b.current;
    const oldTransmission = b.state.journal.at(-1)!.transmission;
    b.say(readback);
    expect(b.cleared).toBe(true);
    b.apply({ kind: "towerGoAround", current: old });
    expect(b.cleared).toBe(false);
    expect(b.state.position).toEqual(final);
    b.competing(48);
    b.finish("tower");
    expect(JSON.stringify(b.seat)).not.toMatch(/go around/i);
    b.apply({ kind: "climb" });
    b.at(1600);
    b.exchange(going);
    b.say(rejoin);
    b.point(midpoint);
    b.exchange(report);
    b.point(final);
    b.grant("N734KT", "27", old);
    b.apply({ kind: "delivery", transmission: oldTransmission, receipt: { status: "received" } });
    expect(replayCaption(b.air, b.seat.captions[2])?.text).toContain("cleared to land");
    b.say(readback);
    expect(b.cleared).toBe(false);
    expect(b.state.previous[0][0]).toMatchObject({ acknowledged: true, next: 0, retiredBy: "attempt-ended" });
    b.grant();
    b.finish("tower");
    expect(b.cleared).toBe(false);
    b.say(readback);
    expect(b.cleared).toBe(true);
  });
});

describe("reported position, assigned entry and observed crossing", () => {
  it.each([
    inbound.replace("734KT", "743KT"), inbound.replace("734KT", "KT"), inbound.replace("Tower", "Ground"),
    inbound.replace("quarry", "bridge"), inbound.replace("over the quarry, ", ""),
    inbound.replace("full stop", "touch and go"), inbound.replace("inbound", "not inbound"),
    inbound.replace("inbound", "inbound?"), inbound + " Correction.", "N734KT, inbound for a full stop.",
  ])("does not assume an inbound report from %s", text => {
    const b = new Radio();
    b.point(quarry);
    b.say(text);
    expect(b.state).toMatchObject({ phase: "inbound", ledger: [], instruction: null });
    expect(b.seat.calls[0].text).toBe(text);
  });

  it("does not retroactively credit a location reached while speaking", () => {
    const b = new Radio();
    b.call(inbound);
    b.point(quarry);
    b.finish("pilot");
    b.finish("tower");
    expect(b.state.phase).toBe("inbound");
    b.exchange(inbound);
    b.say(entry);
    b.call(report);
    b.point(midpoint);
    b.finish("pilot");
    b.finish("tower");
    expect(b.state.phase).toBe("report");
    expect(b.state.journal.at(-2)).toMatchObject({
      report: { intent: "midpoint" }, transmission: { atKey: { position: quarry } },
    });
    for (const fix of [{ ...midpoint, side: "right" }, { ...midpoint, runway: "27L" }] as const) {
      b.point(fix);
      b.exchange(report);
      expect(b.state.phase).toBe("report");
    }
    b.point(midpoint);
    b.exchange(report.replace("left", "right"));
    expect(b.state.phase).toBe("report");
  });

  it("replaces the report point with a fresh abeam assignment, even if reception is missed", () => {
    const b = new Radio();
    b.point(quarry);
    b.exchange(inbound);
    const previous = b.current;
    b.say(entry);
    b.switchTo(1);
    b.apply({ kind: "amend", current: previous });
    b.finish("tower");
    expect(JSON.stringify(b.seat)).not.toMatch(/abeam/);
    b.switchTo(2);
    b.point(midpoint);
    b.say(report);
    expect(b.state.phase).toBe("entry");
    b.exchange(repeat);
    expect(b.seat.captions.at(-1)?.text).toContain("report abeam the numbers");
    b.exchange(entry);
    expect(b.state.phase).toBe("entry");
    b.say("Left downwind Runway 27, report abeam the numbers, N734KT.");
    b.exchange(report);
    expect(b.state.phase).toBe("report");
    b.point({ ...midpoint, point: "abeam" });
    b.exchange("Left downwind Runway two seven, abeam the numbers, request full stop, Skyhawk 734KT.");
    expect(b.state.phase).toBe("continue");
    b.apply({ kind: "towerGoAround", current: previous });
    expect(b.state.phase).toBe("continue");
  });
});

describe("number two is an assignment", () => {
  it("does not require a false sighting if traffic has left", () => {
    const b = downwind();
    b.exchange(unseen);
    expect(b.seat.captions.at(-1)?.text).toBe("Skyhawk 734KT, continue downwind, report traffic in sight.");
    expect(b.state.sequence).toEqual({ aircraft: "N743KT", report: "unseen", supported: false });
    b.apply({ kind: "releaseSequence", current: b.current });
    expect(b.state.phase).toBe("sequence");
    b.traffic("clear");
    b.point(final);
    b.grant();
    expect(b.state.ledger).toEqual([]);
    b.apply({ kind: "releaseSequence", current: b.current });
    b.finish("tower");
    expect(b.state).toMatchObject({ sequence: null, sighting: null, ledger: [], phase: "continue" });
    b.grant();
    b.finish("tower");
    b.say(readback);
    expect(b.cleared).toBe(true);
  });

  it("records unsupported claims, later acquisition, reacquisition and explicit reports independently", () => {
    const b = downwind();
    b.apply({ ...sight, aircraft: "N734KT" });
    expect(b.state.sighting).toBeNull();
    b.call(follow);
    b.watch();
    b.finish("pilot");
    expect(b.state).toMatchObject({ sequence: { report: "seen", supported: false }, phase: "sequence" });
    expect(b.state.pending.tower).toBeNull();
    b.exchange(follow);
    b.watch(false);
    b.watch();
    expect(b.state.sequence).toMatchObject({ report: "seen", supported: false });
    b.exchange("Lost traffic, N734KT.");
    expect(b.state.sequence).toMatchObject({ report: "unseen", supported: false });
    b.exchange(follow);
    expect(b.state.sequence).toMatchObject({ report: "seen", supported: true });
    b.traffic("unknown");
    b.traffic("clear");
    b.point(final);
    b.grant();
    expect(b.state.ledger).toEqual([]);
  });

  it.each(["loss", "missing", "unknown", "wrong target"] as const)("retains the report across %s without filling the gap", gap => {
    const b = downwind();
    b.watch();
    b.call(follow);
    b.at(b.air.tick + 9);
    b.tracking = false;
    if (gap === "loss") b.watch(false);
    if (gap === "unknown") b.watch(null);
    if (gap === "wrong target") b.apply({ ...sight, aircraft: "N734KT" });
    b.at(b.air.tick + 3);
    b.watch();
    b.finish("pilot");
    expect(b.state.journal.at(-1)).toMatchObject({ report: { intent: "seen" }, receipt: { status: "received" } });
    expect(b.state.sequence).toMatchObject({ report: "seen", supported: false });
    expect(b.state.pending.tower).toBeNull();
    b.exchange(follow);
    expect(b.state.sequence).toMatchObject({ report: "seen", supported: true });
    b.watch(false);
    b.watch();
    expect(b.state.sequence).toMatchObject({ report: "seen", supported: false });
    b.exchange(follow);
    expect(b.state.sequence).toMatchObject({ report: "seen", supported: true });
  });

  it("does not infer continued contact across missing samples after an earlier supported report", () => {
    const b = downwind();
    b.watch();
    b.exchange(follow);
    expect(b.state.sequence?.supported).toBe(true);
    b.tracking = false;
    b.at(b.air.tick + 2);
    b.traffic("clear");
    b.point(final);
    b.grant();
    expect(b.state.sequence).toMatchObject({ report: "seen", supported: false });
    expect(b.state.ledger).toEqual([]);
    b.apply({ kind: "releaseSequence", current: b.current });
    b.finish("tower");
    b.grant();
    expect(b.state.phase).toBe("land");
  });

  it("another clearance and a continuation cannot satisfy the landing gate", () => {
    const b = downwind("unknown");
    b.point(final);
    b.competing();
    b.finish("other");
    expect(b.seat.captions.at(-1)?.text).toContain("743KT");
    b.say(readback);
    b.grant();
    b.traffic("clear");
    b.grant("N743KT");
    b.grant("N734KT", "27R");
    b.point({ ...final, runway: "18" });
    b.grant();
    expect(b.state.ledger).toEqual([]);
    b.apply(touchdown);
    expect(b.state.touchdown).toBe("unresolved");
    b.apply(surface(-80));
    b.say(clear);
    expect(b.state.phase).toBe("rollout");
  });
});

describe("a fresh and correctly received landing clearance", () => {
  it.each([
    readback.replace("27", "27 left"), readback.replace("27", "18"), readback.replace("N734KT", "N743KT"),
    readback.replace("cleared", "not cleared"), readback.replace("cleared", "confirm cleared"),
    readback.replace("cleared", "correction cleared"), readback.replace("cleared to land", "cleared for takeoff"),
    readback.replace("27, cleared", "two Tower seven, cleared"), readback + " Stand by.", readback + "?",
    "Cleared to land, N734KT.", "Number two, N734KT.", "Continue, N734KT.", "Ground, " + readback,
  ])("rejects a conflicting or unresolved landing readback · %s", text => {
    const b = approach();
    b.say(text);
    expect(b.cleared).toBe(false);
    expect(b.state.ledger[0].acknowledged).toBe(false);
  });

  it("withholds on partial, clipped, wrong-frequency, pre-repeat and post-retry calls", () => {
    const b = downwind("clear");
    b.point(final);
    b.grant();
    const tx = b.state.pending.tower!;
    b.at(b.air.tick + 10);
    b.competing(1);
    b.finish("tower");
    expect(b.seat.captions.at(-1)).toMatchObject({ notice: "Transmission interrupted" });
    expect(b.seat.captions.at(-1)?.text).not.toContain("734KT");
    b.say(readback);
    expect(b.cleared).toBe(false);
    b.say(repeat);
    const stale = b.seat.turn;
    b.finish("tower");
    b.apply({ kind: "delivery", transmission: tx, receipt: { status: "received" } });
    b.apply({ kind: "call", turn: stale, channelKHz: 119850, text: readback });
    expect(b.state.pending.pilot).toBeNull();
    b.switchTo(1);
    b.say(readback);
    b.switchTo(2);
    b.call(readback);
    const fork = structuredClone(b.state);
    expect(changeArrival(fork, {
      kind: "delivery", transmission: b.state.pending.pilot!, receipt: { status: "received" },
    }, fork.tick + 1)).toBe(fork);
    b.competing(1);
    b.finish("pilot");
    expect(b.cleared).toBe(false);
    b.say("Cleared to land Runway two seven, Skyhawk seven three four kilo tango.");
    expect(b.cleared).toBe(true);
    b.exchange(readback.replace("27", "18"));
    expect(b.cleared).toBe(false);
    b.say(readback);
    expect(b.cleared).toBe(true);
  });

  it("cannot reuse a landing grant after a conflict, a wrong approach or voluntary climb", () => {
    for (const event of [
      { kind: "traffic", traffic: "occupied" }, { kind: "traffic", traffic: "unknown" },
      { kind: "position", fix: { ...final, runway: "09" } }, { kind: "climb" },
    ] as const) {
      const b = approach();
      b.say(readback);
      expect(b.cleared).toBe(true);
      b.apply(event);
      expect(b.state.phase).toBe("goAround");
      b.traffic("clear");
      b.point(final);
      if (b.state.pending.tower) b.finish("tower");
      b.say(readback);
      expect(b.cleared).toBe(false);
      expect(b.state.ledger[0].retiredBy).toBe("attempt-ended");
    }
  });

  it("a fresh receipt cannot detach a scheduled go-around from its original issuance", () => {
    const b = approach();
    b.say(readback);
    const order = b.current;
    const firstReceipt = b.state.heard;
    b.exchange(repeat);
    expect(b.state.heard).not.toBe(firstReceipt);
    expect(b.cleared).toBe(false);
    b.say(readback);
    expect(b.cleared).toBe(true);
    b.apply({ kind: "towerGoAround", current: order });
    expect(b.cleared).toBe(false);
    expect(b.state.ledger[0].retiredBy).toBe("attempt-ended");
  });

  it("a report cannot make the aircraft climb, even after Tower's order", () => {
    const b = approach();
    b.apply({ kind: "towerGoAround", current: b.current });
    b.finish("tower");
    b.call(going);
    b.apply({ kind: "climb" });
    b.finish("pilot");
    expect(b.state).toMatchObject({ phase: "goAround", position: { point: "climb" }, previous: [] });
    b.exchange(going);
    expect(b.state.phase).toBe("entry");
  });
});

describe("a full stop and handoff at the observed exit", () => {
  it("a clear report cannot precede touchdown or fill a missing exit observation", () => {
    const b = downwind("clear");
    b.point(final);
    b.apply(surface(-80));
    b.say(clear);
    expect(b.state).toMatchObject({ exit: null, phase: "continue" });
    b.grant();
    b.finish("tower");
    b.say(readback);
    b.apply(touchdown);
    b.say(clear);
    expect(b.state).toMatchObject({ exit: null, phase: "rollout" });
    expect(b.state.pending.tower).toBeNull();
  });

  it("treats nose-only, exact tail contact, a turning corner and missed pavement as unresolved", () => {
    const b = landed();
    for (const sample of [
      surface(-59), surface(-66.2), surface(-66.200000001), surface(-67, -250, 0, 170),
      surface(-80, -247), surface(-80, -251, 0, 0), surface(-124),
    ]) {
      b.apply(sample);
      b.say(clear);
      expect(b.state).toMatchObject({ exit: null, phase: "rollout" });
      expect(b.state.pending.tower).toBeNull();
    }
    b.apply(surface(-66.21, -251, 2));
    expect(b.state).toMatchObject({ exit: "D", stopped: false });
    b.call(clear);
    const stale = b.seat.turn;
    b.apply(surface(-69, -251));
    b.finish("pilot");
    expect(b.state.phase).toBe("rollout");
    b.apply({ kind: "call", text: clear, channelKHz: 119850, turn: stale });
    expect(b.state.pending.pilot).toBeNull();
    b.exchange(clear);
    expect(b.state.phase).toBe("handoff");
  });

  it("a missed Delta leads to an Echo report and request, never a silently corrected Delta", () => {
    const b = landed();
    b.apply(surface(-83, -599.5));
    b.exchange(clear);
    expect(b.state).toMatchObject({ exit: "E", phase: "rollout" });
    b.exchange(clear.replace("Delta", "Echo"));
    b.switchTo(1);
    b.say(taxi.replace("Delta", "Echo"));
    expect(b.state.phase).toBe("handoff");
    b.switchTo(2);
    b.say(over);
    b.say(taxi.replace("Delta", "Echo"));
    expect(b.state.phase).toBe("ground");
    b.switchTo(1);
    for (const text of [
      taxi, taxi.replace("Delta", "Echo").replace("West", "East"),
      taxi.replace("Delta", "Echo").replace("Ground", "Tower"),
      taxi.replace("Delta", "Echo").replace("734KT", "743KT"),
      taxi.replace("Delta", "Echo").replace("27", "18"),
    ]) {
      b.say(text);
      expect(b.state.phase).toBe("ground");
    }
    b.say(taxi.replace("Delta", "Echo"));
    expect(b.state.phase).toBe("requested");
    expect(b.state.ledger).toMatchObject([{ instruction: { revision: "land" }, next: 1 }]);
    expect(b.state.pending.tower).toBeNull();
  });

  it("requires the actual handoff to come through and be acknowledged", () => {
    const b = landed();
    b.apply(surface(-80));
    b.say(clear);
    b.competing(76);
    b.finish("tower");
    expect(JSON.stringify(b.seat)).not.toContain("121.700");
    b.say(over);
    b.switchTo(1);
    b.say(taxi);
    expect(b.state.phase).toBe("handoff");
    b.switchTo(2);
    b.exchange(repeat);
    expect(b.seat.captions.at(-1)?.text).toContain("contact Ground 121.700");
    b.exchange("Over to Ground 121.750, N734KT.");
    expect(b.seat.captions.at(-1)?.text).toContain("verify handoff");
    b.say("Ground, N734KT.");
    expect(b.state.pending.tower).toBeNull();
    expect(b.state.phase).toBe("handoff");
    b.say("Over to Ground 121.700, N734KT.");
    expect(b.state.phase).toBe("ground");
    b.switchTo(1);
    b.call(taxi);
    b.apply(surface(-81, -250, 1));
    b.apply(surface(-83));
    b.finish("pilot");
    expect(b.state.phase).toBe("rollout");
  });

  it("does not carry an unverified or wrong-runway touchdown into Ground", () => {
    const b = approach();
    b.say(readback);
    b.apply({ kind: "touchdown", runway: "09" });
    b.apply(surface(-80));
    b.say(clear);
    b.apply(touchdown);
    expect(b.state).toMatchObject({ touchdown: "unresolved", exit: "D", phase: "rollout" });
    expect(b.state.ledger[0]).toMatchObject({ retiredBy: "attempt-ended", next: 0 });
  });
});

it("closes an in-flight radio at the evidence limit without blocking a climb", () => {
  const b = approach();
  b.say(readback);
  while (b.state.journal.length < 62) b.say("N743KT.");
  expect(b.cleared).toBe(true);
  b.call(readback);
  const older = b.state.pending.pilot!;
  b.apply({ kind: "towerGoAround", current: b.current });
  expect(b.state.journal).toHaveLength(64);
  expect(b.state.journal.slice(-2).map(row => row.receipt?.status)).toEqual(["discarded", "discarded"]);
  expect(b.seat.ended).toBe(true);
  expect(b.cleared).toBe(false);
  expect(b.state.pending).toEqual({ pilot: null, tower: null });
  b.apply({ kind: "delivery", transmission: older, receipt: { status: "received" } });
  b.apply({ kind: "climb" });
  expect(b.state.position.point).toBe("climb");
  expect(b.state.ledger[0].retiredBy).toBe("attempt-ended");
});
