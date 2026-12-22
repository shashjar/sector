import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";

import cycles from "../public/data/procedures/cycles.json";
import { activeCycle, chartsFor, chartUrl, loadCharts, procedureSearch } from "./procedures";
import type { AirportCollection } from "./airportIndex";

afterEach(() => vi.unstubAllGlobals());

const first = cycles[0];
const last = cycles[cycles.length - 1];
const readIndex = (cycle: string) =>
  JSON.parse(readFileSync(`public/data/procedures/${cycle}.json`, "utf8"));

it("only uses the d-TPP edition effective at this UTC instant", () => {
  expect(activeCycle(Date.parse(first.start) - 1)).toBeUndefined();
  for (const [i, period] of cycles.entries()) {
    expect(period.cycle).toMatch(/^\d{4}$/);
    if (i > 0) expect(period.start).toBe(cycles[i - 1].end);
    expect(activeCycle(Date.parse(period.start))).toEqual(period);
    expect(activeCycle(Date.parse(period.end) - 1)).toEqual(period);
  }
  expect(activeCycle(Date.parse(last.end))).toBeUndefined();
  expect(procedureSearch()).toMatch(/\/dtpp\/search\/$/);
  expect(procedureSearch(first, "SQL")).toContain(`results/?cycle=${first.cycle}&ident=SQL`);
});

it.each(cycles)("validates airport joins, chart links and counts for $cycle", (cycle) => {
  const data: AirportCollection = JSON.parse(readFileSync("public/data/airports.geojson", "utf8"));
  const idents = new Set(data.features.map(({ properties }) => properties.ident));
  const index = readIndex(cycle.cycle);
  expect(index.cycle).toBe(cycle.cycle);
  const totals = { airports: 0, diagrams: 0, approaches: 0 };
  const files = new Set<string>();
  for (const ident of Object.keys(index.airports)) {
    if (!idents.has(ident)) throw new Error(`Unknown chart airport: ${ident}`);
    const record = chartsFor(index.airports, ident)!;
    totals.airports++;
    totals.diagrams += record.diagrams.length;
    totals.approaches += record.approaches.length;
    for (const [, filename] of [...record.diagrams, ...record.approaches]) {
      if (files.has(filename)) throw new Error(`Duplicate d-TPP chart: ${filename}`);
      files.add(filename);
    }
  }
  expect(totals).toEqual(cycle.counts);
  const sql = chartsFor(index.airports, "KSQL")!;
  expect(sql.faa).toBe("SQL");
  expect(chartUrl(cycle, sql.diagrams[0])).toBe(`https://aeronav.faa.gov/d-tpp/${cycle.cycle}/09219ad.pdf`);
  expect(sql.approaches).toContainEqual(["RNAV (GPS) Z RWY 30", "09219rz30.pdf"]);
  expect(chartsFor(index.airports, "KEDW")!.diagrams.length).toBeGreaterThan(1);
  expect(chartsFor(index.airports, "UNKNOWN")).toBeNull();
});

it("rejects deleted, non-PDF and malformed entries", () => {
  for (const filename of ["DELETED_JOB.PDF", "../09219ad.pdf", "1.html", "1.pdf?redirect=example"]) {
    expect(() => chartsFor({ KSQL: {
      faa: "SQL", diagrams: [["Airport diagram", filename]], approaches: [],
    } }, "KSQL")).toThrow();
  }
  expect(() => chartsFor({ KSQL: {} }, "KSQL")).toThrow();
});

it("shares the active download across airports and permits retry after failure or a mismatched cycle", async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ cycle: "0000", airports: {} }))
    .mockResolvedValueOnce(Response.json(readIndex(first.cycle)));
  vi.stubGlobal("fetch", fetch);
  await expect(loadCharts(first, "KSQL")).rejects.toThrow("503");
  await expect(loadCharts(first, "KSQL")).rejects.toThrow("Invalid FAA chart index");
  const [sql, haf] = await Promise.all([loadCharts(first, "KSQL"), loadCharts(first, "KHAF")]);
  expect(sql?.faa).toBe("SQL");
  expect(haf?.faa).toBe("HAF");
  expect(fetch).toHaveBeenCalledTimes(3);
});
