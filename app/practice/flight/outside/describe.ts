import type { Region } from "./Region";
import { Box3, PerspectiveCamera, Ray, Raycaster, Vector2, Vector3, type Object3D } from "three";
import { field } from "@/lib/practice/flight/fixtures/localLesson";
import { project, worldPoint, type Position, type Viewport } from "@/lib/practice/flight/projection";
import { sightLimit, type Weather } from "@/lib/practice/flight/weather";

const { landmarks, strips, hangar } = field;
const [w, s, e, n] = hangar.bounds;
const wall = new Box3(worldPoint([w, n, 0]), worldPoint([e, s, hangar.heightM]));
export type Cue = readonly [
  point: Position, widthM: number, heightM: number, description: string, name: string,
  facingTrueDeg?: number,
];
const cues: Cue[] = [
  [[...landmarks.bridge, 11], 312, 0, "a narrow span over water", "Bridge"],
  [[...landmarks.dam, 0], 900, 0, "a pale bar at a widening in the water", "Dam"],
  [[...landmarks.quarry, 0], 900, 0, "a pale, terraced oval", "Quarry"],
  [[...landmarks.windsock, 6], 1, 1, "a striped fabric cone", "Windsock"],
  [[w, n, 4], 60, 8, "a low, broad building", "Hangar"],
  [field.shedMarker, 8, 4, "a small building with orange trim", "Shed"],
];
for (const strip of Object.values(strips)) {
  for (const end of strip.ends) {
    cues.push([[...end.threshold, 0], strip.widthM, 0, "the end of a paved strip", "Runway " + Number(end.runway) + " threshold"]);
  }
}
for (const { sign, line, facingTrueDeg } of Object.values(field.holds)) {
  cues.push([[...sign, field.signs.centerHeightM], field.signs.widthM, 1, "a red sign", "Runway holding position sign", facingTrueDeg]);
  cues.push([[...line, 0], 1.2, 0, "yellow stripes across the pavement", "Runway holding position marking"]);
}
for (const name of ["B", "C", "D", "E"] as const) {
  const { point, facingTrueDeg } = field.signs[name];
  cues.push([[...point, field.signs.centerHeightM], field.signs.widthM, 1, "a yellow sign", "Taxiway " + name, facingTrueDeg]);
}

export function firstSurface(cabin: PerspectiveCamera, shell: Object3D, ndc: Vector2, range = Infinity) {
  const ray = new Raycaster();
  ray.setFromCamera(ndc, cabin);
  // Raycaster bounds are slant distances, not camera-space depth.
  const cosine = ray.ray.direction.dot(cabin.getWorldDirection(new Vector3()));
  ray.near = cabin.near / cosine;
  ray.far = Math.min(cabin.far / cosine, range);
  for (const hit of ray.intersectObject(shell)) {
    let node: Object3D | null = hit.object;
    while (node && node.visible && !node.userData.transparent) node = node.parent;
    if (!node) return hit;
  }
  return null;
}

export function firstSolid(cabin: PerspectiveCamera, shell: Object3D, ndc: Vector2, range = Infinity) {
  return firstSurface(cabin, shell, ndc, range)?.object ?? null;
}

export function visibleCue(
  point: Position, weather: Weather, area: Viewport, camera: PerspectiveCamera, cabin: PerspectiveCamera, shell: Object3D,
  region?: Region,
) {
  const target = worldPoint(point);
  const screen = project(camera, area, target);
  if (!screen || sightLimit(weather, screen.rangeM, camera.position.y, point[2]) !== "possible") return null;
  const direction = target.clone().sub(camera.position).normalize();
  const ray = new Ray(camera.position, direction);
  const { rangeM } = screen;
  function blocked(box: Box3) {
    const hit = ray.intersectBox(box, new Vector3());
    return !!hit && hit.distanceTo(camera.position) < rangeM - 1e-6;
  }
  if (blocked(wall) || region?.walls.some(blocked)) return null;
  const ndc = new Vector2(2 * (screen.x - area.left) / area.width - 1, 1 - 2 * (screen.y - area.top) / area.height);
  if (firstSolid(cabin, shell, ndc, screen.rangeM)) return null;
  return screen;
}

