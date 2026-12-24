import { passedCourse, type Indications } from "../../indications";
import type { Plane } from "../../outboundPhase/aircraft";
import type { Aircraft } from "../../parking/transfer";
import type { Flight } from "../../pattern";
import { globalPoint, localPoint } from "./field";

// Only the surveyed maneuver is local. The pilot, stack and chart never
// leave world coordinates. Restore the one GPS transition from the real
// consecutive world positions without stepping gauges or power twice.
export function worldInstruments(previous: Indications, next: Indications): Indications {
  const positionM = globalPoint(next.positionM);
  return { ...next, positionM, quarryPassed: passedCourse(previous, positionM) };
}

export function localFlight(f: Flight): Flight {
  const { air, indications } = f;
  const [x, y, z] = air.positionM;
  return {
    ...f, air: { ...air, positionM: [...localPoint([x, y]), z] },
    indications: { ...indications, positionM: localPoint(indications.positionM) },
  };
}

export function inFlight(p: Plane, f: Flight, trim: number): Plane {
  const [x, y, z] = f.air.positionM;
  const air = { ...f.air, positionM: [...globalPoint([x, y]), z] as const };
  const indications = worldInstruments(p.vehicle.sample.indications, f.indications);
  return {
    ...p, pending: {}, manual: { ...p.manual, trim }, leveling: p.leveling && Math.abs(air.bankDeg) > 1e-10,
    vehicle: { mode: "air", sample: { ...f, air, indications } },
  };
}

export function onWheels(p: Plane, a: Aircraft, brake: number, rudder: number): Plane {
  const { surface } = a;
  const [eastM, northM] = globalPoint([surface.eastM, surface.northM]);
  const indications = worldInstruments(p.vehicle.sample.indications, a.indications);
  return {
    ...p, pending: {}, leveling: false,
    manual: { ...p.manual, pitch: 0, roll: 0, rudder, trim: a.trim, brake, parkingBrake: surface.parkingBrake },
    vehicle: { mode: "taxi", sample: { ...a, surface: { ...surface, eastM, northM }, indications } },
  };
}
