import type { Destination } from "../../crossCountry/navigation";
import { position } from "../../inboundPhase/geometry";
import type { TrafficReport } from "../../inboundPhase/types";
import { sample, station, type Aim, type Sample } from "./geometry";
import { workload, type ArrivalStage, type Flying, type Workload } from "./workload";

export { distances, type Aim, type Sample } from "./geometry";
export type Objective = Readonly<{
  aim: Aim;
  expectation: "rise" | "steady" | "fall" | "unsure";
  workload: string;
}>;
export const defaultObjective: Objective = { aim: "blocks", expectation: "unsure", workload: "" };
export const workloadLimit = 240;

export function validObjective(o: Objective) {
  return !!o && (o.aim === "blocks" || o.aim === "numbers")
    && ["rise", "steady", "fall", "unsure"].includes(o.expectation)
    && typeof o.workload === "string" && o.workload.length <= workloadLimit;
}

export type FocusStage = Flying | { kind: "turn"; reason: string };
type Approach = Readonly<{
  circuit: number;
  samples: readonly Sample[];
  traffic?: Pick<TrafficReport, "finished" | "claim" | "supported">;
  goAround?: number;
  end?: "contact" | "unresolved" | "limit";
  contactAt?: number;
}>;
type Visit = Readonly<{
  destination: Destination;
  since: number;
  transit: boolean;
  work: Workload;
  approaches: readonly Approach[];
  turn?: { tick: number; reason: string };
}>;
export type Focus = Readonly<{
  objective: Objective;
  tick: number;
  visits: readonly Visit[];
  truncated: boolean;
}>;

export function beginFocus(objective: Objective, tick: number): Focus {
  if (!validObjective(objective) || !Number.isSafeInteger(tick) || tick < 0) throw new RangeError("Invalid landing objective");
  const { aim, expectation, workload } = objective;
  return { objective: { aim, expectation, workload }, tick, visits: [], truncated: false };
}

function approach(row: Approach, stage: ArrivalStage, tick: number, aim: Aim): Approach {
  const { pattern, guide, plane, wheels, limitation } = stage.flight;
  const { flight, end } = pattern;
  const report = stage.kind === "alder" && stage.flight.radio.reports.at(-1);
  if (report && report.circuit === row.circuit && report.finished === tick) {
    const { finished, claim, supported } = report;
    row = { ...row, traffic: { finished, claim, supported } };
  }
  // The command consumes an interval. A late decision can still contact
  // the pavement inside it. Keep both facts and no extra airborne sample.
  if (pattern.going && row.goAround === undefined) row = { ...row, goAround: tick };
  if (end?.kind === "intersection") return wheels && !end.reason
    ? { ...row, end: "contact", contactAt: tick }
    : { ...row, end: "unresolved" };
  if (end || limitation) return { ...row, end: "limit" };
  if (pattern.going || flight.tick !== tick || pattern.route.leg !== "final") return row;
  const at = station(flight.air.positionM[0]);
  if (!at || row.samples.some(s => s.at <= at) || position(pattern).point !== "final") return row;
  return { ...row, samples: [...row.samples, sample(at, aim, flight, guide, plane.leveling)] };
}

const maxVisits = 4, maxApproaches = 8;

// Observe each committed interval in the active phase, including the
// contact handoff. Never keep the controller world, raw calls or frames.
export function noteFocus(f: Focus, tick: number, stage: FocusStage): Focus {
  if (f.truncated || !Number.isSafeInteger(tick) || tick <= f.tick) return f;
  const last = f.visits.at(-1);
  const earlier = () => f.visits.slice(0, -1);
  if (stage.kind === "turn") {
    if (!last || last.turn) return f;
    const turn = { tick, reason: stage.reason.slice(0, 600) };
    return { ...f, tick, visits: [...earlier(), { ...last, turn }] };
  }
  // The old arrival remains in the host’s history through parking.
  // A late read must not create another visit after a turnaround.
  const radio = stage.kind === "transit" ? stage.radio : stage.flight.radio;
  if (radio.air.tick !== tick) return f;
  const destination = stage.kind === "transit" ? stage.destination : stage.kind;
  const start = !last || !!last.turn || last.destination !== destination;
  if (start && f.visits.length >= maxVisits) return { ...f, truncated: true };
  const visit: Visit = start ? { destination, since: tick, transit: stage.kind === "transit", work: {}, approaches: [] } : last;
  const work = workload(visit.work, stage, visit.since, tick);
  let { approaches } = visit;
  if (stage.kind !== "transit") {
    const circuit = stage.kind === "alder" ? stage.flight.radio.tower.previous.length + 1 : 1;
    const prior = approaches.at(-1);
    if (!prior || circuit > prior.circuit) {
      if (approaches.length >= maxApproaches) return { ...f, truncated: true };
      const row = approach({ circuit, samples: [] }, stage, tick, f.objective.aim);
      approaches = [...approaches, row];
    } else if (prior.circuit === circuit && !prior.end) {
      const row = approach(prior, stage, tick, f.objective.aim);
      if (row !== prior) approaches = [...approaches.slice(0, -1), row];
    }
  }
  if (!start && work === visit.work && approaches === visit.approaches) return { ...f, tick };
  return { ...f, tick, visits: [...(start ? f.visits : earlier()), { ...visit, work, approaches }] };
}

function motion({ samples }: Approach) {
  const [first, middle, last] = samples;
  if (first?.angleDeg == null || middle?.angleDeg == null || last?.angleDeg == null) return null;
  return last.angleDeg - first.angleDeg;
}

// Detached, stopped comparison only. Positive angles move up in the
// fixed forward image. Three samples cannot prove a steady path between.
export function compareFocus({ objective, visits, truncated }: Focus) {
  return {
    objective, truncated,
    visits: visits.map(v => ({
      ...v, approaches: v.approaches.map(row => ({ ...row, changeDeg: motion(row) })),
    })),
  };
}
export type FocusReview = ReturnType<typeof compareFocus>;
