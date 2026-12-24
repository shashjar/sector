// SEC-050 · Alder Bend rev 1, calm, SEC-048 arrival clock. See
// docs/product/flight/{field,contracts}.md. These are authored tracks and
// original captions, pending instructor review. No clearances or separation.
// Use the quarry handoff as origin. The parked pad and SEC-047's
// radio-only departure are separate snapshots. Its 10.80 s from clearance
// to a clear runway cannot fit Trainer A's 18.90 s calm departure roll.
import type { Receipt, Transmission } from "./airtime";
import { field, services, traffic, trainer } from "./fixtures/localLesson";
import { contact, type Bounds, type Runway } from "./ground-route/measure";
import type { Position } from "./projection";
import { stepMs } from "./session";

const { points, strips, links, pattern, turnRadiusM: turn } = field;
const { aircraft, callsign } = traffic[0];
const lead = { aircraft, callsign } as const;
const crossing = { aircraft: "crossing", callsign: "N347KT" } as const;
const roster = { [lead.aircraft]: lead, [crossing.aircraft]: crossing };
type Identity = typeof lead | typeof crossing;
type Exit = "D" | "E";
type Leg = "downwind" | "turningBase" | "base" | "turningFinal" | "final"
  | "rollout" | "vacating" | "crossing" | "clear";
type Pose = Readonly<{
  positionM: Position; // Cabin datum, east/north/up meters above the field.
  headingTrueDeg: number;
  speedMps: number; // Horizontal groundspeed.
  verticalMps: number;
  leg: Leg;
}>;

export type Neighbor = Identity & Pose & Readonly<{
  channelKHz: number;
  occupies: readonly Runway[]; // Actual protected surface at this instant, including a touch.
}>;
export type NeighborCall = Transmission & Identity & Readonly<{ source: "other"; leg: Leg }>;
export type NeighborReport = NeighborCall & Readonly<{ heardTick: number }>;
type Change = Identity & Readonly<{ tick: number; runway: Runway; occupied: boolean }>;

// Controller/renderer input. Only reports and the receiver's captions may
// reach the seat directly. Identification by sight needs its own evidence.
export type Neighbors = Readonly<{
  tick: number;
  origin: number;
  exit: Exit;
  tracks: readonly [lead: Neighbor, crossing: Neighbor];
  pending: NeighborCall | null;
  reports: readonly NeighborReport[];
}>;

const speed = 35;
const radius = 400;
const taxi = trainer.surface.taxiMps;
const touchdown = 250.45;
const [finalX] = pattern.final;
const [, downwindY] = pattern.midpoint;
const [touchX] = points.rollout;
const patternHeight = (pattern.altitudeFtMsl - field.elevationFtMsl) * 0.3048;
const quarterTurn = Math.PI * radius / (2 * speed);
const finalAt = touchdown - (finalX - touchX) / speed;
const turnFinalAt = finalAt - quarterTurn;
const baseAt = turnFinalAt - (-downwindY - 2 * radius) / speed;
const turnBaseAt = baseAt - quarterTurn;
const deltaAt = touchdown + 2 * (touchX - points.delta[0]) / (speed + taxi);
const echoDelay = (points.delta[0] - points.echo[0]) / taxi;
const degrees = 180 / Math.PI;

// Reverse the path from the known touchdown to time the calls. Flight
// turns are left quarters at constant horizontal speed. The descent
// ramps into 2 m/s over 5 s, then eases to 1 m/s in the last 5 s.
function patternPose(t: number, straight = false): Pose {
  const left = touchdown - t;
  const drop = Math.max(0, (patternHeight + 7.5) / 2 - left);
  const z = drop < 5 ? patternHeight - drop ** 2 / 5 : left > 5 ? 2 * left - 2.5 : left + left ** 2 / 10;
  const verticalMps = drop < 5 ? -0.4 * drop : left > 5 ? -2 : -1 - left / 5;
  const at = (x: number, y: number, headingTrueDeg: number, leg: Leg): Pose =>
    ({ positionM: [x, y, z], speedMps: speed, verticalMps, headingTrueDeg, leg });

  if (straight || t >= finalAt) return at(touchX + speed * left, 0, 270, "final");
  if (t < turnBaseAt) return at(finalX - speed * (turnBaseAt - t), downwindY, 90, "downwind");
  if (t < baseAt) {
    const u = (t - turnBaseAt) * speed / radius;
    return at(finalX + radius * Math.sin(u), downwindY + radius * (1 - Math.cos(u)), 90 - u * degrees, "turningBase");
  }
  if (t < turnFinalAt) return at(finalX + radius, -radius - speed * (turnFinalAt - t), 0, "base");
  const u = (t - turnFinalAt) * speed / radius;
  return at(finalX + radius * Math.cos(u), radius * (Math.sin(u) - 1), (360 - u * degrees) % 360, "turningFinal");
}

