import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NoTranscriptGeneratedError, transcribe } from "ai";

import { CLIP_SAMPLE_RATE, encodeWav } from "@/lib/wav";
import { GET, POST } from "./route";

vi.mock("ai", async (importOriginal) => ({
  ...await importOriginal<typeof import("ai")>(), transcribe: vi.fn(),
}));

const MAX_BYTES = 2 * 1024 * 1024;

async function wav(frames = CLIP_SAMPLE_RATE) {
  const samples = new Float32Array(frames).fill(0.25);
  return new Uint8Array(await encodeWav(samples, CLIP_SAMPLE_RATE).arrayBuffer());
}

function upload(chunks: Uint8Array[], contentLength?: string) {
  let index = 0;
  const cancel = vi.fn();
  const pull = vi.fn((controller: ReadableStreamDefaultController<Uint8Array>) => {
    if (index < chunks.length) controller.enqueue(chunks[index++]);
    else controller.close();
  });
  const body = new ReadableStream({ pull, cancel }, { highWaterMark: 0 });
  const request = new Request("http://localhost/api/transcribe", {
    method: "POST",
    body,
    duplex: "half",
    headers: contentLength === undefined ? {} : { "Content-Length": contentLength },
  } as RequestInit);
  return { request, cancel, pull };
}

beforeEach(() => {
  vi.stubEnv("AI_GATEWAY_API_KEY", "test-key");
  vi.mocked(transcribe).mockResolvedValue({
    text: " hello ",
    durationInSeconds: 1,
  } as Awaited<ReturnType<typeof transcribe>>);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("transcription uploads", () => {
  it("treats an empty recognition as silence without copying provider details", async () => {
    vi.mocked(transcribe).mockRejectedValueOnce(new NoTranscriptGeneratedError({ responses: [] }));
    const { request } = upload([await wav()]);
    const response = await POST(request);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ text: "", durationSec: null, model: expect.any(String) });
    expect(transcribe).toHaveBeenCalledOnce();
  });

  it("checks configuration without exposing credentials or calling a model", async () => {
    const response = GET();
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ configured: true });
    expect(transcribe).not.toHaveBeenCalled();
  });

  it.each(["", "  "])("does not read uploads without a configured gateway", async (key) => {
    vi.stubEnv("AI_GATEWAY_API_KEY", key);
    expect(await GET().json()).toEqual({ configured: false });
    const { request, pull } = upload([await wav()]);
    const response = await POST(request);
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "unconfigured" });
    expect(pull).not.toHaveBeenCalled();
    expect(transcribe).not.toHaveBeenCalled();
  });

  it("preserves chunk order and passes only the received bytes", async () => {
    const audio = await wav();
    const { request } = upload([audio.slice(0, 27), audio.slice(27, 57), audio.slice(57)]);
    const response = await POST(request);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ text: "hello", durationSec: 1 });
    expect(transcribe).toHaveBeenCalledWith(expect.objectContaining({
      audio,
      abortSignal: request.signal,
    }));
    expect(request.body?.locked).toBe(false);
  });

  it("applies duration checks even when the body fits exactly within 2 MiB", async () => {
    const audio = await wav((MAX_BYTES - 44) / 2);
    const { request } = upload([audio.slice(0, -1), audio.slice(-1)]);
    expect((await POST(request)).status).toBe(400);
    expect(transcribe).not.toHaveBeenCalled();
  });

  it.each([4000, 400000, 400255])("accepts %i frames within worklet limits", async (frames) => {
    const { request } = upload([await wav(frames)]);
    expect((await POST(request)).status).toBe(200);
    expect(transcribe).toHaveBeenCalledOnce();
  });

  it.each([0, 3999, 400256])("rejects %i frames outside worklet limits", async (frames) => {
    const { request } = upload([await wav(frames)]);
    expect((await POST(request)).status).toBe(400);
    expect(transcribe).not.toHaveBeenCalled();
  });

  it.each([0, 4, 8, 12, 16, 20, 22, 24, 28, 32, 34, 36, 40])(
    "rejects a corrupt WAV header at offset %i despite a WAV content type", async (offset) => {
      const audio = await wav();
      audio[offset] ^= 1;
      const { request } = upload([audio]);
      request.headers.set("content-type", "audio/wav");
      expect((await POST(request)).status).toBe(415);
      expect(transcribe).not.toHaveBeenCalled();
    },
  );

  it("rejects partial headers, partial frames, trailing and missing samples", async () => {
    const audio = await wav();
    for (const chunks of [[audio.slice(0, 10)], [audio.slice(0, -1)], [audio.slice(0, -2)], [audio, new Uint8Array(2)]]) {
      const { request } = upload(chunks);
      expect((await POST(request)).status).toBe(415);
    }
    expect(transcribe).not.toHaveBeenCalled();
  });

  it.each([undefined, "1"])("cancels on overflow with Content-Length %s", async (length) => {
    const { request, cancel, pull } = upload([
      new Uint8Array(MAX_BYTES),
      new Uint8Array([1]),
      new Uint8Array([2]),
    ], length);
    const response = await POST(request);
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: "audio too large" });
    expect(pull).toHaveBeenCalledTimes(2);
    expect(cancel).toHaveBeenCalledOnce();
    expect(request.body?.locked).toBe(false);
    expect(transcribe).not.toHaveBeenCalled();
  });

  it("rejects a single oversized chunk even if cancellation fails", async () => {
    const { request, cancel, pull } = upload([new Uint8Array(MAX_BYTES + 1)]);
    cancel.mockRejectedValue(new Error("cancel failed"));
    expect((await POST(request)).status).toBe(413);
    expect(pull).toHaveBeenCalledOnce();
    expect(cancel).toHaveBeenCalledOnce();
    expect(request.body?.locked).toBe(false);
    expect(transcribe).not.toHaveBeenCalled();
  });

  it.each([{ chunks: [] }, { chunks: [new Uint8Array(0)] }])("rejects an empty stream (%j)", async ({ chunks }) => {
    const { request } = upload(chunks);
    const response = await POST(request);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "empty audio" });
    expect(transcribe).not.toHaveBeenCalled();
  });

  it("rejects a missing body", async () => {
    const response = await POST(new Request("http://localhost/api/transcribe", { method: "POST" }));
    expect(response.status).toBe(400);
    expect(transcribe).not.toHaveBeenCalled();
  });

  it("handles an aborted body read and releases the reader", async () => {
    const { request, pull } = upload([]);
    pull.mockImplementation(() => { throw new DOMException("aborted", "AbortError"); });
    expect((await POST(request)).status).toBe(499);
    expect(request.body?.locked).toBe(false);
    expect(transcribe).not.toHaveBeenCalled();
  });
});
