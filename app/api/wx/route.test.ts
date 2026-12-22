import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "./route";

const request = () => new Request("http://localhost/api/wx?ids=ksql,KHAF,KSQL");
const now = Date.parse("2026-12-22T00:26:40Z");
const upstream = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.useFakeTimers();
  vi.setSystemTime(now);
  vi.stubGlobal("fetch", upstream);
});

afterEach(() => {
  vi.restoreAllMocks();
  upstream.mockReset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("weather route", () => {
  it("rejects the cached August KSQL METAR even when fetched in December", async () => {
    upstream.mockResolvedValueOnce(Response.json([
      {
        icaoId: "KSQL", obsTime: 1786326420, fltCat: "VFR",
        rawOb: "METAR KSQL 100147Z 33008KT 10SM SKC 22/13 A2980 RMK SQL GC 118.025",
        wdir: 330, wspd: 8, visib: "10+", cover: "SKC", clouds: [],
      },
      { icaoId: "KHAF", obsTime: 1797898500, clouds: [{ cover: "BKN", base: 4000 }] },
    ]));
    const response = await GET(request());
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(upstream).toHaveBeenCalledWith(
      "https://aviationweather.gov/api/data/metar?ids=KHAF,KSQL&format=json&hours=3",
      expect.objectContaining({ cache: "no-store" }),
    );
    expect(upstream.mock.calls[0][1]).not.toHaveProperty("next");
    expect(await response.json()).toMatchObject({
      fetchedAt: now,
      observations: [{ icao: "KHAF", category: "UNKNOWN", visibilitySm: null }],
    });
  });

  it("checks both ends of the window before choosing the newest report", async () => {
    upstream.mockResolvedValueOnce(Response.json([
      { icaoId: "KSQL", obsTime: now / 1000 - 10800 },
      { icaoId: "KSQL", obsTime: now / 1000 + 1 },
      { icaoId: "KHAF", obsTime: now / 1000 - 10801 },
    ]));
    expect(await (await GET(request())).json()).toMatchObject({
      observations: [{ icao: "KSQL", observedAt: now - 10_800_000 }],
    });
  });

  it("reuses the same NOAA batch to return earlier station reports", async () => {
    upstream.mockResolvedValueOnce(Response.json([
      { icaoId: "KSQL", obsTime: now / 1000 - 60, rawOb: "earlier" },
      { icaoId: "KSQL", obsTime: now / 1000, rawOb: "latest" },
      { icaoId: "KHAF", obsTime: now / 1000 - 120, rawOb: "other field" },
    ]));
    expect(await (await GET(request())).json()).toMatchObject({
      observations: [{ raw: "latest" }, { raw: "other field" }],
      history: { KSQL: [{ raw: "earlier" }] },
    });
    expect(upstream).toHaveBeenCalledOnce();
  });

  it("returns an empty snapshot for 204 and empty arrays", async () => {
    upstream.mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json([]));
    for (let i = 0; i < 2; i++) {
      const response = await GET(request());
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.json()).toEqual({ observations: [], history: {}, fetchedAt: now });
    }
  });

  it("forwards a provider cooldown in seconds", async () => {
    upstream.mockResolvedValueOnce(new Response(null, {
      status: 429, headers: { "retry-after": new Date(now + 180_000).toUTCString() },
    }));
    const response = await GET(request());
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("180");
    expect(console.warn).toHaveBeenCalledExactlyOnceWith("[upstream] request failed", {
      service: "aviationweather.gov", operation: "metar", status: 429, elapsedMs: 0, timedOut: false, rateLimited: true,
    });
  });

  it("surfaces failures and recovers on the next successful request for the same stations", async () => {
    upstream
      .mockResolvedValueOnce(Response.json([{ icaoId: "KSQL", obsTime: now / 1000 - 900 }]))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockRejectedValueOnce(new DOMException("timeout", "TimeoutError"))
      .mockRejectedValueOnce(new TypeError("network failure"))
      .mockResolvedValueOnce(Response.json({ error: "invalid payload" }))
      .mockResolvedValueOnce(new Response("broken JSON"))
      .mockResolvedValueOnce(Response.json([{ icaoId: "KSQL", obsTime: now / 1000 }]));
    expect((await GET(request())).status).toBe(200);
    for (const status of [502, 504, 504, 502, 502]) {
      const response = await GET(request());
      expect(response.status).toBe(status);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.json()).toEqual({ error: expect.any(String) });
    }
    expect(await (await GET(request())).json()).toMatchObject({
      observations: [{ icao: "KSQL", observedAt: now }],
    });
    expect(upstream).toHaveBeenCalledTimes(7);
    expect(console.warn).toHaveBeenCalledExactlyOnceWith("[upstream] request failed", {
      service: "aviationweather.gov", operation: "metar", status: 503, elapsedMs: 0, timedOut: false, rateLimited: false,
    });
  });
});
