# Hosted coordination

[Sector issues](https://github.com/shashjar/sector/issues) are public. Run `npm run agent:report` to compare the current labels and local assignments before dispatch. The [weekday digest](../../.github/workflows/queue.yml) writes a read-only Actions summary with stale handoffs and the next chart deadline. It starts on the default branch once merged. Each issue keeps one state label. Review differences before assigning work. Use [Ready](https://github.com/shashjar/sector/issues?q=is%3Aopen%20label%3Astate%3Aready) and [Agent review](https://github.com/shashjar/sector/issues?q=is%3Aopen%20label%3Astate%3Areview) for quick access.

The first 20 briefs were published as issues #1–20 on December 23. The repository Projects setting is enabled. Publishing creates public issues. Local dispatch, testing and handoffs need no GitHub account. Keep real recordings, payment details, private paths, tokens and individual flight information out of GitHub.

## Preview and publish

1. Run `npm run agent:publish` to preview the initial briefs with no network calls. Optionally select IDs after `--`. Compare with current status and exclude completed work. Review all public text.
2. With owner authorization and an authenticated GitHub CLI, one coordinator runs `npm run agent:publish -- --publish-to shashjar/sector SEC-001 SEC-008` for selected issues. Omit IDs to seed the full initial queue. Keep the bracketed SEC ID in the title.
3. For a project, enable Projects in the repository settings with owner approval. Create or select **Sector Development** under the repository owner, link Sector and add `--project NUMBER` to the publish command. Project writes require separate project access. Existing issues can be attached in this step.
4. The publisher matches SEC IDs across open and closed issues and skips existing content. A failed run can be resumed. Run one publisher at a time. It never closes issues, overwrites owner edits, or sends private handoff history.

## Board

Use a board grouped by status with Inbox, Investigating, Proposed, Ready, In progress, Blocked, Agent review, Your review and Done. Keep priority, area and role labels visible. The brief gives size, risk, dependencies, reserved paths and acceptance criteria. Record assigned session, checkpoint and linked PR on the issue. Save filtered views for eligible work, blockers and owner decisions.

For a hosted team the issue records the current agreed scope and status. Before dispatch, reconcile hosted changes with local briefs and reservations on one coordinator machine. Pause dispatch on discrepancies. Assign a single named session, update the issue, then send the worker its task. Mirror checkpoints and review outcomes there with permission. Use the local lock to coordinate workers sharing the checkout. The publisher is a one-time import, with no background synchronization.

The [issue forms](../../.github/ISSUE_TEMPLATE/) standardize intake. Only the owner promotes proposed work and accepts results. Close after merge or an accepted report. Refresh shared documents in a single integration change.
