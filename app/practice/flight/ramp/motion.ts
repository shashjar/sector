import { field, trainer } from "@/lib/practice/flight/fixtures/localLesson";
import { atWest } from "@/lib/practice/flight/parking/stand";
import type { SurfaceState } from "@/lib/practice/flight/surface";

// The last measured motion still matters after the clock stops.
export function speed(n: number, places: 1 | 2 = 2) {
  const minimum = places === 1 ? 0.1 : 0.01;
  return n > 0 && n < minimum ? "<" + minimum : n.toFixed(places);
}

const { holds, points, runupPad, taxiwayWidthM } = field;

// Chart references are perpendicular distances, not predictions or a
// navigator. They use only visible geometry and the measured footprint.
// A missed turn must not silently relabel the next one as the intended turn.
function range(m: number, label: string) {
  const value = Math.abs(m);
  return label + " · " + (value >= 100 ? value.toFixed(0) : value.toFixed(1)) + " m" + (m < 0 ? " past" : "");
}
const angle = Math.PI / 180;

export function motion(p: SurfaceState) {
  const { eastM: x, northM: y, headingTrueDeg } = p;
  const sin = Math.sin(headingTrueDeg * angle), cos = Math.cos(headingTrueDeg * angle);
  const east = x + (sin > 0 ? trainer.noseM : -trainer.tailM) * sin + trainer.halfSpanM * Math.abs(cos);
  const west = x - (sin > 0 ? trainer.tailM : -trainer.noseM) * sin - trainer.halfSpanM * Math.abs(cos);
  const north = y + (cos > 0 ? trainer.noseM : -trainer.tailM) * cos + trainer.halfSpanM * Math.abs(sin);
  const by = (a: number, b: number) => Math.abs(a - b) <= taxiwayWidthM / 2;
  const alpha = by(y, points.park[1]);
  const turn = (label: string, m: number) => ({ location: "Alpha", measure: range(m - x, label + " bend") });
  if (atWest(p)) return { location: "West ramp", measure: "Facing Alpha" };
  if (alpha && x < holds.a18w.line[0] && east < holds.a18w.line[0]) {
    return { location: "Alpha west", measure: range(holds.a18w.line[0] - east, "18 line") };
  }
  if (alpha && west <= holds.a18e.line[0] && east >= holds.a18w.line[0]) {
    return { location: "Alpha · 18", measure: range(holds.a18e.line[0] - west, "Tail to east line") };
  }
  if (alpha && west > holds.a18e.line[0] && x <= points.east[0] + 2) return turn("Charlie", points.east[0]);
  if (alpha && x > points.east[0] + 2 && x <= points.corner[0] + 2 && Math.abs(headingTrueDeg - 90) < 5) {
    return turn("Bravo", points.corner[0]);
  }
  const branch = by(x, points.b[0]) ? "Bravo" : by(x, points.c[0]) ? "Charlie" : null;
  if (branch && y >= points.park[1] + field.turnRadiusM - 1) {
    if (branch === "Bravo" && y < runupPad[1]) return { location: branch, measure: range(points.runup[1] - y, "Pad centre") };
    const pad = branch === "Bravo" && y <= runupPad[3];
    return { location: pad ? "Bravo · pad" : branch, measure: range(holds.b27.line[1] - north, "27 line") };
  }
  return { location: "On the field", measure: "E " + x.toFixed(0) + " · N " + y.toFixed(0) + " m" };
}
