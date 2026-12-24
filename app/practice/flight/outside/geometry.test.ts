import { Color, DoubleSide, Mesh, MeshBasicMaterial, PerspectiveCamera, Raycaster, Vector3 } from "three";
import { describe as suite, expect, it } from "vitest";
import { field, type Point } from "@/lib/practice/flight/fixtures/localLesson";
import { forward, setCabinCamera, setCamera, viewport, type Look, type Pose, type Position } from "@/lib/practice/flight/projection";
import { prepareWeather, type Weather } from "@/lib/practice/flight/weather";
import { changing } from "@/lib/practice/flight/weather/fixtures";
import { describe, visibleCue } from "./describe";
import { pathOf } from "./path";
import { Ground, paintField } from "./ground";
import { createShell } from "./shell";

const weather = prepareWeather(changing);
if (!weather.ok) throw new Error(weather.path);
const [clear, limited] = weather.timeline;
const shell = createShell(), area = viewport(1280, 720);
const ramp: Pose = { positionM: [-600, -260, 0], headingTrueDeg: 90, pitchDeg: 0, bankDeg: 0 };

function windowAt(pose: Pose, look: Look = forward) {
  const cabin = new PerspectiveCamera(), camera = new PerspectiveCamera();
  setCamera(camera, pose, look, area);
  setCabinCamera(cabin, look, area);
  return {
    sees: (target: Position, conditions: Weather = clear) => !!visibleCue(target, conditions, area, camera, cabin, shell),
    text: (review = false) => describe(clear, area, camera, cabin, shell, review),
  };
}

suite("the same shell in the image and the description", () => {
  it("puts the ground cutoff at 7.56 m and moves it past 9.79 m in a low aft seat", () => {
    const at = (f: number): Position => [-600 + f, -259.72, 0];
    const nominal = windowAt(ramp);
    expect(nominal.sees(at(7.54))).toBe(false);
    expect(nominal.sees(at(7.57))).toBe(true);
    const low = windowAt(ramp, { ...forward, eyeM: [-0.06, -0.28, 1.62] });
    expect(low.sees(at(9.79))).toBe(false);
    expect(low.sees(at(9.80))).toBe(true);
  });

  it("hides the shed behind the hangar from park even on a right glance", () => {
    const turn = { ...forward, yawDeg: 40 };
    expect(windowAt(ramp, turn).sees(field.shedMarker)).toBe(false);
    expect(windowAt({ ...ramp, positionM: [-440, -260, 0] }, turn).sees(field.shedMarker)).toBe(true);
    expect(windowAt(ramp, turn).text(true)).not.toMatch(/Shed|Bridge|Quarry/);
  });

  it("models the near post, the wing and a visible Charlie board", () => {
    const ray = (deg: number): Position => [-500, -259.72 - 100 * Math.tan(deg * Math.PI / 180), 1.7];
    const view = windowAt(ramp);
    expect([32, 33, 35, 36, 37].map(x => view.sees(ray(-x)))).toEqual([true, false, false, false, true]);
    const left = windowAt(ramp, { ...forward, yawDeg: -90 });
    expect(left.sees([-600, -159.72, 1.7])).toBe(true);
    expect(left.sees([-600, -159.72, 31.7])).toBe(false);
    const turn = windowAt({ ...ramp, positionM: [212.2, -260, 0] });
    expect(turn.sees([...field.signs.C.point, 0.85])).toBe(true);
    expect(turn.text()).toContain("yellow sign");
    expect(turn.text()).not.toContain("Taxiway C");
    expect(turn.text(true)).toContain("Taxiway C");
  });

  it("preserves the aim at normal pitch but loses it in a low-seat high-nose approach", () => {
    const aim: Position = [650, 0, 0];
    const flare: Pose = { positionM: [711.498, 0, 2.462709], headingTrueDeg: 270, pitchDeg: 4.798631, bankDeg: 0 };
    expect(windowAt(flare).sees(aim)).toBe(true);
    const high: Pose = { ...flare, positionM: [1650, 0, 52.4], pitchDeg: 8.84 };
    expect(windowAt(high).sees(aim)).toBe(true);
    expect(windowAt(high, { ...forward, eyeM: [-0.06, -0.28, 1.62] }).sees(aim)).toBe(false);
  });

  it("uses slant range off axis and excludes targets at the updated ceiling", () => {
    const view = windowAt(ramp);
    expect(view.sees([8000, 4400, 20])).toBe(true);
    expect(view.sees([8000, 4400, 20], limited)).toBe(false);
    expect(view.sees([1900, -260, 670.55], limited)).toBe(true);
    expect(view.sees([1900, -260, 2200 * 0.3048], limited)).toBe(false);
  });

  it("never describes a hidden marking or supplies its identity in practice", () => {
    const at = (e: number) => windowAt({ ...ramp, positionM: [e, -260, 0] });
    expect(at(-95).text()).not.toMatch(/stripes|holding position/i);
    expect(at(-70).text()).toContain("yellow stripes");
    expect(at(-70).text()).not.toMatch(/holding position/i);
    expect(at(-70).text(true)).toContain("holding position marking");
    expect(at(-66).text(true)).not.toContain("holding position marking");
  });

  it("distinguishes the long downwind strip from the individual threshold markings", () => {
    const look = { ...forward, yawDeg: -75 };
    const downwind = windowAt({ ...ramp, positionM: [0, -1852, 304.8] }, look);
    expect(downwind.text()).toContain("A paved strip crosses the view.");
    expect(downwind.text()).not.toMatch(/Runway|threshold/);
    expect(downwind.text(true)).toContain("Runway 9–27");
    expect(windowAt(ramp).text()).not.toContain("paved strip");
  });
});

