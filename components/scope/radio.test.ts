import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { findFeed } from "@/lib/feeds";
import { playFeed, type Playback } from "./radio";

// Four silent MP3 frames at 128 kbps, 44.1 kHz. Exercise the real decoder,
// including the case where a network read splits the first frame.
const frames = new Uint8Array(417 * 4);
for (let i = 0; i < frames.length; i += 417) frames.set([0xff, 0xfb, 0x90, 0x64], i);

const direct = "https://d.liveatc.net/ksql_twr";
const request = vi.fn<typeof fetch>();
const resume = vi.fn();
const close = vi.fn();
const start = vi.fn();
const sourceConnect = vi.fn();
const workletConnect = vi.fn();
const speakers = {};
const gain = { connect: vi.fn(), disconnect: vi.fn() };
const output = {
  connect: vi.fn(), disconnect: vi.fn(),
  gain: {
    value: 1, cancelScheduledValues: vi.fn(), setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(),
  },
};
const addModule = vi.fn();
const update = vi.fn<(state: Playback) => void>();
let stream: ReadableStreamDefaultController<Uint8Array>;
let stop: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubGlobal("AudioContext", class {
    currentTime = 1;
    destination = speakers;
    private duckCreated = false;
    createGain() {
      if (this.duckCreated) return output;
      this.duckCreated = true;
      return gain;
    }
    resume = resume;
    close = close;
    audioWorklet = { addModule };
    createBuffer(_: number, length: number, rate: number) {
      return { duration: length / rate, getChannelData: () => new Float32Array(length) };
    }
    createBufferSource() { return { connect: sourceConnect, start }; }
  });
  vi.stubGlobal("AudioWorkletNode", class {
    port = { close() {} };
    connect = workletConnect;
    disconnect() {}
  });
  request.mockImplementation(async (_, options) => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        stream = controller;
        options?.signal?.addEventListener("abort", () => controller.error(new Error("aborted")));
      },
    });
    return new Response(body, { headers: { "content-type": "audio/mpeg" } });
  });
  vi.stubGlobal("fetch", request);
});

afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

async function tune(mount = "ksql_twr") {
  stop = playFeed(findFeed(mount)!, update).stop;
  await vi.waitFor(() => expect(request).toHaveBeenCalled(), { interval: 5 });
}

it("plays contiguous samples from one credential-free request and cancels it on stop", async () => {
  await tune();
  expect(request).toHaveBeenCalledWith(direct, expect.objectContaining({ credentials: "omit" }));
  stream.enqueue(frames.subarray(0, 12));
  await vi.advanceTimersByTimeAsync(0);
  expect(start).not.toHaveBeenCalled();
  stream.enqueue(frames.subarray(12));
  stream.enqueue(frames);
  await vi.advanceTimersByTimeAsync(0);
  expect(update.mock.lastCall?.[0].status).toBe("live");
  expect(sourceConnect).toHaveBeenCalledWith(update.mock.lastCall?.[0].worklet);
  expect(workletConnect).toHaveBeenCalledWith(gain);
  expect(gain.connect).toHaveBeenCalledWith(output);
  expect(output.connect).toHaveBeenCalledWith(speakers);
  expect(update.mock.lastCall?.[0].duckGain).toBe(gain);
  expect(start.mock.calls[1][0] - start.mock.calls[0][0]).toBeCloseTo(4608 / 44100);
  stop();
  expect(request.mock.calls[0][1]?.signal?.aborted).toBe(true);
  expect(close).toHaveBeenCalledOnce();
  expect(output.disconnect).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(60000);
  expect(request).toHaveBeenCalledOnce();
});

it("applies a saved mute before scheduling samples and changes volume without retuning", async () => {
  const receiver = playFeed(findFeed("ksql_twr")!, update, 0);
  stop = receiver.stop;
  await vi.waitFor(() => expect(request).toHaveBeenCalled());
  expect(output.gain.value).toBe(0);
  stream.enqueue(frames);
  await vi.advanceTimersByTimeAsync(0);
  expect(sourceConnect).toHaveBeenCalledWith(update.mock.lastCall?.[0].worklet);
  receiver.setVolume(0.4);
  expect(output.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0.4, 1.015);
  receiver.setVolume(0);
  expect(output.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, 1.015);
  expect(request).toHaveBeenCalledOnce();
  expect(close).not.toHaveBeenCalled();
});

it("uses volume changes made while waiting for permission", async () => {
  const pending = Promise.withResolvers<void>();
  resume.mockReturnValueOnce(pending.promise);
  const receiver = playFeed(findFeed("ksql_twr")!, update, 0.8);
  stop = receiver.stop;
  receiver.setVolume(0);
  pending.resolve();
  await vi.waitFor(() => expect(request).toHaveBeenCalled());
  expect(output.gain.value).toBe(0);
});

it("keeps a quiet feed live and reconnects directly when decoded frames stop", async () => {
  await tune();
  for (let i = 0; i < 3; i++) {
    stream.enqueue(frames);
    await vi.advanceTimersByTimeAsync(10000);
    expect(request).toHaveBeenCalledOnce();
  }
  stream.enqueue(new Uint8Array(1));
  await vi.advanceTimersByTimeAsync(5000);
  expect(update.mock.lastCall?.[0].status).toBe("dropped");
  expect(request.mock.calls[0][1]?.signal?.aborted).toBe(true);
  await vi.advanceTimersByTimeAsync(1000);
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  expect(request.mock.calls[1][0]).toBe(direct);
});

