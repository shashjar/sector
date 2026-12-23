# Sector assignments

Check [GitHub issues](https://github.com/shashjar/sector/issues) and `npm run agent:status` for ownership and eligibility. The briefs below are ordered within priority. The metadata line gives priority, role, area, size, risk, published baseline and prerequisites. Update the baseline at proposal, approval, any required owner review and verified completion. The dispatcher overlays private work in progress. See [the handoff](../../PROGRESS.md) for evidence. Paths after **Own** reserve the expected writes. Read dependencies freely. All briefs use local fixtures and zero paid requests. Public reference research is allowed where specified. Keep raw data and private notes out of reports.

## SEC-001 Find a second airport for callsign evaluation
P1 | research | speech | M | low | owner | -

All 76 radio examples in `scripts/speech/follow-up.md` come from KAGC. Review public dataset documentation for another airport with timed utterances and candidate traffic. No downloads, listener recordings or account creation.

Own: docs/experiments/airport-sources.md
- [x] Compare at least two plausible sources or document the search and decisive gaps. Cite revisions, access terms, attribution, redistribution and processing limits.
- [x] Specify how to align traffic, sample clipped suffixes and hold out speakers or dates. Flag unknown permissions.
- [x] Recommend one bounded pilot or explain why none qualifies. Verify links and reproduce the selection rationale independently.

## SEC-002 Prepare a blinded listening review
P1 | research | speech | S | low | ready | -

A second human needs to assess the provisional labels in `scripts/speech/radio.ts` without seeing model output. Design a local worksheet. Do not contact reviewers or relabel the dataset.

Own: docs/experiments/listening-review.md
- [ ] Separate the blank reviewer form from the adjudication key. Distinguish unintelligible, absent, identifiable and missing-candidate cases.
- [ ] Define disagreement handling and report denominators for links, runway sides and controller actions.
- [ ] Walk through two synthetic disagreements. Show that disputed fields can be omitted independently and never claim human review occurred.

## SEC-003 Define the speech migration decision
P1 | research | speech | M | low | ready | -

Use `scripts/speech/comparison.md`, `follow-up.md` and the route tests to design a paired evaluation. Recheck the recorded retirement date against public provider documentation. Change no model settings.

Own: docs/experiments/speech-migration.md
- [ ] Specify fixed and held-out cohorts, repeated noisy parallel runways, clipped callsigns, silence and readback controls.
- [ ] Define go/no-go criteria for new errors, withholding, latency and cost. Include a request ceiling with retries and an approval step before spending.
- [ ] Trace one historical wrong-side example through the rule. Include rollback and replay-only fallback if no candidate qualifies.

## SEC-004 Classify missing aircraft links
P1 | research | speech | M | low | ready | -

Check whether missing identifiers, missing candidates or conservative matching explain the three lost links in `scripts/speech/follow-up.md`. Use existing local artifacts only. Leave confidence thresholds unchanged.

Own: docs/experiments/link-loss.md
- [ ] Account for rows 16006, 16008 and 180021 separately. Distinguish observed evidence from unknown causes. If cached records are unavailable, specify the missing inputs and checkpoint.
- [ ] Report incorrect links, abstentions and exclusions separately. Include the denominator for each group.
- [ ] Run `node scripts/speech/score.mts` as a synthetic control and explain its limits. Record a reproducible analysis without raw speech or private paths.

## SEC-005 Verify shared traffic behavior locally
P1 | quality | traffic | S | low | owner | -

Two instances should respect the same snapshot age and cooldown. Use `docs/traffic-cache.md` and the private Redis test harness. No hosted Redis or provider requests.

Own: app/api/traffic/redis.test.ts docs/experiments/redis-local.md
- [x] Run `SECTOR_TEST_REDIS=1 npm test -- app/api/traffic` with Redis 7 and confirm the integration cases ran. Flag any skipped checks.
- [x] Map evidence to coalescing, timestamp preservation, cooldown, recovery and late writes. Add a deterministic regression only for an uncovered case.
- [x] Report commands, versions and gaps between the local adapter and production. Do not infer deployment status.

## SEC-006 Write a production traffic verification plan
P1 | planning | traffic | S | low | ready | -

Start from the local-only results in `docs/experiments/redis-local.md`. Read `app/api/traffic/shared.ts` and `docs/traffic-cache.md`. Design a low-volume procedure for an authorized operator. No configuration changes or production calls.

Own: docs/traffic-verification.md
- [ ] Distinguish CDN, process and shared-store hits using instance evidence, Redis metrics and preserved timestamps.
- [ ] Specify prerequisites, caps, abort conditions, rollback and redactions. Never intentionally exhaust a provider quota.
- [ ] Walk a synthetic hit and an inconclusive sample through the decision tree. Explain what still needs an operator.

## SEC-007 Audit the next chart changeover
P1 | quality | data | S | low | owner | -

Read the two bundled manifest pairs, `lib/nasr.ts` and `scripts/frequencies.md`. Check the transition and expiry behavior with synthetic clocks. Leave generated data untouched.

Own: lib/nasr.test.ts tests/nasr.spec.ts
- [x] Confirm both datasets change together before, at and after the boundary. Cover expiry of the last release and an already open session.
- [x] Identify the next required paired refresh from the manifests. Add missing boundary assertions only.
- [x] Run the NASR, chart and frequency unit suites and the NASR and map-key browser cases. Report current coverage and gaps.

## SEC-008 Specify one taxi exercise
P1 | planning | taxi | M | low | owner | -

Students can already respond verbally in `lib/practice/lesson.ts`. Design one simulated trace, compare and retry loop. Review `components/practice/Pattern.tsx` and saved timeline compatibility. No live map or operational airport guidance.

Own: docs/product/taxi.md
- [x] Show desktop, narrow and keyboard flows, including first use, undo, empty submission and retry. Keep the answer hidden until comparison.
- [x] Define a shared typed contract for graph, clearance, attempted path, stops and feedback with two worked synthetic examples.
- [x] Explain diagram provenance, instructor review and simulation labeling. Identify the smallest useful release and request owner acceptance of the contract.

## SEC-009 Validate a scripted taxi route
P1 | feature | taxi | M | medium | proposed | SEC-008

After acceptance of SEC-008, implement the contract in `docs/product/taxi.md` in pure TypeScript. Compare a student's ordered route and stops with scripted expectations. Keep rendering, live data and saved lesson changes out of scope.

Own: lib/practice/taxi
- [ ] Test an exact route, an omitted segment, a wrong turn, missing stop, unscripted crossing, ambiguous branch and partial response.
- [ ] Return deterministic feedback tied to the first relevant divergence without mutating the scenario. Preserve uncertainty.
- [ ] Run focused domain tests and standard checks. Include input and output for a correct and a divergent synthetic attempt.

## SEC-010 Draw a simulated taxi route
P1 | feature | taxi | L | medium | proposed | SEC-008

After acceptance of SEC-008, build the interactive diagram against `docs/product/taxi.md` with local fixtures. Keep navigation, validation and the existing lesson untouched until integration.

Own: app/practice/taxi/Diagram.tsx app/practice/taxi/controls.tsx app/practice/taxi/diagram.module.css
- [ ] Support pointer and keyboard selection, undo, reset and explicit stop markers. Provide a readable ordered text equivalent.
- [ ] Keep simulation status visible and the answer hidden. Verify focus and a 320px viewport with no horizontal overflow.
- [ ] Demonstrate both input paths in a temporary local harness. Supply screenshots and remove the harness before handoff.

## SEC-011 Connect taxi practice and feedback
P1 | feature | taxi | M | medium | proposed | SEC-009 SEC-010

Use the integration contract in `docs/product/taxi.md` to connect the accepted diagram and validator as one discoverable practice exercise. Follow `app/practice/page.tsx` and `tests/practice-home.spec.ts`. Keep attempts in memory. Defer lesson timeline changes and amendments.

Own: app/practice/taxi app/practice/page.tsx tests/taxi.spec.ts tests/practice-home.spec.ts docs/providers.md
- [ ] From Practice, attempt, compare, retry and exit. Explain the first mismatch without grading real-world ability.
- [ ] Exercise correct and incorrect routes at desktop and phone widths, using keyboard and pointer. Assert no live or model requests.
- [ ] Run taxi and practice browser suites. Provide screenshots and document data handling. Leave analytics opt-in for a separate decision.

## SEC-012 Design a scripted radio conversation
P1 | planning | radio | M | low | ready | -

Build on the first-call self-review in `app/practice/atis/` and typed exercises in `app/practice/readback/`. Review `components/practice/usePracticeVoice.ts`, `components/shell/ReplyRecorder.tsx` and the avionics trainer. Propose a simulated first-contact exchange with a text fallback. No new microphone access, inference or transmission.

Own: docs/product/radio.md
- [ ] Diagram idle, listening, responding, clarification, blocked audio, retune and exit states. Separate simulated and live capture.
- [ ] Trace a successful exchange, a similar callsign and an amended instruction. Show how the learner retries without losing context.
- [ ] Split deterministic behavior from optional speech work. Include acceptance tests, privacy decisions and dependencies.

## SEC-013 Define how to compare readbacks
P1 | research | radio | M | low | ready | -

Start with the four fictional calls and listed field alternatives in `lib/practice/readback.ts` and its tests. Identify where equivalent or ambiguous responses need additional evidence. Compare `components/shell/readbacks.ts` with `app/api/ground/instructions.ts`. Do not loosen the live verifier or submit microphone audio.

Own: docs/experiments/readback-cases.md
- [ ] Include equivalent phrasing, omitted hold, changed side, changed numbers, cancellation, similar identifiers and uncertain text.
- [ ] Cover callsign, runway, heading, altitude, frequency and squawk with expected field-level feedback.
- [ ] Independently trace a positive, negative and ambiguous example. Record uncertainties for instructor review.

## SEC-014 Plan takeoff and landing cards
P2 | planning | maneuvers | S | low | ready | -

Extend the design of `lib/practice/maneuvers.ts` on paper. Review public handbook references. No invented performance values or changes to the exercise.

Own: docs/product/landing-cards.md
- [ ] Map normal, crosswind, short-field and soft-field variants to source edition and section for both phases.
- [ ] Compare sight cues, energy management and reasons to discontinue. Distinguish generic study prompts from aircraft-specific needs.
- [ ] Check every source and flag missing aircraft or instructor input. Include one example interaction and review checklist.

## SEC-015 Audit narrow-screen practice
P2 | quality | practice | M | low | ready | -

Check the current large-text navigation from `c3d209c`. Follow a learner from practice home through a KSQL drill, a cockpit exercise and debrief. Use synthetic inputs in an isolated browser. Report findings without redesigning screens.

Own: docs/experiments/mobile-practice.md
- [ ] Check 320px and tablet widths, keyboard focus, touch controls, overflow, simulation labeling and return navigation.
- [ ] Run the practice-home, practice, drill and debrief browser cases. Record browser, viewport, expected and actual behavior.
- [ ] Rank reproducible issues by user impact with sanitized screenshots or report the clean paths checked. Propose focused regressions.

## SEC-016 Investigate exercise registration
P2 | planning | practice | S | low | ready | -

Trace adding an exercise through `app/practice/page.tsx`, `lib/pageView.ts`, browser navigation and data-flow docs. Use the ATIS and traffic recall additions as concrete examples. Evaluate contention before proposing a refactor.

Own: docs/product/registration.md
- [ ] Compare current integration with a minimal alternative using two concurrent exercise examples. Count shared edits.
- [ ] Preserve explicit analytics selection, static routes, accessibility and test coverage.
- [ ] Recommend the smallest justified change, or deferral. Verify against the actual exercise list and tests.

## SEC-017 Audit saved practice compatibility
P2 | quality | storage | M | low | ready | -

Inspect `lib/practice/timeline.ts`, aircraft and panel stores and saved plan readers. Include the existing conflict and failed-read checks for `components/practice/Question.tsx` in the baseline. Use fictional older and malformed records in isolated tests only.

Own: docs/experiments/practice-storage.md
- [ ] Map keys, schema versions, deletion paths, recovery behavior and references between stores.
- [ ] Run targeted unit tests and simulate an older record, invalid record and storage failure. Check historical prompts stay unchanged.
- [ ] Report reproducible data-loss risks and regression proposals. Never open or clear a personal profile.

## SEC-018 Account for transcription latency
P2 | research | speech | M | low | ready | -

Trace the path from `public/worklets/` through `useTranscripts.ts` and both model routes. Compare the timing boundaries with `scripts/speech/evaluate.ts`. No new telemetry.

Own: docs/experiments/latency.md
- [ ] Separate segmentation, waiting, upload, speech, matching and presentation. Label unmeasured terms.
- [ ] Design an offline timing fixture with a backlog, silence and a cancelled clip. Avoid double-counting overlapping requests.
- [ ] Reconcile one synthetic timeline by hand. Propose a bounded measurement that records no audio or identifiers.

## SEC-019 Audit browser coverage
P2 | quality | tooling | S | low | ready | -

Compare the PR workflow with the Playwright inventory and recent changes. Evaluate `scripts/verify.py` offline, including the radio and listening selection changes from `0845bf4`. Keep workflow permissions and live services unchanged.

Own: docs/experiments/browser-coverage.md
- [ ] List baseline, affected and extended suites. Identify unmatched files and shared components with broad impact.
- [ ] Use Playwright list mode to verify selection for an exercise, route, map, audio and direct spec edit.
- [ ] Document missing regressions and runtime tradeoffs. Recommend one measurable improvement or explain why coverage is sufficient.

## SEC-020 Probe interrupted listening
P2 | quality | audio | M | low | owner | -

Study `useReplay.ts`, `useSegmenter.ts`, `useTranscripts.ts` and `tests/clips.ts`. Combine simulated drops, retunes and delayed responses. Do not contact live receivers.

Own: tests/interrupted-listening.spec.ts
- [x] Inventory existing cases first. Exercise one uncovered sequence with synthetic streams and deterministic delayed requests.
- [x] Check late results, replay cleanup and receiver context. Assert replay-only clips stay local.
- [x] Repeat the targeted spec three times. If already covered, document equivalent evidence instead of adding a duplicate.

## SEC-021 Find the calls I flagged in a busy transcript
P1 | feature | speech | S | medium | proposed | -

A listener can flag an error, then lose the clip as new calls arrive. Add a “Flagged by me” choice to the existing transcript filter. Use the local flags already supplied by `components/scope/recentCallsigns.ts`. Keep bookmarks, matching and retention unchanged.

Own: components/shell/filterTranscript.ts components/shell/filterTranscript.test.ts components/shell/TranscriptSearch.tsx tests/transcript-search.spec.ts
- [ ] Include all three flag reasons once per clip. Search inside original words only. Never restore corrections, aircraft links, instruction chips or verified tags for a flagged clip.
- [ ] Clearing the last flag or evicting the last match leaves an empty filtered view with Clear available. Keep full-clip replay and the existing stop control for hidden playback. Listen first and retuning clear the search.
- [ ] Run filter unit tests and transcript-search, listen-first and bookmarks browser cases. Test keyboard and 320px with a synthetic multi-speaker clip. Verify no extra requests or storage.

## SEC-022 Mark where to start the next replay
P1 | feature | audio | S | medium | proposed | -

To hear a clipped suffix again, listeners currently have to seek by hand each time. Let them mark one position in the selected replay, then play from that mark on demand. Use the playback bar’s existing `replay.seek` callback. Leave capture, decoding, shortcuts and bookmark format alone.

Own: components/shell/ReplayBar.tsx tests/replay.spec.ts
- [ ] Set or replace the mark during playback. Show the offset in seconds, allow clear and retain it after the clip finishes. Play once from there at the selected speed. Ordinary Play still starts at zero.
- [ ] Discard the mark when the selected clip changes or the bar unmounts. Keep only the clip ID and offset in memory. New arrivals cannot move the mark to another clip. No automatic repeats, uploads or extra audio URLs.
- [ ] Extend the synthetic replay spec for seek, speed, decoder fallback, stop, eviction and retune. Exercise keyboard and a 320px phone, including playback in Listen first. Run the replay and audio-controls cases.

## SEC-023 Explain when a selected aircraft’s position is estimated
P1 | feature | traffic | S | medium | proposed | -

An enthusiast sees a moving symbol beside “Last position” in aircraft details. Explain how the displayed position relates to the last report. Read `project` in `components/scope/useTraffic.ts` and `deadReckon` in `lib/aviation.ts`. Use the existing selected contact and avoid additional network calls. Leave polling, projection math, trails and camera behavior unchanged.

Own: components/shell/AircraftPanel.tsx components/shell/AircraftPanel.test.ts tests/traffic-display.spec.ts
- [ ] Distinguish a projected symbol from an unchanged reported point using the actual projected and reported positions. Keep the original report age. A nonzero age alone cannot establish projection.
- [ ] Offer a short explanation of the straight-line estimate and its limits during turns. Preserve unknown speed or track, zero speed and true track 000°. On loss remove the estimate and preserve recent exchanges. Never suggest separation or intent.
- [ ] Use synthetic selected contacts covering movement, stationary, missing data, stale loss and return. Run AircraftPanel and trafficFrames tests plus traffic-display and follow in Chrome. Check narrow layouts without per-frame screen reader announcements.

## SEC-024 Sketch opposite traffic patterns on one fictional runway
P2 | feature | practice | M | medium | proposed | SEC-011

After reviewing the first airport exercise, give a learner a way to test whether they understand a pattern beyond memorizing the KSQL sketch. Offer a separate optional simulation from KSQL setup. State that the field is fictional and the side is supplied by the exercise. Leave `Pattern.tsx`, lesson data and saved sketches intact.

Own: components/practice/Setup.tsx components/practice/PatternDrill.tsx lib/practice/patternDrill.ts lib/practice/patternDrill.test.ts tests/pattern-drill.spec.ts
- [ ] Use an original north-up schematic. Given the same runway and either left or right traffic, let the learner place the downwind leg and indicate direction. Accept taps and named keyboard controls. Hide reference geometry and answer text until comparison.
- [ ] Show the attempt first, then a distinguishable reference and an instructor question. Retry from blank, swap sides and exit without starting a lesson or changing setup. Cite a verified public FAA pattern reference by edition and section. No real airport procedures or live data.
- [ ] Test mirrored placement and direction independently. Run the new unit and browser cases plus practice and timeline. Check empty submission, retry, focus return and touch at 320px.

## SEC-025 Work out the fuel beyond cruise
P2 | feature | navlog | M | high | proposed | -

The navigation log totals only checked cruise legs. Add an optional arithmetic exercise below the existing totals. Let the learner enter fictional quantities in US gallons for start, taxi, climb, descent and a separate reserve allowance. Keep the current cruise calculation and label intact.

Own: app/practice/navlog/NavigationLog.tsx app/practice/navlog/FuelWorksheet.tsx lib/practice/fuelWorksheet.ts lib/practice/fuelWorksheet.test.ts tests/navlog.spec.ts
- [ ] Require an attempted total including reserve before showing the additions. Separate expected consumption from fuel set aside. For a synthetic 10 gal cruise, 0.5 start, 0.5 taxi, 2 climb, 1 descent and 3 reserve, show 14 planned for consumption and 17 including reserve. Sum unrounded values using the calculated cruise total and check the aggregate is finite.
- [ ] Distinguish blank from explicit zero. Reject negative, nonfinite and out-of-range arithmetic. Invalidate comparison on edits or unchecked legs. Keep inputs in memory. Supply no performance defaults, regulatory minimum or flight recommendation.
- [ ] Explain the assumed non-overlapping phases. Verify and cite public FAA study references for any instructional claims and flag missing aircraft-specific inputs. Run worksheet, navlog and entry unit tests plus the navlog browser cases for blocked legs, changed wind, replacement and reset.

## SEC-026 Rehearse a passenger conversation before departure
P2 | feature | scenarios | S | low | proposed | -

Add one fictional example to Judgment scenarios. Parked with an instructor, a learner has just finished a passenger briefing. Reveal that the passenger is uncomfortable speaking up when confused. Ask what the learner would say next in their own words. Reuse the existing choice, reasoning and pressure replay loop.

Own: lib/practice/scenarioExamples.ts lib/practice/scenarios.test.ts tests/scenarios.spec.ts
- [ ] Write three distinct, defensible responses with different passenger reactions and follow-up questions. Keep the opening neutral so each existing replay adds only one pressure. Avoid aircraft-specific procedures, legal assertions and scored answers.
- [ ] Keep the event hidden at entry, require an explanation before the outcome and conceal prior answers during replay. Preserve the custom alternative. Allow ending without saving any learner response.
- [ ] Run scenarios unit and browser tests. Exercise the new example with keyboard and touch, including a rushed departure replay. Confirm the saved script format is unchanged and no microphone or service requests occur.

## SEC-027 Attach a lesson reference to my instructor question
P2 | feature | practice | S | medium | proposed | -

The KSQL self-check lists references, while the Question dialog saves plain text. Let a student attach one reference from the revealed step to their draft without retyping it. Use only the static titles and links in `lessonSources` from `lib/practice/lesson.ts`.

Own: components/practice/Decision.tsx components/practice/Question.tsx tests/practice.spec.ts
- [ ] Offer the action after reveal only. Preview the step title, chosen source title and URL alongside the existing editable question. Never append setup details, answers or notes. Preserve the single text key, explicit Save and Clear actions and 600-character limit.
- [ ] Cancel leaves the old question intact. Warn before overflow, preserve the draft on failed save and never silently truncate or replace text. Verify recovery if a read fails and the next write would succeed. Treat saved text as inert even when it contains a URL. Restore focus after dismissal. Opening the editor makes no external requests.
- [ ] Run practice and drill browser cases at desktop and phone widths with synthetic old questions, a full draft and blocked storage. Check retry hides the action, normal Question still works and a saved citation survives reload as text.

## SEC-028 Find checks I missed across practice sessions
P2 | feature | practice | M | medium | proposed | -

A student reviewing saved KSQL timelines can see individual misses but has to open every session to find repetitions. Add a short, read-only list inside Saved timelines using the existing archive. Leave the active session, storage format and journal alone.

Own: components/practice/Timeline.tsx lib/practice/repeatedChecks.ts lib/practice/repeatedChecks.test.ts tests/timeline.spec.ts
- [ ] Count an explicitly missed check once per saved session. Group by lesson and reading revisions, step ID and title. The two `taxi-route` variants in `lesson.ts` must stay separate. Hints, marks and abandoned responses alone never count.
- [ ] Show up to three checks seen in at least two sessions, most recent miss first. Link each to the latest matching saved moment and its historical sources. Offer a return path. Present self-reports without inferring proficiency or readiness.
- [ ] Recompute on deletion and cross-tab updates. Preserve unreadable storage and unsafe-link handling. Run repeatedChecks and timeline unit tests and the timeline browser suite with synthetic older revisions, repeat attempts and keyboard navigation. No new keys or requests.

## SEC-029 Compare two moments in a flight debrief
P2 | feature | debrief | M | medium | proposed | -

A learner reviewing a turn can inspect one GPX sample at a time. Let them pin a first point, move the existing slider to a second point and inspect the interval in file order. Reuse `analyzeTrack` and the synthetic example in `app/practice/debrief/example.ts`. Keep the pin in memory and the existing notes export unchanged.

Own: app/practice/debrief/FlightDebrief.tsx app/practice/debrief/Interval.tsx lib/practice/interval.ts lib/practice/interval.test.ts tests/debrief.spec.ts
- [ ] Identify both point numbers and timestamps. For a connected interval, show elapsed time and the sum of consecutive horizontal distances. Explain sampling limits. Never infer turns, pilot actions or clearances. Allow replacing and clearing the pin.
- [ ] If any break lies between the endpoints, withhold interval totals and identify the first break. On the sample flight, points 11–12 span the gap and points 12–13 are connected. Handle reverse selection, the same point, missing time and clock reversal. Avoid remeasuring the entire track on every slider tick.
- [ ] Run interval and debrief unit tests plus the isolated debrief browser suite. Verify keyboard, touch at 320px, preserved annotations, cleared selection after Start over and no maps, uploads or new stored data.

## SEC-030 Try a short oral question from a lesson plan
P3 | feature | plan | M | medium | proposed | -

A student preparing for an oral can open FAA links from Study matches but cannot rehearse a follow-up there. Start with the Traffic pattern match in `lib/practice/planTopics.ts`. Add one locally scripted knowledge question followed by one risk-management variation. Preserve the planner’s existing original-note matching and version history.

Own: app/practice/plan/PlanBuilder.tsx app/practice/plan/Worksheet.tsx app/practice/plan/OralPractice.tsx tests/plan.spec.ts
- [ ] Verify the exact task, element identifiers, source edition and scope in the public FAA Private Pilot Airplane ACS and applicable handbook. Cite each self-check. Leave flight skill assessment to the instructor and flag any source conflict.
- [ ] Identify the exercise as a simulation. Ask for the learner’s own answer first, then reveal a comparison and a changed situation. Keep the follow-up answer hidden until a second attempt. Support retry and a question to discuss with an instructor. No grading, speech capture or inference.
- [ ] Run plan unit and browser cases with a positive match, an excluded topic and an unrelated draft. Confirm a rebuilt or reopened plan clears answers and that saving, printing and navigation never carry them. Test keyboard and narrow-screen return to the worksheet.
