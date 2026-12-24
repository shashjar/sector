import { describe, expect, it } from "vitest";
import { checkAction, clearances, consume, G1, G2, issue, readClearance } from "./clearances";
import { changeCom, routeCom, startCom } from "./com";
import {
  changeGround, observeGround, startGround, type GroundEvent, type GroundReceipt, type GroundWorld,
} from "./ground";

const notes = { code: " A ", time: "1800", wind: "calm?", altimeter: "2991", runway: "27", notice: "Birds near river" };
const request = "Alder Bend Ground, Skyhawk 734KT, West ramp, request taxi with Alpha.";
const original = "Runway 27 via Alpha, cross 18 at Alpha, Bravo, hold short of 27, N734KT.";
const revised = "Alpha, hold short of 18, N734KT.";
const again = "Ground, Skyhawk 734KT, say again.";
const atWest = { eastM: -70, northM: -260, headingTrueDeg: 90, speedMps: 0 };
const amendment = { kind: "amend", revision: "G2" } as const;
const charlie = { kind: "amend", revision: "charlieStop", pose: { ...atWest, eastM: 100, speedMps: 4 } } as const;
const received = { status: "received" } as const;

function next(world: GroundWorld, event: GroundEvent) {
  return changeGround(world, event, world.tick + 1);
}

function finish(world: GroundWorld, source: "pilot" | "ground" | "atis", receipt: GroundReceipt = received) {
  const transmission = world.pending[source];
  if (!transmission) throw new Error("No pending " + source + " transmission");
  return next(world, { kind: "delivery", transmission, receipt });
}

function send(world: GroundWorld, text: string, channelKHz = 121700) {
  return next(world, { kind: "call", turn: world.turn, text, channelKHz });
}

function call(world: GroundWorld, text: string) {
  return finish(send(world, text), "pilot");
}

const heard = finish(next(startGround(), { kind: "broadcast" }), "atis");
const copied = next(heard, { kind: "copy", turn: heard.turn, notes });
const issued = call(copied, request);
const g1 = finish(issued, "ground");
const ready = call(g1, original);
const west = next(ready, { kind: "arrive", place: "west", pose: atWest });
const clear = next(west, { kind: "arrive", place: "clear", pose: { ...atWest, eastM: 70 } });

