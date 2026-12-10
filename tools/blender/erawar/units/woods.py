"""
The woods of 시대 전쟁 (trees.glb), modelled in Blender as an artist makes game trees (see ../README.md): eight trees
(two spruces, a Scots pine, two oaks, a beech, a birch, a hazel bush), each a trunk and boughs of real bark and a
crown of leaf cards; and the grass tufts along the lane.

The leaf cards' picture is rendered, not painted: twigs and sprays are modelled leaf by leaf and needle by needle
(lobed oak leaves, toothed beech, birch and hazel leaves on their twigs, a spruce spray, a fir's, a pine's tufts of
long needles, a tuft of grass), laid out on one sheet and rendered from straight above by Cycles (their colour, their
own shade, and the way each leaf faces, for the cards' relief) into one picture with its cut-out. The bark is four
tiles (a spruce's scaly bark, an oak's furrows, a beech's smooth grey skin, a birch's white bark with its black
marks), baked by Cycles from a turned trunk so that they tile round a trunk and along it. Each tree's shade (deep in
its crown, under its boughs, at its foot) is baked by Cycles into its vertices.

    blender -b --python woods.py -- <out dir> <work dir>

writes <out dir>/trees.glb and <work dir>/tex/leaves.png (with its cut-out), leaves_n.png, bark<k>(_n).png (webp.py
and woods-webp below make them WebP for the game). In the GLB a tree <k> has `t<k>b` (its wood, on bark tile
`extras.bark[k]`), `t<k>l` (its leaf cards) and `t<k>h` (its crown as a solid, for the processor's draw); `grass` is a
tuft of grass. Their vertices' colour is the baked shade (times the leaves' own colour for `t<k>h`).
"""
import math, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
import machine as M
from lib import Shape, lathe, ellipsoid, rot, at, norm, g2b, b2g, catmull, reset  # noqa

ARGV = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
OUT = ARGV[0] if ARGV else "/tmp/woods-out"
WORK = ARGV[1] if len(ARGV) > 1 else "/tmp/woods-work"
ONLY = ARGV[2:]
LEAF_W, LEAF_H = 2048, 1024
SAMPLES = int(os.environ.get("BAKE_SAMPLES", "32"))
rng = np.random.default_rng(11)


def R(a, b):
    return float(rng.uniform(a, b))


# ─────────────── the leaf sheet ───────────────
# Eight cells of 1 × 1 m on a sheet 4 × 2 (Blender's x right, y up, the camera above): 0 spruce spray, 1 pine tuft,
# 2 oak twig, 3 beech spray, 4 birch twigs, 5 hazel twig, 6 fir spray, 7 grass tuft.
CELLS = {"spray": 0, "pine": 1, "oak": 2, "beech": 3, "birch": 4, "hazel": 5, "fir": 6, "grass": 7}


def cell_origin(k):
    """A cell's lower left corner on the sheet (Blender frame)."""
    c, r = k % 4, k // 4
    return np.array([-2.0 + c, 1.0 - (r + 1), 0.0])


def cell_uv(k, x, y):
    """A point of a cell (0..1 across, 0..1 up) as the picture's coordinates (u right, v down)."""
    c, r = k % 4, k // 4
    return np.stack([(c + np.asarray(x)) / 4.0, (r + 1 - np.asarray(y)) / 2.0], -1)


class Sheet:
    """Leaves, needles and twigs as triangles on the sheet: each with its colour and where across its leaf it lies."""

    def __init__(self):
        self.V, self.F, self.C, self.L = [], [], [], []

    def tri(self, pts, colour, leaf):
        base = sum(len(v) for v in self.V)
        self.V.append(np.asarray(pts, float))
        self.C.append(np.tile(colour, (len(pts), 1)))
        self.L.append(np.asarray(leaf, float))
        return base

    def mesh(self, verts, faces, colour, leaf):
        base = self.tri(verts, colour, leaf)
        self.F += [tuple(i + base for i in f) for f in faces]


S = Sheet()


def hsv(h, s, v):
    import colorsys

    return np.array(colorsys.hsv_to_rgb(h % 1.0, min(max(s, 0), 1), min(max(v, 0), 1)))


def leaf(cell, base, angle, length, width, outline, colour, cup=0.12, droop=0.1, roll=0.0, z=0.0):
    """A leaf on the sheet: `outline(t)` its half-width along the midrib (t 0..1), cupped and drooping, rolled."""
    n = 14
    ts = np.linspace(0, 1, n)
    hw = np.array([outline(t) for t in ts]) * width
    pts, lf = [], []
    for t, w in zip(ts, hw):
        for s in (-1, 1):
            pts.append((t * length, s * w))
            lf.append((t, s * (1 if w > 0 else 0)))
    for t in ts:
        pts.append((t * length, 0.0))
        lf.append((t, 0.0))
    P = np.array(pts)
    LF = np.array(lf)
    # Faces: each side's strip between the edge and the midrib.
    faces = []
    for i in range(n - 1):
        e0, e1 = 2 * i, 2 * (i + 1)
        m0, m1 = 2 * n + i, 2 * n + i + 1
        faces += [(m0, e0, e1, m1), (m0, m1, e1 + 1, e0 + 1)]
    across = P[:, 1] / max(width, 1e-6)
    Z = z - cup * length * across**2 - droop * length * (P[:, 0] / length) ** 2
    ca, sa = math.cos(angle), math.sin(angle)
    # (Rolled about the midrib: one side raised.)
    Z = Z + roll * P[:, 1]
    X = base[0] + P[:, 0] * ca - P[:, 1] * sa
    Y = base[1] + P[:, 0] * sa + P[:, 1] * ca
    o = cell_origin(cell)
    V = np.stack([X + o[0], Y + o[1], Z + 0.05], 1)
    S.mesh(V, faces, colour, LF)


def twig(cell, pts, r0, r1, colour=(0.22, 0.16, 0.1), n=5):
    """A twig on the sheet through points (cell coordinates)."""
    P = np.c_[np.asarray(pts, float), np.zeros(len(pts))]
    curve = catmull(P, max(6, 4 * len(pts)))
    o = cell_origin(cell)
    V, F = [], []
    for i, c in enumerate(curve):
        t = i / (len(curve) - 1)
        r = r0 + (r1 - r0) * t
        d = norm(curve[min(i + 1, len(curve) - 1)] - curve[max(i - 1, 0)])
        side = np.array([-d[1], d[0], 0.0])
        for j in range(n):
            a = math.pi * j / (n - 1)
            V.append(c + o + side * math.cos(a) * r + np.array([0, 0, math.sin(a) * r + 0.02]))
    for i in range(len(curve) - 1):
        for j in range(n - 1):
            F.append((i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j))
    S.mesh(np.array(V), F, np.asarray(colour), np.zeros((len(V), 2)))
    return curve[:, :2]


