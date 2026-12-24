import { Matrix4, Vector3, type Intersection, type PerspectiveCamera } from "three";
import type { Viewport } from "../projection";

export type Hardware = "battery" | "alternator" | "avionics" | "ignition" | "parkingBrake" | "throttle" | "mixture"
  | "flapsDeg" | "trim" | "fuelValve" | "leftPedal" | "rightPedal" | "yoke" | "transmit" | "fixed";
export type Pixel = Readonly<{ x: number; y: number }>;
export type Local = readonly [number, number, number]; // right, up, aft in the part's starting frame
export type Contact = Readonly<{
  control: Hardware;
  point: Local;
  screen: (local: Local) => Pixel & { depth: number };
  plane: (pixel: Pixel, axis: 0 | 1 | 2) => Local | null;
}>;

/** The raycaster has already resolved occlusion. Freeze the initial transform,
 * so a moving wheel or a neighboring grip cannot change the drag's basis. */
export function contact(
  hit: Intersection, camera: PerspectiveCamera, area: Viewport, origin: Pixel,
): Contact | null {
  const control: Hardware | undefined = hit.object.userData.control;
  if (!control) return null;
  const local = new Matrix4().copy(hit.object.matrixWorld).invert();
  const point = hit.point.clone().applyMatrix4(local).toArray();
  const toCamera = new Matrix4().multiplyMatrices(camera.matrixWorldInverse, hit.object.matrixWorld);
  const fromCamera = toCamera.clone().invert();
  const eye = new Vector3().applyMatrix4(fromCamera);
  const x0 = origin.x + area.left + area.width / 2;
  const y0 = origin.y + area.top + area.height / 2;
  const { focal } = area;
  return {
    control, point,
    // Stops can lie outside the canvas. Captured gestures must still reach them.
    screen(position) {
      const p = new Vector3(...position).applyMatrix4(toCamera);
      return { x: x0 - focal * p.x / p.z, y: y0 + focal * p.y / p.z, depth: -p.z };
    },
    plane(pixel, axis) {
      const direction = new Vector3((pixel.x - x0) / focal, (y0 - pixel.y) / focal, -1)
        .transformDirection(fromCamera);
      const dot = direction.getComponent(axis);
      if (Math.abs(dot) < 0.02) return null;
      const range = (point[axis] - eye.getComponent(axis)) / dot;
      if (!(range > 0) || !Number.isFinite(range)) return null;
      return eye.clone().addScaledVector(direction, range).toArray();
    },
  };
}
