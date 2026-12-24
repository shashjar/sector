# Trainer A control seat

This private component supplies physical settings and a text and touch alternative for the [seated view](../../../../docs/product/flight/flight-deck.md). It has no route, recording, audio or aircraft data. The [stationary fixture](../../../../tests/flight-fixture/cockpit.tsx) uses a simulated East-facing ramp, even at full throttle. Transmit moves a spring switch only.

## One pilot, one session

1. Put `startCockpit("cold" | "ready")` in the host model. Both fixtures are parked and paused, with the pilot in control.
2. Render `Cockpit` with `cockpitSeat(state)`, an active flag, an abort signal unique to that active span, a synchronous pause and a boolean enqueue function. Return false on refusal. Never resume from input. Share the binding passed to `outside` with the picked 3D controls. Use the same snapshot's `controls` for their positions. The `instruments` slot takes independently projected readings.
3. Apply each accepted pilot command in order with `commandCockpit(state, command, speedMps)` at the start of a committed step. On null, suspend and explain the rejection. Record owner changes for both pitch and roll. Yoke assist holds those axes centered and cannot fly the aircraft.
4. Run `stepCockpit` once per 50 ms. Use its drive for motion. Publish the seat only after the step. A flap detent is a selection, even when the indicator is unavailable. Battery, alternator and avionics positions are separate from supplied power.
5. Call `releaseCockpit` through the session release hook. Abort the input span before painting a pause or replacing the seat. Switches, trim and throttle persist. The pilot must explicitly resume.

## Try the alternative controls

Tab between the outside reference, instruments and nearby controls. Use Enter or Space to operate a focused control. Hold for a spring and release to center. With a control focused, B brakes, Q and E look left and right, V centers the view and P pauses.

| Focus | Actions |
| --- | --- |
| Throttle | Drag right to increase, or press + and −. Arrows change 5%, Page Up and Page Down change 10%. Home selects idle, End selects full. Press once for each step. |
| Yoke | Drag or hold arrows. Up pushes, down pulls. Left and right turn the wheel. Combine both axes. |
| Pedals | Hold left or right to steer. Brake presses both toes independently of the steering hold. |
| Trim | Up and down move the wheel by 15° per press. The number describes wheel travel. |
| Flap selector | Choose a detent, or step down to extend and up to retract. |
| Lower panel | Press to change a switch. Hold Start or Transmit, then release. |

After a local build, run `npm run test:browser -- tests/flight-cockpit.spec.ts --workers=1`. The [isolated mount](../../../../tests/flight-fixture/README.md) works with either flight preview setting. No test endpoint ships.
