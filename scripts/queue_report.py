"""Read the public issue queue and flag differences without publishing private history."""
from datetime import datetime, timezone
import json
import os
import re
import sys
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from agent_queue import load_tasks, primary, state_of, transaction
from publish_queue import REPO, issue


def issues():
    page = 1
    while True:
        # Follow the system HTTPS proxy configuration used on managed runners.
        request = Request(f"https://api.github.com/repos/{REPO}/issues?state=all&per_page=100&page={page}",
                          headers={"User-Agent": "sector-queue-report"})
        try:
            with urlopen(request, timeout=20) as response:
                if response.status != 200:
                    raise ValueError(f"GitHub returned HTTP {response.status}. No queue changes made.")
                rows = json.load(response)
        except HTTPError as error:
            error.close()
            raise ValueError(f"GitHub returned HTTP {error.code}. No queue changes made.") from error
        for row in rows:
            if "pull_request" not in row:
                yield row
        if len(rows) < 100:
            return
        page += 1


def report(tasks, records, rows, today, local=True):
    groups = {}
    for row in rows:
        match = re.match(r"^\[(SEC-\d+)\] ", row["title"])
        if match:
            groups.setdefault(match[1], []).append(row)
    yield "## Sector queue"
    yield ""
    yield "| Assignment | GitHub | Updated | Check |"
    yield "| --- | --- | --- | --- |"
    for key, task in tasks.items():
        items = groups.get(key, [])
        if len(items) != 1:
            yield f'| {key} | — | — | {len(items)} matching issues |'
            continue
        item = items[0]
        labels = {tag["name"] for tag in item["labels"]}
        states = [s.removeprefix("state:") for s in labels if s.startswith("state:")]
        state = states[0] if len(states) == 1 else "ambiguous"
        date = datetime.fromisoformat(item["updated_at"].replace("Z", "+00:00")).date()
        checks = []
        if state in ("active", "review", "owner", "blocked") and (today - date).days >= 2:
            checks.append("check handoff")
        title, _, brief = issue(key, task)
        if item["title"] != title:
            checks.append("title changed")
        # Allow appended review notes and GitHub's CRLF line endings.
        if not (item.get("body") or "").replace("\r\n", "\n").startswith(brief):
            checks.append("brief changed")
        if {tag for tag in labels if re.fullmatch(r"P[0-4]", tag)} != {task["priority"]}:
            checks.append("priority changed")
        for field in ("role", "area"):
            prefix = field + ":"
            if {tag for tag in labels if tag.startswith(prefix)} != {prefix + task[field]}:
                checks.append(field + " changed")
        if (item["state"] == "closed") != (state == "done"):
            checks.append("closure mismatch")
        if local:
            expected = state_of(key, tasks, records)
            if state != expected:
                checks.append("local " + expected)
        baseline = task["initial"]
        in_flight = baseline in ("ready", "owner") and state in ("active", "review", "blocked")
        if state != baseline and not in_flight:
            checks.append("published " + baseline)
        url = f'https://github.com/{REPO}/issues/{item["number"]}'
        yield f'| [{key}]({url}) {task["title"]} | {state} | {date} | {", ".join(checks)} |'
    for key in sorted(groups.keys() - tasks.keys()):
        yield f'| {key} | — | — | missing brief |'


if __name__ == "__main__":
    root = primary()
    today = datetime.now(timezone.utc).date()
    tasks = load_tasks((root / "docs/agents/queue.md").read_text())
    with transaction(root / ".sector", readonly=True) as records:
        try:
            lines = list(report(tasks, records, issues(), today, local="GITHUB_ACTIONS" not in os.environ))
        except (OSError, ValueError) as error:
            sys.exit(f"Cannot read GitHub queue ({error}). Use agent:status for the local snapshot.")
    manifest = json.loads((root / "public/data/next/chart/manifest.json").read_text())
    end = manifest["nextEffectiveDate"]
    lines.extend(["", f"Bundled chart coverage ends on {end}. Check the paired refresh before expiry."])
    print("\n".join(lines))
