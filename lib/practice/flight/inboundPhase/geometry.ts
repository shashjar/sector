import { field } from "../fixtures/localLesson";
import type { Pattern } from "../pattern";
import { landmarkRadiusM } from "../pilotage";
import { quarryRange, type Mode } from "./guide";
import type { Guide } from "./types";

export function overQuarry(p: Pattern) {
  return quarryRange(p.flight.air) <= landmarkRadiusM;
}

// A reporting window opens only at a measured crossing, then extends
// 400 m along the measured leg. Neither the pilot nor the guide can set it.
export function position(p: Pattern) {
  const { route, flight } = p;
  const [x, y] = flight.air.positionM;
  if (overQuarry(p)) return { point: "quarry" } as const;
  if (route.leg === "downwind" && y < 0) {
    for (const point of ["midpoint", "abeam"] as const) {
      const distance = x - field.pattern[point][0];
      if (route[point] && distance >= 0 && distance <= 400) return { point, side: "left", runway: "27" } as const;
    }
  }
  if (route.leg === "final" && route.base && route.midpoint && !route.wrongSide && !route.overshoot
    && route.midpoint.tick < route.base.tick && route.final && route.base.tick < route.final.tick) {
    return { point: "final", runway: "27" } as const;
  }
  return { point: "unknown" } as const;
}

// Offer assistance from physical measurements only, even with all
// receivers off. These limits describe the supplied exercise, not ATC.
export function available(p: Pattern, guide: Mode, passed: boolean, departure = false): Guide[] {
  const { air } = p.flight;
  const [x, y, z] = air.positionM;
  const options: Guide[] = [];
  if (guide !== "off") options.push("off");
  if (!departure && !passed && !p.going && guide !== "quarry") options.push("quarry");
  if (!departure && passed && x < -2800 && y < -3500 && guide !== "join" && !p.going) options.push("join");
  if (guide === "climb" && z > 0 && air.groundMps[2] > 0 && !air.slow && !air.highAlpha
    && Math.abs(y) < 180 && Math.abs(air.courseTrueDeg - 270) <= 3) options.push("crosswind");
  if (x < -1700 && y < -400 && y > -1550 && Math.abs(air.courseTrueDeg - 180) < 8
    && guide !== "downwind") options.push("downwind");
  if (p.route.leg === "downwind" && y < 0 && x < 3480 && guide !== "base") options.push("base");
  if (p.route.leg === "base" && y < -280 && guide !== "final") options.push("final");
  if (p.route.leg === "final" && x > 740 && guide !== "flare") options.push("flare");
  return options;
}
