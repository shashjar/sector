import { describe, expect, it } from "vitest";
import {
  beginPreflight, changePreflight, coldHandoff, historyLimit, noteLimit, observePreflight,
  type Preflight, type PreflightAction,
} from ".";
import { facts, fields, station, type Flight } from "./lesson";

const visit = (phase: Exclude<Preflight["phase"], "review">) => ({ kind: "visit", phase } as const);
const start = { kind: "decide", request: "start" } as const;
const consult = { kind: "consult", aircraft: "N734KT" } as const;
const reply = { kind: "reply", answer: "wait" } as const;
const revise = { kind: "plan", plan: "single" } as const;
const reason = { kind: "reason", text: "One arrival leaves time to debrief." } as const;
const observation = { kind: "observe", report: "none" } as const;
const notes = {
  objective: "Watch for movement of the aiming point.",
  prepare: "When clear of the lake, brief how we will return.",
  defer: "Look for crossing traffic first.",
  stop: "Stop if the instructor is distracted.",
};

function run(s: Preflight, ...actions: PreflightAction[]) {
  return actions.reduce(changePreflight, s);
}
function brief(flight: Flight = "A") {
  const fill = fields.map(field => ({ kind: "note", field, text: notes[field] } as const));
  return run(beginPreflight(flight), ...fill, visit("inspect"));
}

