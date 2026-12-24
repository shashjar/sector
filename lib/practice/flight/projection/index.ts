import { Euler, MathUtils, PerspectiveCamera, Quaternion, Vector3 } from "three";
import { trainer } from "../fixtures/localLesson";

export type Position = readonly [eastM: number, northM: number, zM: number];
export type Body = readonly [forwardM: number, rightM: number, upM: number];
export type Pose = Readonly<{
  positionM: Position;
  headingTrueDeg: number;
  pitchDeg: number;
  bankDeg: number;
}>;
export type Look = Readonly<{ eyeM: Body; yawDeg: number; downDeg: number }>;

export const forward: Look = { eyeM: trainer.eye, yawDeg: 0, downDeg: 0 };
export const scan: Look = { ...forward, downDeg: 26 };

// Trainer A deck revision 1. Allow combined head movement and seat adjustment
// inside this envelope. Looking never steers the aircraft.
export function limitLook({ eyeM: [f, r, u], yawDeg, downDeg }: Look): Look {
  const { clamp } = MathUtils;
  return {
    eyeM: [clamp(f, -0.06, 0.09), clamp(r, -0.39, -0.15), clamp(u, 1.62, 1.78)],
    yawDeg: clamp(yawDeg, -110, 110),
    downDeg: clamp(downDeg, -30, 78),
  };
}

const { degToRad, radToDeg } = MathUtils;

// CSS pixels. Letterbox before computing the focal length. Callers suspend
// rendering at zero size, e.g. while a parent panel is hidden.
export function viewport(availableWidth: number, availableHeight: number) {
  if (![availableWidth, availableHeight].every(n => n > 0 && Number.isFinite(n))) {
    throw new RangeError("The viewport needs positive dimensions.");
  }
  const width = Math.min(availableWidth, availableHeight * 16 / 9);
  const height = Math.min(availableHeight, availableWidth * 1.5);
  const focal = Math.min(width / (2 * Math.tan(degToRad(32))), height / (2 * Math.tan(degToRad(35))));
  return { left: (availableWidth - width) / 2, top: (availableHeight - height) / 2, width, height, focal };
}
export type Viewport = ReturnType<typeof viewport>;

export const worldPoint = ([e, n, z]: Position) => new Vector3(e, z, -n);
export const cabinPoint = ([f, r, u]: Body) => new Vector3(r, u, -f);
export function attitude({ headingTrueDeg, pitchDeg, bankDeg }: Pose) {
  return new Quaternion().setFromEuler(new Euler(
    degToRad(pitchDeg), -degToRad(headingTrueDeg), -degToRad(bankDeg), "YXZ",
  ));
}

export function fromBody(pose: Pose, point: Body): Position {
  const v = cabinPoint(point).applyQuaternion(attitude(pose)).add(worldPoint(pose.positionM));
  return [v.x, -v.z, v.y];
}

function lens(camera: PerspectiveCamera, area: Viewport, near: number, far: number) {
  camera.fov = 2 * radToDeg(Math.atan(area.height / (2 * area.focal)));
  camera.aspect = area.width / area.height;
  camera.near = near;
  camera.far = far;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

function gaze(camera: PerspectiveCamera, { eyeM, yawDeg, downDeg }: Look) {
  camera.position.copy(cabinPoint(eyeM));
  camera.rotation.set(-degToRad(downDeg), -degToRad(yawDeg), 0, "YXZ");
}

// Unparented cameras, identical projection in both passes. Ground heights
// reference the field at rest, not MSL. Deck coordinates stay body-fixed.
export function setCamera(camera: PerspectiveCamera, pose: Pose, look: Look, area: Viewport) {
  const orientation = attitude(pose);
  gaze(camera, look);
  camera.position.applyQuaternion(orientation).add(worldPoint(pose.positionM));
  camera.quaternion.premultiply(orientation);
  lens(camera, area, 0.4, 170_000);
}

export function setCabinCamera(camera: PerspectiveCamera, look: Look, area: Viewport) {
  gaze(camera, look);
  lens(camera, area, 0.03, 12);
}

/** Geometric clipping only. Check weather and obstructions separately.
 * Pass worldPoint(...) for the field, cabinPoint(...) for local surfaces. */
export function project(camera: PerspectiveCamera, area: Viewport, point: Vector3) {
  const local = point.clone().applyMatrix4(camera.matrixWorldInverse);
  const depth = -local.z;
  if (!(depth > camera.near && depth <= camera.far)) return null;
  const dx = area.focal * local.x / depth;
  const dy = -area.focal * local.y / depth;
  if (!(Math.abs(dx) <= area.width / 2 && Math.abs(dy) <= area.height / 2)) return null;
  return {
    x: area.left + area.width / 2 + dx, y: area.top + area.height / 2 + dy,
    depth, rangeM: local.length(),
  };
}
