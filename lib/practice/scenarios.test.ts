import { describe, expect, it } from "vitest";
import { examples } from "./scenarioExamples";
import {
  blankAnswer, duplicateChoice, limits, maxBranches, newScenario, parseScenarios, prepareScenario,
  pressureKeys, pressures, revealOutcome, saveScenario,
} from "./scenarios";

const sample = examples[0];

describe("scenario authorship", () => {
  it("starts with independent empty branches and requires the full script", () => {
    const draft = newScenario();
    draft.branches[0].choice = "Wait";
    expect(draft.branches[1].choice).toBe("");
    expect(newScenario().branches[0].choice).toBe("");
    expect(prepareScenario(draft)).toBeNull();
    for (const name of ["title", "briefing", "event", "decision"] as const) {
      expect(prepareScenario({ ...sample, [name]: "  " })).toBeNull();
      expect(prepareScenario({ ...sample, [name]: "a".repeat(limits[name] + 1) })).toBeNull();
    }
    for (const name of ["choice", "outcome", "followUp"] as const) {
      const branches = [...sample.branches];
      branches[1] = { ...branches[1], [name]: " " };
      expect(prepareScenario({ ...sample, branches })).toBeNull();
    }
  });

  it("requires two to four distinct choices despite Unicode variants or whitespace", () => {
    const pair = sample.branches.slice(0, 2);
    const scenario = { ...sample, branches: pair };
    expect(prepareScenario(scenario)).toEqual(scenario);
    expect(prepareScenario({ ...scenario, branches: pair.slice(0, 1) })).toBeNull();
    const branches = Array.from({ length: maxBranches + 1 }, (_, index) => ({ ...pair[0], choice: "Plan " + index }));
    expect(prepareScenario({ ...sample, branches })).toBeNull();
    expect(prepareScenario({ ...sample, branches: branches.slice(0, maxBranches) })).not.toBeNull();
    const duplicate = { ...sample, branches: [{ ...pair[0], choice: "Hold here" }, { ...pair[1], choice: " ＨOLD \n HERE  " }] };
    expect(duplicateChoice(duplicate)).toBe(true);
    expect(prepareScenario(duplicate)).toBeNull();
  });

  it("trims the draft without mutating it or storing a learner’s responses", () => {
    const draft = { ...sample, title: "  Coastal stop   " };
    const clean = prepareScenario(draft)!;
    expect(clean.title).toBe("Coastal stop");
    expect(draft.title).toBe("  Coastal stop   ");
    const copy = saveScenario(clean);
    expect(parseScenarios(JSON.stringify([copy]))).toEqual([copy]);
    expect(Object.keys(copy).sort()).toEqual(["id", "savedAt", "scenario"]);
    expect(parseScenarios(JSON.stringify([{ ...copy, answers: [] }]))).toBeNull();
  });

  it("refuses corrupt archives, duplicates and invalid scripts instead of silently dropping records", () => {
    const saved = saveScenario(sample);
    expect(parseScenarios(null)).toEqual([]);
    for (const value of [
      "not json", "null", JSON.stringify([saved, saved]),
      JSON.stringify([saved, { id: "bad" }]),
      JSON.stringify([{ ...saved, savedAt: -1 }]),
      JSON.stringify([{ ...saved, scenario: { ...sample, event: "" } }]),
      JSON.stringify([{ ...saved, scenario: { ...sample, branches: [sample.branches[0], sample.branches[0]] } }]),
    ]) expect(parseScenarios(value)).toBeNull();
  });
});

describe("judgment practice", () => {
  it("does not reveal an outcome until a choice and explanation are present", () => {
    expect(revealOutcome(sample, blankAnswer())).toBeNull();
    for (const branch of [null, -1, 99, "other"] as const) {
      expect(revealOutcome(sample, { ...blankAnswer(), branch, reasoning: "Why" })).toBeNull();
    }
    expect(revealOutcome(sample, { ...blankAnswer(), branch: 1, reasoning: "    " })).toBeNull();
  });

  it("maps each authored path to its own possible outcome and follow-up only", () => {
    for (const scenario of examples) {
      expect(prepareScenario(scenario)).toEqual(scenario);
      expect(new Set(scenario.branches.map(b => b.outcome)).size).toBe(scenario.branches.length);
      for (const [index, path] of scenario.branches.entries()) {
        const result = revealOutcome(scenario, { branch: index, reasoning: "  My reason  ", alternative: "Hidden draft" });
        expect(result).toEqual({ path, reasoning: "My reason", response: "" });
      }
    }
  });

  it("gives an open question for the learner’s own plan without inventing an outcome", () => {
    const answer = { branch: "other", alternative: "A third option", reasoning: "My reason" } as const;
    const result = revealOutcome(sample, answer)!;
    expect(result.path.choice).toBe(answer.alternative);
    expect(result.path.outcome).toContain("no scripted outcome");
    expect(sample.branches).not.toContainEqual(result.path);
  });

  it("offers independent changes and prompts, separate from the base script", () => {
    expect(pressureKeys).toEqual(["distraction", "fatigue", "rush", "home"]);
    expect(new Set(pressureKeys.map((key) => pressures[key].change)).size).toBe(4);
    for (const pressure of Object.values(pressures)) {
      expect(JSON.stringify(examples)).not.toContain(pressure.change);
      expect(pressure.question).toContain("?");
    }
  });
});
