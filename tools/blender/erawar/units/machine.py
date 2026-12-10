"""
The machines of 시대 전쟁 (m2.glb the field gun, m3.glb the tank), modelled in Blender the way an artist would make a
game asset (see ../README.md): the game's shape (bevelled hard surfaces, turned bronze, wood) and, for the pictures
only, the small things that stand on it (bolt heads, rivets, weld beads, nail heads, grille slats); procedural
materials (oiled oak with its grain, bronze with its verdigris and polished edges, the tank's camouflage paint chipped
at its edges, dust and mud low down, grime in the corners) baked by Cycles onto the game's shape as a colour picture
(with its own shade), a relief (normal map) and its roughness and metal; the tank's track as real links, one link
modelled and the path they run round written down for the game to lay them along.

Each part follows one of the game's pivots (the body, each wheel, the turret, the gun that recoils and the barrel);
the pivots' places, the wheels' sizes and the track's path go with the GLB (`asset.extras`).

    blender -b --python machine.py -- <out dir> <work dir> [gun|tank ...]

writes <out dir>/m2.glb, m3.glb and <work dir>/tex/gun(_n,_m).png, tank(_n,_m).png (webp.py makes them WebP for
the game). `MACHINE_TEX` sets the pictures' size (2048), `BAKE_SAMPLES` the shade's samples (24); `PREVIEW=1`
renders a picture of each into <work dir>.
"""
import math, os, sys, json, struct

os.environ.setdefault("DECIMATE", "1")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy, bmesh
from mathutils import Vector
from lib import Shape, Part, bevelled, rigid, lathe, loft, tube, box, ellipsoid, slab, rot, at, scale, g2b, b2g, norm, reset, bake_ao, gather  # noqa

ARGV = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
OUT = ARGV[0] if ARGV else "/tmp/machine-out"
WORK = ARGV[1] if len(ARGV) > 1 else "/tmp/machine-work"
WHICH = ARGV[2:] or ["gun", "tank"]
TEX = int(os.environ.get("MACHINE_TEX", "2048"))
SAMPLES = int(os.environ.get("BAKE_SAMPLES", "24"))
# The materials' patterns per metre (times DETAIL), how far in their worn edges (EDGE) and dark corners (CREVICE)
# reach, and the baked shade's reach (AO_REACH): small things (the weapons, weapon.py) set them smaller.
DETAIL = 1.0
EDGE = 0.008
CREVICE = 0.1
AO_REACH = 0.3
# The pictures' layout: the angle past which Blender's smart unwrap cuts an island, the gap round each in pixels.
UV_ANGLE = 52
UV_GAP = 6
# (Long things, a lance, would keep every island small: cut into cells of this size first, when set.)
UV_CELL = None
# (Laid out piece by piece instead, when set: a turned or straight piece marked uv="tube" unrolled round its own
# axis, every other piece unwrapped by itself; then all of them evened out and packed.)
UV_PIECES = False


def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1.0]


# ─────────────── materials ───────────────


class G:
    """A small helper for building a material's nodes."""

    def __init__(self, mat):
        self.nt = mat.node_tree
        self.n = self.nt.nodes
        self.l = self.nt.links

    def node(self, kind, **props):
        nd = self.n.new(kind)
        for k, v in props.items():
            setattr(nd, k, v)
        return nd

    def link(self, a, b):
        self.l.new(a, b)

    def inp(self, nd, key, v):
        if isinstance(v, bpy.types.NodeSocket):
            self.link(v, nd.inputs[key])
        else:
            nd.inputs[key].default_value = v

    def noise(self, vec, scale, detail=3.0, rough=0.55, distort=0.0, out="Fac"):
        nd = self.node("ShaderNodeTexNoise")
        self.inp(nd, "Vector", vec)
        self.inp(nd, "Scale", scale)
        self.inp(nd, "Detail", detail)
        self.inp(nd, "Roughness", rough)
        self.inp(nd, "Distortion", distort)
        return nd.outputs[out]

    def math(self, op, a, b=0.0, clamp=False):
        nd = self.node("ShaderNodeMath", operation=op, use_clamp=clamp)
        self.inp(nd, 0, a)
        self.inp(nd, 1, b)
        return nd.outputs[0]

    def vmath(self, op, a, b=(0, 0, 0)):
        nd = self.node("ShaderNodeVectorMath", operation=op)
        self.inp(nd, 0, a)
        self.inp(nd, 1, b)
        return nd.outputs["Value" if op in ("DOT_PRODUCT", "LENGTH", "DISTANCE") else "Vector"]

    def ramp(self, fac, a, b):
        """fac mapped a..b to 0..1, clamped (smooth)."""
        nd = self.node("ShaderNodeMapRange", interpolation_type="SMOOTHSTEP", clamp=True)
        self.inp(nd, "Value", fac)
        nd.inputs["From Min"].default_value = a
        nd.inputs["From Max"].default_value = b
        return nd.outputs["Result"]

    def mix(self, a, b, fac):
        nd = self.node("ShaderNodeMixRGB", blend_type="MIX")
        self.inp(nd, "Fac", fac)
        self.inp(nd, "Color1", a)
        self.inp(nd, "Color2", b)
        return nd.outputs["Color"]

    def mul(self, a, b):
        nd = self.node("ShaderNodeMixRGB", blend_type="MULTIPLY")
        nd.inputs["Fac"].default_value = 1.0
        self.inp(nd, "Color1", a)
        self.inp(nd, "Color2", b)
        return nd.outputs["Color"]

    def rgb(self, h):
        nd = self.node("ShaderNodeRGB")
        nd.outputs[0].default_value = srgb(h)
        return nd.outputs[0]


MATS = {}
# The weapons' woods: light, dark, roughness, grain bands per unit of the piece's own frame, oiled.
WOODS = {
    "ash": ("#b99a70", "#8c6b47", 0.62, 34.0, False),
    "walnut": ("#6a4027", "#3a2112", 0.42, 40.0, True),
    "yew": ("#b5642f", "#7a3b19", 0.5, 46.0, True),
    "sapwood": ("#e1cda3", "#c3a679", 0.55, 46.0, True),
    "branch": ("#8a6a46", "#4d3421", 0.72, 22.0, False),
}


