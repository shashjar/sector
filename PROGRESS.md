# Sector handoff

**2026-12-23 · product through `a556ffd` · queue through `71f3d90`** · Live listening and interpretation remain the first priority. [Push verified changes to master as you go](docs/agents/workflow.md#keeping-master-current), one feature per commit.

Start at the [published assignments](https://github.com/shashjar/sector/issues). Compare local state with `npm run agent:report`. Run `npm run agent:status` for eligibility and `npm run agent:digest` for active work and decisions. Use [the dispatch guide](docs/agents/workflow.md) before starting a worker.

## On master

- In **Listen first**, compare a typed answer with the original AI transcript and retry. User flags remain visible during comparison. Keep corrected text and aircraft matching separate from this exercise.
- **Flight practice → Radio & traffic** includes [ATIS](app/practice/atis/), [readbacks](app/practice/readback/) and [traffic recall](app/practice/traffic/). Try one line at a time, check a changed runway side, or follow a new round by ear. All three use fictional scripts and optional local playback. SEC-012 and SEC-013 can build on this baseline for clarification, amended instructions and broader phrasing.
- KSQL instructor questions recheck browser storage before replacing or clearing a saved note. A failed read offers a retry. The existing plain-text key is unchanged.
- [SEC-021–030](docs/agents/queue.md#sec-021-find-the-calls-i-flagged-in-a-busy-transcript) are proposals in the repository. They have no corresponding GitHub issues yet.

## What is known

- The [103-clip comparison](scripts/speech/follow-up.md) led to the current matcher. All 76 radio clips came from KAGC. The annotations still need independent human review. The eight-case synthetic baseline uses an older matcher.
- Speech migration planning should recheck the **February 26, 2027** retirement date recorded in [the backlog](TODO.md). No change to production defaults is approved by an experiment.
- The [upcoming chart manifest](public/data/next/chart/manifest.json) switches December 24, 2026 and ends **January 21, 2027 at 09:01 UTC**. Plan the next [paired refresh](scripts/frequencies.md#two-cycle-release) ahead of expiry. [Rollover tests](tests/nasr.spec.ts) include a session left open across the switch.
- The [shared traffic store](docs/traffic-cache.md) is optional. A local test or CDN hit cannot establish production sharing.
- The KSQL taxi step is verbal. The pattern sketch is schematic. The [taxi proposal and worked examples](docs/product/taxi.md) describe a separate exercise. Agree on the contract in SEC-008 before parallel implementation.

## Decisions to bring to the owner

Review the [KBTP sampling proposal](docs/experiments/airport-sources.md) before acquiring audio or traffic records, and decide whether to proceed with the first taxi design. Model spending is separate. The [local Redis checks](docs/experiments/redis-local.md), chart rollover and [interrupted listening test](tests/interrupted-listening.spec.ts) cover local behavior only.

The coordinator records published changes and pending decisions here. Keep individual session notes with the assignment.