describe("Alder Bend broadcast, pilot copy and report on Ground are separate", () => {
  it("preserves the raw copy and call in order, withholding an unseen response", () => {
    expect(heard.journal[0]).toMatchObject({ tick: 2, channelKHz: 124600, source: "atis",
      text: "Alder Bend information Alfa. 1800Z. Wind calm. Altimeter 29.92. Runway 27 in use. Bird activity near the river.",
    });
    expect(copied.copies).toEqual([{ tick: 3, notes, reportId: 1 }]);
    expect(copied.copies[0].notes).not.toBe(notes);
    expect(copied.reported).toBeNull();
    expect(issued.journal.map(line => line.text)).toEqual([heard.journal[0].text, request]);
    expect(JSON.stringify(observeGround(issued))).not.toMatch(/Cross Runway|Bravo|G1/);
    expect(g1.journal[2]).toMatchObject({ source: "ground", channelKHz: 121700, tick: 6 });
    expect(ready.copies[0].notes).toEqual(notes);
    expect(ready.attempts[0].attempt.call.text).toBe(original);
    expect(observeGround(ready).matched).toBe(true);
    expect(checkAction(ready.ledger, G1, G1.actions[1])).toBe("out-of-order");
  });

  it("never treats notes, a guessed code or a staged broadcast as reception", () => {
    const start = startGround();
    const guess = next(start, { kind: "copy", turn: start.turn, notes });
    const waiting = next(guess, { kind: "broadcast" });
    for (const before of [guess, waiting, finish(waiting, "atis", { status: "blocked" }),
      finish(waiting, "atis", { status: "partial", spans: [[0, 28]] })]) {
      expect(call(before, request).ledger).toEqual([]);
    }
    for (const text of [request.replace("Alpha", "Bravo"), request.replace(" with Alpha", ""), request + " Or Bravo?"]) {
      expect(call(copied, text).ledger).toEqual([]);
    }
  });

  it("cannot credit a guessed code if the report finishes during a transmission", () => {
    const sent = send(next(startGround(), { kind: "broadcast" }), request);
    const heardLate = finish(sent, "atis");
    const guessed = finish(heardLate, "pilot");
    expect(guessed.pending.ground?.text).toMatch(/verify current/);
    expect(guessed.reported).toBeNull();
    const again = call(finish(guessed, "ground"), "N734KT, information Alfa.");
    expect(again.pending.ground?.revision).toBe("G1");
    const challenge = finish(next(ready, { kind: "update" }), "ground");
    const early = send(next(challenge, { kind: "broadcast" }), "N734KT, information Bravo.");
    const simultaneous = finish(finish(early, "atis"), "pilot");
    expect(simultaneous.reported).toBeNull();
    expect(simultaneous.pending.ground?.text).toMatch(/verify current/);
  });

  it("prioritizes a blocked amendment and requests the weather update after repair", () => {
    const unreceived = finish(next(ready, amendment), "ground", { status: "blocked" });
    const fresh = next(unreceived, { kind: "update" });
    expect(fresh.pending.ground).toBeNull();
    const repeated = finish(call(fresh, again), "ground");
    expect(repeated.journal.at(-1)?.text).toMatch(/hold short of Runway 18/);
    const repaired = call(repeated, revised);
    expect(observeGround(repaired).matched).toBe(true);
    expect(repaired.pending.ground?.text).toMatch(/verify current/);
    const asked = finish(repaired, "ground");
    expect(call(asked, again).pending.ground?.text).toMatch(/verify current/);
    expect(call(asked, again).pending.ground?.revision).toBeUndefined();
  });

  it("queues an ATIS change behind a Ground reply without replacing or duplicating either", () => {
    const busy = call(ready, "Ground, N734KT, West ramp, request progressive taxi.");
    const changed = next(busy, { kind: "update" });
    expect(changed.pending.ground).toBe(busy.pending.ground);
    const landed = finish(changed, "ground");
    expect(landed.journal.at(-1)?.text).toMatch(/next segment/);
    expect(landed.pending.ground?.text).toMatch(/verify current/);
    expect(finish(landed, "ground").pending.ground).toBeNull();
    const pending = call(copied, request.replace(" with Alpha", ""));
    const alreadyAsked = finish(next(pending, { kind: "update" }), "ground");
    expect(alreadyAsked.journal.at(-1)?.text).toMatch(/verify current/);
    expect(alreadyAsked.pending.ground).toBeNull();
  });

  it("keeps an old loop and its notes when a new issue intervenes, then asks the pilot for the code", () => {
    const listening = next(startGround(), { kind: "broadcast" });
    const updated = changeGround(listening, { kind: "update" }, 1200);
    const old = finish(updated, "atis");
    const copied = next(old, { kind: "copy", turn: old.turn, notes });
    const stale = finish(call(copied, request), "ground");
    expect(stale.journal.at(-1)?.text).toMatch(/verify current/);
    expect(JSON.stringify(observeGround(stale))).not.toMatch(/Bravo|1801|departure end/);
    const fresh = finish(next(stale, { kind: "broadcast" }), "atis");
    expect(fresh.journal.at(-1)?.text).toMatch(/Bravo. 1801Z.*departure end/);
    expect(fresh.journal[0].text).toContain("Alfa. 1800Z");
    const newCopy = next(fresh, { kind: "copy", turn: fresh.turn, notes: { ...notes, code: "B" } });
    expect(newCopy.copies.map(c => c.reportId)).toEqual([1, 5]);
    expect(newCopy.copies[0].notes).toEqual(notes);
    expect(newCopy.reported).toBeNull();
    const current = call(newCopy, "N734KT, information Bravo.");
    expect(current.pending.ground?.revision).toBe("G1");
    expect(current.copies).toEqual(newCopy.copies);
  });

  it("requires a fresh exchange after a change, never replacing the route or guessing from a partial loop", () => {
    const verify = finish(next(ready, { kind: "update" }), "ground");
    expect(verify.journal.at(-1)?.text).toMatch(/verify current/);
    const broken = finish(next(verify, { kind: "broadcast" }), "atis", { status: "partial", spans: [[0, 32]] });
    const recorded = next(broken, { kind: "copy", turn: broken.turn, notes });
    expect(recorded.copies.at(-1)?.reportId).toBeNull();
    const guessed = finish(call(recorded, "N734KT with Bravo"), "ground");
    expect(guessed.reported).toBeNull();
    const received = finish(next(guessed, { kind: "broadcast" }), "atis");
    const newCode = call(received, "N734KT with Bravo");
    expect(newCode.reported).toBe(2);
    expect(newCode.ledger).toBe(ready.ledger);
    expect(newCode.copies[0].notes).toEqual(notes);
  });

  it("resolves missing position separately and questions an unknown location", () => {
    const missing = finish(call(copied, request.replace("West ramp, ", "")), "ground");
    expect(missing.journal.at(-1)?.text).toMatch(/say position/);
    const wrong = finish(call(missing, "East ramp N734KT"), "ground");
    expect(wrong.journal.at(-1)?.text).toMatch(/verify position/);
    expect(wrong.ledger).toEqual([]);
    expect(call(wrong, "West ramp, N734KT").pending.ground?.revision).toBe("G1");
    const unknown = call(copied, request.replace("West ramp", "near the pumps"));
    expect(unknown.pending.ground?.text).toMatch(/verify position/);
    expect(unknown.ledger).toEqual([]);
    const dispute = finish(call(missing, "N734KT, information Alpha or Bravo?"), "ground");
    expect(call(dispute, "N734KT, West ramp.").ledger).toEqual([]);
  });
});

