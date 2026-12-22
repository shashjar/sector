import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { encodeWav } from "../../lib/wav.ts";
import { GroundingResponse } from "../../lib/grounding.ts";
import { cases, snapshot } from "./cases.ts";

const [mode, target] = process.argv.slice(2);
if (!(mode === "--check" || (mode === "--send" && target))) {
  throw new Error("Choose --check to generate locally, or --send <Sector origin> to use configured models.");
}
if (target && !/^https:\/\/sector-sandy\.vercel\.app$|^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(target)) {
  throw new Error("Use the public Sector origin or a local test server.");
}

const folder = resolve(process.env.SECTOR_SPEECH_DIR || ".cache/speech", "node_modules/@echogarden/espeak-ng-emscripten");
const { version } = JSON.parse(await readFile(resolve(folder, "package.json"), "utf8"));
if (version !== "0.3.5") throw new Error("Use the pinned synthesizer in scripts/speech/README.md");
const { default: load } = await import(pathToFileURL(resolve(folder, "espeak-ng.js")).href);
const engine = await load();
const voice = new engine.eSpeakNGWorker();
const reference: { id: string; sha256: string }[] = JSON.parse(
  await readFile(new URL("./baseline.json", import.meta.url), "utf8"),
);
voice.set_voice("en-us");
voice.rate = 175;

async function send(endpoint: string, body: Blob | string) {
  const response = await fetch(target + "/api/" + endpoint, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(65_000),
    headers: { "content-type": typeof body === "string" ? "application/json" : "audio/wav" }, body,
  });
  if (!response.ok) throw new Error(endpoint + " returned " + response.status);
  return response.json();
}

for (const { id, text, airport } of cases) {
  const samples: number[] = [];
  voice.synthesize(text, (pcm: Int16Array) => {
    for (const sample of pcm) samples.push(sample / 32768);
  });
  const wav = encodeWav(Float32Array.from(samples), voice.samplerate);
  if (wav.size < 8044 || wav.size > 800044) throw new Error("Invalid clip length");
  const sha256 = createHash("sha256").update(new Uint8Array(await wav.arrayBuffer())).digest("hex");
  if (reference.find(row => row.id === id)?.sha256 !== sha256) throw new Error("Changed fixture " + id);
  if (mode === "--check") {
    console.log(JSON.stringify({ id, sha256, bytes: wav.size }));
    continue;
  }
  const speech = await send("transcribe", wav);
  const raw = speech.text.trim();
  const result = raw ? await send("ground", JSON.stringify({ transcript: raw, candidates: snapshot(airport) })) : null;
  const turns = result ? GroundingResponse.parse(result).transmissions : [];
  console.log(JSON.stringify({
    id, sha256, speech: speech.model, grounding: result?.model ?? null, raw,
    display: turns.map(turn => turn.corrected ?? turn.original).join(" ") || raw,
    callsigns: turns.flatMap(turn => turn.match === "matched" && turn.callsign ? [turn.callsign] : []),
    runways: turns.flatMap(turn => turn.instructions.flatMap(item => item.runway ? [item.runway] : [])),
    matches: turns.map(turn => turn.match),
  }));
}
