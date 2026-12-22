import * as z from "zod/mini";

export const documents = {
  manual: "Flight manual",
  supplement: "Supplement",
  checklist: "School or aircraft checklist",
} as const;
export const categories = {
  equipment: "Installed equipment",
  fuel: "Fuel system",
  limit: "Limitations",
  speed: "Reference speeds",
  step: "Checklist steps",
} as const;
export type Category = keyof typeof categories;
export const categoryKeys = Object.keys(categories) as Category[];
export const maxSources = 32;
export const maxEntries = 200;
export const textLimit = 160;
export const detailLimit = 600;
export const primarySource = "checklist";

const text = z.string().check(z.maxLength(textLimit));
const detail = z.string().check(z.maxLength(detailLimit));
const key = z.string().check(z.minLength(1), z.maxLength(80));
const identity = z.strictObject({ identifier: text, model: text, configuration: detail });
const document = z.strictObject({
  id: key, kind: z.enum(["manual", "supplement", "checklist"]),
  title: text, revision: text, appliesTo: detail,
});
const entry = z.strictObject({
  id: key, category: z.enum(["equipment", "fuel", "limit", "speed", "step"]),
  label: text, value: detail, units: text, condition: detail,
  locator: text,
  // Retain exactly which aircraft and document the learner linked. Changing
  // a source never silently transfers old steps or numbers to a new edition.
  link: z.nullable(z.strictObject({ aircraft: identity, source: document })),
});
export const profileSchema = z.strictObject({
  aircraft: identity,
  sources: z.array(document).check(z.minLength(1), z.maxLength(maxSources)),
  entries: z.array(entry).check(z.maxLength(maxEntries)),
});

export type Profile = z.infer<typeof profileSchema>;
export type Aircraft = Profile["aircraft"];
export type SourceDocument = z.infer<typeof document>;
export type Entry = z.infer<typeof entry>;

export function newId() {
  return crypto.getRandomValues(new Uint32Array(3)).join("-");
}

export function emptyProfile(): Profile {
  return {
    aircraft: { identifier: "", model: "", configuration: "" },
    sources: [{ id: primarySource, kind: "checklist", title: "", revision: "", appliesTo: "" }],
    entries: [],
  };
}

export function newEntry(category: Category): Entry {
  return { id: newId(), category, label: "", value: "", units: "", condition: "", locator: "", link: null };
}

export function parseProfile(value: unknown): Profile | null {
  const parsed = profileSchema.safeParse(value);
  if (!parsed.success) return null;
  const { sources, entries, aircraft } = parsed.data;
  if (!aircraft.identifier.trim() || sources[0].id !== primarySource || sources[0].kind !== "checklist") return null;
  if (new Set(sources.map(source => source.id)).size !== sources.length ||
      new Set(entries.map(item => item.id)).size !== entries.length) return null;
  return parsed.data;
}

export function citation({ title, kind, revision }: SourceDocument) {
  return `${title.trim() || documents[kind]} · ${revision.trim() || "No revision"}`;
}

export function missing(text: string) {
  return /^(?:|[?–—-]+|unknown|tbd|unspecified|n\/?a)$/i.test(text.trim());
}

function gaps(fields: Record<string, string>) {
  return Object.keys(fields).filter(key => missing(fields[key]));
}

export function sourceGaps(source: SourceDocument) {
  return gaps({ title: source.title, revision: source.revision, applicability: source.appliesTo });
}

export function linkStatus(profile: Profile, entry: Entry) {
  if (!entry.link) return "missing";
  const { aircraft, source } = entry.link;
  const current = profile.sources.find(item => item.id === source.id);
  if (!current) return "removed";
  if (current.kind !== source.kind || current.title !== source.title || current.revision !== source.revision ||
      current.appliesTo !== source.appliesTo) return "document";
  if (profile.aircraft.identifier !== aircraft.identifier || profile.aircraft.model !== aircraft.model ||
      profile.aircraft.configuration !== aircraft.configuration) return "aircraft";
  return "unchanged";
}

