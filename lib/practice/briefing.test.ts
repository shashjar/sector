import { expect, test } from "vitest";
import { briefingText, buildBriefing, checkpoints, evidence } from "./briefing";

const route = { route: "Day lesson", stops: "A\r\n \r\nB\r\nC", inbound: "Back to A" };

test("custom route preserves order and repeated positions and starts with no sample data", () => {
  const plan = buildBriefing({ ...route, stops: route.stops + "\nB" })!;
  expect(plan.sample).toBe(false);
  expect(Object.values(plan.reports)).toEqual(["", "", "", "", ""]);
  expect(checkpoints(plan).map(p => p.title)).toEqual(["A", "B", "C", "B", "Back to A"]);
  expect(checkpoints(plan)[2].reflection).not.toContain("ridge");
});

test("requires a route, at least one outbound checkpoint, a destination and a return", () => {
  for (const input of [{ route: " " }, { stops: "A\n\nB" }, { stops: "A\n".repeat(13) }, { inbound: " " }]) {
    expect(buildBriefing({ ...route, ...input })).toBeNull();
  }
  expect(buildBriefing({ ...route, stops: "A\n".repeat(12) })).toBeTruthy();
});

test("download labels all five fictional sources and keeps return answers distinct", () => {
  const plan = buildBriefing()!;
  const points = checkpoints(plan);
  const text = briefingText(plan, points.map(({ stage }) => ({ changes: stage, decision: "Revisit " + stage })),
    { notam: "Closed", tfr: "Avoid", revision: "Postpone the lesson" });
  expect(text).toContain("Postpone the lesson");
  expect(text).toContain("restriction covers the pass");
  expect(text).toContain("FICTIONAL EXAMPLE");
  for (const product of evidence) expect(text).toContain(product.sample);
  expect(text).toContain("Revisit Return flight");
  expect(text).not.toContain(points[1].reflection);
});
