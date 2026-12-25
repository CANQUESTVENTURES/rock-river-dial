#!/usr/bin/env python3
"""Build simplified neon city maps from OpenStreetMap and Natural Earth.

Runtime files are SVGs in public/maps/. Source GeoJSON is written to data/maps/.
No tile server is used at runtime.

Data:
  City maps: OpenStreetMap via Overpass (ODbL). © OpenStreetMap contributors.
  Midwest / Web Archive: Natural Earth 10m/50m (public domain).
"""

from __future__ import annotations

import json
import math
import os
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE = Path("/tmp/maps-src")
NE_DIR = Path("/tmp/maps-ne")
OUT_SVG = ROOT / "public" / "maps"
OUT_GEO = ROOT / "data" / "maps"
OVERPASS = "https://maps.mail.ru/osm/tools/overpass/api/interpreter"
UA = "MidwestDialMapBuild/1.0 (static city maps; OSM ODbL)"

# south, west, north, east
CITIES = {
    "rock-river": {
        "bbox": (42.22, -89.20, 42.76, -88.86),
        "title": "Rock River",
        "places": ["Rockford", "Beloit", "Janesville"],
        "rivers": ["Rock River"],
        "roads": ["I 90", "I 39", "US 51"],
    },
    "quad-cities": {
        "bbox": (41.455, -90.70, 41.605, -90.40),
        "title": "Quad Cities",
        "places": ["Davenport", "Moline", "Rock Island", "Bettendorf"],
        "rivers": ["Mississippi River"],
        "roads": ["I 74", "I 80", "I 280"],
    },
    "des-moines": {
        "bbox": (41.52, -93.74, 41.68, -93.50),
        "title": "Des Moines",
        "places": ["Des Moines"],
        "rivers": ["Des Moines River", "Raccoon River"],
        "roads": ["I 235", "I 35", "I 80"],
    },
    "madison": {
        "bbox": (43.00, -89.53, 43.155, -89.24),
        "title": "Madison",
        "places": ["Madison"],
        "rivers": ["Lake Mendota", "Lake Monona", "Lake Wingra"],
        "roads": ["I 90", "I 94", "US 12"],
    },
    "twin-cities": {
        "bbox": (44.88, -93.38, 45.05, -93.08),
        "title": "Minneapolis–St. Paul",
        "places": ["Minneapolis", "St. Paul"],
        "rivers": ["Mississippi River"],
        "roads": ["I 94", "I 35W", "I 35E"],
    },
    "chicago": {
        "bbox": (41.78, -87.84, 42.03, -87.52),
        "title": "Chicago",
        "places": ["Chicago"],
        "rivers": ["Lake Michigan", "Chicago River"],
        "roads": ["I 90", "I 94", "I 290", "Lake Shore Drive"],
    },
}

MIDWEST_BBOX = (36.8, -97.4, 49.5, -82.0)  # south, west, north, east
MIDWEST_STATES = {"Minnesota", "Wisconsin", "Illinois", "Iowa", "Missouri", "Indiana", "Michigan"}
CITY_POINTS = [
    ("Rockford", 42.271, -89.094, -52, 14),
    ("Quad Cities", 41.524, -90.576, -8, 16),
    ("Des Moines", 41.586, -93.625, 8, 4),
    ("Madison", 43.073, -89.401, 8, -8),
    ("Minneapolis", 44.978, -93.265, 8, 4),
    ("Chicago", 41.878, -87.630, 8, 4),
]


def overpass(query: str, dest: Path) -> dict:
    if dest.exists() and dest.stat().st_size > 1000:
        raw = dest.read_text()
        if raw.lstrip().startswith("{"):
            return json.loads(raw)
    body = urllib.parse.urlencode({"data": query}).encode()
    last_err = None
    for attempt in range(6):
        req = urllib.request.Request(OVERPASS, data=body, headers={"User-Agent": UA})
        try:
            with urllib.request.urlopen(req, timeout=180) as res:
                raw = res.read().decode()
            if raw.lstrip().startswith("{"):
                dest.write_text(raw)
                return json.loads(raw)
            last_err = raw[:240]
        except Exception as exc:  # noqa: BLE001
            last_err = str(exc)
        wait = 8 * (attempt + 1)
        print(f"  retry in {wait}s ({last_err})")
        time.sleep(wait)
    raise RuntimeError(f"Overpass failed for {dest.name}: {last_err}")


