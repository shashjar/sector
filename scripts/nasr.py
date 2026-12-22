"""Shared download cache and effective dates for the FAA 28-day NASR cycle."""

from datetime import timedelta
from pathlib import Path
from shutil import copyfileobj
from urllib.request import urlopen
from zipfile import ZipFile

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
