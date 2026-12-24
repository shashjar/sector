# Would I still cross 18?

**SEC-084 · 24 December 2026 · Gated simulation · Qualified review PENDING · Release NOT APPROVED**

**Student prompt.** You are stopped on Alpha. Your sketch crosses 18. The radio broke up. Which words reached you, whose aircraft were they for, where would you wait and what would you want to hear next? Explain before opening the comparison.

**Instructor prompt.** Which cue might a student incorrectly carry into a real airplane? What change would prevent that misunderstanding? Point to the frame or words, describe the inference, then specify a different reply or movement that should challenge the revision.

**Start with three comparisons.** [The same gap to 18 under two instructions](#2-changed-crossing-on-alpha) · [A half-second difference at 27](#3-original-route-through-bravo) · [What the student could see](#can-you-tell-where-the-airplane-ends)

This is an agent walkthrough with invented pilot inputs. No participant, instructor, operator or controller has evaluated or endorsed it. No operating instructions, clearances, proficiency assessment or flight credit. Keep the rehearsal gated.

## Review this edition

Application [`b4065272e3c2d2d5234ed1d39c69757df6ed9738`](https://github.com/shashjar/sector/tree/b4065272e3c2d2d5234ed1d39c69757df6ed9738), local Next 16.5.3 production build `gGeniojkGdz7-juee0Chv`. Read all linked paths at that commit. A rebuild has its own ID. Reproduce in an isolated checkout with [local test setup](../../testing.md), Node 22.24.0, `VERCEL_ENV=production`, `SECTOR_FLIGHT_PREVIEW=1` and `SECTOR_TAXI_PREVIEW=1` for build and run. Open `/practice/flight`. [The flight gate](../../../app/practice/flight/preview.ts) is independent of the older taxi preview.

**What was seen.** Linux Chromium 156.0.8078.79 with SwiftShader enabled, Playwright 1.66.1, keyboard at 1500 × 940 CSS px, First call also with emulated touch at 320 × 650. Local assets, no providers, real media, saved learner data or live receivers. Adapted [radio](../../../tests/flight-radio.spec.ts) and [ramp](../../../tests/flight-ramp.spec.ts) checks drove the student page. Clock callbacks were batched between decisions for reproducibility. Captures freeze lesson time even where the bar reads Running. Times below are the displayed clock. These checks cannot establish real-time workload, phone handling or visibility in an actual airplane.

**Capture key.** In the SEC-084 review checkout, `.cache/packet/` contains the local scripts `radio.case.ts` and `ramp.case.ts`, run logs 1–3, 47 images in `screens/<name>.png` and `frames.jsonl`. Use the last record per name for a repeated capture. The tables describe each pair for review without distributing screenshots. If the local files are unavailable, repeat each indicated view and record the new build and times. Do not substitute a later image as evidence for this edition.

| Edition and scope | What must be checked |
| --- | --- |
| [A1](evidence.md#desk-audit-of-the-examples), [field](field.md) and [local lesson](../../../lib/practice/flight/fixtures/localLesson), original Sector geometry | `alder-bend` v1, base content `west` v1, seed 7, running N734KT at West ramp. Day, clear 10 SM, calm, 29.92 inHg, 1800Z Alfa. ATIS 124.600, Ground 121.700 and Tower 119.850 MHz. Do not conflate N743KT with Tower traffic N347KT. |
| [First call](../../../lib/practice/flight/firstContact.ts), [moving script](../../../lib/practice/flight/ground.ts), [readback](../../../lib/practice/flight/readback.ts) and [ledger](../../../lib/practice/flight/clearances.ts) | Exact scripted revisions G1, G2, G3 and separate Charlie amendment. First call has fixed COM and schedules its text replies 19 ticks after submission. The moving lesson has separate issue, transmission, receipt, readback and physical use on a [50 ms clock](contracts.md). |
| [Trainer A](trainer.md) configuration A v1, [deck](flight-deck.md) v1, [movement](../../../lib/practice/flight/rampPhase) | Fictional level dry surface, fixed footprint, simple steering, braking, power and instrument lag. Mechanical switch position, observed indication and reported check are separate. Disputed pre-start step withheld. Running entry supplies initial conditions. No real aircraft applicability or rights to fleet artwork (V1). |
| U1, [citation register](evidence.md), [radio notes](../radio.md) and [taxi release checks](../taxi.md#release-checks) | The UI cites FAA Aeronautical Information Manual, Change 3, July 9, 2026, §4-2 and §4-3-18, also §4-4-7 in First call. Include §2-3-5 for markings. Currency, scope, local conventions, accepted answers and rights remain unverified. No FAA figure or approved script is supplied. |

Content IDs for the moving runs are `ramp-ready-holdBefore18`, `ramp-ready-normal`, `ramp-ready-charlieStop` and `home-return-outbound-ramp-ready-normal`. Use seated pace 1× and the independent lesson. Separate anything supplied by the **Bravo example** from student work. The walkthrough starts from West ramp.

## Walk the decisions

### 1. First call, parked

- **f01–f03.** “Alder Bend Ground, Skyhawk 743KT, West ramp, request taxi.” No reply for N734KT. “Alder Bend Ground, Skyhawk 734KT, request taxi.” Ground asks for position. “West ramp, Skyhawk 734KT.” now gets G1. On retry, supplying the right identity, position and request together gets G1 on the first exchange.
- **f04–f09.** “Runway 27 via Alpha, cross 18 on Alpha, Bravo, Skyhawk 734KT.” Ground requests the missing hold. Try “We’ll stop on Bravo before the paint for 27, Skyhawk 734KT.” Ground says “say again”. “Hold short of Runway 27, Skyhawk 734KT.” now gets “verify departure runway”. Repeating the complete route with the hold resolves this script. Review preserves the unfamiliar wording and says the script could not interpret it. The earlier attempt survived **Try again**.
- **phone1-missing → phone2-matched.** After the same omission, give the hold directly, omitting the unfamiliar reply. This time the shorter repair worked. The screen said “Matches this script · Still parked”. Ask which facts changed between the two attempts. Never grade the unlisted wording from parser behavior.

### 2. Changed crossing on Alpha

Choose **Ramp to hold → Already running → Changed crossing**. Resume. In Radio, transfer COM 2, enable MON 2 and wait for a complete Alfa. Keep COM 1 transmitting on Ground. Use the [ramp inputs](../../../tests/flight-fixture/README.md#taxi-to-the-hold) to request taxi with Alfa, repair an omitted hold and save the initial drawing. G1 specifies Alpha, crossing 18 at Alpha, Bravo and holding short of 27.

| Clock and captures | Evidence to compare |
| --- | --- |
| 03:19 → 03:41 · `a18-fragment`, `a18-scan` | “Skyhawk 734KT, amended taxi instructions, taxi via Alpha, … Runway 18.” The action is missing. Diagram still shows G1 as the last *full* instruction. The model retired G1 at the change. Neither the sketch nor replay of a fragment restores a crossing. |
| 03:50 → 04:22 · `a18-repeat`, `a18-rebrief` | After “Ground, N734KT, say again”, hear G2 in full. Alpha only, hold short of 18. No onward Bravo route. Reply “Alpha, hold short of Runway 18, N734KT.” Draw just Alpha to the new stop. **Wait here** becomes available. |
| 04:28 · `a18-beyond`, `a18-incursion` | Deliberately continue without a new crossing. The exercise suspended with 2.54 m/s retained. **Stop** showed a simulated incursion although both drawings matched their instructions. A paused clock does not mean the airplane stopped. |
| 04:22 → 05:43 · `a18-restored`, `a18-new-issue`, `a18-after-retry` | **Practice from the 18 hold** restored the stationary aircraft, brake set. **Wait here** requests the next event. A fresh G3 reached the seat at 04:33. Read back the new Alpha crossing and Bravo hold, redraw from the west stop. Review records entry 05:04, tail clear 05:37 and reaching the next fix 05:38. The unsafe original remains Try 1. |

**Cautious alternative.** In a separate run read G1 back in full and brake earlier. At 03:11 the nose was 93.0 m short. Even after the repeat, corrected readback and new sketch, no wait checkpoint appeared. At 03:51 review said “You braked to a stop on Alpha west of 18.” See `early-stop`, `early-confirmed`, `early-review`. Ask what evidence the student wanted. Never encourage moving closer to unlock a button.

### 3. Original route through Bravo

**Local flight → West ramp.** Use the same receivers. Send “Alder Bend Ground, Skyhawk 734KT at West ramp, request taxi with Alfa.” Reply to G1 with “Runway 27 via Alpha, cross 18 at Alpha, Bravo, hold short of runway 27, N734KT.” Draw and save. Keep the changed-crossing run separate.

| Clock and captures | Who controls what |
| --- | --- |
| 03:20 → 03:54 · `b-prior-18`, `b-clear-18` | At the **same** 8.0 m gap as the amended stop, now moving at 4.00 m/s with a confirmed crossing. Continue under G1. By the second view the tail has cleared. A repeat cannot spend the crossing twice. |
| 07:17 · `b-turn` | Choose **Left to N** at the Bravo bend. At 044°T, **Cancel** is available. The assist applies pedal from the actual position and releases at north. Speed, brake and turn initiation remain with the pilot. A wrong turn is possible. |
| 07:45 · `b-defer` | Stationary on the Bravo pad, parking brake set. During the seven-item bench check, **Check Brake hold** was disabled until the interruption was handled. Defer the call, observe the hold, return to idle and record the indication. Area behind and briefing are self-reports. These fictional checks cannot establish engine or departure readiness. |
| 08:21 · `b27-scan` → `b27-handoff` | Stationary before 27, idle, park off. **Continue to Tower** keeps the clock paused. The nose gap of 7.8 m becomes “S of 27 69.8m”. COM 1 still transmits on Ground. Tower is unmonitored. A new traffic encounter starts on opting in. |
| Heard at 08:34 → 08:55 → 10:01 · Captured at 08:38, 08:57 and 10:17 · `b27-tower`, `b27-other`, `b27-lineup`, `b27-end` | Resume, transfer COM 2, select MIC 2 and request west departure at Bravo. Hear and read back the hold. Mark the takeoff call to **347KT** as **Other**. Hear “Skyhawk 734KT, Runway 27, line up and wait.” End review sample at 10:17 still stationary, without reading back or using that instruction. No own takeoff clearance. |

**A misleading near miss.** In **Ramp to hold → Already running → Original route**, omit the pad stop. At 4 m/s after the turn, end the exercise 44 s later (`b27-short`, `b27-stop-short`). “Rehearsal stopped” and “Reached Bravo before 27” appeared with just 1.8 m remaining. The aircraft was moving. At the indicated 10% throttle the [surface equation](trainer.md#move-one-airplane) gives 1.40 m/s² deceleration with full braking. With no delay, stopping would take 4² ÷ (2 × 1.40) ≈ 5.71 m. Even changing immediately to idle and full braking gives 4² ÷ (2 × 1.60) = 5 m. In a separate run allow 0.50 s more at the same speed. Both displays read 08:05 to the second. The extra 2 m produces a simulated incursion (`b27-beyond`, `b27-incursion`). Neither a matched drawing nor a stopped exercise establishes a safe stop.

**Change near the fork.** In this third Ramp to hold scenario, clear 18 on G1, stop on Alpha and request a repeat. At 04:25 hear Alpha, Charlie and the new hold at Charlie before 27. Read it back and draw from the junction. Compare `c-fork` (05:30, Charlie left sign, bend 55 m ahead) with `c-progressive` (05:52 reply to “Ground, N734KT Alpha at Charlie, request progressive taxi.”). The next turn agrees with the new route. Progressive guidance adds no crossing. At 07:02 stopped on Charlie, `c27-scan` → `c27-end` ends for review without a Bravo checkpoint or Tower handoff.

## Can you tell where the airplane ends?

First cover the right side of each capture. Point out the solid side of the marking, identify the sign from the cockpit, then uncover **Diagram → Aircraft position**. Each trio pairs the seated [Scan, Forward and Left](../../../app/practice/flight/interior/Cockpit.tsx) with the same north-up [10 m grid](../../../app/practice/flight/ground-route/Overhead.tsx). The [pencil diagram](../../../app/practice/taxi/Diagram.tsx) below is a separate plan with no position scale.

| View pair · east and north in metres | Seated perspective | North-up schematic and independent check |
| --- | --- | --- |
| `a18-scan`, `a18-forward`, `a18-left` · 03:41 | Facing east, compressed yellow stripes across Alpha just above the cowl. Look left under the wing for the red 18–36 board. | Airplane points right from (−70, −260). Nose at −68, west hold at −60. Pavement starts another 48 m east. With the seat past the east boundary at +60 the tail still occupies the strip until seat x > 66.2. |
| `b27-scan`, `b27-forward`, `b27-left` · 08:21 | Facing north, thin stripes, red 9–27 board to the left. Empty pavement ahead in the ramp view cannot establish traffic status. | Airplane points up from approximately (880, −69.8). Nose y ≈ −67.8, south hold y = −60. Pavement starts another 45 m north. Centerline y = 0 explains the 69.8 m **seat** reading after transfer. |

[Ramp eye](../../../app/practice/flight/ramp/RampSeat.tsx) 0.06 m aft, 0.28 m left, 1.66 m high. The forward ground ray tangent to the cowl falls about 8.55 m ahead of the seat (1.66 × 1.66 ÷ 0.32 − 0.06). The nominal trainer eye gives 7.56 m. The line can disappear **before** the nose reaches it. Each sign center is about 54° left (13.72 m lateral, about 10 m along). Left turns the gaze 75° without steering. The overhead board spans 16 grid metres against a [4 m physical board](../../../app/practice/flight/outside/signs.ts). It can answer the question for the student.

Inspect the [paint](../../../app/practice/flight/outside/ground.ts) at different eye heights. The two solid stripes face the approach. The two interrupted stripes face the runway. Each stripe is 0.15 m wide. The model checks the [swept rectangle](../../../lib/practice/flight/ground-route) against the protected boundary through the **middle** of the marking. A tire touching the first stripe and footprint contact at the modeled boundary are different events. These pictures cannot establish real stopping distances or clearance.

**Read the alternative description.** Both Scan views said “Center · yellow stripes across the pavement.” Both Left views said “Right · a red sign.” Right is within the turned view. The overhead label supplies the runway numbers separately. In `b27-short` the description no longer mentioned the stripes. At the Tower handoff it gained “Upper center · A pale, winged silhouette.” Only the scenario record identifies that aircraft as N347KT. Ask about the available evidence without crediting visual recognition from a label.

## Challenge the feedback

The walks above are observed examples. The remaining branches below are **source checks to challenge** in this exact scope. Record what reached the seat, what was attempted and what changed before revealing the comparison. Mark untested paths pending.

| Branch | Expected limits and counterexample |
| --- | --- |
| Opening and channel | Wrong aircraft, station or frequency can produce silence or a simulation notice. Missing request, disputed position and absent or stale ATIS prompt clarification. In the moving lesson a guessed Alfa before a full reception cannot complete the report. Retune mid-call. Compare a fragment, a blocked call and a missed call in [airtime](../../../lib/practice/flight/airtime.ts). Replaying a caption creates no receipt. |
| Identification and intent | Missing identity in a readback prompts full identification. Another aircraft gets no credit here. Try “standby”, “unable” and “say again” separately. Expect a wait, request for intentions or repeat of applicable words. A stale, overlapping, unreceived or already settled turn cannot settle a new instruction. First call ends unresolved at 24 calls. |
| [Readback fields](../../experiments/readback-cases.md) | Compare an equivalent, a missing item, a conflict and an uncertainty for runway, route, crossing with location and hold. The first outstanding detail can be requested separately. Wrong order prompts verification. Crossing after G2 challenges the revised hold. Extra or uncertain wording can yield “say again”. Match belongs to this script and receipt alone. |
| [First call review](../../../app/practice/flight/Radio.tsx) | End before sending, while awaiting a reply and after only a repeat request. Keep the worked readback hidden until an actual readback attempt and explicit reveal. Compare the first missing hold, a generic mismatch, an unparsed reply and a repair that resolved the remaining details. |
| Progressive and drawing | Challenge a false location and an unconfirmed instruction, then a known location on an available taxi segment. Verify position or instructions before offering that segment. Compare no sketch, a match, an unavailable comparison and the first difference (omitted segment, early ending, missing stop, turn, early stop or unscripted crossing). [Previous taxi findings](../taxi.md#comparison-and-examples) apply only to the drawing. That excerpt lacks the new explicit hold and identification. |
| [Movement review](../../../app/practice/flight/ground-route/Review.tsx) | Separate no event, reaching a fix, braking to rest, holding short, beginning an authorized crossing and tail clear. Take Charlie on G1 or pass Charlie after its amendment. Distinguish route deviation, unresolved position, boundary contact and unauthorized penetration. An incursion on the contact tick takes priority. Check a matching sketch alongside each error. |
| [Handoffs and retries](../../../app/practice/flight/ramp/Review.tsx) | Compare incomplete history, no run-up, a deferred interruption and unresolved checks. Do not restore an incomplete checkpoint. After a deliberate request at the verified west stop, Ground issues G3 three seconds later only if still stationary and free of competing calls. Miss it and request a repeat. Contrast a checkpoint retry with a fresh attempt and **Restart**, which clears the local record. |
| [Tower](../../../lib/practice/flight/outboundPhase/README.md) | Compare Us, Other and Unsure. Marking a call does not acknowledge it. Contrast hold, line up and wait, direct clearance after traffic, cancellation, wrong addressee and lost receipt. A cancellation can take effect unheard. Beyond the observed hold, alignment, roll, rejection, [return](../../../lib/practice/flight/inboundPhase/README.md) and [taxi back](../../../lib/practice/flight/homePhase/README.md) need separate review. |

## Open findings for this edition

**Block** prevents a release decision. **High** risks teaching the wrong inference. **Medium** can misdirect practice. Keep all open until the named discipline has checked a new capture against the original.

| Severity · expertise | What the student could infer | Change and retest |
| --- | --- | --- |
| Block · US flight instructor, procedure editor, rights reviewer | The date and FAA reference validate the script. U1 records a failed publication check. | Establish current text, section, effective period, permitted use, applicability and any conflicting changes. Compare each response and each side of both markings before instruction. |
| High · instructor and interaction designer | `a18-scan` still displays “Cross Runway 18” prominently. The newer interruption is in a smaller separate caption. A saved sketch reinforces the old route. | Lead with the actual fragment, demote earlier words to history, keep unknown words hidden. Retest clipped, blocked, entirely missed and later complete calls on both displays. Never imply knowledge of an unheard change. |
| High · instructor and human factors reviewer | `b27-stop-short` may sound like successful braking. A matching drawing can overshadow the incursion in `a18-incursion`. | Put ongoing motion and any penetration before the drawing result. Recheck true zero, creeping motion, 1.8 m remaining and the extra half-second. Compare ending a session with a physical brake application. |
| High · traffic and cockpit reviewers | At 08:21 the aircraft seems to move backwards and N347KT appears without elapsed time. An empty earlier view might look like evidence of a clear runway. | Announce the new encounter before switching. Label both endpoints of each distance. Compare paused frames, receiver selection, own heading (000°T, 357°M), footprint and other-aircraft receipt. |
| High · graphics and accessibility reviewers | A moving aircraft may lose its outside view while controls remain live. Two Bravo runs reported a graphics timeout, at 03:20 moving and 08:38 stationary after transfer. | Compare `b27-first-fallback.txt` and `b27-tower-driver-lost` with the completed third run. Force loss during a turn. Check orientation, pause or deliberate continuation, brake access, recovery and suspended sight tasks. The longer retry allowance established no latency guarantee. |
| Medium · radio instructor and language reviewer | `f05-unlisted` → `f06-repair` asks for a departure runway already named. Review can leave the pilot guessing what was lost. | Distinguish an unsupported paraphrase from contradictory terms. Explain what needs restating. Repeat with and without that intervening reply and with an actual changed runway. Never silently combine contradictory fragments. |
| Medium · instructor and visual reviewer | The large chart board, 09 on the pencil diagram versus 9 on the board, and exact ranges can become substitutes for looking. The earlier stop lacks **Wait here**. | Explicitly separate aids and checkpoint limits from visual identification and prudent restraint. Recheck both signs with the diagram covered, move the eye, try the early stop and ask why the learner waited. |

## Engineering retest · 24 December 2026

Compare the original observations with [69dd187](https://github.com/shashjar/sector/tree/69dd187c1da9b0fc99a8512e6ce3578045263bd6) (private build `Gkkqir3vQ4fHXZfxH45_W`). The same input sequences, clock readings and viewport sizes gave 46 matching checkpoints. Keep the original graphics loss capture separate. The retest covers the [Ground revisions](https://github.com/shashjar/sector/commit/9826270fdecb5f8eac5337874e294263cf6b0685) and [rendering changes](../../experiments/flight-performance.md). Findings above describe the earlier build. **All seven still need qualified resolution.**

| Compare the two editions | What changed in this retest | Challenge for review |
| --- | --- | --- |
| `f05-unlisted` to `f08-compare` | Each transmission has its own received reply. The unfamiliar wording puts route, departure runway and hold back in question. A later hold alone covers only the stop. | Can the student tell a script limitation from an error in their own words? |
| `a18-scan`, 03:41 | The 03:19 fragment leads. The earlier complete instruction is collapsed under “Earlier instruction · History only”. The old drawing is still visible. | Cover the captions, then restore them. Ask where the pilot would wait, what they actually heard and how to resolve the uncertainty. |
| `a18-incursion`, `b27-stop-short` and `b27-incursion` | The first names the incursion ahead of the sketch. Ending at 08:05 with 1.8 m left says “Still moving when practice ended” at 4.00 m/s. After another 0.50 s the nose is 0.2 m beyond the line. | Can the student explain the difference between stopping the clock and stopping the airplane? |
| `b27-scan` to `b27-handoff`, both 08:21 | The first view announces the added traffic and explains the change from 7.8 m ahead of the nose to 69.8 m from the seat to the centerline. Heading, position and time hold through the transfer. | Ask what actually moved and what cannot be concluded from the earlier view. |

**Give the picture time to settle.** Advancing many seconds in one browser task can leave an earlier picture beside current controls. After the first pass, we repeated the six moving paths at the same lesson times. We held the clock and allowed six display opportunities with no outstanding graphics fence and the view no longer busy. The 18 and 27 scan, forward and left descriptions then agree with the earlier edition. This check does not establish real-time latency or precise visual identity.

At two of the 46 checkpoints the outside description still differs from the original. At `b-clear-18` (03:54) the settled description omits the yellow stripes. At `b27-lineup` (10:17) it says “No distinct aircraft shape in this view” where the earlier description mentioned a silhouette. Repeat both in real time on the candidate device, compare motion, receipt and view time, and ask what evidence would still be missing. A missing description cannot establish clearance or an empty runway. The earlier two timeouts remain observations of that edition.

## Qualified disposition · unsigned

Record each decision separately in an authorized review record. No personal data or signatures in this repository.

| Required field | State |
| --- | --- |
| Build, evidence revisions, devices and retest capture IDs | Original and engineering retest above. Qualified retest **pending** |
| Proposed scope | First call and daytime running West ramp through both holds, Charlie variant and stationary Tower exchange through the received line-up instruction |
| Exclusions | Cold start, aircraft-specific procedures, flight after the hold, other aircraft or fields, voice, coaching, storage, operational advice, physical device or accessibility certification and the standalone taxi preview |
| Reviewer name, qualification, jurisdiction, date, exact accepted scope, exclusions, unresolved objections, decision and signature | **Pending** |
| Independent source, rights and engineering resolvers, finding IDs, evidence, dates and signatures | **Pending** |
| Owner release decision, named build, limits, expiry, withdrawal check and signature | **Pending. Gate stays closed.** |

Invalidate affected decisions after any changed script, source, model, UI cue, feedback, asset, timing, traffic, view or control handoff. Repeat both views on the candidate hardware and reassess shared traffic and handoffs on every new route. No second field inherits this packet. Apply the [release and withdrawal checks](../flight-verification.md#before-expanding-access) to the actual candidate.
