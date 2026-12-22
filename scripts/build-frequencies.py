"""Rebuild the FAA frequency snapshot with Python 3.10+ (standard library).

Run `python3 scripts/build-frequencies.py 2026-11-26` after rebuilding the
OurAirports airport index or when advancing the FAA 28-day cycle. See
scripts/frequencies.md for coverage, validation and the initial audit.
"""

import argparse
from collections import defaultdict
import csv
from datetime import date
from io import TextIOWrapper
import json
from math import cos, hypot, radians
from pathlib import Path
import re

from nasr import archive, subscription

DATA = Path("public/data")
OUTPUT = DATA / "frequencies.json"

# Keep airport functions, not procedure names, navigation aids or remarks.
# Order doubles as the reading order in the airport panel.
ROLES = {
    "LCL": ("TWR", "Tower"),
    "GND": ("GND", "Ground"),
    "GND METERING": ("METER", "Ground metering"),
    "CD": ("CLD", "Clearance delivery"),
    "CD PRE TAXI CLNC": ("CLD", "Clearance · pre-taxi"),
    "CD PRE DEP CLNC": ("CLD", "Clearance · pre-departure"),
    "CTAF": ("CTAF", "CTAF"),
    "UNICOM": ("UNIC", "UNICOM"),
    "ATIS": ("ATIS", "ATIS"),
    "D-ATIS": ("ATIS", "D-ATIS"),
    "AIRSPACE ATIS": ("ATIS", "Airspace ATIS"),
    "ASOS": ("ASOS", "ASOS"),
    "AWOS": ("AWOS", "AWOS"),
    "APCH": ("APP", "Approach"),
    "DEP": ("DEP", "Departure"),
    "APCH DEP": ("A/D", "Approach / departure"),
    "CLASS B": ("CLSB", "Class B"),
    "CLASS C": ("CLSC", "Class C"),
    "TRSA": ("TRSA", "TRSA"),
    "RAMP CTL": ("RAMP", "Ramp control"),
    "RCAG": ("CNTR", "Center"),
    "RCO": ("RCO", "Flight service"),
}
ORDER = list(dict.fromkeys(kind for kind, _ in ROLES.values()))
SITE_TYPES = {"A": "AIRPORT", "H": "HELIPORT", "G": "GLIDERPORT"}


def rows(cycle, name, table):
    with archive(cycle, name) as z, z.open(f"{table}.csv") as source:
        for row in csv.DictReader(TextIOWrapper(source, encoding="latin-1")):
            if row["EFF_DATE"] != cycle.strftime("%Y/%m/%d"):
                raise ValueError(f"Wrong effective date in {table}")
            yield row


def match_airports(cycle):
    # Identifiers can be reassigned. Require both an exact FAA or ICAO code
    # and a nearby reference point. Never fall back to the closest airport.
    airports = [r for r in rows(cycle, "apt", "APT_BASE")
                if r["ARPT_STATUS"] == "O" and r["SITE_TYPE_CODE"] in SITE_TYPES]
    by_code = {r["ICAO_ID"]: r for r in airports if r["ICAO_ID"]}
    by_id = {r["ARPT_ID"]: r for r in airports}
    matches = {}
    for site in json.loads((DATA / "airports.geojson").read_text())["features"]:
        props = site["properties"]
        ident = props["ident"]
        row = (by_code.get(props["icao"]) or by_code.get(ident)
               or by_id.get(ident) or by_id.get(ident.removeprefix("K")))
        if not row:
            continue
        lon, lat = site["geometry"]["coordinates"]
        distance_nm = 60 * hypot((float(row["LONG_DECIMAL"]) - lon) * cos(radians(lat)),
                                 float(row["LAT_DECIMAL"]) - lat)
        if distance_nm > 1:
            continue
        if row["ARPT_ID"] in matches:
            raise ValueError(f"Duplicate airport match: {ident}")
        matches[row["ARPT_ID"]] = (ident, row)
    return matches


