import { field, type Point } from "../fixtures/localLesson";
import type { PanelReading } from "../interior/panel";
import { localLeg, type Stack } from "./stack";

// Fictional linear course, not a VOR, localizer or approach model. NAV
// requires independent scenario evidence. A matching dial alone never works.
export type NavSignal = Readonly<{ course: "dam-quarry"; channelKHz: number; usable: boolean }>;
const { dam, quarry } = field.landmarks;
const east = quarry[0] - dam[0], north = quarry[1] - dam[1];
const length = Math.hypot(east, north);
const metersPerNm = 1852;

export function segment([x, y]: Point) {
  const along = (x - dam[0]) * east + (y - dam[1]) * north;
  if (!Number.isFinite(along)) return null;
  if (along < 0) return "before";
  return along < east ** 2 + north ** 2 ? "within" : "past";
}

type Guidance = Pick<PanelReading, "deviation" | "gpsDistanceNm" | "gpsBearingMagDeg">;
const flagged: Guidance = { deviation: null, gpsDistanceNm: null, gpsBearingMagDeg: null };

// One committed position drives both the needle and the navigator. The
// needle is referenced to the line, the bearing to its actual destination.
export function guidance(s: Stack, point: Point, signal: NavSignal | null, gpsPassed: boolean): Guidance {
  if (!s.com.powered) return flagged;
  if (s.source === "GPS") {
    if (gpsPassed || !localLeg(s.gps, s.leg)) return flagged;
  } else if (s.source !== "NAV" || signal?.course !== "dam-quarry" || signal.usable !== true
    || signal.channelKHz !== 111500 || s.nav.active !== signal.channelKHz) return flagged;

  if (segment(point) !== "within") return flagged;
  const [x, y] = point;
  // Right normal to course = (north, -east) / length. A plane right of
  // course sees the needle to its left, so negate signed cross-track.
  const error = ((y - dam[1]) * east - (x - dam[0]) * north) / length;
  const deviation = Math.max(-1, Math.min(1, error / metersPerNm));
  if (s.source === "NAV") return { ...flagged, deviation };

  const dx = quarry[0] - x, dy = quarry[1] - y;
  const bearingTrueDeg = Math.atan2(dx, dy) * 180 / Math.PI;
  return {
    deviation, gpsDistanceNm: Math.hypot(dx, dy) / metersPerNm,
    gpsBearingMagDeg: (bearingTrueDeg - field.variationEastDeg + 360) % 360,
  };
}
