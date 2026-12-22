import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { normalizeAircraft, type TrafficPicture } from "@/lib/adsb";
import { createTrafficFrames } from "./useTraffic";

const target = normalizeAircraft({
  hex: "aabbcd", flight: "N123", lat: 37.5, lon: -122.2, gs: 120, track: 90,
})!;

function report(lon = target.lon, positionAgeSec = 0): TrafficPicture {
  return { fetchedAt: Date.now(), aircraft: [{ ...target, lon, positionAgeSec }] };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(120_000);
  vi.stubGlobal("document", { hidden: false });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("keeps only reported positions and discards the entire history when switched off", () => {
  const map = createTrafficFrames();
  map.setView({ status: "ok", picture: report(-122.3) });
  vi.advanceTimersByTime(5000);
  map.setView({ status: "ok", picture: report() });
  expect(map.getTrails()).toBeNull();
  map.toggleTrails();
  const dots = map.getTrails();
  expect(dots?.features.map(({ geometry }) => geometry.coordinates)).toEqual([[target.lon, target.lat]]);
  vi.advanceTimersByTime(200);
  map.tick();
  expect(map.getFeatures().features[0].geometry.coordinates[0]).toBeGreaterThan(target.lon);
  expect(map.getTrails()).toBe(dots);
  vi.advanceTimersByTime(4800);
  map.setView({ status: "ok", picture: report(-122.1) });
  map.select(target.id);
  map.setField(report(-120));
  expect(map.getTrails()?.features.map(({ properties, geometry }) => [geometry.coordinates[0], properties?.selected]))
    .toEqual([[target.lon, true], [-122.1, true]]);
  map.toggleTrails();
  expect(map.getTrails()).toBeNull();
  map.toggleTrails();
  expect(map.getTrails()?.features).toHaveLength(1);
});

it("fades from the observation time and drops stale tracks even during a provider outage", () => {
  const map = createTrafficFrames();
  map.toggleTrails();
  const first = report(target.lon, 10.5);
  map.setView({ status: "ok", picture: first });
  vi.advanceTimersByTime(10_000);
  map.setView({ status: "rate-limited", picture: first });
  map.tick();
  const dots = map.getTrails()!.features;
  expect(dots).toHaveLength(1);
  expect(dots[0].properties?.freshness).toBeCloseTo(1 - 20.5 / 60);
  vi.advanceTimersByTime(9400);
  map.tick();
  vi.advanceTimersByTime(100);
  map.tick();
  expect(map.getTrails()?.features).toHaveLength(0);
});

it("does not duplicate cached or stationary positions, resurrect older ones or bridge gaps", () => {
  const map = createTrafficFrames();
  map.toggleTrails();
  const first = report();
  map.setView({ status: "ok", picture: first });
  vi.advanceTimersByTime(5000);
  map.setView({ status: "ok", picture: report() });
  map.setView({ status: "ok", picture: report(-121, 6) });
  map.setView({ status: "ok", picture: { ...first } });
  expect(map.getTrails()?.features.map(({ geometry }) => geometry.coordinates[0])).toEqual([target.lon]);
  vi.advanceTimersByTime(31_000);
  map.setView({ status: "ok", picture: report(-120) });
  expect(map.getTrails()?.features.map(({ geometry }) => geometry.coordinates[0])).toEqual([-120]);
  map.setView({ status: "empty", picture: { aircraft: [], fetchedAt: Date.now() } });
  expect(map.getTrails()?.features).toHaveLength(0);
  map.setView({ status: "ok", picture: report() });
  map.setView({ status: "too-wide", picture: null });
  expect(map.getTrails()?.features).toHaveLength(0);
});

it("caps each aircraft at 12 reports over the past minute", () => {
  const map = createTrafficFrames();
  map.toggleTrails();
  for (let i = 0; i < 20; i++) {
    vi.advanceTimersByTime(1000);
    map.setView({ status: "ok", picture: report(-122 + i / 1000) });
  }
  expect(map.getTrails()?.features).toHaveLength(12);
  for (let i = 0; i < 3; i++) {
    vi.advanceTimersByTime(20_000);
    map.setView({ status: "ok", picture: report(-121 + i / 100) });
  }
  expect(map.getTrails()?.features).toHaveLength(3);
});