describe("West ramp decisions", () => {
  it("uses the same route and draft in either review, then hands off only a stationary cold study", () => {
    const s = run(brief(), visit("brief"), { kind: "detail" });
    expect(s.full).toBe(true);
    expect(run(s, { kind: "detail" }).notes).toBe(s.notes);
    expect(s.notes).toEqual(notes);
    const consultStep = run(s, visit("inspect"), observation, reply, consult);
    const plan = run(consultStep, visit("decision"), revise, reason);
    expect(coldHandoff(plan)).toBeNull();
    const end = changePreflight(plan, start);
    expect(observePreflight(end).last).toMatchObject({ outcome: "requested", unresolved: [], notes, reason: reason.text });
    expect(coldHandoff(end)).toMatchObject({
      tick: 0, paused: true, configuration: "cold", speedMps: 0, parkingBrake: true, place: "park",
      callsign: "N734KT", authority: null, limitation: "Engine start withheld pending review.",
    });
    expect(run(end, start, visit("decision"), visit("brief"))).toBe(end);
  });

  it("allows immediate cancellation without recording inspection or a passenger answer", () => {
    const end = run(beginPreflight("B"), visit("decision"), { kind: "decide", request: "cancel" });
    expect(observePreflight(end)).toMatchObject({
      report: "Not inspected", record: null, last: { outcome: "canceled", report: null, passenger: null, reason: "" },
    });
    expect(JSON.stringify(end)).not.toContain("Dark mark");
    expect(run(end, visit("brief"), visit("inspect"), visit("record"))).toBe(end);
    expect(coldHandoff(end)).toBeNull();
  });

  it("preserves the first report across a passenger interruption and a postponed decision", () => {
    const mark = { ...station("B").point! };
    const s = run(brief("B"), { kind: "observe", report: mark });
    mark.x = 0;
    expect(observePreflight(s)).toMatchObject({ comparison: null, report: "I marked an area." });
    expect(observePreflight(s).unresolved.join(" ")).not.toContain("L2");
    expect(run(s, observation, consult, visit("record"))).toBe(s);
    const paused = run(s, visit("decision"), { kind: "decide", request: "defer" });
    expect(observePreflight(paused)).toMatchObject({ last: { outcome: "deferred" }, next: "passenger", comparison: null });
    expect(coldHandoff(paused)).toBeNull();
    const back = run(paused, visit("brief"), visit("passenger"), { kind: "reply", answer: "pause" });
    expect(back).toMatchObject({ phase: "record", passenger: "pause", report: s.report, receivedRevision: true });
    const wrong = run(back, { kind: "consult", aircraft: "N743KT" });
    expect(observePreflight(wrong).record).toMatchObject({ applies: false, query: false });
    expect(observePreflight(wrong).comparison).toBeNull();
    const end = run(wrong, consult, visit("decision"), revise, reason, start);
    expect(observePreflight(end)).toMatchObject({
      record: { applies: true, query: true }, last: { outcome: "unresolved" },
    });
    expect(observePreflight(end).comparison).toContain("overlaps");
    expect(coldHandoff(end)).toBeNull();
    expect(run(end, visit("inspect"), observation)).toBe(end);
  });

  it("blocks a missed discrepancy and a plausible but unrelated clean record independently", () => {
    for (const flight of ["A", "B"] as const) {
      const other = run(brief(flight), observation, reply, { kind: "consult", aircraft: "N743KT" },
        visit("decision"), revise, reason, start);
      expect(observePreflight(other).unresolved).toEqual(["Consult the left wheel record for N734KT."]);
      expect(coldHandoff(other)).toBeNull();
      const end = run(other, visit("record"), consult, visit("decision"), start);
      expect(!!coldHandoff(end)).toBe(flight === "A");
      if (flight === "B") {
        expect(observePreflight(end).report).toBe("I saw nothing to flag.");
        expect(observePreflight(end).comparison).toContain("Look again");
        expect(observePreflight(end).unresolved[0]).toMatch(/open question/);
      }
    }
  });

  it.each(["unsure", "described", { x: 0.2, y: 0.3 }] as const)("retains a self-reported concern %j", report => {
    const s = run(brief(), { kind: "observe", report }, reply, consult, visit("decision"), revise, reason, start);
    expect(observePreflight(s).unresolved[0]).toMatch(/wheel concern/);
    expect(coldHandoff(s)).toBeNull();
  });

  it("never grades free text, preserves rejected plans, and checks missing fields independently", () => {
    for (const field of fields) {
      const s = run(brief(), visit("brief"), { kind: "note", field, text: "  " }, visit("inspect"),
        observation, reply, consult, visit("decision"), { kind: "plan", plan: "repeat" }, start);
      expect(observePreflight(s).unresolved).toHaveLength(3);
      expect(coldHandoff(s)).toBeNull();
      const end = run(s, visit("brief"), { kind: "note", field, text: "Unassessed." }, visit("decision"), revise, reason, start);
      expect(end.history[0]).toMatchObject({ outcome: "unresolved", plan: "repeat", notes: { [field]: "  " } });
      expect(coldHandoff(end)?.decision.notes[field]).toBe("Unassessed.");
    }
  });

  it("bounds drafts and decision history and rejects foreign actions or an impossible sequence", () => {
    expect(() => beginPreflight("C" as Flight)).toThrow(/Unknown/);
    const s = beginPreflight("A");
    expect(run(s, visit("passenger"), observation, reply, consult, revise, start, reason,
      { kind: "note", field: "objective", text: "x".repeat(noteLimit + 1) })).toBe(s);
    const inspect = run(s, visit("inspect"));
    for (const report of [{ x: NaN, y: 0 }, { x: 0, y: 1.01 }, { x: -1, y: 1 }, null, "ok"]) {
      expect(run(inspect, { kind: "observe", report } as PreflightAction)).toBe(inspect);
    }
    const ready = run(inspect, observation, reply, visit("decision"));
    for (const action of [
      { kind: "plan", plan: "constructor" }, { kind: "reason", text: 42 }, { kind: "decide", request: "toString" },
      { kind: "visit", phase: "review" }, { kind: "start" },
    ]) expect(run(ready, action as PreflightAction)).toBe(ready);
    let attempt = ready;
    for (let n = 0; n <= historyLimit; n++) {
      attempt = run(attempt, visit("decision"), { kind: "reason", text: String(n) }, start);
    }
    expect(attempt.history).toHaveLength(historyLimit);
    expect(attempt.history[0].reason).toBe("1");
    expect(coldHandoff(attempt)).toBeNull();
    expect(facts.callsign).toBe("N734KT");
  });
});
