import { describe, expect, it } from "vitest";
import {
  discardAirtime, replayCaption, scheduleAirtime, startAirtime, stepAirtime, type Transmission,
} from "./airtime";
import { acknowledge, clearances, consume, deliver, issue, readClearance } from "./clearances";
import { changeCom, routeCom, startCom } from "./com";
import {
  changeDeparture, departureAuthority, observeDeparture, startDeparture,
  type Departure, type DepartureEvent, type DepartureTransmission,
} from "./departureRadio";

// Synthetic clock trace for instructor review. Same pilot call and field
// in both branches. Motion observations stand in for the later flight host.
const ready = "Alder Bend Tower, Skyhawk 734KT, holding short of Runway 27 at Bravo, ready for departure, request west departure.";
const hold = "Hold short of Runway 27, N734KT.";
const lineup = "Runway 27, line up and wait, N734KT.";
const readback = "Runway 27, cleared for takeoff, N734KT.";
const other = "Skyhawk 743KT, Runway 27, cleared for takeoff.";
const repeat = "Tower, N734KT, say again.";
const wait = { entry: null, roll: false };
const enter = { entry: "takeoff", roll: false };
const cleared = { entry: null, roll: true };
const aligned = { kind: "aligned", runway: "27" } as const;
const roll = { kind: "roll", runway: "27" } as const;
type Signal = DepartureTransmission | (Transmission & { source: "other" });

class Radio {
  state: Departure;
  air = startAirtime<Signal>();
  com = changeCom(startCom(), { kind: "mic", com: 2 });
  constructor(traffic: Departure["traffic"] = "clear") {
    this.state = startDeparture(traffic);
  }
  get permission() { return departureAuthority(this.state); }
  get seat() { return { ...observeDeparture(this.state), captions: this.air.history }; }
  connect() {
    const { pending } = this.state;
    for (const { transmission: tx } of this.air.pending) {
      if (tx.source !== "other" && pending[tx.source] !== tx) this.air = discardAirtime(this.air, tx);
    }
    for (const tx of Object.values(pending)) {
      if (tx) this.air = scheduleAirtime(this.air, tx, this.com);
    }
  }
  apply(event: DepartureEvent) {
    this.state = changeDeparture(this.state, event, this.air.tick + 1);
    this.connect();
  }
  call(text: string) {
    this.apply({ kind: "call", turn: this.state.turn, text, channelKHz: routeCom(this.com).transmit?.channelKHz ?? null });
  }
  competing(start: number, duration?: number) {
    this.air = scheduleAirtime(this.air, {
      id: start, source: "other", text: other, channelKHz: 119850, tick: start,
    }, this.com, { start, duration });
  }
  through(tick: number) {
    while (this.air.tick < tick) {
      const next = stepAirtime(this.air, this.air.tick + 1, this.com);
      this.air = next.air;
      for (const { transmission, receipt } of next.deliveries) {
        if (transmission.source !== "other") {
          this.state = changeDeparture(this.state, { kind: "delivery", transmission, receipt }, this.air.tick);
        }
      }
      if (next.deliveries.length) this.connect();
    }
  }
  finish(source: Signal["source"]) {
    const slot = this.air.pending.find(slot => slot.transmission.source === source);
    if (!slot) throw new Error("No pending " + source);
    this.through(slot.end - 1);
  }
  say(text: string) {
    this.call(text);
    this.finish("pilot");
  }
}

function direct() {
  const bench = new Radio();
  bench.say(ready);
  bench.finish("tower");
  return bench;
}

function queued() {
  const bench = new Radio("occupied");
  bench.say(ready);
  bench.finish("tower");
  bench.say(hold);
  bench.apply({ kind: "traffic", traffic: "clear" });
  bench.apply({ kind: "lineUp" });
  bench.finish("tower");
  bench.say(lineup);
  return bench;
}

