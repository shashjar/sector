import { Color, DoubleSide, Mesh, MeshBasicMaterial, PerspectiveCamera, Raycaster, Vector3 } from "three";
import { expect, it } from "vitest";
import { forward, setCabinCamera, setCamera, viewport, worldPoint, type Pose } from "@/lib/practice/flight/projection";
import { prepareWeather } from "@/lib/practice/flight/weather";
import { changing } from "@/lib/practice/flight/weather/fixtures";
import { describe, visibleCue } from "../outside/describe";
import { Faces } from "../outside/faces";
import { Ground } from "../outside/ground";
import { createShell } from "../outside/shell";
import { limaPath, region } from "./scenery";

const shell = createShell(), area = viewport(1280, 720);
const conditions = prepareWeather(changing);
if (!conditions.ok) throw new Error(conditions.path);
const [clear, limited] = conditions.timeline;
const cx = -7408, cy = -31484;

function windowAt([e, n, z]: Pose["positionM"], headingTrueDeg: number, downDeg: number) {
  const cabin = new PerspectiveCamera(), camera = new PerspectiveCamera();
  const look = { ...forward, downDeg };
  setCamera(camera, { positionM: [e, n, z], headingTrueDeg, pitchDeg: 0, bankDeg: 0 }, look, area);
  setCabinCamera(cabin, look, area);
  return {
    read: (withRegion = true, weather = clear, review = false) =>
      describe(weather, area, camera, cabin, shell, review, headingTrueDeg, withRegion ? region : undefined),
    sees: (point: Pose["positionM"]) => !!visibleCue(point, clear, area, camera, cabin, shell, region),
  };
}

it("adds just one 1800 m strip and a westbound left exit in the common chart frame", () => {
  expect(region.strips).toHaveLength(1);
  expect(region.strips[0].ends.map(e => e.threshold)).toEqual([[-8308, -31484], [-6508, -31484]]);
  const path = limaPath();
  expect(path[0]).toEqual([-7848, -31484]);
  expect(path.at(-2)).toEqual([-7868, -31504]);
  expect(path.at(-1)).toEqual([-7868, -31704]);
  for (const [e, n] of path.slice(0, -1)) expect(Math.hypot(e + 7848, n + 31504)).toBeCloseTo(20, 9);
  expect(region.signs[0]).toEqual({ label: "L", point: [-7803, -31508], facingTrueDeg: 90 });
});

it("paints an unbroken taxi path and holds on the apron side, no phantom crossing runway", () => {
  const g = new Ground(), solids = new Faces(worldPoint);
  region.paint(g, solids);
  const map = new Mesh(g.geometry(), new MeshBasicMaterial({ side: DoubleSide }));
  function color(e: number, n: number) {
    const ray = new Raycaster(new Vector3(cx + e, 10, -cy - n), new Vector3(0, -1, 0));
    const hits = ray.intersectObject(map).sort((a, b) => b.faceIndex! - a.faceIndex!);
    return hits[0] && new Color().fromBufferAttribute(map.geometry.getAttribute("color"), hits[0].face!.a).getHex();
  }
  expect(color(4, -90)).toBe(0x97a35d);
  expect(color(4, 5)).toBe(0x535a60);
  expect(color(-460, -40)).toBe(0xffc62e);
  expect(color(-460, -149)).toBe(0xffc62e);
  expect(color(-460, -220)).toBe(0xffc62e);
  for (const d of [.15, .45]) {
    expect(color(-459.2, -60 - d)).toBe(0xffc62e);
    expect(color(-459.2, -60 + d)).toBe(0x282e32);
  }
  map.geometry.dispose();
  map.material.dispose();
});

it("describes only a visible silhouette in the current region and never supplies a hidden fix", () => {
  // A 940 m span directly below the nose can be hidden even though
  // the same structure subtends enough pixels earlier on the leg.
  const approach = windowAt([-14816, -10712, 880], 0, 10);
  expect(windowAt([-14816, -8312, 880], 0, 17).read()).not.toContain("raised crossing");
  expect(approach.read()).toContain("raised crossing");
  expect(approach.read()).not.toContain("Viaduct");
  expect(approach.read(false)).not.toContain("raised crossing");
  expect(approach.read(true, limited)).not.toContain("raised crossing");
  expect(windowAt([-14816, -10712, 880], 180, 10).read()).not.toContain("raised crossing");
  const turn = windowAt([-14816, -20928, 880], 180, 10);
  expect(turn.read()).toContain("three arms of a river");
  expect(turn.read()).not.toContain("South Fork");
  expect(windowAt([-12964, -36292, 450], 180, 15).read()).toContain("long red roof");
});

it("translates the center of the strip too, and respects the Copper hangar", () => {
  const view = windowAt([cx, cy - 1900, 410], 0, 9);
  expect(view.read()).toContain("A paved strip crosses");
  expect(view.read(false)).not.toContain("A paved strip");
  expect(view.read(true, clear, true)).toContain("Runway 9–27");
  const stand = windowAt([-7868, -31704, 0], 180, 0);
  expect(stand.sees([-7868, -31740, 2])).toBe(true);
  expect(stand.sees([-7868, -31840, 2])).toBe(false);
});
