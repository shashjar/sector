"""Shared download cache and effective dates for the FAA 28-day NASR cycle."""

import csv
from datetime import timedelta
from io import TextIOWrapper
import json
from math import cos, hypot, radians
from pathlib import Path
from shutil import copyfileobj
from urllib.request import urlopen
from zipfile import ZipFile

DATA = Path("public/data")
NASR = "https://nfdc.faa.gov/webContent/28DaySub"


def subscription(cycle):
    return {
        "source": "FAA NASR",
        "effectiveDate": cycle.isoformat(),
        "nextEffectiveDate": (cycle + timedelta(days=28)).isoformat(),
        "url": f"https://www.faa.gov/air_traffic/flight_info/aeronav/aero_data/NASR_Subscription/{cycle}/",
    }


def archive(cycle, name):
    path = Path(".cache/nasr") / cycle.isoformat() / f"{name}.zip"
    if not path.exists():
        if name == "airspace":
            resource = f"{cycle}/class_airspace_shape_files.zip"
        else:
            month = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()[cycle.month - 1]
            resource = f"extra/{cycle:%d}_{month}_{cycle:%Y}_{name.upper()}_CSV.zip"
        path.parent.mkdir(parents=True, exist_ok=True)
        download = path.with_suffix(".part")
        print(f"Downloading {resource}")
        with urlopen(f"{NASR}/{resource}", timeout=120) as response, download.open("wb") as out:
            copyfileobj(response, out)
        with ZipFile(download) as z:
            if z.testzip() is not None:
                raise ValueError(f"Corrupt download: {resource}")
        download.replace(path)
    return ZipFile(path)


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
