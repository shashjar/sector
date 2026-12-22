# Airport and runway snapshots

Run `npm run build:airspace` to build the US airport and runway layers from [OurAirports downloads](https://ourairports.com/data/). Cached inputs in `.cache/ourairports` allow offline rebuilds. Run `npm run build:airspace -- --refresh` to download all three CSVs again. If a request fails or a CSV fails parsing or header validation, the prior cache remains available. The timestamp in `public/data/airspace.meta.json` reflects the oldest input's local download time. An individual survey can be considerably older.

After changing the airport index, [rebuild the FAA frequency list](frequencies.md) against those identifiers. Run `npm test -- lib/airspaceData.test.ts lib/frequencies.test.ts` before committing the generated assets and their metadata.

## Geometry checks

Both source endpoints take precedence. If an endpoint is missing, the importer needs a published true heading and length to project a centerline. A runway number alone gives insufficient information. Runways without usable geometry are omitted from the map and wind calculations. Their airport markers remain available.

The importer checks the rounded coordinates sent to the map. It skips coincident or invalid endpoints, endpoints more than 5 NM from the airport, and length discrepancies above 20%. These are conservative data quality thresholds for this dataset. Passing the checks does not establish survey accuracy. Missing width, surface or elevation values remain unknown.

The December 22, 2026 refresh corrected the sign of both longitudes for KX04 and resolved the previously conflicting lengths of the KPUB parallel runways. Of 6,041 eligible runway records, 75 lacked enough data to draw a line and 14 failed the geometry checks. GA2 had identical endpoints. The other rejected records were at 2CN4, 76TA, 91TX, CA42, FA40, K5W1, KCMY, KO42, KPWD, KX49, MO09, TA81 and TS04. In total 51 of 4,052 airports have no drawable runway. The builder lists rejected records on each run.
