# Sector assignments

Check [GitHub issues](https://github.com/shashjar/sector/issues) and `npm run agent:status` for ownership and eligibility. Run agent:next for dispatch order within priority. The [chair-flight proposals](../product/chair-flight.md) are grouped by workstream from SEC-031 onward. The metadata line gives priority, role, area, size, risk, published baseline and prerequisites. Update the baseline at proposal, approval, any required owner review and verified completion. The dispatcher overlays private work in progress. See [the handoff](../../PROGRESS.md) for evidence. Paths after **Own** reserve the expected writes. Read dependencies freely. All briefs use local fixtures and zero paid requests. Public reference research is allowed where specified. Keep raw data and private notes out of reports.

## SEC-001 Find a second airport for callsign evaluation
P1 | research | speech | M | low | done | -

All 76 radio examples in `scripts/speech/follow-up.md` come from KAGC. Review public dataset documentation for another airport with timed utterances and candidate traffic. No downloads, listener recordings or account creation.

Own: docs/experiments/airport-sources.md
- [x] Compare at least two plausible sources or document the search and decisive gaps. Cite revisions, access terms, attribution, redistribution and processing limits.
- [x] Specify how to align traffic, sample clipped suffixes and hold out speakers or dates. Flag unknown permissions.
- [x] Recommend one bounded pilot or explain why none qualifies. Verify links and reproduce the selection rationale independently.

## SEC-002 Prepare a blinded listening review
P1 | research | speech | S | low | done | -

A second human needs to assess the provisional labels in `scripts/speech/radio.ts` without seeing model output. Design a local worksheet. Do not contact reviewers or relabel the dataset.

For the [next airport comparison](https://github.com/shashjar/sector/blob/master/docs/experiments/airport-sources.md), let reviewers agree on an action while leaving the speaker’s identity disputed.

Own: docs/experiments/listening-review.md
- [x] Separate the blank reviewer form from the adjudication key. Distinguish unintelligible, absent, identifiable and missing-candidate cases.
- [x] Define disagreement handling and report denominators for links, runway sides and controller actions.
- [x] Walk through two synthetic disagreements. Show that disputed fields can be omitted independently and never claim human review occurred.

## SEC-003 Define the speech migration decision
P1 | research | speech | M | low | done | -

Use `scripts/speech/comparison.md`, `follow-up.md` and the route tests to design a paired evaluation. Recheck the recorded retirement date against public provider documentation. Change no model settings.

Apply the [paired comparison rule](https://github.com/shashjar/sector/blob/master/docs/decisions/010-models.md) to a candidate that improves overall recall but introduces a new runway-side error.

Own: docs/experiments/speech-migration.md
- [x] Specify fixed and held-out cohorts, repeated noisy parallel runways, clipped callsigns, silence and readback controls.
- [x] Define go/no-go criteria for new errors, withholding, latency and cost. Include a request ceiling with retries and an approval step before spending.
- [x] Trace one historical wrong-side example through the rule. Include rollback and replay-only fallback if no candidate qualifies.

## SEC-004 Classify missing aircraft links
P1 | research | speech | M | low | done | -

Check whether missing identifiers, missing candidates or conservative matching explain the three lost links in `scripts/speech/follow-up.md`. Use existing local artifacts only. Leave confidence thresholds unchanged.

Use the [same-transcript comparison](https://github.com/shashjar/sector/blob/master/scripts/speech/follow-up.md#same-speech-different-matcher) to locate the first stage at which the correct aircraft becomes unavailable or uncertain.

Own: docs/experiments/link-loss.md
- [x] Account for rows 16006, 16008 and 180021 separately. Distinguish observed evidence from unknown causes. If cached records are unavailable, specify the missing inputs and checkpoint.
- [x] Report incorrect links, abstentions and exclusions separately. Include the denominator for each group.
- [x] Run `node scripts/speech/score.mts` as a synthetic control and explain its limits. Record a reproducible analysis without raw speech or private paths.

## SEC-005 Verify shared traffic behavior locally
P1 | quality | traffic | S | low | done | -

Two instances should respect the same snapshot age and cooldown. Use `docs/traffic-cache.md` and the private Redis test harness. No hosted Redis or provider requests.

Own: app/api/traffic/redis.test.ts docs/experiments/redis-local.md
- [x] Run `SECTOR_TEST_REDIS=1 npm test -- app/api/traffic` with Redis 7 and confirm the integration cases ran. Flag any skipped checks.
- [x] Map evidence to coalescing, timestamp preservation, cooldown, recovery and late writes. Add a deterministic regression only for an uncovered case.
- [x] Report commands, versions and gaps between the local adapter and production. Do not infer deployment status.

## SEC-006 Write a production traffic verification plan
P1 | planning | traffic | S | low | done | -

Start from the local-only results in `docs/experiments/redis-local.md`. Read `app/api/traffic/shared.ts` and `docs/traffic-cache.md`. Design a low-volume procedure for an authorized operator. No configuration changes or production calls.

A fast second response could come from the same process. State what extra evidence would extend the [local result](https://github.com/shashjar/sector/blob/master/docs/experiments/redis-local.md) across instances.

Own: docs/traffic-verification.md
- [x] Distinguish CDN, process and shared-store hits using instance evidence, Redis metrics and preserved timestamps.
- [x] Specify prerequisites, caps, abort conditions, rollback and redactions. Never intentionally exhaust a provider quota.
- [x] Walk a synthetic hit and an inconclusive sample through the decision tree. Explain what still needs an operator.

## SEC-007 Audit the next chart changeover
P1 | quality | data | S | low | done | -

Read the two bundled manifest pairs, `lib/nasr.ts` and `scripts/frequencies.md`. Check the transition and expiry behavior with synthetic clocks. Leave generated data untouched.

Own: lib/nasr.test.ts tests/nasr.spec.ts
- [x] Confirm both datasets change together before, at and after the boundary. Cover expiry of the last release and an already open session.
- [x] Identify the next required paired refresh from the manifests. Add missing boundary assertions only.
- [x] Run the NASR, chart and frequency unit suites and the NASR and map-key browser cases. Report current coverage and gaps.

## SEC-008 Specify one taxi exercise
P1 | planning | taxi | M | low | done | -

Students can already respond verbally in `lib/practice/lesson.ts`. Design one simulated trace, compare and retry loop. Review `components/practice/Pattern.tsx` and saved timeline compatibility. No live map or operational airport guidance.

Own: docs/product/taxi.md
- [x] Show desktop, narrow and keyboard flows, including first use, undo, empty submission and retry. Keep the answer hidden until comparison.
- [x] Define a shared typed contract for graph, clearance, attempted path, stops and feedback with two worked synthetic examples.
- [x] Explain diagram provenance, instructor review and simulation labeling. Identify the smallest useful release and request owner acceptance of the contract.

## SEC-009 Validate a scripted taxi route
P1 | feature | taxi | M | medium | done | SEC-008

After acceptance of SEC-008, implement the contract in `docs/product/taxi.md` in pure TypeScript. Compare a student's ordered route and stops with scripted expectations. Keep rendering, live data and saved lesson changes out of scope.

Own: lib/practice/taxi
- [x] Test an exact route, an omitted segment, a wrong turn, missing stop, unscripted crossing, ambiguous branch and partial response.
- [x] Return deterministic feedback tied to the first relevant divergence without mutating the scenario. Preserve uncertainty.
- [x] Run focused domain tests and standard checks. Include input and output for a correct and a divergent synthetic attempt.

## SEC-010 Draw a simulated taxi route
P1 | feature | taxi | L | medium | done | SEC-008

After acceptance of SEC-008, build the interactive diagram against `docs/product/taxi.md` with local fixtures. Keep navigation, validation and the existing lesson untouched until integration.

Own: app/practice/taxi/Diagram.tsx app/practice/taxi/controls.tsx app/practice/taxi/diagram.module.css
- [x] Support pointer and keyboard selection, undo, reset and explicit stop markers. Provide a readable ordered text equivalent.
- [x] Keep simulation status visible and the answer hidden. Verify focus and a 320px viewport with no horizontal overflow.
- [x] Demonstrate both input paths in a temporary local harness. Supply screenshots and remove the harness before handoff.

## SEC-011 Connect taxi practice and feedback
P1 | feature | taxi | M | medium | done | SEC-009 SEC-010

Use the integration contract in `docs/product/taxi.md` to connect the accepted diagram and validator as one discoverable practice exercise. Follow `app/practice/page.tsx` and `tests/practice-home.spec.ts`. Keep attempts in memory. Defer lesson timeline changes and amendments.

Own: app/practice/taxi app/practice/page.tsx tests/taxi.spec.ts tests/practice-home.spec.ts docs/providers.md
- [x] From Practice, attempt, compare, retry and exit. Explain the first mismatch without grading real-world ability.
- [x] Exercise correct and incorrect routes at desktop and phone widths, using keyboard and pointer. Assert no live or model requests.
- [x] Run taxi and practice browser suites. Provide screenshots and document data handling. Leave analytics opt-in for a separate decision.

## SEC-012 Design a scripted radio conversation
P1 | planning | radio | M | low | done | -

Build on the first-call self-review in `app/practice/atis/` and typed exercises in `app/practice/readback/`. Review `components/practice/usePracticeVoice.ts`, `components/shell/ReplyRecorder.tsx` and the avionics trainer. Propose a simulated first-contact exchange with a text fallback. No new microphone access, inference or transmission.

Use [West ramp](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#prove-the-conversation-first) as the shared example for SEC-044. Show what Ground asks when a pilot gives identity and intent but omits position.

Own: docs/product/radio.md
- [x] Diagram idle, listening, responding, clarification, blocked audio, retune and exit states. Separate simulated and live capture.
- [x] Trace a successful exchange, a similar callsign and an amended instruction. Show how the learner retries without losing context.
- [x] Split deterministic behavior from optional speech work. Include acceptance tests, privacy decisions and dependencies.

## SEC-013 Define how to compare readbacks
P1 | research | radio | M | low | done | -

Start with the four fictional calls and listed field alternatives in `lib/practice/readback.ts` and its tests. Identify where equivalent or ambiguous responses need additional evidence. Compare `components/shell/readbacks.ts` with `app/api/ground/instructions.ts`. Do not loosen the live verifier or submit microphone audio.

Give SEC-041 and SEC-043 a [paired example](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#prove-the-conversation-first) where the same reply fits the original instruction and conflicts with the amendment.

Own: docs/experiments/readback-cases.md
- [x] Include equivalent phrasing, omitted hold, changed side, changed numbers, cancellation, similar identifiers and uncertain text.
- [x] Cover callsign, runway, heading, altitude, frequency and squawk with expected field-level feedback.
- [x] Independently trace a positive, negative and ambiguous example. Record uncertainties for instructor review.

## SEC-014 Plan takeoff and landing cards
P2 | planning | maneuvers | S | low | done | -

Extend the design of `lib/practice/maneuvers.ts` on paper. Review public handbook references. No invented performance values or changes to the exercise.

For the [approach decision](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#the-continuous-flight), identify the last cue a student could notice before discontinuing, without relying on the eventual touchdown.

Own: docs/product/landing-cards.md
- [x] Map normal, crosswind, short-field and soft-field variants to source edition and section for both phases.
- [x] Compare sight cues, energy management and reasons to discontinue. Distinguish generic study prompts from aircraft-specific needs.
- [x] Check every source and flag missing aircraft or instructor input. Include one example interaction and review checklist.

## SEC-015 Audit narrow-screen practice
P2 | quality | practice | M | low | done | -

Check the current large-text navigation from `c3d209c`. Follow a learner from practice home through a KSQL drill, a cockpit exercise and debrief. Use synthetic inputs in an isolated browser. Report findings without redesigning screens.

In the [existing practice flow](https://github.com/shashjar/sector/blob/master/tests/practice.spec.ts), check whether reopening a step with the software keyboard visible hides the way back.

Own: docs/experiments/mobile-practice.md
- [x] Check 320px and tablet widths, keyboard focus, touch controls, overflow, simulation labeling and return navigation.
- [x] Run the practice-home, practice, drill and debrief browser cases. Record browser, viewport, expected and actual behavior.
- [x] Rank reproducible issues by user impact with sanitized screenshots or report the clean paths checked. Propose focused regressions.

## SEC-016 Investigate exercise registration
P2 | planning | practice | S | low | done | -

Trace adding an exercise through `app/practice/page.tsx`, `lib/pageView.ts`, browser navigation and data-flow docs. Use the ATIS and traffic recall additions as concrete examples. Evaluate contention before proposing a refactor.

Use a gated rehearsal as one example. Check direct entry separately from home navigation against [current data flows](https://github.com/shashjar/sector/blob/master/docs/providers.md#what-leaves-the-browser).

Own: docs/product/registration.md
- [x] Compare current integration with a minimal alternative using two concurrent exercise examples. Count shared edits.
- [x] Preserve explicit analytics selection, static routes, accessibility and test coverage.
- [x] Recommend the smallest justified change, or deferral. Verify against the actual exercise list and tests.

## SEC-017 Audit saved practice compatibility
P2 | quality | storage | M | low | done | -

Inspect `lib/practice/timeline.ts`, aircraft and panel stores and saved plan readers. Include the existing conflict and failed-read checks for `components/practice/Question.tsx` in the baseline. Use fictional older and malformed records in isolated tests only.

For SEC-095, identify which [historical record](https://github.com/shashjar/sector/blob/master/lib/practice/timeline.ts) fields are insufficient to resume a flight, especially pending radio turns.

Own: docs/experiments/practice-storage.md
- [x] Map keys, schema versions, deletion paths, recovery behavior and references between stores.
- [x] Run targeted unit tests and simulate an older record, invalid record and storage failure. Check historical prompts stay unchanged.
- [x] Report reproducible data-loss risks and regression proposals. Never open or clear a personal profile.

## SEC-018 Account for transcription latency
P2 | research | speech | M | low | done | -

Trace the path from `public/worklets/` through `useTranscripts.ts` and both model routes. Compare the timing boundaries with `scripts/speech/evaluate.ts`. No new telemetry.

Use the [reported timings](https://github.com/shashjar/sector/blob/master/scripts/speech/follow-up.md#timing-and-cost) to explain how a short model request can still produce a late caption after a long queue.

Own: docs/experiments/latency.md
- [x] Separate segmentation, waiting, upload, speech, matching and presentation. Label unmeasured terms.
- [x] Design an offline timing fixture with a backlog, silence and a cancelled clip. Avoid double-counting overlapping requests.
- [x] Reconcile one synthetic timeline by hand. Propose a bounded measurement that records no audio or identifiers.

## SEC-019 Audit browser coverage
P2 | quality | tooling | S | low | done | -

Compare the PR workflow with the Playwright inventory and recent changes. Evaluate `scripts/verify.py` offline, including the radio and listening selection changes from `0845bf4`. Keep workflow permissions and live services unchanged.

Compare [automatic selection](https://github.com/shashjar/sector/blob/master/docs/testing.md) with an explicit run for a preview-only route. Flag cases where a default 404 can hide untested behavior.

Own: docs/experiments/browser-coverage.md
- [x] List baseline, affected and extended suites. Identify unmatched files and shared components with broad impact.
- [x] Use Playwright list mode to verify selection for an exercise, route, map, audio and direct spec edit.
- [x] Document missing regressions and runtime tradeoffs. Recommend one measurable improvement or explain why coverage is sufficient.

## SEC-020 Probe interrupted listening
P2 | quality | audio | M | low | done | -

Study `useReplay.ts`, `useSegmenter.ts`, `useTranscripts.ts` and `tests/clips.ts`. Combine simulated drops, retunes and delayed responses. Do not contact live receivers.

Own: tests/interrupted-listening.spec.ts
- [x] Inventory existing cases first. Exercise one uncovered sequence with synthetic streams and deterministic delayed requests.
- [x] Check late results, replay cleanup and receiver context. Assert replay-only clips stay local.
- [x] Repeat the targeted spec three times. If already covered, document equivalent evidence instead of adding a duplicate.

## SEC-021 Find the calls I flagged in a busy transcript
P1 | feature | speech | S | medium | done | -

A listener can flag an error, then lose the clip as new calls arrive. Add a “Flagged by me” choice to the existing transcript filter. Use the local flags already supplied by `components/scope/recentCallsigns.ts`. Keep bookmarks, matching and retention unchanged.

Own: components/shell/filterTranscript.ts components/shell/filterTranscript.test.ts components/shell/TranscriptSearch.tsx tests/transcript-search.spec.ts
- [x] Include all three flag reasons once per clip. Search inside original words only. Never restore corrections, aircraft links, instruction chips or verified tags for a flagged clip.
- [x] Clearing the last flag or evicting the last match leaves an empty filtered view with Clear available. Keep full-clip replay and the existing stop control for hidden playback. Listen first and retuning clear the search.
- [x] Run filter unit tests and transcript-search, listen-first and bookmarks browser cases. Test keyboard and 320px with a synthetic multi-speaker clip. Verify no extra requests or storage.

## SEC-022 Mark where to start the next replay
P1 | feature | audio | S | medium | done | -

To hear a clipped suffix again, listeners currently have to seek by hand each time. Let them mark one position in the selected replay, then play from that mark on demand. Use the playback bar’s existing `replay.seek` callback. Leave capture, decoding, shortcuts and bookmark format alone.

Own: components/shell/ReplayBar.tsx tests/replay.spec.ts
- [x] Set or replace the mark during playback. Show the offset in seconds, allow clear and retain it after the clip finishes. Play once from there at the selected speed. Ordinary Play still starts at zero.
- [x] Discard the mark when the selected clip changes or the bar unmounts. Keep only the clip ID and offset in memory. New arrivals cannot move the mark to another clip. No automatic repeats, uploads or extra audio URLs.
- [x] Extend the synthetic replay spec for seek, speed, decoder fallback, stop, eviction and retune. Exercise keyboard and a 320px phone, including playback in Listen first. Run the replay and audio-controls cases.

## SEC-023 Explain when a selected aircraft’s position is estimated
P1 | feature | traffic | S | medium | done | -

An enthusiast sees a moving symbol beside “Last position” in aircraft details. Explain how the displayed position relates to the last report. Read `project` in `components/scope/useTraffic.ts` and `deadReckon` in `lib/aviation.ts`. Use the existing selected contact and avoid additional network calls. Leave polling, projection math, trails and camera behavior unchanged.

Own: components/shell/AircraftPanel.tsx components/shell/AircraftPanel.test.ts tests/traffic-display.spec.ts
- [x] Distinguish a projected symbol from an unchanged reported point using the actual projected and reported positions. Keep the original report age. A nonzero age alone cannot establish projection.
- [x] Offer a short explanation of the straight-line estimate and its limits during turns. Preserve unknown speed or track, zero speed and true track 000°. On loss remove the estimate and preserve recent exchanges. Never suggest separation or intent.
- [x] Use synthetic selected contacts covering movement, stationary, missing data, stale loss and return. Run AircraftPanel and trafficFrames tests plus traffic-display and follow in Chrome. Check narrow layouts without per-frame screen reader announcements.

## SEC-024 Sketch opposite traffic patterns on one fictional runway
P2 | feature | practice | M | medium | proposed | SEC-011

After reviewing the first airport exercise, give a learner a way to test whether they understand a pattern beyond memorizing the KSQL sketch. Offer a separate optional simulation from KSQL setup. State that the field is fictional and the side is supplied by the exercise. Leave `Pattern.tsx`, lesson data and saved sketches intact.

Use the [diagram interaction](https://github.com/shashjar/sector/blob/master/docs/product/taxi.md#layout-and-input) as a reference. Swapping traffic sides should leave runway orientation fixed so the learner must rethink the turn.

Own: components/practice/Setup.tsx components/practice/PatternDrill.tsx lib/practice/patternDrill.ts lib/practice/patternDrill.test.ts tests/pattern-drill.spec.ts
- [ ] Use an original north-up schematic. Given the same runway and either left or right traffic, let the learner place the downwind leg and indicate direction. Accept taps and named keyboard controls. Hide reference geometry and answer text until comparison.
- [ ] Show the attempt first, then a distinguishable reference and an instructor question. Retry from blank, swap sides and exit without starting a lesson or changing setup. Cite a verified public FAA pattern reference by edition and section. No real airport procedures or live data.
- [ ] Test mirrored placement and direction independently. Run the new unit and browser cases plus practice and timeline. Check empty submission, retry, focus return and touch at 320px.

## SEC-025 Work out the fuel beyond cruise
P2 | feature | navlog | M | high | proposed | -

The navigation log totals only checked cruise legs. Add an optional arithmetic exercise below the existing totals. Let the learner enter fictional quantities in US gallons for start, taxi, climb, descent and a separate reserve allowance. Keep the current cruise calculation and label intact.

With the [same cruise legs](https://github.com/shashjar/sector/blob/master/lib/practice/navlog.ts), change only reserve. The quantity to carry should change while the expected burn stays fixed.

Own: app/practice/navlog/NavigationLog.tsx app/practice/navlog/FuelWorksheet.tsx lib/practice/fuelWorksheet.ts lib/practice/fuelWorksheet.test.ts tests/navlog.spec.ts
- [ ] Require an attempted total including reserve before showing the additions. Separate expected consumption from fuel set aside. For a synthetic 10 gal cruise, 0.5 start, 0.5 taxi, 2 climb, 1 descent and 3 reserve, show 14 planned for consumption and 17 including reserve. Sum unrounded values using the calculated cruise total and check the aggregate is finite.
- [ ] Distinguish blank from explicit zero. Reject negative, nonfinite and out-of-range arithmetic. Invalidate comparison on edits or unchecked legs. Keep inputs in memory. Supply no performance defaults, regulatory minimum or flight recommendation.
- [ ] Explain the assumed non-overlapping phases. Verify and cite public FAA study references for any instructional claims and flag missing aircraft-specific inputs. Run worksheet, navlog and entry unit tests plus the navlog browser cases for blocked legs, changed wind, replacement and reset.

## SEC-026 Rehearse a passenger conversation before departure
P2 | feature | scenarios | S | low | proposed | -

Add one fictional example to Judgment scenarios. Parked with an instructor, a learner has just finished a passenger briefing. Reveal that the passenger is uncomfortable speaking up when confused. Ask what the learner would say next in their own words. Reuse the existing choice, reasoning and pressure replay loop.

In the [pressure replay](https://github.com/shashjar/sector/blob/master/lib/practice/scenarioExamples.ts), a rushed student should still be able to invite a question without the choice labels giving away the outcome.

Own: lib/practice/scenarioExamples.ts lib/practice/scenarios.test.ts tests/scenarios.spec.ts
- [ ] Write three distinct, defensible responses with different passenger reactions and follow-up questions. Keep the opening neutral so each existing replay adds only one pressure. Avoid aircraft-specific procedures, legal assertions and scored answers.
- [ ] Keep the event hidden at entry, require an explanation before the outcome and conceal prior answers during replay. Preserve the custom alternative. Allow ending without saving any learner response.
- [ ] Run scenarios unit and browser tests. Exercise the new example with keyboard and touch, including a rushed departure replay. Confirm the saved script format is unchanged and no microphone or service requests occur.

## SEC-027 Attach a lesson reference to my instructor question
P2 | feature | practice | S | medium | proposed | -

The KSQL self-check lists references, while the Question dialog saves plain text. Let a student attach one reference from the revealed step to their draft without retyping it. Use only the static titles and links in `lessonSources` from `lib/practice/lesson.ts`.

Trace an attachment through the [draft conflict path](https://github.com/shashjar/sector/blob/master/components/practice/Question.tsx) when another tab edits the question between preview and save.

Own: components/practice/Decision.tsx components/practice/Question.tsx tests/practice.spec.ts
- [ ] Offer the action after reveal only. Preview the step title, chosen source title and URL alongside the existing editable question. Never append setup details, answers or notes. Preserve the single text key, explicit Save and Clear actions and 600-character limit.
- [ ] Cancel leaves the old question intact. Warn before overflow, preserve the draft on failed save and never silently truncate or replace text. Verify recovery if a read fails and the next write would succeed. Treat saved text as inert even when it contains a URL. Restore focus after dismissal. Opening the editor makes no external requests.
- [ ] Run practice and drill browser cases at desktop and phone widths with synthetic old questions, a full draft and blocked storage. Check retry hides the action, normal Question still works and a saved citation survives reload as text.

## SEC-028 Find checks I missed across practice sessions
P2 | feature | practice | M | medium | proposed | -

A student reviewing saved KSQL timelines can see individual misses but has to open every session to find repetitions. Add a short, read-only list inside Saved timelines using the existing archive. Leave the active session, storage format and journal alone.

Use two [saved sessions](https://github.com/shashjar/sector/blob/master/lib/practice/timeline.ts) with the same step ID but different wording to expose a false pattern of repeated mistakes.

Own: components/practice/Timeline.tsx lib/practice/repeatedChecks.ts lib/practice/repeatedChecks.test.ts tests/timeline.spec.ts
- [ ] Count an explicitly missed check once per saved session. Group by lesson and reading revisions, step ID and title. The two `taxi-route` variants in `lesson.ts` must stay separate. Hints, marks and abandoned responses alone never count.
- [ ] Show up to three checks seen in at least two sessions, most recent miss first. Link each to the latest matching saved moment and its historical sources. Offer a return path. Present self-reports without inferring proficiency or readiness.
- [ ] Recompute on deletion and cross-tab updates. Preserve unreadable storage and unsafe-link handling. Run repeatedChecks and timeline unit tests and the timeline browser suite with synthetic older revisions, repeat attempts and keyboard navigation. No new keys or requests.

## SEC-029 Compare two moments in a flight debrief
P2 | feature | debrief | M | medium | proposed | -

A learner reviewing a turn can inspect one GPX sample at a time. Let them pin a first point, move the existing slider to a second point and inspect the interval in file order. Reuse `analyzeTrack` and the synthetic example in `app/practice/debrief/example.ts`. Keep the pin in memory and the existing notes export unchanged.

Move the second point back across the [sample track](https://github.com/shashjar/sector/blob/master/app/practice/debrief/example.ts) gap. Totals should become available again only when the selected interval is connected.

Own: app/practice/debrief/FlightDebrief.tsx app/practice/debrief/Interval.tsx lib/practice/interval.ts lib/practice/interval.test.ts tests/debrief.spec.ts
- [ ] Identify both point numbers and timestamps. For a connected interval, show elapsed time and the sum of consecutive horizontal distances. Explain sampling limits. Never infer turns, pilot actions or clearances. Allow replacing and clearing the pin.
- [ ] If any break lies between the endpoints, withhold interval totals and identify the first break. On the sample flight, points 11–12 span the gap and points 12–13 are connected. Handle reverse selection, the same point, missing time and clock reversal. Avoid remeasuring the entire track on every slider tick.
- [ ] Run interval and debrief unit tests plus the isolated debrief browser suite. Verify keyboard, touch at 320px, preserved annotations, cleared selection after Start over and no maps, uploads or new stored data.

## SEC-030 Try a short oral question from a lesson plan
P3 | feature | plan | M | medium | proposed | -

A student preparing for an oral can open FAA links from Study matches but cannot rehearse a follow-up there. Start with the Traffic pattern match in `lib/practice/planTopics.ts`. Add one locally scripted knowledge question followed by one risk-management variation. Preserve the planner’s existing original-note matching and version history.

Keep the [matched study topic](https://github.com/shashjar/sector/blob/master/lib/practice/planTopics.ts) visible during the follow-up so a learner can explain which changed fact affected their answer.

Own: app/practice/plan/PlanBuilder.tsx app/practice/plan/Worksheet.tsx app/practice/plan/OralPractice.tsx tests/plan.spec.ts
- [ ] Verify the exact task, element identifiers, source edition and scope in the public FAA Private Pilot Airplane ACS and applicable handbook. Cite each self-check. Leave flight skill assessment to the instructor and flag any source conflict.
- [ ] Identify the exercise as a simulation. Ask for the learner’s own answer first, then reveal a comparison and a changed situation. Keep the follow-up answer hidden until a second attempt. Support retry and a question to discuss with an instructor. No grading, speech capture or inference.
- [ ] Run plan unit and browser cases with a positive match, an excluded topic and an unrelated draft. Confirm a rebuilt or reopened plan clears answers and that saving, printing and navigation never carry them. Test keyboard and narrow-screen return to the worksheet.

## SEC-031 Walk through a first chair flight on paper
P1 | planning | practice | S | low | done | -

A student wants to rehearse a local lesson before meeting an instructor. Use docs/product/chair-flight.md and compare PracticeRoom, the ATIS self-check and the taxi preview. Produce annotated interaction frames only.

Sketch the [seated view](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#one-place-to-look-and-reach) at the fork with the kneeboard open. Keep the sign, brakes and pause reachable from the same three-dimensional cockpit.

Own: docs/product/flight/experience.md
- [x] Trace setup, a first Ground exchange, an interruption, return, shutdown and debrief. Show the minimum visible controls, outside cues, pauses and exits for each.
- [x] Contrast coached, independent and observer starts. Preserve the learner’s attempt and show when a hint changes the evidence. Include a five-minute restart at a known state.
- [x] Walk the frames with text only, keyboard only and at 320 px. Identify unresolved points for pilot review, including visual tasks a text alternative cannot evaluate.

## SEC-032 Set the limits of instruction and record source rights
P1 | planning | practice | M | high | done | -

A realistic panel can make a teaching approximation look authoritative. Define a review register for docs/product/chair-flight.md before writing procedures. Compare the taxi release checks, aircraftProfile.ts and decisions 007, 008 and 011.

Use [N458SP](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#aircraft-reference-and-limits) to separate photo evidence of location from verified operation, current applicability and permission to publish. SEC-101 owns the inventory.

Own: docs/product/flight/evidence.md
- [x] Separate invented scenario facts, aircraft-specific procedures, US radio conventions and visual approximations. Map each to applicability, edition, locator, effective date, rights, reviewer and expiry triggers.
- [x] Trace one conflicting checklist and one ambiguous runway instruction. Specify what is suppressed, who can resolve it and what still works without that content.
- [x] Audit two sample entries and one missing art license. Require explicit review of figures, scripts, accessibility equivalents and changes. A filled example must never count as instructor sign-off.

## SEC-033 Agree how one rehearsal records cause and effect
P1 | planning | practice | M | medium | done | -

KSQL steps reset independently. A controller, a moving aircraft and a debrief need the same history. Write a small, language-neutral contract and hand-worked examples for docs/product/chair-flight.md. Leave timeline.ts unchanged.

Give SEC-037 and SEC-042 the same [ordered example](https://github.com/shashjar/sector/blob/master/docs/decisions/012-chair-flight.md) of an amendment arriving as the aircraft reaches a boundary.

Own: docs/product/flight/contracts.md
- [x] Specify scenario and content revisions, seed, simulation tick, ordered events, source, run and branch IDs, entity references, units and invalid values. Separate observations, learner intents, controller messages, movement and coach interventions.
- [x] Trace a corrected readback, an amendment at a boundary, a paused retry and a late reply from the old branch. Give exact expected states for two independent consumers.
- [x] Define a minimal parked fixture and crew, radio, view, input, review and phase interfaces, including type-to-pause and resuming from a pending turn. Show that journal replay and rendering cannot themselves issue commands. No framework or production schema changes.

## SEC-034 Lay out one fictional airport and its practice area
P1 | planning | taxi | M | high | done | SEC-032 SEC-033

Draw a dimensioned reference plan for the rehearsal. Retain the West ramp teaching problem from lib/practice/taxi without treating SVG pixels as ground distance. Use original geometry only.

The [schematic](https://github.com/shashjar/sector/blob/master/docs/product/taxi.md#original-fixture) compresses the fork. Mark where the tail clears 18 and where a pilot could first read the Charlie sign.

Own: docs/product/flight/field.md
- [x] Give stable IDs, local axes, origin, true and magnetic references, distances, field elevation, thresholds, signs, protected areas, holding boundaries, crossing links, run-up area, exits and a distinct connected route back to parking. Mark the Charlie stop and the pre-crossing hold at 18 independently.
- [x] Map the original outbound edges or explain deliberate deviations. Reserve measurable stopping room between clearing 18 and reaching the Charlie fork. Specify sight lines, reporting points, training area bounds, pattern sides, wind cues, terrain and landmark bearings.
- [x] Independently trace a footprint across 18, stopping before 27, and a complete exit and return. Check opposite headings, intersection occupancy, chart scale, blind spots and missing paths. Flag review needs.

## SEC-035 Define the fictional trainer and its useful limits
P1 | planning | practice | M | high | done | SEC-032 SEC-033

Choose one original, simplified fixed-gear piston trainer. Existing Controls.tsx illustrations and personal aircraft references cannot supply performance data. Produce a scoped training model specification with no user data.

Give SEC-102 eye, panel and control reference points. Keep the generic trainer independent of [unverified N458SP equipment](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#aircraft-reference-and-limits).

Own: docs/product/flight/trainer.md
- [x] Diagram dimensions, eye point, sight references, control range and direction, ground contact points, energy sources, dependent equipment, instrument behavior, indication lag and supported configurations.
- [x] Give bounded synthetic reference cases with units and tolerances for start, taxi, acceleration, climb, trim, descent, flare and stop. Specify conversion between air-relative and ground velocity under wind. Separate modeled behavior from sourced procedures. Identify unsupported regimes and cues to suspend the exercise.
- [x] Check the cold, ready, airborne and secured fixtures for contradictions. Include one impossible configuration and a checklist with unresolved applicability. Require qualified review before teaching any values.

## SEC-036 Validate a versioned fictional flight before opening it
P1 | feature | practice | M | high | done | SEC-033 SEC-034 SEC-035

Turn the field and trainer references into one local, data-only scenario and strict loader. Follow existing practice validation patterns. Do not import aircraft profiles, live locations or executable content.

Check the [return path](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#the-continuous-flight) from the missed-exit branch. A connected outbound route alone cannot establish that parking is reachable.

Own: lib/practice/flight/scenario lib/practice/flight/fixtures/localLesson
- [x] Bind a revision, seed, callsigns, service channels, trainer configuration, field graph, weather, traffic, lesson checkpoints, evidence IDs and valid exits. Provide separate normal, hold-before-18 and Charlie-stop branches. Expose small read-only fixtures for each module.
- [x] Reject duplicate references, dangling transitions, unbounded loops, impossible spawns, bad units, nonfinite values, orphaned clearances and conflicting active runways. Offer a specific author diagnostic and safe return.
- [x] Unit-test a parked start, a complete route, a retry branch and corrupted copies. Verify the whole trainer can clear 18 and stop before the Charlie fork with room for the amendment at the modeled taxi speed. Demonstrate that identical content resolves identically offline and unsupported versions never silently substitute a different lesson.

## SEC-037 Advance every system on one pausable rehearsal clock
P1 | feature | practice | M | high | done | SEC-033

Use the contract’s small synthetic parked fixture to implement one deterministic transition loop. Decouple aircraft and radio time from rendering, audio playback and wall-clock timestamps.

Replay the [same event history](https://github.com/shashjar/sector/blob/master/docs/decisions/012-chair-flight.md) with one long frame spanning both a cancellation and a position update. Compare their order with regular frames.

Own: lib/practice/flight/session
- [x] Process ordered commands and due events at fixed simulation steps. Specify simultaneous cancellations, priority, duplicate rejection, reproducible seeded variations, bounded history and checkpoint integrity.
- [x] Pause on hidden tab or excessive lag, discard elapsed background time and resume explicitly. Invalidate pending work on branch, reset or exit. Distinguish retained events from truncated history.
- [x] Replay the same inputs at different frame rates and with a clock jump. Compare snapshots and event order. Test a stalled frame, lost focus, two tabs, a full queue and an obsolete response.

## SEC-038 Let pilots operate controls without stuck inputs
P1 | feature | practice | M | medium | done | SEC-031 SEC-033 SEC-040

Provide a shared input adapter and an isolated control fixture using the SEC-040 test mount. Preserve native text editing, radio shortcuts outside practice and browser zoom.

A pilot may brake while looking sideways. Releasing the [view control](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#the-view-from-the-seat) should leave the other held input alone.

Own: lib/practice/flight/input app/practice/flight/ControlInput.tsx tests/flight-input.spec.ts
- [x] Map keyboard, pointer and touch to the same named continuous or discrete actions. Include neutral, release, trim, brake, view reset and a reachable pause. Separate held controls from latched switches.
- [x] On blur, capture loss, rotation, pause or device change release held actions. Reject duplicate sources, key repeat on toggles and control changes behind a dialog. Resume with a deliberate handoff.
- [x] Check simultaneous steering and braking, typing a callsign, an interrupted drag and a missed key-up in unit and isolated browser tests at 320 px and desktop. Record accessible names and focus order.

## SEC-039 Keep weather, wind and visual cues in agreement
P1 | feature | practice | M | high | done | SEC-033 SEC-034

Drive the windsock, simulated reports, outside visibility and aircraft drift from one local weather snapshot. Compare the units in lib/practice/atis.ts and navlog.ts. No live conditions.

Use a [reciprocal leg](https://github.com/shashjar/sector/blob/master/docs/product/flight-verification.md#can-two-teams-work-on-different-halves) to expose a reversed wind convention that could look plausible on a single heading.

Own: lib/practice/flight/weather
- [x] Specify wind origin versus motion, true and magnetic conversion, elevation and pressure references, ceilings, visibility, time of day and which changes create a new broadcast revision.
- [x] Provide deterministic calm, crosswind and changing-condition fixtures. Preserve the report the learner actually copied. Flag unsupported weather or unavailable observations without inventing a default.
- [x] Verify cardinal directions, north wrap, zero versus unknown, gust bounds, midnight and a mid-call update. Check expected drift and sock direction against independent hand calculations.

## SEC-040 Open an isolated flight rehearsal and leave it cleanly
P1 | feature | practice | M | high | done | SEC-031 SEC-033 SEC-037

Create an opt-in review route at /practice/flight with an inert parked fixture and named slots for Radio, view, panel, coach, voice and review. Provide an empty Radio entry for SEC-044 to replace, plus a test-only component mount with no public fixture URL. Follow the taxi preview pattern with a separate default-off switch. Leave public navigation alone.

Check [practice isolation](https://github.com/shashjar/sector/blob/master/docs/decisions/007-practice.md) when entering from a tuned receiver and using browser Back before the first lesson frame appears.

Own: tests/flight-fixture app/practice/flight/Radio.tsx app/practice/flight/page.tsx app/practice/flight/FlightRoom.tsx app/practice/flight/preview.ts tests/flight-room.spec.ts
- [x] Document a registration point for opt-in lesson variants and independently loaded adapters. Demonstrate an absent module and a sample variant without editing the host. Keep Simulation, pause, stop and return visible. Explain receiver shutdown before entry. Support a fresh restart, a guarded exit, Back and Forward without restarting audio. Missing modules must say unavailable.
- [x] Entering never opens a receiver, recorder, model, remote map or analytics. On exit dispose clocks, inputs, listeners and pending callbacks. No simulator data in URLs or storage.
- [x] Verify gated 404 and opt-in entry with keyboard, touch, 200% text and 320 px. Repeated mount, hide, resume and exit must leave no timer or private response active. Preserve KSQL and taxi routes.

## SEC-041 Identify who called and what they meant
P1 | feature | radio | M | medium | done | SEC-013 SEC-033

A student hears a similar registration on Ground. Turn a complete typed transmission into a structured call using SEC-013 examples and `lib/practice/readback.test.ts`. Use a bounded vocabulary and local synthetic text only. Leave live matching untouched.

In the [first call](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#prove-the-conversation-first), distinguish a missing position from an unrecognized one so Ground can ask for the right clarification.

Own: lib/practice/flight/calls.ts lib/practice/flight/calls.test.ts
- [x] Preserve original words and evidence spans alongside speaker, addressee, station, intent and ordered fields. Distinguish request, instruction, readback, report, correction, clarification and inability.
- [x] Test N246SP against N264SP, a clipped suffix, a question and conflicting numbers. Keep unresolved fields explicit. Never complete a call from the expected answer.
- [x] Run focused Vitest and publish a fixture table showing accepted equivalents and withheld interpretations for runway side, taxiway, heading, altitude, frequency, squawk and ATIS code. Preserve leading zeroes and units.

## SEC-042 Track exactly what the simulated controller authorized
P1 | feature | radio | L | high | done | SEC-032 SEC-041

The student receives a taxi route to Runway 27 with a crossing of 18. Extend the distinction in `docs/product/taxi.md` to a pure record of simulated permissions and restrictions. Use fictional events only. Leave aircraft movement and incursion detection separate.

For the [revised stop](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#prove-the-conversation-first), show which part of the route survives when the crossing is withdrawn. Repeating the old words cannot restore it.

Own: lib/practice/flight/clearances.ts lib/practice/flight/clearances.test.ts
- [x] Bind each issuance to aircraft, authorized station, action, runway including side, location, limits and revision. Track delivery and acknowledgment separately. Pilot words alone grant nothing.
- [x] Distinguish taxi, hold short, cross, line up and wait, takeoff and landing. Reject substitutions, other addressees and unresolved conflicts. Crossing 18 never authorizes entry onto 27.
- [x] Run focused Vitest. Show the record after amendment, cancellation, consumption and stale replay. For an unheard cancellation suspend conflicted progression and prompt clarification without revealing blocked words. Preserve unaffected restrictions, retire superseded actions and prevent duplicate use. Include source references and pending review questions.

## SEC-043 Repair an incomplete readback
P1 | feature | radio | M | high | done | SEC-042

A learner repeats the runway but drops the hold. Compare one typed reply with the addressed instruction and revision. Build on `lib/practice/readback.ts` and SEC-013 using fictional calls only. Avoid proficiency scores and automatic grading of unfamiliar wording.

In the [repair turn](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#prove-the-conversation-first), ask for the disputed field without revealing the rest of the worked answer or erasing a valid self-correction.

Own: lib/practice/flight/readback.ts lib/practice/flight/readback.test.ts
- [x] Return field evidence for equivalent, missing, conflicting and uncertain details. Test an omitted hold, opposite side, wrong identifier, altered number and unlisted paraphrase independently.
- [x] Script a targeted correction and another attempt. Keep both attempts. “Say again,” “unable” and “stand by” take distinct turns without acknowledgment. A stale reply cannot satisfy an amended instruction.
- [x] Run focused Vitest with the original readback suite. Provide turn transcripts for successful repair, explicit self-correction and unresolved ambiguity. Show no new permission from a response.

## SEC-044 Call Ground from West ramp and try again
P1 | feature | radio | L | medium | done | SEC-012 SEC-040 SEC-043

Turn the self-review in `app/practice/atis/` into one complete typed exchange in the private Radio slot. Use the fictional flight’s identity and one fixed Ground channel in the contract’s parked fixture. No tuning, motion, voice or external requests.

Try two requests differing only in position. The [first reply](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#prove-the-conversation-first) should change from a clarification to an addressed instruction.

Own: app/practice/flight/Radio.tsx lib/practice/flight/firstContact.ts lib/practice/flight/firstContact.test.ts tests/flight-radio.spec.ts
- [x] Type a taxi request, receive an addressed scripted instruction, answer and review. An omitted position prompts clarification. A different aircraft’s request cannot advance the learner.
- [x] Keep Simulation visible and examples hidden until an attempt. Preserve the conversation through repeat, correction and retry. Restore focus and clear private turns on exit.
- [x] Run Vitest and Playwright with keyboard and touch at desktop and 320 px. Capture both a repair and success. Assert no microphone, provider, analytics, storage or URL writes.

## SEC-045 Tune the next station and check in
P1 | feature | radio | M | medium | done | SEC-037 SEC-040 SEC-041

The learner sets Tower in standby and calls while Ground is still active. Reuse the integer channels and swap behavior of `lib/practice/avionics.ts`. Supply simulated COM controls and routing for the flight shell. Use only fictional stations. Never tune a live receiver.

During [cruise preparation](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#stay-ahead-of-the-airplane), let the learner monitor destination weather while checking which radio would transmit. Respect the modeled receiver limits.

Own: lib/practice/flight/com.ts lib/practice/flight/com.test.ts app/practice/flight/Com.tsx
- [x] Show active and standby MHz, selected transmitter and monitored channels. Reject invalid input without rounding. Tuning standby leaves reception and transmission unchanged.
- [x] Trace an addressed handoff through acknowledgment, manual swap and check-in. Distinguish contact from monitor. Wrong frequency earns no reply from the intended station. Recover without resetting the lesson.
- [x] Run focused Vitest and avionics regressions. Demonstrate stale replies dropped on retune. Capture keyboard and touch use of the isolated controls at desktop and 320 px.

## SEC-046 Carry ATIS into an amended Ground exchange
P1 | feature | radio | L | high | done | SEC-036 SEC-039 SEC-044 SEC-045

A student at West ramp requests taxi and needs help after a change. Adapt `lib/practice/atis.ts` to the fictional field’s weather and route. Use local scenario events only. Leave standalone taxi practice unchanged.

Keep the [before-18 and Charlie amendments](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#the-continuous-flight) at distinct positions so the pilot never receives a turn that is already behind them.

Own: lib/practice/flight/ground.ts lib/practice/flight/ground.test.ts app/practice/flight/Ground.tsx
- [x] Preserve the learner’s copy of code, time, wind, altimeter, runway and notice. Carry it into first contact. An updated broadcast prompts a new exchange without silently fixing their words.
- [x] Amend the route to hold short of 18. Reject the superseded crossing. A later continuation must issue a fresh crossing explicitly. Test a separate change to stop on Charlie after crossing 18. A progressive taxi request yields one step at the reported location without adding runway authority. Handle uncertain position explicitly.
- [x] Run focused Vitest and ATIS regressions. Provide before-and-after transcripts, resulting restrictions and desktop and phone captures of the isolated copy and clarification flow.

## SEC-047 Rehearse Tower’s departure sequence
P2 | feature | radio | M | high | done | SEC-036 SEC-043 SEC-045

Holding short with traffic ahead, a student calls Tower. Adapt the ready call in `lib/practice/lesson.ts` to the fictional field. Script branches with synthetic aircraft events. Defer controls, performance and abort criteria.

Use the same ready call with and without occupying traffic. The [departure sequence](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#the-continuous-flight) should change while the pilot’s reply stays intact.

Own: lib/practice/flight/departureRadio.ts lib/practice/flight/departureRadio.test.ts
- [x] Exercise hold short, line up and wait, and explicit takeoff clearance as distinct responses. A readiness report, another aircraft’s clearance or a wrong runway grants no departure permission.
- [x] Compare a cancellation before the takeoff roll with a pilot-initiated rejected takeoff. End the prior clearance, permit a delayed report and request intentions without requiring a radio reply before stopping.
- [x] Run focused Vitest. Provide timed normal and interrupted exchanges alongside permission changes. Show that a duplicate takeoff call cannot revive the canceled revision. Flag phrasing for instructor review.

## SEC-048 Call inbound and return to the ramp
P2 | feature | radio | L | high | done | SEC-036 SEC-043 SEC-045

An arriving student calls Tower, follows traffic and either lands or goes around. Use the sequence and taxi-back cases in `lib/practice/lesson.ts` as references for one fictional field. Consume synthetic position events without simulating flight or judging separation.

In the [return sequence](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#the-continuous-flight), separate assigned traffic, the pilot’s sighting report and permission to land even when all refer to one approach.

Own: lib/practice/flight/arrivalRadio.ts lib/practice/flight/arrivalRadio.test.ts
- [x] Handle inbound position and intent, assigned entry, reporting point, sequencing and traffic unseen. “Continue” and “number two” never imply landing clearance. Require the addressed runway-specific instruction.
- [x] Allow pilot or Tower to initiate a go-around. Retire landing permission, accept a later report and rehearse reentry. On landing, use runway-vacated evidence and an explicit handoff before the Ground taxi-back request.
- [x] Run focused Vitest. Provide both transcripts and resulting states. Verify premature runway-clear reports and replayed landing calls cannot skip a step.

## SEC-049 Hear a busy frequency without losing the thread
P1 | feature | audio | M | medium | done | SEC-045

A student presses simulated push-to-talk over another pilot. Follow the interruption safeguards in `components/practice/usePracticeVoice.ts`. Schedule synthetic transmissions, captions and playback requests on the lesson clock. Use a fake player only. Defer speech synthesis and microphone input.

For an [overlap at the boundary](https://github.com/shashjar/sector/blob/master/docs/product/flight-verification.md#cases-that-catch-convincing-mistakes), compare what the station sent with the caption the pilot actually received, including on replay.

Own: lib/practice/flight/airtime.ts lib/practice/flight/airtime.test.ts
- [x] Track channel, sender, start and end for each transmission. Test simultaneous calls, exact boundaries and independent frequencies. A blocked exchange cannot disclose unheard words, confirm understanding or issue a new permission.
- [x] Expose an interruption notice and a repeat request. Bound pending playback. Test a cancellation blocked at a runway boundary and stale replies after a typing pause. Keep captions usable when playback fails. Replaying a caption cannot advance the controller.
- [x] Run fake-clock Vitest. Share a timed trace covering overlap, retry, pause, retune and exit. Demonstrate no stale callback, double delivery or lingering queue after cleanup.

## SEC-050 Connect neighboring traffic calls to the scene
P2 | feature | traffic | M | medium | done | SEC-036 SEC-049

A student hears similar identifiers while watching an aircraft turn final. Keep reports distinct from current positions as in `lib/practice/traffic.ts`. Supply deterministic fictional tracks and calls. Exclude rendering, collision detection and live traffic.

In the [traffic example](https://github.com/shashjar/sector/blob/master/docs/product/flight-verification.md#can-two-teams-work-on-different-halves), let an aircraft leave its last reported position during silence. Keep the report fixed while the track advances.

Own: lib/practice/flight/neighbors.ts lib/practice/flight/neighbors.test.ts
- [x] Drive two identified neighbors from one scenario clock and field geometry. Match call times, positions, pattern legs and frequencies to scripted movement. Emit runway occupancy changes separately from spoken reports.
- [x] Keep earlier reports timestamped when traffic moves. Test a missed transmission and similar callsigns. Neither swaps identities, moves an aircraft by inference nor changes the student’s clearance.
- [x] Run focused Vitest. Provide a synchronized position and caption table before and after a pause. Replay identical inputs twice and compare event order and final positions.

## SEC-051 Start and shut down the fictional trainer
P2 | feature | practice | M | high | done | SEC-035 SEC-037

The start prompt in `lib/practice/lesson.ts` cannot show why an engine failed to start. Build a pure systems reducer for one fictional trainer using the approved specification and simulation ticks. Export cold and running fixtures plus power and fault outputs. Leave instructions, motion and panels to consumers.

Use the [aircraft-to-panel example](https://github.com/shashjar/sector/blob/master/docs/product/flight-verification.md#can-two-teams-work-on-different-halves) to distinguish a failed start from a running engine with an unavailable indication.

Own: lib/practice/flight/systems
- [x] Test synthetic battery, bus, starter, ignition, fuel and mixture changes from cold through cranking, running and shutdown. Verify idle output and fuel use against the specification.
- [x] Exercise missing power, fuel starvation and starter release. Prove recovery requires the modeled conditions and electrical loss affects only dependent systems.
- [x] Replay the same inputs after reset and across pause. Attach focused Vitest results and a timestamped state trace identifying omitted systems.

## SEC-052 Resume an interrupted cockpit flow
P2 | feature | practice | M | medium | done | SEC-035 SEC-040

Extend the interruption idea in `lib/practice/flows.ts` with a reusable checklist and recall component for the fictional trainer. Accept snapshots and authored items, distinguishing observed settings from learner confirmations. Keep personal sheets, storage and the flight shell separate.

After an [interrupted check](https://github.com/shashjar/sector/blob/master/docs/product/flight-verification.md#cases-that-catch-convincing-mistakes), distinguish “I already looked” from “the setting has changed since I looked.”

Own: lib/practice/flight/checklists app/practice/flight/checklists
- [x] Run a synthetic before-start flow from memory, then reveal the checklist. Show omitted items and distinguish self-reported observations from verified switch positions.
- [x] Interrupt midway, change a checked setting and resume. Preserve the last position, flag stale checks and require rechecking without marking unrelated items complete.
- [x] Test repeat, backtrack and restart with keyboard and touch. Attach focused test output and phone and desktop captures showing interruption and recovery.

## SEC-053 Operate the cockpit while scanning outside
P2 | feature | practice | L | medium | done | SEC-038 SEC-051

Build an interactive cockpit component inspired by `components/practice/Controls.tsx`. Bind original trainer controls to shared actions and render current settings from snapshots. Reserve instrument and outside-view slots for separate components. Leave personal panel photos and lesson routes unchanged.

Provide control positions, travel and indications for the [seated 3D cockpit](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#one-place-to-look-and-reach) in SEC-103–105. Accessible buttons alone cannot represent the primary flight deck.

Own: app/practice/flight/cockpit
- [x] From synthetic cold and ready states, operate switches, throttle, mixture, flaps, trim, yoke, pedals and brakes by touch and keyboard. Verify action directions, limits and visible assist status.
- [x] Shift focus between instruments, controls and outside reference without losing context. Prove pointer cancellation and keyboard focus loss release held inputs.
- [x] Check visible focus, readable values and unobstructed essential controls on desktop and narrow portrait and landscape phones. Supply interaction results and screenshots.

## SEC-054 Recognize the fictional field from the pilot seat
P2 | feature | practice | L | medium | done | SEC-036 SEC-039 SEC-040

The landmark exercise in `TODO.md` needs a view that changes with aircraft pose. Render original field geometry, horizon, terrain, runway markings, signs and distinct landmarks from supplied snapshots. Provide pilot eye position, left and right look and recenter. Exclude external imagery, traffic logic and motion updates.

Prioritize [sight lines through the windshield](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#one-place-to-look-and-reach) over landscape detail. Translate the eye sideways at fixed heading. Of two objects on the same forward bearing, the nearer one should shift more.

Own: lib/practice/flight/projection app/practice/flight/outside
- [x] Check synthetic ramp, threshold, downwind and final poses against independently computed landmark bearings, runway orientation and horizon movement with pitch and bank.
- [x] Verify visibility limits and clipping for distant and behind-camera objects. Keep identification labels hidden until review and offer a nonvisual description without revealing answers.
- [x] Exercise keyboard and touch look controls, resize and reduced motion. Attach projection tests, phone and desktop captures and measured rendering cost for a repeatable approach.

## SEC-055 Steer, brake and stop on the surface
P2 | feature | taxi | M | high | done | SEC-034 SEC-051

The diagram in `app/practice/taxi/Diagram.tsx` traces a route without modeling motion. Build a pure ground step for the fictional trainer from engine output, steering, speed, braking and fixed ticks. Expose position, heading, footprint and wheel contact through rollout speeds. Keep route evaluation and liftoff separate.

For the [surface trace](https://github.com/shashjar/sector/blob/master/docs/product/flight-verification.md#can-two-teams-work-on-different-halves), keep the nose and tail positions through a turn so SEC-056 can detect a boundary crossed between samples.

Own: lib/practice/flight/surface
- [x] Test synthetic brake release, power changes, coasting, left and right turns, brake checks and parking hold against specified bounds. Prevent pivoting at rest and reverse drift after stopping.
- [x] Begin at a supplied touchdown speed. Check steering authority and stopping distance across braking inputs against independent reference cases with units and declared tolerances.
- [x] Replay varied frame schedules, pause and reset. Attach Vitest results and matching position and speed traces, documenting unsupported surface conditions.

## SEC-056 Recognize an amended taxi route and runway incursion
P2 | feature | taxi | L | high | done | SEC-011 SEC-036 SEC-040 SEC-042 SEC-055

Build an isolated ground drill around the SEC-009–011 fictional taxi diagram and comparison helpers in `lib/practice/taxi`. Map logical edges to metric field boundaries. Compare the learner’s brief and actual motion separately against active authority. Preserve the existing gated exercise and radio parser.

Pair a correct [drawn brief](https://github.com/shashjar/sector/blob/master/docs/product/taxi.md#comparison-and-examples) with a wrong turn, then swap the error. The review should identify where each discrepancy arose.

Own: lib/practice/flight/ground-route app/practice/flight/ground-route
- [x] Keep the existing comparator for its original trace. Add flight-specific holds before 18 and at Charlie. After crossing 18 but before the fork, rebrief an amended Charlie stop. Require fresh instructions to continue or end for review.
- [x] Replay a synthetic missed turn, hold, authorized crossing and unauthorized entry. Catch a footprint crossing between ticks, distinguish route error from incursion and withhold judgment for uncertain geometry.
- [x] Exercise stop, clarification and retry by keyboard and touch. Attach phone and desktop captures and event traces with first divergence, boundary and clearance revision.

## SEC-057 Decide whether to continue after run-up
P2 | feature | practice | M | high | done | SEC-052 SEC-055

Turn the interrupted run-up in `lib/practice/lesson.ts` into one standalone decision drill at the fictional holding area. Consume system outputs, ground state and checklist checkpoints. Use only the trainer’s specified checks and limits. Departure authorization and runway acceleration belong elsewhere.

During the [run-up interruption](https://github.com/shashjar/sector/blob/master/docs/product/flight-verification.md#cases-that-catch-convincing-mistakes), let the airplane creep while a check is open. The student needs a chance to notice the motion.

Own: lib/practice/flight/runup app/practice/flight/runup
- [x] In a synthetic normal run, verify brake hold, control checks, engine indications and configuration from actions. Flag any required observation that cannot be verified automatically.
- [x] Interrupt a check and inject an out-of-limit indication or creeping motion. Let the learner pause or discontinue, then compare the decision to the relevant evidence.
- [x] Confirm stale or incomplete checks never produce a clean result. Attach repeatable tests, normal and aborted event traces and a phone retry capture.

## SEC-058 Model coupled flight and wind within explicit limits
P2 | feature | maneuvers | L | high | done | SEC-035 SEC-037 SEC-039

The climb and descent cards in `lib/practice/maneuvers.ts` describe energy changes. Build a pure, bounded airborne approximation using fictional trainer coefficients, supplied power and fixed ticks. Couple pitch, trim, roll, rudder, flap drag and gravity. Keep controls, instruments and ground transitions separate.

When comparing [flight model outputs](https://github.com/shashjar/sector/blob/master/docs/product/flight-verification.md#can-two-teams-work-on-different-halves), hold the controls constant through a frame-rate change to isolate any artificial energy gain.

Own: lib/practice/flight/dynamics
- [x] Compare synthetic trimmed cruise, power reduction, pitch change and climbing and turning cases to independently calculated reference trends and numeric tolerances. Demonstrate speed, altitude and bank tradeoffs.
- [x] Check headwind and crosswind change ground velocity while steady air-relative motion remains consistent. Verify heading wrap, units and vertical reference.
- [x] Test repeatability across frame schedules, low-speed warning and explicit unsupported states beyond the envelope. Attach Vitest results and a reference-versus-model table with assumptions and errors.

## SEC-059 Cross-check instruments and operate the avionics
P2 | feature | practice | L | high | done | SEC-045 SEC-051 SEC-058

Build a compact instrument component driven by snapshots, with indicated values separate from simulated truth. Reuse `lib/practice/avionics.ts` and the shared COM controls for one fictional navigation leg. Keep failure injection local to fixtures and leave radio dialogue and cockpit layout untouched.

Expose each [physical control](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#one-place-to-look-and-reach) and displayed indication separately for SEC-105. A pilot must be able to spot a frozen reading without seeing hidden simulation state.

Own: lib/practice/flight/indications app/practice/flight/instruments
- [x] Verify airspeed, attitude, altitude, heading, turn coordination, vertical speed and engine indications in synthetic level, climbing and turning cases with labeled units, lag and tolerances.
- [x] Inject a frozen indication and electrical loss. Check independent instruments continue per specification, unavailable data stays distinct from zero and review exposes the discrepancy.
- [x] Tune and swap COM, select a navigation source and verify course deviation and invalid guidance by keyboard and touch. Attach test traces and phone and desktop captures.

## SEC-060 Rehearse departure or reject the takeoff
P2 | feature | maneuvers | L | high | done | SEC-040 SEC-042 SEC-055 SEC-058

Build a standalone departure drill for the normal takeoff gap in `TODO.md`. Start with a supplied pre-departure snapshot and simulated authority. Transfer motion from ground to airborne dynamics only on modeled liftoff. Leave run-up, controller dialogue and subsequent route sequencing separate.

In the [rejected departure](https://github.com/shashjar/sector/blob/master/docs/product/flight-verification.md#cases-that-catch-convincing-mistakes), a late Tower response must not take focus from braking or resume the roll.

Own: lib/practice/flight/takeoff app/practice/flight/takeoff
- [x] Test absent, wrong-runway, line-up-only and valid takeoff authority. Record premature movement separately from incorrect configuration and provide a hold option.
- [x] Fly a synthetic aligned roll, rotation and initial climb. Check continuous position, ground velocity, fuel and heading under wind across liftoff, tracking centerline deviation and climb trends.
- [x] Inject poor acceleration before liftoff. Compare rejection and continuation with runway remaining, including an overrun case. Attach deterministic traces and decision captures without claiming real performance margins.

## SEC-061 Navigate a leg by landmarks and elapsed time
P2 | feature | navlog | L | high | done | SEC-040 SEC-058

Connect the hidden-ownship request in `TODO.md` to one fictional leg using `lib/practice/navlog.ts` and `lib/practice/route.ts`. Provide a standalone chart, checkpoint estimate and after-attempt comparison using supplied flight traces. Exclude live charts, actual airspace guidance and full itinerary planning.

On the [landmark leg](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#the-continuous-flight), compare predicted and observed crossing times before revealing the path so a learner can explain the drift.

Own: lib/practice/flight/pilotage app/practice/flight/pilotage
- [x] Enter heading, elapsed time and estimated position using visible landmark cues. Hide ownship, answer labels and computed track until submission, including in accessible text.
- [x] Compare synthetic calm and crosswind legs against independent calculations with declared units and heading reference. Show time, along-track and cross-track differences and permit a revised estimate.
- [x] Test lateral and vertical limits of a fictional airspace shelf and a missed checkpoint. Attach boundary tests and phone and desktop before-and-after captures with a diversion decision.

## SEC-062 Fly a straight climb and anticipate level-off
P2 | feature | maneuvers | M | high | done | SEC-040 SEC-058

Make the straight climb card in `lib/practice/maneuvers.ts` an isolated airwork lesson. Begin in stable flight away from the traffic pattern. Use the existing source prompts and fictional trainer targets, with learner-controlled entry and recovery. Defer other maneuvers and course progression.

For [level-off review](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#learn-from-one-moment), contrast two climbs ending at the same altitude with different airspeed trends. A final reading hides the difference.

Own: lib/practice/flight/airwork app/practice/flight/airwork
- [x] Brief clearing, outside reference, instrument cross-checks, intended altitude and discontinuation cues before entry. Distinguish self-reported observations from measured state.
- [x] Run synthetic steady and excessive-pitch climbs. Capture the learner’s response to declining airspeed before showing the comparison and let them discontinue and retry.
- [x] Compare early and delayed level-off with speed, heading and altitude trends through recovery. Attach repeatable traces and a phone review capture without issuing proficiency grades.

## SEC-063 Fly the pattern and choose landing or go-around
P2 | feature | maneuvers | L | high | done | SEC-040 SEC-042 SEC-058

Translate one pattern from the drawing vocabulary in `lib/practice/lesson.ts` into a standalone fictional arrival. Derive progress from motion and runway geometry. Accept supplied authority and produce a touchdown or climb snapshot for downstream drills. Exclude radio generation, traffic sequencing and rollout.

Use the [go-around branch](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#the-continuous-flight) to show how SEC-070 can start another circuit from the actual climb position without snapping to final.

Own: lib/practice/flight/pattern app/practice/flight/pattern
- [x] Exercise synthetic entry, downwind, base and final. Detect wrong-side entry and overshoot from the track without auto-correcting the learner’s path.
- [x] Compare aligned and unstable finals, a withdrawn landing clearance and a learner-initiated go-around. Verify climb continuation never issues touchdown or preserves obsolete clearance.
- [x] Model the flare through first contact within declared limits. Test runway bounds, unsupported contact and ground velocity and fuel transfer without a skipped or double-counted tick. Attach approach traces and phone and desktop decision captures.

## SEC-064 Clear the runway and park the trainer
P2 | feature | taxi | L | high | done | SEC-052 SEC-056

Start this drill from a touchdown snapshot. Combine ground movement, authority and checklist components for rollout, runway vacation, taxi to parking and shutdown. Use authored inbound geometry. Preserve the outbound schematic in `lib/practice/taxi`. Leave end-to-end sequencing and saved reviews separate.

After a [missed exit](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#the-continuous-flight), check that the next route starts at the turnoff actually taken, even if the planned exit was shorter.

Own: lib/practice/flight/parking app/practice/flight/parking
- [x] Replay synthetic touchdown and braking through a turnoff. Verify a missed exit permits continued rollout and a nose past the hold boundary never counts as the whole aircraft clear.
- [x] Test a hold for ground instructions, authorized inbound route, wrong turn and amended parking assignment. Preserve runway protection and previously traveled segments.
- [x] Demonstrate parking, interruption and shutdown with engine, electrical and brake states checked individually. Attach phone and desktop completion captures and normal and incomplete event traces.

## SEC-065 Make a traffic call match what is visible outside
P2 | feature | traffic | M | high | done | SEC-050 SEC-054

Connect neighboring aircraft to the pilot’s view and to an independent runway occupancy check. Keep radio reports distinct from visibility and motion. Use the same fictional geometry and synthetic time as the lesson.

On the [occupied runway](https://github.com/shashjar/sector/blob/master/docs/product/flight-verification.md#can-two-teams-work-on-different-halves), move a neighbor behind the cowling. The visual cue may disappear while occupancy persists.

Own: app/practice/flight/trafficView lib/practice/flight/trafficView tests/flight-visibility.spec.ts
- [x] Project silhouettes with relative bearing, range, occlusion, aircraft blind spots and viewing direction. Include an aircraft behind the pilot and one hidden by the panel. Give equivalent available cues in text without identifying unseen traffic.
- [x] Track protected-area occupancy using the full footprint even when a target cannot be seen or heard. Test simultaneous runway use, a late exit and an interrupted report. Trigger a reviewable scenario conflict without promising separation or auto-flying a resolution.
- [x] Compare two observer positions against hand-computed views. Provide timed captures of the traffic call, sighting opportunity and runway conflict. Verify current and last-reported positions remain distinct in review.

## SEC-066 Brief the flight and decide whether to start
P2 | feature | plan | M | high | done | SEC-036 SEC-052

Prepare a fictional daylight lesson at West ramp. Draw on plan.ts, minimums.ts, walkaround.ts and briefing.ts without opening personal records. Starting the engine should be a decision.

For [a landing lesson](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#stay-ahead-of-the-airplane), have the learner name an objective, a preparation opportunity and a reason they might defer it before starting.

Own: app/practice/flight/preflight lib/practice/flight/preflight tests/flight-preflight.spec.ts
- [x] Brief objective, route out and back, training limits, occupants, fuel assumptions, weather, constraints, alternates and a reason to stop. Offer a short familiarization and a full review from the same scenario.
- [x] Include a walkaround discrepancy, a distracting passenger and a changed notice. Inspect the clue, consult an applicable source, defer, cancel or revise the plan. Preserve unknowns and the learner’s reasoning.
- [x] Demonstrate normal, canceled and unresolved starts with a synthetic state trace and keyboard and phone captures. No real dispatch, computed performance assurance or writes to saved plans.

## SEC-067 Complete a parked radio lesson on a busy channel
P1 | feature | radio | M | medium | done | SEC-036 SEC-046 SEC-049

Connect the fixed Ground exchange to COM, ATIS and timed captions in the review shell. Own the Radio adapter after SEC-044. Provide an early, repeatable lesson without engine, voice or graphics dependencies.

Use the [parked exchange](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#prove-the-conversation-first) to see whether a student can explain the new stopping point using their own notes before seeing the comparison.

Own: app/practice/flight/Radio.tsx app/practice/flight/ParkedLesson.tsx tests/flight-parked.spec.ts
- [x] Start powered and parked. Copy the report, tune, call Ground, repair a partial readback and brief the resulting stop. Render the original exchanges alongside the learner’s own notes only on review.
- [x] Simulate wrong transmit selection, a blocked call and a revised hold. Recover by retuning, requesting repetition or clarification. A replay must never reissue the old crossing.
- [x] Run both text exchanges and interruption paths at 320 px and desktop. Verify exit clears state, no external requests and a repeatable second attempt. Provide captures and the turn log.

## SEC-068 Move from cold start to the departure hold
P2 | feature | taxi | L | high | done | SEC-053 SEC-054 SEC-056 SEC-057 SEC-066 SEC-067

Compose the reviewed trainer, ground view, radio and flow components in a single gate-to-hold rehearsal. Keep the parked drill available. Use starter and engine indications in the ground panel without requiring airborne instruments.

At the [Alpha fork](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#the-view-from-the-seat), open the diagram while braking. The pilot should still have access to the sign, steering and pause.

Own: app/practice/flight/FlightRoom.tsx app/practice/flight/GroundLesson.tsx lib/practice/flight/rampPhase tests/flight-ramp.spec.ts
- [x] Show an interrupted start, checks, ATIS, Ground request and correction, then a learner-drawn brief. Drive the taxi using actual throttle, steering and brakes. Keep chart, signs, location, engine, route and pending calls synchronized.
- [x] Stop, ask for help and rebrief after an amendment. Distinguish holding on Alpha, crossing 18 and stopping on Bravo before 27. Test a new crossing after an amended hold, plus a separate Charlie branch ending for review. Check an unauthorized crossing and an interrupted run-up.
- [x] Demonstrate a fresh cold start and a practice restart at the hold in desktop and phone tests. Start typing mid-taxi. Freeze movement, airtime, pending turns and checklist progress together until explicit resume. Verify typing never leaks into controls.

## SEC-069 Connect the departure call to a lesson beyond the pattern
P2 | feature | maneuvers | L | high | done | SEC-047 SEC-059 SEC-060 SEC-061 SEC-062 SEC-065 SEC-068

Continue the same flight from the hold into the practice area. Bind Tower turns, nearby traffic, the departure drill, instruments, pilotage and one climb exercise to the session. Keep airborne state for the return.

Keep radios and notes usable in [quiet cruise](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#stay-ahead-of-the-airplane) before any arrival prompt. SEC-107 builds on this state without interrupting aircraft control.

Own: app/practice/flight/FlightRoom.tsx app/practice/flight/Outbound.tsx lib/practice/flight/outboundPhase tests/flight-outbound.spec.ts
- [x] Check in, identify another aircraft’s call, handle an extended hold, then depart or reject. Preserve position, fuel, wind, station and open restrictions over liftoff. A spoken clearance cannot move the airplane.
- [x] Navigate to the landmark, identify airspace limits, brief and fly the climb, recover and establish a return plan. Allow a skipped exercise or early return with explicit unresolved goals.
- [x] Run a normal sortie, a cancellation and a missed checkpoint. Show synchronized outside, instrument and radio evidence at handoffs. Verify control stays available during a late transmission.

## SEC-070 Join the pattern with traffic and a second chance
P2 | feature | practice | L | high | done | SEC-048 SEC-063 SEC-069

Continue from the actual end of the lesson, including an early return. Combine the inbound controller, traffic model, cockpit and approach drill. Do not reset to a pre-aligned final.

Check [early preparation](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#stay-ahead-of-the-airplane) before replaying arrival weather. Preserve a current copy, let the learner notice a superseded one and never fill missing fields silently.

Own: app/practice/flight/FlightRoom.tsx app/practice/flight/Inbound.tsx lib/practice/flight/inboundPhase tests/flight-inbound.spec.ts
- [x] Obtain the latest broadcast, plan descent, call Tower with position and intentions, receive an entry and report assignment. Verify track, pattern side, sequence and whether the learner actually reported traffic in sight.
- [x] Put visible traffic on the runway after a “continue” call. Allow an immediate go-around without answering first. Route a later call into an explicit rejoin, a fresh clearance and a full stop.
- [x] Test traffic unseen, changed entry, stale landing permission and normal touchdown. Record one synchronized trace and side-view captures showing where a wrong runway or turn becomes observable.

## SEC-071 Complete a continuous flight back to a secured airplane
P2 | feature | practice | L | high | done | SEC-064 SEC-070

Join touchdown to rollout, Ground, parking and shutdown. Own end-to-end composition after the inbound integration. This is the first uninterrupted engine-off to engine-off flight, still in review.

Compare the [touchdown handoff](https://github.com/shashjar/sector/blob/master/docs/product/flight-verification.md#can-two-teams-work-on-different-halves) on the first and second approaches. Only actual contact starts rollout. No taxi-back turn should survive a go-around.

Own: app/practice/flight/FlightRoom.tsx app/practice/flight/Finish.tsx lib/practice/flight/homePhase tests/flight-complete.spec.ts
- [x] Carry touchdown energy into rollout, pass a missed exit, clear the entire airframe, change station on handoff, request taxi, brief the inbound route, park and secure. Model any second crossing separately.
- [x] Distinguish secured, stopped early, unresolved and unsupported endings. Bind the variant and voice slots to the session, disabled by default. Verify late registration and teardown with a fake adapter. Retain the final review until explicit dismissal. Ending at a gate or engine stoppage elsewhere must not mark a flight complete.
- [x] Run a full uninterrupted flight and one with an amended taxi and go-around. Compare state at every handoff against a checked trace, including elapsed time, fuel and calls. Demonstrate reset without leaked inputs.

## SEC-072 Review the moment a call changed a decision
P2 | feature | debrief | M | medium | done | SEC-037 SEC-044

Build a read-only, in-memory event review using the parked exchange and representative later-phase fixtures. Reuse the debrief point-selection vocabulary. Do not infer a pilot action from a GPX point or overwrite KSQL history.

In the [event review](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#learn-from-one-moment), distinguish a fact learned after the flight from a cue that was available when the pilot acted.

Own: lib/practice/flight/review app/practice/flight/review tests/flight-review.spec.ts
- [x] Align the learner’s original words, what was audible, controller intent, active revision, control actions, indications and resulting path on one clock. Show uncertainty, missing intervals and assistance explicitly.
- [x] Let the learner explain one choice before revealing a comparison, source and question for an instructor. Compare “heard correctly, taxied wrong” with “misheard, stopped safely.” No composite grade.
- [x] Test interrupted and completed traces, transcript-only review, keyboard scrubbing, hiding reference layers and clearing. Show that no movement, microphone, replayed permission or new call results from review.

## SEC-073 Retry a decision without rewriting the flight
P2 | feature | practice | M | high | done | SEC-036 SEC-037 SEC-072

Add an in-memory checkpoint and retry controller. Use a complete scenario snapshot. Preserve KSQL prompt navigation. Expose a branch selector for later composition.

Restore just before an amendment in the [shared history](https://github.com/shashjar/sector/blob/master/docs/decisions/012-chair-flight.md). It should occur once on the new branch even if an old callback also arrives.

Own: lib/practice/flight/retry app/practice/flight/retry tests/flight-retry.spec.ts
- [x] Offer a named checkpoint before a call or action, with context to reorient. Restore aircraft, position, weather, checklist, systems, contacts, radio authority, pending scenario events, time and seed together.
- [x] Fork the attempt, label assists and keep the original evidence distinct. Reject changed content, missing history and invalid snapshots. Rebase only modeled events, never revive device handles, speech jobs or held inputs.
- [x] Prove a late reply, held push-to-talk and stale answer cannot cross branches. Compare same-input replays, changed choices, bounded retries, canceled restart and clean exit with deterministic fixtures.

## SEC-074 Offer a coach without flying the lesson for the learner
P2 | feature | practice | M | high | done | SEC-031 SEC-037 SEC-044

Design a shared cue and workload policy with a single compact coach view. Use the existing drill and decision prompts as inspiration. Start with parked and synthetic airborne scenarios. Leave voice and integrated layout separate.

A [busy pilot](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#stay-ahead-of-the-airplane) may defer a weather copy for traffic. Leave room for the decision and avoid prompting over a critical radio call.

Own: lib/practice/flight/coach app/practice/flight/coach tests/flight-coach.spec.ts
- [x] Let a learner choose coaching, independent practice or a named assist such as holding attitude during typing. Explain exactly who has control, which axes are managed and how to take over. Log every intervention.
- [x] Stage observe, attempt, hint and worked example. Offer immediate pause or discontinuation. Suppress nonessential prompts during a critical maneuver and keep the controller distinct from the instructor.
- [x] Test competing alerts, a refused hint, input takeover, inability to respond, idle recovery, no speech and narrow displays. Verify no hint mutates a clearance or silently credits the learner.

## SEC-075 Hear scripted controller calls on the device
P2 | feature | audio | M | medium | done | SEC-040 SEC-049

A student scanning the runway wants to hear Tower. Follow `components/practice/usePracticeVoice.ts` and decision 011. Add optional local playback for the simulated channel. Use fake voices only in verification.

Delay the mock [device voice](https://github.com/shashjar/sector/blob/master/docs/decisions/011-radio-practice.md) callback until after an amendment. A superseded call must not resume over its replacement.

Own: app/practice/flight/useControllerVoice.ts lib/practice/flight/controllerSpeech tests/flight-controller-voice.spec.ts
- [x] After explicit activation, accept only approved scenario phrase IDs and scripted values. Keep learner text, recognition results and unrevealed turns out of synthesis. Preserve captions and identify the speaker.
- [x] Require an English voice marked local. Reject a remote default. On absence, timeout or playback failure show text immediately. Stop on interruption, retune, pause, hide or exit. Ignore late callbacks. Suppress stale words when synthesis lags behind an amendment.
- [x] Run focused tests with `tests/practiceVoice.ts`. Report queue delay and cancellation under simulated latency. Supply a pronunciation checklist for callsigns, digits, runway sides and handoffs. Leave instructor listening review pending.

## SEC-076 Hold to practice a radio call privately
P2 | feature | audio | L | high | done | SEC-038 SEC-040 SEC-049

A student steering by touch wants to rehearse a reply. Follow decision 008 and `components/shell/voiceRecording.ts`. Keep push-to-talk usable without recording. Optional recording stays in memory for local replay only.

For [local recording](https://github.com/shashjar/sector/blob/master/docs/decisions/008-recordings.md), release the button while the permission prompt is open. Granting permission later should leave the microphone idle.

Own: app/practice/flight/PushToTalk.tsx lib/practice/flight/ptt tests/flight-ptt.spec.ts
- [x] Explain retention before permission. Require separate opt-in and deliberate activation. Show recording state, elapsed time and stop. Offer keyboard, touch, accessible start/stop, bounded playback and discard. No recognition or real transmission.
- [x] Cap capture at 20 seconds. Release tracks on stop. Discard on cancellation, lost focus, retune, pause or exit. Test release during permission, denied access and lost pointer capture while steering.
- [x] Run synthetic recorder and browser tests at 320 px and desktop. Capture recovery, prove late grants close immediately and verify no lingering URLs, uploads, storage or logs.

## SEC-077 Decide whether offline recognition is supportable
P2 | research | speech | M | low | done | SEC-013

A student wants private spoken input. Review decisions 008 and 011 and `docs/providers.md`. Use repository evidence and fictional examples only. No downloads, recordings, inference, provider changes or participant recruitment.

A [local playback voice](https://github.com/shashjar/sector/blob/master/docs/decisions/011-radio-practice.md) establishes nothing about recognition privacy. Identify the separate evidence needed for a credible offline claim.

Own: docs/experiments/flight-offline-speech.md
- [x] Compare a preinstalled device recognizer and a local runtime against typed practice. Document proof needed for offline operation, updates, telemetry, licensing, model redistribution, memory, battery and cancellation. Mark unavailable evidence unknown.
- [x] Specify held-out tests by accent, speech pace and device. Include engine noise, replayed controller speech, silence, confusable callsigns and amended holds. Count critical substitutions, false activations, abstentions and latency separately.
- [x] Walk three fictional cases through explicit stop thresholds. Report whether evidence supports a separate evaluation. Missing rights, privacy or fairness evidence precludes enablement. Require owner approval and instructor review before adoption.

## SEC-078 Qualify one offline speech option against a fixed test set
P3 | research | speech | M | restricted | proposed | SEC-077

Conditional evaluation only. Require separate written approval for the exact local recognizer, runtime, assets, test devices and authorized evaluation corpus. A negative or incomplete SEC-077 finding must not become implicit permission to acquire anything.

In the [trust assessment](https://github.com/shashjar/sector/blob/master/docs/product/flight-verification.md#what-to-measure), isolate fluent but incorrect substitutions of a runway side or a negation from harmless transcription differences.

Own: docs/experiments/flight-speech-evaluation.md
- [ ] Verify usage rights, consent, deletion, model revision, telemetry and offline behavior with outbound access denied. No downloads, paid calls or uploads. Record missing evidence without processing unapproved material.
- [ ] Apply the predeclared thresholds to held-out cases including noise, accents, similar identifiers, silence, negation, corrections and overlapping speech. Report denominators, critical substitutions, uncertainty, latency and resource cost by supported condition.
- [ ] Return a reproducible capability decision with restrictions, failure examples from fictional text and a withdrawal plan. Exclude voices and identifiers from the report. Record untested populations and withhold a recommendation when evidence is insufficient.

## SEC-079 Review a proposed transcript before using it
P2 | feature | speech | L | high | done | SEC-041 SEC-076 SEC-077

Recognition may omit “hold short.” Build a disabled adapter against the SEC-077 contract. Require verified offline capability before real use. Test with stub results only. No acquisition, inference, model changes or network fallback.

Try a draft missing the [hold restriction](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#prove-the-conversation-first). The learner should be able to hear their take and correct the draft before the controller responds.

Own: lib/practice/flight/recognition app/practice/flight/TranscriptDraft.tsx tests/flight-transcript-draft.spec.ts
- [x] Require consent for each take and verify approved capability, version, offline mode and resource bounds. Unknown support leaves replay and typing available. Reject stale, duplicate or timed-out results.
- [x] Present tentative words with playback, edit, discard and explicit confirmation. Keep raw and edited wording distinct in memory. Never send, score, advance or change permissions automatically.
- [x] Exercise uncertain sides, missing holds, engine noise and spoofed playback with synthetic fixtures. Report fallback and cleanup traces, including latency limits. State what mocks cannot establish about accuracy or fairness.

## SEC-080 Fly the complete lesson with optional voice
P2 | feature | audio | L | high | done | SEC-071 SEC-075 SEC-076

A student keeps flying through radio interruptions. Connect hands-free listening and push-to-talk to the typed lesson. Leave a disabled hook for confirmed transcript input. SEC-079 alone cannot enable recognition. Use synthetic events and stub devices only.

Interrupt listening during a [frequency change](https://github.com/shashjar/sector/blob/master/docs/product/flight-verification.md#cases-that-catch-convincing-mistakes). Compare the resulting turn with a typed run to identify duplicate or lost messages.

Own: app/practice/flight/FlightVoice.tsx lib/practice/flight/voiceSession tests/flight-voice.spec.ts
- [x] Rehearse Ground through parking with captions, listening only and private reply playback. Preserve steering and pause access. Never open an ambient microphone. Require submitted text or a confirmed transcript before comparing or responding.
- [x] Interrupt during a handoff and go-around. Recover from permission denial, stalled speech, blocked calls and retune without stale turns, overlapping prompts or lost typed work. Exit clears audio and drafts.
- [x] Compare desktop and phone Playwright traces against typed outcomes. Capture accessible recovery and verify no external traffic or silent grading. Record instructor and physical-device checks still pending.

## SEC-081 Connect confirmed speech to the simulated controller
P3 | feature | speech | L | high | proposed | SEC-078 SEC-079 SEC-080

Only after a favorable capability decision and explicit activation approval, wire a qualified offline recognizer into the optional voice adapter. Keep typing and push-to-talk replay usable when recognition is unavailable. No network fallback or automatic transmission.

Consider an approved recognizer that becomes unavailable after an update. The [withdrawal path](https://github.com/shashjar/sector/blob/master/docs/product/flight-verification.md#before-expanding-access) should preserve the current typed exchange.

Own: lib/practice/flight/offlineAdapter app/practice/flight/FlightVoice.tsx tests/flight-recognized.spec.ts docs/product/flight/voice-review.md
- [ ] Bind a recognized take to one station, aircraft, attempt and pending turn. Offer listen, correct, confirm or discard. Recheck validity at confirmation. Never infer an omitted hold, clearance or callsign.
- [ ] Compare a confirmed reply and a typed equivalent through the same controller. Test timeouts, a second speaker, changed frequency, permission withdrawal, retry and an out-of-date runtime. Stop processing and release memory on exit.
- [ ] Demonstrate the isolated supported configuration, disabled case and revocation with approved synthetic inputs. Document remaining accuracy limits and instructor review. Keep public exposure separately gated.

## SEC-082 Connect coaching, accessible flight steps and review
P2 | feature | practice | L | high | done | SEC-071 SEC-073 SEC-074 SEC-105

Give the continuous lesson a complete learning loop, including a low-motion, nonvisual way to rehearse decisions. Connect existing coach, branch, evidence and pause controls. Keep voice independently optional.

Start the continuous lesson in the [seated 3D cockpit](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#one-place-to-look-and-reach) by default, with a deliberate stepped alternative. Keep location, pending calls and unfinished work across the change.

Own: app/practice/flight/FlightRoom.tsx app/practice/flight/DecisionView.tsx tests/flight-learn.spec.ts
- [x] Choose guided, independent or checkpoint entry. Describe the visible cues in instrument, landmark and clock-relative terms. Support stepwise control changes, reorientation, adjustable pace and explicit control takeover without exposing hidden traffic or reference answers.
- [x] Replay a moment, explain a decision, compare, retry and return to the original attempt. Show which actions were assisted, omitted or impossible to assess in the chosen representation.
- [x] Verify a cold start, radio setup and approach in one seated view with operable controls. Run a text-only flight, an assisted approach and an early stop at desktop and phone widths. Compare outcomes across presentations given identical commands. Confirm no microphone, live data, analytics or persistence.

## SEC-083 Challenge the complete flight with conflicting evidence
P2 | quality | practice | L | high | done | SEC-082

Build an independent scenario suite for the integrated rehearsal. Use authored expectations derived from the reviewed scenario and source register. Avoid computing expected outcomes with the code under test.

Pair [two identical ground tracks](https://github.com/shashjar/sector/blob/master/docs/product/flight-verification.md#cases-that-catch-convincing-mistakes) with different delivery histories. Review should expose the communication difference even when the track is identical.

Own: tests/flight-safety.spec.ts tests/flight-cases docs/experiments/flight-safety.md
- [x] Check every transition on a complete sortie, a rejected departure, a go-around and a branch ending early. Assert movement, issued permission, delivery, acknowledgment and coaching separately. Fail on a fabricated clearance or false completion.
- [x] Inject a similar callsign, wrong side, partial crossing, last-tick cancellation, occupied runway, stale ATIS, invalid coordinates, lost frame and late callbacks. Verify a safe pause or explicit uncertainty without rewriting history.
- [x] Deny network, permissions and storage. Verify no provider, analytics, private logs or leaked handles. Run with multiple seeds and frame schedules. Publish reproducible failures, revision and residual limits.

## SEC-084 Review the rehearsal as an instructor would
P2 | quality | practice | M | high | done | SEC-032 SEC-082

Prepare an edition-specific instructor packet and inspect the integrated experience from the student seat. No recruitment, implied endorsement or operational advice. Keep actual qualified review distinct from an agent walkthrough.

In the [review packet](https://github.com/shashjar/sector/blob/master/docs/product/flight-verification.md#before-expanding-access), ask which cue a student might incorrectly carry into a real airplane and what change would prevent that misunderstanding.

Own: docs/product/flight/instructor-review.md
- [x] Cross-reference the exact build, field, trainee view, scripts, model limits and source revisions. Include perspective and schematic views of both runway encounters, control handoffs and every feedback branch.
- [x] Walk a correct attempt, a cautious stop, a plausible unlisted reply and an unsafe continuation. Check for negative transfer, unrealistic sight cues, missed restrictions and implied proficiency. Include previous taxi findings only where applicable.
- [x] Record open findings with severity, required expertise and retest. Include explicit sign-off fields for named scope, exclusions and invalidation on changes. Leave unsigned material visibly pending.

## SEC-085 Audit use under workload across devices
P2 | quality | practice | M | medium | done | SEC-082

Extend the narrow-screen approach in SEC-015 to the integrated flight. Produce a device and accessibility report with reproducible evidence, without contacting participants or claiming unperformed checks.

Repeat the [narrow-screen check](https://github.com/shashjar/sector/blob/master/docs/product/flight-verification.md#what-to-measure) during a correction with the keyboard open. Can a student find the transmitter and pause without dismissing the draft?

Own: tests/flight-access.spec.ts docs/experiments/flight-access.md
- [x] Exercise keyboard only, simultaneous touch, switch-style activation, large text, reduced motion, high contrast and captions. Check desktop, tablet and 320 px in portrait and short landscape, including an open software keyboard.
- [x] During an amended taxi and a go-around, check outside visibility, focus recovery, pause, flight-control priority and nonduplicated announcements. Verify no color-only indication, hidden answer leakage, time pressure to type or surprise camera movement.
- [x] Provide sanitized captures and a manual screen-reader and motion-comfort protocol. Separate real device results from emulation. Prioritize blocked tasks, propose focused reproductions and require retest.

## SEC-086 Keep a long practice session responsive on modest hardware
P2 | quality | practice | L | medium | done | SEC-082

Use one repeatable local flight to quantify rendering and memory cost. Establish explicit device-specific budgets before measuring. Own adaptive presentation and fallback at the view boundary only. Do not change physics to improve a benchmark.

Preserve [cockpit legibility](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#one-place-to-look-and-reach) and sight lines before landscape detail. Compare the same holding sign and radio setting across quality levels.

Own: app/practice/flight/outside lib/practice/flight/renderBudget tests/flight-performance.spec.ts docs/experiments/flight-performance.md
- [x] Measure cold loading, input-to-display delay, frame intervals, time drift, memory growth and active resources across a full flight and repeated retries. Report device, browser, duration and high percentiles with pass criteria.
- [x] Exercise graphics unavailable, context loss, resizing and background suspension. Reduce decorative detail first. Preserve relevant aircraft, signs, runway geometry and text, or pause and offer a stable alternative.
- [x] Compare event traces before and after degradation. Reject auto-resume, hidden cue loss, growing queues and post-exit work. Confirm no simulator assets on the live map or unrelated practice routes.

## SEC-087 Decide whether to open the reviewed lesson in Practice
P2 | feature | practice | M | high | proposed | SEC-083 SEC-084 SEC-085 SEC-086

Publish only a reviewed scenario and capability set after explicit owner release approval. Completing a packet, passing automated tests or merging a preview never grants approval. Keep the separate taxi gate intact.

Test [withdrawal](https://github.com/shashjar/sector/blob/master/docs/product/flight-verification.md#before-expanding-access) from a bookmarked URL after the scenario version changes. A hidden menu item alone cannot enforce the review boundary.

Own: app/practice/page.tsx app/practice/flight/preview.ts app/practice/flight/page.tsx tests/practice-home.spec.ts tests/flight-release.spec.ts docs/product/flight/release.md docs/providers.md
- [ ] Require recorded qualified review, current evidence and resolved blocking findings for the exact version. Repeat affected safety, instructor and accessibility checks on the final renderer after SEC-086. With missing, expired or mismatched evidence, retain the private build and record the blocker.
- [ ] Show what can be rehearsed, duration, realism limits, device support, privacy and a short starting option. Gate direct links as well as navigation. Disable unreviewed voice, variants and saving independently.
- [ ] Prove default-off, approved-fixture and rollback paths with Practice, KSQL history, taxi, live receiver isolation and the full suite. Record how to withdraw a scenario safely. No deployment or production configuration.

## SEC-088 Decide when to abandon a plan
P3 | feature | scenarios | M | high | done | SEC-071

Use one deterministic weather change or destination closure in the local lesson. Build on lib/practice/scenarioExamples.ts. Test the decision process without predicting real conditions.

In the [changing plan](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#the-continuous-flight), compare an early return with a delayed one. Show only conditions known when the pilot chose.

Own: lib/practice/flight/diversion app/practice/flight/diversion tests/flight-diversion.spec.ts
- [x] Brief two possible outcomes, show only cues available at that time, then let the learner request an update, discontinue airwork, return early or hold the scenario for discussion.
- [x] Update visibility, broadcast revision, traffic and achievable options consistently. A new report never overwrites the original copy or directs the aircraft.
- [x] Compare an early change of plan and a late one. Verify a closed runway cannot receive a new landing clearance. Show a safe stop when no supported alternative remains.

## SEC-089 Recognize a fault and make room to respond
P3 | feature | scenarios | M | high | proposed | SEC-071 SEC-074

Rehearse one electrical fault with secondary radio symptoms. Reuse the fictional equipment dependency map. Preserve opportunities to keep flying, ask for help and stop the scenario. Exclude invented emergency procedures.

Trace an [electrical fault](https://github.com/shashjar/sector/blob/master/docs/product/flight-verification.md#can-two-teams-work-on-different-halves) from bus state to the radio symptom. The learner should see the evidence before seeing the diagnosis.

Own: lib/practice/flight/faults app/practice/flight/faults tests/flight-faults.spec.ts
- [ ] Trigger a repeatable symptom before taxi or inbound. Indicate only what the learner could observe. Keep unaffected equipment and unpowered controls consistent.
- [ ] Record recognition, workload decisions, checks, remaining communications and revised intentions. Provide a sourced discussion stop where the scenario no longer models a valid continuation.
- [ ] Replay both timings and an unrelated wrong-frequency case. Verify no reply from a dead radio, no silent restoration, no required call before control and no unsupported diagnosis in feedback.

## SEC-090 Connect loading and fuel assumptions to the flight brief
P3 | feature | navlog | L | high | done | SEC-035 SEC-066

Add one fictional loading case, separate from the optional SEC-025 arithmetic worksheet. Require an approved instructional data set before scenarios use calculated effects. Never infer performance from personal aircraft notes.

Use the [cruise calculation](https://github.com/shashjar/sector/blob/master/lib/practice/navlog.ts) to check where the loading exercise counts taxi fuel and how it avoids counting reserve as planned burn.

Own: lib/practice/flight/loading app/practice/flight/loading tests/flight-loading.spec.ts
- [x] Let the learner estimate mass, moment, balance, usable fuel and reserve. Apply a changed passenger, baggage or wind input and invalidate earlier answers. Label units, reference datum and non-overlapping phases.
- [x] Distinguish planned quantities from observed burn. Compare density and runway assumptions using only covered conditions. Withhold extrapolations, unresolved units, unavailable curves and inconsistent limits.
- [x] Check two cases by hand, including boundary rounding, zero versus unknown and depleted fuel. Show evidence and questions for an instructor without a dispatch or safety verdict.

## SEC-091 Fly a second leg to a different fictional field
P3 | feature | navlog | L | high | done | SEC-071 SEC-088 SEC-090

Extend the local return exercise to a short cross-country with one alternate. Reuse the shape of navlog.ts and route.ts with invented landmarks. Keep live airport searches and personal routes out of the exercise.

Keep the [destination broadcast](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#stay-ahead-of-the-airplane) available before arrival, subject to simulated reception. A diversion must preserve the old notes without treating them as current for the new field.

Own: lib/practice/flight/crossCountry app/practice/flight/crossCountry tests/flight-cross-country.spec.ts
- [x] Brief checkpoints, terrain, airspace, reporting points, fuel assumptions and alternate before starting. Let the learner estimate position from heading, clock and outside view with ownship hidden.
- [x] Change the headwind or close the destination. Permit a revised estimate and a diversion without teleporting, duplicating fuel, retaining a departed station’s authority or revealing a hidden checkpoint.
- [x] Compare planned versus observed progress on both legs against independent figures. Verify field-relative bearings, destination traffic, handover, missed checkpoint, landing and parking in a complete trace.

## SEC-092 Practice traffic advisories without a tower
P3 | feature | radio | M | high | proposed | SEC-071

Create a separate non-towered daytime scenario using a fictional common traffic advisory frequency. Review applicable US source material before authoring. Never simulate a tower silently disappearing mid-clearance.

Contrast the [towered exchange](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#prove-the-conversation-first) with a shared-frequency call. Hearing another pilot use the same runway number does not establish the airport.

Own: lib/practice/flight/advisory app/practice/flight/advisory tests/flight-advisory.spec.ts
- [ ] Brief wind, runway choice and traffic direction. Rehearse position and intention calls, a runway change, arrival, a conflict, discontinuation and departure from the traffic area.
- [ ] Show conflicting calls, another field sharing a frequency, an aircraft without a call and silence. No advisory grants permission, proves an empty runway or guarantees separation.
- [ ] Run two traffic directions and one no-radio neighbor. Verify no Tower or Ground prompts leak into the exercise, and debrief only observations available to the learner.

## SEC-093 Request flight following and manage handoffs
P3 | feature | radio | M | high | proposed | SEC-045 SEC-069

Add a bounded service request on the fictional outbound leg. Connect COM selection and the simulated transponder from lib/practice/avionics.ts. No live tuning, real service or separation assurance.

During a [handoff](https://github.com/shashjar/sector/blob/master/docs/product/flight-verification.md#can-two-teams-work-on-different-halves), distinguish hearing a new station from checking in successfully, especially after a missed frequency change.

Own: lib/practice/flight/flightFollowing app/practice/flight/flightFollowing tests/flight-following.spec.ts
- [ ] Rehearse an initial request, missing position, assigned code and acknowledgment. Distinguish requested, deferred, unavailable, active and terminated service.
- [ ] Handle traffic not in sight, a missed frequency change and a callsign collision. Require deliberate tune, swap and check-in. A handoff never changes the airplane or confers unrelated airspace permission.
- [ ] Verify invalid digits, a corrected code with leading zeroes, radio loss and return to Tower. Provide synchronized transcripts and panel states for accepted and refused service.

## SEC-094 Build a lesson from reviewed rehearsal segments
P3 | feature | plan | L | high | proposed | SEC-036 SEC-073 SEC-082

Give a learner or instructor a private way to assemble a short practice session from reviewed content. Use the objectives in lib/practice/plan.ts as inspiration. Keep it in memory and avoid importing private lesson notes.

Offer a [landing practice goal](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#stay-ahead-of-the-airplane) and one preparation goal. A repeat can change only the interruption timing while keeping the flight and starting knowledge comparable.

Own: lib/practice/flight/composer app/practice/flight/composer tests/flight-composer.spec.ts
- [ ] Pick objectives, starting phase, traffic load, weather variant, coaching level and stop point. Preview prerequisites, modeled limitations and estimated duration. Allow one setting to change per retry.
- [ ] Validate compatible start and end states, reachable return options and clearance histories. Reject orphaned legs, mixed evidence editions, contradictory weather, arbitrary scripts and unauthorized combinations.
- [ ] Run equivalent brief and full lessons from the same seed. Confirm no answer leakage or impact on saved planners and show how an instructor can reproduce a disputed decision locally.

## SEC-095 Resume a rehearsal on the same device
P3 | feature | storage | L | high | proposed | SEC-017 SEC-073 SEC-082

Evaluate and implement explicit opt-in checkpoint saves only after storage review. Keep transient practice the default. Isolate data from lib/practice/timeline.ts and GPX debriefs.

When returning to a [saved moment](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#learn-from-one-moment) without its private draft, show which part of the conversation must be repeated.

Own: lib/practice/flight/resume app/practice/flight/resume tests/flight-resume.spec.ts
- [ ] Preview what will be kept and for how long. Minimize to versioned scenario state and necessary events. Exclude audio, free text, recognition drafts, device details and personal identifiers. Offer inspection and deletion.
- [ ] Validate bounds, schema, integrity and eligibility. Restore paused and oriented. Require a fresh call when a turn cannot be reconstructed honestly. No implicit grant, resumed device permission or invented credit.
- [ ] Test reload, quota denial, malformed data, content withdrawal, concurrent tabs, deletion, migration and old fixture compatibility. Show recovery without overwriting a newer attempt.

## SEC-096 Connect optional physical flight controls
P3 | feature | practice | M | high | proposed | SEC-038 SEC-053 SEC-058

Let a pilot bind one supported game controller, yoke or pedal set through a browser-supported interface. Preserve touch and keyboard equivalence. No device identifiers, background polling or new device permissions without approval.

Disconnect a controller while a [cockpit control](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#the-view-from-the-seat) is deflected. Check the handover to touch without applying the stale axis value.

Own: lib/practice/flight/hardware app/practice/flight/hardware tests/flight-hardware.spec.ts
- [ ] Offer opt-in detection, identify axes by movement and test neutral, range, reversal, dead zones and duplicate bindings on a stationary preview. Include cancel and reset.
- [ ] Pause safely on disconnect, drift, tab switch or conflicting sources. Require neutral and deliberate resumption. Radio activation must never be silently mapped to an axis.
- [ ] Run synthetic gamepad traces covering jitter, remap, reconnect and input loss on approach. Report tested browser limits and leave untested physical devices explicitly unverified.

## SEC-097 Rehearse changing light and visual references
P3 | feature | practice | M | high | proposed | SEC-054 SEC-070 SEC-086

Add one reviewed dusk or night variant to the fictional field. Make reduced cues part of the lesson by changing which references are visible. Preserve existing day mode.

Compare the same [outside reference](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#the-view-from-the-seat) at dusk and in daylight. A label or text description should not reveal a landmark lost to darkness.

Own: lib/practice/flight/lighting app/practice/flight/lighting tests/flight-lighting.spec.ts
- [ ] Align sun or sky reference, visibility, airport lights, traffic lights, cockpit dimming and landmarks with the same time and location. Describe which cues are approximated or unavailable.
- [ ] Compare daytime and low-light recognition from the same pose. Allow discontinuation when references are insufficient. Avoid flash effects and keep warnings, captions and control labels readable.
- [ ] Test dark and bright displays, low motion, nonvisual descriptions, missing light assets and a low-power renderer. Supply reference captures and a list of limits for instructor review.

## SEC-098 Bound a future instrument rehearsal
P4 | planning | practice | M | high | proposed | SEC-032 SEC-071

Before expanding beyond visual flight, prepare a separate design and evidence assessment for one fictional instrument lesson. Reuse radio and state contracts only where justified. No implementation, real procedures or approach data imports.

Use the [scope review](https://github.com/shashjar/sector/blob/master/docs/product/flight-verification.md#before-expanding-access) to identify which navigation indications would need independent validation before a pilot could rehearse an instrument procedure.

Own: docs/product/flight/instrument-scope.md
- [ ] Trace clearance copy, amendment, navigation source selection, departure, hold, approach briefing, missed approach and diversion. Identify required equipment and data currency at each step.
- [ ] Pair each learning objective with a model limitation, source, test oracle and condition requiring an instructor. Cover mode confusion, a failed indication and stale or ambiguous guidance.
- [ ] Compare tabletop and integrated rehearsal. Identify unmodeled hazards, legal and chart licensing questions and what would require independent approval. Recommend a bounded next experiment or deferral.

## SEC-099 Follow a flight from the observer seat
P3 | feature | traffic | M | medium | proposed | SEC-050 SEC-072 SEC-082

Give enthusiasts and new students an optional read-only seat beside the pilot. Use the same scripted world, radio events and visibility limits as the pilot. Keep this separate from live aircraft history.

Pause the [observer exercise](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#what-to-build-toward) after a traffic report and ask who should respond. Reveal the crew’s choice only after the prediction.

Own: app/practice/flight/observer lib/practice/flight/observer tests/flight-observer.spec.ts
- [ ] Follow one call, predict the addressee and next visible movement, then compare aircraft identity, original wording, outside view and overhead replay at the same tick.
- [ ] Include a similar callsign, delayed report and unobserved target. Separate what was visible, heard and inferred. Avoid implying real pilot intent or showing the answer in advance.
- [ ] Verify no control, clearance, microphone or real traffic changes. Test pause, keyboard, touch, no sound, exit and an explicit new learner attempt without carrying observer answers forward.

## SEC-100 Hear changes in engine power and cockpit alerts
P3 | feature | audio | M | medium | proposed | SEC-051 SEC-059 SEC-080

Give a pilot a supporting sound cue when the modeled trainer changes state. Use original, authorized local nonmusical assets only. Do not copy a simulator sound library or capture a real flight. Keep the lesson complete with audio off.

In the [cockpit](https://github.com/shashjar/sector/blob/master/docs/product/chair-flight.md#the-view-from-the-seat), change power while a radio correction plays. Check that muting the engine cue leaves the exchange intelligible.

Own: app/practice/flight/sound lib/practice/flight/sound tests/flight-sound.spec.ts
- [ ] Map starter, running, power change and one reviewed alert to actual system events. Keep each cue distinct from controller speech. Provide visual and text equivalents without revealing a hidden diagnosis.
- [ ] Make volume, mute, pause and replay independent of live receiver settings. Avoid startling onset, masking radio calls and feeding practice playback back into recognition. Release resources on branch or exit.
- [ ] Test with fake audio, including denied playback, interruption and slow devices. Record asset provenance and limits. Require listening review before enabling a cue and never claim fidelity to a specific airplane.

## SEC-101 Check the N458SP sources against the installed airplane
P1 | research | practice | M | high | owner | -

Establish which details can safely inform an original cockpit. Start with the [SCFC fleet page](https://sancarlosflight.com/fleet/n458sp), [aircraft documents](https://sancarlosflight.com/members/docs/n458sp) and [evidence limits](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#aircraft-reference-and-limits). Use public or explicitly authorized references only.

A prior access test opened the photo and 27 PDF links. Reconcile duplicate guides, the audio-panel mismatch, transponder replacement, autopilot variant and instrument serviceability. Verify current editions before drawing conclusions.

Own: docs/product/flight/n458sp-sources.md
- [x] Reconcile the photographs, aircraft identity, POH applicability, supplements, installed avionics resources and checklist editions. Record permitted citations, dates, revision, locator, confidence and conflicts by subsystem.
- [ ] Distinguish visible placement from verified operation. Trace a radio control and a checklist item back to applicable sources. If access or applicability is missing, record the gap and leave the affected check open.
- [x] Independently review provenance, rights, stale-source handling and what may be represented. Publish no member files, copied assets, private links or credentials. Leave aircraft-specific validation pending qualified review.

## SEC-102 Specify the view and reach from the left seat
P1 | planning | practice | M | high | done | SEC-033 SEC-035

Define an original [three-dimensional flight deck](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#one-place-to-look-and-reach) for the generic trainer. Keep aircraft-specific claims separate. Use SEC-101 findings only where verified and permitted.

Own: docs/product/flight/flight-deck.md
- [x] Specify seated eye range, reference axes, glare shield, windshield, side pillars, panel, pedestal, lower controls, yoke, pedals and trim. Mark known versus approximate dimensions and the sight lines needed on approach.
- [x] Map each visible control to location, physical action, direction, travel, stops, power dependency, indication and accessible equivalent. Identify unsupported items honestly. Include instrument, COM, NAV, audio, transponder and engine controls.
- [x] Walk a cold start, cruise radio setup and go-around from the same seat on paper. Check occlusion, one-handed reach, changing focus and return to the forward view. List unresolved fidelity questions.

## SEC-103 Render the cockpit around a seated pilot
P2 | feature | practice | L | high | done | SEC-040 SEC-054 SEC-102

Create an original 3D cockpit interior with real depth and a shared view through its windows. Prioritize [interior fidelity](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#one-place-to-look-and-reach) over decorative terrain. Use a private fixture and locally authored or licensed assets.

Own: app/practice/flight/interior lib/practice/flight/interior tests/flight-interior.spec.ts
- [x] Render the shell, panel faces, instrument recesses, bezels, yoke, lower controls, windshield and side frames at the specified scale. Demonstrate recognizable forward, down and side views with overlays off. A flat photograph or floating controls cannot satisfy this check.
- [x] Match the eye point and camera to the outside projection. Verify parallax with a translated eye, stable cockpit geometry in bank, accurate occlusion and a smooth return to the previous view after inspecting a gauge.
- [x] Compare sanitized desktop and small-screen captures against the reference plan. Record frame cost, loading, asset rights and cleanup. Exercise reduced motion, graphics loss and a usable alternate representation without losing the session.

## SEC-104 Manipulate physical controls where they sit
P2 | feature | practice | L | high | done | SEC-053 SEC-103

Bind the trainer’s existing actions to the [visible cockpit geometry](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#one-place-to-look-and-reach). A student should rehearse reach, direction and confirmation without opening a separate control dashboard.

Own: app/practice/flight/reach lib/practice/flight/reach tests/flight-reach.spec.ts
- [x] Map discrete positions, spring return, rotary detents and continuous travel to supported switches, starter, throttle, mixture, flaps, trim, yoke, pedals and brakes. Reflect actual setting and motion independently of powered indications.
- [x] Check picking and focus from different eye positions, an obscured switch, a drag off the control and an interrupted hold. Prevent nearby controls, camera gestures and text entry from stealing a flight input.
- [x] Rehearse a flow by pointer, keyboard and touch with hints off. Compare command traces with accessible equivalents, verify handover and demonstrate feedback for unavailable controls. Record limits of physical rehearsal.

## SEC-105 Use the radio and navigation stack in place
P2 | feature | radio | L | high | done | SEC-059 SEC-104

Make the modeled avionics operable directly on the panel. Supply a self-contained cockpit adapter for the SEC-040 registration point. Follow the [equipment boundary](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#aircraft-reference-and-limits). Derive each supported interaction from the selected trainer specification, with no assumption about N458SP equipment.

Test a visible unit with an unavailable function. Keep physical placement, switch state and usable guidance distinct. A manual covering several models cannot enable every mode.

Own: app/practice/flight/stack lib/practice/flight/stack tests/flight-stack.spec.ts
- [x] Operate active and standby COM, transfer, receiver monitoring, microphone selection, volume, NAV tuning and source selection through the visible units. Map supported concentric knobs, push actions and selectors separately. Include transponder code and mode changes. Verify feedback on the correct display.
- [x] Distinguish tuning from transmitting, loading from activating, and selected guidance from usable guidance. Exercise invalid entry, partial input, wrong receiver, loss of power and recovery. No real station or navigation service.
- [x] Capture a destination weather setup while preserving the intended working frequency. Compare the panel, audio routing, indications and event history after zoom and recenter. Check neighboring knobs and keyboard and touch equivalents.

## SEC-106 Brief what to prepare before each busy phase
P1 | planning | plan | M | medium | done | SEC-031 SEC-033

Turn a learner’s objective into [opportunities to prepare](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#stay-ahead-of-the-airplane). Use a fictional trip to a nearby towered field for landing practice, then home. Produce a reusable lesson outline and expected event traces.

Own: docs/product/flight/anticipation.md
- [x] Map the objective, current obligations, useful preparation, dependencies, observable cues, invalidation and safe deferral across departure, cruise, arrival, repeated circuits and return. Separate reminders from controller messages.
- [x] Compare early weather copy, a reasonable deferral during traffic and an interrupted copy. Include a changed runway and a single-receiver constraint. Identify where multiple task orders make sense.
- [x] Walk the same lesson in guided and independent modes. State what can be inferred from events, what requires the learner’s explanation and what needs instructor review. No fixed countdown or universal operating procedure.

## SEC-107 Prepare destination weather while still in cruise
P2 | feature | radio | L | high | done | SEC-046 SEC-049 SEC-069 SEC-106

Use a short, airborne fixture to [get ahead of the arrival](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#stay-ahead-of-the-airplane). The learner may choose to prepare before a prompt. Use the current radio and clock interfaces so a second airport and detailed interior can integrate later.

Own: lib/practice/flight/arrivalPrep app/practice/flight/arrivalPrep tests/flight-preparation.spec.ts
- [x] Let the pilot find a fictional destination channel, configure reception, listen from mid-loop, copy useful fields, stage a next frequency and return to the working channel. Respect equipment capabilities, simulated reception limits and transmit selection.
- [x] Interrupt with an addressed call or workload change. Allow deferral, resumption and a new broadcast without completing missing words or overwriting notes. Show how a runway change affects the planned arrival without issuing authority.
- [x] Verify voluntary early preparation, late preparation and deliberate deferral from identical cruise starts. Check retained control, station, clock, unfinished notes and actual copy at arrival. No live data or microphone.

## SEC-108 Debrief when the workload built up
P2 | feature | debrief | M | high | done | SEC-082 SEC-107

Help the learner notice [what was still outstanding](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#stay-ahead-of-the-airplane) as workload rose. Use observable events and a learner explanation. Avoid timing grades or claims about mental state.

Own: lib/practice/flight/workload app/practice/flight/workload tests/flight-workload.spec.ts
- [x] Align preparation opportunities, actual actions, conflicting demands, stale information and later consequences. Distinguish an unavailable cue, missed opportunity, conscious deferral, assisted action and unknown reason.
- [x] In guided practice offer an optional open question during a quiet interval. Keep independent practice free of answer cues. Never interrupt a critical maneuver or turn a coach hint into a controller instruction.
- [x] Replay from before the interruption with the original choices intact. Compare early and delayed copies, a justified deferral and a changed ATIS. Show the outstanding tasks at first contact, then let the learner choose one change to practice.

## SEC-109 Fly out for repeated landing practice and return home
P2 | feature | practice | L | high | ready | SEC-091 SEC-105 SEC-108

Integrate the [complete lesson](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#stay-ahead-of-the-airplane) in a private variant with the seated cockpit as the default view. Use two reviewed fictional fields, a focused landing objective and configurable interruptions. Leave existing short drills available.

Own: app/practice/flight/landingLesson lib/practice/flight/landingLesson tests/flight-landing-lesson.spec.ts
- [ ] Start from parking or the equivalent cruise snapshot. Navigate, prepare destination weather using the physical stack, rebrief, join the pattern and perform a landing or go-around. Keep one aircraft, traffic picture, radio history and fuel state.
- [ ] Support another reviewed circuit via a full stop and taxi-back with fresh instructions. Allow discontinuation, a changed entry or a return home. No automatic reset, recycled landing clearance or implied departure permission.
- [ ] Complete a return through parking and shutdown. Repeat with one changed factor and compare workload and objective evidence. Verify an early stop and an interrupted checklist on desktop and touch. Keep the lesson gated pending review.

## SEC-110 Validate an aircraft-specific cockpit variant
P3 | feature | practice | L | high | proposed | SEC-101 SEC-105 SEC-109

Build and evaluate a private N458SP configuration against [verified references](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#aircraft-reference-and-limits) using original artwork and approved facts. Missing rights, conflicting sources or a partial equipment match preclude an aircraft-specific fidelity claim.

Include a mismatched audio-panel guide, a superseded transponder record and an obscured second radio in the review. Withhold any unsupported model or mode even if it appears in a generic guide.

Own: lib/practice/flight/aircraftVariants/n458sp tests/flight-configuration.spec.ts docs/product/flight/configuration-review.md
- [ ] Compare configuration-specific locations, control motions, power paths, indications, avionics modes, checklist applicability and sight pictures with the dated evidence register. Document differences from the generic trainer and suppress unsupported actions.
- [ ] Exercise start, tune and monitor, interrupted flow, approach and shutdown. Record mismatches from a pilot’s viewpoint. Verify changed revisions invalidate affected evidence and a missing profile never silently substitutes another airplane.
- [ ] Provide a reproducible expert walkthrough, review status and withdrawal criteria. Keep the profile private and clearly provisional until actual qualified review and separate release authorization. No member files or personal flight details.

## SEC-111 Explore optional VR for chair flying across headsets
P4 | research | practice | M | medium | proposed | SEC-085 SEC-086 SEC-105

A seated student wants to lean past the yoke, glance through the side window and reach for a radio knob without leaving the flight. Evaluate the Meta Quest 3S first. The [ordinary browser lesson](https://github.com/shashjar/sector/blob/master/docs/product/cockpit.md#optional-headsets) must remain complete on desktop and phone without a headset. Include older hardware and an upgrade path for different or future devices.

Write a feasibility note using public platform documentation and the existing fictional Trainer A exercises. Investigate WebXR as a candidate. Compare capabilities and input profiles independently of brand. Record uncertainty and the physical tests still needed. This proposal covers research only. No implementation, device access, dependencies, tracking collection, paid services or release.

Own: docs/experiments/flight-headsets.md
- [ ] Trace a seated scan, lean, COM 2 tune and transfer while monitoring COM 1, and return to the outside view. Describe how head movement, a handheld controller and an accessible alternative would use the same aircraft state and visible controls. Looking alone must never actuate a control.
- [ ] Compare Quest 3S, an older or less capable headset, another vendor’s device and an unknown future device. Distinguish stereo display, position and orientation tracking, controller bindings, recentering and optional hand input. Separate documented support from measured behavior and unverified assumptions. Specify safe behavior for missing capabilities and permission refusal.
- [ ] Specify how to pause, release held inputs and resume deliberately after tracking loss, headset removal or exit. Preserve the flight, draft, frequency, position and lesson clock. Define checks for comfort, legibility, latency and privacy. Include an end-to-end desktop and phone comparison covering keyboard, touch, captions, text steps, retry and debrief without VR, extra downloads or headset prompts.
