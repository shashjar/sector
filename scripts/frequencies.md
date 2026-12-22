# Airport frequencies

The public list comes from the [FAA 28-day NASR subscription](https://www.faa.gov/air_traffic/flight_info/aeronav/aero_data/NASR_Subscription/). It is a selected historical snapshot for listening and study. It omits schedules, operational restrictions, procedure-specific assignments and many military services. Consult the current FAA Chart Supplement and NOTAMs for operational use.

## Refresh

Run from the repository root with Python 3.10 or newer. Substitute the active subscription's effective date. After rebuilding the airport index from OurAirports, rerun the FAA import against the new index.

```sh
python3 scripts/build-frequencies.py 2026-11-26
npm test -- lib/frequencies.test.ts lib/airspaceData.test.ts
```

The importer caches ZIPs by cycle under `.cache/nasr/`. Review added and removed airport counts and any rejected channels. Commit both `public/data/frequencies.json` and `public/data/frequencies.meta.json`. Review the dated regression examples against the new cycle when a frequency changes.

## Two-cycle release

Sector chooses the data directory when the live map opens. It uses the device clock and a 09:01 UTC display boundary aligned with the US procedure index. The primary release is in `public/data`. Its successor is in `public/data/next`. Older sessions keep their original files and show a warning after expiry so a radio session never needs to reload automatically. Reloading the page stops listening and clears the clips. After the final bundled cycle ends, both the chart key and frequency panel flag the data as past cycle.

Rebuild **both** releases together when advancing the directory pair. Use the active cycle for the first two commands and the following cycle for the next two. Do not publish a partial update. When the next files are unavailable, retain and label the existing data.

```sh
uv run scripts/build-chart.py 2026-11-26
python3 scripts/build-frequencies.py 2026-11-26
uv run scripts/build-chart.py 2026-12-24 --next
python3 scripts/build-frequencies.py 2026-12-24 --next
npm test -- lib/nasr.test.ts lib/chartData.test.ts lib/frequencies.test.ts
npm run test:browser -- nasr.spec.ts map-key.spec.ts
```

Use a fresh production build for the browser tests. Compare assignments and manifests across releases and update any date-specific examples. The December 24 cycle runs through the January 21, 2027 changeover. It contains 16,209 assignments for 3,762 fields. The selection changed at 27 fields, including two with no remaining matching service (K3HO and K72F). The browser regression uses KATL, where a selected approach frequency changes between these cycles.

## Selection and checks

- Match an airport to an open FAA APT record by ICAO or local identifier and a reference point within one nautical mile. Require both checks because identifiers can change or be reused.
- Use the FRQ serviced facility and site type to select assignments. The provider may be a remote facility. Cross-check weather stations against the AWOS site number. ATC supplies approach and departure radio names.
- Keep separate roles on a shared frequency and combine sectors within a role. Exclude entries that are navigation aids, procedure names or free-form remarks.
- Show US civil COM channels in [25 kHz steps from 118.000 to 136.975 MHz](https://www.faa.gov/sites/faa.gov/files/pilots/FAA-H-8083-15B.pdf#page=53). These are the only channels supplied to transcript matching. The airport panel also identifies published NAV-band weather and ATIS broadcasts and military VHF/UHF ATIS.
- LiveATC receiver availability is independent of this list.

## Initial audit

Compared the bundled OurAirports snapshot at `c606264` with the [November 26, 2026 FAA cycle](https://www.faa.gov/air_traffic/flight_info/aeronav/aero_data/NASR_Subscription/2026-11-26/). The old list contained 12,984 records for 3,898 fields, including seven duplicate airport, role and frequency combinations. The FAA selection contains 16,188 entries at 3,758 fields. It adds 136 fields and drops 276 without a matching selected assignment, including private, closed and renamed facilities. Sector does not fill those gaps with unsupported values.

Of the 79 airports whose old ATIS entries all fell outside the COM filter, 35 have an FAA NAV or civil COM broadcast and 40 have only military-band ATIS. KAPG, KNFJ, KNXP and KSGH have no matching FAA ATIS in the snapshot. KDMA illustrates why expanding a numeric range alone would be misleading. The old entry was 27.01 MHz and the FAA lists 270.1 MHz. The FAA FRQ record for KACZ AWOS reads 121.07 MHz and is excluded because it falls between channels.

| Field | Cross-check |
| --- | --- |
| KSQL | [Southwest Chart Supplement, p. 267](https://aeronav.faa.gov/Upload_313-d/supplements/CS_SW_20261029.pdf#page=269) and [RNAV Z RWY 30](https://aeronav.faa.gov/d-tpp/2612/09219RZ30.PDF) list Ground 118.025 MHz. The old list had 121.600 MHz. |
| KSFO | [Southwest Chart Supplement, p. 276](https://aeronav.faa.gov/Upload_313-d/supplements/CS_SW_20261029.pdf#page=278) lists D-ATIS 118.850, 115.800 and 113.700 MHz. |
| KJFK | [Northeast Chart Supplement, p. 225](https://aeronav.faa.gov/Upload_313-d/supplements/CS_NE_20261029.pdf#page=227) lists D-ATIS 128.725 for arrivals and departures, 115.400 for southwest arrivals and 117.700 for northeast arrivals. |
