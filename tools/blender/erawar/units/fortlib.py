"""
What the bases of 시대 전쟁 are made with (see fort.py): the machines' pieces and bake (machine.py), with the stuffs a
building is made of (ashlar and brick laid in courses with their mortar, rough rock, bark, hide, board-marked concrete,
roof tiles, sacking, wicker, turf) and the bake split in two (what stands, and what lies about once it is broken, which
often stands where a whole part stood: each is baked from its own parts alone, then the two pictures are put together).
"""
import math, os, sys, json

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy, bmesh
import machine as M
from machine import G, srgb
from lib import Shape, lathe, loft, tube, box, ellipsoid, slab, rot, at, scale, g2b, b2g, norm, fbm, catmull  # noqa

TEX = int(os.environ.get("FORT_TEX", "2048"))
SAMPLES = int(os.environ.get("BAKE_SAMPLES", "32"))
AO_REACH = 0.7

# ─────────────── stuffs ───────────────

MINE = {
    "ashlar", "ashlarDark", "brick", "rock", "hide", "log", "logCharred", "concrete", "burlap", "wicker", "turf", "earth",
    "tiles", "teamTiles", "teamCloth", "teamPaint", "gold", "bone", "void", "lead", "plank", "rope", "ash", "flint",
    "net", "steelPaint", "rebar",
}
_orig = M.kind_material


