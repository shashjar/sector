import { lessonTicks, targetFt, type Flight } from "../airwork/flight";
import { field } from "../fixtures/localLesson";
import { briefLimit } from "../parkedLesson";
import { altitudeFtMsl, landmarkRadiusM } from "../pilotage";
import { stepMs } from "../session";
import { sightLimit } from "../weather";
import type { Landmark, LandmarkReview, Notebook, OutboundCommand } from "./types";

export type Navigation = Readonly<{
  book: Notebook;
  bridge: LandmarkReview | null;
  dam: LandmarkReview | null;
  inRange: Readonly<Partial<Record<Landmark, boolean>>>;
  levelTicks: number;
  recovered: number | null;
}>;
export function openBook(): Navigation {
  return {
    book: { addresses: [], marks: [], climbBrief: null, began: null, level: null, skipped: null, plan: null },
    bridge: null, dam: null, inRange: {}, levelTicks: 0, recovered: null,
  };
}

function altitude(f: Flight) { return field.elevationFtMsl + f.air.positionM[2] / .3048; }
export function steady(f: Flight) {
  const { bankDeg, groundMps, airspeedMps } = f.air;
  return Math.abs(bankDeg) <= 5 && Math.abs(groundMps[2]) <= .5 && airspeedMps >= 40 && airspeedMps <= 50;
}

export function exercising(n: Navigation) {
  return n.book.began !== null && n.book.skipped === null && !n.book.plan && n.recovered === null;
}

const valid = (s: string) => typeof s === "string" && !!s.trim() && s.length <= briefLimit;

// Report only what the pilot actually said. Check the aircraft independently
// at the last committed observation, never at a future predicted position.
export function decide(n: Navigation, c: OutboundCommand, f: Flight, tick: number) {
  const { book } = n;
  if (book.plan) return n;
  switch (c.kind) {
    case "mark": {
      const { seen, landmark } = c;
      if (typeof seen !== "boolean" || (landmark !== "bridge" && landmark !== "dam") || book.marks.length >= 16) return n;
      // Preserve the view at the report, even if a later approach passes
      // overhead. Weather range is only a necessary condition for seeing it.
      const [east, north] = field.landmarks[landmark];
      const [x, y, z] = f.air.positionM;
      const possible = sightLimit(f.weather, Math.hypot(x - east, y - north, z), z, 0) === "possible";
      const inRange = { ...n.inRange, [landmark]: possible };
      return { ...n, inRange, book: { ...book, marks: [...book.marks, { tick, landmark, seen }] } };
    }
    case "climbBrief": {
      const { text, shelfFt } = c;
      if (!valid(text) || book.began || book.skipped || (shelfFt !== null &&
        (!Number.isInteger(shelfFt) || shelfFt < 0 || shelfFt > 60000))) return n;
      return { ...n, book: { ...book, climbBrief: { text, tick, shelfFt } } };
    }
    case "beginClimb": {
      const [x, y] = f.air.positionM;
      const [left, bottom, right, top] = field.practice.bounds;
      if (book.began || book.skipped || !book.climbBrief || !n.dam?.withinTick || !steady(f)
        || x < left || x > right || y < bottom || y > top || Math.abs(altitude(f) - altitudeFtMsl) > 100) return n;
      return { ...n, book: { ...book, began: tick } };
    }
    case "level":
      return exercising(n) && !book.level ? { ...n, book: { ...book, level: tick } } : n;
    case "skip":
      return book.skipped || n.recovered ? n : { ...n, book: { ...book, skipped: tick } };
    case "return":
      return valid(c.text) ? { ...n, book: { ...book, plan: { tick, text: c.text } } } : n;
    default: return n;
  }
}

// Same quarter-mile radius as the pilotage comparison. Use the closest
// point on the actual ENU segment, so grazing the edge still counts.
function distance(landmark: Landmark, old: LandmarkReview | null, from: Flight, to: Flight): LandmarkReview {
  const [east, north] = field.landmarks[landmark];
  const [x, y] = from.air.positionM;
  const dx = to.air.positionM[0] - x, dy = to.air.positionM[1] - y;
  const squared = dx * dx + dy * dy;
  const u = squared ? Math.max(0, Math.min(1, ((east - x) * dx + (north - y) * dy) / squared)) : 0;
  const distanceM = Math.hypot(x + u * dx - east, y + u * dy - north);
  if (old && distanceM >= old.distanceM) return old;
  return {
    landmark, distanceM, closestTick: to.tick,
    withinTick: old?.withinTick ?? (distanceM <= landmarkRadiusM ? to.tick : null),
  };
}

export function navigate(n: Navigation, from: Flight, to: Flight, events: string[]) {
  const bridge = distance("bridge", n.bridge, from, to);
  const dam = distance("dam", n.dam, from, to);
  if (!n.bridge?.withinTick && bridge.withinTick) events.push("Bridge · Within 0.25 NM");
  if (!n.dam?.withinTick && dam.withinTick) events.push("Dam · Within 0.25 NM");
  if (!exercising(n)) return { ...n, bridge, dam };
  // Require actual settled motion near the exercise altitude. A button
  // records intent only. Neither a lagging gauge nor a transient apex counts.
  const levelTicks = steady(to) && Math.abs(altitude(to) - targetFt) <= 50 ? n.levelTicks + 1 : 0;
  const recovered = levelTicks * stepMs >= 5000 ? to.tick : null;
  if (recovered) events.push("Recovered · Five seconds of settled flight near 3,300 ft");
  return { ...n, bridge, dam, levelTicks, recovered };
}

export function elapsed(n: Navigation, f: Flight) {
  return exercising(n) && n.book.began !== null && f.tick - n.book.began >= lessonTicks;
}

export function goals(n: Navigation): string[] {
  const { book } = n;
  const open: string[] = [];
  for (const landmark of ["bridge", "dam"] as const) {
    const mark = book.marks.findLast(m => m.landmark === landmark);
    const name = landmark === "bridge" ? "Bridge" : "Dam";
    if (!n[landmark]?.withinTick) open.push(name + " · No measured pass within 0.25 NM.");
    if (!mark?.seen) open.push(name + " · Visual identification unconfirmed.");
    else if (!n.inRange[landmark]) open.push(name + " · Reported beyond modeled visibility.");
  }
  if (!book.climbBrief) open.push("Climb not briefed.");
  if (book.climbBrief?.shelfFt !== field.shelf.altitudeFtMsl[0]) open.push("Review the shelf floor at 3,500 ft MSL.");
  if (book.skipped) open.push(book.began ? "Exercise discontinued." : "Exercise skipped.");
  else if (!book.began) open.push("Climb exercise not started.");
  else {
    if (!book.level) open.push("Level-off decision not marked.");
    if (!n.recovered) open.push("Settled recovery near 3,300 ft not observed.");
  }
  if (!book.plan) open.push("Return plan still open.");
  return open;
}