export type Destination =
  | { tab: "Aircraft"; sourceId?: typeof primarySource }
  | { tab: "Sources"; sourceId?: string }
  | { tab: "Entries"; category: Category; entryId?: string };

export interface ReviewFlag {
  kind: "Missing" | "Changed" | "Difference";
  title: string;
  detail: string;
  targets: Destination[];
}

// Compare repeated names only. Preserve all digits, qualifiers and units in
// recorded values. There is no conversion or choice of a preferred source.
function topic(value: string) {
  return value.normalize("NFKC").toUpperCase().replace(/[\s_–—-]/g, "");
}

function groups<T>(items: T[], name: (item: T) => string) {
  const result = new Map<string, T[]>();
  for (const item of items) {
    const key = topic(name(item));
    if (!key || missing(name(item))) continue;
    const group = result.get(key);
    if (group) group.push(item);
    else result.set(key, [item]);
  }
  return result.values();
}

function sourceTarget(source: SourceDocument): Destination {
  return source.id === primarySource ? { tab: "Aircraft", sourceId: primarySource } : { tab: "Sources", sourceId: source.id };
}

function entryTarget(entry: Entry): Destination {
  return { tab: "Entries", category: entry.category, entryId: entry.id };
}

export function reviewProfile(profile: Profile): ReviewFlag[] {
  const { aircraft, entries, sources } = profile;
  const flags: ReviewFlag[] = [];
  function missingFields(title: string, fields: string[], target: Destination) {
    if (fields.length) flags.push({ kind: "Missing", title, detail: `Add ${fields.join(", ")}.`, targets: [target] });
  }
  missingFields("Aircraft details", gaps({
    identifier: aircraft.identifier, model: aircraft.model, configuration: aircraft.configuration,
  }), { tab: "Aircraft" });

  for (const source of sources) {
    missingFields(source.title || documents[source.kind], sourceGaps(source), sourceTarget(source));
  }
  for (const same of groups(sources, item => item.title)) {
    if (new Set(same.map(item => item.revision.trim()).filter(value => !missing(value))).size > 1) {
      flags.push({
        kind: "Difference", title: same[0].title,
        detail: "Different revisions share this document name. Confirm which edition applies.",
        targets: same.map(sourceTarget),
      });
    }
  }

  for (const category of categoryKeys) {
    if (!entries.some(item => item.category === category)) {
      flags.push({
        kind: "Missing", title: categories[category], detail: "No entries recorded for this category.",
        targets: [{ tab: "Entries", category }],
      });
    }
  }
  for (const item of entries) {
    const title = item.label.trim() || categories[item.category];
    const fields = gaps({ name: item.label, "value or wording": item.value, "page or section": item.locator });
    const status = linkStatus(profile, item);
    if (status === "missing") fields.push("document link");
    if (item.category === "speed" && !missing(item.value) && !/\d/.test(item.value)) fields.push("speed value");
    if (item.category === "speed" || (["limit", "fuel"].includes(item.category) && /\d/.test(item.value))) {
      if (missing(item.units)) fields.push("units");
    }
    if ((item.category === "speed" || item.category === "limit") && missing(item.condition)) fields.push("conditions");
    missingFields(title, fields, entryTarget(item));
    if (status !== "missing" && status !== "unchanged") {
      const detail = status === "aircraft" ? "Aircraft details changed since linking."
        : status === "removed" ? "The linked source was removed." : "The linked document details changed.";
      flags.push({ kind: "Changed", title, detail: detail + " Recheck the original reference.", targets: [entryTarget(item)] });
    }
  }
  for (const same of groups(entries.filter(item => !missing(item.value)), item => item.label)) {
    const versions = new Set(same.map(item => JSON.stringify([item.value.trim(), item.units.trim()])));
    if (versions.size > 1) {
      flags.push({
        kind: "Difference", title: same[0].label,
        detail: "Different values, wording or units share this name. Compare conditions and sources with your instructor.",
        targets: same.map(entryTarget),
      });
    }
  }
  return flags;
}