describe("delivery and a changed stop", () => {
  it("requires the correct sender, receiver, full pilot delivery and manual recovery", () => {
    const wrong = changeCom(changeCom(startCom(), { kind: "monitor", com: 1, on: true }), { kind: "mic", com: 2 });
    const miss = finish(send(copied, request, routeCom(wrong).transmit!.channelKHz), "pilot");
    expect(miss.pending.ground).toBeNull();
    expect(miss.journal.at(-1)?.text).toBe(request);
    expect(call(miss, request).pending.ground?.revision).toBe("G1");
    for (const bad of [request.replace("734", "743"), request.replace("Ground", "Tower"), request + "?"]) {
      expect(call(copied, bad).ledger).toEqual([]);
    }
    const blocked = finish(send(g1, original), "pilot", { status: "blocked" });
    expect(blocked.journal.at(-1)?.text).toBe(original);
    expect(blocked.ledger).toBe(g1.ledger);
    expect(blocked.attempts).toEqual([]);
  });

  it("retires G1 before same-tick input and cannot turn a stale or blocked reply into credit", () => {
    const sending = send(g1, original);
    const change = changeGround(sending, amendment, 12);
    const same = changeGround(change, { kind: "delivery", transmission: sending.pending.pilot!, receipt: received }, 12);
    expect(same.ledger).toBe(change.ledger);
    expect(same.ledger[0].retiredBy).toBe("G2");
    const blocked = finish(same, "ground", { status: "blocked" });
    expect(blocked.journal.at(-1)?.text).toBe("Transmission blocked");
    expect(JSON.stringify(observeGround(blocked))).not.toMatch(/G2|amended taxi|hold short of Runway 18/);
    expect(checkAction(blocked.ledger, G1, G1.actions[1])).toBe("clarify");
    const guess = call(blocked, revised);
    expect(guess.ledger).toBe(blocked.ledger);
    const repeat = finish(call(guess, again), "ground");
    expect(repeat.ledger[1]).toMatchObject({ transmission: 2, delivery: "received", acknowledged: false });
    const old = finish(call(repeat, original), "ground");
    expect(old.journal.at(-1)?.text).toMatch(/revised hold/);
    const repaired = call(old, revised);
    expect(readClearance(repaired.ledger)).toMatchObject({ instruction: G2, acknowledged: true });
    expect(checkAction(repaired.ledger, G1, G1.actions[1])).toBe("not-issued");
    expect(next(repaired, { kind: "amend", revision: "G3" }).ledger).toBe(repaired.ledger);
  });

  it("withholds prior credit after conflicting or unidentified details, not a distinct aircraft", () => {
    const partial = finish(call(g1, "Runway 27 via Alpha, cross 18 at Alpha, Bravo, N734KT."), "ground");
    expect(partial.progress).toBeTruthy();
    const final = "Hold short of 27, N734KT.";
    const other = call(partial, "Cross 27, N743KT.");
    expect(other.pending.ground).toBeNull();
    expect(observeGround(call(other, final)).matched).toBe(true);
    for (const dispute of ["Cross 27.", "Cross 27, stand by, N734KT.", "N734KT, request progressive taxi, cross 27."]) {
      const open = finish(call(partial, dispute), "ground");
      expect(observeGround(call(open, final)).matched).toBe(false);
    }
    const repaired = call(finish(call(partial, "N734KT, request progressive taxi."), "ground"), original);
    expect(observeGround(repaired).matched).toBe(true);
  });

  it("ignores explicit other addresses but reopens a disputed readback under uncertain identification", () => {
    const partial = finish(call(g1, "Runway 27 via Alpha, cross 18 at Alpha, Bravo, N734KT."), "ground");
    const hold = "Hold short of 27, N734KT.";
    for (const text of ["Tower, Tower, unable", "Ground, unable N743KT, N743KT"]) {
      const other = call(partial, text);
      expect(other.pending.ground).toBeNull();
      expect(other.progress).toBe(partial.progress);
      expect(observeGround(call(other, hold)).matched).toBe(true);
    }
    for (const text of [
      "Alder Bend Ground, Ground, unable N734KT",
      "Ground, Tower, cross 19 on Alpha, N734KT",
      "Ground, unable N734KT, N743KT",
    ]) {
      const disputed = finish(call(partial, text), "ground");
      const repaired = call(disputed, hold);
      expect(repaired.ledger).toBe(partial.ledger);
      expect(observeGround(repaired).matched).toBe(false);
      expect(observeGround(call(finish(repaired, "ground"), original)).matched).toBe(true);
    }
  });

  it("never treats a mixed address as a valid request, readback, report or repeat", () => {
    const blocked = finish(next(ready, amendment), "ground", { status: "blocked" });
    for (const prefix of ["Tower, Ground, ", "Ground, Ground, ", "N743KT, "]) {
      expect(call(copied, prefix + request).ledger).toEqual([]);
      expect(call(g1, prefix + original).ledger).toBe(g1.ledger);
      expect(call(ready, prefix + "N734KT, West ramp, request progressive taxi.").pending.ground).toBeNull();
      expect(call(ready, prefix + "N734KT, information Alfa.").pending.ground).toBeNull();
      expect(call(blocked, prefix + "N734KT, say again.").pending.ground).toBeNull();
      expect(call(g1, prefix + "N734KT, stand by.").notice ?? "").not.toMatch(/Standing by/);
    }
  });

  it("drops old, duplicate and post-fork callbacks, preserves one repeat of a heard instruction", () => {
    const stale: GroundEvent = { kind: "delivery", transmission: issued.pending.ground!, receipt: received };
    expect(next(g1, stale)).toBe(g1);
    const replacement = next(issued, amendment);
    expect(next(replacement, stale)).toBe(replacement);
    const fork = structuredClone(issued);
    expect(next(fork, stale)).toBe(fork);
    expect(finish(fork, "ground").journal).toEqual(g1.journal);
    const repeated = finish(call(g1, again), "ground");
    expect(repeated.ledger).toBe(g1.ledger);
    expect(repeated.journal.at(-1)?.text).toBe(g1.journal.at(-1)?.text);
    expect(next(repeated, { kind: "call", turn: g1.turn, text: original, channelKHz: 121700 })).toBe(repeated);
    expect(observeGround(call(repeated, original)).matched).toBe(true);
  });

  it("allows only complete, non-clipped words in a partial caption", () => {
    const changed = next(west, amendment);
    const text = changed.pending.ground!.text;
    const partial = finish(changed, "ground", { status: "partial", spans: [[1, 15], [text.indexOf("taxi via"), text.indexOf("Alpha") + 3]] });
    expect(partial.journal.at(-1)?.text).toBe("… 734KT, … taxi via …");
    expect(JSON.stringify(observeGround(partial))).not.toMatch(/G2|amended taxi|hold short of Runway 18/);
    expect(call(partial, revised).ledger).toBe(partial.ledger);
    expect(finish(changed, "ground", { status: "missed" }).journal).toBe(west.journal);
  });

  it.each([[], [[1, 1]], [[0, 10], [9, 20]], [[12, 23], [0, 4]], [[-1, 32]], [[0, 1000]], [[1.5, 30]]])(
    "fails closed on malformed spans %#", (...spans) => {
      const result = finish(issued, "ground", { status: "partial", spans: spans as [number, number][] });
      expect(result.journal.at(-1)?.text).toBe("Transmission blocked");
    });

  it("cannot use adjacent spans or a gap on a space to reconstruct a whole call as partial", () => {
    const length = issued.pending.ground!.text.length;
    for (const start of [7, 8]) {
      const result = finish(issued, "ground", { status: "partial", spans: [[0, 7], [start, length]] });
      expect(result.journal.at(-1)?.text).toBe("Transmission blocked");
    }
  });
});

