"""
The farmer's loads (강 건너기's first stage), modelled in Blender and baked as beasts.py's animals are: each a fine
shape with its detail in its geometry or its material (a cabbage's veins and ruffled leaf edges, a burlap sack's weave
and its stencilled sheaf, a cheese's rind and holes), and a game shape of a few thousand triangles that takes Cycles'
colour, relief and shade of the fine one as pictures.

    blender -b --python loads.py -- <out dir> <work dir> [cabbage|grain|cheese ...]

writes <out dir>/<name>.glb (one primitive "tex:<name>", one joint) and <work dir>/tex/<name>.png, <name>_n.png
(webp.py makes the game's WebPs of them). `STAGE=preview` renders the fine shapes and stops; `LOAD_TEX` sets the
pictures' size (1024, baked at twice that).
"""
import math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import numpy as np  # noqa: E402
import bpy, bmesh  # noqa: E402
import beasts as B  # noqa: E402  (its argv: <out dir> <work dir> [names], the same as ours)

M = B.M
from lib import g2b, b2g, smoothstep, fbm, reset  # noqa: E402

OUT, WORK = B.OUT, B.WORK
TEX = int(os.environ.get("LOAD_TEX", "1024"))
SAMPLES = int(os.environ.get("BAKE_SAMPLES", "24"))
STAGE = os.environ.get("STAGE", "all")
hexc, mix, lin = B.hexc, B.mix, B.lin


# ─────────────── shapes ───────────────


def grid(fn, nu, nv, wrap=False):
    """A surface over (u, v) in [0, 1]² — `fn(U, V)` gives the game-frame points — as vertices, quads and the (u, v)
    of each vertex; `wrap` closes it round u (the seam's vertices doubled, merged once the uvs are set)."""
    u = np.linspace(0, 1, nu + 1 if wrap else nu)
    v = np.linspace(0, 1, nv)
    U, V = np.meshgrid(u, v, indexing="ij")
    P = fn(U.reshape(-1), V.reshape(-1))
    nu2 = len(u)
    i, j = np.meshgrid(np.arange(nu2 - 1), np.arange(nv - 1), indexing="ij")
    a = (i * nv + j).reshape(-1)
    F = np.stack([a, a + nv, a + nv + 1, a + 1], 1)
    return P, F, np.stack([U.reshape(-1), V.reshape(-1)], 1)


def surface(name, P, F, UV=None, colours=None, merge=False):
    o = M.mesh_from(name, P, F)
    if UV is not None:
        me = o.data
        lv = np.empty(len(me.loops), dtype=np.int64)
        me.loops.foreach_get("vertex_index", lv)
        layer = me.uv_layers.new(name="UVMap")
        layer.data.foreach_set("uv", UV[lv].reshape(-1).astype(np.float32))
    if colours is not None:
        M.paint_vertices(o, lin(np.clip(colours, 0, 1)))
    if merge:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bm.to_mesh(o.data)
        bm.free()
    o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons))
    return o


def thicken(o, t):
    M.apply(o, ("SOLIDIFY", {"thickness": t, "offset": 0.0}))
    return o


def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons))
    return o


def rope(name, path, r, sides=12, lay=3, twist=9.0):
    """A laid rope along `path`: `lay` strands twisting round it (the radius waving with them)."""
    path = np.asarray(path, dtype=np.float64)
    t = np.gradient(path, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    up = np.array([0.0, 1.0, 0.0])
    s = np.cumsum(np.r_[0, np.linalg.norm(np.diff(path, axis=0), axis=1)])
    V = []
    side0 = None
    for k in range(len(path)):
        side = np.cross(t[k], up if abs(t[k] @ up) < 0.9 else np.array([1.0, 0, 0])) if side0 is None else side0 - t[k] * (side0 @ t[k])
        side /= np.linalg.norm(side)
        side0 = side
        other = np.cross(t[k], side)
        for i in range(sides):
            a = 2 * math.pi * i / sides
            rr = r * (1 + 0.16 * math.cos(lay * a - s[k] / r * twist / 10))
            V.append(path[k] + rr * (math.cos(a) * side + math.sin(a) * other))
    V = np.array(V)
    F = []
    for k in range(len(path) - 1):
        for i in range(sides):
            a, b = k * sides + i, k * sides + (i + 1) % sides
            F.append((a, b, b + sides, a + sides))
    o = M.mesh_from(name, V, np.array(F))
    o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons))
    return o


