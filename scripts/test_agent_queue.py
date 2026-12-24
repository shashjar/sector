from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

from datetime import date
from urllib.error import HTTPError
from queue_report import issues, report
from agent_queue import load_tasks, overlap
from publish_queue import issue, publish
from unittest.mock import patch
from verify import BASELINE, default_base, selection

ROOT = Path(__file__).resolve().parents[1]
QUEUE = (ROOT / "docs/agents/queue.md").read_text()
SCRIPT = ROOT / "scripts/agent_queue.py"


class Briefs(unittest.TestCase):
    def test_real_queue_and_dependencies(self):
        tasks = load_tasks(QUEUE)
        self.assertGreater(len(tasks), 0)
        chunk = "\n## SEC-999 Test\nP1 | research | test | S | low | ready | SEC-999\nContext\nOwn: test\n- [ ] a\n- [ ] b"
        for invalid in [chunk, chunk.replace(" | SEC-999", " | SEC-998"), QUEUE + QUEUE]:
            with self.assertRaises(ValueError):
                load_tasks(invalid)

    def test_publication_is_opt_in_and_idempotent(self):
        tasks = load_tasks(QUEUE)
        with patch("publish_queue.gh") as gh, patch("builtins.print"):
            publish(tasks)
            gh.assert_not_called()
            title, _, body = issue("SEC-001", tasks["SEC-001"])
            self.assertIn("Acceptance criteria", body)
            gh.side_effect = [json.dumps([[dict(title=title, html_url="example")]]), ""]
            publish({"SEC-001": tasks["SEC-001"]}, apply=True)
            self.assertEqual(gh.call_count, 2)

    def test_path_overlap(self):
        self.assertTrue(overlap(["app/practice"], ["app/practice/taxi/file.ts"]))
        self.assertFalse(overlap(["lib/foo"], ["lib/foobar"]))

    @patch("queue_report.urlopen")
    def test_issue_pages_count_pull_requests_but_do_not_report_them(self, fetch):
        pages = [[{"pull_request": {}}] * 99 + [{"number": 1}], [{"number": 2}]]
        responses = [BytesIO(json.dumps(page).encode()) for page in pages]
        for response in responses:
            response.status = 200
        fetch.side_effect = responses
        self.assertEqual(list(issues()), [{"number": 1}, {"number": 2}])
        self.assertEqual(fetch.call_count, 2)
        for page, call in enumerate(fetch.call_args_list, 1):
            request, = call.args
            self.assertEqual(request.get_method(), "GET")
            self.assertEqual(request.full_url,
                             f"https://api.github.com/repos/shashjar/sector/issues?state=all&per_page=100&page={page}")
            self.assertEqual(call.kwargs["timeout"], 20)

    @patch("queue_report.urlopen")
    def test_issue_failure_withholds_response_details(self, fetch):
        body = BytesIO(b"unrelated response")
        fetch.side_effect = HTTPError("https://api.github.com", 403, "private", {}, body)
        with self.assertRaisesRegex(ValueError, r"^GitHub returned HTTP 403\. No queue changes made\.$"):
            list(issues())
        self.assertTrue(body.closed)
        partial = BytesIO(b"[]")
        partial.status = 206
        fetch.side_effect = None
        fetch.return_value = partial
        with self.assertRaisesRegex(ValueError, "HTTP 206"):
            list(issues())
        self.assertTrue(partial.closed)

    def test_report_flags_disagreement_without_private_history(self):
        tasks = load_tasks("\n## SEC-001 Example\nP1 | quality | test | S | low | ready | -\n"
                           "Context\nOwn: a\n- [ ] first\n- [ ] second")
        row = dict(title="[SEC-001] Example", state="open", labels=[{"name": "state:active"}],
                   updated_at="2026-12-20T12:00:00Z", number=1)
        records = {"SEC-001": dict(state="review", history=["private note"])}
        text = "\n".join(report(tasks, records, [row], date(2026, 12, 23)))
        self.assertIn("local review", text)
        self.assertIn("check handoff", text)
        self.assertNotIn("private note", text)

    def test_report_compares_public_brief_and_all_managed_labels(self):
        key = "SEC-001"
        tasks = load_tasks("\n## SEC-001 Example\nP1 | quality | test | S | low | owner | -\n"
                           "Context\nOwn: a\n- [x] first\n- [x] second")
        title, tags, body = issue(key, tasks[key])
        row = dict(title=title, body=body + "\n\nReview evidence", state="open",
                   labels=[{"name": tag} for tag in tags + ["extra"]],
                   updated_at="2026-12-23T12:00:00Z", number=1)

        def check(**changes):
            return list(report(tasks, {}, [dict(row, **changes)], date(2026, 12, 23), local=False))[-1]

        self.assertTrue(check().endswith(" |  |"))
        self.assertIn("brief changed", check(body=body.replace("- [x]", "- [ ]", 1)))
        self.assertIn("title changed", check(title=title + " changed"))
        self.assertIn("role changed", check(labels=row["labels"] + [{"name": "role:other"}]))
        self.assertIn("closure mismatch", check(state="closed"))
        self.assertIn("missing brief", check(title="[SEC-999] Untracked"))

    def test_digest_only_allows_in_flight_work_on_dispatchable_or_revised_tasks(self):
        tasks = load_tasks("\n## SEC-001 Example\nP1 | quality | test | S | low | ready | -\n"
                           "Context\nOwn: a\n- [ ] first\n- [ ] second")
        task = tasks["SEC-001"]
        title, tags, body = issue("SEC-001", task)
        for initial in ("ready", "owner", "proposed", "done"):
            task["initial"] = initial
            for state in ("active", "review", "blocked"):
                labels = [tag for tag in tags if not tag.startswith("state:")] + ["state:" + state]
                row = dict(title=title, body=body, state="open", labels=[{"name": t} for t in labels],
                           updated_at="2026-12-23T12:00:00Z", number=1)
                line = list(report(tasks, {}, [row], date(2026, 12, 23), local=False))[-1]
                self.assertEqual("published " + initial in line, initial in ("proposed", "done"), line)

    def test_branch_checkout_without_local_master(self):
        with patch("verify.subprocess.run") as command:
            command.side_effect = [subprocess.CompletedProcess([], 1),
                                   subprocess.CompletedProcess([], 0, stdout="123abc\n")]
            self.assertEqual(default_base(), "123abc")
            self.assertEqual(command.call_args.args[0][-1], "origin/master")

    def test_spec_selection(self):
        specs = {p.name.removesuffix(".spec.ts") for p in (ROOT / "tests").glob("*.spec.ts")}
        self.assertEqual(selection(["README.md"], specs), BASELINE)
        self.assertEqual(selection(["tests/clips.ts"], specs), specs)
        for file, expected in [
            ("app/practice/traffic/Compass.tsx", "traffic-recall"),
            ("app/practice/traffic/TrafficRecall.tsx", "traffic-zoom"),
            ("lib/practice/readback.ts", "readback-drill"),
            ("components/practice/usePracticeVoice.ts", "atis"),
            ("components/practice/RadioHeader.tsx", "readback-drill"),
            ("tests/practiceVoice.ts", "traffic-recall"),
            ("components/shell/ListeningExercise.tsx", "listen-first"),
            ("components/scope/useTranscripts.ts", "interrupted-listening"),
            ("components/scope/followAircraft.ts", "first-listen"),
            ("lib/practice/flows.ts", "flows"), ("app/api/wx/route.ts", "weather"),
            ("lib/adsb.ts", "traffic-status"), ("components/scope/Scope.tsx", "map"),
            ("components/scope/useSegmenter.ts", "listening"), ("tests/bookmarks.spec.ts", "bookmarks"),
            ("app/api/ground/verify.ts", "context"), ("lib/nasr.ts", "nasr"),
        ]:
            with self.subTest(file=file):
                self.assertIn(expected, selection([file], specs))