def city_query(bbox: tuple[float, float, float, float]) -> str:
    s, w, n, e = bbox
    box = f"{s},{w},{n},{e}"
    return f"""
[out:json][timeout:120];
(
  way["highway"~"^(motorway|motorway_link|trunk|trunk_link|primary|primary_link)$"]({box});
  way["highway"~"^(secondary|tertiary)$"]({box});
  way["waterway"~"^(river|canal)$"]({box});
  way["natural"="water"]({box});
  relation["natural"="water"]({box});
  way["leisure"="park"]({box});
  relation["leisure"="park"]({box});
  relation["boundary"="administrative"]["admin_level"~"^(6|8)$"]({box});
);
out geom;
"""


def mercator(lon: float, lat: float) -> tuple[float, float]:
    x = lon * math.pi / 180.0
    y = math.log(math.tan(math.pi / 4.0 + math.radians(lat) / 2.0))
    return x, y


class Projector:
    def __init__(self, bbox: tuple[float, float, float, float], width: float, height: float, pad: float = 18):
        s, w, n, e = bbox
        x0, y0 = mercator(w, s)
        x1, y1 = mercator(e, n)
        self.x0, self.y0, self.x1, self.y1 = x0, y0, x1, y1
        self.width, self.height, self.pad = width, height, pad
        span_x = max(1e-9, x1 - x0)
        span_y = max(1e-9, y1 - y0)
        inner_w = width - pad * 2
        inner_h = height - pad * 2
        scale = min(inner_w / span_x, inner_h / span_y)
        self.scale = scale
        self.ox = pad + (inner_w - span_x * scale) / 2
        self.oy = pad + (inner_h - span_y * scale) / 2

    def xy(self, lon: float, lat: float) -> tuple[float, float]:
        x, y = mercator(lon, lat)
        px = self.ox + (x - self.x0) * self.scale
        py = self.height - (self.oy + (y - self.y0) * self.scale)
        return px, py


def dist_point_seg(p, a, b) -> float:
    ax, ay = a
    bx, by = b
    px, py = p
    dx, dy = bx - ax, by - ay
    if dx == 0 and dy == 0:
        return math.hypot(px - ax, py - ay)
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def simplify(points: list[tuple[float, float]], epsilon: float) -> list[tuple[float, float]]:
    if len(points) < 3:
        return points
    stack = [(0, len(points) - 1)]
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    while stack:
        start, end = stack.pop()
        max_d = -1.0
        idx = start
        a, b = points[start], points[end]
        for i in range(start + 1, end):
            d = dist_point_seg(points[i], a, b)
            if d > max_d:
                idx, max_d = i, d
        if max_d > epsilon:
            keep[idx] = True
            stack.append((start, idx))
            stack.append((idx, end))
    return [p for p, flag in zip(points, keep) if flag]


def path_d(points: list[tuple[float, float]], close: bool = False) -> str:
    if not points:
        return ""
    parts = [f"M{points[0][0]:.1f} {points[0][1]:.1f}"]
    for x, y in points[1:]:
        parts.append(f"L{x:.1f} {y:.1f}")
    if close:
        parts.append("Z")
    return " ".join(parts)


def geom_coords(geom) -> list[tuple[float, float]]:
    return [(pt["lon"], pt["lat"]) for pt in geom or [] if "lon" in pt and "lat" in pt]


def stitch(ways: list[list[tuple[float, float]]]) -> list[list[tuple[float, float]]]:
    unused = [list(w) for w in ways if len(w) >= 2]
    rings: list[list[tuple[float, float]]] = []
    while unused:
        ring = unused.pop()
        changed = True
        guard = 0
        while changed and guard < 4000:
            changed = False
            guard += 1
            for i, way in enumerate(unused):
                if ring[-1] == way[0]:
                    ring.extend(way[1:])
                elif ring[-1] == way[-1]:
                    ring.extend(reversed(way[:-1]))
                elif ring[0] == way[-1]:
                    ring = way[:-1] + ring
                elif ring[0] == way[0]:
                    ring = list(reversed(way[1:])) + ring
                else:
                    continue
                unused.pop(i)
                changed = True
                break
        if len(ring) >= 4:
            if ring[0] != ring[-1]:
                ring.append(ring[0])
            rings.append(ring)
    return rings


