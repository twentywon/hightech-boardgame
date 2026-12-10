"""
강 건너기's animals, sculpted in Blender the way 시대 전쟁's mammoth and horse are (their scripts' helpers are used:
../erawar/units/mammoth.py; see README.md here).

Each animal's skin is one body melted from Blender's metaballs along its own lines (the barrel, the shoulders and
haunches, the neck, the skull, muzzle and jaw, the legs down to paws or hooves, the tail), with its ears (cupped
shells) melted on. Its coat grows on it as locks of fine strands (tens of thousands of them), each lock spread at the
root and drawn together at the tip, lying back along the body and down the legs, longer where the animal's coat is
(a wolf's ruff and brush, a fox's tail, a goat's beard and skirt, a sheep's fleece in crimped curls, a hen's feathers
lying in rows), each strand its coat's colour where it grows (a wolf's grey saddle and pale belly, a fox's red with
its white bib and black stockings, a ginger cat's tabby stripes, a mouse's grey-brown back) and darker at its root.
Horn, hooves, beak, comb and claws are their own smooth parts. The game draws a shell: the skin swollen by its short
coat and a tube round every long lock, melted together (voxel remesh) and thinned, laid out flat on a smoothed copy,
and Cycles bakes the coat's colour, its relief (a tangent normal map) and the shade the strands throw on one another
from the strands onto it. Its vertices carry the joints that move them (the body and the tail, which wags); the eyes
are glossy balls of their own, their iris and pupil in their vertices.

    blender -b --python beasts.py -- <out dir> <work dir> [wolf fox cat goat sheep mouse hen]

writes <out dir>/<name>.glb and <work dir>/tex/<name>.png, <name>_n.png (webp.py makes the game's WebPs of them).
`STAGE=skin|hair` stops at a preview of the skin or the strands; `PREVIEW=1` renders the strands at the end.
`BEAST_TEX` sets the pictures' size (1024, baked at twice that), `BEAST_TRIS` the shell's triangles (16000),
`BAKE_SAMPLES` the shade's samples.
"""
import math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "erawar", "units"))
import numpy as np
import bpy
from mathutils import Vector, Quaternion
from mathutils.bvhtree import BVHTree
from lib import g2b, b2g, smoothstep, norm, fbm, reset  # noqa: E402
import mammoth as M  # noqa: E402  (its argv: <out dir> <work dir>, the same as ours)

OUT, WORK = M.OUT, M.WORK
ARGS = [a for a in (sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])[2:]]
TEX = int(os.environ.get("BEAST_TEX", "1024"))
TRIS = int(os.environ.get("BEAST_TRIS", "16000"))
SAMPLES = int(os.environ.get("BAKE_SAMPLES", "24"))
STAGE = os.environ.get("STAGE", "all")
BONES = ["body", "tail", "head"]
BI = {n: i for i, n in enumerate(BONES)}


def lin(c):
    return M.srgb_lin(np.asarray(c, dtype=np.float64))


def hexc(h):
    return np.array([int(h[i : i + 2], 16) / 255 for i in (1, 3, 5)])


def mix(a, b, t):
    t = np.asarray(t, dtype=np.float64)[..., None]
    return np.asarray(a) * (1 - t) + np.asarray(b) * t


# ─────────────── shapes ───────────────


class Body:
    """What one animal is made of, in the game's frame (x forward, y up, z across), at the game's size."""

    def __init__(self):
        self.blobs = []  # (centre, half-axes, pitch)
        self.ears = []  # objects melted into the skin
        self.bare = []  # (object, colour function or rgb, kind) — smooth parts with no coat: hooves, horns, a beak
        self.eyes = []  # (centre guess, radius, iris rgb, pupil kind "round" | "slit" | "bar")
        self.voxel = 0.011
        self.tail_line = None  # the tail's line, root first (its joint at the root)
        self.head_at = None  # the head's joint
        self.whiskers = []  # (root, direction, length)

    def blob(self, c, r, pitch=0.0, mirror=False):
        for s in ((-1, 1) if mirror else (1,)):
            self.blobs.append(((c[0], c[1], c[2] * s), tuple(r), pitch))

    def chain(self, ctrl, rx, ry, rz, n=5, mirror=False, pitch=0.0):
        for s in ((-1, 1) if mirror else (1,)):
            pts = M.catmull([(p[0], p[1], p[2] * s) for p in ctrl], n)
            u = np.linspace(0, 1, len(pts))
            k = np.linspace(0, 1, len(rx))
            for p, a, b, c in zip(pts, np.interp(u, k, rx), np.interp(u, k, ry), np.interp(u, k, rz)):
                self.blobs.append((tuple(p), (a, b, c), pitch))


def ear(at, height, width, thick, tilt=0.0, out=0.3, turn=0.0, cup=0.4, round_=False, droop=0.0, n=12, rings=10):
    """A cupped ear standing from `at` (game frame): `height` up, `width` and `thick` at its root, tipped forward by
    `tilt`, leaned out by `out`, turned about its own axis by `turn`; with `droop`, bent down and out from its middle.
    One for each side."""
    out_objs = []
    for s in (-1, 1):
        V, F = [], []
        for i in range(rings + 1):
            t = i / rings
            if round_:
                prof = math.sin(math.pi * (0.12 + 0.88 * t)) ** 0.7 + 0.04
                a = width * prof
            else:
                a = width * ((1 - t) ** 0.85 * (1 + 0.35 * math.sin(math.pi * t))) + 0.002
            b = thick * (1 - 0.7 * t) + 0.002
            for k in range(n):
                ang = 2 * math.pi * k / n
                x, z = a * math.cos(ang), b * math.sin(ang)
                if z > 0:
                    z *= 1 - cup
                y = t * height
                if droop:
                    bend = max(0.0, t - 0.25) / 0.75
                    y = (0.25 + (t - 0.25) * (1 - droop)) * height if t > 0.25 else y
                    x2 = x
                    z += -bend * droop * height * 0.6
                    x = x2
                V.append((x, y, z))
        for i in range(rings):
            for k in range(n):
                k2 = (k + 1) % n
                F.append((i * n + k, i * n + k2, (i + 1) * n + k2, (i + 1) * n + k))
        top = rings * n
        V.append((0, height * (1 if not droop else 0.25 + 0.75 * (1 - droop)) + 0.004, -droop * height * 0.6 if droop else 0))
        for k in range(n):
            F.append((top + k, top + (k + 1) % n, len(V) - 1, len(V) - 1))
        V = np.array(V)
        # (Its cup faces +z here: turned to face forward (+x), then about its axis, tipped, leaned out.)
        def ry(a):
            return np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]])

        def rz(a):
            return np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]])

        def rx(a):
            return np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])

        R = rx(s * out) @ rz(-tilt) @ ry(math.pi / 2 + s * turn)
        V = V @ R.T + np.array([at[0], at[1], at[2] * s])
        o = M.mesh_from("ear", V, np.array([f if len(f) == 4 else f for f in F]))
        out_objs.append(o)
    return out_objs


def skin_object(body):
    mb = bpy.data.metaballs.new("skin")
    mb.resolution = body.voxel * 0.8
    mb.render_resolution = body.voxel * 0.8
    mb.threshold = 0.6
    for c, r, pitch in body.blobs:
        e = mb.elements.new(type="ELLIPSOID")
        e.co = Vector(g2b(c).tolist())
        rr = max(r)
        e.radius = rr * 1.62
        e.size_x, e.size_y, e.size_z = r[0] / rr, r[2] / rr, r[1] / rr
        e.stiffness = 2.2
        if pitch:
            e.rotation = Quaternion(Vector((0, 1, 0)), -pitch)
    o = bpy.data.objects.new("skinMB", mb)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.convert(target="MESH")
    o = bpy.context.view_layer.objects.active
    o.name = "skin"
    M.apply(o, ("REMESH", {"mode": "VOXEL", "voxel_size": body.voxel * 0.7}), ("SMOOTH", {"factor": 0.7, "iterations": 4}))
    body.n_skin = len(o.data.vertices)
    if body.ears:
        # (The ears, too thin for the voxels, are set into the head as they are, their roots sunk in it; their
        # vertices come after the skin's.)
        for e in body.ears:
            M.apply(e, ("SUBSURF", {"levels": 1}))
        bpy.ops.object.select_all(action="DESELECT")
        for e in body.ears:
            e.select_set(True)
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active
    P = b2g(np.array([v.co for v in o.data.vertices]))
    P[:, 1] = np.maximum(P[:, 1], 0.0)
    M.set_points(o, P)
    o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons))
    return o


def lump(P, c, r, h, mirror=True):
    out = np.zeros(len(P))
    for s in ((-1, 1) if mirror and c[2] else (1,)):
        q = (P - np.array([c[0], c[1], s * c[2]])) / np.array(r)
        out += h * np.exp(-np.sum(q * q, axis=1))
    return out


def push(o, d):
    P, N, _ = M.mesh_arrays(o)
    Q = P + N * d(P, N)[:, None]
    Q[:, 1] = np.maximum(Q[:, 1], 0.0)
    M.set_points(o, Q)


def tube(name, path, radius, sides=12, cap=True):
    return M.tube_mesh(name, np.asarray(path, dtype=np.float64), np.asarray(radius, dtype=np.float64), sides=sides, cap=cap)


def ball(name, c, r, seg=16, rings=10):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=1)
    o = bpy.context.active_object
    o.name = name
    o.scale = (r[0], r[2], r[1])
    o.location = Vector(g2b(c).tolist())
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return o


def solid(o):
    o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons))
    return o


