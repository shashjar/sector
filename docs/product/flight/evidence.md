# What can this rehearsal teach?

**SEC-032 · Review register · 24 December 2026 · Instructor review pending**

A student at West ramp can compare their own words with the instruction in this simulation. A matching readback says nothing about where the airplane went, the pilot's readiness or permission to move in the real world. Keep **Simulation · Fictional field** visible through pause and review.

## Record one claim at a time

Give each claim or asset a stable ID. List every place that relies on it, including scripts, figures, controls, accepted replies, feedback, captions and nonvisual descriptions. Use the same ID in the scenario and [review packet](../flight-verification.md#before-expanding-access). Record the following for each revision.

- **Scope and evidence** — Exact assertion, limits, applicable field or aircraft configuration, conditions and units. Identify the author or publisher, title, edition or commit, page, section or figure, effective interval and date checked. Mark unknowns explicitly. A retrieval date alone cannot establish currency.
- **Rights** — Identify the creator, permission or license, evidence of the grant, covered uses, required credit, modification and distribution terms, and expiry. Separate permission to consult, cite, reproduce and adapt. Keep restricted material and private records out of the build, repository, screenshots and issues.
- **Review** — Pin the build and content revisions. Record each reviewer's role, identity, date, evidence, findings, exclusions, next check and decision for that scope. Keep source applicability, rights, instructional review, accessibility and release decisions separate. An empty field leaves the dependent claim pending.

| Kind | What to check | Who reviews and when to reopen |
| --- | --- | --- |
| Fictional fact | Original authored route, identifier or event. Use the scenario revision and exact turn as the edition and locator. Valid only within that scenario. | Scenario editor compares all branches with the field. Recheck after route, timing, identity or dialogue changes. |
| Aircraft procedure | Match the aircraft, serial range, modifications and installed equipment to the effective flight manual, supplements and checklist pages. Record separate rights for each. | Operator confirms configuration and current documents. A qualified instructor reconciles procedures. Reopen on equipment, serviceability, revision or applicability changes. |
| US radio convention | Check the effective US publication and paragraph for the specific operation. Cite the rule or guidance separately from the fictional words. | Instructor familiar with the operation checks meaning and phraseology on edition, operation, script or feedback changes. |
| Visual approximation | Record the original drawing or model revision, view, scale, eye point, tolerances and limitations. Track each texture and reference independently. | Designer and instructor check sight lines and potential misleading cues. Recheck after geometry, rendering, view, asset or license changes. |

## Desk audit of the examples

The following checks use repository revision `e5800cb`. **No entry grants instructor approval.**

**A1 · Alder Bend Ground, 121.700 MHz, invented.** Paper example, revision 1, valid only for this exercise. Compare “Second call” and “Change” in the [first exchange](../chair-flight.md#prove-the-conversation-first). The [standalone excerpt](../../../lib/practice/taxi/index.ts) names the crossing of 18 and its reference stops at Bravo before 27. Its text omits an explicit hold. Keep the diagram exercise separate. The new script must address N734KT and specify Alpha from West ramp, crossing 18 on Alpha, Bravo and a hold short of 27. Use original Sector dialogue only. The schematic establishes neither distances nor approved phraseology. Scenario editor and instructor review remain open.

**U1 · US towered taxi, pending currency.** The FAA publication index returned HTTP 403 during the 24 December check. No new edition was verified. The [taxi release notes](../taxi.md#release-checks) cite FAA Aeronautical Information Manual, Change 3, effective July 9, 2026, §4-3-18 for runway crossing authority and §2-3-5 for holding markings. This is a citation check only. The effective edition today, illustration, amendment and readback rubric remain unverified. Withhold instructional endorsement and copied figures pending current paragraph, rights and instructor checks.

**V1 · Panel artwork, missing license.** Hypothetical crop of a fleet photograph for the audio panel. No grant for copying or adaptation, no verified configuration date. Exclude the crop, tracing and derived textures even from a preview. A rights holder can document permission. An original generic panel can proceed separately. For [N458SP](../cockpit.md#aircraft-reference-and-limits), a photograph shows where a faceplate appeared when the photo was taken. It cannot establish today's installation, wiring, serviceability, switch behavior or redistribution rights. SEC-101 owns the source inventory.

## Resolve a conflict without teaching a guess

**Checklist.** Two synthetic documents for trainer T, configuration A, disagree about a pre-start indication. School checklist revision 2, item 4 expects a light. Supplement revision 1, §3 describes that light only on configuration B. Keep both references and flag the applicability gap. Withhold that step, its illustration, automatic completion and dependent start sequence. Ask the operator for the installed configuration and applicable current supplement, then have the instructor resolve the flow. The independent parked radio exercise can continue. As in [aircraft profile review](../../../lib/practice/aircraftProfile.ts), a changed document or aircraft invalidates the old link. Never choose by revision number alone or import a learner's profile.

**Runway.** In A1, Ground replaces the route before 18 with Alpha only to a hold short of 18. The student receives “... runway one eight ...” with the action blocked. Retire the old crossing and onward route. Preserve unrelated restrictions. Show only received words and the interruption, including in accessible captions. Suspend disputed progress. Leave the interruption unresolved after replay, a guess or a call addressed to N743KT. Let the student request clarification. A clearly received repeat addressed to N734KT can establish the hold for the learner. Continuing beyond it requires a fresh explicit crossing and onward route. In review, show the attempt first, then separate issuance, reception and response. If the authored instruction itself is ambiguous, withdraw the branch until the editor and instructor resolve it.

## Recheck the student view

On expiry, conflicting evidence or a changed dependency, mark affected uses pending and disable the affected path. Review the changed version beside the prior one. Check both runway encounters in the diagram and seated view, every script and correction, captions, keyboard and stepped equivalents, spoken variants if present, and debrief. Verify that blocked words and worked answers stay hidden until review. Document which sight or handling tasks a text alternative cannot test.

Keep [practice isolated](../../decisions/007-practice.md), [recordings private](../../decisions/008-recordings.md) and [typed exchanges usable offline](../../decisions/011-radio-practice.md). Test withdrawal at both navigation and direct entry. Require independent retest, scoped qualified sign-off and separate owner release approval before opening a lesson to learners.