// The last eight meters are at 1 m/s² deceleration, coming to rest
// beyond the protected area. No controller message changes the path.
function taxiToStop(distanceM: number, elapsed: number) {
  const cruise = (distanceM - taxi ** 2 / 2) / taxi;
  const speedMps = Math.max(0, taxi - Math.max(0, elapsed - cruise));
  const travel = elapsed < cruise ? elapsed * taxi : distanceM - speedMps ** 2 / 2;
  return { travel, speedMps };
}

function landingPose(t: number, exit: Exit): Pose {
  if (t < touchdown) return patternPose(t);
  const at = (x: number, y: number, headingTrueDeg: number, speedMps: number, leg: Leg): Pose =>
    ({ positionM: [x, y, 0], headingTrueDeg, speedMps, verticalMps: 0, leg });
  if (t < deltaAt) {
    const elapsed = t - touchdown;
    const v = speed - (speed - taxi) * elapsed / (deltaAt - touchdown);
    return at(touchX - (speed + v) * elapsed / 2, 0, 270, v, "rollout");
  }
  const elapsed = t - deltaAt - (exit === "E" ? echoDelay : 0);
  if (elapsed < 0) return at(points.delta[0] - taxi * (t - deltaAt), 0, 270, taxi, "rollout");
  const link = exit === "D" ? links.d27 : links.e27;
  const [, [cx, cy], [x]] = link.turns[0];
  const angle = taxi * elapsed / turn;
  if (angle < Math.PI / 2) {
    return at(cx - turn * Math.sin(angle), cy + turn * Math.cos(angle), 270 - angle * degrees, taxi, "vacating");
  }
  // Stop on the straight extension toward Foxtrot, 30 m past the
  // student's eventual stop. No claim about a subsequent taxi route.
  const { travel, speedMps } = taxiToStop(cy - (points[link.to][1] - 30), elapsed - Math.PI * turn / (2 * taxi));
  const y = cy - travel;
  return at(x, y, 180, speedMps, y + trainer.tailM < strips.p27.protected[1] ? "clear" : "vacating");
}

function bravoPose(t: number): Pose {
  const [x, end] = points.far;
  // Tail 0.10 m clear after 30 s, between two 0.20 m samples.
  const start = strips.p27.protected[3] + trainer.tailM + 0.10 - 30 * taxi;
  const { travel, speedMps } = taxiToStop(end - start, t);
  const y = speedMps === 0 ? end : start + travel;
  return {
    positionM: [x, y, 0], headingTrueDeg: 0, speedMps, verticalMps: 0,
    leg: y - trainer.tailM > strips.p27.protected[3] ? "clear" : "crossing",
  };
}

// Axis projections of the entire safety rectangle. The only curves on
// pavement are well inside 27, away from 18. Each boundary transit is a
// monotone straight segment. No entry and exit fit inside a single tick.
function occupancy({ positionM: [x, y, z], headingTrueDeg: h }: Pose) {
  if (z !== 0) return [];
  const e = h === 180 ? 0 : Math.sin(h / degrees);
  const n = h === 270 ? 0 : Math.cos(h / degrees);
  const w = trainer.halfSpanM;
  const [a, b] = [trainer.noseM, -trainer.tailM];
  const box: Bounds = [
    x + Math.min(e * a, e * b) - w * Math.abs(n), y + Math.min(n * a, n * b) - w * Math.abs(e),
    x + Math.max(e * a, e * b) + w * Math.abs(n), y + Math.max(n * a, n * b) + w * Math.abs(e),
  ];
  return (["27", "18"] as const).filter(r => contact(box, r) !== "clear");
}

// SEC-070's third aircraft starts east of the field on a straight-in.
// It shares the final, slowdown, exit, stop and measured footprint of
// this landing trace, without borrowing either radio identity.
export function straightIn(tick: number, origin: number, exit: Exit) {
  if (!valid(tick) || !valid(origin) || (exit !== "D" && exit !== "E")) throw new RangeError("Unknown arrival track");
  const t = (tick - origin) * stepMs / 1000;
  const pose = t >= touchdown ? landingPose(t, exit) : patternPose(t, true);
  const after = t - (exit === "E" ? echoDelay : 0);
  const message = t === 170 ? "final Runway 27" : after === 330
    ? "clear of Runway 27 at " + (exit === "D" ? "Delta" : "Echo") : null;
  return { ...pose, occupies: occupancy(pose), message };
}

