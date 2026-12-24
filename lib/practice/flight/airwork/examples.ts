import { advance, overDam, sample, targetFt, type Sample } from "./flight";

// Scripted bench comparisons, never flight procedures or a target score.
// Use the same supported 50 ms integrator as the pilot. No interpolation
// with future samples and no smoothing between measurements.
export type Trial = "steady" | "high" | "early" | "late";
export type Example = {
  at: Sample;
  before: Sample;
  recovery: readonly Sample[];
};

export function example(trial: Trial): Example {
  let flight = overDam();
  let mark: Sample | null = null;
  const track = [sample(flight)];
  const level = trial === "early" || trial === "late";
  const target = trial === "early" ? targetFt - 30 : targetFt;
  for (let tick = 1; tick <= 1200; tick++) {
    const time = mark ? tick - mark.tick : 0;
    const levelPower = time > 40;
    const result = advance(flight, {
      drive: levelPower ? 0.5 : 0.85, roll: 0,
      pitch: tick <= 160 ? 14 / 36 : mark && !levelPower ? -14 / 36 : 0,
      trim: tick <= 160 || levelPower ? 0 : trial === "high" && tick >= 200 ? 1 : 14 / 24,
    });
    if (result.stop !== null) throw new Error(result.stop);
    flight = result.flight;
    const point = sample(flight);
    track.push(point);
    if (!mark && Math.round(point.altitude) === target) mark = point;
    if (mark && (!level || time >= 400)) {
      return {
        at: mark, before: track[mark.tick - 80],
        recovery: level ? [40, 100, 200, 400].map(t => track[mark!.tick + t]) : [],
      };
    }
  }
  throw new Error("Missing comparison point");
}
