import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { encodeWav } from "../../lib/wav.ts";

/** A deterministic, synthetic stress test. Band-limit both the speech and
 * noise, then set the noise level using RMS over the whole clip. */
export function radioNoise(input: Float32Array, rate: number, seed: number) {
  function bandpass(signal: Float32Array) {
    const high = 1 - Math.exp(-2 * Math.PI * 300 / rate);
    const low = 1 - Math.exp(-2 * Math.PI * 3200 / rate);
    let dc = 0, voice = 0;
    return signal.map(value => {
      dc += high * (value - dc);
      voice += low * (value - dc - voice);
      return voice;
    });
  }
  const speech = bandpass(input);
  const noise = bandpass(input.map(() => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 31 - 1;
  }));
  const rms = (signal: Float32Array) => Math.sqrt(signal.reduce((sum, s) => sum + s * s, 0) / signal.length);
  const gain = (rms(speech) || 0.05) * 10 ** (-8 / 20) / rms(noise);
  return speech.map((value, index) => Math.max(-1, Math.min(1, value + gain * noise[index])));
}

export async function synthesizer() {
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

  return async (id: string, text: string) => {
    const samples: number[] = [];
    if (text) {
      voice.synthesize(text, (pcm: Int16Array) => {
        for (const sample of pcm) samples.push(sample / 32768);
      });
    }
    const clean = text ? Float32Array.from(samples) : new Float32Array(voice.samplerate * 3);
    async function encode(pcm: Float32Array) {
      const wav = encodeWav(pcm, voice.samplerate);
      if (wav.size < 8044 || wav.size > 800044) throw new Error("Invalid clip length");
      const sha256 = createHash("sha256").update(new Uint8Array(await wav.arrayBuffer())).digest("hex");
      return { wav, sha256 };
    }
    const original = await encode(clean);
    const pinned = reference.find(row => row.id === id);
    if (pinned && pinned.sha256 !== original.sha256) throw new Error("Changed fixture " + id);
    return { ...original, noisy: () => encode(radioNoise(clean, voice.samplerate, parseInt(original.sha256.slice(0, 8), 16))) };
  };
}
