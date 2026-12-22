import * as z from "zod/mini";
import { studySuggestions, studyTopics, type StudyTopic } from "./planTopics";

export const planKey = "sector.practice.plans.v1";
export const notesLimit = 8_000;
export const sections = {
  title: "Lesson title",
  objectives: "Objectives",
  prerequisites: "Prerequisites",
  maneuvers: "Maneuvers and tasks",
  reading: "Reading",
  mistakes: "Common mistakes",
  standards: "Completion standards",
};
export type Section = keyof typeof sections;
export type PlanFields = Record<Section, string>;
export const sectionKeys = Object.keys(sections) as Section[];

const headings: Record<Section, RegExp> = {
  title: /^(?:title|lesson(?: title| \d+)?)$/i,
  objectives: /^(?:lesson )?(?:objectives?|goals?|purpose)$/i,
  prerequisites: /^(?:pre[ -]?req(?:uisite)?s?|prior knowledge|before (?:the )?lesson|preparation)$/i,
  maneuvers: /^(?:maneuvers?(?: and tasks)?|manoeuvres?|flight tasks?|tasks?|exercises?|practice|activities)$/i,
  reading: /^(?:(?:required |assigned |suggested )?reading|references?|homework|study materials?)$/i,
  mistakes: /^(?:common )?(?:mistakes?|errors?|pitfalls?)$/i,
  standards: /^(?:completion standards?|standards? (?:of|for) completion|standards?|(?:success|completion) criteria)$/i,
};

