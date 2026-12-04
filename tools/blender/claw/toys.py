"""
The soft toys of 인형뽑기 (toy0.glb … toy4.glb), sewn in Blender: a bear, a bunny, a chick, a whale and a frog of this
game's own (see README.md here), made the way 시대 전쟁's mammoth was (tools/blender/erawar/units/mammoth.py, whose
helpers this imports) and baked to pictures the game lays on light shells.

Each toy is pieces of plush: its body (one round piece with its ears, cheeks, muzzle, beak, crest, spout or eye bumps
sewn on, the seams between its panels pressed in as grooves) and its limbs, each a piece of its own hanging from its
joint as the game's physics swings it (sim.ts `LIMBS`, copied below: where each is sewn on, which way it lies, how long
and thick it is). On the fabric grows a dense short pile (minky plush: ~240,000 strands standing up a little and lying
down one way, parted where the seams run); the faces and details are felt (patches with blanket stitches round them,
cut out and sewn on), satin-stitched embroidery (noses, eyes) and back-stitched lines (mouths, toes), with sewn-on
buttons for eyes. The game draws a shell of each piece (the fabric swollen by its pile) wearing what Cycles bakes of
all that: the colour, the relief (a tangent normal map) and the shade the pile and the seams throw. The buttons stay
real (their own glossy part). Each limb is written in its own frame (its joint at the origin, hanging along -y, turned
as three's `setFromUnitVectors((0,-1,0), rest)` turns it), so the game hangs it on the pivot its physics moves.

    blender -b -t 2 --python-exit-code 1 -P toys.py -- <out dir> <work dir>

TOY=0..4 the kind, STAGE=skin|fur|all (previews of the sewn shapes, of the pile, or everything), TOY_TEX (1024) the
pictures' size (baked at twice that and halved), TOY_STRANDS (240000), BAKE_SAMPLES (16) the shade's samples.
"""
import math, os, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "erawar", "units"))
import numpy as np
import bpy
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from lib import g2b, b2g, smoothstep, norm, fbm, reset  # noqa: E402
import mammoth as M  # noqa: E402

ARGV = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
OUT = ARGV[0] if ARGV else "/tmp/toys-out"
WORK = ARGV[1] if len(ARGV) > 1 else "/tmp/toys-work"
STAGE = os.environ.get("STAGE", "all")
KIND = int(os.environ.get("TOY", "0"))
TEX = int(os.environ.get("TOY_TEX", "1024"))
OVER = int(os.environ.get("TOY_OVER", "2"))
STRANDS = int(os.environ.get("TOY_STRANDS", "240000"))
SAMPLES = int(os.environ.get("BAKE_SAMPLES", "16"))
os.makedirs(OUT, exist_ok=True)
os.makedirs(WORK, exist_ok=True)
RNG = np.random.default_rng(31 + KIND)
M.RNG = RNG

# ─────────────── the game's limbs (src/games/claw/sim.ts LIMBS, in units of the toy's radius) ───────────────


def unit(v):
    v = np.asarray(v, dtype=np.float64)
    return v / np.linalg.norm(v)


def pair(joint, rest, long, thick, flat=False):
    return [dict(joint=np.array([s * joint[0], joint[1], joint[2]], dtype=np.float64), rest=unit([s * rest[0], rest[1], rest[2]]), long=long, thick=thick, flat=flat) for s in (-1, 1)]


LIMBS = [
    [*pair([0.78, -0.05, 0.3], [0.85, -0.4, 0.35], 0.72, 0.26), *pair([0.42, -0.7, 0.4], [0.22, -0.3, 0.92], 0.66, 0.3)],
    [*pair([0.75, -0.1, 0.3], [0.85, -0.45, 0.3], 0.7, 0.2), *pair([0.38, -0.72, 0.45], [0.2, -0.25, 0.95], 0.8, 0.24)],
    [*pair([0.88, -0.05, 0], [0.9, -0.3, -0.2], 0.55, 0.18, True), *pair([0.3, -0.85, 0.25], [0.15, -0.5, 0.85], 0.5, 0.1)],
    [*pair([0.85, -0.3, 0.35], [0.9, -0.35, 0.3], 0.62, 0.18, True), dict(joint=np.array([0, 0.05, -0.95]), rest=unit([0, 0.3, -1]), long=0.7, thick=0.2, flat=True)],
    [*pair([0.72, -0.25, 0.4], [0.8, -0.5, 0.35], 0.6, 0.16), *pair([0.5, -0.65, 0.2], [0.55, -0.35, 0.75], 0.95, 0.22)],
]
DOWN = np.array([0.0, -1.0, 0.0])


