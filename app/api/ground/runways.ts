import { readFile } from "node:fs/promises";
import { join } from "node:path";

import type { RunwayProperties } from "@/lib/airspace";
import type { CandidateSet } from "@/lib/candidates";

let published: Promise<Map<string, Set<string>>> | undefined;

async function readDesignators() {
  const data = await readFile(join(process.cwd(), "public/data/runways.geojson"), "utf8");
  const { features }: { features: { properties: RunwayProperties }[] } = JSON.parse(data);
  const index = new Map<string, Set<string>>();
  for (const { properties: { airport, designator } } of features) {
    const ends = index.get(airport) ?? new Set<string>();
    for (const end of designator.split("/")) ends.add(end);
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
    return new Map<string, Set<string>>();
  });
  const ends = (await published).get(airport);
  return runways.filter(({ designator }) => ends?.has(designator));
}
