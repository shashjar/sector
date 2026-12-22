import distance from "@turf/distance";
import { isDeepStrictEqual } from "node:util";

import { FEET_PER_NAUTICAL_MILE } from "../lib/airspace.ts";
import approvals from "./approved-projections.json" with { type: "json" };

export interface Projection {
  airport: string;
  designator: string;
  lengthFt: number | null;
  widthFt: number | null;
  surface: string | null;
  coordinates: number[][];
  headings: (number | null)[];
}

// An airport and runway number can outlive a particular runway alignment.
// Require the exact reviewed geometry and source data on every offline build.
export function approvedProjection(candidate: Projection): boolean {
  return approvals.runways.some((approved) => isDeepStrictEqual(approved, candidate));
}

export function validPosition(position: number[]): boolean {
  const [lon, lat] = position;
  return position.length === 2 && Number.isFinite(lon) && Number.isFinite(lat)
    && Math.abs(lon) <= 180 && Math.abs(lat) <= 90 && (lon !== 0 || lat !== 0);
}

/**
 * Conservative checks on the rounded geometry that actually ships. These
 * thresholds are display safeguards for our US dataset, not aviation rules.
 * Allow for rounding and roughly located thresholds at small fields.
 */
export function runwayIssue(
  airport: number[],
  ends: number[][],
  lengthFt: number | null,
): string | null {
  if (ends.length !== 2 || !ends.every(validPosition)) return "invalid coordinates";
  const nm = (a: number[], b: number[]) => distance(a, b, { units: "nauticalmiles" });
  if (ends.some((end) => nm(end, airport) > 5)) return "endpoint over 5 NM from airport";
  const measured = nm(ends[0], ends[1]) * FEET_PER_NAUTICAL_MILE;
  if (!measured) return "identical endpoints";
  if (lengthFt !== null && Math.abs(measured - lengthFt) > lengthFt * 0.2) {
    return `geometry measures ${Math.round(measured)} ft, reported length ${lengthFt} ft`;
  }
  return null;
}
