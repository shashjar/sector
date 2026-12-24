// SEC-056 · outbound taxi only. No drawing, controller script or user
// choice enters the geometry. Both ends of each 50 ms interval count.
import { field, trainer, type Point } from "../fixtures/localLesson";
import { stepMs } from "../session";
import { surfaceAt, sweptBounds, type SurfaceState, type SurfaceSweep } from "../surface";

export type Bounds = ReturnType<typeof sweptBounds>;
export type Runway = "18" | "27";
export type Boundary = "a18w" | "a18e" | "b27" | "c27" | "p18" | "p27";
export type Contact = "clear" | "touch" | "inside" | "unknown";
export type Measurement = Readonly<{
  sweep: SurfaceSweep;
  from: SurfaceState;
  to: SurfaceState;
  before: Bounds;
  after: Bounds;
  extent: Bounds;
}>;

function bounds(corners: readonly Point[]): Bounds {
  const x = corners.map(p => p[0]), y = corners.map(p => p[1]);
  return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
}

// A box can overlap a runway corner without the airplane touching it.
// When one axis lies wholly inside the strip, the other projection
// suffices, including any turn extremum between endpoint samples.
export function contact(box: Bounds, runway: Runway): Contact {
  const [x0, y0, x1, y1] = field.strips[runway === "18" ? "p18" : "p27"].protected;
  const [w, s, e, n] = box;
  if (!box.every(Number.isFinite) || e < w || n < s) return "unknown";
  const depth = Math.min(e - x0, x1 - w, n - y0, y1 - s);
  if (depth < -1e-8) return "clear";
  if ((s < y0 || n > y1) && (w < x0 || e > x1)) return "unknown";
  if (depth === 0) return "touch";
  // The error allowance may withhold an answer. It never clears a line.
  return depth > 1e-8 ? "inside" : "unknown";
}

export function onTaxiway(box: Bounds, way: "A" | "B" | "C") {
  const axis = way === "A" ? 1 : 0;
  const center = field.points[way === "A" ? "west" : way === "B" ? "b" : "c"][axis];
  return box[axis] >= center - field.taxiwayWidthM / 2 && box[axis + 2] <= center + field.taxiwayWidthM / 2;
}

export function boundary(sample: Measurement, runway: Runway): Boundary {
  if (runway === "18") {
    if (!onTaxiway(sample.extent, "A")) return "p18";
    return sample.from.eastM < 0 ? "a18w" : "a18e";
  }
  return onTaxiway(sample.extent, "B") ? "b27" : onTaxiway(sample.extent, "C") ? "c27" : "p27";
}

function connects(previous: SurfaceState, sweep: SurfaceSweep) {
  const pose = sweep?.start;
  if (!pose || pose.eastM !== previous.eastM || pose.northM !== previous.northM
    || pose.headingTrueDeg !== previous.headingTrueDeg || pose.speedMps !== previous.speedMps
    || pose.pitchDeg !== 0 || previous.pitchDeg !== 0 || typeof pose.parkingBrake !== "boolean") return false;
  const { durationSec, movingSec, accelerationMps2: a, distanceM, curvatureRadPerM: k } = sweep;
  const { speedMps: v, headingTrueDeg: h } = pose;
  const limits = trainer.surface;
  const drag = limits.coastMps2 + (pose.parkingBrake ? limits.brakeMps2 : 0);
  if (![v, h, pose.eastM, pose.northM, durationSec, movingSec, a, distanceM, k, sweep.nosewheelDeg].every(Number.isFinite)
    || v < 0 || v > trainer.surface.maxMps || h < 0 || h >= 360 || sweep.pitchRateDegPerSec !== 0
    || durationSec <= 0 || durationSec > stepMs / 1000 || distanceM < 0
    || Math.abs(k) > 1 / Math.max(field.turnRadiusM, v ** 2 / limits.lateralMps2)
    || a < -(limits.coastMps2 + limits.brakeMps2) - 1e-12 || a > limits.fullDriveMps2 - drag + 1e-12) return false;
  const moving = a < 0 ? Math.min(durationSec, -v / a) : v > 0 || a > 0 ? durationSec : 0;
  return Math.abs(movingSec - moving) <= 1e-12 && Math.abs(distanceM - (v + a * moving / 2) * moving) <= 1e-12;
}

/** Consume only the physical model's contiguous sweep(s) for one tick.
 * A turn can finish partway through, followed by a straight remainder. */
export function measureTick(previous: SurfaceState, pieces: readonly SurfaceSweep[]): Measurement[] | null {
  if (!Array.isArray(pieces) || !pieces.length || pieces.length > 2) return null;
  const samples: Measurement[] = [];
  let seconds = 0;
  for (const sweep of pieces) {
    if (!connects(previous, sweep)) return null;
    const start = surfaceAt(sweep, 0);
    const end = surfaceAt(sweep, 1);
    if (end.state.speedMps > trainer.surface.maxMps) return null;
    samples.push({ sweep, from: start.state, to: end.state, before: bounds(start.corners),
      after: bounds(end.corners), extent: sweptBounds(sweep) });
    previous = end.state;
    seconds += sweep.durationSec;
  }
  return Math.abs(seconds - stepMs / 1000) <= 1e-12 ? samples : null;
}