# ─────────────── a cabbage ───────────────

CABBAGE_LEAVES = [  # azimuth, the sphere it wraps (radius), how high its tip reaches (polar angle from below), half-width, flare
    *[(k * 2 * math.pi / 5 + 0.2, 0.35, 0.6 * math.pi, 0.31, 0.5) for k in range(5)],
    *[(k * 2 * math.pi / 4 + 0.9, 0.325, 0.58 * math.pi, 0.22, 0.12) for k in range(4)],
]
HEAD_C, HEAD_R = np.array([0.0, 0.33, 0.0]), 0.27


def leaf_fn(az0, R, top, hw, flare, fine, seed):
    def fn(U, V):
        v = V * 2 - 1
        pol = 0.18 + (top - 0.18) * U
        r = R * (1 + flare * smoothstep(0.5, 1.0, U) ** 2)
        # Ruffled edges, curling out; the blade wider than the base.
        r = r + 0.022 * np.abs(v) ** 2 * U + 0.012 * np.abs(v) ** 3 * np.sin(U * 26 + az0 * 3 + v * 2)
        w = hw * np.sqrt(np.clip(U * 1.05, 0, 1)) * np.sqrt(np.clip(1 - U**3, 0, 1)) + 0.02
        if fine:
            # The midrib, the veins branching from it, a little puckering between them.
            rib = np.exp(-((v / 0.06) ** 2)) * (1 - 0.6 * U)
            s = U * 8 - np.abs(v) * 1.6
            vein = np.exp(-(((s - np.round(s)) / 0.08) ** 2)) * smoothstep(0.06, 0.2, np.abs(v)) * (1 - 0.5 * np.abs(v))
            r = r + 0.007 * rib + 0.0025 * vein
        sp = np.maximum(np.sin(pol), 0.05)
        az = az0 + v * w / (r * sp + 0.03)
        P = np.stack([r * sp * np.cos(az), HEAD_C[1] - r * np.cos(pol), r * sp * np.sin(az)], 1)
        if fine:
            P = P + 0.0035 * fbm(P * 22, 2, seed)[:, None] * np.array([1, 0.5, 1])
        P[:, 1] = np.maximum(P[:, 1], 0.01)
        return P

    return fn


def leaf_colour(U, V, outer):
    v = np.abs(V * 2 - 1)
    rib = np.exp(-((v / 0.06) ** 2)) * (1 - 0.5 * U)
    s = U * 8 - v * 1.6
    vein = np.exp(-(((s - np.round(s)) / 0.08) ** 2)) * smoothstep(0.06, 0.2, v) * (1 - 0.5 * v)
    if outer:
        base = mix(hexc("#7fae5a"), hexc("#4e8a46"), smoothstep(0.2, 0.9, U))
        base = mix(base, hexc("#6f9e8c"), 0.25 * smoothstep(0.3, 1.0, v))  # a bluish bloom toward the edges
    else:
        base = mix(hexc("#a9d27a"), hexc("#7db858"), smoothstep(0.3, 1.0, U))
    base = mix(base, hexc("#e2f0c4"), np.clip(rib * 0.9 + vein * 0.55, 0, 1))
    return mix(base, hexc("#3f7436"), smoothstep(0.85, 1.0, v) * 0.5)


def head_fn(fine):
    def fn(U, V):
        az = U * 2 * math.pi
        pol = 0.08 + V * (math.pi - 0.08)
        r = HEAD_R * np.ones_like(U)
        # The wrapped leaves' edges stepping round it, their midribs running up.
        edge = sum(smoothstep(-0.05, 0.05, np.sin(az - k * 1.7 + pol * 1.4 + k)) * 0.006 for k in range(3))
        r = r + edge
        if fine:
            rib = sum(np.exp(-(((np.angle(np.exp(1j * (az - k * 2.1 - pol * 0.5)))) / 0.06) ** 2)) for k in range(3))
            r = r + 0.005 * rib * np.sin(pol)
        P = np.stack([r * np.sin(pol) * np.cos(az), HEAD_C[1] - 0.92 * r * np.cos(pol), r * np.sin(pol) * np.sin(az)], 1)
        if fine:
            P = P + 0.003 * fbm(P * 20, 2, 5)[:, None]
        return P

    return fn


