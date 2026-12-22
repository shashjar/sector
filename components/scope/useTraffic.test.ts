import type maplibregl from "maplibre-gl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { normalizeAircraft, type Aircraft } from "@/lib/adsb";
import type { LonLat } from "@/lib/airspace";
import { buildCandidateSet, type TunedField } from "@/lib/candidates";
import { findFeed } from "@/lib/feeds";
import { groundTranscript } from "./groundTranscript";
import { findContact, trafficFeatures, watchTraffic } from "./useTraffic";

const sql: TunedField = {
  ident: "KSQL", position: [-122.25084, 37.51313], frequencies: [], runways: [],
};
const jfk: LonLat = [-73.77932, 40.63945];
const tower = findFeed("ksql_twr")!;
const plane = normalizeAircraft({
  hex: "abc123", flight: "N5432L", lon: sql.position[0], lat: sql.position[1], seen_pos: 4,
})!;
const distant = { ...plane, id: "abc456", callsign: "AAL123", lon: jfk[0], lat: jfk[1] };
const batch = (...aircraft: Aircraft[]) => Response.json({ aircraft, fetchedAt: Date.now() });
const request = vi.fn<typeof fetch>();
const advance = (ms = 5000) => vi.advanceTimersByTimeAsync(ms);
let watcher: ReturnType<typeof watchTraffic>;

async function start(span = 0.5) {
  let center = sql.position;
  const map = {
    getCenter: () => ({ lng: center[0], lat: center[1] }),
    getBounds: () => ({ getEast: () => center[0], getNorth: () => center[1] + span }),
    on: vi.fn(),
    off: vi.fn(),
  };
  const update = vi.fn<Parameters<typeof watchTraffic>[1]>();
  watcher = watchTraffic(map as unknown as maplibregl.Map, update);
  const move = map.on.mock.calls[0][1] as () => Promise<void>;
  await advance(0);
  watcher.setField(sql.position);
  await advance(0);
  return {
    moveTo(position: LonLat, degrees = 0.5) {
      center = position;
      span = degrees;
      return move();
    },
    state: () => update.mock.lastCall?.[0],
    snapshot: () => buildCandidateSet(
      { mount: tower.mount, receivedAt: Date.now() }, tower, sql, watcher.pictureFor(sql.position),
    )!,
  };
}

