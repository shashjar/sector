import { afterEach, describe, expect, it, vi } from "vitest";

import { G1 } from "./clearances";
import { contactReadbacks, observeContact, startContact, type ContactCommand, type ContactSession } from "./firstContact";
import { checkpoint, exit, fork, frame, pause, reset, resume, step, submit } from "./session";

const request = "Alder Bend Ground, Skyhawk 734KT, request taxi.";
const position = "West ramp, Skyhawk 734KT.";
const direct = "Alder Bend Ground, Skyhawk 734KT, West ramp, request taxi.";
const partial = "Runway 27 via Alpha, cross 18 on Alpha, Bravo, Skyhawk 734KT.";
const repair = "Hold short of Runway 27, Skyhawk 734KT.";
const full = "Runway 27 via Alpha, cross 18 on Alpha, Bravo, hold short 27, N734KT.";
const repeat = "Ground, N734KT, say again.";
const ground = "Skyhawk 734KT, Runway 27, taxi via Alpha, Bravo. Cross Runway 18 at Alpha. Hold short of Runway 27.";
const ask = "Skyhawk 734KT, say position.";
const missing = "Skyhawk 734KT, read back hold short instruction.";

const seat = (session: ContactSession) => observeContact(session.world!);
const last = (session: ContactSession) => seat(session).journal.at(-1)?.text;

function advance(session: ContactSession, count: number): ContactSession {
  let current = resume(session, 0);
  for (let i = 0; i < count; i++) current = frame(current, current.anchor / 1000 + 50);
  return current;
}

function queue(session: ContactSession, text: string, turn = seat(session).turn) {
  const running = resume(session, 0);
  const result = submit(running, running.ticket, { kind: "call", turn, text });
  if (!result.session) throw new Error(result.error);
  return result.session;
}

function exchange(session: ContactSession, text: string) {
  const committed = advance(queue(session, text), 1);
  return seat(committed).pending ? advance(committed, 19) : committed;
}