describe("119.850 MHz · Alder Bend Tower, N734KT, Bravo", () => {
  it("receives the direct clearance at 12 s and keeps the airplane still after readback", () => {
    const b = new Radio();
    b.say(ready);
    expect(b.air.tick).toBe(164);
    expect(b.permission).toEqual(wait);
    expect(b.seat.calls).toEqual([{ tick: 1, text: ready, channelKHz: 119850 }]);
    expect(b.seat.captions).toEqual([]);
    b.finish("tower");
    expect(b.seat.captions).toEqual([{
      tick: 240, text: "Skyhawk 734KT, Runway 27, cleared for takeoff.", channelKHz: 119850, notice: null,
    }]);
    expect(b.permission).toEqual(wait);
    b.say(readback);
    expect(b.air.tick).toBe(308);
    expect(b.permission).toEqual(enter);
    expect(b.state.position).toBe("short");
    b.through(899);
    b.apply(aligned);
    expect(b.permission).toEqual(cleared);
    b.through(919);
    b.apply(roll);
    expect(b.permission).toEqual(wait);
    expect(b.state.ledger).toMatchObject([{ next: 1, acknowledged: true }]);
    expect(b.state.premature).toBeNull();
  });

  it("keeps a hold, the other aircraft's call, lineup and the later takeoff distinct", () => {
    const b = new Radio("occupied");
    b.say(ready);
    b.finish("tower");
    expect(b.seat.calls[0].text).toBe(ready);
    expect(b.seat.captions[0]).toMatchObject({ tick: 240, text: "Skyhawk 734KT, hold short of Runway 27." });
    b.say(hold);
    b.apply({ kind: "lineUp" });
    expect(b.state.pending.tower).toBeNull();
    b.competing(309);
    b.finish("other");
    expect(b.seat.captions.at(-1)).toMatchObject({ tick: 384, text: other });
    expect(b.permission).toEqual(wait);
    b.through(599);
    b.apply({ kind: "traffic", traffic: "clear" });
    b.through(600);
    expect(b.permission).toEqual(wait);
    b.apply({ kind: "lineUp" });
    b.finish("tower");
    expect(b.seat.captions.at(-1)).toMatchObject({ tick: 684, text: "Skyhawk 734KT, Runway 27, line up and wait." });
    b.say(lineup);
    expect(b.air.tick).toBe(760);
    expect(b.permission).toEqual({ entry: "lineUpAndWait", roll: false });
    b.apply({ kind: "takeoff" });
    expect(b.state.pending.tower).toBeNull();
    b.through(1359);
    b.apply(aligned);
    b.through(1360);
    expect(b.permission).toEqual(wait);
    b.apply({ kind: "takeoff" });
    b.finish("tower");
    expect(b.seat.captions.at(-1)).toMatchObject({ tick: 1436, text: "Skyhawk 734KT, Runway 27, cleared for takeoff." });
    expect(b.permission).toEqual(wait);
    b.say(readback);
    expect(b.air.tick).toBe(1504);
    expect(b.permission).toEqual(cleared);
    expect(b.state.ledger).toMatchObject([
      { retiredBy: "towerLineUp", next: 0 }, { retiredBy: "towerTakeoff", next: 1 }, { retiredBy: null, next: 0 },
    ]);
    b.through(1519);
    b.apply({ kind: "cancel", revision: "towerTakeoff" });
    b.competing(1520, 84);
    expect(b.permission).toEqual(wait);
    b.finish("tower");
    expect(b.seat.captions.at(-1)).toEqual({ tick: 1603, channelKHz: 119850, text: "", notice: "Transmission blocked" });
    expect(JSON.stringify(b.seat)).not.toMatch(/cancel|intentions/i);
    b.say(repeat);
    b.finish("tower");
    expect(b.seat.captions.at(-1)).toMatchObject({
      tick: 1731, text: "Skyhawk 734KT, cancel takeoff clearance. Say intentions when able.",
    });
    b.through(1999);
    b.say("Takeoff clearance canceled, N734KT.");
    expect(b.state.ledger.at(-1)).toMatchObject({ transmission: 2, acknowledged: true });
    b.say(readback);
    b.apply({ kind: "takeoff" });
    expect(b.state.pending.tower).toBeNull();
    expect(b.permission).toEqual(wait);
    expect(readClearance(b.state.ledger)).toEqual({ status: "cancelled" });
    expect(b.state.position).toBe("aligned");
  });

  it("allows rejection on the roll, stopping and a much later report, in that order", () => {
    const b = direct();
    b.say(readback);
    b.through(899);
    b.apply(aligned);
    b.through(919);
    b.apply(roll);
    b.through(1119);
    b.apply({ kind: "cancel", revision: "takeoff" });
    expect(b.state.pending.tower).toBeNull();
    b.apply({ kind: "reject" });
    expect(b.state).toMatchObject({ tick: 1120, position: "rejecting", ledger: [{ next: 1, retiredBy: "attempt-ended" }] });
    expect(b.permission).toEqual(wait);
    b.through(1599);
    b.apply({ kind: "stopped" });
    expect(b.state.position).toBe("stopped");
    expect(b.seat.calls.map(call => call.text)).toEqual([ready, readback]);
    b.through(1999);
    b.say("Tower, N734KT, takeoff rejected.");
    b.finish("tower");
    expect(b.seat.captions.at(-1)).toMatchObject({ tick: 2103, text: "Skyhawk 734KT, say intentions when able." });
    expect(b.state.position).toBe("stopped");
    expect(b.permission).toEqual(wait);
  });
});