def kind_material(kind):
    """A material for one kind of surface: its colour, relief, roughness and metal as sockets (see `set_mode`)."""
    if kind in MATS:
        return MATS[kind]["mat"]
    m = bpy.data.materials.new("k:" + kind)
    m.use_nodes = True
    g = G(m)
    for nd in list(g.n):
        g.n.remove(nd)
    out = g.node("ShaderNodeOutputMaterial")
    P = g.node("ShaderNodeTexCoord").outputs["Object"]
    Z = g.node("ShaderNodeSeparateXYZ")
    g.link(P, Z.inputs[0])
    Z = Z.outputs["Z"]
    if DETAIL != 1.0:
        sc = g.node("ShaderNodeVectorMath", operation="SCALE")
        g.link(P, sc.inputs[0])
        sc.inputs["Scale"].default_value = DETAIL
        P = sc.outputs[0]

    def grain():
        """The `grain` attribute (each piece's own frame, its length first), at the materials' scale."""
        gr = g.node("ShaderNodeAttribute", attribute_name="grain").outputs["Vector"]
        if DETAIL == 1.0:
            return gr
        sc = g.node("ShaderNodeVectorMath", operation="SCALE")
        g.link(gr, sc.inputs[0])
        sc.inputs["Scale"].default_value = DETAIL
        return sc.outputs[0]

    aon = g.node("ShaderNodeAmbientOcclusion", samples=12)
    aon.inputs["Distance"].default_value = CREVICE
    crevice = g.ramp(aon.outputs["AO"], 0.85, 0.25)
    bev = g.node("ShaderNodeBevel", samples=8)
    bev.inputs["Radius"].default_value = EDGE
    geo = g.node("ShaderNodeNewGeometry")
    edge = g.ramp(g.math("SUBTRACT", 1.0, g.vmath("DOT_PRODUCT", bev.outputs["Normal"], geo.outputs["Normal"])), 0.0, 0.05)
    # Low down: dust and dried mud (thicker toward the ground, in patches).
    low = g.math("MULTIPLY", g.ramp(Z, 0.55, 0.05), g.ramp(g.noise(P, 6.0, 4), 0.3, 0.65))
    grime = g.noise(P, 18.0, 5)
    height = g.math("MULTIPLY", g.noise(P, 140.0, 2), 0.12)
    rough, metal = 0.7, 0.0
    if kind in ("paint", "paintPlain"):
        wv = g.node("ShaderNodeVectorMath", operation="SCALE")
        g.link(g.vmath("SUBTRACT", g.noise(P, 1.1, 2, out="Color"), (0.5, 0.5, 0.5)), wv.inputs[0])
        wv.inputs["Scale"].default_value = 0.9
        P2 = g.vmath("ADD", P, wv.outputs[0])
        c = g.rgb("#56603a")
        if kind == "paint":
            # An original woodland camouflage: big brown blotches, smaller black ones, a few pale ones (hard-edged,
            # their edges ragged).
            def blot(offset, sc, lo):
                f = g.noise(g.vmath("ADD", P2, offset), sc, 1.5, 0.5)
                f = g.math("ADD", f, g.math("MULTIPLY", g.math("SUBTRACT", g.noise(P, 30.0, 2), 0.5), 0.05))
                return g.ramp(f, lo, lo + 0.012)

            c = g.mix(c, g.rgb("#5d4a30"), blot((0, 0, 0), 1.5, 0.54))
            c = g.mix(c, g.rgb("#22231c"), blot((5.3, 2.1, 7.7), 2.2, 0.6))
            c = g.mix(c, g.rgb("#8a835c"), blot((11.1, 4.4, 3.3), 2.6, 0.665))
        # Faded by the sun here and there, dust low down, grime in the corners, streaks under the edges.
        c = g.mix(c, g.rgb("#7a7a5a"), g.math("MULTIPLY", g.ramp(g.noise(P, 2.5, 3), 0.45, 0.8), 0.25))
        streak = g.node("ShaderNodeMapping")
        g.link(P, streak.inputs[0])
        streak.inputs["Scale"].default_value = (14, 14, 1.2)
        c = g.mix(c, g.rgb("#2e2b22"), g.math("MULTIPLY", g.ramp(g.noise(streak.outputs[0], 3.0, 3), 0.55, 0.85), 0.25))
        c = g.mix(c, g.rgb("#2a261d"), g.math("MULTIPLY", crevice, 0.65))
        c = g.mix(c, g.rgb("#8f8166"), g.math("MULTIPLY", low, 0.6))
        chip = g.math("MULTIPLY", edge, g.ramp(g.noise(P, 45.0, 3), 0.42, 0.55))
        c = g.mix(c, g.rgb("#77775e"), g.math("MINIMUM", g.math("MULTIPLY", edge, 1.6), 0.6))
        c = g.mix(c, g.rgb("#4a4a4c"), chip)
        height = g.math("ADD", height, g.math("MULTIPLY", chip, -0.4))
        rough = g.math("ADD", 0.62, g.math("MULTIPLY", low, 0.3))
        metal = g.math("MULTIPLY", chip, 0.85)
    elif kind == "metal":
        c = g.mix(g.rgb("#3e4044"), g.rgb("#55575c"), g.noise(P, 25.0, 4))
        c = g.mix(c, g.rgb("#9a9ca2"), g.math("MULTIPLY", edge, 0.9))
        rust = g.math("MULTIPLY", crevice, g.ramp(g.noise(P, 20.0, 4), 0.45, 0.65))
        c = g.mix(c, g.rgb("#6b4127"), rust)
        c = g.mix(c, g.rgb("#6f6450"), g.math("MULTIPLY", low, 0.45))
        height = g.math("ADD", height, g.math("MULTIPLY", rust, 0.3))
        rough = g.math("ADD", 0.4, g.math("MULTIPLY", g.math("ADD", rust, low), 0.5))
        metal = g.math("SUBTRACT", 0.9, g.math("MULTIPLY", g.math("ADD", rust, low), 0.7))
    elif kind == "rubber":
        c = g.mix(g.rgb("#1e1e1f"), g.rgb("#2a2a2a"), g.noise(P, 40.0, 3))
        c = g.mix(c, g.rgb("#6e6555"), g.math("MULTIPLY", low, 0.9))
        rough, metal = 0.92, 0.0
    elif kind == "glass":
        c = g.rgb("#0e1a1f")
        c = g.mix(c, g.rgb("#3a4a40"), g.math("MULTIPLY", g.ramp(grime, 0.55, 0.8), 0.4))
        rough, metal = 0.08, 0.0
    elif kind == "canvas":
        c = g.mix(g.rgb("#76704f"), g.rgb("#5f5a3e"), g.noise(P, 8.0, 4))
        c = g.mix(c, g.rgb("#2d2a1f"), g.math("MULTIPLY", crevice, 0.6))
        c = g.mix(c, g.rgb("#8f8166"), g.math("MULTIPLY", low, 0.7))
        weave = g.node("ShaderNodeTexWave", wave_type="BANDS", bands_direction="DIAGONAL")
        g.link(P, weave.inputs["Vector"])
        weave.inputs["Scale"].default_value = 260
        height = g.math("ADD", g.math("MULTIPLY", g.noise(P, 9.0, 4), 0.8), g.math("MULTIPLY", weave.outputs["Fac"], 0.08))
        rough, metal = 0.95, 0.0
    elif kind in ("wood", "woodDark"):
        # Oak, its grain along each piece's length (the `grain` attribute: the piece's own frame).
        gr = grain()
        wave = g.node("ShaderNodeTexWave", wave_type="BANDS", bands_direction="Y")
        g.link(gr, wave.inputs["Vector"])
        wave.inputs["Scale"].default_value = 26.0
        wave.inputs["Distortion"].default_value = 3.5
        wave.inputs["Detail"].default_value = 3.0
        wave.inputs["Detail Scale"].default_value = 1.4
        lines = g.ramp(wave.outputs["Fac"], 0.35, 0.9)
        fine = g.node("ShaderNodeMapping")
        g.link(gr, fine.inputs[0])
        fine.inputs["Scale"].default_value = (2.0, 60.0, 60.0)
        fibre = g.noise(fine.outputs[0], 6.0, 6)
        light, dark = ("#94683c", "#5e3d20") if kind == "wood" else ("#7a5432", "#4a2f19")
        c = g.mix(g.rgb(light), g.rgb(dark), g.math("ADD", g.math("MULTIPLY", lines, 0.7), g.math("MULTIPLY", fibre, 0.3)))
        # Weathered greyer where the rain and the sun reach, worn paler at the edges, dirt in the corners and low.
        c = g.mix(c, g.rgb("#8c8272"), g.math("MULTIPLY", g.ramp(g.noise(P, 3.0, 3), 0.5, 0.75), 0.3))
        c = g.mix(c, g.rgb("#b58a58"), g.math("MULTIPLY", edge, 0.6))
        c = g.mix(c, g.rgb("#2b1d12"), g.math("MULTIPLY", crevice, 0.6))
        c = g.mix(c, g.rgb("#7f7058"), g.math("MULTIPLY", low, 0.6))
        height = g.math("ADD", g.math("MULTIPLY", lines, 0.6), g.math("MULTIPLY", fibre, 0.4))
        rough, metal = 0.78, 0.0
    elif kind == "bronze":
        c = g.mix(g.rgb("#8b6a37"), g.rgb("#a07c40"), g.noise(P, 6.0, 4))
        c = g.mix(c, g.rgb("#d9b46a"), g.math("MULTIPLY", edge, 0.85))
        patina = g.math("MINIMUM", g.math("ADD", g.math("MULTIPLY", crevice, 0.85), g.math("MULTIPLY", g.ramp(g.noise(P, 9.0, 5), 0.58, 0.72), 0.5)), 1.0)
        c = g.mix(c, g.rgb("#4c7d62"), patina)
        c = g.mix(c, g.rgb("#3b2c18"), g.math("MULTIPLY", g.ramp(grime, 0.55, 0.8), 0.35))
        height = g.math("ADD", height, g.math("MULTIPLY", patina, 0.25))
        rough = g.math("ADD", 0.3, g.math("MULTIPLY", patina, 0.5))
        metal = g.math("SUBTRACT", 0.95, g.math("MULTIPLY", patina, 0.75))
    elif kind == "iron":
        c = g.mix(g.rgb("#2d2e31"), g.rgb("#3b3c40"), g.noise(P, 30.0, 4))
        c = g.mix(c, g.rgb("#77797e"), g.math("MULTIPLY", edge, 0.8))
        rust = g.math("MINIMUM", g.math("ADD", g.math("MULTIPLY", crevice, 0.7), g.math("MULTIPLY", g.ramp(g.noise(P, 14.0, 5), 0.56, 0.7), 0.7)), 1.0)
        c = g.mix(c, g.rgb("#6a3b1f"), rust)
        c = g.mix(c, g.rgb("#7f7058"), g.math("MULTIPLY", low, 0.6))
        height = g.math("ADD", height, g.math("MULTIPLY", rust, 0.35))
        rough = g.math("ADD", 0.5, g.math("MULTIPLY", rust, 0.4))
        metal = g.math("SUBTRACT", 0.85, g.math("MULTIPLY", rust, 0.65))
    elif kind == "hide":
        # Rawhide and leather: wrinkled, darker in its folds, worn paler at its edges.
        c = g.mix(g.rgb("#6e4a2b"), g.rgb("#8a5f38"), g.noise(P, 14.0, 5))
        c = g.mix(c, g.rgb("#2e1d10"), g.math("MULTIPLY", crevice, 0.7))
        c = g.mix(c, g.rgb("#a87c4e"), g.math("MULTIPLY", edge, 0.6))
        height = g.math("ADD", g.math("MULTIPLY", g.noise(P, 40.0, 6, 0.65), 0.7), g.math("MULTIPLY", g.noise(P, 9.0, 3), 0.4))
        rough, metal = 0.72, 0.0
    elif kind == "rope":
        # Hemp: its twist across each piece's length (the `grain` attribute), fibres, dirt in the twists.
        gr = grain()
        tw = g.node("ShaderNodeTexWave", wave_type="BANDS", bands_direction="DIAGONAL")
        g.link(gr, tw.inputs["Vector"])
        tw.inputs["Scale"].default_value = 60.0
        tw.inputs["Distortion"].default_value = 0.6
        twist = g.ramp(tw.outputs["Fac"], 0.2, 0.9)
        c = g.mix(g.rgb("#7c6840"), g.rgb("#b09a66"), twist)
        c = g.mix(c, g.rgb("#3a2f1c"), g.math("MULTIPLY", crevice, 0.6))
        height = g.math("ADD", g.math("MULTIPLY", twist, 0.8), g.math("MULTIPLY", g.noise(P, 120.0, 3), 0.3))
        rough, metal = 0.92, 0.0
    elif kind == "stone":
        c = g.mix(g.rgb("#6f6d68"), g.rgb("#9a978f"), g.noise(P, 18.0, 6))
        c = g.mix(c, g.rgb("#4a4843"), g.math("MULTIPLY", g.ramp(g.noise(P, 60.0, 3), 0.55, 0.7), 0.6))
        c = g.mix(c, g.rgb("#3b3a36"), g.math("MULTIPLY", crevice, 0.5))
        height = g.math("MULTIPLY", g.noise(P, 30.0, 6, 0.7), 1.0)
        rough, metal = 0.88, 0.0
    elif kind == "brass":
        c = g.mix(g.rgb("#a5792f"), g.rgb("#c79a46"), g.noise(P, 10.0, 4))
        c = g.mix(c, g.rgb("#ecd08a"), g.math("MULTIPLY", edge, 0.8))
        c = g.mix(c, g.rgb("#4f3a17"), g.math("MULTIPLY", crevice, 0.6))
        rough, metal = 0.32, 0.95
    elif kind == "black":
        c = g.mix(g.rgb("#18191a"), g.rgb("#5d5f63"), g.math("MULTIPLY", edge, 0.8))
        c = g.mix(c, g.rgb("#7f7058"), g.math("MULTIPLY", low, 0.6))
        rough, metal = 0.5, 0.6
    elif kind in WOODS:
        # The weapons' woods (weapon.py): ash, walnut, yew's heart and sap, a gnarled branch; grain along each piece.
        light, dark, rough_w, bands, oil = WOODS[kind]
        gr = grain()
        wave = g.node("ShaderNodeTexWave", wave_type="BANDS", bands_direction="Y")
        g.link(gr, wave.inputs["Vector"])
        wave.inputs["Scale"].default_value = bands
        wave.inputs["Distortion"].default_value = 4.0
        wave.inputs["Detail"].default_value = 3.0
        wave.inputs["Detail Scale"].default_value = 1.6
        lines = g.ramp(wave.outputs["Fac"], 0.3, 0.95)
        fine = g.node("ShaderNodeMapping")
        g.link(gr, fine.inputs[0])
        fine.inputs["Scale"].default_value = (2.0, 90.0, 90.0)
        fibre = g.noise(fine.outputs[0], 6.0, 6)
        pores = g.ramp(g.noise(fine.outputs[0], 40.0, 2), 0.62, 0.75)
        c = g.mix(g.rgb(light), g.rgb(dark), g.math("ADD", g.math("MULTIPLY", lines, 0.65), g.math("MULTIPLY", fibre, 0.35)))
        c = g.mix(c, g.rgb(dark), g.math("MULTIPLY", pores, 0.5))
        # Handled smooth and darker (oil and hands) here and there, scuffed paler at the edges, dirt in the corners.
        c = g.mix(c, g.rgb(dark), g.math("MULTIPLY", g.ramp(g.noise(P, 2.0, 3), 0.5, 0.8), 0.35))
        c = g.mix(c, g.rgb("#d0b08a"), g.math("MULTIPLY", edge, 0.35))
        c = g.mix(c, g.rgb("#22150c"), g.math("MULTIPLY", crevice, 0.55))
        if kind == "branch":
            # Bark left on in patches, rough and grey-brown.
            bark = g.ramp(g.noise(P, 3.0, 4), 0.56, 0.6)
            c = g.mix(c, g.mix(g.rgb("#3a3128"), g.rgb("#5b4f42"), g.noise(P, 30.0, 4)), bark)
            height = g.math("ADD", g.math("MULTIPLY", lines, 0.5), g.math("MULTIPLY", bark, g.math("MULTIPLY", g.noise(fine.outputs[0], 3.0, 5), 1.4)))
            rough = g.math("ADD", rough_w, g.math("MULTIPLY", bark, 0.2))
        else:
            height = g.math("ADD", g.math("MULTIPLY", lines, 0.45), g.math("ADD", g.math("MULTIPLY", fibre, 0.3), g.math("MULTIPLY", pores, -0.3)))
            rough = g.math("ADD", rough_w, g.math("MULTIPLY", pores, 0.15))
        metal = 0.0
    elif kind in ("steel", "steelDark"):
        # Forged steel: hammered and ground, polished along its length (fine scratches along the grain), bright at
        # its edges, a little forge scale dark in the corners, specks of rust.
        gr = grain()
        long = g.node("ShaderNodeMapping")
        g.link(gr, long.inputs[0])
        long.inputs["Scale"].default_value = (3.0, 260.0, 260.0)
        scratch = g.ramp(g.noise(long.outputs[0], 8.0, 4), 0.45, 0.8)
        hammer = g.noise(P, 18.0, 3)
        base = ("#8a8e94", "#a9adb3") if kind == "steel" else ("#4b4e53", "#62666c")
        c = g.mix(g.rgb(base[0]), g.rgb(base[1]), g.math("ADD", g.math("MULTIPLY", hammer, 0.6), g.math("MULTIPLY", scratch, 0.4)))
        c = g.mix(c, g.rgb("#dde1e5"), g.math("MULTIPLY", edge, 0.85))
        c = g.mix(c, g.rgb("#2c2a28"), g.math("MULTIPLY", crevice, 0.7))
        rust = g.math("MULTIPLY", g.ramp(g.noise(P, 30.0, 5), 0.64, 0.72), g.math("ADD", 0.3, crevice))
        c = g.mix(c, g.rgb("#6a3d22"), g.math("MINIMUM", rust, 1.0))
        height = g.math("ADD", g.math("MULTIPLY", hammer, 0.35), g.math("ADD", g.math("MULTIPLY", scratch, 0.12), g.math("MULTIPLY", rust, 0.3)))
        rough = g.math("ADD", 0.2 if kind == "steel" else 0.32, g.math("ADD", g.math("MULTIPLY", scratch, 0.12), g.math("MULTIPLY", rust, 0.5)))
        metal = g.math("SUBTRACT", 1.0, g.math("MULTIPLY", rust, 0.7))
    elif kind in ("gunmetal", "blued"):
        # A gun's steel: blued (the musket's barrel browned) or a matt dark finish, worn bright at its edges where
        # hands and holsters rub, faintly mottled.
        base = ("#24272c", "#30343b") if kind == "gunmetal" else ("#3b2f27", "#4b3b2f")
        c = g.mix(g.rgb(base[0]), g.rgb(base[1]), g.noise(P, 14.0, 4))
        wear = g.math("MULTIPLY", edge, g.ramp(g.noise(P, 20.0, 3), 0.35, 0.6))
        c = g.mix(c, g.rgb("#9a9da3"), g.math("MINIMUM", g.math("MULTIPLY", wear, 1.3), 1.0))
        c = g.mix(c, g.rgb("#4a4c50"), g.math("MULTIPLY", g.ramp(g.noise(P, 4.0, 3), 0.6, 0.8), 0.3))
        c = g.mix(c, g.rgb("#121314"), g.math("MULTIPLY", crevice, 0.6))
        height = g.math("ADD", g.math("MULTIPLY", g.noise(P, 220.0, 2), 0.15), g.math("MULTIPLY", wear, -0.2))
        rough = g.math("SUBTRACT", 0.5 if kind == "gunmetal" else 0.42, g.math("MULTIPLY", wear, 0.25))
        metal = g.math("ADD", 0.75, g.math("MULTIPLY", wear, 0.25))
    elif kind in ("polymer", "polymerOlive"):
        # Moulded polymer: fine stipple, a slight sheen, scuffed paler at the edges.
        base = ("#1c1d1f", "#26282b") if kind == "polymer" else ("#55573c", "#606347")
        c = g.mix(g.rgb(base[0]), g.rgb(base[1]), g.noise(P, 10.0, 3))
        c = g.mix(c, g.rgb("#6c6d68" if kind == "polymer" else "#8c8d70"), g.math("MULTIPLY", edge, 0.45))
        c = g.mix(c, g.rgb("#0e0f10"), g.math("MULTIPLY", crevice, 0.5))
        stipple = g.noise(P, 500.0, 2)
        height = g.math("MULTIPLY", stipple, 0.5)
        rough = g.math("ADD", 0.62, g.math("MULTIPLY", stipple, 0.15))
        metal = 0.0
    elif kind in ("leather", "leatherDark"):
        # Tanned leather: pores and creases, darker where handled, its edges burnished.
        base = ("#5d3a22", "#76492a") if kind == "leather" else ("#2e1d13", "#43291a")
        c = g.mix(g.rgb(base[0]), g.rgb(base[1]), g.noise(P, 10.0, 4))
        crease = g.ramp(g.noise(P, 26.0, 5, 0.7), 0.55, 0.75)
        c = g.mix(c, g.rgb("#1d120a"), g.math("ADD", g.math("MULTIPLY", crevice, 0.6), g.math("MULTIPLY", crease, 0.25)))
        c = g.mix(c, g.rgb("#a06c42" if kind == "leather" else "#6b4a30"), g.math("MULTIPLY", edge, 0.5))
        height = g.math("ADD", g.math("MULTIPLY", g.noise(P, 320.0, 2), 0.35), g.math("MULTIPLY", crease, -0.5))
        rough = g.math("SUBTRACT", 0.62, g.math("MULTIPLY", edge, 0.2))
        metal = 0.0
    elif kind == "flint":
        # Knapped flint: dark and glassy, the ripples of each flake's blow, chalky cortex left in patches.
        rings = g.node("ShaderNodeTexWave", wave_type="RINGS", rings_direction="SPHERICAL")
        g.link(P, rings.inputs["Vector"])
        rings.inputs["Scale"].default_value = 30.0
        rings.inputs["Distortion"].default_value = 6.0
        rip = g.ramp(rings.outputs["Fac"], 0.2, 0.9)
        cortex = g.ramp(g.noise(P, 5.0, 4), 0.63, 0.68)
        c = g.mix(g.rgb("#3a3532"), g.rgb("#5d554c"), g.noise(P, 12.0, 5))
        c = g.mix(c, g.rgb("#8e8274"), g.math("MULTIPLY", edge, 0.6))
        c = g.mix(c, g.mix(g.rgb("#bdb19a"), g.rgb("#d8ceb8"), g.noise(P, 40.0, 3)), cortex)
        height = g.math("ADD", g.math("MULTIPLY", rip, 0.4), g.math("MULTIPLY", cortex, g.noise(P, 120.0, 3)))
        rough = g.math("ADD", 0.18, g.math("MULTIPLY", cortex, 0.7))
        metal = 0.0
    elif kind == "resin":
        c = g.mix(g.rgb("#22140a"), g.rgb("#3e2511"), g.noise(P, 16.0, 3))
        height = g.math("MULTIPLY", g.noise(P, 60.0, 3), 0.4)
        rough, metal = 0.22, 0.0
    elif kind in ("bone", "horn"):
        gr = grain()
        long = g.node("ShaderNodeMapping")
        g.link(gr, long.inputs[0])
        long.inputs["Scale"].default_value = (2.0, 40.0, 40.0)
        streak = g.noise(long.outputs[0], 6.0, 4)
        base = ("#cbbd9b", "#e2d7bd") if kind == "bone" else ("#2b2119", "#6b5a44")
        c = g.mix(g.rgb(base[0]), g.rgb(base[1]), streak)
        c = g.mix(c, g.rgb("#4d3f2c"), g.math("MULTIPLY", crevice, 0.6))
        height = g.math("MULTIPLY", streak, 0.4)
        rough, metal = (0.5 if kind == "bone" else 0.35), 0.0
    elif kind == "feather":
        # A feather's vane: its barbs slanting off the shaft, barred grey and white.
        gr = grain()
        barbs = g.node("ShaderNodeTexWave", wave_type="BANDS", bands_direction="DIAGONAL")
        g.link(gr, barbs.inputs["Vector"])
        barbs.inputs["Scale"].default_value = 260.0
        bars = g.ramp(g.noise(gr, 4.0, 2), 0.45, 0.55)
        c = g.mix(g.rgb("#e8e3d6"), g.rgb("#77706a"), g.math("MULTIPLY", bars, 0.8))
        c = g.mix(c, g.rgb("#4f4a44"), g.math("MULTIPLY", g.ramp(barbs.outputs["Fac"], 0.0, 0.4), 0.25))
        height = g.math("MULTIPLY", barbs.outputs["Fac"], 0.6)
        rough, metal = 0.85, 0.0
    elif kind == "linen":
        # Waxed linen thread (a bowstring, a sling's cords): twisted, pale.
        gr = grain()
        tw = g.node("ShaderNodeTexWave", wave_type="BANDS", bands_direction="DIAGONAL")
        g.link(gr, tw.inputs["Vector"])
        tw.inputs["Scale"].default_value = 160.0
        twist = g.ramp(tw.outputs["Fac"], 0.2, 0.9)
        c = g.mix(g.rgb("#9b8e70"), g.rgb("#d6caa8"), twist)
        c = g.mix(c, g.rgb("#4a3f2c"), g.math("MULTIPLY", crevice, 0.5))
        height = g.math("MULTIPLY", twist, 0.8)
        rough, metal = 0.7, 0.0
    elif kind in ("cloth", "teamPaint", "gilt"):
        # What takes the side's colour (pale here, tinted in the game): a woven cloth, or paint on wood or iron
        # (brush strokes, chipped at the edges to what is under it, grimy); gilt the gold paint.
        if kind == "cloth":
            weave = g.node("ShaderNodeTexWave", wave_type="BANDS", bands_direction="X")
            g.link(P, weave.inputs["Vector"])
            weave.inputs["Scale"].default_value = 420.0
            weft = g.node("ShaderNodeTexWave", wave_type="BANDS", bands_direction="Y")
            g.link(P, weft.inputs["Vector"])
            weft.inputs["Scale"].default_value = 420.0
            w = g.math("MULTIPLY", weave.outputs["Fac"], weft.outputs["Fac"])
            c = g.mix(g.rgb("#e9e6df"), g.rgb("#c9c5bc"), g.math("ADD", g.math("MULTIPLY", w, 0.5), g.math("MULTIPLY", g.noise(P, 6.0, 3), 0.5)))
            c = g.mix(c, g.rgb("#4c4842"), g.math("MULTIPLY", crevice, 0.6))
            c = g.mix(c, g.rgb("#8a7d68"), g.math("MULTIPLY", g.ramp(g.noise(P, 3.0, 4), 0.6, 0.85), 0.3))
            height = g.math("MULTIPLY", w, 0.6)
            rough, metal = 0.95, 0.0
        else:
            stroke = g.node("ShaderNodeMapping")
            g.link(grain(), stroke.inputs[0])
            stroke.inputs["Scale"].default_value = (6.0, 140.0, 140.0)
            brush = g.noise(stroke.outputs[0], 3.0, 3)
            chip = g.math("MULTIPLY", g.math("ADD", edge, g.math("MULTIPLY", crevice, 0.3)), g.ramp(g.noise(P, 26.0, 4), 0.48, 0.58))
            if kind == "gilt":
                c = g.mix(g.rgb("#b8913f"), g.rgb("#dcb862"), brush)
                c = g.mix(c, g.rgb("#f1dc98"), g.math("MULTIPLY", edge, 0.5))
            else:
                c = g.mix(g.rgb("#e2ded6"), g.rgb("#f2efe9"), brush)
            c = g.mix(c, g.rgb("#5a4632"), chip)
            c = g.mix(c, g.rgb("#3e3a33"), g.math("MULTIPLY", crevice, 0.55))
            c = g.mix(c, g.rgb("#9c9078"), g.math("MULTIPLY", g.ramp(g.noise(P, 4.0, 4), 0.58, 0.8), 0.35))
            height = g.math("ADD", g.math("MULTIPLY", brush, 0.25), g.math("MULTIPLY", chip, -0.5))
            rough = g.math("ADD", 0.42 if kind == "gilt" else 0.5, g.math("MULTIPLY", chip, 0.3))
            metal = g.math("MULTIPLY", g.math("SUBTRACT", 1.0, chip), 0.7) if kind == "gilt" else 0.0
    elif kind == "webbing":
        weave = g.node("ShaderNodeTexWave", wave_type="BANDS", bands_direction="DIAGONAL")
        g.link(grain(), weave.inputs["Vector"])
        weave.inputs["Scale"].default_value = 300.0
        c = g.mix(g.rgb("#4b5236"), g.rgb("#5d6544"), weave.outputs["Fac"])
        c = g.mix(c, g.rgb("#26291b"), g.math("MULTIPLY", crevice, 0.5))
        height = g.math("MULTIPLY", weave.outputs["Fac"], 0.7)
        rough, metal = 0.9, 0.0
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
    bump.inputs["Strength"].default_value = 0.35
    bump.inputs["Distance"].default_value = 0.002
    g.inp(bump, "Height", height)
    bsdf = g.node("ShaderNodeBsdfPrincipled")
    g.inp(bsdf, "Base Color", c)
    g.inp(bsdf, "Roughness", rough)
    g.inp(bsdf, "Metallic", metal)
    g.link(bump.outputs["Normal"], bsdf.inputs["Normal"])
    g.link(c, em.inputs["Color"])
    MATS[kind] = {"mat": m, "g": g, "out": out, "em": em, "colour": c, "rm": rm.outputs[0], "bsdf": bsdf}
    g.link(bsdf.outputs[0], out.inputs["Surface"])
    return m


