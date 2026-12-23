"""Read the public issue queue and flag differences without publishing private history."""
from datetime import datetime, timezone
from http.client import HTTPSConnection
import json
import os
from pathlib import Path
import re
import sys

from agent_queue import load_tasks, primary, transaction
from publish_queue import REPO


def issues():
    page = 1
    while True:
        conn = HTTPSConnection("api.github.com", timeout=20)
        try:
            conn.request("GET", f"/repos/{REPO}/issues?state=all&per_page=100&page={page}",
                         headers={"User-Agent": "sector-queue-report"})
            response = conn.getresponse()
            if response.status != 200:
                raise ValueError(f"GitHub returned HTTP {response.status}. No queue changes made.")
            rows = json.load(response)
        finally:
            conn.close()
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
        state = "closed" if item["state"] == "closed" else states[0] if len(states) == 1 else "ambiguous"
        date = datetime.fromisoformat(item["updated_at"].replace("Z", "+00:00")).date()
        checks = []
        if state in ("active", "review", "owner", "blocked") and (today - date).days >= 2:
            checks.append("check handoff")
        if task["priority"] not in labels:
            checks.append("priority changed")
        if local:
            expected = records.get(key, {}).get("state", task["initial"])
            if state != expected and (expected, state) != ("done", "closed"):
                checks.append("local " + expected)
        url = f'https://github.com/{REPO}/issues/{item["number"]}'
        yield f'| [{key}]({url}) {task["title"]} | {state} | {date} | {", ".join(checks)} |'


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