def kind_material(kind):
    if kind not in MINE:
        return _orig(kind)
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
    aon.inputs["Distance"].default_value = 0.25
    crevice = g.ramp(aon.outputs["AO"], 0.9, 0.3)
    bev = g.node("ShaderNodeBevel", samples=8)
    bev.inputs["Radius"].default_value = 0.02
    edge = g.ramp(g.math("SUBTRACT", 1.0, g.vmath("DOT_PRODUCT", bev.outputs["Normal"], geo.outputs["Normal"])), 0.0, 0.06)
    # The surface's own coordinates (metres across it, up it): `grain`, set per piece (see `surface_map`).
    Mv = g.node("ShaderNodeAttribute", attribute_name="grain").outputs["Vector"]
    Ms = g.node("ShaderNodeSeparateXYZ")
    g.link(Mv, Ms.inputs[0])
    low = g.math("MULTIPLY", g.ramp(Z, 0.6, 0.0), g.ramp(g.noise(P, 3.0, 4), 0.3, 0.65))
    streakv = g.node("ShaderNodeMapping")
    g.link(P, streakv.inputs[0])
    streakv.inputs["Scale"].default_value = (9, 9, 0.7)
    streak = g.ramp(g.noise(streakv.outputs[0], 2.5, 4), 0.5, 0.8)
    height = g.math("MULTIPLY", g.noise(P, 60.0, 3), 0.1)
    rough, metal, depth = 0.85, 0.0, 0.004

    def courses(width, row, mortar, c1, c2, cm, bias=0.0, smooth=0.25):
        b = g.node("ShaderNodeTexBrick", offset=0.5, offset_frequency=2, squash=1.0, squash_frequency=2)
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
        f = g.math("MULTIPLY", g.math("ADD", g.math("MULTIPLY", up, 0.7), g.math("MULTIPLY", crevice, 0.5)), g.ramp(g.noise(P, 4.0, 5), 0.5, 0.7))
        f = g.math("MINIMUM", g.math("MULTIPLY", f, amount), 1.0)
        return g.mix(c, g.mix(g.rgb("#4b5a2a"), g.rgb("#6b7436"), g.noise(P, 30.0, 3)), f), f

    if kind in ("ashlar", "ashlarDark"):
        a, b2 = ("#a49d90", "#8a8478") if kind == "ashlar" else ("#7f7a71", "#68645d")
        c, mort = courses(0.52, 0.27, 0.016, g.rgb(a), g.rgb(b2), g.rgb("#b9b2a2"), 0.0, 0.35)
        # Each stone's own tone, its tooled face, lichen and moss, grime run down from the joints, edges knocked off.
        c = g.mix(c, g.rgb("#c2b9a6"), g.math("MULTIPLY", g.ramp(g.noise(Mv, 2.2, 4), 0.55, 0.85), 0.5))
        c = g.mix(c, g.rgb("#5e5a52"), g.math("MULTIPLY", g.ramp(g.noise(Mv, 9.0, 5), 0.6, 0.8), 0.35))
        c = g.mix(c, g.rgb("#3b3832"), g.math("MULTIPLY", streak, 0.35))
        c, mo = moss(c, 0.7)
        c = g.mix(c, g.rgb("#2f2b25"), g.math("MULTIPLY", crevice, 0.55))
        c = g.mix(c, g.rgb("#cfc7b4"), g.math("MULTIPLY", edge, 0.5))
        chisel = g.noise(Mv, 40.0, 4)
        height = g.math("ADD", g.math("MULTIPLY", g.math("SUBTRACT", 1.0, mort), 0.8), g.math("MULTIPLY", chisel, 0.25))
        height = g.math("ADD", height, g.math("MULTIPLY", g.noise(Mv, 6.0, 3), 0.25))
        rough = g.math("SUBTRACT", 0.9, g.math("MULTIPLY", mo, 0.1))
        depth = 0.012
    elif kind == "brick":
        c, mort = courses(0.24, 0.078, 0.01, g.rgb("#94462f"), g.rgb("#83402b"), g.rgb("#bdb09a"), 0.0, 0.2)
        # Fired dark and pale here and there, soot, salt bloom low down, the edges worn.
        c = g.mix(c, g.rgb("#5b2a1e"), g.math("MULTIPLY", g.ramp(g.noise(Mv, 7.0, 3), 0.62, 0.72), 0.7))
        c = g.mix(c, g.rgb("#b87050"), g.math("MULTIPLY", g.ramp(g.noise(Mv, 5.0, 3, 0.6, 2.0), 0.6, 0.75), 0.5))
        c = g.mix(c, g.rgb("#2c211b"), g.math("MULTIPLY", streak, 0.4))
        c = g.mix(c, g.rgb("#c9c0aa"), g.math("MULTIPLY", low, 0.35))
        c, mo = moss(c, 0.35)
        c = g.mix(c, g.rgb("#2a1a14"), g.math("MULTIPLY", crevice, 0.5))
        height = g.math("ADD", g.math("MULTIPLY", g.math("SUBTRACT", 1.0, mort), 0.8), g.math("MULTIPLY", g.noise(Mv, 50.0, 3), 0.2))
        rough, depth = 0.88, 0.008
    elif kind in ("rock", "flint"):
        vor = g.node("ShaderNodeTexVoronoi", feature="DISTANCE_TO_EDGE")
        g.link(g.vmath("ADD", P, g.vmath("SCALE", g.noise(P, 1.5, 3, out="Color"))), vor.inputs["Vector"])
        vor.inputs["Scale"].default_value = 1.3
        # (Cracks only here and there: the cells' edges where a slow noise lets them through.)
        crack = g.math("MULTIPLY", g.ramp(vor.outputs["Distance"], 0.025, 0.0), g.ramp(g.noise(P, 1.2, 2), 0.5, 0.6))
        strata = g.node("ShaderNodeTexWave", wave_type="BANDS", bands_direction="Z")
        g.link(P, strata.inputs["Vector"])
        strata.inputs["Scale"].default_value = 0.8
        strata.inputs["Distortion"].default_value = 3.0
        strata.inputs["Detail"].default_value = 3.0
        if kind == "rock":
            c = g.mix(g.rgb("#77705f"), g.rgb("#59534a"), g.math("MULTIPLY", g.ramp(strata.outputs["Fac"], 0.3, 0.8), 0.6))
            c = g.mix(c, g.rgb("#8f8775"), g.math("MULTIPLY", g.ramp(g.noise(P, 2.0, 5), 0.5, 0.75), 0.7))
            c = g.mix(c, g.rgb("#6a5640"), g.math("MULTIPLY", g.ramp(g.noise(P, 4.0, 4, 0.6, 1.0), 0.55, 0.7), 0.4))
            c = g.mix(c, g.rgb("#a39b88"), g.math("MULTIPLY", up, 0.35))
        else:
            c = g.mix(g.rgb("#4c4f55"), g.rgb("#2d2f34"), g.noise(P, 20.0, 4))
        c = g.mix(c, g.rgb("#3a342c"), g.math("MULTIPLY", streak, 0.3))
        c, mo = moss(c, 0.9)
        lichen = g.math("MULTIPLY", g.ramp(g.noise(P, 14.0, 4), 0.62, 0.66), 0.7)
        c = g.mix(c, g.rgb("#c8c39e"), lichen)
        c = g.mix(c, g.rgb("#26221c"), g.math("MAXIMUM", g.math("MULTIPLY", crack, 0.8), g.math("MULTIPLY", crevice, 0.6)))
        height = g.math("ADD", g.math("MULTIPLY", g.noise(P, 8.0, 6), 0.8), g.math("MULTIPLY", crack, -0.6))
        rough, depth = 0.9, 0.02
    elif kind == "hide":
        c = g.mix(g.rgb("#9a7348"), g.rgb("#7a5634"), g.noise(P, 3.0, 4))
        c = g.mix(c, g.rgb("#b8946a"), g.math("MULTIPLY", g.ramp(g.noise(P, 9.0, 4), 0.55, 0.75), 0.5))
        c = g.mix(c, g.rgb("#4a3420"), g.math("MULTIPLY", g.math("ADD", crevice, streak), 0.4))
        c = g.mix(c, g.rgb("#3a2a1a"), g.math("MULTIPLY", low, 0.4))
        height = g.math("ADD", g.math("MULTIPLY", g.noise(P, 18.0, 5), 0.6), g.math("MULTIPLY", g.noise(P, 120.0, 2), 0.2))
        rough, depth = 0.78, 0.004
    elif kind in ("log", "logCharred"):
        gr = Mv
        bark = g.node("ShaderNodeMapping")
        g.link(gr, bark.inputs[0])
        bark.inputs["Scale"].default_value = (0.4, 14.0, 14.0)
        ridges = g.noise(bark.outputs[0], 3.0, 6, 0.6, 1.5)
        c = g.mix(g.rgb("#5a4532"), g.rgb("#2e241a"), g.ramp(ridges, 0.35, 0.7))
        c = g.mix(c, g.rgb("#7d6e5b"), g.math("MULTIPLY", g.ramp(g.noise(P, 6.0, 3), 0.55, 0.8), 0.4))
        c, mo = moss(c, 0.5)
        if kind == "logCharred":
            c = g.mix(c, g.rgb("#16120f"), g.ramp(g.noise(P, 4.0, 3), 0.35, 0.6))
        c = g.mix(c, g.rgb("#1c150f"), g.math("MULTIPLY", crevice, 0.6))
        height = g.math("MULTIPLY", ridges, 1.0)
        rough, depth = 0.9, 0.01
    elif kind == "plank":
        gr = Mv
        wave = g.node("ShaderNodeTexWave", wave_type="BANDS", bands_direction="X")
        g.link(gr, wave.inputs["Vector"])
        wave.inputs["Scale"].default_value = 6.0
        wave.inputs["Distortion"].default_value = 5.0
        wave.inputs["Detail"].default_value = 3.0
        c = g.mix(g.rgb("#86603a"), g.rgb("#55391f"), g.ramp(wave.outputs["Fac"], 0.3, 0.9))
        c = g.mix(c, g.rgb("#8d8575"), g.math("MULTIPLY", g.ramp(g.noise(P, 3.0, 3), 0.45, 0.75), 0.45))
        c = g.mix(c, g.rgb("#2a1d12"), g.math("MULTIPLY", g.math("ADD", crevice, g.math("MULTIPLY", streak, 0.5)), 0.5))
        c = g.mix(c, g.rgb("#b28b5c"), g.math("MULTIPLY", edge, 0.5))
        height = g.math("ADD", g.math("MULTIPLY", wave.outputs["Fac"], 0.5), g.math("MULTIPLY", g.noise(P, 80.0, 2), 0.2))
        rough, depth = 0.82, 0.003
    elif kind == "concrete":
        # Cast in boarded forms: the boards' marks in courses, the tie holes in a grid, rain streaks, stains, chips.
        c = g.mix(g.rgb("#a8a59b"), g.rgb("#8f8c82"), g.noise(P, 4.0, 5))
        boardv = g.node("ShaderNodeMapping")
        g.link(Mv, boardv.inputs[0])
        boardv.inputs["Scale"].default_value = (0.6, 1.0, 1.0)
        b = g.node("ShaderNodeTexBrick", offset=0.0, offset_frequency=1)
        g.link(Mv, b.inputs["Vector"])
        g.inp(b, "Color1", g.rgb("#a19e94"))
        g.inp(b, "Color2", g.rgb("#97948a"))
        g.inp(b, "Mortar", g.rgb("#77746b"))
        b.inputs["Scale"].default_value = 1.0
        b.inputs["Mortar Size"].default_value = 0.004
        b.inputs["Brick Width"].default_value = 2.4
        b.inputs["Row Height"].default_value = 0.15
        c = g.mix(c, b.outputs["Color"], 0.5)
        ties = g.node("ShaderNodeTexBrick", offset=0.0, offset_frequency=1)
        g.link(Mv, ties.inputs["Vector"])
        ties.inputs["Scale"].default_value = 1.0
        ties.inputs["Mortar Size"].default_value = 0.0
        ties.inputs["Brick Width"].default_value = 0.6
        ties.inputs["Row Height"].default_value = 0.6
        # (A tie hole where a grid of dots falls: from the distance to each cell's middle.)
        cell = g.node("ShaderNodeVectorMath", operation="FRACTION")
        sc = g.vmath("SCALE", Mv)
        sc.node.inputs["Scale"].default_value = 1 / 0.6
        g.link(sc, cell.inputs[0])
        dot = g.ramp(g.vmath("LENGTH", g.vmath("SUBTRACT", cell.outputs[0], (0.5, 0.5, 0.0))), 0.05, 0.03)
        c = g.mix(c, g.rgb("#4a4842"), g.math("MULTIPLY", dot, 0.8))
        c = g.mix(c, g.rgb("#55524a"), g.math("MULTIPLY", streak, 0.6))
        c = g.mix(c, g.rgb("#6d6a5e"), g.math("MULTIPLY", g.ramp(g.noise(P, 1.5, 3), 0.55, 0.8), 0.4))
        c, mo = moss(c, 0.4)
        c = g.mix(c, g.rgb("#3a3833"), g.math("MULTIPLY", crevice, 0.5))
        chip = g.math("MULTIPLY", edge, g.ramp(g.noise(P, 18.0, 3), 0.45, 0.6))
        c = g.mix(c, g.rgb("#c4c1b6"), chip)
        height = g.math("ADD", g.math("MULTIPLY", g.math("SUBTRACT", 1.0, b.outputs["Fac"]), 0.4), g.math("MULTIPLY", g.noise(P, 90.0, 3), 0.25))
        height = g.math("SUBTRACT", height, g.math("ADD", g.math("MULTIPLY", dot, 0.8), g.math("MULTIPLY", chip, 0.6)))
        rough, depth = 0.9, 0.006
    elif kind in ("burlap", "net"):
        base, dark = ("#a8916a", "#7c6a4b") if kind == "burlap" else ("#5d6440", "#3c4229")
        c = g.mix(g.rgb(base), g.rgb(dark), g.noise(P, 6.0, 4))
        weave = g.node("ShaderNodeTexWave", wave_type="BANDS", bands_direction="X")
        g.link(P, weave.inputs["Vector"])
        weave.inputs["Scale"].default_value = 180
        weave2 = g.node("ShaderNodeTexWave", wave_type="BANDS", bands_direction="Y")
        g.link(P, weave2.inputs["Vector"])
        weave2.inputs["Scale"].default_value = 180
        w = g.math("MULTIPLY", weave.outputs["Fac"], weave2.outputs["Fac"])
        if kind == "net":
            c = g.mix(c, g.rgb("#6d5a3a"), g.ramp(g.noise(P, 8.0, 2), 0.55, 0.6))
            c = g.mix(c, g.rgb("#2e3320"), g.ramp(g.noise(P, 11.0, 2), 0.6, 0.65))
        c = g.mix(c, g.rgb("#3b3226"), g.math("MULTIPLY", crevice, 0.65))
        c = g.mix(c, g.rgb("#6a5e48"), g.math("MULTIPLY", low, 0.5))
        height = g.math("ADD", g.math("MULTIPLY", w, 0.4), g.math("MULTIPLY", g.noise(P, 10.0, 4), 0.6))
        rough, depth = 0.95, 0.004
    elif kind == "wicker":
        weave = g.node("ShaderNodeTexWave", wave_type="BANDS", bands_direction="Z")
        g.link(P, weave.inputs["Vector"])
        weave.inputs["Scale"].default_value = 40
        weave.inputs["Distortion"].default_value = 1.5
        c = g.mix(g.rgb("#8e7448"), g.rgb("#5d4628"), weave.outputs["Fac"])
        c = g.mix(c, g.rgb("#2c2014"), g.math("MULTIPLY", crevice, 0.6))
        height = weave.outputs["Fac"]
        rough, depth = 0.88, 0.008
    elif kind in ("turf", "earth"):
        soil = g.mix(g.rgb("#6b553b"), g.rgb("#4c3b28"), g.noise(P, 8.0, 5))
        grass = g.mix(g.rgb("#5d7d34"), g.rgb("#46642a"), g.noise(P, 12.0, 5))
        if kind == "turf":
            c = g.mix(soil, grass, g.math("MULTIPLY", g.ramp(Ns.outputs["Z"], 0.2, 0.6), g.ramp(g.noise(P, 5.0, 4), 0.3, 0.45)))
        else:
            c = soil
        c = g.mix(c, g.rgb("#2a2117"), g.math("MULTIPLY", crevice, 0.5))
        height = g.math("MULTIPLY", g.noise(P, 30.0, 6), 1.0)
        rough, depth = 0.95, 0.01
    elif kind in ("tiles", "teamTiles"):
        # Roof tiles in rows down the slope (a pale ground for the side's colour, multiplied in the game).
        cA, cB, cM = ("#e2ddd6", "#c9c3ba", "#5a554e") if kind == "teamTiles" else ("#6e6a66", "#5a5753", "#2d2b29")
        c, joint = courses(0.22, 0.16, 0.018, g.rgb(cA), g.rgb(cB), g.rgb(cM), 0.0, 0.1)
        rowf = g.node("ShaderNodeMath", operation="FRACT")
        g.link(g.math("DIVIDE", Ms.outputs["Y"], 0.16), rowf.inputs[0])
        lap = g.ramp(rowf.outputs[0], 0.0, 1.0)
        c = g.mix(c, g.rgb("#4c4842"), g.math("MULTIPLY", g.math("SUBTRACT", 1.0, lap), 0.35))
        c = g.mix(c, g.rgb("#4e5a30"), g.math("MULTIPLY", g.math("MULTIPLY", crevice, g.ramp(g.noise(P, 5.0, 4), 0.5, 0.7)), 0.6))
        c = g.mix(c, g.rgb("#3a3631"), g.math("MULTIPLY", streak, 0.25))
        height = g.math("ADD", g.math("MULTIPLY", lap, 0.7), g.math("MULTIPLY", g.math("SUBTRACT", 1.0, joint), 0.4))
        rough, depth = 0.7, 0.01
    elif kind == "teamCloth":
        weave = g.node("ShaderNodeTexWave", wave_type="BANDS", bands_direction="X")
        g.link(P, weave.inputs["Vector"])
        weave.inputs["Scale"].default_value = 220
        c = g.mix(g.rgb("#efeae2"), g.rgb("#d4cfc6"), g.noise(P, 6.0, 4))
        c = g.mix(c, g.rgb("#6f6a62"), g.math("MULTIPLY", g.math("ADD", crevice, streak), 0.35))
        height = g.math("ADD", g.math("MULTIPLY", weave.outputs["Fac"], 0.3), g.math("MULTIPLY", g.noise(P, 8.0, 3), 0.4))
        rough, depth = 0.9, 0.002
    elif kind == "teamPaint":
        # Paint on carved wood, rubbed through to the wood at the edges.
        c = g.mix(g.rgb("#ece6dc"), g.rgb("#cfc8bc"), g.noise(P, 8.0, 4))
        c = g.mix(c, g.rgb("#6a543c"), g.math("MULTIPLY", edge, g.ramp(g.noise(P, 20.0, 3), 0.4, 0.6)))
        c = g.mix(c, g.rgb("#55504a"), g.math("MULTIPLY", crevice, 0.5))
        height = g.math("MULTIPLY", g.noise(P, 40.0, 3), 0.3)
        rough, depth = 0.7, 0.002
    elif kind == "gold":
        c = g.mix(g.rgb("#b8862c"), g.rgb("#e2b85a"), g.math("MULTIPLY", edge, 0.9))
        c = g.mix(c, g.rgb("#5a4218"), g.math("MULTIPLY", crevice, 0.6))
        rough, metal = 0.35, 0.95
    elif kind == "lead":
        c = g.mix(g.rgb("#6e7377"), g.rgb("#8b9195"), g.noise(P, 6.0, 4))
        c = g.mix(c, g.rgb("#c9d0cf"), g.math("MULTIPLY", g.ramp(g.noise(P, 12.0, 4), 0.6, 0.75), 0.5))
        c = g.mix(c, g.rgb("#33373a"), g.math("MULTIPLY", crevice, 0.5))
        rough, metal = 0.6, 0.6
    elif kind == "bone":
        c = g.mix(g.rgb("#e8dcc0"), g.rgb("#c9b994"), g.noise(P, 10.0, 4))
        c = g.mix(c, g.rgb("#6a5a40"), g.math("MULTIPLY", crevice, 0.6))
        height = g.math("MULTIPLY", g.noise(P, 60.0, 3), 0.3)
        rough, depth = 0.6, 0.002
    elif kind == "void":
        c = g.mix(g.rgb("#0d0b09"), g.rgb("#1d1a16"), g.noise(P, 6.0, 3))
        rough = 0.95
    elif kind == "ash":
        c = g.mix(g.rgb("#3a3733"), g.rgb("#7c766c"), g.noise(P, 14.0, 4))
        c = g.mix(c, g.rgb("#171412"), g.ramp(g.noise(P, 6.0, 3), 0.55, 0.7))
        height = g.noise(P, 30.0, 4)
        rough, depth = 0.98, 0.006
    elif kind == "rope":
        tw = g.node("ShaderNodeTexWave", wave_type="BANDS", bands_direction="DIAGONAL")
        g.link(Mv, tw.inputs["Vector"])
        tw.inputs["Scale"].default_value = 30
        c = g.mix(g.rgb("#b39668"), g.rgb("#7c6542"), tw.outputs["Fac"])
        c = g.mix(c, g.rgb("#3e3020"), g.math("MULTIPLY", crevice, 0.5))
        height = tw.outputs["Fac"]
        rough, depth = 0.9, 0.003
    elif kind == "steelPaint":
        c = g.mix(g.rgb("#4a5034"), g.rgb("#3c4229"), g.noise(P, 8.0, 4))
        chip = g.math("MULTIPLY", edge, g.ramp(g.noise(P, 30.0, 3), 0.42, 0.55))
        rust = g.math("MULTIPLY", g.math("ADD", crevice, streak), g.ramp(g.noise(P, 12.0, 4), 0.5, 0.65))
        c = g.mix(c, g.rgb("#6b3d22"), g.math("MINIMUM", rust, 1.0))
        c = g.mix(c, g.rgb("#77786f"), chip)
        c = g.mix(c, g.rgb("#22241b"), g.math("MULTIPLY", crevice, 0.5))
        rough = g.math("ADD", 0.55, g.math("MULTIPLY", rust, 0.35))
        metal = g.math("MULTIPLY", chip, 0.8)
    elif kind == "rebar":
        c = g.mix(g.rgb("#5c3420"), g.rgb("#3b2618"), g.noise(P, 40.0, 3))
        rough, metal = 0.8, 0.4
    else:
        c = g.rgb("#ff00ff")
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
    g.link(bsdf.outputs[0], out.inputs["Surface"])
    return m


