# Sector handoff

**December 23, 2026** · [Practice and listening changes through `7896981`](https://github.com/shashjar/sector/compare/2aeebe6...7896981) · [Queue and tracking changes through `8262dcd`](https://github.com/shashjar/sector/compare/7896981...8262dcd)

## Before dispatch

All 30 [assignments](docs/agents/queue.md) have [GitHub issues](https://github.com/shashjar/sector/issues). **Six are complete and closed.** Twelve are ready by scope and dependencies. Five approved changes are awaiting publication or in development. Seven proposals remain.

- **Next available** · [SEC-002](https://github.com/shashjar/sector/issues/2), prepare a blinded listening worksheet. SEC-003, 004, 006 and 012–019 are also ready by scope. Run `npm run agent:next` after each decision.
- **In review** · [Taxi diagram](https://github.com/shashjar/sector/issues/10) and [aircraft position estimates](https://github.com/shashjar/sector/issues/24). Publication is pending. After verifying both on master, finalize the reviews and update their issues.
- **Approved** · [Find flagged calls](https://github.com/shashjar/sector/issues/22), [replay markers](https://github.com/shashjar/sector/issues/23) and [taxi integration](https://github.com/shashjar/sector/issues/11). The taxi work uses the reviewed diagram locally. Its queue reservation depends on closing SEC-010. Keep the exercise out of normal navigation pending instructor review. See the [initiative map](TODO.md#initiative-map) for individual links.
- **Tracking** · Run `npm run agent:status`, `npm run agent:digest` and `npm run agent:report` from the updated primary checkout, including for workers on older branches. The report compares public issues with the briefs. Check [project Status](https://github.com/users/shashjar/projects/2/views/1) separately. Follow [the sync steps](docs/agents/github.md#update-one-assignment) at each checkpoint and [push each verified change](docs/agents/workflow.md#keeping-master-current). Log discoveries in the [inbox](TODO.md#inbox) as they arise.

**Board check pending.** The project API denied access during this dispatch. With project access, compare the Status of #9–11 and #22–24 with their current issue labels and [update each card](docs/agents/github.md#update-one-assignment). Use [independent review and finalization](docs/agents/workflow.md#review-and-acceptance) to close verified work as it lands. A completed study or specification does not authorize its follow-up.

## Completed assignments

| Issue | Verified result | Remaining work |
| --- | --- | --- |
| [SEC-001](https://github.com/shashjar/sector/issues/1) | [KBTP and ATCO2 source comparison](docs/experiments/airport-sources.md) · `1263bdd` | KBTP is the recommended candidate. No samples acquired. Authorize any data acquisition separately. |
| [SEC-005](https://github.com/shashjar/sector/issues/5) | [Local traffic coordination](docs/experiments/redis-local.md) · 28 tests including four Redis cases | Production sharing remains unverified. SEC-006 plans that check. |
| [SEC-007](https://github.com/shashjar/sector/issues/7) | [Paired rollover and expiry](tests/nasr.spec.ts) · `c52d8c0` | Refresh the pair before expiry. The test change left the data untouched. |
| [SEC-008](https://github.com/shashjar/sector/issues/8) | [Fictional taxi contract and examples](docs/product/taxi.md) · `7a5e7d4` | KSQL remains verbal. The standalone exercise still needs integration and instructor review. |
| [SEC-009](https://github.com/shashjar/sector/issues/9) | [First divergence and uncertainty](lib/practice/taxi/index.test.ts) · [`b5b8144`](https://github.com/shashjar/sector/commit/b5b8144) · 31 taxi tests and an independent walk of all 13 reachable states | Keep the reference and the excerpt aligned during instructor review. |
| [SEC-020](https://github.com/shashjar/sector/issues/20) | [Interrupted listening](tests/interrupted-listening.spec.ts) · `c4e5da9` | Reconnect, retune, late responses and replay cleanup were tested with synthetic inputs. Live conditions remain outside this test. |

## Product and verification

- **Taxi diagram** · Tests traced to the Alpha fork, tried Charlie, undid the turn, chose Bravo and marked a stop using both touch and keyboard. A render check with the domain fixture verified that the second line appeared only in review. All 74 selected Chromium cases passed on the combined taxi changes. The preview was removed. See [integration notes](docs/product/taxi.md#one-shared-contract).
- **Taxi validator** · Run `npm test -- lib/practice/taxi` for [the scripted examples](docs/product/taxi.md#comparison-and-examples). Trace Alpha across 18 to Bravo and mark the stop before 27 for a match. Crossing 27 instead reports an unscripted crossing at step 5. Only the script is compared. Attempts stay in memory.
- **Flagged calls** · Flag a transcript or callsign error and choose **Flagged by me** in Search transcript. The recording appears once, with its original words and no inferred aircraft links or instructions. Try a query with no matches while replaying to reach Stop. Clear returns to the list. Eleven browser cases covered search, Listen first and bookmarks, including a 320 px keyboard check, eviction and retune.
- **Listen first** compares a typed attempt with the original AI transcript. Check the flagged wording against replay, then retry. The comparison does not grade the listener.
- **Flight practice → Radio & traffic** offers [ATIS](app/practice/atis/), [readbacks](app/practice/readback/) and [traffic recall](app/practice/traffic/). Try one line at a time, change a runway side or follow a round by ear. All three use fictional scripts and optional local voice. SEC-012 and SEC-013 cover clarification, amendments and broader phrasing.
- **KSQL instructor questions** recheck browser storage before replacing or clearing saved text. Failed reads offer retry. The original storage key remains. See [delivery history](docs/completed.md) for the changes and tests.
- **Traffic sharing** · [#32](https://github.com/shashjar/sector/pull/32) lets nearby views share a snapshot and filters each reply to the requested radius. A competing area can wait up to two seconds locally. In the [single-process simulation](docs/experiments/traffic-sharing.md), ten viewers in one metro went from 44% of requests refused to zero. Widely separated views can consume more provider calls. Poll frequency and the provider gate are unchanged.
- **Aircraft positions** · [#33](https://github.com/shashjar/sector/pull/33) projects from full report age. Device clock jumps clear old snapshots without shortening cooldowns. [Synthetic estimates](docs/experiments/traffic-positions.md) improved for straight flight and patterns but worsened for older reports in steep circles. Select a target and expand **Estimated map position** or **Last reported position**. The age always refers to the report. On loss the estimate disappears and recent exchanges remain available.
- **Position disclosure checks** · The combined tree passed lint, TypeScript, production build, 1,070 Vitest cases including Redis and all 16 traffic simulations, 24 Python tests and 172 Chromium cases. Independent review verified keyboard focus after scrolling the 320 px Follow sheet. Physical devices and screen readers remain untested.
- **Traffic verification** · The combined tree passed lint, production build, 1,035 Vitest cases including local Redis and 16 simulation scenarios, 24 queue tests and 52 Chrome cases. No live provider or hosted checks. Include CDN timestamp behavior and shared-store contention in [SEC-006](https://github.com/shashjar/sector/issues/6) planning.
- **Product baseline** · At `7896981` lint, production build, 991 Vitest tests with local Redis, 13 Python tests, 169 Chrome tests and 32 targeted WebKit tests passed. Automated accessibility checks covered 24 states. A muted local voice completed 57 phrases. Physical phones, screen readers, pronunciation and instructor feedback remain separate checks.
- **Closure checks** · A fresh production build at `1da6ebe` passed 55 traffic and chart unit tests with Redis enabled and six Chrome cases for NASR, map key and interrupted listening. The source study and taxi specification match the independently reviewed artifacts. All 24 queue tests passed at `8262dcd`.

## Upcoming work

- **Data** · The [next chart manifest](public/data/next/chart/manifest.json) starts December 24, 2026 at 09:01 UTC. Complete the next [paired refresh](scripts/frequencies.md#two-cycle-release) before **January 21, 2027 at 09:01 UTC**.
- **Speech** · All 76 real clips in the [103-clip comparison](scripts/speech/follow-up.md) came from KAGC. Labels still need independent human review. The eight-case synthetic baseline uses an older matcher. Recheck the February 26, 2027 retirement date recorded in [the backlog](TODO.md) during SEC-003. Model spending and production changes require separate decisions.
