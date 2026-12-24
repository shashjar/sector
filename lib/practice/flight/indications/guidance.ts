import { field, type Point } from "../fixtures/localLesson";
import { localLeg, type Stack } from "./stack";

// Fictional linear course, not a VOR, localizer or approach model. NAV
// requires independent scenario evidence. A matching dial alone never works.
export type NavSignal = Readonly<{ course: "dam-quarry"; channelKHz: number; usable: boolean }>;
const { dam, quarry } = field.landmarks;
const east = quarry[0] - dam[0], north = quarry[1] - dam[1];
const length = Math.hypot(east, north);
const fullScaleM = 1852;

export function deviation(s: Stack, [x, y]: Point, signal: NavSignal | null) {
  if (!s.com.powered) return null;
  if (s.source === "GPS") {
    if (!localLeg(s.gps, s.leg)) return null;
  } else if (signal?.course !== "dam-quarry" || signal.usable !== true
    || signal.channelKHz !== 111500 || s.nav.active !== signal.channelKHz) return null;

  const dx = x - dam[0], dy = y - dam[1];
  const along = dx * east + dy * north;
  if (!(along >= 0 && along < east ** 2 + north ** 2)) return null;
  // Right normal to course = (north, -east) / length. A plane right of
  // course sees the needle to its left, so negate signed cross-track.
  const error = (dy * east - dx * north) / length;
  return Math.max(-1, Math.min(1, error / fullScaleM));
}
