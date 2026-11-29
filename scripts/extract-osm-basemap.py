"""Build the compact Doha basemap from an OpenStreetMap Qatar PBF using GDAL."""
import argparse
from collections import Counter, defaultdict
from datetime import date
import hashlib
import json
from pathlib import Path
import re

from osgeo import gdal, ogr

BOUNDS = (51.319, 25.145, 51.675, 25.46)
SOURCE_URL = "https://download.openstreetmap.fr/extracts/asia/qatar-latest.osm.pbf"
LICENSE_URL = "https://opendatacommons.org/licenses/odbl/1-0/"
ROAD_LIMITS = {
    "motorway": 500, "trunk": 650, "primary": 800, "secondary": 850, "tertiary": 850,
    "residential": 750, "unclassified": 420, "living_street": 120, "footway": 180, "cycleway": 100,
}
PLACE_LIMITS = {
    "city": 10, "town": 18, "suburb": 55, "neighbourhood": 70,
    "aerodrome": 5, "stadium": 25, "museum": 25, "attraction": 25, "bay": 12,
}
AREA_LIMITS = {"water": 420, "park": 480, "building": 1200}
TYPES = {
    "road": {"LineString", "MultiLineString"},
    "place": {"Point"},
    "coastline": {"LineString", "MultiLineString"},
    **{kind: {"Polygon", "MultiPolygon"} for kind in AREA_LIMITS},
}


def tags(feature):
    values = feature.items()
    other = json.loads(values.get("other_tags") or "{}")
    return {**other, **{key: value for key, value in values.items() if value is not None}}


def categorize(values, layer):
    highway = (values.get("highway") or "").removesuffix("_link")
    if layer == "lines":
        if values.get("natural") == "coastline":
            return "coastline", "coastline"
        return ("road", highway) if highway in ROAD_LIMITS else None
    if layer == "multipolygons":
        if values.get("natural") in {"water", "bay", "strait"} or values.get("landuse") == "reservoir":
            return "water", values.get("water") or values.get("natural") or "reservoir"
        if values.get("leisure") in {"park", "garden", "nature_reserve", "golf_course", "pitch"}:
            return "park", values["leisure"]
        if values.get("landuse") in {"forest", "grass", "recreation_ground"} or values.get("natural") == "wood":
            return "park", values.get("landuse") or "wood"
        if values.get("building") and values.get("building") not in {"no", "construction"}:
            return "building", values["building"]
        return None
    if layer == "points":
        for field in ("place", "aeroway", "leisure", "tourism", "natural"):
            value = values.get(field)
            if value in PLACE_LIMITS and (values.get("name") or values.get("name:ar")):
                return "place", value
    return None


def point_rounding(coordinates):
    if isinstance(coordinates[0], (float, int)):
        return [round(value, 6) for value in coordinates]
    return [point_rounding(part) for part in coordinates if part]


def footprint_height(value):
    if not isinstance(value, str) or re.fullmatch(r"\d{1,3}(\.\d+)?\s*(?:m)?", value.strip()) is None:
        return None
    metres = float(value.strip().removesuffix("m"))
    return round(metres, 1) if 2 <= metres <= 500 else None


def feature_record(feature, layer, boundary):
    values = tags(feature)
    category = categorize(values, layer)
    geometry = feature.GetGeometryRef()
    if category is None or geometry is None or geometry.IsEmpty():
        return None
    kind, category_class = category
    min_x, max_x, min_y, max_y = geometry.GetEnvelope()
    west, south, east, north = BOUNDS
    if min_x > east or max_x < west or min_y > north or max_y < south:
        return None

    if min_x < west or max_x > east or min_y < south or max_y > north:
        if not geometry.IsValid():
            geometry = geometry.MakeValid()
        geometry = geometry.Intersection(boundary)
        if not geometry or geometry.IsEmpty():
            return None

    if kind != "place":
        detail = 0.000018 if kind in {"building", "water"} else 0.000027
        geometry = geometry.SimplifyPreserveTopology(detail)
        if not geometry or geometry.IsEmpty():
            return None
    shape = json.loads(geometry.ExportToJson())
    if shape["type"] not in TYPES[kind] or not shape["coordinates"]:
        return None
    shape["coordinates"] = point_rounding(shape["coordinates"])

    if kind in AREA_LIMITS:
        score = geometry.GetArea()
        if score < {"water": 0.00000003, "park": 0.000000035, "building": 0.000000065}[kind]:
            return None
    elif kind in {"road", "coastline"}:
        score = geometry.Length()
        if kind == "road" and score < 0.00015:
            return None
    else:
        score = 0

    numeric_id = values.get("osm_way_id") or values.get("osm_id")
    if not numeric_id:
        return None
    prefix = "node" if layer == "points" else "relation" if layer == "multipolygons" and not values.get("osm_way_id") else "way"
    properties = {"kind": kind, "class": category_class}
    for source, target in (("name:en", "name"), ("name", "name"), ("name:ar", "nameAr")):
        value = values.get(source)
        if isinstance(value, str) and value.strip() and target not in properties:
            properties[target] = value.strip()[:140]
    if kind == "building":
        height = footprint_height(values.get("height"))
        if height is not None:
            properties["height"] = height
    return score, {
        "type": "Feature", "id": f"{prefix}/{numeric_id}", "geometry": shape, "properties": properties,
    }


