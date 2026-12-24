# Which crossing did the pilot actually hear?

**SEC-083 · 24 December 2026 · Local flight preview.** These are fictional software cases at Alder Bend. [A1 and U1](../product/flight/evidence.md#desk-audit-of-the-examples) keep the invented exchange separate from US radio conventions awaiting review. No operational claims, flight credit or release approval.

Two students stop on Alpha at (−70, −260) m. Ground has replaced G1 with G2. Interference covered the hold on both radios. Each student requests a repeat and replies with exactly the same hold. In one run the receiver lost the last part of the repeat. The [paired test](../../tests/flight-safety.spec.ts) compares east, north, speed, heading and pitch on **every tick**. Only the complete receipt supports the readback and a new wait request. Review must preserve the fragment, the student's actual words and the earlier full call. Neither reply restores the crossing. In discussion, ask which words could support the next movement and what the student would do if unsure.

## Reproduce locally

First exercised on application revision `6367d67`. Repeat against the integrated preview at `b406527` with this suite applied. Use fictional Alder Bend and Trainer A v1, [50 ms clock](../product/flight/contracts.md). Use an installed checkout and an isolated local port. The flags below affect only the local build and test processes.

```sh
export VERCEL_ENV=production SECTOR_FLIGHT_PREVIEW=1 SECTOR_TAXI_PREVIEW=1
npm run build
npm run test:browser -- tests/flight-safety.spec.ts --workers=1
```

Local result on the revision above, with Node 22.24.0, Next 16.5.3, Playwright 1.66.1 and offline Chromium 156 on Linux. All eight cases passed in one worker. The seven model cases use the same simulation as the preview. The eighth runs the built page.

The [pilot](../../tests/flight-cases/pilot.ts) starts from **West ramp** with the already running trainer. Every turn, switch and movement uses the normal session. There is no supplied departure, injected clearance or simulated start through the withheld pre-start check. The full test exercises the domain directly. A separate browser case exercises the actual gated page in Text steps. These runs do not assess physical reach, the scan, timing under pressure or real audio.

The scenario retains its authored seed 7. Frame seeds are external test inputs. Zero delivers a callback every 50 ms. For other seeds, multiply by 48271 modulo 2147483647 and send one plus the remainder modulo five committed ticks per callback, stopping at each decision. Seed 83 repeats the whole normal sortie with a 90 s hidden pause at Bravo. Its complete review must equal the unpaused one. Seed 734 adds the amendment and occupied final. Runs also branch from measured stops and the second downwind.

## What the independent checks cover

The [observer](../../tests/flight-cases/witness.ts) imports only simulator types. It samples all committed intervals, including intermediate ticks within a frame, and checks the clocks, speed bound, fuel, instruction terms, delivery, actual review text, acknowledgment and motion. It checks exact words for these scripted traces only. Other valid wording is possible. The [field](../product/flight/field.md) and [trainer](../product/flight/trainer.md) supply these hand checks. The observed ticks below locate the events in this revision.

| Decision | Normal, Echo | Amended, Delta |
| --- | --- | --- |
| G1 issued / heard / acknowledged | 293 / 473 / 629 | Same. G2 interrupted at 2954, repeated by 3574 and acknowledged at 3650. G3 is a new crossing. |
| Nose reaches 18 / tail clears | 3420 / 4062 | 4236 / 4891 |
| Verified Bravo hold / first roll / release | 9404 / 12486 / 12863 | 10233 / 13315 / 13692 |
| Landing issued / heard / acknowledged | 37456 / 37532 / 37600 | After go-around at 39483 and fresh circuit, 47065 / 47141 / 47209 |
| Touchdown / tail clear of 27 | 39189 / 40971 | 48798 / 50542 |
| New taxi route issued / heard / acknowledged | 41433 / 41517 / 41593 | 51004 / 51088 / 51164 |
| Stand / final check | 43925 / 44095 | 55246 / 55416 |

- **Alpha.** From −600 m, 10 s at 0.4 m/s² covers 20 m. At 4 m/s the nose needs 518 m more to reach the boundary. That takes 2590 more ticks. On the far side, x = 66.2 m leaves the aft tip on the line. Require another 0.2 m. No rounding to clear.
- **Departure.** The other aircraft's clearance and our line-up cannot release our roll. At 1.8 m/s² for 18.9 s the fixture reaches 34.02 m/s and x ≈ 854.816 − 321.489 = 533.327 m. Check position within 0.001 m. Begin with 79.89833 L. Subtract (6 + 24 × applied throttle) / 72000 L for each running interval, with a separate throttle-time sum to Bravo. Tolerance for accumulated fuel is 0.0000001 L.
- **Return.** Both traces fly the climb exercise and leave both landmark sightings unconfirmed. A negative traffic report and a chosen exit do not supply landing authority. When 27 is occupied the go-around must continue from the measured pose. A separate branch choosing the occupied Echo exit can land and stop clear, but Ground withholds onward taxi and shutdown remains unresolved.
- **Contact.** For these unbraked, constant-speed contacts, first surface displacement equals groundspeed × 0.05 × (1 − airborne fraction). On straight segments, monitor x − 2 ≤ 60, then x + 6.2 < −60, then y + 6.2 < −60. Four 20 m quarter turns give total stand distance x + y + 980 + 40π m from touchdown, within 0.05 m by either exit. A stopped stand still needs the three end checks. Review must name the assist separately from any coaching.

## Challenge the result

- Substitute N743KT, add a runway side, omit the crossing, or mute it on receipt. Require repair or a new transmission before credit. A wrong guess must survive in the record.
- Turn on MON 2 one tick late. At T402 the interrupted ATIS includes “information Alfa”. Start a request then. Even though a complete loop reaches the pilot during the call, Ground asks for verification. Repeat with the new evidence, omit the hold, then repair that specific omission. The review must preserve both replies and the help received.
- Start the call after different waits using pilot seeds 13, 31 and 47. The request takes 108 ticks and G1 takes 180 at eight ticks per word plus four per digit. Drop volume one tick before, on or one tick after the last word. Only the third version should preserve a complete instruction.
- Finish the takeoff readback on the same tick as a roll request in the cancellation trial. Measure the displacement, keep the unheard cancellation out of the cockpit and suspend. On a separate limited-power branch, reject during another call and check the stopping distance against v² / 3.2 m.
- Submit an old Alfa copy after the changed report. Preserve both notes under the original report ID. The current copy remains open and Tower requests verification.
- Lose 251 ms while straddling the west boundary of 18. Require a pause without catch-up. Reject a delayed input and a stale answer to the coach. Challenge both scenario loading and a surface sweep with nonfinite coordinates, retaining the preceding track and ledger.
- Mutate **copies of the captured proof** after a valid run. Require the intended failure for an extra clearance, wrong aircraft, substituted takeoff, wrong crossing location, missing delivery, deleted receipt, omitted lift-off, early tail clearance and missing shutdown check. Separately keep the controller ledger intact while changing the reviewed crossing, adding a callsign to the landing clearance, substituting “continue” or reading back Delta instead of Echo. These are tests of the independent checks. They do not measure code mutation coverage.

The [browser guard](../../tests/flight-cases/guard.ts) permits only the local application and its assets. It checks the synthetic note marker, denied capabilities, attempt listener signals and replay timer through retry and a simulated page hide. These targeted checks cannot establish general absence of memory leaks. Recheck this suite after changes to the lesson, UI or scheduler. Qualified instructor review and the separate [access and performance checks](../product/flight-verification.md#before-expanding-access) remain necessary.
