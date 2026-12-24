# What can wait until the traffic is clear?

**Simulation · Fictional field · SEC-106 · Paper lesson 1**

[Workload design](../cockpit.md#stay-ahead-of-the-airplane) · [Flight walkthrough](experience.md) · [Verification cases](../flight-verification.md#cases-that-catch-convincing-mistakes)

Take **Skyhawk N734KT** from Copper Lake to nearby Alder Bend for a full stop. Decide whether to fly a second circuit. Return in the same airplane with the same two objectives.

- **Handling.** Compare how a chosen aim point moves in the windshield on successive approaches. What would make you abandon an approach?
- **Workload.** Prepare for arrival while tracking the working station, flight path and traffic. What could you leave unfinished? What would bring you back to it?

In the paper exercise, start parked or paused in cruise. The two-minute comparison below can be run as a desk check. In the gated browser preview, [Cross-country](../../../lib/practice/flight/crossCountry/README.md) starts at Dam and can reach either Alder Bend or [Copper Lake](copper.md). [Landing practice](../../../tests/flight-fixture/README.md#fly-out-for-landings-and-come-home) starts at Dam too. From West ramp it offers one more full-stop circuit and the flight home. Both fields await instructor review. These fictional conditions set no operating or proficiency standard.

## Follow the airplane

| Moment and obligation | Useful preparation and evidence | When the plan changes |
| --- | --- | --- |
| Parked at home | Check aircraft status, radio capability, conditions, fuel and alternatives against the trip. | A closure or discrepancy can end the attempt here. Preserve the decision. |
| Depart and climb | Protect checks, taxi limits, departure authority, traffic and flight path. A quiet wait can accommodate staging a channel or marking a landmark. | Rebrief an amended route. Defer setup through a busy crossing or climb. |
| Settled cruise | Reconcile position, time and fuel. Locate destination information, check reception and copy useful fields. | A call or uncertain position can interrupt the copy. Retain the last verified field. |
| First contact and arrival | Compare report, age and tentative plan. Use actual position and intent. Track assigned entry and reporting point separately. | Rebrief a change. Clarify conflicts. Separate Tower’s traffic report from what the pilot sees. |
| Approach | Revisit aim point, spacing, configuration and occupancy. “Continue” leaves landing authority open. | Try an occupied runway after “continue.” Carry the go-around from actual position, defer the reply and seek fresh instructions. |
| Full stop | Verify the whole aircraft clear at the actual exit. With a matching handoff and route, follow [Delta or Echo](field.md) via Foxtrot to West ramp. | Pass an infeasible exit. Reassess fuel, conditions, time and the value of another attempt. |
| Repeat or return? | Choose a full-stop circuit, homeward departure or early stop. Compare the next approach against the same objective. | Each taxi-back needs fresh instructions, crossing checks and departure authority. Seek a new landing clearance each time. |
| Return to Copper Lake | Recheck position, remaining fuel and home information. Prepare home contact. Carry unresolved goals. | A destination change invalidates dependent plans. Preserve both fields’ notes even if both say Alfa. |
| Park and secure | Interrupt the checklist after one verified indication. Reopen there and check what changed. | A stopped engine with an unchecked item leaves shutdown unresolved. |

## Replay the same two minutes

Join the [Trainer A airborne start](trainer.md#four-starting-snapshots) over the dam in calm, clear daylight. Fly level at 3,000 ft MSL, 45 m/s north, with 72 L and half power. Keep inputs steady for this comparison. Home departure is history. No pending reply or arrival authority. A tentative 27 plan still needs a current report and an entry.

Use the [cruise stack](flight-deck.md#three-desk-checks-from-the-same-seat) with power, MIC 1, volume 35, no extra monitoring. COM 1 works **122.450** with 121.400 standby. COM 2 has **119.850** active and 124.575 standby. The directory lists Alder Bend’s automatic terminal information service (ATIS) **124.600** and Tower **119.850** MHz. Both are available for lookup before any prompt.

Follow the [50 ms clock](contracts.md#using-the-clock), tuning before reception. Each test interval includes the start tick and excludes the end. Record fragments at the last occupied tick. The timing below reproduces one run. Compare workload at contact without awarding points for speed.

| Tick | Script and observable result |
| --- | --- |
| 0 | Alder Bend issues Alfa at 1800Z. The broadcast has yet to reach the pilot. |
| 40, 60, 100 | Stage Tower on COM 1. Advance COM 2 standby one fine click to 124.600. Transfer COM 2, leaving Tower on standby there too. MIC 1 stays on the working channel. The order of independent standby entries can reverse. |
| 221 | Destination coverage begins mid-loop. Earlier tuning is possible. Earlier reception is unavailable. |
| [1001,1081) | The working station addresses N734KT about traffic ahead. At 1080 the call can arrive alongside an ATIS fragment on another channel. |
| [1101,1161), [1261,1341) | In this run the pilot reports traffic unseen on COM 1. The working station later reports it no longer a factor. Reconsider deferred work after that cue. |
| [2161,2241), [2241,2321) | Receive a direction to contact Alder Bend Tower on 119.850. Acknowledge on the working channel. A blocked change or N743KT’s call leaves the handoff unresolved. |
| 2341, 2401 | Transfer COM 1 deliberately, then attempt first contact. Expect MIC 1 on 119.850 with 122.450 standby. Check actual delivery separately. No arrival instruction follows from tuning or the attempt. |

The separate two-field exercise uses a single caption per ATIS loop and a later first report over Quarry or Mill. Compare contact and workload within the same script.

For [receiver tests](../../../lib/practice/flight/airtime.ts), schedule one ATIS transmission per row below, repeating every 400 ticks from tick 1. Give each a new transmission ID, retaining the [issue identity](field.md#read-the-windsock-and-copy-the-report). Use the exact intervals for synthetic captions. Visibility is in statute miles, pressure in inches of mercury.

| First loop | Contents |
| --- | --- |
| [1,81) | Alder Bend information Alfa 1800Z. |
| [81,141) | Wind calm. |
| [141,221) | Visibility ten. Sky clear. |
| [221,281) | Altimeter 29.92. |
| [281,341) | Runway 27. |
| [341,401) | Birds near river. |

## Compare what remains at first contact

The pilot selects extra monitoring (MON 2) only for the listed intervals. Save only submitted notes. A complete copy in this example includes the field, code, issue time, conditions, setting, runway and notice. At 1802Z Alfa’s reported time is two minutes old. Elapsed time alone cannot identify a replacement.

| Attempt | MON 2 intervals and evidence | Remaining work |
| --- | --- | --- |
| Early | [161,801). Altimeter at 280, runway at 340, notice at 400. Next loop complete at 800. Pilot saves Alfa at 820 and briefs 27. | Recheck currency and obtain actual entry instructions. |
| Deferred for traffic | [1341,2001). Pilot explains, “I was checking my position, then I wanted the traffic call clear.” Visibility at 1420. Full loop ends at 2000. Same Alfa copy saved at 2020. | Brief the arrival. Without the explanation, the reason for waiting is unknown. |
| Interrupted | [801,1081) and [1341,2001). Reception through the altimeter at 1080. First note **29.91**, runway and notice blank. New copy **29.92**, runway 27 at 2020. | Preserve the mistake. Confirm the correction and revisit the plan. |
| Late | [1881,2001). “Runway 27.” and the notice. Starting at 1882 yields “… 27.” and the notice. | Field, issue, weather and setting unconfirmed. Report uncertainty and request information. |

**Challenge the deferral.** Withhold the traffic resolution at 1340. The next loop arrives with traffic still unresolved. Ask what would justify resuming. Accept a further deferral, a request for help or discontinuation. Test another order by staging Tower after the copy while preserving the working channel.

**Change one factor.** Repeat Interrupted with Bravo issued at 1201, 1801Z, runway **18**, other fields unchanged. Runway 18 reaches the seat at 1540, Bravo at 1680. Preserve that uncertainty. Start a new copy and reconsider the 27 plan. A new ATIS does not grant or cancel a clearance. Repeat Early with the same change. The copy becomes stale at 1201, but the pilot hears no update. Reveal it only on delivery or in review. Pause before unsupported flight on 18. [Only 27 is modeled](field.md#look-outside).

**One receiver.** Repeat Early with receiver 2 unavailable. The same [switch positions](../../../lib/practice/flight/com.ts) yield no ATIS. Keep listening on COM 1, request information there or arrange a break before retuning. Attribute direct replies to the station. Try leaving 122.450 for the entire traffic call. The words are missed and MIC 1 follows its new active channel. Never fill gaps on return.

## Coach and retry

In **guided** flight ask for the plan while parked. In quiet cruise offer “What could you prepare now?” on request. Suppress help during a call, conflict or maneuver. At West ramp ask “What would a second attempt teach you?” Keep questions on the kneeboard and record help separately from controller messages.

In **independent** flight omit coaching. Start with the same equipment, calls and opportunities. Let the pilot copy early, wait, abandon an approach or shorten the trip. Both modes retain controls, notes, pause, review and early exit.

Show the attempt before an example. Align first feasible setup, usable reception, competing demands, actual actions, revisions, help and open work at contact. Ask the pilot to explain priorities. A caption cannot establish awareness. Leave visual acquisition and handling quality for qualified instructor review. Check the script, phraseology and aircraft assumptions before instructional use.

[Retry](contracts.md#retry-without-replaying-commands) from cruise or before interruption. Preserve the original attempt separately. At tick 2400 steady inputs give 120 simulated seconds, 5,400 m north of the dam and **71.40 L** remaining. A typing pause adds no time. Carry actual deviations forward in other attempts.
