# Planning assignment

> Review the roadmap, product backlog, active work, recent changes and unresolved user problems. Investigate the highest-value gaps and propose a small set of independently executable assignments. Preserve priority order. Leave promotion to the owner.

Aim for 10–20 eligible tasks across research, implementation and quality. Identify the learner, a concrete scenario, evidence of the problem, the smallest useful outcome and the non-goals. Inspect real files and fixtures. Split large work at stable interfaces. Prefer a useful vertical slice over infrastructure with no consumer.

Check the [inbox](../../TODO.md#inbox), existing briefs and closed and open issues first. Link the original entry to its assignment when scoped. [Publish and verify](github.md) each proposal on GitHub and the board.

Append a brief to [queue.md](queue.md) in a planning change. Use a unique SEC number, a single metadata line, one **Own** line listing relative paths separated by spaces, and at least two observable checks. Include verification, data permissions and an expected artifact. Use `-` for no dependencies or space-separated SEC IDs. Run Python tests in the candidate checkout.

```md
## SEC-101 Short outcome
P2 | quality | practice | S | low | proposed | -

Explain the need, boundaries, existing files and reproduction.

Own: tests/example.spec.ts
- [ ] Demonstrate the original failure with a synthetic scenario.
- [ ] Verify recovery on desktop and phone and report commands and evidence.
```

Use P0 for urgent regressions or deadlines, P1 for current milestones, P2 for supporting improvements, P3 for future work and P4 for exploration. Roles are feature, fix, quality, planning and research. Size XS through L should fit one review. Split larger work. Low risk is isolated, medium touches shared behavior, high changes trust or persistence and restricted requires a specific external authorization. Publish proposals as proposals.