def set_mode(mode):
    """What the materials give the bake: "colour", "rm" (roughness in green, metal in blue) or the lit surface."""
    for d in MATS.values():
        g, out, em = d["g"], d["out"], d["em"]
        for l in list(out.inputs["Surface"].links) + list(em.inputs["Color"].links):
            g.l.remove(l)
        if mode == "colour":
            g.link(d["colour"], em.inputs["Color"])
            g.link(em.outputs[0], out.inputs["Surface"])
        elif mode == "rm":
            g.link(d["rm"], em.inputs["Color"])
            g.link(em.outputs[0], out.inputs["Surface"])
        else:
            g.link(d["bsdf"].outputs[0], out.inputs["Surface"])


# ─────────────── pieces ───────────────

PIECES = []
BONES = []
# (Several units baked onto one picture: each piece is in GROUP's unit, built OFFSET away from the others.)
GROUP = [0]
OFFSET = [np.zeros(3)]


class Piece:
    """A part of the game's shape (`role` "low"), of the pictures only ("detail"), or in the side's colour ("team")."""

    def __init__(self, name, shape, kind, bone, role="low", bevel=None, segments=2, subdiv=0, sharp=40, grain=None, smooth=True, rig=None, prim="team", tint=False, uv=None):
        b = BONES.index(bone)
        shape.paint = [kind] * len(shape.f)
        off = OFFSET[0]
        if np.any(off):
            shape = shape.moved(at(*off))
        self.group, self.offset, self.prim = GROUP[0], off.copy(), prim
        if bevel:
            self.part = bevelled(name, shape, b, bevel, segments, sharp)
        else:
            self.part = Part(name, shape, rig or rigid(b), subdiv=subdiv, sharp=sharp, smooth=smooth)
        self.part.finish()
        self.kind, self.bone, self.role, self.grain, self.uv = kind, b, role, grain, uv
        o = self.part.obj
        o.data.materials.clear()
        o.data.materials.append(kind_material(kind) if role != "team" else kind_material("paint"))
        P = self.part.points()
        a = o.data.attributes.new("bone", "FLOAT", "POINT")
        a.data.foreach_set("value", np.full(len(P), b, dtype=np.float32))
        a = o.data.attributes.new("link", "FLOAT", "POINT")
        a.data.foreach_set("value", np.zeros(len(P), dtype=np.float32))
        a = o.data.attributes.new("group", "FLOAT", "POINT")
        a.data.foreach_set("value", np.full(len(P), self.group, dtype=np.float32))
        # (A part painted in the side's colour over its picture: its picture baked pale, tinted by the game.)
        a = o.data.attributes.new("tint", "FLOAT", "POINT")
        a.data.foreach_set("value", np.full(len(P), 1.0 if tint else 0.0, dtype=np.float32))
        G_ = grain(P) if grain is not None else pca_frame(P)
        a = o.data.attributes.new("grain", "FLOAT_VECTOR", "POINT")
        a.data.foreach_set("vector", np.asarray(G_, dtype=np.float32).reshape(-1))
        PIECES.append(self)


def pca_frame(P):
    """Points in their own frame: along their longest extent first (wood's grain runs along a piece's length)."""
    c = P.mean(0)
    u, s, vt = np.linalg.svd(P - c, full_matrices=False)
    return (P - c) @ vt.T


def ring_grain(centre, axis="z"):
    """Grain running round a ring (a felloe): along its circumference."""

    def f(P):
        d = P - np.asarray(centre)
        a = np.arctan2(d[:, 1], d[:, 0])
        r = np.hypot(d[:, 0], d[:, 1])
        return np.stack([a * 0.4, r, d[:, 2]], 1)

    return f


def hexbolt(c, normal, r=0.012, h=0.008, kind="iron"):
    """A hex bolt head at c facing along normal (a washer under it)."""
    s = lathe([(0.0, 0.0), (r * 1.35, 0.0), (r * 1.35, h * 0.25), (r, h * 0.3), (r, h), (r * 0.6, h * 1.15), (0.0, h * 1.2)], 6, kind)
    n = norm(np.asarray(normal, dtype=np.float64))
    y = np.array([0, 1.0, 0])
    v = np.cross(y, n)
    if np.linalg.norm(v) < 1e-6:
        m = np.eye(4) if n[1] > 0 else rot("x", math.pi)
    else:
        ang = math.acos(np.clip(np.dot(y, n), -1, 1))
        v = norm(v)
        K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
        R = np.eye(3) + math.sin(ang) * K + (1 - math.cos(ang)) * K @ K
        m = np.eye(4)
        m[:3, :3] = R
    return s.moved(at(*c) @ m)


def prism(bottom, top, y0, y1):
    """A solid between two convex outlines in plan (x, z), the lower at y0, the upper at y1 (sides sloping)."""
    n = len(bottom)
    V = [(x, y0, z) for x, z in bottom] + [(x, y1, z) for x, z in top]
    F = [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    for j in range(n):
        j2 = (j + 1) % n
        F.append((j, j2, n + j2, n + j))
    return Shape(np.array(V, dtype=np.float64), F, "paint")


def extrude_z(outline, z0, z1, kind="paint"):
    """A flat outline (x, y) between z0 and z1."""
    s = slab(outline, z1 - z0, kind)
    return s.moved(at(0, 0, (z0 + z1) / 2))


# ─────────────── baking ───────────────


def new_image(name, size, data=False):
    im = bpy.data.images.new(name, size, size, alpha=False, float_buffer=False)
    if data:
        im.colorspace_settings.name = "Non-Color"
    return im


def pixels(im):
    w, h = im.size
    a = np.empty(w * h * 4, dtype=np.float32)
    im.pixels.foreach_get(a)
    return a.reshape(h, w, 4)


def save_png(arr, path, data=True):
    h, w = arr.shape[:2]
    im = bpy.data.images.new(os.path.basename(path), w, h, alpha=False, float_buffer=False)
    if data:
        im.colorspace_settings.name = "Non-Color"
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., :3] = arr[..., :3]
    im.pixels.foreach_set(rgba.reshape(-1))
    im.filepath_raw = path
    im.file_format = "PNG"
    im.save()


def half(a):
    return (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) / 4


def select(objs, active):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active


def join(objs, name):
    select(objs, objs[0])
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    return o


def bake(low, highs, image, kind, samples):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
    node = low.data.materials[0].node_tree.nodes["bake"]
    node.image = image
    low.data.materials[0].node_tree.nodes.active = node
    select(highs + [low], low)
    b = scene.render.bake
    b.use_selected_to_active = True
    b.use_cage = False
    b.cage_extrusion = 0.012
    b.max_ray_distance = 0.03
    b.margin = 8
    b.margin_type = "EXTEND"
    if kind in ("colour", "rm"):
        set_mode(kind)
        bpy.ops.object.bake(type="EMIT")
    elif kind == "normal":
        set_mode("lit")
        b.normal_space = "TANGENT"
        bpy.ops.object.bake(type="NORMAL")
    else:
        set_mode("lit")
        world = bpy.data.worlds.get("sky") or bpy.data.worlds.new("sky")
        scene.world = world
        world.use_nodes = True
        world.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
        world.light_settings.distance = AO_REACH
        bpy.ops.object.bake(type="AO")


