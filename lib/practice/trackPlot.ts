import type { LonLat } from "../airspace";
import { measure, measurementGeometry } from "../measure";
import type { Leg, Sample, Track } from "./debrief";

export const width = 640;
export const height = 340;
const padding = 33;

interface Pixel {
  x: number;
  y: number;
}

/** North up at the first sample. An azimuthal equidistant sketch handles
 * short flights across the date line without querying an external map. */
export function trackPlot(samples: Sample[], track: Track, legs: Leg[]) {
  const origin = samples[0].position;
  let left = 0, right = 0, top = 0, bottom = 0;
  let ambiguous = false;
  function project(position: LonLat) {
    const { miles, degreesTrue } = measure(origin, position);
    if (degreesTrue === null && miles > 0.001) ambiguous = true;
    const angle = (degreesTrue ?? 0) * Math.PI / 180;
    const x = miles * Math.sin(angle);
    const y = -miles * Math.cos(angle);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    return { x, y };
  }

  const points = samples.map((sample) => project(sample.position));
  const arcs = legs.map(({ from, to }) => {
    const path = measurementGeometry([from.position, to.position]).features[2]?.geometry;
    return path?.type === "LineString" ? path.coordinates.map(([x, y]) => project([x, y])) : [];
  });
  // Projection is undefined at the antipode. Keep all non-graphical tools.
  if (ambiguous) return null;
  const scale = Math.min((width - padding * 2) / (right - left), (height - padding * 2) / (bottom - top), 5000);
  function pixel(point: Pixel) {
    return {
      x: width / 2 + (point.x - (left + right) / 2) * scale,
      y: height / 2 + (point.y - (top + bottom) / 2) * scale,
    };
  }
  const pixels = points.map(pixel);
  const path = pixels.map(({ x, y }, i) => {
    const move = i === 0 || track.breaks[i];
    // Give isolated samples a round cap instead of losing them entirely.
    return (move ? "M" : "L") + x.toFixed(2) + " " + y.toFixed(2) + (move ? "l0 0" : "");
  }).join("");
  const planned = arcs.map((arc) => arc.map(pixel));
  const plan = planned.map((arc) => arc.map(({ x, y }, i) => (i ? "L" : "M") + x.toFixed(2) + " " + y.toFixed(2)).join("")).join("");
  const checkpoints = planned.length ? [...planned.map((arc) => arc[0]), planned.at(-1)!.at(-1)!] : [];
  const gaps = track.gaps.map((i) => {
    const { x, y } = pixels[i];
    return `M${x.toFixed(2)} ${y.toFixed(2)}m0 -7l7 7 -7 7 -7 -7Z`;
  }).join("");
  return { pixels, path, plan, checkpoints, gaps };
}

export function nearestPixel(pixels: Pixel[], target: Pixel) {
  let best = 0;
  let distance = Infinity;
  for (const [index, { x, y }] of pixels.entries()) {
    const d = (x - target.x) ** 2 + (y - target.y) ** 2;
    if (d < distance) {
      best = index;
      distance = d;
    }
  }
  return best;
}
