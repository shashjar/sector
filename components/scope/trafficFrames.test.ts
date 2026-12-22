import { afterEach, expect, it, vi } from "vitest";
import { normalizeAircraft } from "@/lib/adsb";
import { createTrafficFrames } from "./useTraffic";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const aircraft = normalizeAircraft({ hex: "aabbcd", flight: "N123", lat: 37.5, lon: -122.2,
  gs: 120, track: 90, seen_pos: 1 })!;

it("moves the selected marker without invalidating a stable count or waking closed panels", () => {
  vi.useFakeTimers();
  const document = { hidden: false };
  vi.stubGlobal("document", document);
  const frames = createTrafficFrames();
  const notify = vi.fn();
  const close = frames.subscribe(notify);
  frames.setView({ status: "ok", picture: { fetchedAt: Date.now(), aircraft: [aircraft] } });
  const badge = frames.getBadge();
  const first = frames.getFeatures();
  frames.select(aircraft.id);
  vi.advanceTimersByTime(200);
  frames.tick();
  expect(frames.getBadge()).toBe(badge);
  expect(frames.getFeatures().features[0].geometry.coordinates[0]).toBeGreaterThan(aircraft.lon);
  expect(frames.getFeatures()).not.toBe(first);
  expect(frames.getSelection()?.position).toEqual(frames.locate(aircraft.id));
  close();
  notify.mockClear();
  document.hidden = true;
  vi.advanceTimersByTime(31_000);
  frames.tick();
  expect(frames.getBadge()).toBe(badge);
  document.hidden = false;
  frames.tick();
  expect(frames.getBadge().count).toBe(0);
  expect(frames.getSelection()).toBeNull();
  expect(notify).not.toHaveBeenCalled();
});

it("keeps the selected field report available without drawing targets at excessive zoom-out", () => {
  const frames = createTrafficFrames();
  frames.setView({ status: "too-wide", picture: null });
  frames.setField({ aircraft: [aircraft], fetchedAt: Date.now() });
  frames.select(aircraft.id);
  expect(frames.getSelection()?.aircraft.id).toBe(aircraft.id);
  expect(frames.getFeatures().features).toHaveLength(0);
  frames.setField(null);
  expect(frames.getSelection()).toBeNull();
});

it("filters markers and trails together while leaving transcript selection and follow intact", () => {
  const frames = createTrafficFrames();
  const traffic = [{ ...aircraft, type: "C172" }, { ...aircraft, id: "ffddee", type: "B738", lon: -122.4 }];
  frames.setView({ status: "ok", picture: { aircraft: traffic, fetchedAt: Date.now() } });
  frames.toggleTrails();
  frames.setFilters({ types: ["B738"], status: "all", minFt: null, maxFt: null, near: null });
  const markers = () => frames.getFeatures().features.map(feature => feature.id);
  const dots = () => frames.getTrails()?.features.map(feature => feature.geometry.coordinates[0]);
  expect(markers()).toEqual(["ffddee"]);
  expect(dots()).toEqual([-122.4]);
  expect(frames.locate(aircraft.id)).toBeDefined();
  frames.select(aircraft.id);
  expect(frames.getBadge().count).toBe(2);
  expect(frames.getSelection()?.aircraft.id).toBe(aircraft.id);
  expect(dots()).toEqual([aircraft.lon, -122.4]);
  frames.select(null);
  expect(dots()).toEqual([-122.4]);
  frames.setView({ status: "ok", picture: { aircraft: [traffic[0]], fetchedAt: Date.now() } });
  expect(markers()).toEqual([]);
  expect(dots()).toEqual([]);
  frames.setFilters(null);
  expect(markers()).toEqual([aircraft.id]);
  expect(dots()).toEqual([aircraft.lon]);
});