def cabbage(fine):
    objs = []
    nu, nv = (180, 90) if fine else (14, 9)
    for k, (az0, R, top, hw, flare) in enumerate(CABBAGE_LEAVES):
        outer = k < 5
        P, F, UV = grid(leaf_fn(az0, R, top, hw, flare, fine, k), nu, nv)
        o = surface(f"leaf{k}", P, F, colours=leaf_colour(UV[:, 0], UV[:, 1], outer) if fine else None)
        objs.append(thicken(o, 0.007))
    nu, nv = (360, 200) if fine else (36, 20)
    P, F, UV = grid(head_fn(fine), nu, nv, wrap=True)
    az = UV[:, 0] * 2 * math.pi
    pol = 0.08 + UV[:, 1] * (math.pi - 0.08)
    col = mix(hexc("#c9e293"), hexc("#e4f0b8"), smoothstep(1.6, 3.0, pol))
    if fine:
        rib = sum(np.exp(-(((np.angle(np.exp(1j * (az - k * 2.1 - pol * 0.5)))) / 0.06) ** 2)) for k in range(3))
        col = mix(col, hexc("#f1f8dc"), np.clip(rib * np.sin(pol), 0, 1) * 0.7)
    objs.append(surface("head", P, F, colours=col if fine else None, merge=True))
    # The cut stalk below.
    path = np.array([(0, 0.0, 0), (0, 0.05, 0), (0, 0.1, 0)])
    stalk = M.tube_mesh("stalk", path, np.array([0.045, 0.05, 0.05]), sides=16, cap=True)
    if fine:
        Ps, _, _ = M.mesh_arrays(stalk)
        M.paint_vertices(stalk, lin(mix(hexc("#d8e6b0"), hexc("#b7c98a"), smoothstep(0.02, 0.0, Ps[:, 1]))))
    objs.append(stalk)
    o = join(objs, "cabbage" + ("_hi" if fine else ""))
    if fine:
        o.data.materials.clear()
        o.data.materials.append(M.material("vcol", attr="col", rough=0.45))
    return o


# ─────────────── a sack of grain ───────────────

SACK_PROFILE = [(0.0, 0.0), (0.26, 0.004), (0.37, 0.04), (0.405, 0.13), (0.405, 0.36), (0.385, 0.58), (0.3, 0.76), (0.15, 0.87),
                (0.095, 0.925), (0.1, 0.955), (0.17, 1.01), (0.215, 1.065), (0.19, 1.11), (0.06, 1.135), (0.0, 1.13)]
SACK_H = 1.14


def profile(V):
    pts = M.catmull([(r, y, 0) for r, y in SACK_PROFILE], 12)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    s /= s[-1]
    return np.interp(V, s, pts[:, 0]), np.interp(V, s, pts[:, 1])


def sack_fn(fine):
    def fn(U, V):
        th = U * 2 * math.pi
        r, y = profile(V)
        # The creases drawn in toward the tie, the gathered top's deep folds, the sack slumped and lumpy with its grain.
        r = r + 0.022 * np.sin(th * 7 + 1.4 * np.sin(th * 2)) * smoothstep(0.5, 0.86, y) * smoothstep(0.93, 0.85, y)
        r = r * (1 + 0.28 * np.sin(th * 9 + 0.8 * np.sin(th * 3)) * smoothstep(0.96, 1.02, y))
        P0 = np.stack([np.cos(th), y / SACK_H, np.sin(th)], 1)
        r = r * (1 + 0.05 * fbm(P0 * 3, 3, 4) * smoothstep(0.02, 0.15, y))
        r = r * (1 + 0.06 * smoothstep(0.45, 0.1, y))  # the grain settled low
        if fine:
            r = r + 0.004 * fbm(P0 * 18, 3, 9) * smoothstep(0.02, 0.1, y)
        P = np.stack([r * np.cos(th), y, 0.84 * r * np.sin(th)], 1)
        return P

    return fn


