# What would make a chair flight trustworthy?

[Proposed experience](chair-flight.md) · [Work by milestone](flight-queue.md) · [Existing checks](../testing.md)

**Evidence so far.** Review [the student walkthrough and unsigned instructor packet](flight/instructor-review.md), [independent flight checks](../experiments/flight-safety.md), [input and access checks](../experiments/flight-access.md) and [rendering measurements](../experiments/flight-performance.md).

These are product acceptance questions for SEC-031–110. They do not establish flight procedures, aircraft tolerances, a safety assessment or instructor approval. Use fictional cases with known outcomes. Keep the actual review record separate and versioned.

## Can two teams work on different halves?

Agree the minimum exchanged facts in SEC-033. Give each team a small, independently checked example of its input and expected output. Include units, reference frames, uncertainty, version and time. A consumer must work against its example before integration. If an author cannot supply a plausible starting state, leave that entry unavailable.

| Boundary | Producer hands over | Independent check |
| --- | --- | --- |
| Field to view, chart and motion | Metric locations, headings, elevations, protected surfaces, exits, eye point and visible landmarks | A diagram turn, cockpit sign and footprint meet at the same place. A line on an SVG never sets a physical distance. |
| Weather to aircraft, view and broadcast | Wind direction convention, speed, variability, pressure reference, visibility and effective revision | Hand-check drift and ground track on reciprocal legs. A copied older ATIS remains visible after a change. |
| Aircraft to panel | Actual state, power dependencies, indication lag, failed or unavailable values | Remove power to one bus. Observe surviving equipment separately. A frozen reading can disagree with the world. |
| Controls to motion | Pilot or assist ownership, change, held duration, release and order | Start typing mid-taxi. Check that airtime, open turns and ground motion freeze together until deliberate resume. Lose focus at full input. Restore neutral held controls without silently changing latched switches. The airplane cannot move during a pause. |
| Controller to radio | Address, station, action, restrictions, issue and supersession times | Change receivers between request and reply. A queued caption on a former channel cannot complete the new exchange. |
| Radio to pilot and review | What aired, what reached this seat, original response, field evidence, ambiguity and repair | Test an equivalent reply, an uncertain number, a conflicting side and an omitted hold separately. No guessed words or implied understanding. |
| Surface to flight and back | Time, position, attitude, air-relative and ground velocity, fuel, configuration and control ownership | At liftoff and contact, account for wind once and advance one tick once. Inspect unsupported contact, bounce or departure from the modeled range before continuing. |
| Traffic to scene | Dated reports, actual motion, line of sight and runway occupancy | A radio report cannot make an occluded aircraft visible. A pilot report of runway vacation cannot clear an occupied surface. |
| Session to review | Content revision, ordered events, assistance, checkpoints and branch identity | Replay cannot mutate a live attempt. Restore every dependent subsystem together. Decline a partial or incompatible restore. |

## Cases that catch convincing mistakes

For each case, write the expected state independently before running it. Keep a short before-and-after trace, what a person could see or hear, the action available to recover and any unanswered instructor question. Repeat at different frame rates and with audio off. Public evidence uses synthetic content only.

