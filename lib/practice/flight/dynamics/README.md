# Trainer A motion checks

**SEC-058 · Fictional model, revision 1** · [Numerical specification](../../../../docs/product/flight/trainer.md#move-one-airplane) · [Time and evidence](../../../../docs/product/flight/contracts.md) · [Systems](../systems/README.md)

## Connect one physical step

1. Keep one local position in meters east, north and up. Height zero is the field plane at 100 ft MSL. Course follows the air path clockwise from true north. Pitch is positive nose up, bank right, yaw offset right. `observeAir` gives instantaneous truth, including nose heading, its rate in °/s, and separate air and ground velocities in m/s. Instruments own magnetic conversion, pressure, lag, validity and units.
2. Supply the [prepared weather](../weather/index.ts) at this tick from **one** timeline. Missing, gusting, changing or excessive wind suspends the model. Minimum visibility, pressure match, loading, maneuver requirements and availability of outside cues need separate checks.
3. For each committed 50 ms step, call `stepSystems` once. Pass its delivered `drive`, the physical flap extension at interval start and pitch, roll, rudder and trim in −1…1 to `stepAir`. All rates and position increments use the same old sample. If the motor moved, recheck the candidate with `observeAir` at the resulting extension before publishing it. A selected 20° and an actual 0.25° are different states.
4. Only `airborne` can continue as air motion. On `unsupported`, retain the last supported world, the reason and the attempted state when available. Suspend, review or retry without committing a proposed systems update. The slow and high-angle flags are model warnings. They establish no stall behavior or performance credit.

## At the runway

SEC-060 owns the roll, excursion checks and actual release. Supply `"departure"` only after release, using the measured ground vector minus wind. Initial height and vertical velocity can both be zero. Holding full pull in the calm test gives +0.003665 m after five steps. Centering immediately instead produces recontact at 1.15283% of step three. Stop there.

**Stop at every `intersection`.** The old vertical speed sets the crossing time. The returned sample retains the new pre-contact sink and horizontal velocity at that fraction. A vertical trend reversal can block transfer even though the position segment touched the plane. Only an explicit `"approach"` can pass the numeric, alignment and both-main-wheel checks for 27. Even `blockedBy: null` gives no runway recognition, occupancy or clearance.

SEC-063 must verify the transfer, preserve horizontal ground velocity and use only `remainingSec` for the surface. Never run a second energy or motion tick. With the published rounded flare inputs the slow cue starts at step 31. Step 40 ends **0.000000201 m above** the field. Step 41 reaches the pavement at fraction 0.000004432, leaving 0.049999778 s. At contact x = 649.999997 m, sink 0.906587 m/s, westward ground speed 29.351094 m/s. No position rounding is used for decisions.

The airborne point checks the field plane and conical ridge, including the interior of the step. Body and obstacle sweeps, tail and wing clearance, wheel reactions, bounce, the airspace shelf and task-specific rules lie outside this approximation.

## Reference comparison

Run `npm test -- lib/practice/flight/dynamics --maxWorkers=1`. Use the [airborne fixture and control settings](../../../../docs/product/flight/trainer.md#reproduce-the-checks), calm unless specified. Values below compare the ideal straight path at 45 m/s or coordinated turn with the published six-decimal controls. For steady motion solve lift/weight = cos(path) / cos(bank), zero acceleration and zero pitch rate. Integrate horizontal and vertical components for 60 s. For the turn add 10 × 9.81 × tan(20°) / 45 radians to 350°T and wrap. The transient references use an independent 20 Hz Python calculation with lift/weight = V² × (α + 5 + 3F) / 16200.

| Case | Quantity | Reference | Model | Absolute error |
| --- | --- | ---: | ---: | ---: |
| Trimmed, 60 s | North, height change (m) | 2700, 0 | 2700, 0 | 0, 0 |
| Drive 0.25, 5 s | Speed (m/s), height change (m) | 43.020520, −2.110006 | 43.020520, −2.110006 | each <0.000001 |
| Pull ⅓ or trim 0.5, 5 s | Speed (m/s), height change (m) | 43.173641, +6.957806 | 43.173641, +6.957806 | each <0.000001 |
| Climb 4°, 60 s | North, height change (m) | 2693.422936, +188.342479 | 2693.423172, +188.342638 | 0.000236, 0.000159 |
| Descent 3°, 60 s | North, height change (m) | 2696.299744, −141.307082 | 2696.299233, −141.307250 | 0.000511, 0.000169 |
| Right bank 20°, 10 s | Heading (°T), height change (m) | 35.461629, 0 | 35.461632, −0.000003 | each <0.000004 |
| Same bank, cruise settings, 5 s | Height change (m) | −1.724265 | −1.724265 | <0.000001 |
| Wind from 270°T at 5 m/s | Westbound, eastbound ground speed (m/s) | 40, 50 | 40, 50 | 0, 0 |
| Same wind, northbound | Ground track (°T), speed (m/s) | 6.340192, 45.276926 | 6.340192, 45.276926 | each <0.000001 |

The [reference tests](index.test.ts) bound ideal path errors to 0.001 m and compare the rounded-input integration separately. The [clock replay](session.test.ts) compares the entire world and fuel exactly across 250 ms frames, 17 ms and 60 Hz on either side of a 100 s typing pause, and a retry at 125 ms. [Contact](intersection.test.ts) and [limit cases](limits.test.ts) exercise both sides of consequential boundaries. Bench agreement does not validate instruction or a real aircraft.
