"""Local dispatch for linked Git worktrees. No network calls or third-party packages."""
import argparse
from contextlib import contextmanager
from datetime import datetime, timezone
import fcntl
import json
from pathlib import Path
import re
import subprocess
import sys


def git(*args, cwd=None):
    return subprocess.check_output(["git", *args], cwd=cwd, text=True).strip()


def primary():
    first = git("worktree", "list", "--porcelain", "-z").split("\0")[0]
    return Path(first.removeprefix("worktree "))


def require_completed_checks(key, body):
    if re.search(r"^- \[ \]", body, re.M):
        raise ValueError(f"{key} has unchecked criteria in the brief")


def load_tasks(source):
    tasks = {}
    for chunk in source.split("\n## ")[1:]:
        heading, fields, body = chunk.strip().split("\n", 2)
        key, title = heading.split(" ", 1)
        priority, role, area, size, risk, state, after = fields.split(" | ")
        paths = re.findall(r"^Own: (.+)$", body, re.M)
        if (not re.fullmatch(r"SEC-[0-9]{3,}", key) or key in tasks or not title.strip()
                or not re.fullmatch(r"P[0-4]", priority)
                or role not in ("feature", "fix", "research", "planning", "quality")
                or size not in ("XS", "S", "M", "L") or not re.fullmatch(r"[a-z][a-z0-9-]*", area)
                or risk not in ("low", "medium", "high", "restricted")
                or state not in ("proposed", "ready", "owner", "done") or (state == "ready" and risk == "restricted")
                or any(Path(p).is_absolute() or ".." in Path(p).parts for line in paths for p in line.split())
                or len(paths) != 1 or not paths[0].split() or "\nOwn: " not in body
                or len(re.findall(r"^- \[[ x]\] \S", body, re.M)) < 2):
            raise ValueError(f"Invalid or duplicate task {key}")
        if state == "done":
            require_completed_checks(key, body)
        tasks[key] = dict(title=title, fields=fields, priority=priority, role=role, area=area,
                          initial=state, paths=paths[0].split(), body=body.strip(),
                          needs=[] if after == "-" else after.split())
    if not tasks:
        raise ValueError("Empty queue")
    seen = set()

    def visit(key, chain):
        if key not in tasks or key in chain:
            raise ValueError(f"Unknown or circular dependency at {key}")
        if key not in seen:
            for dep in tasks[key]["needs"]:
                visit(dep, chain | {key})
            seen.add(key)

    for key in tasks:
        visit(key, set())
    return dict(sorted(tasks.items(), key=lambda item: item[1]["priority"]))