M.kind_material = kind_material

# ─────────────── pieces ───────────────

# What each lot is: 0 stands always, 2 falls when it breaks, 3 falls when it is ablaze, 4 lies about once it is
# broken, 5 once it is ablaze, 6 turns (the radar's dish, in its own frame).
LYING = (4, 5)
FORTS = []


def box_map(P, N):
    """A surface's coordinates by its facing: across and up a wall, across a floor (metres)."""
    a = np.abs(N)
    top = a[:, 1] > np.maximum(a[:, 0], a[:, 2])
    side = (~top) & (a[:, 0] >= a[:, 2])
    u = np.where(top, P[:, 0], np.where(side, P[:, 2], P[:, 0]))
    v = np.where(top, P[:, 2], P[:, 1])
    return np.stack([u + 13.7, v + 7.3, np.zeros(len(P))], 1)


def cyl_map(cx, cz, r):
    def f(P, N):
        a = np.arctan2(P[:, 2] - cz, P[:, 0] - cx)
        return np.stack([a * r + 13.7, P[:, 1] + 7.3, np.zeros(len(P))], 1)

    return f


def cone_map(cx, cz, r, y0, y1):
    """Down a cone's slope (rows of tiles) and round it."""
    slant = math.hypot(r, y1 - y0)

    def f(P, N):
        a = np.arctan2(P[:, 2] - cz, P[:, 0] - cx)
        return np.stack([a * r, (y1 - P[:, 1]) / (y1 - y0) * slant, np.zeros(len(P))], 1)

    return f


