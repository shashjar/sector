import { clearances } from "../../clearances";
import { overQuarry, position } from "../../inboundPhase/geometry";
import { guided, type Climb, type Mode } from "../../inboundPhase/guide";
import type { Checkpoint } from "../../outboundPhase";
import type { Plane } from "../../outboundPhase/aircraft";
import { stamp } from "../../outboundPhase/sortie";
import { enterRollout } from "../../parking/transfer";
import { climbSnapshot, startPattern, stepPattern, touchdown, type Conditions, type Input, type Pattern } from "../../pattern";
import { stepMs } from "../../session";
import { copperIssue } from "../copperWeather";
import { covered } from "../weather";
import { mill } from "./field";
import { inFlight, localFlight, onWheels } from "./motion";
import { confirmed, listen, station, type Radio } from "./radio";
import { checks, rollout, stepWheels, type Wheels } from "./surface";
import { encounter, type Encounter } from "./traffic";
import type { CopperEntry, CopperReview, CopperSeat, Ending } from "./types";

export type Copper = Readonly<{
  beganAt: number;
  plane: Plane; // Global, authoritative instruments, systems and controls.
  pattern: Pattern; // Solver-local 27 geometry, ends with the contact.
  radio: Radio;
  traffic: Encounter;
  millAt: number | null;
  identified: CopperSeat["copper"]["identified"];
  guide: Mode;
  climb: Climb | null;
  assisted: boolean;
  touchdown: CopperReview["touchdown"];
  wheels: Wheels | null;
  events: readonly Checkpoint[];
  notice: string | null;
  limitation: string | null;
  end: Ending | null;
  ended: boolean;
}>;

const dt = stepMs / 1000;
const nm = 1852;

export function startCopper(input: CopperEntry): Copper | null {
  const { plane, issue } = input;
  const { vehicle } = plane;
  if (vehicle.mode !== "air" || vehicle.sample.tick !== input.air.tick || plane.reject || plane.limited
    || vehicle.sample.weather.observation.wind?.kind !== "calm" || issue.observation.wind?.kind !== "calm"
    || issue.report.notice !== copperIssue.report.notice || issue.report.code !== copperIssue.report.code
    || issue.report.time !== copperIssue.report.time) return null;
  const { tick, air } = vehicle.sample;
  const x = air.positionM[0] - mill[0], y = air.positionM[1] - mill[1];
  if (Math.abs(x) > 2 * nm || y < 5.5 * nm || y > 8.5 * nm) return null;
  const radio = station(input);
  if (!radio) return null;
  const flight = localFlight({ ...vehicle.sample, weather: issue });
  const initial = startPattern(flight, { authority: null, traffic: "unknown", withdrawn: false });
  if (!initial.ok) return null;
  // Anchor the neighbor once, at the estimated Mill time minus 30 s.
  // Thereafter no learner decision can change its path or timing.
  const epoch = tick + Math.round((Math.hypot(x, y) / 44 - 30) / dt);
  return {
    plane, beganAt: tick, pattern: initial.state, radio, traffic: encounter(tick, epoch),
    millAt: null, identified: null, guide: "off", climb: null, assisted: plane.leveling,
    wheels: null, touchdown: null, events: [stamp(plane, "Copper Lake handoff")], notice: null,
    limitation: null, end: null, ended: false,
  };
}

export function stop(w: Copper, reason: string, end: Ending = "unsupported"): Copper {
  const limitation = end === "secured" || end === "go-around" ? null : reason;
  return {
    ...w, ended: true, end, limitation, radio: { ...w.radio, grant: null },
    events: [...w.events, stamp(w.plane, reason)], notice: null,
  };
}

export function fix(w: Copper) {
  const { pattern, wheels } = w;
  return {
    phase: wheels?.phase ?? "arrival",
    mill: !wheels && !w.climb && overQuarry(pattern),
    final: !wheels && !w.climb && position(pattern).point === "final",
    clear: w.traffic.traffic === "clear",
    inRange: covered(w.plane.vehicle.sample.indications.positionM, "copper"),
  } as const;
}

function demand(w: Copper): Input {
  const { guide, plane, pattern, climb } = w;
  if (guide !== "off") return { ...guided(pattern, guide, w.millAt !== null, climb, "southbound"), goAround: !!climb };
  const { pitch, trim, roll } = plane.manual;
  const { controls } = pattern.flight.systems;
  const recovery = -pattern.flight.air.bankDeg / (20 * dt);
  return {
    pitch, trim, goAround: !!climb, roll: plane.leveling ? Math.max(-1, Math.min(1, recovery)) : roll, rudder: 0,
    throttle: plane.pending.throttle ?? controls.throttle,
    flapsDeg: plane.pending.flapsDeg ?? controls.flapsDeg,
  };
}

