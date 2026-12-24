import { describe, expect, it } from "vitest";

import {
  G1, G2, acknowledge, checkAction, clearances, closeMovement, consume, deliver, issue, readClearance,
  type ClearanceAction, type ClearanceLedger, type Instruction,
} from "./clearances";
import { checkpoint, createSession, fork, parked as fixture, step, type Model } from "./session";

const { G3, cancelG1, holdCharlie, holdAlpha, releaseAlpha, lineUp, takeoff, land } = clearances;

// Hand trace from docs/product/flight/field.md. An explicit crossing ends
// with the whole aircraft clear, well before the turn to Bravo.
const taxi: ClearanceAction = { kind: "taxi", runway: "27", at: "A", from: "park", limit: "west" };
const cross: ClearanceAction = { kind: "cross", runway: "18", at: "A", from: "west", limit: "clear" };
const stop: ClearanceAction = { kind: "holdShort", runway: "18", at: "A", from: "west", limit: "a18w" };

function received(ledger: ClearanceLedger, instruction: Instruction) {
  return deliver(issue(ledger, instruction), instruction, "received");
}

function accepted(ledger: ClearanceLedger, instruction: Instruction) {
  return acknowledge(received(ledger, instruction), instruction);
}

const parked = accepted([], G1);
const west = consume(parked, G1, taxi);

it("retires movement at the end of an attempt while retaining its evidence and independent restriction", () => {
  const before = accepted(west, holdCharlie);
  const closed = closeMovement(before);
  expect(closed[0]).toEqual({ ...before[0], retiredBy: "attempt-ended" });
  expect(closed[1]).toBe(before[1]);
  expect(closeMovement(closed)).toBe(closed);
  expect(readClearance(closed)).toEqual({ status: "none" });
  expect(checkAction(closed, holdCharlie, holdCharlie.actions[0])).toBe("restricted");
  expect(checkAction(before, G1, cross)).toBe("available");
  expect(checkAction(closed, G1, cross)).toBe("not-issued");
  for (const instruction of [G1, G2, G3, cancelG1, lineUp, takeoff, land]) {
    expect(accepted(closed, instruction)).toBe(closed);
  }
});

describe("conflicting restrictions", () => {
  it("does not revive a disputed crossing when a separate hold is released", () => {
    const disputed = accepted(west, holdAlpha);
    expect(checkAction(disputed, G1, cross)).toBe("clarify");
    const released = received(disputed, releaseAlpha);
    for (const state of [released, acknowledge(released, releaseAlpha)]) {
      expect(checkAction(state, G1, cross)).toBe("clarify");
      expect(consume(state, G1, cross)).toBe(state);
    }
    // A newly issued crossing after withdrawal is independent of the dispute.
    const fresh = accepted(accepted(released, G2), G3);
    expect(checkAction(fresh, G3, cross)).toBe("available");
    expect(checkAction(fresh, G1, cross)).toBe("not-issued");
  });

  it("allows a fresh grant only after an earlier hold ends", () => {
    const held = accepted([], holdAlpha);
    const early = consume(accepted(held, G1), G1, taxi);
    expect(checkAction(accepted(early, releaseAlpha), G1, cross)).toBe("clarify");
    const later = accepted(accepted(held, releaseAlpha), G1);
    expect(checkAction(consume(later, G1, taxi), G1, cross)).toBe("available");
  });
});

