import { mkdir, writeFile } from "node:fs/promises";
import { validateClip } from "../../lib/wav.ts";
import { radioLabels } from "./radio.ts";

// Only retrieve the licensed TartanAviation test excerpts. No AI or live radio requests.
const dataset = "twangodev/tartanaviation-atc-adsb-utterances";
const revision = "bc588362d2f877e6ba0910fe7b6e035649d43918";
const origin = "https://datasets-server.huggingface.co";
const folder = ".cache/speech";
await mkdir(folder, { recursive: true });
async function get(url: URL) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error("Sample download failed with HTTP " + response.status);
  return response;
}
const args = process.argv.slice(2);
if (args.length && (args.length !== 1 || args[0] !== "--extended")) throw new Error("Expected --extended or no arguments");
const extended = args.length > 0;
const pending = new Set(radioLabels(extended ? "extended" : "radio").map(label => label.id));
const windows = extended ? [16000, 45000, 67500, 90000, 124000, 180000, 310000].map(offset => [offset, 40])
  : [[0, 11], [7000, 12]];
const metadata = [];
for (const [offset, length] of windows) {
  const url = new URL("/rows", origin);
  url.search = new URLSearchParams({ dataset, config: "default", split: "train", offset: String(offset), length: String(length) }).toString();
  const { rows } = await (await get(url)).json();
  for (const { row_idx: index, row } of rows) {
    if (!pending.delete("kagc-" + index)) continue;
    const src = new URL(row.audio[0].src);
    const path = "/" + dataset + "/--/" + revision + "/--/default/train/" + index + "/audio/audio.wav";
    if (row.airport !== "kagc" ||
        src.origin !== origin || !["/assets", "/cached-assets"].some(prefix => src.pathname === prefix + path)) {
      throw new Error("Dataset changed. Review annotations before running the benchmark.");
    }
    const bytes = new Uint8Array(await (await get(src)).arrayBuffer());
    if (validateClip(bytes)) throw new Error("Unexpected audio at row " + index);
    await writeFile(folder + "/cmu-" + index + ".wav", bytes);
    metadata.push({ row_idx: index, row: { airport: row.airport, tails: row.tails } });
  }
}
if (pending.size) throw new Error("Missing rows " + [...pending].join(", "));
await writeFile(folder + (extended ? "/extended.json" : "/radio.json"), JSON.stringify({ rows: metadata }));
