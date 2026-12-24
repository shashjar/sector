import { MathUtils, PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { cabinPoint, project, scan, setCabinCamera, viewport, type Body } from "../projection";
import { inspection, lowerControls, parts, returning, type Part } from "./inspection";

const eyes: Body[] = [scan.eyeM, [0.09, -0.15, 1.62], [-0.06, -0.39, 1.78], [-0.06, -0.15, 1.78]];
const camera = new PerspectiveCamera();
const panelUp = new Vector3(0, 1, -0.2).normalize();
const normal = new Vector3(0, 0.2, 1).normalize();

// Independently construct the raked surface in body coordinates.
function point({ r, u }: Part, depth = 0) {
  return cabinPoint([0.56 + 0.2 * (u - 1.10), r, u]).addScaledVector(normal, depth);
}
const part = (id: Part["id"]) => parts.find(p => p.id === id)!;

describe("from the pilot's eye", () => {
  it("matches the 1280×720 aperture, grip, radio and low-screen sill", () => {
    const area = viewport(1280, 720);
    setCabinCamera(camera, scan, area);
    for (const [target, x, y] of [
      [point(part("attitude")), 640, 380], [point(part("com1")), 871, 395],
      [cabinPoint([0.33, -0.415, 1.17]), 509, 682],
    ] as const) {
      const p = project(camera, area, target)!;
      expect(Math.abs(p.x - x)).toBeLessThan(1);
      expect(Math.abs(p.y - y)).toBeLessThan(1);
    }
    expect(project(camera, area, cabinPoint([0.33, -0.28, 1.08]))).toBeNull();
    const phone = viewport(320, 480);
    setCabinCamera(camera, scan, phone);
    expect(project(camera, phone, cabinPoint([0.46, -0.60, 1.70]))).toBeNull();
    expect(project(camera, phone, cabinPoint([0.46, -0.60, 1.23]))!.x).toBeCloseTo(27.73, 2);
  });

  it("shifts nearer objects more than the distant approach after a 10 cm lean", () => {
    const eye = cabinPoint([0, -0.18, 1.70]);
    const yaw = (v: Vector3) => MathUtils.radToDeg(Math.atan2(v.x - eye.x, eye.z - v.z));
    expect(yaw(point(part("heading")))).toBeCloseTo(-9.62);
    expect(yaw(cabinPoint([0.46, -0.60, 1.70]))).toBeCloseTo(-42.40);
    expect(yaw(cabinPoint([100, -0.28, 1.70]))).toBeCloseTo(-0.057, 3);
  });

  it("centers the actual face from each eye and magnifies its center numerals", () => {
    for (const target of parts) for (const eye of eyes) {
      const area = viewport(320, 480);
      const { look, focalPx } = inspection(target, eye);
      const dial = "diameter" in target;
      expect(look.eyeM).toEqual(eye);
      area.focal = focalPx;
      setCabinCamera(camera, look, area);
      const center = point(target, dial ? -0.012 : 0);
      const middle = project(camera, area, center)!;
      expect(middle.x).toBeCloseTo(160);
      expect(middle.y).toBeCloseTo(240);
      const upper = project(camera, area, center.addScaledVector(panelUp, dial ? 0.0045 : 0.006))!;
      expect(Math.hypot(middle.x - upper.x, middle.y - upper.y)).toBeGreaterThanOrEqual(14);
    }
  });

  it("fits the face and forward-projecting knobs at phone and landscape sizes", () => {
    for (const target of parts) for (const eye of eyes) {
      for (const area of [viewport(320, 376), viewport(568, 180)]) {
        const { look, focalPx } = inspection(target, eye, area);
        area.focal = focalPx;
        setCabinCamera(camera, look, area);
        const dial = "diameter" in target;
        const width = dial ? target.diameter + 0.010 : target.width;
        const height = dial ? width : target.height;
        for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) {
          const corner = point(target, dial ? -0.012 : 0.028).addScaledVector(panelUp, y * height);
          corner.x += x * width;
          expect(project(camera, area, corner)).not.toBeNull();
        }
      }
    }
  });

  it("returns to the original eye, angle and normal lens with smooth endpoints", () => {
    const original = { look: { ...scan, yawDeg: -75 } };
    const detail = inspection(part("com2"), eyes[1]);
    const at = (t: number) => returning(detail, original, 500, t);
    expect(at(-0.1)).toBe(detail);
    expect(at(1.1)).toBe(original);
    expect(at(0.5).look.eyeM[1]).toBeCloseTo(-0.215);
    expect(at(0.5).focalPx).toBeCloseTo(Math.sqrt(detail.focalPx * 500));
    expect(Math.abs(at(0.01).look.yawDeg - detail.look.yawDeg)).toBeLessThan(0.05);
    expect(Math.abs(at(0.99).look.yawDeg + 75)).toBeLessThan(0.05);
  });

  it("keeps the physical travel envelope inside the phone frame without moving the pilot", () => {
    for (const target of lowerControls) for (const eye of eyes) {
      const area = viewport(320, 376);
      const { look, focalPx } = inspection(target, eye, area);
      expect(look.eyeM).toEqual(eye);
      area.focal = focalPx;
      setCabinCamera(camera, look, area);
      const [f, r, u] = target.center;
      const [df, dr, du] = target.half;
      for (const x of [-df, df]) for (const y of [-dr, dr]) for (const z of [-du, du]) {
        expect(project(camera, area, cabinPoint([f + x, r + y, u + z]))).not.toBeNull();
      }
    }
  });
});
