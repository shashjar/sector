import distance from "@turf/distance";

import type { Aircraft } from "./adsb";
import type { AirportCollection } from "./airportIndex";
import type { LonLat } from "./airspace";

export interface TrafficFilters {
  status: "all" | "airborne" | "ground";
  minFt: number | null;
  maxFt: number | null;
  types: string[];
  near: { ident: string; position: LonLat; radiusNm: number } | null;
}

export interface FilterFields {
  status: string;
  minFt: string;
  maxFt: string;
  types: string;
  airport: string;
  radiusNm: string;
}

export function parseTrafficFilters(fields: FilterFields, airports: AirportCollection):
  { filters: TrafficFilters | null } | { error: string } {
  const { status } = fields;
  if (status !== "all" && status !== "airborne" && status !== "ground") {
    return { error: "Choose an aircraft status." };
  }
  const minFt = fields.minFt.trim() ? Number(fields.minFt) : null;
  const maxFt = fields.maxFt.trim() ? Number(fields.maxFt) : null;
  if ([minFt, maxFt].some(n => n !== null && !Number.isSafeInteger(n))) {
    return { error: "Enter whole feet for altitude." };
  }
  if (minFt !== null && maxFt !== null && minFt > maxFt) {
    return { error: "Minimum altitude must be at or below maximum altitude." };
  }
  if (status === "ground" && (minFt !== null || maxFt !== null)) {
    return { error: "Ground reports have no altitude. Clear the altitude limits to show ground traffic." };
  }
  const types = [...new Set(fields.types.toUpperCase().split(/[\s,]+/).filter(Boolean))];
  if (types.some(code => !/^[A-Z0-9]+$/.test(code))) {
    return { error: "Use aircraft type codes separated by commas, such as C172, B738." };
  }

  let near: TrafficFilters["near"] = null;
  const code = fields.airport.trim().toUpperCase();
  if (code || fields.radiusNm.trim()) {
    if (!code) return { error: "Enter an airport identifier for the distance filter." };
    const radiusNm = Number(fields.radiusNm);
    if (!Number.isFinite(radiusNm) || radiusNm <= 0) return { error: "Enter a distance greater than zero." };
    const airport = airports.features.find(({ properties: p }) => p.ident === code || p.icao === code)
      ?? airports.features.find(({ properties: p }) => code.length === 3 && p.icao === "K" + code);
    if (!airport) return { error: "Airport not found. Use a map identifier such as KSQL." };
    near = { ident: airport.properties.ident, position: airport.geometry.coordinates as LonLat, radiusNm };
  }
  if (status === "all" && minFt === null && maxFt === null && !types.length && !near) {
    return { filters: null };
  }
  return { filters: { status, minFt, maxFt, types, near } };
}

/** Filter received reports once per picture. An interpolated marker crossing
 * the edge of a radius is not evidence of a new position. */
export function matchesTrafficFilters(aircraft: Aircraft, filters: TrafficFilters) {
  const { status, minFt, maxFt, types, near } = filters;
  const { onGround, altitudeFt, type, lon, lat } = aircraft;
  if (status === "ground" && !onGround) return false;
  if (status === "airborne" && (onGround || altitudeFt === null)) return false;
  if (minFt !== null && (altitudeFt === null || altitudeFt < minFt)) return false;
  if (maxFt !== null && (altitudeFt === null || altitudeFt > maxFt)) return false;
  if (types.length && (!type || !types.includes(type.trim().toUpperCase()))) return false;
  return !near || distance(near.position, [lon, lat], { units: "nauticalmiles" }) <= near.radiusNm;
}