def shoelace(points: list[tuple[float, float]]) -> float:
    if len(points) < 4:
        return 0.0
    area = 0.0
    for i in range(len(points) - 1):
        x1, y1 = points[i]
        x2, y2 = points[i + 1]
        area += x1 * y2 - x2 * y1
    return abs(area) / 2.0


def project_line(coords, proj: Projector, epsilon: float) -> list[tuple[float, float]]:
    pts = [proj.xy(lon, lat) for lon, lat in coords]
    # drop consecutive duplicates
    cleaned = [pts[0]] if pts else []
    for p in pts[1:]:
        if abs(p[0] - cleaned[-1][0]) > 0.05 or abs(p[1] - cleaned[-1][1]) > 0.05:
            cleaned.append(p)
    return simplify(cleaned, epsilon)


def relation_outers(rel: dict) -> list[list[tuple[float, float]]]:
    ways = []
    for member in rel.get("members") or []:
        if member.get("type") != "way":
            continue
        role = member.get("role") or "outer"
        if role not in ("outer", ""):
            continue
        coords = geom_coords(member.get("geometry"))
        if len(coords) >= 2:
            ways.append(coords)
    return stitch(ways)


def relation_inners(rel: dict) -> list[list[tuple[float, float]]]:
    ways = []
    for member in rel.get("members") or []:
        if member.get("type") != "way" or member.get("role") != "inner":
            continue
        coords = geom_coords(member.get("geometry"))
        if len(coords) >= 2:
            ways.append(coords)
    return stitch(ways)


def highway_rank(tags: dict) -> str | None:
    kind = tags.get("highway", "")
    if kind.endswith("_link"):
        return None
    if kind in ("motorway", "trunk"):
        return "motorway"
    if kind == "primary":
        return "primary"
    if kind == "secondary":
        return "secondary"
    return None


def water_keep(tags: dict, area: float) -> bool:
    name = (tags.get("name") or "").lower()
    if any(token in name for token in ("lake", "river", "lagoon", "reservoir", "bay")):
        return area >= 40 or "lake" in name or "river" in name
    return area >= 180


def park_keep(area: float) -> bool:
    return area >= 220