def needle(cell, a, b, w, colour, z=0.03):
    """A needle from a to b (cell coordinates), a thin ridge."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = norm(b - a)
    s = np.array([-d[1], d[0]]) * w / 2
    o = cell_origin(cell)[:2]
    V = np.array([[*(a + s + o), z], [*(b + o), z + 0.004], [*(a - s + o), z], [*((a + b) / 2 + o), z + w * 0.6]])
    S.mesh(V, [(0, 3, 1), (3, 2, 1), (0, 2, 3)], np.asarray(colour), np.array([[0.5, -1], [1, 0], [0.5, 1], [0.5, 0]]))


def oak_outline(t):
    lobes = 0.55 + 0.45 * np.cos(t * 5.5 * 2 * math.pi) ** 2
    body = math.sin(math.pi * min(t * 1.05, 1.0)) ** 0.7 * (0.6 + 0.6 * t) * (1 - 0.35 * t**4)
    return max(body * lobes, 0.0) * (1 if t < 0.985 else 0.2)


def oval(point=0.18, wave=0.0, teeth=0.0, k=9.0):
    def f(t):
        body = math.sin(math.pi * t) ** 0.8 * (1 - point * t**3)
        body *= 1 + wave * math.sin(t * k * math.pi)
        body *= 1 - teeth * (0.5 + 0.5 * math.sin(t * 2 * k * math.pi))
        return max(body, 0.0)

    return f


def tri_outline(t):
    """A birch leaf: broad near its foot, toothed, coming to a long point."""
    body = (t * 4.0 if t < 0.22 else (1 - t) / 0.78 * 1.0) ** 0.85
    return max(body * (1 - 0.12 * (0.5 + 0.5 * math.sin(t * 40))), 0.0)


def green(h=0.26, s=0.55, v=0.42, spread=0.035):
    return hsv(h + R(-spread, spread) * 0.5, s + R(-0.08, 0.08), v + R(-0.08, 0.08))


def sheet_spray(cell, fir=False):
    """A drooping spruce spray (fir: flatter, darker, needles in two rows): its foot at the left, filling its cell."""
    main = twig(cell, [(0.02, 0.5), (0.35, 0.53), (0.68, 0.5), (0.97, 0.47)], 0.014, 0.004)
    twigs = [main]
    for k in range(12):
        t = 0.06 + k * 0.075
        i = int(t * (len(main) - 1))
        p = main[i]
        side = 1 if k % 2 else -1
        L = (0.5 - 0.36 * t) * R(0.9, 1.1)
        ang = side * R(0.55, 0.8)
        d = np.array([math.cos(ang), math.sin(ang)])
        q = p + d * L
        tw = twig(cell, [p, p + d * L * 0.5 + np.array([0.025, 0]), q], 0.007, 0.003)
        twigs.append(tw)
        # Its own twiglets, out to both sides.
        for j in range(2):
            pp = tw[int(len(tw) * (0.35 + 0.3 * j))]
            a2 = ang + (0.7 if j else -0.7) * R(0.8, 1.1)
            d2 = np.array([math.cos(a2), math.sin(a2)])
            twigs.append(twig(cell, [pp, pp + d2 * L * 0.35], 0.004, 0.002))
    for tw in twigs:
        for i in range(len(tw) - 1):
            a, b = tw[i], tw[i + 1]
            seg = np.linalg.norm(b - a)
            d = norm(np.r_[b - a, 0])[:2]
            steps = max(1, int(seg / 0.005))
            for k in range(steps):
                p = a + (b - a) * (k / steps)
                for s in (-1, 1):
                    if fir:
                        ang = s * R(1.15, 1.45)
                        L = R(0.032, 0.044)
                    else:
                        ang = s * R(0.35, 1.3)
                        L = R(0.03, 0.045)
                    c, sn = math.cos(ang), math.sin(ang)
                    dir_ = np.array([d[0] * c - d[1] * sn, d[0] * sn + d[1] * c])
                    col = green(0.31 if fir else 0.29, 0.5, 0.27 if fir else 0.33, 0.04)
                    # (Fresh shoots pale at the tips.)
                    if np.linalg.norm(p - tw[-1]) < 0.05:
                        col = col * 1.25 + np.array([0.02, 0.04, 0.0])
                    needle(cell, p, p + dir_ * L, 0.005, col, z=0.03 + R(0, 0.01))
                if not fir and rng.random() < 0.7:
                    needle(cell, p, p + d * 0.022 + np.array([0, R(-0.006, 0.006)]), 0.0045, green(0.29, 0.5, 0.28), z=0.045)


def sheet_pine(cell):
    """A Scots pine's tufts: twigs up from the foot, each a brush of long paired needles."""
    for k, (x, lean) in enumerate([(0.5, 0.0), (0.3, -0.45), (0.7, 0.45), (0.42, -0.15), (0.6, 0.2)]):
        L = 0.62 if k == 0 else R(0.38, 0.5)
        top = (x + math.sin(lean) * L * 0.6, 0.05 + math.cos(lean) * L)
        tw = twig(cell, [(0.5, 0.0), (x, 0.08 + L * 0.3), top], 0.012, 0.007, colour=(0.35, 0.22, 0.13))
        for i in range(len(tw) - 1):
            a, b = tw[i], tw[i + 1]
            for j in range(16):
                t = (i + j / 16) / (len(tw) - 1)
                if t < 0.35:
                    continue
                p = a + (b - a) * (j / 16)
                d = norm(np.r_[b - a, 0])[:2]
                for s in (-1, 1):
                    ang = s * R(0.25, 0.75)
                    c, sn = math.cos(ang), math.sin(ang)
                    dir_ = np.array([d[0] * c - d[1] * sn, d[0] * sn + d[1] * c])
                    needle(cell, p, p + dir_ * R(0.12, 0.17), 0.006, green(0.24, 0.42, 0.36, 0.05), z=0.03 + R(0, 0.015))
        # (A bud at the top.)
        needle(cell, top, (top[0], top[1] + 0.03), 0.012, np.array([0.5, 0.35, 0.2]))


def sheet_leaves(cell, kind):
    """A twig of leaves filling its cell (the cards are seen whole, so the gaps between leaves are kept small)."""
    if kind == "oak":
        # Rosettes of lobed leaves at the twigs' ends, as an oak's are.
        twig(cell, [(0.05, 0.05), (0.35, 0.3), (0.55, 0.55), (0.72, 0.78)], 0.014, 0.007)
        twig(cell, [(0.35, 0.3), (0.72, 0.28)], 0.008, 0.005)
        twig(cell, [(0.55, 0.55), (0.28, 0.72)], 0.008, 0.005)
        for (bx, by, sc) in [(0.72, 0.78, 1.0), (0.72, 0.28, 0.95), (0.28, 0.72, 0.95), (0.5, 0.5, 0.9), (0.25, 0.3, 0.85)]:
            n = 7
            for k in range(n):
                ang = (k / n) * 2 * math.pi + R(-0.2, 0.2)
                length = R(0.2, 0.26) * sc
                leaf(cell, (bx, by), ang, length, length * 0.3, oak_outline, green(0.22, 0.55, 0.38), cup=0.08, droop=0.12, roll=R(-0.25, 0.25), z=R(0, 0.02))
    elif kind == "beech":
        for (x0, y0, x1, y1) in [(0.03, 0.2, 0.95, 0.72), (0.1, 0.04, 0.85, 0.36), (0.05, 0.6, 0.6, 0.95)]:
            tw = twig(cell, [(x0, y0), ((x0 + x1) / 2, (y0 + y1) / 2 + 0.04), (x1, y1)], 0.009, 0.004)
            for i in range(1, len(tw)):
                p = tw[i]
                d = tw[min(i + 1, len(tw) - 1)] - tw[i - 1]
                a = math.atan2(d[1], d[0])
                s = 1 if i % 2 else -1
                length = R(0.15, 0.19) * (1.1 - 0.35 * i / len(tw))
                leaf(cell, p, a + s * R(0.65, 0.95), length, length * 0.33, oval(0.1, 0.05, 0.0, 7), green(0.25, 0.58, 0.43), cup=0.1, droop=0.05, roll=R(-0.3, 0.3), z=R(0, 0.02))
    elif kind == "birch":
        for k in range(6):
            x = 0.08 + k * 0.17 + R(-0.03, 0.03)
            pts = [(x, 0.99), (x + R(-0.06, 0.06), 0.6), (x + R(-0.08, 0.08), 0.06)]
            tw = twig(cell, pts, 0.006, 0.0025, colour=(0.3, 0.2, 0.15))
            for i in range(1, len(tw)):
                p = tw[i]
                s = 1 if i % 2 else -1
                length = R(0.1, 0.13)
                leaf(cell, p, -math.pi / 2 + s * R(0.45, 0.9), length, length * 0.45, tri_outline, green(0.21, 0.55, 0.48, 0.05), cup=0.06, droop=0.05, roll=R(-0.4, 0.4), z=R(0, 0.02))
    elif kind == "hazel":
        for pts in ([(0.06, 0.04), (0.45, 0.42), (0.9, 0.85)], [(0.5, 0.05), (0.75, 0.3), (0.95, 0.4)], [(0.05, 0.45), (0.25, 0.7), (0.4, 0.95)]):
            tw = twig(cell, pts, 0.01, 0.005)
            for i in range(1, len(tw)):
                p = tw[i]
                d = tw[min(i + 1, len(tw) - 1)] - tw[i - 1]
                a = math.atan2(d[1], d[0])
                s = 1 if i % 2 else -1
                length = R(0.16, 0.21)
                leaf(cell, p, a + s * R(0.6, 1.1), length, length * 0.45, oval(0.45, 0.0, 0.08, 11), green(0.24, 0.55, 0.4), cup=0.12, droop=0.08, roll=R(-0.3, 0.3), z=R(0, 0.02))


