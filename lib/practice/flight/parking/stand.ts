import { field, type Point } from "../fixtures/localLesson";
import type { SurfaceState } from "../surface";

// Compare the measured exit or stand without rounding the aircraft onto
// the diagram. Reuse the same arrival tolerance when calling Ground.
export function at(s: SurfaceState, point: Point, heading: number) {
  return Math.hypot(s.eastM - point[0], s.northM - point[1]) <= 0.1
    && Math.abs(s.headingTrueDeg - heading) <= 0.05 && s.pitchDeg === 0;
}

export function atWest(s: SurfaceState) {
  return s.speedMps === 0 && at(s, field.points.park, 90);
}