function tracks(t: number, exit: Exit): Neighbors["tracks"] {
  function track(id: Identity, pose: Pose, groundAt: number): Neighbor {
    const channelKHz = (t < groundAt ? services.tower : services.ground).channelKHz;
    return { ...id, ...pose, channelKHz, occupies: occupancy(pose) };
  }
  return [track(lead, landingPose(t, exit), 337 + (exit === "E" ? echoDelay : 0)), track(crossing, bravoPose(t), 42)];
}

function valid(tick: number) {
  return tick >= 0 && Number.isSafeInteger(tick) && Number.isSafeInteger(tick * stepMs);
}

export function startNeighbors(origin = 0, exit: Exit = "D"): Neighbors {
  if (!valid(origin) || (exit !== "D" && exit !== "E")) throw new RangeError("Unknown arrival script");
  return { origin, tick: origin, exit, tracks: tracks(0, exit), pending: null, reports: [] };
}

function transmission(t: number, tick: number, pair: Neighbors["tracks"], exit: Exit): NeighborCall | null {
  const [first, second] = pair;
  function say({ aircraft, callsign, leg, channelKHz }: Neighbor, message: string): NeighborCall {
    const text = "Skyhawk " + callsign.slice(1) + ", " + message + ".";
    return { source: "other", id: tick, tick, ...roster[aircraft], leg, text, channelKHz };
  }
  if (t === 15) return say(second, "crossing Runway 27 at Bravo");
  if (t === 30) return say(first, "left downwind Runway 27");
  if (t === 45) return say(second, "clear of Runway 27 at Bravo");
  if (t === 120) return say(first, "left base Runway 27");
  if (t === 155) return say(first, "turning final Runway 27");
  if (t === 170) return say(first, "final Runway 27");
  const after = t - (exit === "E" ? echoDelay : 0);
  const via = exit === "E" ? "Echo" : "Delta";
  if (after === 330) return say(first, "clear of Runway 27 at " + via);
  if (after === 340) return say(first, "clear of Runway 27 at " + via + ", request taxi");
  return null;
}

/** Use one absolute session tick after withdrawals. Publish occupancy
 * changes first, schedule call with SEC-049 before its radio step. Use
 * monotone absolute tick IDs for this scenario's 'other' transmissions. */
export function stepNeighbors(s: Neighbors, tick: number) {
  if (!valid(tick) || tick !== s.tick + 1) throw new RangeError("Expected one traffic step");
  const t = (tick - s.origin) * stepMs / 1000;
  const pair = tracks(t, s.exit);
  const changes: Change[] = [];
  pair.forEach(({ aircraft, occupies }, i) => {
    for (const runway of ["27", "18"] as const) {
      const occupied = occupies.includes(runway);
      if (s.tracks[i].occupies.includes(runway) !== occupied) changes.push({ tick, ...roster[aircraft], runway, occupied });
    }
  });
  const call = transmission(t, tick, pair, s.exit);
  const neighbors: Neighbors = { ...s, tick, tracks: pair, pending: call ?? s.pending };
  return { neighbors, changes, call };
}

/** A complete receipt alone updates the fixed report history. Never add
 * inferred coordinates, backfill a gap, assign a sighting or affect motion.
 * Calls never overlap each other. A later call supersedes any stale slot. */
export function hearNeighbor(s: Neighbors, delivery: {
  transmission: Transmission; receipt: Receipt; start: number; end: number;
}): Neighbors {
  const { pending } = s;
  if (!pending || delivery.transmission !== pending || delivery.start !== pending.tick || delivery.end !== s.tick + 1) return s;
  const reports = delivery.receipt.status === "received" ? [...s.reports, { ...pending, heardTick: s.tick }] : s.reports;
  return { ...s, pending: null, reports };
}

/** Input for the arrival controller only. Clear describes this traffic
 * sample. It conveys no landing authority or identification by the pilot. */
export function arrivalTraffic({ tracks }: Neighbors) {
  if (tracks.some(track => track.occupies.includes("27"))) return "occupied";
  if (tracks[0].leg === "final") return "final";
  return tracks[0].leg === "clear" ? "clear" : "unknown";
}
