import { describe, expect, it } from "vitest";

import { readbacks } from "../readback";
import { parseCall } from "./calls";
import { G1, G2, acknowledge, clearances, consume, deliver, issue, readClearance } from "./clearances";
import { compareReadback, readbackFields, type ReadbackProgress, type ReadbackTurn } from "./readback";

const address = { revision: "G1", station: "Alder Bend Ground", channelKHz: 121700 };
const ledger = deliver(issue([], G1), G1, "received");
const partial = "Runway 27 via Alpha, cross 18 on Alpha, Bravo, Skyhawk 734KT.";
const hold = "Hold short of Runway 27, Skyhawk 734KT.";
const route = "Runway 27 via Alpha, cross 18 on Alpha, Bravo, hold short of runway 27";
const complete = route + ", N734KT.";
const revised = "Alpha, hold short of Runway 18, Skyhawk 734KT.";

function reply(text: string, progress?: ReadbackProgress | null) {
  return compareReadback(ledger, { ...address, text }, progress);
}

describe("Alder Bend Ground, N734KT, 121.700", () => {
  it("asks for the omitted stop, keeps both replies and leaves the crossing unused", () => {
    const first = reply(partial);
    expect(first.outcome).toBe("repair");
    expect(first.prompt).toBe("Skyhawk 734KT, read back hold short instruction.");
    expect(first.attempt.fields.map(f => [f.field, f.status])).toEqual([
      ["aircraft", "equivalent"], ["runway", "equivalent"], ["taxiway", "equivalent"],
      ["cross", "equivalent"], ["holdShort", "missing"],
    ]);
    expect(first.ledger).toBe(ledger);
    const repaired = compareReadback(first.ledger, { ...address, text: hold }, first.progress);
    expect(repaired).toMatchObject({ outcome: "matched", prompt: null, progress: null });
    expect(repaired.ledger).toEqual([{ ...ledger[0], acknowledged: true, next: 0 }]);
    expect([first, repaired].map(result => result.attempt.call.text)).toEqual([partial, hold]);
    const crossing = first.attempt.fields.find(field => field.field === "cross")!.spans[0];
    expect(partial.slice(crossing.start, crossing.end)).toBe("cross 18 on Alpha");
    expect(first.attempt.fields.at(-1)).toMatchObject({ field: "holdShort", status: "missing", spans: [] });
    expect(repaired.attempt.fields.at(-1)).toMatchObject({ field: "holdShort", status: "equivalent" });
    expect(compareReadback(repaired.ledger, { ...address, text: complete }).outcome).toBe("withheld");
  });

  it.each([
    complete,
    "Skyhawk 734KT, Runway 27, taxi via Alpha, Bravo. Cross Runway 18 at Alpha. Hold short of Runway 27.",
    "Alder Bend Ground, 27 via A B cross 18 at A hold short 27 on B N734KT",
    "Ground Skyhawk seven three four kilo tango runway two seven via Alpha and Bravo, crossing runway one eight on Alpha, holding short of two seven",
  ])("accepts a complete addressed turn in either scripted order · %s", text => {
    expect(reply(text)).toMatchObject({ outcome: "matched", ledger: [{ acknowledged: true, next: 0 }] });
  });

  it("retains both spans of a clear self-correction", () => {
    const text = complete.replace("hold short of runway 27", "hold short 26, correction 27");
    const result = reply(text);
    expect(result.outcome).toBe("matched");
    expect(result.attempt.call.fields.filter(f => f.kind === "holdShort")
      .map(f => [text.slice(f.start, f.end), !!f.superseded])).toEqual([["hold short 26", true], ["27", false]]);
    expect(result.attempt.fields.at(-1)?.spans).toMatchObject([{ value: "27" }]);
  });

  it.each([
    ["Runway 27", "Runway 26", "runway", "conflicting"],
    ["Runway 27", "Runway 27R", "runway", "conflicting"],
    ["cross 18", "cross 19", "cross", "conflicting"],
    ["cross 18 on Alpha", "cross 18", "cross", "missing"],
    ["cross 18 on Alpha", "cross 18 on Charlie", "cross", "conflicting"],
    ["Bravo", "Charlie", "taxiway", "conflicting"],
    ["runway 27", "runway 26", "holdShort", "conflicting"],
    ["runway 27", "runway 27 on Alpha", "holdShort", "conflicting"],
    ["runway 27", "runway 27 on Charlie, correction 27", "holdShort", "uncertain"],
    ["N734KT", "N743KT", "aircraft", "conflicting"],
    ["N734KT", "KT", "aircraft", "uncertain"],
    ["N734KT", "", "aircraft", "missing"],
  ])("keeps evidence when %s changes to %s", (original, changed, field, status) => {
    const result = reply(complete.replace(original, changed));
    expect(result.attempt.fields).toContainEqual(expect.objectContaining({ field, status }));
    expect(result.ledger).toBe(ledger);
    expect(result.prompt ?? "").not.toMatch(/27|18|Alpha|Bravo/);
  });

  it("repairs a stated wrong location with an explicit replacement", () => {
    const first = reply(complete.replace("on Alpha", "on Charlie"));
    expect(first.prompt).toBe("Skyhawk 734KT, read back crossing and location.");
    expect(reply("Cross 18 at Alpha, N734KT", first.progress).outcome).toBe("matched");
    const corrected = complete.replace("on Alpha", "on Charlie, correction cross 18 at Alpha");
    expect(reply(corrected).outcome).toBe("matched");
  });

  it("allows a list of taxiways but questions an explicit crossing after Bravo", () => {
    const list = "Runway 27 via Alpha Bravo, cross 18 at Alpha, hold short 27, N734KT";
    expect(reply(list).outcome).toBe("matched");
    expect(reply(complete.replace("Bravo", "then Bravo")).outcome).toBe("matched");
    for (const join of ["then", "and then"]) {
      const result = reply(list.replace("cross", join + " cross"));
      expect(result.outcome).toBe("repair");
      expect(result.attempt.fields).toContainEqual(expect.objectContaining({ field: "order", status: "conflicting" }));
      expect(result.progress).toBeNull();
    }
  });

  it.each([
    "Runway 27 via Bravo Alpha, cross 18 at Alpha, hold short 27, N734KT",
    "Runway 27 cross 18 at Alpha, via Alpha Bravo, hold short 27, N734KT",
    "Runway 27 via Alpha Bravo, hold short 27, cross 18 at Alpha, N734KT",
    "Runway 27 via Alpha Bravo, hold short 18 at Alpha, cross 27 at Bravo, N734KT",
    "Runway 27 via Alpha Bravo, cross 18 at Alpha, cross 27 at Bravo, N734KT",
    "Runway 27 via Alpha Bravo, hold short 18 at Alpha, hold short 27, N734KT",
    complete.replace("cross 18 on Alpha", "cross 18 at Alpha or Charlie"),
    complete.replace("hold short of runway 27", "hold short of runway 27 or 18"),
    complete.replace("on Alpha", "at Bravo correction 18"),
    complete.replace("on Alpha", "at"),
    complete.replace("on Alpha", "at the hangar"),
    complete.replace("hold short", "do not hold short"),
    complete.replace("hold short", "maybe hold short"),
    complete.replace("hold short", "cancel hold short"),
    complete.replace("N734KT", "N734KT or N743KT"),
    complete + " Correction.",
    complete + " Information Echo.",
    complete + " Squawk 0462.",
    complete + " West ramp.",
    complete + " Request taxi.",
    complete + " If able.",
    complete + "?",
    complete + " ".repeat(1001),
  ])("withholds acknowledgment for unsupported or contradictory wording · %s", text => {
    const result = reply(text);
    expect(result.ledger).toBe(ledger);
    expect(result.outcome).not.toBe("matched");
    expect(result.attempt.call.text).toEqual(text);
  });

  it("distinguishes unfamiliar words from a clear disagreement and keeps the repair open", () => {
    const first = reply(partial);
    const uncertain = reply("We'll stay this side, N734KT", first.progress);
    expect(uncertain).toMatchObject({ outcome: "clarify", prompt: "Skyhawk 734KT, say again." });
    expect(uncertain.attempt.fields).toContainEqual(expect.objectContaining({ field: "wording", status: "uncertain" }));
    expect(uncertain.attempt.fields.some(f => f.status === "conflicting")).toBe(false);
    expect(uncertain.ledger).toBe(ledger);
    expect(reply(hold, uncertain.progress).outcome).toBe("matched");
  });

  it.each([
    ["Alder Bend Ground, Skyhawk 734KT, say again", "repeat"],
    ["Repeat, N734KT", "repeat"], ["Unable, N734KT", "unable"], ["Stand by N734KT", "standby"],
    ["Should I cross 18, N734KT?", "clarify"], ["Don't say again, N734KT", "clarify"],
  ])("separates %s from a reply", (text, outcome) => {
    const first = reply(partial);
    const result = reply(text, first.progress);
    expect(result.outcome).toBe(outcome);
    expect(result.ledger).toBe(ledger);
    if (outcome === "repeat") expect(reply(hold, result.progress).outcome).toBe("matched");
  });

  it.each(["Stand by", "Say again", "Repeat", "Confirm"])(
    "reopens a disputed crossing even when the call starts with %s", cue => {
      const first = reply(partial);
      const disputed = reply(cue + ", cross 19 at Charlie, N734KT", first.progress);
      expect(disputed.outcome).toBe("clarify");
      expect(disputed.attempt.fields).toContainEqual(expect.objectContaining({ field: "cross", status: "conflicting" }));
      const missing = reply(hold, disputed.progress);
      expect(missing.ledger).toBe(ledger);
      expect(missing.prompt).toMatch(/crossing/);
      expect(reply("Cross 18 at Alpha, N734KT", missing.progress).outcome).toBe("matched");
    },
  );

  it("keeps a simple pause or another pilot's turn separate from our own disputed details", () => {
    const first = reply(partial);
    for (const text of ["Ground, stand by, N734KT", "Standby, N734KT", "Stand by, cross 19 at Charlie, N743KT"]) {
      const other = reply(text, first.progress);
      expect(other.outcome).toBe(text.includes("743KT") ? "other" : "standby");
      expect(reply(hold, other.progress).outcome).toBe("matched");
    }
    const uncertain = reply("Stand by, cross 19 at Charlie, KT", first.progress);
    expect(reply(hold, uncertain.progress).ledger).toBe(ledger);
  });

  it.each(["Stand by, say again", "Stand by?", "Verify, repeat", "Correction, stand by"])(
    "keeps ambiguous control words open for clarification · %s", request => {
      expect(reply(request + ", N734KT").outcome).toBe("clarify");
    },
  );

  it("does not settle an amended stop after disputing the route during a pause", () => {
    const amended = deliver(issue(ledger, G2), G2, "received");
    const current = { ...address, revision: "G2" };
    const first = compareReadback(amended, { ...current, text: "Alpha, N734KT" });
    const disputed = compareReadback(amended, { ...current, text: "Stand by, Bravo N734KT" }, first.progress);
    expect(disputed.outcome).toBe("clarify");
    const missing = compareReadback(amended, { ...current, text: "Hold short of 18, N734KT" }, disputed.progress);
    expect(missing.ledger).toBe(amended);
    expect(missing.prompt).toMatch(/taxi route/);
  });

  it.each([
    "Unable to cross, N734KT", "Cancel, N734KT", "Negative, N734KT",
    "Ground, unable", "Negative", "Cancel taxi", "We can't do that", "Unable, KT", "Disregard, N734KT, N743KT",
  ])(
    "does not silently reuse a route after %s", text => {
      const interrupted = reply(text, reply(partial).progress);
      expect(interrupted.progress).toBeNull();
      expect(interrupted.ledger).toBe(ledger);
      expect(reply(hold, interrupted.progress).ledger).toBe(ledger);
    },
  );

  it.each([
    ["Tower, unable, N734KT", "other"], ["Ground, cancel taxi, N743KT", "other"],
    ["Tower, Tower, unable", "other"], ["Ground, unable N743KT, N743KT", "other"],
    ["Say again, N734KT", "repeat"], ["Ground, say again", "clarify"],
  ])("keeps the learner's own details through %s", (text, outcome) => {
    const first = reply(partial);
    const next = reply(text, first.progress);
    expect(next.outcome).toBe(outcome);
    expect(next.progress).toBe(first.progress);
    expect(next.ledger).toBe(ledger);
    expect(reply(hold, next.progress).outcome).toBe("matched");
  });

  it.each(["27", "27 left", "09", "9 right"])("reopens a stop after a proposed crossing of %s, retaining the taxi route", runway => {
    const first = reply("Runway 27 via Alpha Bravo, hold short 27, N734KT");
    const dispute = reply("Correction, cross " + runway + " on Bravo, N734KT", first.progress);
    const crossing = reply("Cross 18 on Alpha, N734KT", dispute.progress);
    expect(crossing.ledger).toBe(ledger);
    expect(crossing.prompt).toMatch(/hold short/);
    expect(reply(hold, crossing.progress).outcome).toBe("matched");
  });

  it("uses only active actions to dispute a crossing, including an unassigned side", () => {
    const first = reply(partial);
    const dispute = reply("Hold short of 18R, N734KT", first.progress);
    expect(reply(hold, dispute.progress).ledger).toBe(ledger);
    const corrected = reply("Hold short 18, correction 27, N734KT", first.progress);
    expect(corrected.outcome).toBe("matched");
    const unrelated = reply("Hold short 26, N734KT", first.progress);
    expect(reply(hold, unrelated.progress).outcome).toBe("matched");
  });

  it("disputes an action on the same pavement without accepting the reciprocal as a readback", () => {
    const dispute = reply("Hold short 36 at Alpha, N734KT", reply(partial).progress);
    const next = reply(hold, dispute.progress);
    expect(next.ledger).toBe(ledger);
    expect(next.prompt).toMatch(/crossing and location/);
    expect(reply("Cross 36 at Alpha, N734KT", next.progress).ledger).toBe(ledger);
    expect(reply("Cross 18 at Alpha, N734KT", next.progress).outcome).toBe("matched");
    expect(reply(complete.replace("of runway 27", "of runway 09")).ledger).toBe(ledger);
  });

  it.each(["one eight Romeo", "18 Lima", "eighteen"])(
    "keeps the crossing in doubt when the runway in a new hold cannot be identified · %s", runway => {
      const disputed = reply("Hold short runway " + runway + ", N734KT", reply(partial).progress);
      expect(disputed.outcome).toBe("clarify");
      expect(disputed.attempt.call.issues).toContainEqual(expect.objectContaining({ kind: "holdShort" }));
      const next = reply(hold, disputed.progress);
      expect(next.ledger).toBe(ledger);
      expect(next.prompt).toMatch(/crossing and location/);
      expect(reply("Cross 18 on Alpha, N734KT", next.progress).outcome).toBe("matched");
    },
  );

  it("rechecks a stop after an unrecognized crossing without guessing the runway", () => {
    const prior = reply("Runway 27 via Alpha Bravo, hold short 27, N734KT");
    const disputed = reply("Cross runway two seven Lima, N734KT", prior.progress);
    expect(disputed.outcome).toBe("clarify");
    expect(disputed.attempt.call.issues).toContainEqual(expect.objectContaining({ kind: "cross" }));
    const next = reply("Cross 18 on Alpha, N734KT", disputed.progress);
    expect(next.ledger).toBe(ledger);
    expect(next.prompt).toMatch(/hold short/);
    expect(reply(hold, next.progress).outcome).toBe("matched");
  });
});

