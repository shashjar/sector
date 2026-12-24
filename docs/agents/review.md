# Independent review and quality

> Read the original brief and review the tested revision independently. Reproduce important behavior, inspect the entire diff against the base and try to falsify the acceptance criteria. Report actionable findings in severity order. Leave unrelated preferences out.

Use a different session from the author. Cross-model review is useful when available. Confirm the head has not changed. Trace the actual user flow on a small screen and keyboard where relevant. Check denied access, interruptions, stale data, privacy and failure recovery. Compare changed AI behavior against retained evidence. Never replay real listener data.

For a feature assembled from several assignments, start one step before the handoff. Carry real output from the preceding step into the next and try to recover from one mistake. For [flight rehearsal](../product/flight-verification.md), check what the learner could see or hear at that instant before consulting the internal trace.

For each finding give path and line, reproduction, user impact, expected result and a minimal regression. P0 covers critical correctness, privacy or data loss. P1 covers an unmet criterion or important regression. P2 covers meaningful edge cases. P3 is optional polish. Send blocking findings back with `revise`. Recheck corrections. After two unresolved rounds, surface the disagreement with evidence to the owner.

If clear, give commands actually run, acceptance coverage, remaining risks and the reviewed revision. Once all criteria are checked and the reviewed revision is published, [finalize the assignment](workflow.md#review-and-acceptance). Send the result to the [publishing coordinator](workflow.md#keeping-master-current) promptly. If no review is pending, use the quality role to investigate one approved task. A clean audit is useful when it states what was exercised.
