import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { primary, upcoming } from "./nasr";

type Sector = {
  class: "B" | "C" | "D" | "E";
  ident: string;
  ceiling: string;
  floor: string;
  label: string;
};

function read<G extends GeoJSON.Geometry, P>(base: string, name: keyof typeof primary.chart.counts) {
  const file = readFileSync(`public${base}/chart/${name}.geojson`, "utf8");
  const layer: GeoJSON.FeatureCollection<G, P> = JSON.parse(file);
  return layer.features;
}

function validPosition([lon, lat]: GeoJSON.Position) {
  return Math.abs(lon) <= 180 && Math.abs(lat) <= 90 && (lon !== 0 || lat !== 0);
}

describe.each([primary, upcoming])("FAA Aeronautical overlay · $base", ({ base, chart: manifest }) => {
  const airspace = read<GeoJSON.Polygon, Sector>(base, "airspace");
  const labels = read<GeoJSON.Point, Sector & { minZoom: number }>(base, "labels");
  const navaids = read<GeoJSON.Point, { ident: string; type: string; frequency: string }>(base, "navaids");
  const fixes = read<GeoJSON.Point, { ident: string; vfr: boolean }>(base, "fixes");

  it("ships all four collections from a dated 28-day subscription", () => {
    expect(manifest.url).toContain(manifest.effectiveDate);
    expect(Date.parse(manifest.nextEffectiveDate) - Date.parse(manifest.effectiveDate))
      .toBe(28 * 86_400_000);
    for (const [name, features] of Object.entries({ airspace, labels, navaids, fixes })) {
      expect(features.length).toBeGreaterThan(0);
      expect(features).toHaveLength(manifest.counts[name as keyof typeof manifest.counts]);
    }
  });

  it("keeps closed, geographically valid sector rings and distinct label anchors", () => {
    expect(new Set(airspace.map((sector) => sector.properties.class)))
      .toEqual(new Set(["B", "C", "D", "E"]));
    expect(airspace.every(({ geometry }) =>
      geometry.type === "Polygon" && geometry.coordinates.length > 0 &&
      geometry.coordinates.every((ring) =>
        ring.length >= 4 && ring.every(validPosition) &&
        ring[0].join() === ring[ring.length - 1].join(),
      ),
    )).toBe(true);
    expect(new Set(labels.map(({ geometry }) => geometry.coordinates.join())).size)
      .toBe(labels.length);
    expect(labels.every(({ geometry, properties }) =>
      validPosition(geometry.coordinates) && Number.isInteger(properties.minZoom) &&
      !properties.label.includes("-9998"),
    )).toBe(true);
  });

  it("preserves inclusive and exclusive limits and never invents an E surface ceiling", () => {
    const sectors = labels.map(({ properties }) => properties);
    expect(sectors.filter((s) => s.class === "D" && s.ident === "SQL"))
      .toEqual(expect.arrayContaining([
        expect.objectContaining({ ceiling: "2000", floor: "SFC", label: "20\nSFC" }),
        expect.objectContaining({ ceiling: "<1500", floor: "SFC", label: "-15\nSFC" }),
      ]));
    expect(sectors.some((s) => s.ident === "SFO" && s.label === "100\n15")).toBe(true);
    expect(sectors.some((s) => s.floor === ">1500" && s.label.endsWith("\n+15"))).toBe(true);
    expect(sectors.filter((s) => s.ceiling === "Above").every((s) =>
      s.class === "E" && s.label === "E\nSFC",
    )).toBe(true);
  });

  it("distinguishes navaid units and includes local IFR and VFR fixes", () => {
    expect(navaids.every(({ geometry, properties: { type, frequency } }) =>
      validPosition(geometry.coordinates) &&
      (type.startsWith("NDB") ? /^\d+(\.\d+)? kHz$/ : /^\d+(\.\d+)? MHz$/).test(frequency),
    )).toBe(true);
    expect(navaids.find((n) => n.properties.ident === "OSI")?.properties)
      .toMatchObject({ type: "VOR/DME", frequency: "113.9 MHz" });
    expect(fixes.every(({ geometry, properties }) =>
      validPosition(geometry.coordinates) && /^[A-Z0-9]+$/.test(properties.ident),
    )).toBe(true);
    expect(fixes.some(({ properties: p }) => p.ident === "MENLO" && !p.vfr)).toBe(true);
    expect(fixes.some(({ properties: p }) => p.ident === "VPAAQ" && p.vfr)).toBe(true);
  });
});
