# Rehearse the next lesson from the left seat

[Flight plan](chair-flight.md) · [Milestones and issues](flight-queue.md) · [Review cases](flight-verification.md)

**Proposed experience.** The learner should recognize the airplane from the pilot’s seat, reach for the right control without a hint and see how the airplane responds. They should be able to practice the same sequence several times, then manage a small surprise without losing their place. The design priority is the cockpit, followed by the exterior cues needed to fly the exercise. Rich landscape detail can wait.

## One place to look and reach

Use [Sector Trainer A](flight/trainer.md#build-outward-from-the-seat) and the [left-seat specification](flight/flight-deck.md) for the geometry, controls and synthetic indications. The default continuous flight takes place **inside an original, dimensioned 3D cockpit**. The forward view includes the structure around the windshield, the top of the panel, instruments, controls and a sight line over the nose. A glance down reveals the lower controls in the same space. Looking sideways reveals the window frame and changes which traffic can be seen. The panel stays attached to the airframe while the horizon moves relative to it.

- **Recognize.** Establish the seated eye point, panel rake, reach, spacing, readable markings, instrument depth, glare shield, yoke, pedals, trim, engine controls and center stack. Use restrained lighting, wear, shadows and reflections where they help identify shapes or depth. The yoke can obscure a label. Moving the eye should reveal it naturally.
- **Reach.** Operate controls on their visible geometry. Distinguish turning an inner or outer knob, pressing, pulling, lifting a guard, holding a spring-loaded switch and moving a lever through detents where the selected equipment supports those actions. Show mechanical travel, resistance cues, focus and release. A click on adjacent trim must not move a switch.
- **Verify.** A physical setting, electrical power and an indicated result can differ. A dark display can still have a switch set. A tuned standby channel is different from an active channel. Let the learner cross-check the result on the airplane.
- **Return to the scan.** Offer a steady closer look at a control and a reliable return to the previous view. Preserve radio state, unfinished entries and flight control ownership. Keep the kneeboard available without covering a needed sight line. Avoid forced camera moves during calls and corrections.

The primary experience cannot be satisfied by a dashboard of buttons, a flat panel photograph with hotspots or a static background beneath floating instruments. Keyboard commands, touch targets, enlarged instruments, physical controls and a stepped nonvisual alternative should drive the same modeled actions. Keep the accessible alternative available by choice. A fallback must identify which visual or handling objectives remain untested. A mouse rehearsal can help practice location, order and attention. It cannot reproduce actual control forces.

**Minimum outside world.** Keep horizon, runway perspective, traffic, signs, terrain references, wind cues and essential landmarks consistent with the pilot eye point and aircraft motion. Simplify scenery first on modest hardware. If a necessary cue is unavailable, pause the affected exercise.

## Optional headsets

**Backlog only · [SEC-111](../agents/queue.md#sec-111-explore-optional-vr-for-chair-flying-across-headsets).** The entire lesson must stand on its own in a desktop or phone browser. Keep the seated cockpit, outside cues, avionics, two-way radio, rehearsal, retry and debrief available without a headset. Preserve keyboard and touch operation, captions, enlarged instruments and Text steps. No headset prompt, extra download or headset-only objective on the ordinary path.

Consider the Meta Quest 3S first. A pilot at West ramp should be able to lean around the yoke, see the pavement shift against the window frame and use a handheld controller to turn the inner COM 2 knob, transfer the frequency and check the active display. Turning to look outside changes the view only. A glance never moves the airplane, changes the radio or proves the pilot spotted traffic.

Investigate standards such as WebXR and capability-based input bindings. Compare an older headset with limited tracking, a different vendor’s controllers and an unknown future device. Record what each can display and operate safely. A device with rotation only cannot demonstrate the view gained by leaning. Keep hand tracking optional. Avoid assuming that a vendor name, a newer model or stereo output implies readable gauges, safe reach or adequate frame timing.

Plan for seated recentering and a quick exit. With lost tracking or input, stop time, release held controls and keep latched settings and the current attempt. Restore the same flight paused in the browser and require a fresh action to continue. Keep head and controller motion local and transient. Assess visual comfort, motion latency, scale and readability on actual hardware before making compatibility claims.

## Aircraft reference and limits

Use the San Carlos Flight Center **N458SP Cessna 172S** as the first candidate for aircraft-specific visual and procedural research. Keep the generic trainer available independently.

| Candidate source | What to establish before relying on it |
| --- | --- |
| [Fleet summary and cockpit view](https://sancarlosflight.com/fleet/n458sp) | Identity, configuration date, visible controls, relative placement and uncertainties introduced by camera position or occlusion |
| Authorized aircraft documents and panel reference | Applicable pilot’s operating handbook (POH), supplements, equipment changes, avionics guides and current checklist revisions, subject to access and rights |

**Configuration review open.** The [dated evidence report](flight/n458sp-sources.md) reconciles the public panel view and 27 linked PDFs, including one duplicate guide. The KMA 26 faceplate, historical single-axis KAP 140 supplement and later Lynx transponder evidence limit which controls could plausibly apply. The second radio label is obscured and one record flags the ADF inoperative.

Before closing [SEC-101](https://github.com/shashjar/sector/issues/104), check current installation and serviceability, bulletin status, approved supplements and checklist revisions against controlled records with a qualified reviewer. Keep operations specific to that installation unavailable.

For each feature, identify whether the photograph establishes appearance, a manual establishes behavior, a supplement establishes applicability or a school checklist establishes a training flow. Reconcile differing dates and configurations. Track confidence and open questions by control. A single photograph does not establish dimensions or hidden equipment. Preserve access restrictions. Use original assets and permitted facts. Keep member material, photographs, private notes and account information out of the public repo and issues. Do not claim a tail-specific match until the configuration, rights and expert review support it.

## Stay ahead of the airplane

**Example lesson.** Depart a fictional home field, fly to a second towered field for landing practice and return. Choose one handling objective and one workload objective. The learner wants to be ready for arrival while still navigating, flying and listening. Rehearse the full flight or jump into a briefed cruise snapshot with the current station, aircraft state and open tasks intact. [Compare four attempts](flight/anticipation.md) over the same two minutes of cruise, including a pilot who defers copying weather to listen for traffic.

| Moment | Opportunity to practice | Variation |
| --- | --- | --- |
| Before departure | Brief the objective, expected transitions, equipment setup, likely information needs and reasons to change the plan. | A changed notice makes the planned exercise unsuitable. |
| Settled cruise | Decide when workload permits obtaining destination ATIS. Locate the simulated source, set up reception, protect the intended transmit selection, listen and copy useful information. | Join partway through a loop, receive a call during the broadcast or discover that the selected installation cannot monitor both sources. |
| Before arrival | Check the copy, notice its age, anticipate the next call, prepare the likely arrival and identify what is still unknown. | A new broadcast changes the runway or wind. Keep the earlier notes and let the learner revise the brief. |
| Pattern work | Coordinate entries, spacing, configuration, calls and the landing decision. Reassess between circuits. | Extend a leg, go around, stop after one landing or request another circuit. Never carry an old clearance into a new circuit. |
| Return and secure | Reorient toward home, revisit fuel and weather, plan the next transition, park and debrief. | A distraction interrupts a checklist. Recover from the last verified condition. |

Make preparation possible **before** a scripted prompt. Use circumstances such as available attention, reception, proximity and upcoming events to identify opportunities. Avoid a universal countdown, mandatory radio arrangement or penalty for deferring a task to fly the airplane. Distinguish what could be prepared, what was done, what became stale and what had to be revisited. Preserve any legitimate order that fits the modeled circumstances.

In guided mode, an optional “What could you prepare now?” can encourage anticipation. In independent mode, let demands accumulate naturally. During review, show the first practical opportunity alongside the actual action, interruption, consequence and any help received. Ask what the pilot would move earlier or defer next time. Retry the same situation, then change just one factor. A pilot who safely defers a task should be able to explain that choice.

The gated [Arrival prep exercise](../../tests/flight-fixture/README.md#prepare-the-arrival-in-cruise) isolates these choices in a short cruise segment. Compare an early copy, a deliberate pause for traffic and a late listen during a runway change. The record separates the information delivered, the pilot’s written copy and the field report at the first Tower call. In [Landing practice](../../tests/flight-fixture/README.md#fly-out-for-landings-and-come-home), decide at West whether to request another circuit, return to Copper Lake or secure the airplane. Compare what changed on final and what remained to do after the radio handoff.

## Review before calling the experience immersive

1. Inspect the normal seated view, downward glance and side view with the coaching overlay hidden. Check proportions, legibility, occlusion, near-object parallax during head movement and stable return to the forward sight line.
2. From cruise, tune, listen, copy, change a setting and resume the outside scan without opening a separate exercise. Verify the physical control position, indication, radio routing and debrief agree.
3. Fly the same approach after early preparation, justified deferral and an interrupted copy. Compare what remained to do at the busy point. Keep observations, interpretations and coaching distinct.
4. Test the same actions with keyboard, touch, accessible alternatives and reduced detail. Record any missing cues, unsupported controls and equipment disagreements. Require qualified review of the specific version before public exposure.