# ─────────────── the coat ───────────────


class Coat:
    """How an animal's coat grows: `length(P, N)` the lock's length (0 none), `density(P, N)` how thickly (0..1),
    `colour(P, N)` its colour (sRGB) where it grows, `flow(P, N)` the way it lies; locks longer than `long` become
    tubes in the shell."""

    def __init__(self, length, colour, flow=None, density=None, locks=14000, per=(10, 22), width=0.0036, lift=0.35,
                 heavy=0.25, curl=0.0, root_dark=0.62, tip=None, long=0.07, clump=0.6, swell=0.6, flat=False):
        self.length, self.colour, self.flow, self.density = length, colour, flow, density
        self.locks, self.per, self.width, self.lift, self.heavy, self.curl = locks, per, width, lift, heavy, curl
        self.root_dark, self.tip, self.long, self.clump, self.swell, self.flat = root_dark, tip, long, clump, swell, flat


def default_flow(P, N):
    """Back along the body and a little down; straight down the legs (low down)."""
    f = np.tile(np.array([-1.0, -0.35, 0.0]), (len(P), 1))
    low = smoothstep(0.55, 0.3, P[:, 1])[:, None]
    return norm(f * (1 - low) + np.array([-0.15, -1.0, 0.0]) * low)


def lock_paths(roots, normals, L, coat, bvh, rng, S=6):
    flow = (coat.flow or default_flow)(roots, normals)
    # (The flow laid onto the skin, and lifted off it by `lift`.)
    flow = norm(flow - normals * np.sum(flow * normals, axis=1, keepdims=True))
    d = norm(normals * coat.lift + flow + rng.normal(0, 0.12, roots.shape))
    down = np.array([0, -1.0, 0])
    heavy = (coat.heavy * smoothstep(0.02, 0.12, L))[:, None]
    out = np.zeros((len(roots), S + 1, 3))
    out[:, 0] = roots
    step = (L / S)[:, None]
    side = norm(np.cross(normals, flow))
    phase = rng.random(len(roots)) * 6.28
    for k in range(1, S + 1):
        d = norm(d + down * heavy * 0.5 + rng.normal(0, 0.05, d.shape) - normals * 0.08 * (1 - coat.lift))
        if coat.curl:
            # (Crimp: the lock winds about its line.)
            a = phase + k * 2.2
            d = norm(d + (side * np.cos(a)[:, None] + normals * np.sin(a)[:, None]) * coat.curl)
        out[:, k] = out[:, k - 1] + d * step
    for i in range(len(roots)):
        for k in range(1, S + 1):
            q = Vector(g2b(out[i, k]).tolist())
            loc, nrm, _, _ = bvh.find_nearest(q)
            if loc is None:
                continue
            gap = 0.002 + 0.006 * k / S
            off = (q - loc).dot(nrm)
            if off < gap:
                out[i, k] = b2g(np.array(q + nrm * (gap - off)))
    return out


def ribbons(name, pts, normals_of, width, f):
    n, S1 = pts.shape[:2]
    S = S1 - 1
    seg = np.gradient(pts, axis=1)
    side = norm(np.cross(seg, normals_of[:, None, :]))
    w = width[:, None, None] if np.ndim(width) else width
    V = np.stack([pts - side * w * (1 - 0.65 * f)[None, :, None], pts + side * w * (1 - 0.65 * f)[None, :, None]], 2).reshape(-1, 3)
    base = (np.arange(n) * S1 * 2)[:, None] + np.arange(S)[None, :] * 2
    F = np.stack([base, base + 1, base + 3, base + 2], -1).reshape(-1, 4)
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(V))
    me.vertices.foreach_set("co", g2b(V).reshape(-1).astype(np.float32))
    me.loops.add(len(F) * 4)
    me.loops.foreach_set("vertex_index", F.reshape(-1).astype(np.int32))
    me.polygons.add(len(F))
    me.polygons.foreach_set("loop_start", (np.arange(len(F)) * 4).astype(np.int32))
    me.polygons.foreach_set("loop_total", np.full(len(F), 4, dtype=np.int32))
    me.update(calc_edges=True)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def make_coat(skin, coat, rng, avoid):
    P, N, T = M.mesh_arrays(skin)
    bvh = BVHTree.FromObject(skin, bpy.context.evaluated_depsgraph_get())
    M.RNG = rng
    roots, normals = M.sample_surface(P, N, T, coat.locks * 3)
    L = coat.length(roots, normals)
    dens = coat.density(roots, normals) if coat.density else np.ones(len(roots))
    for c, r in avoid:
        L = np.where(np.linalg.norm(roots - c, axis=1) < r, 0.0, L)
    keep = (rng.random(len(roots)) < dens) & (L > 0.004)
    roots, normals, L = roots[keep][: coat.locks], normals[keep][: coat.locks], L[keep][: coat.locks]
    L = L * rng.uniform(0.85, 1.12, len(L))
    paths = lock_paths(roots, normals, L, coat, bvh, rng)
    S = paths.shape[1] - 1
    per = np.clip((coat.per[0] + 120 * L).astype(int), coat.per[0], coat.per[1])
    lock_of = np.repeat(np.arange(len(L)), per)
    n = len(lock_of)
    rl = (0.006 + 0.09 * L)[lock_of] * (0.6 if coat.flat else 1)
    tang = norm(np.cross(normals[lock_of], rng.normal(0, 1, (n, 3))))
    off = tang * (rl * np.sqrt(rng.random(n)))[:, None]
    scale = rng.uniform(0.7, 1.05, n)
    f = np.linspace(0, 1, S + 1)
    u = np.clip(f[None, :] * scale[:, None], 0, 1) * S
    i0 = np.minimum(np.floor(u).astype(int), S - 1)
    tt = (u - i0)[..., None]
    lp = paths[lock_of]
    pts = np.take_along_axis(lp, i0[..., None].repeat(3, 2), 1) * (1 - tt) + np.take_along_axis(lp, (i0 + 1)[..., None].repeat(3, 2), 1) * tt
    pts = pts + off[:, None, :] * (1 - coat.clump * f[None, :, None]) + rng.normal(0, 1, pts.shape) * (rl[:, None, None] * 0.15 * f[None, :, None])
    # (Fine strands where the coat is short, broader where it is long: a short coat's locks are not leaves.)
    width = (coat.width * (0.6 + 4 * L[lock_of]) if coat.flat else np.minimum(coat.width, 0.0011 + 0.03 * L[lock_of])) * rng.uniform(0.8, 1.2, n)
    o = ribbons("coat", pts, normals[lock_of], width, f)
    # Colours: each lock its coat's colour where it grows, every strand a little its own, darker at the root.
    base = coat.colour(roots, normals)[lock_of]
    base = base * rng.uniform(0.88, 1.1, (n, 1))
    shade = (coat.root_dark + (1 - coat.root_dark) * np.minimum(1, f * 1.6) ** 0.8)[None, :, None]
    col = base[:, None, :] * shade
    if coat.tip is not None:
        tip = coat.tip(roots, normals)[lock_of]
        tw = (smoothstep(0.7, 1.0, f))[None, :, None] * tip[:, None, 3:4]
        col = col * (1 - tw) + tip[:, None, :3] * tw
    col = np.repeat(np.clip(col, 0, 1)[:, :, None, :], 2, 2).reshape(-1, 3)
    M.paint_vertices(o, lin(col))
    print("COAT", len(L), "locks", n, "strands", n * S * 2, "triangles", flush=True)
    return o, roots, normals, L, paths


def colour_skin(skin, coat):
    P, N, _ = M.mesh_arrays(skin)
    M.paint_vertices(skin, lin(np.clip(coat.colour(P, N) * 0.6, 0, 1)))


def lock_tubes(paths, L, normals, sides=6):
    S = paths.shape[1] - 1
    f = np.linspace(0, 1, S + 1)
    m = len(paths)
    r = (0.006 + 0.09 * L)[:, None] * (1 - 0.6 * f)[None, :] + 0.003
    t = norm(np.gradient(paths, axis=1))
    a = norm(np.cross(t, normals[:, None, :]))
    b = np.cross(t, a)
    ang = 2 * np.pi * np.arange(sides) / sides
    ring = paths[:, :, None, :] + r[:, :, None, None] * (a[:, :, None, :] * np.cos(ang)[None, None, :, None] + b[:, :, None, :] * np.sin(ang)[None, None, :, None])
    V = ring.reshape(m, (S + 1) * sides, 3)
    V = np.concatenate([V, (paths[:, -1] + t[:, -1] * r[:, -1:])[:, None], (paths[:, 0] - t[:, 0] * 0.01)[:, None]], 1)
    per = V.shape[1]
    F = [(i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k) for i in range(S) for k in range(sides)]
    F += [(S * sides + k, S * sides + (k + 1) % sides, per - 2, per - 2) for k in range(sides)]
    F += [((k + 1) % sides, k, per - 1, per - 1) for k in range(sides)]
    F = np.array(F)
    return V.reshape(-1, 3), (F[None] + (np.arange(m) * per)[:, None, None]).reshape(-1, 4)


def only(o, keep):
    """`o` with only the vertices where `keep` (and the faces between them)."""
    import bmesh

    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not keep[v.index]], context="VERTS")
    bm.to_mesh(o.data)
    bm.free()
    return o


