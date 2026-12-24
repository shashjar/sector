import { field, trainer } from "../../fixtures/localLesson";
import { straightIn } from "../../neighbors";
import { stepMs } from "../../session";
import { contact, type Targets } from "../../trafficView";
import { copperField, globalPoint } from "./field";

const { lima } = copperField;
const seconds = stepMs / 1000;
const { taxiMps } = trainer.surface;
const dx = lima.entry[0] - field.points.delta[0];
const parked = { positionM: [...globalPoint([-500, -220]), 0], headingTrueDeg: 180 } as const;

// Independent N734TK flies the same straight-in profile with its touchdown
// and exit shifted together, 210 m west. At 320 s it is straight south on
// Lima at 4 m/s, clear of 27. Continue onto the east side of the apron.
const straightAt = 320 / seconds;
const southFrom = straightIn(straightAt, 0, "D").positionM[1];
const radius = lima.radiusM;
const bend = southFrom + 188;
const straight = bend + radius * Math.PI / 2;
const stop = straight + 15;

function toApron(age: number) {
  const elapsed = (age - straightAt) * seconds;
  // One m/s² for the final 8 m. Stop 35 m east of ownship's stand.
  const slowing = Math.max(0, elapsed - (stop - taxiMps ** 2 / 2) / taxiMps);
  const travel = slowing > 0 ? stop - Math.max(0, taxiMps - slowing) ** 2 / 2 : taxiMps * elapsed;
  const [x] = lima.stand;
  if (travel < bend) return { positionM: [x, southFrom - travel, 0], headingTrueDeg: 180 } as const;
  if (travel >= straight) return { positionM: [x + radius + travel - straight, -208, 0], headingTrueDeg: 90 } as const;
  const angle = (travel - bend) / radius;
  return {
    positionM: [x + radius * (1 - Math.cos(angle)), -188 - radius * Math.sin(angle), 0],
    headingTrueDeg: 180 - angle * 180 / Math.PI,
  } as const;
}

function leader(tick: number, epoch: number) {
  if (tick - epoch >= straightAt) return toApron(tick - epoch);
  const { positionM: [x, y, z], headingTrueDeg } = straightIn(tick, epoch, "D");
  return { positionM: [x + dx, y, z], headingTrueDeg } as const;
}

export function encounter(tick: number, epoch: number) {
  const other = leader(tick, epoch);
  const { positionM: [x, y, z], headingTrueDeg } = other;
  const targets: Targets = { tick, shapes: [parked, { positionM: [...globalPoint([x, y]), z], headingTrueDeg }] };
  const occupancy = contact(other, "27");
  const traffic = occupancy !== "outside" ? "occupied" : z === 0 && y < lima.hold[1] ? "clear" : "unknown";
  const t = (tick - epoch) * seconds;
  const words = t === 170 ? "Skyhawk 734TK, Copper Lake Tower, Runway 27, cleared to land."
    : t === 180 ? "Runway 27, cleared to land, Skyhawk 734TK."
    : t === 330 ? "Copper Lake Tower, Skyhawk 734TK, clear of Runway 27 at Lima." : null;
  return { epoch, targets, traffic, words, source: t === 170 ? "tower" : "other" } as const;
}
export type Encounter = ReturnType<typeof encounter>;