describe("West ramp issuance", () => {
  it("keeps controller authority, radio reception, readback and use distinct", () => {
    const empty: ClearanceLedger = [];
    expect(readClearance(empty)).toEqual({ status: "none" });
    expect(acknowledge(empty, G1)).toBe(empty);
    expect(deliver(empty, G1, "received")).toBe(empty);
    expect(checkAction(empty, G1, taxi)).toBe("not-issued");

    const issued = issue(empty, G1);
    expect(issued).toEqual([{
      instruction: {
        source: "controller", aircraft: "N734KT", station: "Alder Bend Ground", channelKHz: 121700,
        revision: "G1", scope: "movement", replaces: null,
        actions: [
          taxi, cross,
          { kind: "taxi", runway: "27", at: "A", from: "clear", limit: "corner" },
          { kind: "taxi", runway: "27", at: "B", from: "corner", limit: "b" },
          { kind: "holdShort", runway: "27", at: "B", from: "b", limit: "b27" },
        ],
      },
      delivery: "pending", acknowledged: false, retiredBy: null, next: 0, transmission: 0,
    }]);
    expect(readClearance(issued)).toEqual({ status: "pending" });
    expect(acknowledge(issued, G1)).toBe(issued);
    expect(consume(issued, G1, taxi)).toBe(issued);
    const heard = deliver(issued, G1, "received");
    expect(readClearance(heard)).toEqual({ status: "received", instruction: G1, acknowledged: false });
    expect(checkAction(heard, G1, taxi)).toBe("readback");
    expect(consume(heard, G1, taxi)).toBe(heard);
    expect(acknowledge(heard, G1)).toEqual(parked);
    expect(acknowledge(parked, G1)).toBe(parked);
    expect(checkAction(parked, G1, taxi)).toBe("available");
    expect(parked[0].next).toBe(0);
    expect(checkAction(parked, G1, cross)).toBe("out-of-order");
    expect(checkAction(west, G1, cross)).toBe("available");
  });

  it.each([
    { aircraft: "N743KT" }, { aircraft: "KT" }, { aircraft: "" }, { aircraft: "N111AA" },
    { station: "Alder Bend Tower", channelKHz: 119850 }, { station: "Birch Ground" },
    { channelKHz: 121.7 }, { revision: "G2" },
  ])("refuses mistaken or unresolved references at every boundary %o", changes => {
    const ref = { ...G1, ...changes };
    const empty: ClearanceLedger = [];
    const issued = issue(empty, G1);
    const heard = received(empty, G1);
    expect(issue(empty, ref)).toBe(empty);
    expect(deliver(issued, ref, "received")).toBe(issued);
    expect(acknowledge(heard, ref)).toBe(heard);
    expect(checkAction(west, ref, cross)).toBe("not-issued");
    expect(consume(west, ref, cross)).toBe(west);
  });

  it("rejects altered or pilot-sourced scripts and retains no mutable caller data", () => {
    const empty: ClearanceLedger = [];
    expect(issue(empty, { ...G1, source: "pilot" } as unknown as Instruction)).toBe(empty);
    expect(issue(empty, { ...G1, actions: [taxi, cross] })).toBe(empty);
    expect(issue(empty, { ...G1, scope: "restriction" })).toBe(empty);
    expect(issue(empty, { ...G1, replaces: "invented" })).toBe(empty);
    expect(issue(empty, { ...takeoff, station: G1.station, channelKHz: G1.channelKHz })).toBe(empty);
    const actions = G1.actions.map(action => ({ ...action }));
    const candidate = { ...G1, actions };
    const issued = issue(empty, candidate);
    actions[1].runway = "27";
    actions.pop();
    candidate.aircraft = "N743KT";
    expect(issued[0].instruction.actions[1]).toEqual(cross);
    expect(issued[0].instruction.aircraft).toBe("N734KT");
    expect(issued[0].instruction.actions).toHaveLength(5);
  });

  it.each([
    { kind: "taxi" }, { kind: "holdShort" }, { kind: "lineUpAndWait" }, { kind: "takeoff" },
    { kind: "land" }, { runway: "18L" }, { runway: "18R" }, { runway: "36" }, { runway: "27" },
    { at: "B" }, { from: "clear" }, { limit: "far" },
  ] as const)("rejects a changed action, side or limit %o", changes => {
    const substituted = { ...cross, ...changes };
    const actions = [taxi, substituted, ...G1.actions.slice(2)];
    expect(issue([], { ...G1, actions })).toHaveLength(0);
    expect(checkAction(west, G1, substituted)).toBe("not-issued");
    expect(consume(west, G1, substituted)).toBe(west);
  });

  it("uses the crossing only once and never enters 27 or consumes the hold", () => {
    const clear = consume(west, G1, cross);
    expect(clear[0].next).toBe(2);
    expect(checkAction(clear, G1, cross)).toBe("used");
    expect(consume(clear, G1, cross)).toBe(clear);
    expect(issue(clear, G1)).toBe(clear);
    expect(deliver(clear, G1, "received", 2)).toBe(clear);
    expect(issue(clear, G2)).toBe(clear); // Too late for the pre-18 change.
    const bravo = consume(consume(clear, G1, G1.actions[2]), G1, G1.actions[3]);
    expect(checkAction(bravo, G1, G1.actions[4])).toBe("restricted");
    expect(consume(bravo, G1, G1.actions[4])).toBe(bravo);
    expect(checkAction(bravo, G1, { kind: "cross", runway: "27", at: "B", from: "b", limit: "far" }))
      .toBe("not-issued");
    for (const instruction of [lineUp, takeoff, land]) {
      expect(issue(bravo, instruction)).toBe(bravo);
      expect(checkAction(bravo, G1, instruction.actions[0])).toBe("not-issued");
    }
  });
});