function fly(w: Copper, traffic: Encounter, tick: number): Copper {
  const { pattern: old, plane, radio } = w;
  const previous = { ...old, flight: { ...old.flight, indications: plane.vehicle.sample.indications } };
  const bothClear = w.traffic.traffic === "clear" && traffic.traffic === "clear";
  // The solver consumes a canonical runway token. The only decision that
  // can supply it here is this Copper exchange, never an Alder ledger.
  const grant = confirmed(radio, "land") && fix(w).final;
  const disputed = old.permission === "land" || old.permission === "disputed";
  const conditions: Conditions = {
    authority: grant ? { instruction: clearances.land, available: true }
      : disputed ? { instruction: clearances.land, available: false, disputed: true } : null,
    withdrawn: !!w.climb, traffic: bothClear ? "clear" : "unknown",
  };
  const input = demand(w);
  const pattern = stepPattern(previous, input, conditions);
  const { end } = pattern;
  if (end?.kind === "unsupported") return stop(w, "Model limit · " + end.reason);
  if (end) {
    const transfer = touchdown(pattern);
    const contact = end.contact;
    const { positionM: [xM, yM], groundMps } = contact.sample;
    const last = { ...w, pattern, touchdown: {
      tick, xM, yM, fraction: contact.airFraction, speedMps: -groundMps[0], sinkMps: -groundMps[2],
    } };
    if (!transfer) return stop(last, end.reason ?? "Unresolved contact.");
    const result = enterRollout(transfer, { brake: 0, releasePitch: w.guide === "flare" || !input.pitch });
    if (!result.ok) return stop(last, result.reason);
    const wheels = rollout(result.aircraft);
    const next = onWheels(plane, result.aircraft, 0, 0);
    if (!wheels) return stop({ ...last, plane: next }, "Contact outside the assisted rollout limits.");
    return { ...last, plane: next, wheels, guide: "off", assisted: true, notice: null };
  }
  const next = inFlight(plane, pattern.flight, input.trim);
  const millAt = w.millAt ?? (overQuarry(pattern) ? tick : null);
  const here = { ...w, pattern, plane: next, millAt };
  if (pattern.route.downwind && !old.route.downwind && (!confirmed(radio, "entry") || w.millAt === null)) {
    return stop(here, "Downwind entry unresolved. Review the Mill exchange.");
  }
  if (!w.climb && pattern.route.downwind && !pattern.route.midpoint && pattern.flight.air.positionM[0] >= 0) {
    return stop(here, "No established left downwind before midfield. Review the join.");
  }
  if (pattern.going && tick - pattern.going.tick >= 20 && climbSnapshot(pattern)) {
    return stop(here, "Positive climb after go-around · No landing or taxi authority.", "go-around");
  }
  return here;
}

function move(w: Copper, wheels: Wheels) {
  const run = stepWheels(wheels, w.plane, w.radio);
  if (!run) return stop(w, "Ground movement outside this exercise.");
  const leg = run.leg;
  const rudder = Math.sign(leg?.trace.last?.curvatureRadPerM ?? 0);
  const plane = onWheels(w.plane, run.aircraft, run.brakeHeld ? 1 : leg?.brake ?? 0, rudder);
  const notice = wheels.action && run.phase === wheels.phase && !run.exitSelected
    ? "Check the instruction, readback and measured stop before moving." : null;
  const next = { ...w, plane, wheels: run, notice: notice ?? (run.phase !== wheels.phase ? null : w.notice) };
  if (run.phase === "braking" && !leg) return stop(next, "Stopped early · Further movement unresolved.", "stopped");
  if (checks(run)?.ready) return stop(next, "Trainer A shutdown states verified at Lake apron.", "secured");
  return next;
}

export function advanceCopper(w: Copper, tick: number): Copper {
  if (w.ended) return w;
  if (tick !== w.plane.vehicle.sample.tick + 1 || tick !== w.radio.air.tick + 1 || tick !== w.traffic.targets.tick + 1
    || !Number.isSafeInteger(tick * stepMs)) return stop(w, "Inconsistent aircraft or radio tick.");
  if (w.events.length >= 128 || w.radio.calls.length >= 96 || tick - w.beganAt > 3600 / dt) {
    return stop(w, "End of the Copper Lake record.");
  }
  const traffic = encounter(tick, w.traffic.epoch);
  const next = w.wheels ? move(w, w.wheels) : fly(w, traffic, tick);
  if (next.plane.vehicle.sample.tick !== tick) return next;
  const current = { ...next, traffic };
  const landed = !w.wheels && !!next.wheels;
  const point = fix(current);
  const reception = listen(next.radio, next.plane.vehicle.sample.indications.stack.com, traffic, point, landed);
  const retire = next.ended || next.climb || next.wheels?.stoppedAt === tick || next.wheels?.parkedAt === tick;
  const radio = retire && reception.grant ? { ...reception, grant: null } : reception;
  const changes: string[] = [];
  if (w.traffic.traffic !== traffic.traffic) changes.push("Other traffic · " + traffic.traffic);
  if (next.millAt === tick) changes.push("Mill · Within 0.25 NM");
  for (const key of ["downwind", "midpoint", "base", "final"] as const) {
    if (next.pattern.route[key]?.tick === tick) changes.push("Measured " + key);
  }
  if (w.wheels?.phase !== next.wheels?.phase) changes.push(landed ? "Touchdown · Assisted rollout" : "Surface · " + next.wheels!.phase);
  if (next.wheels?.clearedAt === tick) changes.push("Tail clear of 27");
  const events = changes.length ? [...next.events, ...changes.map(detail => stamp(next.plane, detail))] : next.events;
  const committed = { ...current, radio, events };
  // Keep this arrival inside the surveyed local area. The shared pattern
  // solver has Alder Bend terrain farther west. The first sample outside
  // coverage still belongs to this clock, but can no longer finish a call.
  return point.inRange || next.ended ? committed
    : stop(committed, "Outside Copper Lake arrival range. Further flight is outside this exercise.");
}
