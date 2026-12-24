import { crossesShelf, outside, reading } from "../airwork/flight";
import { arrivalAuthority, changeArrival, type Arrival } from "../arrivalRadio";
import { clearances, closeMovement } from "../clearances";
import { field } from "../fixtures/localLesson";
import { groundConditions, observeGround } from "../ground";
import type { Plane } from "../outboundPhase/aircraft";
import { stamp } from "../outboundPhase/sortie";
import { enterRollout } from "../parking/transfer";
import { climbSnapshot, startPattern, stepPattern, touchdown, type Conditions, type Input } from "../pattern";
import { stepMs } from "../session";
import type { Approach } from "./approach";
import { overQuarry, position } from "./geometry";
import { guided } from "./guide";
import { authorized, finishRadio, prepareRadio, type Coverage } from "./radio";
import { moveTraffic } from "./traffic";
import type { AuthorityRecord } from "./types";

function input(w: Approach): Input {
  const { pattern, plane, guide } = w;
  if (guide !== "off") return { ...guided(pattern, guide, !!w.quarry, w.climb), goAround: w.go };
  const { pitch, roll, trim } = plane.manual;
  const { air, systems } = pattern.flight;
  const fullStep = 20 * stepMs / 1000;
  return {
    throttle: plane.pending.throttle ?? systems.controls.throttle,
    flapsDeg: plane.pending.flapsDeg ?? systems.controls.flapsDeg, pitch, trim, rudder: 0,
    roll: plane.leveling ? Math.max(-1, Math.min(1, -air.bankDeg / fullStep)) : roll,
    goAround: w.go,
  };
}

function permissions(w: Approach, tick: number, tower: Arrival, state: AuthorityRecord["state"]) {
  const circuit = tower.previous.length + 1;
  const last = w.permissions.at(-1);
  if (last?.state === state && last.circuit === circuit) return w.permissions;
  return [...w.permissions, { tick, circuit, state }];
}

function status(tower: Arrival): AuthorityRecord["state"] {
  if (tower.touchdown === "authorized") return "used";
  if (tower.touchdown || tower.ended) return "unresolved";
  if (tower.goAround) return "withdrawn";
  if (arrivalAuthority(tower)) return "acknowledged";
  if (tower.phase !== "land") return "open";
  if (tower.disputed) return "disputed";
  return tower.heard ? "heard" : "issued";
}

export function failed(w: Approach, limitation: string): Approach {
  const { radio, plane } = w;
  const tower = { ...radio.tower, ledger: closeMovement(radio.tower.ledger) };
  return {
    ...w, radio: { ...radio, tower }, limitation, events: [...w.events, stamp(plane, limitation)],
    permissions: permissions(w, plane.vehicle.sample.tick + 1, tower, "unresolved"),
  };
}

const markNames = {
  downwind: "South downwind", wrongSide: "North of field", midpoint: "Midfield", abeam: "Abeam 27",
  base: "Base", overshoot: "Across extended north edge", final: "Final",
} as const;

/** Single 50 ms transaction. Use the old physical observation and this
 * interval's withdrawals and pilot decisions at contact. Only then may
 * a newly completed radio readback affect a subsequent interval. */