it("the ledger also refuses uncopied, unconsumed and duplicate transitions", () => {
  const { towerHold, towerLineUp, towerTakeoff, cancelTowerTakeoff } = clearances;
  const pending = issue([], towerHold);
  expect(issue(pending, towerLineUp)).toBe(pending);
  const held = acknowledge(deliver(pending, towerHold, "received"), towerHold);
  const waiting = issue(held, towerLineUp);
  const heard = deliver(waiting, towerLineUp, "received");
  const read = acknowledge(heard, towerLineUp);
  for (const before of [waiting, heard, read]) expect(issue(before, towerTakeoff)).toBe(before);
  const lined = consume(read, towerLineUp, towerLineUp.actions[0]);
  for (const unresolved of [{ acknowledged: false }, { delivery: "blocked" } as const]) {
    const disputed = [lined[0], { ...lined[1], ...unresolved }];
    expect(issue(disputed, towerTakeoff)).toBe(disputed);
  }
  const active = issue(lined, towerTakeoff);
  expect(active.at(-1)?.instruction.actions[0].from).toBe("line27");
  const withdrawn = issue(active, cancelTowerTakeoff);
  expect(issue(withdrawn, towerTakeoff)).toBe(withdrawn);
  expect(issue(withdrawn, clearances.takeoff)).toBe(withdrawn);
  const granted = acknowledge(deliver(active, towerTakeoff, "received"), towerTakeoff);
  const used = consume(granted, towerTakeoff, towerTakeoff.actions[0]);
  expect(issue(used, cancelTowerTakeoff)).toBe(used);
});

