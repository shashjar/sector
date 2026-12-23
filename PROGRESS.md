# Sector handoff

**December 23, 2026** · [Published product changes through `7896981`](https://github.com/shashjar/sector/compare/2aeebe6...7896981) · [Queue and tracking changes through `eed958c`](https://github.com/shashjar/sector/compare/7896981...eed958c)

## Before dispatch

All 30 [assignments](docs/agents/queue.md) have [GitHub issues](https://github.com/shashjar/sector/issues). **Five await owner review**, which fills the review queue. Twelve are ready by scope and dependencies. The remaining thirteen are proposals. No assignment is active or blocked.

- **Next after review capacity opens** · [SEC-002](https://github.com/shashjar/sector/issues/2), prepare a blinded listening worksheet. SEC-003, 004, 006 and 012–019 are also ready by scope. Run `npm run agent:next` after each decision.
- **Proposed** · [Taxi validation](https://github.com/shashjar/sector/issues/9), [diagram](https://github.com/shashjar/sector/issues/10) and [integration](https://github.com/shashjar/sector/issues/11) depend on earlier work and approval. SEC-021–030 are published as issues #22–31. See the [initiative map](TODO.md#initiative-map) for individual links.
- **Tracking** · Run `npm run agent:status`, `npm run agent:digest` and `npm run agent:report` from the updated primary checkout, including for workers on older branches. The report compares public issues with the briefs. Check [project Status](https://github.com/users/shashjar/projects/2/views/1) separately. Follow [the sync steps](docs/agents/github.md#update-one-assignment) at each checkpoint and [push each verified change](docs/agents/workflow.md#keeping-master-current). Log discoveries in the [inbox](TODO.md#inbox) as they arise.

**Project sync pending.** Issue labels and checklists match the briefs. After project access resumes, verify SEC-026–030 (issues #27–31) are in Proposed and the five below are in Your review. Move any remaining mismatches, reload and check all 30 cards against their labels before clearing this note. Use the issue list for dispatch until then.

## Decisions awaiting the owner

All five have independent review evidence on the linked issues. Keep them open until the owner accepts the result or requests a revision.

| Issue | Verified result | Decision or remaining boundary |
| --- | --- | --- |
| [SEC-001](https://github.com/shashjar/sector/issues/1) | [KBTP and ATCO2 source comparison](docs/experiments/airport-sources.md) · `1263bdd` | Review KBTP as the next candidate. No samples acquired. Authorize any data acquisition separately. |
| [SEC-005](https://github.com/shashjar/sector/issues/5) | [Local traffic coordination](docs/experiments/redis-local.md) · 28 tests including four Redis cases | Accept local coverage. Production sharing remains unverified. SEC-006 plans that check. |
| [SEC-007](https://github.com/shashjar/sector/issues/7) | [Paired rollover and expiry](tests/nasr.spec.ts) · `c52d8c0` | Accept the clock and open-tab regressions. The data itself was unchanged. |
| [SEC-008](https://github.com/shashjar/sector/issues/8) | [Fictional taxi contract and examples](docs/product/taxi.md) · `7a5e7d4` | Review the route, stop and feedback design. KSQL remains verbal. Instructor review and implementation are outstanding. |
| [SEC-020](https://github.com/shashjar/sector/issues/20) | [Interrupted listening](tests/interrupted-listening.spec.ts) · `c4e5da9` | Accept synthetic reconnect, retune, late response and replay cleanup coverage. Live conditions remain outside this test. |

## Product and verification

- **Listen first** compares a typed attempt with the original AI transcript. Check the flagged wording against replay, then retry. The comparison does not grade the listener.
- **Flight practice → Radio & traffic** offers [ATIS](app/practice/atis/), [readbacks](app/practice/readback/) and [traffic recall](app/practice/traffic/). Try one line at a time, change a runway side or follow a round by ear. All three use fictional scripts and optional local voice. SEC-012 and SEC-013 cover clarification, amendments and broader phrasing.
- **KSQL instructor questions** recheck browser storage before replacing or clearing saved text. Failed reads offer retry. The original storage key remains. See [delivery history](docs/completed.md) for the changes and tests.
- **Aircraft positions** are projected from the age of the report, and a wrong device clock no longer hides aircraft or keeps silent ones. See [measurements and limits](docs/experiments/traffic-positions.md). Headers from the deployed CDN remain unchecked.
- **Product baseline** · At `7896981` lint, production build, 991 Vitest tests with local Redis, 13 Python tests, 169 Chrome tests and 32 targeted WebKit tests passed. Automated accessibility checks covered 24 states. A muted local voice completed 57 phrases. Physical phones, screen readers, pronunciation and instructor feedback remain separate checks.
- **Tracking update** · The completion run at `924327a` passed lint, 991 Vitest tests with local Redis, 19 Python tests, the production build and 43 selected Chrome cases. The follow-up digest fix at `eed958c` passed all 20 Python tests. Local and scheduled report modes each matched all 30 public issues.

## Upcoming work

- **Data** · The [next chart manifest](public/data/next/chart/manifest.json) starts December 24, 2026 at 09:01 UTC. Complete the next [paired refresh](scripts/frequencies.md#two-cycle-release) before **January 21, 2027 at 09:01 UTC**.
- **Speech** · All 76 real clips in the [103-clip comparison](scripts/speech/follow-up.md) came from KAGC. Labels still need independent human review. The eight-case synthetic baseline uses an older matcher. Recheck the February 26, 2027 retirement date recorded in [the backlog](TODO.md) during SEC-003. Model spending and production changes require separate decisions.
