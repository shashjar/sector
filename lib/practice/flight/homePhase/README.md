# From final to the West ramp

This optional ending joins [the return](../inboundPhase) and [the assisted surface model](../parking) on the same [50 ms clock](../../../../docs/product/flight/contracts.md). It uses [Alder Bend](../../../../docs/product/flight/field.md) and [Trainer A](../../../../docs/product/flight/trainer.md). All words, distances, equipment and performance are fictional. Instructor review remains open. The examples below are for software verification.

## Host contract

- Start with `startHome(run, entry)` or exhaust `prepareHomeBravo(run)` for the paused, supplied example. `startHomeBravo` is the synchronous equivalent. All earlier actions in the Bravo example were supplied. The production cold state still withholds engine start. Only the private synthetic continuity test supplies that earlier state.
- Render `observeHome` and keep traffic targets inside the renderer. Keep exact positions, unpowered indications and verification history out of the running seat. Use `practiceHome` for a deliberate practice stop. Open `reviewHome` only after stopping. It preserves earlier phases, including unfinished goals, separately from the surface ending. Use a fresh session ticket for each command. A radio draft must keep the original `seat.ground.turn`.
- During the return, `{ kind: "finish", exit: "E" }` chooses Echo. Use `"D"` for Delta or `null` to finish at contact. Default is null. The pilot’s go-around withdraws the selection. Choose again after rejoining. An unheard Tower withdrawal closes authority immediately but cannot signal the pilot through the visible exit plan. A contact with unresolved runway, landing authority or traffic cannot start this phase.
- After contact, `stage` becomes `"home"`. Read `seat.surface`, `seat.home`, `seat.endChecks`, `seat.notice`, `seat.limitation` and the existing instrument, COM, caption and notebook projections. Surface phase, planned exit, confirmed exit and measured clearance time have separate meanings. Keep `previous` unchanged after touchdown. Its raw contact and wheels already include the fractional last step, fuel and instrument update. The next interval starts at tick + 1.

## Assisted movement

The pilot chooses whether to continue and which exit to attempt. The supplied trace operates the throttle, brakes and steering for one authorized leg at a time. It needs runway heading 270° true, a running engine, a centerline offset within 0.1 m and enough braking distance. The same surface solver advances each tick through a turn, splitting the interval at a tangent when needed. Echo allows coasting past Delta when there is enough distance to slow to 4 m/s before Echo. A new exit can be requested before turning. Review retains the last 32 exit decisions and counts older omissions. Choosing the current plan again adds no entry. A late change leaves the previous plan intact. No reversing, snapping or automatic alternate route.

The crossing of 18 during the 27 landing roll uses the landing authority. Both return routes stay south of 27 and west of 18. Neither grants a taxi crossing. The entire protective rectangle must pass the exit line. Only a subsequent measured stop on the connector permits the clear report. The preceding airplane remains on its actual exit. Choosing that exit allows room for this initial stop, then Ground holds the airplane. No route goes through the leader.

A `surface` action of `brake` or a positive linked brake hold requests a full stop. Once moving, this request stays latched through release, typing and pauses. Stopping the clock alone never completes braking. At rest braking takes priority over a taxi command, including in the same tick. Holding still continues to use fuel and radio time. A new call or incomplete exchange prevents starting the next taxi leg.

## Example exchange from Echo

Use the real receiver controls in the simulation. Each pilot turn requires a new call. These examples assume a stop on Echo with the leader on Delta. Swap Echo and Delta when the actual exits are reversed.

| Station | Pilot words | Evidence needed next |
| --- | --- | --- |
| Tower 119.850 | Clear of Runway 27 at Echo, N734KT. | Hear the handoff. |
| Tower 119.850 | Ground 121.700, N734KT. | Finish the readback here, then select and monitor Ground. |
| Ground 121.700 | Alder Bend Ground, Skyhawk 734KT, clear of Runway 27 at Echo, request taxi to West ramp. | Receive the complete route. |
| Ground 121.700 | Taxi to West ramp via Echo Foxtrot, N734KT. | Compare the readback and brief separately. |

Tuning early, guessing a clipped route or replaying an old caption cannot establish a handoff, receipt or authority. A missed transfer can be requested again on Tower. After the handoff, Ground queries an incorrect exit or unclear request from the addressed airplane. Check the measured stop and make a fresh, complete call. Neither prompt issues a route. Use “Ground, say again, N734KT” for a missed taxi clearance. Follow a disputed turn with one complete readback. The small route vocabulary supports the destination before or after the route. Extra movements, contradictions and ambiguous corrections require a fresh turn. In review, `authorized` retains the historical ledger. The latest exchange is in `route`. An earlier acknowledgment does not restore authority during an unheard repeat.

Use `{ kind: "taxiBrief", exit: "E", via: "F" }` to record the pilot's route. The `surface` action `taxi` starts only from the matching exit stop and ends on Foxtrot. The separate `park` action continues to the West ramp stand. Each route term is consumed once on measured completion.

A contradictory transmission with missing or ambiguous identification can dispute a readback, but cannot repair it or get another airplane's clearance. A new report of a different exit requires a corrected position and request before another readback. In this bounded simulation a new pilot call to Ground during either assisted taxi leg triggers braking on key-down and ends the exercise at the measured stop. That is a limit of the assistance, not a controller instruction.

On Foxtrot, “Ground, say again, N734KT” repeats only the remaining leg. A disputed route here needs a fresh receipt. Wait for the response, then try “Taxi to West ramp via Foxtrot, N734KT.” An old readback through the exit is no longer valid. A wrong readback after this repeat can be corrected without repeating the full original route.

## At the stand

The physical deck accepts parking brake, fuel valve, mixture, run/off ignition, battery, alternator, avionics, flaps and trim. The same settings are available through `shutdown` switch actions. Throttle and engine start are unavailable. The physical switches share one update per tick. Loss of power can leave the actual flap extension different from the selector. Observe `endChecks` and submit `check` with the current index and revision. `aside` and `resume` handle interruption. Moving a control away and back invalidates its group even in one tick.

`secured` requires the measured stand, consumed route and three current, uninterrupted verifications. A stopped engine alone never earns it. A manual stop can be `stopped-early`. An incomplete handoff, route dispute, blocked exit, record limit or open shutdown can be `unresolved`. Physical or input limits can yield `unsupported`. These are exercise outcomes only.

Run `npm test -- lib/practice/flight/homePhase lib/practice/flight/parking lib/practice/flight/inboundPhase --maxWorkers=1`. The [failure cases](home.test.ts) share an acknowledged final from the earlier synthetic pilot, then branch the real surface state. The [independent continuity suite](continuity.test.ts) spans both complete private flights, including amended outbound taxi and an occupied first final. Contact, tail clearance, Foxtrot and shutdown times are measured from the original session.