class Dispatch(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve() / "checkout"
        self.root.mkdir()
        self.env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
        self.env.update(GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM="1")
        self.git("init", "-q")
        docs = self.root / "docs/agents"
        docs.mkdir(parents=True)
        briefs = ""
        for i in range(1, 7):
            after = "SEC-001" if i == 2 else "-"
            path = "a/b" if i == 3 else "a" if i == 1 else str(i)
            briefs += (f"\n## SEC-00{i} Example\nP1 | research | test | S | low | ready | {after}\n"
                       f"Context\nOwn: {path}\n- [ ] first\n- [ ] second\n")
        (docs / "queue.md").write_text(briefs)
        self.git("add", "docs")
        self.git("-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "-qm", "fixture")
        (self.root / ".env.local").write_text("EXAMPLE=local")

    def git(self, *args):
        subprocess.run(["git", *args], cwd=self.root, env=self.env, check=True)

    def cli(self, *args, cwd=None, success=True):
        result = subprocess.run([sys.executable, SCRIPT, *args], cwd=cwd or self.root,
                                env=self.env, capture_output=True, text=True)
        if success is not None:
            self.assertEqual(result.returncode == 0, success, result.stderr + result.stdout)
        return result

    def check_criteria(self):
        path = self.root / "docs/agents/queue.md"
        path.write_text(path.read_text().replace("- [ ]", "- [x]", 2))

    def test_reviewer_can_finalize_only_verified_work(self):
        self.cli("claim", "SEC-001", "--by", "worker")
        self.cli("handoff", "SEC-001", "--by", "worker", "--note", "published")
        review = ["review", "SEC-001", "--finalized", "--note", "verified on master", "--by"]
        self.assertIn("unchecked", self.cli(*review, "other", success=False).stderr)
        self.check_criteria()
        self.assertIn("Independent review", self.cli(*review, "worker", success=False).stderr)
        self.assertIn("done", self.cli(*review, "other").stdout)
        self.assertIn("SEC-002", self.cli("next").stdout)

    def test_published_completion_releases_a_stale_review(self):
        self.cli("claim", "SEC-001", "--by", "worker")
        self.cli("handoff", "SEC-001", "--by", "worker", "--note", "published")
        self.check_criteria()
        path = self.root / "docs/agents/queue.md"
        path.write_text(path.read_text().replace("low | ready", "low | done", 1))
        self.assertIn("SEC-002", self.cli("next").stdout)

    def test_record_independent_evidence_after_publishing_done(self):
        self.cli("claim", "SEC-001", "--by", "worker")
        self.cli("handoff", "SEC-001", "--by", "worker", "--note", "candidate")
        self.check_criteria()
        path = self.root / "docs/agents/queue.md"
        path.write_text(path.read_text().replace("low | ready", "low | done", 1))
        review = ["review", "SEC-001", "--by", "reviewer", "--note", "published revision verified"]
        self.cli(*review, success=False)
        self.cli("revise", *review[1:], success=False)
        self.cli("review", "SEC-001", "--by", "worker", "--note", "own work", "--finalized", success=False)
        self.cli(*review, "--finalized")
        self.cli(*review, "--finalized", success=False)
        row = json.loads((self.root / ".sector/state.json").read_text())["SEC-001"]
        self.assertEqual(row["state"], "done")
        self.assertEqual(row["history"][-1]["actor"], "reviewer")
        self.assertEqual(row["history"][-1]["note"], "published revision verified")
        self.assertIn("SEC-002", self.cli("next").stdout)

    def test_record_final_acceptance_after_publishing_done(self):
        self.cli("claim", "SEC-001", "--by", "worker")
        self.cli("handoff", "SEC-001", "--by", "worker", "--note", "candidate")
        self.cli("review", "SEC-001", "--by", "reviewer", "--note", "pending decision")
        self.check_criteria()
        path = self.root / "docs/agents/queue.md"
        path.write_text(path.read_text().replace("low | ready", "low | done", 1))
        accept = ["accept", "SEC-001", "--by", "lead", "--note", "resolved on master", "--finalized"]
        self.cli(*accept)
        self.cli(*accept, success=False)
        self.assertIn("resolved on master", self.cli("show", "SEC-001").stdout)

    def test_finalization_never_promotes_proposals(self):
        path = self.root / "docs/agents/queue.md"
        path.write_text(path.read_text().replace("low | ready", "low | proposed", 1))
        approve = ["approve", "SEC-001", "--by", "coordinator", "--note", "proposal"]
        self.cli(*approve, "--finalized", success=False)
        self.cli(*approve, success=False)
        self.cli(*approve, "--owner-decision")

    def test_reviewed_work_survives_a_fresh_clone(self):
        path = self.root / "docs/agents/queue.md"
        path.write_text(path.read_text().replace("low | ready", "low | owner", 1))
        self.assertIn("SEC-001", self.cli("digest").stdout)
        self.assertIn("SEC-004", self.cli("next").stdout)
        self.cli("claim", "SEC-001", "--by", "a", success=False)
        self.cli("revise", "SEC-001", "--by", "b", "--note", "revisit", success=False)
        self.assertFalse((self.root / ".sector/state.json").exists())
        self.check_criteria()
        self.cli("accept", "SEC-001", "--by", "agent", "--finalized", "--note", "verified on master")
        self.assertIn("SEC-002", self.cli("next").stdout)

    def test_done_prerequisite_requires_completed_criteria(self):
        path = self.root / "docs/agents/queue.md"
        invalid = path.read_text().replace("low | ready", "low | done", 1)
        with self.assertRaisesRegex(ValueError, "unchecked"):
            load_tasks(invalid)

    def test_done_prerequisite_does_not_need_private_history(self):
        self.check_criteria()
        path = self.root / "docs/agents/queue.md"
        path.write_text(path.read_text().replace("low | ready", "low | done", 1))
        self.assertIn("SEC-002", self.cli("next").stdout)

    def test_pending_review_cap_is_visible_without_a_ledger(self):
        path = self.root / "docs/agents/queue.md"
        path.write_text(path.read_text().replace("low | ready", "low | owner", 5))
        self.assertIn("Review queue full", self.cli("status").stdout)
        self.assertIn("Review queue full", self.cli("claim", "--by", "a", success=False).stderr)

    def test_missing_briefs_still_reserve_paths_and_review_capacity(self):
        self.cli("claim", "SEC-001", "--by", "a")
        path = self.root / "docs/agents/queue.md"
        remaining = path.read_text().split("## SEC-003", 1)[1]
        path.write_text("\n## SEC-003" + remaining)
        self.assertIn("overlap SEC-001", self.cli("status").stdout)
        self.assertIn("SEC-004", self.cli("next").stdout)
        ledger = self.root / ".sector/state.json"
        records = json.loads(ledger.read_text())
        records["SEC-001"]["state"] = "review"
        ledger.write_text(json.dumps(records))
        path.write_text(path.read_text().replace("low | ready", "low | owner"))
        self.assertIn("Review queue full", self.cli("digest").stdout)

    def test_released_work_respects_newly_published_review_and_acceptance(self):
        self.cli("claim", "SEC-001", "--by", "a")
        self.cli("release", "SEC-001", "--by", "a", "--note", "stopped")
        path = self.root / "docs/agents/queue.md"
        path.write_text(path.read_text().replace("low | ready", "low | owner", 1))
        self.assertIn("SEC-004", self.cli("next").stdout)
        self.cli("claim", "SEC-001", "--by", "b", success=False)
        self.check_criteria()
        path.write_text(path.read_text().replace("low | owner", "low | done", 1))
        self.assertIn("SEC-002", self.cli("next").stdout)

    def test_simultaneous_claim(self):
        with ThreadPoolExecutor(3) as pool:
            results = list(pool.map(lambda who: self.cli("claim", "SEC-001", "--by", who, success=None), "abc"))
        self.assertEqual(sorted(r.returncode for r in results), [0, 1, 1])
        self.assertIn("SEC-004", self.cli("next").stdout)
        self.cli("claim", "SEC-003", "--by", "other", success=False)

    def test_failed_start_preserves_existing_folder_and_does_not_claim(self):
        path = self.root.parent / "checkout-worktrees/SEC-001"
        path.mkdir(parents=True)
        marker = path / "keep"
        marker.write_text("existing")
        self.cli("start", "SEC-001", "--by", "A", success=False)
        self.assertEqual(marker.read_text(), "existing")
        self.assertIn("SEC-001", self.cli("next").stdout)

    def test_three_worktrees(self):
        for i in range(3):
            self.cli("start", "--by", f"worker-{i}")
        records = json.loads((self.root / ".sector/state.json").read_text())
        self.assertEqual(len({v["port"] for v in records.values()}), 3)
        for task, row in records.items():
            path = Path(row["path"])
            self.assertFalse((path / ".env.local").exists())
            self.assertEqual(int((path / ".cache/agent-port").read_text()), row["port"])
            self.assertIn(row["owner"], self.cli("show", task, cwd=path).stdout)
            self.cli("start", task, "--by", row["owner"])
        self.cli("start", "--by", "four", success=False)

    def test_handoff_and_recovery(self):
        def step(action, name, *args, success=True):
            self.cli(action, "SEC-001", "--by", name, "--note", "evidence", *args, success=success)
        step("claim", "A")
        step("release", "B", success=False)
        step("block", "A")
        step("release", "A")
        step("claim", "B")
        step("handoff", "B")
        step("review", "B", success=False)
        step("revise", "C")
        step("handoff", "B")
        step("review", "C")
        step("accept", "D", success=False)
        step("accept", "D", "--finalized", success=False)
        self.check_criteria()
        step("accept", "D", "--owner-decision")
        self.assertIn("SEC-002", self.cli("next").stdout)
