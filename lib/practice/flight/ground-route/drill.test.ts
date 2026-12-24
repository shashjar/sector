import { describe, expect, it } from "vitest";
import { clearance, compareTaxi, field, type Action, type Attempt } from "../../taxi";
import { clearances, readClearance } from "../clearances";
import { groundWords } from "../ground";
import { compareBrief, planningField, recordBrief, reference } from "./brief";
import { changeDrill, observeDrill, startDrill, type Command, type Drill } from "./drill";

function run(state: Drill, ...commands: Command[]) {
  return commands.reduce<Drill>(changeDrill, state);
}
const original = { brief: reference("G1") };
const amended = { brief: reference("charlieStop") };
const hold = { brief: reference("G2") };
const fork = run(startDrill("normal"), original, "ahead", "ahead", "ahead", "ahead");
const alpha = run(startDrill("holdBefore18"), original, "ahead");
const clear = run(startDrill("charlieStop"), original, "ahead", "ahead", "ahead");

describe("the paper route is an independent record", () => {
  it("retains the original comparison and never adds the completed crossing to the new drawing", () => {
    const trace: Action[] = [{ kind: "trace", edge: "a1" }];
    const first = recordBrief("G1", 0, trace)!;
    trace.length = 0;
    expect(first.attempt).toHaveLength(1);
    expect(compareBrief(first)).toEqual(compareTaxi(field, clearance, first.attempt));
    expect(compareBrief(recordBrief("G1", 5, original.brief)!)).toEqual({ kind: "match" });
    expect(planningField("charlieStop").start).toBe("east");
    expect(recordBrief("charlieStop", 10, original.brief)).toBeNull();
    expect(compareBrief(recordBrief("charlieStop", 10, amended.brief)!)).toEqual({ kind: "match" });
    expect(compareBrief(recordBrief("G2", 10, original.brief)!)).toEqual({
      kind: "difference", index: 1, reason: "unscripted-crossing",
    });
    expect(compareBrief(recordBrief("G2", 10, first.attempt)!)).toEqual({
      kind: "difference", index: 1, reason: "missing-stop",
    });
    for (const line of [[], [...hold.brief, ...original.brief], [{ kind: "stop", at: "park" }],
      [{ kind: "trace", edge: "x27" }]] as Attempt[]) expect(recordBrief("G2", 0, line)).toBeNull();
  });

  it("keeps a correct G1 drawing and the first wrong physical turn separate from a runway incursion", () => {
    const turn = changeDrill(fork, "left");
    expect(compareBrief(turn.briefs[0])).toEqual({ kind: "match" });
    expect(turn.events.at(-1)).toMatchObject({ tick: 4634, kind: "deviation", place: "c1", revision: "G1" });
    expect(turn.events.at(-1)!.sample!.to.headingTrueDeg).toBeCloseTo(13.223655, 6);
    expect(observeDrill(turn).phase).toBe("diverted");
    expect(changeDrill(turn, "ahead")).toBe(turn);
    expect(turn.track.aircraft.speedMps).toBe(4);
    const recovery = changeDrill(turn, "brake");
    expect(recovery.events.at(-1)).toMatchObject({ tick: 4684, kind: "stopped", place: "c1" });
    expect(recovery.events.some(event => event.kind === "incursion")).toBe(false);
  });

  it("can brake before either turn, then taxi on from rest without moving the turn or inventing a hold", () => {
    expect(fork.track.aircraft.eastM).toBe(225);
    const caution = run(fork, "brake", "ahead", "brake");
    expect(caution.track.aircraft.eastM).toBe(810);
    expect(caution.events.filter(event => event.kind === "stopped").map(e => e.sample!.to.eastM)).toEqual([230, 810]);
    const result = run(caution, "left", "brake");
    expect(result.events.filter(event => event.kind === "hold")).toMatchObject([{ place: "b27", revision: "G1" }]);
    expect(result.track.aircraft.eastM).toBeCloseTo(880);
  });

  it("retains a wrong G1 drawing even if the learner taxis correctly, deterministically", () => {
    const wrong = { brief: [...original.brief.slice(0, 2), ...amended.brief] };
    const attempt = startDrill("normal");
    const drawn = changeDrill(attempt, wrong);
    expect(drawn.track).toBe(attempt.track);
    expect(drawn.ledger).toBe(attempt.ledger);
    const complete = () => run(drawn, "ahead", "ahead", "ahead", "ahead", "ahead", "left", "brake");
    const first = complete();
    expect(compareBrief(first.briefs[0])).toEqual({ kind: "difference", index: 2, reason: "turn" });
    expect(first.events).toEqual(run(fork, "ahead", "left", "brake").events);
    expect(first.events.filter(event => event.kind !== "reached")).toMatchObject([
      { tick: 2790, kind: "crossing", place: "a18w" }, { tick: 3432, kind: "tail-clear", place: "a18e" },
      { tick: 8433, kind: "hold", place: "b27" },
    ]);
    expect(first.track.aircraft.northM).toBeCloseTo(-69.815926536, 8);
    expect(first).toEqual(complete());
    expect(changeDrill(first, "ahead")).toBe(first);
  });
});

