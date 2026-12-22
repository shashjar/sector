import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { loadOurAirports } from "../scripts/ourairports.mts";

let directory: string;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "sector-airports-"));
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(directory, { recursive: true, force: true });
});

function serve(ident: string, error?: Response) {
  const fetch = vi.fn(async (url: string) => {
    if (url.endsWith("/airports.csv")) {
      return new Response(`ident,name,type,iso_country,latitude_deg,longitude_deg,icao_code
${ident},"Airport, Test",small_airport,US,37,-122,${ident}`);
    }
    if (url.endsWith("/runways.csv")) {
      return new Response(`airport_ident,closed,le_ident,he_ident,length_ft
${ident},0,12,30,2700`);
    }
    if (url.endsWith("/airport-frequencies.csv")) {
      return error ?? new Response(`airport_ident,type,frequency_mhz
${ident},TWR,119`);
    }
    throw new Error(url);
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

it("uses a warm cache offline and replaces all three files on refresh", async () => {
  const initial = serve("OLD");
  const cached = await loadOurAirports(directory);
  expect(initial).toHaveBeenCalledTimes(3);
  expect(cached.airportRows[0].name).toBe("Airport, Test");
  const refresh = serve("NEW");
  expect(await loadOurAirports(directory)).toEqual(cached);
  expect(refresh).not.toHaveBeenCalled();
  const fresh = await loadOurAirports(directory, true);
  expect(fresh.airportRows[0].ident).toBe("NEW");
  expect(fresh.runwayRows[0].airport_ident).toBe("NEW");
  expect(fresh.frequencyRows[0].airport_ident).toBe("NEW");
  expect(await loadOurAirports(directory)).toEqual(fresh);
  expect(refresh).toHaveBeenCalledTimes(3);
});

it.each([new Response("", { status: 503 }), new Response("unexpected\ncontent")])(
  "keeps the prior snapshot when one download fails validation (#%#)",
  async (error) => {
    serve("OLD");
    const cached = await loadOurAirports(directory);
    serve("NEW", error);
    await expect(loadOurAirports(directory, true)).rejects.toThrow("airport-frequencies.csv");
    expect(await loadOurAirports(directory)).toEqual(cached);
  },
);
