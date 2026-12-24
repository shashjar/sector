import { stepSurface, type SurfaceControls, type SurfaceState, type SurfaceSweep } from "../surface";

type Motion = Readonly<{
  surface: SurfaceState;
  sweeps: readonly SurfaceSweep[];
  turning: boolean;
}>;

// A selected left turn owns the rudder only. It starts right here, even
// if the pilot is early or late. Keep the actual speed and braking profile.
export function steer(aircraft: SurfaceState, inputs: SurfaceControls, turning: boolean): Motion | null {
  if (turning && (aircraft.headingTrueDeg <= 0 || aircraft.headingTrueDeg > 90 || inputs.rudder !== 0)) return null;
  const controls = turning ? { ...inputs, rudder: -1 } : inputs;
  const full = stepSurface(aircraft, controls);
  if (!full.ok) return null;
  const { distanceM, curvatureRadPerM, durationSec, accelerationMps2 } = full.sweep;
  const one = { surface: full.state, sweeps: [full.sweep], turning };
  if (!turning || !distanceM) return one;
  // Release on a floating-point residue without changing the pose.
  if (full.state.headingTrueDeg <= 1e-12) return { ...one, turning: false };
  const distance = aircraft.headingTrueDeg * Math.PI / 180 / -curvatureRadPerM;
  if (distance > distanceM && full.state.headingTrueDeg <= aircraft.headingTrueDeg) return one;

  // d = v t + a t²/2. The positive root in this form also works at a=0.
  const v = aircraft.speedMps;
  const endSpeed = Math.sqrt(Math.max(0, v * v + 2 * accelerationMps2 * distance));
  const fraction = Math.min(1, (2 * distance / (v + endSpeed)) / durationSec);
  let arc = stepSurface(aircraft, controls, fraction);
  // Avoid wrapping a sub-ulp turn overshoot through 360°. Never snap the
  // heading or the position, even during the straight remainder.
  if (arc.ok && arc.state.headingTrueDeg > aircraft.headingTrueDeg) {
    arc = stepSurface(aircraft, controls, fraction * (1 - 8 * Number.EPSILON));
  }
  if (!arc.ok || arc.state.headingTrueDeg > 1e-9) return null;
  const left = 1 - arc.sweep.durationSec / durationSec;
  if (left <= 0) return { surface: arc.state, sweeps: [arc.sweep], turning: false };
  const straight = stepSurface(arc.state, { ...inputs, rudder: 0 }, left);
  return straight.ok ? { surface: straight.state, sweeps: [arc.sweep, straight.sweep], turning: false } : null;
}
