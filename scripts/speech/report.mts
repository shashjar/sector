import { readFile } from "node:fs/promises";
import { labels } from "./corpus.ts";
import { radioLabels } from "./radio.ts";
import { evaluate } from "./evaluate.ts";
import { matchers, recognizers } from "./models.ts";

const [folder, condition, radioFolder] = process.argv.slice(2);
const pooled = condition === "common";
if (!folder || (pooled && !radioFolder)) throw new Error("Supply run directories. See scripts/speech/README.md.");
const all = pooled ? [...labels, ...radioLabels] : condition === "radio" ? radioLabels : labels;
const hashes = new Map<string, string>();
const unpriced = new Set<string>();
const runs = await Promise.all(recognizers.map(async speech => {
  const rows = [];
  for (const dir of pooled ? [folder, radioFolder] : [folder]) {
    const file = dir + "/" + speech.split("/")[1] + ".jsonl";
    const data = (await readFile(file, "utf8")).trim().split(/\r?\n/).map(line => JSON.parse(line));
    for (const r of data) {
      if (!hashes.has(r.id)) hashes.set(r.id, r.sha256);
      if (r.cost == null || r.raw === "") unpriced.add(r.id);
      rows.push(r);
    }
  }
  return { speech, rows };
}));
const subset = all.filter(l => pooled ? !unpriced.has(l.id) : !condition || condition === l.condition);
if (!subset.length) throw new Error("No matching clips.");
for (const { speech, rows } of runs) {
  for (const grounding of matchers) {
    const result = evaluate(rows, all, hashes, speech, grounding);
    const summary = subset.length === all.length ? result : evaluate(rows, subset, hashes, speech, grounding);
    console.log(JSON.stringify({ speech, grounding, n: subset.length, ...summary }));
  }
}