suite("field geometry", () => {
  const g = new Ground();
  paintField(g);
  const map = new Mesh(g.geometry(), new MeshBasicMaterial({ side: DoubleSide }));
  function paint(e: number, n: number) {
    const ray = new Raycaster(new Vector3(e, 10, -n), new Vector3(0, -1, 0));
    const hits = ray.intersectObject(map).sort((a, b) => b.faceIndex! - a.faceIndex!);
    if (!hits.length) return null;
    return new Color().fromBufferAttribute(map.geometry.getAttribute("color"), hits[0].face!.a).getHex();
  }

  it("lays the two solids on the pilot side and the broken pair beyond them over the centerline", () => {
    for (const d of [0.15, 0.45]) {
      for (const y of [-260, -260.8]) expect(paint(-60 - d, y)).toBe(0xffc62e);
      expect(paint(-60 + d, -260)).toBe(0xffc62e);
      expect(paint(-60 + d, -260.8)).toBe(0x282e32);
      expect(paint(880.8, -60 - d)).toBe(0xffc62e);
      expect(paint(880.8, -60 + d)).toBe(0x282e32);
    }
    expect(paint(-60, -260)).toBe(0x282e32);
    expect(paint(-60, -268.1)).toBeNull();
  });

  it("connects every centerline and tangent, including both turnoffs, without degenerate segments", () => {
    for (const link of Object.values(field.links)) {
      const path = pathOf(link);
      expect(path[0]).toEqual(field.points[link.from]);
      expect(path.at(-1)).toEqual(field.points[link.to]);
      for (let i = 1; i < path.length; i++) {
        const [x, y] = path[i], [x0, y0] = path[i - 1];
        expect(Math.hypot(x - x0, y - y0)).toBeGreaterThan(0);
        expect(paint((x + x0) / 2, (y + y0) / 2)).not.toBeNull();
      }
    }
    for (const point of [[860.02, -267.9], [859.98, -267.9], [288, -258.3], [-250, -76], [-600, -76]] as Point[]) {
      expect(paint(...point)).not.toBeNull();
    }
  });
});
