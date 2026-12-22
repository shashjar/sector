import { describe, expect, it } from "vitest";
import { buildLesson, lessonSources } from "./lesson";
import { captureAttempt, parseTimelines, routeSummary, startTimeline, trustedReference, type DecisionState } from "./timeline";

const setup = { airplane: "C172", callsign: "N734SP", ramp: "School parking", goals: "Shorter calls" };
const lesson = buildLesson(setup);
const empty = startTimeline(setup);

function record(index: number, response: DecisionState["response"]) {
  return captureAttempt(lesson[index], {
    guided: true, prompt: lesson[index].prompt, marked: false, missed: false,
    hint: lesson[index].hint, reviewed: true, response,
  }, false);
}

const timeline = { ...empty, attempts: [
  record(3, { kind: "control", selected: "Throttle", reference: "Toe brakes" }),
  record(3, { kind: "control", selected: "Toe brakes", reference: "Toe brakes" }),
  record(4, { kind: "call", text: "My taxi request" }),
  record(11, { kind: "sketch", name: "Right crosswind", start: [92, 116], end: [188, 22], stroke: [[200, 55], [186, 24]] }),
  record(0, { kind: "decision", text: "My plan" }),
] };

describe("practice timelines", () => {
  it("keeps the actual visit sequence and each separate attempt, collapsing adjacent phases only for the route", () => {
    expect(routeSummary(timeline)).toBe("Taxi → Circuit 1 → Briefing");
    expect(parseTimelines(JSON.stringify([timeline]))).toEqual([timeline]);
    expect(timeline.attempts[0].response).toMatchObject({ selected: "Throttle" });
    expect(timeline.attempts[1].response).toMatchObject({ selected: "Toe brakes" });
    expect(timeline.attempts[2].scenario).toContain("School parking");
    expect(timeline.attempts[2].radio?.speaker).toBe("ATIS");
  });

  it("retains old versions of the script and references without re-creating them from current IDs", () => {
    const earlier = { ...timeline, lessonRevision: "0", readingListRevision: "0", attempts: [
      { ...timeline.attempts[2], stepId: "removed", note: "Rehearse", missed: true,
        scenario: "Historical", sources: [{ title: "Old reading", url: "https://www.faa.gov/old" }] },
    ] };
    expect(parseTimelines(JSON.stringify([earlier]))).toEqual([earlier]);
  });

  it("preserves prior storage on invalid data, unknown shapes and invalid sketch coordinates", () => {
    expect(parseTimelines(null)).toEqual([]);
    expect(parseTimelines("[")).toBeNull();
    const bad = { ...timeline.attempts[3], response: { ...timeline.attempts[3].response, stroke: [[7, 500]] } };
    for (const raw of [
      {}, [timeline, {}], [timeline, timeline], [empty],
      [{ ...timeline, startedAt: Number.MAX_SAFE_INTEGER }],
      [{ ...timeline, attempts: [bad] }],
      [{ ...timeline, attempts: [{ ...timeline.attempts[0], unknown: true }] }],
    ]) expect(parseTimelines(JSON.stringify(raw))).toBeNull();
  });

  it("allows current sources and rejects unsafe historical or edited URLs", () => {
    for (const { url } of Object.values(lessonSources)) expect(trustedReference(url)).toBe(true);
    for (const url of [
      "", "javascript:alert(0)", "https://www.faa.gov.example/", "http://www.faa.gov/", "https://example.org@www.faa.gov/",
      "blob:https://www.faa.gov/test", "https://www.faa.gov:8080/",
    ]) expect(trustedReference(url)).toBe(false);
  });
});
