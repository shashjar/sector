import { expect, it } from "vitest";
import { controlReadings, trimPosition } from "./seat";
import { cockpitSeat, startCockpit } from "../cockpit";

it("describes trim as a fraction of wheel travel from center on both displays", () => {
  const controls = cockpitSeat(startCockpit("ready")).controls;
  for (const [trim, label] of [
    [0.537, "54% nose up"],
    [-0.25, "25% nose down"],
    [0, "centered"],
    [1, "100% nose up"],
    [-1, "100% nose down"],
    [-0.003, "<1% nose down"],
  ] as const) {
    expect(trimPosition(trim)).toBe(label);
    expect(controlReadings({ ...controls, trim })).toContainEqual(["Trim", label]);
  }
});
