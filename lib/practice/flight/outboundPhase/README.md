# From Bravo to the practice area

A fictional continuation of the [ramp](../rampPhase) at [Alder Bend](../../../../docs/product/flight/field.md).
The numbers below reproduce a software test with [Trainer A](../../../../docs/product/flight/trainer.md).
They have no operational use. No aircraft-specific settings, separation rules or real clearances are inferred.

## Handoff

- `startOutbound(run, entry)` starts the original ramp on the [session clock](../session). The learner still has to stop, finish the run-up and reach Bravo under current G1 or G3. The first 18 hold remains a retry point.
- `prepareBravo(run)` replays [supplied commands](bravo.ts) from a ready West ramp. Yield to the host every 150 ticks and discard the generator on exit. `startBravo` runs it synchronously for tests. Both deliver a paused, measured stop. All earlier work, including the radio turns, notes and checks, belongs to the example.
- `observeOutbound` supplies the live view. Keep target geometry inside the renderer. `canContinue` requires the acknowledged route, measured unassisted stop with an idle engine, neutral trim, flaps up and no outstanding reply. Commit `continue` in its own 50 ms step and pause for orientation. It accepts a normal, cancellation or limited-power exercise. There is no automatic roll.
- `reviewOutbound` is for a stopped review only. Controller revisions and measured checkpoints belong there. Captions contain only received text. Pilot submissions can include unsuccessful calls. A reported sighting, an actual quarter-mile pass and a marked level-off are separate observations. Review never claims the pilot really recognized a shape.
- `returnSnapshot` is available after the pilot states a plan in flight. It preserves the current air sample, systems, weather, indications, controls, traffic, radio and notebook. Opening a plan early leaves unfinished goals explicit. It does not authorize arrival or rewind the flight.

### Sharing cruise controls

A short airborne exercise can use [`stepAirborne`](aircraft.ts) without creating a departure clearance. Give it the current `Plane` and its unrounded flight sample from a single owner. The caller chooses the practice-area envelope and owns the weather, radio and clock. The [shared strip](../../../../app/practice/flight/outbound/Handling.tsx) still shows the indicated values and moves the same controls. Departures and short cruises keep the flaps up. Only the inbound model opts in to the three flap detents, using the pattern dynamics for actual extension. [Boundary tests](../arrivalPrep/airborne.test.ts) check both paths.

## Decisions and limits

The ramp remains as provenance. Tower begins with the applicable independent restrictions. The Ground stop at Bravo cannot grant entry. Pilot transmissions have increasing IDs across stations. [Airtime](../airtime.ts) keeps the in-progress report, physical receivers and overlap rules. A call can lose whole words. Acknowledging a guessed instruction cannot restore it. The [Tower model](../departureRadio.ts) needs the proper party, runway, receipt, readback and movement sequence. A transmission to N347KT never grants N734KT permission.

The encounter begins when the pilot opts in. N743KT remains parked on the pad. N347KT is already lined up at (860, 0) m. At +30 s Tower clears that aircraft. After its reply it begins moving at +38 s, accelerates at 1.8 m/s² and releases after 18.9 s. Subsequent motion uses the same airplane dynamics. Geometric occupancy and the scripted wait for its tail to pass the west end are independent. Check in early for a hold and a later line-up instruction. A pilot calling after the path is clear can receive a direct clearance.

The taxi assist begins a left turn at the current position only on request. It returns the rudder to neutral at 270° true, using a fractional step. A full footprint sweep checks the corner shared by Bravo and the runway. Exceeding 4 m/s, losing pavement, unauthorized boundary contact or an unresolved roll stops the exercise for comparison. Freezing an attempt can leave positive speed. Only measured rest counts as stopped. Alignment consumes the line-up permission. First displacement under the [takeoff model](../takeoff) checks the current departure instruction independently.

In this exercise the roll model needs a charging bus and completed panel and radio startup. At a measured alignment the airplane stays under taxi controls at rest until these are available. Tower can still issue a call, including one lost while the radio is dark. Recheck reception after restoring power. Moving before the checks finish records the first displacement, tests authority and ends the exercise. A failed alternator cannot be repaired here.

The cancellation trial withdraws authority at completion of the readback, even if the pilot misses what follows. The power trial limits throttle travel to 25% after the first four seconds of roll. The request, applied value and delivered drive remain distinct. A late call to N743KT begins three seconds after first movement. A pilot rejection immediately latches idle and braking without waiting for radio work. The exercise ends on the runway. There is no simulated exit authorization.

Each airborne interval carries its own physical position, compass and instrument lag. The optional **Level wings** assist applies up to 20°/s of roll, easing just the last step. The pilot chooses when. It does not select a heading or follow a route. Manual roll, pause, return planning and limits interrupt the assist. Review retains the request and result at measured ticks, up to 64 uses. Manual controls remain available thereafter.

The same calm conditions, matched altimeter and clear-day limitations apply throughout. [Pilotage](../pilotage) supplies the comparison radius. Check the swept segment at the shelf. Begin the [climb](../airwork) inside the practice area after a measured dam pass and a brief, within 100 ft of 3,000 ft MSL. Steady flight here means at most 5° bank, vertical speed within ±0.5 m/s and airspeed 40–50 m/s. Mark the level-off and settle within 50 ft of 3,300 ft for five continuous seconds. The exercise lasts up to two minutes. A skip, uncertain limit or early return stays visible in review. An unsupported step retains the preceding complete sample.

## One measured replay

[The test](outbound.test.ts) drives each command through the session. Times below are **committed ticks** in the supplied example, 20 per second. Reproduce the controlled branch with the scripted words in the test. No answer is sent by the view.

| Tick | Observation |
| ---: | --- |
| 9404 | At rest (880.000, −69.816) m, heading 357° magnetic, 78.789 L. Ground on COM 1. |
| 9405–9714 | Continue, transfer COM 2 to 119.850 and select MIC 2. Report ready. Hold received 9646 and read back. |
| 10080, 10156 | Other aircraft's clearance, then its readback. Identify the addressee separately. |
| 10545, 11317 | Surface clear, then tail beyond the west end. Line-up heard 11401, acknowledged 11782. |
| 11908, 12339 | First protected contact, then aligned at rest (854.816, −0.016) m. |
| 12416, 12484 | Departure clearance heard and read back. Still stopped. |
| 12485, 12612 | First roll, then another pilot's call heard while accelerating. |
| 12862 | Mains release. 34.02 m/s, x = 854.816 − 1.8 × 18.9² / 2. Fuel used on roll = 30 × 18.9 / 3600 L. |
| 17422 | Bridge reported, 3,029 ft MSL. The closest point follows nine ticks later. |
| 17722 | Rolling out of the manually flown left turn. Heading settles near 203° magnetic. |
| 23002 | Dam reported at 101 m, 2,995 ft MSL. Brief the shelf and climb. |
| 23532, 23932 | Level-off marked near 3,267 ft. Steady again near 3,297 ft. |
| 23933 | Return plan submitted. Still airborne, about 74.78 L left. |

Other test branches cover a later check-in, dark radio, clipped reply, copied checkpoint with stale input, wrong runway, two cancellation paths, simultaneous withdrawal and roll, rejection during an incoming call, a missed landmark and recovery after time loss. The [turn checks](lineup.test.ts) also exercise a slower approach to the corner, early and late choices and the measured prior aircraft.