def tube_uv(o, cell, axis=None):
    """An object's uvs unrolled round `axis` (game frame; its longest when None) (its sides: round it, along it; its ends flat), in metres, cut
    every `cell` along it into islands of their own."""
    me = o.data
    n = len(me.vertices)
    P = np.empty(n * 3)
    me.vertices.foreach_get("co", P)
    P = P.reshape(-1, 3)
    c = P.mean(0)
    _, _, vt = np.linalg.svd(P - c, full_matrices=False)
    a, e1, e2 = vt[0], vt[1], vt[2]
    if axis is not None:
        a = norm(g2b(np.asarray(axis, dtype=np.float64)))
        e1 = norm(np.cross(a, [0, 0, 1.0] if abs(a[2]) < 0.9 else [1.0, 0, 0]))
        e2 = np.cross(a, e1)
    h = (P - c) @ a
    d = P - c - np.outer(h, a)
    th = np.arctan2(d @ e2, d @ e1)
    r = np.linalg.norm(d, axis=1)
    rm = max(float(np.median(r)), 1e-4)
    if not me.uv_layers:
        me.uv_layers.new(name="UVMap")
    uvl = me.uv_layers.active.data
    L = len(me.loops)
    lv = np.empty(L, dtype=np.int64)
    me.loops.foreach_get("vertex_index", lv)
    uv = np.zeros((L, 2))
    span = 2 * math.pi * rm + 0.02
    for poly in me.polygons:
        ls = list(range(poly.loop_start, poly.loop_start + poly.loop_total))
        vs = lv[ls]
        nrm = np.asarray(poly.normal)
        hc = float(h[vs].mean())
        k = math.floor((hc - h.min()) / cell) if cell else 0
        if abs(nrm @ a) < 0.6:
            t = th[vs].copy()
            if t.max() - t.min() > math.pi:
                t[t < 0] += 2 * math.pi
            # (Inner faces, a bore's or a cone's inside, apart from the outer ones they would lie on.)
            inward = float(nrm @ d[vs].mean(0)) < 0
            uv[ls, 0] = t * rm + k * span + (40 if inward else 0)
            uv[ls, 1] = h[vs] - k * (cell or 0)
        else:
            # (An end, flat: off to one side, each end its own island.)
            side = 1 if nrm @ a > 0 else 2
            uv[ls, 0] = d[vs] @ e1 + side * 10 + k * span
            uv[ls, 1] = d[vs] @ e2 + hc * 3
    uvl.foreach_set("uv", uv.reshape(-1).astype(np.float32))


def unwrap_pieces(pieces, margin):
    """Each piece's uvs by itself (see UV_PIECES), then all joined (the caller's) are evened out and packed."""
    for p in pieces:
        o = p.part.obj
        if p.uv is not None:
            tube_uv(o, UV_CELL, None if p.uv == "tube" else p.uv)
        else:
            select([o], o)
            bpy.ops.object.mode_set(mode="EDIT")
            bpy.ops.mesh.select_all(action="SELECT")
            bpy.ops.uv.smart_project(angle_limit=math.radians(UV_ANGLE), island_margin=margin, area_weight=0.0, scale_to_bounds=False)
            bpy.ops.object.mode_set(mode="OBJECT")


def pack(o, margin):
    select([o], o)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, margin_method="FRACTION", margin=margin, shape_method=os.environ.get("UV_SHAPE", "CONCAVE"))
    bpy.ops.object.mode_set(mode="OBJECT")


def unwrap(o, margin):
    if UV_CELL:
        # Its faces in cells of a grid UV_CELL apart, cut apart where they meet (each piece an island of its own).
        bm = bmesh.new()
        bm.from_mesh(o.data)
        cell = {f: tuple(np.floor(np.asarray(f.calc_center_median()) / UV_CELL).astype(int)) for f in bm.faces}
        edges = [e for e in bm.edges if len(e.link_faces) == 2 and cell[e.link_faces[0]] != cell[e.link_faces[1]]]
        bmesh.ops.split_edges(bm, edges=edges)
        bm.to_mesh(o.data)
        bm.free()
        o.data.update()
    select([o], o)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(UV_ANGLE), island_margin=margin, area_weight=0.0, scale_to_bounds=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=True, margin=margin, shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")


def split_by_uv(o):
    """Per-vertex arrays for the GLB from an object with a UV map: a vertex for each (vertex, uv, normal) corner."""
    me = o.data
    me.calc_loop_triangles()
    nl = len(me.loops)
    lv = np.empty(nl, dtype=np.int64)
    me.loops.foreach_get("vertex_index", lv)
    uv = np.empty(nl * 2)
    me.uv_layers.active.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    cn = np.empty(nl * 3)
    me.corner_normals.foreach_get("vector", cn)
    cn = cn.reshape(-1, 3)
    key = np.stack([lv, np.round(uv[:, 0] * 65536).astype(np.int64), np.round(uv[:, 1] * 65536).astype(np.int64), *[np.round(cn[:, k] * 64).astype(np.int64) for k in range(3)]], 1)
    uniq, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    tl = np.empty(len(me.loop_triangles) * 3, dtype=np.int64)
    me.loop_triangles.foreach_get("loops", tl)
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", co)
    P = b2g(co.reshape(-1, 3))
    vi = lv[first]
    return P[vi], b2g(cn[first]), uv[first], inv[tl].reshape(-1, 3), vi


def attr(o, name, width=1):
    a = o.data.attributes[name]
    v = np.empty(len(a.data) * width, dtype=np.float32)
    a.data.foreach_get("value" if width == 1 else "vector", v)
    return v.reshape(-1, width) if width > 1 else v


def sample(img, uv):
    h, w = img.shape[:2]
    x = np.clip(uv[:, 0] * (w - 1), 0, w - 1)
    y = np.clip(uv[:, 1] * (h - 1), 0, h - 1)
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    x1, y1 = np.minimum(x0 + 1, w - 1), np.minimum(y0 + 1, h - 1)
    fx, fy = (x - x0)[:, None], (y - y0)[:, None]
    return img[y0, x0] * (1 - fx) * (1 - fy) + img[y0, x1] * fx * (1 - fy) + img[y1, x0] * (1 - fx) * fy + img[y1, x1] * fx * fy


def write_glb(path, prims, extras):
    """As the people's and the mammoth's: POSITION SHORT (its box in the node's extras), NORMAL BYTE, TEXCOORD_0 SHORT
    ×1/4096, _SKIN UBYTE (joint, joint, first weight, light), COLOR_0 UBYTE (the picture's colour, for the processor)."""
    blob = bytearray()
    views, accessors, nodes, meshes = [], [], [], []

    def add(data, ctype, kind, count, normalized=False, target=34962, stride=None):
        nonlocal blob
        while len(blob) % 4:
            blob += b"\0"
        off = len(blob)
        blob += data
        views.append({"buffer": 0, "byteOffset": off, "byteLength": len(data), **({"target": target} if target else {}), **({"byteStride": stride} if stride else {})})
        acc = {"bufferView": len(views) - 1, "componentType": ctype, "count": count, "type": kind}
        if normalized:
            acc["normalized"] = True
        accessors.append(acc)
        return len(accessors) - 1

    for name, d in prims.items():
        P, N = d["P"], norm(d["N"])
        n = len(P)
        lo, hi = P.min(0), P.max(0)
        span = np.maximum(hi - lo, 1e-6)
        qp = np.zeros((n, 4), dtype=np.int16)
        qp[:, :3] = np.round((P - lo) / span * 65535 - 32768).astype(np.int16)
        qn = np.zeros((n, 4), dtype=np.int8)
        qn[:, :3] = np.round(N * 127).astype(np.int8)
        quv = np.clip(np.round(d["U"] * 4096), -32768, 32767).astype(np.int16)
        skin = np.zeros((n, 4), dtype=np.uint8)
        skin[:, 0:2] = d["J"]
        skin[:, 2] = np.round(np.clip(d["W"], 0, 1) * 255)
        skin[:, 3] = np.round(np.clip(d["A"], 0, 1) * 255)
        c0 = np.zeros((n, 4), dtype=np.uint8)
        c0[:, :3] = np.round(np.clip(d["C0"], 0, 1) * 255)
        tri = d["T"].reshape(-1)
        big = n > 65535
        attrs = {
            "POSITION": add(qp.tobytes(), 5122, "VEC3", n, stride=8),
            "NORMAL": add(qn.tobytes(), 5120, "VEC3", n, normalized=True, stride=4),
            "TEXCOORD_0": add(quv.tobytes(), 5122, "VEC2", n),
            "_SKIN": add(skin.tobytes(), 5121, "VEC4", n),
            "COLOR_0": add(c0.tobytes(), 5121, "VEC4", n, normalized=True),
        }
        ia = add(tri.astype(np.uint32 if big else np.uint16).tobytes(), 5125 if big else 5123, "SCALAR", len(tri), target=34963)
        meshes.append({"name": name, "primitives": [{"attributes": attrs, "indices": ia}]})
        nodes.append({"name": name, "mesh": len(meshes) - 1, "extras": {"lo": lo.tolist(), "hi": hi.tolist(), **d.get("extras", {})}})
    while len(blob) % 4:
        blob += b"\0"
    doc = {
        "asset": {"version": "2.0", "generator": "tools/blender/erawar/units/machine.py", "extras": extras},
        "extensionsUsed": ["KHR_mesh_quantization"],
        "extensionsRequired": ["KHR_mesh_quantization"],
        "scene": 0,
        "scenes": [{"nodes": list(range(len(nodes)))}],
        "nodes": nodes,
        "meshes": meshes,
        "accessors": accessors,
        "bufferViews": views,
        "buffers": [{"byteLength": len(blob)}],
    }
    js = json.dumps(doc, separators=(",", ":")).encode()
    while len(js) % 4:
        js += b" "
    total = 12 + 8 + len(js) + 8 + len(blob)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total))
        f.write(struct.pack("<II", len(js), 0x4E4F534A))
        f.write(js)
        f.write(struct.pack("<II", len(blob), 0x004E4942))
        f.write(blob)
    return total


def build(name, file, extras, link_places=None):
    """The pieces made into the game's shape, its pictures baked from the pieces and the details, and the GLB."""
    lows = [p for p in PIECES if p.role == "low"]
    details = [p for p in PIECES if p.role == "detail"]
    teams = [p for p in PIECES if p.role == "team"]
    for p in lows:
        if getattr(p, "link", 0):
            a = p.part.obj.data.attributes["link"]
            a.data.foreach_set("value", np.full(len(a.data), p.link, dtype=np.float32))
    # The pictures' layout on the game's shape; the bake's sources: a copy of that shape and the details.
    low = join([p.part.obj for p in lows], name)
    hi = low.copy()
    hi.data = low.data.copy()
    hi.name = name + "-hi"
    bpy.context.scene.collection.objects.link(hi)
    for o in (low,):
        o.visible_camera = o.visible_diffuse = o.visible_glossy = o.visible_shadow = o.visible_transmission = o.visible_volume_scatter = False
    unwrap(low, UV_GAP / TEX)
    bm = bpy.data.materials.new("bakem")
    bm.use_nodes = True
    nd = bm.node_tree.nodes.new("ShaderNodeTexImage")
    nd.name = "bake"
    low.data.materials.clear()
    low.data.materials.append(bm)
    highs = [hi] + [p.part.obj for p in details]
    col, nrm, ao, rm = new_image("col", TEX), new_image("nrm", TEX, True), new_image("ao", TEX, True), new_image("rm", TEX, True)
    print("BAKING", name, len(low.data.polygons), "faces", flush=True)
    bake(low, highs, col, "colour", 4)
    bake(low, highs, rm, "rm", 2)
    bake(low, highs, nrm, "normal", 4)
    bake(low, highs, ao, "ao", SAMPLES)
    C, Nm, A, RM = pixels(col), pixels(nrm), pixels(ao), pixels(rm)
    final = np.clip(C[..., :3] * (0.42 + 0.58 * A[..., :1]), 0, 1)
    tex = os.path.join(WORK, "tex")
    os.makedirs(tex, exist_ok=True)
    save_png(final, os.path.join(tex, f"{name}.png"))
    save_png(Nm[..., :3], os.path.join(tex, f"{name}_n.png"))
    save_png(half(RM)[..., :3], os.path.join(tex, f"{name}_m.png"))
    # The GLB: the shape (its vertices split where its pictures' pieces meet), the side's colour, the link.
    P, N, U, T, vi = split_by_uv(low)
    bone = attr(low, "bone")[vi].astype(np.int64)
    linkv = np.round(attr(low, "link")[vi]).astype(np.int64)
    C0 = sample(final, U)
    UV = np.stack([U[:, 0], 1 - U[:, 1]], 1)
    J = np.stack([bone, bone], 1)
    prims = {}

    def sub(mask_t):
        Tm = T[mask_t]
        used = np.unique(Tm)
        remap = -np.ones(len(P), dtype=np.int64)
        remap[used] = np.arange(len(used))
        return {"P": P[used], "N": N[used], "U": UV[used], "J": J[used], "W": np.ones(len(used)), "A": np.ones(len(used)), "C0": C0[used], "T": remap[Tm]}

    link_t = linkv[T[:, 0]]
    prims[f"tex:{name}"] = sub(link_t == 0)
    for k, place in (link_places or {}).items():
        d = sub(link_t == k)
        # (The link back in its own frame: centred, x along the track, y outward, z across.)
        d["P"] = d["P"] - np.asarray(place)
        d["J"][:] = 0
        prims["link" if k == 1 else "linkl"] = d
    if teams:
        bpy.context.scene.render.bake.use_selected_to_active = False
        set_mode("lit")
        bake_ao([p.part for p in teams], samples=16, reach=0.2, floor=0.5)
        gt = gather([p.part for p in teams], BONES)
        for k, d in gt.items():
            prims["team"] = {"P": d["P"], "N": d["N"], "U": np.zeros((len(d["P"]), 2)), "J": d["J"], "W": d["W"], "A": d["A"], "C0": np.zeros((len(d["P"]), 3)), "T": d["T"]}
    size = write_glb(os.path.join(OUT, file), prims, {"bones": BONES, **extras})
    tris = {k: len(d["T"]) for k, d in prims.items()}
    print(f"DONE {file}: {size} bytes, triangles {tris}", flush=True)
    return low, hi, details


