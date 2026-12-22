"""Compare projected US runways with FAA NASR. See airspace.md for the review process."""

import argparse
from datetime import date
import json
from pathlib import Path
import re

from nasr import match_airports, rows, subscription

CANDIDATES = Path(".cache/ourairports/projection-candidates.json")
APPROVED = Path("scripts/approved-projections.json")


def issue(candidate, runway):
    if not runway:
        return "no matching FAA runway"
    if (not candidate["lengthFt"] or not candidate["widthFt"]
            or str(candidate["lengthFt"]) != runway["RWY_LEN"]
            or str(candidate["widthFt"]) != runway["RWY_WIDTH"]):
        return "missing or conflicting dimensions"
    pair = re.fullmatch(r"(0[1-9]|[12]\d|3[0-6])([LRC]?)/(0[1-9]|[12]\d|3[0-6])([LRC]?)",
                        candidate["designator"])
    if not pair or (int(pair[1]) - int(pair[3])) % 36 != 18 or pair[2] + pair[4] not in {"", "LR", "RL", "CC"}:
        return "expected two reciprocal runway numbers"
    low, high = candidate["headings"]
    if any(h is None or not 0 <= h <= 360 for h in (low, high)) or abs(abs(low - high) - 180) > 2:
        return "missing or inconsistent true headings"
    # A coarse sanity check only. Runway numbers are usually magnetic.
    for heading, number in [(low, pair[1]), (high, pair[3])]:
        if abs((heading - int(number) * 10 + 180) % 360 - 180) > 30:
            return "heading conflicts with runway number"
    return None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cycle", type=date.fromisoformat)
    parser.add_argument("--approve", nargs="*", metavar="IDENT:RUNWAY",
                        help="replace the list with these visually reviewed candidates")
    args = parser.parse_args()
    candidates = json.loads(CANDIDATES.read_text())
    airports = match_airports(args.cycle)
    runways = {}
    for row in rows(args.cycle, "apt", "APT_RWY"):
        match = airports.get(row["ARPT_ID"])
        if match and match[1]["SITE_NO"] == row["SITE_NO"]:
            key = f'{match[0]}:{row["RWY_ID"]}'
            if key in runways:
                raise ValueError(f"Duplicate FAA runway {key}")
            runways[key] = row

    eligible = {}
    for candidate in candidates:
        key = f'{candidate["airport"]}:{candidate["designator"]}'
        runway = runways.get(key)
        reason = issue(candidate, runway)
        if reason:
            print(f"{key} excluded, {reason}")
        else:
            if key in eligible:
                raise ValueError(f"Duplicate candidate {key}")
            print(f'{key} check imagery and surface ({candidate["surface"]} / {runway["SURFACE_TYPE_CODE"]})')
            print(candidate["coordinates"])
            eligible[key] = candidate

    if args.approve is not None:
        requested = set(args.approve)
        if requested - eligible.keys():
            parser.error(f"Ineligible or unknown runway(s) {sorted(requested - eligible.keys())}")
        document = {**subscription(args.cycle), "runways": [eligible[k] for k in sorted(requested)]}
        APPROVED.write_text(json.dumps(document, indent=2) + "\n")
        print(f"Recorded {len(requested)} approximations. Rebuild with npm run build:airspace.")


if __name__ == "__main__":
    main()
