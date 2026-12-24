import type maplibregl from "maplibre-gl";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WeatherBar } from "@/components/shell/WeatherBar";
import { normalizeObservation, type Observation } from "@/lib/metar";
import { watchWeather, weatherTarget, type WeatherState } from "./useWeather";
import { indexAirports, type AirportCollection } from "@/lib/airportIndex";

vi.mock("@/lib/runwayIndex", () => ({
  loadRunwayIndex: async () => new Map([["SQL", [
    { ident: "12", headingTrue: 138 },
    { ident: "30", headingTrue: 318 },
  ]]]),
}));

const now = Date.parse("2026-12-22T00:26:40Z");
const sql = normalizeObservation({
  icaoId: "KSQL", obsTime: now / 1000, wdir: 330, wspd: 8, visib: "10+", cover: "SKC",
})!;
const haf = normalizeObservation({
  icaoId: "KHAF", obsTime: now / 1000, clouds: [{ cover: "BKN", base: 4000 }],
})!;
const batch = (...observations: Observation[]) => Response.json({ observations, fetchedAt: now });
const fetchWeather = vi.fn<typeof fetch>();
let stop: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  vi.stubGlobal("fetch", fetchWeather);
  vi.stubGlobal("document", Object.assign(new EventTarget(), { hidden: false }));
});