describe("no guessing a departure", () => {
  it.each([
    ready.replace("734KT", "743KT"), ready.replace("734KT", "KT"), ready.replace("27", "27 left"),
    ready.replace("Bravo", "Charlie"), ready.replace(" at Bravo", ""), ready.replace("Tower", "Ground"),
    ready.replace("Alder Bend", "Birch"), ready.replace("ready", "not ready"),
    "Alder Bend Tower, N734KT, ready for departure.", readback,
  ])("withholds for an unresolved or misaddressed first call · %s", text => {
    const b = new Radio();
    b.say(text);
    expect(b.permission).toEqual(wait);
    expect(b.state.ledger).toEqual([]);
    expect(b.seat.calls[0].text).toBe(text);
  });

  it("requires correct transmit routing even if Tower is audible on the second receiver", () => {
    const b = new Radio();
    b.com = changeCom(startCom(), { kind: "monitor", com: 2, on: true });
    b.say(ready);
    expect(b.seat.calls[0]).toMatchObject({ channelKHz: 121700, text: ready });
    expect(b.state.pending.tower).toBeNull();
    expect(b.state.ledger).toEqual([]);
    b.com = changeCom(b.com, { kind: "mic", com: 2 });
    b.say(ready);
    b.finish("tower");
    expect(b.state.ledger).toHaveLength(1);
  });

  it.each([
    ready, hold, lineup, "Correction, " + readback, readback.replace("27", "18"), readback.replace("27", "27R"),
    readback.replace("N734KT", "N743KT"), readback.replace("N734KT", "N743KT or N734KT"),
    readback.replace("Runway", "Taxi to Runway"), readback.replace("cleared", "not cleared"),
    readback.replace("cleared", "ready"), readback.replace("cleared", "confirm cleared"),
    readback.replace("cleared", "stand by, cleared"), readback.replace("cleared", "say again, cleared"),
    readback + " Cross Runway 18.", readback + " If able.", readback + "?", "Cleared for takeoff, N734KT.",
    "Runway 27, N73 cleared for takeoff 4KT.", "Tower, cleared for takeoff, N734KT, 27 or 28.",
  ])("cannot read back a takeoff with contradictory or incomplete words · %s", text => {
    const b = direct();
    b.say(text);
    expect(b.permission).toEqual(wait);
    expect(b.state.ledger[0].acknowledged).toBe(false);
    expect(b.seat.calls.at(-1)?.text).toBe(text);
  });

  it("keeps interpretation spans, a disputed action and the later repair separate", () => {
    const b = direct();
    b.say(readback);
    expect(b.permission).toEqual(enter);
    b.say("Runway 27, cleared for takeoff, N743KT.");
    expect(b.permission).toEqual(enter); // Another identified speaker cannot dispute our readback.
    b.say("Runway 18, cleared for takeoff, N73...");
    expect(b.permission).toEqual(wait);
    expect(b.state.pending.tower).toBeNull();
    b.say(readback);
    expect(b.permission).toEqual(enter);
    b.say("Line up and wait, Runway 27, N734KT.");
    expect(b.permission).toEqual(wait);
    b.finish("tower");
    const text = "Cleared for takeoff, Runway two seven, Skyhawk seven three four kilo tango.";
    b.say(text);
    expect(b.permission).toEqual(enter);
    const report = b.state.journal.at(-1)?.interpretation;
    expect(report).toMatchObject({ action: "takeoff", span: { start: 0, end: 19 } });
    expect(report?.fields.map(field => text.slice(field.start, field.end))).toEqual([
      "Runway two seven", "Skyhawk seven three four kilo tango",
    ]);
  });

  it("does not rescue a clipped Tower response with an old recording, a guess or a stale draft", () => {
    const b = new Radio();
    b.say(ready);
    b.through(174);
    b.com = changeCom(b.com, { kind: "transfer", com: 2 });
    b.through(175);
    b.com = changeCom(b.com, { kind: "transfer", com: 2 });
    b.finish("tower");
    expect(b.seat.captions).toMatchObject([{ text: "Skyhawk …", notice: "Transmission interrupted" }]);
    expect(b.state.journal.at(-1)).toMatchObject({ status: "partial", spans: [[0, 7]] });
    expect(JSON.stringify(b.seat)).not.toContain("cleared for takeoff");
    expect(replayCaption(b.air, b.seat.captions[0])).toEqual(b.seat.captions[0]);
    b.say(readback);
    expect(b.permission).toEqual(wait);
    b.say(repeat);
    const stale = b.seat.turn;
    b.finish("tower");
    b.apply({ kind: "call", turn: stale, text: readback, channelKHz: 119850 });
    expect(b.state.pending.pilot).toBeNull();
    b.call(readback);
    b.competing(b.air.tick + 11, 1);
    b.finish("pilot");
    expect(b.permission).toEqual(wait);
    expect(b.state.journal.at(-1)).toMatchObject({ status: "partial", interpretation: undefined });
    b.say(readback);
    expect(b.permission).toEqual(enter);
  });

  it("does not reuse an already received instruction to settle a missed repeat", () => {
    const b = direct();
    b.say(readback);
    b.say(repeat);
    b.competing(b.air.tick + 1, 76);
    b.finish("tower");
    b.say(readback);
    expect(b.permission).toEqual(wait);
    b.say(repeat);
    b.finish("tower");
    b.say(readback);
    expect(b.permission).toEqual(enter);
  });
});

