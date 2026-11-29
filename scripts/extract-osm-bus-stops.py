"""Derive nearby bus infrastructure from a Qatar OpenStreetMap PBF using GDAL."""
import argparse
from dataclasses import dataclass
from datetime import date
import hashlib
import json
import math
from pathlib import Path
import re
import subprocess
import unicodedata

from osgeo import gdal

ROOT = Path(__file__).resolve().parent.parent
SOURCE_URL = "https://download.openstreetmap.fr/extracts/asia/qatar-latest.osm.pbf"
LICENSE_URL = "https://opendatacommons.org/licenses/odbl/1-0/"
DISTANCE_CONTEXT = "https://www.mot.gov.qa/sites/default/files/files/01%20Executive%20Summary_English.pdf"
MAX_DISTANCE_METERS = 800
ARABIC = re.compile(r"[\u0600-\u06ff]")
DISTANCE_METHOD = "great-circle distance between station complex and OSM bus position"


@dataclass
class BusPosition:
    osm_id: str
    coordinates: tuple[float, float]
    kind: str
    name: str | None
    name_ar: str | None
    aliases: list[str]
    ref: str | None
    priority: int
    stop_position: bool


def load_rail_locations():
    script = """
    import { stations } from './src/transit/network.ts';
    import { stationLocations } from './src/maps/stationLocations.ts';
    const locations = Object.fromEntries(stations.map(({ id }) => [id, stationLocations[id]?.coordinates]));
    if (Object.values(locations).some(point => !point)) throw new Error('Rail station coordinate is missing');
    console.log(JSON.stringify(locations));
    """
    command = ["node", "--import", "tsx", "--input-type=module", "-e", script]
    result = subprocess.run(command, cwd=ROOT, capture_output=True, check=True, text=True)
    return json.loads(result.stdout)


def meters_between(first, second):
    a_lon, a_lat, b_lon, b_lat = map(math.radians, (*first, *second))
    haversine = math.sin((b_lat - a_lat) / 2) ** 2 + (
        math.cos(a_lat) * math.cos(b_lat) * math.sin((b_lon - a_lon) / 2) ** 2
    )
    return 12_742_000 * math.asin(min(1, math.sqrt(haversine)))


def tags(feature):
    values = feature.items()
    raw = values.pop("other_tags", None)
    return {**json.loads(raw or "{}"), **{key: value for key, value in values.items() if value is not None}}


def classify(values):
    if (values.get("access") in {"private", "no"} or values.get("bus") in {"no", "private"}
            or any(values.get(tag) == "yes" for tag in ("abandoned", "disused", "demolished", "construction"))):
        return None
    public_transport, highway = values.get("public_transport"), values.get("highway")
    if values.get("amenity") == "bus_station" or public_transport == "station" and values.get("bus") == "yes":
        return "station", 0
    if public_transport == "platform" and (highway == "bus_stop" or values.get("bus") == "yes"):
        return "platform", 1
    if highway == "bus_stop":
        return "stop", 2
    if public_transport == "stop_position" and values.get("bus") == "yes":
        return "stop", 3
    return None


def point_for_geometry(geometry):
    if geometry is None or geometry.IsEmpty():
        return None
    match geometry.GetGeometryName():
        case "POINT":
            point = geometry
        case "LINESTRING":
            point = geometry.Value(geometry.Length() / 2)
        case "POLYGON" | "MULTIPOLYGON":
            point = geometry.PointOnSurface()
        case _:
            return None
    if point is not None and not point.IsEmpty():
        return round(point.GetX(), 7), round(point.GetY(), 7)
    return None


def names(values):
    local_name = (values.get("name") or "").strip() or None
    english = (values.get("name:en") or "").strip() or None
    arabic = (values.get("name:ar") or "").strip() or None
    if local_name and ARABIC.search(local_name):
        arabic = arabic or local_name
    else:
        english = english or local_name
    aliases = {
        alias.strip()
        for token in (local_name, values.get("alt_name"), values.get("short_name"), values.get("official_name"))
        if token
        for alias in token.split(";")
        if alias.strip() and alias.strip() not in {english, arabic}
    }
    return english, arabic, sorted(aliases)


def read_positions(pbf, bounds):
    dataset = gdal.OpenEx(str(pbf), gdal.OF_VECTOR, allowed_drivers=["OSM"],
                          open_options=["TAGS_FORMAT=JSON", "INTERLEAVED_READING=YES"])
    if dataset is None:
        raise RuntimeError("Unable to open the input using GDAL's OpenStreetMap driver")
    west, south, east, north = bounds
    for layer_name in ("points", "lines", "multipolygons"):
        layer = dataset.GetLayerByName(layer_name)
        layer.SetSpatialFilterRect(west, south, east, north)
        lookups = [
            "other_tags LIKE '%\"bus\"%'",
            "other_tags LIKE '%bus_stop%'",
            "other_tags LIKE '%bus_station%'",
        ]
        schema = layer.GetLayerDefn()
        for key, value in (("highway", "bus_stop"), ("amenity", "bus_station")):
            if schema.GetFieldIndex(key) >= 0:
                lookups.append(f"{key} = '{value}'")
        layer.SetAttributeFilter(" OR ".join(lookups))
    positions = {}
    while True:
        feature, layer = dataset.GetNextFeature()[:2]
        if feature is None:
            break
        layer_name = layer.GetName()
        if layer_name not in {"points", "lines", "multipolygons"}:
            continue
        values = tags(feature)
        category = classify(values)
        if category is None:
            continue
        coordinates = point_for_geometry(feature.GetGeometryRef())
        if coordinates is None:
            continue
        numeric_id = values.get("osm_way_id") or values.get("osm_id")
        if not numeric_id:
            continue
        prefix = "node" if layer_name == "points" else (
            "way" if layer_name == "lines" or values.get("osm_way_id") else "relation"
        )
        osm_id = f"{prefix}/{numeric_id}"
        english, arabic, aliases = names(values)
        ref = (values.get("ref") or values.get("local_ref") or "").strip() or None
        kind, priority = category
        positions.setdefault(osm_id, BusPosition(
            osm_id, coordinates, kind, english, arabic, aliases, ref, priority,
            values.get("public_transport") == "stop_position",
        ))
    return list(positions.values())


