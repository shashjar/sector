import type { PatternLeg } from "../../lesson";
import type { AirSample } from "../dynamics";
import { field, trainer } from "../fixtures/localLesson";

const { ends: [west, east], widthM } = field.strips.p27;
const { midpoint, abeam } = field.pattern;
const spacing = Math.abs(midpoint[1]);
const halfWidth = widthM / 2;
export type Leg = Exclude<PatternLeg, "departure" | "crosswind"> | "joining";
export type Mark = Readonly<{ tick: number; eastM: number; northM: number; heightM: number }>;
export type Route = Readonly<{
  leg: Leg;
  downwind?: Mark;
  wrongSide?: Mark;
  midpoint?: Mark;
  abeam?: Mark;
  base?: Mark;
  overshoot?: Mark;
  final?: Mark;
}>;

export function track({ groundMps: [e, n] }: AirSample) {
  return (Math.atan2(e, n) * 180 / Math.PI + 360) % 360;
}

export function runwayPicture(s: AirSample) {
  const [x, y, z] = s.positionM;
  const [a, b] = east.threshold;
  const along = x - a;
  const cross = y - b;
  const distance = Math.hypot(along, cross);
  const bearing = distance === 0 ? null : (Math.atan2(-along, -cross) * 180 / Math.PI + 360) % 360;
  return { along, cross, distance, bearing, height: z, trackTrue: track(s) };
}

// Broad, fictional reporting windows. A drawing or selected turn never
// establishes the leg. Ground track is independent of the nose and of IAS.
function leg(s: AirSample): Leg {
  const [x, y] = s.positionM;
  const trk = track(s);
  const settled = Math.abs(s.bankDeg) <= 5;
  if (!settled) return "joining";
  if (Math.abs(trk - west.courseTrueDeg) <= 15 && Math.abs(Math.abs(y) - spacing) <= spacing / 4
    && x >= west.threshold[0] - spacing && x <= east.threshold[0] + 2 * spacing) return "downwind";
  if (Math.min(trk, 360 - trk) <= 15 && x > east.threshold[0] && y < -halfWidth && y > -spacing * 1.5) return "base";
  if (Math.abs(trk - east.courseTrueDeg) <= 15 && x > west.threshold[0] && Math.abs(y) < spacing / 2
    && s.groundMps[2] <= 0) return "final";
  return "joining";
}

function mark(s: AirSample, tick: number): Mark {
  const [eastM, northM, heightM] = s.positionM;
  return { tick, eastM, northM, heightM };
}

export function measureRoute(route: Route, before: AirSample, after: AirSample, tick: number, going: boolean): Route {
  if (going) return route.leg === "go-around" ? route : { ...route, leg: "go-around" };
  const current = leg(after);
  const [x, y] = after.positionM;
  const [prevX, prevY] = before.positionM;
  const here = mark(after, tick);
  if (current === "downwind") {
    if (y > 0) return { ...route, leg: current, wrongSide: route.wrongSide ?? here };
    const crosses = (point: number) => prevX < point && point <= x && prevY < 0 && leg(before) === "downwind";
    return {
      ...route, leg: current, downwind: route.downwind ?? here,
      midpoint: route.midpoint ?? (crosses(midpoint[0]) ? here : undefined),
      abeam: route.abeam ?? (crosses(abeam[0]) ? here : undefined),
    };
  }
  // The north edge of the extended pavement is a measurable cutoff.
  // Do not call a centimetre of lateral offset a pattern overshoot.
  const crossed = route.base && x > east.threshold[0] && prevY <= halfWidth && y > halfWidth;
  if (crossed && !route.overshoot) return { ...route, leg: current, overshoot: here };
  if (current === "base" && !route.base) return { ...route, leg: current, base: here };
  if (current === "final" && !route.final) return { ...route, leg: current, final: here };
  return current === route.leg ? route : { ...route, leg: current };
}

// After stepAir has checked both mains, exact heading, bank and wind,
// require the aligned safety rectangle to be strictly inside the strip.
export function insideStrip({ positionM: [eastM, northM] }: AirSample) {
  return eastM - trainer.noseM > west.threshold[0] && eastM + trainer.tailM < east.threshold[0]
    && Math.abs(northM) + trainer.halfSpanM < halfWidth;
}
