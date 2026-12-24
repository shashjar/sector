import { Box3 } from "three";
import { copperField, globalPoint, origin } from "@/lib/practice/flight/crossCountry/copper/field";
import { sites } from "@/lib/practice/flight/crossCountry/navigation";
import { field, type Point } from "@/lib/practice/flight/fixtures/localLesson";
import { worldPoint, type Position } from "@/lib/practice/flight/projection";
import type { Region } from "../outside/Region";
import type { Faces } from "../outside/faces";
import { holdMarking, runway, type Ground, type Strip } from "../outside/ground";
import { building, seeded } from "../outside/terrain";

const { strip, landmarks, hangar, lima } = copperField;
const translateEnd = (end: typeof strip.ends[number]) => ({ ...end, threshold: globalPoint(end.threshold) });
const main: Strip = {
  widthM: strip.widthM, ends: [translateEnd(strip.ends[0]), translateEnd(strip.ends[1])],
};
const sock = globalPoint(landmarks.windsock);
const lake = globalPoint(landmarks.lake.center);
const [x, y] = origin;
const { viaduct, mill, southFork } = sites;
const { heightM, bounds: [west, south, east, north] } = hangar;
const roof = [x + west, y + south, x + east, y + north] as const;

// A single physical exit. Use the same tangent points as the surface
// model and a smooth westbound turn onto the southbound straight.
export function limaPath(): Point[] {
  const [cx, cy] = lima.center;
  const arc = Array.from({ length: 17 }, (_, i) => {
    const t = i * Math.PI / 32;
    return globalPoint([cx - lima.radiusM * Math.sin(t), cy + lima.radiusM * Math.cos(t)]);
  });
  return [...arc, globalPoint(lima.stand)];
}

function copper(g: Ground, objects: Faces) {
  const [w, s, e, n] = copperField.apron;
  g.rect(0x97a35d, x - 1120, y - 360, x + 1120, y + 250);
  const path = limaPath();
  g.stripe(0x666c6e, lima.widthM, path, 0, true);
  g.rect(0x969793, x + w, y + s, x + e, y + n);
  for (let a = w + 6; a < e; a += 9) g.rect(0x727876, x + a, y + s, x + a + .06, y + n);
  for (let b = s + 4; b < n; b += 9) g.rect(0x727876, x + w, y + b, x + e, y + b + .06);
  runway(g, main);
  for (const [color, size] of [[0x30373a, .32], [0xffc62e, .16]]) g.stripe(color, size, path, 0, true);
  const [a, b] = globalPoint(lima.stand);
  g.rect(0xffc62e, a - 2.2, b - .10, a + 2.2, b + .10);
  holdMarking(g, globalPoint(lima.hold), 180, lima.widthM);
  building(objects, roof, heightM);
  // A pair of broad blue doors facing the stand. Solids are drawn once
  // into the same scene and indexed with the Alder hangar for sight tests.
  for (const dx of [-30, 0]) {
    const c = a + dx, d = y + north + .1;
    objects.face(0x30516d, [c, d, 0], [c + 28, d, 0], [c + 28, d, 8], [c, d, 8]);
  }
  const [ex, ey] = sock;
  building(objects, [ex - .07, ey - .07, ex + .07, ey + .07], 6);
  for (const sign of [lima.exitSign, lima.runwaySign]) {
    const [px, py] = globalPoint(sign.point);
    building(objects, [px - .10, py - .10, px + .10, py + .10], .44);
  }
}