describe("one step of progressive taxi, always subject to current authority", () => {
  it("confirms the reported position before a single cue, without granting or consuming a crossing", () => {
    const request = "Ground, Skyhawk 734KT, request progressive taxi.";
    const verify = finish(call(ready, request), "ground");
    expect(verify.journal.at(-1)?.text).toMatch(/verify position/);
    const where = finish(call(verify, "N734KT, West ramp."), "ground");
    expect(where.journal.at(-1)?.text).toBe("Skyhawk 734KT, next segment is Alpha.");
    expect(where.ledger).toBe(ready.ledger);
    expect(call(where, again).pending.ground?.text).toBe(where.journal.at(-1)?.text);
    expect(call(clear, again).pending.ground?.text).not.toMatch(/cross/i);
    const stop = finish(call(west, request + " Holding short of 18 on Alpha."), "ground");
    expect(stop.ledger).toBe(west.ledger);
    expect(stop.journal.at(-1)?.text).toMatch(/verify taxi/);
    expect(checkAction(stop.ledger, G1, G1.actions[1])).toBe("available");
  });

  it.each(["West ramp", "at the hangar", "on Alpha", "Clear of runway 18 on Alpha?", "Maybe clear of 18 on Alpha",
    "Negative, clear of 18 on Alpha", "Clear of 18 on Alpha or Charlie", "Clear of 18 on Alpha, cross 27"])(
    "does not infer a place or route from %s", position => {
      const next = call(clear, "Ground, N734KT, request progressive taxi, " + position);
      expect(next.pending.ground?.text).toMatch(/verify position/);
      expect(next.ledger).toBe(clear.ledger);
    });

  it("directs the Charlie turn only once the new route is read back and the fork identified", () => {
    const fromClear = "Ground, N734KT, clear of 18 on Alpha, request progressive taxi";
    const branch = finish(next(clear, charlie), "ground");
    expect(call(branch, fromClear).pending.ground?.text).toMatch(/verify taxi/);
    const accepted = call(branch, "Alpha Charlie hold short of 27 at Charlie N734KT");
    expect(observeGround(accepted).matched).toBe(true);
    const follow = finish(call(accepted, fromClear), "ground");
    expect(follow.journal.at(-1)?.text).toBe("Skyhawk 734KT, next segment is Alpha.");
    const atFork = next(follow, { kind: "arrive", place: "east", pose: { ...atWest, eastM: 280 } });
    const turn = finish(call(atFork, "Ground, N734KT, Alpha at Charlie, request progressive taxi"), "ground");
    expect(turn.journal.at(-1)?.text).toBe("Skyhawk 734KT, turn left on Charlie.");
    const end = next(turn, { kind: "arrive", place: "c", pose: { ...atWest, eastM: 300, northM: -70, headingTrueDeg: 0 } });
    expect(end.position).toBe("c");
    expect(checkAction(end.ledger, clearances.charlieStop, clearances.charlieStop.actions[2])).toBe("restricted");
    expect(checkAction(end.ledger, G1, G1.actions[3])).toBe("not-issued");
  });

  it("keeps the earlier stop distinct and requires verified arrival before a fresh crossing", () => {
    const g2 = finish(next(ready, amendment), "ground");
    const repaired = call(g2, revised);
    const arrival = { kind: "arrive", place: "west", pose: atWest } as const;
    const stopped = next(repaired, arrival);
    const g3 = { kind: "amend", revision: "G3" } as const;
    for (const world of [
      repaired, next(repaired, { ...arrival, pose: { ...atWest, speedMps: 1 } }),
      next(repaired, { ...arrival, pose: { ...atWest, eastM: -60 } }),
      next(repaired, { ...arrival, pose: { ...atWest, headingTrueDeg: 270 } }),
      next(g2, arrival),
    ]) expect(next(world, g3).ledger).toBe(world.ledger);
    expect(next(stopped, charlie)).toBe(stopped);
    expect(next(clear, amendment).ledger).toBe(clear.ledger);
    const onward = finish(next(stopped, g3), "ground");
    const missing = finish(call(onward, "Via Alpha Bravo, hold short of 27 at Bravo, N734KT"), "ground");
    expect(missing.journal.at(-1)?.text).toMatch(/crossing/);
    const fresh = call(missing, "Cross runway 18 at Alpha, N734KT");
    expect(checkAction(fresh.ledger, clearances.G3, G1.actions[1])).toBe("available");
    expect(checkAction(fresh.ledger, G1, G1.actions[1])).toBe("not-issued");
  });
});

