#!/usr/bin/env python3
"""
Processes real Copernicus GLO-30 (30m) DEM and OpenStreetMap data for Hemu Village
(禾木村, Burqin County, Altay, Xinjiang) into a compact stylized-diorama JSON dataset
at src/data/hemu_geo.json.

Sources:
  - Elevation: Copernicus DEM GLO-30 (ESA / Sinergise, 30m)
  - River, roads, bridges, viewpoints, building footprints: © OpenStreetMap contributors (ODbL)
Note: Output is a schematic geographic model ("示意图，非标准地图") for 3D cultural-tourism display.
"""
import json
import math
import os
import xml.etree.ElementTree as ET
import numpy as np
import tifffile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, "scripts", "geo_cache")
DEM_PATH = os.path.join(CACHE, "copernicus_n48_e087_30m.tif")
OSM_PATH = os.path.join(CACHE, "hemu_osm.xml")
OUT_PATH = os.path.join(ROOT, "src", "data", "hemu_geo.json")

# Center chosen to frame Hemu Bridge, Hemu River (NE->SW), Old Village core (SE), and Haden Viewpoint (NW ridge)
C_LAT = 48.5722
C_LON = 87.4288
M_PER_LAT = 111195.0
M_PER_LON = 111195.0 * math.cos(math.radians(C_LAT))

METERS_PER_UNIT = 10.0  # 1 scene unit = 10 real meters
DISC_RADIUS = 76.0      # 760m real radius (~1.52 km real circular slice of Hemu Valley)
GRID_SIZE = 65          # 65x65 DEM samples over [-80, +80] (~25m spacing)
GRID_HALF = 80.0
BASE_ELEV_M = 1086.5    # Real elevation at Hemu Bridge (m ASL)
VERT_SCALE = 0.145      # Scene units per real meter (+100m Haden ridge -> +14.5 units)


def to_scene(lat: float, lon: float):
    x = (lon - C_LON) * M_PER_LON / METERS_PER_UNIT
    z = -(lat - C_LAT) * M_PER_LAT / METERS_PER_UNIT  # +X = East, -Z = North, +Z = South
    return x, z


def to_latlon(x: float, z: float):
    lon = C_LON + (x * METERS_PER_UNIT) / M_PER_LON
    lat = C_LAT - (z * METERS_PER_UNIT) / M_PER_LAT
    return lat, lon


def clip_polyline_to_radius(pts, radius):
    """Clip a polyline cleanly to points inside `radius`, inserting boundary intersections."""
    if len(pts) < 2:
        return []
    segments = []
    cur = []

    def inside(p):
        return p[0] * p[0] + p[1] * p[1] <= radius * radius

    def intersect(p0, p1):
        dx, dz = p1[0] - p0[0], p1[1] - p0[1]
        a = dx * dx + dz * dz
        if a < 1e-9:
            return []
        b = 2 * (p0[0] * dx + p0[1] * dz)
        c = p0[0] * p0[0] + p0[1] * p0[1] - radius * radius
        disc = b * b - 4 * a * c
        if disc < 0:
            return []
        sq = math.sqrt(disc)
        ts = [t for t in ((-b - sq) / (2 * a), (-b + sq) / (2 * a)) if 0.0 <= t <= 1.0]
        ts.sort()
        return [(p0[0] + t * dx, p0[1] + t * dz) for t in ts]

    for i in range(len(pts) - 1):
        p0, p1 = pts[i], pts[i + 1]
        in0, in1 = inside(p0), inside(p1)
        if in0 and in1:
            if not cur:
                cur.append(p0)
            cur.append(p1)
        elif in0 and not in1:
            if not cur:
                cur.append(p0)
            hits = intersect(p0, p1)
            if hits:
                cur.append(hits[0])
            if len(cur) >= 2:
                segments.append(cur)
            cur = []
        elif not in0 and in1:
            hits = intersect(p0, p1)
            if hits:
                cur = [hits[-1], p1]
            else:
                cur = [p1]
        else:
            hits = intersect(p0, p1)
            if len(hits) == 2:
                segments.append([hits[0], hits[1]])
    if len(cur) >= 2:
        segments.append(cur)
    return segments


