import { describe, expect, it } from "vitest";
import { replayCaption } from "./airtime";
import { checkAction, G1, G2 } from "./clearances";
import { routeCom, type ComControl } from "./com";
import { briefLimit, noteVersions, observeParked, startParked, type ParkedCommand } from "./parkedLesson";
import { checkpoint, exit, fork, frame, pause, reset, resume, step, submit } from "./session";

type Flight = ReturnType<typeof startParked>;
const notes = { code: " A ", time: "18:00", wind: "calm?", altimeter: "2991", runway: "27", notice: "birds" };
const request = "Alder Bend Ground, Skyhawk 734KT, West ramp, request taxi with Alfa.";
const partial = "Runway 27 via Alpha, cross 18 at Alpha, Bravo, Skyhawk 734KT.";
const repair = "Hold short of 27, Skyhawk 734KT.";
const original = "Runway 27 via Alpha, cross 18 at Alpha, Bravo, hold short of 27, N734KT.";
const again = "Ground, N734KT, say again.";
const revised = "Alpha, hold short of 18, N734KT.";
const transfer: ComControl = { kind: "transfer", com: 1 };
const com = (action: ComControl) => ({ kind: "com", action } as const);
const seat = (s: Flight) => observeParked(s.world!);
const last = (s: Flight) => seat(s).captions.findLast(c => c.channelKHz === 121700);
const say = (s: Flight, text: string) => ({ kind: "call", turn: seat(s).ground.turn, text } as const);

function run(s: Flight, commands: ParkedCommand[], ticks = 1) {
  let active = resume(s, 0);
  for (const command of commands) active = submit(active, active.ticket, command).session!;
  for (let i = 0; i < ticks; i++) active = frame(active, (i + 1) * 50);
  return pause(active);
}

function finish(s: Flight) {
  const end = s.tick + 4096;
  while (s.world!.ground.pending.pilot || s.world!.ground.pending.ground) {
    if (s.tick >= end || s.reason === "conflict") throw new Error("No radio resolution");
    s = step(s);
  }
  return s;
}

function call(s: Flight, text: string) {
  return finish(run(s, [say(s, text)]));
}

const entry = startParked("bench");
const begin = run(entry, [com({ kind: "transfer", com: 2 }), com({ kind: "monitor", com: 2, on: true })]);
const heard = run(begin, [], 183);
const copy = run(heard, [{ kind: "copy", notes, turn: seat(heard).ground.turn }]);
const issued = call(copy, request);
const disputed = call(issued, partial);
const answered = call(disputed, repair);
const clipped = run(answered, [], 223);
const repeated = call(clipped, again);
const matched = call(repeated, revised);