describe("withdraw before routing or moving", () => {
  it.each(["occupied", "unknown"] as const)("protects the hold and retires an in-flight grant on %s traffic", traffic => {
    const b = new Radio();
    b.say(ready);
    const earlier = b.state.pending.tower!;
    b.through(239);
    b.apply({ kind: "traffic", traffic });
    b.apply({ kind: "delivery", transmission: earlier, receipt: { status: "received" } });
    expect(b.state.pending.tower?.revision).toBe("cancelTakeoff");
    expect(b.state.journal[1]).toMatchObject({ transmission: earlier, status: "discarded", finished: 240 });
    b.finish("tower");
    expect(b.seat.captions.some(caption => /cleared for takeoff/.test(caption.text))).toBe(false);
    b.apply({ kind: "traffic", traffic: "clear" });
    b.say(readback);
    b.say(ready);
    expect(b.permission).toEqual(wait);
    expect(b.state.ledger).toMatchObject([{ retiredBy: "cancelTakeoff" }, { acknowledged: false }]);
    const q = queued();
    q.apply({ kind: "traffic", traffic });
    expect(q.state.pending.tower?.revision).toBe("cancelLineUp");
    q.apply({ kind: "traffic", traffic: "clear" });
    expect(q.permission).toEqual(wait);
  });

  it("can wait on the runway and receive a fresh grant after an unidentified call", () => {
    const b = queued();
    b.apply(aligned);
    b.say("Runway 27, cleared for takeoff, N73...");
    expect(b.permission).toEqual(wait);
    b.apply({ kind: "takeoff" });
    b.finish("tower");
    expect(b.permission).toEqual(wait);
    b.say(readback);
    expect(b.permission).toEqual(cleared);
  });

  it("withholds on unknown traffic or an unverified hold, even with the channel idle", () => {
    const b = new Radio("unknown");
    b.say(ready);
    b.finish("tower");
    b.apply({ kind: "traffic", traffic: "clear" });
    b.apply({ kind: "lineUp" });
    b.say(lineup);
    b.finish("tower");
    expect(b.permission).toEqual(wait);
    expect(b.state.ledger).toMatchObject([{ instruction: { revision: "towerHold" }, acknowledged: false }]);
  });

  it("rejects an old callback after fork and an old clearance on the withdrawal tick", () => {
    const b = direct();
    b.call(readback);
    const old = b.state.pending.pilot!;
    const fork = structuredClone(b.state);
    expect(changeDeparture(fork, { kind: "delivery", transmission: old, receipt: { status: "received" } }, 308)).toBe(fork);
    b.through(307);
    b.apply({ kind: "cancel", revision: "takeoff" });
    b.through(308);
    expect(b.permission).toEqual(wait);
    expect(b.state.ledger[0]).toMatchObject({ acknowledged: false, retiredBy: "cancelTakeoff" });
    b.apply({ kind: "delivery", transmission: old, receipt: { status: "received" } });
    expect(b.permission).toEqual(wait);
  });

  it("records premature movement under lineup or on the wrong runway, without blocking a subsequent reject", () => {
    for (const b of [queued(), direct()]) {
      if (b.state.ledger.length === 1) b.say(readback);
      b.apply(aligned);
      const actual = b.permission.roll ? { ...roll, runway: "27L" } : roll;
      b.apply(actual);
      expect(b.state).toMatchObject({ position: "rolling", premature: "roll" });
      expect(b.permission).toEqual(wait);
      b.apply({ kind: "reject" });
      b.apply({ kind: "stopped" });
      expect(b.state.position).toBe("stopped");
    }
  });

  it("speech cannot initiate rejection and a late call cannot restart a stopped roll", () => {
    const b = direct();
    b.say(readback);
    b.apply(aligned);
    b.apply(roll);
    b.say("Tower, N734KT, rejecting takeoff.");
    expect(b.state.position).toBe("rolling");
    const turn = b.seat.turn;
    b.apply({ kind: "reject" });
    b.apply({ kind: "call", turn, text: "N734KT, rejecting takeoff.", channelKHz: 119850 });
    expect(b.state.pending.pilot).toBeNull();
    b.say("N734KT, rejecting takeoff.");
    b.apply({ kind: "stopped" });
    b.finish("tower");
    expect(b.seat.captions.at(-1)?.text).toContain("say intentions");
    expect(b.state.position).toBe("stopped");
    expect(b.permission).toEqual(wait);
  });

  it("retires the route at the radio bound, preserving earlier evidence and subsequent motion", () => {
    const b = direct();
    b.say(readback);
    while (b.state.journal.length < 62) b.say("N743KT.");
    const ticket = b.seat.turn;
    b.call(readback);
    const late = b.state.pending.pilot!;
    expect(b.permission).toEqual(enter);
    b.apply({ kind: "cancel", revision: "takeoff" });
    expect(b.seat.ended).toBe(true);
    expect(b.state.journal).toHaveLength(64);
    expect(b.state.journal[0].transmission.text).toBe(ready);
    expect(b.permission).toEqual(wait);
    expect(b.state.pending).toEqual({ pilot: null, tower: null });
    expect(b.state.journal.slice(-2).map(turn => turn.status)).toEqual(["discarded", "discarded"]);
    expect(b.state.ledger).toMatchObject([{ retiredBy: "cancelTakeoff" }, { retiredBy: "attempt-ended" }]);
    b.apply({ kind: "delivery", transmission: late, receipt: { status: "received" } });
    b.apply(roll);
    b.apply({ kind: "reject" });
    b.apply({ kind: "stopped" });
    expect(b.state).toMatchObject({ position: "stopped", premature: "roll", ended: true });
    const fresh = startDeparture("clear");
    expect(changeDeparture(fresh, { kind: "call", turn: ticket, channelKHz: 119850, text: ready }, 1)).toBe(fresh);
  });
});
