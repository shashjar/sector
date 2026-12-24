// Physical input for Trainer A only. Every gesture starts on a visible solid
// and keeps its first axis. No DOM identifiers or screen positions enter a command.
import type { Actuation, Spring } from "../input";
import type { PhysicalControls } from "../interior/seat";
import type { Contact, Hardware, Local, Pixel } from "./contact";

export type Grip = {
  initial: readonly Actuation[];
  drag?: (p: Pixel) => readonly Actuation[];
  sameTarget?: (next: Contact) => boolean;
};
type Outcome = Grip | { unavailable: string };
const hold = (control: Spring, value = 1): Actuation => ({ kind: "hold", control, value });
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const detent = (n: number) => Math.sign(n) * Math.round(Math.abs(n));
const first = (action: Actuation): Grip => ({ initial: [action] });
const edge = { unavailable: "Move closer or use the named controls below." };
const rad = Math.PI / 180;
export const titles: Record<Hardware, string> = {
  battery: "Battery", alternator: "Alternator", avionics: "Avionics", ignition: "Ignition",
  parkingBrake: "Parking brake", throttle: "Throttle", mixture: "Mixture", flapsDeg: "Flap selector",
  trim: "Trim wheel", fuelValve: "Fuel valve", leftPedal: "Left pedal", rightPedal: "Right pedal",
  yoke: "Yoke", transmit: "Transmit", fixed: "Mount",
};

function rocker(hit: Contact, control: "battery" | "alternator" | "avionics"): Outcome {
  const [x, y, z] = hit.point;
  if (Math.abs(x) > 0.012 || Math.abs(y) < 0.001 || z < 0.002) {
    return { unavailable: "Press the upper or lower face of the rocker." };
  }
  const value = y > 0;
  return {
    initial: [{ kind: "set", control, value }],
    sameTarget: next => next.control === control && next.point[2] >= 0.002
      && (value ? next.point[1] >= 0.001 : next.point[1] <= -0.001),
  };
}

function slide(
  hit: Contact, value: number, delta: Local, setting: (value: number) => Actuation,
): Outcome {
  const at = (n: number) => hit.screen([
    hit.point[0] + delta[0] * (n - value),
    hit.point[1] + delta[1] * (n - value),
    hit.point[2] + delta[2] * (n - value),
  ]);
  const a = at(0), b = at(1);
  const x = b.x - a.x, y = b.y - a.y;
  const length2 = x * x + y * y;
  if (length2 < 36 || a.depth <= 0 || b.depth <= 0) return edge;
  return {
    initial: [setting(value)],
    drag(p) {
      // Project onto the stem in pixels, then recover the physical fraction
      // using the depths at its two stops (perspective is not linear).
      const t = clamp(((p.x - a.x) * x + (p.y - a.y) * y) / length2, 0, 1);
      return [setting(t * a.depth / (t * a.depth + (1 - t) * b.depth))];
    },
  };
}

function turn(
  hit: Contact, axis: 0 | 1 | 2, step: number, value: number,
  min: number, max: number, setting: (value: number) => Actuation,
): Outcome {
  // Clockwise viewed from the seat (key), clockwise viewed from above
  // (fuel), or exposed aft rim down (trim).
  const hub = axis === 0 ? 0.02 : 0.003;
  function polar([x, y, z]: Local) {
    const [a, b] = axis === 2 ? [x, y] : axis === 1 ? [x, -z] : [-y, z];
    return Math.hypot(a, b) < hub ? null : { a, b, angle: Math.atan2(a, b) };
  }
  type Point = NonNullable<ReturnType<typeof polar>>;
  function crossesHub(from: Point, to: Point) {
    // A fast stroke can cross the axis between pointer samples. Measure
    // the closest point on that chord before inferring a rotation.
    const x = to.a - from.a, y = to.b - from.b;
    const t = clamp(-(from.a * x + from.b * y) / (x * x + y * y || 1), 0, 1);
    return Math.hypot(from.a + x * t, from.b + y * t) < hub;
  }
  const initial = polar(hit.point);
  if (initial === null || !hit.plane(hit.screen(hit.point), axis)) return edge;
  let last: Point | null = initial;
  let position = value;
  return {
    initial: [setting(value)],
    drag(pixel) {
      const point = hit.plane(pixel, axis);
      const next = point && polar(point);
      if (next && last && !crossesHub(last, next)) {
        const delta = next.angle - last.angle;
        // A pointer may travel beyond the physical stop. Keep one detent
        // of over-travel so a 90° sweep from RUN and back ends at RUN.
        position = clamp(position + Math.atan2(Math.sin(delta), Math.cos(delta)) / (step * rad), min - 1, max + 1);
      }
      last = next;
      return [setting(detent(clamp(position, min, max)))];
    },
  };
}

export function grip(hit: Contact, c: PhysicalControls, assisted: boolean, canStart = true): Outcome {
  const { control, point: [x, y, z] } = hit;
  switch (control) {
    case "fixed": return { unavailable: "Fixed part. Change the viewing angle to reach past it." };
    case "transmit": return first(hold("transmit"));
    case "leftPedal":
    case "rightPedal": return first(y >= 0.025 ? hold("brake") : hold("rudder", control === "leftPedal" ? -1 : 1));
    case "yoke": {
      if (assisted) return { unavailable: "Yoke held by assist. Take the yoke to move it." };
      const center = hit.screen(hit.point);
      const pulled = hit.screen([x, y, z + 0.06]);
      const travel = clamp(Math.hypot(pulled.x - center.x, pulled.y - center.y), 42, 120);
      const axes = (p: Pixel) => [
        hold("pitch", clamp((p.y - center.y) / travel, -1, 1)),
        hold("roll", clamp((p.x - center.x) / travel, -1, 1)),
      ];
      return { initial: axes(center), drag: axes };
    }
    case "battery": case "alternator": case "avionics": return rocker(hit, control);
    case "ignition": {
      if (c.ignition === "start") return { unavailable: "Key held at Start. Release it before turning again." };
      return turn(hit, 2, 45, c.ignition === "off" ? -1 : 0, -1, canStart ? 1 : 0,
        n => n === 1 ? hold("start") : { kind: "set", control, value: n < 0 ? "off" : "run" });
    }
    case "fuelValve": return turn(hit, 1, 90, +c.fuelValve, 0, 1,
      n => ({ kind: "set", control, value: !!n }));
    case "trim": return turn(hit, 0, 15, c.trim * 24, -24, 24,
      n => ({ kind: "set", control, value: n / 24 }));
    case "throttle": return slide(hit, c.throttle, [0, 0, -0.08],
      n => ({ kind: "set", control, value: n }));
    case "mixture": return slide(hit, +(c.mixture === "run"), [0, 0, -0.08],
      n => ({ kind: "set", control, value: n < 0.5 ? "cutoff" : "run" }));
    case "parkingBrake": return slide(hit, +c.parkingBrake, [0, 0, 0.03],
      n => ({ kind: "set", control, value: n >= 0.5 }));
    case "flapsDeg": return slide(hit, c.flapsDeg / 20, [0, -0.04, 0],
      n => ({ kind: "set", control, value: n < 0.25 ? 0 : n < 0.75 ? 10 : 20 }));
  }
}
