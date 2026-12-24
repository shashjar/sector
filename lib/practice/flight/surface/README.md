# Surface motion on Alder Bend pavement

Synthetic [Trainer A](../../../../docs/product/flight/trainer.md#move-one-airplane), revision 1 · [Field geometry](../../../../docs/product/flight/field.md) · [Systems output](../systems/README.md) · [Clock example](session.test.ts)

The parking brake holds against half power. Full power produces 0.80 m of creep in two seconds, even during a checklist. A readback alone has no effect on motion. Pausing the lesson freezes every system at the same committed tick.

## One interval

1. Start with `startSurface()` at West ramp, or a verified surface state in local meters, clockwise true degrees and forward **ground** speed in m/s. The datum lies on the main axle. Use the [input binding](../input/README.md) for owned actions. Release held pedals on interruption. Preserve latched controls.
2. Call `stepSystems` once. Supply its returned `drive`, the signed `rudder` (right positive, −1…1) and linked `brake` (0…1) to `stepSurface(state, controls)`. Stopped or fuel-starved engines can give zero drive at full throttle. Send `setParkingBrake` only for a requested change. A new latch needs zero speed at interval start. A rejected setting leaves `parkingRejected` true for that step while motion and toe braking continue. An existing latch keeps full brake force through breakaway.
3. If `ok`, retain `state` and use `sweep` for checks **before** publishing. The start pose includes the accepted latch. Curvature and nosewheel angle use initial speed. Acceleration applies for `movingSec` only. Stopping early leaves the footprint fixed for the rest of `durationSec`. Save the sweep with the tick if needed for review.
4. If unsupported, keep the prior physical state, withhold the tentative energy update, record inputs and reason and suspend. Do not replace a missing sample with an assumed stop. The [session test](session.test.ts) demonstrates this at 41.99 m/s.

Use a third argument in (0, 1] for the **remaining** fraction of the 50 ms step after a verified contact. With zero time left skip the surface call. Keep the original horizontal speed, heading, pitch and position. Account for energy once across the whole step. A 35% remainder from x = 650 m, 270°T, 29.35 m/s at idle with full braking ends at x = 649.48662 m, 29.322 m/s. An external rollout rate of −4°/s lowers 8.84° to 8.77°.

## Between frames

`surfaceAt(sweep, fraction)` takes elapsed **time** within that sweep from 0 to 1. With acceleration from rest, half time gives one quarter of the distance. The nose and tail are the centerline limits of the full safety rectangle. Corners run clockwise from front left. Each point is [east, north] in meters. Wheel points track ground projections. A raised nose changes the nosewheel projection, height and contact, while the rectangle stays full size.

`sweptBounds(sweep)` returns [west, south, east, north] over the entire interval. Every corner travels on a circle or straight line. Check both ends and interior east or north extrema where the corner tangent passes a cardinal heading. On the left turn into 27 the outside rear corner reaches x = 860 + √(25.4² + 6.2²) = 886.14574535 m during tick 24, farther east than either endpoint. For a finite obstacle, box overlap alone cannot establish contact. Check the actual geometry. Preserve touches and uncertain observations for review. Never round a tail clear.

The Alpha reference starts at x = −70 m, eastbound at 4 m/s. The nose touches x = −60 at tick 40. At 681 the tail is exactly on x = +60. At 682 it is at +60.2 while the interval still includes the earlier touch. The solver uses integer milliseconds and mm/s when both represent the motion exactly. It adds integer millionths only when both operands round-trip. A general arc retains floating-point precision. This calculation supplies no route, incursion judgment or permission to proceed.

## Reproduce the checks

Run `npm test -- lib/practice/flight/surface --maxWorkers=1`. The [bench vectors](index.test.ts) and [clock tests](session.test.ts) use a default absolute tolerance of 1e−8 in the stated units for desk vectors. Discrete states, the scripted straight-line contacts and replayed end states agree exactly. These engineering comparisons grant no clearance.

Start an isolated bench at (240, −260), facing east at rest. Apply 0.30 drive for 10 s and 0.10 for the next 10 s. Turn full left after 15 s. For the turn use θ = (seconds − 15) / 5 radians and the independent circle (280 + 20 sin θ, −240 − 20 cos θ). At 20 s return steering to center, select idle and apply full brakes. The trainer travels another 5 m along the tangent.

| Tick | Time in s | East m | North m | True ° | m/s |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 0 | 240 | −260 | 90 | 0 |
| 200 | 10 | 260 | −260 | 90 | 4 |
| 300 | 15 | 280 | −260 | 90 | 4 |
| 350 | 17.5 | 289.588511 | −257.551651 | 61.352110 | 4 |
| 400 | 20 | 296.829420 | −250.806046 | 32.704220 | 4 |
| 450 | 22.5 | 299.530931 | −246.598691 | 32.704220 | 0 |

The position and speed trace matches at 17 ms, 250 ms and irregular frame intervals. Reset and pause for 100 s at tick 350, then explicitly resume and reapply left pedal. Fuel used remains (10 × 13.2 + 10 × 8.4 + 2.5 × 6) / 3600 = 0.064167 L.

For independent rollout checks from (650, 0), west at 30 m/s, use idle deceleration magnitude a = 0.2 + 1.4b. Full braking gives 30 / a = 18.75 s and 450 / a = 281.25 m. Half braking gives 33⅓ s and 500 m. Coasting gives the missed Delta trace below. At Delta, √(900 − 0.4 × 880) = 23.4094 m/s requires at least 685 m radius in this model. Continue west past the 20 m exit. No automatic turn or reversal occurs.

| Tick | East m | Speed m/s |
| ---: | ---: | ---: |
| 659 | −229.92975 | 23.41 |
| 659.060018 | −230 | 23.4094 |
| 660 | −231.1 | 23.40 |

## Limits

Level dry pavement only, 0…42 m/s. The 2250 m coasting distance test assumes extended pavement for arithmetic alone. A field exercise must check runway extent and suspend unsupported movement. No slope, skid, crosswind tire forces, differential steering or off-pavement behavior. The host validates weather, phase, initial contact and wind conversion. No turn is supported in a step with the nose raised or rising. Supply `pitchRateDegPerSec` only from the phase model, within ±5°/s and pitch 0…10°. Zero pitch puts the nosewheel down. Both mains remain in contact until the separate flight model takes over. No liftoff, bounce, operational aircraft data or instruction here.
