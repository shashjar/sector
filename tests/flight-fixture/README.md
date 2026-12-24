# Reviewing a flight lesson

The review page lives at `/practice/flight`. Set `SECTOR_FLIGHT_PREVIEW=1` for both the build and browser run. Leave it unset to verify the 404. The taxi switch is independent. No navigation item, URL parameter or stored preference selects a flight lesson.

```sh
SECTOR_FLIGHT_PREVIEW=1 npm run build
SECTOR_FLIGHT_PREVIEW=1 npm run test:browser -- tests/flight-room.spec.ts --workers=1
```

## Choose a lesson

Use the arrow keys to move between lessons. Choosing a lesson never starts the clock. Tab to **Enter simulation** or the lesson's first setup control. If a download is slow, choose a different lesson or move back to **All practice**. A late response must leave focus where you moved it. The selected card shows when a lesson is loading or unavailable, even with enlarged text on a short phone.

The [room checks](../flight-room.spec.ts) delay and block the Local flight bundle. They also remove a required station in a running fixture. Losing the entire workspace or its only radio stops time and opens the last recorded attempt for review. A local instrument or 3D failure keeps the other working controls available.

## Register a lesson

[Radio.tsx](../../app/practice/flight/Radio.tsx) offers a choice of local lessons before entry. Each supplies one `FlightLesson<World, Command, DueEvent, Seat>`. [FlightRoom](../../app/practice/flight/FlightRoom.tsx) owns timing and disposal. Pass a paused [session](../../lib/practice/flight/session/index.ts) factory and a pure `observe` projection that returns only facts the pilot can see or hear. Keep pending events and unheard transmissions out of every view, including accessible text.

- Register `view`, `panel`, `radio`, `coach` and `voice` independently in `slots`. Use a module-level `lazy(() => import("./Editor"))` for optional components. Each has a loading state and an unavailable fallback. Keep module initialization free of side effects.
- Supply a full-width `workspace` for a seated lesson. Keep each optional component in a `Slot` so a missing cockpit chunk cannot take down the radio. The host retains timing, stop and review. A single observable COM state feeds both panels.
- Call `edit()` to pause for a draft. `cancel()` closes editing and leaves time paused. For **Discard and resume**, clear the draft and call `resume()`. For **Send and resume**, call `send(command)` once. A true result means queued. Clear the draft only after observing the committed turn. Hiding or losing focus before the next step cancels uncommitted input.
- A long supplied start can use `replay.prepare` to yield regularly while rebuilding from commands. Only publish the completed session. A deliberate `send(command, "step")` advances one 50 ms step from pause. For a stopped comparison use `compare`. Never compute or expose controller evidence through the running workspace.
- Render from the supplied seat and tick. Use `controls.signal` to discard pending work for the current radio turn. Clean up on unmount too. The clock pauses on blur, hide or lag. No background time is applied on resume.
- For a read-only voice or variant observer, supply an optional [adapter](../../lib/practice/flight/session/adapters.ts) in `adapters`. Both are absent by default. Select only the pilot observation the listener needs. Each running interval gets a new signal. The listener receives independent copies of future 50 ms samples. Pausing, leaving or replacing that interval aborts the signal. Late opens are disposed without receiving samples. [Exercise both slots](adapters.tsx) including blur during startup.
- Bind [held controls](held.tsx) to `controls.input` while running. It survives radio turns. Pass its own `input.signal` to the binding, call `input.enqueue(frame)` once per synchronous gesture and call `input.pause()` on lost ownership. Never retain the binding for deferred events. Pausing cancels all uncommitted commands and releases held inputs through the model’s `release` function. Entering a new attempt requires a fresh binding.
- **Stop** freezes submitted turns and opens `review` with read-only history and the count of omitted events. It has no command channel. **Restart** and **All practice** ask before discarding. Restart creates a fresh run. Leaving the page clears the session.

## Mount a component privately

The [example entry](example.tsx) renders a sample lesson in `#fixture`. Its [editor](Editor.tsx) loads independently of a deliberately missing coach. A component test can also render just one adapter. Supply a local test entry path to [mountFlight](mount.ts) in Playwright, as in [the room test](../flight-room.spec.ts).

The helper bundles the test entry in memory with the Vite installation used by Vitest. Playwright intercepts one request for the existing Practice page in this tab, retains its styles and fonts, and substitutes an empty document before injecting the bundle. No fixture is served by Next. Exercise real route navigation separately. Keep test inputs synthetic and block service requests.

The [private listening entry](voice.tsx) also requires an explicit synthetic device. It compares the same typed Ground correction with listening on and off. A simulated private reply never reaches the controller or counts as a submission. [The protocol](../../lib/practice/flight/voiceSession/README.md) includes handoff interrupts, overlapping calls, take disposal and the full assisted surface trace. The regular lesson supplies no voice device.

## Fly the short radio exercise

