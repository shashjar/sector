import { describe, expect, it } from "vitest";
import { MathUtils, PerspectiveCamera, Vector3 } from "three";
import { field } from "../fixtures/localLesson";
import {
  cabinPoint, forward, fromBody, limitLook, project, scan, setCabinCamera, setCamera, viewport, worldPoint,
  type Look, type Pose, type Position,
} from ".";

const ramp: Pose = { positionM: [...field.points.park, 0], headingTrueDeg: 90, pitchDeg: 0, bankDeg: 0 };
const frame = viewport(1280, 720);

function seeing(pose: Pose, look: Look = forward) {
  const camera = new PerspectiveCamera();
  setCamera(camera, pose, look, frame);
  return (point: Position) => project(camera, frame, worldPoint(point));
}

describe("left-seat sight lines", () => {
  it("puts the parked eye north of the datum and the windsock left of the nose", () => {
    expect(fromBody(ramp, forward.eyeM)).toEqual([-600, -259.72, 1.7]);
    const wind = seeing(ramp)([...field.landmarks.windsock, 0])!;
    expect(wind.x).toBeCloseTo(640 - 99.72 / 780 * frame.focal, 6);
    expect(MathUtils.radToDeg(Math.atan2(wind.x - 640, frame.focal))).toBeCloseTo(-7.29, 2);
  });

  it("checks final, threshold, abeam and reciprocal runway orientation independently", () => {
    const [far, near] = field.strips.p27.ends.map(end => [...end.threshold, 0] as const);
    const inbound = { ...ramp, headingTrueDeg: 270 };
    const final = seeing({ ...inbound, positionM: [...field.pattern.final, 150] });
    expect(final(near)!.depth).toBeCloseTo(2800, 6);
    expect(final(near)!.x).toBeCloseTo(640 + frame.focal * 0.28 / 2800, 6);
    expect(final(far)!.depth).toBeCloseTo(4600, 6);
    expect(final(far)!.y).toBeLessThan(final(near)!.y);
    const threshold = seeing({ ...inbound, positionM: near });
    expect(threshold(far)!.depth).toBeCloseTo(1800, 6);
    expect(threshold(near)).toBeNull();
    expect(seeing({ ...ramp, positionM: far })(near)!.depth).toBeCloseTo(1800, 6);
    const downwind: Pose = { ...ramp, positionM: [...field.pattern.midpoint, 304.8] };
    expect(seeing(downwind)(near)).toBeNull();
    const left = seeing(downwind, { ...forward, yawDeg: -64.08 })(near)!;
    expect(left.x).toBeCloseTo(640, 0);
    expect(left.y).toBeCloseTo(360 + frame.focal * 306.5 / Math.hypot(900, 1851.72), 1);
  });

  it("raises the nose in pitch and the right edge of the horizon in right bank", () => {
    const pitch = seeing({ ...ramp, pitchDeg: 10 });
    // A distant point at eye height. Positive pitch shifts it down the screen.
    expect(pitch([20000, -259.72, 1.7])!.y).toBeCloseTo(360 + frame.focal * Math.tan(Math.PI / 18), 2);
    const bank = seeing({ ...ramp, bankDeg: 30 });
    const left = bank([10000, 1000, 1.7])!, right = bank([10000, -1000, 1.7])!;
    expect((right.y - left.y) / (right.x - left.x)).toBeCloseTo(-Math.tan(Math.PI / 6), 6);
  });

  it("clips behind, near and outside the view and rejects degenerate layouts", () => {
    const projectAtRamp = seeing(ramp);
    expect(projectAtRamp([-600.1, -259.72, 1.7])).toBeNull();
    expect(projectAtRamp([-599.9, -259.72, 1.7])).toBeNull();
    expect(projectAtRamp([-590, -200, 1.7])).toBeNull();
    expect(projectAtRamp([180000, -260, 1.7])).toBeNull();
    expect(() => viewport(0, 320)).toThrow();
    expect(() => viewport(320, NaN)).toThrow();
  });

  it("translates the eye at fixed heading with inverse-distance parallax and physical limits", () => {
    const shifted = seeing(ramp, { ...forward, eyeM: [0, -0.18, 1.7] });
    for (const m of [1, 10, 100]) {
      const target = [-600 + m, -259.72, 1.7] as const;
      expect(seeing(ramp)(target)!.x).toBeCloseTo(640, 6);
      expect(shifted(target)!.x).toBeCloseTo(640 - frame.focal * 0.1 / m, 6);
    }
    expect(limitLook({ eyeM: [2, -1, 0], downDeg: -60, yawDeg: 175 })).toEqual({
      eyeM: [0.09, -0.39, 1.62], downDeg: -30, yawDeg: 110,
    });
  });
});

describe("one lens, two depth passes", () => {
  it.each([
    [1280, 720, 514.13, 109, 238, 380],
    [568, 300, 214.22, 46, 99, 158],
    [320, 568, 256.05, 159, 223, 294],
    [2560, 1080, 771.2, 164, 357, 570],
  ])("matches the deck review sheet at %i × %i", (w, h, focal, horizon, nose, dial) => {
    const area = viewport(w, h);
    const camera = new PerspectiveCamera();
    setCabinCamera(camera, scan, area);
    expect(camera.near).toBe(0.03);
    expect(area.focal).toBeCloseTo(focal, 2);
    expect(project(camera, area, cabinPoint([1.6, -0.28, 1.34]))!.y).toBeCloseTo(nose, 0);
    expect(project(camera, area, cabinPoint([0.614, -0.28, 1.37]))!.y).toBeCloseTo(dial, 0);
    setCamera(camera, ramp, scan, area);
    expect(project(camera, area, new Vector3(1000, 1.7, 259.72))!.y).toBeCloseTo(horizon, 0);
  });

  it("holds cockpit and world in registration under a compound attitude and glance", () => {
    const pose: Pose = { positionM: [130, -172, 305], headingTrueDeg: 207, pitchDeg: 6, bankDeg: -23 };
    const look = { ...forward, downDeg: 12, yawDeg: -20 };
    const cabin = new PerspectiveCamera(), field = new PerspectiveCamera();
    setCamera(field, pose, look, frame);
    setCabinCamera(cabin, look, frame);
    const post = [0.46, -0.6, 1.7] as const;
    const inside = project(cabin, frame, cabinPoint(post))!;
    const outside = project(field, frame, worldPoint(fromBody(pose, post)))!;
    expect(inside.x).toBeCloseTo(outside.x, 8);
    expect(inside.y).toBeCloseTo(outside.y, 8);
    const ndc = worldPoint(fromBody(pose, post)).project(field);
    expect(outside.x).toBeCloseTo((1 + ndc.x) * 640, 8);
    expect(outside.y).toBeCloseTo((1 - ndc.y) * 360, 8);
  });
});
