import { BoxGeometry, DoubleSide, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, ShaderMaterial } from "three";
import { expect, it } from "vitest";
import { attitude, forward, setCabinCamera, setCamera, viewport, worldPoint, type Look } from "@/lib/practice/flight/projection";
import { targets, type Scan } from "@/lib/practice/flight/trafficView";
import { observer, recording, sample, type Study } from "@/lib/practice/flight/trafficView/study";
import type { Weather } from "@/lib/practice/flight/weather";
import { createShell } from "../outside/shell";
import { Ground } from "../outside/ground";
import { buildings, landscape } from "../outside/terrain";
import { airframe } from "./airframe";
import { trafficLayer } from "./layer";
import { observeShape } from "./measure";
import { obstructions } from "./obstructions";

const camera = new PerspectiveCamera(), cabin = new PerspectiveCamera(), interior = createShell();
const material = new MeshBasicMaterial({ side: DoubleSide });
const target = new Mesh(airframe(), material);
const ground = new Ground();
const sources = [new Mesh(buildings(ground), material), new Mesh(landscape(ground), material)];
const { solids } = obstructions(sources);
const clip = recording("E", false);
function look(yawDeg: number, downDeg: number): Look {
  return { ...forward, yawDeg, downDeg };
}

function probe(study: Study, time: number, gaze: Look, mag = 1, width = 840, objects = solids, view?: Weather["view"]) {
  const area = viewport(width, width * .62);
  area.focal *= mag;
  const { pose, weather } = sample(observer(study, time));
  const other = clip[time].traffic.tracks[study === "bravo" ? 1 : 0];
  setCamera(camera, pose, gaze, area);
  setCabinCamera(cabin, gaze, area);
  target.position.copy(worldPoint(other.positionM));
  target.quaternion.copy(attitude({ ...other, pitchDeg: 0, bankDeg: 0 }));
  target.updateMatrixWorld();
  return observeShape(pose, view ? { ...weather, view } : weather, target, { camera, cabin, area, interior, solids: objects });
}

it("agrees with independent eye offsets, slant range and relative bearings at both seats", () => {
  const b = probe("bravo", 18.75, look(0, 6));
  expect(b.relativeDeg).toBeCloseTo(Math.atan2(.28, 91.3) * 180 / Math.PI, 9);
  expect(b.rangeM).toBeCloseTo(Math.hypot(.28, 91.3, 1.35 - 1.7), 9);
  expect(b.cue).toBe("Middle center · A pale, winged silhouette.");

  const d = probe("downwind", 195.35, look(-40, 6), 32);
  // 3° nose up tilts the eye aft. Left downwind puts north to the left.
  const forward = 2578.5 - 465.75 + 1.7 * Math.sin(Math.PI / 60);
  const up = 109.05 - 304.8 - 1.7 * Math.cos(Math.PI / 60);
  expect(d.relativeDeg).toBeCloseTo(Math.atan2(-1851.72, forward) * 180 / Math.PI, 9);
  expect(d.rangeM).toBeCloseTo(Math.hypot(1851.72, forward, up), 9);
  expect(d.cue).toBe("Middle left · A pale, winged silhouette.");
  expect(probe("downwind", 195.35, look(-40, 6), 32, 288).limit).toBe("partial");
  expect(probe("downwind", 195.35, look(-40, 6)).limit).toBe("small");
  expect(probe("downwind", 195.35, look(40, 6), 32).limit).toBe("outside");
});

it.each([288, 840])("withholds rear, cowling and panel occlusions at %i CSS pixels", width => {
  expect(probe("pass", 271.7, look(0, 12), 32, width).limit).toBe("shape");
  expect(probe("pass", 278.85, look(0, 12), 32, width)).toMatchObject({ cue: null, limit: "cabin" });
  const high = { ...look(0, 12), eyeM: [0, -.28, 1.78] as const };
  expect(probe("pass", 278.85, high, 32, width).limit).toBe("shape");
  expect(probe("pass", 315, look(0, 46), 1, width)).toMatchObject({ cue: null, limit: "cabin" });
  const rear = probe("pass", 342.5, look(0, 12), 32, width);
  expect(rear).toMatchObject({ cue: null, limit: "behind" });
  expect(rear.relativeDeg).toBeCloseTo(179.9803, 4);
  const approach = probe("final", 342.5, look(0, 6), 32, width);
  expect(approach.relativeDeg).toBeCloseTo(.004953, 6);
  expect(approach.rangeM).toBeCloseTo(3241.0456, 4);
});

