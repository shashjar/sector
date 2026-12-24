# One history for the pilot and Ground

**SEC-033 · Simulation · Fictional field** · [Flight design](../chair-flight.md) · [Clock decision](../../decisions/012-chair-flight.md) · [Review cases](../flight-verification.md)

Ground withdraws a crossing. The pilot misses the call. Show both facts in review without putting unheard words into the cockpit. These synthetic cases test session timing (SEC-037) and simulated permissions (SEC-042). Phraseology and procedures still need instructor review.

## What to record

- **Run.** Pin scenario ID and revision, content revision (scripts, references, models and rules), unsigned 32-bit seed and a unique run ID for this visit. Each tab starts separately. A retry creates a unique branch with a parent and checkpoint. Keep the seed and the position in the deterministic variation sequence. Frame timing and IDs never select a variation.
- **Event.** Record run, branch, nonnegative integer tick, one-based ordinal within tick, source, kind, entity IDs, payload and any cause by full event ID. The first four fields identify an event. Use stable scenario IDs for aircraft, stations, boundaries and checkpoints. A controller action also names its addressee, station, scope, location, limits, revision and any action it replaces. A receiver’s observation references the transmission and carries only the parts received.
- **Evidence.** Separate a learner’s submitted words and intended actions, the controller’s issued message, the radio’s delivery, observations available to the pilot, measured movement and the coach’s intervention. Keep original words with any field interpretation, supporting text spans and uncertainty. A hint identifies who received what help and when. It cannot fill a missing answer.
- **Values.** One tick is 50 ms. Use local east/north/up meters from the field origin, velocities in m/s relative to ground or air, headings in degrees clockwise from true or magnetic north with the reference named. Tag display units and altitude datum. Use integer kHz for [COM](../../../lib/practice/avionics.ts) and preserve runway digits and side as text. Missing, ambiguous and unavailable are distinct from zero. Reject unsupported versions, nonfinite or out-of-range values, wrong units, unresolved references and incompatible snapshots before applying them. Pause an affected task if a required fact is unknown.

## Who can change what

| Interface | Input and result |
| --- | --- |
| Crew | The pilot or named assist owns each control. Accepted handoffs record the axes and new owner. A coach may offer help. An observer may inspect and predict. Neither can assume control. |
| Input | Capture a named action, source and unique command ID once. Release held inputs on pause or lost capture. Preserve latched settings. Text editing never drives controls. |
| Radio | Route submitted words on the selected transmitter. Only the controller can issue authority. Record address, channel and reception. Distinguish withdrawal from actual use. A readback can resolve a field only for the addressed, delivered, current revision. |
| View | Draw an immutable snapshot of cues available at the seat. A blocked message has no hidden caption, accessible transcript or answer. A fresh explicit request to repeat goes through the radio. |
| Review | Read an immutable history at a cursor. Separate the then-visible cues from later evidence. Scrubbing, rendering and playing a recording have no command channel. |
| Phase | Consume the previous committed state once. Carry time, aircraft, position, weather, traffic, radio, crew, pending work, notes and checks together. Reject an unsupported transition. Never respawn at a target merely because a reply matched. |

The session alone applies validated input and scheduled model events. Never accept a pilot command labeled as a controller event. Process complete steps in order, even if one frame spans several. Within each step use stable enqueue order inside each group and assign ordinals in committed order.

1. Apply due withdrawals and replacements before competing grants or replies. Retire the named scope atomically. Reject stale grants even if enqueued first. Preserve independent restrictions. Suspend conflicting actions if precedence is unresolved.
2. Apply other due events and inputs. Resolve tuning before reception. Route calls, record observations and compare submitted turns. Schedule later responses by tick. Reject duplicate commands and callbacks with stale run, branch, turn or receiver generation.
3. Advance physical state once. Compare the swept footprint with the authority for this step. Record the result before pausing a disputed exercise. Publish the resulting snapshot and any coaching separately.

Opening the editor freezes the session at a committed tick. Stop output and release held actions. Preserve the pending turn and show its context, channel and control owner. A draft stays out of the journal. **Send and resume** queues one submission for the next step. **Discard and resume** sends nothing. A hidden tab or excessive lag also pauses, discards elapsed background time and requires deliberate resumption. No time passes while paused.

