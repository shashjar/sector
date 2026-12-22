import * as z from "zod/mini";

export const scenarioKey = "sector.practice.scenarios.v1";
export const limits = {
  title: 90, briefing: 800, event: 600, decision: 360, choice: 180, outcome: 600, followUp: 360,
};
export const maxBranches = 4;
const required = (length: number) => z.string().check(z.maxLength(length), z.regex(/\S/));
const branch = z.strictObject({
  choice: required(limits.choice), outcome: required(limits.outcome), followUp: required(limits.followUp),
});
const script = z.strictObject({
  title: required(limits.title).check(z.regex(/^[^\r\n]+$/)),
  briefing: required(limits.briefing), event: required(limits.event), decision: required(limits.decision),
  branches: z.array(branch).check(z.minLength(2), z.maxLength(maxBranches)),
});
const archive = z.array(z.strictObject({
  id: required(100),
  savedAt: z.int().check(z.gte(0), z.lte(8_640_000_000_000_000)),
  scenario: script,
}));

export type Scenario = z.infer<typeof script>;
export type Branch = z.infer<typeof branch>;
export type SavedScenario = z.infer<typeof archive>[number];
export const newBranch = (): Branch => ({ choice: "", outcome: "", followUp: "" });
export const newScenario = (): Scenario => ({
  title: "", briefing: "", event: "", decision: "", branches: [newBranch(), newBranch()],
});

export function duplicateChoice(scenario: Scenario) {
  const choices = scenario.branches.map(({ choice }) =>
    choice.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " "),
  ).filter(Boolean);
  return new Set(choices).size !== choices.length;
}

export function prepareScenario(draft: Scenario): Scenario | null {
  const valid = script.safeParse(draft);
  if (!valid.success || duplicateChoice(valid.data)) return null;
  const { title, briefing, event, decision, branches } = valid.data;
  return {
    title: title.trim(), briefing: briefing.trim(), event: event.trim(), decision: decision.trim(),
    branches: branches.map(({ choice, outcome, followUp }) => ({
      choice: choice.trim(), outcome: outcome.trim(), followUp: followUp.trim(),
    })),
  };
}

export function saveScenario(scenario: Scenario): SavedScenario {
  return { id: crypto.getRandomValues(new Uint32Array(3)).join("-"), savedAt: Date.now(), scenario };
}

export function parseScenarios(raw: string | null): SavedScenario[] | null {
  if (raw === null) return [];
  try {
    const items = archive.parse(JSON.parse(raw));
    const ids = new Set(items.map(({ id }) => id));
    if (ids.size !== items.length || items.some(({ scenario }) => duplicateChoice(scenario))) return null;
    return items;
  } catch {
    return null;
  }
}

// A replay adds one condition to the original situation. It never modifies
// the script or carries over the previous replay's pressure or responses.
export const pressures = {
  distraction: {
    title: "Distraction",
    change: "A second conversation nearby keeps pulling your attention away.",
    question: "What did you lose track of? How could you recover your place?",
  },
  fatigue: {
    title: "Fatigue",
    change: "After a short night, you keep rereading the same line without taking it in.",
    question: "How does that affect your assessment of your own readiness?",
  },
  rush: {
    title: "Rushed departure",
    change: "The schedule slipped. Someone urges you to make up time by leaving right away.",
    question: "Which checks might feel tempting to shorten? How would you respond to the request?",
  },
  home: {
    title: "Pressure to get home",
    change: "Someone at home is counting on you tonight and you feel you can’t let them down.",
    question: "What alternative could separate the commitment at home from the flight decision?",
  },
};
export type Pressure = keyof typeof pressures;
export const pressureKeys = Object.keys(pressures) as Pressure[];
export type Round = "first" | Pressure;

export interface Answer {
  branch: number | "other" | null;
  alternative: string;
  reasoning: string;
}

export function blankAnswer(): Answer {
  return { branch: null, alternative: "", reasoning: "" };
}

export type Result = {
  path: Branch;
  reasoning: string;
  response: string;
};

export function revealOutcome(scenario: Scenario, answer: Answer): Result | null {
  if (answer.branch === null || !answer.reasoning.trim()) return null;
  const path = answer.branch === "other" ? {
    choice: answer.alternative.trim(),
    outcome: "You proposed a different plan. There’s no scripted outcome for this path.",
    followUp: "What could happen next? What would make you reconsider this alternative?",
  } : scenario.branches[answer.branch];
  if (!path?.choice) return null;
  return { path, reasoning: answer.reasoning.trim(), response: "" };
}
