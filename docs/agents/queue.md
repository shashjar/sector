# Sector assignments

Check [GitHub issues](https://github.com/shashjar/sector/issues) and `npm run agent:status` for ownership and eligibility. The initial briefs below are ordered within priority. The metadata line gives priority, role, area, size, risk, initial state and prerequisites. Paths after **Own** reserve the expected writes. Read dependencies freely. All briefs use local fixtures and zero paid requests. Public reference research is allowed where specified. Keep raw data and private notes out of reports.

## SEC-001 Find a second airport for callsign evaluation
P1 | research | speech | M | low | ready | -

All 76 radio examples in `scripts/speech/follow-up.md` come from KAGC. Review public dataset documentation for another airport with timed utterances and candidate traffic. No downloads, listener recordings or account creation.

Own: docs/experiments/airport-sources.md
- [ ] Compare at least two plausible sources or document the search and decisive gaps. Cite revisions, access terms, attribution, redistribution and processing limits.
- [ ] Specify how to align traffic, sample clipped suffixes and hold out speakers or dates. Flag unknown permissions.
- [ ] Recommend one bounded pilot or explain why none qualifies. Verify links and reproduce the selection rationale independently.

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
P1 | quality | traffic | S | low | ready | -

Two instances should respect the same snapshot age and cooldown. Use `docs/traffic-cache.md` and the private Redis test harness. No hosted Redis or provider requests.

Own: app/api/traffic/redis.test.ts docs/experiments/redis-local.md
- [ ] Run `SECTOR_TEST_REDIS=1 npm test -- app/api/traffic` with Redis 7 and confirm the integration cases ran. Flag any skipped checks.
- [ ] Map evidence to coalescing, timestamp preservation, cooldown, recovery and late writes. Add a deterministic regression only for an uncovered case.
- [ ] Report commands, versions and gaps between the local adapter and production. Do not infer deployment status.

## SEC-006 Write a production traffic verification plan
P1 | planning | traffic | S | low | ready | -

Read `app/api/traffic/shared.ts` and `docs/traffic-cache.md`. Design a low-volume procedure for an authorized operator. No configuration changes or production calls.

Own: docs/traffic-verification.md
- [ ] Distinguish CDN, process and shared-store hits using instance evidence, Redis metrics and preserved timestamps.
- [ ] Specify prerequisites, caps, abort conditions, rollback and redactions. Never intentionally exhaust a provider quota.
- [ ] Walk a synthetic hit and an inconclusive sample through the decision tree. Explain what still needs an operator.

## SEC-007 Audit the next chart changeover
P1 | quality | data | S | low | ready | -

Read the two bundled manifest pairs, `lib/nasr.ts` and `scripts/frequencies.md`. Check the transition and expiry behavior with synthetic clocks. Leave generated data untouched.

Own: lib/nasr.test.ts tests/nasr.spec.ts
- [ ] Confirm both datasets change together before, at and after the boundary. Cover expiry of the last release and an already open session.
- [ ] Identify the next required paired refresh from the manifests. Add missing boundary assertions only.
- [ ] Run the NASR, chart and frequency unit suites and the NASR and map-key browser cases. Report current coverage and gaps.

## SEC-008 Specify one taxi exercise
P1 | planning | taxi | M | low | ready | -

Students can already respond verbally in `lib/practice/lesson.ts`. Design one simulated trace, compare and retry loop. Review `components/practice/Pattern.tsx` and saved timeline compatibility. No live map or operational airport guidance.

Own: docs/product/taxi.md
- [ ] Show desktop, narrow and keyboard flows, including first use, undo, empty submission and retry. Keep the answer hidden until comparison.
- [ ] Define a shared typed contract for graph, clearance, attempted path, stops and feedback with two worked synthetic examples.
- [ ] Explain diagram provenance, instructor review and simulation labeling. Identify the smallest useful release and request owner acceptance of the contract.

## SEC-009 Validate a scripted taxi route
P1 | feature | taxi | M | medium | proposed | SEC-008

Implement the accepted contract in pure TypeScript. Compare a student's ordered route and stops with scripted expectations. Keep rendering, live data and saved lesson changes out of scope.

Own: lib/practice/taxi
- [ ] Test an exact route, an omitted segment, a wrong turn, missing stop, unscripted crossing, ambiguous branch and partial response.
- [ ] Return deterministic feedback tied to the first relevant divergence without mutating the scenario. Preserve uncertainty.
- [ ] Run focused domain tests and standard checks. Include input and output for a correct and a divergent synthetic attempt.

## SEC-010 Draw a simulated taxi route
P1 | feature | taxi | L | medium | proposed | SEC-008

Build the interactive diagram against the accepted contract with local fixtures. Keep navigation, validation and the existing lesson untouched until integration.

Own: app/practice/taxi/Diagram.tsx app/practice/taxi/controls.tsx app/practice/taxi/diagram.module.css
- [ ] Support pointer and keyboard selection, undo, reset and explicit stop markers. Provide a readable ordered text equivalent.
- [ ] Keep simulation status visible and the answer hidden. Verify focus and a 320px viewport with no horizontal overflow.
- [ ] Demonstrate both input paths in a temporary local harness. Supply screenshots and remove the harness before handoff.

## SEC-011 Connect taxi practice and feedback
P1 | feature | taxi | M | medium | proposed | SEC-009 SEC-010

Integrate the accepted diagram and validator as one discoverable practice exercise. Follow `app/practice/page.tsx` and `tests/practice-home.spec.ts`. Keep attempts in memory. Defer lesson timeline changes and amendments.

Own: app/practice/taxi app/practice/page.tsx tests/taxi.spec.ts tests/practice-home.spec.ts docs/providers.md
- [ ] From Practice, attempt, compare, retry and exit. Explain the first mismatch without grading real-world ability.
- [ ] Exercise correct and incorrect routes at desktop and phone widths, using keyboard and pointer. Assert no live or model requests.
- [ ] Run taxi and practice browser suites. Provide screenshots and document data handling. Leave analytics opt-in for a separate decision.

## SEC-012 Design a scripted radio conversation
P1 | planning | radio | M | low | ready | -

Use `components/shell/ReplyRecorder.tsx`, `readbacks.ts` and the avionics trainer as context. Propose a simulated first-contact exchange with a text fallback. No new microphone access, inference or transmission.

Own: docs/product/radio.md
- [ ] Diagram idle, listening, responding, clarification, blocked audio, retune and exit states. Separate simulated and live capture.
- [ ] Trace a successful exchange, a similar callsign and an amended instruction. Show how the learner retries without losing context.
- [ ] Split deterministic behavior from optional speech work. Include acceptance tests, privacy decisions and dependencies.

## SEC-013 Define how to compare readbacks
P1 | research | radio | M | low | ready | -

Investigate typed responses against fictional scripted instructions. Compare `components/shell/readbacks.ts` with `app/api/ground/instructions.ts`. Do not loosen the live verifier or submit microphone audio.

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

Follow a learner from practice home through a KSQL drill, a cockpit exercise and debrief. Use synthetic inputs in an isolated browser. Report findings without redesigning screens.

Own: docs/experiments/mobile-practice.md
- [ ] Check 320px and tablet widths, keyboard focus, touch controls, overflow, simulation labeling and return navigation.
- [ ] Run the practice-home, practice, drill and debrief browser cases. Record browser, viewport, expected and actual behavior.
- [ ] Rank reproducible issues by user impact with sanitized screenshots or report the clean paths checked. Propose focused regressions.

## SEC-016 Investigate exercise registration
P2 | planning | practice | S | low | ready | -

Trace adding an exercise through `app/practice/page.tsx`, `lib/pageView.ts`, browser navigation and data-flow docs. Evaluate contention before proposing a refactor.

Own: docs/product/registration.md
- [ ] Compare current integration with a minimal alternative using two concurrent exercise examples. Count shared edits.
- [ ] Preserve explicit analytics selection, static routes, accessibility and test coverage.
- [ ] Recommend the smallest justified change, or deferral. Verify against the actual exercise list and tests.

## SEC-017 Audit saved practice compatibility
P2 | quality | storage | M | low | ready | -

Inspect `lib/practice/timeline.ts`, aircraft and panel stores and saved plan readers. Use fictional older and malformed records in isolated tests only.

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

Compare the PR workflow with the Playwright inventory and recent changes. Evaluate selection offline. Keep workflow permissions and live services unchanged.

Own: docs/experiments/browser-coverage.md
- [ ] List baseline, affected and extended suites. Identify unmatched files and shared components with broad impact.
- [ ] Use Playwright list mode to verify selection for an exercise, route, map, audio and direct spec edit.
- [ ] Document missing regressions and runtime tradeoffs. Recommend one measurable improvement or explain why coverage is sufficient.

## SEC-020 Probe interrupted listening
P2 | quality | audio | M | low | ready | -

Study `useReplay.ts`, `useSegmenter.ts`, `useTranscripts.ts` and `tests/clips.ts`. Combine simulated drops, retunes and delayed responses. Do not contact live receivers.

Own: tests/interrupted-listening.spec.ts
- [ ] Inventory existing cases first. Exercise one uncovered sequence with synthetic streams and deterministic delayed requests.
- [ ] Check late results, replay cleanup and receiver context. Assert replay-only clips stay local.
- [ ] Repeat the targeted spec three times. If already covered, document equivalent evidence instead of adding a duplicate.