def weave_pictures(W=2048, H=1024):
    """The burlap of the sack's surface over (u round it, v up its length): a plain weave of coarse jute threads, two
    faded blue bands near the foot and a sheaf of wheat stencilled on its front in red-brown ink; and its height."""
    u = (np.arange(W) + 0.5) / W
    v = (np.arange(H) + 0.5) / H
    U, V = np.meshgrid(u, v)
    rng = np.random.default_rng(11)
    nu, nv = 230, 116
    px, py = U * nu, V * nv
    ix, iy = np.floor(px).astype(int), np.floor(py).astype(int)
    fx, fy = px - ix, py - iy
    warp_up = (ix + iy) % 2 == 0
    # Each thread a little thicker or thinner, lighter or darker, and hairy.
    tw = rng.uniform(0.75, 1.0, nu + 1)[ix]
    tf = rng.uniform(0.75, 1.0, nv + 1)[iy]
    warp = np.sin(np.pi * np.clip((fx - 0.5) / tw + 0.5, 0, 1))
    weft = np.sin(np.pi * np.clip((fy - 0.5) / tf + 0.5, 0, 1))
    h = np.where(warp_up, warp * (0.55 + 0.45 * np.sin(np.pi * fy)), weft * (0.55 + 0.45 * np.sin(np.pi * fx)))
    fibre = rng.normal(0, 1, (H, W)) * 0.06
    shade = np.where(warp_up, rng.uniform(0.88, 1.08, nu + 1)[ix], rng.uniform(0.88, 1.08, nv + 1)[iy])
    base = hexc("#c6a46c")[None, None, :] * (shade * (0.5 + 0.5 * h) + fibre)[..., None]
    # Dirt toward the foot.
    base = base * (0.82 + 0.18 * smoothstep(0.0, 0.12, V))[..., None]
    # Two faded blue bands.
    y = V * 1.0
    band = (smoothstep(0.215, 0.22, y) * smoothstep(0.255, 0.25, y) + smoothstep(0.27, 0.275, y) * smoothstep(0.285, 0.28, y))
    band = band * (0.55 + 0.45 * h) * (0.8 + 0.2 * rng.uniform(0, 1, (H, W)))
    base = mix(base, hexc("#5a6f96") * (0.6 + 0.4 * h)[..., None], band * 0.75)
    # The sheaf, in metres on the sack's front (u = 0 faces forward): stalks fanning up from a tie, ears of grain.
    circ = 2 * math.pi * 0.4
    sx = np.where(U > 0.5, U - 1, U) * circ  # across the front
    sy = V * SACK_H  # (v runs along the profile; near enough the height here)
    ink = np.zeros_like(U)
    tie = (0.0, 0.38)
    for k, a in enumerate(np.linspace(-0.42, 0.42, 7)):
        d = np.array([math.sin(a), math.cos(a)])
        rel = np.stack([sx - tie[0], sy - tie[1]], -1)
        along = rel @ d
        across = rel @ np.array([d[1], -d[0]])
        stalk = (np.abs(across) < 0.006) & (along > -0.12) & (along < 0.16)
        ink = np.maximum(ink, stalk)
        for j in range(5):
            c = 0.17 + j * 0.03
            for side in (-1, 1):
                gx, gy = along - c, across - side * 0.012
                ink = np.maximum(ink, ((gx / 0.016) ** 2 + (gy / 0.008) ** 2) < 1)
        ink = np.maximum(ink, ((along - 0.325) / 0.02) ** 2 + (across / 0.007) ** 2 < 1)
    ink = np.maximum(ink, (np.abs(sy - tie[1]) < 0.014) & (np.abs(sx) < 0.05))
    # (Ink sits on the threads' tops and misses some.)
    ink = ink * smoothstep(0.2, 0.6, h) * (rng.uniform(0, 1, (H, W)) > 0.12)
    base = mix(base, hexc("#7a2f20") * (0.75 + 0.25 * h)[..., None], ink * 0.85)
    return np.clip(base, 0, 1), h