def from_units(a, b):
    """three's Quaternion.setFromUnitVectors(a, b) as a rotation matrix."""
    r = float(np.dot(a, b)) + 1
    if r < 1e-12:
        q = np.array([-a[1], a[0], 0, 0]) if abs(a[0]) > abs(a[2]) else np.array([0, -a[2], a[1], 0])
    else:
        c = np.cross(a, b)
        q = np.array([c[0], c[1], c[2], r])
    x, y, z, w = q / np.linalg.norm(q)
    return np.array(
        [
            [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
            [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
            [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
        ]
    )


def Rx(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def Ry(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def Rz(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


G2B = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], dtype=np.float64)


def frame_matrix(R, t):
    """A Blender object matrix for a game-frame rotation and place."""
    m = np.eye(4)
    m[:3, :3] = G2B @ R @ G2B.T
    m[:3, 3] = G2B @ np.asarray(t, dtype=np.float64)
    return Matrix(m.tolist())


# ─────────────── shapes ───────────────


def link(o):
    if o.name not in bpy.context.scene.collection.objects:
        bpy.context.scene.collection.objects.link(o)
    return o


def ellipsoid(c, r, X=None, seg=48, rings=26):
    """An ellipsoid mesh (game frame): centre, half-axes, and the turn (columns: its axes)."""
    th = np.linspace(0, math.pi, rings + 1)[1:-1]
    ph = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    s = np.stack([np.outer(np.sin(th), np.cos(ph)), np.outer(np.cos(th), np.ones_like(ph)), np.outer(np.sin(th), np.sin(ph))], -1).reshape(-1, 3)
    s = np.vstack([[0, 1, 0], s, [0, -1, 0]])
    X = np.eye(3) if X is None else np.asarray(X)
    V = (X @ (s * np.asarray(r)).T).T + np.asarray(c)
    F = []
    for j in range(seg):
        F.append((0, 1 + (j + 1) % seg, 1 + j, 1 + j))
    for i in range(rings - 2):
        for j in range(seg):
            a, b = 1 + i * seg + j, 1 + i * seg + (j + 1) % seg
            F.append((a, b, b + seg, a + seg))
    last = len(V) - 1
    base = 1 + (rings - 2) * seg
    for j in range(seg):
        F.append((base + j, base + (j + 1) % seg, last, last))
    return link(M.mesh_from("ell", V, np.array(F)))


def capsule(long, r0, r1, wide=None, thin=None, sw=1.0, st=1.0, seg=40):
    """A limb's plush tube in its own frame: from its joint (y=0) down to y=-long, rounded at both ends, r0 at the top
    and r1 at the bottom, flattened (`st`) across `thin` and spread (`sw`) along `wide`."""
    wide = np.array([1.0, 0, 0]) if wide is None else wide
    thin = np.array([0, 0, 1.0]) if thin is None else thin
    rows = []
    for k in range(1, 10):  # the top cap
        a = k / 10 * math.pi / 2
        rows.append((-r0 + r0 * math.cos(a), r0 * math.sin(a)))
    n = 14
    for k in range(n + 1):
        t = k / n
        rows.append((-r0 - t * (long - r0 - r1), r0 + (r1 - r0) * t))
    for k in range(1, 10):
        a = k / 10 * math.pi / 2
        rows.append((-(long - r1) - r1 * math.sin(a), r1 * math.cos(a)))
    ph = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    V = [np.array([0, 0.0, 0])]
    for y, r in rows:
        for p in ph:
            V.append(np.array([0, y, 0]) + r * (math.cos(p) * sw * wide + math.sin(p) * st * thin))
    V.append(np.array([0, -long, 0.0]))
    V = np.array(V)
    F = []
    for j in range(seg):
        F.append((0, 1 + (j + 1) % seg, 1 + j, 1 + j))
    for i in range(len(rows) - 1):
        for j in range(seg):
            a, b = 1 + i * seg + j, 1 + i * seg + (j + 1) % seg
            F.append((a, b, b + seg, a + seg))
    last = len(V) - 1
    base = 1 + (len(rows) - 1) * seg
    for j in range(seg):
        F.append((base + j, base + (j + 1) % seg, last, last))
    return link(M.mesh_from("cap", V, np.array(F)))


def axes(a, b):
    """A turn (columns) whose y is `a` and whose z lies toward `b`."""
    y = unit(a)
    z = unit(np.asarray(b) - y * np.dot(b, y))
    return np.stack([np.cross(y, z), y, z], 1)


def sew(objs, voxel):
    """The pieces of one piece of plush joined and remeshed into one skin (crisp where they were sewn together)."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    M.apply(o, ("REMESH", {"mode": "VOXEL", "voxel_size": voxel}), ("SMOOTH", {"factor": 0.5, "iterations": 3}))
    return o


# ─────────────── 2D shapes for felt and embroidery ───────────────


def ellipse(cx, cy, rx, ry, rot=0.0, n=72):
    t = np.linspace(0, 2 * math.pi, n, endpoint=False)
    x, y = rx * np.cos(t), ry * np.sin(t)
    c, s = math.cos(rot), math.sin(rot)
    return np.stack([cx + x * c - y * s, cy + x * s + y * c], 1)


def chaikin(P, k=3, closed=True):
    P = np.asarray(P, dtype=np.float64)
    for _ in range(k):
        Q = np.roll(P, -1, 0) if closed else P[1:]
        A = P if closed else P[:-1]
        new = np.empty((len(A) * 2, 2))
        new[0::2] = 0.75 * A + 0.25 * Q
        new[1::2] = 0.25 * A + 0.75 * Q
        P = new if closed else np.vstack([P[:1], new, P[-1:]])
    return P


def curve(pts, n=40):
    return M.catmull(np.asarray(pts, dtype=np.float64), n)


def poly_sdf(Q, poly):
    a = poly
    b = np.roll(poly, -1, 0)
    e = b - a
    w = Q[:, None, :] - a[None]
    t = np.clip((w * e[None]).sum(-1) / np.maximum((e * e).sum(-1), 1e-12)[None], 0, 1)
    d = np.linalg.norm(w - e[None] * t[..., None], axis=-1).min(1)
    ya, yb = a[None, :, 1], b[None, :, 1]
    qx, qy = Q[:, None, 0], Q[:, None, 1]
    cross = ((ya > qy) != (yb > qy)) & (qx < (b[None, :, 0] - a[None, :, 0]) * (qy - ya) / np.where(yb - ya == 0, 1e-12, yb - ya) + a[None, :, 0])
    inside = cross.sum(1) % 2 == 1
    return np.where(inside, -d, d)


def line_dist(Q, line):
    """How far points are from an open line, and the length along it of the nearest point."""
    a, b = line[:-1], line[1:]
    e = b - a
    L = np.linalg.norm(e, axis=1)
    cum = np.concatenate([[0], np.cumsum(L)])
    w = Q[:, None, :] - a[None]
    t = np.clip((w * e[None]).sum(-1) / np.maximum(L * L, 1e-12)[None], 0, 1)
    d = np.linalg.norm(w - e[None] * t[..., None], axis=-1)
    k = d.argmin(1)
    i = np.arange(len(Q))
    return d[i, k], cum[k] + t[i, k] * L[k], cum[-1]


# Each layer of a patch gives, at points of the patch's plane, its height over the fabric and its colour there, and
# how far inside its shape a point is (for the pile, which is cut away under it).
class Felt:
    def __init__(self, poly, colour, t=0.007):
        self.poly, self.colour, self.t = poly, np.array(colour), t

    def at(self, Q):
        sd = poly_sdf(Q, self.poly)
        h = -0.005 + (self.t + 0.005) * smoothstep(0.0012, -0.0012, sd)
        grain = 0.94 + 0.12 * (fbm(np.c_[Q * 90, np.zeros(len(Q))], 3, seed=7) * 0.5 + 0.5)
        return h, self.colour[None] * grain[:, None], sd


class Satin:
    """Satin stitch: threads laid side by side across the shape (at `angle`), puffed up over its middle."""

    def __init__(self, poly, colour, angle=0.0, t=0.0045, base=0.0, spacing=0.0045):
        self.poly, self.colour, self.angle, self.t, self.base, self.sp = poly, np.array(colour), angle, t, base, spacing

    def at(self, Q):
        sd = poly_sdf(Q, self.poly)
        w = Q @ np.array([-math.sin(self.angle), math.cos(self.angle)])
        ridge = np.sqrt(np.abs(np.cos(math.pi * w / self.sp)))
        puff = np.sqrt(np.clip(-sd / 0.012, 0, 1))
        h = np.where(sd < 0, self.base + self.t * (0.35 + 0.65 * puff) * (0.75 + 0.25 * ridge), -1.0)
        return h, self.colour[None] * (0.78 + 0.22 * ridge)[:, None], sd


class Stitch:
    """Stitches along a line (back stitch: each `step` long, a dip where the needle went through; `gap` leaves a space
    between them as a running stitch does), the floss's twist showing on each."""

    def __init__(self, line, colour, r=0.003, step=0.026, gap=0.0, base=0.0):
        self.line, self.colour, self.r, self.step, self.gap, self.base = np.asarray(line), np.array(colour), r, step, gap, base

    def at(self, Q):
        d, s, total = line_dist(Q, self.line)
        n = max(1, round(total / self.step))
        f = (s / (total / n)) % 1.0
        on = f < 1 - self.gap
        e = np.abs(f / max(1e-6, 1 - self.gap) - 0.5) * 2
        prof = np.sqrt(np.clip(1 - (d / self.r) ** 2, 0, 1))
        h = np.where((d < self.r) & on, self.base + self.r * 1.1 * prof * (1 - 0.7 * smoothstep(0.7, 1.0, e)), -1.0)
        twist = 0.82 + 0.18 * np.cos((s + d * 0.8) * 2 * math.pi / 0.006)
        return h, self.colour[None] * twist[:, None], d - self.r


def blanket(poly, colour, base, inset=0.016, spacing=0.02, r=0.0022):
    """Blanket stitch round a felt patch: a thread along its edge and legs every `spacing` into it."""
    c = poly.mean(0)
    seg = np.linalg.norm(np.roll(poly, -1, 0) - poly, axis=1)
    cum = np.concatenate([[0], np.cumsum(seg)])
    edge = poly + norm(c - poly) * 0.003
    out = [Stitch(np.vstack([edge, edge[:1]]), colour, r=r, step=spacing, base=base)]
    for s in np.arange(spacing / 2, cum[-1], spacing):
        k = np.searchsorted(cum, s) - 1
        p = poly[k] + (poly[(k + 1) % len(poly)] - poly[k]) * (s - cum[k]) / max(seg[k], 1e-9)
        q = p + norm(c - p) * inset
        out.append(Stitch(np.array([p + norm(c - p) * 0.002, q]), colour, r=r, step=inset, base=base))
    return out


def toward(p, look):
    """Where to look from at a point of the fabric along `look` (from outside it)."""
    return np.asarray(p, dtype=np.float64) - unit(look) * 0.9


class Patch:
    """Felt and embroidery on the fabric: a patch of the surface (seen from `origin` along `look`, `up` its up) whose
    layers stand up from it; the pile is cut away under them."""

    def __init__(self, origin, look, up, half, layers, step=0.002):
        self.origin, self.look, self.up = np.asarray(origin, dtype=np.float64), unit(look), np.asarray(up, dtype=np.float64)
        self.half, self.layers, self.step = half, layers, step

    def place(self, bvh):
        loc, nrm, _, _ = bvh.ray_cast(Vector(g2b(self.origin).tolist()), Vector(g2b(self.look).tolist()))
        if loc is None:
            raise RuntimeError(f"patch misses: {self.origin}")
        self.S0 = b2g(np.array(loc))
        n0 = -self.look
        self.n0 = n0
        self.U = unit(np.cross(self.up, n0))
        self.V = np.cross(n0, self.U)

    def coords(self, P):
        rel = P - self.S0
        return np.stack([rel @ self.U, rel @ self.V], 1), rel @ self.n0

    def cover(self, P):
        """How far inside the patch's shapes points of the fabric are (large where they are not under it)."""
        Q, depth = self.coords(P)
        out = np.full(len(P), 9.0)
        near = (np.abs(Q[:, 0]) < self.half[0]) & (np.abs(Q[:, 1]) < self.half[1]) & (np.abs(depth) < 0.15)
        if near.any():
            sd = np.min([layer.at(Q[near])[2] for layer in self.layers], axis=0)
            out[near] = sd
        return out

    def mesh(self, bvh):
        a, b = self.half
        nu, nv = int(2 * a / self.step) + 1, int(2 * b / self.step) + 1
        u, v = np.meshgrid(np.linspace(-a, a, nu), np.linspace(-b, b, nv))
        Q = np.stack([u.ravel(), v.ravel()], 1)
        H = np.full(len(Q), -0.005)
        C = np.zeros((len(Q), 3))
        for layer in self.layers:
            h, c, _ = layer.at(Q)
            top = h > H
            H = np.where(top, h, H)
            C[top] = c[top]
        P = np.zeros((len(Q), 3))
        Nn = np.zeros((len(Q), 3))
        for i, (x, y) in enumerate(Q):
            o = self.S0 + self.U * x + self.V * y + self.n0 * 0.25
            loc, nrm, _, _ = bvh.ray_cast(Vector(g2b(o).tolist()), Vector(g2b(-self.n0).tolist()), 0.6)
            if loc is None:
                loc, nrm, _, _ = bvh.find_nearest(Vector(g2b(o - self.n0 * 0.25).tolist()))
            P[i] = b2g(np.array(loc))
            Nn[i] = b2g(np.array(nrm))
        # (The fabric's normals smoothed a little: the skin's facets would show as steps in the felt.)
        Nn = Nn.reshape(nv, nu, 3)
        for _ in range(2):
            Nn[1:-1, 1:-1] = (Nn[1:-1, 1:-1] * 2 + Nn[:-2, 1:-1] + Nn[2:, 1:-1] + Nn[1:-1, :-2] + Nn[1:-1, 2:]) / 6
        Nn = norm(Nn.reshape(-1, 3))
        V = P + Nn * H[:, None]
        i = np.arange(nv - 1)[:, None] * nu + np.arange(nu - 1)[None]
        F = np.stack([i, i + 1, i + 1 + nu, i + nu], -1).reshape(-1, 4)
        # Only the cells that stand above the fabric matter.
        keep = (H[F] > -0.004).any(1)
        o = link(M.mesh_from("patch", V, F[keep]))
        M.paint_vertices(o, M.srgb_lin(np.clip(C, 0, 1)))
        return o


class Button:
    """A sewn-on button: a dished disc with a raised rim, four holes, and a cross of thread through them."""

    def __init__(self, origin, look, up, R, colour, thread, sink=0.007, lift=0.0):
        self.origin, self.look, self.up, self.R = np.asarray(origin, dtype=np.float64), unit(look), np.asarray(up, dtype=np.float64), R
        self.colour, self.thread, self.sink, self.lift = np.array(colour), np.array(thread), sink, lift
        self.at = None

    def build(self, piece, light=False):
        loc, nrm, _, _ = piece.bvh.ray_cast(Vector(g2b(self.origin).tolist()), Vector(g2b(self.look).tolist()))
        S0 = b2g(np.array(loc))
        # (Facing out of the fabric where it is sewn on.)
        n0 = unit(b2g(np.array(nrm)) * 0.75 - self.look * 0.25)
        U = unit(np.cross(self.up, n0))
        V = np.cross(n0, U)
        R = self.R
        prof = [(0.0, 0.28), (0.05, 0.28), (0.1, 0.281), (0.15, 0.282), (0.2, 0.284), (0.25, 0.286), (0.3, 0.289), (0.35, 0.292), (0.4, 0.296), (0.45, 0.3), (0.5, 0.306), (0.55, 0.314), (0.6, 0.325), (0.66, 0.345), (0.72, 0.375), (0.78, 0.405), (0.84, 0.42), (0.9, 0.41), (0.95, 0.38), (0.985, 0.33), (1.0, 0.25), (0.99, 0.12), (0.95, 0.03), (0.88, 0.0), (0.0, 0.0)]
        if light:
            prof = prof[::2] + [prof[-1]]
        seg = 28 if light else 64
        ph = np.linspace(0, 2 * math.pi, seg, endpoint=False)
        V2 = []
        for rr, hh in prof:
            for p in ph:
                V2.append((rr * math.cos(p), rr * math.sin(p), hh))
        V2 = np.array(V2) * R
        F = []
        for i in range(len(prof) - 1):
            for j in range(seg):
                a, b = i * seg + j, i * seg + (j + 1) % seg
                F.append((a, b, b + seg, a + seg))
        T = []
        for a, b, c, d in F:
            if np.linalg.norm(V2[a] - V2[b]) < 1e-9:
                T.append((a, c, d))
            else:
                T += [(a, b, c), (a, c, d)]
        T = np.array(T)
        holes = np.array([[0.22, 0.22], [-0.22, 0.22], [-0.22, -0.22], [0.22, -0.22]]) * R
        dh = np.min(np.linalg.norm(V2[:, None, :2] - holes[None], axis=-1), 1)
        col = np.repeat(self.colour[None], len(V2), 0) * np.where(dh < 0.075 * R, 0.25, 1.0)[:, None]
        # The thread: two strands crossing between the holes.
        tubes = []
        for p, q in ((holes[0], holes[2]), (holes[1], holes[3])):
            k = 6 if light else 14
            ring = 5 if light else 8
            for i in range(k + 1):
                t = i / k
                c = p + (q - p) * t
                h = R * (0.29 + 0.07 * math.sin(math.pi * t))
                d = unit(np.r_[q - p, 0])
                side = np.cross(d, [0, 0, 1])
                for j in range(ring):
                    a = 2 * math.pi * j / ring
                    tubes.append((c[0] + side[0] * math.cos(a) * 0.055 * R, c[1] + side[1] * math.cos(a) * 0.055 * R, h + math.sin(a) * 0.055 * R))
        tubes = np.array(tubes)
        base = len(V2)
        TT = []
        per = (6 if light else 14) + 1
        ring = 5 if light else 8
        for s in range(2):
            o = base + s * per * ring
            for i in range(per - 1):
                for j in range(ring):
                    a, b = o + i * ring + j, o + i * ring + (j + 1) % ring
                    TT += [(a, b, b + ring), (a, b + ring, a + ring)]
        allV = np.vstack([V2, tubes])
        allT = np.vstack([T, np.array(TT)])
        allC = np.vstack([col, np.repeat(self.thread[None], len(tubes), 0)])
        # Into place: as high as the pile round it (the shell the game draws), its back pressed in; under it the pile lies
        # flat (`paint`), so the shell keeps clear of it.
        self.at = S0
        _, L, lift, _ = paint(piece, S0[None], n0[None], pressed=False)
        W = S0 + n0 * (swell(L, lift)[0] - self.sink + self.lift) + allV[:, :1] * U + allV[:, 1:2] * V + allV[:, 2:3] * n0
        return W, allT, allC


# ─────────────── pieces ───────────────


class Piece:
    """One piece of plush: its skin in its own frame (`R`, `J` put it on the toy), what grows on it and what is sewn on."""

    def __init__(self, name, parts, colour, R=None, J=None, voxel=0.0075, tris=2400):
        self.name, self.parts, self.colour = name, parts, np.array(colour, dtype=np.float64)
        self.R = np.eye(3) if R is None else R
        self.J = np.zeros(3) if J is None else J
        self.voxel, self.tris = voxel, tris
        self.zones, self.seams, self.patches, self.buttons = [], [], [], []
        self.L, self.lift = 0.022, 0.75
        self.flow = lambda P, N: np.tile(DOWN, (len(P), 1))

    def zone(self, mask, colour, L=None, lift=None, felt=False):
        self.zones.append((mask, np.array(colour), L, lift, felt))


def in_ell(c, r, X=None, soft=0.06):
    X = np.eye(3) if X is None else np.asarray(X)

    def f(P):
        q = ((P - np.asarray(c)) @ X) / np.asarray(r)
        return smoothstep(1 + soft, 1 - soft, np.linalg.norm(q, axis=1))

    return f


def plane_seam(n, d0=0.0, where=None):
    n = unit(n)

    def f(P):
        d = P @ n - d0
        return d if where is None else np.where(where(P), d, 9.0)

    return f


def paint(piece, P, N, pressed=True):
    """
    Colour, pile length, how far the pile stands up, whether it is felt (no pile), at points of the piece; `pressed`
    with the pile flattened under its buttons (where they are sewn on already).
    """
    n = len(P)
    col = np.tile(piece.colour, (n, 1))
    L = np.full(n, piece.L)
    lift = np.full(n, piece.lift)
    felt = np.zeros(n)
    for mask, c, zl, zlift, isfelt in piece.zones:
        m = mask(P)
        col = col * (1 - m[:, None]) + c[None] * m[:, None]
        if isfelt:
            felt = np.maximum(felt, m)
        if zl is not None:
            L = L * (1 - m) + zl * m
        if zlift is not None:
            lift = lift * (1 - m) + zlift * m
    L = L * (1 - smoothstep(0.3, 0.7, felt))
    # The pile parts along the seams; it is cut away under felt and embroidery.
    for seam in piece.seams:
        d = np.abs(seam(P))
        L = L * (0.55 + 0.45 * smoothstep(0.0, 0.02, d))
    for patch in piece.patches:
        sd = patch.cover(P)
        L = L * smoothstep(0.003, 0.016, sd)
    if pressed:
        for b in piece.buttons:
            if b.at is not None:
                L = L * smoothstep(b.R * 0.85, b.R * 1.3, np.linalg.norm(P - b.at, axis=1))
    return col, L, lift, felt


def build_skin(piece):
    sk = sew(piece.parts, piece.voxel)
    sk.name = piece.name
    P, N, _ = M.mesh_arrays(sk)
    # The seams pressed in.
    for seam in piece.seams:
        d = seam(P)
        P = P - N * (0.016 * np.exp(-((d / 0.011) ** 2)))[:, None]
    M.set_points(sk, P)
    sk.data.polygons.foreach_set("use_smooth", [True] * len(sk.data.polygons))
    piece.skin = sk
    piece.bvh = BVHTree.FromObject(sk, bpy.context.evaluated_depsgraph_get())
    for patch in piece.patches:
        patch.place(piece.bvh)
    return sk


def grow(piece, count):
    """The pile: short strands standing up from the fabric and lying down along its nap, each a narrow ribbon."""
    sk, bvh = piece.skin, piece.bvh
    P, N, T = M.mesh_arrays(sk)
    roots, normals = M.sample_surface(P, N, T, int(count * 1.3))
    col, L, lift, _ = paint(piece, roots, normals)
    keep = L > 0.003
    roots, normals, col, L, lift = roots[keep][:count], normals[keep][:count], col[keep][:count], L[keep][:count], lift[keep][:count]
    n = len(roots)
    if n == 0:
        return None
    L = L * RNG.uniform(0.8, 1.12, n)
    F = piece.flow(roots, normals)
    # Near a seam the pile leans away from it.
    for seam in piece.seams:
        d = seam(roots)
        e = 0.004
        g = np.stack([(seam(roots + np.array([e, 0, 0])) - seam(roots - np.array([e, 0, 0]))) / (2 * e), (seam(roots + np.array([0, e, 0])) - seam(roots - np.array([0, e, 0]))) / (2 * e), (seam(roots + np.array([0, 0, e])) - seam(roots - np.array([0, 0, e]))) / (2 * e)], 1)
        w = np.exp(-((d / 0.02) ** 2)) * (np.abs(d) < 1)
        F = F + norm(g) * (np.sign(d) * w * 1.5)[:, None]
    tang = norm(F - normals * (F * normals).sum(1)[:, None])
    jitter = RNG.normal(0, 0.3, (n, 3))
    tang = norm(tang + jitter - normals * (jitter * normals).sum(1)[:, None])
    lift = lift + RNG.normal(0, 0.12, n)
    d = norm(tang * np.cos(lift)[:, None] + normals * np.sin(lift)[:, None])
    S = 3
    pts = np.zeros((n, S + 1, 3))
    pts[:, 0] = roots - normals * 0.001
    for k in range(1, S + 1):
        d = norm(d + tang * 0.15 + RNG.normal(0, 0.08, d.shape))
        pts[:, k] = pts[:, k - 1] + d * (L / S)[:, None]
    for i in range(n):
        q = Vector(g2b(pts[i, S]).tolist())
        loc, nrm, _, _ = bvh.find_nearest(q)
        if loc is None:
            continue
        off = (q - loc).dot(nrm)
        gap = 0.25 * L[i]
        if off < gap:
            q = q + nrm * (gap - off)
            pts[i, S] = b2g(np.array(q))
            pts[i, 1:S] = pts[i, :1] + (pts[i, S:] - pts[i, :1]) * (np.arange(1, S) / S)[:, None]
    f = np.linspace(0, 1, S + 1)
    seg = np.gradient(pts, axis=1)
    side = norm(np.cross(seg, normals[:, None, :]))
    width = (0.0013 * (1 - 0.6 * f))[None, :, None]
    V = np.stack([pts - side * width, pts + side * width], 2).reshape(-1, 3)
    base = (np.arange(n) * (S + 1) * 2)[:, None] + np.arange(S)[None, :] * 2
    Fq = np.stack([base, base + 1, base + 3, base + 2], -1).reshape(-1, 4)
    me = bpy.data.meshes.new("pile")
    me.vertices.add(len(V))
    me.vertices.foreach_set("co", g2b(V).reshape(-1).astype(np.float32))
    me.loops.add(len(Fq) * 4)
    me.loops.foreach_set("vertex_index", Fq.reshape(-1).astype(np.int32))
    me.polygons.add(len(Fq))
    me.polygons.foreach_set("loop_start", (np.arange(len(Fq)) * 4).astype(np.int32))
    me.polygons.foreach_set("loop_total", np.full(len(Fq), 4, dtype=np.int32))
    me.update(calc_edges=True)
    o = link(bpy.data.objects.new(piece.name + "-pile", me))
    c = col * RNG.uniform(0.95, 1.05, (n, 1))
    shade = (0.84 + 0.22 * f ** 0.7)[None, :, None]
    c = np.clip(c[:, None, :] * shade, 0, 1)
    c = np.repeat(c[:, :, None, :], 2, 2).reshape(-1, 3)
    M.paint_vertices(o, M.srgb_lin(c))
    o.data.materials.append(M.material("pilem", attr="col", rough=0.7))
    print("PILE", piece.name, n, "strands")
    return o


def colour_skin(piece):
    P, N, _ = M.mesh_arrays(piece.skin)
    col, L, _, felt = paint(piece, P, N)
    grain = 0.95 + 0.1 * (fbm(P * 60, 3, seed=3) * 0.5 + 0.5)
    # (Under the pile the backing is about its colour: where the pile is short and sparse it shows through.)
    shade = np.where(L > 0.003, 0.95, 1.0)
    M.paint_vertices(piece.skin, M.srgb_lin(np.clip(col * (grain * shade)[:, None], 0, 1)))
    piece.skin.data.materials.append(M.material("fabric", attr="col", rough=0.9))


def swell(L, lift):
    """How far the shell (the fabric swollen by its pile) stands off the skin."""
    return L * (0.42 + 0.25 * np.clip(lift - 0.6, 0, 1)) + 0.0015


def make_shell(piece, tris):
    sh = piece.skin.copy()
    sh.data = piece.skin.data.copy()
    link(sh)
    sh.name = piece.name + "-shell"
    P, N, _ = M.mesh_arrays(sh)
    _, L, lift, _ = paint(piece, P, N)
    M.set_points(sh, P + N * swell(L, lift)[:, None])
    M.apply(sh, ("SMOOTH", {"factor": 0.5, "iterations": 4}))
    n = len(sh.data.polygons)
    M.apply(sh, ("DECIMATE", {"ratio": min(1.0, tris / max(1, 2 * n))}), ("TRIANGULATE", {}))
    sh.data.polygons.foreach_set("use_smooth", [True] * len(sh.data.polygons))
    print("SHELL", piece.name, n, "->", len(sh.data.polygons))
    return sh


def unwrap(shells):
    """One picture for all of a toy's pieces, laid out on smoothed copies (see trapcat/cat.py) and given back."""
    proxies = []
    for o in shells:
        p = o.copy()
        p.data = o.data.copy()
        link(p)
        M.apply(p, ("SMOOTH", {"factor": 1.0, "iterations": 10}))
        proxies.append(p)
    bpy.ops.object.select_all(action="DESELECT")
    for p in proxies:
        p.select_set(True)
    bpy.context.view_layer.objects.active = proxies[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004, area_weight=1.0)
    bpy.ops.uv.pack_islands(margin=0.004, rotate=True)
    bpy.ops.object.mode_set(mode="OBJECT")
    for o, p in zip(shells, proxies):
        uv = np.empty(len(p.data.loops) * 2)
        p.data.uv_layers.active.data.foreach_get("uv", uv)
        if not o.data.uv_layers:
            o.data.uv_layers.new(name="UVMap")
        o.data.uv_layers.active.data.foreach_set("uv", uv)
        bpy.data.objects.remove(p)


def bake(low, highs, image, kind, samples):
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
    b.cage_extrusion = 0.04
    b.max_ray_distance = 0.09
    b.margin = 10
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
        world.light_settings.distance = 0.03
        bpy.ops.object.bake(type="AO")


# ─────────────── the toys ───────────────

BROWN_THREAD = (0.22, 0.12, 0.08)


def limb_frame(i):
    spec = LIMBS[KIND][i]
    R = from_units(DOWN, spec["rest"])
    return spec, R


def local(R, v):
    """A way of the toy's body seen in a limb's frame, across the limb (its part along y taken away)."""
    w = R.T @ np.asarray(v, dtype=np.float64)
    w[1] = 0
    return unit(w)


def nap_along(P, N):
    return np.tile(DOWN, (len(P), 1))


def limb_piece(i, colour, r0, r1, extra=lambda spec, R, fwd, up: [], sw=1.0, st=1.0, thin=None, voxel=0.0065, tris=2200):
    spec, R = limb_frame(i)
    fwd = local(R, [0, 0, 1])
    up = local(R, [0, 1, 0])
    if thin is None:
        thin = fwd
    wide = np.cross(np.array([0, 1.0, 0]), thin)
    parts = [capsule(spec["long"], r0, r1, wide=wide, thin=thin, sw=sw, st=st)] + extra(spec, R, fwd, up)
    p = Piece(f"limb{i}", parts, colour, R=R, J=spec["joint"], voxel=voxel, tris=tris)
    p.L = 0.019
    p.flow = nap_along
    p.spec, p.fwd, p.up_l, p.thin = spec, fwd, up, thin
    return p


def sole(p, felt, thread, rx, ry, toes=3, toe_r=None, toe_at=None):
    """A felt pad on the end of a foot, facing along the limb, with toe pads above it."""
    L = p.spec["long"]
    shapes = [Felt(ellipse(0, -0.02, rx, ry), felt)]
    shapes += blanket(ellipse(0, -0.02, rx, ry), thread, base=0.007, inset=0.014, spacing=0.018)
    tr = toe_r or rx * 0.32
    ta = toe_at or ry + tr * 1.2
    for k in range(toes):
        x = (k - (toes - 1) / 2) * tr * 2.3
        shapes.append(Felt(ellipse(x, ta - 0.02 - abs(x) * 0.25, tr, tr * 1.1), felt))
    p.patches.append(Patch([0, -L - 0.5, 0], [0, 1, 0], p.up_l, (rx + tr * 4, ry + tr * 4), shapes))


def bear():
    brown, cream, tan = (0.6, 0.38, 0.22), (0.95, 0.85, 0.68), (0.78, 0.56, 0.36)
    ears = [ellipsoid((s * 0.6, 0.78, 0.0), (0.3, 0.3, 0.13), Rz(-s * 0.35)) for s in (-1, 1)]
    body = Piece("body", [ellipsoid((0, 0, 0), (1.0, 0.95, 0.92), seg=96, rings=56), ellipsoid((0, -0.26, 0.02), (0.97, 0.68, 0.9), seg=80, rings=40), ellipsoid((0, -0.06, 0.76), (0.36, 0.25, 0.27)), *ears, ellipsoid((0, -0.5, -0.86), (0.15, 0.15, 0.13))], brown, voxel=0.0085, tris=15000)
    body.zone(lambda P: in_ell((0, -0.06, 0.76), (0.39, 0.28, 0.3))(P) * (P[:, 2] > 0.6), cream, L=0.013, lift=0.6)
    body.zone(lambda P: in_ell((0, -0.62, 0.55), (0.5, 0.33, 0.5))(P) * (P[:, 2] > 0.3), tan, L=0.02)
    body.seams.append(plane_seam([1, 0, 0], 0, lambda P: (P[:, 1] > 0.25) | (P[:, 2] < -0.1)))
    belly_edge = lambda P: (np.linalg.norm((P - np.array([0, -0.62, 0.55])) / np.array([0.5, 0.33, 0.5]), axis=1) - 1) * 0.4
    body.seams.append(lambda P: np.where(P[:, 2] > 0.3, belly_edge(P), 9.0))
    body.patches.append(Patch([0, -0.02, 1.6], [0, 0, -1], [0, 1, 0], (0.16, 0.16), [Satin(chaikin([(-0.075, 0.105), (0.075, 0.105), (0.0, 0.035)], 4), (0.16, 0.08, 0.06), angle=0.0), Stitch(curve([(0, 0.035), (0, -0.03)], 10), BROWN_THREAD, step=0.022), Stitch(curve([(0, -0.03), (-0.03, -0.065), (-0.075, -0.07), (-0.1, -0.05)], 30), BROWN_THREAD, step=0.022), Stitch(curve([(0, -0.03), (0.03, -0.065), (0.075, -0.07), (0.1, -0.05)], 30), BROWN_THREAD, step=0.022)]))
    for s in (-1, 1):
        inner = ellipse(0, 0.07, 0.15, 0.125)
        body.patches.append(Patch([s * 0.6, 0.78, 0.7], [0, 0, -1], [s * math.sin(0.35), math.cos(0.35), 0], (0.22, 0.22), [Felt(inner, cream), *blanket(inner, (0.4, 0.24, 0.14), 0.007)]))
        body.buttons.append(Button([s * 0.31, 0.28, 1.6], [0, 0, -1], [0, 1, 0], 0.075, (0.04, 0.03, 0.03), (0.92, 0.85, 0.72)))
    pieces = [body]
    for i in range(4):
        spec, R = limb_frame(i)
        if i < 2:
            pieces.append(limb_piece(i, brown, 0.21, 0.25))
        else:
            foot = lambda spec, R, fwd, up: [ellipsoid(np.array([0, -spec["long"] + 0.25, 0]) + fwd * 0.05, (0.3, 0.24, 0.32), axes([0, 1, 0], fwd))]
            p = limb_piece(i, brown, 0.24, 0.27, foot)
            sole(p, cream, (0.4, 0.24, 0.14), 0.12, 0.1, toe_r=0.042)
            pieces.append(p)
    return pieces


def bunny():
    pink, deep, white = (0.98, 0.86, 0.88), (0.95, 0.6, 0.68), (1.0, 0.98, 0.96)
    ears = []
    for s in (-1, 1):
        ears.append(ellipsoid((s * 0.3, 1.2, -0.05), (0.19, 0.56, 0.085), Rz(-s * 0.22)))
    body = Piece("body", [ellipsoid((0, 0, 0), (1.0, 0.95, 0.92), seg=96, rings=56), *[ellipsoid((s * 0.3, -0.15, 0.62), (0.3, 0.25, 0.28)) for s in (-1, 1)], *ears, ellipsoid((0, -0.45, -0.86), (0.2, 0.2, 0.18))], pink, voxel=0.0085, tris=15000)
    body.zone(in_ell((0, -0.45, -0.86), (0.26, 0.26, 0.26)), white, L=0.065, lift=1.25)
    body.zone(in_ell((0, -0.14, 0.82), (0.34, 0.2, 0.2)), white, L=0.016)
    body.seams.append(plane_seam([1, 0, 0], 0, lambda P: ((P[:, 1] > 0.3) & (P[:, 1] < 0.9)) | ((P[:, 2] < -0.1) & (P[:, 1] > -0.25))))
    body.flow = lambda P, N: np.where((np.linalg.norm(P - np.array([0, -0.45, -0.86]), axis=1) < 0.3)[:, None], N, np.tile(DOWN, (len(P), 1)))
    eye_col, lip = (0.18, 0.1, 0.09), (0.5, 0.26, 0.3)
    for s in (-1, 1):
        body.patches.append(Patch([s * 0.3, 0.2, 1.6], [0, 0, -1], [0, 1, 0], (0.08, 0.09), [Satin(ellipse(0, 0, 0.045, 0.06), eye_col, angle=math.pi / 2), Satin(ellipse(s * 0.012, 0.024, 0.013, 0.015), (0.98, 0.97, 0.95), angle=0.0, base=0.0045, t=0.0025)]))
        u = np.array([s * math.sin(0.22), math.cos(0.22), 0])
        inner = ellipse(0, 0.1, 0.09, 0.32)
        body.patches.append(Patch([s * 0.3, 1.2, 0.6], [0, 0, -1], u, (0.12, 0.44), [Felt(inner, deep), Stitch(np.vstack([inner[::1] * 0.93, inner[:1] * 0.93]), (0.82, 0.42, 0.52), step=0.02, gap=0.4)], step=0.0025))
        cheek = ellipse(0, 0, 0.075, 0.06)
        body.patches.append(Patch(toward([s * 0.48, -0.14, 0.84], [-s * 0.4, 0, -1]), [-s * 0.4, 0, -1], [0, 1, 0], (0.1, 0.09), [Felt(cheek, (0.99, 0.72, 0.76), t=0.005), Stitch(np.vstack([cheek * 0.82, cheek[:1] * 0.82]), (0.92, 0.55, 0.62), step=0.016, gap=0.45, base=0.005)]))
    body.patches.append(Patch([0, 0.0, 1.6], [0, 0, -1], [0, 1, 0], (0.12, 0.11), [Satin(chaikin([(-0.04, 0.045), (0.04, 0.045), (0.0, 0.005)], 4), (0.88, 0.48, 0.55), angle=0.0), Stitch(curve([(0, 0.005), (0, -0.025)], 8), lip, step=0.02), Stitch(curve([(0, -0.025), (-0.025, -0.055), (-0.06, -0.06), (-0.08, -0.045)], 24), lip, step=0.02), Stitch(curve([(0, -0.025), (0.025, -0.055), (0.06, -0.06), (0.08, -0.045)], 24), lip, step=0.02)]))
    pieces = [body]
    for i in range(4):
        if i < 2:
            pieces.append(limb_piece(i, pink, 0.16, 0.19))
        else:
            foot = lambda spec, R, fwd, up: [ellipsoid(np.array([0, -spec["long"] + 0.2, 0]) + fwd * 0.12, (0.25, 0.19, 0.4), axes([0, 1, 0], fwd))]
            p = limb_piece(i, pink, 0.2, 0.21, foot)
            sole(p, deep, (0.85, 0.45, 0.55), 0.1, 0.085, toe_r=0.035)
            pieces.append(p)
    return pieces


def chick():
    yellow, deep, orange, cream = (1.0, 0.86, 0.3), (1.0, 0.72, 0.2), (1.0, 0.55, 0.13), (1.0, 0.95, 0.68)
    crest = [ellipsoid((0, 1.0, 0.04), (0.055, 0.19, 0.075))] + [ellipsoid((s * 0.085, 0.95, 0.03), (0.05, 0.16, 0.065), Rz(-s * 0.55)) for s in (-1, 1)]
    beak = [ellipsoid((0, 0.04, 0.91), (0.17, 0.075, 0.16)), ellipsoid((0, -0.045, 0.89), (0.13, 0.06, 0.13))]
    body = Piece("body", [ellipsoid((0, 0, 0), (1.0, 0.95, 0.92), seg=96, rings=56), ellipsoid((0, -0.3, 0.0), (0.95, 0.66, 0.88), seg=80, rings=40), *crest, *beak], yellow, voxel=0.008, tris=15000)
    body.zone(lambda P: in_ell((0, 1.0, 0.04), (0.24, 0.24, 0.14))(P) * (P[:, 1] > 0.86), deep, L=0.03, lift=0.9)
    body.zone(lambda P: np.maximum(in_ell((0, 0.04, 0.91), (0.19, 0.09, 0.18), soft=0.04)(P), in_ell((0, -0.045, 0.89), (0.15, 0.075, 0.15), soft=0.04)(P)) * (P[:, 2] > 0.72), orange, felt=True)
    body.zone(lambda P: in_ell((0, -0.5, 0.55), (0.55, 0.42, 0.5))(P) * (P[:, 2] > 0.25), cream, L=0.02)
    body.seams.append(plane_seam([1, 0, 0], 0, lambda P: ((P[:, 1] > 0.25) & (P[:, 1] < 0.85)) | (P[:, 2] < -0.1)))
    body.patches.append(Patch([0, -0.004, 1.6], [0, 0, -1], [0, 1, 0], (0.18, 0.05), [Stitch(curve([(-0.15, 0.012), (-0.07, 0.0), (0.0, -0.004), (0.07, 0.0), (0.15, 0.012)], 40), (0.72, 0.3, 0.05), step=0.024, r=0.003)]))
    for s in (-1, 1):
        body.buttons.append(Button([s * 0.3, 0.27, 1.6], [0, 0, -1], [0, 1, 0], 0.066, (0.03, 0.03, 0.035), (0.97, 0.96, 0.92)))
        cheek = ellipse(0, 0, 0.08, 0.065)
        body.patches.append(Patch(toward([s * 0.56, -0.04, 0.76], [-s * 0.45, 0, -1]), [-s * 0.45, 0, -1], [0, 1, 0], (0.11, 0.1), [Felt(cheek, (1.0, 0.62, 0.52), t=0.005), Stitch(np.vstack([cheek * 0.82, cheek[:1] * 0.82]), (0.9, 0.45, 0.35), step=0.016, gap=0.45, base=0.005)]))
    pieces = [body]
    for i in range(4):
        spec, R = limb_frame(i)
        if i < 2:
            tips = lambda spec, R, fwd, up: [ellipsoid(np.array([0, -spec["long"] + 0.12, 0]) + np.cross([0, 1.0, 0], local(R, [0, 0, 1])) * k * 0.09, (0.08, 0.13, 0.05), axes([0, 1, 0], local(R, [0, 0, 1]))) for k in (-1, 0, 1)]
            p = limb_piece(i, deep, 0.13, 0.15, tips, sw=1.25, st=0.4, thin=local(R, [0, 0, 1]))
            p.L = 0.022
            pieces.append(p)
        else:
            def feet(spec, R, fwd, up):
                end = np.array([0, -spec["long"] + 0.04, 0])
                out = []
                for a in (-0.6, 0.0, 0.6):
                    d = Ry(a) @ fwd
                    out.append(ellipsoid(end + d * 0.11, (0.045, 0.035, 0.13), axes(np.cross(d, [0, 1, 0]) if abs(np.cross(d, [0, 1, 0])).sum() > 1e-6 else [1, 0, 0], d)))
                return out

            p = limb_piece(i, orange, 0.06, 0.06, feet, voxel=0.005, tris=2000)
            p.zone(lambda P: np.ones(len(P)), orange, felt=True)
            pieces.append(p)
    return pieces


def whale():
    blue, pale, spout = (0.38, 0.62, 0.93), (0.93, 0.95, 0.99), (0.72, 0.9, 1.0)
    jets = [ellipsoid((0, 0.88, 0.12), (0.05, 0.14, 0.05))] + [ellipsoid((s * 0.08, 0.84, 0.12), (0.045, 0.12, 0.045), Rz(-s * 0.6)) for s in (-1, 1)]
    body = Piece("body", [ellipsoid((0, 0, 0), (1.12, 0.82, 0.95), seg=96, rings=56), *jets], blue, voxel=0.0085, tris=15000)
    belly_n = unit([0, 1, -0.15])
    body.zone(lambda P: smoothstep(-0.36, -0.4, P @ belly_n), pale, L=0.018)
    body.zone(lambda P: in_ell((0, 0.9, 0.12), (0.26, 0.22, 0.12))(P) * (P[:, 1] > 0.76), spout, felt=True)
    body.seams.append(plane_seam(belly_n, -0.38))
    for x in (-0.45, -0.15, 0.15, 0.45):
        body.seams.append(plane_seam([1, 0, 0], x, lambda P: P @ belly_n < -0.43))
    body.seams.append(plane_seam([1, 0, 0], 0, lambda P: (P @ belly_n > -0.3) & ((P[:, 1] < 0.72) | (P[:, 2] < -0.1)) & (P[:, 2] < 0.6)))
    body.patches.append(Patch([0, -0.12, 1.6], [0, 0, -1], [0, 1, 0], (0.36, 0.1), [Stitch(curve([(-0.3, 0.05), (-0.15, -0.02), (0.0, -0.04), (0.15, -0.02), (0.3, 0.05)], 60), (0.1, 0.16, 0.34), step=0.026, r=0.003)], step=0.0025))
    for s in (-1, 1):
        body.buttons.append(Button([s * 0.42, 0.1, 1.6], [0, 0, -1], [0, 1, 0], 0.07, (0.03, 0.035, 0.05), (0.96, 0.96, 0.98)))
        cheek = ellipse(0, 0, 0.07, 0.055)
        body.patches.append(Patch(toward([s * 0.6, -0.14, 0.78], [-s * 0.5, 0, -1]), [-s * 0.5, 0, -1], [0, 1, 0], (0.1, 0.09), [Felt(cheek, (1.0, 0.7, 0.75), t=0.005), Stitch(np.vstack([cheek * 0.82, cheek[:1] * 0.82]), (0.9, 0.5, 0.58), step=0.016, gap=0.45, base=0.005)]))
    pieces = [body]
    for i in range(3):
        spec, R = limb_frame(i)
        thin = local(R, [0, 1, 0])
        if i < 2:
            p = limb_piece(i, blue, 0.13, 0.17, sw=1.55, st=0.42, thin=thin)
        else:
            def fluke(spec, R, fwd, up):
                thin = local(R, [0, 1, 0])
                wide = np.cross([0, 1.0, 0], thin)
                end = np.array([0, -spec["long"] + 0.12, 0])
                return [ellipsoid(end + wide * s * 0.2 + np.array([0, -0.02, 0]), (0.25, 0.12, 0.06), np.stack([wide, np.array([0, 1.0, 0]), thin], 1) @ Rz(s * 0.45)) for s in (-1, 1)]

            p = limb_piece(i, blue, 0.17, 0.11, fluke, st=0.6, thin=thin)
        pieces.append(p)
    return pieces


def frog():
    green, pale, dark = (0.45, 0.76, 0.32), (0.88, 0.94, 0.62), (0.27, 0.52, 0.2)
    bumps = [ellipsoid((s * 0.36, 0.6, 0.42), (0.26, 0.25, 0.25)) for s in (-1, 1)]
    body = Piece("body", [ellipsoid((0, 0, 0), (1.0, 0.95, 0.92), seg=96, rings=56), *bumps], green, voxel=0.0085, tris=15000)
    body.zone(lambda P: in_ell((0, -0.42, 0.6), (0.6, 0.45, 0.55))(P) * (P[:, 2] > 0.2), pale, L=0.018)
    edge = lambda P: (np.linalg.norm((P - np.array([0, -0.42, 0.6])) / np.array([0.6, 0.45, 0.55]), axis=1) - 1) * 0.5
    body.seams.append(lambda P: np.where(P[:, 2] > 0.2, edge(P), 9.0))
    body.seams.append(plane_seam([1, 0, 0], 0, lambda P: (P[:, 2] < 0.1) & (P[:, 1] > -0.6)))
    body.patches.append(Patch([0, 0.02, 1.6], [0, 0, -1], [0, 1, 0], (0.5, 0.1), [Stitch(curve([(-0.44, 0.06), (-0.25, -0.02), (0.0, -0.05), (0.25, -0.02), (0.44, 0.06)], 80), (0.55, 0.17, 0.22), step=0.028, r=0.0032)], step=0.0025))
    for s in (-1, 1):
        white = ellipse(0, 0, 0.13, 0.13)
        body.patches.append(Patch([s * 0.36, 0.62, 1.6], [0, 0, -1], [0, 1, 0], (0.17, 0.17), [Felt(white, (0.98, 0.98, 0.95)), *blanket(white, (0.5, 0.62, 0.42), 0.007, inset=0.012, spacing=0.018)]))
        body.buttons.append(Button([s * 0.36, 0.6, 1.6], [0, 0, -1], [0, 1, 0], 0.075, (0.03, 0.03, 0.03), (0.98, 0.98, 0.96), lift=0.006))
        cheek = ellipse(0, 0, 0.075, 0.06)
        body.patches.append(Patch(toward([s * 0.56, -0.1, 0.75], [-s * 0.45, 0, -1]), [-s * 0.45, 0, -1], [0, 1, 0], (0.1, 0.09), [Felt(cheek, (1.0, 0.66, 0.7), t=0.005)]))
    for d, rad in (([0.35, 0.55, -1], 0.1), ([-0.3, 0.25, -1], 0.08), ([0.1, 0.0, -1], 0.12), ([-0.55, 0.7, -0.6], 0.07)):
        d = unit(d)
        spot = ellipse(0, 0, rad, rad * 0.9)
        body.patches.append(Patch(d * 1.8, -d, [0, 1, 0], (rad + 0.03, rad + 0.03), [Felt(spot, dark, t=0.005), Stitch(np.vstack([spot * 0.86, spot[:1] * 0.86]), (0.18, 0.38, 0.13), step=0.016, gap=0.45, base=0.005)]))
    pieces = [body]
    for i in range(4):
        spec, R = limb_frame(i)
        if i < 2:
            def hand(spec, R, fwd, up):
                end = np.array([0, -spec["long"] + 0.1, 0])
                return [ellipsoid(end + Ry(a) @ fwd * 0.06 + np.array([0, -0.06, 0]), (0.05, 0.08, 0.05)) for a in (-0.7, 0, 0.7)]

            p = limb_piece(i, green, 0.12, 0.12, hand)
        else:
            def webbed(spec, R, fwd, up):
                end = np.array([0, -spec["long"] + 0.08, 0])
                out = []
                for a in (-0.55, 0, 0.55):
                    d = Ry(a) @ fwd
                    out.append(ellipsoid(end + d * 0.13, (0.07, 0.045, 0.16), axes(np.cross(d, [0, 1.0, 0]), d)))
                    out.append(ellipsoid(end + d * 0.27 + np.array([0, 0.0, 0]), (0.05, 0.05, 0.05)))
                out.append(ellipsoid(end + fwd * 0.1, (0.18, 0.04, 0.12), axes([0, 1.0, 0], fwd)))
                return out

            p = limb_piece(i, green, 0.19, 0.13, webbed)
            p.zone(lambda P, L=spec["long"]: smoothstep(-L + 0.02, -L - 0.08, P[:, 1]), pale, L=0.012)
        pieces.append(p)
    return pieces


KINDS = [bear, bunny, chick, whale, frog]


def place(o, piece, lifted=0.0):
    o.matrix_world = frame_matrix(piece.R, piece.J + np.array([0, lifted, 0]))


def tri_normals(V, T):
    N = np.zeros_like(V)
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    for k in range(3):
        np.add.at(N, T[:, k], fn)
    return norm(N)


def write(path, pieces, shells, picture, light=False):
    prims = {}
    for piece, shell in zip(pieces, shells):
        P, N, U, T, _ = M.split_by_uv(shell)
        n = len(P)
        prims[piece.name] = {"P": P, "N": N, "U": np.stack([U[:, 0], 1 - U[:, 1]], 1), "J": np.zeros((n, 2), dtype=np.int64), "W": np.ones(n), "A": np.ones(n), "C0": M.sample(picture, U), "T": T}
    BV, BT, BC = [], [], []
    for piece in pieces:
        for b in piece.buttons:
            V, T, C = b.build(piece, light)
            BT.append(T + sum(len(v) for v in BV))
            BV.append(V)
            BC.append(C)
    if BV:
        V, T, C = np.vstack(BV), np.vstack(BT), np.vstack(BC)
        n = len(V)
        prims["button"] = {"P": V, "N": tri_normals(V, T), "U": np.zeros((n, 2)), "J": np.zeros((n, 2), dtype=np.int64), "W": np.ones(n), "A": np.ones(n), "C0": C, "T": T}
    extras = {"kind": KIND, "limbs": len(LIMBS[KIND])}
    size = M.write_glb(path, prims, extras)
    print(f"DONE {os.path.basename(path)}: {size} bytes, {sum(len(d['T']) for d in prims.values())} triangles")


if __name__ == "__main__":
    reset()
    t0 = time.time()
    pieces = KINDS[KIND]()
    for p in pieces:
        build_skin(p)
    print("SKIN", [(p.name, len(p.skin.data.vertices)) for p in pieces], round(time.time() - t0))
    patches, buttons = [], []
    for p in pieces:
        for pa in p.patches:
            o = pa.mesh(p.bvh)
            o.data.materials.append(M.material("thread", attr="col", rough=0.75))
            patches.append((p, o))
        for b in p.buttons:
            V, T, C = b.build(p)
            o = link(M.mesh_from("button", V, np.concatenate([T, T[:, :1]], 1)))
            M.paint_vertices(o, M.srgb_lin(C))
            o.data.materials.append(M.material("buttonm", attr="col", rough=0.25))
            buttons.append((p, o))
    for p in pieces:
        colour_skin(p)
    print("PATCHES", len(patches), round(time.time() - t0))
    if STAGE in ("skin", "fur"):
        piles = []
        if STAGE == "fur":
            area = []
            for p in pieces:
                P, N, T = M.mesh_arrays(p.skin)
                area.append(0.5 * np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1).sum())
            for p, a in zip(pieces, area):
                o = grow(p, int(STRANDS * a / sum(area)))
                if o is not None:
                    piles.append((p, o))
        objs = []
        for p in pieces:
            place(p.skin, p, 1.05)
            objs.append(p.skin)
        for p, o in patches + buttons + piles:
            place(o, p, 1.05)
            objs.append(o)
        M.preview(os.path.join(WORK, f"{STAGE}{KIND}.png"), objs, eye=(1.5, 2.3, 3.4), look=(0, 1.0, 0), samples=12)
        M.preview(os.path.join(WORK, f"{STAGE}{KIND}-face.png"), objs, eye=(0.4, 1.35, 2.4), look=(0, 1.2, 0.5), samples=12)
        M.preview(os.path.join(WORK, f"{STAGE}{KIND}-back.png"), objs, eye=(-1.6, 2.0, -3.0), look=(0, 1.0, 0), samples=12)
        print("TIME", round(time.time() - t0))
        sys.exit(0)
    area = []
    for p in pieces:
        P, N, T = M.mesh_arrays(p.skin)
        area.append(0.5 * np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1).sum())
    highs = []
    for p, a in zip(pieces, area):
        o = grow(p, int(STRANDS * a / sum(area)))
        p.highs = [p.skin] + ([o] if o is not None else [])
    for p, o in patches + buttons:
        p.highs.append(o)
    print("PILE done", round(time.time() - t0))
    shells = [make_shell(p, p.tris) for p in pieces]
    unwrap(shells)
    # For the bake every piece lies apart from the others (their own frames, side by side), so none shades another.
    for k, p in enumerate(pieces):
        for o in p.highs + [shells[k]]:
            o.location = (k * 3.0, 0, 0)
    bm = bpy.data.materials.new("bakem")
    bm.use_nodes = True
    node = bm.node_tree.nodes.new("ShaderNodeTexImage")
    node.name = "bake"
    copies = []
    for sh in shells:
        c = sh.copy()
        c.data = sh.data.copy()
        link(c)
        c.data.materials.clear()
        c.data.materials.append(bm)
        copies.append(c)
    bpy.ops.object.select_all(action="DESELECT")
    for c in copies:
        c.select_set(True)
    bpy.context.view_layer.objects.active = copies[0]
    bpy.ops.object.join()
    low = bpy.context.view_layer.objects.active
    highs = [o for p in pieces for o in p.highs]
    big = TEX * OVER
    col, nrm, ao = M.new_image("col", big), M.new_image("nrm", big, True), M.new_image("ao", big, True)
    bake(low, highs, col, "COLOR", 4)
    bake(low, highs, nrm, "NORMAL", 4)
    print("TIME colour and relief", round(time.time() - t0))
    bake(low, highs, ao, "AO", SAMPLES)
    print("TIME shade", round(time.time() - t0))
    C, Nm, A = M.pixels(col), M.pixels(nrm), M.pixels(ao)
    while C.shape[0] > TEX:
        C, Nm, A = [(a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) / 4 for a in (C, Nm, A)]
    # The shade, as the pile throws it on itself: the open fabric's own taken as unshaded, the seams and the folds darker.
    # (Softened over a few texels: the pile's own shade is speckle at this size; seams and folds stay.)
    used = C[..., :3].max(-1) > 0.02
    A = A[..., :1]
    k = 2
    pad = np.pad(A, ((k, k), (k, k), (0, 0)), mode="edge")
    A = sum(pad[i : i + A.shape[0], j : j + A.shape[1]] for i in range(2 * k + 1) for j in range(2 * k + 1)) / (2 * k + 1) ** 2
    A = np.clip(A / max(1e-3, float(np.percentile(A[..., 0][used], 90))), 0, 1)
    final = np.clip(C[..., :3] * (0.66 + 0.34 * A), 0, 1)
    tex = os.path.join(WORK, "tex")
    os.makedirs(tex, exist_ok=True)
    np.savez_compressed(os.path.join(WORK, f"passes{KIND}.npz"), C=C[..., :3].astype(np.float16), A=A.astype(np.float16))
    M.save_png(final, os.path.join(tex, f"toy{KIND}.png"), data=True)
    M.save_png(Nm[..., :3], os.path.join(tex, f"toy{KIND}_n.png"), data=True)
    for k, p in enumerate(pieces):
        shells[k].location = (0, 0, 0)
    write(os.path.join(OUT, f"toy{KIND}.glb"), pieces, shells, final)
    lights = []
    for p, sh in zip(pieces, shells):
        lo = sh.copy()
        lo.data = sh.data.copy()
        link(lo)
        M.apply(lo, ("DECIMATE", {"ratio": min(1.0, (p.tris * 0.3) / len(lo.data.polygons))}), ("TRIANGULATE", {}))
        lights.append(lo)
    write(os.path.join(OUT, f"toyl{KIND}.glb"), pieces, lights, final, light=True)
    if os.environ.get("PREVIEW"):
        for k, p in enumerate(pieces):
            shells[k].data.materials.clear()
            m = bpy.data.materials.new("show")
            m.use_nodes = True
            t = m.node_tree.nodes.new("ShaderNodeTexImage")
            img = bpy.data.images.load(os.path.join(tex, f"toy{KIND}.png"))
            t.image = img
            m.node_tree.links.new(t.outputs["Color"], m.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
            shells[k].data.materials.append(m)
            place(shells[k], p, 1.05)
        M.preview(os.path.join(WORK, f"baked{KIND}.png"), shells + [o for _, o in buttons], eye=(1.5, 2.3, 3.4), look=(0, 1.0, 0), samples=12)
    print("TIME all", round(time.time() - t0))
