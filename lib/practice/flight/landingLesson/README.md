# One more landing?

**Private simulation · Fictional aircraft and fields · Instructor review pending**

Start [Landing practice](../../../../tests/flight-fixture/README.md#fly-out-for-landings-and-come-home) at Dam, already in cruise. Watch a single reference on final. On returning to West ramp, decide whether another circuit will teach you something. Check how much fuel, time and attention you have left. You can secure here, request one full-stop circuit or return to Copper Lake. The exercise includes no flight out of Copper Lake before Dam.

## Keep the airplane

Read the [two-field chart](../crossCountry/README.md#brief-the-flight), [Trainer A limits](../../../../docs/product/flight/trainer.md) and [Copper Lake brief](../../../../docs/product/flight/copper.md). One [lesson clock](index.ts) runs at 20 intervals per simulated second. At every [change of phase](decisions.ts), keep the previous record through the last completed interval and advance only the new stage. A held input, open transmission or stale command cannot be used to authorize the next maneuver. Check what the pilot actually received, including gaps.

| Decision | What to check |
| --- | --- |
| Go again at West | [Turnaround](ground.ts) requires the verified stand before shutdown. Keep the airplane, traffic, fuel and radio settings. Start a new Ground exchange. A plan or an old readback gives no permission to taxi. |
| Leave Bravo | Complete the new crossing, run-up and stop. Request the departure you planned. [Departure](air.ts) checks the actual takeoff and climb before offering the next leg. |
| Fly the circuit | Request left closed traffic. Use climb assistance from the measured upwind. Read back Tower’s request and report the actual position, runway and intentions. A go-around invalidates the landing clearance. Check again before another final. |
| Return via Bridge | Level off west of Alder Bend. **Begin return** preserves your tuning. Check that you’re transmitting to Alder Bend Tower. Request a frequency change, read it back and [call Center](../crossCountry/homeRadio.ts) on the correct transmitter. Recalculate from the airplane’s current position. The chart’s dashed course starts at Bridge. |
| Stop at either field | The first newly verified group can trigger a [question](checks.ts). Resume at the first group still open. Moving a verified switch away and back changes the evidence even when its final position looks right. |

## Read the comparison

Recall what you saw before opening **Compare the fixed view**. The [reference](focus/geometry.ts) is the gap between the broad blocks or between the runway digits. These are visual landmarks. Neither prescribes where to land.

- On final, sample the first eligible interval up to 5 m past each station at 1, 0.5 and 0.2 NM along the extended centerline from the threshold. A late turn, go-around or missing view can leave gaps. No interpolation fills them.
- Project the reference from the [modeled left eye](../../../../docs/product/flight/flight-deck.md#one-eye-for-the-world-and-the-airplane) looking straight ahead. Omit positions outside the central view, blocked by the modeled panel or cowling, or beyond modeled visibility. Negative angles are below the nose axis. **Net** subtracts the first angle from the last and requires all three. Check pitch, bank, indicated values and assistance alongside the samples. The model cannot tell where a pilot looked, what they saw or how the reference moved between samples.
- [Workload](focus/workload.ts) keeps the first complete destination broadcast, the first nonempty copy linked to a receipt on this visit, the handoff readback and the first Tower attempt separate. Two reports called Alfa can be from different fields. A transmission alone cannot establish acceptance.
- [Comparison](focus/index.ts) keeps up to four visits and eight approaches per visit. If you retry from a stand, earlier calls and measurements are shared with the original attempt. Its angle table and completed arrival workload appear once, labeled with the source try. A diversion closes the abandoned leg when the next one starts. Restoring cruise earlier can preserve reception while leaving time to make a new copy. Compare the changed shutdown separately. To compare fresh approaches, fly them again. Stop early to review partial evidence. Restarting or leaving clears the exercise.

## Reproduce the difference

The [integrated replay](index.test.ts) follows two routes from the same start. The direct return reaches the Lake stand at interval 68,450. The longer run goes around in the additional circuit at 38,813 and stops at West again at 53,719. It reaches the Lake stand at 101,084 with about 49.42 L remaining. The comparison records the go-around even if no reference angle was available. Compare interrupted checks, a changed brake and a quiet retry from the same arrival.

The [browser exercise](../../../../tests/flight-landing-lesson.spec.ts) uses a different pilot sequence. It operates the seated radio stack, stops early on desktop and touch, flies three full stops in **Text steps** and tests a touch retry at West. On a cruise retry, the pilot can have heard a report before the checkpoint and written the first note after it. Only the first trial should show that note. Timing and fuel depend on the path actually flown. The checkpoints above are regression evidence for this model only. They are unsuitable for performance planning, skill assessment or training credit.
