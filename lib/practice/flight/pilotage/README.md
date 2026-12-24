# Pilotage · Alder Bend, revision 1

Private stepped recording for SEC-061. Compare a prediction with an observed bridge call, then mark a position, decide what to do and explain the drift. Only submission reveals the aircraft, path and worked results. Revisit a wind to resume its draft. Revising conceals the path again and retains the first submission for comparison. Everything clears on exit.

## Reproduce the recording

Use the [fictional field](../../../../docs/product/flight/field.md), [Trainer A](../../../../docs/product/flight/trainer.md), [weather](../weather) and [air model](../dynamics). The field datum is 100 ft MSL. Trainer A stays at 3,000 ft MSL, or 883.92 m above datum, with 45 m/s TAS, half drive, pitch +3°, level flight, zero bank, neutral inputs and flaps up. Conditions are steady daylight with 35 statute miles of visibility. The three left-seat observations at departure, 120 s and the call use 10× magnification. Pilot notes remain available if the view is missing or indistinct.

Distances below are east and north of the field in NM, 1 NM = 1,852 m. The chart displays the same points using positive west and south distances. Angles are true, clockwise from north. From the dam (−8, −6) to the quarry (−3, −4) the pilot holds the uncorrected heading 068.19859°T. Use the following independent check.

- Forward unit vector `u = (5, 2) / √29`, right unit vector `r = (2, −5) / √29`. Ground velocity `v = 45u + (0, −w × 1852 / 3600)` m/s for northerly wind `w` kt.
- Bridge center (−5, 0) is abeam when its bearing is 90° left of the nose. That occurs at `t = 1852 × (3, 6)·u / (v·u)` seconds. At time `t` the position is `dam + t v / 1852`.
- Closest approach to the quarry instead uses the ground vector at `t = 1852 × (5, 2)·v / (v·v)`. A pass within 0.25 NM counts, including the edge. The recording continues to this point regardless of the learner's decision.

| Wind from | Track °T | Groundspeed kt | Abeam s | Abeam E, N | Right drift NM | Closest s | Miss NM |
| --- | ---: | ---: | ---: | --- | ---: | ---: | ---: |
| Calm | 68.19859 | 87.47300 | 206.34466 | −3.34483, −4.13793 | 0 | 221.62945 | 0 |
| 000°T, 12 kt | 75.84265 | 83.76065 | 217.42217 | −3.09492, −4.76271 | 0.67290 | 229.39549 | 0.71633 |

Errors are learner minus recording. Resolve position along `u` and `r`. For comparison the [navlog](../../navlog.ts) wind triangle yields 060.88076°T to follow the intended line **from the dam** in the northerly wind. The [route](../../route.ts) supplies an instructor discussion prompt. The local chart uses no geographic coordinates.

## Limits

D (−11, −4) is a hypothetical mark inside the shelf's lateral extent. Test only a straight line at the learner's selected constant altitude from the recorded call position to D. The shelf includes every boundary from 10–12 NM west, 2–6 NM south and 3,500–4,500 ft MSL. This is a geometry comparison. It cannot assess a climb, terrain separation, airspace access, route suitability, flight readiness or the quality of the learner's decision.

The [unit traces](index.test.ts) compare the independent numbers to both recordings and the 20 Hz aircraft model. The [sight check](../../../../app/practice/flight/pilotage/view.test.ts) tests cabin and weather occlusion. Projection alone cannot prove recognition. The [private browser exercise](../../../../tests/flight-pilotage.spec.ts) checks keyboard, touch, hidden answers, fallback, revision and the diversion boundary.
