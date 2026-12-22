# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pyshp==3.2.0", "shapely==2.2.0"]
# ///
"""Generate the Aeronautical overlay from a single FAA 28-day NASR subscription.

Run `uv run scripts/build-chart.py 2026-11-26` from the repository root.
Alternatively install the dependencies pinned above in a Python 3.13 venv and
run `python scripts/build-chart.py 2026-11-26`. ZIPs are cached by cycle.
Review the manifest and run `npm test -- lib/chartData.test.ts` before committing.

Field definitions: https://aeronav.faa.gov/Open_Data_Supp/Data_Dictionary.pdf
Altitude notation: https://www.faa.gov/air_traffic/flight_info/aeronav/Digital_Products/aero_guide/
"""

import argparse
import csv
from datetime import date, timedelta
from io import TextIOWrapper
import json
from math import ceil, cos, log2, radians
from pathlib import Path
from shutil import copyfileobj
from tempfile import TemporaryDirectory
from urllib.request import urlopen
from zipfile import ZipFile

import shapefile
import shapely as geo
from shapely.affinity import scale

NASR = "https://nfdc.faa.gov/webContent/28DaySub"
OUTPUT = Path("public/data/chart")
VFR_CHARTS = {"SECTIONAL", "VFR TERMINAL AREA", "VFR FLYWAY PLANNING", "GULF COAST VFR CHART"}
IFR_CHARTS = {"ENROUTE LOW", "SID", "STAR", "AREA"}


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


def feature(geometry, properties):
    return {"type": "Feature", "geometry": geometry, "properties": properties}


def point(lon, lat, properties):
    if not (-180 <= lon <= 180 and -90 <= lat <= 90) or (lon == 0 and lat == 0):
        raise ValueError(f"Invalid position for {properties}")
    coordinates = [round(lon, 5), round(lat, 5)]
    return feature({"type": "Point", "coordinates": coordinates}, properties)


def navigation_points(cycle, name):
    with archive(cycle, name) as z, z.open(f"{name.upper()}_BASE.csv") as source:
        for row in csv.DictReader(TextIOWrapper(source, encoding="latin-1")):
            if row["EFF_DATE"] != cycle.strftime("%Y/%m/%d"):
                raise ValueError(f"Wrong effective date in {name}")
            if row["COUNTRY_CODE"] != "US":
                continue
            if name == "fix":
                charts = set(row["CHARTS"].split(","))
                if not charts.intersection(VFR_CHARTS | IFR_CHARTS):
                    continue
                props = {"ident": row["FIX_ID"], "vfr": bool(charts & VFR_CHARTS)}
            else:
                kind = row["NAV_TYPE"]
                if (row["PUBLIC_USE_FLAG"] != "Y" or not row["NAV_STATUS"].startswith("OPERATIONAL")
                        or kind not in {"VOR", "VOR/DME", "VORTAC", "NDB", "NDB/DME", "DME"}):
                    continue
                unit = "kHz" if kind.startswith("NDB") else "MHz"
                props = {"ident": row["NAV_ID"], "type": kind,
                         "frequency": f"{row['FREQ']} {unit}"}
            yield point(float(row["LONG_DECIMAL"]), float(row["LAT_DECIMAL"]), props)


def limits(row):
    """Keep literal feet for details, hundreds for the chart. Preserve exclusive limits."""
    low, high = int(row.LOWER_VAL), int(row.UPPER_VAL)
    if row.LOWER_UOM != "FT" or row.LOWER_DESC not in {"", "ANI"} or low < 0:
        raise ValueError(f"Unexpected floor: {row}")
    if low == 0 and row.LOWER_CODE == "SFC":
        floor = bottom = "SFC"
    else:
        if row.LOWER_CODE not in {"MSL", "SFC"}:
            raise ValueError(f"Unexpected altitude reference: {row}")
        suffix = " AGL" if row.LOWER_CODE == "SFC" else ""
        floor = (">" if row.LOWER_DESC == "ANI" else "") + str(low) + suffix
        bottom = ("+" if row.LOWER_DESC == "ANI" else "") + f"{low / 100:g}" + suffix
    if row.CLASS == "E" and row.UPPER_DESC == "AA" and high == -9998:
        # No fixed numerical ceiling. Never label the sentinel as an altitude.
        ceiling, top = "Above", "E"
    else:
        if (row.UPPER_UOM != "FT" or row.UPPER_CODE != "MSL"
                or row.UPPER_DESC not in {"TI", "TNI"} or high <= low):
            raise ValueError(f"Unexpected ceiling: {row}")
        ceiling = ("<" if row.UPPER_DESC == "TNI" else "") + str(high)
        top = ("-" if row.UPPER_DESC == "TNI" else "") + f"{high / 100:g}"
    return {"class": row.CLASS, "ident": row.IDENT, "floor": floor, "ceiling": ceiling,
            "label": f"{top}\n{bottom}"}