it("honors weather, actual solids and depth both with and without the field ray index", () => {
  const check = (obstacles: Mesh[], view?: Weather["view"]) => probe("bravo", 18.75, look(0, 6), 1, 840, obstacles, view);
  for (const view of [
    { kind: "unavailable" }, { kind: "unsupported" },
    { kind: "daylight", rangeM: 80, ceilingFtMsl: null }, { kind: "daylight", rangeM: 100, ceilingFtMsl: 105 },
  ] as const) expect(check([], view)).toMatchObject({ limit: "weather", cue: null });
  for (const north of [-32, 32]) {
    const wall = new Mesh(new BoxGeometry(40, 10, 1, 40, 40, 1).translate(880, 5, -north), material);
    const batch = obstructions([wall]);
    expect(batch.solids).not.toContain(wall);
    expect(check([wall])).toEqual(check(batch.solids));
    expect(check(batch.solids).limit).toBe(north < 0 ? "blocked" : "shape");
    batch.dispose();
    wall.geometry.dispose();
  }
});

it("updates two shared aircraft, suppresses stale ticks and releases only owned resources", () => {
  const scene = new Scene();
  const hangar = new Mesh(new BoxGeometry(), new ShaderMaterial({ side: DoubleSide }));
  const outside = { scene, hangar, update() {}, dispose() {} };
  const area = viewport(800, 600);
  const seat = sample(observer("bravo", 18.75));
  const frame = { ...seat, look: look(0, 6), targets: targets(clip[18.75].traffic) };
  setCamera(camera, frame.pose, frame.look, area);
  setCabinCamera(cabin, frame.look, area);
  const readings: (Scan | null)[] = [];
  const layer = trafficLayer((_, scan) => readings.push(scan));
  const optics = { camera, cabin, area, interior: new Scene().add(interior), outside };
  layer.update(frame, optics);
  expect(readings.at(-1)?.pair[1].limit).toBe("shape");
  const [one, two] = scene.children as Mesh[];
  const landing = one.children[0] as Mesh, crossing = two.children[0] as Mesh;
  expect(landing.visible).toBe(false);
  expect(crossing.visible).toBe(true);
  expect(landing.geometry).toBe(crossing.geometry);
  expect(one.geometry).toBe(two.geometry);
  expect(two.material).toBe(hangar.material);
  let geometry = 0, shader = 0, shade = 0;
  one.geometry.addEventListener("dispose", () => geometry++);
  hangar.material.addEventListener("dispose", () => shader++);
  crossing.geometry.addEventListener("dispose", () => shade++);
  // The new lead is a distinct track. Add it to an already mounted
  // outbound picture and confirm that a retired track cannot occlude it.
  const far = { positionM: [60000, 42000, 1200] as const, headingTrueDeg: 90 };
  layer.update({ ...frame, targets: { tick: frame.tick, shapes: [frame.targets.shapes[0], far, frame.targets.shapes[1]] } }, optics);
  const added = scene.children[2] as Mesh;
  expect(added.geometry).toBe(one.geometry);
  expect(readings.at(-1)?.pair.map(p => p.limit === "shape")).toEqual([false, false, true]);
  expect(added.visible).toBe(true);
  expect(two.visible).toBe(false);
  expect(added.position.toArray()).toEqual(worldPoint(frame.targets.shapes[1].positionM).toArray());
  layer.update(frame, optics);
  expect(added.parent).toBeNull();
  expect(scene.children).toEqual([one, two]);
  expect(readings.at(-1)?.pair).toHaveLength(2);
  expect(readings.at(-1)?.pair[1].limit).toBe("shape");
  layer.update({ ...frame, tick: frame.tick + 1 }, optics);
  expect(readings.at(-1)).toBeNull();
  expect(scene.children.filter(o => o.visible)).toHaveLength(0);
  layer.dispose();
  expect(scene.children).toHaveLength(0);
  expect([geometry, shader, shade]).toEqual([1, 0, 1]);
  hangar.geometry.dispose();
  hangar.material.dispose();
});
