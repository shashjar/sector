import bearing from "@turf/bearing";
import destination from "@turf/destination";

import type { LonLat } from "./airspace";
import type { RunwayData } from "./runwayIndex";

export interface RunwayAxis {
  airport: string;
  end: string;
  origin: LonLat;
  outward: number;
}

export const EXTENT_NM = [3, 5, 10, 15] as const;
export const MARKERS_NM = [0.5, 1, 2, 5] as const;
export const RING_RADII = [[1, 3, 5], [2, 5, 10], [5, 10, 20]] as const;

export interface Rings {
  airport: string;
  origin: LonLat;
  radii: typeof RING_RADII[number];
}

export interface Extension extends RunwayAxis {
  length: typeof EXTENT_NM[number];
  interval: typeof MARKERS_NM[number];
}

const numberedEnd = /^(0?[1-9]|[12]\d|3[0-6])([LCR]?)$/;

/** Use the supplied end coordinates, never the heading implied by the number.
 * Omit approximate, unnumbered and ambiguous ends from this study overlay. */
export function runwayAxes(collection: RunwayData["collection"], airport: string): RunwayAxis[] {
  const options: RunwayAxis[] = [];
  for (const { properties, geometry } of collection.features) {
    if (properties.airport !== airport || !properties.surveyed || geometry.coordinates.length !== 2) continue;
    const pair = properties.designator.split("/");
    if (pair.length !== 2) continue;
    const [low, high] = pair.map((id) => numberedEnd.exec(id));
    if (!low || !high || Math.abs(Number(low[1]) - Number(high[1])) !== 18 ||
        !["", "LR", "RL", "CC"].includes(low[2] + high[2])) continue;
    const [a, b] = geometry.coordinates;
    if (a[0] === b[0] && a[1] === b[1]) continue;
    for (const [i, end] of pair.entries()) {
      const origin = geometry.coordinates[i] as LonLat;
      const heading = bearing(origin, geometry.coordinates[1 - i]);
      if (Number.isFinite(heading)) options.push({ airport, end, origin, outward: (heading + 180) % 360 });
    }
  }
  const ids = new Set<string>();
  const duplicates = new Set<string>();
  for (const { end } of options) {
    if (ids.has(end)) duplicates.add(end);
    ids.add(end);
  }
  return options.filter(({ end }) => !duplicates.has(end));
}

/** Keep adjacent points on the same world copy near the date line. */
function point(origin: LonLat, direction: number, miles: number): LonLat {
  const [lon, lat] = destination(origin, miles, direction, { units: "nauticalmiles" }).geometry.coordinates;
  return [lon + 360 * Math.round((origin[0] - lon) / 360), lat];
}

export type GuideFeatures = GeoJSON.FeatureCollection<GeoJSON.LineString | GeoJSON.Point>;

export function ringGeometry({ origin, radii }: Rings): GuideFeatures {
  const features: GuideFeatures["features"] = [];
  for (const nm of radii) {
    const coordinates: LonLat[] = [];
    for (let degrees = 0; degrees < 360; degrees += 2) {
      coordinates.push(point(origin, degrees, nm));
    }
    coordinates.push(coordinates[0]);
    features.push({
      type: "Feature", properties: { ring: true }, geometry: { type: "LineString", coordinates },
    });
    // Label opposing arcs so at least one side can remain in view when zoomed.
    for (const degrees of [46, 226]) {
      features.push({
        type: "Feature", properties: { ring: true, label: `${nm} NM` },
        geometry: { type: "Point", coordinates: coordinates[degrees / 2] },
      });
    }
  }
  return { type: "FeatureCollection", features };
}

export function guideBounds(features: GuideFeatures): [LonLat, LonLat] | null {
  let west = Infinity, east = -Infinity, north = -Infinity, south = Infinity;
  for (const { geometry } of features.features) {
    if (geometry.type !== "LineString") continue;
    for (const [longitude, lat] of geometry.coordinates) {
      const lon = Number.isFinite(west) ? longitude + 360 * Math.round((west - longitude) / 360) : longitude;
      west = Math.min(west, lon);
      east = Math.max(east, lon);
      north = Math.max(north, lat);
      south = Math.min(south, lat);
    }
  }
  return Number.isFinite(west) ? [[west, south], [east, north]] : null;
}

export function extensionGeometry(guide: Extension): GuideFeatures {
  const { origin, outward, length, interval } = guide;
  const line: LonLat[] = [origin];
  const features: GuideFeatures["features"] = [{
    type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: line },
  }];
  // Half-mile steps follow the great circle, even for sparse distance marks.
  for (let nm = 0.5; nm <= length; nm += 0.5) {
    const coordinates = point(origin, outward, nm);
    line.push(coordinates);
    if (nm % interval === 0 || nm === length) {
      features.push({
        type: "Feature",
        properties: {
          label: nm === length ? `${guide.end} · ${nm} NM` : `${nm} NM`,
          // Point text away from the field when rings zoom the map out.
          anchor: outward < 180 ? "left" : "right", priority: -nm,
        },
        geometry: { type: "Point", coordinates },
      });
    }
  }
  return { type: "FeatureCollection", features };
}