def sheet_grass(cell):
    """A tuft of grass: blades fanning up from the foot, a few seed heads."""
    for k in range(46):
        a = R(-0.75, 0.75)
        L = R(0.45, 0.95) * (1 - 0.35 * abs(a))
        bend = R(-0.25, 0.25) + a * 0.4
        pts = [(0.5 + R(-0.05, 0.05), 0.0)]
        for t in (0.35, 0.7, 1.0):
            pts.append((pts[0][0] + math.sin(a) * L * t + bend * L * t * t, L * t * math.cos(a * 0.5)))
        curve = catmull(np.c_[np.array(pts), np.zeros(4)], 10)[:, :2]
        col = hsv(0.2 + R(-0.04, 0.05), R(0.4, 0.65), R(0.38, 0.6))
        if rng.random() < 0.15:
            col = hsv(0.13, 0.35, 0.62)
        w0 = R(0.012, 0.02)
        o = cell_origin(cell)
        V, F, LF = [], [], []
        for i, c in enumerate(curve):
            t = i / (len(curve) - 1)
            d = norm(np.r_[curve[min(i + 1, 9)] - curve[max(i - 1, 0)], 0])[:2]
            sd = np.array([-d[1], d[0]]) * w0 * (1 - t) / 2
            for s in (-1, 1):
                V.append((*(c + sd * s + o[:2]), 0.03 + 0.01 * t))
                LF.append((t, s))
        for i in range(len(curve) - 1):
            F.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
        S.mesh(np.array(V), F, col, np.array(LF))
    for k in range(4):
        x = 0.5 + R(-0.2, 0.2)
        top = (x + R(-0.08, 0.08), R(0.75, 0.97))
        twig(cell, [(0.5, 0.0), ((0.5 + top[0]) / 2, top[1] * 0.5), top], 0.004, 0.003, colour=(0.55, 0.55, 0.3), n=4)
        for j in range(10):
            p = (top[0] + R(-0.012, 0.012), top[1] - j * 0.012)
            needle(cell, p, (p[0] + R(-0.02, 0.02), p[1] + 0.02), 0.01, hsv(0.12, 0.4, R(0.55, 0.7)), z=0.04)


def leaf_material():
    """The sheet's paint for the three renders: its colour, its own shade, the way it faces."""
    m = bpy.data.materials.new("sheet")
    m.use_nodes = True
    g = M.G(m)
    for nd in list(g.n):
        g.n.remove(nd)
    out = g.node("ShaderNodeOutputMaterial")
    em = g.node("ShaderNodeEmission")
    col = g.node("ShaderNodeVertexColor", layer_name="col").outputs["Color"]
    lf = g.node("ShaderNodeSeparateXYZ")
    g.link(g.node("ShaderNodeAttribute", attribute_name="leaf").outputs["Vector"], lf.inputs[0])
    t, s = lf.outputs["X"], lf.outputs["Y"]
    P = g.node("ShaderNodeTexCoord").outputs["Object"]
    # The midrib and the veins pale, the edges a little dark, the leaf mottled.
    mid = g.ramp(g.math("ABSOLUTE", s), 0.07, 0.0)
    veins = g.node("ShaderNodeMath", operation="SINE")
    g.link(g.math("MULTIPLY", g.math("SUBTRACT", t, g.math("MULTIPLY", g.math("ABSOLUTE", s), 0.35)), 44.0), veins.inputs[0])
    vein = g.math("MULTIPLY", g.ramp(veins.outputs[0], 0.82, 1.0), g.ramp(g.math("ABSOLUTE", s), 0.1, 0.3))
    edge = g.ramp(g.math("ABSOLUTE", s), 0.75, 1.0)
    c = g.mix(col, g.mul(col, (1.45, 1.4, 1.0, 1)), g.math("MULTIPLY", g.math("MAXIMUM", mid, vein), 0.6))
    c = g.mix(c, g.mul(col, (0.7, 0.72, 0.6, 1)), g.math("MULTIPLY", edge, 0.5))
    c = g.mix(c, g.mul(c, (0.82, 0.86, 0.72, 1)), g.ramp(g.noise(P, 30.0, 4), 0.45, 0.7))
    ao = g.node("ShaderNodeAmbientOcclusion", samples=16, only_local=False)
    ao.inputs["Distance"].default_value = 0.04
    geo = g.node("ShaderNodeNewGeometry")
    # (The normal's -1..1 as 0..1.)
    sc = g.node("ShaderNodeVectorMath", operation="SCALE")
    g.link(geo.outputs["Normal"], sc.inputs[0])
    sc.inputs["Scale"].default_value = 0.5
    nrm = g.vmath("ADD", sc.outputs[0], (0.5, 0.5, 0.5))
    g.link(em.outputs[0], out.inputs["Surface"])
    return m, g, em, {"colour": c, "ao": ao.outputs["AO"], "normal": nrm}


def fitted(cell, make):
    """A cell's twigs made, then shrunk about its middle as need be so that nothing reaches past its edges."""
    start = len(S.V)
    make()
    o = cell_origin(cell)
    pts = np.concatenate(S.V[start:])[:, :2] - o[:2]
    lo, hi = pts.min(0), pts.max(0)
    k = min(1.0, *(0.47 / np.maximum(np.abs(np.r_[lo, hi] - 0.5), 1e-6)))
    if k < 1:
        for i in range(start, len(S.V)):
            S.V[i][:, :2] = (S.V[i][:, :2] - o[:2] - 0.5) * k + 0.5 + o[:2]


