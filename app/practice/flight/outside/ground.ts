import { field, type Link, type Point } from "@/lib/practice/flight/fixtures/localLesson";
import { worldPoint } from "@/lib/practice/flight/projection";
import { Faces } from "./faces";

const asphalt = 0x535a60, taxi = 0x666c6e, paint = 0xf4f3e9, yellow = 0xffc62e;
const groundPoint = ([e, n]: Point) => [e, n, 0] as const;

// Coplanar features are a single ordered paint pass. No altitude offsets,
// sorting by aircraft distance or floating bands at shallow angles.
export class Ground extends Faces {
  constructor() { super(worldPoint); }

  rect(color: number, x1: number, y1: number, x2: number, y2: number) {
    this.face(color, [x1, y1, 0], [x2, y1, 0], [x2, y2, 0], [x1, y2, 0]);
  }

  stripe(color: number, width: number, path: readonly Point[], offset = 0, cardinalEnds = false) {
    let left, right;
    for (const [index, [x, y]] of path.entries()) {
      const a = path[index - 1] ?? path[index], b = path[index + 1] ?? path[index];
      let heading = Math.atan2(b[1] - a[1], b[0] - a[0]);
      if (cardinalEnds && (index === 0 || index === path.length - 1)) {
        heading = Math.round(heading / (Math.PI / 2)) * Math.PI / 2;
      }
      const edge = (d: number) => groundPoint([x - d * Math.sin(heading), y + d * Math.cos(heading)]);
      const l = edge(offset + width / 2), r = edge(offset - width / 2);
      if (left && right) this.face(color, left, right, r, l);
      left = l;
      right = r;
    }
  }
}

// Keep shared tangent points once, including bends at the ends of a link.
export function pathOf(link: Link): Point[] {
  const path: Point[] = [field.points[link.from]];
  const append = (point: Point) => {
    const last = path[path.length - 1];
    if (point[0] !== last[0] || point[1] !== last[1]) path.push(point);
  };
  for (const [start, [x, y], end] of link.turns) {
    const a = Math.atan2(start[1] - y, start[0] - x);
    const b = Math.atan2(end[1] - y, end[0] - x);
    const turn = Math.atan2(Math.sin(b - a), Math.cos(b - a));
    append(start);
    for (let i = 1; i < 32; i++) {
      const angle = a + turn * i / 32;
      path.push([x + field.turnRadiusM * Math.cos(angle), y + field.turnRadiusM * Math.sin(angle)]);
    }
    append(end);
  }
  append(field.points[link.to]);
  return path;
}

function holdMarkings(g: Ground) {
  const half = field.taxiwayWidthM / 2;
  for (const { line: [x, y], facingTrueDeg } of Object.values(field.holds)) {
    const angle = facingTrueDeg * Math.PI / 180;
    const at = (side: number, ahead: number): Point => [
      x - Math.cos(angle) * side - Math.sin(angle) * ahead,
      y + Math.sin(angle) * side - Math.cos(angle) * ahead,
    ];
    const across = (d: number) => [at(-half, d), at(half, d)];
    g.stripe(0x282e32, 1.4, across(0));
    // Two solid yellow lines face the approach to the protected area.
    for (const d of [0.15, 0.45]) {
      g.stripe(yellow, 0.15, across(-d));
      for (let n = -7.8; n < half; n += 1.8) {
        g.stripe(yellow, 0.15, [at(n, d), at(Math.min(half, n + 0.9), d)]);
      }
    }
  }
}