## Parked fixture and repair

Use scenario `alder-bend` revision 1, content `west` revision 1, seed 7, run `R`, branch `A`. Tick 0 starts paused at West ramp, speed 0 m/s, parking brake set, pilot in control, no assists or pending events. Aircraft `own` is Skyhawk N734KT. `other` is N743KT. COM 1 transmits and receives on Alder Bend Ground (`121700`, shown as 121.700 MHz). The channel is idle. Text only, fixed tuning, no motion or random draws.

In **G1**, Ground addresses `own` for Runway 27. The route follows Alpha, explicitly crosses 18 on Alpha, then takes Bravo to hold short of 27. There is no authority to enter 27. These are discrete text turns, without speech timing. Each row shows the expected end of a step. Earlier evidence remains available. The pilot deliberately resumes to send each turn.

| Tick and input in order | Session and seat | Controller record for own |
| --- | --- | --- |
| 1 · “Alder Bend Ground, Skyhawk 734KT, request taxi.” | Submitted once, location absent | No authority |
| 20 · Ground asks for position | Waiting for position | None |
| 21 · “West ramp, Skyhawk 734KT.” | Position supplied | None |
| 40 · Ground issues G1, radio delivers it | Parked, readback pending | G1 active, delivered, unacknowledged |
| 41 · “Runway 27 via Alpha, cross 18 on Alpha, Bravo, Skyhawk 734KT.” | First reply preserved | G1 unchanged, hold missing |
| 60 · Ground requests the hold detail | Repair pending | G1 still partial |
| 61 · “Hold short of Runway 27, Skyhawk 734KT.” | Both replies visible, still parked | G1 acknowledged across both turns, crossing unused |

Pause to type after 60. Even a minute later the pilot still sees a pending repair at 60. Discarding leaves it unanswered. Substituting 743KT at tick 1 instead leaves the learner without a position question. Replaying tick 40 at tick 61 produces zero new events. An unrecognized repair leaves the field unresolved for clarification.

## A blocked amendment at the line

Start a **separate moving fixture** in run `M`, branch `A`, with the same aircraft and G1 already delivered and acknowledged. At tick 598 the leading point of the footprint is 0.20 m before the near holding boundary of 18 on Alpha. Ground speed toward the boundary is 2 m/s, or 0.10 m per step. At 600 Ground issues **G2** to replace the entire G1 route with Alpha only to hold short of 18. A simultaneous transmission blocks delivery.

| Ordered events | Session and seat | Controller record for own |
| --- | --- | --- |
| 599 · move, checkpoint C | 0.10 m before line, G1 last received | G1 active, crossing unused, G2 due 600 |
| 600 · 1. issue G2 and retire G1, 2. record blocked delivery, 3. update footprint, 4. suspend | Leading point at line, 2 m/s frozen, G1 last received, blocked signal only. Offer clarification | G2 active, undelivered and unacknowledged. No crossing. G1 retired |
| Review the old readback against G2 | Preserve the original words. Reveal the missed instruction only in review | G2 unchanged. A fresh explicit crossing is needed for continuation |

Contact with the boundary requires review here. It proves neither a clear stop nor a complete crossing. A single 100 ms frame from tick 598 must agree with two 50 ms frames. Moving the amendment to tick 601 cannot change the authority recorded at 600. No controller event physically stops the airplane.

## Retry without replaying commands

Fork **B** from C while A is suspended. Restore the entire checkpoint including modeled due events, tick and variation position. Rebind those events once to B. Never restore held keys, device handles or callbacks. At B/599 the pilot sees G1, the same position and a paused session. G2 is pending internally. A delayed radio reply for A/600 changes **nothing** in B, even after resume. One resumed step with unchanged inputs reproduces row 600 on B, with one G2. A remains at A/600 for comparison.

Bound queued commands, evidence and retries in memory. Refuse overflow explicitly, mark truncated intervals and decline a retry missing required history. Reset starts a fresh run. Exit invalidates pending work and clears private material. Keep the [KSQL timeline](../../../lib/practice/timeline.ts), receiver, storage, URLs and analytics outside this contract.

## Using the clock