def add_sea_fill(data):
    """Derive Doha's offshore fill from the connected OSM coastline and clip perimeter."""
    west, south, east, north = data["bbox"]
    perimeter = ogr.CreateGeometryFromWkt(
        f"LINESTRING ({west} {south},{east} {south},{east} {north},{west} {north},{west} {south})"
    )
    lines = ogr.Geometry(ogr.wkbMultiLineString)
    for feature in data["features"]:
        if feature["properties"]["kind"] != "coastline":
            continue
        geometry = ogr.CreateGeometryFromJson(json.dumps(feature["geometry"]))
        if geometry.GetGeometryName() == "LINESTRING":
            lines.AddGeometry(geometry)
        else:
            for index in range(geometry.GetGeometryCount()):
                lines.AddGeometry(geometry.GetGeometryRef(index))
    if not lines.GetGeometryCount():
        return

    zones = lines.Union(perimeter).Polygonize()
    if zones is None:
        return
    offshore = ogr.CreateGeometryFromWkt("POINT (51.65 25.40)")
    inland = ogr.CreateGeometryFromWkt("POINT (51.40 25.30)")
    for index in range(zones.GetGeometryCount()):
        polygon = zones.GetGeometryRef(index)
        if polygon.GetArea() < 0.002 or not polygon.Contains(offshore) or polygon.Contains(inland):
            continue
        shape = json.loads(polygon.SimplifyPreserveTopology(0.000025).ExportToJson())
        shape["coordinates"] = point_rounding(shape["coordinates"])
        data["features"].append({
            "type": "Feature", "id": "derived/doha-offshore",
            "geometry": shape, "properties": {"kind": "water", "class": "sea"},
        })
        return


def write_geojson(data, output):
    blob = json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":")) + "\n"
    if len(blob.encode()) > 5_000_000:
        raise RuntimeError("Offline basemap exceeded the 5 MB payload limit")
    output.write_text(blob, encoding="utf8")
    print(dict(Counter(feature["properties"]["kind"] for feature in data["features"])))


def extract(source, checked_date):
    gdal.UseExceptions()
    dataset = gdal.OpenEx(str(source), gdal.OF_VECTOR, allowed_drivers=["OSM"],
                          open_options=["TAGS_FORMAT=JSON", "INTERLEAVED_READING=YES"])
    if dataset is None:
        raise RuntimeError("Unable to open the input using GDAL's OpenStreetMap driver")
    west, south, east, north = BOUNDS
    boundary = ogr.CreateGeometryFromWkt(
        f"POLYGON (({west} {south},{east} {south},{east} {north},{west} {north},{west} {south}))"
    )
    groups = defaultdict(list)
    while True:
        feature, layer = dataset.GetNextFeature()[:2]
        if feature is None:
            break
        layer_name = layer.GetName()
        if layer_name not in {"points", "lines", "multipolygons"}:
            continue
        row = feature_record(feature, layer_name, boundary)
        if row is not None:
            properties = row[1]["properties"]
            group = properties["class"] if properties["kind"] in {"road", "place"} else properties["kind"]
            groups[(properties["kind"], group)].append(row)

    features = []
    for (kind, group), entries in sorted(groups.items()):
        ceiling = ROAD_LIMITS if kind == "road" else PLACE_LIMITS if kind == "place" else AREA_LIMITS
        ordered = sorted(entries, key=lambda entry: (-entry[0], entry[1]["id"]))
        features.extend(item for _, item in ordered[:ceiling.get(group, 750)])
    with source.open("rb") as data:
        checksum = hashlib.file_digest(data, "sha256").hexdigest()
    if not {"road", "park", "building", "water", "place"}.issubset(item["properties"]["kind"] for item in features):
        raise RuntimeError("Extract did not contain the expected Doha basemap layers")
    return {
        "type": "FeatureCollection", "bbox": list(BOUNDS),
        "source": {"attribution": "© OpenStreetMap contributors", "license": "ODbL-1.0",
                   "licenseUrl": LICENSE_URL, "extractUrl": SOURCE_URL, "retrieved": str(checked_date), "sha256": checksum},
        "features": features,
    }



def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pbf", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--retrieved", type=date.fromisoformat, required=True)
    options = parser.parse_args()
    data = extract(options.pbf, options.retrieved)
    add_sea_fill(data)
    write_geojson(data, options.output)


if __name__ == "__main__":
    main()