def plane_map(origin, u, v):
    """Along two directions from a point (a roof's slope, a banner)."""
    o, u, v = np.asarray(origin, float), norm(np.asarray(u, float)), norm(np.asarray(v, float))

    def f(P, N):
        d = P - o
        return np.stack([d @ u, d @ v, np.zeros(len(P))], 1)

    return f


def piece(name, shape, kind, lot=0, team=False, bevel=None, segments=2, sharp=40, mapping=None, smooth=True, subdiv=0, detail=False):
    """A part of a base: its stuff, its lot (when it falls), the side's colour or not, and its surface's coordinates."""
    p = M.Piece(name, shape, kind, "base", role="detail" if detail else "low", bevel=bevel, segments=segments, sharp=sharp, smooth=smooth, subdiv=subdiv)
    p.lot, p.team = lot, team
    o = p.part.obj
    P, N = p.part.points(), p.part.normals()
    if mapping is not None:
        Gv = mapping(P, N)
        o.data.attributes["grain"].data.foreach_set("vector", np.asarray(Gv, dtype=np.float32).reshape(-1))
    for nm, val in (("lot", lot), ("team", 1.0 if team else 0.0)):
        a = o.data.attributes.get(nm) or o.data.attributes.new(nm, "FLOAT", "POINT")
        a.data.foreach_set("value", np.full(len(P), val, dtype=np.float32))
    return p