[SEC-037](../../../lib/practice/flight/session/index.ts) implements these timing rules. Start with `parkedSession(runId)` or `createSession(runId, model)`. Supply immutable, local scenario data and a pure model transition. Deliver due withdrawals, then other scheduled changes, pilot commands, eligible receptions and one physical step in that order. The model owns validation of specific actions, retirement of stale grants and release of held controls. Invalidate reception on a retune or turn change. A conflict suspends the step for review and retry.

- Take monotonic samples from the same clock for `resume` and `frame`. Discard elapsed time on pause. More than 250 ms since the last committed step suspends the session. Use `step` for one intentional paused step.
- Use the current ticket once with `submit`. Discard a stale result. A pause releases held controls and cancels uncommitted input. Keep drafts separate until a turn commits. Each of the two queues holds 64 items. A full command queue rejects input. An invalid or overflowing model schedule stops the tick without a partial update.
- Keep the latest 1,024 evidence entries and expose the omitted count. `checkpoint` requires complete history, no uncommitted commands and a restorable state. `fork` accepts only a compatible in-memory checkpoint from this run. The host owns the previous attempt and its dismissal. `reset` invalidates old work and `exit` drops the world, queues and history. Stop device callbacks in the host.

[Clock tests](../../../lib/practice/flight/session/index.test.ts) exercise boundary order, a blocked transmission, a late reply, lost focus, a stall, history limits and two independent runs. These tests use a probe controller. The flight's authority and reception rules need their own integration checks.

### Held input

Use [the input binding](../../../lib/practice/flight/input/README.md) with the pilot’s control lifetime. A yoke press can claim pitch and roll together. A second contact can keep the brake down while look returns to center. Apply a whole frame in order or reject it and pause. Keep this lifetime distinct from a draft or single-use command ticket. Release all holds when leaving the seat.

## Follow an instruction through the ledger

[SEC-042](../../../lib/practice/flight/clearances.ts) tracks a small set of controller-authored examples. The model keeps the full ledger and passes only the result of `readClearance` plus the actual heard fragments to the pilot. Keep the transmission and its delivery in the session journal. Only a comparison of a fresh reply with the addressed, delivered instruction may call `acknowledge`. Only verified progress may call `consume`.

| Model event | Record after the event | What the exercise can do |
| --- | --- | --- |
| Issue G1 for N734KT on Alder Bend Ground, 121.700 MHz | G1 active, reception pending, cursor 0 | Wait. A pilot guess cannot deliver a call. |
| Receive it, complete the readback, taxi to the West stop | G1 received, acknowledged, cursor 1 | The next term is one crossing of 18 on Alpha. |
| Cross under G1, in the uninterrupted branch | Cursor 2 | A replay cannot reuse that crossing. Continue on Alpha. Nothing permits entry onto 27. |
| Instead replace G1 at the West stop with G2 and block delivery | G1 retired, G2 active, cursor 1, unacknowledged | Suspend. Ask for a repeat. Do not expose the replacement or its limit. |
| Receive the repeat and repair the readback | G2 acknowledged. The Alpha leg stays complete. | Hold at 18. This stop does not assign 18 for departure. A new explicit crossing and onward route (G3) are required. |
| Instead cancel G1 while still on Alpha | G1 retired, cancellation pending or received | A missed cancellation leaves the pilot uncertain. A received one ends the route. Other restrictions survive. |

A separate restriction at Charlie survives these changes. A conflicting hold at Alpha disputes the old crossing even after the hold is withdrawn. The Tower examples compare line-up, takeoff and landing independently. Joining them to actual movement needs a separate controller and occupancy check.

For a small independent replay, start with an empty ledger. At each state try each script, acknowledgment, action and next delivery (received or blocked, then one clear repeat). Deduplicate on ordered revisions, retirement, delivery, acknowledgment and cursor. This produced 11,247 states including the empty ledger and 23,474 transitions in revision 1. For every action check its addressee, order, current delivery, unresolved restrictions and previous use. Recheck the [instructional limits](evidence.md) before changing this vocabulary.

### Continue after a changed stop

