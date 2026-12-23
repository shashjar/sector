import { expect, it } from "vitest";
import { clearance, compareTaxi, field, type Action, type Attempt, type Field } from "./index";

const trace = (edge: string): Action => ({ kind: "trace", edge });
const stop = (at: string): Action => ({ kind: "stop", at });
const approach = ["a1", "x18", "a2", "b1"].map(trace);

it("compares both worked examples without changing the supplied data", () => {
  const match = [...approach, stop("b")];
  const beyond = [...approach, trace("x27")];
  const before = structuredClone({ field, clearance, match, beyond });
  expect(clearance.reference).toEqual(match);
  for (let i = 0; i < 2; i++) {
    expect(compareTaxi(field, clearance, match)).toEqual({ kind: "match" });
    expect(compareTaxi(field, clearance, beyond)).toEqual({
      kind: "difference", index: 4, reason: "unscripted-crossing",
    });
  }
  expect({ field, clearance, match, beyond }).toEqual(before);
});

it("distinguishes every incomplete prefix from an empty drawing", () => {
  expect(compareTaxi(field, clearance, [])).toEqual({ kind: "empty" });
  for (let index = 1; index <= approach.length; index++) {
    expect(compareTaxi(field, clearance, approach.slice(0, index))).toEqual({
      kind: "difference", index, reason: index === 4 ? "missing-stop" : "partial",
    });
  }
});

it.each([
  { attempt: [trace("a1"), trace("a2")], index: 1, reason: "omitted-segment" },
  { attempt: [trace("a1"), trace("b1"), stop("b")], index: 1, reason: "omitted-segment" },
  { attempt: [trace("x18")], index: 0, reason: "omitted-segment" },
  { attempt: [trace("a1"), stop("west")], index: 1, reason: "early-stop" },
  { attempt: [trace("a1"), trace("x18"), trace("c1"), stop("c")], index: 2, reason: "turn" },
  { attempt: [trace("a1"), trace("x18"), trace("c1"), trace("unknown")], index: 2, reason: "turn" },
])("identifies $reason at step index $index in $attempt", ({ attempt, index, reason }) => {
  expect(compareTaxi(field, clearance, attempt)).toEqual({ kind: "difference", index, reason });
});

it("requires an explicitly scripted crossing at this step, even for the same runway", () => {
  const different = {
    ...field,
    edges: [...field.edges, { id: "other", from: "west", to: "c", via: "Charlie", crosses: "18" }],
  } satisfies Field;
  expect(compareTaxi(different, clearance, [trace("a1"), trace("other")])).toEqual({
    kind: "difference", index: 1, reason: "unscripted-crossing",
  });
});

it.each([
  [trace("unknown")],
  [trace("a1"), trace("a1")],
  [trace("a1"), trace("c1")],
  [trace("a1"), trace("x27")],
  [stop("park")],
  [trace("a1"), stop("b")],
  [...approach, stop("unknown")],
  [...clearance.reference, trace("x27")],
  [...clearance.reference, stop("b")],
].map(attempt => ({ attempt })))("withholds judgment for an impossible attempt $attempt", ({ attempt }) => {
  expect(compareTaxi(field, clearance, attempt)).toEqual({ kind: "uncertain", reason: "attempt" });
});

it.each([
  [],
  [stop("park")],
  [trace("a1"), stop("west")],
  [trace("unknown"), stop("b")],
  [trace("a1"), trace("a2"), trace("b1"), stop("b")],
  [trace("a1"), stop("west"), ...approach.slice(1), stop("b")],
  [...approach, stop("west")],
  [...approach, trace("x27"), stop("far")],
  approach,
].map(reference => ({ reference })))("rejects a broken reference $reference before comparing", ({ reference }) => {
  expect(compareTaxi(field, { ...clearance, reference }, [])).toEqual({ kind: "uncertain", reason: "scenario" });
});

it("rejects an earlier crossing of the departure runway even with a valid final stop", () => {
  const edges = field.edges.map(edge => edge.id === "x18" ? { ...edge, crosses: "27" as const } : edge);
  expect(compareTaxi({ ...field, edges }, clearance, clearance.reference)).toEqual({
    kind: "uncertain", reason: "scenario",
  });
});

it("uses the field and reference supplied by the caller", () => {
  const reference = [trace("a1"), stop("west")];
  const short = { excerpt: "Runway one eight, taxi via Alpha.", departure: "18" as const, reference };
  expect(compareTaxi(field, short, reference)).toEqual({ kind: "match" });
  expect(compareTaxi(field, short, approach)).toEqual({
    kind: "difference", index: 1, reason: "unscripted-crossing",
  });
});

it("rejects invalid or ambiguous choices even off the scripted route", () => {
  const { places, edges } = field;
  const charlie = edges.find(edge => edge.id === "c1")!;
  const broken: Field[] = [
    { ...field, start: "unknown" },
    { ...field, places: [...places, places[0]] },
    { ...field, places: [...places, { id: "overlap", label: "East ramp", xy: places[0].xy }] },
    { ...field, places: [...places, { id: "bad", label: "Other", xy: [NaN, 0] }] },
    { ...field, edges: [...edges, charlie] },
    { ...field, edges: [...edges, { ...charlie, id: "copy" }] },
    { ...field, edges: [...edges, { ...charlie, id: "bad", from: "unknown" }] },
    { ...field, edges: [...edges, { ...charlie, id: "bad", to: "unknown" }] },
    {
      ...field,
      places: [...places, { id: "c2", label: " Charlie  before  27 ", xy: [290, 164] }],
      edges: [...edges, { ...charlie, id: "second", to: "c2" }],
    },
  ];
  for (const scenario of broken) {
    expect(compareTaxi(scenario, clearance, clearance.reference)).toEqual({ kind: "uncertain", reason: "scenario" });
  }
});

it("handles malformed actions without treating them as empty or matched", () => {
  for (const value of [null, {}, [null], [{ kind: "move", edge: "a1" }], new Array(2)]) {
    const attempt = value as Attempt;
    expect(compareTaxi(field, clearance, attempt)).toEqual({ kind: "uncertain", reason: "attempt" });
    expect(compareTaxi(field, { ...clearance, reference: attempt }, [])).toEqual({
      kind: "uncertain", reason: "scenario",
    });
  }
});
