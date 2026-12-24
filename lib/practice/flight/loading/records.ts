import { plannedL, reserveL, usableL } from "./sheet";

// Simulated counter entries over the same start-to-shutdown interval.
// Do not replace a missing measurement with a planned quantity.
type Counter = { reading: number | null; unit: "L" | null };
export const logs = {
  meter: { label: "16 L used", reading: 16, unit: "L" },
  blank: { label: "Blank", reading: null, unit: "L" },
  zero: { label: "0 L used", reading: 0, unit: "L" },
  atReserve: { label: "67 L used", reading: 67, unit: "L" },
  belowReserve: { label: "68 L used", reading: 68, unit: "L" },
  dry: { label: "76 L used", reading: 76, unit: "L" },
  excess: { label: "77 L used", reading: 77, unit: "L" },
  missing: { label: "16 · no unit", reading: 16, unit: null },
} as const satisfies Record<string, Counter & { label: string }>;

export function reconcile({ reading, unit }: Counter) {
  if (reading === null) return { kind: "missing", reason: "No observation. Leave burn and remaining fuel unknown." } as const;
  if (unit !== "L") return { kind: "withheld", reason: "Confirm the counter unit before comparing it with litres." } as const;
  if (!Number.isFinite(reading) || reading < 0 || reading > usableL) {
    return { kind: "withheld", reason: "The reading conflicts with the starting supply. Check the meter, interval and refuelling record." } as const;
  }
  const remainingL = usableL - reading;
  return {
    kind: "recorded", usedL: reading, remainingL, differenceL: reading - plannedL,
    beyondReserveL: remainingL - reserveL,
  } as const;
}

type FieldNote = {
  units: "ft and m" | null;
  densityFt: number | null;
  lengthM: number | null;
  surface: "dry" | "wet";
};

// P1 compares two supplied density altitudes and two assumed lengths of
// level, dry pavement. These marks do not define interpolation intervals.
export const reference = { units: "ft and m", densityFt: 100, lengthM: 1800, surface: "dry" } as const;
const coverage = { densityFt: [100, 1600], lengthM: [1200, 1800] } as const;
type Marks = { densityFt: readonly [number, number]; lengthM: readonly [number, number] };

export const conditions = {
  warmer: { label: "Higher", ...reference, densityFt: 1600 },
  shorter: { label: "Shorter", ...reference, lengthM: 1200 },
  both: { label: "Both", ...reference, densityFt: 1600, lengthM: 1200 },
  wet: { label: "Wet", ...reference, surface: "wet" },
  units: { label: "No units", ...reference, units: null },
  high: { label: "Off scale", ...reference, densityFt: 2400 },
} as const satisfies Record<string, FieldNote & { label: string }>;

function valid([low, high]: readonly [number, number], [first, last]: readonly [number, number]) {
  return low < high && low === first && high === last;
}

export function compareConditions(note: FieldNote, marks: Marks = coverage) {
  if (!valid(marks.densityFt, coverage.densityFt) || !valid(marks.lengthM, coverage.lengthM)) {
    return { kind: "withheld", reason: "Conflicting reference marks. Reconcile the sheet before comparing." } as const;
  }
  if (note.units !== reference.units || note.densityFt === null || note.lengthM === null) {
    return { kind: "withheld", reason: "Confirm both readings and their units before comparing." } as const;
  }
  if (note.surface !== "dry" || !marks.densityFt.includes(note.densityFt) || !marks.lengthM.includes(note.lengthM)) {
    return { kind: "withheld", reason: "Outside the printed dry-pavement cases. Do not interpolate or extrapolate." } as const;
  }
  return {
    kind: "compared", changeFt: note.densityFt - reference.densityFt, changeM: note.lengthM - reference.lengthM,
  } as const;
}
