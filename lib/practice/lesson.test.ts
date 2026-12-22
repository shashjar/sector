import { describe, expect, it } from "vitest";

import {
  buildLesson, lessonSources, patternDirection, spokenCallsign, type LessonSetup,
} from "./lesson";

const setup: LessonSetup = {
  airplane: "C172",
  callsign: "N734SP",
  ramp: "transient parking",
  goals: "Recognize an unsafe approach early",
};

describe("spokenCallsign", () => {
  it.each([
    ["N734SP", "C172", "Cessna seven tree four sierra papa"],
    ["n-159k", "Cessna 172S", "Cessna one fife niner kilo"],
    ["N60AB", "PA-28", "Piper six zero alfa bravo"],
    ["N421", "DA40 Diamond Star", "Diamond four two one"],
    ["N384", "My trainer", "November tree eight four"],
    ["N512", "", "November fife one two"],
    ["  Club Flight  ", "C172", "Club Flight"],
  ])("speaks the complete ID %s in a %s", (callsign, airplane, expected) => {
    expect(spokenCallsign(callsign, airplane)).toBe(expected);
  });
});

describe("San Carlos rehearsal", () => {
  const lesson = buildLesson(setup);
  const step = (id: string) => {
    const found = lesson.find((step) => step.id === id);
    if (!found) throw new Error(`Missing lesson step ${id}`);
    return found;
  };

  it("keeps each phase contiguous and replayable with the same stable IDs", () => {
    const ids = lesson.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    const phases = lesson.filter((item, i) => item.phase !== lesson[i - 1]?.phase);
    expect(phases.map(({ phase }) => phase)).toEqual([
      "Briefing", "Preflight", "Start", "Taxi", "Run-up", "Departure", "Circuit 1",
      "Circuit 2", "Rejoin", "Landing", "Taxi back", "Shutdown",
    ]);
    const replay = buildLesson(setup).filter((item) => item.phase === "Circuit 2");
    expect(replay).toEqual([step("sequence"), step("runway-conflict"), step("go-around-call")]);
    expect(replay[0].scenario).toContain("After the touch-and-go");
    expect(replay[0].scenario).toContain("right downwind for runway 30");
  });

  it("supplies a prompt, separate hint, self-review and study links for each activity", () => {
    expect(new Set(lesson.map(({ mode }) => mode))).toEqual(new Set(["point", "decide", "say", "draw"]));
    for (const item of lesson) {
      for (const text of [item.title, item.scenario, item.prompt, item.hint, item.review]) {
        expect(text.trim(), item.id).toBeTruthy();
      }
      expect(item.sources.length, item.id).toBeGreaterThan(0);
      for (const key of item.sources) {
        expect(new URL(lessonSources[key].url).protocol).toBe("https:");
      }
      if (item.mode === "say") expect(item.example).toContain("Cessna seven tree four sierra papa");
    }
  });

  it("personalizes the briefing, both Ground calls and the debrief without inferring a custom taxi route", () => {
    const other = buildLesson({
      airplane: "P28A", callsign: "N86T", ramp: "west ramp", goals: "Call out traffic",
    });
    expect(other.map(({ id }) => id)).toEqual(lesson.map(({ id }) => id));
    for (const id of ["brief", "secure"]) {
      expect(other.find((item) => item.id === id)?.scenario).toContain("Call out traffic");
    }
    for (const id of ["request-taxi", "taxi-back"]) {
      const example = other.find((item) => item.id === id)?.example;
      expect(example).toContain("Piper eight six tango");
      expect(example).toContain("west ramp");
    }
    expect(step("taxi-route").example).toContain("via Lima");
    expect(other.find((item) => item.id === "taxi-route")?.example).toContain("progressive taxi");
    expect(other.find((item) => item.radio?.speaker === "Traffic")?.radio?.text).not.toContain("Piper eight six tango");
    expect(buildLesson(setup)).toEqual(lesson);
  });

  it("separates taxi, takeoff and landing authority and rehearses both handoffs", () => {
    expect(step("tower-handoff").radio).toMatchObject({ speaker: "Ground" });
    expect(step("tower-handoff").control).toBe("radio");
    expect(step("ready").example).toContain("holding short");
    expect(step("takeoff-clearance").radio?.text).toContain("cleared for takeoff");
    expect(step("touch-clearance").radio?.text).toContain("cleared touch-and-go");
    expect(step("taxi-back").radio?.text).toContain("contact Ground");
    expect(step("taxi-back").example).toContain("clear of runway tree zero");
  });

  it("keeps the answer hidden until review, flies first and requires new landing clearance after rejoining", () => {
    const conflict = step("runway-conflict");
    expect(conflict.mode).toBe("decide");
    expect(conflict.radio?.speaker).toBe("Traffic");
    expect(conflict.scenario).toContain("stopped on the runway");
    expect([conflict.title, conflict.phase, conflict.scenario, conflict.prompt].join(" ")).not.toMatch(/go[ -]around/i);
    expect(conflict.review).toMatch(/^Go around immediately/);
    expect(step("go-around-call").example).toContain("going around");
    expect(patternDirection).toBe("right");
    expect(step("rejoin").radio?.text).toContain("make right traffic");
    expect(step("rejoin").leg).toBe("crosswind");
    expect(step("report").example).toContain("right downwind");
    expect(lesson.filter((item) => item.radio?.text.includes("cleared to land"))).toEqual([step("land-clearance")]);
    expect(step("final").leg).toBe("final");
  });
});
