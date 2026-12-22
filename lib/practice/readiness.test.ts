import { describe, expect, it } from "vitest";
import { emptyProfile, newEntry } from "./aircraftProfile";
import {
  blankPlan, needsReview, options, planGaps, questions, roles, rules, studyAircraft, times, type Plan, type Question,
} from "./readiness";

function deck(changes?: Partial<Plan>) {
  const plan = { ...blankPlan(), aircraft: "School mockup", flight: "Local exercise", ...changes };
  return Object.fromEntries(questions(plan).map(card => [card.id, card])) as Record<Question["id"], Question>;
}

describe("readiness quiz", () => {
  it("requires aircraft and flight context without silently assuming rules, timing or role", () => {
    const plan = blankPlan();
    expect([plan.rules, plan.time, plan.role]).toEqual(["unsure", "unsure", "unsure"]);
    expect(planGaps(plan)).toHaveLength(2);
    expect(planGaps({ ...plan, aircraft: "Trainer", flight: " " })).toHaveLength(1);
    expect(planGaps({ ...plan, aircraft: "Trainer", flight: "Airwork" })).toEqual([]);
    expect(deck().equipment.prompt).toContain("intended flight rules");
    expect(deck().equipment.prompt).toContain("timing still undecided");
    expect(deck().discrepancy.prompt).toContain("Imagine an installed instrument");
  });

  it("uses profile names and checklist references only as study context", () => {
    const profile = emptyProfile();
    profile.aircraft = { identifier: "Study airplane", model: "Mockup", configuration: "private details" };
    profile.sources[0] = { ...profile.sources[0], title: "Exercise", revision: "B" };
    const entry = { ...newEntry("equipment"), label: "Control A", value: "private status" };
    profile.entries.push(entry, { ...newEntry("equipment"), label: " Control A " }, newEntry("equipment"), {
      ...newEntry("limit"), label: "Other", value: "private numbers",
    });
    const saved = studyAircraft(profile);
    expect(saved).toMatchObject({ name: "Study airplane · Mockup", checklist: "Exercise · B", equipment: ["Control A"] });
    expect(saved.flags).toBeGreaterThan(0);
    expect(JSON.stringify(saved)).not.toContain("private");
    const cards = deck({ saved, equipment: saved.equipment[0] });
    expect(cards.documents.followUp).toContain("Exercise · B");
    expect(cards.discrepancy.prompt).toContain("“Control A”");
    expect(cards.inspections.prompt).toContain(saved.name);
    expect(JSON.stringify(cards)).not.toContain("private");
  });

  it("separates roles, flight conditions and unresolved combinations", () => {
    const night = deck({ role: "solo", rules: "instrument", time: "both", conditions: "Return deadline" });
    expect(night.pilot.review).toContain("night solo");
    expect(night.pilot.review).toContain("conflict in privileges");
    expect(night.pilot.sources.map(source => source.title)).toContain("14 CFR § 61.87");
    expect(night.equipment.sources.map(source => source.title)).toContain("14 CFR § 91.411");
    expect(night.fitness.followUp).toContain("Return deadline");
    expect(night.equipment.followUp).toContain("night portion");
    const day = deck({ role: "passengers", rules: "visual", time: "day" });
    expect(day.pilot.review).toContain("passenger-carrying");
    expect(day.equipment.sources.map(source => source.title)).not.toContain("14 CFR § 91.411");
    expect(deck({ role: "dual" }).inspections.followUp).toContain("instruction is for hire");
  });

  it("provides exactly one strongest response, specific feedback and official sources in each variation", () => {
    for (const role of Object.keys(roles) as Plan["role"][]) {
      for (const time of Object.keys(times) as Plan["time"][]) {
        for (const rule of Object.keys(rules) as Plan["rules"][]) {
          const cards = questions({ ...blankPlan(), aircraft: "Aircraft", flight: "Flight", time, role, rules: rule });
          expect(new Set(cards.map(item => item.id)).size).toBe(6);
          for (const item of cards) {
            const choices = options(item, 1);
            expect(choices).not.toEqual(options(item, 0));
            expect(choices.filter(choice => !!choice.gap)).toHaveLength(2);
            expect(choices.filter(choice => !choice.gap)).toHaveLength(1);
            expect(item.sources.length).toBeGreaterThan(0);
            for (const source of item.sources) {
              const url = new URL(source.href);
              expect(["https://www.ecfr.gov", "https://www.faa.gov"]).toContain(url.origin);
              if (url.hostname === "www.ecfr.gov") expect(url.pathname).toMatch(/^\/current\/title-14\//);
            }
          }
        }
      }
    }
  });

  it("includes uncertainty, incomplete evidence and explicit flags in retries", () => {
    const answer = { choice: null, revisit: false, note: "" };
    expect(needsReview(answer)).toBe(true);
    expect(needsReview({ ...answer, choice: { label: "Partial", gap: "Missing information" } })).toBe(true);
    expect(needsReview({ ...answer, choice: { label: "Strongest" }, revisit: true })).toBe(true);
    expect(needsReview({ ...answer, choice: { label: "Strongest" }, note: "An instructor question" })).toBe(false);
  });
});
