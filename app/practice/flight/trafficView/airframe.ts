import { trainer } from "@/lib/practice/flight/fixtures/localLesson";
import { DoubleSide, Mesh, MeshBasicMaterial } from "three";
import { cabinPoint, type Body } from "@/lib/practice/flight/projection";
import { Faces } from "../outside/faces";

// Original high-wing trainer at actual scale. Local forward, right and up
// in meters from the seat datum. Both targets share a single unmarked mesh.
export function airframe() {
  const g = new Faces(cabinPoint);
  const paint = 0xf8f2db, side = 0xd4d4c9, shade = 0x717984, stripe = 0x98341e;
  const glass = 0x273b45, tire = 0x1c2024;
  const { halfSpanM: tip, tailM } = trainer;
  type Section = [number, number, number, number];
  const hoops: Section[] = [
    [1.76, .25, .94, 1.28], [1.25, .48, .70, 1.40], [.61, .56, .55, 1.49],
    [.24, .6, .52, 2], [-1.02, .61, .53, 1.98], [-1.75, .5, .64, 1.57],
    [-4.85, .16, .98, 1.34], [-tailM, .055, 1.08, 1.23],
  ];
  for (let i = 1; i < hoops.length; i++) {
    const section = ([f, r, b, t]: Section): Body[] => [
      [f, -r * .7, t], [f, r * .7, t], [f, r, b + .63 * (t - b)], [f, r, b + .36 * (t - b)],
      [f, r * .65, b], [f, -r * .65, b], [f, -r, b + .36 * (t - b)], [f, -r, b + .63 * (t - b)],
    ];
    const a = section(hoops[i - 1]), b = section(hoops[i]);
    const window = i >= 3 && i <= 5;
    const palette = [i === 3 ? glass : paint, window ? glass : side, stripe, side, shade, side, stripe, window ? glass : side];
    if (i === 1) g.face(shade, ...a);
    if (i === hoops.length - 1) g.face(stripe, ...b);
    a.forEach((point, j) => g.face(palette[j], point, b[j], b[(j + 1) % 8], a[(j + 1) % 8]));
  }
  for (const s of [-1, 1]) {
    const wing = (f: number, r: number, u: number): Body => [f, s * r, u + r * .023];
    for (const [a, b, color] of [[0, 4.6, paint], [4.6, 4.85, stripe], [4.85, tip, paint]]) {
      const root = a < 4 ? .6 : a < 4.8 ? .38 : .34;
      const end = b < 4.8 ? .38 : b < 5 ? .34 : .25;
      g.face(color, wing(root, a, 2.09), wing(end, b, 2.09), wing(-.95, b, 2.03), wing(-.95, a, 2.03));
      g.face(shade, wing(root, a, 1.95), wing(end, b, 1.95), wing(-.95, b, 2.03), wing(-.95, a, 2.03));
      g.face(color === paint ? side : stripe, wing(root, a, 1.95), wing(root, a, 2.09), wing(end, b, 2.09), wing(end, b, 1.95));
    }
    g.face(stripe, wing(.25, tip, 1.95), wing(.25, tip, 2.09), wing(-.95, tip, 2.03));
    g.face(shade, wing(-.95, .56, 2.03), wing(-.95, tip, 2.03), wing(-.95, tip, 1.99), wing(-.95, .56, 1.99));
    g.face(shade, [-.18, s * .48, .66], [-.18, s * .48, .75], wing(.02, 3.64, 2), wing(.02, 3.47, 2));
    g.face(stripe, [-4.63, 0, 1.24], [-5.2, s * 1.82, 1.24], [-tailM, s * 1.78, 1.21], [-tailM, 0, 1.21]);
    g.face(side, [-4.63, 0, 1.24], [-4.67, 0, 1.14], [-5.22, s * 1.82, 1.15], [-5.2, s * 1.82, 1.24]);
    g.face(stripe, [-tailM, s * 1.78, 1.21], [-tailM, 0, 1.21], [-tailM, 0, 1.12], [-tailM, s * 1.78, 1.12]);
    g.face(stripe, [-4.6, s * .07, 1.22], [-5.52, s * .06, 2.64], [-6.09, s * .06, 2.64], [-tailM, s * .07, 1.22]);
    g.face(paint, [-5.29, s * .073, 2.18], [-5.43, s * .073, 2.41], [-6.10, s * .073, 2.41], [-6.12, s * .073, 2.18]);
    g.face(shade, [0, .36 * s, .64], [0, .55 * s, .64], [0, 1.15 * s, .21], [0, 1.04 * s, .21]);
    g.face(shade, [.08, .48 * s, .63], [-.08, .48 * s, .63], [-.08, 1.1 * s, .21], [.08, 1.1 * s, .21]);
    g.face(tire, [1.87, .02, 1.12], [1.86, s * .46, 1.12 + .66 * s],
      [1.86, s * .55, 1.12 + .62 * s], [1.87, .11, 1.1]);
  }
  // Rear glazing and a center mullion on the inclined aft bulkhead.
  for (const s of [-1, 1]) {
    g.face(glass, [-1.13, .025 * s, 1.927], [-1.13, .385 * s, 1.927],
      [-1.63, .322 * s, 1.646], [-1.63, .025 * s, 1.646]);
  }
  g.face(side, [-4.6, -.07, 1.22], [-5.52, -.06, 2.64], [-5.52, .06, 2.64], [-4.6, .07, 1.22]);
  g.face(stripe, [-tailM, -.07, 1.22], [-6.09, -.06, 2.64], [-6.09, .06, 2.64], [-tailM, .07, 1.22]);
  g.face(shade, [1.4, -.05, .91], [1.4, .05, .91], [1.6, .05, .19], [1.6, -.05, .19]);
  for (const [f, r] of [...trainer.mains, trainer.noseWheel]) {
    const radius = f ? .17 : .22;
    const rim = (offset: number) => Array.from({ length: 10 }, (_, i): Body => {
      const angle = i * Math.PI / 5;
      return [f + radius * Math.sin(angle), r + offset, radius * (1 - Math.cos(angle))];
    });
    const a = rim(.08), b = rim(-.08);
    g.face(tire, ...a);
    g.face(tire, ...b);
    a.forEach((p, i) => g.face(tire, p, a[(i + 1) % 10], b[(i + 1) % 10], b[i]));
  }
  return g.geometry();
}

// Tight ground contact under the wheels. Keep the pavement and paint
// legible through it. Neither an obstruction nor a separate sighting cue.
export function contactShadow() {
  const g = new Faces(cabinPoint);
  const patch = (f: number, r: number, length: number, width: number) => {
    g.face(0, ...Array.from({ length: 16 }, (_, i): Body => {
      const a = i * Math.PI / 8;
      return [f + length * Math.cos(a), r + width * Math.sin(a), 0];
    }));
  };
  patch(-.65, 0, 2.6, 1.28);
  for (const [f, r] of [...trainer.mains, trainer.noseWheel]) patch(f, r, .5, .28);
  return new Mesh(g.geometry(), new MeshBasicMaterial({
    side: DoubleSide, color: 0x09131d, transparent: true, opacity: .31, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }));
}
