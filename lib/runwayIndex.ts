import bearing from "@turf/bearing";

import type { RunwayProperties } from "./airspace";
import type { RunwayEnd } from "./metar";

/**
 * Runway headings, indexed by airport.
 */

let cache: Promise<RunwayData> | null = null;

type Collection = GeoJSON.FeatureCollection<GeoJSON.LineString, RunwayProperties>;
export interface RunwayData {
  collection: Collection;
  endpoints: GeoJSON.FeatureCollection<GeoJSON.Point, { airport: string; ident: string }>;
  headings: Map<string, RunwayEnd[]>;
  byAirport: Map<string, RunwayProperties[]>;
}

/**
 * Headings are derived from the drawn geometry rather than read from a field.
 */
function endsFrom(feature: Collection["features"][number]): RunwayEnd[] {
  if (feature.geometry?.type !== "LineString" || !Array.isArray(feature.geometry.coordinates) ||
      feature.geometry.coordinates.length !== 2) return [];
  const [low, high] = feature.geometry.coordinates;
  if (!low || !high || ![low[0], low[1], high[0], high[1]].every(Number.isFinite)) return [];
  if (low[0] === high[0] && low[1] === high[1]) return [];

  const identifiers = String(feature.properties.designator ?? "").split("/");
  const [lowIdent, highIdent] = identifiers;
  if (identifiers.length !== 2 || !lowIdent || !highIdent) return [];

  return [
    { ident: lowIdent, headingTrue: (bearing(low, high) + 360) % 360 },
    { ident: highIdent, headingTrue: (bearing(high, low) + 360) % 360 },
  ];
}

/** Loads once per session; every caller after the first awaits the same promise. */
export function loadRunways(): Promise<RunwayData> {
  cache ??= fetch("/data/runways.geojson")
    .then((response) => {
      if (!response.ok) throw new Error(`runways: HTTP ${response.status}`);
      return response.json() as Promise<Collection>;
    })
    .then((collection) => {
      const endpoints: RunwayData["endpoints"] = { type: "FeatureCollection", features: [] };
      const headings = new Map<string, RunwayEnd[]>();
      const byAirport = new Map<string, RunwayProperties[]>();
      for (const feature of collection.features) {
        const airport = feature.properties.airport;
        if (!airport) continue;
        const ends = endsFrom(feature);
        if (ends.length === 0) continue;
        // The first published identifier belongs to the first threshold,
        // regardless of the order of the coordinates on screen.
        ends.forEach(({ ident }, i) => endpoints.features.push({
          type: "Feature",
          geometry: { type: "Point", coordinates: feature.geometry.coordinates[i] },
          properties: { airport, ident },
        }));
        headings.set(airport, [...(headings.get(airport) ?? []), ...ends]);
        byAirport.set(airport, [...(byAirport.get(airport) ?? []), feature.properties]);
      }
      return { collection, endpoints, headings, byAirport };
    })
    .catch((error) => {
      cache = null;
      throw error;
    });

  return cache;
}

export async function loadRunwayIndex(): Promise<Map<string, RunwayEnd[]>> {
  return loadRunways().then((data) => data.headings, () => new Map());
}
