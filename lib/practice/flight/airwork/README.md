# Straight climb rehearsal

SEC-062 is a private FlightRoom lesson. Only the [isolated mount](../../../../tests/flight-fixture/airwork.tsx) registers it. The [straight climb card](../../maneuvers.ts) supplies the discussion prompts. Its FAA handbook reference is about the concepts. All numerical settings and timings below are for the [fictional Trainer A](../../../../docs/product/flight/trainer.md) model. No aircraft performance or training credit is implied.

## One practice attempt

- Start over the dam in the practice area, 3,000 ft MSL, tracking north (357° magnetic in calm conditions), 45 m/s, engine running, 72 L, clean configuration, matching 29.92 pressure. The target is 3,300 ft MSL near 87 kt. The learner describes the clearing plan, reference, scan and reasons to stop before entering. There is no traffic detection, clearing turn, traffic pattern or departure clearance.
- Resume from the paused seat. The yoke applies pitch and roll pressure only while held. Releasing roll centers the input and leaves the aircraft banked. Throttle and trim latch. On a focused yoke button, ↑ and ↓ push and pull, ← and → roll, T and G step trim, = and − step throttle, P pauses. A slider accepts arrows, Page Up/Down and Home/End. Use a fresh press for each step. The separate buttons and touch tracks work during a held pressure.
- The optional trim challenge is available once the vertical speed indicator shows at least +200 ft/min, before a level-off mark, if trim is below +24. This explicit exercise change moves trim to +24 once without changing power or seizing control. Mark level-off records a pilot decision only. The pilot still manages attitude, power and trim. The estimated time to the target uses current indicated climb rate only, including indicator lag.
- Stop or Discontinue ends flying immediately. The learner can select a moment to inspect the lagged readings and a reconstructed forward sketch. Gaze is unmeasured. They can inspect the instrument history and record a self-report or uncertainty before revealing comparisons. Try again restores the initial checkpoint. No free text is copied to a retry. The preceding attempt's measured trace is available for comparison. Restart and exit use the room's discard guard.

## Timing and boundaries

The [seated view](../../../../app/practice/flight/airwork/View.tsx) announces **Loading cockpit view** until the renderer has presented the selected direction. A glance left must never announce an earlier forward horizon. With the browser clock paused, the [airwork checks](../../../../tests/flight-airwork.spec.ts) advance one frame at a time while a draw is pending. They still check the actual horizon, input release on graphics loss and the forward sketch after fallback.

Each 50 ms step advances systems, air dynamics and indications once. `Flight` is a single committed physical sample with tick, air, systems, weather, indications and controls. This exercise always uses its own prepared entrance. A future continuous departure would have to reach the area through modeled flight, check the new host's entry conditions and continue at the next tick without restoring fuel or reinitializing instruments.

The windscreen and simplified forward sketch use physical attitude. N on the sketch is true north. The instruments, scan, decision moments and comparison traces use the same lagged indications. The chart records at 2 Hz plus exact marked readings and the last supported reading. Event times in the review identify the panel visible immediately before the command was applied. The journal identifies the committed step. A speed drop of at least 1.5 kt over four seconds while the indicated climb rate is positive flags a moment for reflection. The first subsequent control change is recorded separately. This descriptive threshold is neither a flight limit nor a diagnosis.

The session suspends on model limits, a slow or high-angle-of-attack cue, leaving the local practice area, entering the closed shelf, unavailable required readings or two minutes elapsed. A rejected flight step keeps the preceding physical sample. See [the field](../../../../docs/product/flight/field.md) for geometry. Rudder stays neutral. No external data, voice, storage, scoring or course progression is involved.

## Reproducing the comparisons

Run `npm test -- lib/practice/flight/airwork` to check the following readings. [examples.ts](examples.ts) uses the same stepper as the seat. Both examples apply 0.85 throttle and 14/36 pull for ticks 1–160, then release with trim 14/24. Only the higher-nose case increases trim to 24/24 on tick 200. Both reach 3,300 ft rounded on 357°M, at different times and with different speed trends.

| Run | Tick | Elapsed s | MSL ft | IAS kt | Pitch ° | VSI ft/min |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Steady, four seconds before | 505 | 25.25 | 3256.75 | 88.19 | 7.02 | 651.8 |
| Steady | 585 | 29.25 | 3300.03 | 88.13 | 7.02 | 649.7 |
| Higher nose, four seconds before | 419 | 20.95 | 3249.27 | 82.08 | 9.52 | 845.4 |
| Higher nose | 499 | 24.95 | 3299.98 | 80.23 | 9.52 | 772.1 |

Two more runs branch from the steady profile when indicated altitude rounds to 3,270 or 3,300 ft. The next 40 ticks use −14/36 pitch demand with unchanged power and trim. After that the script centers pitch and trim and sets 0.50 throttle. Both headings remain 357°M throughout. The timing is specific to these tests. There is no universal lead distance.

| Offset | Earlier tick | MSL ft | IAS kt | VSI ft/min | Later tick | MSL ft | IAS kt | VSI ft/min |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Decision | 529 | 3269.75 | 88.17 | 651.1 | 585 | 3300.03 | 88.13 | 649.7 |
| +2 s | 569 | 3286.93 | 88.95 | 548.1 | 625 | 3317.18 | 88.91 | 546.8 |
| +5 s | 629 | 3295.03 | 88.79 | 275.1 | 685 | 3325.23 | 88.76 | 274.0 |
| +10 s | 729 | 3298.18 | 88.46 | 78.6 | 785 | 3328.31 | 88.44 | 77.8 |
| +20 s | 929 | 3301.88 | 88.06 | 21.3 | 985 | 3331.93 | 88.05 | 20.9 |

With a local production build, run `npm run test:browser -- tests/flight-airwork.spec.ts --workers=1`. The test writes desktop and touch captures under `test-results/`, including `phone-history.png` and `phone-comparison.png`. There is no airwork route or URL flag.
