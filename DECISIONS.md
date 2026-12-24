# Sector decisions

Entries 001–010 record behavior at `762fc1f`. A change to the underlying assumptions merits review. Keep superseded decisions linked so a later agent can follow the reasoning.

| ID | Decision | Why it matters |
| --- | --- | --- |
| [001](docs/decisions/001-radio.md) | Direct browser streaming | Playback availability and disclosure |
| [002](docs/decisions/002-recognition.md) | Separate recognition from matching | Preserve independent evidence |
| [003](docs/decisions/003-verification.md) | Verify model claims | Avoid confident incorrect labels |
| [004](docs/decisions/004-fallback.md) | Retain original wording | A matching failure should not erase useful text |
| [005](docs/decisions/005-bounds.md) | Bound audio and work queues | Keep listening responsive |
| [006](docs/decisions/006-traffic.md) | Coordinate traffic across instances when configured | Protect shared quota |
| [007](docs/decisions/007-practice.md) | Isolate the scripted lesson | Rehearse without a receiver |
| [008](docs/decisions/008-recordings.md) | Keep practice microphone takes local | Preserve learner control |
| [009](docs/decisions/009-cycles.md) | Pair chart and frequency releases | Avoid mixed effective dates |
| [010](docs/decisions/010-models.md) | Compare models on paired inputs | Reveal tradeoffs hidden by aggregate accuracy |
| [011](docs/decisions/011-radio-practice.md) | Keep spoken practice local and deterministic | Separate rehearsal from live interpretation and grading |

## Under consideration

[012 · Keep simulated movement and radio evidence on one clock](docs/decisions/012-chair-flight.md) is a proposal for full-flight rehearsal. Existing practice decisions remain in force.

For a new consequential choice, add one file with status, date, context, alternatives, evidence, consequences and conditions for reconsideration. Link it here at integration. Routine implementation choices belong in the change and its handoff.