describe("turn ownership and bounded history", () => {
  it("rejects stale drafts, reversals, oversized notes, blank and duplicate transmissions", () => {
    const message: GroundEvent = { kind: "call", turn: g1.turn, text: original, channelKHz: 121700 };
    expect(next(startGround(), message).journal).toEqual([]);
    expect(changeGround(g1, message, g1.tick - 1)).toBe(g1);
    expect(next(g1, { ...message, text: " " })).toBe(g1);
    expect(next(g1, { ...message, text: "a".repeat(1001) })).toBe(g1);
    expect(next(g1, { ...message, channelKHz: null }).journal).toBe(g1.journal);
    for (const channelKHz of [0, 121701, 136980, NaN]) {
      expect(next(g1, { ...message, channelKHz })).toBe(g1);
    }
    expect(next(g1, { kind: "copy", turn: g1.turn, notes: { ...notes, notice: "a".repeat(161) } })).toBe(g1);
    const pending = next(g1, message);
    expect(next(pending, message)).toBe(pending);
    expect(next(pending, { ...message, turn: pending.turn })).toBe(pending);
  });

  it("resolves simultaneous independent receivers once, in either order", () => {
    const both = next(issued, { kind: "broadcast" });
    for (const first of ["ground", "atis"] as const) {
      const one = finish(both, first);
      const two = finish(one, first === "ground" ? "atis" : "ground");
      expect(two.journal.map(line => line.source).sort()).toEqual(["atis", "atis", "ground", "pilot"]);
      expect(two.pending).toEqual({ pilot: null, ground: null, atis: null });
      expect(two.ledger).toEqual(g1.ledger);
    }
  });

  function fill(world: GroundWorld, target: number) {
    while (world.serial < target) world = next(world, { kind: "copy", turn: world.turn, notes });
    return world;
  }

  it("closes a previously available crossing on slot 96 before any late amendment or cancellation", () => {
    const before = fill(west, 95);
    const closed = fill(before, 96);
    expect(observeGround(closed)).toMatchObject({ ended: true, matched: false, busy: false });
    expect(closed.ledger[0]).toEqual({ ...before.ledger[0], retiredBy: "attempt-ended" });
    expect(closed.attempts).toBe(before.attempts);
    expect(checkAction(before.ledger, G1, G1.actions[1])).toBe("available");
    expect(checkAction(closed.ledger, G1, G1.actions[1])).toBe("not-issued");
    expect(consume(closed.ledger, G1, G1.actions[1])).toBe(closed.ledger);
    expect(next(closed, amendment)).toBe(closed);
    expect(issue(closed.ledger, clearances.cancelG1)).toBe(closed.ledger);
    expect(next(closed, { kind: "arrive", place: "clear", pose: { ...atWest, eastM: 70 } })).toBe(closed);
  });

  it("ends in-flight replies and accepts no delayed or repeated words on a full record", () => {
    const last = next(fill(west, 95), amendment);
    expect(last.ledger[0].retiredBy).toBe("G2");
    expect(last.ledger[1]).toMatchObject({ retiredBy: "attempt-ended", delivery: "pending" });
    for (const pending of [next(fill(west, 94), amendment), next(fill(west, 94), { kind: "broadcast" }), send(fill(g1, 94), original)]) {
      expect(pending.serial).toBe(95);
      const transmission = Object.values(pending.pending).find(tx => !!tx)!;
      const full = fill(pending, 96);
      expect(full.pending).toEqual({ pilot: null, ground: null, atis: null });
      expect(next(full, { kind: "delivery", transmission, receipt: received })).toBe(full);
      expect(full.journal).toBe(pending.journal);
      expect(observeGround(full).matched).toBe(false);
    }
    const response = finish(send(fill(copied, 94), request), "pilot");
    expect(response.serial).toBe(96);
    expect(response.pending.ground).toBeNull();
    expect(readClearance(response.ledger)).toEqual({ status: "none" });
  });

  it("ends a full activity record without overwriting a call or leaking it to reset", () => {
    const world = fill(ready, 96);
    expect(observeGround(world).ended).toBe(true);
    expect(send(world, again)).toBe(world);
    expect(world.journal).toEqual(ready.journal);
    expect(observeGround(startGround())).toMatchObject({ copies: [], journal: [], attempts: [], ended: false });
  });
});

it("keeps a cancelled copy draft with the original report when the next one arrives", () => {
  const old = observeGround(heard).reportId;
  const updated = next(heard, { kind: "update" });
  const reported = finish(next(updated, { kind: "broadcast" }), "atis");
  expect(observeGround(reported).reportId).not.toBe(old);
  const command = { kind: "copy", notes, turn: reported.turn, reportId: old } as const;
  expect(next(reported, command).copies[0].reportId).toBe(old);
  expect(next(reported, { ...command, reportId: 99 })).toBe(reported);
});