@contextmanager
def transaction(folder, readonly=False):
    # Lock a separate file so replacing the snapshot preserves the lock inode.
    path = folder / "state.json"
    if readonly:
        yield json.loads(path.read_text()) if path.exists() else {}
        return
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    with (folder / "lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        records = json.loads(path.read_text()) if path.exists() else {}
        yield records
        temp = folder / "state.tmp"
        temp.write_text(json.dumps(records, indent=2) + "\n")
        temp.replace(path)


def overlap(left, right):
    return any(a == b or a in b.parents or b in a.parents
               for a in map(Path, left) for b in map(Path, right))


def state_of(key, tasks, records):
    if key not in records:
        return tasks[key]["initial"]
    local = records[key]["state"]
    # Preserve live reservations. Published completion supersedes stale reviews.
    published = tasks.get(key, {}).get("initial")
    if published == "done" and local in ("ready", "review", "owner"):
        return "done"
    if published == "owner" and local == "ready":
        return "owner"
    return local


def review_full(tasks, records):
    return sum(state_of(k, tasks, records) in ("review", "owner") for k in tasks.keys() | records.keys()) >= 5


def reason(key, tasks, records):
    task = tasks[key]
    for dep in task["needs"]:
        if state_of(dep, tasks, records) != "done":
            return "needs " + dep
    # A branch switch must not discard reservations for absent briefs.
    for other in sorted(tasks.keys() | records.keys()):
        if other != key and state_of(other, tasks, records) in ("active", "review", "owner", "blocked"):
            reserved = records.get(other, {}).get("paths") or tasks[other]["paths"]
            if overlap(task["paths"], reserved):
                return "overlap " + other
    return ""


def update(record, state, actor, note):
    event = dict(state=state, actor=actor, note=note, time=datetime.now(timezone.utc).isoformat(timespec="seconds"))
    record.update(state=state, updated=event["time"])
    record.setdefault("history", []).append(event)


def show(key, task, record):
    print(f'{key}  {task["title"]}\n{task["fields"]}\n\n{task["body"]}')
    if record:
        print(json.dumps(record, indent=2))


def claim(args, root, key, tasks, records, eligible):
    task, record = tasks[key], records[key]
    current = state_of(key, tasks, records)
    if args.action == "start" and git(
            "status", "--porcelain", "--", "docs/agents/queue.md", "scripts/agent_queue.py", "package.json", cwd=root):
        raise ValueError("Commit the dispatcher and briefs before starting a linked worktree")
    resume = args.action == "start" and current == "active" and args.by == record.get("owner")
    if not resume:
        if not eligible:
            raise ValueError(f"{key} unavailable ({current}) " + reason(key, tasks, records))
        if sum(r["state"] == "active" for r in records.values()) >= 3:
            raise ValueError("Three active tasks. Finish one before dispatching more.")
        if review_full(tasks, records):
            raise ValueError("Review queue full. Review pending handoffs first.")
        ports = {r.get("port") for r in records.values() if r is not record and
                 (r["state"] == "active" or (r.get("path") and Path(r["path"]).exists()))}
        record.update(owner=args.by, paths=task["paths"],
                      port=next(p for p in range(3101, 4100) if p not in ports))
        if "path" not in record:
            record["base"] = git("rev-parse", "HEAD", cwd=root)
        record.setdefault("branch", f'{task["role"]}/{key.lower()}-{task["area"]}')
        update(record, "active", args.by, args.note or "Claimed")
    if args.action == "start":
        path = root.parent / (root.name + "-worktrees") / key
        branch = record["branch"]
        if path.exists():
            if (path.is_symlink() or git("rev-parse", "--show-toplevel", cwd=path) != str(path)
                    or git("branch", "--show-current", cwd=path) != branch
                    or primary_path(path) != primary_path(root)):
                raise ValueError(f"Unexpected checkout at {path}")
        else:
            git("worktree", "add", "-b", branch, str(path), record["base"], cwd=root)
        record["path"] = str(path)
        (path / ".cache").mkdir(exist_ok=True)
        (path / ".cache/agent-port").write_text(str(record["port"]))


def dispatch(args):
    root = primary()
    tasks = load_tasks((root / "docs/agents/queue.md").read_text())
    folder = root / ".sector"
    action, key, actor = args.action, args.id, args.by
    if args.finalized and action not in ("review", "accept"):
        raise ValueError("--finalized applies only to review or accept")
    if key and key not in tasks:
        raise ValueError("Unknown task ID")
    if action not in ("status", "next", "digest", "show") and (not actor or not actor.strip()):
        raise ValueError("Supply --by with a unique session name")
    with transaction(folder, action in ("status", "digest", "show", "next")) as records:
        def state(k):
            return state_of(k, tasks, records)

        def eligible(k):
            return (state(k) == "ready" and not reason(k, tasks, records)
                    and (not args.role or tasks[k]["role"] == args.role))

        if action in ("status", "digest"):
            for k, task in tasks.items():
                row = records.get(k, {})
                if action == "digest" and state(k) not in ("review", "owner", "blocked", "active"):
                    continue
                why = reason(k, tasks, records) if state(k) == "ready" else ""
                print(f'{k}  {task["priority"]}  {state(k):9} {task["role"]:9} {task["title"]}',
                      why or row.get("owner", ""))
                if action == "digest":
                    if row.get("history"):
                        print(row["updated"], row["history"][-1]["note"], row.get("branch", ""))
                    else:
                        print("See the linked issue and PROGRESS.md for the published handoff.")
            for k in sorted(records.keys() - tasks.keys()):
                if state(k) in ("active", "blocked", "review", "owner"):
                    print(k, state(k), "missing brief. Restore the assignment before resuming.")
            print(sum(eligible(k) for k in tasks), "eligible by scope and dependencies")
            if review_full(tasks, records):
                print("Review queue full. Resolve pending reviews before claiming new work.")
            return
        if action in ("next", "claim", "start") and not key:
            key = next((k for k in tasks if eligible(k)), None)
            if not key:
                raise ValueError("No eligible tasks. Check blocked work or request refinement.")
        if not key:
            raise ValueError("Supply a task ID")
        task = tasks[key]
        if action in ("show", "next"):
            if action == "next" and review_full(tasks, records):
                print("Review queue full. Preview only until a review is resolved.")
            show(key, task, records.get(key, {}))
            return
        record = records.setdefault(key, {"state": task["initial"]})
        current = state_of(key, tasks, records)
        if action in ("claim", "start"):
            claim(args, root, key, tasks, records, eligible(key))
            show(key, task, record)
            return

        transitions = {
            "approve": (("proposed",), "ready"),
            "checkpoint": (("active",), "active"),
            "block": (("active",), "blocked"),
            "release": (("active", "blocked"), "ready"),
            "handoff": (("active",), "review"),
            "revise": (("review", "owner"), "active"),
            "review": (("review",), "done" if args.finalized else "owner"),
            "accept": (("owner",), "done"),
        }
        allowed, dest = transitions[action]
        # Publishing a checked brief releases reservations immediately. The
        # dispatcher can still record the final evidence for its own pending
        # handoff, without reopening the assignment or inventing a review.
        if current == "done" and dest == "done" and args.finalized:
            current = record["state"]
        if current not in allowed or not args.note.strip():
            raise ValueError(f"{action} requires {allowed} and --note with evidence or rationale")
        if action in ("checkpoint", "release", "block", "handoff") and actor != record.get("owner"):
            raise ValueError("Only the claiming session can change this assignment")
        if action == "revise" and not record.get("owner"):
            raise ValueError("Revise from the original dispatcher with the worker history.")
        if action in ("review", "revise") and any(
                h["actor"] == actor and h["state"] == "review" for h in record["history"]):
            raise ValueError("Independent review required")
        if dest == "done":
            if not (args.finalized or args.owner_decision):
                raise ValueError("Confirm verification and publication with --finalized")
            require_completed_checks(key, task["body"])
        if action == "approve" and not args.owner_decision:
            raise ValueError("Owner decision required. Record it with --owner-decision")
        if action == "revise" and sum(r["state"] == "active" for r in records.values()) >= 3:
            raise ValueError("Finish an active task before resuming this one")
        if action == "release":
            record.pop("owner")
        update(record, dest, actor, args.note)
        print(key, dest)


def primary_path(path):
    return git("rev-parse", "--path-format=absolute", "--git-common-dir", cwd=path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices="status next show claim start checkpoint block release handoff review revise approve accept digest".split())
    parser.add_argument("id", nargs="?")
    parser.add_argument("--role", choices=["feature", "fix", "quality", "research", "planning"])
    parser.add_argument("--by")
    parser.add_argument("--note", default="")
    confirmation = parser.add_mutually_exclusive_group()
    confirmation.add_argument("--owner-decision", action="store_true")
    confirmation.add_argument("--finalized", action="store_true",
                              help="Confirm independent review, all checks and publication on master")
    try:
        dispatch(parser.parse_args())
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
