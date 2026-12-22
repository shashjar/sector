"""Render complete FAA SQL diagrams for the practice sheet. See procedures.md."""

from datetime import datetime
from io import BytesIO
import json
from pathlib import Path
import re
from urllib.request import urlopen

import pypdfium2 as pdfium

CHARTS = Path("public/data/procedures")
OUTPUT = CHARTS / "sql"
CACHE = Path(".cache/dtpp")

# Reviewed positions in the SQL APD communications panel, in PDF points from
# the lower-left corner. A new layout or value requires another visual check.
RADIOS = [
    ("ATIS", "ATIS", 542, "125.9"),
    ("Ground", "GND CON", 513, "118.025"),
    ("Tower", "SAN CARLOS TOWER", 528, "119.0"),
]


def stamp(timestamp):
    return datetime.fromisoformat(timestamp).strftime("%d %b %Y").upper()


def render(period):
    cycle = period["cycle"]
    index = json.loads((CHARTS / f"{cycle}.json").read_text())
    sql = index["airports"]["KSQL"]
    if index["cycle"] != cycle or sql["faa"] != "SQL" or sql["diagrams"] != [["AIRPORT DIAGRAM", "09219ad.pdf"]]:
        raise ValueError(f"Review the SQL airport diagram index for {cycle}")
    filename = sql["diagrams"][0][1]
    source = f"https://aeronav.faa.gov/d-tpp/{cycle}/{filename}"
    cached = CACHE / f"{cycle}-{filename}"
    if cached.exists():
        raw = cached.read_bytes()
    else:
        with urlopen(source, timeout=30) as response:
            raw = response.read()
    with pdfium.PdfDocument(raw) as document:
        if len(document) != 1:
            raise ValueError(f"Expected a single sheet for {source}")
        page = document[0]
        text = page.get_textpage()
        full = text.get_text_bounded()
        dates = f"{stamp(period['start'])} to {stamp(period['end'])}"
        for required in ["SAN CARLOS, CALIFORNIA", "(SQL)", "AIRPORT DIAGRAM", "RWY 12-30", dates]:
            if required not in full:
                raise ValueError(f"Missing {required} in {source}")
        radios = {}
        for name, label, y, expected in RADIOS:
            title = text.get_text_bounded(19, y - 1, 106, y + 5).strip()
            value = text.get_text_bounded(19, y - 8, 106, y - 2).strip()
            if title != label or not re.match(re.escape(expected) + r"(?: |$)", value):
                raise ValueError(f"Review {name} on {source}: {title} / {value}")
            radios[name] = float(expected)
        image = page.render(scale=4, grayscale=True).to_pil()
        png = BytesIO()
        image.save(png, format="PNG", optimize=True)
    if not cached.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        cached.write_bytes(raw)
    details = {key: period[key] for key in ("cycle", "start", "end")}
    return {**details, "source": source, "radios": radios}, png.getvalue()


def build():
    periods = json.loads((CHARTS / "cycles.json").read_text())
    if not periods:
        raise ValueError("Build the d-TPP index first")
    rendered = [render(period) for period in periods]
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for details, image in rendered:
        (OUTPUT / f"{details['cycle']}.png").write_bytes(image)
        print(details["cycle"], details["radios"], len(image), "bytes")
    data = [details for details, _ in rendered]
    (OUTPUT / "diagrams.json").write_text(json.dumps(data, indent=2) + "\n")


if __name__ == "__main__":
    build()