def make_shell(skin, coat, normals, L, paths, bares, voxel, n_skin=None):
    sk = skin.copy()
    sk.data = skin.data.copy()
    bpy.context.scene.collection.objects.link(sk)
    ears = None
    n_all = len(sk.data.vertices)
    if n_skin is not None and n_skin < n_all:
        # The ears kept out of the voxels (too thin: they would come back as a rim) and set in afterwards as they are.
        ears = skin.copy()
        ears.data = skin.data.copy()
        bpy.context.scene.collection.objects.link(ears)
        only(ears, np.arange(n_all) >= n_skin)
        only(sk, np.arange(n_all) < n_skin)
        Pe, Ne, _ = M.mesh_arrays(ears)
        M.set_points(ears, Pe + Ne * (np.minimum(coat.length(Pe, Ne), coat.long) * coat.swell * 0.3 + 0.001)[:, None])
    P, N, _ = M.mesh_arrays(sk)
    Lv = coat.length(P, N)
    M.set_points(sk, P + N * (np.minimum(Lv, coat.long) * coat.swell * 0.6 + 0.002)[:, None])
    parts = [sk]
    long = L > coat.long
    if long.any():
        V, F = lock_tubes(paths[long], L[long], normals[long])
        parts.append(M.mesh_from("tubes", V, F))
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = sk
    bpy.ops.object.join()
    shell = bpy.context.view_layer.objects.active
    shell.name = "shell"
    M.apply(shell, ("REMESH", {"mode": "VOXEL", "voxel_size": voxel * 0.75}), ("SMOOTH", {"factor": 0.5, "iterations": 2}))
    n = len(shell.data.polygons)
    M.apply(shell, ("DECIMATE", {"ratio": min(1.0, TRIS / max(1, n * 2))}), ("TRIANGULATE", {}))
    V = b2g(np.array([v.co for v in shell.data.vertices]))
    V[:, 1] = np.maximum(V[:, 1], 0.0)
    M.set_points(shell, V)
    n_body = len(shell.data.vertices)
    lows = [ears] if ears is not None else []
    for o, _, _ in bares:
        c = o.copy()
        c.data = o.data.copy()
        bpy.context.scene.collection.objects.link(c)
        if len(c.data.polygons) > 1500:
            M.apply(c, ("DECIMATE", {"ratio": 1500 / len(c.data.polygons)}))
        lows.append(c)
    bpy.ops.object.select_all(action="DESELECT")
    for o in (shell, *lows):
        o.select_set(True)
    bpy.context.view_layer.objects.active = shell
    bpy.ops.object.join()
    shell = bpy.context.view_layer.objects.active
    shell.data.polygons.foreach_set("use_smooth", [True] * len(shell.data.polygons))
    print("SHELL", n, "->", len(shell.data.polygons), flush=True)
    return shell, n_body


def bake(low, highs, image, kind, samples, reach):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
    mat = low.data.materials[0]
    node = mat.node_tree.nodes["bake"]
    node.image = image
    mat.node_tree.nodes.active = node
    for o in scene.objects:
        o.hide_render = False
    bpy.ops.object.select_all(action="DESELECT")
    for h in highs:
        h.select_set(True)
    low.select_set(True)
    bpy.context.view_layer.objects.active = low
    b = scene.render.bake
    b.use_selected_to_active = True
    b.use_cage = False
    b.cage_extrusion = reach * 0.4
    b.max_ray_distance = reach
    b.margin = 6
    b.margin_type = "EXTEND"
    if kind == "COLOR":
        b.use_pass_direct = False
        b.use_pass_indirect = False
        b.use_pass_color = True
        bpy.ops.object.bake(type="DIFFUSE", pass_filter={"COLOR"})
    elif kind == "NORMAL":
        b.normal_space = "TANGENT"
        bpy.ops.object.bake(type="NORMAL")
    else:
        world = bpy.data.worlds.get("sky") or bpy.data.worlds.new("sky")
        scene.world = world
        world.use_nodes = True
        world.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
        world.light_settings.distance = 0.1
        bpy.ops.object.bake(type="AO")


# ─────────────── the animals ───────────────


def head_dir(P, at):
    return P[:, 0] > at


def wolf():
    b = Body()
    # The barrel: a deep chest, ribs, a tucked loin and the croup; the withers; shoulders and thighs.
    b.blob((0.36, 0.76, 0), (0.28, 0.3, 0.235))
    b.blob((0.08, 0.8, 0), (0.3, 0.25, 0.225))
    b.blob((-0.22, 0.84, 0), (0.26, 0.18, 0.185))
    b.blob((-0.42, 0.86, 0), (0.2, 0.2, 0.19))
    b.blob((0.3, 0.97, 0), (0.24, 0.12, 0.145))
    b.blob((0.38, 0.8, 0.13), (0.15, 0.24, 0.1), pitch=-0.35, mirror=True)
    b.blob((0.42, 0.62, 0.115), (0.1, 0.12, 0.075), mirror=True)
    b.blob((-0.42, 0.74, 0.12), (0.19, 0.22, 0.1), mirror=True)
    # The neck, short and thick; the skull, the cheeks; the muzzle tapering to the nose, the lower jaw.
    b.chain([(0.42, 0.9, 0), (0.62, 1.02, 0), (0.8, 1.1, 0)], [0.21, 0.18, 0.15], [0.22, 0.19, 0.16], [0.16, 0.15, 0.135])
    b.blob((0.88, 1.13, 0), (0.15, 0.13, 0.13))
    b.blob((0.92, 1.06, 0.07), (0.1, 0.09, 0.075), mirror=True)
    b.chain([(0.98, 1.08, 0), (1.14, 1.03, 0), (1.28, 0.99, 0)], [0.09, 0.08, 0.05], [0.085, 0.068, 0.05], [0.078, 0.06, 0.042])
    b.chain([(1.0, 0.98, 0), (1.18, 0.95, 0)], [0.07, 0.05], [0.045, 0.03], [0.06, 0.035])
    b.blob((1.31, 1.0, 0), (0.035, 0.032, 0.036))
    legs(b, fore=[(0.42, 0.62), (0.43, 0.42), (0.44, 0.24), (0.46, 0.1), (0.49, 0.04)], hind=[(-0.38, 0.66), (-0.32, 0.46), (-0.5, 0.27), (-0.5, 0.12), (-0.46, 0.04)],
         z=0.115, rf=[0.095, 0.066, 0.046, 0.04, 0.05], rh=[0.13, 0.085, 0.052, 0.042, 0.05], paw=(0.075, 0.04, 0.058))
    b.tail_line = [(-0.56, 0.9, 0), (-0.72, 0.76, 0), (-0.8, 0.58, 0), (-0.84, 0.42, 0)]
    b.chain(b.tail_line, [0.065, 0.055, 0.045, 0.035], [0.065, 0.055, 0.045, 0.035], [0.06, 0.05, 0.04, 0.032])
    b.ears = ear((0.84, 1.2, 0.085), 0.2, 0.092, 0.04, tilt=0.1, out=0.28, turn=0.12, cup=0.45)
    b.head_at = (0.66, 1.04, 0)
    b.eyes = [((1.0, 1.16, 0.075), 0.026, hexc("#c98d1e"), "round")]
    b.nose = (1.32, 1.01, 0)

    def length(P, N):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        L = np.full(len(P), 0.04)
        ruff = smoothstep(0.3, 0.52, x) * smoothstep(0.98, 0.8, x) * smoothstep(0.7, 0.88, y)
        L = np.maximum(L, 0.12 * ruff)
        cheek = np.exp(-np.sum(((P - [0.9, 1.03, 0]) / [0.09, 0.09, 1]) ** 2, 1)) * (np.abs(z) > 0.06)
        L = np.maximum(L, 0.09 * cheek)
        L = np.where(x > 1.02, 0.014, L)
        L = np.where(x > 1.22, 0.006, L)
        pants = smoothstep(-0.36, -0.52, x) * smoothstep(0.45, 0.7, y) * (y < 0.9)
        L = np.maximum(L, 0.07 * pants)
        L = np.where(y < 0.5, 0.012 + 0.03 * smoothstep(0.1, 0.5, y), L)
        L = np.where(tail_mask(P, b), 0.13 + 0.03 * tail_t(P, b), L)
        L = np.where(ear_mask(P, b), np.where(N[:, 0] > 0.25, 0.035, 0.014), L)
        return L

    def colour(P, N):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        n = fbm(P * 6, 3, 5)
        grey = hexc("#8a837a") * (1 + 0.12 * n)[:, None]
        saddle = smoothstep(0.85, 1.05, y) * smoothstep(0.65, 0.15, x) * smoothstep(-0.65, -0.25, x)
        c = mix(grey, hexc("#3f3a35"), saddle * 0.9)
        tawny = smoothstep(0.75, 0.55, y) * smoothstep(-0.2, 0.3, N[:, 1] * -1 + 0.2)
        c = mix(c, hexc("#a88c6a"), tawny * 0.45)
        cream = hexc("#e6dccb")
        under = smoothstep(-0.1, -0.6, N[:, 1]) + smoothstep(0.65, 0.4, y) * (np.abs(z) < 0.1) * 0.6
        throat = smoothstep(0.5, 0.75, x) * smoothstep(0.95, 0.8, y)
        muzzle = smoothstep(1.0, 1.08, x) * smoothstep(1.05, 0.96, y)
        cheekw = np.exp(-np.sum(((P - [0.94, 1.01, 0]) / [0.07, 0.05, 1]) ** 2, 1)) * (np.abs(z) > 0.05)
        brow = np.exp(-np.sum(((np.abs(P) - [0.98, 1.2, 0.06]) / [0.03, 0.02, 0.03]) ** 2, 1))
        c = mix(c, cream, np.clip(under + throat + muzzle + cheekw + brow, 0, 1))
        legs_ = smoothstep(0.6, 0.35, y)
        c = mix(c, hexc("#b39a7a"), legs_ * 0.7)
        c = mix(c, hexc("#d8ccb8"), smoothstep(0.2, 0.05, y) * 0.5)
        nose = smoothstep(1.25, 1.3, x) * smoothstep(0.94, 0.98, y)
        c = mix(c, hexc("#16120f"), nose)
        tt = tail_t(P, b) * tail_mask(P, b)
        c = mix(c, hexc("#2a2622"), smoothstep(0.7, 0.95, tt) + smoothstep(0, 1, N[:, 1]) * 0.3 * (tt > 0))
        earb = ear_mask(P, b) * (N[:, 0] < 0.2)
        c = mix(c, hexc("#3e3a35"), earb * 0.7)
        c = mix(c, hexc("#ddd3c2"), ear_mask(P, b) * (N[:, 0] > 0.25))
        return np.clip(c, 0, 1)

    def tip(P, N):
        # (Agouti: the guard hairs black-tipped along the back.)
        t = smoothstep(0.85, 1.05, P[:, 1]) * 0.55
        return np.concatenate([np.tile(hexc("#1c1a18"), (len(P), 1)), t[:, None]], 1)

    b.coat = Coat(length, colour, flow=flow_for(b), locks=15000, tip=tip, long=0.075)
    b.lip = (1.12, 1.4)
    return b