def build_groups(name, units, extras_all=None):
    """As `build`, for several units on one picture: `units` is a list of (file, extras), one per GROUP; each unit's
    vertices are moved back by its OFFSET, so that every GLB is in its own frame."""
    lows = [p for p in PIECES if p.role == "low"]
    details = [p for p in PIECES if p.role == "detail"]
    teams = [p for p in PIECES if p.role == "team"]
    offsets = {p.group: p.offset for p in PIECES}
    if UV_PIECES:
        unwrap_pieces(lows, UV_GAP / TEX)
    low = join([p.part.obj for p in lows], name)
    hi = low.copy()
    hi.data = low.data.copy()
    hi.name = name + "-hi"
    bpy.context.scene.collection.objects.link(hi)
    low.visible_camera = low.visible_diffuse = low.visible_glossy = low.visible_shadow = low.visible_transmission = low.visible_volume_scatter = False
    if UV_PIECES:
        pack(low, UV_GAP / TEX)
    else:
        unwrap(low, UV_GAP / TEX)
    bm = bpy.data.materials.new("bakem")
    bm.use_nodes = True
    nd = bm.node_tree.nodes.new("ShaderNodeTexImage")
    nd.name = "bake"
    low.data.materials.clear()
    low.data.materials.append(bm)
    highs = [hi] + [p.part.obj for p in details]
    col, nrm, ao, rm = new_image("col", TEX), new_image("nrm", TEX, True), new_image("ao", TEX, True), new_image("rm", TEX, True)
    print("BAKING", name, len(low.data.polygons), "faces", flush=True)
    bake(low, highs, col, "colour", 4)
    bake(low, highs, rm, "rm", 2)
    bake(low, highs, nrm, "normal", 4)
    bake(low, highs, ao, "ao", SAMPLES)
    C, Nm, A, RM = pixels(col), pixels(nrm), pixels(ao), pixels(rm)
    final = np.clip(C[..., :3] * (0.42 + 0.58 * A[..., :1]), 0, 1)
    tex = os.path.join(WORK, "tex")
    os.makedirs(tex, exist_ok=True)
    save_png(final, os.path.join(tex, f"{name}.png"))
    save_png(Nm[..., :3], os.path.join(tex, f"{name}_n.png"))
    save_png(half(RM)[..., :3], os.path.join(tex, f"{name}_m.png"))
    P, N, U, T, vi = split_by_uv(low)
    bone = attr(low, "bone")[vi].astype(np.int64)
    group = np.round(attr(low, "group")[vi]).astype(np.int64)
    tinted = np.round(attr(low, "tint")[vi]).astype(np.int64)
    C0 = sample(final, U)
    UV = np.stack([U[:, 0], 1 - U[:, 1]], 1)
    J = np.stack([bone, bone], 1)
    if teams:
        bpy.context.scene.render.bake.use_selected_to_active = False
        set_mode("lit")
        bake_ao([p.part for p in teams], samples=16, reach=0.2, floor=0.5)
    group_t = group[T[:, 0]]
    for g, (file, extras) in enumerate(units):
        off = np.asarray(offsets.get(g, np.zeros(3)))
        prims = {}
        # (The parts painted in the side's colour, `tint:<name>`, apart from the rest, `tex:<name>`.)
        for prefix, t in (("tex", 0), ("tint", 1)):
            Tm = T[(group_t == g) & (tinted[T[:, 0]] == t)]
            if len(Tm):
                used = np.unique(Tm)
                remap = -np.ones(len(P), dtype=np.int64)
                remap[used] = np.arange(len(used))
                prims[f"{prefix}:{name}"] = {"P": P[used] - off, "N": N[used], "U": UV[used], "J": J[used], "W": np.ones(len(used)), "A": np.ones(len(used)), "C0": C0[used], "T": remap[Tm]}
        by_prim = {}
        for p in teams:
            if p.group == g:
                by_prim.setdefault(p.prim, []).append(p.part)
        for prim, parts in by_prim.items():
            for k, d in gather(parts, BONES).items():
                n0 = len(prims[prim]["P"]) if prim in prims else 0
                add = {"P": d["P"] - off, "N": d["N"], "U": np.zeros((len(d["P"]), 2)), "J": d["J"], "W": d["W"], "A": d["A"], "C0": np.zeros((len(d["P"]), 3)), "T": d["T"] + n0}
                if prim in prims:
                    q = prims[prim]
                    prims[prim] = {key: np.concatenate([q[key], add[key]]) for key in ("P", "N", "U", "J", "W", "A", "C0", "T")}
                else:
                    prims[prim] = add
        size = write_glb(os.path.join(OUT, file), prims, {"bones": BONES, "picture": name, **(extras_all or {}), **extras})
        print(f"DONE {file}: {size} bytes, triangles", {k: len(d["T"]) for k, d in prims.items()}, flush=True)
    return low, hi, details


def preview(path, objs, eye, look, size=(1100, 800), samples=24):
    scene = bpy.context.scene
    for o in scene.objects:
        if o.type == "MESH":
            o.hide_render = o not in objs and o.name != "ground"
    set_mode("lit")
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = size
    world = bpy.data.worlds.get("sky") or bpy.data.worlds.new("sky")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.72, 0.85, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    world.light_settings.distance = 10
    cam_data = bpy.data.cameras.get("cam") or bpy.data.cameras.new("cam")
    cam_data.lens = 50
    cam = bpy.data.objects.get("cam") or bpy.data.objects.new("cam", cam_data)
    if cam.name not in scene.collection.objects:
        scene.collection.objects.link(cam)
    cam.location = tuple(g2b(eye))
    d = g2b(np.asarray(look)) - g2b(np.asarray(eye))
    cam.rotation_euler = Vector(d.tolist()).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    if not bpy.data.objects.get("sun"):
        sun = bpy.data.lights.new("sun", "SUN")
        sun.energy = 3.5
        sun.angle = 0.1
        so = bpy.data.objects.new("sun", sun)
        so.rotation_euler = (math.radians(45), math.radians(5), math.radians(40))
        scene.collection.objects.link(so)
        ground = bpy.data.meshes.new("ground")
        ground.from_pydata([(-20, -20, 0), (20, -20, 0), (20, 20, 0), (-20, 20, 0)], [], [(0, 1, 2, 3)])
        gr = bpy.data.objects.new("ground", ground)
        gm = bpy.data.materials.new("groundm")
        gm.use_nodes = True
        gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.2, 0.3, 0.12, 1)
        ground.materials.append(gm)
        scene.collection.objects.link(gr)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


# ─────────────── the field gun ───────────────
BARREL_M = at(0.1, 0.72, 0) @ rot("z", 0.1)
GUN_WHEELS = [(0.1, 0.42, -0.37), (0.1, 0.42, 0.37)]
GUN_R = 0.43


def chase_r(h):
    return 0.128 - 0.018 * (h - 0.255) / 0.445


def cheek_z(x):
    """The middle of a cheek (its +z one) at x: the two close in toward the trail's end."""
    return 0.195 - 0.06 * np.clip((-0.2 - np.asarray(x)) / 0.66, 0, 1)


CHEEK = [(-0.88, 0.16), (-0.86, 0.05), (-0.8, 0.0), (0.24, 0.40), (0.30, 0.48), (0.30, 0.58), (0.22, 0.66), (0.16, 0.72)]
CHEEK += [(0.1 + 0.044 * math.cos(a), 0.72 - 0.044 * math.sin(a)) for a in np.linspace(0, math.pi, 9)]
CHEEK += [(0.03, 0.72), (-0.02, 0.72), (-0.02, 0.67), (-0.14, 0.67), (-0.14, 0.62), (-0.27, 0.62), (-0.27, 0.57), (-0.40, 0.57), (-0.84, 0.21)]


def cheek_span(x):
    """Where a cheek's outline crosses the upright at x: its bottom and top."""
    ys = []
    n = len(CHEEK)
    for i in range(n):
        (x0, y0), (x1, y1) = CHEEK[i], CHEEK[(i + 1) % n]
        if (x0 - x) * (x1 - x) <= 0 and x0 != x1:
            ys.append(y0 + (y1 - y0) * (x - x0) / (x1 - x0))
    return min(ys), max(ys)


