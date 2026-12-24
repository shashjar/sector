# Implementation assignment

> Pick the highest-priority eligible implementation task in Sector. Read the complete brief, claim it under a unique session name and work in its linked worktree. Trace one user interaction, reproduce the problem and verify the result. Commit one feature at a time and [push each verified change to master](workflow.md#keeping-master-current) as you go, through the coordinator when working in parallel. Prepare a handoff for independent review.

Follow [dispatch](workflow.md), [development](../development.md) and [testing](../testing.md). Before a new screen, inspect the nearest sibling. For a bug, show the original failure and the passing regression. If the design changes shared contracts, get the dependent agents aligned before coding.

For a worker without an explicit duration, use a default limit of three eligible assignments or four hours, whichever comes first. An owner-authorized [coordinated run](workflow.md#coordinated-runs) can continue across worker handoffs within its stated scope and duration. Stop when three reviews await the owner, when no eligible work remains or when the user limit is reached. Use one branch per task. Checkpoint partial work and report unverified assumptions. Never fill spare time by widening scope.
