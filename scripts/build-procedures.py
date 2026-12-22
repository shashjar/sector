"""Build airport diagram and approach links from FAA d-TPP XML.

Run `python3 scripts/build-procedures.py 2612 2613` with the active cycle
number and, when published, the next one. Uses only Python's standard library.
See scripts/procedures.md for dates, coverage and checks.
"""

import argparse
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import re
from urllib.request import urlopen
from xml.etree import ElementTree

from nasr import DATA, match_airports

OUTPUT = DATA / "procedures"
TYPES = {"APD": "diagrams", "IAP": "approaches"}


def effective(value):
    return datetime.strptime(value, "%H%MZ %m/%d/%y").replace(tzinfo=timezone.utc)


def load_cycle(cycle):
    if not re.fullmatch(r"[0-9]{4}", cycle):
        raise ValueError("Use the four-digit FAA cycle number")
    url = f"https://aeronav.faa.gov/d-tpp/{cycle}/xml_data/d-TPP_Metafile.xml"
    cached = Path(".cache/dtpp") / f"{cycle}.xml"
    if cached.exists():
        xml = cached.read_bytes()
    else:
        with urlopen(url, timeout=90) as response:
            xml = response.read()
    root = ElementTree.fromstring(xml)
    if root.tag != "digital_tpp" or root.get("cycle") != cycle:
        raise ValueError(f"Wrong d-TPP cycle: expected {cycle}")
    start = effective(root.attrib["from_edate"])
    end = effective(root.attrib["to_edate"])
    if end - start != timedelta(days=28):
        raise ValueError(f"Unexpected effective period for {cycle}")
    if not cached.exists():
        cached.parent.mkdir(parents=True, exist_ok=True)
        cached.write_bytes(xml)
    return root, {"cycle": cycle, "start": start.isoformat(), "end": end.isoformat(), "source": url}


def airport_charts(root, matches):
    result = {}
    for airport in root.iter("airport_name"):
        faa = airport.get("apt_ident")
        if faa not in matches:
            continue
        ident, site = matches[faa]
        icao = airport.get("icao_ident")
        if icao and site["ICAO_ID"] and icao != site["ICAO_ID"]:
            print(f"Skipping conflicting airport identifiers: {faa}, {icao}, {site['ICAO_ID']}")
            continue
        entry = {"faa": faa, "diagrams": [], "approaches": []}
        for record in airport.findall("record"):
            group = TYPES.get(record.findtext("chart_code"))
            if not group or record.findtext("useraction") == "D":
                continue
            name = record.findtext("chart_name", "").strip()
            filename = record.findtext("pdf_name", "").lower()
            if not name or not re.fullmatch(r"[0-9][a-z0-9_]*\.pdf", filename):
                raise ValueError(f"Review invalid record for {faa}: {name} {filename}")
            entry[group].append([name, filename])
        if entry["diagrams"] or entry["approaches"]:
            if ident in result:
                raise ValueError(f"Duplicate d-TPP airport: {ident}")
            result[ident] = entry
    return result


def build(cycles):
    indexes = {}
    manifest = []
    for cycle in cycles:
        root, period = load_cycle(cycle)
        if manifest and period["start"] != manifest[-1]["end"]:
            raise ValueError("Supply adjacent cycles in chronological order")
        sites = match_airports(datetime.fromisoformat(period["start"]).date())
        airports = airport_charts(root, sites)
        counts = {group: sum(len(v[group]) for v in airports.values()) for group in TYPES.values()}
        if not all(counts.values()):
            raise ValueError(f"Missing chart records for {cycle}")
        manifest.append({**period, "counts": {"airports": len(airports), **counts}})
        indexes[cycle] = {"cycle": cycle, "airports": airports}
        print(cycle, period["start"], manifest[-1]["counts"])
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for cycle, index in indexes.items():
        (OUTPUT / f"{cycle}.json").write_text(json.dumps(index, separators=(",", ":")))
    (OUTPUT / "cycles.json").write_text(json.dumps(manifest, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cycles", nargs="+", help="Consecutive four-digit d-TPP cycles")
    build(parser.parse_args().cycles)
