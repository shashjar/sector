import type { Neighbor, NeighborReport, Neighbors } from "../neighbors";
import type { Pose } from "../projection";

export { contact, protection, type Observer } from "./protection";
type Shape = Pick<Pose, "positionM" | "headingTrueDeg">;
export type Targets = Readonly<{ tick: number; shapes: readonly [Shape, Shape, ...Shape[]] }>;
export type Observation = Readonly<{
  relativeDeg: number;
  rangeM: number;
  limit: "behind" | "outside" | "weather" | "cabin" | "blocked" | "small" | "partial" | "shape";
  cue: string | null;
}>;
export type Scan = Readonly<{ targets: Targets; pair: readonly [Observation, Observation, ...Observation[]] }>;
export type Claim = "caller" | "unsure" | "negative";

// The renderer needs physical targets, never flight legs, future words,
// registration, occupancy or a controller's pending report.
export function targets({ tick, tracks }: Neighbors): Targets {
  const shape = ({ positionM, headingTrueDeg }: Neighbor): Shape => ({ positionM, headingTrueDeg });
  return { tick, shapes: [shape(tracks[0]), shape(tracks[1])] };
}

export function visualCues(scan: Scan | null) {
  return scan && scan.pair.flatMap(item => item.cue ? [item.cue] : []);
}

// Review and model only. A visible shape does not assert pilot recognition.
// Match a deliberate claim to a single resolvable target and a report this
// receiver actually completed. Never infer a sighting at a later tick.
export function association(s: Neighbors, scan: Scan | null, claim: Claim, report?: NeighborReport) {
  if (!scan || scan.targets.tick !== s.tick || scan.targets.shapes.length !== s.tracks.length
    || scan.pair.length !== s.tracks.length || !report || report.heardTick > s.tick || !s.reports.includes(report)
    || s.tracks.some((t, i) => scan.targets.shapes[i].positionM !== t.positionM
      || scan.targets.shapes[i].headingTrueDeg !== t.headingTrueDeg)) {
    return "unavailable";
  }
  if (claim !== "caller") return "unclaimed";
  const index = s.tracks.findIndex(t => t.aircraft === report.aircraft && t.callsign === report.callsign);
  if (index < 0 || !scan.pair[index].cue || scan.pair[index].limit !== "shape"
    || scan.pair.some((item, i) => i !== index && item.cue)) {
    return "unresolved";
  }
  return "consistent";
}
