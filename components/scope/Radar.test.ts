import type maplibregl from "maplibre-gl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { imageTime, radarFrame, radarRegion } from "@/lib/radar";
import { watchRadar } from "./Radar";

const now = Date.parse("2026-12-22T15:20:00Z");
const xml = (time: number) => `<Layer><Dimension name="time" default="${new Date(time).toISOString()}" units="ISO8601" nearestValue="1"/></Layer>`;
const request = vi.fn<typeof fetch>();
const advance = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

describe("NOAA radar mosaics", () => {
  it.each([
    [-122, 37, "conus"], [201, 21, "hawaii"], [-150, 60, "alaska"],
    [-65, 18, "carib"], [145, 13, "guam"], [10, 45, undefined],
  ] as const)("selects the centered region at %d, %d", (lng, lat, expected) => {
    expect(radarRegion({ lng, lat })?.id).toBe(expected);
  });

  it("requires the published image time, never the viewer's current time", () => {
    expect(imageTime(xml(now))).toBe(now);
    expect(imageTime('<Dimension name="time" default="2026-12-22T15:20:00Z"/>')).toBe(now);
    expect(() => imageTime('<Dimension name="time" default="current"/>')).toThrow();
    expect(() => imageTime(xml(now).replace('name="time"', 'name="height"'))).toThrow();
    expect(() => imageTime("bad XML")).toThrow();
  });

  it("pins every tile to the same explicit time and Web Mercator coordinates", () => {
    const region = radarRegion({ lng: -122, lat: 37 })!;
    const frame = radarFrame(region, now);
    expect(frame.tile).toContain("bbox={bbox-epsg-3857}");
    expect(frame.tile).toContain("layers=conus_bref_qcd");
    expect(frame.tile).toContain("crs=EPSG:3857");
    expect(frame.tile).toContain("time=2026-12-22T15:20:00.000Z");
    expect(frame.id).not.toBe(radarFrame(region, now + 1000).id);
  });
});

describe("radar lifecycle", () => {
  let stop: () => void;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    vi.stubGlobal("document", Object.assign(new EventTarget(), { hidden: false }));
    vi.stubGlobal("fetch", request);
  });
  afterEach(() => {
    stop();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    request.mockReset();
  });

  async function start() {
    const map = {
      getCenter: vi.fn(() => ({ lng: -122, lat: 37 })),
      on: vi.fn(),
      off: vi.fn(),
    };
    const update = vi.fn<Parameters<typeof watchRadar>[1]>();
    stop = watchRadar(map as unknown as maplibregl.Map, update);
    const event = (name: string, detail?: object) => map.on.mock.calls.find(([key]) => key === name)![1](detail);
    await advance();
    return { map, event, current: () => update.mock.lastCall?.[0] };
  }

  it("confirms visible tiles, skips duplicate metadata and hides a partial mosaic on error", async () => {
    request.mockResolvedValueOnce(new Response(xml(now - 125_000)));
    const { event, current } = await start();
    const sourceId = current()?.frame?.id;
    expect(current()?.status).toBe("Loading");
    event("sourcedata", { sourceId, tile: {}, isSourceLoaded: true });
    expect(current()).toMatchObject({ status: "Ready", ageMin: 2 });
    await event("moveend");
    expect(request).toHaveBeenCalledOnce();
    event("error", { sourceId: "other" });
    expect(current()?.status).toBe("Ready");
    event("error", { sourceId });
    expect(current()).toEqual({ status: "Unavailable" });
  });

  it("aborts and ignores a late regional response and removes radar outside the service", async () => {
    const pending = Promise.withResolvers<Response>();
    request.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(new Response(xml(now)));
    const { map, event, current } = await start();
    map.getCenter.mockReturnValue({ lng: -150, lat: 60 });
    await event("moveend");
    expect(request.mock.calls[0][1]?.signal?.aborted).toBe(true);
    pending.resolve(new Response(xml(now - 60000)));
    await advance();
    expect(current()?.frame?.region.id).toBe("alaska");
    map.getCenter.mockReturnValue({ lng: 0, lat: 0 });
    await event("moveend");
    expect(current()).toEqual({ status: "Outside coverage" });
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("suppresses old or future scans, pauses while hidden and cleans up on disable", async () => {
    request.mockResolvedValueOnce(new Response(xml(now - 19 * 60_000)))
      .mockResolvedValueOnce(new Response(xml(now + 60 * 60_000)));
    const { current, map } = await start();
    await advance(60_000);
    expect(current()).toEqual({ status: "Stale" });
    Object.assign(document, { hidden: true });
    await advance(600_000);
    expect(request).toHaveBeenCalledOnce();
    Object.assign(document, { hidden: false });
    document.dispatchEvent(new Event("visibilitychange"));
    await advance();
    expect(request).toHaveBeenCalledTimes(2);
    expect(current()).toEqual({ status: "Stale" });
    stop();
    await advance(600_000);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(request).toHaveBeenCalledTimes(2);
    expect(map.off).toHaveBeenCalledTimes(3);
  });

  it("cancels a metadata request on backgrounding before tiles can start", async () => {
    const pending = Promise.withResolvers<Response>();
    request.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(new Response(xml(now)));
    const { current } = await start();
    Object.assign(document, { hidden: true });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(request.mock.calls[0][1]?.signal?.aborted).toBe(true);
    pending.resolve(new Response(xml(now - 60_000)));
    await advance();
    expect(current()?.frame).toBeUndefined();
    Object.assign(document, { hidden: false });
    document.dispatchEvent(new Event("visibilitychange"));
    await advance();
    expect(current()?.frame?.time).toBe(now);
  });
});
