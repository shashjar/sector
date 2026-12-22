import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { RECORD_SECONDS, recordReply } from "./voiceRecording";

it.each([true, false])("the microphone never passes through and transfers once (early stop %s)", early => {
  const port = { postMessage: vi.fn(), onmessage: () => {} };
  type Node = { process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean };
  let worklet!: Node;
  runInNewContext(readFileSync("public/worklets/readback.js", "utf8"), {
    sampleRate: 1000,
    AudioWorkletProcessor: class { port = port; },
    registerProcessor(_: string, Processor: new (options: object) => Node) {
      worklet = new Processor({ processorOptions: { seconds: 1 } });
    },
  });
  const output = new Float32Array(128);
  const block = new Float32Array(128).fill(0.5);
  for (let i = 0; i < 9; i++) {
    worklet.process([[block]], [[output]]);
    if (early && i === 2) port.onmessage();
  }
  port.onmessage();
  expect(output.every(n => n === 0)).toBe(true);
  expect(port.postMessage).toHaveBeenCalledTimes(1);
  const [take, transfers] = port.postMessage.mock.calls[0];
  expect(take.length).toBe(early ? 384 : 1000);
  expect(take[0]).toBe(0.5);
  expect(transfers[0]).toBe(take.buffer);
});

const track = { stop: vi.fn(), addEventListener: vi.fn() };
const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
const getUserMedia = vi.fn();
const update = vi.fn();
const close = vi.fn(async () => {});
const connect = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  vi.stubGlobal("AudioContext", class {
    audioWorklet = { addModule: vi.fn() };
    resume = vi.fn();
    close = close;
    sampleRate = 48000;
    createMediaStreamSource() { return { connect }; }
  });
  vi.stubGlobal("AudioWorkletNode", class {
    connect = vi.fn();
    disconnect = vi.fn();
    port = {
      close: vi.fn(),
      onmessage: vi.fn(),
      postMessage: () => queueMicrotask(() => this.port.onmessage({ data: new Float32Array(32) })),
    };
  });
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:reply");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  getUserMedia.mockResolvedValue(stream);
});
afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("cuts off the mic at the duration limit and revokes the one local URL on discard", async () => {
  const handle = recordReply(update);
  await vi.advanceTimersByTimeAsync(0);
  expect(getUserMedia).toHaveBeenCalledExactlyOnceWith({ audio: true });
  expect(update).toHaveBeenLastCalledWith({ status: "recording" });
  await vi.advanceTimersByTimeAsync(RECORD_SECONDS * 1000);
  expect(track.stop).toHaveBeenCalled();
  expect(update).toHaveBeenLastCalledWith({ status: "ready", url: "blob:reply" });
  expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
  handle.dispose();
  handle.dispose();
  expect(close).toHaveBeenCalledTimes(1);
  expect(URL.revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:reply");
});

it("releases late microphone permission even if the clip is already gone", async () => {
  const result = Promise.withResolvers<typeof stream>();
  getUserMedia.mockReturnValueOnce(result.promise);
  const handle = recordReply(update);
  await vi.advanceTimersByTimeAsync(1);
  handle.dispose();
  result.resolve(stream);
  await vi.advanceTimersByTimeAsync(1);
  expect(track.stop).toHaveBeenCalled();
  expect(update).toHaveBeenCalledExactlyOnceWith({ status: "asking" });
  expect(URL.createObjectURL).not.toHaveBeenCalled();
});

it("ignores a final data event after disposal", async () => {
  const handle = recordReply(update);
  await vi.advanceTimersByTimeAsync(1);
  handle.stop();
  handle.dispose();
  await vi.advanceTimersByTimeAsync(1);
  expect(track.stop).toHaveBeenCalled();
  expect(URL.createObjectURL).not.toHaveBeenCalled();
});

it("releases media even if recorder startup fails", async () => {
  connect.mockImplementationOnce(() => { throw new Error("private"); });
  recordReply(update);
  await vi.advanceTimersByTimeAsync(1);
  expect(track.stop).toHaveBeenCalled();
  expect(update).toHaveBeenLastCalledWith({ status: "error", message: "Microphone unavailable. Check site permissions or practice aloud." });
});
