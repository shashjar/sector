# Airport and runway snapshots

Run `npm run build:airspace` to build the US airport and runway layers from [OurAirports downloads](https://ourairports.com/data/). Cached inputs in `.cache/ourairports` allow offline rebuilds. Run `npm run build:airspace -- --refresh` to download all three CSVs again. If a request fails or a CSV fails parsing or header validation, the prior cache remains available. The timestamp in `public/data/airspace.meta.json` reflects the oldest input's local download time. An individual survey can be considerably older.

After changing the airport index, [rebuild the FAA frequency list](frequencies.md) against those identifiers. Run `npm test -- lib/airspaceData.test.ts lib/frequencies.test.ts` before committing the generated assets and their metadata.

## Geometry checks

Both source endpoints take precedence. If an endpoint is missing, the importer needs a published true heading and length to project a centerline. A runway number alone gives insufficient information. Runways without usable geometry are omitted from the map and wind calculations. Their airport markers remain available.

The importer checks the rounded coordinates sent to the map. It skips coincident or invalid endpoints, endpoints more than 5 NM from the airport, and length discrepancies above 20%. These are conservative data quality thresholds for this dataset. Passing the checks does not establish survey accuracy. Missing width, surface or elevation values remain unknown.

The December 22, 2026 refresh corrected the sign of both longitudes for KX04 and resolved the previously conflicting lengths of the KPUB parallel runways. Of 6,041 eligible runway records, 75 lacked enough data to draw a line, 14 failed the geometry checks and 22 lacked a verified projection. GA2 had identical endpoints. The other geometry conflicts were at 2CN4, 76TA, 91TX, CA42, FA40, K5W1, KCMY, KO42, KPWD, KX49, MO09, TA81 and TS04. In total 63 of 4,052 airports have no drawable runway. The builder lists rejected records on each run.

## Review approximate centerlines

Length checks alone miss a misaligned runway. For example, the sole heading for KCZK 06/24 put a projected runway over the river. The builder records candidate centerlines in `.cache/ourairports/projection-candidates.json` and only publishes exact matches in `scripts/approved-projections.json`. A change to the mapped endpoints, designator, airport, size, surface or headings invalidates the match. An ordinary build or OurAirports refresh never needs FAA downloads.

To review against a new [FAA NASR cycle](https://www.faa.gov/air_traffic/flight_info/aeronav/aero_data/NASR_Subscription/) use Python 3.10+ with the standard library. Run `npm run build:airspace` first to synchronize candidates with the airport index. Then run the following command with the effective date.

```sh
python3 scripts/review_projections.py 2026-11-26
```

The report requires an open nearby airport with matching identifier and site, an exact FAA runway pair and dimensions, and two true headings within 2° of reciprocal. It rejects gross heading conflicts over 30° from the nominal runway numbers. These tolerances only screen for suspect records. The script never derives a heading from a runway number.

Compare both printed endpoints (longitude, latitude) against satellite imagery and check the reported surfaces before accepting any candidate. Withhold unclear alignments. FAA dimensions and an airport reference point alone cannot establish the position of the centerline. In this snapshot only KD23 09/27 and 14/32 passed both checks. Both remain marked approximate.

Replace the entire approval list with the reviewed identifiers, then rebuild and test. An empty `--approve` clears all approvals. Omitting the flag prints a report without changing the list.

```sh
python3 scripts/review_projections.py 2026-11-26 --approve KD23:09/27 KD23:14/32
npm run build:airspace
python3 scripts/test_review_projections.py
npm test -- lib/airspaceData.test.ts
```
