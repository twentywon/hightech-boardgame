"""
Each era's distance in 시대 전쟁 (d0.glb … d3.glb), modelled in Blender as an artist builds a game's backdrop (see
../README.md), all original designs, set on the land behind the lane (terrain.glb, the game's own heights):

  석기 a volcano smoking, lava glowing down its flank; a ring of standing stones and a dolmen on a knoll; a camp of
       hide tents round a fire, a drying rack, a cairn;
  중세 a castle on a rocky hill (curtain wall, round towers, a keep, a gatehouse, a road winding up); a tower windmill
       whose sails turn; thatched cottages of wattle and daub with their timbers, a hayrick, wattle fences;
  화약 a village round a church with its steeple and clock; a redoubt of earth and gabions with its guns; columns of
       powder smoke;
  현대 a city's towers (glass and concrete, their windows lit at dusk), a factory's chimneys smoking, pylons and their
       wires marching over the hills, a radio mast blinking red.

In real stuffs (fortlib.py's, and here: volcanic rock, lava, thatch, daub, whitewash, terracotta and slate, copper
gone green, curtain walls of glass, concrete facades, painted steel), baked by Cycles into one picture per era (its
colour with its shade, its relief, its roughness and metal, and what glows: lava, embers, lit windows). Where the
game's smoke rises, its sails turn and its lights blink go with the GLB (`asset.extras`).

    blender -b --python scenery.py -- <out dir> <work dir> [0 1 2 3]

writes <out dir>/d<era>.glb and <work dir>/tex/scen<era>(_n,_m,_e).png (webp.py makes them WebP for the game).
`SCEN_TEX` sets the pictures' size (2048), `BAKE_SAMPLES` the shade's samples (32).
"""
import math, os, sys, json, struct

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy, bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import fortlib as F
from fortlib import piece, box_map, cyl_map, cone_map, plane_map, pca_map, rough_stone, log_shape, align
import machine as M
from machine import G
from lib import Shape, lathe, loft, tube, box, ellipsoid, slab, rot, at, norm, fbm, g2b, b2g, catmull, reset  # noqa

ARGV = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
OUT = ARGV[0] if ARGV else "/tmp/scen-out"
WORK = ARGV[1] if len(ARGV) > 1 else "/tmp/scen-work"
WHICH = [int(a) for a in ARGV[2:]] or [0, 1, 2, 3]
TEX = int(os.environ.get("SCEN_TEX", "2048"))
SAMPLES = int(os.environ.get("BAKE_SAMPLES", "32"))
AO_REACH = 2.5
HERE = os.path.dirname(os.path.abspath(__file__))
TERRAIN = os.path.join(HERE, "../../../../src/assets/models/erawar/terrain.glb")
# How tall the game stands the land (baked.ts `LAND_TALL`).
LAND_TALL = 0.72
rng = np.random.default_rng(5)


def R(a, b):
    return float(rng.uniform(a, b))


# ─────────────── the land under it ───────────────
class Land:
    """The game's land behind the lane (terrain.glb, as the game stands it): its height anywhere, and an occluder for
    the bake's shade."""

    def __init__(self):
        d = open(TERRAIN, "rb").read()
        jl = struct.unpack("<I", d[12:16])[0]
        j = json.loads(d[20 : 20 + jl])
        b = d[20 + jl + 8 :]

        def acc(i, dt, w):
            a = j["accessors"][i]
            bv = j["bufferViews"][a["bufferView"]]
            o = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
            return np.frombuffer(b[o : o + a["count"] * w * np.dtype(dt).itemsize], dtype=dt).reshape(-1, w) if w > 1 else np.frombuffer(b[o : o + a["count"] * np.dtype(dt).itemsize], dtype=dt)

        p = j["meshes"][0]["primitives"][0]
        P = acc(p["attributes"]["POSITION"], np.float32, 3).astype(np.float64).copy()
        P[:, 1] *= LAND_TALL
        ix = acc(p["indices"], np.uint16 if j["accessors"][p["indices"]]["componentType"] == 5123 else np.uint32, 1).astype(np.int64)
        tris = ix.reshape(-1, 3)
        self.P, self.tris = P, tris
        B = g2b(P)
        self.bvh = BVHTree.FromPolygons([Vector(v) for v in B], [tuple(t) for t in tris.tolist()])

    def h(self, x, z):
        """The land's height at (x, z) (0, the plain, where the land does not reach)."""
        hit = self.bvh.ray_cast(Vector(g2b([x, 200.0, z]).tolist()), Vector((0, 0, -1)))
        return float(hit[0].z) if hit[0] is not None else 0.0

    def occluder(self):
        me = bpy.data.meshes.new("land")
        me.from_pydata(g2b(self.P).tolist(), [], [tuple(t) for t in self.tris.tolist()])
        me.update()
        o = bpy.data.objects.new("land", me)
        bpy.context.scene.collection.objects.link(o)
        mat = bpy.data.materials.new("landm")
        mat.use_nodes = True
        me.materials.append(mat)
        return o


# ─────────────── stuffs ───────────────
GLOW = {}
MINE = {
    "basalt", "lava", "thatch", "daub", "whitewash", "ochre", "rose", "redtile", "slate", "copper", "glassFacade",
    "officeFacade", "mastPaint", "steel", "embers", "path", "sail",
}
_prev = M.kind_material