it("retries the same mount after a connection failure and clean EOF", async () => {
  request.mockRejectedValueOnce(new TypeError("network failure"));
  await tune();
  await vi.advanceTimersByTimeAsync(1000);
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  expect(request.mock.calls[1][0]).toBe(direct);
  stream.enqueue(frames);
  await vi.advanceTimersByTimeAsync(0);
  expect(update.mock.lastCall?.[0]).toMatchObject({ status: "live" });
  stream.close();
  await vi.advanceTimersByTimeAsync(3000);
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(3));
  expect(request.mock.calls[2][0]).toBe(direct);
});

it("aborts a stalled handshake and ignores a non-audio response", async () => {
  request.mockImplementationOnce((_, options) => new Promise((_, reject) => {
    options?.signal?.addEventListener("abort", () => reject(new Error("timeout")));
  }));
  request.mockResolvedValueOnce(new Response("no stream"));
  await tune();
  await vi.advanceTimersByTimeAsync(16000);
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  expect(request.mock.calls[0][1]?.signal?.aborted).toBe(true);
  expect(start).not.toHaveBeenCalled();
  expect(update.mock.lastCall?.[0].status).toBe("unavailable");
});

it.each([404, 429, 503])("backs off on HTTP %i without probing a second stream", async (status) => {
  request.mockResolvedValueOnce(new Response(null, { status }));
  await tune();
  await vi.advanceTimersByTimeAsync(29000);
  expect(update.mock.lastCall?.[0].status).toBe("unavailable");
  expect(request).toHaveBeenCalledOnce();
  stop();
  await vi.advanceTimersByTimeAsync(30000);
  expect(request).toHaveBeenCalledOnce();
});

it("uses the same tower channels on a backup and keeps the existing capture chain", async () => {
  request.mockResolvedValueOnce(new Response(null, { status: 404 }));
  await tune("klax_twr");
  expect(request.mock.calls[0][0]).toBe("https://d.liveatc.net/khhr1_klax_twr");
  expect(request.mock.calls[0][1]?.signal?.aborted).toBe(true);
  await vi.advanceTimersByTimeAsync(1000);
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  expect(request.mock.calls[1][0]).toBe("https://d.liveatc.net/klax_twr");
  stream.enqueue(frames);
  await vi.advanceTimersByTimeAsync(0);
  expect(update.mock.lastCall?.[0]).toMatchObject({ status: "live", backup: true });
  expect(addModule).toHaveBeenCalledOnce();
  expect(start).toHaveBeenCalled();
});

it("backs off after exhausting all equivalent receivers and cancels retries on stop", async () => {
  request.mockImplementation(async () => new Response(null, { status: 404 }));
  await tune("klwm_twr");
  await vi.advanceTimersByTimeAsync(1000);
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  await vi.advanceTimersByTimeAsync(29000);
  expect(update.mock.lastCall?.[0].status).toBe("unavailable");
  stop();
  await vi.advanceTimersByTimeAsync(30000);
  expect(request).toHaveBeenCalledTimes(2);
});

it.each([401, 403, 429, 503])("does not switch sources on HTTP %i", async (status) => {
  request.mockResolvedValueOnce(new Response(null, { status }));
  await tune("klwm_twr");
  await vi.advanceTimersByTimeAsync(29000);
  expect(request).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(1000);
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  expect(request.mock.calls[1][0]).toBe(request.mock.calls[0][0]);
});

it("does not resume an obsolete tune when its worklet finishes loading", async () => {
  const pending = Promise.withResolvers<void>();
  addModule.mockReturnValueOnce(pending.promise);
  const cancel = playFeed(findFeed("ksql_twr")!, update).stop;
  await vi.advanceTimersByTimeAsync(0);
  cancel();
  stop = playFeed(findFeed("ksfo_twr")!, update).stop;
  pending.resolve();
  await vi.waitFor(() => expect(request).toHaveBeenCalledOnce());
  expect(request.mock.calls[0][0]).toContain("ksfo_twr");
});

it("offers a user gesture when resume hangs, without reserving a receiver", async () => {
  resume.mockReturnValueOnce(new Promise(() => {}));
  stop = playFeed(findFeed("ksql_twr")!, update).stop;
  await vi.advanceTimersByTimeAsync(5000);
  expect(update.mock.lastCall?.[0].status).toBe("blocked");
  expect(request).not.toHaveBeenCalled();
});

it("keeps playback available if capture fails", async () => {
  addModule.mockRejectedValueOnce(new Error("worklet unavailable"));
  await tune();
  stream.enqueue(frames);
  await vi.advanceTimersByTimeAsync(0);
  expect(update.mock.lastCall?.[0]).toMatchObject({
    status: "live", error: expect.any(String), worklet: null,
  });
  expect(sourceConnect).toHaveBeenCalledWith(gain);
  expect(start).toHaveBeenCalledOnce();
});
