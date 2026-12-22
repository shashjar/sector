import bearing from "@turf/bearing";
import destination from "@turf/destination";
import distance from "@turf/distance";

import type { LonLat } from "./airspace";

export type MeasurePoints = [] | [LonLat] | [LonLat, LonLat];
export interface Measurement {
  miles: number;
  /** Initial course from A toward B, clockwise from true north. */
  degreesTrue: number | null;
}

const units = { units: "nauticalmiles" } as const;

/** Spherical great-circle distance and initial bearing. Coincident and
 * antipodal points have no unique initial direction. */
export function measure(a: LonLat, b: LonLat): Measurement {
  const miles = distance(a, b, units);
  const separation = Math.abs((b[0] - a[0] + 540) % 360 - 180);
  const antipodes = Math.abs(separation - 180) < 1e-7 && Math.abs(a[1] + b[1]) < 1e-7;
  const degreesTrue = miles < 1e-6 || antipodes ? null : (bearing(a, b) + 360) % 360;
  return { miles, degreesTrue };
}

export function bearingLabel(value: number) {
  return String(Math.round(value) % 360).padStart(3, "0") + "°T";
}

export function distanceLabel(miles: number) {
  if (miles > 0 && miles < 0.01) return "<0.01 NM";
  return miles.toFixed(miles >= 100 ? 1 : 2) + " NM";
}

export function measurementGeometry(points: MeasurePoints): GeoJSON.FeatureCollection<GeoJSON.Point | GeoJSON.LineString> {
  const features: GeoJSON.FeatureCollection<GeoJSON.Point | GeoJSON.LineString>["features"] = [];
  for (const [index, coordinates] of points.entries()) {
    features.push({
      type: "Feature", properties: { label: index === 0 ? "A" : "B" },
      geometry: { type: "Point", coordinates },
    });
  }
  if (points.length === 2) {
    const [a, b] = points;
    const { miles, degreesTrue } = measure(a, b);
    if (degreesTrue !== null) {
      const steps = Math.min(512, Math.ceil(miles / 10));
      const coordinates: LonLat[] = [a];
      for (let i = 1; i <= steps; i++) {
        const [lon, lat] = i === steps ? b : destination(a, miles * i / steps, degreesTrue, units).geometry.coordinates;
        // Draw the short path across the date line, not across the world.
        const previous = coordinates[i - 1][0];
        coordinates.push([lon + 360 * Math.round((previous - lon) / 360), lat]);
      }
      features.push({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates } });
    }
  }
  return { type: "FeatureCollection", features };
}