describe("revised stop and cancellation", () => {
  it("replaces all of G1 before 18, retaining only physical progress on Alpha", () => {
    const changed = accepted(parked, G2);
    expect(changed[0]).toEqual({ ...parked[0], retiredBy: "G2" });
    expect(changed[1].instruction.actions).toEqual([{ ...taxi, runway: "18" }, stop]);
    expect(changed[1].next).toBe(0);
    expect(checkAction(changed, G2, cross)).toBe("not-issued");
    expect(issue(changed, G3)).toBe(changed); // Still en route to the stop.
    const atStop = accepted(west, G2);
    expect(consume(changed, G2, { ...taxi, runway: "18" })[1]).toEqual(atStop[1]);
    expect(atStop[1].next).toBe(1);
    expect(checkAction(atStop, G2, stop)).toBe("restricted");
    expect(checkAction(atStop, G1, cross)).toBe("not-issued");
    expect(consume(atStop, G1, cross)).toBe(atStop);
    expect(issue(atStop, G1)).toBe(atStop);
    expect(issue(atStop, cancelG1)).toBe(atStop);
    const onward = accepted(atStop, G3);
    expect(onward[2].instruction.actions[0]).toEqual(cross);
    expect(checkAction(onward, G3, cross)).toBe("available");
    const clear = consume(onward, G3, cross);
    expect(issue(clear, G3)).toBe(clear);
    expect(checkAction(clear, G3, cross)).toBe("used");
  });

  it.each([G2, cancelG1])("keeps a separate Charlie restriction through $revision", change => {
    const restricted = accepted(west, holdCharlie);
    const result = accepted(restricted, change);
    expect(result[0].retiredBy).toBe(change.revision);
    expect(result[1]).toBe(restricted[1]);
    expect(readClearance(result, "restriction")).toEqual({
      status: "received", instruction: holdCharlie, acknowledged: true,
    });
    expect(checkAction(result, holdCharlie, holdCharlie.actions[0])).toBe("restricted");
    expect(issue(result, G1)).toBe(result);
    expect(acknowledge(result, G1)).toBe(result);
  });

  it.each(["blocked", "partial", "missed"] as const)("withholds both kinds of %s change until a fresh repeat", gap => {
    for (const change of [G2, cancelG1]) {
      const pending = issue(west, change);
      expect(checkAction(pending, G1, cross)).toBe("clarify");
      const lost = deliver(pending, change, gap);
      expect(lost[0]).toEqual({ ...west[0], retiredBy: change.revision });
      expect(lost[1]).toMatchObject({ delivery: gap, acknowledged: false, transmission: 1 });
      expect(readClearance(lost)).toEqual({ status: "clarify", prompt: "Ask the controller to say again." });
      expect(checkAction(lost, G1, cross)).toBe("clarify");
      expect(consume(lost, G1, cross)).toBe(lost);
      expect(issue(lost, G1)).toBe(lost);
      expect(issue(lost, change)).toBe(lost);
      expect(deliver(lost, G1, "received", 2)).toBe(lost);
      expect(deliver(lost, change, "received")).toBe(lost);
      expect(deliver(lost, change, "received", 3)).toBe(lost);
      expect(acknowledge(lost, G1)).toBe(lost);
      expect(acknowledge(lost, change)).toBe(lost);
      const repeat = deliver(lost, change, "received", 2);
      expect(readClearance(repeat)).toEqual(change === G2
        ? { status: "received", instruction: G2, acknowledged: false }
        : { status: "cancelled" });
      expect(checkAction(repeat, G1, cross)).toBe("not-issued");
      const confirmed = acknowledge(repeat, change);
      expect(consume(confirmed, change, cross)).toBe(confirmed);
      expect(west[0].retiredBy).toBeNull();
      expect(lost[1].delivery).toBe(gap);
    }
  });

  it("retires G1 before a competing action at tick 600, including on a retry from 599", () => {
    const model: Model<ClearanceLedger, never, "use" | "amend" | "gap"> = {
      ...fixture, tick: 599, world: west,
      schedule: [
        { tick: 600, id: "cross", phase: "normal", event: "use" },
        { tick: 600, id: "g2", phase: "withdraw", event: "amend" },
        { tick: 600, id: "radio", phase: "receive", event: "gap" },
      ],
      change(world, action) {
        if (action.source === "model") {
          if (action.event === "amend") return { world: issue(world, G2) };
          if (action.event === "use") return { world: consume(world, G1, cross) };
          return { world: deliver(world, G2, "blocked") };
        }
        return { world, suspend: checkAction(world, G1, cross) === "clarify" };
      },
    };
    const before = createSession("M", model);
    const original = step(before);
    const retry = step(fork(original, checkpoint(before)!)!);
    expect(retry.branch).toBe(1);
    for (const session of [original, retry]) {
      expect(session).toMatchObject({ tick: 600, reason: "conflict" });
      expect(session.world).toMatchObject([
        { retiredBy: "G2", next: 1 }, { delivery: "blocked", acknowledged: false },
      ]);
      expect(readClearance(session.world!).status).toBe("clarify");
    }
    expect(readClearance(before.world!).status).toBe("received");
  });
});