- **Before 18**, G2 retires G1. Reaching the west stop consumes only the traveled part of Alpha. An acknowledged G2 with that completed segment can be replaced by G3. G3 must issue a fresh crossing of 18 at Alpha. Compare the crossing, onward route and separate Bravo hold. Never infer a new departure assignment from the hold.
- **After 18**, the separate `charlieStop` branch requires the consumed crossing on G1 and a physical straight-ahead pose. Check [the trigger and stopping budget](field.md#check-the-stopping-room) before issuing it. At 4 m/s a nose reaching the turn tangent at x = 280 leaves no margin. This branch gives the remaining Alpha segment, the turn at Charlie and the hold there. It cannot restore a crossing or continue to Bravo.

The second change is a replacement route. `holdCharlie` remains a separate restriction. The controller must still check live position on a delayed delivery or repeat. Acknowledging the right words alone cannot establish that the airplane is on the assigned segment.

### What reached the receiver

[Air time](../../../lib/practice/flight/airtime.ts) runs on the 50 ms lesson clock. Each transmission occupies steps from its start through the step before its end. A new call at that end is clear. Overlap on the same channel removes every word touched, including a clipped callsign or runway number. Keep the original transmission in the controller. Use only the caption and interruption notice in the seat. A repeat request is a fresh pilot turn. Reading an old caption has no effect on the controller.

The [clock and receiver tests](../../../lib/practice/flight/airtime.test.ts) use deliberately short transmissions to expose the order of events. These are three separate exercises.

| Exercise | Simulated time | Observation |
| --- | --- | --- |
| Withdrawal before a line | 29.95 s | The nose is 10 cm short. G1 has one unused crossing. |
| | 30.00 s | First retire G1, then resolve the collision. Only “Transmission blocked” arrives. Suspend at the line. The same result holds for a cancellation. |
| | 30.05 and 30.10 s | With motion stopped in a separate radio check, request a repeat and hear transmission 2. It still needs a readback. |
| Typing pause | 0.05 s | Pause and abort the fake player. After a minute of wall time the lesson is still at 0.05 s. Ignore late completion. |
| | 0.15 s | After resume, play the new caption once. Exit leaves zero requests. |
| Two receivers | 0.05 s | Retune away from 121.700. Cancel only that path. Keep 124.600. |
| | 0.10 s | After tuning back, a late failure for the old request cannot end its replacement. |

Use one fake player per running interval. Abort on pause, branch or exit. At most two requests can be active. The last 64 captions remain readable even if the player fails. The exercise has no microphone, speech synthesis or live feed.

### A change before the crossing

This [Ground exercise](../../../lib/practice/flight/ground.test.ts) uses fictional weather and a narrow set of typed reports. The examples below use the receiver clock above, with a deliberately blocked first amendment. Times mark the pilot’s send or the end of reception. Position changes are separate model inputs, with no simulated taxi duration.

| Time | Pilot or receiver | What remains true |
| --- | --- | --- |
| 9.20 s | “Alder Bend information Alfa. 1800Z. Wind calm. Altimeter 29.92. Runway 27 in use. Bird activity near the river.” | Pilot saves A, 1800, calm, **2991**, 27, birds near river. Keep the mistake. |
| 60.05 s | “Alder Bend Ground, Skyhawk 734KT, West ramp, request taxi with Alpha.” | The report has changed. |
| 68.05 s | “Skyhawk 734KT, verify current airport information.” | No taxi instruction yet. |
| 79.25 s | After the new broadcast, “N734KT, information Bravo.” | The bird notice now concerns the departure end of 27. The older notes are still the pilot’s. |
| 90.05 s | “Skyhawk 734KT, Runway 27, taxi via Alpha, Bravo. Cross Runway 18 at Alpha. Hold short of Runway 27.” | After a complete readback the first step is Alpha. The crossing is later. |
| 103.65 s | “Transmission blocked” | G1 is retired. The pilot cannot infer the change. |
| 112.05 s | After “Ground, N734KT, say again.” the reply is “Skyhawk 734KT, amended taxi instructions, taxi via Alpha, hold short of Runway 18.” | A readback of the original crossing prompts “Skyhawk 734KT, verify revised hold short instruction.” |
| 126.25 s | Ground has received “Alpha, hold short of 18, N734KT.” | Stay short of 18. Only G3 and a new readback can restore a crossing. |

In a different run the crossing was already complete. The amended call was “Skyhawk 734KT, amended taxi instructions, taxi via Alpha, Charlie. Hold short of Runway 27 at Charlie.” A progressive request claiming West ramp triggered a position check. “N734KT, clear of 18 on Alpha” got only the next segment of Alpha. At the verified turn, “Ground, N734KT, Alpha at Charlie, request progressive taxi” got “Skyhawk 734KT, turn left on Charlie.” Neither call granted runway entry.

On the 96th record, stop the attempt and discard outstanding transmissions. The ledger retires the route with a distinct end marker, keeping the last readback and any independent hold for review. A later callback cannot reopen the crossing. The moving exercise must still check live position, stopping room and occupancy.

## Departure on Tower

Use the [timed exchange](../../../lib/practice/flight/departureRadio.test.ts) at fictional Alder Bend. In both runs, N734KT transmits “Alder Bend Tower, Skyhawk 734KT, holding short of Runway 27 at Bravo, ready for departure, request west departure.” The call reaches Tower at 8.20 s. The two replies reflect different traffic. This exercise requires an exact addressed action and runway in the readback. Its wording and timings await instructor review.

| Time | Clear runway | Occupying traffic |
| --- | --- | --- |
| 12.00 s | “Skyhawk 734KT, Runway 27, cleared for takeoff.” | “Skyhawk 734KT, hold short of Runway 27.” |
| 15.40 s | “Runway 27, cleared for takeoff, N734KT.” Entry available. | “Hold short of Runway 27, N734KT.” Remain short. |
| 19.20 s | | N743KT receives its own clearance. N734KT still holds. |
| 30.00–38.00 s | | Traffic clears. “Skyhawk 734KT, Runway 27, line up and wait.” The addressed readback permits entry only. |
| 45.00–46.00 s | Alignment verified. Starting the roll spends the clearance. | |
| 68.00 s | | Alignment uses the lineup instruction. No takeoff yet. |
| 71.80–75.20 s | | Separate takeoff clearance and readback. The roll becomes available. |

**Cancellation before rolling.** At 76.00 s Tower cancels the second departure. Withdraw permission immediately. The radio shows only “Transmission blocked” at 80.15 s. “Tower, N734KT, say again” brings a fresh transmission at 86.55 s. “Skyhawk 734KT, cancel takeoff clearance. Say intentions when able.” Stay aligned. An earlier grant, late receipt or duplicate readback cannot revive it.

**Pilot rejection.** In the clear-runway case, the pilot rejects at 56 s, stops at 80 s and reports at 100 s. No radio reply is needed to slow or stop. At 105.15 s Tower asks for intentions. These are supplied observations for a radio test. No braking or performance inference follows.

A movement host must verify the actual hold at handoff, preserve any independent restrictions, then apply withdrawals and traffic before testing `departureAuthority` at the instant of entry or roll. The [Tower model](../../../lib/practice/flight/departureRadio.ts) does not move the airplane. Use `observeDeparture` and received captions at the seat. Keep the controller journal for review. Bind each pending radio slot to its transmission by identity across retries.

## Arrival on Tower

The [arrival controller](../../../lib/practice/flight/arrivalRadio.ts) takes named position observations and traffic from the host. A spoken position cannot move the airplane. The [two traces](../../../lib/practice/flight/arrivalRadio.test.ts) below share an opening at fictional Alder Bend. Times mark the end of reception. COM 2 carries Tower on 119.850 MHz. The dialogue and the exercise’s readback requirements await instructor review.

| Seconds | Received from | Original words |
| ---: | --- | --- |
| 5.80 | Pilot | Alder Bend Tower, Skyhawk 734KT, over the quarry, inbound for a full stop. |
| 10.40 | Tower | Skyhawk 734KT, enter left downwind Runway 27, report midfield. |
| 14.20 | Pilot | Left downwind Runway 27, report midfield, N734KT. |
| 189.55 | Pilot | Midfield left downwind Runway 27, request full stop, N734KT. |
| 195.35 | Tower | Skyhawk 734KT, number two, follow the Skyhawk on final. Report traffic in sight. |
| 199.15 | Pilot | Traffic in sight, number two, will follow, N734KT. |
| 200.95 | Tower | Skyhawk 734KT, continue. |

At 185 s the airplane reaches midfield. The assignment identifies N743KT. A claim of visual contact and a continuous observation of the assigned target are separate evidence. Supply a sighting sample before each 50 ms step’s input and delivery. A gap or loss during the call withholds support. Preserve what the pilot said. A fresh report or an explicit release from following traffic can resolve the sequence. This model cannot assess a real sighting or separation.

### Full stop and handoff

The airplane reaches final and preceding traffic clears at 315 s. The student still needs a landing instruction. The exercise also requires a complete readback.

| Seconds | Received from | Original words |
| ---: | --- | --- |
| 318.75 | Tower | Skyhawk 734KT, Runway 27, cleared to land. |
| 322.15 | Pilot | Runway 27, cleared to land, N734KT. |
| 488.75 | Pilot | Clear of Runway 27 at Delta, N734KT. |
| 492.55 | Tower | Skyhawk 734KT, contact Ground 121.700. |
| 494.75 | Pilot | Over to Ground, N734KT. |
| 502.15 | Pilot | Alder Bend Ground, Skyhawk 734KT, clear of Runway 27 at Delta, request taxi to West ramp. |

Touchdown at 410 s spends the clearance once. At 485 s the trainer stops with the entire footprint clear at Delta. Use committed `surfaceAt` samples during rollout and after stopping. Renewed movement invalidates the handoff. The pilot changes to COM 1 manually. The Ground request ends this exchange. A return route still needs an instruction.

### Go around and rejoin

After the same “continue” the runway remains occupied. The pilot begins a climb at 342.50 s and reports later, when workload permits.

| Seconds | Received from | Original words |
| ---: | --- | --- |
| 375.85 | Pilot | Tower, N734KT, going around Runway 27. |
| 380.85 | Tower | Skyhawk 734KT, make left traffic Runway 27, report midfield downwind. |
| 385.05 | Pilot | Left traffic Runway 27, report midfield downwind, N734KT. |
| 529.55 | Pilot | Midfield left downwind Runway 27, request full stop, N734KT. |
| 531.35 | Tower | Skyhawk 734KT, continue. |
| 658.75 | Tower | Skyhawk 734KT, Runway 27, cleared to land. |
| 662.15 | Pilot | Runway 27, cleared to land, N734KT. |

The new circuit has its own reporting point and clearance. Touchdown is at 750 s. In a separate test a blocked Tower go-around retires even an acknowledged landing clearance immediately. A repeat cannot revive an earlier grant. Always process withdrawals before reception and touchdown. Keep pending transmissions and controller records private. Pair `observeArrival` with the original audible captions. Only the disconnected review may inspect the full journal.

### Where the reported aircraft is now

The [arrival neighbors](../../../lib/practice/flight/neighbors.ts) share the quarry contact clock. N347KT crosses on Bravo, clear of the 27 protected area at 30.00 s. N743KT is the aircraft ahead on the approach. Both use Tower 119.850 before switching separately to Ground 121.700. A report records the audible words and time. A sighting, a clearance and runway occupancy each require separate evidence.

| Arrival seconds | N743KT east, north, height in m | Last complete report from N743KT on Tower |
| ---: | --- | --- |
| 123.35 | 4100.00, −1170.18, 251.70 | Left base Runway 27 |
| 155.50, pause | 3952.49, −89.76, 187.40 | Left base Runway 27 |
| 155.50, 100 wall seconds later | 3952.49, −89.76, 187.40 | Left base Runway 27 |
| 158.35 | 3868.11, −37.04, 181.70 | Turning final Runway 27 |
| 169.95 | 3467.50, 0.00, 158.50 | Turning final Runway 27 |
| 172.95 | 3362.50, 0.00, 152.50 | Final Runway 27 |

The [replay](../../../lib/practice/flight/neighbors.test.ts) uses 50 ms samples. N743KT touches down at 250.45 s, overlaps the protected area of 18 at 271.70 s and first clears it at 278.85 s. The tail still occupies 27 at 314.95 s. Taking Delta clears it at 315.00 s. Continuing to Echo keeps it occupied through 342.50 s until 402.50 s. The earlier downwind report cannot substitute for a fresh observation.

The West ramp and outbound Tower drills have their own starting positions and supplied traffic. Keep those clocks separate. In particular, the departure dialogue's 10.80 s gap between a neighbor's takeoff clearance and a clear traffic sample is too short for the modeled calm roll alone.
