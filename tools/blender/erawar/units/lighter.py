"""
The weapons and the shots lighter, for where the processor draws (machine.py's GLBs read back, thinned, written again):

    blender -b --python lighter.py -- <dir> <triangles> <name>.glb...

writes <dir>/<name>l.glb beside each: every part's shape collapsed to about <triangles> in all (each part its share),
its colour (COLOR_0, what the processor shows), joints, light and uvs carried over, its normals smooth up to 40° and
hard past it. The game takes `w<era><kind>l` / `s<name>l` where the processor draws (`sculptedWeapon`/`sculptedShot`
in `models.ts`), the full one with a graphics card.
"""
import json, math, os, struct, sys

import bpy, bmesh
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from machine import write_glb  # noqa: E402

ARGV = sys.argv[sys.argv.index("--") + 1:]
DIR, TRIS, FILES = ARGV[0], int(ARGV[1]), ARGV[2:]
KINDS = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def read(path):
    """machine.py's `write_glb` undone: the parts by name, each P, N, U, J, W, A, C0 and T, and the file's extras."""
    b = open(path, "rb").read()
    n = struct.unpack("<I", b[12:16])[0]
    doc = json.loads(b[20:20 + n])
    blob = b[20 + n + 8:]

    def acc(i):
        a = doc["accessors"][i]
        v = doc["bufferViews"][a["bufferView"]]
        w = WIDTH[a["type"]]
        kind = np.dtype(KINDS[a["componentType"]])
        stride = v.get("byteStride", kind.itemsize * w) // kind.itemsize
        raw = np.frombuffer(blob, kind, a["count"] * stride, v.get("byteOffset", 0) + a.get("byteOffset", 0))
        return raw.reshape(a["count"], stride)[:, :w]

    prims = {}
    for node in doc["nodes"]:
        mesh = doc["meshes"][node["mesh"]]
        p = mesh["primitives"][0]
        at = p["attributes"]
        lo, hi = np.array(node["extras"]["lo"]), np.array(node["extras"]["hi"])
        P = (acc(at["POSITION"]).astype(np.float64) + 32768) / 65535 * np.maximum(hi - lo, 1e-6) + lo
        skin = acc(at["_SKIN"]).astype(np.float64)
        prims[mesh["name"]] = {
            "P": P,
            "N": acc(at["NORMAL"]).astype(np.float64) / 127,
            "U": acc(at["TEXCOORD_0"]).astype(np.float64) / 4096,
            "J": skin[:, :2].astype(np.int64),
            "W": skin[:, 2] / 255,
            "A": skin[:, 3] / 255,
            "C0": acc(at["COLOR_0"])[:, :3].astype(np.float64) / 255,
            "T": acc(p["indices"]).reshape(-1, 3).astype(np.int64),
        }
    return prims, doc["asset"]["extras"]


def thin(d, ratio):
    """One part collapsed to `ratio` of its triangles; its points' colour, joint and light, its corners' uvs kept."""
    me = bpy.data.meshes.new("thin")
    me.from_pydata(d["P"].tolist(), [], d["T"].tolist())
    for name, value in (("c0", d["C0"]), ("joint", d["J"][:, :1].astype(np.float64)), ("light", d["A"][:, None])):
        a = me.attributes.new(name, "FLOAT_VECTOR" if value.shape[1] == 3 else "FLOAT", "POINT")
        a.data.foreach_set("vector" if value.shape[1] == 3 else "value", value.reshape(-1).astype(np.float32))
    uv = me.uv_layers.new(name="uv")
    corners = d["T"].reshape(-1)
    uv.data.foreach_set("uv", d["U"][corners].reshape(-1).astype(np.float32))
    o = bpy.data.objects.new("thin", me)
    bpy.context.scene.collection.objects.link(o)
    bm = bmesh.new()
    bm.from_mesh(me)
    # (The pieces were cut apart along their uvs' seams; joined again so that the collapse sees one surface.)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(me)
    bm.free()
    if ratio < 1:
        mod = o.modifiers.new("thin", "DECIMATE")
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=mod.name)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    # (Smooth across gentle bends, hard at edges sharper than 40°: each corner its own normal, then the same ones shared.)
    for e in me.edges:
        e.use_edge_sharp = False
    me.set_sharp_from_angle(angle=math.radians(40))
    nv, nl = len(me.vertices), len(me.loops)
    P = np.zeros(nv * 3)
    me.vertices.foreach_get("co", P)
    loopv = np.zeros(nl, dtype=np.int64)
    me.loops.foreach_get("vertex_index", loopv)
    CN = np.array([c.vector[:] for c in me.corner_normals])
    UV = np.zeros(nl * 2)
    me.uv_layers["uv"].data.foreach_get("uv", UV)
    c0, joint, light = np.zeros(nv * 3), np.zeros(nv), np.zeros(nv)
    me.attributes["c0"].data.foreach_get("vector", c0)
    me.attributes["joint"].data.foreach_get("value", joint)
    me.attributes["light"].data.foreach_get("value", light)
    key = np.concatenate([loopv[:, None], np.round(CN * 64)], 1)
    _, first, inverse = np.unique(key, axis=0, return_index=True, return_inverse=True)
    v = loopv[first]
    out = {
        "P": P.reshape(-1, 3)[v],
        "N": CN[first],
        "U": UV.reshape(-1, 2)[first],
        "J": np.repeat(np.round(joint[v]).astype(np.int64)[:, None], 2, 1),
        "W": np.ones(len(v)),
        "A": np.clip(light[v], 0, 1),
        "C0": np.clip(c0.reshape(-1, 3)[v], 0, 1),
        "T": inverse.reshape(-1)[: nl].reshape(-1, 3),
    }
    bpy.data.objects.remove(o)
    bpy.data.meshes.remove(me)
    return out


for name in FILES:
    prims, extras = read(os.path.join(DIR, name))
    total = sum(len(d["T"]) for d in prims.values())
    ratio = min(1.0, TRIS / max(total, 1))
    light = {k: thin(d, ratio) for k, d in prims.items()}
    out = os.path.join(DIR, name[:-4] + "l.glb")
    size = write_glb(out, light, extras)
    print(f"LIGHTER {name}: {total} -> {sum(len(d['T']) for d in light.values())} triangles, {size} bytes", flush=True)
