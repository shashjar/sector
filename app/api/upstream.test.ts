import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { monitorUpstream } from "./upstream";

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it("ignores late results and cancellations without masking a new outage", () => {
  const begin = monitorUpstream("metar");
  const oldFailure = begin();
  begin().success();
  oldFailure.failure(new Error());
  begin().failure(new Error(), AbortSignal.abort());
  expect(console.warn).not.toHaveBeenCalled();

  const oldSuccess = begin();
  begin().failure(new Error());
  oldSuccess.success();
  begin().failure(new Error());
  expect(console.warn).toHaveBeenCalledOnce();
  begin().success();
  begin().failure(new SyntaxError("invalid JSON at private station"));
  expect(console.warn).toHaveBeenCalledTimes(2);
  expect(console.warn).toHaveBeenLastCalledWith("[upstream] request failed", {
    service: "aviationweather.gov", operation: "metar", code: "INVALID_RESPONSE",
    elapsedMs: expect.any(Number), timedOut: false, rateLimited: false,
  });
});

it("rejects arbitrary status and code values, secrets in model settings and recursive causes", () => {
  vi.stubEnv("AI_GATEWAY_API_KEY", "private");
  const error = Object.assign(new Error("private"), { code: "PRIVATE_KEY", statusCode: "private" });
  error.cause = error;
  monitorUpstream("grounding", "provider/private")().failure(error);
  expect(console.warn).toHaveBeenCalledExactlyOnceWith("[upstream] request failed", {
    service: "ai-gateway", operation: "grounding", model: "redacted",
    elapsedMs: expect.any(Number), code: "UNKNOWN", timedOut: false, rateLimited: false,
  });
});

it("flags a nested fetch timeout and a separate HTTP timeout without logging URLs", () => {
  monitorUpstream("traffic")().failure(new TypeError("fetch failed", {
    cause: { code: "UND_ERR_CONNECT_TIMEOUT", url: "private" },
  }));
  monitorUpstream("taf")().failure(new Response("private", { status: 504 }));
  expect(console.warn).toHaveBeenCalledTimes(2);
  expect(console.warn).toHaveBeenNthCalledWith(1, "[upstream] request failed", {
    service: "adsb.lol", operation: "traffic", elapsedMs: expect.any(Number),
    code: "UND_ERR_CONNECT_TIMEOUT", timedOut: true, rateLimited: false,
  });
  expect(console.warn).toHaveBeenNthCalledWith(2, "[upstream] request failed", {
    service: "aviationweather.gov", operation: "taf", elapsedMs: expect.any(Number),
    status: 504, timedOut: true, rateLimited: false,
  });
});
