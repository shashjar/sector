"""Select exact Playwright files from the current diff or CI merge parent."""
import argparse
import os
from pathlib import Path
import re
import subprocess

BASELINE = {"practice", "replay", "student", "transcript"}
# Names are Playwright spec stems. Keep related tests alongside the baseline.
GROUPS = {
    r"practicevoice|radioheader": "atis traffic-recall traffic-zoom readback-drill",
    r"practice/traffic[./]": "traffic-recall traffic-zoom",
    r"practice/readback[./]": "readback-drill",
    r"listeningexercise|comparewords|shell/wording": "listen-first",
    r"segment|receiver|audioworklet|worklets/|transcrib|usetranscripts|replay|tuner|radio\.ts": "interrupted-listening",
    r"followaircraft|firstlisten|aircraftpanel": "first-listen follow",
    r"traffic|adsb|aircraftpanel|useairportguides": "context traffic-display traffic-filters traffic-status follow",
    r"weather|wx/|taf|metar|radar|runwaywinds": "weather radar compact",
    r"ground/|transcrib|transcript|candidates|callsign|grounding|instruction|transmissioncard":
        "context manual-transcript transcript-status transcript-search listen-first readbacks",
    r"audio|radio|worklets/|segment|decoder|wav|replay|clip|volume|noise|tuner|receiver|feeds":
        "listening audio-controls noise speech-activity receivers shortcuts manual-transcript",
    r"nasr|chart|frequenc|airspace|public/data|procedure": "nasr map-key airport procedures runway-map",
    r"scope.tsx|map|layers|airport|guides|cockpit.tsx": "map map-recovery map-view map-guides map-pick map-link airport compact",
    r"readback|recorder|voicerecording": "readbacks",
    r"practice/|pageview|lesson|drill|timeline": "practice-home drill timeline",
    r"globals.css|layout.tsx|cockpit.tsx|settings|preferences": "compact settings practice-home first-listen",
}


def selection(files, available):
    selected = set(BASELINE)
    for file in files:
        if file in ("playwright.config.ts", "tests/clips.ts") or file.startswith("tests/fixtures/"):
            return available
        if file.startswith("tests/") and file.endswith(".spec.ts"):
            name = Path(file).name.removesuffix(".spec.ts")
            if name in available:
                selected.add(name)
        for pattern, group in GROUPS.items():
            if re.search(pattern, file, re.I):
                selected.update(group.split())
        if "practice/" in file:
            parts = file.split("practice/", 1)[1].split("/")
            name = parts[0].split(".")[0].lower()
            if name in available:
                selected.add(name)
            if name not in available or "kneeboard" in file:
                selected.update("kneeboard journal scenarios aircraft panel debrief plan navlog briefing".split())
    missing = selected - available
    if missing:
        raise ValueError(f"Unknown spec names {missing}. Update scripts/verify.py")
    return selected


def changed(base):
    def paths(*args):
        return set(subprocess.check_output(["git", *args, "-z"], text=True).split("\0")) - {""}
    return paths("diff", "--name-only", "--no-renames", base) | paths("ls-files", "--others", "--exclude-standard")


def default_base():
    for branch in ("master", "origin/master"):
        base = subprocess.run(["git", "merge-base", "HEAD", branch], capture_output=True, text=True)
        if base.returncode == 0:
            return base.stdout.strip()
    raise SystemExit("No common master revision. Use --base <revision> or --full.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", help="git revision to compare with current tree")
    parser.add_argument("--full", action="store_true", help="all browser specs")
    parser.add_argument("--list", action="store_true", help="show selection without executing")
    parser.add_argument("--browser-only", action="store_true", help="requires a fresh production build")
    args = parser.parse_args()
    available = {p.name.removesuffix(".spec.ts") for p in Path("tests").glob("*.spec.ts")}
    if args.full:
        specs = sorted(available)
    else:
        base = args.base or default_base()
        specs = sorted(selection(changed(base), available))
    print("Playwright:", ", ".join(specs), flush=True)
    if args.list:
        return
    if os.environ.get("SECTOR_URL"):
        parser.error("Unset SECTOR_URL. Agent verification starts its own local server.")
    if not args.browser_only:
        for cmd in (["npm", "run", "lint"], ["npm", "test"],
                    ["python3", "-m", "unittest", "discover", "-s", "scripts", "-p", "test_*.py"],
                    ["npm", "run", "build"]):
            subprocess.run(cmd, check=True)
    pattern = r"/(" + "|".join(map(re.escape, specs)) + r")\.spec\.ts$"
    subprocess.run(["npm", "run", "test:browser", "--", pattern, "--workers=2"], check=True)


if __name__ == "__main__":
    main()
