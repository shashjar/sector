import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";

import { indexAirports, loadAirports, searchAirports, type AirportCollection } from "./airportIndex";
import { AIRPORTS_WITH_FEEDS, FEEDS } from "./feeds";

const data: AirportCollection = JSON.parse(readFileSync("public/data/airports.geojson", "utf8"));
const airports = indexAirports(data);

it("indexes every map airport and preserves the map's longitude/latitude order", () => {
  expect(airports.byIdent.size).toBe(data.features.length);
  const sql = airports.byIdent.get("KSQL")!;
  expect(sql.position[0]).toBeCloseTo(-122.25, 2);
  expect(sql.position[1]).toBeCloseTo(37.51, 2);
});

it.each([
  ["KSFO", "KSFO"], [" sfo ", "KSFO"], ["San   Francisco", "KSFO"],
  ["KSQL", "KSQL"], ["sql", "KSQL"], ["San Carlos", "KSQL"],
  ["oak", "KOAK"], ["00CA", "00CA"], ["PPIT", "16A"], ["Dona Ana", "K5T6"],
])("ranks %s with %s first", (query, ident) => {
  expect(searchAirports(airports, query)[0].ident).toBe(ident);
});

it("offers all catalog feeds exactly once, grouped by field, when empty", () => {
  const directory = searchAirports(airports, "   ");
  expect(directory.map((airport) => airport.ident)).toEqual([...AIRPORTS_WITH_FEEDS].sort());
  expect(directory.flatMap(({ feeds }) => feeds)).toHaveLength(FEEDS.length);
  expect(new Set(directory.flatMap(({ feeds }) => feeds))).toEqual(new Set(FEEDS));
  expect(directory.find(({ ident }) => ident === "KSFO")?.feeds.map((feed) => feed.mount))
    .toEqual(expect.arrayContaining(["ksfo_twr", "ksfo_twr2", "ksfo_gnd", "ksfo_atis"]));
  expect(directory.find(({ ident }) => ident === "KOAK")?.feeds[0]).toMatchObject({
    mount: "koak", positions: "Tower, Ground, Delivery",
  });
});

it("distinguishes uncovered airports from no matches", () => {
  expect(searchAirports(airports, "KSTS")[0]).toMatchObject({ ident: "KSTS", feeds: [] });
  expect(searchAirports(airports, "no such airport")).toEqual([]);
});

it("finds the Bay Area receivers by city, position or MHz", () => {
  expect(searchAirports(airports, "half moon bay")[0].feeds).toMatchObject([{ mount: "khaf2", positions: "CTAF" }]);
  expect(searchAirports(airports, "San Jose").map(a => a.ident)).toEqual(expect.arrayContaining(["KSJC", "KRHV"]));
  expect(searchAirports(airports, "CCR Ground")[0].feeds[0].mount).toBe("kccr1_gnd");
  expect(searchAirports(airports, "KLVK 128.2")[0].feeds.map(f => f.mount))
    .toEqual(["klvk1_twr_128200", "klvk1_twr", "klvk1_gnd_twr"]);
  expect(searchAirports(airports, "BOS 132.225 MHz")[0].feeds[0].positions).toBe("East tower");
  expect(searchAirports(airports, "KBOS 135")[0].feeds[0].positions).toBe("ATIS");
  expect(searchAirports(airports, "SFO 120.500")[0].feeds[0].mount).toBe("ksfo_gnd_twr");
  expect(searchAirports(airports, "118.600").map(a => a.ident)).toContain("KPAO");
});

it("avoids incidental city substrings but keeps name and municipality lookups", () => {
  expect(searchAirports(airports, "sfo").map(({ ident }) => ident)).toEqual(["KSFO"]);
  expect(searchAirports(airports, "Kingsford").some(({ ident }) => ident === "KIMT")).toBe(true);
  expect(searchAirports(airports, "Kennedy").some(({ ident }) => ident === "KJFK")).toBe(true);
});

it("retries a failed load and shares the successful fetch across consumers", async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response("", { status: 503 }))
    .mockResolvedValueOnce(Response.json(data));
  vi.stubGlobal("fetch", fetch);
  try {
    await expect(loadAirports()).rejects.toThrow("503");
    const [first, second] = await Promise.all([loadAirports(), loadAirports()]);
    expect(first).toBe(second);
    expect(fetch).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllGlobals();
  }
});