afterEach(() => {
  stop();
  fetchWeather.mockReset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function bounds(west: number, south: number, east: number, north: number) {
  return { getWest: () => west, getSouth: () => south, getEast: () => east, getNorth: () => north };
}

async function start(sourceReady = true, initial?: { target: string | null; remount?: boolean }) {
  const features = ["SQL", "HAF"].map((ident, i) => ({
    properties: { ident, name: ident, icao: "K" + ident },
    geometry: { type: "Point", coordinates: [-122.25 - i / 4, 37.51] },
  }));
  const source = {};
  const index = indexAirports({ type: "FeatureCollection", features } as AirportCollection);
  const map = {
    style: {},
    getCenter: vi.fn(() => ({ lng: -122.25, lat: 37.51 })),
    getSource: vi.fn(() => sourceReady ? source : undefined),
    getBounds: vi.fn(() => initial ? bounds(-122.26, 37, -122.24, 38) : bounds(-123, 37, -122, 38)),
    querySourceFeatures: vi.fn(() => sourceReady ? features : []),
    setFeatureState: vi.fn(),
    removeFeatureState: vi.fn(),
    on: vi.fn(),
    off: vi.fn(),
  };
  let weather: WeatherState;
  function mount() {
    const watcher = watchWeather(map as unknown as maplibregl.Map, (state) => { weather = state; }, index);
    if (initial) void watcher.setTarget(weatherTarget(index, initial.target));
    return watcher;
  }
  if (initial?.remount) mount().stop();
  const watcher = mount();
  stop = watcher.stop;
  await vi.advanceTimersByTimeAsync(0);
  return {
    map, features, setTarget: watcher.setTarget,
    state: () => weather,
    bar: () => renderToStaticMarkup(createElement(WeatherBar, { weather })),
    move: map.on.mock.calls.findLast(([event]) => event === "moveend")![1] as () => Promise<void>,
  };
}

const target = { source: "airports", id: "SQL" };
function setHidden(hidden: boolean) {
  Object.assign(document, { hidden });
  document.dispatchEvent(new Event("visibilitychange"));
}

const airports = indexAirports({
  type: "FeatureCollection",
  features: [
    ["SQL", "KSQL", -122.25],
    ["HAF", "KHAF", -122.50],
    ["7CA", null, -122.30],
    ["FAR", null, -120.00],
  ].map(([ident, icao, lon]) => ({
    type: "Feature",
    properties: { ident, icao, name: ident },
    geometry: { type: "Point", coordinates: [lon, 37.51] },
  })),
} as AirportCollection);

describe("weather map and bar", () => {
  it("polls the initial viewport and selected field together before tiles load", async () => {
    fetchWeather.mockResolvedValueOnce(batch(sql, haf));
    // Only SQL lies inside the viewport. The selection adds HAF within 30 NM.
    const { state } = await start(false, { target: "SQL" });
    expect(fetchWeather).toHaveBeenCalledExactlyOnceWith("/api/wx?ids=KSQL,KHAF", expect.anything());
    expect(state().targetIdent).toBe("SQL");
    expect(state().focused?.icao).toBe("KSQL");
  });

  it.each(["HAF", null])("does not poll a disposed setup before remounting with target %s", async target => {
    fetchWeather.mockImplementation(async () => target ? batch(sql, haf) : batch(sql));
    const { state } = await start(false, { target, remount: true });
    expect(fetchWeather).toHaveBeenCalledExactlyOnceWith(
      target ? "/api/wx?ids=KSQL,KHAF" : "/api/wx?ids=KSQL", expect.anything(),
    );
    expect(state().focused?.icao).toBe(target ? "KHAF" : "KSQL");
    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetchWeather).toHaveBeenCalledTimes(2);
    expect(state()).toMatchObject({ status: "ok", focused: { icao: target ? "KHAF" : "KSQL" } });
  });

  it("can lose the map before startup without reading its bounds or fetching later", async () => {
    const map = {
      style: {}, getBounds: vi.fn(), getSource: vi.fn(), on: vi.fn(), off: vi.fn(),
    };
    const update = vi.fn();
    const watcher = watchWeather(map as unknown as maplibregl.Map, update, airports);
    stop = watcher.stop;
    void watcher.setTarget(weatherTarget(airports, "SQL"));
    map.on.mock.calls.find(([event]) => event === "remove")![1]();
    await vi.advanceTimersByTimeAsync(120_000);
    setHidden(true);
    setHidden(false);
    expect(map.getBounds).not.toHaveBeenCalled();
    expect(map.getSource).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    expect(fetchWeather).not.toHaveBeenCalled();
  });

  it("replaces an in-flight viewport when a new selection arrives after startup", async () => {
    const pending = Promise.withResolvers<Response>();
    fetchWeather.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(batch(haf));
    const { state, setTarget } = await start(false, { target: null });
    expect(fetchWeather).toHaveBeenCalledExactlyOnceWith("/api/wx?ids=KSQL", expect.anything());
    await setTarget(weatherTarget(airports, "HAF"));
    expect(fetchWeather).toHaveBeenCalledTimes(2);
    expect(fetchWeather.mock.calls[0][1]?.signal?.aborted).toBe(true);
    expect(fetchWeather.mock.lastCall?.[0]).toBe("/api/wx?ids=KSQL,KHAF");
    pending.resolve(batch(sql));
    await vi.advanceTimersByTimeAsync(0);
    expect(state().focused?.icao).toBe("KHAF");
    expect(state().targetIdent).toBe("HAF");
  });

  it("finds stations before the map tiles arrive and repaints without another request", async () => {
    fetchWeather.mockResolvedValueOnce(batch(sql));
    const { map, state } = await start(false);
    expect(fetchWeather).toHaveBeenCalledWith("/api/wx?ids=KSQL,KHAF", expect.anything());
    expect(state().focused?.icao).toBe("KSQL");
    expect(map.setFeatureState).not.toHaveBeenCalled();
    const loaded = map.on.mock.calls.find(([event]) => event === "sourcedata")![1];
    map.getSource.mockReturnValue({});
    loaded({ isSourceLoaded: true, sourceId: "airports" });
    loaded({ isSourceLoaded: true, sourceId: "airports" });
    expect(map.setFeatureState).toHaveBeenCalledExactlyOnceWith(target, { category: "VFR" });
    expect(fetchWeather).toHaveBeenCalledOnce();
    expect(map.querySourceFeatures).not.toHaveBeenCalled();
  });

  it("uses visible stations across wrapped copies of the map and drops those left behind", async () => {
    fetchWeather.mockResolvedValueOnce(batch(sql, haf)).mockResolvedValueOnce(batch(haf));
    const { map, state, move } = await start();
    map.getCenter.mockReturnValue({ lng: 237.5, lat: 37.51 });
    map.getBounds.mockReturnValue(bounds(237.4, 37.5, 237.6, 37.6));
    await move();
    expect(fetchWeather.mock.lastCall?.[0]).toBe("/api/wx?ids=KHAF");
    expect(state().focused?.icao).toBe("KHAF");
    expect(state().byIcao.has("KSQL")).toBe(false);
    map.getBounds.mockReturnValue(bounds(237.4, 37.6, 237.6, 38));
    await move();
    expect(state().focused).toBeNull();
    expect(fetchWeather).toHaveBeenCalledTimes(2);
  });

  it("tracks the selected field and refreshes it without a map", async () => {
    fetchWeather.mockResolvedValueOnce(batch(sql, haf)).mockResolvedValueOnce(batch(sql));
    const update = vi.fn<(state: WeatherState) => void>();
    const watcher = watchWeather(null, update, airports);
    stop = watcher.stop;
    expect(fetchWeather).not.toHaveBeenCalled();
    await watcher.setTarget(weatherTarget(airports, "SQL"));
    expect(fetchWeather).toHaveBeenCalledWith("/api/wx?ids=KSQL,KHAF", expect.anything());
    const current = () => update.mock.calls.at(-1)![0];
    expect(current().focused?.icao).toEqual("KSQL");
    expect(current().focusedRunways).not.toBeNull();
    await watcher.setTarget(weatherTarget(airports, "HAF"));
    expect(fetchWeather).toHaveBeenCalledOnce();
    expect(current().focused?.icao).toEqual("KHAF");
    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetchWeather).toHaveBeenCalledTimes(2);
    expect(current().focused?.icao).toEqual("KSQL");
    expect(current().distanceNm).toBeGreaterThan(0);
    expect(current().focusedRunways).toBeNull();
  });

  it("cancels a late mapless weather request after map recovery", async () => {
    const pending = Promise.withResolvers<Response>();
    fetchWeather.mockReturnValueOnce(pending.promise);
    const update = vi.fn<(state: WeatherState) => void>();
    const watcher = watchWeather(null, update, airports);
    stop = watcher.stop;
    const request = watcher.setTarget(weatherTarget(airports, "SQL"));
    await Promise.resolve(); // The request is in flight before the map recovers.
    stop();
    expect(fetchWeather.mock.calls[0][1]?.signal?.aborted).toBe(true);
    update.mockClear();
    pending.resolve(batch(sql));
    await request;
    await vi.advanceTimersByTimeAsync(180_000);
    expect(update).not.toHaveBeenCalled();
    expect(fetchWeather).toHaveBeenCalledOnce();
  });

  it("compares successive measured values, keeping reports separate by field and expiring old history", async () => {
    const previous = {
      ...sql, observedAt: now - 180 * 60_000, raw: "Previous SQL report", visibilitySm: 3,
      visibilityAtLeast: false, windSpeedKt: 12, ceilingFt: 400,
    };
    fetchWeather.mockResolvedValueOnce(Response.json({
      observations: [sql, haf],
      history: {
        KSQL: [previous],
        KHAF: [{ ...haf, observedAt: now - 60_000, raw: "Previous HAF report" }],
      },
    }));
    const { bar, setTarget } = await start();
    expect(bar()).toContain("Previous SQL report");
    expect(bar()).not.toContain("Previous HAF report");
    expect(bar().match(/aria-label="increased"/g)).toHaveLength(1);
    expect(bar().match(/aria-label="decreased"/g)).toHaveLength(1);
    await setTarget(weatherTarget(airports, "HAF"));
    expect(bar()).toContain("Previous HAF report");
    expect(bar()).not.toContain("Previous SQL report");
    await setTarget(null);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(bar()).not.toContain("Previous SQL report");
    expect(bar()).toContain("No earlier reports");
  });

  it("does not infer a drop from 15 SM to 10+ SM or compare an unknown ceiling", async () => {
    fetchWeather.mockResolvedValueOnce(Response.json({
      observations: [sql],
      history: { KSQL: [{
        ...sql, observedAt: now - 60_000, visibilitySm: 15, visibilityAtLeast: false, clouds: [],
      }] },
    }));
    const { bar } = await start();
    expect(bar()).not.toMatch(/aria-label="(increased|decreased)"/);
  });

  it("repaints replaced sources without deleting state on missing features", async () => {
    fetchWeather.mockResolvedValueOnce(batch(sql));
    const { map, move, features } = await start();
    map.getSource.mockReturnValue({});
    await move();
    expect(map.setFeatureState).toHaveBeenCalledTimes(2);
    expect(map.setFeatureState).toHaveBeenLastCalledWith(target, { category: "VFR" });
    features.length = 0;
    await move();
    expect(map.setFeatureState).toHaveBeenLastCalledWith(target, { category: null });
    expect(map.removeFeatureState).not.toHaveBeenCalled();
  });

  it("suspends hidden polls and drops expired readings on return before a slow refresh", async () => {
    const pending = Promise.withResolvers<Response>();
    fetchWeather.mockResolvedValueOnce(batch(sql)).mockReturnValueOnce(pending.promise);
    const { state, move, map } = await start();
    setHidden(true);
    await vi.advanceTimersByTimeAsync(181 * 60_000);
    await move();
    expect(fetchWeather).toHaveBeenCalledOnce();
    setHidden(false);
    expect(fetchWeather).toHaveBeenCalledTimes(2);
    expect(state().focused).toBeNull();
    expect(state().status).toBe("loading");
    expect(map.setFeatureState).toHaveBeenCalledWith(target, { category: null });
    pending.resolve(batch({ ...sql, observedAt: Date.now() }));
    await vi.advanceTimersByTimeAsync(0);
    expect(state().focused?.icao).toBe("KSQL");
    stop();
    setHidden(true);
    setHidden(false);
    await vi.advanceTimersByTimeAsync(180_000);
    expect(fetchWeather).toHaveBeenCalledTimes(2);
  });

  it("starts in the background and resumes without a duplicate poll on a brief tab switch", async () => {
    setHidden(true);
    fetchWeather.mockResolvedValueOnce(batch(sql)).mockResolvedValueOnce(batch(haf));
    await start();
    expect(fetchWeather).not.toHaveBeenCalled();
    setHidden(false);
    await vi.advanceTimersByTimeAsync(5_000);
    setHidden(true);
    await vi.advanceTimersByTimeAsync(5_000);
    setHidden(false);
    await vi.advanceTimersByTimeAsync(109_999);
    expect(fetchWeather).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchWeather).toHaveBeenCalledTimes(2);
  });

  it("preserves weather Retry-After through pans and tab switches", async () => {
    fetchWeather.mockResolvedValueOnce(batch(sql))
      .mockResolvedValueOnce(new Response(null, { status: 429, headers: { "retry-after": "180" } }))
      .mockResolvedValueOnce(batch(haf));
    const { state, move, bar } = await start();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(state().status).toBe("rate-limited");
    expect(bar()).toContain("Weather rate limited");
    expect(bar()).not.toMatch(/VFR|RWY/);
    expect(state().focusedRunways).toBeNull();
    await move();
    setHidden(true);
    await vi.advanceTimersByTimeAsync(179_999);
    setHidden(false);
    expect(fetchWeather).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchWeather).toHaveBeenCalledTimes(3);
    expect(state().focused?.icao).toBe("KHAF");
    expect(state().status).toBe("ok");
  });

  it("uses the selected field even away from map center, then follows the view again on closing", async () => {
    fetchWeather.mockResolvedValueOnce(batch(sql, haf));
    const { state, setTarget, bar } = await start();
    await setTarget(weatherTarget(airports, "HAF"));
    expect(state().focused?.icao).toBe("KHAF");
    expect(state().distanceNm).toBeNull();
    expect(bar()).not.toContain("NM from");
    await setTarget(null);
    expect(state().focused?.icao).toBe("KSQL");
    expect(fetchWeather).toHaveBeenCalledOnce();
  });

  it("identifies an off-field report without suggesting runways at another airport", async () => {
    fetchWeather.mockResolvedValueOnce(batch(sql));
    const { setTarget, bar, state } = await start();
    await setTarget(weatherTarget(airports, "HAF"));
    expect(state().focused?.icao).toBe("KSQL");
    expect(bar()).toContain("11.9 NM from HAF");
    expect(bar()).toContain("Conditions at HAF may differ.");
    expect(bar()).not.toContain("RWY");
    expect(state().focusedRunways).toBeNull();
  });

  it("supports a field without ICAO, adding nearby stations even when they are off the map", async () => {
    fetchWeather.mockResolvedValueOnce(batch(sql, haf)).mockResolvedValueOnce(batch(haf));
    const { features, setTarget, bar, state } = await start();
    features.length = 0;
    await setTarget(weatherTarget(airports, "7CA"));
    expect(state().focused?.icao).toBe("KSQL");
    expect(bar()).toContain("2.4 NM from 7CA");
    expect(fetchWeather).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetchWeather.mock.lastCall?.[0]).toBe("/api/wx?ids=KSQL,KHAF");
    expect(state().focused?.icao).toBe("KHAF");
    expect(bar()).toContain("9.5 NM from 7CA");
  });

  it("continues coloring the map without attributing distant observations to the selected field", async () => {
    fetchWeather.mockResolvedValueOnce(batch(sql));
    const { setTarget, bar, state } = await start();
    await setTarget(weatherTarget(airports, "FAR"));
    expect(state().byIcao.has("KSQL")).toBe(true);
    expect(state().focused).toBeNull();
    expect(bar()).toContain("No METAR within 30 NM of FAR");
    expect(bar()).not.toContain("KSQL");
  });

  it("expands a complete report, preserving UTC date, local time, raw wording and decoded layers", async () => {
    const rawOb = "METAR KSQL 220026Z 33008KT 10SM -RA FEW010 BKN030 03/M02 A2984";
    fetchWeather.mockResolvedValueOnce(batch(normalizeObservation({
      icaoId: "KSQL", obsTime: now / 1000, rawOb, wdir: 330, wspd: 8, visib: "10+", altim: 1010.6,
      temp: 3, dewp: -2, wxString: "-RA", clouds: [{ cover: "FEW", base: 1000 }, { cover: "BKN", base: 3000 }],
    })!));
    const { bar } = await start();
    const html = bar();
    expect(html).toContain('popover="auto"');
    expect(html).toContain("KSQL weather report");
    expect(html).toContain(rawOb);
    expect(html).toContain("Dec 22, 00:26 UTC");
    expect(html).toContain("Your time " + new Date(now).toLocaleString("en-US", {
      month: "short", day: "numeric", hourCycle: "h23", hour: "2-digit", minute: "2-digit", timeZoneName: "short",
    }));
    expect(html).toContain("10+ SM");
    expect(html).toContain("Few 1,000 ft · Broken 3,000 ft");
    expect(html).toContain("Light rain");
    expect(html).toContain("3 °C");
    expect(html).toContain("-2 °C");
    expect(html).toContain("29.84 inHg");
    expect(html).toContain("rotate(12)");
    expect(html).toContain("rotate(-168)");
    expect(html).toContain("from left");
    expect(html).toContain("from right");
  });

  it("does not draw fixed wind directions for variable winds or make up missing report data", async () => {
    fetchWeather.mockResolvedValueOnce(batch(normalizeObservation({
      icaoId: "KSQL", obsTime: now / 1000, wdir: "VRB", wspd: 4, cover: "CLR",
    })!));
    const { bar } = await start();
    expect(bar()).toContain("variable at 4 kt");
    expect(bar()).toContain("No clouds detected at or below 12,000 ft");
    expect(bar()).toContain("Raw report unavailable");
    expect(bar()).not.toMatch(/inHg|°C|Wind components|rotate\(/);
  });

  it("shows even a small crosswind and each end’s steady and gust components", async () => {
    fetchWeather.mockResolvedValueOnce(batch({ ...sql, windGustKt: 12 }));
    const { bar } = await start();
    const html = bar();
    expect(html).toContain("Wind favors");
    expect(html).toContain("RWY 30");
    expect(html).toContain("7.8G11.7 kt headwind · 1.7G2.5 kt crosswind");
    expect(html).toContain("7.8G11.7 kt tailwind");
    expect(html).toContain("Runway use unknown");
    expect(html).not.toContain("straight down");
  });

  it("reports direct crosswind without naming a winner", async () => {
    fetchWeather.mockResolvedValueOnce(batch({ ...sql, windDirDeg: 48 }));
    const { bar } = await start();
    expect(bar()).toContain("No wind preference");
    expect(bar()).toContain("8.0 kt crosswind");
    expect(bar()).not.toMatch(/Wind favors|RWY|Wind favored/);
  });

  it("ignores an expired KSQL response even when the browser gets a fresh fetchedAt", async () => {
    fetchWeather.mockResolvedValueOnce(batch({ ...sql, observedAt: 1786326420000 }));
    const { map, state, bar } = await start();
    expect(fetchWeather).toHaveBeenCalledWith("/api/wx?ids=KSQL,KHAF", expect.objectContaining({
      cache: "no-store",
    }));
    expect(state().byIcao.size).toBe(0);
    expect(state().focusedRunways).toBeNull();
    expect(map.setFeatureState).not.toHaveBeenCalled();
    expect(bar()).not.toMatch(/VFR|RWY|KSQL/);
  });

  it("removes colors and runway advice at 75 minutes without waiting for another poll", async () => {
    fetchWeather.mockResolvedValueOnce(batch({ ...sql, observedAt: now - 75 * 60_000 }));
    const { map, state, bar } = await start();
    expect(bar()).toContain("RWY 30");
    expect(bar()).toContain("VFR");
    expect(bar()).toContain("clear");
    expect(map.setFeatureState).toHaveBeenCalledWith(target, { category: "VFR" });

    await vi.advanceTimersByTimeAsync(30_000);
    expect(fetchWeather).toHaveBeenCalledOnce();
    expect(bar()).toContain("Stale METAR");
    expect(bar()).not.toMatch(/VFR|Favors|RWY/);
    expect(state().focusedRunways).toBeNull();
    expect(map.setFeatureState).toHaveBeenCalledWith(target, { category: null });
  });

  it("withholds guidance on the first render of a late KSQL report and expires it", async () => {
    const late = normalizeObservation({
      icaoId: "KSQL", obsTime: 1797889620, fltCat: "VFR",
      rawOb: "METAR KSQL 212147Z 30013G20KT 30SM SCT030 13/05 A3003",
      wdir: 300, wspd: 13, wgst: 20, visib: 30, clouds: [{ cover: "SCT", base: 3000 }],
    })!;
    vi.setSystemTime(late.observedAt + 177 * 60_000);
    fetchWeather.mockResolvedValueOnce(batch(late)).mockResolvedValueOnce(batch(late));
    const { map, state, bar } = await start();
    expect(bar()).toContain("Stale METAR");
    expect(bar()).toContain("2 hr 57 min ago");
    expect(bar()).not.toMatch(/VFR|RWY|Favors/);
    expect(state().focusedRunways).toBeNull();
    await vi.advanceTimersByTimeAsync(210_000);
    expect(bar()).toContain("No reporting station");
    expect(state().byIcao.size).toBe(0);
    expect(map.setFeatureState).not.toHaveBeenCalled();
  });

  it("clears a missing station, reports incomplete KHAF data, and handles an empty batch", async () => {
    fetchWeather.mockResolvedValueOnce(batch(sql, haf))
      .mockResolvedValueOnce(batch(haf))
      .mockResolvedValueOnce(batch());
    const { map, bar } = await start();
    expect(map.setFeatureState).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(map.setFeatureState).toHaveBeenCalledWith(target, { category: null });
    expect(bar()).toContain("KHAF");
    expect(bar()).toContain("UNKNOWN");
    expect(bar()).toContain("unknown");
    expect(bar()).not.toMatch(/VFR|RWY|clear/);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(bar()).toContain("No reporting station");
  });

  it("warns on a failed refresh, expires retained readings, and restores new conditions", async () => {
    fetchWeather.mockResolvedValueOnce(batch(sql))
      .mockResolvedValueOnce(new Response(null, { status: 504 }))
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce(batch({ ...sql, observedAt: now + 185 * 60_000, windDirDeg: 140 }));
    const { map, state, bar } = await start();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(bar()).toContain("KSQL");
    expect(bar()).toContain("Refresh failed");
    expect(bar()).not.toMatch(/VFR|RWY/);
    expect(map.setFeatureState).toHaveBeenCalledWith(target, { category: null });

    vi.setSystemTime(now + 181 * 60_000);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(bar()).toContain("Weather unavailable");
    expect(state().byIcao.size).toBe(0);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(bar()).not.toContain("Refresh failed");
    expect(bar()).toContain("RWY 12");
    expect(map.setFeatureState).toHaveBeenCalledTimes(3);
  });

  it("never describes a missing sky as clear", async () => {
    fetchWeather.mockResolvedValueOnce(batch(normalizeObservation({
      icaoId: "KSQL", obsTime: now / 1000, visib: 10,
    })!));
    const { bar } = await start();
    expect(bar()).toContain("unknown");
    expect(bar()).not.toMatch(/clear|no ceiling|VFR/);
  });

  it("refocuses without refetching the same stations on a pan", async () => {
    fetchWeather.mockResolvedValueOnce(batch(sql, haf));
    const { map, move, bar } = await start();
    expect(bar()).toContain("RWY 30");
    map.getCenter.mockReturnValue({ lng: -122.50, lat: 37.51 });
    await move();
    expect(bar()).toContain("KHAF");
    expect(bar()).not.toContain("RWY");
    expect(fetchWeather).toHaveBeenCalledOnce();
  });

  it("ignores late results when the map moves to an empty view", async () => {
    const pending = Promise.withResolvers<Response>();
    fetchWeather.mockResolvedValueOnce(batch(sql)).mockReturnValueOnce(pending.promise);
    const { features, map, move, bar } = await start();
    features.pop();
    const late = move();
    expect(fetchWeather).toHaveBeenCalledTimes(2);
    features.length = 0;
    await move();
    pending.resolve(batch(sql));
    await late;
    expect(bar()).toContain("No reporting station");
    expect(map.setFeatureState).toHaveBeenCalledWith(target, { category: null });
    expect(map.setFeatureState).toHaveBeenCalledTimes(2);
  });
});
