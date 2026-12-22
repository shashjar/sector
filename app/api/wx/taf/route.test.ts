import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "./route";

const now = Date.parse("2026-12-22T15:20:00Z");
const upstream = vi.fn<typeof fetch>();
const request = (station = "kjfk") => GET(new Request(`http://localhost/api/wx/taf?station=${station}`));
const report = {
  icaoId: "KJFK", issueTime: "2026-12-22T14:30:00.000Z",
  validTimeFrom: 1797951600, validTimeTo: 1798048800,
  rawTAF: "TAF KJFK 221430Z 2215/2318 VRB05KT P6SM SCT250 TEMPO 2215/2217 32008KT FM221900 17008KT P6SM FEW150 SCT250",
  fcsts: [
    { timeFrom: 1797951600, timeTo: 1797966000, fcstChange: null, wdir: "VRB", wspd: 5,
      visib: "6+", clouds: [{ cover: "SCT", base: 25000 }] },
    { timeFrom: 1797951600, timeTo: 1797958800, fcstChange: "TEMPO", wdir: 320, wspd: 8, visib: "", clouds: [] },
    { timeFrom: 1797966000, timeTo: 1798048800, fcstChange: "FM", wdir: 170, wspd: 8,
      visib: "6+", clouds: [{ cover: "FEW", base: 15000 }, { cover: "SCT", base: 25000 }] },
  ],
};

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

describe("TAF forecasts", () => {
  it("limits requests to one station", async () => {
    for (const station of ["", "xxx", "KSFO,KJFK", "KABC%26extra"]) {
      expect((await request(station)).status).toBe(400);
    }
    expect(upstream).not.toHaveBeenCalled();
  });

  it("selects the newest issuance and retains only changed conditions in TEMPO periods", async () => {
    upstream.mockResolvedValueOnce(Response.json([
      { ...report, rawTAF: "superseded", issueTime: "2026-12-22T12:00:00Z" },
      report, { ...report, icaoId: "KLAX", issueTime: "2026-12-22T15:15:00Z" },
    ]));
    const response = await request();
    expect(upstream).toHaveBeenCalledWith("https://aviationweather.gov/api/data/taf?ids=KJFK&format=json",
      expect.objectContaining({ cache: "no-store" }));
    expect(response.headers.get("cache-control")).toBe("private, max-age=300, must-revalidate");
    expect(await response.json()).toMatchObject({
      forecast: {
        station: "KJFK", raw: report.rawTAF, issuedAt: Date.parse(report.issueTime),
        validFrom: report.validTimeFrom * 1000, validTo: report.validTimeTo * 1000,
        periods: [
          { label: "Prevailing", conditions: "Variable at 5 kt · >6 SM · Scattered 25,000 ft" },
          { label: "Temporary", conditions: "320° at 8 kt" },
          { label: "Prevailing", conditions: "170° at 8 kt · >6 SM · Few 15,000 ft · Scattered 25,000 ft" },
        ],
      },
    });
  });

  it("represents probability and shear explicitly, limiting reuse to remaining validity", async () => {
    upstream.mockResolvedValueOnce(Response.json([{
      ...report, validTimeTo: now / 1000 + 60,
      fcsts: [{
        timeFrom: report.validTimeFrom, timeTo: now / 1000 + 60,
        fcstChange: "PROB", probability: 30, wxString: "TSRA", visib: "1/2",
        wshearHgt: 2000, wshearSpd: 40, wshearDir: 180,
      }],
    }]));
    const response = await request();
    expect(response.headers.get("cache-control")).toContain("max-age=60");
    expect((await response.json()).forecast.periods[0]).toMatchObject({
      label: "30% chance",
      conditions: "0.5 SM · Thunderstorm with rain · Wind shear to 2,000 ft (180° at 40 kt)",
    });
  });

  it("falls back to raw wording for an unsupported forecast group", async () => {
    upstream.mockResolvedValueOnce(Response.json([{ ...report, fcsts: [...report.fcsts, { fcstChange: "?" }] }]));
    expect((await (await request()).json()).forecast).toMatchObject({ periods: [], raw: report.rawTAF });
  });

  it("shows a vertical visibility once when TAF includes both OVX and vertVis in feet", async () => {
    upstream.mockResolvedValueOnce(Response.json([{
      ...report, fcsts: [{
        timeFrom: report.validTimeFrom, timeTo: report.validTimeTo, vertVis: 200,
        wxString: "FG", clouds: [{ cover: "OVX", base: null }],
      }],
    }]));
    expect((await (await request()).json()).forecast.periods[0].conditions).toBe("Fog · Vertical visibility 200 ft");
  });

  it("does not show expired, future-issued, cancelled, empty or unrelated forecasts", async () => {
    upstream.mockResolvedValueOnce(new Response(null, { status: 204 }));
    expect(await (await request()).json()).toEqual({ forecast: null });
    for (const records of [
      [{ ...report, validTimeTo: now / 1000 }],
      [{ ...report, issueTime: "2026-12-23T15:20:00Z" }],
      [report, { icaoId: "KJFK", issueTime: "2026-12-22T15:00:00Z", rawTAF: "TAF KJFK CNL" }],
      [{ ...report, rawTAF: "TAF KJFK NIL" }],
      [{ ...report, icaoId: "KSFO" }],
    ]) {
      upstream.mockResolvedValueOnce(Response.json(records));
      expect(await (await request()).json()).toEqual({ forecast: null });
    }
  });

  it("distinguishes outages and rate limits from no forecast", async () => {
    upstream.mockResolvedValueOnce(new Response(null, { status: 429, headers: { "retry-after": "180" } }))
      .mockResolvedValueOnce(new Response("not JSON"))
      .mockRejectedValueOnce(new TypeError("offline"));
    const limited = await request();
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("180");
    expect((await request()).status).toBe(502);
    expect((await request()).status).toBe(504);
    expect(console.warn).toHaveBeenCalledExactlyOnceWith("[upstream] request failed", {
      service: "aviationweather.gov", operation: "taf", status: 429, elapsedMs: 0, timedOut: false, rateLimited: true,
    });

    upstream.mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockRejectedValueOnce(new DOMException("private URL", "TimeoutError"));
    expect((await request()).status).toBe(200);
    expect((await request()).status).toBe(504);
    expect(console.warn).toHaveBeenCalledTimes(2);
    expect(console.warn).toHaveBeenLastCalledWith("[upstream] request failed", {
      service: "aviationweather.gov", operation: "taf", code: "ETIMEDOUT", elapsedMs: 0, timedOut: true, rateLimited: false,
    });
  });
});
