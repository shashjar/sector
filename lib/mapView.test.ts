import { afterEach, expect, it, vi } from "vitest";

import { DEFAULT_MAP_VIEW, parseMapView, readMapView, rememberMapView, type MapView } from "./mapView";

const camera: MapView = {
  longitude: -73.778, latitude: 40.641, zoom: 11.75, pitch: 20, bearing: 35, basemap: "satellite",
};

afterEach(() => vi.unstubAllGlobals());

it("keeps only the camera and layer when saving preferences", () => {
  const items = new Map<string, string>();
  vi.stubGlobal("window", { localStorage: { setItem: items.set.bind(items), getItem: items.get.bind(items) } });
  expect(readMapView()).toEqual(DEFAULT_MAP_VIEW);
  const withExtra = { ...camera, longitude: 286.222, feed: "ksql_twr", airport: "KSQL" };
  rememberMapView(withExtra);
  expect(readMapView().longitude).toBeCloseTo(camera.longitude);
  expect(readMapView()).toEqual({ ...camera, longitude: expect.any(Number) });
  expect([...items.values()].join("")).not.toMatch(/KSQL|ksql_twr/);
  rememberMapView({ ...camera, longitude: -540.5 });
  expect(readMapView().longitude).toBe(179.5);
});

it("defaults gracefully when storage is blocked or the preference is malformed", () => {
  vi.stubGlobal("window", { get localStorage() { throw new Error("Denied"); } });
  expect(readMapView()).toEqual(DEFAULT_MAP_VIEW);
  expect(() => rememberMapView(camera)).not.toThrow();
  vi.stubGlobal("window", { localStorage: { getItem: () => "{" } });
  expect(readMapView()).toEqual(DEFAULT_MAP_VIEW);
});

it.each([
  { longitude: 200 }, { latitude: 90 }, { zoom: Infinity }, { zoom: -3 }, { bearing: NaN },
  { pitch: 65 }, { basemap: "__proto__" }, { basemap: "toString" }, { latitude: "0" },
])("rejects unsafe options %o", (options) => {
  expect(parseMapView({ ...camera, ...options })).toBeNull();
});
