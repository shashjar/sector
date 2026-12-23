# Sector handoff

**2026-12-23 · baseline `762fc1f`** · Live listening and interpretation are the first priority. The existing KSQL lesson and individual practice exercises can support a parallel taxi design assignment.

Start at the [published assignments](https://github.com/shashjar/sector/issues). Compare local state with `npm run agent:report`. Run `npm run agent:status` for eligibility and `npm run agent:digest` for active work and decisions. Use [the dispatch guide](docs/agents/workflow.md) before starting a worker.

## What is known

- The [103-clip comparison](scripts/speech/follow-up.md) led to the current matcher. All 76 radio clips came from KAGC. The annotations still need independent human review. The eight-case synthetic baseline uses an older matcher.
- Speech migration planning should recheck the **February 26, 2027** retirement date recorded in [the backlog](TODO.md). No change to production defaults is approved by an experiment.
- The [upcoming chart manifest](public/data/next/chart/manifest.json) switches December 24, 2026 and ends **January 21, 2027**. Plan the next [paired refresh](scripts/frequencies.md#two-cycle-release) ahead of expiry.
- The [shared traffic store](docs/traffic-cache.md) is optional. A local test or CDN hit cannot establish production sharing.
- The KSQL taxi step is verbal. The pattern sketch is schematic. Treat an interactive taxi exercise as new work. Agree on the contract in SEC-008 before parallel implementation.

## Decisions to bring to the owner

Choose an independent annotation plan, approve any model spending separately, and decide whether to proceed with the first taxi design after reviewing its examples. Keep raw results and operational access local.

The coordinator refreshes this page after accepted milestones. Keep individual session notes with the assignment.
