import { BASEMAPS, DEFAULT_BASEMAP, type BasemapId } from "./basemaps";
import { DEFAULT_CENTER, DEFAULT_ZOOM } from "./constants";

export interface MapView {
  longitude: number;
  latitude: number;
  zoom: number;
  bearing: number;
  pitch: number;
  basemap: BasemapId;
}

export const DEFAULT_MAP_VIEW: MapView = {
  longitude: DEFAULT_CENTER.lon,
  latitude: DEFAULT_CENTER.lat,
  zoom: DEFAULT_ZOOM,
  bearing: 0,
  pitch: 0,
  basemap: DEFAULT_BASEMAP,
};

const KEY = "sector.mapView.v1";
const inRange = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && value >= min && value <= max;

// Restrict restored cameras to MapLibre's Mercator and default camera limits.
// Rebuild the object explicitly so no other keys become map options.
export function parseMapView(value: unknown): MapView | null {
  if (!value || typeof value !== "object") return null;
  const { longitude, latitude, zoom, bearing, pitch, basemap } = value as Partial<MapView>;
  if (!inRange(longitude, -180, 180) || !inRange(latitude, -85.051129, 85.051129)
    || !inRange(zoom, -2, 22) || !inRange(bearing, -180, 180) || !inRange(pitch, 0, 60)
    || typeof basemap !== "string" || !Object.hasOwn(BASEMAPS, basemap)) return null;
  return { longitude, latitude, zoom, bearing, pitch, basemap };
}

export function readMapView(): MapView {
  try {
    const saved = window.localStorage.getItem(KEY);
    return (saved && parseMapView(JSON.parse(saved))) || DEFAULT_MAP_VIEW;
  } catch {
    return DEFAULT_MAP_VIEW;
  }
}

export function rememberMapView(view: MapView) {
  // The wrapped world can be panned past the antimeridian repeatedly.
  const longitude = Math.abs(view.longitude) > 180
    ? ((view.longitude + 180) % 360 + 360) % 360 - 180
    : view.longitude;
  const valid = parseMapView({ ...view, longitude });
  if (!valid) return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(valid));
  } catch {
    // Disabled or full storage must not interfere with the live map.
  }
}
