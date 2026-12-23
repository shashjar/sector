export type Point = readonly [number, number];
export type Runway = "18" | "27";
export type Place = Readonly<{ id: string; label: string; xy: Point }>;
export type Edge = Readonly<{
  id: string;
  from: string;
  to: string;
  via: "Alpha" | "Bravo" | "Charlie";
  crosses?: Runway;
}>;
export type Field = Readonly<{
  start: string;
  places: readonly Place[];
  edges: readonly Edge[];
}>;
export type Action =
  | { readonly kind: "trace"; readonly edge: string }
  | { readonly kind: "stop"; readonly at: string };
export type Attempt = readonly Action[];
export type Clearance = Readonly<{
  excerpt: string;
  departure: Runway;
  reference: Attempt;
}>;
export type Feedback =
  | { kind: "empty" }
  | { kind: "match" }
  | { kind: "uncertain"; reason: "scenario" | "attempt" }
  | { kind: "difference"; index: number;
      reason: "partial" | "missing-stop" | "early-stop" | "omitted-segment"
            | "turn" | "unscripted-crossing" };
export type TraceProps = Readonly<{
  field: Field; attempt: Attempt;
} & (
  | { phase: "edit"; append: (action: Action) => void }
  | { phase: "review"; reference: Attempt }
)>;

// Original fictional schematic in 480 × 360 drawing units.
export const field: Field = {
  start: "park",
  places: [
    { id: "park", label: "West ramp", xy: [40, 280] },
    { id: "west", label: "Alpha west of 18", xy: [152, 280] },
    { id: "east", label: "Alpha east of 18 at Charlie", xy: [288, 280] },
    { id: "corner", label: "Alpha at Bravo", xy: [396, 280] },
    { id: "c", label: "Charlie before 27", xy: [288, 164] },
    { id: "b", label: "Bravo before 27", xy: [396, 164] },
    { id: "far", label: "Bravo beyond 27", xy: [396, 36] },
  ],
  edges: [
    { id: "a1", from: "park", to: "west", via: "Alpha" },
    { id: "x18", from: "west", to: "east", via: "Alpha", crosses: "18" },
    { id: "a2", from: "east", to: "corner", via: "Alpha" },
    { id: "c1", from: "east", to: "c", via: "Charlie" },
    { id: "b1", from: "corner", to: "b", via: "Bravo" },
    { id: "x27", from: "b", to: "far", via: "Bravo", crosses: "27" },
  ],
};

export const clearance: Clearance = {
  excerpt: "Runway two seven, taxi via Alpha, Bravo. Cross Runway one eight at Alpha.",
  departure: "27",
  reference: [
    { kind: "trace", edge: "a1" },
    { kind: "trace", edge: "x18" },
    { kind: "trace", edge: "a2" },
    { kind: "trace", edge: "b1" },
    { kind: "stop", at: "b" },
  ],
};

const hasText = (value: string) => typeof value === "string" && value.trim().length > 0;
const isRunway = (value: string) => value === "18" || value === "27";

function indexField(field: Field) {
  if (!Array.isArray(field?.places) || !Array.isArray(field.edges)) return null;
  const labels = new Map<string, string>();
  const positions = new Set<string>();
  for (const place of field.places) {
    if (!hasText(place?.id) || labels.has(place.id) || !hasText(place.label)) return null;
    const { xy } = place;
    if (!Array.isArray(xy) || xy.length !== 2 || !Number.isFinite(xy[0]) || !Number.isFinite(xy[1])) return null;
    if (positions.has(xy.join())) return null;
    positions.add(xy.join());
    labels.set(place.id, place.label.trim().replace(/\s+/g, " "));
  }
  if (!labels.has(field.start)) return null;

  const edges = new Map<string, Edge>();
  const segments = new Set<string>();
  const names = new Set<string>();
  for (const edge of field.edges) {
    if (!hasText(edge?.id) || edges.has(edge.id)) return null;
    const { from, to, via, crosses } = edge;
    if (from === to || !labels.has(from) || !labels.has(to)) return null;
    if (via !== "Alpha" && via !== "Bravo" && via !== "Charlie") return null;
    if (crosses !== undefined && !isRunway(crosses)) return null;

    // Two different IDs must be distinguishable both on the diagram and by name.
    const segment = JSON.stringify([from, to]);
    const name = JSON.stringify([from, via, crosses, labels.get(to)]);
    if (segments.has(segment) || names.has(name)) return null;
    segments.add(segment);
    names.add(name);
    edges.set(edge.id, edge);
  }
  return edges;
}

function validReference(field: Field, clearance: Clearance, edges: ReadonlyMap<string, Edge>) {
  if (!hasText(clearance?.excerpt) || !isRunway(clearance.departure)) return false;
  const { reference, departure } = clearance;
  if (!Array.isArray(reference) || reference.length < 2) return false;

  let at = field.start;
  for (const action of reference.slice(0, -1)) {
    if (action?.kind !== "trace") return false;
    const edge = edges.get(action.edge);
    if (!edge || edge.from !== at || edge.crosses === departure) return false;
    at = edge.to;
  }
  // In this schematic the outgoing runway edge locates the near holding point.
  // It never authorizes a crossing.
  const stop = reference.at(-1);
  return stop?.kind === "stop" && stop.at === at &&
    field.edges.some(edge => edge.from === at && edge.crosses === departure);
}

/** Compare a drawing with the scripted actions. The first difference ends comparison. */
export function compareTaxi(field: Field, clearance: Clearance, attempt: Attempt): Feedback {
  const edges = indexField(field);
  if (!edges || !validReference(field, clearance, edges)) return { kind: "uncertain", reason: "scenario" };

  const uncertain = { kind: "uncertain", reason: "attempt" } as const;
  if (!Array.isArray(attempt)) return uncertain;
  if (attempt.length === 0) return { kind: "empty" };

  const { reference } = clearance;
  let at = field.start;
  for (const [index, action] of attempt.entries()) {
    const expected = reference[index];
    if (action?.kind === "stop") {
      if (index === 0 || action.at !== at) return uncertain;
      if (expected.kind !== "stop") return { kind: "difference", index, reason: "early-stop" };
      return index === attempt.length - 1 ? { kind: "match" } : uncertain;
    }
    if (action?.kind !== "trace") return uncertain;
    const edge = edges.get(action.edge);
    if (!edge) return uncertain;
    if (edge.from !== at) {
      // Only a jump ahead in the script is evidence of a gap. Never fill it in.
      const later = reference.slice(index + 1).some(step => step.kind === "trace" && step.edge === edge.id);
      return later ? { kind: "difference", index, reason: "omitted-segment" } : uncertain;
    }
    if (expected.kind !== "trace" || expected.edge !== edge.id) {
      return { kind: "difference", index, reason: edge.crosses ? "unscripted-crossing" : "turn" };
    }
    at = edge.to;
  }

  const index = attempt.length;
  return { kind: "difference", index, reason: reference[index].kind === "stop" ? "missing-stop" : "partial" };
}
