import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "./route";
import { sharedTraffic } from "./shared";

const url = "https://test-instance.upstash.io";
const area = "https://api.adsb.lol/v2/point/37.51313/-122.25084/38";
const request = () => new Request("http://localhost/api/traffic?lat=37.51313&lon=-122.25084&radius=38");
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("ADSB_LOL_API_KEY", "private-provider");
  vi.stubEnv("TRAFFIC_REDIS_REST_URL", url);
  vi.stubEnv("TRAFFIC_REDIS_REST_TOKEN", "private-cache");
});

afterEach(() => {
  fetchMock.mockReset();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("shared traffic cache", () => {
  it.each([
    ["", "private-cache"],
    [url, ""],
    ["http://test-instance.upstash.io", "private-cache"],
    ["https://test-instance.upstash.io.invalid", "private-cache"],
    [url + "/?secret=1", "private-cache"],
  ])("refuses partial or unsafe configuration (%s)", async (endpoint, token) => {
    vi.stubEnv("TRAFFIC_REDIS_REST_URL", endpoint);
    vi.stubEnv("TRAFFIC_REDIS_REST_TOKEN", token);
    const response = await GET(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ code: "unconfigured", error: "traffic cache setup required" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails closed on HTTP or network errors and leaves both credentials out of responses", async () => {
    vi.resetModules();
    const worker = await import("./route");
    fetchMock.mockResolvedValueOnce(new Response("private-cache", { status: 401 }))
      .mockRejectedValueOnce(new Error("private-provider"));
    for (let i = 0; i < 2; i++) {
      const reply = await worker.GET(request());
      expect(reply.status).toBe(503);
      expect(reply.headers.get("cache-control")).toBe("no-store");
      expect(await reply.json()).toEqual(i === 0
        ? { code: "unconfigured", error: "traffic cache setup required" }
        : { error: "traffic cache unavailable" });
    }
    for (const [endpoint, init] of fetchMock.mock.calls) {
      expect(endpoint).toBe(url);
      expect(init).toMatchObject({ method: "POST", cache: "no-store", redirect: "error" });
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer private-cache");
      expect(JSON.stringify(init)).not.toMatch(/private-provider|37\.51313|-122\.25084/);
    }
    expect(console.warn).toHaveBeenCalledExactlyOnceWith("[upstream] request failed", {
      service: "upstash", operation: "trafficCache", elapsedMs: expect.any(Number),
      status: 401, timedOut: false, rateLimited: false,
    });
  });

  it.each([
    { aircraft: [], fetchedAt: Date.now() - 5_000 },
    { aircraft: [], fetchedAt: Date.now() + 60_000 },
    { aircraft: [], fetchedAt: Date.now(), secret: "untrusted" },
    { aircraft: [{ id: "unknown" }], fetchedAt: Date.now() },
  ])("rejects stale, future or malformed snapshots without bypassing the gate", async (picture) => {
    fetchMock.mockResolvedValueOnce(Response.json({ result: ["hit", JSON.stringify(picture)] }));
    expect((await GET(request())).status).toBe(503);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("preserves a provider cooldown even if publication fails", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ result: ["owner", "30000"] }))
      .mockResolvedValueOnce(Response.json({ error: "private-cache" }));
    const load = vi.fn(async () => ({ delayMs: 60_000 }));
    expect(await sharedTraffic(area, load)).toEqual({ delayMs: 60_000 });
    expect(load).toHaveBeenCalledExactlyOnceWith(30_000);
  });

  it("does not restart the CDN lifetime on a shared-cache hit", async () => {
    vi.spyOn(Date, "now").mockReturnValue(15_000);
    const picture = { aircraft: [], fetchedAt: 12_300 };
    fetchMock.mockResolvedValueOnce(Response.json({ result: ["hit", JSON.stringify(picture)] }));
    const reply = await GET(new Request("http://localhost/api/traffic?lat=35&lon=-122&radius=10"));
    expect(reply.headers.get("Vercel-CDN-Cache-Control")).toBe("public, s-maxage=2");
    expect(await reply.json()).toEqual(picture);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("does not start a provider request after a suspended worker loses its lease", async () => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(1000);
    fetchMock.mockImplementationOnce(async () => {
      clock.mockReturnValue(17_000);
      return Response.json({ result: ["owner", "30000"] });
    });
    const load = vi.fn();
    expect(await sharedTraffic(area, load)).toMatchObject({ status: 503 });
    expect(load).not.toHaveBeenCalled();
  });
});