def blk(name, size, centre, kind, lot=0, team=False, bevel=0.015, ry=0.0, rz=0.0, rx=0.0, mapping="box", segments=2):
    m = at(*centre) @ rot("y", ry) @ rot("z", rz) @ rot("x", rx)
    s = box(size, (0, 0, 0), kind).moved(m)
    return piece(name, s, kind, lot, team, bevel=bevel, segments=segments, mapping=box_map if mapping == "box" else mapping)


def rough_stone(centre, r, seed, n=18, m=12, amp=0.22, kind="rock"):
    """A lumpy stone or rock: an ellipsoid pushed in and out by noise."""
    s = ellipsoid(r, (0, 0, 0), kind, n=n, m=m)
    d = s.v / np.asarray(r)
    k = fbm(s.v * (2.2 / max(r)) + seed * 3.1, 4, seed)
    s.v = s.v * (1 + amp * k)[:, None]
    s.v[:, 1] = np.maximum(s.v[:, 1], -r[1] * 0.85)
    return s.moved(at(*centre))


def log_shape(a, b, r, n=10, kind="log", taper=0.85):
    """A round log from a to b (its ends cut square)."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    L = np.linalg.norm(b - a)
    s = lathe([(r * 0.92, 0.0), (r, 0.01), (r * (1 + taper) / 2, L / 2), (r * taper, L - 0.01), (r * taper * 0.92, L)], n, kind)
    return s.moved(align(a, b))


def align(a, b):
    """A matrix taking +y from the origin onto the segment a→b."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = norm(b - a)
    y = np.array([0, 1.0, 0])
    v = np.cross(y, d)
    m = np.eye(4)
    if np.linalg.norm(v) < 1e-8:
        if d[1] < 0:
            m = rot("x", math.pi)
    else:
        ang = math.acos(np.clip(np.dot(y, d), -1, 1))
        v = norm(v)
        K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
        m[:3, :3] = np.eye(3) + math.sin(ang) * K + (1 - math.cos(ang)) * K @ K
    return at(*a) @ m


