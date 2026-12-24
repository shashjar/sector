# The sketch and the taxi

Private simulation fixture · [Alder Bend, revision 1](../../../../docs/product/flight/field.md) · [A1 and U1](../../../../docs/product/flight/evidence.md#desk-audit-of-the-examples) · Instructor review pending

The [desk exercise](../../../../app/practice/flight/ground-route/GroundRoute.tsx) starts at West ramp. A scripted crew reads back Ground and manages taxi speed. The pilot draws a route, chooses each maneuver and commands braking. The clock waits at decisions, including the radio exchange. A pause preserves speed. **Brake to a stop** advances the physical model until stopped or suspended. End an attempt to compare a sketch and the actual taxi separately. Try again starts from the ramp with no prior evidence.

- First case. Cross 18 under G1. At x = 100 m a blocked call withdraws the route to Bravo. Brake, request a repeat, and rebrief **from the next junction**. Save Charlie, then stay on Alpha. Stop, compare and inspect the first deviation. Retry with Bravo on paper but take Charlie and stop before 27.
- Next case. At x = −180 m a blocked G2 replaces the crossing itself. Request a repeat and redraw from the ramp. Compare stopping at the 18 hold against continuing to the line.
- Next case. G1 remains in effect. Compare turning early with crossing the hold line on Bravo. A deviation alone cannot establish a runway incursion.

## Host contract

1. Initialize `startTrack()` at the ramp. After due withdrawals, receipts and motion for one 50 ms tick, call `assessTaxi(track, ledger, tick, pieces)`. Pass the current [controller ledger](../clearances.ts) and one or two contiguous [surface sweeps](../surface/README.md). A turn may finish partway through one step. Both pieces use the same authority snapshot. Retain the returned track, ledger and event evidence together. Missing or inconsistent motion withholds the update.
2. Respect `suspend`. Keep the measured aircraft state, including residual speed, and stop advancement for review. In this fixture the only permitted recovery after a fork deviation is a deliberate braking maneuver. Require fresh instructions or end at a hold. Never use the route drawing as a command, radio turn, point of arrival or crossing permission.
3. Keep controller evidence private. `observeDrill` shows only recognized complete instructions and the learner's submitted sketches. In review it withholds the revision of movement during a missed call. `compareBrief` delegates G1 to the [original comparator](../../taxi/index.ts). The two new stop references need neither a fictitious departure on 18 nor a crossing on Charlie.

The old diagram's `x18` spans two physical links. The rectangle touches `a18w` at the start of protected occupancy. The tail must pass beyond `a18e`, then the datum must reach `clear` at x = 70 m to spend the crossing. The remaining `fork` link ends at x = 280 m. The decision comes earlier, 30 m before the sign and 55 m before the turn. Starting a turn on command includes the straight approach. The pilot's actual choice becomes distinguishable only when the aircraft has left the competing corridor.

## Replay evidence

The rows below are separate branches from tick 0. Coordinates are the ground point under the seat. The 8.2 × 10.8 m safety rectangle determines occupancy. Rounding below is for reading only.

| Instruction | Tick | Observation |
| --- | ---: | --- |
| G1 | 2790 | Nose touches the west boundary of 18 on Alpha, x = −62 m. Authorized crossing begins. |
| G1 | 3431 → 3432 | Tail exactly on +60 m, then +60.2 m. First verified clear tick. At 3450 the crossing is spent. |
| G1, Charlie sketched instead of Bravo | 0 → 8433 | First difference on paper at step 3. Actual stop on Bravo, y = −69.816 m, nose 7.816 m short of 27. |
| G1, Bravo sketched | 4634 → 4684 | Actual turn onto Charlie at 013.22°T. Braking stops on Charlie. No runway entry here. |
| G1, continue past Bravo hold | 8448 | Nose reaches y = −59.816 m inside the 27 protected area. Simulated incursion at `b27`. |
| G2, ask immediately | 2790 | Same x = −62 m touch, no crossing authority. Occupied, classification held for review. |
| G2, brake before repeat | 2250 → 2900 | Stop at −175 m during the gap. After receipt and rebrief stop at −70 m, 8 m nose margin. |
| Charlie amendment, brake before repeat | 3650 → 4797 | Stop at +105 m during the gap. Correct sketch, missed turn. Tail passes x = 308 m, on Alpha. Braking ends at x = 319.4 m at tick 4847. |
| Same amendment and brake | 5658 | Left onto Charlie, stopped short of `c27`. Continuing instead enters the protected area at 5673. |

At a full-radius turn a corner can reach farther than either endpoint. The [boundary tests](index.test.ts) place the maximum 0.1 mm inside the strip with both endpoints clear. A box overlapping a finite strip corner alone is insufficient evidence. Test both strips, withhold ambiguous intersections and never round through a boundary.

Run `npm test -- lib/practice/flight/ground-route`. After a local build, run `npm run test:browser -- tests/flight-route.spec.ts tests/taxi.spec.ts`. The [private mount](../../../../tests/flight-fixture/route.tsx) uses the compiled Practice styles. No new page or link is published.

**Limits.** Authored outbound taxi only, level surface, steering assistance, fixed speed targets, no live clock, traffic separation, Tower movement or audio. The original schematic is unchanged. The local north-up view enlarges front-facing signs and uses 9 for the internal reciprocal 09. A left arrow is relative to the approaching pilot. The view cannot assess cockpit visibility or actual sign reading. US legends, sight lines, markings, phraseology and current guidance remain open for qualified review.
