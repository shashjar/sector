# Sector handoff

**December 24, 2026** · [Previous deliveries](docs/completed.md) · [Starting revision](https://github.com/shashjar/sector/commit/305f137)

## Current work

**First outcome** · Get a response from Ground at West ramp, miss a restriction, repair the readback and retry. Start from the walkthrough, evidence rules and event examples in SEC-031–033. SEC-012 and SEC-013 supply the radio dialogue and comparison cases. Follow the [milestone index](docs/product/flight-queue.md) and the [queue](docs/agents/queue.md) for dependencies.

**Scope** · The owner authorized the Ready work and incremental promotion of SEC-031–077, 079–080, 082–086, 088, 090–091 and 101–109 as prerequisites clear. Open only the next assignments being worked. Keep unfinished simulation inaccessible in default builds. No release, deployment, paid inference or new data acquisition. SEC-101 permits read-only N458SP reference research with no redistribution of member material.

**Tracking** · The starting comparison matched all 110 briefs to GitHub, including 11 completed issues. Use the primary checkout for reservations and [hosted updates](docs/agents/github.md). The direct Python client could not resolve GitHub here. Paginated GitHub CLI data passed the same report. Project 2 still denied access. With board permission, [compare each card](https://github.com/users/shashjar/projects/2/views/1) to its issue, attach missing issues and correct Status, including earlier Inbox imports and closed cards.

**Taxi preview** · SEC-009–011 are complete. Keep this independent exercise disabled in normal builds pending [instructor review](docs/product/taxi.md#release-checks). KSQL taxi remains verbal.

**Cockpit and workload** · [SEC-101–110](docs/product/flight-queue.md#rehearse-in-a-seated-cockpit) are proposed in issues #104–113. The [N458SP reference check](https://github.com/shashjar/sector/issues/104) remains open. A separate Cloud access test opened the public cockpit photo and all 27 PDF links after sign-in. Next, reconcile the [equipment and revision discrepancies](docs/product/cockpit.md#aircraft-reference-and-limits) against applicable sources. The test did not establish current configuration or redistribution rights. Generic cockpit design and the [cruise preparation exercise](docs/product/cockpit.md#stay-ahead-of-the-airplane) can progress independently of aircraft-specific verification.

## Development log

These checks use fictional inputs unless noted. Follow the issue links for tested commits, evidence and review details. [The queue](docs/agents/queue.md) records dependencies and acceptance criteria.

| Issue | Result and independent check | Limitation or next check |
| --- | --- | --- |
| [SEC-032](https://github.com/shashjar/sector/issues/35) | [Instruction and rights register](docs/product/flight/evidence.md) · Checked the separate crossing and stop against the original excerpt and graph. Walked the conflicting checklist, blocked amendment and missing license. | The cited AIM edition, specific script, placement and illustrations still need qualified review. |

## Completed assignments

| Issue | Verified result | Remaining work |
| --- | --- | --- |
| [SEC-001](https://github.com/shashjar/sector/issues/1) | [KBTP and ATCO2 source comparison](docs/experiments/airport-sources.md) · `1263bdd` | KBTP is the recommended candidate. No samples acquired. Authorize any data acquisition separately. |
| [SEC-005](https://github.com/shashjar/sector/issues/5) | [Local traffic coordination](docs/experiments/redis-local.md) · 28 tests including four Redis cases | Production sharing remains unverified. SEC-006 plans that check. |
| [SEC-007](https://github.com/shashjar/sector/issues/7) | [Paired rollover and expiry](tests/nasr.spec.ts) · `c52d8c0` | Refresh the pair before expiry. The test change left the data untouched. |
| [SEC-008](https://github.com/shashjar/sector/issues/8) | [Fictional taxi contract and examples](docs/product/taxi.md) · `7a5e7d4` | KSQL remains verbal. The standalone exercise still needs instructor review. |
| [SEC-009](https://github.com/shashjar/sector/issues/9) | [First divergence and uncertainty](lib/practice/taxi/index.test.ts) · [`b5b8144`](https://github.com/shashjar/sector/commit/b5b8144) · 31 taxi tests and an independent walk of all 13 reachable states | Keep the reference and the excerpt aligned during instructor review. |
| [SEC-010](https://github.com/shashjar/sector/issues/10) | [Diagram and controls](app/practice/taxi/Diagram.tsx) · `a58b1e0` · touch and keyboard at four widths, 13 editing states and 12 comparisons | Keep crossings separate and the reference hidden while editing. |
| [SEC-011](https://github.com/shashjar/sector/issues/11) | [Integrated preview](tests/taxi.spec.ts) · `94200ea` · trace, compare, retry, exit and default 404 verified | Instructor review before release. No saved attempts. |
| [SEC-020](https://github.com/shashjar/sector/issues/20) | [Interrupted listening](tests/interrupted-listening.spec.ts) · `c4e5da9` | Reconnect, retune, late responses and replay cleanup were tested with synthetic inputs. Live conditions remain outside this test. |
| [SEC-021](https://github.com/shashjar/sector/issues/22) | [Flagged calls](tests/transcript-search.spec.ts) · `6e07daf` · original words, whole clips, eviction and empty results | Keep derived matches hidden for flagged calls. |
| [SEC-022](https://github.com/shashjar/sector/issues/23) | [Replay marks](tests/replay.spec.ts) · `1782961` and `dc6ee59` · 18 seek trials, speed changes, fallback, retune and eviction | A mark lasts only for the selected clip in the open bar. |
| [SEC-023](https://github.com/shashjar/sector/issues/24) | [Position estimates](tests/traffic-display.spec.ts) · `605d517` and `2d54985` · projection, unchanged points, loss, return and Follow | [Phone sheet occlusion](TODO.md#inbox) before Follow remains open. |

## Product and verification

- **Combined checks** · `dc6ee59` passed `npm run agent:verify -- --base 1380aa9 --full` in the default configuration with local Redis and simulated traffic. Lint, TypeScript, build, 1,073 Vitest tests, 24 Python tests and all 176 Chromium cases passed. Practice omitted the taxi link and the direct route returned 404. An earlier preview run passed 175 of 178 cases. The guide and slider fixes below resolved all three failures. A fresh preview build passed all 27 focused browser cases plus a 320 px test combining flagged search, replay markers and Listen first. Testing used offline fonts, synthetic fixtures and system Chromium. No live providers, model calls or deployment.

- **Taxi route** · [Build the preview](docs/product/taxi.md#run-a-local-review). Open Practice → Skills & review, cross 18, turn onto Bravo and cross 27. Compare, then retry with a stop before 27. The worked example appears only after comparison. The preview passed keyboard, touch, exit and retry checks without external requests or storage. Check the script and drawing with an instructor before release.
- **Taxi diagram** · Tests traced to the Alpha fork, tried Charlie, undid the turn, chose Bravo and marked a stop using both touch and keyboard. A render check with the domain fixture verified that the second line appeared only in review. All 74 selected Chromium cases passed on the combined taxi changes. The temporary diagram harness was removed. See [integration notes](docs/product/taxi.md#one-shared-contract).
- **Taxi validator** · Run `npm test -- lib/practice/taxi` for [the scripted examples](docs/product/taxi.md#comparison-and-examples). Trace Alpha across 18 to Bravo and mark the stop before 27 for a match. Crossing 27 instead reports an unscripted crossing at step 5. Only the script is compared. Attempts stay in memory.
- **Flagged calls** · Flag a transcript or callsign error and choose **Flagged by me** in Search transcript. The recording appears once, with its original words and no inferred aircraft links or instructions. Try a query with no matches while replaying to reach Stop. Clear returns to the list. Eleven browser cases covered search, Listen first and bookmarks, including a 320 px keyboard check, eviction and retune.
- **Replay seeking** · A range input followed by a change event could restore the previous progress reading while playing. With a synthetic phone clip, the native player recorded a seek to 2, then 9, then an unwanted return to about 2.5 seconds. The slider now seeks on input alone. [The regression test](tests/replay.spec.ts) verifies the two requested positions before moving the mark.
- **Replay** · Mark the start of a suffix while playing, let the clip end, then use **Play from** at a slower speed. The mark survives Stop and new calls. Changing the selected clip or unmounting the playback bar discards it. Desktop, Listen first at 320 px, short landscape displays, decoder fallback, retune and eviction were exercised with simulated clips.
- **Listen first** compares a typed attempt with the original AI transcript. Check the flagged wording against replay, then retry. The comparison does not grade the listener.
- **Flight practice → Radio & traffic** offers [ATIS](app/practice/atis/), [readbacks](app/practice/readback/) and [traffic recall](app/practice/traffic/). Try one line at a time, change a runway side or follow a round by ear. All three use fictional scripts and optional local voice. SEC-012 and SEC-013 cover clarification, amendments and broader phrasing.
- **KSQL instructor questions** recheck browser storage before replacing or clearing saved text. Failed reads offer retry. The original storage key remains. See [delivery history](docs/completed.md) for the changes and tests.
- **Traffic sharing** · [#32](https://github.com/shashjar/sector/pull/32) lets nearby views share a snapshot and filters each reply to the requested radius. A competing area can wait up to two seconds locally. In the [single-process simulation](docs/experiments/traffic-sharing.md), ten viewers in one metro went from 44% of requests refused to zero. Widely separated views can consume more provider calls. Poll frequency and the provider gate are unchanged.
- **Aircraft positions** · [#33](https://github.com/shashjar/sector/pull/33) projects from full report age. Device clock jumps clear old snapshots without shortening cooldowns. [Synthetic estimates](docs/experiments/traffic-positions.md) improved for straight flight and patterns but worsened for older reports in steep circles. Select a target and expand **Estimated map position** or **Last reported position**. The age always refers to the report. On loss the estimate disappears and recent exchanges remain available.
- **First listen** · The selected contact could appear after a slow click and before a test retry. The test continued clicking a button that had disappeared. A 700 ms delay reproduced the failure. The revised check still requires step four, the expected aircraft and its estimated position before starting Follow. Both guide cases passed twice.
- **Position disclosure checks** · The combined tree passed lint, TypeScript, production build, 1,070 Vitest cases including Redis and all 16 traffic simulations, 24 Python tests and 172 Chromium cases. Independent review verified keyboard focus after scrolling the 320 px Follow sheet. Physical devices and screen readers remain untested.
- **Traffic verification** · The combined tree passed lint, production build, 1,035 Vitest cases including local Redis and 16 simulation scenarios, 24 queue tests and 52 Chrome cases. No live provider or hosted checks. Include CDN timestamp behavior and shared-store contention in [SEC-006](https://github.com/shashjar/sector/issues/6) planning.
- **Product baseline** · At `7896981` lint, production build, 991 Vitest tests with local Redis, 13 Python tests, 169 Chrome tests and 32 targeted WebKit tests passed. Automated accessibility checks covered 24 states. A muted local voice completed 57 phrases. Physical phones, screen readers, pronunciation and instructor feedback remain separate checks.
- **Closure checks** · A fresh production build at `1da6ebe` passed 55 traffic and chart unit tests with Redis enabled and six Chrome cases for NASR, map key and interrupted listening. The source study and taxi specification match the independently reviewed artifacts. All 24 queue tests passed at `8262dcd`.

## Upcoming work

- **Data** · The [next chart manifest](public/data/next/chart/manifest.json) starts December 24, 2026 at 09:01 UTC. Complete the next [paired refresh](scripts/frequencies.md#two-cycle-release) before **January 21, 2027 at 09:01 UTC**.
- **Speech** · All 76 real clips in the [103-clip comparison](scripts/speech/follow-up.md) came from KAGC. Labels still need independent human review. The eight-case synthetic baseline uses an older matcher. Recheck the February 26, 2027 retirement date recorded in [the backlog](TODO.md) during SEC-003. Model spending and production changes require separate decisions.
