import { readFile } from "node:fs/promises";
import { score } from "./metrics.ts";

const baseline = JSON.parse(await readFile(new URL("./baseline.json", import.meta.url), "utf8"));
const file = process.argv[2];
const rows = file
  ? (await readFile(file, "utf8")).trim().split(/\r?\n/).map(line => JSON.parse(line))
  : baseline;
console.table(score(rows, baseline));
