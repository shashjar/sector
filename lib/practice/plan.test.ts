import { describe, expect, it } from "vitest";
import { draftPlan, parsePlans, saveVersion, standardsReminder } from "./plan";
import { studyTopics, topicSources } from "./planTopics";

describe("local syllabus drafts", () => {
  it("organizes short notes without inventing flight tolerances or a required activity", () => {
    const draft = draftPlan("KSQL short field takeoffs, go-arounds, review crosswinds");
    expect(draft.fields.maneuvers).toBe("KSQL short field takeoffs\ngo-arounds\nreview crosswinds");
    expect(draft.fields.standards).toBe("");
    expect(draft.origins.maneuvers).toEqual([1]);
    expect(draft.fields.reading).toContain("AFH · Ch. 6, 9");
    expect(draft.fields.prerequisites).toContain("airplane manual");
    expect(draft.fields.mistakes.split("\n")).toHaveLength(3);
    expect(draft.topics.map(({ topic }) => topic.task)).toEqual(["IV.E", "IV.N", "IV.A / B"]);
    expect(draft.held).toEqual([]);
  });

  it("copies labeled sections and bullets, without assigning the reading, prerequisites or common errors as tasks", () => {
    const draft = draftPlan([
      "Lesson 5: Practice maneuvers",
      "Goal — Improve my scan",
      "Prerequisites: Slow flight",
      "1. Assigned reading: AFH on steep turns",
      "Maneuvers:",
      "- Go-arounds",
      "• Radio calls",
      "Common errors: late readbacks",
      "Completion criteria: Ask my instructor",
    ].join("\r\n"));
    expect(draft.fields).toEqual({
      title: "Practice maneuvers", objectives: "Improve my scan",
      prerequisites: "Slow flight", reading: "AFH on steep turns",
      maneuvers: "Go-arounds\nRadio calls", mistakes: "late readbacks",
      standards: "Ask my instructor",
    });
    expect(draft.topics.map(({ topic }) => topic.name)).toEqual(["Go-around", "Radio calls"]);
    expect(draft.origins.maneuvers).toEqual([6, 7]);
    expect(draft.topics.map(({ line }) => line)).toEqual([6, 7]);
    expect(draftPlan("Read about steep turns").topics).toEqual([]);
  });

  it.each([
    "Don’t practice steep turns", "No slow flight, go-arounds or power-off stalls",
    "Maybe power-on stalls?", "Solo approved for traffic pattern", "Crosswind leg",
    "Do not practice:\n- Taxi\n- Steep turns", "Weather permitting? Go-arounds",
    "Short-field takeoffs\nSkip short-field takeoffs", "No slow flight\nPractice slow flight",
    "Instructor endorsement for radio calls", "TOMATO FLAMES",
  ])("leaves uncertain or unsupported wording visible for review: %s", (notes) => {
    const result = draftPlan(notes);
    expect(result.topics).toEqual([]);
    expect(result.fields.maneuvers).toBe("");
    expect(result.source.join("\n")).toBe(notes);
    expect(result.held.length).toBeGreaterThan(0);
  });

  it("handles hyphens, topic order, repeated references and unrelated headings conservatively", () => {
    const draft = draftPlan("Steep turns and go‑arounds\nPower-off stalls\nSteep turns\n- Soft-field landings");
    expect(draft.topics.map(({ topic }) => topic.task)).toEqual(["V.A", "IV.N", "VII.B", "IV.D"]);
    expect(draft.origins.maneuvers).toEqual([1, 2, 3, 4]);
    expect(draftPlan("Soft-field takeoff").topics[0].topic.task).toBe("IV.C");
    expect(draftPlan("Short-field approach and landing").topics[0].topic.task).toBe("IV.F");
    expect(draftPlan("Turns around a point").topics[0].topic.task).toBe("V.B");
    expect(draftPlan("Power-on stalls").topics[0].topic.task).toBe("VII.C");
  });

  it("keeps the instructor in charge of standards and assigns only FAA links to the static topic index", () => {
    expect(standardsReminder("")).toMatch(/Ask your instructor/);
    expect(standardsReminder("TBD")).toMatch(/unsettled/);
    expect(standardsReminder("Show my instructor a stable scan")).toMatch(/Review the wording/);
    for (const topic of studyTopics) {
      const links = topicSources(topic);
      for (const { url } of links) expect(new URL(url).origin).toBe("https://www.faa.gov");
      expect(links.at(-1)?.url).toMatch(/private_airplane_acs_6\.pdf#page=\d+$/);
    }
  });

  it("preserves independent edited versions and refuses to clobber unreadable data", () => {
    const draft = draftPlan("Taxi");
    const original = saveVersion("Taxi", draft.fields);
    const next = saveVersion("Taxi", { ...draft.fields, standards: "Edited by me" });
    expect(parsePlans(JSON.stringify([next, original]))).toEqual([next, original]);
    expect(parsePlans(null)).toEqual([]);
    expect(parsePlans("bad")).toBeNull();
    expect(parsePlans(JSON.stringify([original, original]))).toBeNull();
    expect(parsePlans(JSON.stringify([original, {}]))).toBeNull();
  });
});