describe("traffic for the scope and tuned field", () => {
  it.each([
    ["access_denied", "access-denied", 502],
    ["unconfigured", "unconfigured", 503],
  ])("separates %s from an empty sky and slows retries while old contacts expire", async (code, status, http) => {
    request.mockResolvedValueOnce(batch(plane))
      .mockResolvedValueOnce(Response.json({ code, error: "private details" }, { status: http }))
      .mockResolvedValueOnce(batch());
    const { state, snapshot } = await start();
    expect(snapshot().callsigns).toHaveLength(1);
    await advance();
    expect(state()?.status).toBe(status);
    await advance(55_000);
    expect(request).toHaveBeenCalledTimes(2);
    expect(snapshot().callsigns).toHaveLength(0);
    await advance();
    expect(state()?.status).toBe("empty");
  });
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-22T00:00:00Z"));
    vi.stubGlobal("document", Object.assign(new EventTarget(), { hidden: false }));
    vi.stubGlobal("fetch", request);
  });

  afterEach(() => {
    watcher.stop();
    request.mockReset();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("refreshes on return, preserving both the request interval and provider cooldown", async () => {
    const setHidden = (hidden: boolean) => {
      Object.assign(document, { hidden });
      document.dispatchEvent(new Event("visibilitychange"));
    };
    request.mockResolvedValueOnce(batch(plane))
      .mockResolvedValueOnce(new Response(null, { status: 429, headers: { "retry-after": "15" } }))
      .mockImplementationOnce(async () => batch(distant));
    const { state } = await start();
    setHidden(true);
    await advance(42_500);
    expect(request).toHaveBeenCalledOnce();
    setHidden(false);
    await advance(0);
    expect(state()?.status).toBe("rate-limited");
    setHidden(true);
    await advance(14_999);
    setHidden(false);
    expect(request).toHaveBeenCalledTimes(2);
    setHidden(true);
    await advance(1);
    setHidden(false);
    await advance(0);
    expect(state()?.picture?.aircraft).toEqual([distant]);
    setHidden(true);
    setHidden(false);
    expect(request).toHaveBeenCalledTimes(3);
    watcher.stop();
    await advance(30_000);
    setHidden(true);
    setHidden(false);
    expect(request).toHaveBeenCalledTimes(3);
  });

  it("reuses a covering viewport, then alternates distant fields within one polling budget", async () => {
    request.mockResolvedValueOnce(batch(plane))
      .mockImplementationOnce(async () => batch(distant))
      .mockImplementationOnce(async () => batch({ ...plane, callsign: "N123AB" }))
      .mockImplementationOnce(async () => batch(distant));
    const { moveTo, state, snapshot } = await start();
    const original = snapshot();
    expect(original.callsigns[0].callsign).toBe("N5432L");
    await moveTo(jfk);
    await moveTo(jfk);
    expect(request).toHaveBeenCalledOnce();
    await advance();
    expect(state()?.picture?.aircraft).toEqual([distant]);
    expect(snapshot()).toEqual(original);
    await advance();
    expect(request.mock.calls[2][0]).toBe("/api/traffic?lat=37.51313&lon=-122.25084&radius=15");
    expect(state()?.picture?.aircraft).toEqual([distant]);
    expect(snapshot().callsigns[0].callsign).toBe("N123AB");
    expect(original.callsigns[0].callsign).toBe("N5432L");
    await advance();
    expect(request).toHaveBeenCalledTimes(4);
    expect(request.mock.calls[3][0]).toEqual(request.mock.calls[1][0]);
  });

  it("widens a tight zoom for matching without adding off-screen contacts to the map", async () => {
    const nearby = { ...plane, lat: plane.lat + 0.2 };
    request.mockResolvedValueOnce(batch(nearby)).mockResolvedValueOnce(batch(nearby));
    const { moveTo, state, snapshot } = await start();
    await moveTo(sql.position, 0.03);
    await advance();
    expect(request.mock.calls[1][0]).toContain("radius=15");
    expect(state()).toMatchObject({ status: "empty", picture: { aircraft: [] } });
    expect(snapshot().callsigns).toHaveLength(1);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("covers the far side of a field near the viewport edge", async () => {
    const farSide = { ...plane, lat: plane.lat - 0.24 };
    request.mockResolvedValueOnce(batch()).mockResolvedValueOnce(batch(farSide));
    const { moveTo, snapshot } = await start();
    await moveTo([plane.lon, plane.lat + 0.2], 0.25);
    await advance();
    // The field centre is 12 NM away. A 16 NM viewport misses half the field.
    expect(request.mock.calls[1][0]).toContain("radius=28");
    expect(snapshot().callsigns).toHaveLength(1);
  });

  it("continues field polls past the viewport limit and stops them when untuned", async () => {
    request.mockResolvedValueOnce(batch(plane)).mockResolvedValueOnce(batch());
    const { moveTo, state, snapshot } = await start();
    await moveTo(jfk, 5);
    expect(state()).toEqual({ status: "too-wide", picture: null });
    expect(snapshot().callsigns).toHaveLength(1);
    await advance();
    expect(request.mock.calls[1][0]).toContain("lat=37.51313&lon=-122.25084&radius=15");
    expect(snapshot().callsigns).toEqual([]);
    expect(state()?.status).toBe("too-wide");
    watcher.setField(null);
    await advance();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("keeps the original position age through HTTP and network failures", async () => {
    request.mockResolvedValueOnce(batch(plane))
      .mockResolvedValueOnce(new Response(null, { status: 504 }))
      .mockResolvedValueOnce(Response.json({ aircraft: [] }))
      .mockRejectedValue(new TypeError("offline"));
    const { state, snapshot } = await start();
    const original = state()!.picture!;
    await advance(25_999);
    expect(state()).toEqual({ status: "unreachable", picture: original });
    expect(trafficFeatures(original, Date.now()).features).toHaveLength(1);
    expect(snapshot().callsigns).toHaveLength(1);
    await advance(1);
    expect(trafficFeatures(original, Date.now()).features).toEqual([]);
    expect(snapshot().callsigns).toEqual([]);
  });

  it("shares Retry-After and exponential backoff across pans, zooms and retunes", async () => {
    request.mockResolvedValueOnce(new Response(null, { status: 429, headers: { "retry-after": "15" } }))
      .mockResolvedValueOnce(new Response(null, { status: 429 }))
      .mockImplementationOnce(async () => batch(distant));
    const { moveTo } = await start();
    await moveTo(jfk, 5);
    await advance(14_999);
    expect(request).toHaveBeenCalledOnce();
    await advance(1);
    watcher.setField(jfk);
    await moveTo(jfk);
    await advance(59_999);
    expect(request).toHaveBeenCalledTimes(2);
    await advance(1);
    expect(watcher.pictureFor(jfk)?.aircraft).toEqual([distant]);
  });

  it("keeps a queued clip's original candidates when two airports share one viewport", async () => {
    const sfo: TunedField = {
      ident: "KSFO", position: [-122.37482, 37.61981], frequencies: [], runways: [],
    };
    const sqlOnly = { ...plane, lat: plane.lat - 0.2 };
    const sfoOnly = { ...distant, lon: sfo.position[0], lat: sfo.position[1] + 0.2 };
    request.mockResolvedValueOnce(batch(sqlOnly, sfoOnly));
    const { snapshot } = await start();
    const candidates = snapshot();
    watcher.setField(sfo.position);
    const second = buildCandidateSet(
      { mount: "ksfo_gnd", receivedAt: Date.now() }, findFeed("ksfo_gnd")!, sfo,
      watcher.pictureFor(sfo.position),
    );
    expect(second?.callsigns.map((target) => target.callsign)).toEqual(["AAL123"]);
    expect(request).toHaveBeenCalledOnce();

    request.mockResolvedValueOnce(Response.json({ transmissions: [] }));
    await groundTranscript("Three two lima", candidates, tower.mount);
    const [url, options] = request.mock.lastCall!;
    expect(url).toBe("/api/ground");
    expect(JSON.parse(String(options?.body)).candidates).toMatchObject({
      airport: "KSQL", facility: "KSQL Tower", callsigns: [{ callsign: "N5432L" }],
    });
  });

  it("ignores late field responses during rapid retuning and never leaks them onto the map", async () => {
    const pending = Promise.withResolvers<Response>();
    request.mockReturnValueOnce(pending.promise).mockImplementationOnce(async () => batch(distant));
    const { state } = await start(5);
    watcher.setField(null);
    watcher.setField(jfk);
    await advance();
    expect(request).toHaveBeenCalledOnce();
    pending.resolve(batch(plane));
    await advance(0);
    expect(watcher.pictureFor(sql.position)).toBeNull();
    expect(watcher.pictureFor(jfk)).toBeNull();
    await advance();
    expect(watcher.pictureFor(jfk)?.aircraft).toEqual([distant]);
    expect(state()).toEqual({ status: "too-wide", picture: null });
  });
});

describe("aircraft selection", () => {
  it("uses the latest contact by address and highlights it once at its projected position", () => {
    const view = { fetchedAt: 1000, aircraft: [plane, distant] };
    const updated = { ...plane, callsign: "UAL123", trackDeg: 0, groundSpeedKt: 120 };
    const field = { fetchedAt: 5000, aircraft: [updated] };
    const selected = findContact(plane.id, view, field, 7000)!;
    expect(selected.ageSec).toBe(6);
    expect(selected.position[1]).toBeGreaterThan(plane.lat);
    const { features } = trafficFeatures(view, 7000, selected);
    expect(features).toHaveLength(2);
    expect(features[0].properties).toMatchObject({ selected: false, hasTrack: false });
    expect(features[1]).toMatchObject({
      geometry: { coordinates: selected.position },
      properties: { selected: true, hasTrack: true, track: 0, callsign: "UAL123" },
    });
  });

  it("can jump to field traffic without reviving expired contacts or selecting a reused flight ID", () => {
    const field = { fetchedAt: 1000, aircraft: [plane, distant] };
    const selected = findContact(plane.id, null, field, 26_999);
    expect(trafficFeatures(null, 26_999, selected).features.map((f) => f.id)).toEqual([plane.id]);
    expect(findContact(plane.id, null, field, 27_000)).toBeNull();
    const replacement = { ...plane, id: "other" };
    expect(findContact(plane.id, { fetchedAt: 27_000, aircraft: [replacement] }, null, 27_000)).toBeNull();
  });
});
