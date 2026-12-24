import { field, type Point } from "@/lib/practice/flight/fixtures/localLesson";
import { worldPoint, type Position } from "@/lib/practice/flight/projection";
import { Faces } from "./faces";
import type { Ground } from "./ground";
import type { Region } from "./Region";

export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function building(solids: Faces, bounds: readonly [number, number, number, number], h: number) {
  const [l, b, r, t] = bounds;
  solids.face(0x89949a, [l, b, 0], [l, b, h], [r, b, h], [r, b, 0]);
  solids.face(0x69818d, [l, t, 0], [l, t, h], [r, t, h], [r, t, 0]);
  solids.face(0xc3c6bd, [l, t, 0], [l, t, h], [l, b, h], [l, b, 0]);
  solids.face(0x6e7982, [r, t, 0], [r, t, h], [r, b, h], [r, b, 0]);
  solids.face(0xd1d0c7, [l, t, h], [r, t, h], [r, b, h], [l, b, h]);
}

export function buildings(g: Ground) {
  const buildings = new Faces(worldPoint);
  const { bounds, heightM } = field.hangar;
  building(buildings, bounds, heightM);
  const [l, b, r, t] = bounds;
  g.face(0x696f6e, [l, t, 0], [r, t, 0], [r + 5, t + 4, 0], [l + 5, t + 4, 0]);
  g.face(0x535a59, [l, t, 0], [r, t, 0], [r + 0.5, t + 0.6, 0], [l + 0.5, t + 0.6, 0]);
  g.face(0x727955, [r, t, 0], [r, b, 0], [r + 5, b + 4, 0], [r + 5, t + 4, 0]);
  const panel = (color: number, x: number, w: number, z: number, h: number, depth: number) =>
    buildings.face(color, [x, t + depth, z], [x + w, t + depth, z], [x + w, t + depth, z + h], [x, t + depth, z + h]);
  panel(0x34495a, l, r - l, 7, 0.7, 0.03);
  for (let x = l + 2; x < r; x += 20) {
    panel(0x37495a, x, 16, 0, 6.8, 0.04);
    for (let j = 0; j < 8; j++) {
      panel(0x98a8ad, x + 0.2 + 1.96 * j, 1.9, 0.1, 6.5, 0.06);
      panel(0x496073, x + 0.32 + 1.96 * j, 1.65, 4.2, 0.9, 0.08);
    }
  }
  for (let y = b + 0.5; y < t; y += 1.1) {
    buildings.face(0x9fa8a8, [l - 0.02, y, 0], [l - 0.02, y + 0.09, 0], [l - 0.02, y + 0.09, 7.8], [l - 0.02, y, 7.8]);
  }
  const [x, y, h] = field.shedMarker;
  building(buildings, [x - 4, y - 6, x + 4, y], h);
  buildings.face(0xcc5d35, [x - 4, y, h], [x + 4, y, h], [x + 4, y, h + 0.25], [x - 4, y, h + 0.25]);
  return buildings.geometry();
}

