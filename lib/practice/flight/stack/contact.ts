import { Matrix4, Vector3, type Intersection, type PerspectiveCamera } from "three";
import { stackControls, type DialId, type KeyId } from "../indications";
import type { StackId } from "../interior/panel";
import type { Viewport } from "../projection";
import { isControl, isKey } from ".";

type Hit = {
  hit: Intersection;
  camera: PerspectiveCamera;
  area: Viewport;
  origin: { x: number; y: number };
};
export type StackContact =
  | { kind: "key"; id: KeyId; inside: (x: number, y: number) => boolean }
  | { kind: "dial"; id: DialId; initial: number | null; bearing: (x: number, y: number) => number | null };

// A dial mesh carries one control id. The renderer supplies the first visible
// solid only. Retain its initial frame in mm so travel cannot chase the hand.
export function stackContact({ hit, camera, area, origin }: Hit, unit: StackId): StackContact | null {
  const id: unknown = hit.object.userData.controlId;
  if (!isControl(id) || stackControls[id].part !== unit) return null;
  const inverse = new Matrix4().copy(hit.object.matrixWorld).invert();
  const start = hit.point.clone().applyMatrix4(inverse);
  const fromCamera = inverse.multiply(camera.matrixWorld);
  const eye = new Vector3().applyMatrix4(fromCamera);
  const x0 = origin.x + area.left + area.width / 2, y0 = origin.y + area.top + area.height / 2;
  const { focal } = area;
  function plane(x: number, y: number) {
    const d = new Vector3((x - x0) / focal, (y0 - y) / focal, -1).transformDirection(fromCamera);
    if (Math.abs(d.z) < 0.02) return null;
    const t = (start.z - eye.z) / d.z;
    return t > 0 && Number.isFinite(t) ? eye.clone().addScaledVector(d, t) : null;
  }
  if (isKey(id)) return {
    kind: "key", id, inside(x, y) {
      const local = plane(x, y);
      // Reject a slide onto the bezel or the next key. The projected 14 mm
      // square does not shrink or move while this spring is compressed.
      return !!local && Math.abs(local.x) <= 7 && Math.abs(local.y) <= 7;
    },
  };
  const angle = (v: Vector3 | null) => v && Math.hypot(v.x, v.y) > 1.5 ? Math.atan2(v.x, v.y) * 180 / Math.PI : null;
  return { kind: "dial", id, initial: angle(start), bearing: (x, y) => angle(plane(x, y)) };
}
