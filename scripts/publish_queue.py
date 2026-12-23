"""Preview public issue content locally. Explicit publishing uses GitHub CLI."""
import argparse
import json
from pathlib import Path
import re
import subprocess
import shutil

from agent_queue import load_tasks

REPO = "shashjar/sector"


def gh(*args):
    return subprocess.check_output(["gh", *args], text=True).strip()


def issue(key, task):
    title = f'[{key}] {task["title"]}'
    tags = [task["priority"], f'role:{task["role"]}', f'area:{task["area"]}', f'state:{task["initial"]}']
    _, _, _, size, risk, _, needs = task["fields"].split(" | ")
    context, checks = task["body"].split("\nOwn: ")
    paths, criteria = checks.split("\n", 1)
    owned = ", ".join(f"`{p}`" for p in paths.split())
    body = (f'{context.strip()}\n\n**Size** {size} · **Risk** {risk} · **Prerequisites** {needs if needs != "-" else "None"}'
            f'\n\n**Expected changes** {owned}\n\n### Acceptance criteria\n\n{criteria}\n\n'
            'Use local fixtures and no paid requests. Check prerequisites and obtain a dispatch '
            'before starting. Close after independent review, verification and publication on master. New scope and deployment require owner approval.')
    return title, tags, body


def publish(tasks, apply=False, project=None):
    existing = {}
    labels = set()
    if apply:
        for page in json.loads(gh("api", "--paginate", "--slurp",
                                  f"repos/{REPO}/issues?state=all&per_page=100")):
            for item in page:
                if "pull_request" in item:
                    continue
                match = re.match(r"^\[(SEC-\d+)\] ", item["title"])
                if match:
                    key = match[1]
                    if key in existing:
                        raise ValueError(f"Duplicate {key}. Reconcile before publishing.")
                    existing[key] = item
        labels.update(gh("api", "--paginate", f"repos/{REPO}/labels", "--jq", ".[].name").splitlines())

    for key, task in tasks.items():
        title, tags, body = issue(key, task)
        if not apply:
            print(title, ", ".join(tags), body, sep="\n", end="\n\n")
            continue
        if key in existing:
            url = existing[key]["html_url"]
            print("Existing", url)
        else:
            for tag in tags:
                if tag not in labels:
                    gh("label", "create", tag, "--repo", REPO)
                    labels.add(tag)
            url = gh("issue", "create", "--repo", REPO, "--title", title,
                     "--body", body, "--label", ",".join(tags))
            print("Created", url, flush=True)
        if project:
            gh("project", "item-add", str(project), "--owner", REPO.split("/")[0], "--url", url)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--publish-to", choices=[REPO])
    parser.add_argument("--project", type=int, help="Existing owner project number")
    parser.add_argument("ids", nargs="*")
    args = parser.parse_args()
    if args.publish_to and not shutil.which("gh"):
        parser.error("Publishing requires the GitHub CLI (gh). Omit --publish-to for a local preview.")
    tasks = load_tasks(Path("docs/agents/queue.md").read_text())
    if args.ids:
        if set(args.ids) - tasks.keys():
            parser.error("Unknown task ID")
        tasks = {key: tasks[key] for key in args.ids}
    publish(tasks, bool(args.publish_to), args.project)
