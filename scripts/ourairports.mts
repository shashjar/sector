import { parse } from "csv-parse/sync";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

const SOURCE = "https://davidmegginson.github.io/ourairports-data";
const INPUTS = [
  ["airports.csv", "ident", "name", "type", "iso_country", "latitude_deg", "longitude_deg", "icao_code"],
  ["runways.csv", "airport_ident", "closed", "le_ident", "he_ident", "length_ft"],
  ["airport-frequencies.csv", "airport_ident", "type", "frequency_mhz"],
] as const;

export type Row = Record<string, string>;

/** An ordinary build can run offline. Refresh fetches the entire snapshot. */
export async function loadOurAirports(directory: string, refresh = false) {
  const files = await Promise.all(INPUTS.map(async ([name, ...columns]) => {
    const path = join(directory, name);
    const download = refresh || !existsSync(path);
    let contents: string;
    if (download) {
      const response = await fetch(`${SOURCE}/${name}`, { signal: AbortSignal.timeout(60_000) });
      if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
      contents = await response.text();
    } else {
      contents = await readFile(path, "utf8");
    }
    const rows: Row[] = parse(contents, { columns: true, skip_empty_lines: true, bom: true });
    if (!rows.length || !columns.every((column) => Object.hasOwn(rows[0], column))) {
      throw new Error(`${name}: empty or missing required columns`);
    }
    return { name, path, rows, contents, download };
  }));

  // Don't touch the last usable cache until all three inputs have been
  // downloaded and parsed. Stage writes so a partial CSV never replaces one.
  const updates = files.filter((file) => file.download);
  if (updates.length) {
    await mkdir(directory, { recursive: true });
    const staging = await mkdtemp(join(directory, ".download-"));
    try {
      for (const file of updates) await writeFile(join(staging, file.name), file.contents);
      for (const file of updates) await rename(join(staging, file.name), file.path);
    } finally {
      await rm(staging, { recursive: true, force: true });
    }
  }

  // A rebuild with cached files must not make old source data look newer.
  const timestamps = await Promise.all(files.map(async ({ path }) => (await stat(path)).mtimeMs));
  const [airportRows, runwayRows, frequencyRows] = files.map((file) => file.rows);
  return { airportRows, runwayRows, frequencyRows, updatedAt: new Date(Math.min(...timestamps)).toISOString() };
}