def kind_material(kind):
    if kind not in MINE:
        return _prev(kind)
    if kind in M.MATS:
        return M.MATS[kind]["mat"]
    m = bpy.data.materials.new("k:" + kind)
    m.use_nodes = True
    g = G(m)
    for nd in list(g.n):
        g.n.remove(nd)
    out = g.node("ShaderNodeOutputMaterial")
    P = g.node("ShaderNodeTexCoord").outputs["Object"]
    Zs = g.node("ShaderNodeSeparateXYZ")
    g.link(P, Zs.inputs[0])
    Z = Zs.outputs["Z"]
    geo = g.node("ShaderNodeNewGeometry")
    Ns = g.node("ShaderNodeSeparateXYZ")
    g.link(geo.outputs["Normal"], Ns.inputs[0])
    up = g.ramp(Ns.outputs["Z"], 0.35, 0.85)
    aon = g.node("ShaderNodeAmbientOcclusion", samples=12)
    aon.inputs["Distance"].default_value = 0.5
    crevice = g.ramp(aon.outputs["AO"], 0.9, 0.3)
    bev = g.node("ShaderNodeBevel", samples=8)
    bev.inputs["Radius"].default_value = 0.05
    edge = g.ramp(g.math("SUBTRACT", 1.0, g.vmath("DOT_PRODUCT", bev.outputs["Normal"], geo.outputs["Normal"])), 0.0, 0.06)
    Mv = g.node("ShaderNodeAttribute", attribute_name="grain").outputs["Vector"]
    Ms = g.node("ShaderNodeSeparateXYZ")
    g.link(Mv, Ms.inputs[0])
    streakv = g.node("ShaderNodeMapping")
    g.link(P, streakv.inputs[0])
    streakv.inputs["Scale"].default_value = (5, 5, 0.4)
    streak = g.ramp(g.noise(streakv.outputs[0], 2.5, 4), 0.5, 0.8)
    height = g.math("MULTIPLY", g.noise(P, 20.0, 3), 0.1)
    rough, metal, depth, glow = 0.85, 0.0, 0.01, None

    def courses(width, row, mortar, c1, c2, cm, bias=0.0, smooth=0.2, offset=0.5):
        b = g.node("ShaderNodeTexBrick", offset=offset, offset_frequency=2, squash=1.0, squash_frequency=2)
        g.link(Mv, b.inputs["Vector"])
        g.inp(b, "Color1", c1)
        g.inp(b, "Color2", c2)
        g.inp(b, "Mortar", cm)
        b.inputs["Scale"].default_value = 1.0
        b.inputs["Mortar Size"].default_value = mortar
        b.inputs["Mortar Smooth"].default_value = smooth
        b.inputs["Bias"].default_value = bias
        b.inputs["Brick Width"].default_value = width
        b.inputs["Row Height"].default_value = row
        return b.outputs["Color"], b.outputs["Fac"]

    def moss(c, amount=0.6):
        f = g.math("MULTIPLY", g.math("ADD", g.math("MULTIPLY", up, 0.7), g.math("MULTIPLY", crevice, 0.5)), g.ramp(g.noise(P, 1.5, 5), 0.5, 0.7))
        f = g.math("MINIMUM", g.math("MULTIPLY", f, amount), 1.0)
        return g.mix(c, g.mix(g.rgb("#4b5a2a"), g.rgb("#6b7436"), g.noise(P, 12.0, 3)), f)

    if kind == "basalt":
        # Dark rock in rough flows, its cracks, ash lying grey on what faces up, rust-red where it was burnt.
        vor = g.node("ShaderNodeTexVoronoi", feature="DISTANCE_TO_EDGE")
        g.link(g.vmath("ADD", P, g.vmath("SCALE", g.noise(P, 0.4, 3, out="Color"))), vor.inputs["Vector"])
        vor.inputs["Scale"].default_value = 0.6
        crack = g.ramp(vor.outputs["Distance"], 0.03, 0.0)
        flows = g.node("ShaderNodeTexWave", wave_type="BANDS", bands_direction="Z")
        g.link(g.vmath("ADD", P, g.vmath("SCALE", g.noise(P, 0.3, 3, out="Color"))), flows.inputs["Vector"])
        flows.inputs["Scale"].default_value = 0.25
        flows.inputs["Distortion"].default_value = 6.0
        c = g.mix(g.rgb("#3b3532"), g.rgb("#25211f"), g.ramp(flows.outputs["Fac"], 0.3, 0.8))
        c = g.mix(c, g.rgb("#4a3328"), g.math("MULTIPLY", g.ramp(g.noise(P, 0.15, 3), 0.5, 0.75), 0.45))
        c = g.mix(c, g.rgb("#6e6965"), g.math("MULTIPLY", up, g.math("ADD", 0.35, g.math("MULTIPLY", g.ramp(g.noise(P, 0.6, 3), 0.35, 0.65), 0.4))))
        c = g.mix(c, g.rgb("#1a1614"), g.math("MAXIMUM", g.math("MULTIPLY", crack, 0.45), g.math("MULTIPLY", crevice, 0.6)))
        height = g.math("ADD", g.math("MULTIPLY", g.noise(P, 2.0, 6), 0.8), g.math("MULTIPLY", crack, -0.6))
        rough, depth = 0.95, 0.15
    elif kind == "lava":
        vor = g.node("ShaderNodeTexVoronoi", feature="DISTANCE_TO_EDGE")
        g.link(g.vmath("ADD", P, g.vmath("SCALE", g.noise(P, 1.0, 3, out="Color"))), vor.inputs["Vector"])
        vor.inputs["Scale"].default_value = 2.5
        hot = g.math("MAXIMUM", g.ramp(vor.outputs["Distance"], 0.12, 0.0), g.ramp(g.noise(P, 1.5, 4), 0.55, 0.7))
        c = g.mix(g.rgb("#2a1a14"), g.rgb("#ff7a1a"), hot)
        glow = g.mix(g.rgb("#000000"), g.mix(g.rgb("#e0400c"), g.rgb("#ffc34a"), g.ramp(vor.outputs["Distance"], 0.05, 0.0)), hot)
        height = g.math("SUBTRACT", 1.0, hot)
        rough, depth = 0.9, 0.05
    elif kind == "embers":
        c = g.mix(g.rgb("#3a2a20"), g.rgb("#ff8a30"), g.ramp(g.noise(P, 18.0, 3), 0.5, 0.65))
        glow = g.mix(g.rgb("#000000"), g.rgb("#ff7a25"), g.ramp(g.noise(P, 18.0, 3), 0.5, 0.65))
    elif kind == "thatch":
        # Straw laid in courses down the roof, weathered grey, darker and mossy where it stays wet, combed eaves.
        st = g.node("ShaderNodeMapping")
        g.link(Mv, st.inputs[0])
        st.inputs["Scale"].default_value = (40.0, 1.2, 1.0)
        straw = g.noise(st.outputs[0], 2.0, 4)
        rows = g.node("ShaderNodeMath", operation="FRACT")
        g.link(g.math("DIVIDE", Ms.outputs["Y"], 0.35), rows.inputs[0])
        lap = g.ramp(rows.outputs[0], 0.0, 1.0)
        c = g.mix(g.rgb("#a08a5c"), g.rgb("#6f5d3c"), g.ramp(straw, 0.3, 0.7))
        c = g.mix(c, g.rgb("#8f8a7c"), g.math("MULTIPLY", g.ramp(g.noise(P, 1.0, 3), 0.45, 0.7), 0.5))
        c = g.mix(c, g.rgb("#3e3726"), g.math("MULTIPLY", g.math("SUBTRACT", 1.0, lap), 0.35))
        c = moss(c, 0.5)
        c = g.mix(c, g.rgb("#2a2419"), g.math("MULTIPLY", crevice, 0.5))
        height = g.math("ADD", g.math("MULTIPLY", lap, 0.6), g.math("MULTIPLY", straw, 0.6))
        rough, depth = 0.95, 0.04
    elif kind in ("daub", "whitewash", "ochre", "rose"):
        base = {"daub": ("#d8ceb4", "#bdb194"), "whitewash": ("#eceae2", "#d6d3c8"), "ochre": ("#d9b679", "#c29c5e"), "rose": ("#d8a99a", "#c08b7c")}[kind]
        c = g.mix(g.rgb(base[0]), g.rgb(base[1]), g.noise(P, 2.0, 4))
        # Rain run down from the eaves, green damp low down, plaster fallen away showing the wattle or the stone.
        c = g.mix(c, g.rgb("#7d7564"), g.math("MULTIPLY", streak, 0.35))
        damp = g.math("MULTIPLY", g.ramp(Ms.outputs["Y"], 8.6, 7.4), g.ramp(g.noise(P, 1.5, 3), 0.4, 0.6))
        c = g.mix(c, g.rgb("#7c7d58"), g.math("MULTIPLY", damp, 0.5))
        fallen = g.ramp(g.noise(P, 1.2, 5), 0.68, 0.7)
        c = g.mix(c, g.rgb("#8a7556" if kind == "daub" else "#9a948a"), fallen)
        c = g.mix(c, g.rgb("#4c463c"), g.math("MULTIPLY", crevice, 0.5))
        height = g.math("SUBTRACT", g.math("MULTIPLY", g.noise(P, 12.0, 4), 0.3), g.math("MULTIPLY", fallen, 0.5))
        rough, depth = 0.92, 0.01
    elif kind in ("redtile", "slate"):
        if kind == "redtile":
            c, joint = courses(0.22, 0.17, 0.02, g.rgb("#a5543a"), g.rgb("#8c4630"), g.rgb("#3a2019"), 0.0, 0.1)
        else:
            c, joint = courses(0.3, 0.2, 0.015, g.rgb("#4f5561"), g.rgb("#444a55"), g.rgb("#1f2228"), 0.0, 0.05)
        rowf = g.node("ShaderNodeMath", operation="FRACT")
        g.link(g.math("DIVIDE", Ms.outputs["Y"], 0.17 if kind == "redtile" else 0.2), rowf.inputs[0])
        lap = g.ramp(rowf.outputs[0], 0.0, 1.0)
        c = g.mix(c, g.rgb("#3a2a22" if kind == "redtile" else "#23262c"), g.math("MULTIPLY", g.math("SUBTRACT", 1.0, lap), 0.35))
        c = g.mix(c, g.rgb("#6b6a4a"), g.math("MULTIPLY", g.ramp(g.noise(P, 1.0, 4), 0.55, 0.75), 0.4))
        c = moss(c, 0.35)
        c = g.mix(c, g.rgb("#2a221d"), g.math("MULTIPLY", crevice, 0.5))
        height = g.math("ADD", g.math("MULTIPLY", lap, 0.7), g.math("MULTIPLY", g.math("SUBTRACT", 1.0, joint), 0.4))
        rough, depth = (0.75, 0.02) if kind == "redtile" else (0.55, 0.015)
    elif kind == "copper":
        c = g.mix(g.rgb("#5f9c86"), g.rgb("#4a8270"), g.noise(P, 4.0, 4))
        c = g.mix(c, g.rgb("#2f4a40"), g.math("MULTIPLY", streak, 0.6))
        c = g.mix(c, g.rgb("#8b5a35"), g.math("MULTIPLY", g.ramp(g.noise(P, 6.0, 3), 0.65, 0.75), 0.5))
        rough, metal = 0.6, 0.3
    elif kind in ("glassFacade", "officeFacade"):
        if kind == "glassFacade":
            # Panes in a grid of mullions, the sky caught in them (paler up high), a lit pane here and there.
            pane, lit = courses(1.4, 0.9, 0.06, g.rgb("#2c3a48"), g.rgb("#3e5262"), g.rgb("#9aa3a8"), 0.0, 0.0, 0.0)
            sky = g.ramp(Z, 0.0, 25.0)
            c = g.mix(pane, g.rgb("#8ea6b8"), g.math("MULTIPLY", sky, 0.45))
            c = g.mix(c, g.rgb("#1c252e"), g.math("MULTIPLY", g.ramp(g.noise(Mv, 0.4, 2), 0.4, 0.7), 0.4))
            rough, metal = g.math("ADD", 0.12, g.math("MULTIPLY", lit, 0.6)), g.math("SUBTRACT", 0.7, g.math("MULTIPLY", lit, 0.6))
            mull = lit
        else:
            # Bands of concrete and ribbon windows.
            pane, mull = courses(2.4, 0.8, 0.12, g.rgb("#2a3138"), g.rgb("#343c44"), g.rgb("#b8b4aa"), 0.0, 0.0, 0.0)
            c = g.mix(pane, g.rgb("#6c6a63"), g.math("MULTIPLY", streak, g.math("MULTIPLY", mull, 0.5)))
            rough, metal = g.math("ADD", 0.2, g.math("MULTIPLY", mull, 0.7)), 0.0
        # Which windows are lit: a cell noise of the window grid (whole panes, not blotches).
        cellv = g.node("ShaderNodeMapping")
        g.link(Mv, cellv.inputs[0])
        cellv.inputs["Scale"].default_value = (1 / 1.4, 1 / 0.9, 1.0) if kind == "glassFacade" else (1 / 1.2, 1 / 0.8, 1.0)
        fl = g.node("ShaderNodeVectorMath", operation="FLOOR")
        g.link(cellv.outputs[0], fl.inputs[0])
        wn = g.node("ShaderNodeTexWhiteNoise", noise_dimensions="3D")
        # (Each building its own: the cell offset by where the building stands.)
        bld = g.node("ShaderNodeVectorMath", operation="FLOOR")
        g.link(g.vmath("MULTIPLY", P, (0.25, 0.25, 0.0)), bld.inputs[0])
        g.link(g.vmath("ADD", fl.outputs[0], g.vmath("MULTIPLY", bld.outputs[0], (7.13, 3.71, 0.0))), wn.inputs["Vector"])
        on = g.math("MULTIPLY", g.ramp(wn.outputs["Value"], 0.76, 0.77), g.math("SUBTRACT", 1.0, mull))
        warm = g.mix(g.rgb("#ffd890"), g.rgb("#fff1c8"), g.ramp(wn.outputs["Value"], 0.85, 0.95))
        glow = g.mix(g.rgb("#000000"), warm, on)
        c = g.mix(c, g.rgb("#6b5f4a"), g.math("MULTIPLY", on, 0.35))
        height = g.math("SUBTRACT", 1.0, mull)
        depth = 0.03
    elif kind == "mastPaint":
        bands = g.node("ShaderNodeMath", operation="FRACT")
        g.link(g.math("DIVIDE", Z, 5.0), bands.inputs[0])
        red = g.ramp(bands.outputs[0], 0.49, 0.51)
        c = g.mix(g.rgb("#e8e4dc"), g.rgb("#c23a2a"), red)
        c = g.mix(c, g.rgb("#6b3d22"), g.math("MULTIPLY", g.math("ADD", crevice, streak), 0.3))
        rough, metal = 0.6, 0.2
    elif kind == "steel":
        c = g.mix(g.rgb("#8c9196"), g.rgb("#6f7378"), g.noise(P, 6.0, 4))
        c = g.mix(c, g.rgb("#6b4127"), g.math("MULTIPLY", g.math("ADD", crevice, streak), 0.35))
        rough, metal = 0.5, 0.75
    elif kind == "path":
        c = g.mix(g.rgb("#8a7457"), g.rgb("#6d5a43"), g.noise(P, 3.0, 4))
        c = g.mix(c, g.rgb("#a99a80"), g.math("MULTIPLY", g.ramp(g.noise(P, 9.0, 3), 0.6, 0.75), 0.5))
        c = g.mix(c, g.rgb("#5b6e34"), g.math("MULTIPLY", g.ramp(g.noise(P, 2.0, 4), 0.55, 0.7), 0.6))
        height = g.noise(P, 10.0, 5)
        rough, depth = 0.95, 0.03
    elif kind == "sail":
        # Canvas over a lattice of laths: the laths dark across it.
        c = g.mix(g.rgb("#d9cfb8"), g.rgb("#bfb397"), g.noise(P, 3.0, 4))
        lath, frame = courses(0.25, 0.25, 0.04, g.rgb("#d4caae"), g.rgb("#c9bea2"), g.rgb("#4a3a28"), 0.0, 0.0, 0.0)
        c = g.mix(c, g.rgb("#4a3a28"), frame)
        c = g.mix(c, g.rgb("#6a604e"), g.math("MULTIPLY", streak, 0.4))
        height = g.math("SUBTRACT", 1.0, frame)
        rough, depth = 0.95, 0.01
    if not isinstance(rough, bpy.types.NodeSocket):
        rough = g.math("ADD", rough, 0.0)
    if not isinstance(metal, bpy.types.NodeSocket):
        metal = g.math("ADD", metal, 0.0)
    em = g.node("ShaderNodeEmission")
    em.inputs["Strength"].default_value = 1.0
    rm = g.node("ShaderNodeCombineColor")
    g.inp(rm, "Red", 0.0)
    g.inp(rm, "Green", g.math("MINIMUM", g.math("MAXIMUM", rough, 0.0), 1.0))
    g.inp(rm, "Blue", g.math("MINIMUM", g.math("MAXIMUM", metal, 0.0), 1.0))
    bump = g.node("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.6
    bump.inputs["Distance"].default_value = depth
    g.inp(bump, "Height", height)
    bsdf = g.node("ShaderNodeBsdfPrincipled")
    g.inp(bsdf, "Base Color", c)
    g.inp(bsdf, "Roughness", rough)
    g.inp(bsdf, "Metallic", metal)
    g.link(bump.outputs["Normal"], bsdf.inputs["Normal"])
    g.link(c, em.inputs["Color"])
    M.MATS[kind] = {"mat": m, "g": g, "out": out, "em": em, "colour": c, "rm": rm.outputs[0], "bsdf": bsdf}
    if glow is not None:
        GLOW[kind] = glow
    g.link(bsdf.outputs[0], out.inputs["Surface"])
    return m


M.kind_material = kind_material


def glow_mode():
    """What glows (lava, embers, lit windows) as the materials' colour; everything else black."""
    M.set_mode("colour")
    for kind, d in M.MATS.items():
        g, em = d["g"], d["em"]
        for l in list(em.inputs["Color"].links):
            g.l.remove(l)
        src = GLOW.get(kind)
        if src is None:
            if "black" not in d:
                d["black"] = g.rgb("#000000")
            src = d["black"]
        g.link(src, em.inputs["Color"])


# ─────────────── pieces ───────────────
def scaled(mapping, k):
    """A surface's coordinates `k` times as large (stones and tiles a little larger, as they read from afar)."""
    if mapping is None:
        return None
    return lambda P, N: np.asarray(mapping(P, N)) * k


BIG = 0.6


def part(name, shape, kind, lot=0, mapping="box", k=BIG, bevel=None, smooth=True, sharp=40, texel=1.0):
    """A piece of the distance; `texel` how much of the picture it gets for its size (less for a broad, far slope)."""
    m = {"box": box_map, "pca": pca_map}.get(mapping, mapping) if isinstance(mapping, str) else mapping
    p = piece(name, shape, kind, lot, bevel=bevel, mapping=scaled(m, k), smooth=smooth, sharp=sharp)
    o = p.part.obj
    a = o.data.attributes.new("texel", "FLOAT", "POINT")
    a.data.foreach_set("value", np.full(len(o.data.vertices), texel, dtype=np.float32))
    return p


def cube(name, size, centre, kind, ry=0.0, rz=0.0, rx=0.0, lot=0, bevel=None, k=BIG):
    m = at(*centre) @ rot("y", ry) @ rot("z", rz) @ rot("x", rx)
    return part(name, box(size, (0, 0, 0), kind).moved(m), kind, lot, "box", k, bevel=bevel, smooth=False, sharp=30)


def gable_roof(name, cx, y, cz, w, d, rise, kind, ry=0.0, eave=0.25, thick=0.12, k=BIG):
    """A pitched roof over a w × d plan (its ridge along x before turning), as a thick slab each side."""
    hw, hd = w / 2 + eave, d / 2 + eave
    out = []
    for s in (-1, 1):
        # One slope: from the eave (z = s·hd, y) up to the ridge (z = 0, y + rise).
        V = []
        for x in (-hw, hw):
            V += [(x, y - eave * rise / hd * 0.5, s * hd), (x, y + rise, 0.0), (x, y + rise - thick, 0.0), (x, y - eave * rise / hd * 0.5 - thick, s * hd)]
        F = [(0, 1, 5, 4), (3, 7, 6, 2), (0, 4, 7, 3), (1, 2, 6, 5), (0, 3, 2, 1), (4, 5, 6, 7)]
        sh = Shape(np.array(V), F, kind).moved(at(cx, 0, cz) @ rot("y", ry))
        o = np.array([cx, y, cz]) + (rot("y", ry)[:3, :3] @ np.array([0, 0, s * hd]))
        top = np.array([cx, y + rise, cz])
        uax = rot("y", ry)[:3, :3] @ np.array([1.0, 0, 0])
        vax = norm(top - o)
        out.append(part(f"{name}{s}", sh, kind, 0, plane_map(o, uax, vax), k, smooth=False, sharp=30))
    # The gable ends (triangles of wall) are the house's; the ridge capped.
    return out


def hip_cone(name, cx, y, cz, r, h, kind, n=16, k=BIG, turn=0.0):
    s = lathe([(r * 1.08, 0.0), (r, 0.06), (0.0, h)], n, kind).moved(at(cx, y, cz) @ rot("y", turn))
    return part(name, s, kind, 0, cone_map(cx, cz, r, y, y + h), k, sharp=None)


def lump(name, centre, r, seed, kind, amp=0.22, n=20, m=12, sink=0.0, k=BIG):
    s = rough_stone(centre, r, seed, n=n, m=m, amp=amp, kind=kind)
    if sink:
        s.v[:, 1] -= sink
    return part(name, s, kind, 0, "pca" if kind != "turf" else box_map, k, sharp=None, texel=0.45 if kind == "turf" else 0.8)


def pole(name, a, b, r, kind="log", n=8, taper=0.85):
    return part(name, log_shape(a, b, r, n, kind, taper), kind, 0, pca_map, 1.0, sharp=None)


def tower_round(name, cx, base, cz, r, h, kind="ashlar", roof="slate", crenel=False, roof_h=None):
    s = lathe([(r * 1.12, -1.5), (r * 1.06, 0.6), (r, 1.2), (r, h)], 20, kind).moved(at(cx, base, cz))
    part(f"{name}w", s, kind, 0, cyl_map(cx, cz, r), BIG, sharp=None)
    # A corbelled ring under the roof, slits.
    s = lathe([(r, 0.0), (r * 1.12, 0.35), (r * 1.12, 0.6), (r, 0.6)], 20, kind).moved(at(cx, base + h - 0.6, cz))
    part(f"{name}c", s, kind, 0, cyl_map(cx, cz, r), BIG, sharp=None)
    for j in range(3):
        a = math.pi / 2 + (j - 1) * 0.9
        cube(f"{name}s{j}", (0.16, 0.7, 0.2), (cx + math.cos(a) * r * 0.99, base + h * (0.35 + 0.2 * j), cz + math.sin(a) * r * 0.99), "void", ry=math.pi / 2 - a)
    if roof:
        hip_cone(f"{name}r", cx, base + h, cz, r * 1.22, roof_h or r * 2.2, roof, 20)
    if crenel:
        merl(name, cx, base + h, cz, r * 1.1)


def merl(name, cx, y, cz, r, kind="ashlar"):
    n = max(8, int(2 * math.pi * r / 0.7))
    for j in range(n):
        if j % 2:
            continue
        a = 2 * math.pi * j / n
        cube(f"{name}m{j}", (0.38, 0.45, 0.3), (cx + math.cos(a) * r, y + 0.2, cz + math.sin(a) * r), kind, ry=math.pi / 2 - a)


def wall(name, a, b, base, h, thick, kind="ashlar", crenels=True):
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = b - a
    L = float(np.hypot(*d))
    ry = -math.atan2(d[1], d[0])
    mid = (a + b) / 2
    cube(f"{name}", (L, h + 1.5, thick), (mid[0], base + (h - 1.5) / 2, mid[1]), kind, ry=ry)
    if crenels:
        n = int(L / 0.7)
        for j in range(n):
            if j % 2 == 0:
                p = a + d * ((j + 0.5) / n)
                cube(f"{name}m{j}", (L / n, 0.42, thick * 1.05), (p[0], base + h + 0.2, p[1]), kind, ry=ry)


# ─────────────── the eras ───────────────
def stone_age(L):
    smoke, beacons = [], []
    # The volcano: a broken cone of dark rock, gullied, its crater's lip ragged; lava down its flank.
    vx, vz = 24.0, -52.0
    g0 = L.h(vx, vz) - 2.0
    prof = []
    for i in range(14):
        t = i / 13
        r = 17.0 * (1 - t) ** 1.35 + 2.6 * t
        prof.append((r, g0 + 23.0 * (1 - (1 - t) ** 1.15)))
    prof += [(2.3, g0 + 22.2), (1.4, g0 + 21.0)]
    s = lathe(prof, 64, "basalt")
    V = s.v
    rr = np.hypot(V[:, 0], V[:, 2])
    ang = np.arctan2(V[:, 2], V[:, 0])
    # Gullies down its sides and lumps, less near the top.
    gul = 0.55 * np.sin(ang * 11 + 0.8 * np.sin(ang * 3)) * np.clip(rr / 8, 0, 1)
    n = fbm(V / 6.0, 4, 3) - 0.5
    k = 1 + (gul + 1.8 * n) / np.maximum(rr, 1.0)
    V[:, 0] *= k
    V[:, 2] *= k
    # (The rim broken lower on one side, toward the eye.)
    top = V[:, 1] > g0 + 21.5
    V[top, 1] -= 0.9 * np.clip(np.cos(ang[top] - 1.3), 0, 1)
    s.v = V + np.array([vx, 0, vz])
    part("volcano", s, "basalt", 0, "pca", 0.25, sharp=None, texel=0.3)
    # The crater's floor glowing, a lava tongue down the front.
    part("crater", lathe([(2.0, 0.0), (0.0, 0.05)], 20, "lava").moved(at(vx, g0 + 21.2, vz)), "lava", 0, "pca", 1.0, sharp=None)
    path = []
    # (Down the surface: the radius where the profile is at that height, a little proud of it.)
    hs = np.array([p[1] for p in prof[:14]])
    rs = np.array([p[0] for p in prof[:14]])
    for i in range(16):
        t = i / 15
        a = 1.25 + 0.25 * math.sin(t * 5)
        y = g0 + 21.0 - t * 17
        r = float(np.interp(y, hs, rs)) + 0.25
        path.append((vx + math.cos(a) * r, y, vz + math.sin(a) * r))
    part("lava", tube(path, 0.55, 0.9, n=8, paint="lava", samples=40), "lava", 0, "pca", 1.0, sharp=None)
    smoke.append([vx, g0 + 23.0, vz, 9.0, "#4a4440"])
    smoke.append([vx - 1.5, g0 + 22.5, vz + 0.5, 6.0, "#6a625c"])
    # The standing stones on their knoll, a dolmen among them.
    sx, sz = -24.0, -31.0
    sy = L.h(sx, sz)
    lump("knoll", (sx, sy - 1.2, sz), (7.5, 2.2, 4.5), 3, "turf", amp=0.15, n=28, m=14)
    top = sy + 0.8
    for j in range(11):
        a = 2 * math.pi * j / 11
        x, z = sx + math.cos(a) * 3.8, sz + math.sin(a) * 2.4
        h = R(1.6, 2.6)
        if j in (4, 9):
            continue
        s = rough_stone((0, 0, 0), (0.42, h / 2, 0.3), j, n=12, m=10, amp=0.18, kind="rock").moved(at(x, top + h / 2 - 0.3, z) @ rot("y", -a) @ rot("z", R(-0.08, 0.08)))
        part(f"menhir{j}", s, "rock", 0, "pca", 0.8, sharp=None)
    # (One fallen.)
    s = rough_stone((0, 0, 0), (1.1, 0.3, 0.4), 31, n=12, m=10, amp=0.15, kind="rock").moved(at(sx + 3.0, top + 0.1, sz + 2.6) @ rot("y", 0.4))
    part("fallen", s, "rock", 0, "pca", 0.8, sharp=None)
    for j, (dx, dz) in enumerate([(-0.9, -0.3), (0.9, -0.3), (0.0, 0.5)]):
        s = rough_stone((0, 0, 0), (0.35, 0.75, 0.28), 40 + j, n=10, m=8, amp=0.12, kind="rock").moved(at(sx + dx, top + 0.6, sz + dz))
        part(f"dolup{j}", s, "rock", 0, "pca", 0.8, sharp=None)
    s = rough_stone((0, 0, 0), (1.6, 0.32, 1.1), 44, n=14, m=10, amp=0.12, kind="rock").moved(at(sx, top + 1.55, sz) @ rot("z", 0.08))
    part("capstone", s, "rock", 0, "pca", 0.8, sharp=None)
    # The camp: hide tents round a fire, a drying rack, a cairn.
    cx, cz = 9.0, -25.0
    for j, (dx, dz, r, h) in enumerate([(-3.0, 0.4, 1.3, 2.6), (0.4, -1.3, 1.5, 3.0), (3.6, 0.2, 1.2, 2.4), (6.4, -1.6, 1.1, 2.2)]):
        x, z = cx + dx, cz + dz
        y = L.h(x, z)
        prof = [(r, -0.3), (r * 0.98, 0.05), (r * 0.55, h * 0.55), (r * 0.12, h * 0.96), (0.0, h)]
        tent = lathe(prof, 18, "hide")
        V = tent.v
        a = np.arctan2(V[:, 2], V[:, 0])
        # Hides sag between the poles.
        V[:, 0] *= 1 - 0.06 * (np.cos(a * 6) * 0.5 + 0.5)
        V[:, 2] *= 1 - 0.06 * (np.cos(a * 6) * 0.5 + 0.5)
        tent.v = V + np.array([x, y, z])
        part(f"tent{j}", tent, "hide", 0, cyl_map(x, z, r), 0.9, sharp=None)
        for p in range(6):
            a = 2 * math.pi * p / 6
            pole(f"tp{j}{p}", (x + math.cos(a) * r * 0.95, y, z + math.sin(a) * r * 0.95), (x - math.cos(a) * 0.35, y + h + 0.7, z - math.sin(a) * 0.35), 0.045, "log", 6)
        # Its door: a dark opening toward the eye, its flap thrown back.
        cube(f"door{j}", (r * 0.5, h * 0.42, 0.1), (x, y + h * 0.2, z + r * 0.8), "void", rx=-0.4)
        cube(f"flap{j}", (r * 0.45, h * 0.4, 0.05), (x + r * 0.45, y + h * 0.22, z + r * 0.75), "hide", ry=0.6, rx=-0.35)
    fx, fz = cx + 1.8, cz + 2.0
    fy = L.h(fx, fz)
    for j in range(9):
        a = 2 * math.pi * j / 9
        lump(f"ring{j}", (fx + math.cos(a) * 0.7, fy + 0.08, fz + math.sin(a) * 0.7), (0.2, 0.15, 0.18), 60 + j, "rock", amp=0.2, n=10, m=7)
    part("fire", ellipsoid((0.55, 0.12, 0.55), (fx, fy + 0.05, fz), "embers", 12, 6), "embers", 0, "pca", 1.0, sharp=None)
    for j in range(4):
        a = j * 1.6
        pole(f"fw{j}", (fx + math.cos(a) * 0.55, fy + 0.05, fz + math.sin(a) * 0.55), (fx - math.cos(a) * 0.2, fy + 0.35, fz - math.sin(a) * 0.2), 0.06, "logCharred", 6)
    smoke.append([fx, fy + 0.5, fz, 1.6, "#8a8680"])
    # A rack of poles with hides stretched to dry, a cairn.
    rx, rz = cx + 7.5, cz + 1.6
    ry_ = L.h(rx, rz)
    for x in (-1.0, 1.0):
        pole(f"rk{x}", (rx + x, ry_ - 0.2, rz), (rx + x, ry_ + 1.8, rz), 0.06, "log", 6)
    pole("rkbar", (rx - 1.2, ry_ + 1.7, rz), (rx + 1.2, ry_ + 1.7, rz), 0.05, "log", 6)
    for j, x in enumerate((-0.5, 0.45)):
        cube(f"hide{j}", (0.8, 1.2, 0.04), (rx + x, ry_ + 1.05, rz + 0.03), "hide", rz=R(-0.1, 0.1))
    cxn, czn = cx - 6.5, cz - 1.0
    cy_ = L.h(cxn, czn)
    for j in range(7):
        lump(f"cairn{j}", (cxn + R(-0.4, 0.4), cy_ + 0.2 + j * 0.25, czn + R(-0.3, 0.3)), (0.45 - j * 0.04, 0.22, 0.4 - j * 0.04), 80 + j, "rock", amp=0.2, n=10, m=7)
    return {"smoke": smoke, "beacons": beacons}


def cottage(name, x, z, w, d, h, ry, L, roof="thatch", wall_kind="daub", chimney=True, frame=True):
    y = L.h(x, z)
    R3 = rot("y", ry)[:3, :3]

    def p(dx, dy, dz):
        q = R3 @ np.array([dx, dy, dz])
        return (x + q[0], y + dy, z + q[2])

    # A stone footing, the walls, the gable ends.
    cube(f"{name}foot", (w + 0.15, 1.2, d + 0.15), p(0, -0.4, 0), "rock" if wall_kind == "daub" else "ashlar", ry=ry)
    cube(f"{name}w", (w, h, d), p(0, h / 2, 0), wall_kind, ry=ry)
    rise = d * 0.55 if roof == "thatch" else d * 0.42
    for s in (-1, 1):
        V = [(-d / 2, 0, 0), (d / 2, 0, 0), (0, rise, 0)]
        gable = Shape(np.array([[0.0, v[1], v[0]] for v in V] + [[0.0, v[1], v[0]] for v in V]) + np.array([[s * w / 2, 0, 0]] * 3 + [[s * (w / 2 - 0.12), 0, 0]] * 3), [(0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)], wall_kind)
        part(f"{name}g{s}", gable.moved(at(*p(0, h, 0)) @ rot("y", ry)), wall_kind, 0, "box", BIG, smooth=False, sharp=30)
    if frame and wall_kind == "daub":
        # The timbers: posts at the corners and between, a rail, braces.
        for s in (-1, 1):
            for fx in np.linspace(-w / 2, w / 2, 4):
                cube(f"{name}post{s}{fx:.1f}", (0.12, h, 0.06), p(fx, h / 2, s * (d / 2 + 0.02)), "log", ry=ry)
            cube(f"{name}rail{s}", (w, 0.12, 0.06), p(0, h * 0.55, s * (d / 2 + 0.02)), "log", ry=ry)
            cube(f"{name}brace{s}", (0.1, h * 0.75, 0.05), p(-w / 3 + 0.25, h * 0.5, s * (d / 2 + 0.025)), "log", ry=ry, rz=0.5)
    # Its door and windows toward the eye.
    cube(f"{name}door", (0.55, 1.05, 0.08), p(w * 0.18, 0.52, d / 2 + 0.03), "plank", ry=ry)
    for fx in (-w * 0.25,):
        cube(f"{name}win", (0.45, 0.4, 0.08), p(fx, h * 0.62, d / 2 + 0.03), "void", ry=ry)
    if roof == "thatch":
        # Thatch: thick, its eaves rounded over, its ridge capped.
        hw, hd = w / 2 + 0.35, d / 2 + 0.4
        V, F = [], []
        prof = [(-hd, -0.25), (-hd - 0.05, -0.05), (-hd + 0.1, 0.15), (0.0, rise + 0.3), (hd - 0.1, 0.15), (hd + 0.05, -0.05), (hd, -0.25), (hd - 0.35, -0.05), (0.0, rise - 0.05), (-hd + 0.35, -0.05)]
        n = len(prof)
        for xx in (-hw, hw):
            for zz, yy in prof:
                V.append((xx, yy, zz))
        for j in range(n):
            j2 = (j + 1) % n
            F.append((j, j2, n + j2, n + j))
        F.append(tuple(range(n))[::-1])
        F.append(tuple(range(n, 2 * n)))
        sh = Shape(np.array(V), F, "thatch").moved(at(*p(0, h, 0)) @ rot("y", ry))
        part(f"{name}roof", sh, "thatch", 0, plane_map(p(0, h, d / 2), R3 @ np.array([1.0, 0, 0]), (0, 1, -0.6)), 1.0, sharp=None)
        cube(f"{name}ridge", (w + 0.7, 0.18, 0.35), p(0, h + rise + 0.22, 0), "thatch", ry=ry)
    else:
        gable_roof(f"{name}roof", *p(0, h, 0), w, d, rise, roof, ry=ry)
    top = None
    if chimney:
        top = p(w * 0.3, h + rise + 0.7, 0)
        cube(f"{name}chim", (0.45, rise + 1.6, 0.45), p(w * 0.3, h + (rise + 1.6) / 2 - 0.2, 0), "rock" if wall_kind == "daub" else "brick", ry=ry)
    return top


def middle_ages(L):
    smoke, beacons = [], []
    # The castle on its hill.
    hx, hz = -24.0, -36.0
    hy = L.h(hx, hz)
    lump("hill", (hx, hy - 2.0, hz), (15.0, 7.0, 9.0), 7, "turf", amp=0.12, n=40, m=20)
    for j in range(7):
        a = R(0, 2 * math.pi)
        lump(f"crag{j}", (hx + math.cos(a) * R(6, 11), hy + R(0.5, 2.5), hz + math.sin(a) * R(3, 6) + 1.5), (R(1.2, 2.4), R(0.8, 1.8), R(1.0, 1.8)), 20 + j, "rock", amp=0.25)
    top = hy + 4.6
    pts = [(-6.0, -2.0), (-1.0, -4.0), (5.5, -2.5), (6.0, 2.0), (-1.0, 3.2), (-6.2, 1.8)]
    pts = [(hx + a, hz + b) for a, b in pts]
    for j in range(len(pts)):
        a, b = pts[j], pts[(j + 1) % len(pts)]
        wall(f"cw{j}", a, b, top, 3.2, 0.7)
    for j, (x, z) in enumerate(pts):
        tower_round(f"ct{j}", x, top, z, 1.1, 5.2 if j % 2 else 4.6, "ashlar", "slate", roof_h=2.6)
    # The keep: a tall square tower, its roof, turrets at its corners.
    kx, kz = hx + 0.5, hz - 0.6
    cube("keep", (4.0, 9.5 + 1.5, 3.6), (kx, top + 9.5 / 2 - 0.75, kz), "ashlar")
    merl("keepm", kx, top + 9.5, kz, 2.2)
    for sx in (-1, 1):
        for sz in (-1, 1):
            tower_round(f"kt{sx}{sz}", kx + sx * 1.9, top + 7.0, kz + sz * 1.7, 0.45, 3.2, "ashlar", "slate", roof_h=1.4)
    hip_cone("keeproof", kx, top + 9.5, kz, 2.6, 3.0, "slate", 4, turn=math.pi / 4)
    for j in range(4):
        cube(f"kwin{j}", (0.35, 0.9, 0.1), (kx - 1.0 + j * 0.7, top + 3.5 + (j % 2) * 3.0, kz + 1.82), "void")
    # The gatehouse toward the road, its arch dark.
    gx, gz = (pts[3][0] + pts[4][0]) / 2, (pts[3][1] + pts[4][1]) / 2
    cube("gate", (3.2, 5.2 + 1.5, 2.2), (gx, top + 1.85, gz), "ashlar", ry=-math.atan2(pts[4][1] - pts[3][1], pts[4][0] - pts[3][0]))
    cube("arch", (1.2, 2.0, 0.3), (gx, top + 1.0, gz + 1.0), "void")
    merl("gatem", gx, top + 5.0, gz, 1.4)
    # A banner on the keep.
    pole("bpole", (kx, top + 12.4, kz), (kx, top + 15.0, kz), 0.06, "log", 6)
    cube("banner", (1.4, 0.8, 0.04), (kx + 0.72, top + 14.4, kz), "canvas")
    # The road winding up.
    road = [(hx + 14, hy - 0.2, hz + 9), (hx + 10, hy + 0.9, hz + 7.5), (hx + 6, hy + 2.6, hz + 6.5), (hx + 1, hy + 3.8, hz + 5.2), (gx, top + 0.05, gz + 1.6)]
    rc = catmull(np.array(road), 30)
    V, Fc = [], []
    for i, c in enumerate(rc):
        d = norm(rc[min(i + 1, 29)] - rc[max(i - 1, 0)])
        sd = norm(np.cross(d, [0, 1.0, 0])) * 0.9
        V += [c - sd + [0, 0.25, 0], c + sd + [0, 0.25, 0], c + sd + [0, -0.3, 0], c - sd + [0, -0.3, 0]]
    for i in range(len(rc) - 1):
        a, b = 4 * i, 4 * (i + 1)
        Fc += [(a, a + 1, b + 1, b), (a + 1, a + 2, b + 2, b + 1), (a + 3, a, b, b + 3)]
    part("road", Shape(np.array(V), Fc, "path"), "path", 0, "box", 1.0, sharp=None)
    # The windmill on its rise: a tapering tower, a boat-shaped cap, sails on their stock (they turn).
    mx, mz = 21.0, -30.0
    my = L.h(mx, mz)
    lump("rise", (mx, my - 1.4, mz), (6.0, 2.4, 4.0), 9, "turf", amp=0.12, n=28, m=14)
    base = my + 0.6
    s = lathe([(2.2, -1.2), (2.15, 0.0), (1.4, 6.2), (1.45, 6.4)], 16, "daub").moved(at(mx, base, mz))
    part("mill", s, "daub", 0, cyl_map(mx, mz, 1.8), BIG, sharp=None)
    s = lathe([(1.65, 0.0), (1.55, 0.6), (0.9, 1.5), (0.2, 1.9), (0.0, 1.95)], 16, "thatch", sz=1.3).moved(at(mx, base + 6.3, mz))
    part("cap", s, "thatch", 0, cone_map(mx, mz, 1.6, base + 6.3, base + 8.2), 1.0, sharp=None)
    cube("milldoor", (0.8, 1.6, 0.1), (mx, base + 0.8, mz + 2.12), "plank", rx=0.13)
    for j, y in enumerate((2.6, 4.4)):
        cube(f"millwin{j}", (0.4, 0.55, 0.1), (mx + 0.3 * (j - 0.5), base + y, mz + 2.0 - y * 0.12), "void", rx=0.12)
    cube("gallery", (3.4, 0.12, 3.4), (mx, base + 3.2, mz), "plank", ry=0.785)
    hub = (mx, base + 7.0, mz + 1.9)
    pole("stock", (mx, base + 7.0, mz + 0.6), hub, 0.18, "log", 8, 0.9)
    for j in range(4):
        a = j * math.pi / 2 + 0.3
        d = np.array([math.cos(a), math.sin(a), 0.0])
        sd = np.array([-math.sin(a), math.cos(a), 0.0])
        h = np.asarray(hub) + [0, 0, 0.1]
        pole(f"whip{j}", h + d * 0.2, h + d * 6.0, 0.09, "log", 6, 0.6)
        sl = box((5.0, 1.15, 0.05), (0, 0, 0), "sail")
        m4 = at(*(h + d * 3.6 + sd * 0.65 + [0, 0, 0.05])) @ np.array([[d[0], sd[0], 0, 0], [d[1], sd[1], 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]])
        part(f"sail{j}", sl.moved(m4), "sail", 6, plane_map(h, d, sd), 1.0, smooth=False)
    # (Its whips and stock turn with the sails.)
    for p in M.PIECES:
        if p.part.name.startswith("whip") or p.part.name == "stock":
            set_lot(p, 6)
    # The cottages, a hayrick, wattle fences.
    tops = []
    for j, (x, z, w, d, h, ry) in enumerate([(-1.0, -22.0, 3.4, 2.4, 1.9, 0.1), (4.2, -24.5, 3.0, 2.2, 1.8, -0.2), (9.0, -22.6, 3.8, 2.5, 2.0, 0.15), (13.4, -25.6, 2.8, 2.1, 1.7, -0.1)]):
        t = cottage(f"cot{j}", x, z, w, d, h, ry, L)
        if t:
            tops.append(t)
    for t in tops[:2]:
        smoke.append([t[0], t[1] + 0.3, t[2], 1.3, "#c8c4be"])
    hx2, hz2 = 6.6, -21.0
    hy2 = L.h(hx2, hz2)
    part("rick", lathe([(1.0, 0.0), (1.05, 0.9), (0.85, 1.6), (0.0, 2.6)], 14, "thatch").moved(at(hx2, hy2 - 0.1, hz2)), "thatch", 0, cone_map(hx2, hz2, 1.0, hy2, hy2 + 2.6), 1.0, sharp=None)
    # (Low, in short runs with gaps: a garden's hurdles, not a wall.)
    for j in range(14):
        if j % 4 == 3:
            continue
        x = -3.0 + j * 1.2
        z = -20.0 + 0.3 * math.sin(j)
        y = L.h(x, z)
        pole(f"stake{j}", (x, y - 0.2, z), (x, y + 0.7, z), 0.035, "log", 5)
        if j % 4:
            cube(f"hurdle{j}", (1.2, 0.48, 0.05), (x - 0.6, y + 0.3, z - 0.15 * math.cos(j)), "wicker", ry=-0.25 * math.cos(j))
    return {"smoke": smoke, "beacons": beacons, "sails": list(hub)}


def set_lot(p, lot):
    p.lot = lot
    o = p.part.obj
    a = o.data.attributes["lot"]
    a.data.foreach_set("value", np.full(len(a.data), float(lot), dtype=np.float32))


def gunpowder(L):
    smoke, beacons = [], []
    # The village round its church.
    houses = [(-31.0, -30.0, 3.2, 2.6, 2.6, 0.1, "ochre"), (-27.2, -32.5, 3.6, 2.8, 3.2, -0.1, "whitewash"), (-18.6, -31.6, 3.0, 2.6, 2.8, 0.15, "rose"), (-15.0, -29.6, 3.4, 2.6, 2.4, -0.05, "daub"), (-11.2, -32.2, 3.2, 2.8, 3.0, 0.1, "ochre"), (-34.6, -33.2, 3.0, 2.4, 2.4, 0.3, "whitewash"), (-8.0, -29.0, 2.8, 2.4, 2.2, -0.2, "rose")]
    tops = []
    for j, (x, z, w, d, h, ry, k) in enumerate(houses):
        tops.append(cottage(f"h{j}", x, z, w, d, h, ry, L, roof="redtile" if j % 3 else "slate", wall_kind=k, frame=False))
    for t in tops[1:4:2]:
        smoke.append([t[0], t[1] + 0.3, t[2], 1.3, "#c9c4bc"])
    # The church: its nave, its tower with the belfry and a clock, the steeple of copper gone green, a cross.
    cx, cz = -22.5, -33.5
    cy = L.h(cx, cz)
    cube("nave", (7.0, 4.4 + 1.5, 4.0), (cx + 1.0, cy + 2.2 - 0.75, cz), "whitewash")
    gable_roof("naveroof", cx + 1.0, cy + 4.4, cz, 7.0, 4.0, 2.2, "slate")
    for s in (-1,):
        V = [(-2.0, 0), (2.0, 0), (0.0, 2.2)]
        gable = Shape(np.array([[0.0, v[1], v[0]] for v in V] + [[0.0, v[1], v[0]] for v in V]) + np.array([[4.5, 0, 0]] * 3 + [[4.3, 0, 0]] * 3), [(0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)], "whitewash")
        part("navegable", gable.moved(at(cx, cy + 4.4, cz)), "whitewash", 0, "box", BIG, smooth=False)
    for j in range(3):
        cube(f"nwin{j}", (0.55, 1.6, 0.1), (cx + 2.6 + j * 1.6 - 3.0, cy + 2.4, cz + 2.03), "void")
        hip_cone(f"nwa{j}", cx + 2.6 + j * 1.6 - 3.0, cy + 3.2, cz + 2.03, 0.28, 0.25, "whitewash", 8)
    tx = cx - 3.6
    cube("tower", (2.6, 9.0 + 1.5, 2.6), (tx, cy + 4.5 - 0.75, cz), "whitewash")
    cube("towerband", (2.8, 0.3, 2.8), (tx, cy + 6.8, cz), "ashlar")
    for j in range(2):
        cube(f"belfry{j}", (0.5, 1.2, 2.7), (tx - 0.55 + j * 1.1, cy + 7.8, cz), "void")
        cube(f"belfryf{j}", (2.7, 1.2, 0.5), (tx, cy + 7.8, cz - 0.55 + j * 1.1), "void")
    part("clock", lathe([(0.55, 0.0), (0.55, 0.06), (0.0, 0.08)], 20, "whitewash").moved(at(tx, cy + 5.6, cz + 1.31) @ rot("x", math.pi / 2)), "whitewash", 0, "box", 2.0, sharp=None)
    part("clockring", lathe([(0.6, 0.0), (0.6, 0.1), (0.5, 0.1), (0.5, 0.0)], 20, "gold").moved(at(tx, cy + 5.6, cz + 1.31) @ rot("x", math.pi / 2)), "gold", 0, "box", 1.0, sharp=None)
    for a, l in ((0.5, 0.35), (2.0, 0.45)):
        cube(f"hand{a}", (0.05, l, 0.03), (tx + math.sin(a) * l / 2, cy + 5.6 + math.cos(a) * l / 2, cz + 1.4), "black", rz=-a)
    hip_cone("spirebase", tx, cy + 9.0, cz, 1.9, 1.0, "copper", 4, turn=math.pi / 4)
    part("spire", lathe([(1.0, 0.0), (0.95, 0.6), (0.6, 1.2), (0.62, 1.6), (0.15, 4.6), (0.0, 5.2)], 8, "copper").moved(at(tx, cy + 9.6, cz)), "copper", 0, cone_map(tx, cz, 1.0, cy + 9.6, cy + 14.8), 1.0, sharp=None)
    pole("cross", (tx, cy + 14.6, cz), (tx, cy + 15.8, cz), 0.05, "gold", 6, 1.0)
    pole("crossbar", (tx - 0.35, cy + 15.4, cz), (tx + 0.35, cy + 15.4, cz), 0.04, "gold", 6, 1.0)
    # A churchyard wall.
    for j in range(5):
        a, b = (cx - 6.0 + j * 2.6, cz + 3.6), (cx - 3.4 + j * 2.6, cz + 3.6)
        y = L.h(a[0], a[1])
        wall(f"yard{j}", a, b, y, 0.8, 0.35, "ashlar", crenels=False)
    # The redoubt: a bank of earth faced with gabions round a ditch, guns in their embrasures, a palisade behind.
    rx, rz = 19.0, -25.0
    ry = L.h(rx, rz)
    out = [(-5.0, 2.2), (0.0, 4.2), (5.0, 2.2), (4.2, -2.5), (-4.2, -2.5)]
    inner = [(x * 0.72, z * 0.72) for x, z in out]
    V = [(rx + x, ry - 0.6, rz + z) for x, z in out] + [(rx + x * 0.9, ry + 1.6, rz + z * 0.9) for x, z in out] + [(rx + x, ry + 1.6, rz + z) for x, z in inner] + [(rx + x, ry + 0.3, rz + z) for x, z in inner]
    n = len(out)
    Fc = []
    for j in range(n):
        j2 = (j + 1) % n
        Fc += [(j, j2, n + j2, n + j), (n + j, n + j2, 2 * n + j2, 2 * n + j), (2 * n + j, 2 * n + j2, 3 * n + j2, 3 * n + j)]
    Fc.append(tuple(range(3 * n, 4 * n))[::-1])
    part("bank", Shape(np.array(V), Fc, "turf"), "turf", 0, "box", 1.0, sharp=None)
    for j in range(n):
        a, b = np.array(out[j]) * 0.9, np.array(out[(j + 1) % n]) * 0.9
        L_ = np.linalg.norm(b - a)
        for k in range(int(L_ / 0.75)):
            p = a + (b - a) * ((k + 0.5) / int(L_ / 0.75))
            if j in (0, 1) and k % 3 == 1:
                continue
            part(f"gab{j}{k}", lathe([(0.32, 0.0), (0.34, 0.45), (0.32, 0.9)], 10, "wicker").moved(at(rx + p[0], ry + 1.4, rz + p[1])), "wicker", 0, cyl_map(rx + p[0], rz + p[1], 0.33), 1.0, sharp=None)
    for j, (gx, gz) in enumerate([(-2.6, 2.4), (2.6, 2.4), (0.0, 3.3)]):
        x, z = rx + gx, rz + gz
        part(f"gun{j}", lathe([(0.0, 0.0), (0.2, 0.0), (0.2, 0.2), (0.15, 1.6), (0.17, 1.7), (0.0, 1.72)], 12, "iron").moved(at(x, ry + 1.75, z - 0.9) @ rot("x", math.pi / 2 - 0.08)), "iron", 0, "pca", 1.0, sharp=None)
        cube(f"gunc{j}", (0.5, 0.35, 1.0), (x, ry + 1.5, z - 1.3), "plank")
        for s in (-1, 1):
            part(f"gunw{j}{s}", lathe([(0.35, -0.04), (0.35, 0.04)], 12, "plank").moved(at(x + s * 0.3, ry + 1.4, z - 1.2) @ rot("z", math.pi / 2)), "plank", 0, "pca", 1.0, sharp=None)
        smoke.append([x, ry + 2.0, z + 0.4, 2.2, "#d8d2c6"])
    for j in range(16):
        a = math.pi * (0.1 + 0.8 * j / 15)
        x, z = rx + math.cos(a) * 4.6, rz - 2.6 - math.sin(a) * 1.2
        pole(f"pal{j}", (x, ry - 0.2, z), (x, ry + R(2.0, 2.4), z), 0.11, "log", 6, 0.6)
    pole("rflag", (rx, ry + 1.6, rz - 1.0), (rx, ry + 5.6, rz - 1.0), 0.06, "log", 6)
    cube("rflagc", (1.5, 0.9, 0.04), (rx + 0.78, ry + 5.1, rz - 1.0), "canvas")
    for j in range(4):
        part(f"keg{j}", lathe([(0.22, 0.0), (0.26, 0.25), (0.22, 0.5)], 10, "plank").moved(at(rx + R(-1.5, 1.5), ry + 0.3, rz + R(-1.0, 0.5))), "plank", 0, "pca", 1.0, sharp=None)
    # Powder smoke over the hills beyond.
    smoke += [[32.0, 3.0, -42.0, 6.0, "#bdb3a2"], [-42.0, 3.0, -44.0, 7.0, "#a9a092"], [6.0, 1.5, -30.0, 3.0, "#c9c0ae"]]
    return {"smoke": smoke, "beacons": beacons}


def lattice(name, a, b, w0, w1, kind="steel", bars=0.06, step=1.2, sides=4):
    """A lattice tower from a (its foot) to b (its top), its legs `w0` apart at the foot, `w1` at the top."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    H = np.linalg.norm(b - a)
    corners = [(1, 1), (-1, 1), (-1, -1), (1, -1)] if sides == 4 else [(math.cos(t), math.sin(t)) for t in (0, 2.094, 4.189)]
    legs = []
    for cx_, cz_ in corners:
        legs.append((a + [cx_ * w0 / 2, 0, cz_ * w0 / 2], b + [cx_ * w1 / 2, 0, cz_ * w1 / 2]))
        part(f"{name}l{len(legs)}", tube([legs[-1][0], legs[-1][1]], bars, bars * 0.8, n=5, paint=kind, samples=2), kind, 0, pca_map, 1.0, sharp=None)
    n = max(2, int(H / step))
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n
        for j in range(len(legs)):
            p0 = legs[j][0] + (legs[j][1] - legs[j][0]) * t0
            q1 = legs[(j + 1) % len(legs)][0] + (legs[(j + 1) % len(legs)][1] - legs[(j + 1) % len(legs)][0]) * t1
            q0 = legs[(j + 1) % len(legs)][0] + (legs[(j + 1) % len(legs)][1] - legs[(j + 1) % len(legs)][0]) * t0
            part(f"{name}b{i}{j}", tube([p0, q1], bars * 0.5, n=4, paint=kind, samples=2), kind, 0, pca_map, 1.0, sharp=None)
            part(f"{name}h{i}{j}", tube([p0, q0], bars * 0.5, n=4, paint=kind, samples=2), kind, 0, pca_map, 1.0, sharp=None)


def modern(L):
    smoke, beacons = [], []
    # The city's towers along the far hills: glass and concrete, set back as they rise, their roofs crowded.
    # (Tall in its middle, low toward its edges, gaps between, so the hills and the sky show through.)
    for j in range(13):
        x = -50 + j * 8.2 + R(-1.5, 1.5)
        z = -48 - R(0, 8)
        y = L.h(x, z) - 1.0
        tall = (6.5 + 15.0 * math.exp(-(((x - 4.0) / 24.0) ** 2)) + R(-2.0, 3.0)) * (1.2 if j in (6, 10) else 1.0)
        w, d = R(3.0, 4.6), R(3.0, 4.2)
        kind = "glassFacade" if rng.random() < 0.55 else "officeFacade"
        steps = 1 if tall < 13 else 2
        h0 = y
        for s in range(steps):
            hh = tall * (0.62 if steps == 2 and s == 0 else 0.38 if steps == 2 else 1.0)
            cube(f"tw{j}{s}", (w * (1 - 0.18 * s), hh, d * (1 - 0.18 * s)), (x, h0 + hh / 2, z), kind, k=1.0)
            cube(f"twc{j}{s}", (w * (1 - 0.18 * s) + 0.12, 0.25, d * (1 - 0.18 * s) + 0.12), (x, h0 + hh, z), "concrete")
            h0 += hh
        for k in range(int(R(1, 3))):
            cube(f"plant{j}{k}", (R(0.6, 1.4), R(0.4, 0.9), R(0.6, 1.2)), (x + R(-0.8, 0.8), h0 + 0.4, z + R(-0.6, 0.6)), "metal")
        if j in (6, 10):
            pole(f"spire{j}", (x, h0, z), (x, h0 + 5.0, z), 0.12, "steel", 6, 0.3)
            beacons.append([x, h0 + 5.1, z])
    # A factory: sheds with sawtooth roofs, two chimneys smoking.
    fx, fz = -12.0, -37.0
    fy = L.h(fx, fz)
    for j in range(4):
        cube(f"shed{j}", (2.2, 3.0 + 1.0, 7.0), (fx + j * 2.2, fy + 1.0, fz), "brick")
        V = [(-1.1, 0, -3.5), (1.1, 0, -3.5), (1.1, 1.4, -3.5), (-1.1, 0, 3.5), (1.1, 0, 3.5), (1.1, 1.4, 3.5)]
        saw = Shape(np.array(V) + [fx + j * 2.2, fy + 3.0, fz], [(0, 2, 1), (3, 4, 5), (0, 3, 5, 2), (1, 2, 5, 4), (0, 1, 4, 3)], "slate")
        part(f"saw{j}", saw, "slate", 0, "box", 1.0, smooth=False)
        cube(f"sawg{j}", (0.06, 1.1, 6.6), (fx + j * 2.2 + 1.06, fy + 3.7, fz), "glass")
    for j, (dx, h) in enumerate([(-2.2, 13.0), (9.0, 11.0)]):
        x = fx + dx
        part(f"stack{j}", lathe([(0.75, -1.0), (0.65, 0.0), (0.42, h), (0.5, h + 0.2), (0.5, h + 0.5), (0.38, h + 0.5)], 14, "brick", closed=(True, False)).moved(at(x, fy, fz - 1.5)), "brick", 0, cyl_map(x, fz - 1.5, 0.6), 1.0, sharp=None)
        smoke.append([x, fy + h + 0.6, fz - 1.5, 4.5, "#5a5656" if j else "#4c4a4a"])
    # Pylons marching over the hills, their wires sagging between.
    tops = []
    for j in range(6):
        x = -50 + j * 20.0
        z = -40.0 + (j % 2) * 1.5
        y = L.h(x, z) - 0.2
        H = 8.5
        lattice(f"py{j}", (x, y, z), (x, y + H, z), 1.6, 0.35, "steel", 0.05, 1.1)
        for arm_y, span in ((H * 0.78, 2.4), (H * 0.95, 1.6)):
            part(f"pyarm{j}{arm_y:.0f}", tube([(x - span, y + arm_y, z), (x + span, y + arm_y, z)], 0.07, n=4, paint="steel", samples=2), "steel", 0, pca_map, 1.0, sharp=None)
            for s in (-1, 1):
                part(f"ins{j}{arm_y:.0f}{s}", lathe([(0.08, 0.0), (0.12, 0.1), (0.08, 0.2), (0.12, 0.3), (0.08, 0.4), (0.0, 0.42)], 8, "glass").moved(at(x + s * span, y + arm_y - 0.45, z)), "glass", 0, "pca", 1.0, sharp=None)
        tops.append([(x + s * span, y + arm_y - 0.45, z) for arm_y, span in ((H * 0.78, 2.4), (H * 0.95, 1.6)) for s in (-1, 1)])
    for j in range(len(tops) - 1):
        for a, b in zip(tops[j], tops[j + 1]):
            a, b = np.array(a), np.array(b)
            mid = (a + b) / 2 - [0, 1.6, 0]
            part(f"wire{j}{a[0]:.0f}{a[1]:.0f}", tube([a, (a + mid) / 2 - [0, 0.5, 0], mid, (b + mid) / 2 - [0, 0.5, 0], b], 0.03, n=4, paint="black", samples=24), "black", 0, pca_map, 1.0, sharp=None)
    # The radio mast, red and white, guyed, its lights blinking.
    mx, mz = 29.0, -31.0
    my = L.h(mx, mz)
    H = 21.0
    lattice("mast", (mx, my, mz), (mx, my + H, mz), 0.9, 0.9, "mastPaint", 0.06, 1.0, sides=3)
    cube("mastbase", (2.4, 1.0, 2.4), (mx, my + 0.2, mz), "concrete")
    for k, h in enumerate((H * 0.4, H * 0.75)):
        for j in range(3):
            a = j * 2.094 + 0.5
            g = (mx + math.cos(a) * h * 0.55, L.h(mx + math.cos(a) * h * 0.55, mz + math.sin(a) * h * 0.4), mz + math.sin(a) * h * 0.4)
            part(f"guy{k}{j}", tube([(mx, my + h, mz), g], 0.025, n=4, paint="black", samples=2), "black", 0, pca_map, 1.0, sharp=None)
    beacons += [[mx, my + H + 0.3, mz], [mx, my + H * 0.5, mz]]
    cube("hut", (2.6, 2.0, 2.0), (mx - 3.0, my + 0.8, mz + 1.0), "concrete")
    return {"smoke": smoke, "beacons": beacons}


BUILD = {0: stone_age, 1: middle_ages, 2: gunpowder, 3: modern}


# ─────────────── the bake ───────────────
def unwrap(o, margin):
    """As fortlib's, but each piece's islands scaled by its `texel` before they are packed (the buildings, seen
    whole and near enough to read, get more of the picture than the broad slopes of a hill or a volcano)."""
    M.select([o], o)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0, area_weight=0.0, scale_to_bounds=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    me = o.data
    uv = np.empty(len(me.loops) * 2)
    me.uv_layers.active.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    lv = np.empty(len(me.loops), dtype=np.int64)
    me.loops.foreach_get("vertex_index", lv)
    tx = M.attr(o, "texel")[lv]
    # (Scaled about each face's own middle would tear islands apart: about each loop's island is wanted, so each
    # weight's loops are scaled about their own middle together; islands keep their shapes, and packing re-lays them.)
    for w in np.unique(np.round(tx, 3)):
        if abs(w - 1) < 1e-3:
            continue
        sel = np.abs(tx - w) < 1e-3
        c = uv[sel].mean(0)
        uv[sel] = c + (uv[sel] - c) * w
    uv = (uv - uv.min(0)) / max(float((uv.max(0) - uv.min(0)).max()), 1e-9) * 0.999
    me.uv_layers.active.data.foreach_set("uv", uv.reshape(-1))
    me.update()
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(udim_source="CLOSEST_UDIM", rotate=True, margin_method="FRACTION", margin=margin, shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")
    uv = np.empty(len(me.loops) * 2)
    me.uv_layers.active.data.foreach_get("uv", uv)
    assert uv.min() > -1e-3 and uv.max() < 1.001, (uv.min(), uv.max())


def build_scene(era, extras, land_obj):
    name, file = f"scen{era}", f"d{era}.glb"
    lows = [p for p in M.PIECES if p.role == "low"]
    low = M.join([p.part.obj for p in lows], name)
    me = low.data
    nrm = np.empty(len(me.polygons) * 3)
    me.polygons.foreach_get("normal", nrm)
    nrm = nrm.reshape(-1, 3)
    # Faces never seen: those turned well away from the eye (always far in front, at +z) and those facing down.
    unseen = (nrm[:, 1] > 0.82) | (nrm[:, 2] < -0.92)
    F.keep_faces(low, ~unseen)
    hi = low.copy()
    hi.data = low.data.copy()
    hi.name = name + "-hi"
    bpy.context.scene.collection.objects.link(hi)
    low.visible_camera = low.visible_diffuse = low.visible_glossy = low.visible_shadow = low.visible_transmission = low.visible_volume_scatter = False
    unwrap(low, 4.0 / TEX)
    bm = bpy.data.materials.new("bakem")
    bm.use_nodes = True
    nd = bm.node_tree.nodes.new("ShaderNodeTexImage")
    nd.name = "bake"
    low.data.materials.clear()
    low.data.materials.append(bm)
    low.data.polygons.foreach_set("material_index", np.zeros(len(low.data.polygons), dtype=np.int32))
    low.data.update()
    print("BAKING", name, len(low.data.polygons), "faces", flush=True)
    col, nrm_i, ao, rm, gl = M.new_image("col", TEX), M.new_image("nrm", TEX, True), M.new_image("ao", TEX, True), M.new_image("rm", TEX, True), M.new_image("glow", TEX)
    M.bake(low, [hi], col, "colour", 4)
    M.bake(low, [hi], rm, "rm", 2)
    M.bake(low, [hi], nrm_i, "normal", 4)
    glow_mode()
    node = bm.node_tree.nodes["bake"]
    node.image = gl
    bm.node_tree.nodes.active = node
    M.select([hi, low], low)
    bpy.ops.object.bake(type="EMIT")
    M.bake(low, [hi], ao, "ao", 1)
    bpy.context.scene.world.light_settings.distance = AO_REACH
    bpy.context.scene.cycles.samples = SAMPLES
    M.select([hi, low], low)
    bpy.ops.object.bake(type="AO")
    C, Nm, A, RM, GL = [M.pixels(x) for x in (col, nrm_i, ao, rm, gl)]
    final = np.clip(C[..., :3] * (0.4 + 0.6 * A[..., :1]), 0, 1)
    tex = os.path.join(WORK, "tex")
    os.makedirs(tex, exist_ok=True)
    M.save_png(final, os.path.join(tex, f"{name}.png"))
    M.save_png(Nm[..., :3], os.path.join(tex, f"{name}_n.png"))
    M.save_png(M.half(RM)[..., :3], os.path.join(tex, f"{name}_m.png"))
    if GL[..., :3].max() > 0.02:
        M.save_png(GL[..., :3], os.path.join(tex, f"{name}_e.png"))
        extras["glow"] = True
    P, N, U, T, vi = M.split_by_uv(low)
    lotv = np.round(M.attr(low, "lot")[vi]).astype(np.int64)
    C0 = M.sample(final, U)
    C0 = np.where(C0 <= 0.04045, C0 / 12.92, ((C0 + 0.055) / 1.055) ** 2.4)
    UV = np.stack([U[:, 0], 1 - U[:, 1]], 1)
    lt = lotv[T[:, 0]]
    prims = {}
    for lot in sorted(set(lt.tolist())):
        Tm = T[lt == lot]
        used = np.unique(Tm)
        remap = -np.ones(len(P), dtype=np.int64)
        remap[used] = np.arange(len(used))
        Pp = P[used].copy()
        if lot == 6:
            Pp -= np.asarray(extras["sails"])
        prims[f"l{lot}"] = {"P": Pp, "N": N[used], "U": UV[used], "J": np.zeros((len(used), 2), np.int64), "W": np.ones(len(used)), "A": np.ones(len(used)), "C0": C0[used], "T": remap[Tm]}
    size = M.write_glb(os.path.join(OUT, file), prims, {"bones": ["scene"], **extras})
    print(f"DONE {file}: {size} bytes, triangles { {k: len(d['T']) for k, d in prims.items()} }", flush=True)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(WORK, exist_ok=True)
    for era in WHICH:
        reset()
        M.PIECES.clear()
        M.MATS.clear()
        GLOW.clear()
        M.BONES[:] = ["base"]
        rng = np.random.default_rng(5 + era)
        L = Land()
        extras = BUILD[era](L)
        land_obj = L.occluder()
        build_scene(era, extras, land_obj)