describe("isolated Tower actions", () => {
  it.each([lineUp, takeoff, land])("requires the exact $revision term once", instruction => {
    const state = accepted([], instruction);
    const [action] = instruction.actions;
    expect(checkAction(state, instruction, action)).toBe("available");
    for (const kind of ["taxi", "cross", "holdShort", "lineUpAndWait", "takeoff", "land"] as const) {
      if (kind !== action.kind) expect(consume(state, instruction, { ...action, kind })).toBe(state);
    }
    expect(consume(state, instruction, { ...action, runway: "27R" })).toBe(state);
    const used = consume(state, instruction, action);
    expect(checkAction(used, instruction, action)).toBe("used");
    expect(issue(used, instruction)).toBe(used);
    expect(consume(used, instruction, action)).toBe(used);
  });
});

describe("a separate post-crossing amendment", () => {
  const { charlieStop } = clearances;
  const clear = consume(west, G1, cross);
  const pose = { eastM: 100, northM: -260, headingTrueDeg: 90, speedMps: 4 };
  const fork: ClearanceAction = { kind: "taxi", runway: "27", at: "A", from: "clear", limit: "east" };
  const charlie: ClearanceAction = { kind: "taxi", runway: "27", at: "C", from: "east", limit: "c" };

  it("requires both the consumed crossing on G1 and an independent physical observation", () => {
    for (const state of [parked, west, accepted(west, G2), consume(clear, G1, G1.actions[2])]) {
      expect(issue(state, charlieStop, pose)).toBe(state);
    }
    expect(issue(clear, charlieStop)).toBe(clear);
    expect(issue(clear, charlieStop, pose)).toHaveLength(2);
    expect(issue(clear, G2)).toBe(clear);
  });

  it.each([
    { eastM: 66.2 }, { eastM: 70 }, { eastM: 99.99 }, { eastM: 252.8 }, { eastM: 278, speedMps: 0 },
    { eastM: 280 }, { eastM: 300 }, { eastM: Infinity }, { headingTrueDeg: 270 }, { headingTrueDeg: 89 },
    { northM: -259 }, { speedMps: 4.1 }, { speedMps: -1 }, { speedMps: NaN },
  ])("withholds a turn for unsafe or unsupported evidence %o", patch => {
    expect(issue(clear, charlieStop, { ...pose, ...patch })).toBe(clear);
  });

  it("protects the nose, five seconds of notice, a sample and braking before the 280 m turn", () => {
    // 252.79 + 2 + 20 + 0.20 + 5 = 279.99 m. Exactly 280 is too late.
    expect(issue(clear, charlieStop, { ...pose, eastM: 252.79 })).toHaveLength(2);
    expect(issue(clear, charlieStop, { ...pose, speedMps: 0, eastM: 277.99 })).toHaveLength(2);
  });

  it("retires Bravo even if unheard. Only the new Alpha fork, Charlie and stop remain after repair", () => {
    const previous = accepted(clear, holdCharlie);
    const changed = issue(previous, charlieStop, pose);
    expect(changed[1]).toBe(previous[1]);
    expect(changed[0]).toMatchObject({ next: 2, retiredBy: "charlieStop" });
    const blocked = deliver(changed, charlieStop, "blocked");
    expect(checkAction(blocked, G1, G1.actions[2])).toBe("clarify");
    const heard = deliver(blocked, charlieStop, "received", 2);
    expect(checkAction(heard, charlieStop, fork)).toBe("readback");
    const amended = acknowledge(heard, charlieStop);
    expect(checkAction(amended, charlieStop, charlie)).toBe("out-of-order");
    const turn = consume(amended, charlieStop, fork);
    expect(checkAction(turn, charlieStop, charlie)).toBe("available");
    const stopped = consume(turn, charlieStop, charlie);
    expect(checkAction(stopped, charlieStop, charlieStop.actions[2])).toBe("restricted");
    for (const state of [amended, turn, stopped]) {
      for (const action of [cross, G1.actions[2], G1.actions[3]]) {
        expect(checkAction(state, G1, action)).toBe("not-issued");
        expect(checkAction(state, charlieStop, action)).toBe("not-issued");
      }
      expect(issue(state, G1)).toBe(state);
      expect(issue(state, G3)).toBe(state);
    }
  });
});
