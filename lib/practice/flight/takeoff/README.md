# Departure decisions on 27

**Private simulation · SEC-060** · Fictional [Alder Bend](../../../../docs/product/flight/field.md) and [Trainer A revision 1](../../../../docs/product/flight/trainer.md#move-one-airplane). The [isolated mount](../../../../tests/flight-fixture/takeoff.tsx) has no production route. No performance, procedural, radio or separation claims. [Instructor review](../../../../docs/product/flight-verification.md) remains open.

## Take a seat

The supplied snapshot is already lined up at (860, 0), 270° true. The seat is 1760 m from the far end and the nose 1758 m away. Check the last received call before moving. Stay stopped holds idle and brakes for four seconds. Begin roll requests full power. Each choice advances a bounded interval, then pauses. Read the indications and prior readings. Switch between Forward and Panel without advancing time. Steering stays centered in this drill.

- **A** · Calm. Roll with the yoke centered until the clock reads 00:17. Choose Rotate, then Keep pull. The mains release at 18.90 s. Try full pull for the next four five-second intervals. Retry and center immediately after release to see recontact.
- **B** · Same start. Compare the throttle request, lever travel and RPM at 4, 8 and 12 s. Reject at 12 s. After two seconds, a supplied Tower caption arrives while speed is still 6.4 m/s. Finish braking continues the latched idle and full brakes to a measured stop. Review compares against continued demand and full pull from the same decision.
- **C** · Line up and wait only. Compare staying stopped with rolling. The first displacement freezes the exercise for an explicit rejection. Time suspension alone leaves the measured speed at 0.09 m/s.
- **D** · Direct 5 m/s headwind. Roll to 14 s, then rotate. Check that airspeed and ground speed differ without a position or velocity jump.

The letters select fixed scenarios. The decision times, inputs and 25% throttle travel limit after 4 s in B are authored test conditions. No real rotation speed, malfunction model or reject threshold is implied.

## One committed sample

Call `startTakeoff` with consistent stopped motion, systems, indications and prepared weather. Use clear daylight, at least the fixture's 10 SM visibility, matched 29.92 inHg and calm or steady direct headwind. The [clock](../session) calls `stepTakeoff` once per 50 ms interval. Supply physical controls and controller evidence separately.

1. Resolve withdrawals and delivered authority first. A moving host passes the canonical [Tower instruction](../clearances.ts) with current availability from [departureAuthority](../departureRadio.ts), plus other traffic. On first displacement, record permission, configuration and occupancy independently. The host consumes the roll once and watches for later conflicts. The private exercise starts after a supplied prior exchange, with COM 2 tuned continuously and no moving traffic or new grants.
2. Apply the actual lever setting to [systems](../systems/README.md). Delivered drive moves the [surface](../surface/README.md) model. Indicated RPM follows the [instrument lag](../indications/README.md). Check the full swept rectangle. `crossed18` records any surface overlap with the protected area, including a touch. It conveys no taxi permission. A stopped or unsupported run cannot start rolling again.
3. Use the trainer's start-speed rotation rule. At the first supported mains release, initialize [air motion](../dynamics/README.md) at zero height and vertical speed. Keep the same horizontal ground velocity, heading, pitch, stores and tick. Only the next tick advances air motion. For an unsupported step retain the last supported world. A fractional recontact includes the attempted intersection for review. There is no bounce or rollout.
4. `climbSnapshot` requires an authorized, configured departure with known clear traffic at first motion and current positive height and vertical speed. It returns the current air, controls, weather, indications and systems together. The host owns subsequent navigation, live traffic checks and practice-area entry. An elapsed interval alone cannot establish a climb.

## Independent checks

Run `npm test -- lib/practice/flight/takeoff --maxWorkers=1`, then build and run `npm run test:browser -- tests/flight-takeoff.spec.ts`. Bench tolerances follow the [trainer checks](../../../../docs/product/flight/trainer.md#reproduce-the-checks). The wind replay also agrees exactly after a 100 s pause at tick 322 and retry across different frame schedules.

| Case | Step | Ground m/s | Nose distance to far end, m | Observation |
| --- | ---: | ---: | ---: | --- |
| A release | 378 | 34.02 | 1436.511 | Pitch 9°, lift/weight 1.000188 |
| D release | 323 | 29.07 | 1523.25975 | 34.07 m/s through the air |
| A unrotated, reject after 20 s | 850 | 0 | 993 | 360 m roll plus 405 m braking |
| B decision at 12 s | 240 | 9.6 | 1676.4 | Lever 25%, indicated RPM rounds to 1200 |
| B reject at 12 s | 360 | 0 | 1647.6 | 28.8 m braking |
| B reject at 80 s | 1975 | 0 | 48.75 | 281.25 m braking |
| B continue | 1810 | 33.15 | −1.5375 | First sampled nose overrun |

In B, 4 s at 1.8 m/s² yields 7.2 m/s over 14.4 m. Thereafter acceleration is 0.3 m/s². At 12 s the trainer has traveled 81.6 m. Full braking from idle takes another 9.6² / 3.2 m. At 82 s it reaches 30.6 m/s with only 269.4 m ahead, less than the modeled 292.6125 m needed. Rejection there also crosses the end. The signed distance describes the nose, with no off-pavement physics.

In A, ease to 65% pull at release, apply full pull over the next two intervals, then center. After 20 s aloft the trainer is descending at 0.889 m/s while the lagged VSI still indicates +54 ft/min. Review compares measured and indicated trends. No climb handoff is available.