def pca_map(P, N):
    return M.pca_frame(P)


def logp(name, a, b, r, lot=0, kind="log", n=10, taper=0.85):
    return piece(name, log_shape(a, b, r, n, kind, taper), kind, lot, mapping=pca_map, sharp=None)


# ─────────────── the bake ───────────────


def unwrap(o, margin):
    """Smart-projected (a chamfer kept with its face), packed tight with a margin a few pixels wide."""
    M.select([o], o)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0, area_weight=0.0, scale_to_bounds=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    # (Islands scaled up spill out of the square; packed as they lie, each would be packed into the tile it lies in.
    # Brought back inside it first, so that all are packed into one picture.)
    bpy.ops.object.mode_set(mode="OBJECT")
    uv = np.empty(len(o.data.loops) * 2)
    o.data.uv_layers.active.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    uv = (uv - uv.min(0)) / max(float((uv.max(0) - uv.min(0)).max()), 1e-9) * 0.999
    o.data.uv_layers.active.data.foreach_set("uv", uv.reshape(-1))
    o.data.update()
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(udim_source="CLOSEST_UDIM", rotate=True, margin_method="FRACTION", margin=margin, shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")
    uv = np.empty(len(o.data.loops) * 2)
    o.data.uv_layers.active.data.foreach_get("uv", uv)
    assert uv.min() > -1e-3 and uv.max() < 1.001, (uv.min(), uv.max())


def uv_triangles(o, mask_faces):
    me = o.data
    me.calc_loop_triangles()
    uv = np.empty(len(me.loops) * 2)
    me.uv_layers.active.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    tl = np.empty(len(me.loop_triangles) * 3, dtype=np.int64)
    me.loop_triangles.foreach_get("loops", tl)
    tp = np.empty(len(me.loop_triangles), dtype=np.int64)
    me.loop_triangles.foreach_get("polygon_index", tp)
    keep = mask_faces[tp]
    return uv[tl.reshape(-1, 3)][keep]


def lying_mask(low, lying, size, grow=7):
    """Where the lying parts' faces lie in the picture (rasterised from their uvs, grown past the bake's margin)."""
    tris = uv_triangles(low, lying) * size
    out = np.zeros((size, size), dtype=bool)
    for t in tris:
        x0, y0 = np.floor(t.min(0)).astype(int)
        x1, y1 = np.ceil(t.max(0)).astype(int)
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, size - 1), min(y1, size - 1)
        if x1 < x0 or y1 < y0:
            continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        (ax, ay), (bx, by), (cx, cy) = t
        d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(d) < 1e-12:
            continue
        l1 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / d
        l2 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / d
        inside = (l1 >= -0.02) & (l2 >= -0.02) & (1 - l1 - l2 >= -0.02)
        out[y0 : y1 + 1, x0 : x1 + 1] |= inside
    for _ in range(grow):
        g = out.copy()
        g[1:, :] |= out[:-1, :]
        g[:-1, :] |= out[1:, :]
        g[:, 1:] |= out[:, :-1]
        g[:, :-1] |= out[:, 1:]
        out = g
    print("MASK", float(out.mean()), flush=True)
    # (Rows from the bottom, as Blender's pixels are.)
    return out.astype(np.float32)[..., None]