describe("credit belongs to one received turn", () => {
  it.each<Partial<ReadbackTurn>>([
    { text: partial.replace("734KT", "743KT") }, { text: partial.replace("734KT", "KT") },
    { text: "Birch Ground, " + partial }, { text: "Tower, " + partial },
    { text: partial + " Squawk 0462." }, { text: partial + " Information Echo." },
    { text: partial + " Maybe." }, { text: partial + "?" },
    { station: "Alder Bend Tower" }, { channelKHz: 119850 }, { channelKHz: 121.7 },
    { revision: "G2" }, { transmission: 2 },
  ])("carries nothing from %o", changes => {
    const first = compareReadback(ledger, { ...address, text: partial, ...changes });
    expect(first.ledger).toBe(ledger);
    expect(first.progress).toBeNull();
    expect(reply(hold, first.progress).ledger).toBe(ledger);
  });

  it("cannot borrow an earlier attempt or overwrite a disputed detail by omission", () => {
    const first = reply(partial);
    const newLedger = deliver(issue([], G1), G1, "received");
    expect(compareReadback(newLedger, { ...address, text: hold }, first.progress).ledger).toBe(newLedger);
    const conflict = reply("Runway 26, N734KT", first.progress);
    expect(reply(hold, conflict.progress).ledger).toBe(ledger);
    const other = reply(hold.replace("734KT", "743KT"), first.progress);
    expect(other).toMatchObject({ outcome: "other", prompt: null, ledger });
    expect(reply(hold, other.progress).outcome).toBe("matched");
    const snapshot = structuredClone({ ledger, progress: first.progress });
    expect(compareReadback(snapshot.ledger, { ...address, text: hold }, snapshot.progress).outcome).toBe("matched");
  });

  it("compares the same words against G1 and G2 without inheriting G1 details", () => {
    const amended = deliver(issue(ledger, G2), G2, "received");
    const current = { ...address, revision: "G2" };
    const first = reply(partial);
    expect(compareReadback(amended, { ...address, text: revised }).outcome).toBe("withheld");
    const old = compareReadback(amended, { ...current, text: complete }, first.progress);
    expect(old.ledger).toBe(amended);
    expect(old.attempt.fields).toContainEqual(expect.objectContaining({ field: "cross", status: "conflicting" }));
    expect(old.progress).toBeNull();
    const missing = compareReadback(amended, { ...current, text: "Hold short 18 N734KT" }, first.progress);
    expect(missing.outcome).toBe("repair");
    const resolved = compareReadback(amended, { ...current, text: revised });
    expect(resolved.outcome).toBe("matched");
    expect(resolved.ledger).toEqual([amended[0], { ...amended[1], acknowledged: true }]);
    expect(readClearance(resolved.ledger)).toMatchObject({ instruction: G2, acknowledged: true });
  });

  it.each(["blocked", "partial", "missed"] as const)("withholds the answer to a %s change", gap => {
    const amended = issue(ledger, G2);
    const lost = deliver(amended, G2, gap);
    const first = reply(partial);
    const guess = { ...address, revision: "G2", text: revised };
    for (const state of [amended, lost]) {
      const attempt = compareReadback(state, guess, first.progress);
      expect(attempt).toMatchObject({
        outcome: "withheld", prompt: null, progress: null, attempt: { fields: [] },
      });
      expect(attempt.ledger).toBe(state);
    }
    const repeat = compareReadback(lost, { ...address, text: "Ground, N734KT, say again" });
    expect(repeat).toMatchObject({ outcome: "repeat", prompt: null, ledger: lost });
    const heard = deliver(lost, G2, "received", 2);
    expect(compareReadback(heard, guess).outcome).toBe("withheld");
    expect(compareReadback(heard, { ...guess, transmission: 2 }).outcome).toBe("matched");
  });

  it("does not acknowledge a cancellation or an absent instruction", () => {
    const cancelled = deliver(issue(ledger, clearances.cancelG1), clearances.cancelG1, "received");
    for (const state of [[], cancelled]) {
      expect(compareReadback(state, { ...address, text: complete })).toMatchObject({
        ledger: state, outcome: "withheld", progress: null, prompt: null, attempt: { fields: [] },
      });
    }
  });
});

