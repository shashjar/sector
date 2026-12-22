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

The initial 2612 index covers 2,982 fields with 897 diagrams and 10,606 approach charts. The 2613 index excludes 18 deleted approach records. The browser loads the active index on demand and links directly to FAA-hosted PDFs. The deployed site links to these PDFs without monitoring FAA file availability. FAA search remains available when a PDF cannot be opened, an index fails to load or all included cycles are outside their effective dates. Always check the FAA for current procedures and notices.

## San Carlos practice kneeboard

The KSQL study sheet uses a reduced, complete rendering of the FAA San Carlos airport diagram for each indexed cycle. The source PDFs for [2612](https://aeronav.faa.gov/d-tpp/2612/09219ad.pdf) and [2613](https://aeronav.faa.gov/d-tpp/2613/09219ad.pdf) both show SQL 09219AD. The practice frequencies come from the same diagram as the image, including the 118.025 MHz Ground channel. The script verifies those values in the introductory communications table and stops for review if they change. The lesson remains a scripted daytime scenario with the tower open.

After rebuilding the d-TPP indexes above, render the study sheets from the project root. Python 3.13 was used for the initial render. The dependencies below are only for this import.

```sh
python3 -m venv .cache/diagrams
.cache/diagrams/bin/python -m pip install pypdfium2==5.16.0 Pillow==13.0.0
.cache/diagrams/bin/python scripts/build-kneeboard.py
npm test -- components/practice/kneeboard lib/procedures.test.ts
npm run test:browser -- kneeboard.spec.ts
```

The PDF cache is `.cache/dtpp/<cycle>-09219ad.pdf`. For a correction within a cycle, replace the cached PDF from the official source and run the importer again. Check each generated PNG against the FAA original, including runway orientation, terminal location, frequencies, legends and effective dates. If anything changes, review the accessible diagram description, practice script and unit tests too. Retire obsolete PNGs and commit the new files under `public/data/procedures/sql/`. The web app serves these PNGs locally and never fetches a PDF to print.

The study sheet labels the edition when it is outside its effective dates and links to FAA search. The printed copy is for simulation only. Sector is responsible for the reduced presentation of the FAA diagram. The [FAA distribution information](https://www.faa.gov/air_traffic/flight_info/aeronav/Print_Ready_Files/) describes third-party printed products and visualizations.
