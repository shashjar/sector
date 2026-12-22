import { corpus } from "./corpus.ts";
import { GroundingResponse } from "../../lib/grounding.ts";
import { snapshot } from "./cases.ts";

const [mode, target, ...extra] = process.argv.slice(2).filter(arg => arg !== "--expanded");
if (extra.length || !(mode === "--check" && !target || mode === "--send" && target)) {
  throw new Error("Choose --check to generate locally, or --send <Sector origin> to use configured models.");
}
if (target && !/^https:\/\/sector-sandy\.vercel\.app$|^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(target)) {
  throw new Error("Use the public Sector origin or a local test server.");
}

const expanded = process.argv.includes("--expanded");

async function send(endpoint: string, body: Blob | string) {
  const response = await fetch(target + "/api/" + endpoint, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(65_000),
    headers: { "content-type": typeof body === "string" ? "application/json" : "audio/wav" }, body,
  });
  if (!response.ok) throw new Error(endpoint + " returned " + response.status);
  return response.json();
}

for (const { id, airport, wav, sha256, seconds } of await corpus(!expanded)) {
  if (mode === "--check") {
    console.log(JSON.stringify({ id, sha256, bytes: wav.size }));
    continue;
  }
  const start = performance.now();
  const speech = await send("transcribe", wav);
  const split = performance.now();
  const raw = speech.text.trim();
  const result = raw ? await send("ground", JSON.stringify({ transcript: raw, candidates: snapshot(airport) })) : null;
  const turns = result ? GroundingResponse.parse(result).transmissions : [];
  console.log(JSON.stringify({
    id, sha256, speech: speech.model, grounding: result?.model ?? null, raw,
    ...(expanded && { seconds, turns, speechMs: Math.round(split - start), groundMs: result ? Math.round(performance.now() - split) : null }),
    display: turns.map(turn => turn.corrected ?? turn.original).join(" ") || raw,
    callsigns: turns.flatMap(turn => turn.match === "matched" && turn.callsign ? [turn.callsign] : []),
    runways: turns.flatMap(turn => turn.instructions.flatMap(item => item.runway ? [item.runway] : [])),
    matches: turns.map(turn => turn.match),
  }));
}