def normalized(value):
    clean = unicodedata.normalize("NFKC", value or "").casefold()
    return " ".join(re.sub(r"[^\w]+", " ", clean).split())


def collocated(first, second):
    if (first.kind == "station") != (second.kind == "station"):
        return False
    distance = meters_between(first.coordinates, second.coordinates)
    if first.ref and second.ref:
        return normalized(first.ref) == normalized(second.ref) and distance <= 25

    first_names = {normalized(name) for name in [first.name, first.name_ar, *first.aliases]} - {""}
    second_names = {normalized(name) for name in [second.name, second.name_ar, *second.aliases]} - {""}
    conflict = first_names and second_names and not first_names.intersection(second_names)
    if conflict:
        return False
    # Preserve separate directional platforms unless they are effectively the same point.
    if distance <= 3:
        return True
    return (first.stop_position != second.stop_position
            and distance <= 16
            and (not first_names or not second_names or bool(first_names.intersection(second_names))))


def combine(positions):
    ordered = sorted(positions, key=lambda position: (position.priority, not position.name, position.osm_id))
    groups: list[list[BusPosition]] = []
    for position in ordered:
        for group in groups:
            if collocated(position, group[0]) and all(
                not (position.ref and member.ref) or normalized(position.ref) == normalized(member.ref) for member in group
            ):
                group.append(position)
                break
        else:
            groups.append([position])

    stops = []
    for group in groups:
        preferred = group[0]
        name = next((member.name for member in group if member.name), None)
        name_ar = next((member.name_ar for member in group if member.name_ar), None)
        aliases = {alias for member in group for alias in [member.name, member.name_ar, *member.aliases] if alias}
        record = {
            "id": preferred.osm_id,
            "name": name,
            "nameAr": name_ar,
            "aliases": sorted(aliases - {name, name_ar}),
            "coordinates": preferred.coordinates,
            "kind": preferred.kind,
            "sourceIds": sorted(member.osm_id for member in group),
        }
        ref = next((member.ref for member in group if member.ref), None)
        if ref:
            record["ref"] = ref
        stops.append(record)
    return sorted(stops, key=lambda record: record["id"])


def build(pbf, retrieved):
    locations = load_rail_locations()
    lons, lats = zip(*locations.values())
    bounds = min(lons) - 0.01, min(lats) - 0.01, max(lons) + 0.01, max(lats) + 0.01
    positions = read_positions(pbf, bounds)
    stops = combine(positions)
    nearby = {}
    visible_ids = set()
    for station_id, station in sorted(locations.items()):
        candidates = []
        for stop in stops:
            distance = meters_between(station, stop["coordinates"])
            if distance <= MAX_DISTANCE_METERS:
                candidates.append({"stopId": stop["id"], "distanceMeters": round(distance)})
                visible_ids.add(stop["id"])
        nearby[station_id] = sorted(candidates, key=lambda item: (item["distanceMeters"], item["stopId"]))

    with pbf.open("rb") as source:
        sha256 = hashlib.file_digest(source, "sha256").hexdigest()
    return {
        "source": {
            "url": SOURCE_URL,
            "retrievedOn": str(retrieved),
            "license": "ODbL-1.0",
            "licenseUrl": LICENSE_URL,
            "attribution": "© OpenStreetMap contributors",
            "sha256": sha256,
            "maxDistanceMeters": MAX_DISTANCE_METERS,
            "distanceMethod": DISTANCE_METHOD,
            "distanceContextUrl": DISTANCE_CONTEXT,
        },
        "stops": [stop for stop in stops if stop["id"] in visible_ids],
        "nearby": nearby,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pbf", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--retrieved", required=True, type=date.fromisoformat)
    config = parser.parse_args()
    gdal.UseExceptions()
    data = build(config.pbf, config.retrieved)
    if not data["stops"]:
        raise RuntimeError("No bus infrastructure found near the rail network")
    config.output.parent.mkdir(parents=True, exist_ok=True)
    config.output.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf8")
    covered = sum(bool(candidates) for candidates in data["nearby"].values())
    print(f"{len(data['stops'])} OSM bus positions near {covered}/{len(data['nearby'])} rail station complexes.")


if __name__ == "__main__":
    main()
