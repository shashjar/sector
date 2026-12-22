import { describe, expect, it } from "vitest";
import {
  categories, categoryKeys, detailLimit, emptyProfile, linkStatus, maxEntries, maxSources, newEntry,
  parseProfile, reviewProfile, sourceGaps, type Profile, type SourceDocument,
} from "./aircraftProfile";

function complete(): Profile {
  const aircraft = { identifier: "Trainer", model: "Mockup", configuration: "Classroom" };
  const source = { ...emptyProfile().sources[0], title: "Exercise", revision: "A", appliesTo: "Mockup" };
  return {
    aircraft,
    sources: [source],
    entries: categoryKeys.map(category => ({
      ...newEntry(category), label: categories[category], value: "1", units: "points",
      condition: "Exercise only", locator: "Page 1", link: { aircraft, source },
    })),
  };
}

function manual(): SourceDocument {
  return { id: "extra", kind: "manual", title: "School notes", revision: "A", appliesTo: "Classroom" };
}

describe("aircraft study profiles", () => {
  it("starts with no aircraft values, numbers or suggested steps", () => {
    const profile = emptyProfile();
    expect(profile.entries).toEqual([]);
    expect(profile.aircraft).toEqual({ identifier: "", model: "", configuration: "" });
    expect(sourceGaps(profile.sources[0])).toEqual(["title", "revision", "applicability"]);
    expect(reviewProfile(profile).map(flag => flag.title)).toEqual([
      "Aircraft details", "School or aircraft checklist", ...Object.values(categories),
    ]);
    expect(reviewProfile(complete())).toEqual([]);
  });

  it("flags absent values, units, conditions, references and placeholder text", () => {
    const profile = complete();
    profile.sources[0] = { ...profile.sources[0], revision: " tbd " };
    const speed = profile.entries.find(item => item.category === "speed")!;
    Object.assign(speed, { value: "ask instructor", units: "?", condition: "unknown", link: null, locator: " " });
    const fuel = profile.entries.find(item => item.category === "fuel")!;
    fuel.units = "";
    const step = profile.entries.find(item => item.category === "step")!;
    step.value = "—";
    const issues = reviewProfile(profile).filter(flag => flag.kind === "Missing");
    expect(issues.map(issue => issue.detail)).toEqual([
      "Add revision.", "Add units.", "Add page or section, document link, speed value, units, conditions.", "Add value or wording.",
    ]);
    expect(issues[2].targets).toEqual([{ tab: "Entries", category: "speed", entryId: speed.id }]);
    fuel.value = "A written description";
    expect(reviewProfile(profile).some(issue => issue.title === fuel.label && issue.kind === "Missing")).toBe(false);
  });

  it("keeps the original document and aircraft context across changes, removals and saves", () => {
    const profile = complete();
    const source = manual();
    const entry = profile.entries[0];
    entry.link = { source, aircraft: profile.aircraft };
    profile.sources.push(source);
    expect(linkStatus(profile, entry)).toBe("unchanged");
    for (const key of ["kind", "title", "revision", "appliesTo"]) {
      profile.sources[1] = { ...source, [key]: key === "kind" ? "supplement" : "Changed" };
      expect(linkStatus(profile, entry)).toBe("document");
      expect(reviewProfile(profile).filter(flag => flag.kind === "Changed")).toHaveLength(1);
    }
    profile.sources.pop();
    expect(linkStatus(profile, entry)).toBe("removed");
    const copy = parseProfile(structuredClone(profile))!;
    expect(copy.entries[0].link?.source).toEqual(source);
    profile.sources.push(source);
    for (const key of ["model", "configuration", "identifier"]) {
      profile.aircraft = { ...entry.link.aircraft, [key]: "Different" };
      expect(linkStatus(profile, entry)).toBe("aircraft");
    }
    expect(entry.link.aircraft.identifier).toBe("Trainer");
  });

  it("flags different document revisions and competing values, retaining every comparison target", () => {
    const profile = complete();
    const original = profile.entries[0];
    original.label = "A-B";
    const alternate = { ...original, label: "a b", id: "two", value: "2", condition: "Other" };
    const third = { ...original, label: "A_B", id: "three", units: "PTS" };
    profile.entries.push(alternate, third);
    profile.sources.push(manual(), { ...manual(), id: "new", title: "school NOTES", revision: "B" });
    const flags = reviewProfile(profile);
    expect(flags.map(flag => flag.kind)).toEqual(["Difference", "Difference"]);
    expect(flags.map(flag => flag.targets.length)).toEqual([2, 3]);
    expect(flags[1].targets).toEqual([original, alternate, third].map(item => ({
      tab: "Entries", category: "equipment", entryId: item.id,
    })));
    alternate.value = "1";
    expect(reviewProfile(profile)).toHaveLength(2);
    third.units = "points";
    expect(reviewProfile(profile)).toHaveLength(1);
    profile.sources.pop();
    expect(reviewProfile(profile)).toEqual([]);
  });

  it("validates stored drafts and rejects duplicates, malformed records and unbounded content", () => {
    const profile = complete();
    const partial = emptyProfile();
    expect(parseProfile(partial)).toBeNull();
    partial.aircraft.identifier = "Draft";
    expect(parseProfile(partial)).toEqual(partial);
    expect(parseProfile(profile)).toEqual(profile);
    const item = profile.entries[0];
    for (const candidate of [
      null, {}, { ...profile, sources: [manual()] }, { ...profile, sources: [...profile.sources, manual(), manual()] },
      { ...profile, entries: [item, item] }, { ...profile, entries: [{ ...item, category: "other" }] },
      { ...profile, entries: [{ ...item, value: "a".repeat(detailLimit + 1) }] },
      { ...profile, entries: [{ ...item, link: { source: manual() } }] },
      { ...profile, entries: Array.from({ length: maxEntries + 1 }, () => newEntry("limit")) },
      { ...profile, sources: [...profile.sources, ...Array.from({ length: maxSources }, (_, i) => ({ ...manual(), id: String(i) }))] },
    ]) expect(parseProfile(candidate)).toBeNull();
  });
});