describe("the original independent radio examples, evidence only", () => {
  function inspect(index: number, text: string) {
    const reference = parseCall(readbacks[index].controller, "controller");
    return readbackFields(reference.fields, parseCall(text));
  }

  it("recognizes each complete script without creating a clearance", () => {
    readbacks.forEach(({ reply }, index) => {
      const fields = inspect(index, reply);
      expect(fields.length).toBeGreaterThan(1);
      for (const field of fields) expect(field.status).toBe("equivalent");
    });
  });

  it.each([
    [0, "Holding short of runway two eight right, Cessna two four six Sierra Papa", "holdShort", "equivalent"],
    [0, "Holding short 28L N246SP", "holdShort", "conflicting"],
    [0, "Hold short 28L, correction 28R, N246SP", "holdShort", "equivalent"],
    [0, "Hold short 28 N246SP", "holdShort", "missing"],
    [0, "Runway 28R, N246SP", "holdShort", "missing"],
    [0, "Runway 28R, N246SP", "runway", "equivalent"],
    [0, "Hold short 28R N264SP", "aircraft", "conflicting"],
    [0, "Hold short 28L or 28R N246SP", "wording", "uncertain"],
    [0, "We'll stay this side, N246SP", "wording", "uncertain"],
    [1, "Left heading 008, N264SP", "heading", "conflicting"],
    [1, "Right heading 080, N264SP", "heading", "conflicting"],
    [1, "Descend and maintain four thousand, N264SP", "altitude", "conflicting"],
    [2, "Monitor Birch Tower 118.65 N628KA", "frequency", "conflicting"],
    [2, "Contact Birch Ground 118.650 N628KA", "frequency", "conflicting"],
    [3, "Squawk 0264 N426SP", "squawk", "conflicting"],
    [3, "Squawk 462 N426SP", "wording", "uncertain"],
  ] as const)("keeps action, object, side and units together · %s %s", (index, text, field, status) => {
    expect(inspect(index, text)).toContainEqual(expect.objectContaining({ field, status }));
  });
});

