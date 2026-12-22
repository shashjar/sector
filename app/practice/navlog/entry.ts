import { solveLeg, type Conditions, type LegValues, type Solution, type WindTriangle } from "@/lib/practice/navlog";

export const labels = {
  distanceNm: ["Distance", "NM"],
  course: ["True course", "°T"],
  tasKt: ["True airspeed", "kt"],
  windFrom: ["Wind from", "°T"],
  windKt: ["Wind speed", "kt"],
  flowGph: ["Fuel flow", "US gal/h"],
  correction: ["Wind correction", "°"],
  heading: ["True heading", "°T"],
  groundspeedKt: ["Groundspeed", "kt"],
  minutes: ["Time", "min"],
  fuelGal: ["Fuel used", "US gal"],
} satisfies Record<keyof Conditions | keyof LegValues, [string, string]>;

export type NumberField = keyof typeof labels;
export type Entry = Record<NumberField, string> & { side: "" | "left" | "right" };
export type Errors = Partial<Record<keyof Entry, string>>;
export type Comparison = { kind: "checked"; input: Conditions; triangle: WindTriangle; answers: LegValues };
type Blocked = Extract<Solution, { kind: "blocked" }>;
export type Review = Comparison | Blocked | { kind: "invalid"; errors: Errors };
export type Leg = { to: string; entry: Entry; review?: Review };

const blankAnswers = {
  correction: "", side: "" as const, heading: "", groundspeedKt: "", minutes: "", fuelGal: "",
};

export function blankLeg(previous?: Leg): Leg {
  const { tasKt = "", flowGph = "", windKt = "", windFrom = "" } = previous?.entry ?? {};
  return {
    to: "",
    entry: { course: "", distanceNm: "", tasKt, flowGph, windKt, windFrom, ...blankAnswers },
  };
}

/** Removing an intermediate checkpoint changes the geometry of the next leg. */
export function removeLeg(legs: Leg[], index: number) {
  const next = legs.filter((_, i) => i !== index);
  if (next[index]) next[index] = { ...blankLeg(next[index]), to: next[index].to };
  return next;
}

// Inputs from the FAA's wind triangle exercise, PHAK pp. 16-14 and 16-15.
export const example: Leg = {
  to: "Point B",
  entry: {
    distanceNm: "220", course: "090", tasKt: "120", windFrom: "045", windKt: "40", flowGph: "8",
    ...blankAnswers,
  },
};

export function review(entry: Entry): Review {
  const errors: Errors = {};
  function number(key: NumberField, allowZero = false, max?: number) {
    const text = entry[key].trim();
    const value = Number(text);
    if (!text) errors[key] = "Enter a value.";
    else if (!/^(?:\d+\.?\d*|\.\d+)$/.test(text)) {
      errors[key] = "Use digits and a decimal point only.";
    } else if (value > Number.MAX_SAFE_INTEGER || (value > 0 && value < Number.EPSILON)) {
      errors[key] = "Check the scale and units of this value.";
    } else if (!allowZero && value === 0) errors[key] = "Enter a value above zero.";
    else if (max !== undefined && value > max) errors[key] = `Enter 0 to ${max}°.`;
    return value;
  }

  const windKt = number("windKt", true);
  const input = {
    distanceNm: number("distanceNm"),
    course: number("course", true, 360),
    tasKt: number("tasKt"),
    windFrom: windKt === 0 && !entry.windFrom.trim() ? 0 : number("windFrom", true, 360),
    windKt,
    flowGph: number("flowGph"),
  };

  // A learner should never have to invent numbers for an unreachable track.
  if (!Object.keys(errors).length) {
    const result = solveLeg(input);
    if (result.kind === "blocked") return result;
    if (result.kind === "invalid") {
      return { kind: "invalid", errors: { tasKt: "Check the scale of your inputs. These values exceed the calculator’s range." } };
    }

    const angle = number("correction", true, 90);
    if (angle > 0 && entry.side !== "left" && entry.side !== "right") errors.side = "Choose left or right.";
    const answers = {
      correction: entry.side === "left" ? -angle : angle,
      heading: number("heading", true, 360),
      groundspeedKt: number("groundspeedKt"),
      minutes: number("minutes", true),
      fuelGal: number("fuelGal", true),
    };
    if (!Object.keys(errors).length) return { kind: "checked", input, answers, triangle: result.triangle };
  }
  return { kind: "invalid", errors };
}

/** Never show partial route totals or sum rounded display values. */
export function totals(legs: Leg[]) {
  const sum = { distanceNm: 0, minutes: 0, fuelGal: 0, enteredMinutes: 0, enteredFuel: 0 };
  for (const { review } of legs) {
    if (review?.kind !== "checked") return null;
    sum.distanceNm += review.input.distanceNm;
    sum.minutes += review.triangle.values.minutes;
    sum.fuelGal += review.triangle.values.fuelGal;
    sum.enteredMinutes += review.answers.minutes;
    sum.enteredFuel += review.answers.fuelGal;
  }
  return sum;
}