describe("two radios and an amended stop in one parked session", () => {
  it("keeps the broadcast, raw pilot copy, request and location separate", () => {
    expect(entry).toMatchObject({ tick: 0, status: "paused", history: [], pending: [] });
    expect(routeCom(seat(entry).com).transmit).toEqual({ com: 1, channelKHz: 121700 });
    expect(seat(entry).ground.position).toBe("park");
    expect(seat(begin).busy).toEqual([124600]);
    expect(seat(run(begin, [], 182)).captions).toEqual([]);
    expect(seat(heard).captions[0]).toMatchObject({ tick: 184, channelKHz: 124600, notice: null });
    expect(seat(heard).captions[0].text).toContain("information Alfa. 1800Z");
    expect(seat(heard).ground.copies).toEqual([]);
    const missing = call(copy, request.replace("West ramp, ", ""));
    expect(last(missing)?.text).toMatch(/say position/);
    expect(missing.world!.ground.ledger).toEqual([]);
    const provided = call(missing, "N734KT, West ramp.");
    expect(last(provided)?.text).toBe(last(issued)?.text);
    expect(last(provided)?.text).toMatch(/Cross Runway 18 at Alpha/);
    expect(seat(provided).ground.copies).toEqual([{ tick: 185, reportId: 1, notes }]);
  });

  it("pairs an explicit repair with the received turn, then clips only the revised action", () => {
    expect(last(disputed)?.text).toMatch(/read back hold short/);
    expect(disputed.pending).toEqual([]);
    expect(answered.world!.ground.attempts.map(row => row.outcome)).toEqual(["repair", "matched"]);
    expect(seat(answered).ground).not.toHaveProperty("attempts");
    expect(seat(answered).ground).not.toHaveProperty("matched");
    expect(seat(answered).ground.turn).toBe(answered.world!.ground.turn);
    expect(seat(answered).canBrief).toBe(false);
    const previous = run(answered, [], 99);
    expect(last(previous)?.text).toBe("Skyhawk 743KT, Alder Bend Ground, stand by.");
    expect(checkAction(previous.world!.ground.ledger, G1, G1.actions[0])).toBe("available");
    const next = step(previous);
    expect(checkAction(next.world!.ground.ledger, G1, G1.actions[0])).toBe("clarify");
    expect(seat(next).busy).toContain(121700);
    expect(JSON.stringify(seat(next))).not.toMatch(/amended taxi|hold short of Runway 18/i);
    expect(last(clipped)).toEqual({
      channelKHz: 121700, tick: answered.tick + 223, notice: "Transmission interrupted",
      text: "Skyhawk 734KT, amended taxi instructions, taxi via Alpha, … Runway 18.",
    });
    expect(clipped.world!.ground.ledger[1].delivery).toBe("partial");
    expect(JSON.stringify(seat(clipped))).not.toMatch(/hold short of (?:runway )?18/i);
    expect(seat(clipped).ground.copies[0].notes).toEqual(notes);
    expect(seat(clipped).canBrief).toBe(false);
    expect(seat(call(clipped, revised)).canBrief).toBe(false);
  });

  it("never delivers a replay, wrong caller, old reply or a stale pre-repeat draft as a new clearance", () => {
    const before = seat(clipped);
    expect(replayCaption(before.playback, last(issued)!)).toEqual(last(issued));
    expect(replayCaption(before.playback, last(clipped)!)).toEqual(last(clipped));
    expect(seat(clipped)).toEqual(before);
    const other = call(clipped, again.replace("734", "743"));
    expect(last(other)).toEqual(last(clipped));
    expect(last(repeated)?.text).toMatch(/hold short of Runway 18/i);
    expect(repeated.world!.ground.ledger[1].transmission).toBe(2);
    expect(run(repeated, [say(clipped, revised)]).world!.ground).toBe(repeated.world!.ground);
    const wrong = call(repeated, original);
    expect(last(wrong)?.text).toMatch(/revised hold/);
    const fixed = call(wrong, revised);
    expect(seat(fixed).canBrief).toBe(true);
    expect(seat(fixed).ground.position).toBe("park");
    expect(checkAction(fixed.world!.ground.ledger, G1, G1.actions[1])).toBe("not-issued");
    expect(checkAction(fixed.world!.ground.ledger, G2, G2.actions[1])).toBe("restricted");
  });

  it("keeps original taxi notes separate from calls, assistance and the next attempt", () => {
    const note = { kind: "note", text: "  A → 18? wait  ", after: 0 } as const;
    const saved = run(clipped, [note, note]);
    expect(seat(saved).notes).toEqual([{ tick: clipped.tick + 1, text: note.text }]);
    expect(saved.world!.ground.ledger).toBe(clipped.world!.ground.ledger);
    expect(seat(saved).ground.journal).toBe(seat(clipped).ground.journal);
    expect(seat(saved).canBrief).toBe(false);
    let s = saved;
    for (let i = 1; i <= noteVersions; i++) s = run(s, [{ ...note, after: i, text: "Amendment " + i }]);
    expect(seat(s).notes).toHaveLength(noteVersions);
    expect(seat(s).notes[0].text).toBe(note.text);
    expect(seat(fork(s, checkpoint(entry)!)!).notes).toEqual([]);
    expect(exit(s).world).toBeNull();
  });

  it("records a private brief in the learner's own words without grading it or inferring motion", () => {
    const command = { kind: "brief", turn: seat(matched).ground.turn, text: "  I'm still unsure.  " } as const;
    for (const before of [entry, issued, answered, clipped, repeated]) {
      expect(seat(run(before, [{ ...command, turn: seat(before).ground.turn }])).brief).toBeNull();
    }
    for (const text of [" ", "x".repeat(briefLimit + 1)]) {
      expect(seat(run(matched, [{ ...command, text }])).brief).toBeNull();
    }
    const final = run(matched, [command]);
    expect(seat(final).brief).toEqual({ tick: matched.tick + 1, text: command.text });
    expect(seat(final).canBrief).toBe(false);
    expect(run(final, [say(final, request)]).world).toBe(final.world);
    expect(final.world!.ground).toBe(matched.world!.ground);
  });
});

