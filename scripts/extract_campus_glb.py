#!/usr/bin/env python3
"""
Extract, clean, normalize, wall/roof-split, and heightmap-sample 团结路校区.glb
into a compact quantized binary dataset for Three.js + standalone HTML bundling.
"""
import base64
import json
import math
import os
import struct

GLB_PATH = "/tmp/tuanjielu_campus.glb"
OUT_TS = "/home/antigravity/cxin7370-ui/hemucun-project/src/data/campus_mesh_data.ts"
OUT_META = "/home/antigravity/cxin7370-ui/hemucun-project/src/data/campus_extract_report.json"

def quat_to_mat4(q):
    x, y, z, w = q
    return [
        [1 - 2*(y*y + z*z), 2*(x*y - z*w),     2*(x*z + y*w),     0.0],
        [2*(x*y + z*w),     1 - 2*(x*x + z*z), 2*(y*z - x*w),     0.0],
        [2*(x*z - y*w),     2*(y*z + x*w),     1 - 2*(x*x + y*y), 0.0],
        [0.0,               0.0,               0.0,               1.0],
    ]

def mat_mul(A, B):
    return [[sum(A[i][k] * B[k][j] for k in range(4)) for j in range(4)] for i in range(4)]

def node_local_mat(n):
    if "matrix" in n:
        m = n["matrix"]
        return [[m[c*4 + r] for c in range(4)] for r in range(4)]
    t = n.get("translation", [0.0, 0.0, 0.0])
    r = n.get("rotation", [0.0, 0.0, 0.0, 1.0])
    s = n.get("scale", [1.0, 1.0, 1.0])
    R = quat_to_mat4(r)
    return [
        [R[i][j] * s[j] if j < 3 else (t[i] if i < 3 else 1.0) for j in range(4)]
        for i in range(4)
    ]

def xform(M, p):
    return (
        M[0][0]*p[0] + M[0][1]*p[1] + M[0][2]*p[2] + M[0][3],
        M[1][0]*p[0] + M[1][1]*p[1] + M[1][2]*p[2] + M[1][3],
        M[2][0]*p[0] + M[2][1]*p[1] + M[2][2]*p[2] + M[2][3],
    )

FMT = {5120: "b", 5121: "B", 5122: "h", 5123: "H", 5125: "I", 5126: "f"}
SZ  = {5120: 1,   5121: 1,   5122: 2,   5123: 2,   5125: 4,   5126: 4}
NC  = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}

def classify_node(idx, name, mat_name):
    if "leaf" in name.lower() or name.startswith("pCube664"):
        return None
    if name == "立方体":
        return "campus_slab"
    if "跑道" in mat_name or mat_name in ("01", "07 - Default"):
        return "track_red"
    if "草" in mat_name:
        return "turf_green"
    if "铺地" in mat_name:
        return "court_blue"
    if any(name.startswith(p) for p in ("Shape", "Rectangle", "Arc", "Circle", "Line", "Loft")):
        return "sport_lines"
    if name.startswith("Mesh"):
        return "goal_metal"
    if idx in (141, 142, 143):
        return "bldg_main"
    if idx in (132, 135, 136, 137):
        return "bldg_academic"
    if idx in (145, 146, 98, 99):
        return "bldg_tower"
    if idx in (102, 104, 114, 116, 120, 121, 138):
        return "bldg_rotunda"
    if idx in (100, 113, 122, 129):
        return "bldg_gallery"
    if idx in (128, 101):
        return "bldg_office"
    if idx in (167, 168, 169, 170, 171, 108, 144, 107, 94, 95, 96, 97):
        return "bldg_dorm"
    if idx in (172, 173):
        return "grandstand"
    if idx in (110, 111, 117, 118, 123, 124, 125, 126, 127):
        return "gate_arch"
    if 147 <= idx <= 166:
        return "corridor"
    if idx in (103, 106, 133, 139, 140):
        return "plaza_monument"
    if idx in (105, 134, 130, 131, 112, 115, 119):
        return "plinth_stone"
    return "plinth_stone"

ROOF_SPLIT_GROUPS = {
    "bldg_main", "bldg_academic", "bldg_tower",
    "bldg_rotunda", "bldg_gallery", "bldg_office",
    "bldg_dorm", "grandstand", "gate_arch",
}