def field_gun():
    BONES[:] = ["gun", "wheel0", "wheel1", "strike"]
    tb = BARREL_M @ rot("z", -math.pi / 2)
    # The barrel, turned: the cascabel's button and neck, the base ring and its ogee, the first reinforce and its
    # ring, the second reinforce and its ring, the chase with its astragal, the swelling muzzle and the bore.
    out = [(0.0, -0.585), (0.018, -0.583), (0.034, -0.573), (0.044, -0.556), (0.047, -0.54), (0.044, -0.522), (0.034, -0.508), (0.022, -0.5), (0.019, -0.49), (0.022, -0.478), (0.03, -0.472)]
    out += [(0.075, -0.468), (0.11, -0.46), (0.135, -0.448), (0.146, -0.435), (0.152, -0.418), (0.152, -0.405), (0.146, -0.4), (0.146, -0.385), (0.15, -0.378), (0.15, -0.37), (0.144, -0.365)]
    out += [(0.142, -0.08), (0.148, -0.075), (0.153, -0.065), (0.153, -0.055), (0.147, -0.05), (0.14, -0.045)]
    out += [(0.137, 0.22), (0.144, 0.225), (0.147, 0.235), (0.147, 0.245), (0.141, 0.25), (0.128, 0.255)]
    out += [(0.11, 0.70), (0.114, 0.705), (0.118, 0.713), (0.118, 0.72), (0.114, 0.727), (0.108, 0.732)]
    out += [(0.1, 0.80), (0.104, 0.84), (0.114, 0.875), (0.124, 0.905), (0.13, 0.925), (0.132, 0.94), (0.132, 0.952), (0.127, 0.958)]
    out += [(0.09, 0.962), (0.06, 0.96), (0.054, 0.955), (0.052, 0.94), (0.052, 0.62), (0.0, 0.62)]
    Piece("barrel", lathe(out, 48, "bronze").moved(tb), "bronze", "strike", sharp=55)
    # The trunnions and their rimbases, each side.
    for s in (-1, 1):
        tr = lathe([(0.0, 0.12), (0.062, 0.12), (0.062, 0.148), (0.052, 0.156), (0.042, 0.158), (0.042, 0.238), (0.036, 0.248), (0.0, 0.248)], 24, "bronze")
        Piece(f"trunnion{s}", tr.moved(BARREL_M @ rot("x", s * math.pi / 2)), "bronze", "strike", sharp=55)
        # The dolphins (lifting handles) over the trunnions.
        d = [(0.0, 0.132, s * 0.045), (0.035, 0.192, s * 0.045), (0.11, 0.205, s * 0.045), (0.165, 0.128, s * 0.045)]
        Piece(f"dolphin{s}", tube(d, 0.012, 0.011, n=10, paint="bronze", samples=14).moved(BARREL_M), "bronze", "strike")
    # The vent's field and a founder's mark on the first reinforce (raised a little, for the pictures).
    Piece("vent", lathe([(0.0, 0.0), (0.024, 0.0), (0.024, 0.006), (0.012, 0.008), (0.006, 0.004), (0.0, 0.004)], 16, "bronze").moved(BARREL_M @ at(-0.34, 0.143, 0)), "bronze", "strike", role="detail")
    mark = [loft([{"c": (-0.2 + 0.034 * math.cos(t), 0.145, 0.034 * math.sin(t)), "a": 0.003, "b": 0.0035} for t in np.linspace(0, 2 * math.pi, 33)], n=6, paint="bronze", caps=(False, False))]
    for k in range(8):
        a = k * math.pi / 4
        mark.append(ellipsoid((0.018 if k % 2 == 0 else 0.011, 0.003, 0.004), (0, 0, 0), "bronze", 8, 4).moved(at(-0.2, 0.146, 0) @ rot("y", a) @ at(0.01, 0, 0)))
    Piece("mark", Shape.join(mark).moved(BARREL_M), "bronze", "strike", role="detail")
    # The side's band round the chase.
    r0, r1 = chase_r(0.30), chase_r(0.34)
    Piece("band", lathe([(r0 + 0.001, 0.300), (r0 + 0.0045, 0.302), (r1 + 0.0045, 0.338), (r1 + 0.001, 0.340)], 48, "paint", closed=(False, False)).moved(tb), "paint", "strike", role="team")
    # The carriage: two cheeks of oak (closing in toward the trail), stepped behind the trunnions.
    for s in (-1, 1):
        sh = slab(CHEEK, 0.07, "wood")
        v = sh.v.copy()
        v[:, 2] = s * (cheek_z(v[:, 0]) + v[:, 2] * s)
        sh.v = v
        Piece(f"cheek{s}", sh, "wood", "gun", bevel=0.01, segments=2, sharp=50)
        # Iron bands round the cheek, bolts through it, and the cap-square strapped over the trunnion.
        for x in (-0.66, -0.36, 0.2):
            lo, hi = cheek_span(x)
            z = cheek_z(x)
            Piece(f"strap{s}{x}", box((0.035, hi - lo + 0.012, 0.082), (x, (lo + hi) / 2, s * z), "iron"), "iron", "gun", bevel=0.004, segments=1)
        for x in (-0.78, -0.6, -0.5, -0.24, -0.08, 0.1, 0.24):
            lo, hi = cheek_span(x)
            z = cheek_z(x)
            yy = lo + (hi - lo) * (0.35 if x != 0.1 else 0.22)
            Piece(f"bolt{s}{x}", hexbolt((x, yy, s * (z + 0.035)), (0, 0, s), 0.012, 0.009), "iron", "gun")
        cs = [{"c": (0.1 + 0.05 * math.cos(a), 0.72 + 0.05 * math.sin(a), s * 0.195), "a": 0.006, "b": 0.04, "p": 6, "u": (math.cos(a), math.sin(a), 0)} for a in np.linspace(-0.25, math.pi + 0.25, 16)]
        cs = [{"c": (0.2, 0.675, s * 0.195), "a": 0.006, "b": 0.04, "p": 6, "u": (0.5, 1, 0)}] + cs + [{"c": (-0.0, 0.705, s * 0.195), "a": 0.006, "b": 0.04, "p": 6, "u": (0, 1, 0)}]
        Piece(f"capsquare{s}", loft(cs, n=8, paint="iron", caps=(True, True), cap_len=0.004), "iron", "gun")
        for x, y in ((0.185, 0.686), (0.015, 0.712)):
            Piece(f"capbolt{s}{x}", hexbolt((x, y + 0.006, s * 0.195), (0, 1, 0), 0.011, 0.008), "iron", "gun")
        # Rings for the handspikes and the drag ropes at the trail.
        ring = loft([{"c": (-0.72 + 0.03 * math.cos(t), 0.12 + 0.03 * math.sin(t), s * (cheek_z(-0.72) + 0.045)), "a": 0.006, "b": 0.006} for t in np.linspace(0, 2 * math.pi, 17)], n=6, paint="iron", caps=(False, False))
        Piece(f"ring{s}", ring, "iron", "gun")
        Piece(f"eye{s}", hexbolt((-0.72, 0.15, s * (cheek_z(-0.72) + 0.035)), (0, 0, s), 0.01, 0.012), "iron", "gun")
    # Transoms, the stool bed and the quoin (the wedge that sets the barrel's rise), the trail's end and its plate.
    for x, y0, y1 in ((0.24, 0.42, 0.56), (-0.2, 0.3, 0.42), (-0.7, 0.07, 0.2)):
        w = cheek_z(x) - 0.03
        Piece(f"transom{x}", box((0.09, y1 - y0, 2 * w), (x, (y0 + y1) / 2, 0), "wood"), "wood", "gun", bevel=0.008)
    w = cheek_z(-0.2) - 0.03
    Piece("stool", box((0.36, 0.03, 2 * w), (-0.2, 0.455, 0), "wood"), "wood", "gun", bevel=0.006)
    Piece("quoin", extrude_z([(-0.40, 0.47), (-0.06, 0.47), (-0.06, 0.495), (-0.40, 0.528)], -0.075, 0.075, "woodDark"), "woodDark", "gun", bevel=0.006)
    Piece("quoinGrip", tube([(-0.40, 0.49, -0.03), (-0.44, 0.495, -0.03), (-0.44, 0.505, 0.03), (-0.40, 0.505, 0.03)], 0.006, n=6, paint="iron", samples=10), "iron", "gun")
    w = cheek_z(-0.84) + 0.04
    Piece("trailPlate", extrude_z([(-0.885, 0.16), (-0.885, 0.05), (-0.8, -0.004), (-0.6, 0.07), (-0.6, 0.08), (-0.8, 0.008), (-0.875, 0.055), (-0.875, 0.16)], -w, w, "iron"), "iron", "gun", bevel=0.002, segments=1)
    lun = loft([{"c": (-0.8 + 0.05 * math.cos(t), 0.205, 0.05 * math.sin(t)), "a": 0.01, "b": 0.012, "u": (0, 1, 0)} for t in np.linspace(0, 2 * math.pi, 25)], n=8, paint="iron", caps=(False, False))
    Piece("lunette", lun, "iron", "gun")
    # The axle tree: a beam of oak and the iron arms the wheels turn on, linchpins at their ends.
    Piece("axletree", box((0.11, 0.1, 0.62), (0.1, 0.44, 0), "woodDark"), "woodDark", "gun", bevel=0.008)
    for s in (-1, 1):
        arm = lathe([(0.0, 0.28), (0.036, 0.28), (0.033, 0.48), (0.026, 0.5), (0.0, 0.5)], 16, "iron").moved(at(0.1, 0.42, 0) @ rot("x", s * math.pi / 2))
        Piece(f"axle{s}", arm, "iron", "gun", sharp=50)
        Piece(f"linchpin{s}", tube([(0.1, 0.48, s * 0.475), (0.1, 0.4, s * 0.475)], 0.006, n=6, paint="iron"), "iron", "gun")
    # The rammer and sponge on hooks along the near cheek, a bucket by the trail.
    A, B = np.array([-0.8, 0.14, 0.245]), np.array([-0.3, 0.5, 0.245])
    d = norm(B - A)
    Piece("staff", tube([A, B], 0.013, n=10, paint="wood"), "wood", "gun")
    Piece("sponge", tube([B - d * 0.02, B + d * 0.12], 0.04, 0.04, n=14, paint="canvas"), "canvas", "gun")
    Piece("rammer", tube([A - d * 0.05, A + d * 0.0], 0.04, 0.04, n=14, paint="woodDark"), "woodDark", "gun")
    for t in (0.25, 0.7):
        c = A + (B - A) * t
        Piece(f"hook{t}", tube([c + (0, -0.02, -0.04), c + (0, -0.02, 0.0), c + (0, 0.02, 0.0)], 0.005, n=6, paint="iron", samples=8), "iron", "gun")
    bk = np.array([-0.6, 0.0, 0.42])
    Piece("bucket", lathe([(0.0, 0.006), (0.075, 0.006), (0.078, 0.0), (0.09, 0.16), (0.086, 0.165), (0.072, 0.02), (0.0, 0.02)], 18, "woodDark").moved(at(*bk)), "woodDark", "gun", grain=lambda P: np.stack([(P[:, 1] - 0.0) * 1.0, np.arctan2(P[:, 2] - bk[2], P[:, 0] - bk[0]) * 0.1, P[:, 2] * 0], 1))
    for h in (0.03, 0.13):
        Piece(f"hoop{h}", lathe([(0.076 + h * 0.08, h), (0.082 + h * 0.08, h + 0.004), (0.082 + h * 0.08, h + 0.016), (0.076 + h * 0.08, h + 0.02)], 18, "iron", closed=(False, False)).moved(at(*bk)), "iron", "gun")
    Piece("bail", tube([bk + (0.09, 0.15, 0), bk + (0.06, 0.26, 0), bk + (-0.06, 0.26, 0), bk + (-0.09, 0.15, 0)], 0.005, n=6, paint="iron", samples=12), "iron", "gun")
    # The wheels: a turned nave with its iron hoops, fourteen spokes, the felloes and the iron tyre with its bolts.
    for i, c in enumerate(GUN_WHEELS):
        c = np.array(c)
        s = 1 if c[2] > 0 else -1
        bone = f"wheel{i}"
        m = at(*c) @ rot("x", s * math.pi / 2)
        nave = [(0.0, -0.1), (0.04, -0.1), (0.056, -0.088), (0.07, -0.065), (0.078, -0.035), (0.08, 0.0), (0.078, 0.035), (0.07, 0.065), (0.056, 0.088), (0.04, 0.1), (0.0, 0.1)]
        Piece(f"nave{i}", lathe(nave, 24, "woodDark").moved(m), "woodDark", bone, grain=lambda P, c=c: np.stack([(P[:, 2] - c[2]) * 3, np.arctan2(P[:, 1] - c[1], P[:, 0] - c[0]) * 0.1, P[:, 0] * 0], 1))
        for h in (-0.075, 0.06):
            Piece(f"navehoop{i}{h}", lathe([(0.072, h), (0.08, h + 0.002), (0.08, h + 0.014), (0.072, h + 0.016)], 24, "iron", closed=(False, False)).moved(m), "iron", bone)
        Piece(f"cap{i}", lathe([(0.0, 0.1), (0.042, 0.1), (0.042, 0.118), (0.03, 0.128), (0.0, 0.13)], 18, "iron").moved(m), "iron", bone)
        for k in range(14):
            a = k / 14 * 2 * math.pi
            dirv = np.array([math.cos(a), math.sin(a), 0])
            secs = []
            for t in np.linspace(0, 1, 5):
                rr = 0.06 + t * 0.29
                secs.append({"c": c + dirv * rr + np.array([0, 0, s * (0.012 * (1 - t) - 0.004)]), "a": 0.021 - 0.006 * t, "b": 0.014 - 0.003 * t, "u": (0, 0, 1)})
            Piece(f"spoke{i}{k}", loft(secs, n=8, paint="wood", caps=(False, False)), "wood", bone)
        fel = [{"c": c + np.array([math.cos(t), math.sin(t), 0]) * 0.362, "a": 0.034, "b": 0.038, "p": 5, "u": (math.cos(t), math.sin(t), 0)} for t in np.linspace(0, 2 * math.pi, 65)]
        Piece(f"felloe{i}", loft(fel, n=12, paint="wood", caps=(False, False)), "wood", bone, grain=ring_grain(c))
        tyre = [{"c": c + np.array([math.cos(t), math.sin(t), 0]) * 0.411, "a": 0.0105, "b": 0.042, "p": 6, "u": (math.cos(t), math.sin(t), 0)} for t in np.linspace(0, 2 * math.pi, 73)]
        Piece(f"tyre{i}", loft(tyre, n=10, paint="iron", caps=(False, False)), "iron", bone)
        for k in range(7):
            a = (k + 0.5) / 7 * 2 * math.pi
            for side in (-1, 1):
                p = c + np.array([math.cos(a) * 0.37, math.sin(a) * 0.37, side * 0.038])
                Piece(f"tbolt{i}{k}{side}", hexbolt(p, (0, 0, side), 0.009, 0.006), "iron", bone, role="detail" if side != s else "low")
            # (The joints between the felloes, a thin iron plate across each.)
            Piece(f"dowel{i}{k}", box((0.012, 0.05, 0.08), (0, 0, 0), "iron").moved(at(*(c + np.array([math.cos(a + math.pi / 7), math.sin(a + math.pi / 7), 0]) * 0.362)) @ rot("z", a + math.pi / 7)), "iron", bone, role="detail")
        for k in range(28):
            a = k / 28 * 2 * math.pi
            Piece(f"nail{i}{k}", ellipsoid((0.007, 0.004, 0.007), (0, 0, 0), "iron", 8, 4).moved(at(*(c + np.array([math.cos(a), math.sin(a), 0]) * 0.4215)) @ rot("z", a - math.pi / 2) @ rot("x", math.pi)), "iron", bone, role="detail")
    joints = {"wheel0": list(GUN_WHEELS[0]), "wheel1": list(GUN_WHEELS[1]), "strike": [0.1, 0.72, 0.0]}
    return {"joints": joints, "radius": {"wheel0": GUN_R, "wheel1": GUN_R}, "muzzle": 0.96}

# ─────────────── the tank ───────────────
TZ = 0.46  # the tracks' middles (±z)
LINK_IN, LINK_OUT = 0.012, 0.024  # a link's inner face and its pads' faces from the line its pins run along
ROAD = [(-0.80 + i * 0.32, LINK_OUT + LINK_IN + 0.14) for i in range(6)]
ROAD_R = 0.14
IDLER, IDLER_R = (1.02, 0.30), 0.12
SPROCKET, SPROCKET_R = (-1.04, 0.31), 0.13
ROLLERS, ROLLER_R = [(-0.5, 0.44), (0.0, 0.445), (0.5, 0.44)], 0.045
TP = np.array([-0.1, 0.84, 0.0])  # the turret's pivot
SP = TP + (0.46, 0.13, 0)  # the gun's


def track_path(pitch=0.075):
    """The line the track's pins run along: the belt round the wheels (each wheel's rim and the link's inner half), as
    a closed polyline counter-clockwise seen from +z, and the pitch that fits it a whole number of times."""
    circles = [(x, y, ROAD_R + LINK_IN) for x, y in ROAD] + [(*IDLER, IDLER_R + LINK_IN), (*SPROCKET, SPROCKET_R + LINK_IN)] + [(x, y, ROLLER_R + LINK_IN) for x, y in ROLLERS]
    pts = []
    for cx, cy, r in circles:
        for t in np.linspace(0, 2 * math.pi, 720, endpoint=False):
            pts.append((cx + r * math.cos(t), cy + r * math.sin(t)))
    pts = sorted(set((round(x, 6), round(y, 6)) for x, y in pts))

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

    lower, upper = [], []
    for p in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], p) <= 0:
            lower.pop()
        lower.append(p)
    for p in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], p) <= 0:
            upper.pop()
        upper.append(p)
    hull = np.array(lower[:-1] + upper[:-1])
    seg = np.linalg.norm(np.roll(hull, -1, 0) - hull, axis=1)
    L = seg.sum()
    n = int(round(L / pitch))
    return hull, L, L / n, n


def link_shape(p, simple=False):
    """One link (its own frame: x along the track, pins at ±p/2; y outward; z across): a steel shoe with two rubber
    pads outside, a guide horn inside, its pin, and the end connectors that clamp it to the next."""
    parts = []
    parts.append(box((p * 0.8, LINK_IN + 0.01, 0.19), (0, (-LINK_IN + 0.01) / 2, 0), "metal"))
    for s in (-1, 1):
        parts.append(box((p * 0.68, LINK_OUT - 0.01, 0.075), (0, (0.01 + LINK_OUT) / 2, s * 0.05), "rubber"))
    horn = extrude_z([(-0.17 * p, -LINK_IN), (0.17 * p, -LINK_IN), (0.09 * p, -0.055), (-0.09 * p, -0.055)], -0.016, 0.016, "metal")
    parts.append(horn)
    if not simple:
        parts.append(lathe([(0.0, -0.104), (0.0095, -0.104), (0.0095, 0.104), (0.0, 0.104)], 10, "metal").moved(at(p / 2, 0, 0) @ rot("x", math.pi / 2)))
        for s in (-1, 1):
            parts.append(box((p * 0.9, 0.028, 0.016), (p / 2, 0, s * 0.105), "metal"))
    return parts


def wheel_disc(r, rubber, kind="metal", n=24):
    """A road wheel's disc turned round z (outer face +z), its rubber tyre."""
    if n < 16:
        disc = lathe([(0.0, -0.022), (r - 0.022, -0.022), (r - 0.022, 0.022), (0.0, 0.022)], n, kind)
    else:
        disc = lathe([(0.0, -0.022), (r - 0.026, -0.022), (r - 0.022, -0.026), (r - 0.022, 0.026), (r - 0.026, 0.022), (0.065, 0.014), (0.05, 0.02), (0.042, 0.03), (0.0, 0.03)], n, kind)
    out = [disc]
    if rubber:
        out.append(lathe([(r - 0.024, -0.025), (r - 0.004, -0.025), (r, -0.02), (r, 0.02), (r - 0.004, 0.025), (r - 0.024, 0.025)], n + 4, "rubber", closed=(False, False)))
    return out