def collect_city(osm: dict, proj: Projector, meta: dict) -> dict:
    layers = {
        "park": [],
        "water": [],
        "river": [],
        "street": [],
        "secondary": [],
        "primary": [],
        "motorway": [],
        "boundary": [],
        "labels": [],
    }
    geo_features = []

    def add_line(layer, coords, tags, epsilon, geo_kind):
        pts = project_line(coords, proj, epsilon)
        if len(pts) < 2:
            return
        length = sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(pts, pts[1:]))
        if length < 12:
            return
        layers[layer].append(pts)
        geo_features.append(
            {
                "type": "Feature",
                "properties": {"kind": geo_kind, "name": tags.get("name"), "ref": tags.get("ref")},
                "geometry": {"type": "LineString", "coordinates": [[lon, lat] for lon, lat in coords[:: max(1, len(coords) // 80)]]},
            }
        )

    def add_poly(layer, rings, tags, epsilon, min_area, geo_kind):
        projected = []
        for ring in rings:
            pts = project_line(ring, proj, epsilon)
            if len(pts) >= 4:
                if pts[0] != pts[-1]:
                    pts.append(pts[0])
                projected.append(pts)
        if not projected:
            return
        area = shoelace(projected[0])
        if area < min_area:
            return
        layers[layer].append(projected)
        geo_features.append(
            {
                "type": "Feature",
                "properties": {"kind": geo_kind, "name": tags.get("name")},
                "geometry": {
                    "type": "Polygon",
                    "coordinates": [[[lon, lat] for lon, lat in rings[0][:: max(1, len(rings[0]) // 60)]]],
                },
            }
        )
        return area

    for el in osm.get("elements") or []:
        tags = el.get("tags") or {}
        if el.get("type") == "way":
            coords = geom_coords(el.get("geometry"))
            if len(coords) < 2:
                continue
            if "highway" in tags:
                rank = highway_rank(tags)
                if rank is None:
                    continue
                eps = {"motorway": 1.6, "primary": 2.0, "secondary": 2.6}[rank]
                add_line(rank, coords, tags, eps, rank)
            elif tags.get("waterway") in ("river", "canal"):
                add_line("river", coords, tags, 0.8, "river")
            elif tags.get("natural") == "water" and coords[0] == coords[-1]:
                add_poly("water", [coords], tags, 0.9, 40, "water")
            elif tags.get("leisure") == "park" and coords[0] == coords[-1]:
                add_poly("park", [coords], tags, 1.4, 220, "park")
        elif el.get("type") == "relation":
            if tags.get("natural") == "water":
                outers = relation_outers(el)
                if outers:
                    add_poly("water", outers, tags, 0.8, 40, "water")
            elif tags.get("leisure") == "park":
                outers = relation_outers(el)
                if outers:
                    add_poly("park", outers, tags, 1.4, 220, "park")
            elif tags.get("boundary") == "administrative" and tags.get("admin_level") in ("6", "8"):
                name = tags.get("name") or ""
                if meta["places"] and not any(place.lower() in name.lower() or name.lower() in place.lower() for place in meta["places"]):
                    # keep nearby city bounds only
                    if name not in meta["places"]:
                        continue
                outers = relation_outers(el)
                if outers:
                    add_poly("boundary", outers, tags, 1.2, 80, "boundary")

    # labels: city name, then one river or lake and one highway
    layers["labels"].append({"text": meta["title"], "kind": "city", "x": 28, "y": 36})
    used = {meta["title"].lower()}
    water_targets = [token.lower() for token in meta["rivers"]]
    best_water = None
    for el in osm.get("elements") or []:
        tags = el.get("tags") or {}
        if tags.get("natural") != "water" and tags.get("waterway") not in ("river", "canal"):
            continue
        name = tags.get("name") or ""
        if not name:
            continue
        if not any(name.lower() == token or name.lower().startswith(token) for token in water_targets):
            continue
        coords = geom_coords(el.get("geometry")) if el.get("type") == "way" else []
        if el.get("type") == "relation":
            rings = relation_outers(el)
            coords = rings[0] if rings else []
        if len(coords) < 2:
            continue
        mid = coords[len(coords) // 2]
        x, y = proj.xy(mid[0], mid[1])
        if not (40 < x < proj.width - 80 and 48 < y < proj.height - 40):
            continue
        score = len(coords)
        if best_water is None or score > best_water[0]:
            best_water = (score, name, x, y)
    if best_water:
        layers["labels"].append({"text": best_water[1], "kind": "water", "x": best_water[2], "y": best_water[3]})
        used.add(best_water[1].lower())

    for el in osm.get("elements") or []:
        tags = el.get("tags") or {}
        if tags.get("highway") not in ("motorway", "trunk"):
            continue
        ref = (tags.get("ref") or "").split(";")[0].strip()
        if not ref:
            continue
        label = ref.replace("I ", "I-")
        if label.lower() in used:
            continue
        if not any(token.lower() in ref.lower() or token.lower() in label.lower() for token in meta["roads"]):
            continue
        coords = geom_coords(el.get("geometry"))
        if len(coords) < 4:
            continue
        mid = coords[len(coords) // 2]
        x, y = proj.xy(mid[0], mid[1])
        if 48 < x < proj.width - 70 and 56 < y < proj.height - 36:
            layers["labels"].append({"text": label, "kind": "road", "x": x, "y": y})
            used.add(label.lower())
            break

    return {"layers": layers, "features": geo_features}


def svg_city(layers: dict, width: int, height: int) -> str:
    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" fill="none">',
        "<!-- Real geography from OpenStreetMap, simplified. © OpenStreetMap contributors. -->",
        f'<rect width="{width}" height="{height}" fill="#070814"/>',
        '<g class="parks" fill="#1cff9a" fill-opacity="0.10" stroke="#1cff9a" stroke-opacity="0.18" stroke-width="0.6">',
    ]
    for rings in layers["park"]:
        d = " ".join(path_d(ring, True) for ring in rings)
        parts.append(f'<path d="{d}"/>')
    parts.append("</g>")
    parts.append('<g class="water" fill="#3de7ff" fill-opacity="0.20" stroke="#3de7ff" stroke-opacity="0.85" stroke-width="1.3">')
    for rings in layers["water"]:
        d = " ".join(path_d(ring, True) for ring in rings)
        parts.append(f'<path d="{d}"/>')
    parts.append("</g>")
    parts.append('<g class="rivers" fill="none" stroke="#3de7ff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.95">')
    for line in layers["river"]:
        parts.append(f'<path d="{path_d(line)}"/>')
    parts.append("</g>")
    parts.append('<g class="secondary" fill="none" stroke="#c5d2e6" stroke-width="0.8" stroke-linecap="round" stroke-opacity="0.42">')
    for line in layers["secondary"]:
        parts.append(f'<path d="{path_d(line)}"/>')
    parts.append("</g>")
    parts.append('<g class="primary" fill="none" stroke="#e8eef8" stroke-width="1.25" stroke-linecap="round" stroke-opacity="0.62">')
    for line in layers["primary"]:
        parts.append(f'<path d="{path_d(line)}"/>')
    parts.append("</g>")
    parts.append('<g class="motorway-glow" fill="none" stroke="#ff3dbe" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.22">')
    for line in layers["motorway"]:
        parts.append(f'<path d="{path_d(line)}"/>')
    parts.append("</g>")
    parts.append('<g class="motorway" fill="none" stroke="#ff7ad4" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.92">')
    for line in layers["motorway"]:
        parts.append(f'<path d="{path_d(line)}"/>')
    parts.append("</g>")
    parts.append('<g class="bounds" fill="none" stroke="#ff3dbe" stroke-width="1.1" stroke-opacity="0.38">')
    for rings in layers["boundary"]:
        d = " ".join(path_d(ring, True) for ring in rings)
        parts.append(f'<path d="{d}"/>')
    parts.append("</g>")
    parts.append('<g class="labels" font-family="ui-sans-serif, system-ui, sans-serif">')
    for lab in layers["labels"]:
        if lab["kind"] == "city":
            parts.append(
                f'<text x="{lab["x"]:.1f}" y="{lab["y"]:.1f}" fill="#e8eef8" fill-opacity="0.72" font-size="18" letter-spacing="1.4">{escape(lab["text"])}</text>'
            )
        elif lab["kind"] == "water":
            parts.append(
                f'<text x="{lab["x"]:.1f}" y="{lab["y"]:.1f}" fill="#3de7ff" fill-opacity="0.70" font-size="11">{escape(lab["text"])}</text>'
            )
        else:
            parts.append(
                f'<text x="{lab["x"]:.1f}" y="{lab["y"]:.1f}" fill="#ffd0ef" fill-opacity="0.70" font-size="10">{escape(lab["text"])}</text>'
            )
    parts.append("</g></svg>")
    return "\n".join(parts)


def escape(text: str) -> str:
    return (
        text.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def load_geojson(path: Path) -> dict:
    return json.loads(path.read_text())


def iter_coords(geom):
    gtype = geom.get("type")
    coords = geom.get("coordinates")
    if gtype == "LineString":
        yield coords
    elif gtype == "MultiLineString":
        yield from coords
    elif gtype == "Polygon":
        yield from coords
    elif gtype == "MultiPolygon":
        for poly in coords:
            yield from poly


def in_bbox_point(lon, lat, bbox) -> bool:
    s, w, n, e = bbox
    return w <= lon <= e and s <= lat <= n


def geom_hits_bbox(geom, bbox) -> bool:
    for line in iter_coords(geom):
        for pt in line:
            if in_bbox_point(pt[0], pt[1], bbox):
                return True
    return False


def clip_line(coords, bbox):
    s, w, n, e = bbox
    kept = []
    current = []
    for lon, lat in coords:
        if w - 0.4 <= lon <= e + 0.4 and s - 0.4 <= lat <= n + 0.4:
            current.append((lon, lat))
        elif current:
            kept.append(current)
            current = []
    if current:
        kept.append(current)
    return [line for line in kept if len(line) >= 2]


def build_midwest() -> None:
    states = load_geojson(NE_DIR / "ne_50m_admin_1_states_provinces.geojson")
    lakes = load_geojson(NE_DIR / "ne_10m_lakes.geojson")
    rivers = load_geojson(NE_DIR / "ne_10m_rivers_lake_centerlines.geojson")
    roads = load_geojson(NE_DIR / "ne_10m_roads.geojson")
    width, height = 1000, 1000
    proj = Projector(MIDWEST_BBOX, width, height, pad=24)
    layers = {"state": [], "lake": [], "river": [], "road": [], "labels": []}
    features = []

    for feat in states["features"]:
        props = feat.get("properties") or {}
        name = props.get("name") or props.get("name_en") or ""
        admin = props.get("admin") or props.get("adm0_a3") or ""
        if admin not in ("United States of America", "USA", "US") and props.get("iso_a2") not in ("US", "USA"):
            # Natural Earth uses admin = United States of America
            if "United States" not in str(admin) and props.get("adm0_a3") != "USA":
                continue
        if name not in MIDWEST_STATES:
            continue
        geom = feat["geometry"]
        polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
        for poly in polys:
            rings = []
            for ring in poly:
                pts = project_line([(p[0], p[1]) for p in ring], proj, 0.8)
                if len(pts) >= 4:
                    rings.append(pts)
            if rings:
                layers["state"].append(rings)
        features.append({"type": "Feature", "properties": {"kind": "state", "name": name}, "geometry": geom})

    for feat in lakes["features"]:
        geom = feat["geometry"]
        if not geom_hits_bbox(geom, MIDWEST_BBOX):
            continue
        polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
        for poly in polys:
            rings = []
            for ring in poly:
                pts = project_line([(p[0], p[1]) for p in ring], proj, 0.7)
                if len(pts) >= 4:
                    rings.append(pts)
            if rings and shoelace(rings[0]) > 30:
                layers["lake"].append(rings)

    river_names = {"Mississippi", "Missouri", "Ohio", "Illinois", "Wisconsin", "Rock", "Des Moines", "Minnesota", "Wabash"}
    for feat in rivers["features"]:
        props = feat.get("properties") or {}
        name = props.get("name") or props.get("name_en") or ""
        geom = feat["geometry"]
        if not geom_hits_bbox(geom, MIDWEST_BBOX):
            continue
        keep = any(token.lower() in name.lower() for token in river_names) or (props.get("scalerank") or 99) <= 6
        if not keep:
            continue
        lines = geom["coordinates"] if geom["type"] == "MultiLineString" else [geom["coordinates"]]
        for line in lines:
            for clipped in clip_line([(p[0], p[1]) for p in line], MIDWEST_BBOX):
                pts = project_line(clipped, proj, 0.8)
                if len(pts) >= 2:
                    layers["river"].append(pts)

    for feat in roads["features"]:
        props = feat.get("properties") or {}
        kind = str(props.get("type") or props.get("level") or "")
        rank = props.get("scalerank")
        # keep major roads
        if rank is not None and rank > 5 and "Interstate" not in str(props.get("name") or "") and "Highway" not in kind:
            if props.get("expressway") not in (1, "1", True) and "Major Highway" not in kind:
                continue
        geom = feat["geometry"]
        if not geom or not geom_hits_bbox(geom, MIDWEST_BBOX):
            continue
        lines = geom["coordinates"] if geom["type"] == "MultiLineString" else [geom["coordinates"]]
        for line in lines:
            for clipped in clip_line([(p[0], p[1]) for p in line], MIDWEST_BBOX):
                pts = project_line(clipped, proj, 1.0)
                if len(pts) >= 2:
                    layers["road"].append(pts)

    layers["labels"].append({"text": "Midwest", "kind": "city", "x": 28, "y": 36})
    for name, lat, lon, dx, dy in CITY_POINTS:
        x, y = proj.xy(lon, lat)
        layers["labels"].append({"text": name, "kind": "place", "x": x, "y": y, "dx": dx, "dy": dy})

    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" fill="none">',
        "<!-- Midwest regional map from Natural Earth. Public domain. -->",
        f'<rect width="{width}" height="{height}" fill="#070814"/>',
        '<g class="lakes" fill="#3de7ff" fill-opacity="0.18" stroke="#3de7ff" stroke-opacity="0.8" stroke-width="1.1">',
    ]
    for rings in layers["lake"]:
        parts.append(f'<path d="{" ".join(path_d(r, True) for r in rings)}"/>')
    parts.append("</g>")
    parts.append('<g class="states" fill="#122038" fill-opacity="0.35" stroke="#ff3dbe" stroke-opacity="0.45" stroke-width="1.2">')
    for rings in layers["state"]:
        parts.append(f'<path d="{" ".join(path_d(r, True) for r in rings)}"/>')
    parts.append("</g>")
    parts.append('<g class="roads" fill="none" stroke="#ff7ad4" stroke-width="1.15" stroke-opacity="0.55" stroke-linecap="round">')
    for line in layers["road"]:
        parts.append(f'<path d="{path_d(line)}"/>')
    parts.append("</g>")
    parts.append('<g class="rivers" fill="none" stroke="#3de7ff" stroke-width="1.8" stroke-opacity="0.9" stroke-linecap="round">')
    for line in layers["river"]:
        parts.append(f'<path d="{path_d(line)}"/>')
    parts.append("</g>")
    parts.append('<g class="labels" font-family="ui-sans-serif, system-ui, sans-serif">')
    for lab in layers["labels"]:
        if lab["kind"] == "city":
            parts.append(
                f'<text x="{lab["x"]:.1f}" y="{lab["y"]:.1f}" fill="#e8eef8" fill-opacity="0.75" font-size="20" letter-spacing="1.6">{escape(lab["text"])}</text>'
            )
        else:
            parts.append(f'<circle cx="{lab["x"]:.1f}" cy="{lab["y"]:.1f}" r="3.2" fill="#3de7ff" fill-opacity="0.9"/>')
            parts.append(
                f'<text x="{lab["x"] + lab.get("dx", 7):.1f}" y="{lab["y"] + lab.get("dy", 4):.1f}" fill="#e8eef8" fill-opacity="0.78" font-size="12">{escape(lab["text"])}</text>'
            )
    parts.append("</g></svg>")
    OUT_SVG.mkdir(parents=True, exist_ok=True)
    (OUT_SVG / "web-archive.svg").write_text("\n".join(parts))
    print("wrote web-archive", (OUT_SVG / "web-archive.svg").stat().st_size)


def ensure_ne() -> None:
    NE_DIR.mkdir(parents=True, exist_ok=True)
    files = {
        "ne_50m_admin_1_states_provinces.geojson": "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_1_states_provinces.geojson",
        "ne_10m_lakes.geojson": "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_lakes.geojson",
        "ne_10m_rivers_lake_centerlines.geojson": "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_rivers_lake_centerlines.geojson",
        "ne_10m_roads.geojson": "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_roads.geojson",
    }
    for name, url in files.items():
        dest = NE_DIR / name
        if dest.exists() and dest.stat().st_size > 1000:
            continue
        print("download", name)
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=180) as res:
            dest.write_bytes(res.read())


def main() -> None:
    CACHE.mkdir(parents=True, exist_ok=True)
    OUT_SVG.mkdir(parents=True, exist_ok=True)
    ensure_ne()
    width = height = 1000
    for city_id, meta in CITIES.items():
        print("city", city_id)
        osm = overpass(city_query(meta["bbox"]), CACHE / f"{city_id}.json")
        print("  elements", len(osm.get("elements") or []))
        proj = Projector(meta["bbox"], width, height)
        built = collect_city(osm, proj, meta)
        svg = svg_city(built["layers"], width, height)
        (OUT_SVG / f"{city_id}.svg").write_text(svg)
        counts = {k: len(v) for k, v in built["layers"].items()}
        print("  layers", counts, "svg", (OUT_SVG / f"{city_id}.svg").stat().st_size)
        time.sleep(2)
    build_midwest()


if __name__ == "__main__":
    main()
