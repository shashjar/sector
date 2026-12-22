import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it, vi } from "vitest";

import { encodeWav, validateClip } from "@/lib/wav";

// Run the shipped processor with the same 128-sample blocks Web Audio provides.
function segmenter(sampleRate = 48000) {
  const postMessage = vi.fn();
  type Processor = { process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean };
  let node: Processor;
  runInNewContext(readFileSync("public/worklets/segmenter.js", "utf8"), {
    sampleRate,
    AudioWorkletProcessor: class { port = { postMessage }; },
    registerProcessor(_: string, ProcessorClass: new () => Processor) {
      node = new ProcessorClass();
    },
  });

  function send(blocks: number, amplitude?: number) {
    const channel = new Float32Array(128);
    if (amplitude !== undefined) channel.fill(amplitude);
    const output = new Float32Array(128);
    for (let i = 0; i < blocks; i++) {
      node.process(amplitude === undefined ? [[]] : [[channel]], [[output]]);
    }
    return output;
  }
  const messages = (type: string) =>
    postMessage.mock.calls.map(([message]) => message).filter((m) => m.type === type);
  return { send, messages };
}

it("passes speech through, bounds meter updates and produces a replayable mono WAV", async () => {
  const { send, messages } = segmenter();
  send(120, 0);
  expect(send(120, 0.25)).toEqual(new Float32Array(128).fill(0.25));
  send(135, 0);
  expect(messages("level").length).toBeLessThanOrEqual(25);
  const clips = messages("transmission");
  expect(clips).toHaveLength(1);
  const clip = clips[0];
  expect(clip.reason).toBe("silence");
  expect(clip.durationSec).toBeCloseTo(0.3 + 0.32 + 0.35, 2);
  const wav = encodeWav(clip.samples, clip.sampleRate);
  const bytes = new DataView(await wav.arrayBuffer());
  expect(bytes.getUint16(22, true)).toBe(1);
  expect(bytes.getUint32(24, true)).toBe(16000);
  expect(bytes.getUint32(40, true)).toBe(bytes.byteLength - 44);
  expect(bytes.getInt16(44 + 2 * 8000, true)).toBeGreaterThan(8000);
});

it("discards short clicks and keeps speech on either side of a disconnect separate", () => {
  const { send, messages } = segmenter();
  send(10, 0.2);
  send(140, 0);
  expect(messages("transmission")).toHaveLength(0);
  send(120, 0.2);
  send(2);
  send(120, 0.2);
  send(140, 0);
  expect(messages("transmission")).toHaveLength(2);
});

it.each([8000, 44100, 48000])("accepts full-length worklet clips at %i Hz after resampling", async (rate) => {
  const { send, messages } = segmenter(rate);
  send(Math.ceil(0.3 * rate / 128), 0);
  send(Math.ceil(25 * rate / 128), 0.2);
  const [clip] = messages("transmission");
  expect(clip.reason).toBe("max-length");
  expect(clip.durationSec).toBeGreaterThanOrEqual(25);
  expect(clip.durationSec).toBeLessThan(25 + 128 / rate);
  const wav = encodeWav(clip.samples, clip.sampleRate);
  expect(validateClip(new Uint8Array(await wav.arrayBuffer()))).toBeNull();
});
