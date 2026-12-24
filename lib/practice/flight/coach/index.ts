// The instructor consumes a pilot projection, never the controller's world,
// a clearance ledger or future traffic. Only the host can move controls.
export type Task = Readonly<{ id: string; question: string; hint: string; example: string }>;
export type Observation = Readonly<{
  run: string;
  branch: number;
  tick: number;
  task: Task | null;
  yoke: "pilot" | "assist";
  handling: boolean;
  traffic: boolean;
  radio: boolean;
  editing: boolean;
  /** Quiet between explicit visits when the instructor is on demand. */
  closed?: boolean;
}>;
export type Mode = "independent" | "guided";
export type Choice = Mode | "defer" | "unable" | "return" | "decline" | "hint" | "example";
type Help = "none" | "hint" | "example";
type Stage = "observe" | "attempt" | "hint" | "example";
type Aside = "defer" | "unable" | "decline";
type Kind = Choice | "attempt" | "call" | "yoke" | "question" | "change" | "interrupt";
type Submission = Readonly<{ kind: "attempt" | "call"; text: string }>;
export type Entry = Readonly<{
  run: string; branch: number; tick: number; ordinal: number; sequence: number;
  source: "pilot" | "instructor" | "session";
  kind: Kind;
  task: string | null;
  text: string;
  help: Help;
}>;
export const historyLimit = 96;

export type Coach = Readonly<{
  observation: Observation;
  // Remains stable through quiet ticks. A stale callback from a different
  // decision, interruption, branch or discarded trial cannot unlock a hint.
  ticket: object;
  mode: Mode;
  aside: Aside | null;
  stage: Stage;
  attempt: string | null;
  help: Help;
  history: readonly Entry[];
  omitted: number;
}>;

export function workload(o: Observation) {
  if (o.closed) return "closed";
  if (o.handling) return "handling";
  if (o.traffic) return "traffic";
  if (o.radio) return "radio";
  if (o.editing) return "editing";
  return null;
}

function log(c: Coach, source: Entry["source"], kind: Kind, text: string): Coach {
  const { run, branch, tick, task } = c.observation;
  const sequence = c.history.length + c.omitted + 1;
  const last = c.history.at(-1);
  const ordinal = last?.tick === tick ? last.ordinal + 1 : 1;
  const entry = { run, branch, tick, ordinal, sequence, task: task?.id ?? null, kind, source, text, help: c.help };
  const history = [...c.history, entry];
  return {
    ...c, ticket: {}, history: history.slice(-historyLimit), omitted: Math.max(0, sequence - historyLimit),
  };
}

const empty = { stage: "observe", attempt: null, aside: null, help: "none" } as const;
export function startCoach(observation: Observation): Coach {
  return { observation, ...empty, mode: "independent", ticket: {}, history: [], omitted: 0 };
}

export function options(c: Coach): readonly Choice[] {
  const mode = c.mode === "guided" ? "independent" : "guided";
  if (workload(c.observation)) return [];
  if (!c.observation.task || c.mode === "independent") return [mode];
  if (c.aside) return [mode, "return"];
  switch (c.stage) {
    case "observe": return [mode, "defer", "unable"];
    case "attempt": return [mode, "hint", "decline", "defer", "unable"];
    case "hint": return [mode, "example", "defer", "unable"];
    case "example": return [mode, "defer", "unable"];
  }
}

function showing(c: Coach) {
  return c.mode === "guided" && !!c.observation.task && !workload(c.observation) && !c.aside;
}

export function instructor(c: Coach) {
  const task = c.observation.task;
  if (!task || !showing(c)) return null;
  switch (c.stage) {
    case "observe": return task.question;
    case "attempt": return "What would you keep or change?";
    case "hint": return task.hint;
    case "example": return task.example;
  }
}

// Never put an unrevealed comparison, original transcript or history in
// the instructor's active props. Its ticket only addresses cue choices.
export function coachSeat(c: Coach) {
  return {
    ticket: c.ticket, mode: c.mode, stage: c.stage, aside: c.aside,
    quiet: !!workload(c.observation), allowed: options(c), cue: instructor(c),
  } as const;
}
export type CoachSeat = ReturnType<typeof coachSeat>;

function offer(before: Coach, after: Coach) {
  const question = instructor(after);
  if (!question || (after.stage !== "observe" && after.stage !== "attempt")) return after;
  if (before.observation.task?.id === after.observation.task?.id && question === instructor(before)) return after;
  return log(after, "instructor", "question", question);
}

const phrases = {
  independent: "Independent practice selected", guided: "Guided practice selected",
  decline: "Declined a hint", unable: "Unable to respond", defer: "Deferred the question",
  return: "Requested the question again",
};
const priorStage = (c: Coach) => c.attempt === null ? "observe" : "attempt";
const interruption = {
  closed: "Instructor closed", handling: "Instructor paused for aircraft control", traffic: "Instructor paused for traffic",
  radio: "Instructor paused for the radio", editing: "Instructor paused while you wrote",
};

export function choose(c: Coach, ticket: object, choice: Choice): Coach {
  if (ticket !== c.ticket || !options(c).includes(choice)) return c;
  switch (choice) {
    case "independent": case "guided":
      return offer(c, log({ ...c, mode: choice, stage: priorStage(c) }, "pilot", choice, phrases[choice]));
    case "defer": case "unable": case "decline":
      return log({ ...c, aside: choice, stage: priorStage(c) }, "pilot", choice, phrases[choice]);
    case "return":
      return offer(c, log({ ...c, aside: null }, "pilot", choice, phrases[choice]));
    case "hint": case "example": {
      const help = c.help === "example" ? c.help : choice;
      return log({ ...c, stage: choice, help }, "instructor", choice, c.observation.task![choice]);
    }
  }
}

/** Committed host observations only. A submitted attempt is the pilot's
 * original text, independent of receipt, correctness or any clearance. */
export function observe(c: Coach, o: Observation, submitted?: Submission): Coach {
  const before = c.observation;
  if (before.run !== o.run || before.branch !== o.branch || o.tick < before.tick || !Number.isSafeInteger(o.tick)) return c;
  let next = { ...c, observation: o };
  const changed = before.task?.id !== o.task?.id;
  if (changed) next = log({ ...next, ...empty }, "session", "change", "Practice question changed");
  if (before.yoke !== o.yoke) {
    const who = o.yoke === "pilot" ? "Pilot" : "Center yoke assist";
    next = log(next, "pilot", "yoke", who + " took pitch and roll");
  }
  const demand = workload(o);
  if (demand !== workload(before)) {
    next = { ...next, ticket: {}, stage: priorStage(next) };
    if (!changed && demand && showing(c)) next = log(next, "session", "interrupt", interruption[demand]);
  }
  if (submitted?.text.trim()) {
    // A clarification, standby or unrecognized transmission is still the
    // pilot's own wording. It does not stand in for the attempted task.
    next = !changed && o.task && submitted.kind === "attempt"
      ? log({ ...next, attempt: submitted.text, stage: "attempt" }, "pilot", "attempt", submitted.text)
      : log(next, "pilot", "call", submitted.text);
  }
  return offer(c, next);
}
