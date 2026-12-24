import { Mesh, Raycaster, Vector2, Vector3, type Object3D } from "three";
import { trainer } from "@/lib/practice/flight/fixtures/localLesson";
import type { Observation } from "@/lib/practice/flight/trafficView";
import { cabinPoint, project, type Body, type Pose } from "@/lib/practice/flight/projection";
import { sightLimit, type Weather } from "@/lib/practice/flight/weather";
import { firstSolid } from "../outside/describe";
import type { SeatOptics } from "../outside/renderer";

// Test rays through the cabin, nose, tail and wing panels in local meters.
// A ray must strike real geometry. The closest solid surface, not a point
// behind it, determines the weather limit and obstruction distance.
const witnesses: Body[] = [
  [0, 0, 1.35], [0, 0, .69], [1.54, 0, 1.18], [-5.85, 0, 2.42],
  ...[-1, 1].map(s => [-.12, s * (trainer.halfSpanM - .24), 2.14] as const),
  ...[-1, 1].map(s => [-5.7, s * 1.63, 1.21] as const),
];
const local = witnesses.map(cabinPoint);
type Optics = Pick<SeatOptics, "camera" | "cabin" | "area"> & {
  interior: Object3D; solids: Object3D[];
};
const degrees = 180 / Math.PI;
const signed = (angle: number) => (angle % 360 + 540) % 360 - 180;
type Limit = Observation["limit"];

export function observeShape(
  own: Pose, weather: Weather, target: Mesh, { camera, cabin, area, interior, solids }: Optics,
  locate?: (pixels: readonly Vector2[]) => void,
): Observation {
  const point = (v: Vector3) => v.clone().applyMatrix4(target.matrixWorld);
  const offset = point(local[0]).sub(camera.position);
  const relativeDeg = signed(Math.atan2(offset.x, -offset.z) * degrees - own.headingTrueDeg);
  const rangeM = offset.length();
  const result = (limit: Limit, cue: string | null = null) => ({ relativeDeg, rangeM, limit, cue });
  const projected = local.map(v => project(camera, area, point(v))).filter(p => p !== null);
  if (!projected.length) return result(Math.abs(relativeDeg) > 90 ? "behind" : "outside");
  const points: Vector2[] = [];
  const ray = new Raycaster();
  let limit: Limit = "small";
  for (const p of projected) {
    const ndc = new Vector2((p.x - area.left) / area.width * 2 - 1, 1 - (p.y - area.top) / area.height * 2);
    ray.setFromCamera(ndc, camera);
    ray.near = camera.near * p.rangeM / p.depth;
    ray.far = camera.far * p.rangeM / p.depth;
    const hit = ray.intersectObject(target, false)[0];
    if (!hit) continue;
    if (sightLimit(weather, hit.distance, camera.position.y, hit.point.y) !== "possible") {
      limit = "weather";
      continue;
    }
    if (firstSolid(cabin, interior, ndc, hit.distance)) {
      limit = "cabin";
      continue;
    }
    ray.far = hit.distance;
    if (ray.intersectObjects(solids, false).some(other => other.object !== target && other.distance < hit.distance)) {
      limit = "blocked";
      continue;
    }
    points.push(new Vector2(p.x, p.y));
  }
  if (!points.length) return result(limit);
  const size = new Vector2();
  let span = 0, start = points[0];
  for (const a of points) for (const b of points) {
    if (a.distanceTo(b) > span) {
      span = a.distanceTo(b);
      start = a;
      size.subVectors(b, a);
    }
  }
  if (span < 5) return result("small");
  // Perpendicular spread rejects a thin glimpse through the edge of a
  // window even if the wings span many pixels along a diagonal.
  const depth = Math.max(...points.map(p => Math.abs(size.cross(p.clone().sub(start))) / span));
  if (depth < 1) return result("small");
  const x = (points.reduce((sum, p) => sum + p.x, 0) / points.length - area.left) / area.width;
  const y = (points.reduce((sum, p) => sum + p.y, 0) / points.length - area.top) / area.height;
  const where = (y < .33 ? "Upper " : y > .67 ? "Lower " : "Middle ") +
    (x < .33 ? "left" : x > .67 ? "right" : "center");
  if (span < 10 || depth < 2 || points.length < 4) return result("partial", where + " · A small, indistinct mark.");
  locate?.(points);
  return result("shape", where + " · A pale, winged silhouette.");
}