describe("the West stop and the Charlie fork are separate branches", () => {
  const { G3, charlieStop } = clearances;
  const west = consume(acknowledge(ledger, G1), G1, G1.actions[0]);
  const stopped = acknowledge(deliver(issue(west, G2), G2, "received"), G2);
  const continuation = deliver(issue(stopped, G3), G3, "received");
  const clear = consume(west, G1, G1.actions[1]);
  const changed = issue(clear, charlieStop, { eastM: 100, northM: -260, headingTrueDeg: 90, speedMps: 4 });
  const charlie = deliver(changed, charlieStop, "received");

  it.each(["named", "reciprocal"])("disputes only received restrictions on the active revision · %s end", end => {
    for (const [pending, script, number, reciprocal, route] of [
      [issue(west, G2), G2, "18", "36", "Alpha"],
      [changed, charlieStop, "27", "09", "Alpha Charlie"],
    ] as const) {
      const stop = { ...script, text: "Hold short " + number + ", N734KT" };
      const cross = { ...script, text: "Cross " + (end === "named" ? number : reciprocal) + ", N734KT" };
      const unheard = deliver(pending, script, "partial");
      expect(compareReadback(unheard, cross)).toMatchObject({ outcome: "withheld", prompt: null, progress: null });
      const current = deliver(pending, script, "received");
      const first = compareReadback(current, stop);
      const disputed = compareReadback(current, cross, first.progress);
      const routeOnly = compareReadback(current, { ...script, text: route + ", N734KT" }, disputed.progress);
      expect(routeOnly.ledger).toBe(current);
      expect(routeOnly.prompt).toMatch(/hold short/);
      expect(compareReadback(current, stop, routeOnly.progress).outcome).toBe("matched");
    }
    const cross = { ...G3, text: "Cross 18 at Alpha, N734KT" };
    const first = compareReadback(continuation, cross);
    const text = end === "named" ? "Hold short 18, N734KT" : "Hold short 36, N734KT";
    const changedStop = compareReadback(continuation, { ...G3, text }, first.progress);
    const corrected = compareReadback(continuation, { ...G3, text: "Alpha Bravo, hold short 27, N734KT" }, changedStop.progress);
    expect(corrected.ledger).toBe(continuation);
    expect(corrected.prompt).toMatch(/crossing/);
    expect(compareReadback(continuation, cross, corrected.progress).outcome).toBe("matched");
  });

  it("requires the new crossing on Alpha and a distinct stop on Bravo", () => {
    const incomplete = compareReadback(continuation, { ...G3, text: "Via Alpha Bravo, hold short of 27 at Bravo, N734KT" });
    expect(incomplete.prompt).toMatch(/crossing and location/);
    expect(compareReadback(continuation, { ...G3, text: "Cross 18 at Alpha, N734KT" }, incomplete.progress).outcome)
      .toBe("matched");
    const text = "Cross Runway 18 at Alpha, taxi via Alpha, Bravo, hold short of 27 at Bravo, N734KT";
    expect(compareReadback(continuation, { ...G3, text }).outcome).toBe("matched");
    for (const wrong of ["at Charlie", "at Alpha"]) {
      expect(compareReadback(continuation, { ...G3, text: text.replace("at Bravo", wrong) }).outcome).toBe("repair");
    }
    expect(compareReadback(continuation, { ...G3, text: revised }).ledger).toBe(continuation);
  });

  it("rejects a stale or ambiguous route and a hold at the wrong turn", () => {
    for (const text of [
      complete, "Alpha Bravo, hold short of 27, N734KT", "Alpha Charlie, hold short of 27 at Bravo, N734KT",
      "Alpha or Charlie, hold short of 27, N734KT", "Charlie, hold short of 27, N734KT",
      "Alpha Charlie, cross 18 at Alpha, hold short of 27 at Charlie, N734KT",
    ]) expect(compareReadback(charlie, { ...charlieStop, text }).ledger).toBe(charlie);
    for (const at of ["", " at Charlie"]) {
      const text = "Via Alpha, Charlie, hold short of 27" + at + ", N734KT";
      expect(compareReadback(charlie, { ...charlieStop, text }).outcome).toBe("matched");
      expect(compareReadback(continuation, { ...G3, text }).ledger).toBe(continuation);
      expect(compareReadback(changed, { ...charlieStop, text }).outcome).toBe("withheld");
    }
  });
});