// Original block digits. Internal "09" is displayed as 9 in this US fixture.
const glyphs: Record<string, readonly (readonly Point[])[]> = {
  1: [[[0.18, 0.82], [0.5, 1], [0.5, 0]], [[0.12, 0], [0.88, 0]]],
  2: [[[0, 0.7], [0, 1], [1, 1], [1, 0.61], [0, 0.39], [0, 0], [1, 0]]],
  3: [[[0, 1], [1, 1], [1, 0], [0, 0]], [[0.25, 0.5], [1, 0.5]]],
  6: [[[1, 1], [0, 1], [0, 0], [1, 0], [1, 0.5], [0, 0.5]]],
  7: [[[0, 1], [1, 1], [0.35, 0]]],
  8: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]], [[0, 0.5], [1, 0.5]]],
  9: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0.5], [1, 0.5]]],
};

function runway(g: Ground, strip: typeof field.strips[keyof typeof field.strips]) {
  const [first, last] = strip.ends;
  const length = Math.hypot(first.threshold[0] - last.threshold[0], first.threshold[1] - last.threshold[1]);
  const half = strip.widthM / 2;
  const full = [first.threshold, last.threshold];
  g.stripe(asphalt, strip.widthM, full);
  for (const side of [-1, 1]) g.stripe(paint, 0.36, full, (half - 0.38) * side);
  for (const { runway, threshold: [x, y], courseTrueDeg } of strip.ends) {
    const angle = courseTrueDeg * Math.PI / 180;
    const at = (side: number, ahead: number): Point => [
      x + Math.cos(angle) * side + Math.sin(angle) * ahead,
      y - Math.sin(angle) * side + Math.cos(angle) * ahead,
    ];
    const parallel = (color: number, side: number, start: number, end: number, width: number) =>
      g.stripe(color, width, [at(side, start), at(side, end)]);
    for (const side of [-1, 1]) {
      for (let i = 0; i < (half === 15 ? 4 : 3); i++) {
        parallel(paint, side * (2.6 + i * 3.25), 6, 51, 1.65);
      }
      if (half === 15) parallel(paint, side * 8, 305, 348, 4.2);
      // Short feathered rubber deposits beneath the main wheels.
      for (let i = 0; i < 19; i++) {
        const start = 185 + (i * 53) % 124;
        parallel(i % 3 ? 0x464e55 : 0x4c535b, side * (0.8 + i * 0.105), start, start + 120, 0.095);
      }
    }
    for (let d = 95; d < length / 2 - 36; d += 60) parallel(paint, 0, d, d + 36, 0.55);
    const digits = String(Number(runway));
    [...digits].forEach((digit, i) => {
      const center = (i - (digits.length - 1) / 2) * 8.4;
      for (const stroke of glyphs[digit]) {
        const path = stroke.map(([r, d]) => at(center + (r - 0.5) * 4.5, 63 + d * 16));
        // Square corners on the broad stripe require overlapping segment ends.
        for (let j = 1; j < path.length; j++) {
          const [a, b] = [path[j - 1], path[j]];
          g.stripe(paint, 1.55, [a, b]);
        }
        for (const [e, n] of path) g.rect(paint, e - 0.77, n - 0.77, e + 0.77, n + 0.77);
      }
    });
  }
}

export function paintField(g: Ground) {
  const pavement = Object.values(field.links).filter(link => link.via !== "27").map(pathOf);
  const [cx, cy] = field.points.c;
  pavement.push([[cx, cy], [cx, -field.strips.p27.widthM / 2]]);
  for (const path of pavement) g.stripe(taxi, field.taxiwayWidthM, path, 0, true);
  g.rect(taxi, ...field.runupPad);
  g.rect(0x9e9f99, -672, -304, -448, -232);
  for (let x = -668; x < -448; x += 8) g.rect(0x6c716e, x, -304, x + 0.036, -232);
  for (let y = -300; y < -232; y += 8) g.rect(0x787c75, -672, y, -448, y + 0.045);

  for (const path of pavement) g.stripe(0x393d3b, 0.3, path, 0, true);
  for (const path of pavement) g.stripe(yellow, 0.16, path, 0, true);
  holdMarkings(g);
  runway(g, field.strips.p18);
  runway(g, field.strips.p27);
}
