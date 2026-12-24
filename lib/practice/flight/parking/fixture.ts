// Independent rollout desk vector in docs/product/flight/trainer.md.
// Aligned calm synthetic contact, 30 m/s west, 1 m/s down. No preceding
// circuit or approach score. The landing grant is a supplied assumption.
import { changeCom, startCom } from "../com";
import { observeAir } from "../dynamics";
import { field, weather as baseline } from "../fixtures/localLesson";
import { startIndications } from "../indications";
import { runningSystems, stepSystems } from "../systems";
import { prepareWeather } from "../weather";
import type { Touchdown } from "./transfer";

export function practiceTouchdown(): Touchdown {
  const plan = prepareWeather({ startUtcSec: 0, issues: [{ tick: 0, conditions: baseline }] });
  if (!plan.ok) throw new Error(plan.path);
  const weather = plan.timeline[0];
  const prior = runningSystems({ fuelL: 60 });
  const { state: systems, drive } = stepSystems(prior);
  const controls = { drive, trim: 0, roll: 0, pitch: 0, rudder: 0, flapsDeg: 0 };
  const observed = observeAir({
    positionM: [...field.points.rollout, 0], airspeedMps: Math.hypot(30, 1), courseTrueDeg: 270,
    pathDeg: -Math.atan2(1, 30) * 180 / Math.PI, pitchDeg: 7, bankDeg: 0, yawOffsetDeg: 0,
  }, controls, weather, "approach");
  if (observed.kind !== "airborne") throw new Error(observed.reason);
  const { sample } = observed;
  const priorIndications = startIndications({
    tick: 0, weather, systems: prior,
    motion: { ...sample, kind: "air", positionM: [sample.positionM[0] + 1.5, 0, 0.05] },
  }, changeCom(startCom(), { kind: "mic", com: 2 }));
  return {
    tick: 1, weather, systems, controls, priorIndications, runway: "27", authority: "authorized", traffic: "clear",
    contact: { kind: "intersection", sample, blockedBy: null, airFraction: 1, remainingSec: 0 },
  };
}