Enter the paused West ramp session, choose **Your call**, type a taxi request and choose **Send and resume**. Leave out the position. After Ground asks, supply it with the full aircraft identifier. Read back the runway, route and crossing first. Supply the missing stop when prompted. Use the [exact turns](../../docs/product/radio.md#the-same-student-two-openings) to reproduce this test. The airplane stays parked.

**Stop** reviews the calls sent so far. The worked request and readback have separate gates. Repeating an identifier or asking for a repeat does not reveal the readback. Select **Try again** to return to the same paused start. Include the position this time. Stop again to compare the two conversations. The clock restarts, while the earlier words remain in the review for this session only.

A scripted radio turn can be wrong even if the pilot's intention was reasonable. In **First call**, omit the hold, try “We’ll stop on Bravo before the paint for 27, Skyhawk 734KT” and then give the formal hold alone. Compare the detail that remained open after each reply with the unambiguous correction. The script only grants credit for the details still supported by the readbacks. A new complete readback can resolve reopened details. If you stop before a requested reply arrives, the comparison has no new response to report.

A lesson that sets `retryFromEntry` asks the host to make one entry checkpoint. Retry forks from that checkpoint and remounts each slot. Only the last five prior pilot projections are kept in `review.previous`. Closed attempts have no command channel. A new run clears them. An adapter can check `submitting` before offering a second call and use `review()` at the end of an exchange to invoke the same stop as the header.

Run both room and radio checks against the enabled build.

```sh
SECTOR_FLIGHT_PREVIEW=1 npm run test:browser -- tests/flight-room.spec.ts tests/flight-radio.spec.ts --workers=1
```

The 320 px test shortens the viewport with a draft open to approximate a touch keyboard. Recheck input methods, announcements and keyboard obstruction on physical devices before release.

## Call from the left seat

Choose **Left seat** to work the busy channel beside the [physical controls](../../app/practice/flight/seat/Lesson.tsx). The trainer is on a fixed stand. You can release the parking handle or change engine settings without moving. Try **Text view** to read the same systems without WebGL. On a phone, switch between **Cockpit** and **Radio**. The other view keeps its state.

For a panel-only radio setup, resume and choose **Radios** and **COM 2**. The active display reads 119.850 and standby reads 124.600. Try entering 124.625 in standby, then turn the inner kHz knob down once. Transfer and choose **Audio** → **Monitor COM 2**. Read back the displayed routing. The microphone should remain on COM 1, 121.700, with both receivers selected. Wait for a complete Alfa report. Check that **Tune radios** shows the same settings and try **Your call**.

The [separate destination bench](../../lib/practice/flight/stack/README.md) uses another starting frequency. It tests the navigation source, code entry and what remains after a power interruption. Use `tests/flight-stack.spec.ts` to exercise physical targets and `tests/flight-seat.spec.ts` to follow a caption all the way to the Ground exchange. The synthetic test pages copy the Practice viewport so emulated phones lay out at device width.

1. Resume, choose **Switches**, then turn **Avionics** off. Try sending the taxi request. The draft stays with the pilot. No call reaches Ground.
2. Restore avionics. Give the receiver a simulated second to start. Tune and monitor the report as below. Only the complete report can support your copy.
3. Reopen the call. Review the channel and latest words. **Keep wording** confirms an old draft without changing its text or starting the clock. **Send and resume** is a separate action. A cut during a transmission interrupts it even if power returns before its final word.
4. **Stop** reviews your attempt. **Try again** returns to the paused entry with the original controls and channels.

The [keyboard and touch cases](../flight-seat.spec.ts) also check focus during inspection, partial tuning across a power cut, rotation and a short keyboard at 200% text. Only explicit text commands can transmit. No microphone is used.

## Work a busy channel

Select **Busy channel** before entering. Stay parked at West ramp in fictional N734KT. Try to explain where to stop and what you still need from Ground. Use **Stop** at any point for the record so far. This exercise uses timed text and a limited parser. It has no microphone, real controller, moving airplane or instructional sign-off.

1. Choose **Tune radios**. Leave MIC 1 on Ground 121.700. On COM 2, transfer 124.600 to active, select **MON 2** and hide the radios. Joining mid-report can clip words. Wait for the next complete ATIS, then write your own notes. Typing pauses the clock.
2. Try “Alder Bend Ground, Skyhawk 734KT, request taxi with Alfa.” Supply the missing position when asked. Note the route, crossing and limit in **Taxi notes**. Deliberately omit the hold from the readback. Repair just that omission when prompted.
3. Listen for a similar callsign. The next instruction to you has a gap. Replay it. A replay repeats only the received words. Ask “Ground, N734KT, say again.” Revise your notes. Try reading back the original crossing, then correct it.
4. **Brief the stop** in your own words. **Save and review** preserves that explanation. Compare your original and amended notes with the received calls before choosing **Show comparison**. Check your ATIS notes against the complete report linked to that copy. A fragment stays unlinked, even after a complete report arrives. A successful readback says nothing about the accuracy of a copied altimeter.
5. **Try again** with the wrong microphone selected. Check the TX channel, recover and try deliberately missing an entire amendment. A change you missed can still retire a route. Returning to an earlier draft requires the same check after a quiet interval or a missed call.

6. After the original readback and some more listening, choose **Stop** then **Retry this decision**. Check the restored West ramp position, time, microphone and listening frequencies. Resume and keep Ground tuned this time. Stop and choose **Review one decision** to compare the two attempts. Earlier calls come from the same checkpoint. Each retry keeps its own received words. **Try again** returns to lesson entry and keeps only the summaries from this set. **Restart** clears them too.

If the browser pauses between saving and the next 50 ms step, your last saved note stays visible. Use **Continue taxi notes** or **Continue stop brief** to recover the edit and save it explicitly. Resume alone cannot send it.

One [test replay](../flight-parked.spec.ts) follows this sequence. The ticks below describe a single recorded run, with one step per 50 ms. Human timing can differ.

| Tick | What reached the seat or changed |
| --- | --- |
| 184 → 424 | Joined partway through the report. Received the next complete Alfa at 1800Z. |
| 437 → 814 | Saved “2991” where the report said 29.92. Supplied West ramp after a prompt and received the route via Alpha and Bravo. |
| 1016 → 1207 | Heard the hold prompt, replied and then heard a call to 743KT. |
| 1319 → 1343 | A competing transmission blocked the action. Only “taxi via Alpha, … Runway 18” came through at the end. |
| 1373 → 1540 | Asked for a repeat and received the new limit in full. |
| 1553 → 1770 | Changed taxi notes but repeated the original crossing. Ground asked to verify the revised hold. |
| 1789 → 1869 | Replied “Alpha, hold short of 18, N734KT.” Briefed the stop. The original crossing remains withdrawn. |

Run `SECTOR_FLIGHT_PREVIEW=1 npm run test:browser -- tests/flight-parked.spec.ts --workers=1` against an enabled build. Use synthetic text only. A full record ends the attempt and opens review. Leaving clears the attempts.

## Review one decision

In the enabled build stop **First call**, **Busy channel**, **Left seat** or **Ramp to hold** and choose **Review one decision**. Use the arrow keys to compare a pilot entry with the preceding caption. Explain what you expected, reveal the recorded comparison, then move to another point. The original attempt is read-only. **Clear review** discards the local explanations and returns to the same stopped screen.

The [evidence adapters](../../lib/practice/flight/review/README.md) keep issued revisions separate from received words. Watch for retained fragments, grouped control requests, gaps and omitted movement. First call has no timing or steering assessment. Additional private examples compare a missed turn after a correct readback with a safe stop after an interrupted amendment. Run `npm run test:browser -- tests/flight-review.spec.ts --workers=1` for those examples.

## Taxi to the hold

Choose **Ramp to hold**. Allow 15–25 minutes to reach 27 in this [fictional trainer](../../lib/practice/flight/rampPhase/README.md). Stop earlier to review any part of the attempt. The lesson uses text and one 50 ms simulation clock.

1. Choose **Cold cockpit** to study the switches. Optionally **Include preflight**. The decision can carry the current brief to the cold cockpit. Turn the battery on and try interrupting the starter by pausing. A disputed pre-start observation prevents a full startup. In **Checks** choose **Use running trainer** to continue with an independent setup. **Already running** goes there directly.
2. Use **Radio** to monitor and copy Alfa. With Ground on COM 1, send “Alder Bend Ground, Skyhawk 734KT at West ramp, request taxi with Alfa.” Try leaving out the hold on the first readback. Repair it with “Hold short of Runway 27, N734KT.” The north-up view on **Diagram** measures aircraft position. Farther down, draw your intended route, mark a stop and save it. The pencil cannot drive the airplane.
3. Keep the fictional limits in mind. **Park set** means the parking brake is engaged. Release it and use **30%** briefly. At or below 4 m/s, **10%** holds speed on this level surface. Select **Idle** and hold **Brake** to stop. From a focused taxi control, hold **B**, use the arrow keys to steer and press **D** to see the diagram. Typing a note or call stops time. Drawing and reading do not.
4. **Changed crossing** amends the route as you approach 18. If the call is incomplete, stop and ask “Ground, N734KT, say again.” Read back the stop, draw the new route and mark the stop. For the exercise, come to rest on Alpha with the whole footprint clear and the nose within 8 m of the line. **Wait here** lets time pass for the next call. Check the new crossing instruction and reply before moving. The wait, your readback of an old call and the drawing cannot authorize movement.
5. **Stop** opens the record. After a supported rebrief, use **Practice from the 18 hold** to try that decision again. A practice point must remain stationary when held inputs are released. It keeps prior settings and notes. **Try again** returns to the original entry. **Restart** creates a fresh run without the preflight notes.
6. For **Original route**, use **Left to N** at the Bravo bend. You choose the start of the turn. The assist holds the left pedal until north. Stop at the Bravo pad for the run-up before the 27 hold. A skipped run-up cannot create that practice point. In **Change near the fork**, check the instruction and sign before turning. Charlie ends for review without a departure. No branch permits entry onto 27.

After a fragment, compare **Check Radio** at the Alpha hold with **Diagram → Earlier instruction**. A later incomplete Ground call puts the heard fragment before the old wording even if the fragment might concern another airplane. The display cannot reveal a transmission the receiver missed. An entirely missed amendment can still withdraw a crossing. Challenge both cases.

In **Local flight → West ramp**, keep the clock paused before and after **Continue to Tower**. At the example stop, the gap from the nose to the line is 7.8 m. The reference changes to the seat, 69.8 m south of the runway centerline. The new traffic starts at the transition. The aircraft has stayed put. In a second run choose **Stop** while still rolling on Bravo. Review the measured speed ahead of any drawing result.

The [browser cases](../flight-ramp.spec.ts) drive genuine controls in the built app. They deliver bounded animation intervals in batches between decisions to reproduce long journeys. Confirm responsiveness separately in real time. A delay above 250 ms can pause and cancel a queued action before its first tick. Check transmitted words and saved notes before resuming. A missing WebGL view still permits instrument text and a diagram.

## Fly beyond the hold

Choose **Local flight**. The [departure and flight model](../../lib/practice/flight/outboundPhase/README.md) uses Sector Trainer A in calm air at Alder Bend. These are fictional exercise inputs. Do not use them to operate an airplane.

1. For a short start use **Bravo example**. The room reconstructs a taxi from West using the same controls, holds and radio as a student. Stop loading to discard it. The calls, elapsed time, checks and notes up to Bravo belong to the example. For your own record choose **West ramp** instead, work Ground and complete the pad check above. Stop at Bravo, idle, center the controls and pause. Choose **Continue to Tower**.
2. Before resuming, find the centerline, other traffic and brake. Ground's instruction ends short of 27. In **Radio → Audio & COM**, select Tower 119.850 and check which transmitter and receivers you are using. In the supplied example transfer COM 2 and select MIC 2. Give the station, callsign, hold point and request a west departure. Read back the actual limits. Mark who each call was for. N347KT and N734KT can sound very similar.
3. If you hear **line up and wait**, check the runway and wait for separate takeoff authority before rolling. In this exercise the left turn assist uses the current position. Try starting at 20 m south of the centerline, come to rest and check again. The setting on the radio, the callsign, actual reception, readback and physical position all matter. Switching to Tower or submitting the right words alone cannot authorize entry.
4. Use **How to fly this model** on the briefing screen or **Card** for the simulated control settings. Watch power and airspeed. Check the runway outside. Rotate using the yoke or **Full pull**. From the keyboard, focus **Full** or **Full pull** and hold the down arrow through liftoff. Release the yoke, adjust the trim and keep scanning. Use **Chart** to locate the river crossing, dam and shelf. Mark what you can identify. The chart does not track you.
5. Try **Add note** in cruise. Brief the climb and shelf floor before starting the exercise. Choose when to level, adjust power and trim and verify the instruments settle. Or skip and **Plan return** early. Your plan is a note. It does not turn the airplane or clear you to enter the pattern. Choose [Begin return](#return-to-alder-bend) to continue that flight.
6. Choose **Stop** and explain your decision. Compare your reported sightings with measured proximity, your calls with the radio record and the controls with the resulting path. The clock uses elapsed lesson time. The marked pass radius is ¼ NM. Recognition, traffic clearance, instructional correctness and readiness for actual flight are unassessed.

For an interruption, choose **Tower cancels** and try a late call once the other airplane is clear. Check the withdrawal before moving. In **Power reduction**, check the applied power and try **Reject** while another call is in progress. Rejection selects idle and braking immediately. It supplies no runway exit permission.

The [browser scenarios](../flight-outbound.spec.ts) exercise listeners, gestures, lagging gauges, loss of 3D and controls on a single clock. The [ramp handoff](../flight-ramp.spec.ts) checks a student taxi without replacing it with the supplied example. Both use manual animation frames to cover the full simulated intervals. Run them against the gated build with `npm run test:browser -- tests/flight-ramp.spec.ts tests/flight-outbound.spec.ts --workers=1`.

If the browser loses the 3D view, check the pause and current settings before resuming. At desktop width the text panel and **Radio → Audio & COM** can both show COM 1. A transfer on either changes both. Check the active frequency and the selected transmitter. The [two-panel regression](../flight-outbound.spec.ts) uses the same Bravo example and forces a lost graphics context.

## Return to Alder Bend

Use **Local flight** and fly west as above. On **Card**, make a return plan once airborne. Choose **Following traffic**, **Amended entry** or **Runway occupied** and begin the return. Check the instruments, runway, expected calls and the conditions for abandoning the approach before resuming. The simulated pilot can fly individual legs. You still decide where to go, when to turn, what you can see and when to speak.

1. Use **Chart → Return reference** and **Plan descent**. Fly toward the quarry or choose **Assist · Quarry**. Direct flight inputs cancel assistance. **Show position help** marks a measured ¼ NM window around the quarry and 400 m windows after the requested crossings.
2. Keep Tower on the transmitter. From the Bravo example, use **Radio → Audio & COM** to set COM 1 standby to 124.600, transfer and select MON 1. Check MIC 2 still shows 119.850. Compare the latest complete broadcast with your written copy. Try a **New copy** when Bravo supersedes Alfa. Do not fill gaps from an older page.
3. At the quarry, try “Alder Bend Tower, Skyhawk 734KT, over the quarry inbound full stop with information Alfa” if current. Check the entry and requested report. Select **Assist · Join** if needed. In the first case read back “Enter left downwind Runway 27, report midfield, N734KT.” In **Amended entry**, listen for a revision after the readback. Repeating midfield after the change prompts a correction.
4. Look left for the runway. Identify it on **Card** only if sure. At the requested point, try “Midfield left downwind Runway 27, full stop, N734KT” or “Left downwind Runway 27 abeam the numbers, full stop, N734KT” if reassigned. Look for the traffic. Use **Look closer** to magnify a direction you choose. Drag or use the arrows to aim. Return with Escape. At normal scale, distant traffic can be just a few pixels. “Negative contact, N734KT” is supported. The record distinguishes your report from what the view could show.
5. When number two, stay on downwind until you hear the full base instruction. If you miss it, request a repeat. **Assist · Base**, **Assist · Final** and **Assist · Flare** are separate inputs. A base instruction or a call to continue gives no landing clearance. After receiving a landing clearance, try the wrong runway, ask “Say again, N734KT” and repair the readback using the repeated clearance.
6. In **Runway occupied**, check the approach while another airplane is still on the pavement. Try **Go around** before answering. It also works during standby entry or a typing pause. Confirm a climb before “Going around, N734KT.” Wait for the new assignment before “Left traffic Runway 27, report midfield downwind, N734KT.” Rejoin via crosswind and downwind, identify the runway again and make the new report. With no preceding traffic, a simple “continue” after that report leaves the base turn to you. There is no separate base call in that case. Each circuit needs its own clearance.
7. Compare your decision with the flight record. Check the timings of reception, readback, clearance and wheel contact. An unsupported contact preserves the last supported sample. The default ending stops at touchdown. Choose an exit before landing to continue. Visibility, recognition and real aircraft handling need separate review.

The [model notes](../../lib/practice/flight/inboundPhase/README.md) give the precise timing, traffic tracks and limits of these fictional trials. [Return scenarios](../flight-inbound.spec.ts) and [visibility checks](../flight-visibility.spec.ts) use the gated route and prepared views.

## Continue through shutdown

In the **Following traffic** return, use **Card → At touchdown** to choose **Echo** before landing. Open **Brief the exit and taxi** to check the diagram. The simulated pilot handles the rollout. You decide on the exit, monitor position, work both radios and start each taxi leg. **Brake to stop** also works during a call. A go-around clears the plan.

1. Use **Check position** to watch Delta pass. Wait for the whole airplane to clear and stop. Compare the position on the chart with the exit you intended to use. The earlier airplane can still block an exit.
2. Use **Radio** and the [Tower and Ground exchange](../../lib/practice/flight/homePhase/README.md#example-exchange-from-echo). Finish the handoff on Tower. Check TX and the receiver before calling Ground. From Echo, try reporting Delta to Ground. Check your position and send the full request again. If asked to taxi via Echo and Foxtrot, try reading back Delta. Wait for a correction and repair the complete route.
3. Open **Taxi brief** and enter the two route terms. Briefing does not resolve a disputed readback. Use **Assist · Taxi** once the route agrees. Check the stop on Foxtrot. Ask “Ground, say again, N734KT.” Listen for the remaining leg only. Try the old full route, then correct the readback before **Assist · Park**. A Ground call during an assisted taxi leg brakes the airplane and ends this exercise.
4. At the stand open **End checks**. Set the brake and verify it. Try **Set aside**. Change a verified switch and restore it. Check what needs another look. In this fictional model the flap selector can move without electrical power while the flaps stay put. A dark indicator cannot verify retraction.
5. Finish the three checks. Open **Review flight** and describe what you noticed. Compare the time of contact across both records, the correction, the route used and each verification. Repeat with a deliberate early stop. A stopped engine alone does not secure the airplane.

The [browser checks](../flight-complete.spec.ts) exercise the seated return and a phone interruption. The [continuity checks](../../lib/practice/flight/homePhase/continuity.test.ts) start with an engine-off test fixture. They include a test-only start state while the normal cold-start exercise remains withheld. These are fictional simulation tests, not a shutdown checklist for any real aircraft.

## Start in cruise and replay a decision

Enter **Local flight → Cruise example → Text steps**. Choose **Guided** for optional questions. Open **Guide** and try **Later**, revisit the question and answer it before looking at a hint. **Resume** enables the controls. Use **Advance** to move time. Choose **Radio**, start a call and open the pace control again. Switch to **Seated · ½×**. The draft, station and aircraft should still be there. Continue at your pace.

After stopping, use **Replay a moment → Key moments**. Read the receipt time separately from the instrument sample. Explain your decision, compare assistance and try a different plan. **Return to original** offers the state from a voluntary stop when it can be continued safely in the model. Restart and exit both clear the attempts. The [learning loop](../../lib/practice/flight/learning/README.md) describes timing, gaps and how to compare the [browser traces](../flight-learn.spec.ts).

## Reconsider the climb

In **Local flight**, start at **Bravo example** or **West ramp**. Choose **Changing plan** under Departure. After liftoff, use **Card → Request update** once with only Tower selected. Try again after tuning and monitoring 124.600 on the other radio. A request watches the next broadcast cycle. It never changes the receiver for you. Check the time and the words that arrived before deciding how much airwork to keep.

Save a return plan or choose **Stop to discuss**. Explain your decision and compare the [timeline](../flight-diversion.spec.ts). Retry from the outbound check, delay or miss the update and compare both flights. In this exercise a runway closure can end the rehearsal even on short final or while rolling. The last sample stays frozen for review. [Timing and limits](../../lib/practice/flight/diversion/README.md) apply to this fictional field only.

## Prepare the arrival in cruise

To check the navigator independently, enter the first **Arrival prep** flight and resume. In **Radios → Route** add DAM, increase Fix once and add QUARRY. Load, activate and select GPS with **Source**. At 40 simulated seconds the airplane going north remains 5.10 NM from the quarry, bearing 075°M. Cross-check the 90% right deviation against [the authored leg](../../lib/practice/flight/indications/README.md#read-the-navigator-during-cruise). Bearing to the fix and deviation from the course answer different questions. Loading another draft, passing the endpoint or operating a dark unit must never invent active guidance.

Choose **Arrival prep**. Start level over the dam with a tentative plan for Runway 27. Look up the channels under **Field**. Keep flying and decide when you can spare attention for the report. The cockpit, radios and written notes share the same clock. Typing pauses it. The last complete line you received and the words you wrote can differ.

1. In the two-receiver setup, keep MIC 1 on the working channel (122.450 MHz). Set 119.850 on COM 1 standby. Raise COM 2 standby one fine step to 124.600, transfer and select MON 2. Reception begins 11.05 seconds into this fixture. A line already in progress may be incomplete.
2. Use **Copy → Write copy**. Decide what matters, what remains unknown and how you might arrive. Try deferring with a reason when traffic calls. Return to the radio, make your own report and look outside. **Continue copy** restores your writing. A new page starts blank.
3. Compare **First flight** with **Second weather track**. In the latter, leave the weather receiver off during the first part of the new issue. Listen for a runway change, then check when the identifier actually reaches you. Compare the earlier page with the current one. A broadcast grants no authority.
4. Wait for the addressed frequency change before reading it back. The short script accepts “Contact Alder Bend Tower 119.850, Skyhawk 734KT” on the working frequency. Transfer to Tower for your call. Try **Busy frequency** and **One working receiver**. A matching phrase cannot repair an unheard handoff.
5. The exercise stops at the end of the first transmission on Tower or at 02:30. Compare what you saved, what reached the receivers by the start of contact and what the field issued. Restart from quiet cruise if a point is available. The script models no reply to the Tower contact.

[Review the workload](../../lib/practice/flight/workload/README.md) at first contact. Compare the receiver’s opportunities and traffic timeline with what you actually did. Pick one focus for the next attempt and use **Practice from quiet cruise**. Ask **Guide** a question while settled or select **Text steps** before entering.

[Browser checks](../flight-preparation.spec.ts) use the production route with keyboard, touch and text-only views. [Model checks](../../lib/practice/flight/arrivalPrep/preparation.test.ts) cover a blocked handoff, interrupted words, changed information and restoration of receiver settings. These simulated channels, distances and times describe this fixture only.

## Fly to a second field

Choose **Cross-country**. Start at Dam on Lake Center 122.450 MHz. This is a fictional exercise. Study the chart and [two navlogs](../../lib/practice/flight/crossCountry/README.md) before flying. Try the 3D seat first. **Text steps** lets you use the same controls and clock without relying on a fast graphics device. Press **Resume** to enable input. Choose the step duration and **Advance** to fly and listen. The clock pauses while you type.

- On **Card**, estimate your position relative to Alder Bend, time and fuel to Viaduct. Use **West (−)** and **South (−)** on a numeric keypad. Transfer 124.600 to COM 2, monitor it and stay on MIC 1. Open **Radio** and compare the report with the first traffic call. Mark what you actually see. Marking a checkpoint never transmits a position report.
- **First flight** continues from Viaduct. Listen through Center’s frequency change and read it back. Select Tower on the transmitter, release heading assistance if active and choose **Begin arrival** on Card near Viaduct. Plan the descent. Reach Quarry before making the inbound call. Follow the [Alder Bend return](#return-to-alder-bend) and [Echo to West ramp](#continue-through-shutdown). The lead aircraft occupies Delta.
- In **New report**, check the time of the closure against your ETA. You can stop to review or choose **Divert to Copper Lake** on Card. Explain why, change course and tell Center separately. Try “Lake Center, Skyhawk 734KT, request Copper Lake.” Listen for a new handoff. **Heading assist** targets the selected heading, 3,000 ft MSL and 87 kt. It won’t navigate for you. Recalculate from where you actually started the turn. The navigator supports only Dam–Quarry. It has no leg to Copper Lake.
- Monitor 125.325 for the new field. Listen to the instructions before reading back the frequency and reporting point. Begin arrival near South Fork with Tower selected. At [Copper Lake](../../docs/product/flight/copper.md) use the Mill report, new entry and final call. Check the callsign, clearance and runway. A go-around ends this variant at positive climb. If you land, read back the exit, choose Lima, stop clear, change to Ground, request Lake apron and check the route before taxiing. Verify the airplane’s state during shutdown.

Select **Compare track and estimates** after stopping. Distinguish the closest measured pass from your mark. Compare both saved Alfa reports and what was actually heard. Try a wrong reporting point, an early arrival request and a go-around followed by manual control. The [browser checks](../flight-cross-country.spec.ts) exercise these paths and both shutdowns. [Independent totals](../../lib/practice/flight/crossCountry/flight.test.ts) check motion and fuel at every step.

## Fly out for landings and come home

Choose **Landing practice**. The [two fields](../../lib/practice/flight/crossCountry/README.md#brief-the-flight), aircraft and radio calls are fictional. Start in cruise over Dam. Pick one feature of Runway 27 to watch and predict how it will move in the windshield. You can change your mind about flying another circuit when you get to West ramp.

1. Try **Seated** first. **Resume** and open **Radios**. On **COM 2**, turn the inner knob one step from 124.575 to 124.600, then transfer. On **Audio**, select **Monitor COM 2**. Check that MIC 1 stays on Lake Center 122.450. Listen for a full report. On **Radio**, write what you actually heard. Try stopping here and check what the review can support.
2. Follow [the first arrival](#fly-to-a-second-field) through Viaduct and Quarry. Identify the runway when sure. Before each Alder Bend landing, select **Card → At touchdown → Echo** for this route. **End there** finishes the exercise at touchdown. Compare your prediction with the view on final. A go-around clears the exit choice and landing clearance. Listen for new instructions, identify the runway again and reselect the exit on the next approach. After landing, verify the whole airplane is clear, work the Tower handoff and [return to West](#continue-through-shutdown). Leave the engine running if you plan to continue.
3. At West, open **End checks** before marking a group. Secure here, choose **One more circuit** or **Return to Copper Lake**. For either departure give a reason and update the arrival plan. Check fuel and set the parking brake if released. On **Radio**, use **Center trim wheel** and **Flaps up**. The percentage shows wheel travel from center toward the indicated stop. Check for centered trim. In **Text steps**, use **Advance** to let the flaps retract. Compare the selected and indicated angles. Ask Ground for new instructions. Trace and follow the new route, complete the run-up and stop short at Bravo. **Continue to Tower** leaves you paused on Ground. Resume, tune COM 1 to 119.850, request the departure from Bravo and read back the clearance before moving.
4. For the circuit, request left closed traffic. After liftoff in a straight climb, choose **Climb assist** on **Card**. Listen for the reporting point. Try reporting midfield without saying what you intend to do, then correct it while still there. “Continue” does not authorize landing. Choose **Echo** again before landing. After a full stop, return to West for shutdown or a second taxi-back.
5. For home, request a west departure. Look for Bridge. In the model, **Begin return** on **Card** expects level cruise near 3,000 ft MSL and 87 kt, 4–7 NM west of Alder Bend within 1 NM of the extended centerline. Give the last control change time to settle. Request the change from Tower to Center, read it back, tune Center and request Copper Lake. Recalculate the turn from where you are now. Listen on 125.325 for the new field. Follow the new handoff via South Fork and Mill. A go-around at the Lake ends the exercise in a positive climb. After landing, read back Tower’s exit and handoff, including “when clear.” On **Card**, select **Choose Lima**. Stay on Tower until you verify the entire airplane is clear. Then contact Ground for Lake apron, read back the route and select **Taxi to stand**.
6. Try **Interruption** during shutdown. Verify **Brake**. The question sets the checks aside. Change the parking brake off and back on. Select **Resume checks**. Look for **Brake · Recheck** even though its position matches. Finish securing, then **Review flight**. Choose **Practice from the Lake apron** or **Practice from West after arrival**. Turn off **Interrupt my end checks** before the first mark. Check where the two trials diverge. **Try again** starts over at Dam.

Use **Text steps** to work at your own pace. The [browser walkthrough](../flight-landing-lesson.spec.ts) includes [taxi](repeatTaxi.ts) and [departure](repeatDeparture.ts) examples for that mode. The [comparison notes](../../lib/practice/flight/landingLesson/README.md) explain what a shared approach, a missing sample and a changed angle mean. Leaving clears the attempt.

## Change the taxi plan

Run `npm run test:browser -- tests/flight-route.spec.ts`. The [private route study](../../lib/practice/flight/ground-route/README.md) starts with a simulated crew managing the radio and taxi speed. Sketch the clearance and choose the maneuvers. When a transmission breaks up, brake, ask for a repeat and draw again from the next junction. Compare a missed turn with the correct route on paper. On retry, take the correct turn after drawing the wrong route. Compare both to a separate runway entry. A decision pause leaves speed unchanged.

## Check a radio transfer

The [COM bench](com.tsx) lets you start and finish each call by hand. The [browser test](../flight-com.spec.ts) uses `fixtureTest` for network, URL, media and storage checks around a private mount. It stays separate from the parked West ramp lesson.

1. At the 27 hold, begin and finish the Ground call. Acknowledge with “Contact Tower 119.85, Skyhawk 734KT.”
2. Enter 119.850 in COM 1 standby. With 121.700 still active, “Alder Bend Tower, N734KT holding short of 27” gets no response. Transfer and try again. A checked-in call grants no runway access. For a **monitor** instruction, switch and listen.
3. Try transferring away and back during a call. A receiver must stay on the frequency from start to finish. If both radios hear it, deliver it once. A **Cruise setup** exercise starts with separate COM 1 transmit and COM 2 weather tuning.

Capture `routeCom` at the start of a transmission. The host verifies the run and turn, coverage, overlap and delivery before passing words to the handoff model. Only fully received words belong in the transcript. See [COM routing](../../lib/practice/flight/com.ts) and [flight timing](../../docs/product/flight/contracts.md).

## Rehearse without transmitting

Run `npm run test:browser -- tests/flight-ptt.spec.ts --workers=1` for the [private seat](ptt.tsx). Its capture, permission and player are synthetic. It never requests the device microphone. The flight preview remains typed only.

- Keep one finger on a steering control and press **Hold to talk** with another. Try **Start** and **Stop** or use the keyboard. Rehearsing with the microphone off creates no take.
- Select **Record this take** for a single practice call. Release while permission is pending. Even a late grant must close without retaining audio. Try a new opt-in and stop before 20 seconds. A local take stays in this tab until discarded or interrupted.
- Retune, pause or leave during each phase. The host must abort the current radio signal immediately, including on loss of ownership. A new signal starts with recording off. The host can refuse overlapping activity. Neither rehearsing nor playing a take submits pilot words.

## Review a draft before using it

Run `npm run test:browser -- tests/flight-transcript-draft.spec.ts --workers=1` for the [draft desk](transcript-draft.tsx). It supplies fictional captions and a local test double. The [offline approval decision](../../docs/experiments/flight-offline-speech.md) leaves every real recognizer disabled.

Choose **Draft this take**. Replay the taxi reply and compare it with the tentative words. Try restoring the missing hold, then **Confirm draft**. The call remains unsent. Type a different call first to verify that confirmation cannot overwrite it. Try a wrong aircraft, an uncertain runway side, noise or a retune before delivery. Compare with the [expected outcomes and limits](../../lib/practice/flight/recognition/README.md).

## Decide whether to start

At **Ramp to hold → Cold cockpit → Include preflight → Loading and fuel**, use the separate [P1 paper case](../../lib/practice/flight/loading/README.md). Estimate the load and fuel, add the heavier bag and check which side of the printed balance mark it lands on. Compare a 67 L burn with 68 L. Check missing and zero readings, reverse units and a wet field. Return to the brief and confirm the West ramp assumptions are unchanged. Run `npm run test:browser -- tests/flight-loading.spec.ts`.

Run `npm run test:browser -- tests/flight-preflight.spec.ts` for the [private West ramp cases](../../lib/practice/flight/preflight/README.md). Brief the landing, including when to set a task aside. On Flight A, inspect the wheel, resolve the passenger interruption and try using the file for N743KT while retaining the original plan. Check the registration, revisit the changed notice and revise the decision. Flight B keeps an unresolved wheel query even after a missed mark. Cancel or postpone either flight. Opening the cold cockpit starts neither the engine nor the simulation clock.

## Resume a check

[Use the kneeboard](../../lib/practice/flight/checklists/README.md#reproduce-an-interruption) in the [isolated cockpit](checklists.tsx). Start with the brake set. Recall your checks before revealing the reference. Verify a switch, set the sheet aside and move that switch away and back. Resume on the same item. The original verification has lapsed, even though the switch looks right again. The disputed start item stays out of this exercise.

## Inspect the field

Run `npm run test:browser -- tests/flight-outside.spec.ts --workers=1` against a current build. The [private entry](outside.tsx) supplies poses, weather and a review toggle. Use the arrows to look, Shift and arrows to lean, Page Up / Page Down to move forward or back, and Home to recenter. Try **Fork** and glance left before magnifying. At **Stop**, look 10° down to inspect the solid and dashed lines. A cue too small to resolve cannot count toward recognition. Compare to the [sight lines](../../docs/product/flight/flight-deck.md#rays-to-test-from-the-seat).

The initial performance check used 20 supplied approach frames at pitch 4.8°, moving from 2,700 m to 170 m before the threshold in 110 m steps, with four warmups. The height in meters is `12 + distance * tan(3°)`. At device pixel ratio 1 each frame used 8 draws and 28,830 triangles. These are shared Linux Chromium software WebGL measurements in milliseconds. Forced pixel readback includes waiting for drawing to complete.

| Drawing area | Median / p95 JS submission | Median / p95 input to readback |
| --- | ---: | ---: |
| 1280 × 720 | 0.2 / 0.6 | 272.7 / 865.3 |
| 320 × 329 | 0.3 / 0.7 | 96.9 / 197.6 |

This checks snapshots. Measure sustained frame time, controls and thermal behavior on target devices before relying on continuous motion. Browser tests also cover loss of the graphics context, unmount, a fresh mount and the descriptive alternative.

## Fly the pattern

Use the [private pattern study](../../lib/practice/flight/pattern/README.md) and run `npm run test:browser -- tests/flight-pattern.spec.ts --workers=1`. Try an early go-around during a withdrawal and a late one just before contact. Compare the indicated climb with the changing outside view. Keep the pilot’s runway report, landing authority and the measured path separate.

The [browser workflow](../flight-pattern.spec.ts) saves the circuit, contact and phone decision views. A supplied clearance never turns the airplane. The narrow transfer case requires level wings, exact alignment, supported sink rate and clear traffic. This exercise stops at contact or an established climb.

## Exit and secure the trainer

Run `npm run test:browser -- tests/flight-parking.spec.ts --workers=1` for the [private rollout study](../../lib/practice/flight/parking/README.md). Start from a supplied touchdown. Try to report clear after just the nose has passed the line. Check whether the tail still occupies 27. Stop for new instructions before taxiing.

Miss Delta in **Next case**, turn onto Echo and check the exit in the new route. Hold for a repeat on Foxtrot if the call is blocked. At the assigned stand, interrupt the end checks and change a verified switch. Review which observations still hold. A simulated crew flies each chosen movement and handles fixed calls. This mount has no typed assessment or automatic continuation from the pattern.

The [browser checks](../flight-parking.spec.ts) save the end checks, original stand and alternate stand on a 320 px phone. Review the [measured traces](../../lib/practice/flight/parking/README.md) for motion, occupancy, assistance and unresolved outcomes.

## Check the traffic report

Run `npm run test:browser -- tests/flight-visibility.spec.ts --workers=1` for the [private traffic study](trafficView.tsx). Each observer uses the same [neighbor tracks](../../lib/practice/flight/trafficView/README.md) and a separate frozen seat.

1. Start at Bravo, look ahead at 4× and compare the crossing report with the shape. Look down at the panel. A hidden airplane still occupies the protected area.
2. On **Downwind** choose 195.35 s and look **Left**. At 16× the mark can be indistinct on a narrow screen. Enlarging a view clears an unsubmitted claim. A submitted comparison keeps its original evidence. Interrupt the report and check which words remain.
3. Compare **Final** at 342.50 s with the earlier exit. Delta clears at 315 s, Echo at 402.50 s. An instruction, an incomplete report and recognition of a silhouette are three different observations. No choice here sends a call or changes another aircraft's motion.

## Inspect the cockpit

Use the [seated fixture](interior.tsx) through the same private mount. Run `npm run test:browser -- tests/flight-interior.spec.ts tests/flight-outside.spec.ts --workers=1`. These are paused observations of fictional Trainer A. The reference dimensions, eye movement and pitch signs are in the [flight deck specification](../../docs/product/flight/flight-deck.md).

1. At **Approach**, compare **Forward**, **Scan**, **Down** and both side windows. At **Bank**, the panel stays fixed. The outside horizon and the attitude sphere both rise to the right. Inspect the attitude indicator, then return to the previous gaze.
2. Move the seat sideways. Look past the yoke to see the ignition. Try **Engine, brake and flaps** in the lower group. At **Cold**, check which controls stay in place and which indications go dark.
3. On a narrow screen tap COM 1. **Fit** keeps the face together. **Detail** lets you pan across the numbers. **Text view** gives readings and control positions. A lost graphics context opens this alternative. Retry with a fresh canvas without changing the observation.

All meshes, scale markings, placards and synthetic examples are authored in this repository. No member aircraft imagery, manufacturer artwork, external texture requests or copied procedures are involved. The private entry bundles Three.js under its MIT license. The in-memory browser fixture including React was about 251 kB compressed, about 37 kB above the exterior fixture. It loads on private mount and adds no graphics import to the short radio exercise.

### Reach for a control

In Switches, Pedals or Floor, try **Lean** with both hands clear. Inspect the same part from the shifted eye point, then **Sit back**. Check that the original camera distance, seat offsets and detail return. A moving picture cannot accept a press aimed at the old position. Escape, changing the seat or a pause during the move must leave a defined view. If a part is still blocked, use its named control. Compare the [physical inspection cases](../flight-reach.spec.ts).

The [stationary bench](reach.tsx) connects the same seated view to [physical gestures and keyboard controls](../../app/practice/flight/reach/README.md). Run `npm run test:browser -- tests/flight-reach.spec.ts --workers=1` with a local build.

1. Choose **Cold**, enter and resume. Inspect **Switches**. Try pressing the upper face of a rocker, then its neighbor. Compare the selected position and bus state separately.
2. The yoke can obscure the ignition. Lean to the right before turning the key. Cancel the hold or switch to typing. Resume must leave the starter released.
3. In **Ready**, hold rudder and brake with separate contacts. Return to the scan. Compare the flap lever with the indication while power is interrupted. Check **Text view** for the nonvisual alternative.

The airplane stays at the ramp regardless of throttle. These are isolated mechanical checks with illustrative instrument responses. The thumb switch cannot send a call.

### Cross-check a turn

Run `npm run test:browser -- tests/flight-instruments.spec.ts` for the [instrument study](instruments.tsx). Start with **Flight** and advance five seconds. Compare the compass, turn rate and heading before opening **Review**. Check the sample time and what a working instrument would show with normal lag. Resume, open the battery switch, then restore it. Compare what survived and what takes a second to return.

On a fresh mount, open **NAV** and transfer 111.500 MHz. Compare the needle before and after selecting GPS. Add DAM and QUARRY to the draft. Check the difference between **Load** and **Activate**. The [bench notes](../../lib/practice/flight/indications/README.md) explain the synthetic signal, single course and power limits. The needle supplies no real guidance.

### Measurement limits

**Seated presentation.** The [renderer](../../app/practice/flight/outside/renderer.ts) submits the scene offscreen and polls a fence without blocking. It offers one completed picture at a time. After a slow draw it can reduce multisampling while preserving the image size. Paused inspections retain full detail. A late frame with a different camera or physical control position cannot authorize a reach. The graphics timeout allows six visible seconds for first use and 2.5 s thereafter, independently of the 250 ms flight-clock pause. Losing the display still leaves a text view. Check [slow and failed draws](../../app/practice/flight/outside/presentation.test.ts), [stale picks](../../app/practice/flight/outside/renderer.test.ts) and [traffic visibility](../flight-visibility.spec.ts) together.

**Try a delay.** The [local profile](../../docs/experiments/flight-performance.md) compares one flight across graphics loads, the same holding sign and COM readout, slow pictures and ten retries. If the clock pauses after a delay, check held controls and unfinished calls. Under **Pace** (or **Guide**), select **Text steps**, close and choose **Resume**. Check the timer before using **Advance**. The airplane, station and fuel stay where you left them. A pause can cancel an unsent call.

**Earlier synchronous baseline.** The measurements below predate the separate presentation pass. They do not describe present-day display latency.

Alternate **Approach** and **Bank** for four warmups then 20 samples per size at pixel ratio 1. Count draw calls and triangles in the shared outside and cabin passes. Time the rendering callback, then run separately with a one-pixel WebGL readback at the end of each draw. The latter forces completion and stalls the pipeline. Values vary with system load.

| Drawing area | Draws | Triangles | JS submission median / p95 | Input to readback median / p95 |
| --- | ---: | ---: | ---: | ---: |
| 1280 × 720 | 139–143 | 93,189–93,677 | 18.7 / 43.1 ms | 533.5 / 1,171.7 ms |
| 320 × 376 | 124–130 | 89,081–89,583 | 44.5 / 104.7 ms | 348.1 / 1,017.7 ms |

Shared Linux Chromium with software WebGL took 2.96 s from document start through first submission. In the second run, the first forced readback finished at 6.27 s. These figures include local setup. There is no evidence yet for a sustained frame rate on a personal computer or phone. Retain a readable alternative, honor the [clock’s lag pause](../../lib/practice/flight/session/index.ts) and measure control latency on hardware before relying on continuous flight.

The seated view uses the same geometry for sightlines and picking. Calculating local bounding boxes once lets the raycaster reject distant faces. In three paired 60-view runs, average time computing descriptions fell from 42–47 ms to 2–5 ms. A separate 93-view comparison across approach, ramp and bank found identical text.

A [stationary check](interior/idle.ts) counts actual WebGL draw calls. On an 800 × 486 drawing area, 20 repeated frames and 20 idling fuel updates once submitted 5,680 draws. The same 40 observations now reuse the picture. Throttle, a visible indication, 1 cm of taxi, gaze and resize still redraw. Only settled fuel, oil and rpm have a small [display tolerance](../../app/practice/flight/interior/appearance.ts) relative to the last picture. Text, numerical evidence and simulation steps keep their original precision and cadence.

The [geometry check](interior/measure.ts) inspects actual hands, cards, the attitude sphere and flags in the browser. Two additional WebGL mount checks each tracked 359 unique resources. Each was released once. Both runs ended with zero renderer geometries or textures, and no remaining cabin meshes or lights. Also test context loss, focus and the fallback on target hardware.
