/**
 * Build the static airspace index from OurAirports.
 *
 * Run with `npm run build:airspace`. Output lands in `public/data/` and is
 * committed: the source data changes on the order of months, and committing the
 * artefact keeps deploys from depending on a third party being reachable.
 *
 * Node strips the types natively, so this needs no build step of its own.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { approvedProjection, runwayIssue, validPosition, type Projection } from "./check-airspace.mts";
import { loadOurAirports, type Row } from "./ourairports.mts";
import {
  deriveRunwayGeometry,
  runwayDesignator,
  type AirportProperties,
  type AirportSize,
  type RunwayProperties,
} from "../lib/airspace.ts";

const CACHE_DIR = ".cache/ourairports";
const OUT_DIR = "public/data";

/** Coordinates to five decimal places — about a metre, well past what we draw. */
const COORD_PRECISION = 5;

const SIZES: Record<string, AirportSize> = {
  large_airport: "large",
  medium_airport: "medium",
  small_airport: "small",
};

const num = (value: string | undefined): number | null => {
  if (value === undefined || value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const round = (value: number, places = COORD_PRECISION): number =>
  Number(value.toFixed(places));

async function main() {
  const { values: { refresh } } = parseArgs({
    options: { refresh: { type: "boolean", default: false } },
  });
  console.log(refresh ? "Refreshing OurAirports CSVs" : "Building airspace index from OurAirports");
  const { airportRows, runwayRows, frequencyRows, updatedAt } = await loadOurAirports(CACHE_DIR, refresh);

  console.log(
    `  read ${airportRows.length} airports, ${runwayRows.length} runways, ${frequencyRows.length} frequencies\n`,
  );

  // US only. The chart basemap, the ATC feeds, and the weather source are all
  // US-centric, so shipping the rest of the world would be dead weight.
  const usAirports = airportRows.filter(
    (row) => row.iso_country === "US" && row.type in SIZES,
  );

  // OurAirports frequency metadata only informs field selection and the
  // tower marker. Public channel assignments come from build-frequencies.py.
  const withFrequencies = new Set<string>();
  const withTower = new Set<string>();
  for (const row of frequencyRows) {
    if (num(row.frequency_mhz) === null) continue;
    withFrequencies.add(row.airport_ident);
    if (row.type === "TWR") withTower.add(row.airport_ident);
  }

  /*
   * Which airports ship.
   *
   * There are 16,162 US airports of these types and most are private grass
   * strips. Including them all costs 574KB gzipped, and — more to the point —
   * would be pointless: the sectional basemap already draws every airport
   * itself. Sector's markers are not there to duplicate the chart. They exist
   * to carry things the chart cannot, because it is a static 56-day product:
   * current flight category, and whether a live ATC feed exists. They also give
   * MapLibre something to hit-test, since a raster chart is just pixels and
   * nothing on it can be clicked.
   *
   * So the set is airports that can plausibly carry that state: a published
   * radio frequency, an ICAO code (which is what the weather API keys on), or
   * enough size to matter. Everything else is a strip in a field with no tower,
   * no weather station, and nothing to listen to.
   */
  const airports = usAirports.filter(
    (row) =>
      withFrequencies.has(row.ident) ||
      row.icao_code !== "" ||
      row.type === "large_airport" ||
      row.type === "medium_airport",
  );
  const kept = new Set(airports.map((row) => row.ident));

  if (kept.size !== airports.length || !kept.size) {
    throw new Error("Missing or duplicate airport records");
  }

  const runwaysByAirport = new Map<string, Row[]>();
  for (const row of runwayRows) {
    // Runways only ship for airports that ship, and are drawn only on the
    // basemaps that lack their own — see `drawsOwnRunways` in lib/basemaps.ts.
    if (!kept.has(row.airport_ident)) continue;
    // Closed runways still appear on charts as X-marked, but drawing them as
    // active would be actively misleading on a traffic display.
    if (row.closed === "1") continue;
    const list = runwaysByAirport.get(row.airport_ident) ?? [];
    list.push(row);
    runwaysByAirport.set(row.airport_ident, list);
  }

  const airportFeatures: GeoJSON.Feature<GeoJSON.Point, AirportProperties>[] = [];
  const runwayFeatures: GeoJSON.Feature<GeoJSON.LineString, RunwayProperties>[] = [];

  let surveyedCount = 0;
  let derivedCount = 0;
  const candidates: Projection[] = [];
  let underdetermined = 0;
  let rejected = 0;

  for (const row of airports) {
    const lat = num(row.latitude_deg);
    const lon = num(row.longitude_deg);
    if (lat === null || lon === null || !validPosition([lon, lat]) || !row.name || !row.ident) {
      throw new Error(`Incomplete airport: ${row.ident}`);
    }
    const position = [round(lon), round(lat)];

    const ident = row.ident;
    const airportRunways = runwaysByAirport.get(ident) ?? [];

    const geometries = airportRunways
      .map((runway) => {
        const lengthFt = num(runway.length_ft);
        const geometry = deriveRunwayGeometry(
          { lat, lon },
          {
            ident: runway.le_ident,
            lat: num(runway.le_latitude_deg),
            lon: num(runway.le_longitude_deg),
            headingTrue: num(runway.le_heading_degT),
            elevationFt: num(runway.le_elevation_ft),
          },
          {
            ident: runway.he_ident,
            lat: num(runway.he_latitude_deg),
            lon: num(runway.he_longitude_deg),
            headingTrue: num(runway.he_heading_degT),
            elevationFt: num(runway.he_elevation_ft),
          },
          lengthFt,
        );
        if (geometry === null) {
          underdetermined += 1;
          return null;
        }
        const designator = runwayDesignator(runway.le_ident, runway.he_ident);
        const coordinates = geometry.ends.map(([x, y]) => [round(x), round(y)]);
        const issue = runwayIssue(position, coordinates, lengthFt);
        if (issue) {
          console.warn(`  Skipping ${ident} ${designator}: ${issue}`);
          rejected += 1;
          return null;
        }
        if (geometry.surveyed) {
          surveyedCount += 1;
        } else {
          const candidate = {
            airport: ident, designator, coordinates, lengthFt,
            widthFt: num(runway.width_ft),
            surface: runway.surface || null,
            headings: [num(runway.le_heading_degT), num(runway.he_heading_degT)],
          };
          candidates.push(candidate);
          if (!approvedProjection(candidate)) {
            console.warn(`  Skipping ${ident} ${designator}: unverified projection`);
            return null;
          }
          derivedCount += 1;
        }
        return { runway, geometry, lengthFt, coordinates, designator };
      })
      .filter((entry) => entry !== null);

    const hasTower = withTower.has(ident);
    const lengths = airportRunways
      .map((runway) => num(runway.length_ft))
      .filter((length): length is number => length !== null && length > 0);
    const longestRunwayFt = lengths.length > 0 ? Math.max(...lengths) : null;

    airportFeatures.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: position },
      properties: {
        ident,
        icao: row.icao_code || null,
        name: row.name,
        size: SIZES[row.type],
        elevationFt: num(row.elevation_ft),
        municipality: row.municipality || null,
        hasTower,
        longestRunwayFt,
        drawnRunways: geometries.length,
      },
    });

    for (const { runway, geometry, lengthFt, coordinates, designator } of geometries) {
      runwayFeatures.push({
        type: "Feature",
        geometry: { type: "LineString", coordinates },
        properties: {
          airport: ident,
          designator,
          lengthFt,
          widthFt: num(runway.width_ft),
          surface: runway.surface || null,
          lighted: runway.lighted === "1",
          surveyed: geometry.surveyed,
        },
      });
    }
  }

  const withoutGeometry = airportFeatures.filter((f) => f.properties.drawnRunways === 0).length;
  const metadata = {
    source: "OurAirports",
    updatedAt,
    counts: {
      airports: airportFeatures.length,
      runways: runwayFeatures.length,
      withoutGeometry,
      underdetermined,
      rejected,
      unverified: candidates.length - derivedCount,
    },
  };
  await mkdir(OUT_DIR, { recursive: true });
  await Promise.all([
    writeFile(join(CACHE_DIR, "projection-candidates.json"), JSON.stringify(candidates, null, 2) + "\n"),
    writeFile(join(OUT_DIR, "airspace.meta.json"), JSON.stringify(metadata, null, 2) + "\n"),
    writeFile(
      join(OUT_DIR, "airports.geojson"),
      JSON.stringify({ type: "FeatureCollection", features: airportFeatures }),
    ),
    writeFile(
      join(OUT_DIR, "runways.geojson"),
      JSON.stringify({ type: "FeatureCollection", features: runwayFeatures }),
    ),
  ]);

  const towered = airportFeatures.filter((f) => f.properties.hasTower).length;
  const size = async (file: string) =>
    `${((await readFile(join(OUT_DIR, file))).byteLength / 1_048_576).toFixed(2)} MB`;

  console.log("Wrote public/data/");
  console.log(
    `  airports.geojson    ${airportFeatures.length} (${towered} towered)  ${await size("airports.geojson")}`,
  );
  console.log(
    `  runways.geojson     ${runwayFeatures.length}  ${await size("runways.geojson")}`,
  );
  console.log(`    surveyed thresholds  ${surveyedCount}`);
  console.log(`    projected            ${derivedCount}`);
  console.log(`    unverified           ${metadata.counts.unverified}`);
  console.log(`    missing geometry     ${underdetermined}`);
  console.log(`    conflicting records  ${rejected}`);
  console.log(`  ${withoutGeometry} airports show as a point only.`);
  console.log("Refresh FAA channels with python3 scripts/build-frequencies.py YYYY-MM-DD.");
}

await main();