describe("airtime and branch boundaries", () => {
  it("cannot invent a receiver, submit a controller event or override the selected microphone", () => {
    const wrong = run(copy, [com({ kind: "monitor", com: 1, on: true }), com({ kind: "mic", com: 2 })]);
    expect(routeCom(seat(wrong).com).receive.map(channel => channel.channelKHz)).toContain(121700);
    const forged = { ...say(wrong, request), channelKHz: 121700 };
    const miss = finish(run(wrong, [forged]));
    expect(seat(miss).ground.journal.find(l => l.source === "pilot")?.channelKHz).toBe(124600);
    expect(miss.world!.ground.ledger).toEqual([]);
    expect(last(call(run(miss, [com({ kind: "mic", com: 1 })]), request))?.text).toBe(last(issued)?.text);
    const bad = run(copy, [
      { kind: "amend", revision: "G2" }, { kind: "delivery" }, { kind: "com", action: { kind: "power", powered: false } },
    ] as unknown as ParkedCommand[]);
    expect(bad.world!.ground).toBe(copy.world!.ground);
    expect(bad.world!.com).toBe(copy.world!.com);
  });

  it("keeps a parallel ATIS loop, loses a reply on retune and recovers only on a fresh request", () => {
    let pending = run(copy, [say(copy, request)]);
    while (pending.world!.ground.pending.pilot) pending = step(pending);
    expect(pending.world!.ground.pending.ground).toBeTruthy();
    const lost = finish(run(pending, [com(transfer), com(transfer)]));
    expect(last(lost)).toBeUndefined();
    expect(lost.world!.ground.ledger[0].delivery).toBe("missed");
    expect(seat(lost).captions.filter(c => c.channelKHz === 124600)).toHaveLength(2);
    expect(lost.history.filter(h => h.kind === "missed" && h.entity === "ground")).toHaveLength(1);
    expect(last(call(lost, again))?.text).toBe(last(issued)?.text);
  });

  it("cannot expose the unheard change while off frequency or turn an empty copy into notes", () => {
    const first = call(call(heard, request), original);
    const lost = run(first, [com(transfer)], 245);
    expect(last(lost)).toEqual(last(first));
    expect(lost.world!.ground.ledger[1].delivery).toBe("missed");
    const back = run(lost, [com(transfer)]);
    expect(seat(back).ground.copies).toEqual([]);
    expect(seat(back).canBrief).toBe(false);
    expect(JSON.stringify(seat(back))).not.toMatch(/G2|743KT|Transmission interrupted|amended taxi|hold short of (?:runway )?18/i);
    const fresh = call(back, again);
    expect(last(fresh)?.text).toMatch(/hold short of Runway 18/i);
    const done = call(fresh, revised);
    expect(seat(done).canBrief).toBe(true);
    expect(seat(done).ground.copies).toEqual([]);
    expect(seat(fork(done, checkpoint(entry)!)!).captions).toEqual([]);
  });

  it("permits a deliberate collision while rejecting a stale pending response", () => {
    const onAir = run(answered, [], 22);
    const inTheWay = run(onAir, [say(onAir, original)]);
    const result = run(inTheWay, [], 201);
    expect(result.world!.ground.ledger[0].retiredBy).toBe("G2");
    expect(result.world!.ground.ledger[1].acknowledged).toBe(false);
    expect(result.history.some(h => h.entity === "pilot" && ["blocked", "partial"].includes(h.kind))).toBe(true);
    expect(seat(result).canBrief).toBe(false);
  });

  it("stops pending replies and retires the route if the record fills before the amendment", () => {
    let s = answered;
    while (s.world!.ground.serial < 96) {
      s = run(s, [{ kind: "copy", notes, turn: seat(s).ground.turn }]);
    }
    expect(seat(s).ground.ended).toBe(true);
    expect(s.world!.air.pending).toEqual([]);
    expect(s.world!.ground.ledger[0].retiredBy).toBe("attempt-ended");
    expect(step(s)).toBe(s);
    expect(seat(fork(s, checkpoint(entry)!)!).ground.ended).toBe(false);
  });

  it("pauses both radios, restores the exact continuation and isolates retry and exit", () => {
    const point = checkpoint(entry)!;
    const pending = run(answered, [], 183);
    const middle = checkpoint(pending)!;
    const resumed = resume(pending, 0);
    expect(pause(frame(resumed, 251)).tick).toBe(pending.tick);
    const typed = pause(submit(resumed, resumed.ticket, say(pending, original)).session!, "typing");
    expect(typed.commands).toEqual([]);
    const retry = fork(clipped, middle)!;
    const repeatedClip = run(retry, [], 40);
    expect(last(repeatedClip)).toEqual(last(clipped));
    expect(repeatedClip.world!.ground.ledger).toEqual(clipped.world!.ground.ledger);
    const fresh = fork(matched, point)!;
    expect(fresh.branch).toBe(1);
    expect(seat(fresh).ground).toMatchObject({ copies: [], journal: [] });
    expect(fresh.world!.ground.attempts).toEqual([]);
    expect(replayCaption(seat(fresh).playback, last(clipped)!)).toBeNull();
    expect(run(fresh, [say(matched, revised)]).world!.ground.pending.pilot).toBeNull();
    expect(reset(fresh).branch).toBe(0);
    expect(exit(fresh)).toMatchObject({ world: null, model: null, commands: [], pending: [], history: [] });
  });
});