def image_from(arr, name, data=False):
    H, W = arr.shape[:2]
    im = bpy.data.images.new(name, W, H, alpha=False, float_buffer=True)
    if data:
        im.colorspace_settings.name = "Non-Color"
    px = np.ones((H, W, 4), dtype=np.float32)
    if arr.ndim == 2:
        px[..., :3] = arr[..., None]
    else:
        px[..., :3] = lin(arr) if not data else arr
    im.pixels.foreach_set(px.reshape(-1))
    im.pack()
    return im


def sack(fine):
    nu, nv = (720, 420) if fine else (40, 30)
    P, F, UV = grid(sack_fn(fine), nu, nv, wrap=True)
    body = surface("sack", P, F, UV=UV if fine else None, merge=True)
    parts = [body]
    # The tie: two turns of rope round the neck, a knot in front, its two ends hanging.
    y0 = 0.935
    turns = []
    for k in range(2):
        a = np.linspace(0, 2 * math.pi, 64 if fine else 16)
        turns.append(np.stack([0.112 * np.cos(a), y0 + 0.022 * k - 0.004 * np.sin(a), 0.112 * 0.88 * np.sin(a)], 1))
    ends = [np.array([(0.12, y0 + 0.01, s * 0.02), (0.15, y0 - 0.03, s * 0.04), (0.165, y0 - 0.1, s * 0.05), (0.17, y0 - 0.16, s * 0.045)]) for s in (-1, 1)]
    ropes = [rope(f"turn{k}", t, 0.016, sides=12 if fine else 6) for k, t in enumerate(turns)]
    ropes += [rope(f"end{k}", M.catmull(e, 8 if fine else 3), 0.013, sides=12 if fine else 6) for k, e in enumerate(ends)]
    knot = B.ball("knot", (0.125, y0 + 0.01, 0), (0.03, 0.03, 0.035), seg=16 if fine else 8, rings=10 if fine else 5)
    ropes.append(knot)
    if fine:
        for o in ropes:
            Pr, _, _ = M.mesh_arrays(o)
            M.paint_vertices(o, lin(hexc("#8a6a3e") * (0.85 + 0.15 * fbm(Pr * 90, 2, 3))[:, None]))
            o.data.materials.append(M.material("ropem", attr="col", rough=0.9))
        # The burlap: its colour picture and its height as a relief, over the sack's own (u, v).
        col, h = weave_pictures()
        ci, hi = image_from(col, "burlap"), image_from(h, "burlap_h", data=True)
        m = bpy.data.materials.new("burlapm")
        m.use_nodes = True
        nt = m.node_tree
        bsdf = nt.nodes["Principled BSDF"]
        bsdf.inputs["Roughness"].default_value = 0.95
        uvn = nt.nodes.new("ShaderNodeUVMap")
        tc, th = nt.nodes.new("ShaderNodeTexImage"), nt.nodes.new("ShaderNodeTexImage")
        tc.image, th.image = ci, hi
        for t in (tc, th):
            nt.links.new(uvn.outputs["UV"], t.inputs["Vector"])
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.8
        bump.inputs["Distance"].default_value = 0.004
        nt.links.new(tc.outputs["Color"], bsdf.inputs["Base Color"])
        nt.links.new(th.outputs["Color"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
        body.data.materials.append(m)
        return [body, *ropes]
    return [join(parts + ropes, "sack")]


# ─────────────── a cheese ───────────────

CHEESE_R, CHEESE_H, CHEESE_A = 0.62, 0.4, 1.15


def cheese_block():
    """A wedge cut from a wheel, its tip toward -x, centred over the origin."""
    n = 48
    a = np.linspace(-CHEESE_A / 2, CHEESE_A / 2, n)
    ring = [(0.0, 0.0)] + [(CHEESE_R * math.cos(t), CHEESE_R * math.sin(t)) for t in a]
    shift = -CHEESE_R * 0.52
    bm = bmesh.new()
    lo = [bm.verts.new(tuple(g2b((x + shift, 0.0, z)))) for x, z in ring]
    hi = [bm.verts.new(tuple(g2b((x + shift, CHEESE_H, z)))) for x, z in ring]
    m = len(ring)
    bm.faces.new(lo[::-1])
    bm.faces.new(hi)
    for i in range(m):
        j = (i + 1) % m
        bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("cheese")
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new("cheese", me)
    bpy.context.scene.collection.objects.link(o)
    return o, shift


def cheese(fine):
    o, shift = cheese_block()
    # Rounded a little at its corners (a wheel's rind is never sharp), then its holes.
    M.apply(o, ("REMESH", {"mode": "VOXEL", "voxel_size": 0.0045}), ("SMOOTH", {"factor": 0.5, "iterations": 3}))
    rng = np.random.default_rng(5)
    holes = []
    for k in range(26):
        side = rng.choice([-1, 1])
        t = rng.uniform(0.15, 0.9)
        rr = rng.uniform(0.025, 0.07) * (1.0 if side else 0.7)
        if side:
            ang = side * CHEESE_A / 2
            x, z = t * CHEESE_R * math.cos(ang), t * CHEESE_R * math.sin(ang)
            nrm = np.array([-math.sin(ang), 0, math.cos(ang)]) * side
            c = np.array([x + shift, rng.uniform(0.07, CHEESE_H - 0.07), z]) - nrm * rr * rng.uniform(-0.1, 0.5)
        else:
            c = np.array([shift + t * CHEESE_R * 0.9, CHEESE_H - rr * rng.uniform(-0.2, 0.4), rng.uniform(-0.15, 0.15)])
        holes.append(B.ball(f"hole{k}", c, (rr, rr * rng.uniform(0.8, 1.0), rr), seg=24, rings=14))
    # One at a time (a cut that goes wrong is left out).
    cut = 0
    for hole in holes:
        keep = o.data.copy()
        bpy.ops.object.select_all(action="DESELECT")
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        mod = o.modifiers.new("cut", "BOOLEAN")
        mod.operation = "DIFFERENCE"
        mod.object = hole
        mod.solver = "EXACT"
        bpy.ops.object.modifier_apply(modifier=mod.name)
        if len(o.data.polygons) < len(keep.polygons) * 0.5:
            o.data = keep
        else:
            cut += 1
        bpy.data.objects.remove(hole)
    print("CHEESE", cut, "holes of", len(holes), flush=True)
    M.apply(o, ("REMESH", {"mode": "VOXEL", "voxel_size": 0.0035}), ("SMOOTH", {"factor": 0.4, "iterations": 2}))
    P, N, _ = M.mesh_arrays(o)
    x, y, z = P[:, 0] - shift, P[:, 1], P[:, 2]
    rho = np.sqrt(x * x + z * z)
    side = smoothstep(CHEESE_R - 0.03, CHEESE_R - 0.018, rho)
    flat = np.clip(smoothstep(0.012, 0.004, y) + smoothstep(CHEESE_H - 0.012, CHEESE_H - 0.004, y), 0, 1)
    rind = np.clip(side + flat, 0, 1)
    # A waxed rind, bumpy and darker than the paste; the paste with a few tiny holes' freckles and a wet sheen.
    bumps = fbm(P * 70, 3, 8)
    M.set_points(o, P + N * (0.0018 * bumps * rind + 0.0008 * fbm(P * 140, 2, 2) * (1 - rind))[:, None])
    paste = mix(hexc("#f0c64a"), hexc("#e9b63a"), smoothstep(-0.3, 0.6, fbm(P * 8, 3, 3)))
    paste = mix(paste, hexc("#d9a83a"), smoothstep(0.55, 0.8, fbm(P * 90, 2, 7)) * 0.5)
    crust = mix(hexc("#cf9436"), hexc("#b8782a"), 0.6 * smoothstep(-0.4, 0.8, bumps))
    crust = mix(mix(paste, hexc("#deae4a"), 0.85), crust, side)
    M.paint_vertices(o, lin(np.clip(mix(paste, crust, rind), 0, 1)))
    # Turned to stand with its cut faces forward (its point toward +x).
    P, _, _ = M.mesh_arrays(o)
    M.set_points(o, P * np.array([-1.0, 1.0, -1.0]))
    o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons))
    if fine:
        o.data.materials.clear()
        o.data.materials.append(M.material("vcol", attr="col", rough=0.5))
        return o
    lo = o
    M.apply(lo, ("DECIMATE", {"ratio": 3200 / len(lo.data.polygons)}), ("TRIANGULATE", {}))
    return lo


