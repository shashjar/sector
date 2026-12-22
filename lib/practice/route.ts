import type { LonLat } from "../airspace";
import { measure, measurementGeometry, type Measurement } from "../measure";

export interface Checkpoint {
  position: LonLat;
  name: string;
  reason: string;
  /** Airport reference used to place this point, if any. */
  airport?: string;
}

export const prompts = {
  altitude: {
    title: "Altitudes",
    question: "Which altitude in feet MSL would you choose for each leg? Explain the changes along your route.",
  },
  terrain: {
    title: "Terrain clearance",
    question: "Where are the highest terrain and obstacles on and beside your route? How would you verify clearance and an escape path?",
  },
  airspace: {
    title: "Airspace transitions",
    question: "Which boundaries, floors and ceilings matter? What restrictions, communications or clearances would you verify before entry?",
  },
  communications: {
    title: "Communication plan",
    question: "Who would you call, where and on which verified frequencies? What would you do if you couldn’t reach them?",
  },
  diversion: {
    title: "Diversion options",
    question: "Name a diversion trigger and an alternate. How would you check the route, weather, fuel and runway suitability?",
  },
};
export type Topic = keyof typeof prompts;
export const topics = Object.keys(prompts) as Topic[];
export type Briefing = Record<Topic, string>;
export const emptyBriefing: Briefing = { altitude: "", terrain: "", airspace: "", communications: "", diversion: "" };

export function pointTitle(point: Checkpoint, index: number) {
  return point.name.trim() || `Checkpoint ${index + 1}`;
}

export interface RouteSummary {
  miles: number;
  legs: Measurement[];
  lines: GeoJSON.FeatureCollection<GeoJSON.LineString>;
  bounds: [LonLat, LonLat] | null;
}

/** Use the same spherical paths and initial true bearings as the scope ruler.
 * Keep longitudes continuous across ±180° through every connected leg, so the
 * chart can frame a route through the Aleutians without spanning the globe. */
export function summarize(points: Checkpoint[]): RouteSummary {
  const legs: Measurement[] = [];
  const lines: RouteSummary["lines"] = { type: "FeatureCollection", features: [] };
  if (!points.length) return { miles: 0, legs, lines, bounds: null };
  const [lon, lat] = points[0].position;
  let west = lon, east = lon, south = lat, north = lat, previous = lon;
  let miles = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1].position, b = points[i].position;
    const leg = measure(a, b);
    miles += leg.miles;
    legs.push(leg);
    const path = measurementGeometry([a, b]).features.find((feature) => feature.geometry.type === "LineString");
    if (path?.geometry.type !== "LineString") continue;
    const coordinates = path.geometry.coordinates.map(([lng, lat]) => {
      const x = lng + 360 * Math.round((previous - lng) / 360);
      previous = x;
      west = Math.min(west, x);
      east = Math.max(east, x);
      south = Math.min(south, lat);
      north = Math.max(north, lat);
      return [x, lat];
    });
    lines.features.push({
      type: "Feature",
      properties: { to: i },
      geometry: { type: "LineString", coordinates },
    });
  }
  return { miles, legs, lines, bounds: [[west, south], [east, north]] };
}

/** Check after edits as well as additions. Removing a middle point can join
 * two copies of the same airport on an out-and-back route. */
export function routeIssue(points: Checkpoint[]) {
  for (let i = 0; i < points.length; i++) {
    const [lon, lat] = points[i].position;
    if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lon) > 180 || Math.abs(lat) > 85.051129) {
      return "Choose a point inside the map.";
    }
    if (!i) continue;
    const leg = measure(points[i - 1].position, points[i].position);
    // The default map center and local airport directory can round one
    // airport's coordinates differently. Keep a small tolerance (~2 m).
    if (leg.miles < 0.001) return "Consecutive checkpoints are too close. Keep a leg between visits to the same place.";
    if (leg.degreesTrue === null) return "These points are opposite each other on the globe. Choose a closer checkpoint.";
  }
  return null;
}
