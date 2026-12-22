import { expect, test } from "vitest";
import { buildBriefing, checkpoints } from "./briefing";
import { comparisonStatus, exportBriefing, maxFileBytes, parseBriefing, savedSources } from "./briefingFile";

const plan = buildBriefing()!;
const file = exportBriefing(plan, checkpoints(plan).map(p => ({ changes: p.title, decision: p.cue })),
  { notam: "Runway closed", tfr: "Check times", revision: "Postpone" });

test("study copies round trip and cover five products plus NOTAMs and TFRs", () => {
  expect(parseBriefing(JSON.stringify(file))).toEqual(file);
  expect(savedSources(file).map(row => row.id)).toEqual(["metar", "taf", "wind", "pirep", "advisory", "notam", "tfr"]);
});

test("rejects invalid schema, oversized content, mismatched points, missing notices and unknown versions", () => {
  for (const raw of ["{", " ".repeat(maxFileBytes + 1), ...[
    { format: "v2" }, { notes: file.notes.slice(1) }, { notices: {} }, { savedAt: -1 },
    { plan: { ...plan, href: "https://example.org" } }, { plan: { ...plan, route: "A".repeat(241) } },
  ].map(patch => JSON.stringify({ ...file, ...patch }))]) expect(parseBriefing(raw)).toBeNull();
});

test("missing comparisons are neither unchanged nor verified", () => {
  expect(comparisonStatus("RWY 09 CLSD", "  ")).toBe("Not compared");
  expect(comparisonStatus("RWY 09 CLSD", "RWY 09 CLSD\n")).toBe("Same text");
  expect(comparisonStatus("RWY 09 CLSD", "RWY 09R CLSD")).toBe("Text changed");
});