def role(row, facility):
    site = row["SERVICED_SITE_TYPE"]
    if site.startswith(("AWOS", "ASOS")):
        return site[:4], site
    raw = row["FREQ_USE"]
    if row["FACILITY_TYPE"] in {"RCAG", "RCO"}:
        kind, label = ROLES[row["FACILITY_TYPE"]]
        return kind, f"{label} · {row['ARTCC_OR_FSS_ID']}"
    service = raw.removesuffix(" IC").replace("/P", "").replace("/S", "")
    if service not in ROLES:
        return None
    kind, label = ROLES[service]
    if facility and kind in {"APP", "DEP", "A/D"}:
        # A radio call can differ from the name of the ATC facility.
        position = "SECONDARY" if "/S" in raw else "PRIMARY"
        approach = facility[f"{position}_APCH_RADIO_CALL"]
        departure = facility[f"{position}_DEP_RADIO_CALL"]
        call = departure if kind == "DEP" else approach
        if call and (kind != "A/D" or approach == departure):
            label = f"{call} {label}"
    if "/S" in raw:
        label += " · secondary"
    if raw.endswith(" IC"):
        label += " · initial"
    return kind, label


def channel(row, facility):
    use = role(row, facility)
    if not use or not re.fullmatch(r"\d+(\.\d+)?", row["FREQ"]):
        return None
    kind, label = use
    mhz = float(row["FREQ"])
    if not (mhz * 40).is_integer():
        print(f"Skipping off-channel frequency: {row['FREQ']} at {row['SERVICED_FACILITY']}")
        return None
    if 118 <= mhz < 137:
        return kind, mhz, label
    if kind in {"ATIS", "AWOS", "ASOS"} and 108 <= mhz < 118 and (mhz * 20).is_integer():
        return kind, mhz, label + " · NAV"
    if kind == "ATIS":
        if 138 <= mhz < 144:
            return kind, mhz, label + " · military VHF"
        if 225 <= mhz < 400:
            return kind, mhz, label + " · UHF"
        raise ValueError(f"Review ATIS frequency: {mhz} at {row['SERVICED_FACILITY']}")
    return None


def describe(sectors):
    parts = []
    for label, areas in sorted(sectors.items()):
        if areas:
            label += " · " + ", ".join(sorted(areas))
        parts.append(label)
    description = " / ".join(parts)
    if len(description) > 128:
        raise ValueError(f"Review long frequency role before sending to grounding: {description}")
    return description


def build(cycle):
    airports = match_airports(cycle)
    weather = {r["ASOS_AWOS_ID"]: r for r in rows(cycle, "awos", "AWOS")}
    facilities = {(r["FACILITY_ID"], r["SITE_NO"]): r for r in rows(cycle, "atc", "ATC_BASE")}
    grouped = defaultdict(lambda: defaultdict(lambda: defaultdict(set)))
    for row in rows(cycle, "frq", "FRQ"):
        # FACILITY is the provider (often an off-field TRACON). The serviced
        # facility identifies where the frequency belongs.
        key = row["SERVICED_FACILITY"]
        if key not in airports:
            continue
        ident, airport = airports[key]
        site = row["SERVICED_SITE_TYPE"]
        if site.startswith(("ASOS", "AWOS")):
            station = weather.get(key)
            if not station or station["SITE_NO"] != airport["SITE_NO"]:
                continue
        elif site != SITE_TYPES[airport["SITE_TYPE_CODE"]]:
            continue
        item = channel(row, facilities.get((key, airport["SITE_NO"])))
        if item:
            kind, mhz, label = item
            sectors = grouped[ident][kind, mhz][label]
            if row["SECTORIZATION"].strip():
                sectors.add(re.sub(r",\s*", ", ", row["SECTORIZATION"].strip()))

    result = {}
    for ident, channels in sorted(grouped.items()):
        services = [
            {"type": kind, "description": describe(sectors), "mhz": mhz}
            for (kind, mhz), sectors in channels.items()
        ]
        result[ident] = sorted(services, key=lambda s: (
            ORDER.index(s["type"]), not 118 <= s["mhz"] < 137, "secondary" in s["description"], s["mhz"],
        ))

    if not result:
        raise ValueError("No matching FAA frequencies")
    metadata = {
        **subscription(cycle),
        "coverage": "Selected US civil VHF services, weather broadcasts and ATIS, including NAV and military ATIS.",
        "counts": {"airports": len(result), "frequencies": sum(map(len, result.values()))},
    }
    print(metadata["counts"])
    if OUTPUT.exists():
        old = json.loads(OUTPUT.read_text())
        print(f"Airports added: {len(result.keys() - old.keys())}, removed: {len(old.keys() - result.keys())}")
    OUTPUT.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")))
    (DATA / "frequencies.meta.json").write_text(json.dumps(metadata, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cycle", type=date.fromisoformat, help="NASR effective date, YYYY-MM-DD")
    build(parser.parse_args().cycle)