describe("the parked fixture at West ramp", () => {
  it("shows what the unfamiliar Bravo reply reopened, retaining the crossing and the later hold", () => {
    const natural = "We’ll stop on Bravo before the paint for 27, Skyhawk 734KT.";
    const turns = [direct, partial, natural, repair, full].reduce(exchange, startContact("R"));
    const replies = contactReadbacks(seat(turns));
    expect(replies.map(r => [r.tick, r.text, r.ground?.tick, r.ground?.text, r.open, r.reopened])).toEqual([
      [21, partial, 40, missing, ["holdShort"], []],
      [41, natural, 60, "Skyhawk 734KT, say again.", ["runway", "taxiway", "holdShort"], ["runway", "taxiway"]],
      [61, repair, 80, "Skyhawk 734KT, verify departure runway.", ["runway", "taxiway"], []],
      [81, full, undefined, undefined, [], []],
    ]);
    expect(replies.map(r => r.outcome)).toEqual(["repair", "clarify", "repair", "matched"]);
    expect(JSON.stringify(replies)).not.toMatch(/ledger|receipt|G1|confirmed/);
  });

  it("binds a disputed detail to the actual reply, never an earlier or pending one", () => {
    const prior = [direct, partial, repeat].reduce(exchange, startContact("R"));
    const pending = advance(queue(prior, "Stand by, cross 19 on Charlie, N734KT."), 19);
    const before = contactReadbacks(seat(pending));
    expect(before).toHaveLength(2);
    expect(before[1].ground).toBeUndefined();
    expect(before[1].open).toBeUndefined();
    expect(before[1].reopened).toEqual([]);
    expect(JSON.stringify(before)).not.toContain("Skyhawk 734KT, say again.");
    const heard = advance(pending, 1);
    const after = contactReadbacks(seat(exchange(heard, repair)));
    expect(after[1]).toMatchObject({ ground: { turn: 4, tick: 80 }, reopened: ["cross"] });
    expect(after[2]).toMatchObject({ open: ["cross"], reopened: [] });
    expect(contactReadbacks(seat(pending))).toEqual(before);
  });

  it("distinguishes a clarification that leaves the route intact and withholds non-attempts", () => {
    const words = "We’ll stay this side, N734KT.";
    const none = [direct, repeat, "N734KT", "Stand by, N734KT.", "Cross 19 at Bravo, Skyhawk 743KT.", words]
      .reduce(exchange, startContact("R"));
    expect(contactReadbacks(seat(none))).toEqual([]);
    const repaired = [partial, words, repair].reduce(exchange, none);
    expect(contactReadbacks(seat(repaired))).toMatchObject([
      { text: partial, outcome: "repair", open: ["holdShort"] },
      { text: words, outcome: "clarify", open: ["holdShort"], reopened: [] },
      { text: repair, outcome: "matched", open: [] },
    ]);
  });

  it("doesn’t attribute an earlier unidentified dispute to the next pilot reply", () => {
    const ending = [direct, partial, "Cross 19 on Charlie.", repair].reduce(exchange, startContact("R"));
    expect(contactReadbacks(seat(ending))).toMatchObject([
      { text: partial, open: ["holdShort"], reopened: [], interruptedBy: { tick: 41, text: "Cross 19 on Charlie." } },
      { text: repair, open: ["runway", "taxiway", "cross"], reopened: [] },
    ]);
  });

  it("explains a withdrawn readback only once Ground has replied to the intervening call", () => {
    const first = [direct, partial].reduce(exchange, startContact("R"));
    const pending = advance(queue(first, "Ground, unable."), 19);
    const before = contactReadbacks(seat(pending));
    expect(before).toHaveLength(1);
    expect(before[0].interruptedBy).toBeUndefined();
    const heard = advance(pending, 1);
    const settled = [repeat, "Ground, unable.", full].reduce(exchange, heard);
    const after = contactReadbacks(seat(settled));
    expect(after).toHaveLength(2);
    expect(after[0].interruptedBy).toEqual({ tick: 41, text: "Ground, unable." });
    expect(after[1].interruptedBy).toBeUndefined();
    expect(before[0].interruptedBy).toBeUndefined();
    expect(contactReadbacks(seat(heard))).toEqual(after.slice(0, 1));
    const noAttempt = [direct, "Ground, unable."].reduce(exchange, startContact("R"));
    expect(contactReadbacks(seat(noAttempt))).toEqual([]);
  });

  it.each(["Ground, Skyhawk 743KT, unable.", "Tower, Tower, unable.", "Ground, unable N743KT, N743KT."])(
    "keeps a repeat or a refusal from elsewhere separate · %s", text => {
      const turns = [direct, partial, text, repeat, repair].reduce(exchange, startContact("R"));
      const replies = contactReadbacks(seat(turns));
      expect(replies.map(r => r.outcome)).toEqual(["repair", "matched"]);
      expect(replies.every(r => !r.interruptedBy)).toBe(true);
    },
  );

  it("requires a fresh crossing after an explicit contradiction, even once the hold is repaired", () => {
    const wrong = "Cross 19 on Alpha, Skyhawk 734KT.";
    const right = "Cross 18 on Alpha, Skyhawk 734KT.";
    const disputed = [direct, partial, wrong, repair].reduce(exchange, startContact("R"));
    expect(disputed.world!.ledger[0].acknowledged).toBe(false);
    const settled = exchange(disputed, right);
    expect(settled.world!.ledger[0].acknowledged).toBe(true);
    const replies = contactReadbacks(seat(settled));
    expect(replies[1].fields).toContainEqual(expect.objectContaining({ field: "cross", status: "conflicting" }));
    expect(replies.slice(1)).toMatchObject([
      { text: wrong, outcome: "repair", open: ["cross", "holdShort"], reopened: ["cross"] },
      { text: repair, outcome: "repair", open: ["cross"], reopened: [] },
      { text: right, outcome: "matched", open: [] },
    ]);
  });

  it("requests identification after an unidentified refusal and needs the route again", () => {
    const first = [direct, partial].reduce(exchange, startContact("R"));
    const disputed = exchange(first, "Ground, unable.");
    expect(last(disputed)).toBe("Say full aircraft identification.");
    const held = exchange(disputed, repair);
    expect(last(held)).toBe("Skyhawk 734KT, verify departure runway.");
    expect(held.world!.ledger).toBe(first.world!.ledger);
    expect(seat(held).phase).toBe("readback");
    const settled = exchange(held, partial);
    expect(seat(settled).phase).toBe("matched");
    expect(settled.world!.ledger).toMatchObject([{ acknowledged: true, next: 0 }]);
  });

  it("reopens the crossing when a later call asks to stop on its near side", () => {
    const stop = "Correction, hold short of Runway 18 at Alpha, Skyhawk 734KT.";
    const held = [direct, partial, stop, repair].reduce(exchange, startContact("R"));
    expect(held.world!.ledger[0].acknowledged).toBe(false);
    expect(last(held)).toBe("Skyhawk 734KT, read back crossing and location.");
    expect(contactReadbacks(seat(held)).slice(1)).toMatchObject([
      { text: stop, open: ["cross", "holdShort"], reopened: ["cross"] },
      { text: repair, open: ["cross"] },
    ]);
    const settled = exchange(held, "Cross Runway 18 at Alpha, Skyhawk 734KT.");
    expect(seat(settled).phase).toBe("matched");
    expect(settled.world!.ledger).toMatchObject([{ acknowledged: true, next: 0 }]);
  });

  it("keeps the four learner turns, missing hold and repair on the same G1", () => {
    const start = startContact("R");
    expect(start).toMatchObject({ status: "paused", tick: 0, pending: [], history: [] });
    expect(seat(start)).toMatchObject({
      position: "West ramp", callsign: "N734KT", station: "Alder Bend Ground", channelKHz: 121700,
      parkingBrake: true, transmitter: 1, speedMps: 0, turn: 0, phase: "request", pending: false,
      notice: null, journal: [], attempts: [],
    });
    const first = exchange(start, request);
    expect(first.world!.ledger).toEqual([]);
    expect(seat(first).phase).toBe("position");
    const second = exchange(first, position);
    expect(second.world!.ledger).toMatchObject([
      { instruction: G1, delivery: "received", acknowledged: false, next: 0 },
    ]);
    expect(seat(second).phase).toBe("readback");
    const third = exchange(second, partial);
    expect(third.world!.ledger).toBe(second.world!.ledger);
    expect(seat(third).attempts[0].attempt.fields.at(-1)).toMatchObject({ field: "holdShort", status: "missing" });
    const fourth = exchange(third, repair);
    expect(seat(fourth)).toMatchObject({
      pending: false, notice: null, phase: "matched", speedMps: 0, parkingBrake: true, turn: 4,
    });
    expect(seat(fourth).journal.map(line => [line.tick, line.turn, line.source, line.text])).toEqual([
      [1, 1, "pilot", request], [20, 1, "ground", ask],
      [21, 2, "pilot", position], [40, 2, "ground", ground],
      [41, 3, "pilot", partial], [60, 3, "ground", missing],
      [61, 4, "pilot", repair],
    ]);
    expect(seat(fourth).attempts.map(a => [a.tick, a.turn, a.revision, a.outcome, a.attempt.call.text]))
      .toEqual([[41, 3, "G1", "repair", partial], [61, 4, "G1", "matched", repair]]);
    expect(fourth.world!.ledger).toEqual([{ ...second.world!.ledger[0], acknowledged: true }]);
    expect(fourth.history.filter(e => e.tick === 40).map(e => [e.ordinal, e.kind]))
      .toEqual([[1, "issue"], [2, "received"]]);
    expect(exchange(fourth, request).world).toBe(fourth.world);
  });

  it("changes only the first response when position is included and withholds future words", () => {
    const queued = queue(startContact("R"), direct);
    expect(seat(queued).journal).toHaveLength(0);
    const sent = advance(queued, 1);
    expect(seat(sent)).toMatchObject({ phase: "request", pending: true, turn: 1 });
    const waiting = advance(sent, 18);
    expect(waiting.world).toBe(sent.world);
    expect(waiting.world!.ledger).toEqual([]);
    expect(JSON.stringify(seat(waiting))).not.toMatch(/Alpha|Bravo|Runway|hold short|G1|ledger|progress/i);
    const received = advance(waiting, 1);
    expect(last(received)).toBe(ground);
    expect(received.tick).toBe(20);
    expect(seat(received).pending).toBe(false);
    expect(seat(exchange(received, full)).phase).toBe("matched");
  });

  it.each([
    "Ground, N734KT, west ramp, taxi please",
    "Alder Bend Ground, Cessna seven three four kilo tango, requesting taxi from West ramp",
    "Ground, Skyhawk 734KT, East ramp, correction West ramp, request taxi",
  ])("supports a clean initial request · %s", text => {
    expect(last(exchange(startContact("R"), text))).toBe(ground);
  });

  it.each([
    direct.replace("734KT", "743KT"), direct.replace("734KT", "KT"),
    direct.replace("734KT", "743KT or 734KT"), direct.replace("Ground", "Tower"),
    direct.replace("Alder Bend", "Birch"), direct.replace("Alder Bend Ground, ", ""),
  ])("gives no invented response for a mismatched contact · %s", text => {
    const wrong = exchange(startContact("R"), text);
    expect(seat(wrong)).toMatchObject({ phase: "request", pending: false, notice: expect.stringContaining("No reply") });
    expect(seat(wrong).journal).toEqual([{ tick: 1, turn: 1, source: "pilot", text }]);
    expect(wrong.world!.ledger).toEqual([]);
    expect(seat(exchange(wrong, position)).phase).toBe("request");
    expect(last(exchange(wrong, direct))).toBe(ground);
  });

  it.each(["fuel farm", "West ramp or East ramp", "not West ramp", "Northwest ramp", "West ramp?", "East ramp"])(
    "checks %s instead of supplying West ramp or silently treating it as missing", place => {
      const wrong = exchange(startContact("R"), direct.replace("West ramp", place));
      expect(last(wrong)).toMatch(/verify position/);
      expect(last(wrong)).not.toBe(ask);
      expect(wrong.world!.ledger).toEqual([]);
      expect(last(exchange(wrong, direct))).toBe(ground);
    },
  );

  it("rejects unaddressed supplements without closing a valid position request", () => {
    const waiting = exchange(startContact("R"), request);
    for (const text of [position.replace("734KT", "743KT"), "Tower, " + position, "West ramp"]) {
      const other = exchange(waiting, text);
      expect(last(other)).toBe(text);
      expect(other.world!.ledger).toEqual([]);
      expect(last(exchange(other, position))).toBe(ground);
    }
    expect(last(exchange(waiting, repeat))).toBe(ask);
    expect(last(exchange(waiting, "Outside the hangar, N734KT"))).toContain("verify position");
  });

  it.each([
    "Ground N734KT West ramp", direct + " Cancel.", direct + " Cross 18.",
    direct + " Stand by.", direct + " Unable.", direct + " Say again.",
  ])("withholds the taxi route for an incomplete or contradictory call · %s", text => {
    const result = exchange(startContact("R"), text);
    expect(result.world!.ledger).toHaveLength(0);
    expect(seat(result).phase).not.toBe("readback");
  });

  it("requires a fresh request after the pilot cancels while Ground awaits position", () => {
    const waiting = exchange(startContact("R"), request);
    const cancelled = exchange(waiting, "Cancel my request, N734KT");
    expect(seat(cancelled).phase).toBe("request");
    expect(exchange(cancelled, position).world!.ledger).toEqual([]);
  });
});

