import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import airportMeta from "../public/data/airspace.meta.json";
import frequencyMeta from "../public/data/frequencies.meta.json";
import approvals from "../scripts/approved-projections.json";
import { approvedProjection, runwayIssue, validPosition, type Projection } from "../scripts/check-airspace.mts";
import type { AirportProperties, Frequency, RunwayProperties } from "./airspace";
import { isPublishedFrequency } from "./feeds";

const airports: GeoJSON.FeatureCollection<GeoJSON.Point, AirportProperties> =
  JSON.parse(readFileSync("public/data/airports.geojson", "utf8"));
const runways: GeoJSON.FeatureCollection<GeoJSON.LineString, RunwayProperties> =
  JSON.parse(readFileSync("public/data/runways.geojson", "utf8"));
const frequencies: Record<string, Frequency[]> =
  JSON.parse(readFileSync("public/data/frequencies.json", "utf8"));
const positions = new Map(airports.features.map((a) => [a.properties.ident, a.geometry.coordinates]));

describe("generated US airport index", () => {
  it("requires distinct identifiers, valid positions and consistent metadata", () => {
    expect(Number.isFinite(Date.parse(airportMeta.updatedAt))).toBe(true);
    expect(airportMeta.counts.airports).toBeGreaterThan(0);
    expect(airports.features).toHaveLength(airportMeta.counts.airports);
    expect(positions.size).toBe(airports.features.length);
    const codes = airports.features.flatMap(({ properties: p }) => p.icao ? [p.icao] : []);
    expect(new Set(codes).size).toBe(codes.length);
    expect(airports.features.filter(({ geometry, properties: p }) =>
      geometry.type !== "Point" || !validPosition(geometry.coordinates) ||
      !p.ident.trim() || !p.name.trim() || (p.icao !== null && !/^[A-Z]{4}$/.test(p.icao)) ||
      (p.elevationFt !== null && !(p.elevationFt > -1500 && p.elevationFt < 20000)),
    )).toEqual([]);
  });

  it("catches the old wrong-hemisphere, zero-length and swapped-runway records", () => {
    expect(runwayIssue([-81.5817, 28.7072], [[81.58407, 28.7105], [81.57875, 28.70289]], 3284))
      .toMatch(/5 NM/);
    expect(runwayIssue([-84.378, 33.18353], [[-84.378, 33.1835], [-84.378, 33.1835]], 2400))
      .toMatch(/identical/);
    expect(runwayIssue([-104.497, 38.2891], [[-104.51, 38.2871], [-104.474, 38.288]], 4690))
      .toMatch(/reported length/);
    expect(runwayIssue([-122, 37], [[-122, 37], [-122.01, 37]], null)).toBeNull();
    expect(runwayIssue([-122, 37], [[-122, 37], [190, 37]], null)).toMatch(/invalid/);
  });

  it("links complete, plausible runway lines to the corresponding airport counts", () => {
    const keys = new Set<string>();
    const counts = new Map<string, number>();
    const issues: string[] = [];
    for (const { properties: p, geometry } of runways.features) {
      const key = `${p.airport} ${p.designator}`;
      const position = positions.get(p.airport);
      if (keys.has(key)) issues.push(`${key} duplicate runway`);
      keys.add(key);
      if (!position) issues.push(`${key} missing airport`);
      if (!p.designator.trim() || geometry.type !== "LineString" ||
          (p.lengthFt !== null && !(p.lengthFt > 0 && p.lengthFt < 30000)) ||
          (p.widthFt !== null && p.widthFt <= 0)) issues.push(`${key} invalid metadata`);
      const issue = position && runwayIssue(position, geometry.coordinates, p.lengthFt);
      if (issue) issues.push(`${key} ${issue}`);
      counts.set(p.airport, (counts.get(p.airport) ?? 0) + 1);
    }
    expect(issues).toEqual([]);
    expect(runways.features).toHaveLength(airportMeta.counts.runways);
    expect(airports.features.filter(({ properties: p }) =>
      p.drawnRunways !== (counts.get(p.ident) ?? 0),
    )).toEqual([]);
    expect(airports.features.length - counts.size).toBe(airportMeta.counts.withoutGeometry);
    expect(counts.get("KX04")).toBeGreaterThan(0);
  });

  it("withholds unsupported projections and invalidates approvals when the alignment changes", () => {
    const projected = runways.features.filter(({ properties }) => !properties.surveyed);
    const approved: Projection[] = approvals.runways;
    const previousErrors = new Set(["1CA1", "3XS8", "US-0986", "7TN5", "FA38", "KCZK"]);
    for (const { properties, geometry } of projected) {
      expect(previousErrors.has(properties.airport)).toBe(false);
      const reviewed = approved.find((r) =>
        r.airport === properties.airport && r.designator === properties.designator);
      expect(reviewed).toBeDefined();
      expect(geometry.coordinates).toEqual(reviewed?.coordinates);
    }
    for (const runway of approved) {
      expect(approvedProjection(structuredClone(runway))).toBe(true);
      expect(approvedProjection({ ...runway, airport: "KCZK" })).toBe(false);
      expect(approvedProjection({ ...runway, coordinates: [...runway.coordinates].reverse() })).toBe(false);
      expect(approvedProjection({ ...runway, headings: [null, null] })).toBe(false);
      expect(approvedProjection({ ...runway, widthFt: null })).toBe(false);
    }
  });

  it("rejects orphaned, duplicate and invalid published frequencies", () => {
    const issues: string[] = [];
    const entries = Object.entries(frequencies);
    expect(entries).toHaveLength(frequencyMeta.counts.airports);
    expect(entries.reduce((n, [, channels]) => n + channels.length, 0)).toBe(frequencyMeta.counts.frequencies);
    for (const [airport, channels] of entries) {
      if (!positions.has(airport)) issues.push(`${airport} missing airport`);
      const keys = new Set(channels.map((c) => `${c.type}-${c.mhz}`));
      if (keys.size !== channels.length) issues.push(`${airport} duplicate channel`);
      if (!channels.length || channels.length > 64) issues.push(`${airport} unexpected channel count`);
      for (const channel of channels) {
        if (!channel.type || !channel.description.trim() || channel.description.length > 128 ||
            !isPublishedFrequency(channel)) issues.push(`${airport} invalid ${channel.type} ${channel.mhz}`);
      }
    }
    expect(issues).toEqual([]);
  });
});
