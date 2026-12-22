import { generateObject, transcribe } from "ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { encodeWav } from "@/lib/wav";
import { POST as ground } from "./ground/route";
import { POST as upload } from "./transcribe/route";

vi.mock("ai", async (importOriginal) => ({
  ...await importOriginal<typeof import("ai")>(), transcribe: vi.fn(), generateObject: vi.fn(),
}));

beforeEach(() => {
  vi.stubEnv("AI_GATEWAY_API_KEY", "private-key");
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

const clip = encodeWav(new Float32Array(16000), 16000);
const snapshot = JSON.stringify({
  transcript: "private transcript",
  candidates: { airport: "KSFO", facility: null, callsigns: [], frequencies: [], runways: [] },
});
const secret = "private-key, private transcript and provider details";

describe.each([
  { service: "Transcription", operation: "transcription", body: clip, handler: upload, model: transcribe },
  { service: "Traffic matching", operation: "grounding", body: snapshot, handler: ground, model: generateObject },
])("$service errors", ({ service, operation, body, handler, model }) => {
  async function fail(error: unknown) {
    vi.mocked(model).mockRejectedValueOnce(error);
    return handler(new Request("http://localhost", { method: "POST", body }));
  }

  it("logs only the first failed model request until a genuine recovery", async () => {
    async function recover() {
      vi.mocked(model, { partial: true }).mockResolvedValueOnce({
        text: secret, object: { transmissions: [] },
      });
      const response = await handler(new Request("http://localhost", { method: "POST", body }));
      expect(response.status).toBe(200);
      return (await response.json()).model;
    }
    const modelId = await recover();
    await fail(new DOMException(secret, "AbortError"));
    expect(console.warn).not.toHaveBeenCalled();
    const error = { lastError: { statusCode: 401, message: secret, requestBodyValues: body, model: secret } };
    await fail(error);
    await fail(error);
    expect(console.warn).toHaveBeenCalledExactlyOnceWith("[upstream] request failed", {
      service: "ai-gateway", operation, model: modelId,
      elapsedMs: expect.any(Number), status: 401, timedOut: false, rateLimited: false,
    });
    await recover();
    await fail(new Error(secret, { cause: { code: "ECONNRESET", message: secret } }));
    expect(console.warn).toHaveBeenCalledTimes(2);
    expect(console.warn).toHaveBeenLastCalledWith("[upstream] request failed", {
      service: "ai-gateway", operation, model: modelId,
      elapsedMs: expect.any(Number), code: "ECONNRESET", timedOut: false, rateLimited: false,
    });
  });

  it("identifies missing local setup without sending a request", async () => {
    vi.stubEnv("AI_GATEWAY_API_KEY", "   ");
    const response = await handler(new Request("http://localhost", { method: "POST", body }));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "unconfigured" });
    expect(model).not.toHaveBeenCalled();
  });

  it.each([401, 402, 403])("reports refused access (%i) without provider details", async statusCode => {
    const response = await fail({ lastError: { statusCode, message: secret } });
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ code: "access_denied", error: `${service} access denied.` });
  });

  it.each([
    [503, 503, "is temporarily unavailable."],
    [429, 429, "rate limit reached. Try again later."],
    [504, 504, "timed out."],
    [500, 502, "failed for this clip."],
  ] as const)("sanitizes a %i failure even inside a retry error", async (statusCode, status, message) => {
    const lastError = Object.assign(new Error(secret), { statusCode });
    const response = await fail(Object.assign(new Error(secret), { lastError }));
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: `${service} ${message}` });
  });

  it("hides raw errors, including unexpected values", async () => {
    for (const error of [new Error(secret), secret, null]) {
      const response = await fail(error);
      expect(response.status).toBe(502);
      expect(await response.json()).toEqual({ error: `${service} failed for this clip.` });
    }
  });

  it("preserves cancellation without exposing the reason", async () => {
    const response = await fail(new DOMException(secret, "AbortError"));
    expect(response.status).toBe(499);
    expect(await response.text()).toBe("");
  });
});