describe("repair and interruption", () => {
  it("repeats G1 on request without reissuing it or accepting a previous draft", () => {
    const open = exchange(startContact("R"), direct);
    const first = exchange(open, partial);
    const again = exchange(first, repeat);
    expect(last(again)).toBe(ground);
    expect(again.history.filter(item => item.kind === "issue")).toHaveLength(1);
    expect(again.world!.ledger).toBe(open.world!.ledger);
    expect(submit(again, first.ticket, { kind: "call", text: repair, turn: 2 })).toEqual({ error: "stale" });
    const stale = advance(queue(again, repair, 2), 1);
    expect(stale.world).toBe(again.world);
    const fresh = exchange(stale, repair);
    expect(seat(fresh).attempts.map(a => a.outcome)).toEqual(["repair", "repeat", "matched"]);
    expect(seat(fresh).phase).toBe("matched");
  });

  it("retains the words and superseded number of a self-correction", () => {
    const text = full.replace("hold short 27", "hold short 26, correction 27");
    const done = exchange(exchange(startContact("R"), direct), text);
    const fields = seat(done).attempts[0].attempt.call.fields;
    expect(fields.filter(f => f.kind === "holdShort").map(f => [text.slice(f.start, f.end), !!f.superseded]))
      .toEqual([["hold short 26", true], ["27", false]]);
    expect(last(done)).toBe(text);
    expect(seat(done).phase).toBe("matched");
  });

  it("keeps a readback open for an unknown response, wrong speaker, standby or inability", () => {
    const first = exchange(exchange(startContact("R"), direct), partial);
    const unknown = exchange(first, "We'll stay this side, N734KT");
    expect(last(unknown)).toBe("Skyhawk 734KT, say again.");
    const wrongText = repair.replace("734KT", "743KT");
    const other = exchange(unknown, wrongText);
    expect(last(other)).toBe(wrongText);
    expect(seat(other).notice).toContain("No reply");
    const wait = exchange(other, "N734KT, stand by");
    expect(seat(wait).notice).toContain("Standing by");
    const unable = exchange(wait, "Unable to cross, N734KT");
    expect(last(unable)).toBe("Skyhawk 734KT, say intentions.");
    expect(seat(unable).attempts.map(a => a.outcome)).toEqual(["repair", "clarify", "other", "standby", "unable"]);
    expect(seat(exchange(unable, repair)).phase).toBe("readback");
    expect(seat(exchange(unable, full)).phase).toBe("matched");
    expect(unable.world!.ledger[0].acknowledged).toBe(false);
  });

  it.each(["typing", "hidden", "blur", "manual"] as const)("drops an uncommitted draft on %s", reason => {
    const draft = queue(startContact("R"), direct);
    const interrupted = pause(draft, reason);
    expect(frame(interrupted, 120_000)).toBe(interrupted);
    const later = advance(interrupted, 30);
    expect(seat(later)).toMatchObject({ turn: 0, pending: false, journal: [] });
    expect(later.history).toEqual([]);
    expect(submit(later, draft.ticket, { kind: "call", text: direct, turn: 0 })).toEqual({ error: "stale" });
    expect(last(exchange(later, direct))).toBe(ground);
  });

  it("preserves a scheduled turn across a stall and a deliberate single step", () => {
    const waiting = advance(queue(startContact("R"), direct), 19);
    const still = frame(waiting, 60_000);
    expect(still).toMatchObject({ status: "paused", reason: "lag", tick: 19 });
    expect(seat(still).pending).toBe(true);
    expect(still.world!.ledger).toHaveLength(0);
    const received = step(still);
    expect(received.tick).toBe(20);
    expect(last(received)).toBe(ground);
    expect(received.pending).toEqual([]);
    expect(seat(step(received)).journal).toHaveLength(2);
  });

  it("cannot answer an unheard message even with the next turn and the latest ticket", () => {
    const waiting = advance(queue(startContact("R"), direct), 19);
    const received = advance(queue(waiting, full), 1);
    expect(last(received)).toBe(ground);
    expect(seat(received).attempts).toHaveLength(0);
    expect(seat(received).journal).toHaveLength(2);
    expect(received.world!.ledger[0].acknowledged).toBe(false);
    expect(submit(received, waiting.ticket, { kind: "call", text: full, turn: 1 })).toEqual({ error: "stale" });
  });

  it("rejects a second command in the same tick, including a guessed future turn", () => {
    const wrong = direct.replace("734KT", "743KT");
    const queued = queue(startContact("R"), wrong);
    const rushed = advance(queue(queue(queued, direct), direct, 1), 1);
    expect(seat(rushed)).toMatchObject({ turn: 1, pending: false, phase: "request" });
    expect(seat(rushed).journal.map(message => message.text)).toEqual([wrong]);
    expect(rushed.pending).toHaveLength(0);
  });

  it("restores a clean paused attempt, never the old ticket or queued reply", () => {
    const start = startContact("R");
    const entry = checkpoint(start)!;
    const first = exchange(start, direct);
    const waiting = pause(advance(queue(first, partial), 1));
    const retry = fork(waiting, entry)!;
    expect(retry).toMatchObject({ status: "paused", branch: 1, tick: 0, pending: [], commands: [], history: [] });
    expect(seat(retry)).toEqual(seat(start));
    expect(submit(resume(retry, 0), waiting.ticket, { kind: "call", text: direct, turn: 0 }))
      .toEqual({ error: "stale" });
    const next = exchange(retry, request);
    expect(last(next)).toBe(ask);
    expect(next.world!.ledger).toHaveLength(0);
    expect(seat(waiting).journal.map(entry => entry.text)).toEqual([direct, ground, partial]);
    expect(seat(reset(waiting))).toEqual(seat(start));
  });

  it("resumes a checkpoint after a partial reply without losing its evidence", () => {
    const first = pause(exchange(exchange(startContact("R"), direct), partial));
    const retry = fork(first, checkpoint(first)!)!;
    expect(seat(exchange(retry, repair)).phase).toBe("matched");
    expect(seat(first).attempts.map(a => a.outcome)).toEqual(["repair"]);
  });
});

