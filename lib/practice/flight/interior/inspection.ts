import { MathUtils, PerspectiveCamera, Vector3 } from "three";
import { cabinPoint, limitLook, setCabinCamera, type Body, type Look, type Viewport } from "../projection";
import { instrumentLayout, stackLayout, panelY, readInstrument } from "./panel";
import { controlReadings, type SeatSnapshot } from "./seat";

export const parts = [...instrumentLayout, ...stackLayout];
export type Part = typeof parts[number];

// Body bounds include the full travel of each group. The three optional
// eye positions are the sight line checks in flight-deck.md. They are
// independent of the control states. The nearest solid still wins.
export const lowerControls = [
  { id: "wheel", label: "Yoke", center: [0.33, -0.28, 1.08], half: [0.083, 0.18, 0.18],
    rows: ["Yoke", "Transmit button"] },
  { id: "pedals", label: "Pedals", center: [0.55, -0.28, 0.66], half: [0.08, 0.164, 0.07],
    rows: ["Rudder", "Toe brakes"], leanEyeM: [0.09, -0.28, 1.70] },
  { id: "switches", label: "Switches and ignition", center: [0.525, -0.38, 0.99], half: [0.042, 0.149, 0.051],
    rows: ["Switches", "Ignition"], leanEyeM: [0.06, -0.15, 1.64] },
  { id: "levers", label: "Engine, brake and flaps", center: [0.49, -0.03, 0.984], half: [0.06, 0.19, 0.053],
    rows: ["Parking brake", "Throttle", "Mixture", "Flap selector"] },
  { id: "pedestal", label: "Trim and fuel", center: [0.215, 0.04, 0.785], half: [0.091, 0.083, 0.099],
    rows: ["Trim", "Fuel valve"], leanEyeM: [0.05, -0.15, 1.655] },
] as const satisfies readonly {
  id: string; label: string; center: Body; half: Body; leanEyeM?: Body;
  rows: readonly ReturnType<typeof controlReadings>[number][0][];
}[];
export type Target = Part | typeof lowerControls[number];

export function detailText(target: Target, seat: SeatSnapshot) {
  if (!("rows" in target)) return readInstrument(target.id, seat.indications);
  return controlReadings(seat.controls)
    .filter(([name]) => target.rows.some(row => row === name))
    .map(([name, value]) => (name === target.label || name === "Switches" ? "" : name + " ") + value)
    .join(" · ");
}

export const panelOrigin = new Vector3(0, 1.10, -0.56);
export const panelRake = -Math.atan(0.20);
const axis = new Vector3(1, 0, 0);
const panelUp = new Vector3(0, 1, 0).applyAxisAngle(axis, panelRake);

/** Center the actual recessed dial or the flush radio from this eye. A
 * detail lens should project a 4.5/6 mm character to at least 14 CSS px.
 * Finite labels elsewhere on a face may be smaller. Always offer text. */
export function inspection(part: Target, eyeM: Body, fit?: Viewport) {
  const dial = "diameter" in part;
  const center = "center" in part ? cabinPoint(part.center) : new Vector3(part.r, panelY(part.u), dial ? -0.012 : 0)
    .applyAxisAngle(axis, panelRake).add(panelOrigin);
  const ray = center.clone().sub(cabinPoint(eyeM));
  const look = limitLook({
    eyeM,
    yawDeg: MathUtils.radToDeg(Math.atan2(ray.x, -ray.z)),
    downDeg: MathUtils.radToDeg(Math.atan2(-ray.y, Math.hypot(ray.x, ray.z))),
  });
  const distance = ray.length();
  const effective = (dial ? 0.0045 : 0.006) * Math.sqrt(1 - (panelUp.dot(ray) / distance) ** 2);
  let focalPx = "center" in part ? 2400 : MathUtils.clamp(Math.ceil(14.5 * distance / effective / 100) * 100, 2400, 4000);
  if (fit) {
    // Include the back of the face, the bezel and protruding tuning knobs.
    // Project the bounding box from this eye, preserving parallax.
    const camera = new PerspectiveCamera();
    setCabinCamera(camera, look, fit);
    const [halfWidth, halfHeight, depths] = envelope(part);
    for (const x of [-halfWidth, halfWidth]) for (const y of [-halfHeight, halfHeight]) {
      for (const z of depths) {
        const v = new Vector3(x, y, z);
        if (!("half" in part)) v.applyAxisAngle(axis, panelRake);
        v.add(center).applyMatrix4(camera.matrixWorldInverse);
        focalPx = Math.min(focalPx, -0.47 * v.z * Math.min(fit.width / Math.abs(v.x), fit.height / Math.abs(v.y)));
      }
    }
  }
  return { look, focalPx };
}

function envelope(target: Target) {
  if ("half" in target) {
    const [depth, width, height] = target.half;
    return [width, height, [-depth, depth]] as const;
  }
  if ("diameter" in target) {
    const radius = target.diameter / 2 + 0.005;
    return [radius, radius, [0, 0.015]] as const;
  }
  return [target.width / 2, target.height / 2, [0, 0.028]] as const;
}

export type Lens = Readonly<{ look: Look; focalPx?: number }>;

export function returning(from: Lens, to: Lens, normalFocal: number, progress: number): Lens {
  if (progress >= 1) return to;
  if (progress <= 0) return from;
  const t = MathUtils.smoothstep(progress, 0, 1);
  const lerp = (a: number, b: number) => MathUtils.lerp(a, b, t);
  const [f, r, u] = from.look.eyeM;
  const [endF, endR, endU] = to.look.eyeM;
  return {
    look: {
      eyeM: [lerp(f, endF), lerp(r, endR), lerp(u, endU)],
      yawDeg: lerp(from.look.yawDeg, to.look.yawDeg),
      downDeg: lerp(from.look.downDeg, to.look.downDeg),
    },
    focalPx: Math.exp(lerp(Math.log(from.focalPx ?? normalFocal), Math.log(to.focalPx ?? normalFocal))),
  };
}
