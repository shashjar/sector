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

## Current position · December 24, 2026

- **Listening and trust.** Listen first highlights differences against the original transcript. Listeners can search flagged calls by their original words and replay a phrase from a temporary mark. Aircraft details distinguish estimated map positions from reported points. [Source selection](docs/experiments/airport-sources.md), local traffic checks, chart boundaries and interrupted listening checks are complete. Independent listening labels, a successor comparison and hosted traffic evidence remain open.
- **Airport practice.** [Traffic recall](app/practice/traffic/) is available. The KSQL taxi step is still verbal. The [fictional diagram contract](docs/product/taxi.md) is complete. A local review build connects the validator and diagram. Instructor review of the excerpt, runway markings, stops and feedback is still required before release.
- **Radio.** Students can copy a fictional broadcast, rehearse first contact and check typed readbacks. In the [parked preview](tests/flight-fixture/README.md#fly-the-short-radio-exercise), a student can leave out the position, clarify a request, miss a hold and repair it. [Busy channel](tests/flight-fixture/README.md#work-a-busy-channel) adds two radios, raw weather notes, an interrupted amendment and a chance to explain the new stopping point. [Ramp to hold](tests/flight-fixture/README.md#taxi-to-the-hold) checks the airplane's actual position against the amended stop.
- **Seated cockpit.** The [private study fixture](tests/flight-fixture/README.md#inspect-the-cockpit) places an original panel, hardware and outside view around the same eye. A [stationary exercise](tests/flight-fixture/README.md#reach-for-a-control) now connects the visible switches, ignition, engine controls, yoke, pedals and trim to the trainer. [Local flight](tests/flight-fixture/README.md#fly-beyond-the-hold) keeps the instruments and radio in the seated view through departure, return and taxi. Handling and sight lines still need instructor review.

See [delivery history](docs/completed.md) for tested behavior and [the handoff](PROGRESS.md) for next decisions.

## From a radio call to a whole flight

The [chair-flight proposal](docs/product/chair-flight.md) connects milestones 2–4. Start with one fictional towered airport, one generic trainer and one daylight visual lesson. Keep short practice available at every stage. The [work index](docs/product/flight-queue.md) groups the proposals by outcome. Use the [Ground walkthrough](docs/product/flight/experience.md) and [event examples](docs/product/flight/contracts.md) to check each integration. Keep simulation behind a separate review gate.

| Demonstration | What must carry forward |
| --- | --- |
| SEC-044 → 067 · Parked | The student can get a response, repair an omitted hold and explain a changed route even on a busy frequency. |
| SEC-068 · Moving | The route brief, permission, signs, airplane and actual ground track can disagree in ways the student can see and recover from. |
| SEC-069 · Outbound | [Work Tower from the hold](tests/flight-fixture/README.md#fly-beyond-the-hold), depart or reject, navigate, fly or skip a climb and plan the return. The running setup remains independent of the cold study. |
| SEC-070 → 071 · Return | [Call inbound](tests/flight-fixture/README.md#return-to-alder-bend), land or go around and [continue through shutdown](tests/flight-fixture/README.md#continue-through-shutdown). Rollout and taxi back are assisted. A disputed pre-start check still blocks the learner's cold start. |
| SEC-080 · Private listening | [Compare a silent receiver test](lib/practice/flight/voiceSession/README.md) with a typed flight. Preserve captions and learner intent when a call interrupts a private reply. |
| SEC-082 · Learning loop | [Change pace, retry a decision and return to the original](lib/practice/flight/learning/README.md). Keep each receipt on the aircraft clock. |
| SEC-083 · Flight evidence | [Compare two identical taxi tracks](docs/experiments/flight-safety.md) with different receipts and challenge the radio and motion record through shutdown. |
| SEC-084 → 087 · Review | [Challenge a student's interpretation at two holds](docs/product/flight/instructor-review.md). Qualified review remains unsigned. [Correct a hold with the keyboard open and go around during a draft](docs/experiments/flight-access.md). Compare [real-time response with controlled flight traces](docs/experiments/flight-performance.md). Check real devices, assistive technology, independent evidence, qualified review and rollback before any release decision. |
| SEC-088 · Changing plan | [Request an update](tests/flight-fixture/README.md#reconsider-the-climb), compare the broadcast with earlier notes and change or discontinue the lesson. |
| SEC-091 · Cross-country | [Fly to one of two fields](tests/flight-fixture/README.md#fly-to-a-second-field). Estimate the turn, cope with a closure, obtain a fresh handoff and compare the flown track and fuel through shutdown. |
| SEC-107 → 108 · Preparation | [Try two minutes over the dam](lib/practice/flight/workload/README.md). Compare when reception was possible, when traffic competed and what was left at the first Tower call. |
| SEC-109 · Landings | [Fly another circuit or go home](lib/practice/flight/landingLesson/README.md). Ask for fresh instructions, compare the picture on final and resume interrupted checks at the stand. |

Prioritize a [believable cockpit and real control interactions](docs/product/cockpit.md) over scenery detail. Keep the exterior cues needed to fly. A student heading out for landing practice should be able to prepare in cruise before the app asks, handle an interruption and revisit the plan when conditions change.

The first useful test is whether a student can explain where to stop after an amendment and why. Keep that decision possible in a short parked exercise before adding the workload of steering. When the airplane moves, review a correct readback followed by a wrong turn. The distinction should be clear from the student’s own evidence.

A [private draft exercise](tests/flight-fixture/README.md#review-a-draft-before-using-it) lets the learner repair a missed hold before using the words. It uses synthetic replies. The flight itself remains typed and no recognizer is approved. Later proposals cover changing weather, failures, cross-country practice, different services and a lesson builder. Each addition needs its own evidence. See [verification targets](docs/product/flight-verification.md).

## Choosing work

Prioritize accurate speech and the migration, then distributed traffic verification, taxi and traffic rehearsal, then two-way radio. Time-sensitive release work and demonstrated regressions can interrupt that order. Research and independent feature work can proceed in parallel.

For a new idea, name the person, the situation and the decision it helps them make. Prefer observable improvements to a repeated interaction. Check whether an existing screen or lesson can carry the change. Defer broad framework rewrites, accounts, cloud sync and new data collection until a concrete requirement justifies them.

Review milestones when a capability ships or evidence changes a premise. Record consequential decisions in [the decision log](DECISIONS.md).
