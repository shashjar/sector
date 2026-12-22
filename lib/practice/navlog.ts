/** Straight, level cruise in still air or steady wind. All bearings are true.
 * Vector solution of FAA-H-8083-25C, chapter 16, pp. 16-11 through 16-16.
 * https://www.faa.gov/sites/faa.gov/files/18_phak_ch16.pdf#page=13
 */
export interface Conditions {
  distanceNm: number;
  course: number;
  tasKt: number;
  windFrom: number;
  windKt: number;
  flowGph: number;
}

export interface LegValues {
  /** Degrees right of course. A left correction is negative. */
  correction: number;
  heading: number;
  groundspeedKt: number;
  minutes: number;
  fuelGal: number;
}

export interface WindTriangle {
  relativeWind: number;
  /** Positive from the right, negative from the left. */
  crosswindKt: number;
  /** Positive headwind, negative tailwind. */
  headwindKt: number;
  forwardKt: number;
  values: LegValues;
}

const radians = Math.PI / 180;
const north = (degrees: number) => (degrees % 360 + 360) % 360;

/** Smallest turn from reference to value. Positive is clockwise. */
export function turn(value: number, reference: number) {
  return north(value - reference + 180) - 180;
}

export type Solution =
  | { kind: "invalid" }
  | { kind: "blocked"; reason: "crosswind" | "progress"; crosswindKt: number; headwindKt: number }
  | { kind: "solved"; triangle: WindTriangle };

export function solveLeg(input: Conditions): Solution {
  const { distanceNm, course, tasKt, windFrom, windKt, flowGph } = input;
  if (![distanceNm, course, tasKt, windFrom, windKt, flowGph].every(Number.isFinite) ||
      distanceNm <= 0 || tasKt <= 0 || flowGph <= 0 || windKt < 0 ||
      course < 0 || course > 360 || windFrom < 0 || windFrom > 360) {
    return { kind: "invalid" };
  }

  // Resolve where the wind comes FROM in axes aligned with the desired track.
  // Cancel the sideways component with the same airspeed component into wind.
  const relativeWind = turn(windFrom, course);
  const crosswindKt = Math.abs(relativeWind) === 180 ? 0 : windKt * Math.sin(relativeWind * radians);
  const headwindKt = Math.abs(relativeWind) === 90 ? 0 : windKt * Math.cos(relativeWind * radians);
  const ratio = crosswindKt / tasKt;
  // Near 90° of correction, roundoff in sin can otherwise turn a tangent
  // into either an unreachable course or a spurious forward component.
  const epsilon = 1e-12;
  if (Math.abs(ratio) > 1 + epsilon) {
    return { kind: "blocked", reason: "crosswind", crosswindKt, headwindKt };
  }
  const sine = Math.abs(ratio) >= 1 - epsilon ? Math.sign(ratio) : ratio;
  const correction = Math.asin(sine) / radians;
  const forwardKt = tasKt * Math.sqrt(1 - sine * sine);
  const groundspeedKt = forwardKt - headwindKt;
  if (groundspeedKt <= epsilon * tasKt) {
    return { kind: "blocked", reason: "progress", crosswindKt, headwindKt };
  }

  const hours = distanceNm / groundspeedKt;
  const minutes = hours * 60;
  const fuelGal = flowGph * hours;
  if (![groundspeedKt, minutes, fuelGal].every((n) => n > 0 && Number.isFinite(n))) {
    return { kind: "invalid" };
  }
  return {
    kind: "solved",
    triangle: {
      relativeWind, crosswindKt, headwindKt, forwardKt,
      values: { correction, heading: north(course + correction), groundspeedKt, minutes, fuelGal },
    },
  };
}

/** Difference is the student's entry minus the full-precision solution. */
export function differences(entry: LegValues, solution: LegValues): LegValues {
  return {
    correction: entry.correction - solution.correction,
    heading: turn(entry.heading, solution.heading),
    groundspeedKt: entry.groundspeedKt - solution.groundspeedKt,
    minutes: entry.minutes - solution.minutes,
    fuelGal: entry.fuelGal - solution.fuelGal,
  };
}