# ─────────────── making one ───────────────

VIEWS = {
    "cabbage": dict(eye=(1.4, 1.1, 1.0), look=(0, 0.3, 0)),
    "grain": dict(eye=(2.2, 1.3, 1.4), look=(0, 0.55, 0)),
    "cheese": dict(eye=(1.3, 1.0, 1.0), look=(0, 0.18, 0)),
}


def unwrap(o):
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    for layer in list(o.data.uv_layers):
        o.data.uv_layers.remove(layer)
    o.data.uv_layers.new(name="UVMap")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.004, area_weight=1.0)
    bpy.ops.object.mode_set(mode="OBJECT")


def make(name):
    reset()
    if name == "cabbage":
        highs, low = [cabbage(True)], cabbage(False)
    elif name == "grain":
        highs, low = sack(True), sack(False)[0]
    else:
        highs = [cheese(True)]
        low = highs[0].copy()
        low.data = highs[0].data.copy()
        bpy.context.scene.collection.objects.link(low)
        M.apply(low, ("DECIMATE", {"ratio": 3200 / len(low.data.polygons)}), ("TRIANGULATE", {}))
    if STAGE == "preview":
        low.hide_render = True
        M.preview(os.path.join(WORK, f"{name}-hi.png"), highs, samples=24, **VIEWS[name])
        return
    M.apply(low, ("TRIANGULATE", {}))
    unwrap(low)
    bm = bpy.data.materials.new("bakem")
    bm.use_nodes = True
    bm.node_tree.nodes.new("ShaderNodeTexImage").name = "bake"
    low.data.materials.clear()
    low.data.materials.append(bm)
    big = TEX * 2
    col, nrm, ao = M.new_image("col", big), M.new_image("nrm", big, True), M.new_image("ao", big, True)
    reach = 0.03
    B.bake(low, highs, col, "COLOR", 4, reach)
    B.bake(low, highs, nrm, "NORMAL", 4, reach)
    B.bake(low, highs, ao, "AO", SAMPLES, reach)
    C, Nm, A = M.pixels(col), M.pixels(nrm), M.pixels(ao)

    def half(a):
        return (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) / 4

    C, Nm, A = half(C), half(Nm), half(A)
    final = np.clip(C[..., :3] * (0.45 + 0.55 * A[..., :1]), 0, 1)
    tex = os.path.join(WORK, "tex")
    os.makedirs(tex, exist_ok=True)
    M.save_png(final, os.path.join(tex, f"{name}.png"), data=True)
    M.save_png(Nm[..., :3], os.path.join(tex, f"{name}_n.png"), data=True)
    P, N, U, T, _ = M.split_by_uv(low)
    n = len(P)
    prims = {f"tex:{name}": {"P": P, "N": N, "U": np.stack([U[:, 0], 1 - U[:, 1]], 1), "J": np.zeros((n, 2), dtype=np.int64), "W": np.ones(n), "A": np.ones(n), "C0": M.sample(final, U), "T": T}}
    lo, hi = P.min(0), P.max(0)
    size = M.write_glb(os.path.join(OUT, f"{name}.glb"), prims, {"bones": ["body"], "joints": {"body": [0.0, 0.0, 0.0]}, "picture": name, "box": [lo.round(3).tolist(), hi.round(3).tolist()]})
    print(f"DONE {name}.glb: {size} bytes, {len(T)} triangles; box {lo.round(3)} {hi.round(3)}", flush=True)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for name in B.ARGS or ["cabbage", "grain", "cheese"]:
        make(name)
