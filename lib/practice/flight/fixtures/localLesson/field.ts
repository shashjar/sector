import { freeze } from "./freeze";

// Original geometry, docs/product/flight/field.md. East/north in meters,
// bearings clockwise from true north. Rectangles [west, south, east, north].
export type Point = readonly [eastM: number, northM: number];
const points = {
  park: [-600, -260], west: [-70, -260], clear: [70, -260], east: [280, -260],
  corner: [860, -260], runup: [880, -150], c: [300, -70], b: [880, -70],
  far: [880, 100], line27: [860, 0], rollout: [650, 0], delta: [-230, 0], echo: [-580, 0],
  dClear: [-250, -80], eClear: [-600, -80], dJoin: [-270, -140], eJoin: [-620, -140],
} as const satisfies Record<string, Point>;

export type Place = keyof typeof points;
export type Link = Readonly<{
  from: Place;
  to: Place;
  via: "A" | "B" | "C" | "D" | "E" | "F" | "27";
  // Straight between turns. Each bend is the short arc from entry to exit.
  turns: readonly (readonly [entry: Point, center: Point, exit: Point])[];
}>;

// Physical options only. In particular x27 is outside every taxi instruction.
const links = {
  a1: { from: "park", to: "west", via: "A", turns: [] },
  x18: { from: "west", to: "clear", via: "A", turns: [] },
  fork: { from: "clear", to: "east", via: "A", turns: [] },
  c1: { from: "east", to: "c", via: "C", turns: [[points.east, [280, -240], [300, -240]]] },
  a2: { from: "east", to: "corner", via: "A", turns: [] },
  b1: { from: "corner", to: "b", via: "B", turns: [[points.corner, [860, -240], [880, -240]]] },
  x27: { from: "b", to: "far", via: "B", turns: [] },
  line27: { from: "b", to: "line27", via: "B", turns: [[[880, -20], [860, -20], points.line27]] },
  roll: { from: "rollout", to: "delta", via: "27", turns: [] },
  missDelta: { from: "delta", to: "echo", via: "27", turns: [] },
  d27: { from: "delta", to: "dClear", via: "D", turns: [[points.delta, [-230, -20], [-250, -20]]] },
  e27: { from: "echo", to: "eClear", via: "E", turns: [[points.echo, [-580, -20], [-600, -20]]] },
  dF: { from: "dClear", to: "dJoin", via: "F", turns: [[[-250, -120], [-270, -120], points.dJoin]] },
  eF: { from: "eClear", to: "eJoin", via: "F", turns: [[[-600, -120], [-620, -120], points.eJoin]] },
  fDE: { from: "dJoin", to: "eJoin", via: "F", turns: [] },
  fHome: { from: "eJoin", to: "park", via: "F", turns: [
    [[-720, -140], [-720, -160], [-740, -160]], [[-740, -240], [-720, -240], [-720, -260]],
  ] },
} as const satisfies Record<string, Link>;
export type LinkId = keyof typeof links;

export const field = freeze({
  id: "alder-bend", revision: 1, elevationFtMsl: 100, variationEastDeg: 3,
  points, links, taxiwayWidthM: 16, turnRadiusM: 20, runupPad: [856, -190, 904, -120],
  strips: {
    p27: { widthM: 30, protected: [-960, -60, 960, 60], ends: [
      { runway: "09", threshold: [-900, 0], courseTrueDeg: 90 },
      { runway: "27", threshold: [900, 0], courseTrueDeg: 270 },
    ] },
    p18: { widthM: 24, protected: [-60, -660, 60, 660], ends: [
      { runway: "18", threshold: [0, 600], courseTrueDeg: 180 },
      { runway: "36", threshold: [0, -600], courseTrueDeg: 0 },
    ] },
  },
  holds: {
    a18w: { line: [-60, -260], sign: [-60, -246], facingTrueDeg: 270 },
    a18e: { line: [60, -260], sign: [60, -274], facingTrueDeg: 90 },
    b27: { line: [880, -60], sign: [866, -60], facingTrueDeg: 180 },
    b09: { line: [880, 60], sign: [894, 60], facingTrueDeg: 0 },
    c27: { line: [300, -60], sign: [286, -60], facingTrueDeg: 180 },
    d27: { line: [-250, -60], sign: [-264, -60], facingTrueDeg: 180 },
    e27: { line: [-600, -60], sign: [-614, -60], facingTrueDeg: 180 },
  },
  signs: {
    centerHeightM: 0.85, widthM: 4, letterHeightM: 0.7, candidateRangeM: 45,
    C: { point: [255, -246], facingTrueDeg: 270 }, B: { point: [835, -246], facingTrueDeg: 270 },
    D: { point: [-185, -24], facingTrueDeg: 90 }, E: { point: [-535, -24], facingTrueDeg: 90 },
  },
  pattern: { runway: "27", turn: "left", altitudeFtMsl: 1100, midpoint: [0, -1852], abeam: [900, -1852], final: [3700, 0] },
  landmarks: { bridge: [-9260, 0], dam: [-14816, -11112], quarry: [-5556, -7408], windsock: [180, -160] },
  hangar: { bounds: [-520, -360, -460, -300], heightM: 8 }, shedMarker: [-360, -380, 4],
  ridge: { center: [-24076, -9260], radiusM: 1852, peakFtMsl: 1000 },
  practice: { bounds: [-22224, -14816, -11112, -3704], altitudeFtMsl: [2000, 4500] },
  shelf: { bounds: [-22224, -11112, -18520, -3704], altitudeFtMsl: [3500, 4500] },
});
