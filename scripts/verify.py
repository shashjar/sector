"""Select exact Playwright files from the current diff or CI merge parent."""
import argparse
import os
from pathlib import Path
import re
import subprocess

BASELINE = {"practice", "replay", "student", "transcript"}
# Names are Playwright spec stems. Keep related tests alongside the baseline.
GROUPS = {
    r"^app/page\.": "first-listen map-view practice-home",
    r"^app/api/(readbody|modelerror|upstream)\.": "manual-transcript transcript-status",
    r"^(components/scope/(trailslayer|trails)|lib/aviation)\.": "traffic-display traffic-status follow",
    r"^(components/scope/userunways|lib/runwayindex)\.": "airport runway-map map-guides",
    r"^components/shell/(centerlineform|distancerings)\.": "map-guides",
    r"^components/shell/levelmeter\.": "audio-controls speech-activity",
    r"^lib/phonetics\.": "context readbacks transcript-search",
    r"^lib/briefinglinks\.": "briefing weather procedures",
    r"^lib/reportage\.": "weather compact",
    r"^components/shell/(sessionbookmarks|bookmarks|transcriptpanel|transmissioncard)\.": "bookmarks",
    r"^components/shell/(savedairports|airportpicker|airportsearch)\.": "saved-airports",
    r"^components/shell/uselisteningshortcuts\.": "shortcuts",
    r"^components/shell/practicelink\.": "practice-home",
    r"^components/cockpit\.": "saved-airports shortcuts",
    r"^(components/scope/(scope|measurement)|lib/measure)\.": "measure",
    r"^components/scope/useweather\.": "airport map map-link map-recovery",
    r"^(app/(layout|pageanalytics|practice/page)|lib/pageview)\.": "practice-home taxi flight-room flight-radio",
    r"^app/globals\.css$": "traffic-zoom flight-room",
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

# The host guard and its private example run even when the preview is closed.
# Exact feature names handle leaf changes. Keep shared, lazy and renamed edges
# explicit here instead of matching unrelated words like "radio" and "traffic".
ROUTES = "radio parked seat ramp outbound preparation inbound complete learn"
FLIGHT_EDGES = {
    "page preview flightroom room session": ROUTES + " held",
    "isolation": ROUTES + " held controller-voice",
    "radio review": ROUTES,
    "mount": "input held outside",
    "manualframes": "ramp outbound preparation inbound learn",
    "localflight": "outbound inbound learn",
    "stepped learning coach decisionview textsteps": "learn",
    "sight arrivalsight": "visibility",
    "inboundphase inbound arrival": "inbound",
    "homephase home finish parking reach inbound arrival": "complete",
    "groundlesson parkedlesson ground ramp room flightroom page inbound inboundphase outbound stepped textsteps localflight": "access",
    "arrivalprep workload": "preparation",
    "controlinput input": "input held cockpit seat ramp",
    "airtime calls clearances ground groundlesson parkedlesson readback": "ground radio parked seat ramp preparation inbound",
    "com": "radio parked seat ramp preparation inbound",
    "firstcontact": "radio",
    "rampphase rampradio taxi": "ramp",
    "park": "complete",
    "outboundphase outbound": "outbound preparation inbound",
    "departureradio": "takeoff outbound inbound",
    "arrivalradio": "pattern parking inbound",
    "reach": "seat ramp",
    "seat": "reach stack airwork",
    "ground-route": "route ramp",
    "projection outside interior": "outside interior visibility seat ramp inbound",
    "trafficview neighbors": "visibility",
    "indications": "instruments stack",
    "surface": "route takeoff parking",
    "systems": "cockpit runup instruments",
    "dynamics": "takeoff pattern airwork",
    "weather": "outside instruments pilotage",
    "fixtures scenario": "ground outside pilotage",
    "controllerspeech usecontrollervoice": "controller-voice",
    "flightvoice voicesession controllerspeech ptt pushtotalk session room flightroom mount isolation manualframes localflight": "voice",
    "pushtotalk": "ptt",
}


def flight_specs(section, available):
    names = {section}
    for features, edges in FLIGHT_EDGES.items():
        if section in features.split():
            names.update(edges.split())
    if "preparation" in names or section in {"learning", "stepped", "textsteps", "coach"}:
        names.add("workload")
    # The continuous flight flies the same departure, arrival and radio stack.
    if "inbound" in names:
        names.add("complete")
    if "complete" in names:
        names.update({"diversion", "learn", "voice"})
    if "complete" in names or section in {"manualframes", "textsteps", "isolation", "clearances", "ramp", "rampphase"}:
        names.add("safety")
    if "complete" in names or section in {"crosscountry", "arrivalprep", "stepped", "textsteps", "stack", "manualframes"}:
        names.add("cross-country")
    if "cross-country" in names or section in {
            "landinglesson", "repeattaxi", "repeatdeparture", "ground-route", "parking", "ramp", "rampphase"}:
        names.add("landing-lesson")
    if "complete" in names or section in {
            "renderbudget", "performance", "quality", "taxi", "interior", "outside",
            "reach", "textsteps", "manualframes", "isolation", "ramp"}:
        names.add("performance")
    if "learn" in names or section in {"mount", "reach", "interior", "ramp"}:
        names.add("stepped")
    return {"flight-room"} | {f"flight-{name}" for name in names if f"flight-{name}" in available}


def selection(files, available):
    selected = set(BASELINE)
    for file in files:
        if file in ("playwright.config.ts", "tests/clips.ts") or file.startswith("tests/fixtures/"):
            return available
        if file == "tests/offlineMap.ts":
            selected.update({"airport", "follow", "map", "map-link", "map-pick", "map-recovery", "readbacks", "receivers"})
            continue
        if file.startswith("tests/") and file.endswith(".spec.ts"):
            name = Path(file).name.removesuffix(".spec.ts")
            if name in available:
                selected.add(name)
            if name.startswith("flight-"):
                selected.add("flight-room")
                continue
        if file.startswith("tests/flight-cases/"):
            selected.update(flight_specs("safety", available))
            continue
        flight = re.match(r"^(?:(?:app|lib)/practice/flight|tests/flight-fixture)/([^/.]+)", file)
        if flight:
            selected.update(flight_specs(flight[1].lower(), available))
            continue
        if file == "tests/practiceVoice.ts" and "flight-controller-voice" in available:
            selected.add("flight-controller-voice")
        for pattern, group in GROUPS.items():
            if re.search(pattern, file, re.I):
                selected.update(group.split())
        if "practice/" in file:
            parts = file.split("practice/", 1)[1].split("/")
            name = parts[0].split(".")[0].lower()
            if name in available:
                selected.add(name)
            if name not in available or "kneeboard" in file:
                selected.update("kneeboard scenarios aircraft panel debrief plan navlog briefing".split())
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
