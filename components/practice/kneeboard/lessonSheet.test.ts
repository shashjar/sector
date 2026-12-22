import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import cycles from "@/public/data/procedures/cycles.json";
import diagrams from "@/public/data/procedures/sql/diagrams.json";
import frequencies from "@/public/data/frequencies.meta.json";
import { chartsFor, chartUrl } from "@/lib/procedures";
import { calls, sheetEdition } from "./lessonSheet";

it("keeps each complete SQL image, official link and practice frequencies in the same edition", () => {
  expect(diagrams.map((item) => item.cycle)).toEqual(cycles.map((item) => item.cycle));
  for (const [index, cycle] of cycles.entries()) {
    const data = JSON.parse(readFileSync(`public/data/procedures/${cycle.cycle}.json`, "utf8"));
    const sql = chartsFor(data.airports, "KSQL")!;
    const diagram = diagrams[index];
    expect(diagram).toMatchObject({
      start: cycle.start, end: cycle.end, source: chartUrl(cycle, sql.diagrams[0]),
      radios: { ATIS: 125.9, Ground: 118.025, Tower: 119 },
    });
    const png = readFileSync(`public/data/procedures/sql/${cycle.cycle}.png`);
    expect(png.toString("ascii", 1, 4)).toBe("PNG");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1550, 2376]);

    if (cycle.start.startsWith(frequencies.effectiveDate)) {
      const records = JSON.parse(readFileSync("public/data/frequencies.json", "utf8")).KSQL;
      for (const [description, mhz] of Object.entries(diagram.radios)) {
        expect(records).toContainEqual(expect.objectContaining({ description, mhz }));
      }
    }
  }
});

it("warns before and after coverage and switches at the exact d-TPP UTC boundaries", () => {
  expect(sheetEdition(Date.parse(diagrams[0].start) - 1).status).toBe("future");
  for (const diagram of diagrams) {
    expect(sheetEdition(Date.parse(diagram.start))).toEqual({ diagram, status: "active" });
    expect(sheetEdition(Date.parse(diagram.end) - 1)).toEqual({ diagram, status: "active" });
  }
  const last = diagrams[diagrams.length - 1];
  expect(sheetEdition(Date.parse(last.end))).toEqual({ diagram: last, status: "expired" });
});

it("provides scripted taxi, departure, go-around and rejoin examples with a callsign prompt", () => {
  expect(calls).toHaveLength(4);
  for (const call of calls) expect(call.example).toContain("[ID]");
  expect(calls[0].example).toContain("[ramp]");
  expect(calls[1].example).toContain("holding short");
  expect(calls[2].example).toContain("going around");
  expect(calls[3].example).toContain("midfield right downwind");
});
