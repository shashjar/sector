// A pencil line is evidence of a plan only. Keep the original schematic
// (docs/product/taxi.md) independent of the metric field and controller.
import { clearance, compareTaxi, field, type Action, type Attempt, type Feedback, type Field } from "../../taxi";

export type Brief = Readonly<{ revision: "G1" | "G2" | "charlieStop"; tick: number; attempt: Attempt }>;

export function planningField(revision: Brief["revision"]): Field {
  // After crossing, ask about the next junction. Do not add the completed
  // crossing to a learner's new line or treat the fork as already flown.
  return revision === "charlieStop" ? { ...field, start: "east" } : field;
}

export function reference(revision: Brief["revision"]): Attempt {
  switch (revision) {
    case "G1": return clearance.reference;
    case "G2": return [{ kind: "trace", edge: "a1" }, { kind: "stop", at: "west" }];
    case "charlieStop": return [{ kind: "trace", edge: "c1" }, { kind: "stop", at: "c" }];
  }
}

export function recordBrief(revision: Brief["revision"], tick: number, attempt: Attempt): Brief | null {
  if (!Number.isSafeInteger(tick) || tick < 0 || !(revision === "G1" || revision === "G2" || revision === "charlieStop")) return null;
  if (!Array.isArray(attempt) || !attempt.length || attempt.length > field.edges.length + 1) return null;
  let here = planningField(revision).start;
  const line: Action[] = [];
  for (const [index, next] of attempt.entries()) {
    if (next?.kind === "stop") {
      if (!index || index !== attempt.length - 1 || next.at !== here) return null;
      line.push({ kind: "stop", at: here });
    } else {
      const edge = next?.kind === "trace" && field.edges.find(e => e.id === next.edge && e.from === here);
      if (!edge) return null;
      line.push({ kind: "trace", edge: edge.id });
      here = edge.to;
    }
  }
  return { revision, tick, attempt: line };
}

export function compareBrief({ revision, tick, attempt }: Brief): Feedback {
  if (revision === "G1") return compareTaxi(field, clearance, attempt);
  // The original comparator binds its hold to an outgoing crossing of
  // the departure runway. Neither amendment has that meaning.
  if (!recordBrief(revision, tick, attempt)) return { kind: "uncertain", reason: "attempt" };
  const [leg, stop] = reference(revision);
  for (const [index, target] of [leg, stop].entries()) {
    const next = attempt[index];
    if (!next) return { kind: "difference", index, reason: "missing-stop" };
    if (next.kind === "stop" && target.kind === "stop" && next.at === target.at) return { kind: "match" };
    if (next.kind === "trace" && target.kind === "trace" && next.edge === target.edge) continue;
    const crossing = next.kind === "trace" && field.edges.find(edge => edge.id === next.edge)?.crosses;
    return { kind: "difference", index, reason: crossing ? "unscripted-crossing" : "turn" };
  }
  return { kind: "uncertain", reason: "scenario" };
}
