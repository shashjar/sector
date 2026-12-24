import { expect, it } from "vitest";
import { groundWords } from "../ground";
import { observeParked, startParked, type ParkedCommand } from "../parkedLesson";
import { frame, pause, resume, step, submit, type JournalEntry } from "../session";
import { startSurface } from "../surface";
import { groundReview } from "./ground";
import { compare, moment } from ".";

it("reviews a real Busy channel gap without replaying its withdrawal, pending work or reception", () => {
  let session = startParked("busy");
  function act(commands: ParkedCommand[]) {
    let active = resume(session, 0);
    for (const command of commands) active = submit(active, active.ticket, command).session!;
    session = pause(frame(active, 50));
  }
  act([
    { kind: "com", action: { kind: "transfer", com: 2 } },
    { kind: "com", action: { kind: "monitor", com: 2, on: true } },
  ]);
  for (let i = 1; i < 184; i++) session = step(session);
  for (const text of [
    "Alder Bend Ground, Skyhawk 734KT, West ramp, request taxi with Alfa.",
    "Runway 27 via Alpha, cross 18 at Alpha, Bravo, hold short of 27, N734KT.",
  ]) {
    act([{ kind: "call", text, turn: session.world!.ground.turn }]);
    for (let i = 0; i < 512 && (session.world!.ground.pending.pilot || session.world!.ground.pending.ground); ++i) {
      session = step(session);
    }
  }
  const sent = session.tick + 100;
  for (let i = 0; i < 223; ++i) session = step(session);
  const { world, pending, history, tick, truncated } = session;
  const original = structuredClone({ world, pending, history });
  const trace = groundReview({ seat: observeParked(world!), history, tick, truncated, attemptNumber: 1 }, groundWords)!;
  expect(trace.cues.at(-1)).toMatchObject({ kind: "fragment", text: "Skyhawk 734KT, amended taxi instructions, taxi via Alpha, … Runway 18." });
  expect(trace.cues.filter(c => c.kind === "words")).toHaveLength(2);
  for (let i = trace.times.length - 1; i >= 0; --i) {
    expect(JSON.stringify(moment(trace, i))).not.toMatch(/hold short of Runway 18/);
  }
  expect(compare(trace, trace.times.length - 1, "I heard a change.")?.instruction)
    .toMatchObject({ revision: "G2", tick: sent, text: groundWords.G2 });
  expect({ world, pending, history }).toEqual(original);
  expect(world!.ground.ledger.at(-1)).toMatchObject({ delivery: "partial", acknowledged: false });
});

it("marks a partial ramp history and never fills missing controls or a final indication from earlier positions", () => {
  const seat = {
    ...observeParked(startParked("ramp").world!), omittedEvents: 2, surface: startSurface(),
    events: [{ kind: "stopped", place: "park", tick: 15, eastM: -600, northM: -260, speedMps: 0 }] as const,
  };
  const history: JournalEntry[] = [
    { run: "ramp", branch: 0, tick: 2, ordinal: 1, source: "pilot", kind: "turn", entity: "rudder", data: { active: true } },
    { run: "ramp", branch: 1, tick: 4, ordinal: 1, source: "pilot", kind: "control", entity: "brake", data: { input: "hold", value: 1 } },
  ];
  const input = { seat, history, tick: 30, attemptNumber: 2, truncated: 7 };
  const trace = groundReview(input, groundWords)!;
  expect(trace).toMatchObject({ omitted: 7, omittedMovement: 2 });
  expect(trace.cues.map(c => c.kind)).toEqual(["help", "action", "indication"]);
  expect(JSON.stringify(moment(trace, 1))).not.toMatch(/speed|stopped|park/i);
  expect(compare(trace, 1, "?")?.path.map(p => p.tick)).toEqual([15, 30]);
  expect(groundReview({ ...input, tick: 14 }, groundWords)).toBeNull();
});

it("keeps the pilot's text separate from a retune in the middle of the call", () => {
  let session = startParked("keyed");
  const text = "Alder Bend Ground, Skyhawk 734KT, West ramp, request taxi with Alfa.";
  const send = (command: ParkedCommand) => {
    const active = resume(session, 0);
    session = pause(frame(submit(active, active.ticket, command).session!, 50));
  };
  send({ kind: "call", text, turn: session.world!.ground.turn });
  for (let i = 0; i < 28; i++) session = step(session);
  send({ kind: "com", action: { kind: "transfer", com: 1 } });
  for (let i = 0; i < 180; i++) session = step(session);
  const { world, history, tick, truncated } = session;
  const attempt = { seat: observeParked(world!), history, tick, truncated, attemptNumber: 1 };
  const trace = groundReview(attempt, groundWords)!;
  expect(moment(trace, 0)?.cues).toEqual([{ tick: 1, text, kind: "words", channelKHz: 121700 }]);
  const receipt = history.find(e => e.source === "radio" && e.entity === "pilot")!;
  expect(receipt.kind).toBe("partial");
  expect(compare(trace, 0, "I changed frequency.")?.later[0].item).toMatchObject({
    kind: "receipt", tick: receipt.tick, text: expect.stringContaining("Interrupted"),
  });
  for (const [key, value] of [["id", -1], ["channelKHz", 119850]] as const) {
    const other = history.map(e => e === receipt ? { ...e, data: { ...e.data, [key]: value } } : e);
    const missing = groundReview({ ...attempt, history: other }, groundWords)!;
    expect(missing.findings[0].text).toContain("Reception unknown");
  }
});
