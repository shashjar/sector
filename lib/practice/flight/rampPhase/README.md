# West ramp to the hold

Gated, fictional [Trainer A](../../../../docs/product/flight/trainer.md) exercise at [Alder Bend](../../../../docs/product/flight/field.md). No approved start procedure, engine readiness decision, runway entry, speech recognition or real service.

[Open Ramp to hold](../../../../tests/flight-fixture/README.md#taxi-to-the-hold) in the flight preview. Both other radio desks and the fixed stand remain independent.

## Host

- Choose `startRamp(run, {kind: "cold" | "ready", trial})`. The cold entry accepts only a validated preflight handoff or a standalone study. Keep the disputed pre-start item and dependent sequence withheld. Interruption releases the starter. A continued fueled crank stops before a start. `readyStudy` explicitly selects an independent running fixture at rest on the ramp. The clock, prior study, notes and heard traffic survive. The new fixture supplies its own engine, battery and fuel.
- Drive one [session](../session) in 50 ms steps. Pause before typing, keep drafts local, then use explicit resume and a fresh ticket. Commit a checklist recall draft with reveal or set-aside. A checkpoint drops held controls and keeps the evidence prefix. Set aside a wait in progress by pausing the same clock.
- Display `observeRamp(world)`. Use the seat’s single COM for radio and panel, with lit indications only while powered. `cue` records the last completely heard instruction. `ground.position` is a radio fix, `hold` is measured geometry, and a sketch is the student’s plan. None grants movement. Use the private ledger, `compareBrief`, and movement events in review. Report `omittedEvents` separately from the session history limit.
- A turn command applies left pedal **here**, at the actual speed and curvature, releasing at north. It never drives, brakes or corrects a missed tangent. Manual rudder, pause or explicit cancel releases it. The split tick retains both sweeps.
- Capture the first eligible `practiceHold(world)` with the session’s normal checkpoint checks. West requires a confirmed amended stop, a fresh sketch with a stop, and a measured stationary footprint. Bravo also requires recorded run-up review. Charlie ends for review. Reject a checkpoint that would move on the first tick without the pilot’s held pressure. Keep the selected throttle and parking brake unchanged. A clipped history, pending exchange or issued onward crossing cannot create a fresh point.
- Wait is a learner action. Issue G3 three seconds after commitment only while continuously stopped and free of competing calls. Receipt and readback are separate. A missed G3 stays out of the pilot’s view. Waiting again cannot repeat it. Ask Ground for the missing words.

## Reproduce

Run `npm test -- lib/practice/flight/rampPhase`. The tests use original radio text, actual controls and complete ticks without position or clearance injection.

| Trial | Evidence from the ready entry |
| --- | --- |
| Normal | Full ATIS at tick 184. The nose meets the 18 line at 3419, the tail clears at 4061. Brake to a stop on Bravo at y = −150.016 m. Defer the interruption and record seven checks. Stop before 27 at 9403, y = −69.816 m. |
| Hold before 18 | G2 retires G1 before delivery. Stop at x = −70 m at 3404. Repeat, repair, sketch and save at 3650. Depart immediately and the nose intrudes at 3777. Retry, wait and receive a **new** crossing issued at 3711. |
| Charlie | Stop at x = 105 m after a verified crossing. Confirm the amendment and redraw. Stop at x = 280 m, ask for progressive taxi and steer left. Reach the separate Charlie hold at 6826. |
