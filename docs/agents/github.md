# Hosted coordination

[Sector issues](https://github.com/shashjar/sector/issues) are public. The [Sector Development board](https://github.com/users/shashjar/projects/2/views/1) is private. The owner authorizes routine issue creation for scoped assignments and updates to both surfaces as work progresses. Keep credentials, private paths, recordings, personal flight data and raw provider output off both. Preserve owner edits and unrelated labels. Follow explicit local-only requests.

Use the stable `[SEC-…]` title prefix across open and closed issues. Issue numbers can differ from assignment numbers. The [brief](queue.md) records scope, checks and durable status. The primary checkout holds reservations and private history. Use one dispatcher across machines. Before dispatch compare `npm run agent:report`, `npm run agent:status`, the issue and the board. Reconcile conflicting assignments before starting the affected work.

## Update one assignment

The solo agent or parallel coordinator handles each transition as it happens. Workers send the coordinator their evidence and any new ideas at each checkpoint.

1. **Claim or resume.** Follow [dispatch](workflow.md#dispatch), then update the issue and project before starting. Record a public-safe session alias and next checkpoint. Use one state label and the corresponding Status below. Keep priority, role and area aligned.
2. **Progress or interruption.** Record meaningful milestones locally. Update the issue with the change, tested revision or report, checks passed or skipped and what remains. Tick only demonstrated criteria in the brief and issue. Reopen a check if a regression invalidates it. For a blocker include the exact input needed and whether the reservation remains. Mirror releases and revisions too.
3. **Publish.** [Push each verified change](workflow.md#keeping-master-current) with relevant docs. Refresh [PROGRESS.md](../../PROGRESS.md) with current behavior, evidence, limitations and next action. Reconcile affected backlog outcomes, roadmap, usage, test and data notes. Link new decisions and experiments in their indexes. For direct assignments without a queued issue, update these same records and any related issues.
4. **Review and close.** Link the tested revision or report and independent checks. Once all criteria are verified, blocking findings are resolved and the deliverable is published on master, [finalize it](workflow.md#review-and-acceptance) without further permission. Record `done` in the brief, replace the state label with `state:done`, close the issue as completed and move the card to Done. Refresh the handoff, fully met backlog outcomes and dependencies. Keep a genuine unresolved decision in Your review. Separate later work from the completed assignment. Only the owner approves new scope.
5. **Verify before moving on.** Read back the pushed revision, issue content, labels, open/closed state and board Status. Run `npm run agent:report` again. The [weekday summary](../../.github/workflows/queue.yml) and local report are read-only. They check issue titles, the published brief including its checklist, priority, role, area, state and closure. Append evidence below the generated brief. The local report includes dispatcher status, while Actions allows in-flight states. Neither verifies project columns. If a write fails, keep the evidence, record affected IDs, intended state and retry steps in the handoff, and disclose the gap until verified.

| Issue label | Project Status | Meaning |
| --- | --- | --- |
| `state:inbox` | Inbox | Untriaged intake |
| `state:investigating` | Investigating | Scoping the problem |
| `state:proposed` | Proposed | Scoped, awaiting approval |
| `state:ready` | Ready | Approved, check dependencies and capacity |
| `state:active` | In Progress | Claimed or returned for revision |
| `state:blocked` | Blocked | Waiting for an input |
| `state:review` | Agent review | Awaiting independent checks |
| `state:owner` | Your review | Awaiting owner decision |
| `state:done` | Done | Verified, published and closed |

Use [Ready](https://github.com/users/shashjar/projects/2/views/2), [Reviews](https://github.com/users/shashjar/projects/2/views/3) and [Waiting](https://github.com/users/shashjar/projects/2/views/4) for triage.

## New ideas and issues

Search [TODO.md](../../TODO.md), the queue and GitHub for a match as soon as a discovery arises. Add evidence to the existing record or log the audience, problem, example, smallest useful investigation and origin in the inbox. Keep exploration separate from the current task. Once [scoped](planning.md), link the inbox entry to a proposed brief and issue. Only the owner sets priority and promotes proposals.

1. Preview selected briefs offline with `npm run agent:publish -- SEC-009`, substituting the new IDs. Review all public text.
2. One coordinator with authenticated GitHub CLI runs `npm run agent:publish -- --publish-to shashjar/sector SEC-009` for the selected IDs. Without the CLI use the same reviewed content in GitHub.
3. The publisher skips existing issues, including closed ones. Update these individually, retaining prior evidence. Check automatic import into Inbox or attach the existing issue with `--project 2` when authorized access is available. Set and verify the actual Status after import. Labels alone do not move cards.