// Whole-line veto. Splitting "no stalls, slow flight or steep turns" first
// would lose the negation. Held lines remain visible in the source notes.
const hold = [
  /\b(?:no|not|none|nor|never|avoid|without|skip|hold off|exclude\w*|except|defer\w*|postpone\w*|cancel\w*|delay\w*|omit\w*|drop|instead of|leave out|off limits|wait)\b/i,
  /\?|\b(?:only|or|maybe|might|may|possibly|possible|conditional|unless|if|later|tbd|pending|already|completed|last (?:time|lesson))\b/i,
  /\b(?:solo|endors\w*|authoriz\w*|sign[ -]?off|approved?|permission|cannot|\w+n't)\b/i,
];
const normalize = (value: string) => value.replace(/[‐‑–—]/g, "-").replaceAll("’", "'").replace(/\s+/g, " ").trim();

export type TopicMatch = { topic: StudyTopic; line: number };

export function draftPlan(notes: string) {
  const source = notes.split(/\r?\n/);
  const copies = new Map<Section, { line: number; value: string }[]>();
  const matches = new Map<string, TopicMatch>();
  const disputed = new Set<StudyTopic>();
  const held = new Set<number>();
  let section: Section | "hold" | undefined;

  function copy(field: Section, line: number, value: string) {
    const list = copies.get(field) ?? [];
    list.push({ line, value });
    copies.set(field, list);
  }

  for (const [index, raw] of source.entries()) {
    const line = index + 1;
    let value = raw.trim().replace(/^(?:[-*•#]+|\d+[.)])\s+/, "").trim();
    if (!value) {
      if (section !== "hold") section = undefined;
      continue;
    }
    const parts = value.match(/^(.+?)(?:\s*:\s*|\s+[–—-]\s+)(.*)$/);
    const heading = sectionKeys.find((field) => headings[field].test((parts?.[1] ?? value).trim()));
    if (heading) {
      section = heading;
      value = parts?.[2]?.trim() ?? "";
      if (!value) continue;
    } else if (parts && !parts[2]) {
      section = "hold";
    }

    // Do not turn a reading assignment, prior knowledge, a mistake or a
    // completion criterion into a suggested maneuver.
    if (section && section !== "hold" && section !== "maneuvers" && section !== "objectives" && section !== "title") {
      copy(section, line, value);
      continue;
    }
    const normalized = normalize(value);
    if (section === "hold" || hold.some((test) => test.test(normalized))) {
      held.add(line);
      for (const topic of studyTopics) {
        if (topic.match.test(normalized)) disputed.add(topic);
      }
      if (value.endsWith(":")) section = "hold";
      continue;
    }
    if (!section && /^(?:read\b|study\b|watch\b|review (?:chapter|AFH|PHAK)\b)/i.test(normalized)) {
      copy("reading", line, value);
      continue;
    }
    if (section) copy(section, line, value);
    const chunks = section ? [value] : value.split(/[,;]/).map((part) => part.trim()).filter(Boolean);
    for (const chunk of chunks) {
      const text = normalize(chunk);
      const found = studyTopics.map((topic) => ({ topic, at: text.search(topic.match) }))
        .filter(({ at }) => at >= 0).sort((a, b) => a.at - b.at);
      if (!found.length) {
        if (!section || section === "maneuvers") held.add(line);
        continue;
      }
      if (!section) copy("maneuvers", line, chunk);
      for (const { topic } of found) {
        if (!matches.has(topic.name)) matches.set(topic.name, { topic, line });
      }
    }
    if (section === "title") section = undefined;
  }

  // Conflicting instructions can be on different lines. Withhold the topic
  // regardless of order rather than letting a positive match take priority.
  const topics = [...matches.values()].filter(({ topic, line }) => {
    if (!disputed.has(topic)) return true;
    held.add(line);
    return false;
  });
  const suggested: Partial<PlanFields> = studySuggestions(topics.map(({ topic }) => topic));
  if (topics.length) {
    suggested.title = topics.slice(0, 3).map(({ topic }) => topic.name).join(" · ");
    suggested.maneuvers = topics.map(({ topic }) => topic.name).join("\n");
  }
  const fields = {} as PlanFields;
  const origins = {} as Record<Section, number[]>;
  for (const key of sectionKeys) {
    const items = (copies.get(key) ?? []).filter(({ value, line }) => {
      if (!disputed.size || (key !== "maneuvers" && key !== "objectives" && key !== "title")) return true;
      if (![...disputed].some((topic) => topic.match.test(normalize(value)))) return true;
      held.add(line);
      return false;
    });
    fields[key] = items.length ? items.map(({ value }) => value).join("\n") : suggested[key] ?? "";
    origins[key] = [...new Set(items.map(({ line }) => line))];
  }
  return { fields, origins, topics, source, held: [...held].sort((a, b) => a - b) };
}

export type Draft = ReturnType<typeof draftPlan>;

export function standardsReminder(value: string) {
  if (!value.trim()) return "Ask your instructor what to demonstrate, under which conditions and how they’ll assess it.";
  if (/\?|\b(?:tbd|tba|unknown|uncertain|maybe|pending|discuss|confirm|none|ask|unsure|n\/a)\b/i.test(value)) {
    return "These criteria look unsettled. Clarify them with your instructor.";
  }
  return "Review the wording and any limits with your instructor before using this draft.";
}

const text = z.string();
const entry = z.strictObject({
  id: text.check(z.minLength(1)),
  savedAt: z.int().check(z.gte(0), z.lte(8_640_000_000_000_000)),
  notes: text.check(z.maxLength(notesLimit)),
  fields: z.strictObject({
    title: text, objectives: text, prerequisites: text, reading: text, maneuvers: text, mistakes: text, standards: text,
  }),
});
const plans = z.array(entry);
export type SavedPlan = z.infer<typeof entry>;

export function saveVersion(notes: string, fields: PlanFields): SavedPlan {
  return { id: crypto.getRandomValues(new Uint32Array(3)).join("-"), savedAt: Date.now(), notes, fields };
}

export function parsePlans(raw: string | null): SavedPlan[] | null {
  if (raw === null) return [];
  try {
    const items = plans.parse(JSON.parse(raw));
    return new Set(items.map((item) => item.id)).size === items.length ? items : null;
  } catch {
    return null;
  }
}
