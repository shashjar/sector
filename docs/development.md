# Development

Use Node 22.18+ on the Node 22 line, npm, Git and Python 3.10+ on macOS or Linux. Run `npm ci` in a new worktree. Reuse a current install only within its own checkout. Use `npx playwright install chromium` or an installed Chrome with `CHROME_CHANNEL=chrome`.

1. Check `git status -sb`, the branch and `git worktree list`. For queue work follow [dispatch](agents/workflow.md).
2. Read relevant installed guides under `node_modules/next/dist/docs/app/`. Check `llms.txt` for moved paths.
3. Run `npm run dev -- --hostname 127.0.0.1 --port 4101` for a first worker with test port 3101. Use test port plus 1000 for each worker's dev server. Stop it when finished.
4. Use [test fixtures and profiles](testing.md). A normal live-map visit can use real providers even without keys. Use intercepted browser tests for unattended work.
5. Inspect `git diff --check`, working and staged changes, new files and the complete branch diff. Leave changes narrowly scoped. Record the tested revision and any local-only edits.

Never share writable dependencies, `.next`, test output or experiment run directories across worktrees. Check disk space before starting another build. Keep private artifacts outside tracked paths. See [the README](../README.md) for opt-in services and source refreshes.
