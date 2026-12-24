import { solveLeg } from "../../navlog";

// Sector paper case P1. These are independent assumptions. W1's total
// quantity and the Trainer A bench's usable quantity are NOT interchangeable.
export type Bag = 8 | 28;
export const fuel = {
  totalL: 80, unusableL: 4, densityKgL: 0.75, armM: 1.40,
  taxiL: 2, climbL: 4, arrivalL: 3,
  distanceNm: 30, tasKt: 90, flowLph: 18, reserveMin: 30,
} as const;

export function stations(bag: Bag) {
  return [
    { label: "Empty", kg: 680, armM: 1.05 },
    { label: "Front pair", kg: 160, armM: 1.20 },
    { label: "Observer", kg: 70, armM: 1.80 },
    { label: "Baggage", kg: bag, armM: 2.40 },
  ];
}

const litresPerUsGallon = 3.785411784;

function cruiseLeg() {
  // The existing navlog accepts US gal/h. This one leg alone is level,
  // flown in calm air, and contributes no ground or reserve allowance.
  const result = solveLeg({
    course: 270, distanceNm: fuel.distanceNm, tasKt: fuel.tasKt,
    windFrom: 0, windKt: 0, flowGph: fuel.flowLph / litresPerUsGallon,
  });
  if (result.kind !== "solved") throw new Error("Unsupported P1 cruise leg");
  const { minutes, fuelGal } = result.triangle.values;
  return { minutes, litres: fuelGal * litresPerUsGallon };
}

export const cruise = cruiseLeg();
export const phases = [
  { kind: "taxi", label: "Start and taxi", through: "Start to takeoff roll", litres: fuel.taxiL },
  { kind: "climb", label: "Takeoff and climb", through: "Roll to level-off", litres: fuel.climbL },
  { kind: "leg", label: "Level leg", through: "Level-off to descent", litres: cruise.litres },
  { kind: "arrival", label: "Return and taxi in", through: "Descent to shutdown", litres: fuel.arrivalL },
];
export const plannedL = phases.reduce((sum, { litres }) => sum + litres, 0);
export const reserveL = fuel.flowLph * fuel.reserveMin / 60;

// The paper empty mass already includes the unusable quantity. The reserve
// remains on board and contributes mass. No operating envelope is available.
export const usableL = fuel.totalL - fuel.unusableL;
export const parkedL = usableL - plannedL;
const referenceMm = 1185;
export const referenceM = referenceMm / 1000;

export function ramp(bag: Bag) {
  if (bag !== 8 && bag !== 28) throw new RangeError("Unknown P1 baggage revision");
  const load = [...stations(bag), {
    label: "Usable fuel", kg: usableL * fuel.densityKgL, armM: fuel.armM,
  }].map(row => ({ ...row, moment: row.kg * row.armM }));
  const mass = load.reduce((sum, row) => sum + row.kg, 0);
  const moment = load.reduce((sum, row) => sum + row.moment, 0);
  return { load, mass, moment, cg: moment / mass };
}

// P1 uses whole-kg masses. Multiply by an integer mm mark before dividing
// to avoid a false mismatch at exact equality. No operating limit applies.
export function markMoment(mass: number) {
  return mass * referenceMm / 1000;
}

export function relativeToMark(mass: number, moment: number) {
  if (!Number.isSafeInteger(mass * referenceMm) || mass <= 0 || !Number.isFinite(moment)) return null;
  const delta = moment - markMoment(mass);
  return delta < 0 ? "ahead of" : delta > 0 ? "aft of" : "at";
}

export function solution(bag: Bag) {
  const { mass, moment, cg } = ramp(bag);
  return { usableL, mass, moment, cg, reserveL, parkedL };
}