describe("the crew receives, rebriefs, then moves", () => {
  it("keeps a blocked or misaddressed change out of the seat, including an early review", () => {
    const stopped = changeDrill(clear, "brake");
    const invalid = { ...clear, ledger: clear.ledger.map(entry => ({ ...entry,
      delivery: "received" as const, acknowledged: true, instruction: { ...entry.instruction, aircraft: "N743KT" },
    })) };
    for (const state of [clear, stopped, invalid]) {
      for (const projection of [observeDrill(state), observeDrill(changeDrill(state, "review"))]) {
        expect(projection.cue).toBeNull();
        expect(JSON.stringify(projection)).not.toMatch(/charlieStop|amended taxi|N743KT/i);
      }
      for (const command of [amended, "ahead", "left"] as const) expect(changeDrill(state, command)).toBe(state);
    }
    expect(stopped.track.aircraft).toMatchObject({ eastM: 105, speedMps: 0 });
    expect(observeDrill(changeDrill(stopped, "review")).events.at(-1)).toMatchObject({ revision: null, kind: "stopped" });
  });

  it("accepts a repeat at the lower trigger and withholds a late, displaced or unverifiable one", () => {
    expect(clear.track.aircraft.eastM).toBe(100);
    expect(observeDrill(changeDrill(clear, "repeat")).cue?.words).toBe(groundWords.charlieStop);
    for (const update of [{ eastM: 99.99 }, { eastM: 252.8 }, { eastM: 280 }, { northM: -259.99 },
      { headingTrueDeg: 91 }, { speedMps: NaN }]) {
      const delayed = { ...clear, track: { ...clear.track, aircraft: { ...clear.track.aircraft, ...update } } };
      const late = changeDrill(delayed, "repeat");
      expect(late.end).toBe("uncertain");
      expect(late.ledger.at(-1)).toMatchObject({ delivery: "blocked", acknowledged: false });
      expect(JSON.stringify(observeDrill(late))).not.toContain("charlieStop");
      expect(readClearance(late.ledger).status).toBe("none");
    }
  });

  it("stops, clarifies and rebriefs before 18, without restoring the retired crossing", () => {
    const revised = run(alpha, "brake", "repeat");
    expect(observeDrill(revised)).toMatchObject({ phase: "brief", cue: { revision: "G2", words: groundWords.G2 } });
    expect(revised.ledger).toMatchObject([{ retiredBy: "G2" }, { transmission: 2, acknowledged: true }]);
    expect(changeDrill(revised, "ahead")).toBe(revised);
    const before = run(revised, hold, "ahead");
    const rest = changeDrill(before, "brake");
    expect(rest.track.aircraft).toMatchObject({ speedMps: 0, eastM: -70 });
    expect(rest.events.at(-1)).toMatchObject({ tick: 2900, kind: "hold", place: "a18w", revision: "G2" });
    const contact = changeDrill(before, "ahead");
    expect(contact.events.at(-1)).toMatchObject({ kind: "contact", place: "a18w", revision: "G2" });
    expect(contact.track.aircraft).toMatchObject({ speedMps: 4, eastM: -62 });
    expect(changeDrill(contact, "ahead")).toBe(contact);
    expect(startDrill("holdBefore18").briefs).toEqual([]);
  });

  it("requires Charlie after the crossing, stopping short or detecting a missed turn after rebrief", () => {
    const repeated = run(clear, "brake", "repeat");
    expect(repeated.ledger[0]).toMatchObject({ next: 2, retiredBy: "charlieStop" });
    expect(repeated.ledger[1].instruction).toBe(clearances.charlieStop);
    expect(changeDrill(repeated, original)).toBe(repeated);
    const decision = run(repeated, amended, "ahead");
    const missed = run(decision, "ahead", "brake");
    expect(missed.events.slice(-2)).toMatchObject([
      { tick: 4797, kind: "deviation", place: "a2", revision: "charlieStop", sample: { to: { eastM: 314.4 } } },
      { tick: 4847, kind: "stopped", place: "a2", sample: { to: { eastM: 319.4 } } },
    ]);
    const hold = run(decision, "left", "brake");
    expect(hold.events.at(-1)).toMatchObject({ tick: 5658, kind: "hold", place: "c27", revision: "charlieStop" });
    expect(hold.track.aircraft.eastM).toBeCloseTo(300);
    expect(hold.track.aircraft.speedMps).toBe(0);
    expect(readClearance(hold.ledger).status).toBe("none");
    expect(changeDrill(hold, "ahead")).toBe(hold);
    const through = run(decision, "left", "ahead");
    expect(through.events.at(-1)).toMatchObject({ kind: "incursion", place: "c27", revision: "charlieStop" });
    expect(through.events.at(-1)!.sample!.after[3]).toBeGreaterThan(-60);
  });
});