def render_sheet(tex):
    """The leaf sheet rendered: colour with its shade and cut-out, and the way the leaves face."""
    fitted(CELLS["spray"], lambda: sheet_spray(CELLS["spray"]))
    fitted(CELLS["pine"], lambda: sheet_pine(CELLS["pine"]))
    for k in ("oak", "beech", "birch", "hazel"):
        fitted(CELLS[k], lambda k=k: sheet_leaves(CELLS[k], k))
    fitted(CELLS["fir"], lambda: sheet_spray(CELLS["fir"], fir=True))
    fitted(CELLS["grass"], lambda: sheet_grass(CELLS["grass"]))
    V = np.concatenate(S.V)
    C = np.concatenate(S.C)
    L = np.concatenate(S.L)
    me = bpy.data.meshes.new("sheet")
    me.from_pydata(V.tolist(), [], S.F)
    me.update()
    ca = me.color_attributes.new("col", "FLOAT_COLOR", "POINT")
    # (The colours are meant as sRGB; the render takes them as linear light, so they are made linear here.)
    C = np.where(C <= 0.04045, C / 12.92, ((C + 0.055) / 1.055) ** 2.4)
    ca.data.foreach_set("color", np.c_[C, np.ones(len(C))].astype(np.float32).reshape(-1))
    la = me.attributes.new("leaf", "FLOAT_VECTOR", "POINT")
    la.data.foreach_set("vector", np.c_[L, np.zeros(len(L))].astype(np.float32).reshape(-1))
    # (Faces up, toward the camera.)
    import bmesh

    bm = bmesh.new()
    bm.from_mesh(me)
    for f in bm.faces:
        if f.normal.z < 0:
            f.normal_flip()
    bm.to_mesh(me)
    bm.free()
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    o = bpy.data.objects.new("sheet", me)
    bpy.context.scene.collection.objects.link(o)
    mat, g, em, socks = leaf_material()
    me.materials.append(mat)
    print("SHEET", len(V), "vertices", len(S.F), "faces", flush=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.use_denoising = False
    scene.render.film_transparent = True
    scene.render.resolution_x, scene.render.resolution_y = LEAF_W, LEAF_H
    scene.render.resolution_percentage = 100
    scene.render.filter_size = 0.9
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
    scene.world = world
    cam = bpy.data.cameras.new("cam")
    cam.type = "ORTHO"
    cam.ortho_scale = 4.0
    co = bpy.data.objects.new("cam", cam)
    co.location = (0, 0, 5)
    scene.collection.objects.link(co)
    scene.camera = co
    out = {}
    for name, sock, view, samples in (("colour", "colour", "Standard", 24), ("ao", "ao", "Raw", 24), ("normal", "normal", "Raw", 8)):
        for l in list(em.inputs["Color"].links):
            g.l.remove(l)
        g.link(socks[sock], em.inputs["Color"])
        scene.view_settings.view_transform = view
        scene.view_settings.look = "None"
        scene.cycles.samples = samples
        path = os.path.join(WORK, f"sheet-{name}.png")
        scene.render.filepath = path
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(path)
        # (Read as stored: sRGB bytes for the colour, raw for the rest.)
        im.colorspace_settings.name = "Non-Color"
        a = np.empty(LEAF_W * LEAF_H * 4, dtype=np.float32)
        im.pixels.foreach_get(a)
        out[name] = a.reshape(LEAF_H, LEAF_W, 4)
    col, ao, nrm = out["colour"], out["ao"], out["normal"]
    alpha = col[..., 3]
    shade = 0.5 + 0.5 * np.clip(ao[..., 0], 0, 1)
    rgb = np.clip(col[..., :3], 0, 1)
    # (Shade in sRGB, roughly: the colour was saved through the sRGB curve.)
    rgb = rgb * shade[..., None] ** 0.45
    n = nrm[..., :3]
    n = np.where(alpha[..., None] > 0.02, n, np.array([0.5, 0.5, 1.0]))
    # The colour carried out past the leaves' edges (so that a far card's blurred picture is not fringed dark).
    rgb = bleed(rgb, alpha > 0.5)
    n = bleed(n, alpha > 0.5)
    os.makedirs(tex, exist_ok=True)
    save_rgba(np.c_[rgb.reshape(-1, 3), alpha.reshape(-1, 1)].reshape(LEAF_H, LEAF_W, 4), os.path.join(tex, "leaves.png"))
    M.save_png(n, os.path.join(tex, "leaves_n.png"))
    # The sheet's own mean colour per cell (for the crowns drawn solid where the processor draws).
    means = {}
    for name, k in CELLS.items():
        c, r = k % 4, k // 4
        # (Blender's pixel rows run up from the bottom: row r of the sheet is rows from the top.)
        ys = slice(LEAF_H - (r + 1) * (LEAF_H // 2), LEAF_H - r * (LEAF_H // 2))
        xs = slice(c * 512, (c + 1) * 512)
        a = alpha[ys, xs] > 0.5
        means[name] = (rgb[ys, xs][a].mean(0) if a.any() else np.array([0.3, 0.4, 0.2])).tolist()
    o.hide_render = True
    return means


def bleed(img, solid, steps=24):
    """Colour spread from the solid pixels into the clear ones round them, step by step."""
    img = img.copy()
    have = solid.copy()
    for _ in range(steps):
        acc = np.zeros_like(img)
        cnt = np.zeros(have.shape, dtype=np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sh = np.roll(have, (dy, dx), (0, 1))
            acc += np.roll(img * have[..., None], (dy, dx), (0, 1))
            cnt += sh
        grow = (~have) & (cnt > 0)
        img[grow] = acc[grow] / cnt[grow][:, None]
        have |= grow
    return img


def save_rgba(arr, path):
    h, w = arr.shape[:2]
    im = bpy.data.images.new(os.path.basename(path), w, h, alpha=True, float_buffer=False)
    im.colorspace_settings.name = "Non-Color"
    im.pixels.foreach_set(arr.astype(np.float32).reshape(-1))
    im.filepath_raw = path
    im.file_format = "PNG"
    im.alpha_mode = "STRAIGHT"
    im.save()


# ─────────────── the bark tiles ───────────────
BARKS = ["conifer", "oak", "beech", "birch"]
# A tile's size on a trunk (metres round it, metres along it).
TILE = {"conifer": (0.5, 1.0), "oak": (0.6, 1.0), "beech": (0.8, 1.6), "birch": (0.6, 1.2)}


def wobble(g, P, scale, amount):
    """Coordinates pushed about a little by a noise (`amount` metres at most)."""
    n = g.vmath("SUBTRACT", g.noise(P, scale, 3, out="Color"), (0.5, 0.5, 0.5))
    sc = g.node("ShaderNodeVectorMath", operation="SCALE")
    g.link(n, sc.inputs[0])
    sc.inputs["Scale"].default_value = amount * 2
    return g.vmath("ADD", P, sc.outputs[0])


def bark_material(kind):
    m = bpy.data.materials.new("bark:" + kind)
    m.use_nodes = True
    g = M.G(m)
    for nd in list(g.n):
        g.n.remove(nd)
    out = g.node("ShaderNodeOutputMaterial")
    P = g.node("ShaderNodeTexCoord").outputs["Object"]
    em = g.node("ShaderNodeEmission")
    if kind == "conifer":
        # Scaly plates, grey-brown, split by red-brown fissures; flakes lifting at their edges.
        vor = g.node("ShaderNodeTexVoronoi", feature="DISTANCE_TO_EDGE")
        st = g.node("ShaderNodeMapping")
        g.link(wobble(g, P, 5.0, 0.015), st.inputs[0])
        st.inputs["Scale"].default_value = (1.0, 1.0, 0.5)
        g.link(st.outputs[0], vor.inputs["Vector"])
        vor.inputs["Scale"].default_value = 7.0
        crack = g.ramp(vor.outputs["Distance"], 0.09, 0.0)
        plate = g.noise(P, 9.0, 5)
        c = g.mix(g.rgb("#76604c"), g.rgb("#4a3b30"), plate)
        c = g.mix(c, g.rgb("#95806b"), g.math("MULTIPLY", g.ramp(g.noise(P, 22.0, 4), 0.55, 0.75), 0.6))
        c = g.mix(c, g.rgb("#2c1d15"), g.math("MULTIPLY", crack, 0.9))
        c = g.mix(c, g.rgb("#a5a08a"), g.math("MULTIPLY", g.ramp(g.noise(P, 5.0, 4), 0.62, 0.7), 0.5))
        height = g.math("SUBTRACT", g.math("ADD", g.math("MULTIPLY", plate, 0.4), 0.6), crack)
        depth = 0.01
    elif kind == "oak":
        # Deep furrows running up the trunk, their ridges grey, lichen and moss in patches.
        st = g.node("ShaderNodeMapping")
        g.link(wobble(g, P, 4.0, 0.012), st.inputs[0])
        st.inputs["Scale"].default_value = (1.0, 1.0, 0.18)
        vor = g.node("ShaderNodeTexVoronoi", feature="DISTANCE_TO_EDGE")
        g.link(st.outputs[0], vor.inputs["Vector"])
        vor.inputs["Scale"].default_value = 11.0
        furrow = g.ramp(vor.outputs["Distance"], 0.2, 0.0)
        c = g.mix(g.rgb("#6f685d"), g.rgb("#57514a"), g.noise(P, 12.0, 4))
        c = g.mix(c, g.rgb("#2b241e"), g.math("MULTIPLY", furrow, 0.9))
        c = g.mix(c, g.rgb("#a8a68c"), g.math("MULTIPLY", g.ramp(g.noise(P, 7.0, 4), 0.6, 0.68), 0.6))
        c = g.mix(c, g.rgb("#4f6430"), g.math("MULTIPLY", g.ramp(g.noise(P, 3.0, 4), 0.58, 0.7), 0.55))
        height = g.math("SUBTRACT", 1.0, furrow)
        depth = 0.02
    elif kind == "beech":
        # Smooth grey skin, faint bands, pale lichen spots and green on one side.
        c = g.mix(g.rgb("#8f8b84"), g.rgb("#77746e"), g.noise(P, 4.0, 3))
        st = g.node("ShaderNodeMapping")
        g.link(P, st.inputs[0])
        st.inputs["Scale"].default_value = (2.0, 2.0, 30.0)
        c = g.mix(c, g.rgb("#66625c"), g.math("MULTIPLY", g.ramp(g.noise(st.outputs[0], 1.0, 2), 0.55, 0.7), 0.5))
        c = g.mix(c, g.rgb("#c7c4b8"), g.math("MULTIPLY", g.ramp(g.noise(P, 16.0, 4), 0.63, 0.68), 0.7))
        c = g.mix(c, g.rgb("#5c6b3a"), g.math("MULTIPLY", g.ramp(g.noise(P, 2.5, 4), 0.6, 0.72), 0.45))
        height = g.math("MULTIPLY", g.noise(P, 30.0, 3), 0.2)
        depth = 0.004
    else:
        # White, with dark lenticels across it, black diamonds and patches, peeling cream strips.
        c = g.mix(g.rgb("#e9e6dc"), g.rgb("#d3cfc2"), g.noise(P, 8.0, 3))
        st = g.node("ShaderNodeMapping")
        g.link(P, st.inputs[0])
        st.inputs["Scale"].default_value = (5.0, 5.0, 60.0)
        len_ = g.math("MULTIPLY", g.ramp(g.noise(st.outputs[0], 1.0, 2), 0.66, 0.72), g.ramp(g.noise(P, 10.0, 2), 0.4, 0.55))
        c = g.mix(c, g.rgb("#2b2826"), len_)
        patch = g.ramp(g.noise(P, 3.5, 5), 0.64, 0.7)
        c = g.mix(c, g.rgb("#1f1d1b"), g.math("MULTIPLY", patch, 0.9))
        c = g.mix(c, g.rgb("#c4a988"), g.math("MULTIPLY", g.ramp(g.noise(P, 9.0, 4), 0.65, 0.7), 0.5))
        height = g.math("SUBTRACT", 0.5, g.math("MULTIPLY", g.math("ADD", len_, patch), 0.5))
        depth = 0.004
    bump = g.node("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.9
    bump.inputs["Distance"].default_value = depth
    g.inp(bump, "Height", height)
    bsdf = g.node("ShaderNodeBsdfPrincipled")
    g.inp(bsdf, "Base Color", c)
    g.link(bump.outputs["Normal"], bsdf.inputs["Normal"])
    g.link(c, em.inputs["Color"])
    return m, g, out, em, bsdf


def bake_barks(tex):
    """Each bark baked round a turned trunk (seamless round it) a third longer than its tile, the overlap faded into
    its foot (seamless along it)."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 4
    W, H = 512, 1024
    for k, kind in enumerate(BARKS):
        around, along = TILE[kind]
        r = around / (2 * math.pi)
        n, rows = 64, 48
        L = along * 1.5
        V, F, UV = [], [], []
        for i in range(rows + 1):
            for j in range(n + 1):
                a = 2 * math.pi * j / n
                V.append((math.cos(a) * r, math.sin(a) * r, L * i / rows))
        for i in range(rows):
            for j in range(n):
                F.append((i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j))
        me = bpy.data.meshes.new("barkt")
        me.from_pydata(V, [], F)
        uvl = me.uv_layers.new(name="uv")
        loops = np.empty(len(me.loops), dtype=np.int64)
        me.loops.foreach_get("vertex_index", loops)
        Vv = np.array(V)
        jj = np.arange(len(V)) % (n + 1)
        ii = np.arange(len(V)) // (n + 1)
        uvs = np.stack([jj / n, ii / rows], 1)
        uvl.data.foreach_set("uv", uvs[loops].reshape(-1))
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
        me.update()
        o = bpy.data.objects.new("barkt" + kind, me)
        scene.collection.objects.link(o)
        mat, g, out, em, bsdf = bark_material(kind)
        nd = mat.node_tree.nodes.new("ShaderNodeTexImage")
        nd.name = "bake"
        me.materials.append(mat)
        res = {}
        for what in ("colour", "normal"):
            im = bpy.data.images.new(f"bark{kind}{what}", W, int(H * 1.5), alpha=False)
            if what == "normal":
                im.colorspace_settings.name = "Non-Color"
            nd.image = im
            mat.node_tree.nodes.active = nd
            for l in list(out.inputs["Surface"].links):
                g.l.remove(l)
            g.link((em if what == "colour" else bsdf).outputs[0], out.inputs["Surface"])
            M.select([o], o)
            b = scene.render.bake
            b.use_selected_to_active = False
            b.margin = 4
            if what == "colour":
                bpy.ops.object.bake(type="EMIT")
            else:
                b.normal_space = "TANGENT"
                bpy.ops.object.bake(type="NORMAL")
            px = M.pixels(im)[..., :3]
            # Rows from the foot: the tile is the first `along`, the last third faded over its foot.
            Ht = H
            tile = px[:Ht].copy()
            over = px[Ht:]
            w = np.linspace(0, 1, len(over))[:, None, None]
            tile[: len(over)] = over * (1 - w) + tile[: len(over)] * w
            if what == "normal":
                v = tile * 2 - 1
                v /= np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-6)
                tile = v * 0.5 + 0.5
            res[what] = tile
        M.save_png(res["colour"], os.path.join(tex, f"bark{k}.png"))
        M.save_png(res["normal"], os.path.join(tex, f"bark{k}_n.png"))
        o.hide_render = True
        print("BARK", kind, flush=True)


# ─────────────── the trees ───────────────
class Tree:
    """A tree being made: its wood (tubes with bark coordinates), its leaf cards and its crown's solid."""

    def __init__(self, bark, leaves):
        self.bark, self.leaves = bark, leaves
        self.wood = []  # (verts, faces, uvs, tint)
        self.cards = []  # (corners 4×3, uvs 4×2, normals 4×3, tint)
        self.hull = []  # Shapes

    def limb(self, pts, r0, r1, n=7, tint=(1, 1, 1), flare=0.0, cap=True, samples=None):
        """A bough or the trunk through points, tapering, its bark round it in whole tiles."""
        P = np.asarray(pts, float)
        k = samples or max(5, 3 * len(P))
        curve = catmull(P, k) if len(P) > 2 else np.array([P[0] + (P[1] - P[0]) * t for t in np.linspace(0, 1, k)])
        seg = np.linalg.norm(np.diff(curve, axis=0), axis=1)
        s = np.r_[0, np.cumsum(seg)]
        total = s[-1]
        around, along = TILE[self.bark]
        reps = max(1, round(2 * math.pi * r0 / around))
        V, UV, F = [], [], []
        ref = np.array([0.0, 0.0, 1.0])
        for i, c in enumerate(curve):
            t = s[i] / max(total, 1e-6)
            r = r0 + (r1 - r0) * t
            if flare and t < 0.12:
                r *= 1 + flare * (1 - t / 0.12) ** 2
            d = norm(curve[min(i + 1, len(curve) - 1)] - curve[max(i - 1, 0)])
            u = ref - np.dot(ref, d) * d
            if np.linalg.norm(u) < 1e-4:
                u = np.array([1.0, 0, 0]) - d[0] * d
            u = norm(u)
            v = np.cross(d, u)
            ref = u
            for j in range(n + 1):
                a = 2 * math.pi * j / n
                bump = 1 + (0.12 * math.sin(a * 5 + i) if flare and t < 0.15 else 0)
                V.append(c + (u * math.cos(a) + v * math.sin(a)) * r * bump)
                UV.append((reps * j / n, s[i] / along))
        for i in range(len(curve) - 1):
            for j in range(n):
                a0 = i * (n + 1) + j
                F.append((a0, a0 + 1, a0 + n + 2, a0 + n + 1))
        if cap and r1 > 1e-4:
            tip = len(V)
            V.append(curve[-1] + norm(curve[-1] - curve[-2]) * r1)
            UV.append((reps * 0.5, total / along))
            b = (len(curve) - 1) * (n + 1)
            for j in range(n):
                F.append((b + j, b + j + 1, tip))
        self.wood.append((np.array(V), F, np.array(UV), np.asarray(tint, float)))

    def card(self, centre, u, v, half_u, half_v, cell, tint=(1, 1, 1), normal_out=None, box=None):
        """A leaf card: its middle, its picture's across (u) and up (v) directions and half sizes, its cell."""
        u, v = norm(np.asarray(u, float)), norm(np.asarray(v, float))
        c = np.asarray(centre, float)
        corners = np.array([c - u * half_u - v * half_v, c + u * half_u - v * half_v, c + u * half_u + v * half_v, c - u * half_u + v * half_v])
        x0, y0, x1, y1 = box or (0, 0, 1, 1)
        uv = cell_uv(cell, [x0, x1, x1, x0], [y0, y0, y1, y1])
        n = norm(np.cross(u, v))
        if normal_out is not None:
            nn = []
            for p in corners:
                o = norm(p - np.asarray(normal_out))
                nn.append(norm(o * 0.75 + n * (0.25 if np.dot(n, o) >= 0 else -0.25)))
            N = np.array(nn)
        else:
            N = np.tile(n, (4, 1))
        self.cards.append((corners, uv, N, np.asarray(tint, float)))

    def cluster(self, centre, size, cell, crown_centre, count=6, tint=(1, 1, 1), hang=0.0):
        """A ball of leaf cards round a bough's end, facing out from the crown, the twigs' feet inward."""
        c = np.asarray(centre, float)
        out = norm(c - np.asarray(crown_centre))
        for k in range(count):
            p = c + rng.normal(0, size * 0.18, 3)
            n = norm(out * 0.9 + rng.normal(0, 0.75, 3))
            up = np.array([0, 1.0, 0])
            u = norm(np.cross(up, n)) if abs(n[1]) < 0.95 else np.array([1.0, 0, 0])
            v = np.cross(n, u)
            a = R(-1.2, 1.2) + (math.pi if hang and rng.random() < hang else 0)
            u, v = u * math.cos(a) + v * math.sin(a), -u * math.sin(a) + v * math.cos(a)
            s = size * R(0.8, 1.15)
            self.card(p, u, v, s * 0.5, s * 0.5, cell, tint, normal_out=crown_centre)


def spruce(fir=False, tall=6.0, seed=0):
    t = Tree("conifer", "fir" if fir else "spray")
    lean = (R(-0.04, 0.04), R(-0.04, 0.04))
    top = np.array([lean[0] * tall, tall, lean[1] * tall])
    t.limb([(0, -0.2, 0), (lean[0] * tall * 0.5, tall * 0.5, lean[1] * tall * 0.5), top], 0.17 * tall / 6, 0.01, n=9, flare=0.5)
    cell = CELLS["fir" if fir else "spray"]
    whorl_y = 0.55
    skirt = []
    k = 0
    while whorl_y < tall - 0.25:
        h = (tall - whorl_y) / tall
        reach = (0.25 + 1.35 * h ** 0.95) * (1.08 if fir else 1.0) * tall / 6
        n_b = 7 if h > 0.3 else 5
        ph = R(0, 2 * math.pi)
        axis = np.array([lean[0] * whorl_y, whorl_y, lean[1] * whorl_y])
        skirt.append((whorl_y, reach))
        for b in range(n_b):
            a = ph + 2 * math.pi * b / n_b + R(-0.25, 0.25)
            d = np.array([math.cos(a), 0, math.sin(a)])
            L = reach * R(0.85, 1.1)
            droop = (0.28 if fir else 0.45) * L * (0.4 + h)
            tip = axis + d * L + np.array([0, -droop + 0.18 * L, 0])
            mid = axis + d * L * 0.5 + np.array([0, -droop * 0.6, 0])
            t.limb([axis, mid, tip], 0.035 * reach, 0.006, n=4, samples=4)
            # Three cards along the bough: one stood on edge (the bough's side, which the eye mostly sees), one tipped,
            # one lying (seen from above), so it reads full from every side.
            along = norm(tip - axis)
            side = norm(np.cross(along, np.array([0, 1.0, 0])))
            up_ = norm(np.cross(side, along))
            centre = (axis * 0.15 + mid * 0.4 + tip * 0.45) + np.array([0, -0.04 * L, 0])
            for tilt, wide in ((1.4, 0.44), (0.55, 0.4), (-0.5, 0.36)):
                w_dir = side * math.cos(tilt) + up_ * math.sin(tilt)
                t.card(centre, along, w_dir, L * 0.6, L * wide, cell, normal_out=axis - np.array([0, 0.3 * reach, 0]))
            k += 1
        # Sprays set upright round the stem between whorls: the trunk hidden, as a spruce's is.
        if h > 0.12:
            for b in range(4):
                a = ph + math.pi / 4 + b * math.pi / 2 + R(-0.2, 0.2)
                d = np.array([math.cos(a), 0, math.sin(a)])
                r = reach * 0.42
                t.card(axis + d * r + np.array([0, 0.1, 0]), d, np.array([0, 1.0, 0]), r * 1.05, 0.26 * tall / 6, cell, normal_out=axis - np.array([0, 0.3, 0]))
        whorl_y += R(0.28, 0.36) * tall / 6
    # The leader: two cards crossed upright at the top.
    for a in (0.0, math.pi / 2):
        d = np.array([math.cos(a), 0, math.sin(a)])
        t.card(top - np.array([0, 0.35, 0]), np.array([0, 1.0, 0]), d, 0.42, 0.18, cell, normal_out=top - np.array([0, 1.0, 0]))
    # The crown as a solid: skirt over skirt.
    prof = [(0.06, 0.4)]
    for y, reach in skirt:
        prof += [(reach * 0.95, y - 0.12 * reach), (reach * 0.55, y + 0.1)]
    prof.append((0.0, tall + 0.05))
    t.hull.append(lathe(prof, 10, "leaf"))
    return t


def scots_pine(tall=6.5):
    t = Tree("conifer", "pine")
    bend = [(0, -0.2, 0), (R(-0.2, 0.2), tall * 0.4, R(-0.2, 0.2)), (R(-0.4, 0.4), tall * 0.75, R(-0.3, 0.3)), (R(-0.3, 0.3), tall, 0)]
    # (A Scots pine's trunk glows orange up high: its bark tile tinted.)
    t.limb(bend, 0.16, 0.03, n=9, flare=0.4, tint=(1.12, 0.9, 0.78))
    trunk = catmull(np.array(bend, float), 20)
    crown_c = np.array([trunk[-1][0], tall * 0.82, trunk[-1][2]])
    cell = CELLS["pine"]
    for k in range(13):
        y = tall * R(0.52, 0.97)
        i = int(np.clip(y / tall * 19, 0, 19))
        p = trunk[i]
        a = k * 2.4 + R(-0.4, 0.4)
        d = np.array([math.cos(a), 0, math.sin(a)])
        L = R(0.8, 1.6) * (1.2 - (y / tall - 0.6))
        end = p + d * L + np.array([0, R(0.2, 0.6), 0])
        t.limb([p, p + d * L * 0.5 + np.array([0, R(-0.1, 0.25), 0]), end], 0.06, 0.02, n=6, tint=(1.05, 0.95, 0.9))
        # Clumps of tufts at the bough's end and along its outer half (flat-topped, as a pine's are).
        for j in range(3):
            cc = (end if j < 2 else p + (end - p) * 0.62) + np.array([R(-0.3, 0.3), R(0.0, 0.25), R(-0.3, 0.3)])
            t.cluster(cc, R(0.75, 0.95), cell, crown_c - np.array([0, 0.8, 0]), count=9, tint=(1, 1, 1))
            t.hull.append(ellipsoid((0.5, 0.32, 0.5), cc, "leaf", n=8, m=5))
    t.cluster(trunk[-1] + np.array([0, 0.2, 0]), 0.9, cell, crown_c - np.array([0, 0.8, 0]), count=8)
    return t


def broadleaf(kind, tall=5.0, wide=1.0, lean=0.0):
    """An oak (spreading, crooked), a beech (taller, domed), a birch (slender, weeping) or a hazel (a bush of stems)."""
    bark = {"oak": "oak", "beech": "beech", "birch": "birch", "hazel": "beech"}[kind]
    t = Tree(bark, kind)
    cell = CELLS[kind]
    ends = []
    if kind == "hazel":
        crown_c = np.array([0, tall * 0.55, 0])
        for s in range(7):
            a = s * 0.9 + R(-0.3, 0.3)
            d = np.array([math.cos(a), 0, math.sin(a)])
            foot = d * R(0.02, 0.15)
            tip = foot + d * R(0.4, 0.8) + np.array([0, tall * R(0.75, 1.0), 0])
            t.limb([foot - np.array([0, 0.1, 0]), (foot + tip) / 2 + d * 0.15, tip], 0.03, 0.008, n=5)
            ends += [tip, (foot + tip) / 2 + d * 0.3]
        size, count = 0.62, 5
    else:
        trunk_h = {"oak": 0.36, "beech": 0.42, "birch": 0.55}[kind] * tall
        r0 = {"oak": 0.26, "beech": 0.2, "birch": 0.11}[kind] * tall / 5
        lx, lz = R(-1, 1) * lean, R(-1, 1) * lean
        fork = np.array([lx, trunk_h, lz])
        t.limb([(0, -0.25, 0), (lx * 0.4, trunk_h * 0.5, lz * 0.4), fork], r0, r0 * 0.7, n=10, flare=0.6 if kind != "birch" else 0.25)
        crown_c = np.array([lx, tall * (0.62 if kind != "birch" else 0.66), lz])
        n_limbs = {"oak": 4, "beech": 4, "birch": 3}[kind]
        for b in range(n_limbs):
            a = b * 2 * math.pi / n_limbs + R(-0.4, 0.4)
            d = np.array([math.cos(a), 0, math.sin(a)])
            if kind == "oak":
                rise, out = R(0.35, 0.55) * tall, R(0.9, 1.4) * wide * tall / 5
            elif kind == "beech":
                rise, out = R(0.45, 0.6) * tall, R(0.6, 0.95) * wide * tall / 5
            else:
                rise, out = R(0.3, 0.42) * tall, R(0.25, 0.45) * wide * tall / 5
            mid = fork + d * out * 0.45 + np.array([R(-0.2, 0.2), rise * 0.5, R(-0.2, 0.2)])
            end = fork + d * out + np.array([0, rise, 0])
            if kind == "oak":
                # (Crooked: kinked at its middle.)
                mid = mid + np.array([R(-0.3, 0.3), R(-0.25, 0.1), R(-0.3, 0.3)])
            t.limb([fork, mid, end], r0 * 0.62, r0 * 0.18, n=7)
            # Its branches: two or three from along it, each ending in a cluster, and the limb's own end.
            for j in range(3 if kind != "birch" else 2):
                at_ = fork + (end - fork) * R(0.45, 0.9) + (mid - (fork + end) / 2) * 0.5
                dir_ = norm(d + rng.normal(0, 0.6, 3) + np.array([0, 0.6, 0]))
                L = R(0.6, 1.1) * tall / 5
                tip = at_ + dir_ * L
                if kind == "birch":
                    tip = tip + np.array([0, -0.35 * L, 0])
                t.limb([at_, (at_ + tip) / 2 + np.array([0, 0.08, 0]), tip], r0 * 0.2, r0 * 0.06, n=5)
                ends.append(tip)
            ends.append(end)
        size = {"oak": 1.0, "beech": 0.95, "birch": 0.7}[kind] * tall / 5
        count = {"oak": 7, "beech": 7, "birch": 6}[kind]
    # Clusters: at every bough's end, and more spread through the crown's shell between them.
    shell = []
    for e in ends:
        shell.append(e)
    centre = crown_c
    rad = np.max(np.linalg.norm(np.array(ends) - centre, axis=1))
    for k in range({"oak": 18, "beech": 22, "birch": 14, "hazel": 8}[kind]):
        a, b = R(0, 2 * math.pi), R(-0.35, 1.0)
        d = np.array([math.cos(a) * math.sqrt(1 - b * b), b, math.sin(a) * math.sqrt(1 - b * b)])
        sq = np.array([1.0, {"oak": 0.62, "beech": 0.85, "birch": 1.15, "hazel": 0.8}[kind], 1.0])
        shell.append(centre + d * rad * sq * R(0.7, 0.95))
    for p in shell:
        t.cluster(p, size * R(0.85, 1.15), cell, centre - np.array([0, rad * 0.25, 0]), count=count, hang=0.8 if kind == "birch" else 0.0)
        t.hull.append(ellipsoid((size * 0.48, size * 0.4, size * 0.48), p, "leaf", n=8, m=5))
    return t


# ─────────────── into Blender, its shade baked, and out ───────────────
def make_obj(name, V, F, colours=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(g2b(V).tolist(), [], F)
    me.update()
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o.data.color_attributes.new("ao", "FLOAT_COLOR", "POINT")
    o.data.color_attributes.active_color = o.data.color_attributes["ao"]
    mat = bpy.data.materials.get("plain") or bpy.data.materials.new("plain")
    me.materials.append(mat)
    return o


def bake_vertex_ao(objs, reach):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 96
    world = bpy.data.worlds.get("aow") or bpy.data.worlds.new("aow")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
    scene.world = world
    world.light_settings.distance = reach
    out = {}
    for o in objs:
        M.select([o], o)
        scene.render.bake.use_selected_to_active = False
        scene.render.bake.target = "VERTEX_COLORS"
        bpy.ops.object.bake(type="AO")
        a = np.empty(len(o.data.vertices) * 4, dtype=np.float32)
        o.data.color_attributes["ao"].data.foreach_get("color", a)
        out[o.name] = a.reshape(-1, 4)[:, 0]
    scene.render.bake.target = "IMAGE_TEXTURES"
    return out


def ground():
    me = bpy.data.meshes.new("aoground")
    me.from_pydata([(-12, -12, 0), (12, -12, 0), (12, 12, 0), (-12, 12, 0)], [], [(0, 1, 2, 3)])
    o = bpy.data.objects.new("aoground", me)
    bpy.context.scene.collection.objects.link(o)
    return o


def tree_prims(k, t, means, prims):
    # The wood and the cards as Blender objects, their shade baked together (with the ground under them).
    WV, WF, WU, WT = [], [], [], []
    base = 0
    for V, F, UV, tint in t.wood:
        WV.append(V)
        WF += [tuple(i + base for i in f) for f in F]
        WU.append(UV)
        WT.append(np.tile(tint, (len(V), 1)))
        base += len(V)
    WV, WU, WT = np.concatenate(WV), np.concatenate(WU), np.concatenate(WT)
    CV = np.concatenate([c[0] for c in t.cards])
    CF = [(4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 3) for i in range(len(t.cards))]
    CU = np.concatenate([c[1] for c in t.cards])
    CN = np.concatenate([c[2] for c in t.cards])
    hull = Shape.join(t.hull)
    wo = make_obj(f"t{k}b", WV, WF)
    co = make_obj(f"t{k}l", CV, CF)
    ho = make_obj(f"t{k}h", hull.v, hull.f)
    gr = ground()
    ho.hide_render = True
    ao = bake_vertex_ao([wo, co], reach=1.2)
    ho.hide_render = False
    co.hide_render = True
    ao_h = bake_vertex_ao([ho], reach=1.0)
    co.hide_render = False
    for o in (wo, co, ho, gr):
        bpy.data.objects.remove(o)
    # The wood: its bark coordinates (rows down the picture: v turned over), its shade.
    aw = np.clip(0.35 + 0.65 * ao[f"t{k}b"], 0, 1)
    tri = np.array([(f[0], f[1], f[2]) for f in WF if len(f) == 3] + [x for f in WF if len(f) == 4 for x in ((f[0], f[1], f[2]), (f[0], f[2], f[3]))])
    Nw = vertex_normals(WV, tri)
    prims[f"t{k}b"] = {"P": WV, "N": Nw, "U": np.stack([WU[:, 0], 1 - WU[:, 1]], 1), "J": np.zeros((len(WV), 2), int), "W": np.ones(len(WV)), "A": aw, "C0": WT * aw[:, None], "T": tri, "extras": {"bark": BARKS.index(t.bark)}}
    # The cards: deep in the crown darker, and the outer ones lit.
    ac = np.clip(0.42 + 0.58 * ao[f"t{k}l"], 0, 1)
    ctri = np.array([x for i in range(len(t.cards)) for x in ((4 * i, 4 * i + 1, 4 * i + 2), (4 * i, 4 * i + 2, 4 * i + 3))])
    tint = np.concatenate([np.tile(c[3], (4, 1)) for c in t.cards])
    prims[f"t{k}l"] = {"P": CV, "N": CN, "U": CU, "J": np.zeros((len(CV), 2), int), "W": np.ones(len(CV)), "A": ac, "C0": tint * ac[:, None], "T": ctri}
    # The crown as a solid: the leaves' own colour, its shade.
    hv = hull.v
    htri = np.array([x for f in hull.f for x in ([(f[0], f[1], f[2])] if len(f) == 3 else [(f[0], f[1], f[2]), (f[0], f[2], f[3])])])
    ah = np.clip(0.4 + 0.6 * ao_h[f"t{k}h"], 0, 1)
    mean = np.asarray(means[t.leaves])
    # (The picture's colour is sRGB: in the vertices it is taken as linear by the game, so it is made linear here.)
    lin = np.where(mean <= 0.04045, mean / 12.92, ((mean + 0.055) / 1.055) ** 2.4)
    prims[f"t{k}h"] = {"P": hv, "N": vertex_normals(hv, htri), "U": np.zeros((len(hv), 2)), "J": np.zeros((len(hv), 2), int), "W": np.ones(len(hv)), "A": ah, "C0": np.tile(lin, (len(hv), 1)) * ah[:, None] ** 1.2, "T": htri}
    print(f"TREE t{k}: wood {len(tri)} tris, {len(t.cards)} cards, solid {len(htri)} tris", flush=True)


def vertex_normals(V, tri):
    N = np.zeros_like(V)
    fn = np.cross(V[tri[:, 1]] - V[tri[:, 0]], V[tri[:, 2]] - V[tri[:, 0]])
    for j in range(3):
        np.add.at(N, tri[:, j], fn)
    return norm(N)


def grass_prim(prims):
    """A tuft: three cards crossed upright round its middle."""
    V, U, Nn, T = [], [], [], []
    for k in range(3):
        a = k * math.pi / 3
        d = np.array([math.cos(a), 0, math.sin(a)])
        b = len(V)
        V += [(-d * 0.5).tolist(), (d * 0.5).tolist(), (d * 0.5 + [0, 1.0, 0]).tolist(), (-d * 0.5 + [0, 1.0, 0]).tolist()]
        U += cell_uv(CELLS["grass"], [0, 1, 1, 0], [0, 0, 1, 1]).tolist()
        n = norm(np.cross(d, [0, 1.0, 0]))
        for p in V[b:]:
            Nn.append(norm(np.array([0, 0.8, 0]) + n * 0.3 + np.array(p) * [0.4, 0, 0.4]).tolist())
        T += [(b, b + 1, b + 2), (b, b + 2, b + 3)]
    V = np.array(V)
    A = np.clip(0.45 + 0.55 * V[:, 1], 0, 1)
    prims["grass"] = {"P": V, "N": np.array(Nn), "U": np.array(U), "J": np.zeros((len(V), 2), int), "W": np.ones(len(V)), "A": A, "C0": np.tile(A[:, None], (1, 3)), "T": np.array(T)}


TREES = [
    ("spruce", lambda: spruce(False, 6.2)),
    ("fir", lambda: spruce(True, 5.2)),
    ("pine", lambda: scots_pine(6.6)),
    ("oak", lambda: broadleaf("oak", 4.8, 1.1, 0.2)),
    ("oak2", lambda: broadleaf("oak", 4.0, 0.9, 0.45)),
    ("beech", lambda: broadleaf("beech", 5.4, 1.0, 0.15)),
    ("birch", lambda: broadleaf("birch", 5.6, 1.0, 0.3)),
    ("hazel", lambda: broadleaf("hazel", 1.6, 1.0)),
]

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    tex = os.path.join(WORK, "tex")
    os.makedirs(tex, exist_ok=True)
    reset()
    means = render_sheet(tex)
    print("MEANS", means, flush=True)
    bake_barks(tex)
    prims, made = {}, []
    for k, (name, make) in enumerate(TREES):
        t = make()
        made.append(t)
        tree_prims(k, t, means, prims)
    grass_prim(prims)
    extras = {
        "trees": [n for n, _ in TREES],
        "tall": [float(prims[f"t{k}b"]["P"][:, 1].max()) for k in range(len(TREES))],
        "barks": BARKS,
        "barkOf": [BARKS.index(t.bark) for t in made],
        "tile": [list(TILE[b]) for b in BARKS],
    }
    size = M.write_glb(os.path.join(OUT, "trees.glb"), prims, extras)
    print("DONE trees.glb", size, "bytes", flush=True)
