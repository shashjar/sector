import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";

import { runwayWinds } from "./metar";
import { loadRunwayIndex, loadRunways } from "./runwayIndex";

afterEach(() => vi.unstubAllGlobals());

it("skips missing or degenerate geometry and groups the surveyed KSFO parallels", async () => {
  const data = JSON.parse(readFileSync("public/data/runways.geojson", "utf8"));
  const properties = { airport: "TEST", designator: "09/27" };
  data.features.unshift(
    { properties, geometry: null },
    { properties, geometry: { type: "LineString", coordinates: [] } },
    { properties, geometry: { type: "LineString", coordinates: [[0, 0], [0, 0]] } },
    { properties, geometry: { type: "LineString", coordinates: [[0, 0], [1, 1], [2, 2]] } },
    { properties: { airport: "TEST", designator: "H1" },
      geometry: { type: "LineString", coordinates: [[-120, 40], [-120, 40.001]] } },
  );
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json(data));
  vi.stubGlobal("fetch", fetch);
  expect((await loadRunwayIndex()).size).toBe(0);
  const [index, runways] = await Promise.all([loadRunwayIndex(), loadRunways()]);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(index).toBe(runways.headings);
  expect(runways.byAirport.get("KSFO")).toHaveLength(4);
  expect(runways.byAirport.get("KSFO")![0]).toBe(
    runways.collection.features.find((feature) => feature.properties.airport === "KSFO")!.properties,
  );
  expect(index.has("TEST")).toBe(false);
  const labels = (airport: string) => runways.endpoints.features.filter((f) => f.properties.airport === airport);
  expect(labels("TEST")).toHaveLength(0);
  expect(labels("KSQL").map((f) => [f.properties.ident, f.geometry.coordinates])).toEqual([
    ["12", [-122.25256, 37.51453]],
    ["30", [-122.24653, 37.5092]],
  ]);
  expect(labels("KSFO").map((f) => f.properties.ident).sort())
    .toEqual(["10L", "10R", "19L", "19R", "1L", "1R", "28L", "28R"]);
  expect(labels("KJFK").some((f) => f.properties.ident === "04L")).toBe(true);
  const ends = index.get("KSFO")!;
  expect(ends).toHaveLength(8);
  const wind = { windDirDeg: 300, windSpeedKt: 20, windGustKt: 27 };
  const result = runwayWinds(wind, ends)!;
  expect(result.favored.map((end) => end.ident)).toEqual(["28L", "28R"]);
  expect(runwayWinds(wind, [...ends].reverse())).toEqual(result);
});