export function advance(w: Approach, tick: number, coverage?: Coverage): Approach {
  const { pattern: old, trial, radio: prior } = w;
  const { air, indications } = old.flight;
  const [x, , z] = air.positionM;
  const { com } = indications.stack;
  const update = trial === "amended" && tick === w.beganAt + 1200 ? groundConditions(tick) : null;
  const flight = update ? { ...old.flight, weather: update } : old.flight;
  const traffic = moveTraffic(w.traffic, tick, flight.weather);
  const tower = prior.tower;
  const entry = trial === "amended" && tower.instruction?.script === "entry" && tower.phase === "report"
    ? tower.journal.findLast(row => row.report?.intent === "entry") : null;
  const radio = prepareRadio(prior, {
    tick, com, fix: position(old), visible: w.measured === true, traffic, update,
    amend: !!entry?.finished && tick >= entry.finished + 240,
    continueApproach: old.route.leg === "downwind" && air.positionM[1] < 0 && x >= 1900
      && traffic.leader.positionM[0] <= field.pattern.final[0],
    withdraw: old.route.leg === "final" && x <= 1250 && traffic.status === "occupied",
  });
  const crossing = air.groundMps[2] < 0 && z + air.groundMps[2] * (stepMs / 1000) <= 0;
  const permission = crossing ? authorized(radio) : arrivalAuthority(radio.tower);
  const checking = radio.tower.phase === "land" && radio.tower.disputed &&
    (old.permission === "land" || old.permission === "disputed") && radio.tower.ledger.some(row =>
      row.instruction.revision === clearances.land.revision && !row.retiredBy && row.next === 0 && row.acknowledged);
  const obstacle = traffic.status === "occupied" || w.traffic.status === "occupied";
  const conditions: Conditions = {
    authority: checking ? { instruction: clearances.land, available: false, disputed: true }
      : { instruction: clearances.land, available: permission },
    traffic: obstacle ? "occupied" : traffic.status === "clear" ? "clear" : "unknown",
    withdrawn: !!radio.tower.goAround || radio.tower.ended,
  };
  const applied = input(w);
  const next = stepPattern(update ? { ...old, flight } : old, applied, conditions);
  const { end } = next;
  if (end?.kind === "unsupported") return failed({ ...w, pattern: next }, "Model limit · " + end.reason);
  const sample = end?.contact.sample ?? next.flight.air;
  if (crossesShelf(air, sample)) return failed(w, "Practice shelf boundary.");
  let physical = radio.tower;
  const changes: string[] = [];
  if (traffic.status !== w.traffic.status) changes.push("Preceding aircraft · " + traffic.status);
  if (physical.goAround === "tower" && !tower.goAround) changes.push("Tower go-around issued");
  let wheels = w.wheels;
  let limitation: string | null = null;
  let pattern = next;
  if (end) {
    const transfer = touchdown(next);
    const result = transfer && enterRollout(transfer, { brake: 0, releasePitch: w.guide === "flare" || !applied.pitch });
    physical = changeArrival(physical, { kind: "touchdown", runway: "27", supported: !!result?.ok }, tick);
    if (result?.ok && physical.touchdown === "authorized") {
      wheels = result.aircraft;
      changes.push("Touchdown · Landing instruction used once");
    } else limitation = end.reason ?? (result && !result.ok ? result.reason : "Unresolved contact");
  } else {
    if (next.flight.tick !== tick || !outside(next.flight) || !reading(next.flight)) return failed(w, "Required indication unavailable.");
    if (physical.position.point !== "climb" && climbSnapshot(next)) {
      physical = changeArrival(physical, { kind: "climb" }, tick);
      changes.push("Positive climb after go-around");
    }
  }
  const settled = finishRadio({ ...radio, tower: physical }, tick, com, coverage);
  const controller = settled.tower;
  // At the first measured left departure from the settled downwind,
  // compare only words completed BEFORE this interval. A final word
  // arriving on the turn step cannot authorize it retrospectively.
  const turning = (old.route.leg === "downwind" && !!old.route.midpoint && (sample.bankDeg < -5 || sample.courseTrueDeg < 75))
    || (!old.route.base && !!next.route.base);
  if (turning && !next.going && radio.tower.base?.received === null) {
    limitation = "Base turn unresolved. Check what you received before turning.";
  }
  // A closed-traffic request belongs to the departure call. Starting a
  // crosswind needs its own earlier receipt and readback. Do not retroactively
  // repair a turn with a reply ending in this same interval.
  // During an unreported go-around the old route still has a downwind
  // mark. Its clearance is closed. A measured climb starts a new upwind
  // even before the pilot can get a word in. Never block the climb itself.
  const upwind = old.going ? tower.position.point === "climb" : !old.route.downwind;
  if (tower.departure && upwind && !w.go
    && Math.abs(air.bankDeg) <= 5 && Math.abs(air.courseTrueDeg - 270) <= 10
    && (Math.abs(sample.bankDeg) > 5 || Math.abs(sample.courseTrueDeg - 270) > 10)
    && (radio.tower.phase !== "report" || radio.tower.pending.pilot || radio.tower.pending.tower)) {
    limitation = "Crosswind unresolved. Review the left traffic instruction and your readback.";
  }
  if (controller.base?.received === tick) changes.push("Base at pilot’s discretion received");
  if (controller.previous.length !== tower.previous.length && !end) {
    const result = startPattern(next.flight, { authority: null, traffic: conditions.traffic, withdrawn: false });
    if (!result.ok) return failed(w, "Unsupported rejoin · " + result.reason);
    pattern = result.state;
    changes.push("New circuit · Fresh assignment required");
  }
  const quarry = w.quarry ?? (overQuarry(next) ? tick : null);
  if (quarry && !w.quarry) changes.push("Quarry · Within 0.25 NM");
  for (const key of Object.keys(markNames) as (keyof typeof markNames)[]) {
    if (next.route[key] && !old.route[key]) changes.push(markNames[key]);
  }
  if (update) changes.push("New information issued");
  if (settled.ground.heard !== prior.ground.heard && settled.ground.heard?.report.revision !== prior.ground.heard?.report.revision) {
    changes.push("New information received");
  }
  const report = settled.reports.at(-1);
  if (report?.finished === tick) changes.push(report.claim === "unseen" ? "Reported negative contact"
    : "Reported in sight · " + (report.supported ? "View supported" : "View unconfirmed"));
  else if (tower.sequence?.supported && controller.sequence && !controller.sequence.supported) {
    changes.push("Visual continuity lost");
  }
  if (arrivalAuthority(controller) && !arrivalAuthority(tower)) changes.push("Landing receipt and readback");
  if (controller.ended || observeGround(settled.ground).ended) limitation ??= "End of the local radio record.";
  if (w.events.length + changes.length >= 256) limitation ??= "End of the local flight record.";
  if (limitation) changes.push(limitation);
  const finalRadio = limitation ? { ...settled, tower: { ...controller, ledger: closeMovement(controller.ledger) } } : settled;
  const plane: Plane = {
    ...w.plane, pending: {}, manual: { ...w.plane.manual, trim: applied.trim },
    leveling: w.plane.leveling && Math.abs(sample.bankDeg) > 1e-10,
    vehicle: wheels ? { mode: "taxi", sample: wheels } : { mode: "air", sample: pattern.flight },
  };
  const events = changes.length ? [...w.events, ...changes.map(detail => stamp(plane, detail))] : w.events;
  return {
    ...w, plane, pattern, radio: finalRadio, traffic, quarry, wheels, events, limitation, measured: null, go: false,
    permissions: permissions(w, tick, controller, limitation ? "unresolved" : status(controller)),
    guide: wheels ? "off" : w.guide, notice: wheels ? "Touchdown · Rollout is outside this exercise." : w.notice,
  };
}
