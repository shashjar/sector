import type { Map as MapLibreMap } from "maplibre-gl";
import { afterEach, expect, it, vi } from "vitest";
import { normalizeAircraft } from "@/lib/adsb";
import { followAircraft, followOffset } from "./followAircraft";
import { createTrafficFrames } from "./useTraffic";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function start() {
  vi.useFakeTimers();
  vi.stubGlobal("document", { hidden: false });
  const aircraft = normalizeAircraft({ hex: "abc123", lat: 37, lon: -122, gs: 120, track: 90 })!;
  const traffic = createTrafficFrames();
  const refresh = () => traffic.setView({ status: "ok", picture: { aircraft: [aircraft], fetchedAt: Date.now() } });
  refresh();
  traffic.select(aircraft.id);
  const listeners = new Map<string, (event: object) => void>();
  const map = {
    getContainer: () => ({ clientWidth: 960, clientHeight: 740 }),
    on: (name: string, listener: (event: object) => void) => listeners.set(name, listener),
    off: (name: string) => listeners.delete(name),
    project: vi.fn(() => ({ x: 100, y: 200 })),
    easeTo: vi.fn((_options: object, event: object) => listeners.get("movestart")?.(event)),
    isEasing: () => true,
    stop: vi.fn(),
  };
  const stop = vi.fn();
  const cleanup = followAircraft(map as unknown as MapLibreMap, { offsetTop: 400 } as HTMLElement,
    traffic, aircraft.id, stop);
  return { cleanup, map, traffic, listeners, refresh, stop };
}

it("frames the target in the visible area around desktop, landscape and phone panels", () => {
  expect(followOffset(960, 740, 400)).toEqual([142, 0]);
  expect(followOffset(667, 228, 68)).toEqual([142, -46]);
  expect(followOffset(320, 548, 306)).toEqual([0, -57]);
});

it("follows movement while preserving zoom and skips jitter and unnecessary camera updates", () => {
  const { cleanup, traffic, map, stop, listeners } = start();
  expect(map.easeTo.mock.calls[0][0]).toEqual({ center: [-122, 37], offset: [142, 0], duration: 450 });
  vi.advanceTimersByTime(800);
  traffic.tick();
  expect(map.easeTo).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(200);
  traffic.tick();
  expect(map.easeTo.mock.calls[1][0]).toMatchObject({ center: traffic.getSelection()?.position });
  map.project.mockReturnValue({ x: 624, y: 371 });
  vi.advanceTimersByTime(2000);
  traffic.tick();
  expect(map.easeTo).toHaveBeenCalledTimes(2);
  expect(stop).not.toHaveBeenCalled();
  cleanup();
  expect(map.stop).toHaveBeenCalledOnce();
  expect(listeners.size).toBe(0);
  traffic.tick();
  expect(map.easeTo).toHaveBeenCalledTimes(2);
});

it("keeps following after a container resize on an idle map", () => {
  vi.stubGlobal("ResizeObserverEntry", class {});
  const { cleanup, traffic, map, stop, listeners } = start();
  listeners.get("movestart")!({ 0: new ResizeObserverEntry() });
  vi.advanceTimersByTime(1000);
  traffic.tick();
  expect(stop).not.toHaveBeenCalled();
  expect(map.easeTo).toHaveBeenCalledTimes(2);
  cleanup();
});

it("hands the camera back on an external move and never stops the new animation", () => {
  const { cleanup, traffic, map, stop, listeners } = start();
  listeners.get("movestart")!({});
  vi.advanceTimersByTime(2000);
  traffic.tick();
  cleanup();
  expect(stop).toHaveBeenCalledOnce();
  expect(map.stop).not.toHaveBeenCalled();
  expect(map.easeTo).toHaveBeenCalledOnce();
});

it.each(["stale", "deselected"])("ends on a %s contact without resuming automatically", (reason) => {
  const { cleanup, traffic, map, stop, refresh } = start();
  if (reason === "deselected") traffic.select(null);
  vi.advanceTimersByTime(30_000);
  traffic.tick();
  refresh();
  traffic.select("abc123");
  expect(stop).toHaveBeenCalledOnce();
  expect(map.easeTo).toHaveBeenCalledOnce();
  cleanup();
});
