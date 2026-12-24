# Return to Alder Bend

The fictional [Trainer A](../../../../docs/product/flight/trainer.md) continues from the [outbound exercise](../outboundPhase) on the same [50 ms clock](../../../../docs/product/flight/contracts.md). The examples below are software checks. All reports, geometry, assistance, radio language and limits belong to this [prepared field](../../../../docs/product/flight/field.md). Instructor review is still open.

## Connect the lesson

1. Use `startInbound(run, entry)` for a West ramp start or exhaust `prepareInboundBravo(run)` for the measured, paused Bravo example. In that example every earlier turn, note, check and control input was supplied. Discard the generator on exit. [Pilot](replay.ts) is test input only.
2. Follow `observeInbound`. Keep target geometry inside the renderer. After an airborne return plan with no unfinished Tower exchange, `canReturn` permits one deliberate `inbound` command with trial `normal`, `amended` or `occupied`. Advance one tick, pause to orient, then resume. An early plan leaves unfinished outbound goals visible. Position, fuel, the unfinished broadcast, receiver settings, notebook and old evidence carry across. Use `reviewInbound` only in stopped comparison.
3. Commit a descent note, runway identification and any position help independently. The optional position aid reports only measured proximity. The quarry window is 0.25 NM. Midfield and abeam require an actual eastbound crossing on south downwind and end 400 m beyond the crossing. [Pattern geometry](../pattern/geometry.ts) measures tracks separately from the pilot's words.
4. Keep the same pilot turn object until submission. Reception, written notes and the code in the call are separate evidence. An inbound call can omit the code in this small vocabulary. Review keeps it unresolved. A claimed code must match both a complete reception and the current issue. The amended trial changes the information after 60 s, then changes the requested reporting point 12 s after the first entry readback. A superseded note remains intact. No missing field is filled.
5. Submit at most one `observe` with the actual visible scan for the current committed targets before stepping. An in-sight report needs the single distinct assigned shape at key-down and each interval through receipt. A lost frame, ambiguous cue, stale reference or uncovered interval in a multi-step frame breaks continuity. Keep the learner's actual report. A later sighting requires a new report. Replaying a caption cannot establish visibility.

## Who does what

The pilot chooses each leg. [Assistance](guide.ts) commands the same pitch, roll, trim, power and flap model as manual flight. It can arm an upcoming turn or flare. It never calls Tower, identifies a runway, teleports the airplane or selects the next leg. Manual flight inputs cancel the active guide. A typing pause freezes time and releases held axes. Review records any leg, climb or wings-level assistance even after cancellation. Position help is separate.

At opt-in a third aircraft, N374KT, approaches from the east. The original parked aircraft and westbound departure retain their tracks. The new [straight-in](../neighbors.ts) starts at a time fixed by initial range and trial. Later pilot timing cannot move it. Measured runway occupation comes from the protective rectangle. The spoken final and exit reports have separate times.

A number-two instruction opens a sequence. For this exercise Tower waits for the learner to reach x ≥ 1,900 m on south downwind and the preceding airplane to reach x ≤ 3,700 m before releasing the base turn. A negative or unsupported sighting stays on record. Full reception of “Base at your discretion” must precede the first measured turn out of settled downwind. A clipped, missed or blocked call can be requested again. Measured vacancy can also trigger a new base instruction. Turning too soon ends the attempt unresolved. Merely arming Base has no authority effect. Neither that release nor “continue” grants landing permission.

The pilot can choose a go-around at once, including during an unheard or unfinished call. The decision closes the grant before motion, engages climb assistance and retains the actual bank, speed and position. Away from aligned final the climb targets the current course. The supported rejoin starts from a measured positive climb after an aligned go-around. A later radio report obtains a fresh assignment. Clear the old identification, keep the prior ledger and report again. A very late choice may still result in contact.

## Permission and transfer

In review, `open` means no active landing grant. `issued`, `heard` and `acknowledged` distinguish the transmission, reception and matching readback. Each circuit needs its own [Tower ledger](../arrivalRadio.ts). A disputed grant is unusable. Only an existing acknowledged grant on the same clear final can be suspended in [the pattern model](../pattern) with `available: false, disputed: true`. Restore it only on a fresh complete confirmation. Any intervening withdrawal, loss of clear traffic, unrelated instruction or ambiguous status closes it for that circuit. Contact while disputed or with an incomplete pilot call stays unresolved. A receipt at the end of the contact interval cannot authorize an earlier intersection within it.

A supported contact uses the landing instruction once. `landingSnapshot` returns the raw contact and the already committed [rollout](../parking/transfer.ts) sample. Its systems have run once. The remainder of the 50 ms step has already advanced the wheels and updated the instruments. Start the next surface step at tick + 1. A terminal limit yields no transferable wheels. Exact alignment, level wings and the contact limits of [SEC-063](../pattern) still apply. This exercise pauses at touchdown before exit, taxi or shutdown.

The bounded records stop at 320 Ground and broadcast transmissions across the lesson, 64 arrival transmissions or the 256-event flight limit. A full notebook cannot veto a go-around. Limits are reasons to review, never successful completion.

## Reproduce the measured samples

Run `npm test -- lib/practice/flight/inboundPhase --maxWorkers=1`. [Checks](inbound.test.ts) branch only from committed sessions. The columns give 20 Hz session ticks for the same supplied Bravo departure. Both pilots report negative contact. These timings are observations, never controller triggers.

| Event | Early return via bridge | Occupied runway after dam and climb |
| --- | ---: | ---: |
| Return plan | 17423 | 23933 |
| Quarry window opens | 21302 | 29553 |
| Entry received | 21518 | 29769 |
| Midfield crossing | 25868 | 34005 |
| Number two issued | 25952 | 34089 |
| Continue downwind heard | 26180 | 34317 |
| Base at pilot’s discretion heard | 27101 | 35238 |
| Settled base | 28239 | 36376 |
| First occupied, first clear | 26993, 28284 | 36438, 39479 |
| Settled final | 29317 | 37454 |
| Continue with traffic on runway heard | — | 37530 |
| Go decision, positive climb and pilot transmission | — | 38652, 38696, 38893 |
| New entry received, next midfield crossing | — | 39028, 42785 |
| Landing clearance heard and read back | 29394, 29462 | 46311, 46379 |
| Supported wheels tick | 31051 | 47968 |
| Seat east and north after remainder (m) | 644.952, −0.010 | 645.002, −0.010 |

At 34089 the preceding aircraft is already descending straight west on final. Its remaining 117.45 s give x = 650 + 35 × 117.45 = 4,760.75 m and height = 2 × 117.45 − 2.5 = 232.4 m. Its own final report starts later at 34829. The learner's go decision at (1,498.44, −0.01, 43.74) m precedes both the radio call and the other airplane's exit.

On the separate amended run Bravo replaces Alfa at 18624 and is first received at 18944. The updated instruction finishes at 21973. The aircraft passes abeam at 26383. [Tests](inbound.test.ts) interrupt the revision, ask again, submit the obsolete readback, correct it and reach a measured landing. Other branches miss a turn, leave the flare unarmed, use the wrong runway, lose sight, dispute a prior grant or go around at the contact boundary.
