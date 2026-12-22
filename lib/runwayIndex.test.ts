import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";

import { runwayWinds } from "./metar";
import { loadRunwayIndex } from "./runwayIndex";

afterEach(() => vi.unstubAllGlobals());

it("skips missing or degenerate geometry and groups the surveyed KSFO parallels", async () => {
  const data = JSON.parse(readFileSync("public/data/runways.geojson", "utf8"));
  const properties = { airport: "TEST", designator: "09/27" };
  data.features.unshift(
    { properties, geometry: null },
    { properties, geometry: { type: "LineString", coordinates: [] } },
    { properties, geometry: { type: "LineString", coordinates: [[0, 0], [0, 0]] } },
  );
  vi.stubGlobal("fetch", async () => Response.json(data));
  const index = await loadRunwayIndex();
  expect(index.has("TEST")).toBe(false);
  const ends = index.get("KSFO")!;
  expect(ends).toHaveLength(8);
  const wind = { windDirDeg: 300, windSpeedKt: 20, windGustKt: 27 };
  const result = runwayWinds(wind, ends)!;
  expect(result.favored.map((end) => end.ident)).toEqual(["28L", "28R"]);
  expect(runwayWinds(wind, [...ends].reverse())).toEqual(result);
});
