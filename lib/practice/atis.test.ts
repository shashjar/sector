import { describe, expect, it } from "vitest";
import { broadcast, checkCopy, order, reports } from "./atis";

describe("scripted ATIS", () => {
  it.each(reports)("pairs every spoken field with its copy and uses $code in the first call", (report) => {
    const { lines, reference, phrase, call } = broadcast(report);
    expect(lines.slice(0, -1)).toEqual(order.map(field => phrase[field]));
    for (const field of order) expect(reference[field].trim()).not.toBe("");
    expect(lines[0]).toBe(`Juniper Field information ${report.code}.`);
    expect(lines.at(-1)).toContain("information " + report.code);
    expect(call).toContain("information " + report.code + " received");
    expect(call).toContain("Cessna Seven Two Four Lima Sierra, north ramp");
    for (const field of ["code", "time", "altimeter"] as const) {
      expect(checkCopy(field, reference[field], report)).toBe("Matches");
    }
  });

  it("keeps the leading zero, gust and both altimeter decimals audible", () => {
    expect(broadcast(reports[2]).phrase.wind).toBe("Wind zero eight zero at seven.");
    const { reference, phrase } = broadcast(reports[1]);
    expect(phrase.wind).toBe("Wind two fife zero at one two gust one niner.");
    expect(reference.wind).toBe("250° at 12 gust 19 kt");
    expect(phrase.altimeter).toBe("Altimeter two niner niner two.");
    expect(broadcast(reports[0]).phrase.altimeter).toBe("Altimeter tree zero zero two.");
    expect(phrase.temperature).toBe("Temperature two one. Dew point one tree.");
  });

  it("recognizes common shorthand and flags changes without grading free text", () => {
    const report = reports[0];
    for (const code of ["E", " echo ", "Information Echo"]) expect(checkCopy("code", code, report)).toBe("Matches");
    for (const time of ["1653", "16:53z", "1653 UTC"]) expect(checkCopy("time", time, report)).toBe("Matches");
    for (const setting of ["3002", "30.02", "30.02 inHg"]) expect(checkCopy("altimeter", setting, report)).toBe("Matches");
    expect(checkCopy("time", "16:35", report)).toBe("Check time");
    expect(checkCopy("code", "Echo or Foxtrot", report)).toBe("Check code");
    for (const setting of ["3.002", "3002 inHg", "3002inHg"]) {
      expect(checkCopy("altimeter", setting, report)).toBe("Check setting");
    }
    expect(checkCopy("wind", "27008KT", report)).toBe("Compare");
    for (const key of order) expect(checkCopy(key, "  ", report)).toBe("Blank");
  });
});