def resample_polyline(pts, step=2.8):
    if len(pts) < 2:
        return pts
    out = [pts[0]]
    for i in range(1, len(pts)):
        x0, z0 = out[-1]
        x1, z1 = pts[i]
        d = math.hypot(x1 - x0, z1 - z0)
        if d >= step or i == len(pts) - 1:
            if d > step * 1.8:
                n = int(math.ceil(d / step))
                for k in range(1, n + 1):
                    t = k / n
                    out.append((x0 + (x1 - x0) * t, z0 + (z1 - z0) * t))
            else:
                out.append((x1, z1))
    return out


def round_pts(pts):
    return [[round(p[0], 2), round(p[1], 2)] for p in pts]


def main():
    with tifffile.TiffFile(DEM_PATH) as tif:
        page = tif.pages[0]
        arr = page.asarray().astype(np.float64)
        scale = page.tags[33550].value
        tie = page.tags[33922].value
        lon0 = tie[3] - tie[0] * scale[0]
        lat0 = tie[4] + tie[1] * scale[1]
        dx_deg, dy_deg = scale[0], scale[1]

    def sample_dem_m(lat, lon):
        col = (lon - lon0) / dx_deg
        row = (lat0 - lat) / dy_deg
        r0 = max(0, min(arr.shape[0] - 2, int(row)))
        c0 = max(0, min(arr.shape[1] - 2, int(col)))
        dr = max(0.0, min(1.0, row - r0))
        dc = max(0.0, min(1.0, col - c0))
        return float(
            arr[r0, c0] * (1 - dr) * (1 - dc)
            + arr[r0, c0 + 1] * (1 - dr) * dc
            + arr[r0 + 1, c0] * dr * (1 - dc)
            + arr[r0 + 1, c0 + 1] * dr * dc
        )

    raw_grid = np.zeros((GRID_SIZE, GRID_SIZE), dtype=np.float64)
    for iz in range(GRID_SIZE):
        z = -GRID_HALF + (2 * GRID_HALF) * iz / (GRID_SIZE - 1)
        for ix in range(GRID_SIZE):
            x = -GRID_HALF + (2 * GRID_HALF) * ix / (GRID_SIZE - 1)
            lat, lon = to_latlon(x, z)
            raw_grid[iz, ix] = sample_dem_m(lat, lon)

    # Gentle 3x3 Gaussian-like smoothing (1 pass) to remove 30m stair-stepping while keeping real ridge relief
    sm = raw_grid.copy()
    for iz in range(1, GRID_SIZE - 1):
        for ix in range(1, GRID_SIZE - 1):
            sm[iz, ix] = (
                4 * raw_grid[iz, ix]
                + 2 * (raw_grid[iz - 1, ix] + raw_grid[iz + 1, ix] + raw_grid[iz, ix - 1] + raw_grid[iz, ix + 1])
                + (raw_grid[iz - 1, ix - 1] + raw_grid[iz - 1, ix + 1] + raw_grid[iz + 1, ix - 1] + raw_grid[iz + 1, ix + 1])
            ) / 16.0

    rel_y = (sm - BASE_ELEV_M) * VERT_SCALE
    flat_heights = [round(float(v), 2) for v in rel_y.flatten()]

    root = ET.parse(OSM_PATH).getroot()
    nodes = {n.attrib["id"]: (float(n.attrib["lat"]), float(n.attrib["lon"])) for n in root.findall("node")}

    river_main = []
    river_branch = []
    roads_main = []
    roads_boardwalk = []
    roads_trail = []
    bridge_main = None
    bridge_foot = None
    osm_buildings = []

    for w in root.findall("way"):
        wid = w.attrib["id"]
        tags = {t.attrib["k"]: t.attrib["v"] for t in w.findall("tag")}
        nds = [nodes[nd.attrib["ref"]] for nd in w.findall("nd") if nd.attrib["ref"] in nodes]
        if len(nds) < 2:
            continue
        pts = [to_scene(la, lo) for la, lo in nds]

        if tags.get("waterway") == "river":
            clipped = clip_polyline_to_radius(pts, DISC_RADIUS - 0.5)
            for seg in clipped:
                rs = round_pts(resample_polyline(seg, 3.0))
                if wid == "30622831":
                    river_main.extend(rs)
                elif wid == "652734016":
                    river_branch.extend(rs)

        elif tags.get("bridge") == "yes":
            if wid == "80111959":
                p0, p1 = pts[0], pts[-1]
                bridge_main = {
                    "name": tags.get("name", "禾木桥"),
                    "osmId": wid,
                    "start": [round(p0[0], 2), round(p0[1], 2)],
                    "end": [round(p1[0], 2), round(p1[1], 2)],
                    "center": [round((p0[0] + p1[0]) * 0.5, 2), round((p0[1] + p1[1]) * 0.5, 2)],
                    "angle": round(math.atan2(p1[1] - p0[1], p1[0] - p0[0]), 4),
                    "length": round(math.hypot(p1[0] - p0[0], p1[1] - p0[1]), 2),
                }
            elif wid == "1467196277":
                p0, p1 = pts[0], pts[-1]
                bridge_foot = {
                    "name": "禾木河人行桥",
                    "osmId": wid,
                    "start": [round(p0[0], 2), round(p0[1], 2)],
                    "end": [round(p1[0], 2), round(p1[1], 2)],
                    "center": [round((p0[0] + p1[0]) * 0.5, 2), round((p0[1] + p1[1]) * 0.5, 2)],
                    "angle": round(math.atan2(p1[1] - p0[1], p1[0] - p0[0]), 4),
                    "length": round(math.hypot(p1[0] - p0[0], p1[1] - p0[1]), 2),
                }

        elif "highway" in tags:
            hw = tags["highway"]
            clipped = clip_polyline_to_radius(pts, DISC_RADIUS - 2.2)
            for seg in clipped:
                rs = round_pts(resample_polyline(seg, 3.2))
                if len(rs) < 2:
                    continue
                if wid in ("1467196280", "1467196275", "1467196278"):
                    roads_boardwalk.append({"osmId": wid, "name": tags.get("name", "沿河木栈道"), "pts": rs})
                elif hw in ("unclassified", "tertiary", "secondary", "residential"):
                    roads_main.append({"osmId": wid, "name": tags.get("name", ""), "hw": hw, "pts": rs})
                elif hw in ("footway", "path"):
                    roads_trail.append({"osmId": wid, "name": tags.get("name", ""), "pts": rs})

        elif "building" in tags and len(pts) >= 4:
            poly = pts[:-1] if pts[0] == pts[-1] else pts
            cx = sum(p[0] for p in poly) / len(poly)
            cz = sum(p[1] for p in poly) / len(poly)
            if math.hypot(cx, cz) > DISC_RADIUS - 6.0:
                continue
            best_len = 0.0
            best_ang = 0.0
            for i in range(len(poly)):
                p0 = poly[i]
                p1 = poly[(i + 1) % len(poly)]
                l = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
                if l > best_len:
                    best_len = l
                    best_ang = math.atan2(p1[1] - p0[1], p1[0] - p0[0])
            ca, sa = math.cos(-best_ang), math.sin(-best_ang)
            us, vs = [], []
            for p in poly:
                dxp, dzp = p[0] - cx, p[1] - cz
                us.append(dxp * ca - dzp * sa)
                vs.append(dxp * sa + dzp * ca)
            w_m = (max(us) - min(us)) * METERS_PER_UNIT
            d_m = (max(vs) - min(vs)) * METERS_PER_UNIT
            area_m2 = w_m * d_m
            if area_m2 < 12.0 or area_m2 > 2200.0:
                continue
            osm_buildings.append({
                "osmId": wid,
                "x": round(cx, 2),
                "z": round(cz, 2),
                "rotY": round(-best_ang, 3),
                "wM": round(w_m, 1),
                "dM": round(d_m, 1),
                "area": round(area_m2, 0),
                "tag": tags.get("building", "yes"),
                "name": tags.get("name", ""),
            })

    def lm(name, lat, lon, note=""):
        x, z = to_scene(lat, lon)
        elev = sample_dem_m(lat, lon)
        return {
            "name": name,
            "x": round(x, 2),
            "z": round(z, 2),
            "elevM": round(elev, 1),
            "note": note,
        }

    landmarks = {
        "hemuBridge": lm("禾木桥", 48.57061, 87.42733, "OSM way/80111959"),
        "horseTicket": lm("马队售票处", 48.57095, 87.42652, "OSM node"),
        "oldVillage": lm("禾木老村核心", 48.56921, 87.43037, "OSM place=village"),
        "hadenViewpoint": lm("哈登观景台（禾木村观景点）", 48.57648, 87.42650, "OSM tourism=viewpoint"),
        "bridgeToilets": lm("桥头公共卫生间", 48.56989, 87.42863, "OSM amenity=toilets"),
        "bridgeRestaurant": lm("桥头图瓦餐馆", 48.56998, 87.42742, "OSM amenity=restaurant"),
        "hejianBieyuan": lm("禾间别院民宿区", 48.56842, 87.43695, "OSM tourism=guest_house"),
        "youyifengRoad": lm("友谊峰路老村主街", 48.57046, 87.43553, "OSM way/80111943"),
    }

    osm_buildings.sort(key=lambda b: -b["area"])
    context_buildings = []
    for b in osm_buildings:
        if all(math.hypot(b["x"] - c["x"], b["z"] - c["z"]) >= 4.2 for c in context_buildings):
            context_buildings.append(b)
        if len(context_buildings) >= 85:
            break

    out = {
        "meta": {
            "name": "禾木村真实地理切块（示意图，非标准地图）",
            "centerLat": C_LAT,
            "centerLon": C_LON,
            "metersPerUnit": METERS_PER_UNIT,
            "discRadius": DISC_RADIUS,
            "baseElevM": BASE_ELEV_M,
            "vertScale": VERT_SCALE,
            "minElevM": round(float(sm.min()), 1),
            "maxElevM": round(float(sm.max()), 1),
            "attribution": "高程：Copernicus DEM GLO-30 (30m) · 河道/路网/建筑参考：© OpenStreetMap contributors",
            "disclaimer": "示意图，非标准地图；地形、河道与道路走向依据公开地理数据生成，建筑体量按可漫游尺度适度放大示意。",
        },
        "dem": {
            "size": GRID_SIZE,
            "halfExtent": GRID_HALF,
            "heights": flat_heights,
        },
        "river": {
            "main": river_main,
            "branch": river_branch,
        },
        "bridge": {
            "main": bridge_main,
            "foot": bridge_foot,
        },
        "roads": {
            "main": roads_main,
            "boardwalk": roads_boardwalk,
            "trail": roads_trail,
        },
        "landmarks": landmarks,
        "contextBuildings": context_buildings,
    }

    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))

    print(f"Wrote {OUT_PATH}: {os.path.getsize(OUT_PATH)} bytes")
    print(f"DEM range: {out['meta']['minElevM']}m .. {out['meta']['maxElevM']}m (scene y: {min(flat_heights)} .. {max(flat_heights)})")
    print(f"River main pts: {len(river_main)}, branch pts: {len(river_branch)}")
    print(f"Roads: main={len(roads_main)}, boardwalk={len(roads_boardwalk)}, trail={len(roads_trail)}")
    print(f"OSM buildings total inside R=70: {len(osm_buildings)} -> selected context: {len(context_buildings)}")
    print("Main bridge:", bridge_main)
    print("Foot bridge:", bridge_foot)
    print("Landmarks:")
    for k, v in landmarks.items():
        print(f"  {k}: ({v['x']}, {v['z']}) elev={v['elevM']}m")


if __name__ == "__main__":
    main()
