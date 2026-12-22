import { appendFile, mkdir, readFile } from "node:fs/promises";
import { generateObject, NoTranscriptGeneratedError, transcribe } from "ai";
import { groundingPrompt } from "../../app/api/ground/prompt";
import { groundingModel } from "../../app/api/ground/model";
import { readGroundingRequest } from "../../app/api/ground/request";
import { fieldRunways } from "../../app/api/ground/runways";
import { verifyTransmissions } from "../../app/api/ground/verify";
import { validateClip } from "../../lib/wav";
import { snapshot } from "./cases";
import { corpus } from "./corpus";
import { radioCorpus } from "./radio";
import { matchers, recognizers } from "./models";

async function benchmark() {
  const args = process.argv.slice(2);
  const radio = args.includes("--extended") ? "extended" : args.includes("--radio") ? "radio" : null;
  const [mode, run, ...extra] = radio ? args.filter(arg => arg !== "--" + radio) : args;
  if (extra.length || (mode === "--check" && run)) throw new Error("Unexpected arguments");
  if (!(mode === "--check" || mode === "--send" && run && /^[a-z0-9-]+$/.test(run))) {
    throw new Error("Use --check or --send <run-name>");
  }
  const clips = radio ? await radioCorpus(radio)
    : (await corpus()).map(clip => ({ ...clip, candidates: snapshot(clip.airport) }));
  const folder = ".cache/speech/" + run;
  for (const clip of clips) {
    if (validateClip(new Uint8Array(await clip.wav.arrayBuffer()))) throw new Error("Invalid WAV " + clip.id);
  }
  if (mode === "--send") {
    if (!process.env.AI_GATEWAY_API_KEY?.trim()) throw new Error("Set AI_GATEWAY_API_KEY");
    await mkdir(folder, { recursive: true });
  }
  async function evaluate(speech: string, index: number) {
    const file = folder + "/" + speech.split("/")[1] + ".jsonl";
    // Save each completed step so an interrupted run doesn't pay for it twice.
    const previous = mode === "--check" ? "" : await readFile(file, "utf8").catch(error => {
      if (error.code === "ENOENT") return "";
      throw error;
    });
    const rows = previous.trim().split("\n").filter(Boolean).map(line => JSON.parse(line));
    if (rows.some(row => !clips.some(clip => clip.id === row.id && clip.sha256 === row.sha256) ||
      row.speech !== speech || (row.grounding && !matchers.includes(row.grounding)))) {
      throw new Error("Different corpus or model");
    }
    for (const [n, { id, candidates, wav, sha256, seconds }] of clips.entries()) {
      const audio = new Uint8Array(await wav.arrayBuffer());
      const saved = rows.filter(row => row.id === id);
      const base = { speech, id, sha256, seconds };
      let raw = saved.find(row => !row.grounding)?.raw;
      if (mode === "--check") raw = "Stand by.";
      if (raw === undefined) {
        const start = performance.now();
        const result = await transcribe({ model: speech, audio, maxRetries: 1, abortSignal: AbortSignal.timeout(60000) })
          .catch(error => {
            if (NoTranscriptGeneratedError.isInstance(error)) return null;
            throw error;
          });
        raw = result?.text.trim() ?? "";
        await appendFile(file, JSON.stringify({ ...base, raw, speechMs: Math.round(performance.now() - start),
          noTranscript: !result, cost: result?.providerMetadata?.gateway?.cost }) + "\n");
      }
      // Counterbalance order. Both matchers get the exact same text.
      for (let i = 0; i < matchers.length; i++) {
        const grounding = matchers[(i + index + n) % matchers.length];
        if (saved.some(row => row.grounding === grounding)) continue;
        const start = performance.now();
        if (!raw) {
          await appendFile(file, JSON.stringify({ ...base, grounding, groundMs: null, turns: [] }) + "\n");
          continue;
        }
        const request = new Request("http://localhost/api/ground", {
          method: "POST", body: JSON.stringify({ transcript: raw, candidates }),
        });
        const data = await readGroundingRequest(request);
        if (data instanceof Response) throw new Error("Invalid snapshot");
        data.candidates.runways = await fieldRunways(data.candidates);
        const prompt = groundingPrompt(data.transcript, data.candidates);
        if (mode === "--check") continue;
        const result = await generateObject({ ...groundingModel(grounding), ...prompt, maxRetries: 1, abortSignal: AbortSignal.timeout(60000) });
        let turns;
        try {
          turns = verifyTransmissions(data.transcript, result.object.transmissions, data.candidates);
        } catch {
          turns = null; // Production would fall back to the unlinked transcript.
        }
        await appendFile(file, JSON.stringify({ ...base, grounding, turns, groundMs: Math.round(performance.now() - start),
          input: result.usage.inputTokens, output: result.usage.outputTokens, cost: result.providerMetadata?.gateway?.cost }) + "\n");
      }
      if (mode !== "--check") console.log(speech, id, "done");
    }
  }
  await Promise.all(recognizers.map(evaluate));
  console.log(mode, clips.length, "clips per speech model");
}

// SDK errors may contain credentials, request bodies or provider responses.
benchmark().catch(error => {
  const reason = error?.lastError ?? error;
  console.error("Benchmark stopped", reason?.name, reason?.statusCode ?? "check setup");
  process.exitCode = 1;
});
