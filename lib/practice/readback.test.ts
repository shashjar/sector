import { describe, expect, it } from "vitest";
import { compareDetail, readbacks } from "./readback";

const [taxi, vector, handoff, code] = readbacks;

describe("scripted readback notes", () => {
  it("accepts each full copy and separates omissions from differences", () => {
    for (const { details } of readbacks) {
      for (const detail of details) {
        expect(compareDetail(detail, detail.script)).toBe("Match");
        expect(compareDetail(detail, "   ")).toBe("Missing");
        for (const extra of ["?", " or another", " cancel", " say again"]) {
          expect(compareDetail(detail, detail.script + extra)).toBe("Review");
        }
      }
    }
  });

  it("accepts limited equivalent shorthand without matching embedded fragments", () => {
    expect(compareDetail(taxi.details[0], "  cessna  246SP  ")).toBe("Match");
    expect(compareDetail(taxi.details[0], "N264SP")).toBe("Review");
    expect(compareDetail(taxi.details[0], "6SP")).toBe("Review");
    expect(compareDetail(taxi.details[1], "HOLDING SHORT")).toBe("Match");
    expect(compareDetail(taxi.details[1], "unable, hold short")).toBe("Review");
    expect(compareDetail(taxi.details[1], "cross")).toBe("Review");
    expect(compareDetail(taxi.details[2], "28 right")).toBe("Match");
    for (const side of ["28", "28L", "28L, correction 28R"]) {
      expect(compareDetail(taxi.details[2], side)).toBe("Review");
    }
  });

  it("accepts the spoken values in the script when typed out", () => {
    expect(compareDetail(taxi.details[2], "runway two eight right")).toBe("Match");
    expect(compareDetail(taxi.details[2], "runway two eight")).toBe("Review");
    expect(compareDetail(vector.details[2], "heading zero eight zero")).toBe("Match");
    expect(compareDetail(vector.details[4], "four thousand")).toBe("Match");
    expect(compareDetail(handoff.details[3], "one one eight point six five")).toBe("Match");
    expect(compareDetail(code.details[1], "zero four six two")).toBe("Match");
    expect(compareDetail(code.details[1], "four six two")).toBe("Review");
  });

  it("keeps directions and leading zeroes distinct and avoids numeric coercion", () => {
    expect(compareDetail(vector.details[1], "right")).toBe("Review");
    expect(compareDetail(vector.details[2], "80")).toBe("Review");
    expect(compareDetail(vector.details[3], "descend and maintain")).toBe("Review");
    expect(compareDetail(vector.details[4], "4000")).toBe("Match");
    expect(compareDetail(vector.details[4], "4,00")).toBe("Review");
    expect(compareDetail(handoff.details[1], "Monitor")).toBe("Review");
    expect(compareDetail(handoff.details[2], "Tower")).toBe("Review");
    expect(compareDetail(handoff.details[3], "118.650")).toBe("Match");
    expect(compareDetail(handoff.details[3], "118.655")).toBe("Review");
    expect(compareDetail(handoff.details[3], "11865")).toBe("Review");
    expect(compareDetail(code.details[1], "462")).toBe("Review");
    expect(compareDetail(code.details[1], "0462/0264")).toBe("Review");
  });
});