def tri_height_at(px, pz, a, b, c):
    # Barycentric test in XZ
    v0x, v0z = c[0] - a[0], c[2] - a[2]
    v1x, v1z = b[0] - a[0], b[2] - a[2]
    v2x, v2z = px - a[0], pz - a[2]
    dot00 = v0x*v0x + v0z*v0z
    dot01 = v0x*v1x + v0z*v1z
    dot02 = v0x*v2x + v0z*v2z
    dot11 = v1x*v1x + v1z*v1z
    dot12 = v1x*v2x + v1z*v2z
    denom = dot00 * dot11 - dot01 * dot01
    if abs(denom) < 1e-9:
        return None
    inv = 1.0 / denom
    u = (dot11 * dot02 - dot01 * dot12) * inv
    v = (dot00 * dot12 - dot01 * dot02) * inv
    if u >= -1e-4 and v >= -1e-4 and (u + v) <= 1.0001:
        w = 1.0 - u - v
        return w * a[1] + v * b[1] + u * c[1]
    return None

def main():
    with open(GLB_PATH, "rb") as f:
        f.read(12)
        c0_len, _ = struct.unpack("<I4s", f.read(8))
        gltf = json.loads(f.read(c0_len).decode("utf-8"))
        c1_len, _ = struct.unpack("<I4s", f.read(8))
        bin_data = f.read(c1_len)

    nodes = gltf["nodes"]
    meshes = gltf["meshes"]
    accs = gltf["accessors"]
    bvs = gltf["bufferViews"]
    mats = gltf.get("materials", [])

    def read_acc(idx):
        acc = accs[idx]
        bv = bvs[acc["bufferView"]]
        off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
        ct = acc["componentType"]
        nc = NC[acc["type"]]
        cnt = acc["count"]
        stride = bv.get("byteStride", 0) or (nc * SZ[ct])
        fmt = "<" + FMT[ct] * nc
        return [
            struct.unpack_from(fmt, bin_data, off + i * stride)[0 if nc == 1 else slice(None)]
            for i in range(cnt)
        ]

    I4 = [[1.0 if i == j else 0.0 for j in range(4)] for i in range(4)]
    ground_bounds = None

    def find_ground(idx, pM):
        nonlocal ground_bounds
        n = nodes[idx]
        M = mat_mul(pM, node_local_mat(n))
        if n.get("name") == "立方体" and "mesh" in n:
            m = meshes[n["mesh"]]
            wmin = [1e18]*3; wmax = [-1e18]*3
            for p in m.get("primitives", []):
                for pt in read_acc(p["attributes"]["POSITION"]):
                    wp = xform(M, pt)
                    for d in range(3):
                        wmin[d] = min(wmin[d], wp[d])
                        wmax[d] = max(wmax[d], wp[d])
            ground_bounds = (wmin, wmax)
        for ch in n.get("children", []):
            find_ground(ch, M)

    for r in gltf["scenes"][gltf.get("scene", 0)].get("nodes", []):
        find_ground(r, I4)

    gmin, gmax = ground_bounds
    cx0 = (gmin[0] + gmax[0]) * 0.5
    cz0 = (gmin[2] + gmax[2]) * 0.5
    # Align lowest slab bottom (~11.78) -> y = 0.0, so lower plaza (~12.48) sits at y = 0.70,
    # sports field (~13.55) sits at y = 1.77, and upper west terrace (~13.97) sits at y = 2.19!
    # Wait: let's place lower plaza at y = 0.65 so it sits cleanly on the y=0.55 circular exhibition disc!
    y_base = gmin[1] + 0.05  # 11.83 -> bottom of slab slightly embedded in disc at y=-0.05!
    print(f"Origin: cx0={cx0:.3f}, cz0={cz0:.3f}, slabY=[{gmin[1]:.3f}, {gmax[1]:.3f}], yBase={y_base:.3f}")

    buckets = {}
    group_bboxes = {}
    slab_top_tris = []

    def add_tri(bname, a, b, c):
        buckets.setdefault(bname, []).append((a, b, c))

    def walk(idx, pM):
        n = nodes[idx]
        M = mat_mul(pM, node_local_mat(n))
        name = n.get("name", "")
        if "mesh" in n:
            m = meshes[n["mesh"]]
            for p in m.get("primitives", []):
                mname = mats[p["material"]].get("name", "") if "material" in p else ""
                grp = classify_node(idx, name, mname)
                if grp is None:
                    continue
                pi = p.get("attributes", {}).get("POSITION")
                if pi is None:
                    continue
                raw_pos = read_acc(pi)
                pos = [(wx - cx0, wy - y_base, wz - cz0) for (wx, wy, wz) in (xform(M, pt) for pt in raw_pos)]
                ii = p.get("indices")
                inds = read_acc(ii) if ii is not None else list(range(len(pos)))

                gb = group_bboxes.setdefault(grp, [[1e18]*3, [-1e18]*3])
                for px, py, pz in pos:
                    gb[0][0] = min(gb[0][0], px); gb[0][1] = min(gb[0][1], py); gb[0][2] = min(gb[0][2], pz)
                    gb[1][0] = max(gb[1][0], px); gb[1][1] = max(gb[1][1], py); gb[1][2] = max(gb[1][2], pz)

                for k in range(0, len(inds) - 2, 3):
                    a, b, c = pos[inds[k]], pos[inds[k+1]], pos[inds[k+2]]
                    ux, uy, uz = b[0]-a[0], b[1]-a[1], b[2]-a[2]
                    vx, vy, vz = c[0]-a[0], c[1]-a[1], c[2]-a[2]
                    nx, ny, nz = uy*vz - uz*vy, uz*vx - ux*vz, ux*vy - uy*vx
                    nl = math.sqrt(nx*nx + ny*ny + nz*nz)
                    if nl < 1e-8:
                        continue
                    ny_norm = ny / nl
                    avg_y = (a[1] + b[1] + c[1]) / 3.0

                    if grp == "campus_slab":
                        # Ignore underside faces (ny < -0.5)
                        if ny_norm < -0.5:
                            continue
                        if ny_norm > 0.65:
                            add_tri("campus_ground_top", a, b, c)
                            slab_top_tris.append((a, b, c))
                        else:
                            add_tri("campus_ground_wall", a, b, c)
                        continue

                    target = grp
                    if grp in ROOF_SPLIT_GROUPS and abs(ny_norm) > 0.72 and avg_y > 3.2:
                        if grp == "grandstand" and avg_y < 6.0:
                            target = "grandstand_steps"
                        else:
                            target = f"{grp}_roof"
                    add_tri(target, a, b, c)
        for ch in n.get("children", []):
            walk(ch, M)

    for r in gltf["scenes"][gltf.get("scene", 0)].get("nodes", []):
        walk(r, I4)

    # Sample a 64 x 80 height grid over campus X in [-42, 42], Z in [-55, 55]
    NX, NZ = 64, 80
    X0, X1 = -42.0, 42.0
    Z0, Z1 = -55.0, 55.0
    heights = []
    # Also include plinth_stone top tris in walkable height sampling!
    walk_tris = list(slab_top_tris)
    for grp_w in ("plinth_stone", "turf_green", "track_red", "court_blue"):
        for a, b, c in buckets.get(grp_w, []):
            ux, uy, uz = b[0]-a[0], b[1]-a[1], b[2]-a[2]
            vx, vy, vz = c[0]-a[0], c[1]-a[1], c[2]-a[2]
            ny = uz*vx - ux*vz
            nl = math.sqrt((uy*vz-uz*vy)**2 + ny**2 + (ux*vy-uy*vx)**2)
            if nl > 1e-8 and abs(ny/nl) > 0.65:
                walk_tris.append((a, b, c))

    # Precompute tri XZ bboxes for fast sampling
    tri_boxes = [
        (min(a[0],b[0],c[0]), max(a[0],b[0],c[0]), min(a[2],b[2],c[2]), max(a[2],b[2],c[2]), a, b, c)
        for (a, b, c) in walk_tris
    ]
    for iz in range(NZ):
        pz = Z0 + (iz / (NZ - 1)) * (Z1 - Z0)
        for ix in range(NX):
            px = X0 + (ix / (NX - 1)) * (X1 - X0)
            best_h = -999.0
            for xmn, xmx, zmn, zmx, a, b, c in tri_boxes:
                if px < xmn - 0.02 or px > xmx + 0.02 or pz < zmn - 0.02 or pz > zmx + 0.02:
                    continue
                h = tri_height_at(px, pz, a, b, c)
                if h is not None and h > best_h:
                    best_h = h
            heights.append(round(best_h if best_h > -100 else 0.55, 2))

    # Quantize & pack binary payload
    SCALE = 200.0
    manifest = {}
    raw_blob = bytearray()
    total_verts = 0
    total_tris = 0

    for bname, tris in sorted(buckets.items()):
        vmap = {}
        verts = []
        inds = []
        for a, b, c in tris:
            tri_i = []
            for px, py, pz in (a, b, c):
                qx = max(-32767, min(32767, int(round(px * SCALE))))
                qy = max(-32767, min(32767, int(round(py * SCALE))))
                qz = max(-32767, min(32767, int(round(pz * SCALE))))
                key = (qx, qy, qz)
                vi = vmap.get(key)
                if vi is None:
                    vi = len(verts)
                    vmap[key] = vi
                    verts.append(key)
                tri_i.append(vi)
            if tri_i[0] != tri_i[1] and tri_i[1] != tri_i[2] and tri_i[2] != tri_i[0]:
                inds.extend(tri_i)
        if not inds:
            continue
        v_off = len(raw_blob)
        for qx, qy, qz in verts:
            raw_blob.extend(struct.pack("<hhh", qx, qy, qz))
        i_off = len(raw_blob)
        use_u32 = len(verts) > 65535
        for vi in inds:
            raw_blob.extend(struct.pack("<I" if use_u32 else "<H", vi))
        manifest[bname] = {
            "vOff": v_off, "vCount": len(verts),
            "iOff": i_off, "iCount": len(inds), "u32": use_u32,
        }
        total_verts += len(verts)
        total_tris += len(inds) // 3
        print(f"  {bname:22s}: {len(verts):6d} verts, {len(inds)//3:6d} tris")

    raw_b64 = base64.b64encode(bytes(raw_blob)).decode("ascii")
    print(f"\nTotal: {total_verts:,} verts, {total_tris:,} tris | raw={len(raw_blob)/1024:.1f} KB | b64={len(raw_b64)/1024:.1f} KB")

    report = {
        "origin": {"cx0": cx0, "cz0": cz0, "yBase": y_base},
        "totalVerts": total_verts,
        "totalTris": total_tris,
        "groupBBoxes": {
            k: {"min": [round(v[0][0],2), round(v[0][1],2), round(v[0][2],2)],
                "max": [round(v[1][0],2), round(v[1][1],2), round(v[1][2],2)]}
            for k, v in sorted(group_bboxes.items())
        }
    }
    with open(OUT_META, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2, ensure_ascii=False)

    ts_code = f"""// Auto-generated by scripts/extract_campus_glb.py from 团结路校区.glb (90 MB -> {len(raw_blob)/1024:.0f} KB raw)
// Preserves exact stepped campus terrain, sports field, basketball courts & all architectural massing.

export interface MeshBucketMeta {{
  vOff: number;
  vCount: number;
  iOff: number;
  iCount: number;
  u32: boolean;
}}

export const CAMPUS_QUANT_SCALE = {SCALE};
export const CAMPUS_HEIGHT_GRID = {{
  nx: {NX},
  nz: {NZ},
  x0: {X0},
  x1: {X1},
  z0: {Z0},
  z1: {Z1},
  heights: {json.dumps(heights, separators=(",", ":"))},
}};

export const CAMPUS_MESH_MANIFEST: Record<string, MeshBucketMeta> = {json.dumps(manifest, indent=2)};

export const CAMPUS_MESH_BIN_B64 = "{raw_b64}";
"""
    with open(OUT_TS, "w", encoding="utf-8") as f:
        f.write(ts_code)
    print(f"Wrote {OUT_TS} ({os.path.getsize(OUT_TS)/1024:.1f} KB)")

if __name__ == "__main__":
    main()