| Case | Disturbance | Required observation |
| --- | --- | --- |
| Quiet ramp | Call from the wrong ramp or with an ambiguous identifier. Ask to repeat. | The controller can request clarification. No route silently fills in. Review preserves both turns. |
| Busy Ground | A similar callsign overlaps the trainee, the standby channel looks correct, or the pilot is transmitting on the other radio. | No reply attributed to the wrong airplane. Preserve the active selection. Expose a way to listen, retune or retry. |
| Late revision | Issue, block, cancel and replay an instruction just before, at and just after a crossing boundary. | Compare authority, reception, readback and footprint independently. A conflict at the same tick cannot silently pass. A later change never rewrites earlier movement. |
| Wrong route | Read back correctly and turn incorrectly, then perform the converse. Test stopped before 18, partly across it and entirely clear. | Distinguish communication, planning, navigation and incursion evidence. Check for enough distance to clear 18, receive the amendment and stop before the fork. No single “correct” result hides a discrepancy. |
| Interrupted run-up | Change a setting after its check, lose focus and resume with a pending call. | Recheck the affected condition. Preserve other work. Do not certify an observation the pilot never made. |
| Departure | Receive another aircraft’s clearance, a line-up instruction or a cancellation. Try an early reject. | No implied takeoff permission. Stopping remains possible during a radio turn. Motion and communication leave separate evidence. |
| Away from the field | Fly the same indicated heading in two winds. Miss the landmark or approach a shelf from above, below and alongside. | Estimate position before comparison. Preserve units, reference, uncertainty and the choice to abandon the objective. |
| Return | Change the pattern entry, obscure traffic or occupy the runway after “continue.” Initiate a go-around before replying. | Preserve flight controls. No implied visual contact or landing clearance. Rejoin from actual position. A previous landing instruction cannot be reused. |
| Touchdown | Touch down outside modeled limits or miss an exit. Try to claim clear while the tail is over the boundary. | Suspend unsupported motion explicitly. For supported motion, preserve momentum and occupancy until clear. Require a separate inbound route. |
| Seated flight deck | [Operate the stack](cockpit.md#review-before-calling-the-experience-immersive) with hints off, move the eye, then return to the forward view. | Check depth, scale, sight lines, control travel, actual channel routing and input focus. A working flat drill cannot establish cockpit fidelity. |
| Preparation | Interrupt destination ATIS during cruise, then change the active runway. Repeat with a justified deferral. | Keep the original copy and the later report distinct. Review what was knowable, the competing obligation and work remaining before arrival. |
| Interrupted device | Deny permissions, hold transmit while rotating the phone, unplug a device, suspend the tab, lose graphics context or press Back. | Cancel held inputs and late work. Never run a catch-up flight. Resume only after showing orientation and control ownership. |
| Retry and exit | Fork at the hold with an outstanding turn. Deliver an old recognition result, expire history, then restart or exit. | No old reply, assist, device handle or coaching hint crosses attempts. Label incomplete evidence. No live receiver starts automatically. |

## What to measure

These are proposed review targets. Confirm them on named reference devices before treating them as budgets. They have no bearing on a pilot’s performance.

- **Usefulness.** In a future authorized walkthrough, can a first-time user finish the parked exchange and find the missed detail within five minutes? Can they point to the stop, explain why it changed and retry without replaying startup? Record hesitations, hints and false inferences. Ask a returning pilot to find a changed condition and an observer to identify who a call addressed. Avoid collecting personal flight information.
- **Access.** At 320 CSS px, with 200% text and with the keyboard open, keep pause, current transmitter and a way back reachable. Aim for 44 CSS px touch targets. Check focus order, repeated announcements, motion sensitivity, captions, accidental commands while typing, contrast and nonvisual navigation. Use physical devices for touch, audio routing and screen-reader claims.
- **Continuity.** Compare an uninterrupted run, a deliberately paused run and a checkpoint restart with identical simulated inputs. Require matching event order, decisions and end states within predeclared numeric tolerances. Include at least one complete amended flight with a go-around. Check the short drill against the same moment in the whole flight.
- **Responsiveness.** Start with a 30-minute run and ten retries on a modest phone and a laptop. Investigate a 95th-percentile control-to-display delay above 100 ms or frame interval above 34 ms in continuous mode. Track memory, load size, time drift and outstanding work. Preserve decisive cues or pause and offer stepped mode. Require zero active lesson clocks, microphone tracks and playback jobs after exit.
- **Trust.** Treat any invented permission, wrong-aircraft acknowledgment, leaked answer, concealed uncertainty, false completion, uncommanded takeover or private data egress as blocking. Count abstentions, incorrect rejections and critical false acceptances separately. Do not average away a dangerous example.
- **Isolation.** Deny external access and storage. Inspect requests, URL history, logs and analytics, including failed and abandoned attempts. A typed flight must still be possible. A browser speech capability alone does not establish local operation. Keep optional features unavailable when their guarantees cannot be verified.

## Before expanding access

1. **Review the lesson as content.** For each claim distinguish invented facts, modeled approximations, actual US references and aircraft-dependent guidance. Capture title, edition, section, currency, applicability, rights and reviewer. Resolve conflicting sources or withhold that branch. Check the learner’s view, captions, chart, sign geometry and debrief together.
2. **Require independent evidence.** SEC-083–086 cover adversarial cases, instructor materials, access and performance. Record build and scenario revisions, seeds, devices, reproduction steps, observed limits and retests. Repeat affected audits against the final rendering changes in SEC-086. An agent walkthrough and an unsigned instructor packet leave qualified review outstanding.
3. **Name the approved scope.** Require qualified instructor review for the exact lesson and separate owner release approval. Resolve blocking findings first. Keep a route-level gate as well as a navigation gate. A signed day flight cannot enable night, voice recognition, storage, variants or the existing taxi preview.
4. **Rehearse withdrawal.** Demonstrate disabled, explicitly enabled test configuration and rollback. Recheck standalone Practice, KSQL history, receiver isolation and the current taxi gate. A changed procedure, model, geometry, source edition, voice asset or critical feedback branch reopens the affected checks. Withdraw affected content while preserving unrelated practice.

The [testing guide](../testing.md) covers repository checks. No participant recruitment, external service, data acquisition, deployment or operational validation is part of this planning change.