def face_attr(o, name):
    me = o.data
    a = me.attributes[name]
    v = np.empty(len(a.data), dtype=np.float32)
    a.data.foreach_get("value", v)
    pv = np.empty(sum(len(p.vertices) for p in me.polygons), dtype=np.int64)
    me.polygons.foreach_get("vertices", pv)
    starts = np.empty(len(me.polygons), dtype=np.int64)
    me.polygons.foreach_get("loop_start", starts)
    return v[pv[starts]]


def keep_faces(o, keep):
    """Deletes the faces not kept."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.faces.ensure_lookup_table()
    gone = [f for f in bm.faces if not keep[f.index]]
    bmesh.ops.delete(bm, geom=gone, context="FACES")
    bm.to_mesh(o.data)
    bm.free()
    o.data.update()


def ground_plane():
    me = bpy.data.meshes.new("aoground")
    me.from_pydata([(-30, -30, 0), (30, -30, 0), (30, 30, 0), (-30, 30, 0)], [], [(0, 1, 2, 3)])
    o = bpy.data.objects.new("aoground", me)
    bpy.context.scene.collection.objects.link(o)
    mat = bpy.data.materials.new("aogroundm")
    mat.use_nodes = True
    me.materials.append(mat)
    return o


def build_fort(name, file, extras, out_dir, work_dir, pivot=None):
    """The pieces made into the base's shape, its picture baked (what stands and what lies apart), and the GLB."""
    lows = [p for p in M.PIECES if p.role == "low"]
    details = [p for p in M.PIECES if p.role == "detail"]
    low = M.join([p.part.obj for p in lows], name)
    # Faces never seen are dropped (their room in the picture goes to the rest): those facing straight away from the
    # eye (which is always at +z, whatever side the base is on) and those lying on the ground.
    me = low.data
    nrm = np.empty(len(me.polygons) * 3)
    me.polygons.foreach_get("normal", nrm)
    nrm = nrm.reshape(-1, 3)
    cen = np.empty(len(me.polygons) * 3)
    me.polygons.foreach_get("center", cen)
    cen = cen.reshape(-1, 3)
    unseen = (nrm[:, 1] > 0.9) | ((nrm[:, 2] < -0.9) & (cen[:, 2] < 0.08))
    keep_faces(low, ~unseen)
    lotf = face_attr(low, "lot")
    lying = np.isin(np.round(lotf), LYING)
    his = {}
    for grp, keep in (("stand", ~lying), ("lie", lying)):
        h = low.copy()
        h.data = low.data.copy()
        h.name = f"{name}-{grp}"
        bpy.context.scene.collection.objects.link(h)
        keep_faces(h, keep)
        his[grp] = h
    low.visible_camera = low.visible_diffuse = low.visible_glossy = low.visible_shadow = low.visible_transmission = low.visible_volume_scatter = False
    unwrap(low, 5.0 / TEX)
    bm = bpy.data.materials.new("bakem")
    bm.use_nodes = True
    nd = bm.node_tree.nodes.new("ShaderNodeTexImage")
    nd.name = "bake"
    low.data.materials.clear()
    low.data.materials.append(bm)
    # (Every face on that one slot: the pieces' own slots are gone.)
    low.data.polygons.foreach_set("material_index", np.zeros(len(low.data.polygons), dtype=np.int32))
    low.data.update()
    ground = ground_plane()
    det = {"stand": [p.part.obj for p in details if p.lot not in LYING], "lie": [p.part.obj for p in details if p.lot in LYING]}
    print("BAKING", name, len(low.data.polygons), "faces", flush=True)
    world = bpy.data.worlds.get("sky") or bpy.data.worlds.new("sky")
    pics = {}
    for grp in ("stand", "lie"):
        if grp == "lie" and not lying.any():
            continue
        # Only this group's parts seen (and the ground, for the shade where they meet it).
        for g2, h in his.items():
            h.hide_render = g2 != grp
            for o in det[g2]:
                o.hide_render = g2 != grp
        highs = [his[grp]] + det[grp]
        col, nrm, ao, rm = M.new_image(f"col{grp}", TEX), M.new_image(f"nrm{grp}", TEX, True), M.new_image(f"ao{grp}", TEX, True), M.new_image(f"rm{grp}", TEX, True)
        M.bake(low, highs, col, "colour", 4)
        M.bake(low, highs, rm, "rm", 2)
        M.bake(low, highs, nrm, "normal", 4)
        M.bake(low, highs, ao, "ao", 1)
        # (The machines' shade reaches 0.3 m; a building's corners and the ground under it want more.)
        bpy.context.scene.world.light_settings.distance = AO_REACH
        bpy.context.scene.cycles.samples = SAMPLES
        M.select(highs + [low], low)
        bpy.ops.object.bake(type="AO")
        pics[grp] = [M.pixels(x) for x in (col, nrm, ao, rm)]
    if "lie" in pics:
        mask = lying_mask(low, lying, TEX)
        C, Nm, A, RM = [a * (1 - mask) + b * mask for a, b in zip(pics["stand"], pics["lie"])]
    else:
        C, Nm, A, RM = pics["stand"]
    final = np.clip(C[..., :3] * (0.38 + 0.62 * A[..., :1]), 0, 1)
    tex = os.path.join(work_dir, "tex")
    os.makedirs(tex, exist_ok=True)
    M.save_png(final, os.path.join(tex, f"{name}.png"))
    M.save_png(Nm[..., :3], os.path.join(tex, f"{name}_n.png"))
    M.save_png(M.half(RM)[..., :3], os.path.join(tex, f"{name}_m.png"))
    # The GLB: a primitive per lot (and the side's colour apart).
    P, N, U, T, vi = M.split_by_uv(low)
    lotv = np.round(M.attr(low, "lot")[vi]).astype(np.int64)
    teamv = np.round(M.attr(low, "team")[vi]).astype(np.int64)
    C0 = M.sample(final, U)
    UV = np.stack([U[:, 0], 1 - U[:, 1]], 1)
    J = np.zeros((len(P), 2), dtype=np.int64)
    prims = {}
    lt, tt = lotv[T[:, 0]], teamv[T[:, 0]]
    for lot in sorted(set(lt.tolist())):
        for team in (0, 1):
            sel = (lt == lot) & (tt == team)
            if not sel.any():
                continue
            Tm = T[sel]
            used = np.unique(Tm)
            remap = -np.ones(len(P), dtype=np.int64)
            remap[used] = np.arange(len(used))
            d = {"P": P[used].copy(), "N": N[used], "U": UV[used], "J": J[used], "W": np.ones(len(used)), "A": np.ones(len(used)), "C0": C0[used], "T": remap[Tm]}
            if lot == 6 and pivot is not None:
                d["P"] = d["P"] - np.asarray(pivot)
            prims[f"l{lot}{'t' if team else ''}"] = d
    size = M.write_glb(os.path.join(out_dir, file), prims, {"bones": ["base"], **extras})
    tris = {k: len(d["T"]) for k, d in prims.items()}
    print(f"DONE {file}: {size} bytes, triangles {tris}", flush=True)
    return low
