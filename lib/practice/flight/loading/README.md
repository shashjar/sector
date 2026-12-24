# P1 · Load and fuel on paper

Sector original exercise, edition 1 · 24 December 2026 · Instructor review pending.

In the gated rehearsal, choose **Ramp to hold → Cold cockpit → Include preflight → Loading and fuel**. Try an estimate before comparing. Leave uncertain entries blank. Change the bag, estimate again, then check the counter and field notes. Escape or **Back to brief** keeps the draft for this briefing step. Leaving the step clears the exercise. No storage, uploads, personal aircraft data or aircraft commands.

[W1](../preflight/README.md) assumes 80 L **total** with usable fuel unknown. The [systems bench](../systems/README.md) starts cold with 80 L **usable**. Neither supplies data to this sheet. The [P1 assumptions](sheet.ts) apply only to this calculation. The 30 NM level leg is a paper allowance independent of the flight path. No inference about actual loading, fuel, performance, reserve rules or departure follows. An approved instructional data set and [applicability review](../../../../docs/product/flight/evidence.md) are required before any effect on a scenario.

## Two hand checks

Measure arms aft of the firewall in meters. Use kg and kg·m throughout. Empty mass includes all 4 L of unusable fuel. Add (80 − 4) × 0.75 = 57 kg of usable fuel once.

| Station | kg | Arm, m | Moment, kg·m |
| --- | ---: | ---: | ---: |
| Empty | 680 | 1.05 | 714 |
| Front pair | 160 | 1.20 | 192 |
| Observer | 70 | 1.80 | 126 |
| Usable fuel | 57 | 1.40 | 79.8 |
| Subtotal | 967 | | 1111.8 |
| A · Bag | 8 | 2.40 | 19.2 |
| B · Bag replaces A | 28 | 2.40 | 67.2 |

- **A** gives 975 kg and 1131 kg·m. Dividing yields 1.160 m.
- **B** adds 20 kg and 48 kg·m, giving 995 kg and 1179 kg·m. The center moves aft to 1.1849246… m. It displays as 1.185 m. At the printed 1185 mm mark the moment would be 1,179,075 kg·mm, 75 kg·mm more than B. The center remains just ahead of the mark. The mark carries no operating significance.

At 90 kt in calm air, 30 NM takes ⅓ hour. The [navlog](../../navlog.ts) accepts US gal/h. Convert the 18 L/h rate to US gal/h and the leg quantity back using 3.785411784 L per US gallon. The result is 6 L. For both bags count 2 L through outbound taxi, 4 L from takeoff roll through climb, 6 L level and 3 L from descent through shutdown. Expected burn is 15 L, leaving 61 L usable at shutdown. Setting aside ½ hour at 18 L/h allocates 9 L of those 61 L. Subtracting the reserve as consumption would incorrectly predict 52 L left.

## Where to withhold a result

[Counter records](records.ts) are alternative synthetic observations over that same interval. At 16 L used, burn exceeds the plan by 1 L and the arithmetic remainder is 60 L. A blank counter supplies no observation. A reported zero conflicts with an assumed flight. At 76 L used the usable supply is depleted, with no evidence the flight finished. A higher reading or unresolved unit withholds the remainder.

The [field drawing](../../../../docs/product/flight/field.md) provides the 1800 m pavement geometry for 27. P1 independently specifies dry level pavement of 1800 or 1200 m and density altitude of 100 or 1600 ft. Only compare the four printed combinations. Density altitude is supplied separately from field elevation. Wet pavement, intervening or outside values, uncertain units and conflicting marks invalidate comparison. No aircraft distance or loading curve is provided.

Ask which records can verify usable fuel, how to resolve a meter discrepancy, and which aircraft and runway assumptions an approved chart covers. [Unit checks](loading.test.ts) and [browser checks](../../../../tests/flight-loading.spec.ts) exercise the arithmetic, a material revision, access, interruption and return.
