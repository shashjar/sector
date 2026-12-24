# Fly a left pattern at Alder Bend

**SEC-063 · Trainer A · Private rehearsal.** [Field](../fixtures/localLesson/field.ts) · [Dynamics and limits](../dynamics/README.md) · [Time and evidence](../../../../docs/product/flight/contracts.md) · [Return after a go-around](../../../../docs/product/chair-flight.md#the-continuous-flight)

Use the leg names from [the pattern drawing](../../lesson.ts) with **fictional** left traffic for 27. Local meters east, north and above the field. The threshold is at (900, 0), 100 ft MSL. Entry altitude is 1,100 ft MSL. These cases use calm, clear daylight and 29.92 inHg. No aircraft-specific procedures, operational timings, grade or solo recommendation. Instructor review remains open.

## Fly the examples

The [private mount](../../../../tests/flight-fixture/pattern.tsx) pauses after each pilot-selected stroke. Forward time centers the yoke. A bank applies full roll for 1 s, neutral, then opposite roll for 1 s. Neither the bank nor the throttle seeks a course or height. An observation can interrupt the stroke. Finish turn flies only the unspent inputs. A go-around instead changes power and pull with the measured bank intact.

For A, choose Right bank, advance 50 s, Descend, advance 40 s, Left bank, advance 40 s, Left bank, advance 50.5 s, then Flare. Descend itself occupies 10 s. Report your own runway identification before contact. For the transfer checks use 27. Each input runs 50 ms steps through [systems](../systems/README.md), motion and lagged instruments.

| A · First measured event | Time (s) | East (m) | North (m) | Height (m) |
| --- | ---: | ---: | ---: | ---: |
| Settling on downwind | 7.75 | −886.80 | −1860.61 | 301.51 |
| Midfield | 35.45 | 0.32 | −1868.18 | 301.62 |
| Abeam threshold | 63.65 | 900.43 | −1875.87 | 294.45 |
| Base | 122.95 | 2623.31 | −1595.16 | 186.44 |
| Final | 178.15 | 2334.61 | 0.057 | 87.37 |
| Flare input | 228.90 | 711.65 | 0.072 | 2.68 |
| First contact | 231.13597 | 643.26 | 0.072 | 0 |

For a separate numerical check at 20° flaps use lift/weight = V² × (pitch − path + 8) / 16200. Set lift/weight = cos(path) and zero acceleration and pitch rate for the initial level and −3° settings. Then use the old velocities and rates for each simultaneous Euler step. This gives x = 643.256927 m, y = 0.072233 m, contact 0.035970284 s into tick 4623 and 70.580877 L. Even changing the arithmetic order can produce 269.9999999999999°T instead of 270°T. Only the original measured state can be tested for transfer.

[Geometry](geometry.ts) uses true track from the horizontal ground vector. A settled leg is within 5° of level bank and 15° of the corresponding track. Midfield and abeam require actual eastbound crossings south of the strip. From (0, −1852) the bearing to 27 is atan2(900, 1852) = 25.92°T. North-side downwind and crossing north of the extended pavement after base are recorded separately. Waiting 5 s longer on base leaves over 150 m of lateral error. The reporting windows are local exercise conventions.

| Comparison | Physical result |
| --- | --- |
| B · Advance 20 s then Flare | At 32 m/s on a −3° path, expect 20 × 32 × sin(3°) = 33.50 m lost before flare. First contact at x = 650.000009 m. |
| B · Wait another second then go around | Contact during the go-around at 21.49 s. Neither a climb nor a rollout transfer. |
| C · Continue straight | At 11.46 s the field plane is reached 39.64 m short, 48 m north, sink 3.14 m/s. Unsupported. |
| D · Select 10 s, Go around, Keep pull | Withdrawal interrupts at 8 s and 22.56 m. At 10 s height is 20.75 m, vertical velocity +14 ft/min and indication −241 ft/min. At 18 s the airplane is climbing at (768.35, 0, 28.12) m. |
| E · Same inputs as B | “Continue” supplies no landing clearance. Aligned contact cannot pass. |
| F · Right bank | Eastbound on the wrong side. No left downwind report. |

## Connect one approach

- Start with a trusted committed `Flight`. Call `supply` for changed observations while paused and pass the active `Conditions` into each `stepPattern`. This exercise accepts the canonical 27 landing instruction only with current availability, clear traffic and a measured final. A host must derive availability from [arrivalAuthority](../arrivalRadio.ts), manage its ledger, consume or retire the instruction once and supply fresh observations. The isolated cases instead supply fixed updates, including A at 188.4 s. No radio or traffic actors run here.
- `identify` is a learner report. It cannot grant permission. A missed or withdrawn instruction stays unusable. Going around closes landing authority before evaluating movement, even on the contact step. For another circuit pass `climbSnapshot` into `startPattern` with fresh conditions. Reuse the exact flight at tick N, including stored energy, indications and controls, then advance at N+1. D ends at tick 360. No return to final is implied.
- Stop on any terminal result. `flight` retains the last complete airborne step. Only `touchdown` supplies a transferable split step. The physical limits include exact westbound alignment, zero drift and level wings. Require the entire aligned footprint strictly inside the strip. A's fixed entry angle and timing were calibrated to hit exact 270°T with these equations. Slight timing or numerical changes can block transfer. No heading or position is rounded for acceptance.
- A reaches tick 4623 at air fraction 0.719405679, ground vector (−29.021920, 0, −0.928556) m/s and 70.580877 L remaining. Use `priorIndications` at tick 4622, the **already advanced** systems, delivered drive and start-of-step flaps. Integrate only 0.014029716 s on the surface. With no braking the seat reaches x = 642.849758 m. Update indications once for tick 4623. B uses unrounded equilibrium settings and leaves 0.000000178 s of tick 440, just before the boundary crossed by the rounded [reference flare](../../../../docs/product/flight/trainer.md#reproduce-the-checks).

Run `npm test -- lib/practice/flight/pattern --maxWorkers=1`. After a local preview build, `npm run test:browser -- tests/flight-pattern.spec.ts --workers=1` captures the desktop circuit and phone decisions in the test output directory. The exercise has no route, persistent record or external dependency.