function landmarks(g: Ground, solids: Faces) {
  const { bridge: [x, y], dam: [e, n], quarry: [qx, qy] } = field.landmarks;
  const river: Point[] = [[x - 2400, 18000], [x + 1400, 3200], [x - 210, 600], [x, y], [x + 190, -680],
    [x - 1500, -3600], [x - 220, -5200], [x - 1400, -8100], [e + 850, n + 240], [e, n]];
  g.stripe(0x526f5d, 365, river);
  g.stripe(0x426f85, 209, river);
  g.stripe(0x928d7a, 26, [[x - 5300, y - 410], [x - 500, y], [x + 300, y], [x + 6500, y + 1160]]);
  solids.face(0xb4b4a9, [x - 156, -18, 11], [x + 156, -18, 11], [x + 156, 18, 11], [x - 156, 18, 11]);
  for (const side of [-1, 1]) {
    const yy = side * 18;
    solids.face(0xab6342, [x - 156, yy, 7], [x + 156, yy, 7], [x + 156, yy, 17], [x - 156, yy, 17]);
    building(solids, [x + side * 82 - 3, -18, x + side * 82 + 3, 18], 61);
  }
  g.stripe(0x3c758c, 930, [[e, n], [e - 900, n - 670], [e - 2300, n - 500], [e - 3700, n - 2900]]);
  g.stripe(0x4c849a, 690, [[e - 2250, n - 670], [e - 1800, n - 2700]]);
  g.stripe(0xd0c7b9, 74, [[e - 340, n + 410], [e + 340, n - 410]]);
  const strata = [0xa3885b, 0xe3cb98, 0xbd986d, 0xe5d4b6, 0xb89c78, 0xf3dec1, 0x659292];
  strata.forEach((color, i) => {
    const r = 520 - i * 65;
    g.face(color, [qx + r, qy + 0.6 * r, 0], [qx - 0.6 * r, qy + r, 0], [qx - r, qy - 0.1 * r, 0],
      [qx - 0.7 * r, qy - 0.75 * r, 0], [qx, qy - r, 0], [qx + 0.9 * r, qy - 0.6 * r, 0]);
  });
  const { center: [cx, cy], radiusM, peakFtMsl } = field.ridge;
  const edge = (i: number): Position =>
    [cx + radiusM * Math.cos(i * Math.PI / 24), cy + radiusM * Math.sin(i * Math.PI / 24), 0];
  for (let i = 0; i < 48; i++) {
    solids.face([0x728268, 0x728268, 0x938968], edge(i), edge(i + 1), [cx, cy, (peakFtMsl - field.elevationFtMsl) * 0.3048]);
  }
}

// Reserved, low-detail farmland. Level outside the single fictional ridge.
export function landscape(g: Ground, region?: Region) {
  const solids = new Faces(worldPoint);
  const random = seeded(43);
  const greens = [0x7b8652, 0x7a8053, 0x919561, 0x969463, 0xb1a576, 0x8b945c, 0x89945b];
  g.rect(0x8e966b, -200000, -200000, 200000, 200000);
  for (let y = -15500; y < 7600;) {
    const h = 240 + random() * 800;
    for (let x = -18500; x < 8100;) {
      const w = 190 + random() * 740;
      g.rect(greens[Math.floor(random() * greens.length)], x, y, x + w - 6, y + h - 8);
      x += w;
    }
    y += h;
  }
  landmarks(g, solids);
  g.rect(0x95a165, -1100, -775, 1100, 775);
  for (let x = -1100; x < 1100; x += 38) g.rect(0x93a063, x, -775, x + 19, 775);
  // Broken shelter belts outside the protected surfaces. Cross the two
  // silhouettes at each trunk, so a small grove has volume in a turn.
  for (let i = 0; i < 98; i++) {
    const t = random() * Math.PI * 2;
    const cx = (1200 + random() * 610) * Math.cos(t);
    const cy = (865 + random() * 450) * Math.sin(t);
    const count = 3 + random() * 15;
    for (let j = 0; j < count; j++) {
      const x = cx + random() * 95, y = cy + random() * 75;
      if (Math.abs(y) < 145 || Math.abs(x) < 175) continue;
      const h = 6 + random() * 15, w = h * (0.32 + random() * 0.24);
      const color = [0x547c58, 0x7f8b42, 0x75894c, 0x516c3a][j % 4];
      const low = 0x344533;
      for (const side of [0, 1]) {
        const p = (r: number, z: number): Position => [x + side * r * w, y + (1 - side) * r * w, z * h];
        solids.face(0x575341, p(-0.06, 0), p(0.06, 0), p(0.07, 0.3), p(-0.07, 0.3));
        solids.face([low, low, low, color, color, color, color, low], p(-0.45, 0.22), p(0.53, 0.24),
          p(1, 0.45), p(0.81, 0.75), p(0.39, 0.94), p(-0.27, 1), p(-0.82, 0.79), p(-0.97, 0.43));
      }
      g.face(0x626f46, [x - w, y, 0], [x, y - w * 0.55, 0], [x + w, y, 0],
        [x + w * 1.9, y + w, 0], [x + w * 0.9, y + w * 1.45, 0], [x - w * 0.25, y + w, 0]);
    }
  }
  region?.paint(g, solids);
  return solids.geometry();
}
