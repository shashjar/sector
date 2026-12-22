import { describe, expect, it } from "vitest";
import {
  blankInputs, compareLimits, formatReading, measureKeys, readValue, reportKeys, reports,
} from "./minimums";

describe("reading a report or limit", () => {
  it("keeps a missing entry distinct from a reported zero", () => {
    for (const measure of measureKeys) {
      expect(readValue(measure, "  ")).toEqual({ kind: "unknown" });
      expect(readValue(measure, " 0 ")).toEqual({ kind: "known", milli: 0 });
    }
  });

  it("accepts exact decimal values and common fractions of a statute mile", () => {
    for (const [raw, milli] of [
      ["1/8", 125], ["3/4", 750], ["5 1/2", 5500], ["1 7/8", 1875], [".5", 500], ["0.001", 1],
    ] as const) {
      expect(readValue("visibility", raw)).toEqual({ kind: "known", milli });
      expect(formatReading("visibility", readValue("visibility", raw))).toBe(milli / 1000 + " SM");
    }
    expect(formatReading("wind", readValue("wind", "0"))).toBe("0 kt");
    expect(formatReading("ceiling", readValue("ceiling", "1200"))).toBe("1200 ft AGL");
  });

  it("does not guess at ranges, units, invalid fractions or malformed numbers", () => {
    for (const measure of measureKeys) {
      for (const raw of ["-", "-1", "+1", "4.", "3 kt", "1,500", "2,5", "3.0001", "0x10", "NaN", "1e3", "1000000", "∞"]) {
        expect(readValue(measure, raw)).toEqual({ kind: "invalid" });
      }
    }
    for (const raw of ["P6SM", ">6", "M1/4", "VFR", "1/0", "1/3", "3/2", "1 0/4", "2 1/2SM"]) {
      expect(readValue("visibility", raw)).toEqual({ kind: "invalid" });
    }
    expect(readValue("ceiling", "1000.1")).toEqual({ kind: "invalid" });
    expect(readValue("wind", "1/2")).toEqual({ kind: "invalid" });
  });
});

describe("independent scenario comparisons", () => {
  const personal = { ceiling: "3000", visibility: "5", wind: "15", crosswind: "8" };
  const instructor = { ceiling: "4200", visibility: "8", wind: "12", crosswind: "6" };

  it("recognizes a boundary on both minimums and maximums without counting a margin", () => {
    const { rows } = compareLimits(reports.initial.values, personal, instructor);
    expect(rows.map(({ personal }) => personal.result)).toEqual([
      { kind: "margin", detail: "1200 ft above" },
      { kind: "margin", detail: "3 SM above" },
      { kind: "margin", detail: "3 kt below" },
      { kind: "margin", detail: "2 kt below" },
    ]);
    for (const row of rows) expect(row.instructor.result).toEqual({ kind: "at", detail: "At limit" });
  });

  it("uses the right direction for each measure and does not let one limit override the other", () => {
    const scenario = { ceiling: "3500", visibility: "6", wind: "14", crosswind: "7" };
    const { rows } = compareLimits(scenario, personal, instructor);
    expect(rows.every((row) => row.personal.result.kind === "margin")).toBe(true);
    expect(rows.map(({ instructor }) => instructor.result)).toEqual([
      { kind: "outside", detail: "700 ft below" },
      { kind: "outside", detail: "2 SM below" },
      { kind: "outside", detail: "2 kt above" },
      { kind: "outside", detail: "1 kt above" },
    ]);
    const swapped = compareLimits(scenario, instructor, personal);
    for (const [index, row] of swapped.rows.entries()) {
      expect(row.personal).toEqual(rows[index].instructor);
      expect(row.instructor).toEqual(rows[index].personal);
    }
  });

  it("preserves precise comparisons across decimal, mixed fraction and zero inputs", () => {
    const scenario = { ...personal, visibility: "2 1/8", wind: "0", crosswind: "0" };
    const { rows } = compareLimits(
      scenario,
      { ...personal, visibility: "2.125", crosswind: "0" },
      { ...instructor, visibility: "2.126", wind: "0.001" },
    );
    expect(rows[1].personal.result.kind).toBe("at");
    expect(rows[1].instructor.result).toEqual({ kind: "outside", detail: "0.001 SM below" });
    expect(rows[2].instructor.result).toEqual({ kind: "margin", detail: "0.001 kt below" });
    expect(rows[3].personal.result.kind).toBe("at");
  });

  it("isolates missing and invalid inputs and still flags an outside value on the other side", () => {
    const { rows } = compareLimits(
      { ...reports.missing.values, wind: "VRB" },
      { ...personal, visibility: "P6SM" },
      instructor,
    );
    expect(rows[0].personal.result).toEqual({ kind: "unresolved", detail: "Report unknown" });
    expect(rows[1].personal.result).toEqual({ kind: "unresolved", detail: "Invalid limit" });
    expect(rows[1].instructor.result.kind).toBe("outside");
    expect(rows[2].instructor.result).toEqual({ kind: "unresolved", detail: "Invalid report" });
    expect(rows[3].instructor.result.kind).toBe("unresolved");
  });

  it("blocks both wind comparisons only when reported peak components conflict", () => {
    const scenario = { ...reports.initial.values, crosswind: "12.001" };
    const { conflict, rows } = compareLimits(scenario, personal, instructor);
    expect(conflict).toBe(true);
    expect(rows[1].personal.result.kind).toBe("margin");
    for (const row of rows.slice(2)) {
      expect(row.observed.kind).toBe("conflict");
      expect(row.personal.result.kind).toBe("unresolved");
      expect(row.instructor.result.kind).toBe("unresolved");
    }
    const equal = compareLimits({ ...scenario, crosswind: "12" }, { ...personal, wind: "0" }, instructor);
    expect(equal.conflict).toBe(false);
    expect(equal.rows[2].personal.result.kind).toBe("outside");
    expect(equal.rows[3].instructor.result.kind).toBe("outside");
  });

  it("has no pre-filled limits and never converts a partial report into a complete one", () => {
    expect(reports.custom.values).toEqual(blankInputs);
    for (const id of reportKeys) {
      const { rows, conflict } = compareLimits(reports[id].values, blankInputs, blankInputs);
      expect(conflict).toBe(false);
      for (const row of rows) {
        expect(row.observed.kind).toBe(reports[id].values[row.key] ? "known" : "unknown");
        expect(row.personal.result).toEqual({ kind: "unresolved", detail: "Limit unknown" });
        expect(row.instructor.result.kind).toBe("unresolved");
      }
    }
  });
});
