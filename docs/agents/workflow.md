# Run a Sector work session

For a fresh Codex or Claude Code session, use this prompt.

> Read AGENTS.md and PROGRESS.md, then take the highest-priority eligible assignment in your role. Use a unique session name and a linked worktree. Checkpoint blockers and stay within scope. Commit each feature separately, verify it and keep master current as you go. Sync tracking as each task progresses, capture new ideas in TODO.md, arrange independent review and leave a handoff.

## Coordinated runs

- Choose the next useful outcome within the owner’s current mandate. For [chair flight](../product/flight-queue.md), use the milestone index to find the relevant issues and check the actual dependencies in the queue. If the owner authorizes a range of proposals, [record approval](#review-and-acceptance) only for the ones being opened for work. This guide grants no new scope.
- Keep one dispatcher. For each handoff include the SEC ID, owned paths, shared example and next checkpoint. Workers fetch their own brief from the primary checkout with `npm run agent -- show SEC-012` using the assigned ID and read the matching issue, including later evidence. Reconcile conflicts before starting affected work.
- Use the first verified change to check that review, recovery and publication work. For an explicitly authorized longer session, repeat the cycle within [dispatch limits](#start-a-worker). Reassign available capacity as prerequisites clear. Prioritize independent review when work queues up. Record blocked decisions and continue unrelated approved work.
- Before finishing, check the integrated experience from the starting revision through the latest push. Leave a short [handoff](../../PROGRESS.md) with what to try, what remains gated, evidence, unfinished branches and the next decision. Distinguish tested previews from public availability.

## Keeping master current

The owner authorizes direct pushes to `origin/master` as work progresses. No per-push confirmation or pull request is required. A solo agent publishes its work. With parallel workers, each sends its commit and test evidence to one coordinator promptly so pushes stay ordered.

1. Make a small, working change. Commit one feature or fix with its tests and related docs. Split shared prerequisites and unrelated changes into their own commits. Leave unfinished work in its worktree.
2. Fetch `origin/master` and inspect the changes. Use a clean integration checkout based on the latest remote tip. Bring in the focused commit, review the staged paths and diff, and run the relevant [checks](../testing.md) against the result.
3. Push that commit with `git push origin HEAD:master` as soon as it passes. Verify the remote revision and include it in the handoff. Continue with the next change. Avoid a final omnibus commit or a squash across features.
4. If another push wins the race, fetch again, preserve the new work, reconcile the change and rerun affected checks. Never force-push or bypass branch protection. Report any actual blocker and retain the tested commit.

After publication, [finalize verified work](#review-and-acceptance) promptly. Proposal approval remains with the owner. Follow [GitHub coordination](github.md) for routine issue and project updates. Separate authorization still applies to paid services and deployment operations. Follow a more specific request for a local-only pass, plan or review.

## Dispatch

Use the up-to-date primary checkout for **all** queue commands, including checkpoints and reviews from older branches. Older scripts may reject newer briefs. From another worktree, use `npm --prefix /path/to/primary-checkout run agent:status` with the actual path. If a brief disappears while reserved, restore it before resuming.

From the primary Sector checkout on macOS or Linux with Git, Python 3.10+ and Node 22.18+ installed, run these read-only commands.

```sh
npm run agent:status
npm run agent:next
npm run agent:next -- --role planning
npm run agent -- show SEC-002
npm run agent:digest
```

For [published issues](github.md), run `npm run agent:report` and resolve discrepancies before dispatch. Read the [briefs](queue.md) and [current handoff](../../PROGRESS.md). The earliest eligible task within the highest priority wins. A ready task can still be waiting on a dependency or a file reservation. Recheck actual branch changes before dispatch. Use the owner-approved integration checkout as the primary tree. New branches start at its committed HEAD.

### Start a worker

Examples below illustrate individual transitions. Use the actual eligible ID, session and evidence.

```sh
npm run agent:start -- SEC-002 --by codex-listening-1
```

This claims the task, creates a sibling worktree and prints its path, branch, base revision and test port. Open the worker in **that directory**. Run `npm ci` there before coding. Install a browser or set `CHROME_CHANNEL=chrome`. [Development setup](../development.md) covers dev ports and fixtures. Inspect available disk before preparing multiple full installs.

- Omit the ID to choose automatically, optionally using `--role research`, `planning`, `feature`, `fix` or `quality`. Check the printed assignment.
- For a read-only investigation or an already isolated checkout use `npm run agent:claim -- SEC-003 --by codex-migration-1`. To prepare a worktree later, use start with the same ID and session. Never run two workers under one session name.
- Three active assignments and five pending reviews are the local ceilings. Shift capacity to review before accumulating more. When reviews reach the ceiling, next shows a preview and claims wait for capacity.
- The primary checkout's ignored `.sector/state.json` holds private session history. A local lock serializes writes across linked worktrees. This is coordination among trusted sessions, not authentication. Retain the state file when cleaning caches. Separate clones do not share it.
- The last two fields are the published baseline and dependency IDs. Record stable transitions in the brief (proposed, ready, owner or done). Local reservations and history remain in the primary checkout. Published owner review or completion takes precedence over stale released claims. A fresh clone honors the published baseline, including pending reviews and completed prerequisites. The primary dispatcher handles revisions using the original worker history. Reserve exact paths or directory prefixes after `Own:`. Keep IDs stable. Scope or priority edits belong in a reviewed planning change on the primary checkout.

## While working

At every meaningful checkpoint follow [the tracking steps](github.md#update-one-assignment). Queue commands write locally. The solo worker or coordinator updates GitHub and the shared docs as each change lands. Log discoveries in [the inbox](../../TODO.md#inbox) during the task.

Pick a [feature](implementation.md), [research](research.md), [planning](planning.md) or [independent review](review.md) brief. For quality investigations, reproduce first. Keep drafts and private inputs local. A task title or public issue does not grant additional access.

```sh
npm run agent -- checkpoint SEC-002 --by codex-listening-1 --note "Review form drafted. Next check for answer leakage."
npm run agent -- block SEC-002 --by codex-listening-1 --note "Need a decision about reviewer instructions. Draft retained on branch."
npm run agent:release -- SEC-002 --by codex-listening-1 --note "Stopped. Inspect the existing branch before resuming."
```

These illustrate transitions. Blocked work keeps its reservation until released. A release returns the task to ready and preserves its branch and files. For abandoned work inspect the last checkpoint, Git status and branch, confirm the worker stopped, then release using its recorded name with an explicit recovery reason. Reclaim with a new name. Do not automatically steal an old claim. If a branch exists without its worktree, inspect it and reattach with `git worktree add <expected-path> <existing-branch>` before resuming.

## Review and acceptance

Use one handoff per assignment. Record the tested commit, relevant diff, each criterion and evidence, commands and results, skipped checks, demo steps, risks, storage changes, follow-ups and any outstanding decision. Use the [PR template](../../.github/pull_request_template.md) locally even if no PR is published. Keep public notes sanitized.

```sh
npm run agent:handoff -- SEC-002 --by codex-listening-1 --note "Revision and evidence location, remaining limitations and decision"
npm run agent -- review SEC-002 --by claude-review-1 --finalized --note "Published revision, independent checks, result and residual risk"
```

Use `revise` instead of `review` for blocking findings. It returns the task to the original worker, who must hand it off again. Review against the latest revision. The owner may also request a revision from owner review. Escalate unresolved disagreements after two rounds.

**Close verified assignments autonomously.** Check every criterion against the final artifact on `origin/master`. Verify relevant tests and independent review, resolve blockers, and tick the demonstrated criteria in the brief and issue. Use `review --finalized` for a clean independent review. Run `review` without that flag only to route a genuine pending decision to Your review. Keep incomplete work open.

For a previously reviewed assignment in Your review, confirm the decision is resolved or the scoped deliverable is complete and needs no further decision. Use `npm run agent -- accept SEC-002 --by coordinator --finalized --note "Tested revision and independent evidence"`. The flag attests to the evidence. The tool checks the local transition and checklist. It cannot verify publication or update GitHub. Record `done` in the brief, [close the issue and sync tracking](github.md#update-one-assignment). If a checked brief was published as done in the integration commit, the original dispatcher can still record final evidence once for a local review or owner decision with the corresponding finalized command. The published assignment stays done. Record any unavailable board update for retry without holding a verified issue open.

Use `approve` only after an explicit owner decision on a proposal. For example, `npm run agent -- approve SEC-009 --by coordinator --owner-decision --note "Owner approved the contract and validator scope"`. Completion of a prerequisite never promotes dependent work. Keep decisions about implementation, data acquisition, spending and deployment separate from closing a research or design brief.

Inspect worktrees after acceptance. Preserve unmerged changes, ignored evidence and experiment outputs. Once everything useful is retained, stop servers and use `git worktree remove <path>` for a clean completed checkout. Never force removal during routine cleanup.

## Coordination across machines

The repository ships a local queue. For a hosted queue see [GitHub setup](github.md). Use **one dispatcher** on the primary checkout for all claims, including workers in other clones. Remote workers receive a specific assignment and report checkpoints to the dispatcher. Never run competing automatic selectors on independent clones.

### Coordinator prompt

> Review active assignments, outstanding reviews, stale checkpoints, dependencies and recent pushes. Reconcile the digest with actual branches and issues and project columns. Report each deliverable, evidence, short demo and decision requested. Flag blockers and propose the next compatible assignments. In PROGRESS.md distinguish published changes from pending owner decisions.

Run the digest before dispatch and at the end of the day. Each week check review time, accepted outcomes, first-pass reviews, rework, conflicting edits, unexpected clarification and spend. Try to keep routine reviews under ten minutes, at least ten useful tasks available and no more than three waiting on the owner. Decrease concurrency if review time grows. Extend unattended runs only after a pilot demonstrates that recovery and verification work for the current environment.