def sectors(cycle):
    # Random access via the shapefile index avoids decoding millions of vertices
    # from enroute Class E areas. Only extract the four known shapefile members.
    with archive(cycle, "airspace") as z, TemporaryDirectory() as folder:
        base = Path(folder) / "Class_Airspace"
        for ext in ("shp", "shx", "dbf", "prj"):
            with z.open(f"Shape_Files/{base.name}.{ext}") as src, base.with_suffix(f".{ext}").open("wb") as out:
                copyfileobj(src, out)
        if "GCS_North_American_1983" not in base.with_suffix(".prj").read_text():
            raise ValueError("Unexpected coordinate system")
        with shapefile.Reader(str(base), encoding="latin-1") as reader:
            rows = list(reader.iterRecords())
            towered = {r.IDENT for r in rows if r.CLASS in {"B", "C", "D"}}
            for i, row in enumerate(rows):
                if row.CLASS == "E":
                    # Show surface areas and extensions. Omit alternate E2 areas
                    # for towered fields because this overlay has no schedule.
                    if row.LOCAL_TYPE not in {"CLASS_E2", "CLASS_E3", "CLASS_E4"} or row.LOWER_VAL != "0":
                        continue
                    if row.LOCAL_TYPE == "CLASS_E2" and row.IDENT in towered:
                        continue
                elif row.CLASS not in {"B", "C", "D"}:
                    continue
                polygon = geo.geometry.shape(reader.shape(i).__geo_interface__)
                # NAD83 is close to WGS84 at this display precision. Simplify
                # to ~20 m or less, preserve holes and orient per RFC 7946.
                polygon = geo.set_precision(polygon.simplify(0.00018), 0.00001)
                if not polygon.is_valid or polygon.is_empty or polygon.geom_type != "Polygon":
                    raise ValueError(f"Check geometry for {row.NAME}")
                yield geo.orient_polygons(polygon), limits(row)


def anchor(region, props, stack):
    # Approximate the local Mercator scale to maximize room in screen pixels.
    factor = cos(radians(region.centroid.y))
    projected = scale(region, xfact=factor, yfact=1, origin=(0, 0))
    circle = geo.maximum_inscribed_circle(projected, tolerance=0.0001)
    x, y = circle.coords[0]
    if stack:
        # Disjoint altitude bands over the same footprint (San Diego's
        # corridor) get separate anchors in the upper and lower half.
        y += stack * circle.length / 2
    elif props["floor"] == "SFC" and projected.centroid.distance(geo.Point(x, y)) < circle.length / 3:
        # Round surface sectors often center on the airport symbol.
        x -= circle.length * 0.4
        y += circle.length * 0.3
    clearance = projected.boundary.distance(geo.Point(x, y))
    # At zoom 0 a 512 px tile spans the world. Reserve an 18 px radius
    # around the label before asking MapLibre to display the two lines.
    min_zoom = ceil(log2(18 * 360 * factor / (512 * clearance)))
    label = point(x / factor, y, {**props, "minZoom": min_zoom})
    if not region.contains(geo.geometry.shape(label["geometry"])):
        raise ValueError(f"Label outside its sector: {props}")
    return label


def ceiling_ft(props):
    ceiling = props["ceiling"]
    return float("inf") if ceiling == "Above" else int(ceiling.removeprefix("<"))


def overlay(cycle):
    polygons, properties = zip(*sectors(cycle))
    index = geo.STRtree(polygons)
    boundaries, labels = [], []
    for i, (polygon, props) in enumerate(zip(polygons, properties)):
        # Some outer shelves are solid disks that include the entire inner
        # cylinder. Keep the source outlines, but never place a shelf label
        # in the inner cylinder. This matters at e.g. Cleveland and Orlando.
        region = polygon
        stack = 0
        for j in sorted(index.query(polygon)):
            other = properties[j]
            if i == j:
                continue
            if polygon.equals(polygons[j]):
                # Avoid duplicate outlines and part-time Class D areas
                # identical to the same airport's Class C surface area.
                if (i > j and props == other) or (
                    props["ident"] == other["ident"] and props["class"] == "D"
                    and other["class"] == "C" and props["floor"] == other["floor"] == "SFC"
                ):
                    break
                if props["ceiling"] != other["ceiling"]:
                    stack = 1 if ceiling_ft(props) > ceiling_ft(other) else -1
                    continue
            if props["class"] == other["class"] and (polygons[j].area, j) < (polygon.area, i):
                region = region.difference(polygons[j])
        else:
            boundaries.append(feature(geo.geometry.mapping(polygon), props))
            if not region.is_empty and region.area > polygon.area * 0.01:
                largest = max(geo.get_parts(region), key=lambda part: part.area)
                labels.append(anchor(largest, props, stack))
    return {"airspace": boundaries, "labels": labels}


def build(cycle):
    layers = {
        **overlay(cycle),
        "navaids": list(navigation_points(cycle, "nav")),
        "fixes": list(navigation_points(cycle, "fix")),
    }
    manifest = {
        "source": "FAA NASR",
        "effectiveDate": cycle.isoformat(),
        "nextEffectiveDate": (cycle + timedelta(days=28)).isoformat(),
        "url": f"https://www.faa.gov/air_traffic/flight_info/aeronav/aero_data/NASR_Subscription/{cycle}/",
        "coverage": "US Class B, C, D and selected E surface areas, public navaids and selected VFR, low enroute, arrival and departure fixes.",
        "counts": {name: len(features) for name, features in layers.items()},
    }
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for name, features in layers.items():
        data = {"type": "FeatureCollection", "features": features}
        (OUTPUT / f"{name}.geojson").write_text(json.dumps(data, separators=(",", ":"), allow_nan=False))
    (OUTPUT / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print(manifest["counts"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cycle", type=date.fromisoformat, help="NASR effective date, YYYY-MM-DD")
    build(parser.parse_args().cycle)
