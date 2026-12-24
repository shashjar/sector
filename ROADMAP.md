# Where Sector is going

Help a student understand what is happening around an airport, rehearse what to do and say, and bring better questions to the next lesson. Keep listening and exploring useful on their own for pilots and aviation enthusiasts.

The [backlog](TODO.md) holds individual outcomes. [Task briefs](docs/agents/queue.md) describe the next small steps. Shashank owns product direction and scope. Agents close verified work. The first four priorities come from the existing backlog. Later milestones are candidates for refinement.

| Milestone | What a person can do | Evidence to advance |
| --- | --- | --- |
| 1 · Trust what I hear | Follow a flight, identify uncertainty and replay original words even during interruptions | Independently reviewed labels beyond KAGC, paired successor comparison with errors inspected individually, tested fallback, verified shared traffic limits and current paired data |
| 2 · Learn an airport | Rehearse a scripted taxi route, explain a discrepancy and try again | One keyboard and touch exercise works without live services. Learners can distinguish their attempt from the reference. Review the first taxi scenario before amendments and progressive directions |
| 3 · Talk on the radio | Hear a simulated call, respond, clarify and see which fields changed | Deterministic exchanges handle similar identifiers, a missed instruction and a frequency change. Verify privacy and uncertainty before adding spoken input |
| 4 · Rehearse a flight | Carry an airplane, route and goals through preparation, scenario changes and debrief | Reviewed sources for performance, fuel and maneuvers. A diversion or abnormal event preserves the student's reasoning and exposes gaps |
| 5 · Learn across lessons | Return to a recurring difficulty or prepare for an oral | Trace a suggestion back to an attempt, a source and an instructor question. Include explicit deletion. Keep proficiency decisions with the instructor |

## Current position · December 23, 2026

- **Listening and trust.** Listen first highlights differences against the original transcript. Listeners can search flagged calls by their original words and replay a phrase from a temporary mark. Aircraft details distinguish estimated map positions from reported points. [Source selection](docs/experiments/airport-sources.md), local traffic checks, chart boundaries and interrupted listening checks are complete. Independent listening labels, a successor comparison and hosted traffic evidence remain open.
- **Airport practice.** [Traffic recall](app/practice/traffic/) is available. The KSQL taxi step is still verbal. The [fictional diagram contract](docs/product/taxi.md) is complete. A local review build connects the validator and diagram. Instructor review of the excerpt, runway markings, stops and feedback is still required before release.
- **Radio.** Students can copy a fictional broadcast, rehearse first contact and check typed readbacks. Clarification, amendments, similar identifiers and broader equivalence remain design and research work in SEC-012 and SEC-013.

See [delivery history](docs/completed.md) for tested behavior and [the handoff](PROGRESS.md) for next decisions.

## Choosing work

Prioritize accurate speech and the migration, then distributed traffic verification, taxi and traffic rehearsal, then two-way radio. Time-sensitive release work and demonstrated regressions can interrupt that order. Research and independent feature work can proceed in parallel.

For a new idea, name the person, the situation and the decision it helps them make. Prefer observable improvements to a repeated interaction. Check whether an existing screen or lesson can carry the change. Defer broad framework rewrites, accounts, cloud sync and new data collection until a concrete requirement justifies them.

Review milestones when a capability ships or evidence changes a premise. Record consequential decisions in [the decision log](DECISIONS.md).
