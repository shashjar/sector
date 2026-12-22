import destination from "@turf/destination";

import type { Aircraft } from "./adsb";
import type { LonLat } from "./airspace";

/**
 * Advance a position along a track.
 *
 * The extrapolation is a straight line, deliberately. It is wrong for an
 * aircraft in a turn, and wrong in exactly the way the next poll corrects.
 */
export function deadReckon(
  position: LonLat,
  trackDeg: number | null,
  groundSpeedKt: number | null,
  seconds: number,
): LonLat {
  if (
    trackDeg === null ||
    groundSpeedKt === null ||
    groundSpeedKt <= 0 ||
    seconds <= 0
  ) {
    return position;
  }
  const point = destination(position, (groundSpeedKt * seconds) / 3600, trackDeg, {
    units: "nauticalmiles",
  });
  const [lon, lat] = point.geometry.coordinates;
  return [lon, lat];
}

/**
 * How long a target may go unheard before the scope stops drawing it.
 */
export const TARGET_STALE_AFTER_SEC = 30;

/** Both the scope and callsign matching age positions from the original poll. */
export function livePositionAge(target: Aircraft, fetchedAt: number, now: number) {
  const age = target.positionAgeSec + Math.max(0, now - fetchedAt) / 1000;
  return age < TARGET_STALE_AFTER_SEC ? age : null;
}

/**
 * Point at which a target starts fading rather than being drawn at full
 * strength, so a feed going quiet is visible before the target disappears.
 */
export const TARGET_FADE_AFTER_SEC = 12;
