# Interrupted run-up · SEC-057

A private decision exercise for [Trainer A, revision 1](../../../../docs/product/flight/trainer.md) at the fictional [Alder Bend Bravo pad](../../../../docs/product/flight/field.md). Begin from the already-running fixture. The disputed pre-start item and startup remain withheld. No aircraft procedures, departure authority, runway acceleration or readiness assessment.

## Try the decision

[The fixture](../../../../tests/flight-fixture/runup.tsx) mounts the real simulated seat beside the observation card. Keyboard users can tab to named buttons and select with Space or Enter. A step on a control or check commits 50 ms. **Run** advances continuously, even with checks open. Pause, Escape, blur or a hidden tab suspend the clock. Uncommitted changes drop, springs release and the throttle stays where it was last committed. Resume in steps.

* Compare parking handle and configuration, move the controls to their stops at idle, then record what you sampled. A stop means the simulation received a pilot input. Control freedom, the area behind and the quality of the briefing cannot be verified. The last two rows are self-reports.
* Select half demand. A local attention cue interrupts the card if Ground was audible. No transmission is simulated in reply. Defer explicitly. While interrupted, try switching avionics off and on, pausing and returning. Only the affected row should need another comparison after the display wakes.
* Watch travel and the [lagged indications](../indications/README.md). The fictional comparisons use the displayed whole rpm and psi. A lever position, an invisible target or a frozen match cannot establish an observation. Compare the hold, return to idle and make a separate comparison. Choose whether to continue the **study**.
* Try the interrupted case. It starts one tick after a full-demand input. No script changes a lever in a live attempt. Notice speed and travel even with the parking handle set. Discontinuing freezes the exercise without claiming the aircraft stopped. Compare the decision and retry.

## Compose with one aircraft clock

Use [the observation reducer](index.ts) and [the card](../../../../app/practice/flight/runup/RunupCard.tsx) in a larger host. The standalone [bench](bench.ts) is a separate clock for isolated tests only.

1. Call `beginRunup` once with a running, stationary, level, controls-centered sample. The entire ground footprint must fit inside `field.runupPad`. The pilot's exact position and heading are retained. Match the instrument tick and center to the same physical sample.
2. Send `recordRunup` the tick actually inspected, before the next physical step. If another input has superseded that sample, reject the mark. Route the six stop requests through the pilot controls. Only committed positions count. In the shared cockpit, Home then five Page Up steps select 50% on the throttle slider. Trim uses 24 detents per side.
3. After one 50 ms systems, surface and instrument step pass the matching new sample and validated full sweep to `observeRunup`. Supply intermediate changes hidden by a single snapshot through `changed` (brake, configuration, power or controls). Report assisted axes with `pilot: false`. A monotonic throttle return preserves the historical half-demand observation. A reversal reopens it.
4. Use `interruptRunup` only for a received cue. Continue sampling until an explicit pause. A missing interval or off-pad sweep suspends this exercise at its last complete sample. In a lesson the host still owns movement, route and controller decisions.
5. Call `reviewRunup` only after the learner's decision. Feed no hidden provenance, failure tags or solution state into the seat. Review checks the live support for each sample, even after a frozen gauge recovers. Any movement remains evidence after stopping.

## Repeatable observations

[Unit traces](index.test.ts) count from tick 0, parked facing true north at (880, −150) m. They also check full runs 1 m short, angled and westbound. [Browser checks](../../../../tests/flight-runup.spec.ts) use the isolated flight harness.

| Case | Tick | Expected observation |
| --- | ---: | --- |
| Held | 1–11 | Handle, configuration, two reports, six pilot stops, then centered confirmation |
| Held | 12–13 | Half demand, 856 rpm and 50 psi on the first tick. Ground cue then explicit deferral |
| Held | 111–112 | Five seconds at half demand, 1,650 rpm and 55 psi. Record tick 111. Travel 0 m |
| Held | 113–213 | Idle, then 750 rpm and 50 psi after five seconds. Record tick 212. Review has no open rows, two reports still self-reported |
| Interrupted | 1 | Full demand, pending cue, speed 0.02 m/s and 0.0005 m traveled |
| Interrupted | 40 | 0.80 m/s and 0.80 m traveled after two seconds, 2,538 rpm and 56 psi |
| Interrupted | 41–50 | Idle, then stationary at 1.00 m total. Discontinue. The cue and first movement remain in review |
| No intervention | 236–237 | Nose at north −120.152 m. Next sweep would leave the pad. Withhold that step and suspend |

The touch test adds two seconds **after** the first tick, reaching tick 41 at 0.82 m/s and 0.84 m traveled. Idle and another 0.5 s give 1.05 m total. Its `phone-retry.png` shows the decision and both retry options. The continuous test instead measures exactly two seconds from the initial input and confirms no time accrues in the background.
