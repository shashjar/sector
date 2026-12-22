# FAA diagram and approach links

The [FAA d-TPP](https://www.faa.gov/air_traffic/flight_info/aeronav/digital_products/dtpp/) publishes a new XML index every 28 days. The next edition normally becomes available 20 days ahead of its effective date. Use the cycle numbers from [FAA Terminal Procedures Search](https://www.faa.gov/air_traffic/flight_info/aeronav/digital_products/dtpp/search/). The browser uses the exact UTC boundaries supplied by the FAA.

From the project root, use Python 3.10 or newer with the current cycle and optionally its successor. Also rebuild after changing the airport index.

```sh
python3 scripts/build-procedures.py 2612 2613
npm test -- lib/procedures.test.ts
npm run test:browser -- procedures.spec.ts
```

Review the counts, spot-check links against FAA search, and commit the JSON under `public/data/procedures/`. Retire files for obsolete cycles when updating. Cache locations are `.cache/dtpp/` for XML and `.cache/nasr/` for the corresponding NASR airport records.

The importer matches each FAA airport to a Sector field by identifier and proximity using the same NASR join as the [frequency importer](frequencies.md). Only APD airport diagrams and IAP approach records with a valid PDF filename are included. Deleted procedures are skipped. Some fields have only approaches or multiple diagrams.

The initial 2612 index covers 2,982 fields with 897 diagrams and 10,606 approach charts. The 2613 index excludes 18 deleted approach records. The browser loads the active index on demand and links directly to FAA-hosted PDFs. Sector does not store PDFs or monitor FAA file availability. FAA search remains available when a PDF cannot be opened, an index fails to load or all included cycles are outside their effective dates. Always check the FAA for current procedures and notices.