def legs(b, fore, hind, z, rf, rh, paw, n=4):
    for line, r, s in ((fore, rf, 1), (hind, rh, -1)):
        ctrl = [(x, y, z) for x, y in line]
        b.chain(ctrl, r, [rr * 0.9 for rr in r], [rr * 0.85 for rr in r], n=n, mirror=True)
        b.blob((line[-1][0] + 0.03, paw[1], z), paw, mirror=True)
    b.fore, b.hind, b.leg_z = fore, hind, z


def tail_t(P, b):
    """How far along the tail (0 its root .. 1 its tip) each point is, by its nearest point on the tail's line."""
    if not b.tail_line:
        return np.zeros(len(P))
    line = M.catmull(b.tail_line, 10)
    d = np.linalg.norm(P[:, None, :] - line[None, :, :], axis=2)
    return d.argmin(1) / (len(line) - 1)


def tail_mask(P, b, reach=0.12):
    if not b.tail_line:
        return np.zeros(len(P), dtype=bool)
    line = M.catmull(b.tail_line, 10)
    d = np.linalg.norm(P[:, None, :] - line[None, :, :], axis=2)
    j = d.argmin(1)
    return (d.min(1) < reach) & (j > 0) & (P[:, 0] < b.tail_line[0][0] + 0.02)


def ear_mask(P, b):
    m = np.zeros(len(P), dtype=bool)
    for e in getattr(b, "ear_boxes", []):
        c, r = e
        m |= np.linalg.norm((P - np.array(c)) / np.array(r), axis=1) < 1
    return m


def flow_for(b):
    def flow(P, N):
        f = default_flow(P, N)
        # The tail's locks run along it, toward its tip.
        if b.tail_line:
            line = M.catmull(b.tail_line, 10)
            tang = norm(np.gradient(line, axis=0))
            d = np.linalg.norm(P[:, None, :] - line[None, :, :], axis=2)
            j = d.argmin(1)
            on = tail_mask(P, b)[:, None]
            f = np.where(on, tang[j] + N * 0.3, f)
        return f

    return flow


# ─────────────── making one ───────────────


