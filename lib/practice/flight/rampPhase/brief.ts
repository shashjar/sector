import { clearance, compareTaxi, field, type Attempt, type Feedback, type Field } from "../../taxi";
import { groundWords, type GroundWorld } from "../ground";
import * as sketch from "../ground-route/brief";

export type Revision = keyof typeof groundWords;
export type Brief = Readonly<{ revision: Revision; tick: number; attempt: Attempt }>;

// The amended crossing begins on Alpha west of 18. Reuse the original
// comparator for its remainder without crediting or redrawing the taxi out.
export function planningField(revision: Revision): Field {
  return revision === "G3" ? { ...sketch.planningField("G1"), start: "west" } : sketch.planningField(revision);
}

export function reference(revision: Revision): Attempt {
  return revision === "G3" ? sketch.reference("G1").slice(1) : sketch.reference(revision);
}

export function recordBrief(revision: Revision, tick: number, attempt: Attempt): Brief | null {
  if (revision !== "G3") return sketch.recordBrief(revision, tick, attempt);
  if (!Array.isArray(attempt) || attempt.length > field.edges.length || attempt[0]?.kind !== "trace") return null;
  const line = sketch.recordBrief("G1", tick, [{ kind: "trace", edge: "a1" }, ...attempt]);
  return line && { revision, tick, attempt: line.attempt.slice(1) };
}

export function compareBrief(brief: Brief): Feedback {
  const { revision, tick, attempt } = brief;
  if (revision !== "G3") return sketch.compareBrief({ revision, tick, attempt });
  return compareTaxi(planningField(revision), {
    departure: clearance.departure, excerpt: groundWords.G3, reference: reference(revision),
  }, attempt);
}

const revisions = Object.keys(groundWords) as Revision[];
// This is a memory of heard words, including a superseded route until a
// complete replacement actually arrives. It cannot establish authority.
export function lastHeard(ground: GroundWorld) {
  for (let i = ground.journal.length - 1; i >= 0; i--) {
    const line = ground.journal[i];
    if (line.source !== "ground" || line.partial || line.id <= (ground.serialBase ?? 0)) continue;
    const revision = revisions.find(id => groundWords[id] === line.text);
    if (revision) return { revision, words: line.text, tick: line.tick };
  }
  return null;
}