def toothed(r_root, r_tip, n, width):
    pts = []
    for k in range(n):
        for f, rr in ((0.0, r_root), (0.18, r_root), (0.32, r_tip), (0.68, r_tip), (0.82, r_root)):
            a = (k + f) / n * 2 * math.pi
            pts.append((rr * math.cos(a), rr * math.sin(a)))
    return slab(pts, width, "metal")


def beads(path, r=0.006, step=0.007):
    """A weld's beads along a line (for the pictures)."""
    P = np.asarray(path, dtype=np.float64)
    out = []
    for a, b in zip(P[:-1], P[1:]):
        L = np.linalg.norm(b - a)
        for t in np.arange(0, L, step):
            c = a + (b - a) * t / L
            out.append(ellipsoid((r, r * 0.6, r), c, "paint", 6, 4))
    return Shape.join(out)


def tank():
    wheels = [(x, y, s * TZ, ROAD_R, "road") for s in (-1, 1) for x, y in ROAD]
    wheels += [(*IDLER, s * TZ, IDLER_R, "idler") for s in (-1, 1)] + [(*SPROCKET, s * TZ, SPROCKET_R, "sprocket") for s in (-1, 1)]
    wheels += [(x, y, s * TZ, ROLLER_R, "roller") for s in (-1, 1) for x, y in ROLLERS]
    BONES[:] = ["tank", "turret", "strike"] + [f"w{i}" for i in range(len(wheels))]
    path, L, pitch, count = track_path()
    # ── the hull: a lower hull between the tracks, an upper one over them with its glacis, plates welded.
    upper = [(-1.13, 0.78), (-1.12, 0.56), (1.08, 0.56), (1.17, 0.60), (0.66, 0.82), (-1.08, 0.82)]
    Piece("upperHull", extrude_z(upper, -0.6, 0.6), "paint", "tank", bevel=0.012, segments=2)
    lower = [(-1.08, 0.26), (-0.96, 0.16), (0.84, 0.16), (0.98, 0.26), (1.10, 0.56), (-1.12, 0.56)]
    Piece("lowerHull", extrude_z(lower, -0.33, 0.33), "paint", "tank", bevel=0.01, segments=2)
    welds = [[(0.66, 0.822, -0.58), (0.66, 0.822, 0.58)], [(1.17, 0.6, -0.58), (1.17, 0.6, 0.58)], [(1.10, 0.562, -0.33), (1.10, 0.562, 0.33)]]
    for s in (-1, 1):
        welds.append([(1.17, 0.6, s * 0.602), (0.66, 0.822, s * 0.602)])
        welds.append([(-1.08, 0.822, s * 0.602), (0.66, 0.822, s * 0.602)])
    Piece("welds", Shape.join([beads(w) for w in welds]), "paint", "tank", role="detail")
    # The driver's hatch and his periscopes, headlights with their guards, tow hooks, the spare links on the glacis.
    Piece("hatchD", lathe([(0.0, 0.0), (0.12, 0.0), (0.12, 0.018), (0.105, 0.03), (0.0, 0.032)], 28, "paint").moved(at(0.5, 0.82, 0)), "paint", "tank", sharp=50)
    Piece("hatchHinge", box((0.04, 0.03, 0.12), (0.37, 0.835, 0), "paint"), "paint", "tank", bevel=0.006)
    Piece("hatchHandle", tube([(0.56, 0.85, -0.04), (0.58, 0.87, -0.03), (0.58, 0.87, 0.03), (0.56, 0.85, 0.04)], 0.006, n=6, paint="metal", samples=10), "metal", "tank")
    for z in (-0.11, 0.0, 0.11):
        Piece(f"periscope{z}", box((0.06, 0.05, 0.08), (0.645, 0.84, z), "paint"), "paint", "tank", bevel=0.008)
        Piece(f"pglass{z}", box((0.012, 0.028, 0.06), (0.677, 0.845, z), "glass"), "glass", "tank", bevel=0.003, segments=1)
    for s in (-1, 1):
        hl = at(1.02, 0.72, s * 0.5) @ rot("z", -math.pi / 2)
        Piece(f"light{s}", lathe([(0.0, -0.05), (0.045, -0.05), (0.05, 0.0), (0.054, 0.035), (0.05, 0.04), (0.0, 0.04)], 20, "metal").moved(hl), "metal", "tank", sharp=50)
        Piece(f"lens{s}", ellipsoid((0.006, 0.044, 0.044), (1.062, 0.72, s * 0.5), "glass", 14, 8), "glass", "tank")
        Piece(f"guard{s}", Shape.join([tube([(1.0, 0.68, s * 0.5 + d), (1.09, 0.7, s * 0.5 + d), (1.09, 0.78, s * 0.5 + d), (1.0, 0.78, s * 0.5 + d)], 0.006, n=6, paint="metal", samples=12) for d in (-0.05, 0.05)]), "metal", "tank")
        for x, y in ((1.13, 0.47), (-1.13, 0.4)):
            sx = 1 if x > 0 else -1
            Piece(f"hook{s}{x}", tube([(x, y + 0.04, s * 0.22), (x + sx * 0.06, y + 0.04, s * 0.22), (x + sx * 0.08, y, s * 0.22), (x + sx * 0.06, y - 0.03, s * 0.22)], 0.016, n=10, paint="metal", samples=12), "metal", "tank")
    # (Two spare links on the glacis.)
    slope = math.atan2(0.82 - 0.60, 0.66 - 1.17)
    for k, z in enumerate((-0.28, 0.28)):
        c = np.array([0.95, 0.70 + 0.012, z])
        m = at(*c) @ rot("z", slope - math.pi) @ rot("y", math.pi / 2)
        for j, sh in enumerate(link_shape(pitch)):
            Piece(f"spare{k}{j}", sh.moved(m), sh.paint[0], "tank", bevel=0.003, segments=1)
    # ── side skirts (bolted panels, rubber flaps under them), mudguards, the engine deck and the back.
    for s in (-1, 1):
        panels = [[(-1.14, 0.31), (-0.68, 0.31), (-0.68, 0.585), (-1.14, 0.585)]] + [[(x0, 0.31), (x0 + 0.44, 0.31), (x0 + 0.44, 0.585), (x0, 0.585)] for x0 in (-0.66, -0.2, 0.26)] + [[(0.72, 0.31), (1.03, 0.31), (1.17, 0.49), (1.17, 0.585), (0.72, 0.585)]]
        for k, pn in enumerate(panels):
            Piece(f"skirt{s}{k}", extrude_z(pn, s * 0.607 - 0.009, s * 0.607 + 0.009), "paint", "tank", bevel=0.005, segments=1)
            x0, x1 = pn[0][0], pn[1][0]
            Piece(f"flap{s}{k}", box((x1 - x0 - 0.02, 0.05, 0.01), ((x0 + x1) / 2, 0.29, s * 0.603), "rubber"), "rubber", "tank", bevel=0.003, segments=1)
            for x in np.linspace(x0 + 0.05, max(pn[i][0] for i in range(len(pn))) - 0.05, 3):
                Piece(f"sbolt{s}{k}{x}", hexbolt((x, 0.555, s * 0.616), (0, 0, s), 0.009, 0.006, "metal"), "metal", "tank")
        Piece(f"mudF{s}", extrude_z([(1.17, 0.585), (1.17, 0.605), (1.26, 0.55), (1.255, 0.535)], s * 0.43 - 0.18, s * 0.43 + 0.18), "paint", "tank", bevel=0.004, segments=1)
        Piece(f"mudR{s}", extrude_z([(-1.12, 0.57), (-1.12, 0.59), (-1.24, 0.5), (-1.235, 0.485)], s * 0.43 - 0.18, s * 0.43 + 0.18), "paint", "tank", bevel=0.004, segments=1)
        # Suspension arms from the hull to each road wheel's hub, bump stops over them.
        for x, y in ROAD:
            Piece(f"arm{s}{x}", tube([(x + 0.14, 0.29, s * 0.35), (x, y, s * 0.37)], 0.028, 0.024, n=10, paint="paint"), "paint", "tank")
            Piece(f"stop{s}{x}", box((0.06, 0.05, 0.05), (x + 0.05, 0.34, s * 0.355), "metal"), "metal", "tank", bevel=0.008)
        for x, y in ROLLERS:
            Piece(f"rollerArm{s}{x}", tube([(x, y, s * 0.33), (x, y, s * 0.42)], 0.018, n=8, paint="metal"), "metal", "tank")
        # The tow cable along the hull's edge in its clamps, a shovel and a pick on the near and far side.
        cab = [(-0.95, 0.835, s * 0.575), (0.35, 0.835, s * 0.575)]
        Piece(f"cable{s}", tube(cab, 0.012, n=8, paint="metal"), "metal", "tank")
        for x in (-0.8, -0.3, 0.2):
            Piece(f"clamp{s}{x}", box((0.03, 0.03, 0.04), (x, 0.835, s * 0.575), "paint"), "paint", "tank", bevel=0.005)
        for x in (-0.95, 0.35):
            Piece(f"eye{s}{x}", loft([{"c": (x + math.copysign(0.035, x) + 0.035 * math.cos(t), 0.835, s * 0.575 + 0.035 * math.sin(t)), "a": 0.01, "b": 0.01} for t in np.linspace(0, 2 * math.pi, 17)], n=6, paint="metal", caps=(False, False)), "metal", "tank")
        if s > 0:
            Piece("shovelHandle", tube([(-0.2, 0.838, 0.48), (0.42, 0.838, 0.48)], 0.013, n=8, paint="wood"), "wood", "tank")
            Piece("shovelBlade", extrude_z([(0.42, 0.832), (0.58, 0.826), (0.62, 0.832), (0.58, 0.838), (0.42, 0.844)], 0.42, 0.54, "metal").moved(at(0, 0, 0)), "metal", "tank", bevel=0.003, segments=1)
        else:
            Piece("pickHandle", tube([(-0.2, 0.838, -0.48), (0.38, 0.838, -0.48)], 0.014, n=8, paint="wood"), "wood", "tank")
            Piece("pickHead", tube([(0.33, 0.84, -0.62 + 0.0), (0.33, 0.84, -0.48), (0.33, 0.84, -0.34)], 0.014, 0.006, n=8, paint="metal"), "metal", "tank")
    deck = [(-1.02, 0.82), (-0.45, 0.82), (-0.45, 0.835), (-1.02, 0.835)]
    Piece("deckFrame", extrude_z(deck, -0.44, 0.44), "paint", "tank", bevel=0.004, segments=1)
    for k in range(14):
        x = -0.99 + k * 0.04
        Piece(f"slat{k}", box((0.014, 0.012, 0.8), (x, 0.842, 0), "metal"), "metal", "tank", bevel=0.003, segments=1)
    for z in (-0.25, 0.25):
        Piece(f"plate{z}", lathe([(0.0, 0.0), (0.1, 0.0), (0.1, 0.012), (0.09, 0.016), (0.0, 0.016)], 24, "paint").moved(at(-0.27, 0.82, z)), "paint", "tank", sharp=50)
        for a in np.linspace(0, 2 * math.pi, 8, endpoint=False):
            Piece(f"pbolt{z}{a}", hexbolt((-0.27 + 0.08 * math.cos(a), 0.836, z + 0.08 * math.sin(a)), (0, 1, 0), 0.007, 0.005, "metal"), "metal", "tank", role="detail")
    for k in range(6):
        Piece(f"louvre{k}", box((0.012, 0.02, 0.7), (-1.135, 0.63 + k * 0.025, 0), "metal").moved(at(-1.135, 0.63 + k * 0.025, 0) @ rot("z", 0.6) @ at(1.135, -(0.63 + k * 0.025), 0)), "metal", "tank", bevel=0.002, segments=1)
    for s in (-1, 1):
        Piece(f"can{s}", box((0.06, 0.2, 0.15), (-1.17, 0.5, s * 0.3), "paint"), "paint", "tank", bevel=0.012)
        Piece(f"canHandle{s}", tube([(-1.17, 0.6, s * 0.3 - 0.04), (-1.17, 0.625, s * 0.3), (-1.17, 0.6, s * 0.3 + 0.04)], 0.006, n=6, paint="paint", samples=8), "paint", "tank")
        Piece(f"tail{s}", box((0.02, 0.05, 0.08), (-1.14, 0.72, s * 0.52), "glass"), "glass", "tank", bevel=0.004)
    # ── the turret: a faceted shell of welded plates, a wedge to each side of the gun; the side's band round it.
    half = [(0.60, 0.13), (0.38, 0.50), (-0.42, 0.53), (-0.72, 0.40)]
    halfT = [(0.50, 0.11), (0.32, 0.45), (-0.40, 0.48), (-0.70, 0.36)]
    bottom = half + [(x, -z) for x, z in reversed(half)]
    top = halfT + [(x, -z) for x, z in reversed(halfT)]
    h0, h1 = 0.02, 0.28
    Piece("turret", prism([(x, z) for x, z in bottom], top, h0, h1).moved(at(*TP)), "paint", "turret", bevel=0.012, segments=2)
    Piece("ring", lathe([(0.47, -0.02), (0.5, -0.02), (0.5, 0.03), (0.0, 0.03)], 40, "paint").moved(at(*TP)), "paint", "turret", sharp=50)
    tw = []
    for k in range(len(bottom)):
        a, b = np.array(bottom[k]), np.array(top[k])
        tw.append((a, b))
    band = []
    for y in (0.19, 0.235):
        t = (y - h0) / (h1 - h0)
        band.append([(a + (b - a) * t) for a, b in tw])
    V, F = [], []
    n = len(bottom)
    for ring_i, ring in enumerate(band):
        c = np.mean(ring, 0)
        for p in ring:
            d = norm(p - c)
            q = p + d * 0.005
            V.append((TP[0] + q[0], TP[1] + (0.19 if ring_i == 0 else 0.235), q[1]))
    for j in range(n):
        j2 = (j + 1) % n
        F.append((j, j2, n + j2, n + j))
    Piece("turretBand", Shape(np.array(V), F, "paint"), "paint", "turret", role="team")
    rim = [(TP[0] + x, TP[1] + h1 + 0.003, z) for x, z in top] + [(TP[0] + top[0][0], TP[1] + h1 + 0.003, top[0][1])]
    Piece("roofWeld", beads(rim, 0.006), "paint", "turret", role="detail")
    # Its roof: the commander's cupola (vision blocks, hatch, a machine gun), the loader's hatch, the gunner's sight,
    # the commander's sight on its mast, a wind sensor, two aerials, lifting eyes.
    cup = TP + (-0.28, h1, 0.24)
    Piece("cupola", lathe([(0.0, 0.0), (0.14, 0.0), (0.14, 0.05), (0.12, 0.08), (0.0, 0.08)], 32, "paint").moved(at(*cup)), "paint", "turret", sharp=50)
    for a in np.linspace(0, 2 * math.pi, 7, endpoint=False):
        p = cup + (0.125 * math.cos(a), 0.05, 0.125 * math.sin(a))
        Piece(f"vision{a}", box((0.03, 0.022, 0.05), (0, 0, 0), "glass").moved(at(*p) @ rot("y", -a)), "glass", "turret", bevel=0.003, segments=1)
    Piece("cupHatch", lathe([(0.0, 0.0), (0.105, 0.0), (0.105, 0.018), (0.09, 0.028), (0.0, 0.03)], 28, "paint").moved(at(*(cup + (0, 0.08, 0)))), "paint", "turret", sharp=50)
    mg = cup + (0.12, 0.13, 0.0)
    Piece("mgPost", tube([cup + (0.12, 0.08, 0), mg], 0.012, n=8, paint="metal"), "metal", "turret")
    Piece("mgBody", box((0.2, 0.06, 0.05), mg + (0.02, 0.02, 0), "black"), "black", "turret", bevel=0.006)
    Piece("mgBarrel", lathe([(0.0, 0.0), (0.012, 0.0), (0.012, 0.22), (0.016, 0.22), (0.016, 0.26), (0.0, 0.26)], 10, "black").moved(at(*(mg + (0.12, 0.02, 0))) @ rot("z", -math.pi / 2)), "black", "turret", sharp=50)
    Piece("mgBox", box((0.08, 0.06, 0.05), mg + (0.0, -0.01, -0.06), "paint"), "paint", "turret", bevel=0.006)
    lh = TP + (-0.28, h1, -0.22)
    Piece("loaderHatch", lathe([(0.0, 0.0), (0.11, 0.0), (0.11, 0.018), (0.095, 0.028), (0.0, 0.03)], 28, "paint").moved(at(*lh)), "paint", "turret", sharp=50)
    Piece("loaderGrip", tube([lh + (-0.04, 0.03, -0.05), lh + (-0.03, 0.05, -0.04), lh + (-0.03, 0.05, 0.04), lh + (-0.04, 0.03, 0.05)], 0.006, n=6, paint="metal", samples=10), "metal", "turret")
    gs = TP + (0.26, h1 + 0.05, 0.3)
    Piece("gunnerSight", box((0.18, 0.1, 0.14), gs, "paint"), "paint", "turret", bevel=0.012)
    Piece("gsGlass", box((0.01, 0.06, 0.1), gs + (0.09, 0.005, 0), "glass"), "glass", "turret", bevel=0.003, segments=1)
    for z in (-0.075, 0.075):
        Piece(f"gsDoor{z}", box((0.012, 0.075, 0.07), gs + (0.105, 0.005, z * 1.1), "paint").moved(at(*(gs + (0.1, 0, z))) @ rot("y", math.copysign(0.7, z)) @ at(*(-(gs + (0.1, 0, z))))), "paint", "turret", bevel=0.003, segments=1)
    cs = TP + (0.02, h1, 0.06)
    Piece("csMast", tube([cs, cs + (0, 0.12, 0)], 0.03, n=12, paint="paint"), "paint", "turret")
    Piece("csHead", box((0.12, 0.08, 0.1), cs + (0, 0.16, 0), "paint"), "paint", "turret", bevel=0.012)
    Piece("csGlass", box((0.01, 0.05, 0.07), cs + (0.061, 0.165, 0), "glass"), "glass", "turret", bevel=0.003, segments=1)
    ws = TP + (-0.6, h1, 0.0)
    Piece("windMast", tube([ws, ws + (0, 0.2, 0)], 0.008, n=6, paint="metal"), "metal", "turret")
    Piece("windHead", tube([ws + (0, 0.2, -0.05), ws + (0, 0.2, 0.05)], 0.012, n=8, paint="black"), "black", "turret")
    for s in (-1, 1):
        ab = TP + (-0.58, h1, s * 0.32)
        Piece(f"aerialBase{s}", lathe([(0.0, 0.0), (0.035, 0.0), (0.03, 0.05), (0.012, 0.07), (0.0, 0.07)], 14, "black").moved(at(*ab)), "black", "turret")
        Piece(f"aerial{s}", tube([ab + (0, 0.07, 0), ab + (-0.03, 0.75, 0)], 0.005, 0.0025, n=5, paint="black"), "black", "turret")
        Piece(f"liftEye{s}", loft([{"c": TP + (0.3, h1 + 0.03 + 0.025 * math.sin(t), s * 0.38 + 0.025 * math.cos(t)), "a": 0.007, "b": 0.007} for t in np.linspace(0, 2 * math.pi, 15)], n=6, paint="metal", caps=(False, False)), "metal", "turret")
        # Smoke dischargers, four to a side, and stowage boxes on the turret's sides.
        base = TP + (0.22, 0.16, s * 0.47)
        for i in range(4):
            q = base + (0.04 * (i % 2), 0.045 * (i // 2), 0)
            m = at(*q) @ rot("y", -s * 0.5) @ rot("z", -1.0)
            Piece(f"smoke{s}{i}", lathe([(0.0, 0.0), (0.021, 0.0), (0.021, 0.1), (0.017, 0.104), (0.0, 0.104)], 12, "metal").moved(m), "metal", "turret", sharp=50)
            Piece(f"smokeCap{s}{i}", lathe([(0.0, 0.0), (0.016, 0.0), (0.016, 0.006), (0.0, 0.006)], 12, "black").moved(m @ at(0, 0.102, 0)), "black", "turret")
        Piece(f"stow{s}", box((0.4, 0.15, 0.08), TP + (-0.18, 0.1, s * 0.55), "paint"), "paint", "turret", bevel=0.012)
        for x in (-0.32, -0.04):
            Piece(f"latch{s}{x}", box((0.03, 0.04, 0.01), TP + (x, 0.13, s * 0.594), "metal"), "metal", "turret", role="detail")
    # The bustle basket behind: rails round it, a canvas roll, boxes and a can in it.
    bx0, bx1 = TP[0] - 0.72, TP[0] - 0.95
    for y in (TP[1] + 0.08, TP[1] + 0.24):
        rail = [(bx0, y, -0.4), (bx1, y, -0.4), (bx1, y, 0.4), (bx0, y, 0.4)]
        Piece(f"rail{y}", tube(rail, 0.011, n=8, paint="metal", samples=24), "metal", "turret")
    for x, z in ((bx1, -0.4), (bx1, 0.4), (bx1, 0.0), ((bx0 + bx1) / 2, -0.4), ((bx0 + bx1) / 2, 0.4)):
        Piece(f"post{x}{z}", tube([(x, TP[1] + 0.06, z), (x, TP[1] + 0.25, z)], 0.01, n=6, paint="metal"), "metal", "turret")
    Piece("basketFloor", box((0.24, 0.012, 0.8), ((bx0 + bx1) / 2, TP[1] + 0.07, 0), "metal"), "metal", "turret", bevel=0.003, segments=1)
    Piece("roll", tube([((bx0 + bx1) / 2 + 0.02, TP[1] + 0.15, -0.36), ((bx0 + bx1) / 2 + 0.02, TP[1] + 0.15, 0.06)], 0.07, n=16, paint="canvas"), "canvas", "turret")
    for k, z in enumerate((0.16, 0.3)):
        Piece(f"crate{k}", box((0.17, 0.12, 0.12), ((bx0 + bx1) / 2, TP[1] + 0.14, z), "paint"), "paint", "turret", bevel=0.01)
    # ── the gun: its mantlet, the barrel in its thermal sleeves, the bore evacuator, the muzzle and its sensor.
    Piece("mantlet", box((0.3, 0.2, 0.24), SP + (0.1, 0.0, 0), "paint"), "paint", "strike", bevel=0.03, segments=3)
    Piece("mantletSight", box((0.1, 0.06, 0.07), SP + (0.15, 0.09, -0.15), "paint"), "paint", "strike", bevel=0.01)
    gun = [(0.0, 0.24), (0.055, 0.24), (0.055, 0.27), (0.049, 0.28), (0.048, 0.54), (0.053, 0.545), (0.053, 0.565), (0.047, 0.57), (0.046, 0.7), (0.055, 0.72), (0.066, 0.75), (0.067, 0.88), (0.056, 0.91), (0.045, 0.93), (0.045, 1.08), (0.05, 1.085), (0.05, 1.105), (0.044, 1.11), (0.043, 1.25), (0.0, 1.25)]
    Piece("gun", lathe(gun, 28, "paint").moved(at(*SP) @ rot("z", -math.pi / 2)), "paint", "strike", sharp=50)
    muzzle = [(0.0, 1.245), (0.044, 1.245), (0.046, 1.26), (0.046, 1.41), (0.043, 1.42), (0.028, 1.42), (0.026, 1.3), (0.0, 1.3)]
    Piece("muzzle", lathe(muzzle, 28, "metal").moved(at(*SP) @ rot("z", -math.pi / 2)), "metal", "strike", sharp=50)
    Piece("mrs", box((0.07, 0.035, 0.04), SP + (1.36, 0.06, 0), "metal"), "metal", "strike", bevel=0.006)
    for x in (0.31, 0.62, 1.0):
        Piece(f"clampbolt{x}", hexbolt(SP + (x, 0.052, 0), (0, 1, 0), 0.007, 0.005, "metal"), "metal", "strike", role="detail")
    # ── the running gear: dual road wheels with rubber tyres, idlers, toothed sprockets, return rollers.
    joints, radius = {"turret": TP.tolist(), "strike": SP.tolist()}, {}
    rc = SPROCKET_R + LINK_IN
    teeth = max(8, int(round(2 * math.pi * rc / pitch)))
    for i, (x, y, z, r, what) in enumerate(wheels):
        name = f"w{i}"
        joints[name] = [x, y, z]
        s = 1 if z > 0 else -1
        c = np.array([x, y, z])
        if what in ("road", "idler", "roller"):
            gap = 0.055 if what != "roller" else 0.04
            for k, dz in enumerate((-gap, gap)):
                m = at(x, y, z + dz) @ rot("x", (math.pi / 2) if dz * s > 0 else (-math.pi / 2))
                parts = wheel_disc(r, what != "idler", n=12 if what == "roller" else 24)
                for j, sh in enumerate(parts):
                    Piece(f"{name}d{k}{j}", sh.moved(m), sh.paint[0], name, sharp=50)
                if dz * s > 0 and what != "roller":
                    for a in np.linspace(0, 2 * math.pi, 8, endpoint=False):
                        Piece(f"{name}b{a}", hexbolt((x + 0.034 * math.cos(a), y + 0.034 * math.sin(a), z + dz + s * 0.03), (0, 0, s), 0.006, 0.006, "metal"), "metal", name, role="detail")
            radius[name] = r + LINK_IN if what != "roller" else r + LINK_IN
            if what == "roller":
                radius[name] = r + LINK_IN
        else:
            for k, dz in enumerate((-0.085, 0.085)):
                Piece(f"{name}t{k}", toothed(r, r + 0.035, teeth, 0.03).moved(at(x, y, z + dz)), "metal", name, bevel=0.004, segments=1)
            Piece(f"{name}hub", lathe([(0.0, -0.11), (0.09, -0.11), (0.09, 0.11), (0.06, 0.13), (0.0, 0.13)], 24, "metal").moved(at(*c) @ rot("x", s * math.pi / 2)), "metal", name, sharp=50)
            for a in np.linspace(0, 2 * math.pi, 10, endpoint=False):
                Piece(f"{name}b{a}", hexbolt((x + 0.06 * math.cos(a), y + 0.06 * math.sin(a), z + s * 0.13), (0, 0, s), 0.007, 0.006, "metal"), "metal", name, role="detail")
            radius[name] = rc
    # ── the track's link, and a plainer one (for the processor's drawing), placed aside for the bake.
    places = {1: np.array([0.0, 0.03, 1.9]), 2: np.array([0.5, 0.03, 1.9])}
    for kind, simple in ((1, False), (2, True)):
        for j, sh in enumerate(link_shape(pitch, simple)):
            p = Piece(f"link{kind}{j}", sh.moved(at(*places[kind])), sh.paint[0], "tank", bevel=None if simple else 0.003, segments=1, sharp=40)
            p.link = kind
        if not simple:
            for zz in (-1, 1):
                Piece(f"lbolt{zz}", hexbolt(places[kind] + (pitch / 2, 0, zz * 0.113), (0, 0, zz), 0.007, 0.004, "metal"), "metal", "tank", role="detail")
    track = {"path": [[round(float(x), 5), round(float(y), 5)] for x, y in path], "z": [-TZ, TZ], "pitch": round(float(pitch), 6), "count": count}
    print("TRACK", round(L, 3), "m", count, "links of", round(pitch, 4), flush=True)
    return {"joints": joints, "radius": radius, "muzzle": 1.42, "track": track}, places

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(WORK, exist_ok=True)
    for which in WHICH:
        reset()
        PIECES.clear()
        MATS.clear()
        if which == "gun":
            extras = field_gun()
            low, hi, details = build("gun", "m2.glb", extras)
            eye, look = (2.4, 1.3, 2.6), (-0.2, 0.5, 0.0)
        else:
            extras, places = tank()
            low, hi, details = build("tank", "m3.glb", extras, places)
            eye, look = (3.4, 1.9, 3.6), (0.0, 0.55, 0.0)
        if os.environ.get("PREVIEW"):
            preview(os.path.join(WORK, f"{which}.png"), [hi] + [p.part.obj for p in details] + [p.part.obj for p in PIECES if p.role == "team"], eye, look)