def eye_ball(c, outward, r, iris, kind):
    """A glossy eye at c looking along `outward`: its iris and pupil in its vertices (sRGB)."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=14, radius=r)
    o = bpy.context.active_object
    P, N, T = M.mesh_arrays(o)
    bpy.data.objects.remove(o)
    a = norm(outward)
    up = np.array([0, 1.0, 0])
    side = norm(np.cross(a, up))
    up2 = np.cross(side, a)
    d = norm(P)
    along = d @ a
    u, v = d @ side, d @ up2
    ang = np.arccos(np.clip(along, -1, 1))
    if kind == "slit":
        pupil = (np.abs(u) < 0.12) & (ang < 0.55)
    elif kind == "bar":
        pupil = (np.abs(v) < 0.13) & (ang < 0.55)
    else:
        pupil = ang < 0.32
    col = np.where((ang < 0.62)[:, None], iris[None] * (0.8 + 0.35 * smoothstep(0.62, 0.2, ang))[:, None], np.array([0.12, 0.08, 0.06])[None])
    col = np.where(pupil[:, None], np.array([0.02, 0.02, 0.02])[None], col)
    # (A little flattened along its look.)
    P = P - a[None] * (P @ a)[:, None] * 0.25
    return P + c, N, T, col


def bare_boxes(b):
    out = []
    for e in b.ears:
        P = b2g(np.array([v.co for v in e.data.vertices]))
        lo, hi = P.min(0), P.max(0)
        out.append(((lo + hi) / 2, (hi - lo) / 2 * 1.25 + 0.01))
    return out


def weights(P, b):
    n = len(P)
    W = np.zeros((n, len(BONES)))
    if b.tail_line:
        t = tail_t(P, b)
        on = tail_mask(P, b, reach=0.2) & (P[:, 0] < b.tail_line[0][0] + 0.03)
        W[:, BI["tail"]] = on * smoothstep(0.0, 0.18, t)
    if b.head_at is not None:
        h = smoothstep(b.head_at[0] - 0.08, b.head_at[0] + 0.1, P[:, 0]) * smoothstep(b.head_at[1] - 0.25, b.head_at[1] - 0.05, P[:, 1])
        W[:, BI["head"]] = h * (1 - W[:, BI["tail"]])
    W[:, BI["body"]] = np.clip(1 - W.sum(1), 0, 1)
    order = np.argsort(-W, 1)
    j0, j1 = order[:, 0], order[:, 1]
    w0, w1 = W[np.arange(n), j0], W[np.arange(n), j1]
    return np.stack([j0, j1], 1), w0 / np.maximum(w0 + w1, 1e-9)


def make(name):
    reset()
    rng = np.random.default_rng(sum(map(ord, name)) + 7)
    b = SPECIES[name]()
    b.ear_boxes = bare_boxes(b) + list(getattr(b, "extra_boxes", []))
    skin = skin_object(b)
    if getattr(b, "sculpt", None):
        push(skin, b.sculpt)
    bares = b.bare_parts() if hasattr(b, "bare_parts") else []
    vm = M.material("vcol", attr="col", rough=0.55)
    colour_skin(skin, b.coat)
    for o, c, _ in bares:
        P, N, _ = M.mesh_arrays(o)
        col = c(P, N) if callable(c) else np.tile(np.asarray(c), (len(P), 1))
        M.paint_vertices(o, lin(np.clip(col, 0, 1)))
    for o in (skin, *[x[0] for x in bares]):
        o.data.materials.clear()
        o.data.materials.append(vm)
        solid(o)
    eye_view = getattr(b, "view", dict(eye=(2.2, 1.4, 2.6), look=(0.1, 0.8, 0.0)))
    side_view = getattr(b, "side_view", dict(eye=(0.15, 0.9, 3.8), look=(0.15, 0.8, 0)))
    head_view = getattr(b, "head_view", None)
    if STAGE == "skin":
        M.preview(os.path.join(WORK, f"{name}-skin.png"), [skin, *[x[0] for x in bares]], **eye_view)
        M.preview(os.path.join(WORK, f"{name}-skin-side.png"), [skin, *[x[0] for x in bares]], **side_view)
        return
    # The eyes on the skin; no coat over them or the nose.
    sbvh = BVHTree.FromObject(skin, bpy.context.evaluated_depsgraph_get())
    eyes, avoid = [], []
    for guess, r, iris, kind in b.eyes:
        for s in (-1, 1):
            loc, nr, _, _ = sbvh.find_nearest(Vector(g2b((guess[0], guess[1], guess[2] * s)).tolist()))
            c, nrm = b2g(np.array(loc)), b2g(np.array(nr))
            eyes.append(eye_ball(c - nrm * r * 0.35, norm(nrm * 0.8 + np.array([0.35, 0.05, 0])), r, iris, kind))
            avoid.append((c, r * 1.6))
    if getattr(b, "nose", None) is not None:
        avoid.append((np.array(b.nose), getattr(b, "nose_r", 0.04)))
    coat_o, roots, normals, L, paths = make_coat(skin, b.coat, rng, avoid)
    coat_o.data.materials.append(vm)
    eye_objs = []
    em = M.material("eyem", attr="col", rough=0.08)
    for P, N, T, col in eyes:
        o = M.mesh_from("eye", P, np.concatenate([T, T[:, -1:]], 1))
        M.paint_vertices(o, lin(col))
        o.data.materials.append(em)
        eye_objs.append(solid(o))
    whisk = []
    for root, d, ln in b.whiskers:
        path = np.array([np.asarray(root) + np.asarray(d) * ln * t + np.array([0, -0.15 * ln * t * t, 0]) for t in np.linspace(0, 1, 6)])
        whisk.append(tube("whisker", path, np.linspace(0.0035, 0.0012, 6), sides=5, cap=True))
    for o in whisk:
        o.data.materials.append(M.material("whiskm", tuple(lin(b.whisker_colour)), rough=0.4))
    if STAGE == "hair" or os.environ.get("PREVIEW"):
        objs = [skin, coat_o, *[x[0] for x in bares], *eye_objs, *whisk]
        M.preview(os.path.join(WORK, f"{name}-hair.png"), objs, samples=24, **eye_view)
        M.preview(os.path.join(WORK, f"{name}-hair-side.png"), objs, samples=24, **side_view)
        if head_view:
            M.preview(os.path.join(WORK, f"{name}-hair-head.png"), objs, samples=24, **head_view)
        if STAGE == "hair":
            return
    shell, n_body = make_shell(skin, b.coat, normals, L, paths, bares, b.voxel, getattr(b, "n_skin", None))
    M.unwrap(shell)
    bm = bpy.data.materials.new("bakem")
    bm.use_nodes = True
    node = bm.node_tree.nodes.new("ShaderNodeTexImage")
    node.name = "bake"
    shell.data.materials.clear()
    shell.data.materials.append(bm)
    highs = [skin, coat_o, *[x[0] for x in bares]]
    big = TEX * 2
    col, nrm, ao = M.new_image("col", big), M.new_image("nrm", big, True), M.new_image("ao", big, True)
    # Where a ray finds no strand (the tips of long locks), the coat's own colour, a flat relief and open light.
    Ps, Ns, _ = M.mesh_arrays(skin)
    mean = lin(np.clip(np.median(b.coat.colour(Ps, Ns), 0), 0, 1))
    for im, c in ((col, mean), (nrm, (0.5, 0.5, 1.0)), (ao, (0.85, 0.85, 0.85))):
        im.generated_color = (*c, 1.0)
    reach = getattr(b, "reach", 0.07)
    bake(shell, highs, col, "COLOR", 4, reach)
    bake(shell, highs, nrm, "NORMAL", 4, reach)
    bake(shell, highs, ao, "AO", SAMPLES, reach)
    C, Nm, A = M.pixels(col), M.pixels(nrm), M.pixels(ao)

    def half(a):
        return (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) / 4

    C, Nm, A = half(C), half(Nm), half(A)
    final = np.clip(C[..., :3] * (0.42 + 0.58 * A[..., :1]), 0, 1)
    tex = os.path.join(WORK, "tex")
    os.makedirs(tex, exist_ok=True)
    M.save_png(final, os.path.join(tex, f"{name}.png"), data=True)
    M.save_png(Nm[..., :3], os.path.join(tex, f"{name}_n.png"), data=True)
    P, N, U, T, vi = M.split_by_uv(shell)
    J, Wt = weights(P, b)
    prims = {f"tex:{name}": {"P": P, "N": N, "U": np.stack([U[:, 0], 1 - U[:, 1]], 1), "J": J, "W": Wt, "A": np.ones(len(P)), "C0": M.sample(final, U), "T": T}}
    EP = np.concatenate([e[0] for e in eyes])
    EN = np.concatenate([e[1] for e in eyes])
    ET, k = [], 0
    for e in eyes:
        ET.append(e[2] + k)
        k += len(e[0])
    j, w = weights(EP, b)
    prims["eye"] = {"P": EP, "N": EN, "U": np.zeros((len(EP), 2)), "J": j, "W": w, "A": np.ones(len(EP)), "C0": np.concatenate([e[3] for e in eyes]), "T": np.concatenate(ET)}
    if whisk:
        wp, wn, wt, k = [], [], [], 0
        for o in whisk:
            p, nn, t = M.mesh_arrays(o)
            wp.append(p)
            wn.append(nn)
            wt.append(t + k)
            k += len(p)
        wp = np.concatenate(wp)
        j, w = weights(wp, b)
        prims["whisker"] = {"P": wp, "N": np.concatenate(wn), "U": np.zeros((len(wp), 2)), "J": j, "W": w, "A": np.ones(len(wp)), "C0": np.tile(np.asarray(b.whisker_colour), (len(wp), 1)), "T": np.concatenate(wt)}
    joints = {"body": [0.0, 0.0, 0.0]}
    if b.tail_line:
        joints["tail"] = [round(float(c), 4) for c in b.tail_line[0]]
    if b.head_at is not None:
        joints["head"] = [round(float(c), 4) for c in b.head_at]
    lo = np.min([d["P"].min(0) for d in prims.values()], 0)
    hi = np.max([d["P"].max(0) for d in prims.values()], 0)
    size = M.write_glb(os.path.join(OUT, f"{name}.glb"), prims, {"bones": BONES, "joints": joints, "picture": name, "box": [lo.round(3).tolist(), hi.round(3).tolist()]})
    tris = sum(len(d["T"]) for d in prims.values())
    print(f"DONE {name}.glb: {size} bytes, {tris} triangles; box {lo.round(3)} {hi.round(3)}", flush=True)


def near(P, c, r):
    """1 at c, falling off over the half-axes r (a soft patch)."""
    return np.exp(-np.sum(((P - np.asarray(c)) / np.asarray(r)) ** 2, 1))


def near2(P, c, r):
    """`near` on both sides (c[2] mirrored)."""
    c = np.asarray(c, dtype=np.float64)
    return np.maximum(near(P, c, r), near(P, c * np.array([1, 1, -1]), r))


def stripes(P, freq, warp=1.0, seed=3):
    """Bands round the body (tabby stripes): 1 in a stripe."""
    w = fbm(P * 5, 3, seed) * warp
    return smoothstep(0.35, 0.75, np.sin(P[:, 0] * freq + w * 3 + P[:, 1] * 3))


def fox():
    b = Body()
    b.voxel = 0.01
    # Lithe and low: a slim deep chest, a long back, a light croup; long thin legs, small neat paws.
    b.blob((0.28, 0.62, 0), (0.22, 0.22, 0.17))
    b.blob((0.04, 0.64, 0), (0.25, 0.18, 0.16))
    b.blob((-0.2, 0.66, 0), (0.22, 0.15, 0.14))
    b.blob((-0.38, 0.67, 0), (0.17, 0.16, 0.15))
    b.blob((0.25, 0.76, 0), (0.18, 0.09, 0.11))
    b.blob((0.3, 0.64, 0.1), (0.12, 0.18, 0.07), pitch=-0.35, mirror=True)
    b.blob((-0.37, 0.58, 0.1), (0.15, 0.17, 0.08), mirror=True)
    b.chain([(0.34, 0.72, 0), (0.5, 0.84, 0), (0.64, 0.9, 0)], [0.16, 0.14, 0.12], [0.17, 0.15, 0.12], [0.13, 0.12, 0.11])
    # A broad skull, flared cheeks, a long fine muzzle.
    b.blob((0.7, 0.93, 0), (0.12, 0.1, 0.11))
    b.blob((0.73, 0.87, 0.065), (0.08, 0.07, 0.065), mirror=True)
    b.chain([(0.78, 0.89, 0), (0.92, 0.84, 0), (1.06, 0.8, 0)], [0.07, 0.06, 0.035], [0.065, 0.05, 0.032], [0.06, 0.042, 0.028])
    b.chain([(0.8, 0.81, 0), (0.98, 0.78, 0)], [0.05, 0.035], [0.03, 0.02], [0.045, 0.025])
    b.blob((1.08, 0.805, 0), (0.026, 0.024, 0.027))
    legs(b, fore=[(0.32, 0.5), (0.33, 0.34), (0.34, 0.18), (0.35, 0.08), (0.37, 0.03)], hind=[(-0.32, 0.52), (-0.27, 0.36), (-0.42, 0.21), (-0.42, 0.09), (-0.39, 0.03)],
         z=0.09, rf=[0.07, 0.048, 0.033, 0.03, 0.036], rh=[0.1, 0.064, 0.038, 0.031, 0.036], paw=(0.055, 0.03, 0.042))
    b.tail_line = [(-0.5, 0.72, 0), (-0.66, 0.6, 0), (-0.78, 0.48, 0), (-0.86, 0.4, 0)]
    b.chain(b.tail_line, [0.055, 0.05, 0.04, 0.03], [0.055, 0.05, 0.04, 0.03], [0.05, 0.045, 0.035, 0.028])
    # Big pointed ears, set wide.
    b.ears = ear((0.68, 1.0, 0.075), 0.2, 0.085, 0.035, tilt=0.12, out=0.32, turn=0.1, cup=0.5)
    b.head_at = (0.55, 0.85, 0)
    b.eyes = [((0.82, 0.95, 0.06), 0.021, hexc("#d9a020"), "slit")]
    b.nose = (1.09, 0.81, 0)
    b.nose_r = 0.03
    b.view = dict(eye=(1.9, 1.15, 2.2), look=(0.1, 0.6, 0.0))
    b.side_view = dict(eye=(0.1, 0.7, 3.2), look=(0.1, 0.6, 0))

    def length(P, N):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        L = np.full(len(P), 0.035)
        L = np.maximum(L, 0.07 * smoothstep(0.2, 0.45, x) * smoothstep(0.75, 0.55, x) * smoothstep(0.62, 0.75, y))
        L = np.maximum(L, 0.06 * near2(P, (0.72, 0.84, 0.08), (0.06, 0.06, 0.08)))
        L = np.where(x > 0.8, 0.012, L)
        L = np.where(y < 0.4, 0.008 + 0.025 * smoothstep(0.1, 0.4, y), L)
        L = np.where(tail_mask(P, b), 0.15 + 0.05 * np.sin(np.pi * tail_t(P, b)), L)
        L = np.where(ear_mask(P, b), np.where(N[:, 0] > 0.25, 0.03, 0.01), L)
        return L

    def colour(P, N):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        n = fbm(P * 6, 3, 9)
        c = hexc("#c8601c") * (1 + 0.1 * n)[:, None]
        c = mix(c, hexc("#a4471a"), smoothstep(0.7, 0.85, y) * smoothstep(0.5, 0.0, x) * 0.7)
        white = hexc("#f4ede2")
        bib = smoothstep(0.3, 0.55, x) * smoothstep(0.78, 0.6, y) * smoothstep(0.3, -0.4, N[:, 1] - 0.2 * np.abs(N[:, 2]))
        belly = smoothstep(-0.2, -0.7, N[:, 1]) * (y > 0.4)
        jaw = smoothstep(0.75, 0.82, x) * smoothstep(0.86, 0.8, y)
        cheek = near2(P, (0.76, 0.84, 0.07), (0.05, 0.035, 0.05))
        c = mix(c, white, np.clip(bib + belly + jaw + cheek, 0, 1))
        # Black stockings from the elbows and hocks down.
        c = mix(c, hexc("#271a14"), smoothstep(0.42, 0.28, y) * (x > -0.6))
        c = mix(c, hexc("#16110e"), smoothstep(1.03, 1.06, x))
        tt = tail_t(P, b) * tail_mask(P, b)
        c = mix(c, white, smoothstep(0.78, 0.92, tt))
        c = mix(c, hexc("#2a1d16"), ear_mask(P, b) * (N[:, 0] < 0.2) * smoothstep(1.1, 1.16, y))
        c = mix(c, white, ear_mask(P, b) * (N[:, 0] > 0.25))
        return np.clip(c, 0, 1)

    def tip(P, N):
        t = smoothstep(0.6, 0.85, P[:, 1]) * smoothstep(0.3, -0.2, P[:, 0]) * 0.35
        return np.concatenate([np.tile(hexc("#3a2216"), (len(P), 1)), t[:, None]], 1)

    b.coat = Coat(length, colour, flow=flow_for(b), locks=15000, tip=tip, long=0.075)
    return b


def cat():
    b = Body()
    b.voxel = 0.008
    # A supple body, a round head on a short neck, a small muzzle; slim legs on round paws; the tail held up in a curve.
    b.blob((0.2, 0.46, 0), (0.18, 0.17, 0.14))
    b.blob((-0.02, 0.46, 0), (0.22, 0.15, 0.14))
    b.blob((-0.24, 0.48, 0), (0.16, 0.16, 0.14))
    b.blob((0.22, 0.47, 0.08), (0.1, 0.13, 0.06), pitch=-0.3, mirror=True)
    b.blob((-0.25, 0.42, 0.08), (0.13, 0.14, 0.07), mirror=True)
    b.chain([(0.26, 0.54, 0), (0.38, 0.64, 0), (0.46, 0.7, 0)], [0.12, 0.1, 0.09], [0.13, 0.11, 0.1], [0.1, 0.09, 0.085])
    b.blob((0.53, 0.74, 0), (0.105, 0.1, 0.105))
    b.blob((0.57, 0.7, 0.05), (0.06, 0.055, 0.055), mirror=True)
    b.blob((0.62, 0.69, 0.025), (0.035, 0.03, 0.035), mirror=True)
    b.blob((0.6, 0.66, 0), (0.04, 0.025, 0.03))
    legs(b, fore=[(0.24, 0.36), (0.25, 0.22), (0.26, 0.1), (0.27, 0.03)], hind=[(-0.22, 0.38), (-0.18, 0.25), (-0.3, 0.13), (-0.28, 0.03)],
         z=0.07, rf=[0.05, 0.035, 0.026, 0.03], rh=[0.07, 0.045, 0.028, 0.03], paw=(0.04, 0.024, 0.034))
    b.tail_line = [(-0.36, 0.52, 0), (-0.5, 0.58, 0), (-0.58, 0.72, 0), (-0.58, 0.88, 0), (-0.52, 0.98, 0)]
    b.chain(b.tail_line, [0.035, 0.03, 0.027, 0.025, 0.02], [0.035, 0.03, 0.027, 0.025, 0.02], [0.035, 0.03, 0.027, 0.025, 0.02])
    b.ears = ear((0.5, 0.8, 0.06), 0.12, 0.06, 0.025, tilt=0.15, out=0.35, turn=0.25, cup=0.5)
    b.head_at = (0.42, 0.66, 0)
    b.eyes = [((0.6, 0.76, 0.045), 0.022, hexc("#8cbf3a"), "slit")]
    b.nose = (0.635, 0.715, 0)
    b.nose_r = 0.018
    b.whiskers = [((0.62, 0.69, s * 0.035), np.array([0.25, 0.05 - 0.08 * k, s * 1.0]) / np.linalg.norm([0.25, 0.05 - 0.08 * k, 1.0]), 0.13) for s in (-1, 1) for k in range(4)]
    b.whisker_colour = (0.95, 0.94, 0.9)
    b.view = dict(eye=(1.3, 0.85, 1.5), look=(0.05, 0.5, 0.0))
    b.side_view = dict(eye=(0.0, 0.55, 2.4), look=(0.0, 0.5, 0))
    b.head_view = dict(eye=(1.15, 0.85, 0.35), look=(0.55, 0.72, 0.0))

    def length(P, N):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        L = np.full(len(P), 0.026)
        L = np.maximum(L, 0.04 * smoothstep(-0.2, -0.7, N[:, 1]))
        L = np.maximum(L, 0.035 * near2(P, (0.55, 0.68, 0.08), (0.05, 0.05, 0.05)))
        L = np.where(x > 0.58, 0.008, L)
        L = np.where(y < 0.25, 0.012, L)
        L = np.where(tail_mask(P, b, 0.08), 0.03, L)
        L = np.where(ear_mask(P, b), np.where(N[:, 0] > 0.3, 0.02, 0.008), L)
        return L

    def colour(P, N):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        n = fbm(P * 8, 3, 4)
        c = hexc("#d98a3e") * (1 + 0.08 * n)[:, None]
        # Tabby stripes round the body and legs, rings round the tail, an M on the brow.
        st = stripes(P, 52) * smoothstep(-0.3, 0.6, N[:, 1] + 0.3) * (x < 0.45)
        c = mix(c, hexc("#9a4c1a"), st * 0.85)
        legst = smoothstep(0.5, 0.65, np.sin(P[:, 1] * 60 + fbm(P * 6, 2, 2) * 2)) * (y < 0.35) * (y > 0.06)
        c = mix(c, hexc("#a85a22"), legst * 0.6)
        tt = tail_t(P, b) * tail_mask(P, b, 0.08)
        rings = smoothstep(0.4, 0.7, np.sin(tt * 40)) * (tt > 0.05)
        c = mix(c, hexc("#8e4418"), rings * 0.85)
        c = mix(c, hexc("#8e4418"), smoothstep(0.9, 0.97, tt))
        brow = (x > 0.5) & (y > 0.78) & (N[:, 0] > 0.2)
        c = mix(c, hexc("#9a4c1a"), brow * smoothstep(0.4, 0.8, np.sin(z * 120)) * 0.7)
        cream = hexc("#f3e3c6")
        under = smoothstep(-0.2, -0.65, N[:, 1]) + smoothstep(0.4, 0.58, x) * smoothstep(0.66, 0.58, y)
        muzzle = smoothstep(0.58, 0.62, x) * smoothstep(0.75, 0.7, y)
        paws = smoothstep(0.07, 0.03, y)
        c = mix(c, cream, np.clip(under + muzzle + paws, 0, 1))
        c = mix(c, hexc("#d9837f"), near(P, (0.635, 0.715, 0), (0.012, 0.012, 0.018)))
        c = mix(c, hexc("#e8a7a2"), ear_mask(P, b) * (N[:, 0] > 0.3))
        return np.clip(c, 0, 1)

    b.coat = Coat(length, colour, flow=flow_for(b), locks=14000, long=0.08, lift=0.25)
    b.reach = 0.05
    return b


def mouse():
    b = Body()
    b.voxel = 0.007
    # Pear-shaped and low: a big round rump, a pointed head with a long nose, big round ears; short legs, long feet;
    # a long bare tail lying along the ground.
    b.blob((-0.12, 0.27, 0), (0.28, 0.24, 0.22))
    b.blob((0.12, 0.28, 0), (0.2, 0.19, 0.16))
    b.chain([(0.2, 0.32, 0), (0.33, 0.38, 0), (0.42, 0.4, 0)], [0.13, 0.11, 0.11], [0.14, 0.12, 0.11], [0.12, 0.1, 0.1])
    b.blob((0.46, 0.42, 0), (0.12, 0.11, 0.1))
    b.chain([(0.52, 0.4, 0), (0.59, 0.375, 0), (0.65, 0.35, 0)], [0.07, 0.05, 0.03], [0.07, 0.05, 0.03], [0.07, 0.048, 0.028])
    b.blob((0.665, 0.348, 0), (0.022, 0.02, 0.024))
    b.blob((-0.2, 0.2, 0.15), (0.13, 0.12, 0.07), mirror=True)
    legs(b, fore=[(0.2, 0.18), (0.24, 0.1), (0.27, 0.03)], hind=[(-0.16, 0.12), (-0.14, 0.06), (-0.1, 0.03)],
         z=0.1, rf=[0.04, 0.028, 0.022], rh=[0.05, 0.035, 0.024], paw=(0.05, 0.018, 0.03))
    b.tail_line = [(-0.38, 0.2, 0), (-0.5, 0.11, 0.02), (-0.6, 0.05, 0.06), (-0.66, 0.025, 0.14), (-0.62, 0.02, 0.24)]
    b.ears = ear((0.36, 0.5, 0.1), 0.2, 0.1, 0.02, tilt=-0.1, out=0.55, turn=0.15, cup=0.55, round_=True)
    b.head_at = (0.32, 0.36, 0)
    b.eyes = [((0.52, 0.44, 0.07), 0.03, hexc("#1a1414"), "round")]
    b.nose = (0.67, 0.348, 0)
    b.nose_r = 0.025
    b.whiskers = [((0.64, 0.35, s * 0.025), np.array([0.3, 0.06 - 0.07 * k, s * 1.0]) / np.linalg.norm([0.3, 0.06 - 0.07 * k, 1.0]), 0.15) for s in (-1, 1) for k in range(3)]
    b.whisker_colour = (0.12, 0.1, 0.09)
    b.view = dict(eye=(1.15, 0.65, 1.35), look=(0.05, 0.3, 0.0))
    b.side_view = dict(eye=(0.0, 0.35, 2.2), look=(0.0, 0.3, 0))
    b.head_view = dict(eye=(1.0, 0.6, 0.45), look=(0.45, 0.4, 0.0))

    def bare_parts():
        line = M.catmull(b.tail_line, 10)
        r = np.linspace(0.03, 0.008, len(line))
        t = tube("tail", line, r, sides=10, cap=True)
        return [(t, lambda P, N: hexc("#e2a6a0") * (0.92 + 0.08 * np.sin(np.linspace(0, 1, len(P)) * 400))[:, None], "tail")]

    b.bare_parts = bare_parts

    def length(P, N):
        x, y = P[:, 0], P[:, 1]
        L = np.full(len(P), 0.022)
        L = np.where(x > 0.56, 0.006, L)
        L = np.where(y < 0.08, 0.004, L)
        L = np.where(ear_mask(P, b), np.where(N[:, 0] > 0.2, 0.0, 0.005), L)
        return L

    def colour(P, N):
        x, y = P[:, 0], P[:, 1]
        c = hexc("#8d7b69") * (1 + 0.1 * fbm(P * 10, 3, 6))[:, None]
        c = mix(c, hexc("#6b5a4a"), smoothstep(0.35, 0.5, y) * smoothstep(0.4, 0.0, x) * 0.6)
        c = mix(c, hexc("#ece4d8"), np.clip(smoothstep(-0.1, -0.6, N[:, 1]) + smoothstep(0.42, 0.5, x) * smoothstep(0.36, 0.3, y), 0, 1))
        c = mix(c, hexc("#e8a7a6"), smoothstep(0.08, 0.03, y))
        c = mix(c, hexc("#e09a9c"), near(P, (0.67, 0.348, 0), (0.02, 0.02, 0.025)))
        c = mix(c, hexc("#e3a3a1"), ear_mask(P, b) * np.where(N[:, 0] > 0.2, 1.0, 0.7))
        return np.clip(c, 0, 1)

    b.coat = Coat(length, colour, flow=flow_for(b), locks=12000, long=0.08, lift=0.25)
    b.reach = 0.04
    return b


def hooves(b, r=0.04, colour="#3a312b", height=0.07):
    out = []
    for line in (b.fore, b.hind):
        x = line[-1][0]
        for s in (-1, 1):
            path = np.array([(x + 0.012, 0.0, s * b.leg_z), (x + 0.006, height * 0.5, s * b.leg_z), (x, height, s * b.leg_z)])
            out.append((tube("hoof", path, np.array([r * 1.05, r, r * 0.85]), sides=14), hexc(colour), "hoof"))
    return out


def goat():
    b = Body()
    b.voxel = 0.011
    # A deep barrel on long legs with knobbly knees, a straight back, a short tail held up; a long face with a beard,
    # ears held out sideways, horns sweeping back.
    b.blob((0.32, 0.86, 0), (0.27, 0.27, 0.2))
    b.blob((0.0, 0.86, 0), (0.36, 0.28, 0.24))
    b.blob((-0.36, 0.9, 0), (0.24, 0.24, 0.2))
    b.blob((0.32, 1.06, 0), (0.22, 0.1, 0.12))
    b.blob((0.33, 0.86, 0.11), (0.13, 0.22, 0.08), pitch=-0.3, mirror=True)
    b.blob((-0.37, 0.8, 0.11), (0.17, 0.22, 0.08), mirror=True)
    b.chain([(0.42, 1.0, 0), (0.6, 1.18, 0), (0.74, 1.3, 0)], [0.17, 0.13, 0.11], [0.19, 0.14, 0.11], [0.13, 0.1, 0.09])
    b.blob((0.8, 1.36, 0), (0.11, 0.1, 0.095))
    b.chain([(0.86, 1.32, 0), (0.98, 1.21, 0), (1.07, 1.13, 0)], [0.08, 0.07, 0.05], [0.085, 0.07, 0.055], [0.075, 0.062, 0.05])
    b.blob((1.1, 1.12, 0), (0.035, 0.035, 0.042))
    b.blob((0.96, 1.12, 0), (0.07, 0.04, 0.045))
    legs(b, fore=[(0.36, 0.7), (0.37, 0.46), (0.38, 0.3), (0.38, 0.14), (0.39, 0.06)], hind=[(-0.38, 0.72), (-0.33, 0.5), (-0.46, 0.32), (-0.45, 0.14), (-0.44, 0.06)],
         z=0.1, rf=[0.075, 0.05, 0.04, 0.032, 0.035], rh=[0.1, 0.06, 0.04, 0.032, 0.035], paw=(0.035, 0.03, 0.03), n=4)
    b.tail_line = [(-0.58, 1.0, 0), (-0.65, 1.07, 0), (-0.68, 1.13, 0)]
    b.chain(b.tail_line, [0.045, 0.04, 0.03], [0.045, 0.04, 0.03], [0.04, 0.035, 0.028])
    b.ears = ear((0.76, 1.38, 0.08), 0.15, 0.05, 0.022, tilt=0.4, out=1.25, turn=0.6, cup=0.5)
    b.head_at = (0.6, 1.16, 0)
    b.eyes = [((0.87, 1.4, 0.075), 0.022, hexc("#c99a2e"), "bar")]
    b.nose = (1.12, 1.12, 0)
    b.nose_r = 0.035
    b.view = dict(eye=(2.2, 1.6, 2.6), look=(0.1, 0.85, 0.0))
    b.side_view = dict(eye=(0.15, 1.0, 3.8), look=(0.15, 0.85, 0))
    b.head_view = dict(eye=(1.7, 1.5, 0.6), look=(0.85, 1.25, 0.0))

    def bare_parts():
        out = hooves(b, 0.04)
        for s in (-1, 1):
            ctrl = np.array([(0.8, 1.42, 0.045), (0.8, 1.52, 0.06), (0.74, 1.62, 0.085), (0.63, 1.66, 0.11), (0.53, 1.62, 0.13)])
            ctrl[:, 2] *= s
            path = M.catmull(ctrl, 8)
            t = np.linspace(0, 1, len(path))
            r = 0.034 * (1 - t) ** 0.8 + 0.005
            r = r * (1 + 0.06 * np.sin(t * 60))
            horn = tube("horn", path, r, sides=12, cap=True)
            out.append((horn, lambda P, N: mix(hexc("#5e5246"), hexc("#b9ad98"), smoothstep(1.45, 1.6, P[:, 1])), "horn"))
        return out

    b.bare_parts = bare_parts

    def length(P, N):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        L = np.full(len(P), 0.03)
        # A shaggy skirt down the flanks and over the thighs, a ridge along the back.
        L = np.maximum(L, 0.08 * smoothstep(0.3, -0.5, N[:, 1]) * smoothstep(0.55, 0.75, y) * (x < 0.5) * (x > -0.6))
        L = np.maximum(L, 0.05 * smoothstep(1.02, 1.12, y) * (x < 0.4))
        L = np.where(x > 0.78, 0.012, L)
        L = np.where(y < 0.55, 0.008, L)
        beard = near(P, (0.96, 1.1, 0), (0.07, 0.05, 0.05)) * smoothstep(0.2, -0.5, N[:, 1])
        L = np.maximum(L, 0.16 * smoothstep(0.3, 0.6, beard))
        L = np.where(tail_mask(P, b, 0.08), 0.06, L)
        L = np.where(ear_mask(P, b), 0.008, L)
        return L

    def colour(P, N):
        x, y = P[:, 0], P[:, 1]
        c = hexc("#efe9dc") * (1 + 0.05 * fbm(P * 7, 3, 2))[:, None]
        c = mix(c, hexc("#d9cdb5"), smoothstep(0.6, 0.3, y) * 0.5)
        c = mix(c, hexc("#c9b9a0"), smoothstep(0.2, 0.06, y))
        c = mix(c, hexc("#c4a7a0"), near(P, (1.1, 1.12, 0), (0.035, 0.035, 0.05)))
        c = mix(c, hexc("#e9d9cc"), ear_mask(P, b) * (N[:, 0] > 0.2))
        return np.clip(c, 0, 1)

    b.coat = Coat(length, colour, flow=flow_for(b), locks=17000, per=(12, 24), clump=0.45, root_dark=0.86, long=0.07, heavy=0.4)
    return b


def sheep():
    b = Body()
    b.voxel = 0.011
    # Under the fleece a barrel on thin dark legs; a dark face, drooping ears, a woolly cap.
    b.blob((0.3, 0.78, 0), (0.27, 0.27, 0.23))
    b.blob((0.0, 0.79, 0), (0.34, 0.27, 0.26))
    b.blob((-0.34, 0.8, 0), (0.25, 0.25, 0.24))
    b.chain([(0.42, 0.9, 0), (0.6, 1.05, 0), (0.7, 1.12, 0)], [0.15, 0.12, 0.1], [0.17, 0.13, 0.1], [0.13, 0.1, 0.09])
    b.blob((0.76, 1.15, 0), (0.11, 0.1, 0.095))
    b.chain([(0.82, 1.1, 0), (0.92, 1.03, 0), (0.99, 0.99, 0)], [0.085, 0.07, 0.055], [0.085, 0.07, 0.055], [0.08, 0.065, 0.052])
    b.blob((1.01, 0.985, 0), (0.035, 0.035, 0.042))
    legs(b, fore=[(0.32, 0.56), (0.33, 0.36), (0.34, 0.2), (0.34, 0.06)], hind=[(-0.36, 0.58), (-0.34, 0.4), (-0.42, 0.24), (-0.41, 0.06)],
         z=0.12, rf=[0.06, 0.04, 0.033, 0.035], rh=[0.08, 0.045, 0.034, 0.035], paw=(0.035, 0.03, 0.03), n=4)
    b.tail_line = [(-0.58, 0.85, 0), (-0.64, 0.78, 0), (-0.66, 0.7, 0)]
    b.chain(b.tail_line, [0.05, 0.045, 0.035], [0.05, 0.045, 0.035], [0.045, 0.04, 0.032])
    b.ears = ear((0.74, 1.15, 0.08), 0.14, 0.05, 0.022, tilt=0.6, out=1.45, turn=0.5, cup=0.4)
    b.head_at = (0.58, 1.02, 0)
    b.eyes = [((0.84, 1.17, 0.065), 0.02, hexc("#a88232"), "bar")]
    b.nose = (1.02, 0.985, 0)
    b.nose_r = 0.035
    b.view = dict(eye=(2.1, 1.4, 2.5), look=(0.1, 0.75, 0.0))
    b.side_view = dict(eye=(0.15, 0.9, 3.6), look=(0.15, 0.75, 0))
    b.head_view = dict(eye=(1.7, 1.3, 0.6), look=(0.85, 1.05, 0.0))
    b.reach = 0.1

    def bare_parts():
        return hooves(b, 0.038, "#2a2420", 0.06)

    b.bare_parts = bare_parts

    def fleece(P, N, grown=0.0):
        """Where the fleece is (before it is grown; `grown` widens it to where the grown fleece reaches)."""
        x, y = P[:, 0], P[:, 1]
        neck = smoothstep(0.72 + grown * 0.8, 0.62 + grown * 0.8, x - 0.5 * np.maximum(y - 1.05, 0))
        body = neck * smoothstep(0.48 - grown, 0.58 - grown, y) * (x > -0.66 - grown)
        cap = near(P, (0.74, 1.24 + grown * 0.5, 0), (0.08 + grown, 0.06 + grown, 0.1 + grown))
        return np.clip(body + smoothstep(0.2, 0.5, cap), 0, 1)

    # The fleece's bulk: the skin swollen into lumpy staples, then a short, crimped coat over it.
    b.sculpt = lambda P, N: fleece(P, N) * (0.1 + 0.035 * fbm(P * 11, 3, 12))

    def length(P, N):
        w = fleece(P, N, 0.1)
        return np.where(w > 0.5, 0.06 * w, 0.01) + np.where(tail_mask(P, b, 0.12), 0.05, 0.0)

    def colour(P, N):
        w = fleece(P, N, 0.1) + tail_mask(P, b, 0.12)
        c = mix(hexc("#2f2823"), hexc("#efe7d4") * (1 + 0.07 * fbm(P * 9, 3, 8))[:, None], np.clip(w, 0, 1))
        c = mix(c, hexc("#1c1816"), near(P, (1.02, 0.985, 0), (0.03, 0.03, 0.05)))
        return np.clip(c, 0, 1)

    def tip(P, N):
        t = fleece(P, N, 0.1) * 0.35
        return np.concatenate([np.tile(hexc("#cbbd9f"), (len(P), 1)), t[:, None]], 1)

    b.coat = Coat(length, colour, flow=lambda P, N: N * 0.7 + default_flow(P, N) * 0.3, locks=18000, per=(14, 26), width=0.003, lift=0.9,
                  heavy=0.02, curl=1.0, clump=0.9, tip=tip, long=0.06, swell=0.7, root_dark=0.8)
    return b


def hen():
    b = Body()
    b.voxel = 0.008
    # A round breast and body tipped up behind into the tail, a slim neck, a small head; a red comb and wattles, a
    # yellow beak, scaly yellow legs and toes.
    b.blob((0.0, 0.55, 0), (0.32, 0.25, 0.22), pitch=0.25)
    b.blob((0.16, 0.55, 0), (0.2, 0.23, 0.19))
    b.blob((-0.24, 0.66, 0), (0.18, 0.2, 0.13), pitch=0.6)
    b.blob((0.02, 0.6, 0.12), (0.22, 0.13, 0.06), pitch=0.2, mirror=True)
    b.chain([(0.2, 0.7, 0), (0.27, 0.86, 0), (0.31, 0.98, 0)], [0.1, 0.08, 0.07], [0.12, 0.09, 0.075], [0.1, 0.075, 0.065])
    b.blob((0.34, 1.05, 0), (0.085, 0.075, 0.07))
    b.blob((0.04, 0.38, 0.08), (0.07, 0.07, 0.06), mirror=True)
    b.head_at = (0.24, 0.84, 0)
    b.eyes = [((0.38, 1.08, 0.05), 0.016, hexc("#d98a1a"), "round")]
    b.nose = (0.42, 1.04, 0)
    b.nose_r = 0.03
    b.view = dict(eye=(1.3, 0.95, 1.5), look=(0.0, 0.6, 0.0))
    b.side_view = dict(eye=(0.0, 0.7, 2.6), look=(0.0, 0.62, 0))
    b.head_view = dict(eye=(1.0, 1.05, 0.5), look=(0.35, 1.0, 0.0))
    b.reach = 0.12

    def bare_parts():
        yellow = hexc("#e7a92a")
        out = []
        beak = tube("beak", np.array([(0.39, 1.045, 0), (0.45, 1.035, 0), (0.5, 1.015, 0)]), np.array([0.03, 0.017, 0.003]), sides=12)
        out.append((beak, yellow, "beak"))
        red = hexc("#cf2f26")
        for k, (x, h) in enumerate([(0.27, 0.05), (0.31, 0.065), (0.35, 0.065), (0.39, 0.05)]):
            out.append((ball("comb", (x, 1.11 + h * 0.45, 0), (0.026, h * 0.7, 0.012)), red, "comb"))
        for s in (-1, 1):
            out.append((ball("wattle", (0.41, 0.97, s * 0.018), (0.022, 0.04, 0.012)), red, "wattle"))
            leg = tube("leg", np.array([(0.04, 0.36, s * 0.08), (0.05, 0.2, s * 0.085), (0.05, 0.04, s * 0.09)]), np.array([0.025, 0.02, 0.018]), sides=10)
            out.append((leg, lambda P, N: yellow * (0.9 + 0.1 * np.sin(P[:, 1] * 300))[:, None], "leg"))
            for a in (-0.5, 0.0, 0.5, math.pi):
                d = np.array([math.cos(a), 0, math.sin(a) * s])
                ln = 0.06 if a == math.pi else 0.11
                toe = tube("toe", np.array([(0.05, 0.03, s * 0.09), (0.05, 0.015, s * 0.09) + d * ln * 0.5, (0.05, 0.012, s * 0.09) + d * ln]), np.array([0.016, 0.012, 0.006]), sides=8)
                out.append((toe, yellow, "toe"))
        return out

    b.bare_parts = bare_parts

    def length(P, N):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        L = np.full(len(P), 0.06)
        wing = near2(P, (0.0, 0.6, 0.15), (0.24, 0.12, 0.08))
        L = np.maximum(L, 0.12 * smoothstep(0.3, 0.7, wing))
        tail = smoothstep(-0.2, -0.34, x) * smoothstep(0.55, 0.7, y)
        L = np.maximum(L, 0.24 * tail)
        L = np.where(y > 0.95, 0.02, L)
        L = np.where(y < 0.36, 0.0, L)
        return L

    def flow(P, N):
        x, y = P[:, 0], P[:, 1]
        f = np.tile(np.array([-1.0, -0.2, 0.0]), (len(P), 1))
        neck = smoothstep(0.75, 0.9, y)[:, None]
        f = f * (1 - neck) + np.array([-0.3, -1.0, 0]) * neck
        tail = (smoothstep(-0.2, -0.34, x) * smoothstep(0.55, 0.7, y))[:, None]
        f = f * (1 - tail) + np.array([-0.6, 1.0, 0]) * tail
        return f

    def colour(P, N):
        c = hexc("#f6f1e6") * (1 + 0.04 * fbm(P * 9, 3, 5))[:, None]
        c = mix(c, hexc("#e6dcc8"), smoothstep(-0.2, -0.7, N[:, 1]) * 0.6)
        c = mix(c, hexc("#efe3c8"), smoothstep(0.8, 0.95, P[:, 1]) * 0.6)
        return np.clip(c, 0, 1)

    b.coat = Coat(length, colour, flow=flow, locks=9000, per=(2, 3), width=0.011, lift=0.12, heavy=0.05, clump=0.3, root_dark=0.8, long=0.1, swell=0.8, flat=True)
    return b


SPECIES = {"wolf": wolf, "fox": fox, "cat": cat, "goat": goat, "sheep": sheep, "mouse": mouse, "hen": hen}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for name in ARGS or list(SPECIES):
        make(name)