function terrain(g: Ground, objects: Faces) {
  const roll = seeded(123);
  const colors = [0x878e5a, 0xa09463, 0x758352, 0x959968, 0x6c8158];
  // The existing farmland ends north of South Fork. Continue it through
  // the alternate without painting over the dam or the Alder landmarks.
  for (let n = -43500; n < -16500; n += 900) {
    for (let e = -23500; e < 1000;) {
      const width = 450 + roll() * 820;
      g.rect(colors[Math.floor(roll() * colors.length)], e, n, e + width - 8, n + 892);
      e += width;
    }
  }
  const [vx, vy] = viaduct.point;
  g.stripe(0x4f7960, 420, [[vx - 350, vy + 2500], [vx + 120, vy + 900], [vx, vy], [vx - 90, vy - 820], [vx + 310, vy - 2100]]);
  g.stripe(0x827765, 22, [[vx - 2300, vy + 440], [vx - 470, vy], [vx + 470, vy], [vx + 2500, vy - 760]]);
  // Long high crossing on a row of evenly spaced piers.
  for (let dx = -450; dx <= 450; dx += 90) building(objects, [vx + dx - 5, vy - 12, vx + dx + 5, vy + 12], 30);
  objects.face(0x9c988d, [vx - 470, vy - 16, 34], [vx + 470, vy - 16, 34],
    [vx + 470, vy + 16, 34], [vx - 470, vy + 16, 34]);
  for (const side of [-16, 16]) {
    const edge = vy + side;
    objects.face(0xe4d8b7, [vx - 470, edge, 27], [vx + 470, edge, 27], [vx + 470, edge, 34], [vx - 470, edge, 34]);
  }

  const [fx, fy] = southFork.point;
  const arms: Point[][] = [
    [[fx + 1800, fy + 6000], [fx + 1350, fy + 3300], [fx - 180, fy + 1460], [fx, fy]],
    [[fx, fy], [fx - 1870, fy - 1360], [fx - 5000, fy - 1870]],
    [[fx, fy], [fx + 2580, fy - 870], [fx + 5150, fy - 3890], lake],
  ];
  for (const arm of arms) g.stripe(0x426f85, 245, arm);
  const [r, h] = landmarks.lake.radii;
  for (const [margin, color] of [[72, 0xbeb186], [0, 0x407e9c]]) {
    const oval = Array.from({ length: 48 }, (_, i): Position => {
      const a = i * Math.PI / 24;
      return [lake[0] + (r + margin) * Math.cos(a), lake[1] + (h + margin) * Math.sin(a), 0];
    });
    g.face(color, ...oval);
  }

  const [mx, my] = mill.point;
  g.rect(0xb3a690, mx - 280, my - 150, mx + 286, my + 150);
  building(objects, [mx - 144, my - 64, mx + 144, my + 68], 18);
  objects.face(0x995347, [mx - 144, my - 64, 18.2], [mx + 144, my - 64, 18.2],
    [mx + 144, my + 68, 18.2], [mx - 144, my + 68, 18.2]);
  for (const dx of [-202, 202]) building(objects, [mx + dx - 26, my - 26, mx + dx + 26, my + 26], 52);
  copper(g, objects);
}

const signHeight = field.signs.centerHeightM;
export const region: Region = {
  paint: terrain,
  strips: [main], socks: [sock],
  walls: [new Box3(worldPoint([x + west, y + north, 0]), worldPoint([x + east, y + south, heightM]))],
  signs: [
    { point: globalPoint(lima.exitSign.point), facingTrueDeg: lima.exitSign.facingTrueDeg, label: "L" },
    { point: globalPoint(lima.runwaySign.point), facingTrueDeg: lima.runwaySign.facingTrueDeg, label: "9-27" },
  ],
  cues: [
    [[...viaduct.point, 32], 940, 34, "a long raised crossing on pale piers", "Viaduct"],
    [[...southFork.point, 0], 1120, 0, "three arms of a river", "South Fork"],
    [[...lake, 0], 3460, 0, "a wide oval lake", "Lake"],
    [[...mill.point, 18], 455, 52, "a long red roof between two towers", "Mill"],
    [[...sock, 6], 1, 1, "a striped fabric cone", "Windsock"],
    [[x + west, y + north, 5], 80, heightM, "a low building with blue doors", "Hangar", 0],
    [[...globalPoint(lima.hold), 0], 1.2, 0, "yellow stripes across the pavement", "Runway holding position marking"],
    [[...globalPoint(lima.exitSign.point), signHeight], field.signs.widthM, 1, "a yellow sign", "Taxiway L", 90],
    [[...globalPoint(lima.runwaySign.point), signHeight], field.signs.widthM, 1, "a red sign", "Runway holding position sign", 180],
    [[...main.ends[0].threshold, 0], main.widthM, 0, "the end of a paved strip", "Runway 9 threshold"],
    [[...main.ends[1].threshold, 0], main.widthM, 0, "the end of a paved strip", "Runway 27 threshold"],
  ],
};
