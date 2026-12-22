import { readFile } from "node:fs/promises";
import { join } from "node:path";

import type { RunwayProperties } from "@/lib/airspace";
import type { CandidateSet } from "@/lib/candidates";
import { runwaySpokenForms } from "@/lib/phonetics";

export function runwayKey(value: string): string | null {
  const key = value.trim().toUpperCase();
  return /^(0?[1-9]|[12]\d|3[0-6])[LRC]?$/.test(key) ? key.replace(/^0/, "") : null;
}

type Directory = Map<string, Map<string, string>>;
let published: Promise<Directory> | undefined;

async function readDesignators() {
  const data = await readFile(join(process.cwd(), "public/data/runways.geojson"), "utf8");
  const { features }: { features: { properties: RunwayProperties }[] } = JSON.parse(data);
  const index: Directory = new Map();
  for (const { properties: { airport, designator } } of features) {
    const ends = index.get(airport) ?? new Map<string, string>();
    for (const end of designator.split("/")) {
      const key = runwayKey(end);
      if (key) ends.set(key, end);
    }
    index.set(airport, ends);
  }
  return index;
}

// Only offer runway ends present in both the clip snapshot and the airport
// database. A stale client list must not authorize a runway at another field.
export async function fieldRunways({ airport, runways }: CandidateSet) {
  if (!airport || !runways?.length) return [];
  published ??= readDesignators().catch(() => {
    published = undefined;
    return new Map();
  });
  const ends = (await published).get(airport);
  const seen = new Set<string>();
  return runways.flatMap(end => {
    const key = runwayKey(end.designator);
    const designator = key && ends?.get(key);
    if (!designator || seen.has(designator)) return [];
    seen.add(designator);
    return [end.designator === designator ? end : { ...end, designator, spoken: runwaySpokenForms(designator) }];
  });
}
