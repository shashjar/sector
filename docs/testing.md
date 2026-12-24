# Verification profiles

Work from the assignment checkout. Pick the smallest check that reproduces the problem, then verify the integrated behavior. Run all commands from the repository root.

| Level | Command or action |
| --- | --- |
| Focused | `npm test -- lib/practice` or another Vitest path. Run specific specs against a fresh production build. Use list mode to inspect selection |
| Completion | `npm run agent:verify` runs lint, Vitest, Python discovery, production build and affected browser cases. Set `CHROME_CHANNEL=chrome` for installed Chrome |
| PR | [Checks](../.github/workflows/checks.yml) run on the merge result against its first parent. All PRs keep practice, replay, student and transcript checks |
| Extended | `npm run agent:verify -- --full` runs every browser spec. Also available weekly and by manual workflow dispatch. Use [synthetic soak instructions](../README.md#extended-audio-test) for lifecycle changes |
| Explicit external work | Live smoke, hosted traffic, new model calls, real recordings and deployment checks require specific authorization. A skipped check is never a pass |

Use `npm run agent:verify -- --list` to preview selection. Local default is the merge base with `master` (or `origin/master` when there is no local master), including uncommitted and untracked paths. Pass `--base <starting-sha>` when working from another branch or after committing directly on master. Use `--browser-only` after a fresh build. Unset `SECTOR_URL`. The verifier uses the worktree's Playwright port. The existing browser command still supports a deliberate server override.

For [taxi practice](product/taxi.md#run-a-local-review), verify both builds. With `SECTOR_TAXI_PREVIEW=1` set for the build and tests, exercise the Practice link, trace, comparison, retry and exit. Rebuild and test with the variable unset to verify the missing link and direct 404.

### Flight preview

When adding a lesson, check [registration and direct access](product/registration.md) separately. Include keyboard return, enlarged text and page view filtering. A successful static build lists preview routes even when they return 404.

The [selector](../scripts/verify.py) chooses files independently of preview flags. Flight changes include the room guard and the matching adapter where available. Shared changes use representative checks. Keep lazy imports such as Radio → GroundLesson and Seat → ReachDeck in `FLIGHT_EDGES`. Use `--full` for all [private mounts](../tests/flight-fixture/README.md) after broad fixture changes.

[Conflicting evidence](experiments/flight-safety.md) covers the running West ramp through verified shutdown. Recheck the same track with two different radio histories, a clipped transmission, late withdrawal and unavailable browser capabilities after changing the clock, clearance or review. Run the one-worker suite with the private preview enabled.

[Access under workload](experiments/flight-access.md) covers a correction with reduced keyboard space, simultaneous pedal inputs, captions, forced colors, doubled text and a go-around over a draft. Repeat the real-device checks separately.

[Rendering and recovery](experiments/flight-performance.md) compares two full flights and ten retries under controlled frame delivery. The optional `SECTOR_FLIGHT_PROFILE=1` wall-clock cases must run separately on a quiet host. Check actual delays and interrupted windows alongside the deterministic tests. Use a physical device before making any responsiveness claim.

[Cross-country](../tests/flight-cross-country.spec.ts) exercises both fields from cruise to shutdown, a conflicting reporting point, the go-around decision under manual control and the banked cockpit. The [trace checks](../lib/practice/flight/crossCountry/flight.test.ts) audit every sample and the [chart checks](../lib/practice/flight/crossCountry/navigation.test.ts) use independently calculated legs.

[Workload review](../tests/flight-workload.spec.ts) compares the pre-contact interval, the pilot’s actual copies and the later Tower result. Recheck a same-tick ATIS revision, a traffic call in progress, a deferred old copy, banked retry suppression and a surviving reason on a second try. Exercise **Guide** and **Text steps** separately.

[Landing practice](../tests/flight-landing-lesson.spec.ts) covers early stop from the seat, both taxi-backs, tuning the destination Tower too early, interruption and an alternate shutdown on touch. The [independent route checks](../lib/practice/flight/landingLesson/index.test.ts) include going around after the first full stop. Verify that a retry from the stand labels the shared approach. Hold Space through a blur at a phase change and check both the clock and focus before pressing it again.

Clock changes also affect [step timing and view parity](../tests/flight-stepped.spec.ts), [the continuous learning loop](../tests/flight-learn.spec.ts), [weather decisions](../tests/flight-diversion.spec.ts) and the [synthetic listening adapter](../tests/flight-voice.spec.ts). Check a paused handoff and a radio receipt between samples. Software WebGL under contention can fall back to the text panel. For cockpit assertions, wait for a presented picture and confirm the same canvas stays active. A radio-only assertion can also exercise the explicit fallback, provided usable readings remain visible.

Compare registration without starting a browser. Playwright can list skipped cases and omit entire gated suites.

```sh
unset SECTOR_FLIGHT_PREVIEW SECTOR_TAXI_PREVIEW SECTOR_URL
npm run test:browser -- --list 'flight-.*\.spec\.ts$'
SECTOR_FLIGHT_PREVIEW=1 npm run test:browser -- --list 'flight-.*\.spec\.ts$'
```

For execution, start with the same unset flags. Run `npm run agent:verify` on the flight diff for the direct 404 and private mount. Then run `SECTOR_FLIGHT_PREVIEW=1 npm run agent:verify` for a fresh build and matching tests. Only this second build should open `/practice/flight` directly. Neither build should link to it from Practice. The taxi switch stays independent.

At [`c8e3c70`](https://github.com/shashjar/sector/commit/c8e3c70ce92f5bb88843ed346834da48d7f01eaf), listing the regular build found 435 cases. Listing with both previews on found 465. The direct taxi 404 case belongs to the regular build only. The [combined run](../PROGRESS.md#current-work) covered all 466 distinct cases across both lists, including the four separate timing probes. Compare the file, source line and case name to identify overlap. A passed timing probe only confirms measurement.

### Offline map checks

Use [the offline map fixture](../tests/offlineMap.ts) for local map workflows. Leave `VERCEL_ENV` unset for the local build and server. The production hosting flag adds a request for `/_vercel/insights/script.js` which the offline fixture deliberately blocks. It requires a loopback server. Intercept the expected service requests on `page` before navigation. It blocks service workers, outside sockets and any unhandled traffic. The raster is a synthetic single-color tile. Keep tests of normal motion and chart layers separate from rapid airport data checks.

Run `npm run test:browser -- tests/airport.spec.ts tests/map.spec.ts tests/map-link.spec.ts tests/map-view.spec.ts tests/map-recovery.spec.ts tests/map-pick.spec.ts tests/follow.spec.ts tests/receivers.spec.ts tests/readbacks.spec.ts --workers=1`. The [delayed start](../tests/airport.spec.ts) holds both the airport directory and tiles, releases only the directory and verifies KSQL weather and search before completing the tile request. It does not depend on which request started first.

The [saved map test](../tests/map-view.spec.ts) waits for the Street layer, center and zoom to persist, then records a fresh traffic request after the cooldown. A previous request at the same center may have a different radius. Check the first request after both a reload and a return from practice against that settled view.

The marker tests wait for an interactive pointer, click once and check the actual details or follow state. A retrying click can toggle the selection off. The receiver case loads the airport directory and observes the primary and backup requests before waiting for a playable local clip. These focused scenarios omit regional chart geometry. Keep the full overlays in the separate map checks.

The [readback cases](../tests/readbacks.spec.ts) use two synthetic clips and local transcript responses. Reveal the pilot reply, check that the original turn words are highlighted and play each clip. Compare left and right on the same heading. [Ambiguous words and abbreviated identifiers](../components/shell/readbacks.test.ts) get no cue. Pairing alone cannot confirm a readback.

## Pick checks by risk

| Area | Look for |
| --- | --- |
| Audio | Synthetic MP3, rapid retune, blocked autoplay, replay cleanup, queue cancellation, replay-only privacy. Run extended soak for resource changes |
| Speech | `npm test -- app/api/ground app/api/transcribe scripts/speech` and `node scripts/speech/score.mts`. Inspect false links, side changes, false actions and exclusions individually |
| Traffic | Age, backoff, contention, failed refreshes and overlays. With local Redis 7 run `SECTOR_TEST_REDIS=1 npm test -- app/api/traffic` and verify all integration cases executed |
| Weather | Stale, partial and recovered reports, wind components and station identity |
| Charts | Both manifests, expiry, airport selection, map key and [paired rebuild checks](../scripts/frequencies.md#two-cycle-release) |
| Practice | Start, attempt, feedback, retry, return and service isolation. Test old saves, malformed records and deletion where applicable |
| Interface | Desktop and phone, keyboard and touch, dense data, focus, scrolling and recovery. Capture only synthetic content |

Selection is a heuristic. Add any missed cross-area cases manually. Run full checks for shared behavior. Review which services a new spec intercepts before scheduling it. Never weaken assertions or replace a failed run with an unexplained retry.