// Clock bearings are relative to the airplane's nose, even during a glance.
export function clockPosition(relativeDeg: number) {
  const hour = (Math.round(relativeDeg / 30) % 12 + 12) % 12;
  return (hour || 12) + " o’clock";
}

// A sparse description of apparent shapes, with identity only in review.
// A projected center and size do not establish that a cue is identifiable.
export function describe(
  weather: Weather, area: Viewport, camera: PerspectiveCamera, cabin: PerspectiveCamera, shell: Object3D, review: boolean,
  headingTrueDeg?: number, region?: Region,
) {
  const vertical = new Vector3(0, 1, 0).transformDirection(camera.matrixWorldInverse);
  const height = 0.5 - area.focal * vertical.z / vertical.y / area.height;
  const horizon = height < 0 || height > 1 ? "The horizon is outside the center of the view."
    : "The horizon crosses the " + (height < 0.33 ? "upper" : height > 0.67 ? "lower" : "middle") +
      " third and " + (Math.abs(vertical.x) < 0.01 ? "is level." : vertical.x < 0 ? "rises to the right." : "rises to the left.");
  const visible = new Set<string>();
  // A runway can be a distinct line from downwind even though neither
  // threshold marking subtends enough pixels to describe on its own.
  const seen = (p: Position) => visibleCue(p, weather, area, camera, cabin, shell, region);
  for (const { ends: [first, last], widthM } of [...Object.values(strips), ...(region?.strips ?? [])]) {
    const a = seen([...first.threshold, 0]), b = seen([...last.threshold, 0]);
    if (!a || !b) continue;
    const x = b.x - a.x, y = b.y - a.y, span = Math.hypot(x, y);
    if (span < 10) continue;
    const [x1, y1] = first.threshold, [x2, y2] = last.threshold;
    const length = Math.hypot(x2 - x1, y2 - y1);
    const edge = (d: number) => seen([(x1 + x2) / 2 + d * (y2 - y1) / length,
      (y1 + y2) / 2 - d * (x2 - x1) / length, 0]);
    const l = edge(-widthM / 2), r = edge(widthM / 2);
    // Perpendicular apparent width, excluding grazing views from the ramp.
    if (!l || !r || Math.abs(x * (r.y - l.y) - y * (r.x - l.x)) / span < 1) continue;
    const name = review ? "Runway " + Number(first.runway) + "–" + Number(last.runway) : "A paved strip";
    visible.add(name + (Math.abs(x) > Math.abs(y) ? " crosses the view." : " extends ahead."));
  }
  for (const [point, width, height, description, name, facing] of (region ? [...cues, ...region.cues] : cues)) {
    if (name === "Windsock" && !weather.sock) continue;
    const screen = seen(point);
    if (!screen) continue;
    // Reject the backs of signs and edge-on or grazing views. Width alone
    // can make a ten-kilometer-distant flat patch "visible" from the ramp.
    const a = (facing ?? 0) * Math.PI / 180;
    const front = facing === undefined ? 1 :
      ((camera.position.x - point[0]) * Math.sin(a) - (camera.position.z + point[1]) * Math.cos(a)) / screen.rangeM;
    const scale = area.focal / screen.rangeM;
    const size = height || width * camera.position.y / screen.rangeM;
    if (width * scale * front < 5 || size * scale < 3) continue;
    const ratio = (screen.x - area.left) / area.width;
    const side = ratio < 0.35 ? "Left" : ratio > 0.65 ? "Right" : "Center";
    const where = headingTrueDeg === undefined ? side : clockPosition(
      Math.atan2(point[0] - camera.position.x, point[1] + camera.position.z) * 180 / Math.PI - headingTrueDeg);
    visible.add(where + " · " + (review ? name : description) + ".");
  }
  return [horizon, ...visible].join(" ");
}
