import { describe, expect, it } from "vitest";
import { normalizeAircraft } from "./adsb";
import type { AirportCollection } from "./airportIndex";
import { matchesTrafficFilters, parseTrafficFilters, type FilterFields } from "./trafficFilters";

const empty: FilterFields = { status: "all", minFt: "", maxFt: "", types: "", airport: "", radiusNm: "" };
const airports: AirportCollection = {
  type: "FeatureCollection",
  features: [{
    type: "Feature", geometry: { type: "Point", coordinates: [-122.25, 37.51] },
    properties: {
      ident: "KSQL", icao: "KSQL", name: "San Carlos", municipality: null, size: "medium", elevationFt: 5,
      hasTower: true, longestRunwayFt: 2621, drawnRunways: 1,
    },
  }],
};
const plane = normalizeAircraft({ hex: "abc123", t: "C172", lon: -122.25, lat: 37.51, alt_baro: 1200 })!;

function compile(fields: Partial<FilterFields>) {
  const result = parseTrafficFilters({ ...empty, ...fields }, airports);
  if ("error" in result || !result.filters) throw new Error("Expected filters");
  return result.filters;
}

describe("traffic filters", () => {
  it("normalizes multiple type codes and matches complete codes only", () => {
    const filter = compile({ types: " c172, B738 c172 " });
    expect(filter.types).toEqual(["C172", "B738"]);
    expect(matchesTrafficFilters(plane, filter)).toBe(true);
    expect(matchesTrafficFilters({ ...plane, type: "b738" }, filter)).toBe(true);
    expect(matchesTrafficFilters({ ...plane, type: "C172X" }, filter)).toBe(false);
    expect(matchesTrafficFilters({ ...plane, type: null }, filter)).toBe(false);
  });

  it("uses inclusive altitude bounds and does not classify an unknown report as airborne", () => {
    const range = compile({ minFt: "-100", maxFt: "1200" });
    const airborne = compile({ status: "airborne" });
    const ground = compile({ status: "ground" });
    for (const altitudeFt of [-100, 0, 1200]) expect(matchesTrafficFilters({ ...plane, altitudeFt }, range)).toBe(true);
    for (const altitudeFt of [-101, 1201, null]) expect(matchesTrafficFilters({ ...plane, altitudeFt }, range)).toBe(false);
    for (const filter of [ground, airborne]) expect(matchesTrafficFilters({ ...plane, altitudeFt: null }, filter)).toBe(false);
    expect(matchesTrafficFilters({ ...plane, altitudeFt: null, onGround: true }, ground)).toBe(true);
    expect(matchesTrafficFilters(plane, airborne)).toBe(true);
    expect(matchesTrafficFilters(plane, ground)).toBe(false);
  });

  it("applies nautical-mile distance and other criteria together", () => {
    const filter = compile({ airport: "sql", radiusNm: "2.5", types: "C172", status: "airborne", minFt: "1000" });
    expect(filter.near).toEqual({ ident: "KSQL", radiusNm: 2.5, position: [-122.25, 37.51] });
    expect(matchesTrafficFilters({ ...plane, lat: 37.55 }, filter)).toBe(true);
    expect(matchesTrafficFilters({ ...plane, lat: 37.56 }, filter)).toBe(false);
    expect(matchesTrafficFilters({ ...plane, type: "B738" }, filter)).toBe(false);
    expect(matchesTrafficFilters({ ...plane, altitudeFt: 999 }, filter)).toBe(false);
  });

  it("treats an empty form as clear and rejects incomplete or inconsistent criteria", () => {
    expect(parseTrafficFilters(empty, airports)).toEqual({ filters: null });
    for (const fields of [
      { minFt: "1200", maxFt: "1100" }, { maxFt: "2.5" }, { minFt: "NaN" },
      { status: "ground", minFt: "0" }, { types: "C172*" }, { status: "unknown" },
      { airport: "KSQL" }, { radiusNm: "10" }, { airport: "KSQL", radiusNm: "-1" },
      { airport: "KSQL", radiusNm: "Infinity" }, { airport: "ZZZZ", radiusNm: "5" },
    ]) expect(parseTrafficFilters({ ...empty, ...fields }, airports)).toHaveProperty("error");
  });
});