describe("bounded private session", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("ignores malformed drafts and invented controller commands", () => {
    const running = resume(startContact("R"), 0);
    for (const command of [
      null, {}, { kind: "issue", text: direct, turn: 0 }, { kind: "call", text: false, turn: 0 },
      { kind: "call", text: "  \n   ", turn: 0 }, { kind: "call", text: "a".repeat(1001), turn: 0 },
      { kind: "call", text: direct, turn: -1 }, { kind: "call", text: direct, turn: NaN },
    ]) {
      const queued = submit(running, running.ticket, command as ContactCommand).session!;
      expect(advance(queued, 1).world).toBe(running.world);
    }
  });

  it("settles the final pending reply, stops at 24 calls and preserves a final match", () => {
    let state = exchange(startContact("R"), direct);
    for (let i = 1; i < 23; i++) state = exchange(state, repeat);
    const pending = advance(queue(state, repeat), 1);
    expect(seat(pending)).toMatchObject({ turn: 24, pending: true });
    const ended = advance(pending, 19);
    expect(seat(ended)).toMatchObject({ phase: "ended", pending: false, turn: 24 });
    expect(seat(ended).journal).toHaveLength(48);
    expect(seat(ended).notice).toContain("24 calls");
    expect(exchange(ended, full).world).toBe(ended.world);
    expect(seat(exchange(state, full)).phase).toBe("matched");
  });

  it("needs no services or storage and clears private text on exit", () => {
    const contact = vi.fn(() => { throw new Error("unexpected service"); });
    vi.stubGlobal("fetch", contact);
    vi.stubGlobal("localStorage", { getItem: contact, setItem: contact });
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: contact } });
    vi.stubGlobal("speechSynthesis", { speak: contact });
    const text = "  N734KT, unknown-private-text  ";
    const first = exchange(startContact("R"), direct);
    const state = advance(queue(first, text), 1);
    expect(last(state)).toBe(text);
    expect(state.pending).toHaveLength(1);
    const closed = exit(state);
    expect(closed).toMatchObject({ model: null, world: null, pending: [], commands: [], history: [] });
    expect(JSON.stringify(closed)).not.toContain("unknown-private-text");
    expect(frame(closed, 10_000)).toBe(closed);
    expect(contact).not.toHaveBeenCalled();
  });
});
