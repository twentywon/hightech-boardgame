"""
The ginger tabby of 고양이 가두기 (cat.glb), sculpted in Blender the way 시대 전쟁's mammoth and horse were
(tools/blender/erawar/units/mammoth.py, whose helpers this imports; see README.md here).

Its skin is one body melted from metaballs along a cat's lines (a round skull with cheekbones, a short muzzle with
whisker pads and a chin, a neck, a deep chest, a supple back and haunches, forelegs straight under the shoulders, hind
legs bent at the knee and the hock, round paws with toes, a long tail carried up in a curve), with cupped ears joined
before the voxel remesh, eye sockets with almond lids, a nose leather with nostrils and the line of the mouth. On it
grow ~170,000 short strands of fur, each lying back along the way a cat's coat runs (away from the nose over the head,
back along the body, down the legs, out along the tail), longer at the cheeks, the chest and belly and on the tail, in a
ginger mackerel tabby's colours (darker stripes, the forehead's M, cream chin, chest and toes). The game draws a shell
instead: the skin swollen by its fur, onto which Cycles bakes the strands' colour, their relief (a tangent normal map)
and the shade they throw on one another. The eyes (a picture of their own: a green-gold iris with a slit pupil) and the
whiskers go in the GLB as their own parts; every vertex carries the two joints that move it (the game's own: the torso,
the chest that breathes, the head, the eyes that blink, the ears, four legs, seven joints of the tail) and the joints'
places go in it.

    blender -b -t 2 --python-exit-code 1 -P cat.py -- <out dir> <work dir>

STAGE=skin|fur|all (previews of the skin, of the fur, or everything), CAT_TEX (2048) the pictures' size, CAT_TRIS (28000)
the shell's triangles, CAT_STRANDS (170000), BAKE_SAMPLES (24) the shade's samples.
"""
import math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "erawar", "units"))
import numpy as np
import bpy
from mathutils import Vector, Quaternion
from mathutils.bvhtree import BVHTree
from lib import g2b, b2g, smoothstep, norm, fbm, reset  # noqa: E402
import mammoth as M  # noqa: E402

ARGV = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
OUT = ARGV[0] if ARGV else "/tmp/cat-out"
WORK = ARGV[1] if len(ARGV) > 1 else "/tmp/cat-work"
STAGE = os.environ.get("STAGE", "all")
TEX = int(os.environ.get("CAT_TEX", "2048"))
TRIS = int(os.environ.get("CAT_TRIS", "40000"))
STRANDS = int(os.environ.get("CAT_STRANDS", "240000"))
SAMPLES = int(os.environ.get("BAKE_SAMPLES", "24"))
os.makedirs(OUT, exist_ok=True)
os.makedirs(WORK, exist_ok=True)
RNG = np.random.default_rng(5)
M.RNG = RNG

# ─────────────── the frame and the joints ───────────────
# The cat's own frame as the game has it: x across (+x its left), y up, z forward (the way it faces), in the game's
# model units (the cat is about 0.62 long; the game shows it 1.45 times as large).
BONES = ["root", "torso", "chest", "head", "eyes", "ear0", "ear1", "leg0", "leg1", "leg2", "leg3"] + [f"tail{k}" for k in range(7)]
BI = {n: i for i, n in enumerate(BONES)}
HEAD = np.array([0.0, 0.43, 0.25])
CHEST = np.array([0.0, 0.3, 0.0])
LEGS = [(-0.05, 0.22, 0.155), (0.05, 0.22, 0.155), (-0.058, 0.22, -0.17), (0.058, 0.22, -0.17)]
# The tail's joints as the game rests them: from the rump, each 0.075 on from the last, turned about x by these.
TAIL0 = np.array([0.0, 0.36, -0.285])
TAIL_TURN = [-1.15, 0.3, 0.3, 0.22, 0.22, 0.22, 0.22]
TAIL_STEP = 0.075


def tail_joints():
    p, a, out = TAIL0.copy(), 0.0, []
    for k in range(7):
        a += TAIL_TURN[k]
        out.append((p.copy(), a))
        p = p + TAIL_STEP * np.array([0, math.cos(a), math.sin(a)])
    out.append((p.copy(), a))
    return out


TAIL = tail_joints()
TAIL_PTS = np.array([t[0] for t in TAIL])


def ear_frame(s):
    """An ear's frame as the game turns it at rest (Euler XYZ (-0.15, 0, -s 0.32) on its pivot): up, across, forward."""
    def rx(a):
        c, n = math.cos(a), math.sin(a)
        return np.array([[1, 0, 0], [0, c, -n], [0, n, c]])

    def rz(a):
        c, n = math.cos(a), math.sin(a)
        return np.array([[c, -n, 0], [n, c, 0], [0, 0, 1]])

    R = rx(-0.15) @ rz(-s * 0.32)
    up = R @ np.array([0, 1.0, 0])
    fwd = norm(R @ np.array([0, 0, 1.0]) + np.array([s * 0.3, 0, 0]))
    fwd = norm(fwd - up * (fwd @ up))
    return up, np.cross(up, fwd), fwd


EAR_BASE = [np.array([s * 0.036, 0.522, 0.29]) for s in (-1, 1)]
NOSE = np.array([0.0, 0.452, 0.392])  # the tip of the nose leather
EYES = []  # each eye's centre and the way it looks (set by `place_eyes`)
EYE_R = 0.0158

# ─────────────── the skin ───────────────
BLOBS = []  # (centre, half-axes, turn about x)


def blob(c, r, turn=0.0):
    BLOBS.append((np.array(c, dtype=float), np.array(r, dtype=float), turn))


def chain(points, radii, n=4, squash=(1.0, 1.0, 1.0)):
    line = M.catmull(points, n)
    rad = np.interp(np.linspace(0, 1, len(line)), np.linspace(0, 1, len(radii)), radii)
    for c, r in zip(line, rad):
        blob(c, (r * squash[0], r * squash[1], r * squash[2]))


# The trunk: a deep chest under the shoulders, a waist tucked up a little, the haunches; the back's muscles on top.
blob((0, 0.305, 0.12), (0.088, 0.105, 0.12), 0.1)
blob((0, 0.3, 0.2), (0.075, 0.095, 0.07))
blob((0, 0.31, -0.04), (0.078, 0.085, 0.13))
blob((0, 0.31, -0.18), (0.085, 0.09, 0.09))
blob((0, 0.36, 0.0), (0.06, 0.045, 0.22))
for s in (-1, 1):
    blob((s * 0.05, 0.345, 0.15), (0.035, 0.065, 0.055), 0.3)  # the shoulder blades
    blob((s * 0.062, 0.28, -0.17), (0.04, 0.085, 0.07), -0.35)  # the thighs
# The neck rising to the head; the skull round, the cheekbones, a short muzzle with its pads, the chin, the brow.
blob((0, 0.39, 0.235), (0.055, 0.065, 0.065), 0.7)
blob((0, 0.478, 0.302), (0.06, 0.054, 0.058))
blob((0, 0.492, 0.29), (0.05, 0.045, 0.05))
for s in (-1, 1):
    blob((s * 0.034, 0.452, 0.318), (0.036, 0.032, 0.036))
    blob((s * 0.0135, 0.44, 0.364), (0.0145, 0.0135, 0.0145))
    blob((s * 0.026, 0.48, 0.336), (0.02, 0.016, 0.02))
blob((0, 0.447, 0.348), (0.024, 0.021, 0.028))
blob((0, 0.47, 0.348), (0.014, 0.014, 0.026), -0.35)
blob((0, 0.425, 0.346), (0.014, 0.01, 0.017))
# The forelegs: upper arm down and back to the elbow, the forearm straight down, the wrist, a round paw.
for s in (-1, 1):
    chain([(s * 0.05, 0.31, 0.17), (s * 0.052, 0.2, 0.135), (s * 0.048, 0.14, 0.14), (s * 0.046, 0.06, 0.15), (s * 0.046, 0.025, 0.16)], [0.036, 0.027, 0.021, 0.018, 0.017], 5)
    blob((s * 0.047, 0.016, 0.172), (0.021, 0.016, 0.026))
    # The hind legs: the thigh, the knee forward, the shin back to the hock, the long foot forward to the paw.
    chain([(s * 0.062, 0.27, -0.17), (s * 0.066, 0.16, -0.125), (s * 0.06, 0.085, -0.205), (s * 0.057, 0.045, -0.215), (s * 0.055, 0.025, -0.19)], [0.045, 0.028, 0.019, 0.016, 0.016], 5)
    blob((s * 0.055, 0.016, -0.172), (0.02, 0.015, 0.027))
# The tail along its rest curve, thinning a little to its tip.
tail_line = M.catmull(np.vstack([TAIL0 + np.array([0, -0.01, 0.03]), TAIL_PTS]), 6)
tail_r = np.interp(np.linspace(0, 1, len(tail_line)), [0, 0.08, 1], [0.03, 0.018, 0.013])
for c, r in zip(tail_line, tail_r):
    blob(c, (r, r, r))


def ear_mesh(s):
    """A cupped ear: a rounded triangle, thick at its base and thin at the tip, hollow toward the front."""
    up, side, fwd = ear_frame(s)
    base = EAR_BASE[s > 0]
    nu, nv = 14, 13
    H, W = 0.07, 0.037
    outer, inner = [], []
    for i in range(nu + 1):
        u = i / nu
        w = W * (1 - u) ** 0.85 * (1 + 0.25 * u * (1 - u))
        for j in range(nv + 1):
            v = j / nv * 2 - 1
            cup = 0.011 * (1 - v * v) * (1 - 0.7 * u)
            thick = 0.006 * (1 - u) + 0.0022
            # (The tip rounded, the outer edge a little longer than the inner.)
            hgt = H * u * (1 - 0.1 * (1 - v * v) * u) * (1 + 0.06 * v * -1)
            p = base + up * hgt + side * w * v * s - fwd * cup
            outer.append(p - fwd * thick * 0.5)
            inner.append(p + fwd * thick * 0.5)
    V = np.array(outer + inner)
    off = len(outer)
    F = []
    for i in range(nu):
        for j in range(nv):
            a, b, c, d = i * (nv + 1) + j, i * (nv + 1) + j + 1, (i + 1) * (nv + 1) + j + 1, (i + 1) * (nv + 1) + j
            F.append((a, d, c, b))
            F.append((a + off, b + off, c + off, d + off))
    for i in range(nu):
        for j in (0, nv):
            a, d = i * (nv + 1) + j, (i + 1) * (nv + 1) + j
            F.append((a, a + off, d + off, d) if j == 0 else (d, d + off, a + off, a))
    for j in range(nv):
        a, b = j, j + 1
        F.append((b, b + off, a + off, a))
        a, b = nu * (nv + 1) + j, nu * (nv + 1) + j + 1
        F.append((a, a + off, b + off, b))
    # (Sunk a little into the skull, so that the remesh joins them.)
    V = V - up * 0.012
    return M.mesh_from(f"ear{s}", V, np.array(F))


def skin_object():
    mb = bpy.data.metaballs.new("skin")
    mb.resolution = 0.004
    mb.render_resolution = 0.004
    mb.threshold = 0.6
    for c, r, turn in BLOBS:
        e = mb.elements.new(type="ELLIPSOID")
        e.co = Vector(g2b(c).tolist())
        rr = max(r)
        e.radius = rr * 1.62
        e.size_x, e.size_y, e.size_z = r[0] / rr, r[2] / rr, r[1] / rr
        e.rotation = Quaternion((math.cos(turn / 2), math.sin(turn / 2), 0, 0))
        e.stiffness = 2.2
    o = bpy.data.objects.new("skinMB", mb)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.convert(target="MESH")
    o = bpy.context.view_layer.objects.active
    o.name = "skin"
    ears = [ear_mesh(s) for s in (-1, 1)]
    bpy.ops.object.select_all(action="DESELECT")
    for e in ears:
        e.select_set(True)
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    M.apply(o, ("REMESH", {"mode": "VOXEL", "voxel_size": 0.0022}), ("SMOOTH", {"factor": 0.6, "iterations": 4}))
    return o


def lump(P, c, r, h, stretch=(1, 1, 1)):
    d = np.linalg.norm((P - np.asarray(c)) / (np.asarray(stretch) * r), axis=1)
    return h * np.exp(-d * d * 2.2)


def place_eyes(o):
    """Each eye's centre a little under the skin of the face, looking forward and a little out."""
    bvh = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get())
    EYES.clear()
    for s in (-1, 1):
        look = norm(np.array([s * 0.36, 0.06, 1.0]))
        start = np.array([s * 0.0255, 0.478, 0.33]) + look * 0.1
        loc, nrm, _, _ = bvh.ray_cast(Vector(g2b(start).tolist()), Vector(g2b(-look).tolist()))
        hit = b2g(np.array(loc))
        EYES.append((hit - look * 0.0095, look))


def eye_coords(P, e):
    c, f = e
    a = norm(np.cross(np.array([0, 1.0, 0]), f))  # across the eye (toward the nose for the right eye)
    b = np.cross(f, a)
    q = P - c
    return q @ a, q @ b, q @ f


def opening(a, b):
    """How far inside the almond of the lids a point lies (positive inside), in the eye's own plane."""
    ha, hb = 0.0142, 0.0098
    tilt = 0.12 * a / ha  # the outer corner a little higher
    bb = b - tilt * 0.003
    edge = hb * np.clip(1 - (a / ha) ** 2, 0, 1) ** 0.62
    return edge - np.abs(bb)


def sculpt(o):
    """The skin's own relief: the eyes' sockets and lids, the nose leather and its nostrils, the mouth, the whisker pads,
    the toes."""
    P, N, _ = M.mesh_arrays(o)
    Q = P.copy()
    # The lids: over the eyeball outside the almond, sunk behind it inside, a soft rim round the opening.
    for e in EYES:
        a, b, h = eye_coords(Q, e)
        rho = np.hypot(a, b)
        near = (rho < 0.032) & (h > -0.03)
        inside = opening(a, b)
        sphere = np.sqrt(np.clip(EYE_R ** 2 - rho ** 2, 0, None))
        lid = sphere + 0.0012 + 0.0016 * np.exp(-((inside / 0.0016) ** 2))
        t = smoothstep(-0.0014, 0.0014, inside)
        want = np.maximum(h, lid) * (1 - t) + np.minimum(h, sphere - 0.005) * t
        k = near * smoothstep(0.032, 0.02, rho)
        Q = Q + (e[1][None] * ((want - h) * k)[:, None])
    o_P = Q
    # The nose leather: a flat rounded triangle facing forward and down, two nostrils; the groove under it to the mouth.
    d = (o_P - NOSE) / np.array([1, 1, 1])
    tri = (np.abs(d[:, 0]) < 0.0105 - 0.75 * np.clip(-d[:, 1], 0, None) * 1.2) & (d[:, 1] > -0.011) & (d[:, 1] < 0.004) & (d[:, 2] > -0.012)
    push = np.zeros(len(o_P))
    push += np.where(tri, 0.0012, 0)
    for s in (-1, 1):
        push -= lump(o_P, NOSE + np.array([s * 0.0055, -0.0045, 0.002]), 0.0028, 0.0022, (1.3, 0.8, 1))
    push -= lump(o_P, NOSE + np.array([0, -0.014, -0.001]), 0.004, 0.0012, (0.5, 1.6, 1))
    # The mouth: an upturned line from under the nose round the whisker pads.
    for s in (-1, 1):
        for t in np.linspace(0, 1, 9):
            c = NOSE + np.array([s * (0.002 + 0.017 * t), -0.019 - 0.007 * math.sin(t * 2.4), -0.004 - 0.016 * t * t])
            push -= lump(o_P, c, 0.0022, 0.0014)
    # Whisker pads puffed, a few follicle dimples on them.
    for s in (-1, 1):
        push += lump(o_P, (s * 0.014, 0.438, 0.372), 0.012, 0.0015)
        for row in range(4):
            for k in range(4):
                c = np.array([s * (0.007 + 0.0055 * k), 0.4465 - 0.0042 * row - 0.001 * k, 0.379 - 0.003 * k])
                push -= lump(o_P, c, 0.0012, 0.00045)
    # The toes: four beans round the front of each paw.
    for (x, y, z) in [(s * 0.047, 0.016, 0.172) for s in (-1, 1)] + [(s * 0.055, 0.016, -0.172) for s in (-1, 1)]:
        for k in range(4):
            a = (k - 1.5) * 0.5
            c = np.array([x + 0.016 * math.sin(a), 0.02, z + 0.017 * math.cos(a)])
            push += lump(o_P, c, 0.0075, 0.0018)
    d = 0.0004 * fbm(o_P * 300, 2, 3)
    Q = o_P + N * (push + d)[:, None]
    Q[:, 1] = np.maximum(Q[:, 1], 0.0)
    M.set_points(o, Q)


def nose_mask(P):
    d = P - NOSE
    return ((np.abs(d[:, 0]) < 0.0115 - 0.9 * np.clip(-d[:, 1], 0, None)) & (d[:, 1] > -0.012) & (d[:, 1] < 0.005) & (d[:, 2] > -0.013)).astype(float)


def mouth_line(P):
    out = np.zeros(len(P))
    for s in (-1, 1):
        for t in np.linspace(0, 1, 9):
            c = NOSE + np.array([s * (0.002 + 0.017 * t), -0.019 - 0.007 * math.sin(t * 2.4), -0.004 - 0.016 * t * t])
            out = np.maximum(out, np.exp(-((np.linalg.norm(P - c, axis=1) / 0.0022) ** 2)))
    out = np.maximum(out, np.exp(-(((P[:, 0]) / 0.0012) ** 2 + ((P[:, 1] - (NOSE[1] - 0.0145)) / 0.004) ** 2 + ((P[:, 2] - NOSE[2]) / 0.006) ** 2)))
    return out


# ─────────────── the coat ───────────────
TAIL_LINE = M.catmull(TAIL_PTS, 12)


def along_tail(P):
    """How far along the tail (0 its root .. 1 its tip), how far from its line, and its way there, for points."""
    d = np.linalg.norm(P[:, None, :] - TAIL_LINE[None, :, :], axis=2)
    j = d.argmin(1)
    way = norm(np.gradient(TAIL_LINE, axis=0))[j]
    return j / (len(TAIL_LINE) - 1), d[np.arange(len(P)), j], way


def regions(P, N):
    """Soft masks over the skin: the head, the tail, the legs, the ears (and their insides), the belly."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    a = np.array([0, 0.35, 0.16])
    axis = norm(np.array([0, 0.47, 0.3]) - a)
    head = smoothstep(0.075, 0.115, (P - a) @ axis)
    t, dist, way = along_tail(P)
    tail = ((dist < 0.045) & (z < -0.26)).astype(float) * smoothstep(0.0, 0.04, t)
    legs = np.zeros(len(P))
    for i, (lx, ly, lz) in enumerate(LEGS):
        top = 0.19 if i < 2 else 0.2
        near = smoothstep(0.065, 0.04, np.hypot(x - lx, (z - lz) * 0.7))
        legs = np.maximum(legs, near * smoothstep(top + 0.03, top - 0.03, y))
    ears, inner = np.zeros(len(P)), np.zeros(len(P))
    for s, base in zip((-1, 1), EAR_BASE):
        up, side, fwd = ear_frame(s)
        q = P - base
        u, f = q @ up, q @ fwd
        half = 0.037 * np.clip(1 - u / 0.062, 0, 1) + 0.005
        e = smoothstep(-0.007, -0.002, u) * (u < 0.066) * smoothstep(half + 0.004, half, np.abs(q @ side)) * (np.abs(f + 0.006) < 0.014)
        ears = np.maximum(ears, e)
        inner = np.maximum(inner, e * smoothstep(-0.2, 0.3, N @ fwd))
    belly = (1 - head) * (1 - legs) * (1 - tail) * smoothstep(-0.25, -0.7, N[:, 1])
    return head, tail, legs, ears, inner, belly, t, way


def eye_ring(P):
    """For each point, how far inside the nearest eye's opening (positive inside) and how far from that eye's middle."""
    best_in, best_rho = np.full(len(P), -1.0), np.full(len(P), 1.0)
    for e in EYES:
        a, b, h = eye_coords(P, e)
        rho = np.hypot(a, b)
        near = (rho < best_rho) & (h > -0.02)
        best_in = np.where(near, opening(a, b), best_in)
        best_rho = np.where(near, rho, best_rho)
    return best_in, best_rho


def coat(P, N):
    """The fur's length where it grows, how far it lifts off the skin, and which way it runs."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    head, tail, legs, ears, inner, belly, t, way = regions(P, N)
    trunk = (1 - head) * (1 - tail) * (1 - legs) * (1 - ears)
    L = 0.019 + 0.005 * smoothstep(0.2, -0.6, N[:, 1]) + 0.011 * belly
    # The chest's ruff under the throat.
    ruff = trunk * smoothstep(0.1, 0.2, z) * smoothstep(0.0, 0.6, N[:, 2]) * smoothstep(0.42, 0.25, y)
    L = L + 0.012 * ruff
    # The head: short on the face and the crown, a ruff at the cheeks; the muzzle shortest, the nose and lids bare.
    face = head * smoothstep(0.31, 0.345, z)
    cheek = head * smoothstep(0.03, 0.06, np.abs(x)) * smoothstep(0.5, 0.44, y) * smoothstep(0.36, 0.3, z)
    Lh = 0.0085 * (1 - face) + 0.0045 * face + 0.014 * cheek
    muzzle = smoothstep(0.03, 0.012, np.linalg.norm((P - NOSE) * np.array([1, 1.2, 1]), axis=1))
    Lh = Lh * (1 - muzzle) + 0.0035 * muzzle
    inside, rho = eye_ring(P)
    Lh = np.where(rho < 0.024, np.minimum(Lh, 0.0022 + 0.012 * smoothstep(0.012, 0.024, rho)), Lh)
    Lh = np.where(inside > -0.0008, 0.0, Lh)
    Lh = np.where(nose_mask(P) > 0, 0.0, Lh)
    # (Round the nose leather the fur is shortest, so that none lies over it.)
    Lh = Lh * (0.15 + 0.85 * smoothstep(0.012, 0.021, np.linalg.norm(P - NOSE - np.array([0, -0.004, -0.004]), axis=1)))
    Lh = Lh * (1 - 0.8 * mouth_line(P))
    L = L * (1 - head) + Lh * head
    # The ears: short behind, the inside bare but for pale tufts at its base and along its front edge.
    Le = 0.0045 * (1 - inner)
    for s, base in zip((-1, 1), EAR_BASE):
        up, side, fwd = ear_frame(s)
        q = P - base
        tuft = inner * smoothstep(0.016, 0.004, q @ up)
        Le = np.maximum(Le, 0.013 * tuft)
    L = L * (1 - ears) + Le * ears
    # The legs short, shortest on the paws; the tail long and full.
    L = L * (1 - legs) + legs * (0.011 - 0.005 * smoothstep(0.05, 0.015, y))
    L = L * (1 - tail) + tail * (0.03 + 0.006 * smoothstep(0.6, 1.0, t))
    # Which way it runs: back along the body (and down the flanks), away from the nose over the head, down the legs,
    # out along the tail, up the ears.
    F = np.tile(np.array([0, -0.28, -1.0]), (len(P), 1)) + np.array([0, -0.6, 0]) * smoothstep(0.0, -0.8, N[:, 1])[:, None]
    F = F * (1 - ruff[:, None]) + np.array([0, -1.0, 0.15]) * ruff[:, None]
    radial = norm(P - (NOSE + np.array([0, 0.004, 0.006]))) + np.array([0, -0.15, -0.25])
    F = F * (1 - head[:, None]) + radial * head[:, None]
    F = F * (1 - legs[:, None]) + np.array([0, -1.0, -0.12]) * legs[:, None]
    F = F * (1 - tail[:, None]) + way * tail[:, None]
    ear_up = np.zeros_like(P)
    for s in (-1, 1):
        ear_up += ear_frame(s)[0][None] * (x * s > 0)[:, None]
    F = F * (1 - ears[:, None]) + ear_up * ears[:, None]
    lift = 0.22 + 0.16 * belly + 0.2 * ruff + 0.12 * cheek + 0.3 * tail - 0.08 * legs + 0.5 * inner - 0.08 * head
    return L, lift, F


def pattern(P, N):
    """A ginger mackerel tabby's coat (sRGB): darker stripes down the flanks and round the legs and the tail, a line
    along the spine, the forehead's lines and the cheeks', cream under the chin, down the chest and belly and on the
    toes, a pink nose leather and pink inside the ears."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    head, tail, legs, ears, inner, belly, t, way = regions(P, N)
    trunk = (1 - head) * (1 - tail) * (1 - legs)
    wob = fbm(P * 14, 3, 7)
    base = np.array([0.87, 0.53, 0.25])
    pale = np.array([0.95, 0.69, 0.42])
    dark = np.array([0.66, 0.31, 0.11])
    cream = np.array([0.99, 0.91, 0.78])
    # The ground colour itself: deeper along the back, paler down the sides.
    top = smoothstep(-0.2, 0.8, N[:, 1])
    c = pale[None] * (1 - top[:, None]) + base[None] * top[:, None]
    stripe = np.zeros(len(P))
    # Flanks: stripes running down from the spine and a little back, broken here and there.
    phase = z / 0.052 + (0.42 - y) * 3.2 + 0.9 * wob
    band = smoothstep(0.35, 0.8, 0.5 + 0.5 * np.sin(2 * np.pi * phase)) * (0.55 + 0.45 * smoothstep(-0.3, 0.3, fbm(P * 30, 2, 9)))
    stripe = np.maximum(stripe, trunk * band * smoothstep(-0.45, 0.25, N[:, 1]))
    spine = trunk * smoothstep(0.018, 0.006, np.abs(x)) * smoothstep(0.6, 0.9, N[:, 1])
    stripe = np.maximum(stripe, spine * 0.9)
    # Legs: rings, fainter inside.
    ring = smoothstep(0.45, 0.85, 0.5 + 0.5 * np.sin(2 * np.pi * (y / 0.038 + 0.6 * wob)))
    outside = smoothstep(-0.3, 0.5, N[:, 0] * np.sign(x + 1e-9))
    stripe = np.maximum(stripe, legs * ring * (0.35 + 0.55 * outside) * smoothstep(0.03, 0.06, y))
    # Tail: broad rings, a dark tip.
    tr = smoothstep(0.3, 0.75, 0.5 + 0.5 * np.sin(2 * np.pi * (t * 8.5 + 0.2 * wob)))
    stripe = np.maximum(stripe, tail * np.maximum(tr * 0.95, smoothstep(0.88, 0.97, t)))
    # The head: fine lines up the forehead between the ears (the M), two lines from each eye's outer corner back over
    # the cheek, rings round the neck.
    fore = head * smoothstep(0.5, 0.515, y) * smoothstep(0.03, 0.01, np.abs(x)) * smoothstep(0.36, 0.3, z)
    lines = smoothstep(0.55, 0.85, 0.5 + 0.5 * np.cos(2 * np.pi * x / 0.013))
    stripe = np.maximum(stripe, fore * lines)
    crown = head * smoothstep(0.51, 0.53, y) * smoothstep(0.3, 0.27, z) * smoothstep(0.04, 0.02, np.abs(x))
    stripe = np.maximum(stripe, crown * smoothstep(0.5, 0.8, 0.5 + 0.5 * np.cos(2 * np.pi * x / 0.016)))
    for s in (-1, 1):
        for dy, dz in ((0.0, 0.0), (-0.017, 0.004)):
            c0 = np.array([s * 0.045, 0.476 + dy, 0.335 + dz])
            c1 = np.array([s * 0.068, 0.462 + dy, 0.295 + dz])
            seg = c1 - c0
            u = np.clip(((P - c0) @ seg) / (seg @ seg), 0, 1)
            dist = np.linalg.norm(P - (c0 + u[:, None] * seg), axis=1)
            stripe = np.maximum(stripe, head * smoothstep(0.0042, 0.0018, dist) * (1 - 0.5 * u))
    neck = smoothstep(0.0, 0.5, head) * smoothstep(1.0, 0.5, head)
    stripe = np.maximum(stripe, neck * smoothstep(0.5, 0.85, 0.5 + 0.5 * np.sin(2 * np.pi * (z / 0.04 + y / 0.05 + wob * 0.5))) * smoothstep(-0.2, 0.4, N[:, 1]))
    c = c * (1 - stripe[:, None]) + dark[None] * stripe[:, None]
    # Cream: the chin, the throat, the chest and belly, the muzzle and the whisker pads, the toes; a pale ring round each eye.
    muzzle = smoothstep(0.028, 0.016, np.linalg.norm((P - (NOSE + np.array([0, -0.014, -0.012]))) * np.array([0.8, 1.2, 1]), axis=1))
    throat = smoothstep(0.2, 0.26, z) * smoothstep(0.43, 0.36, y) * smoothstep(-0.1, -0.5, N[:, 1] - 0.3 * N[:, 2]) * (1 - legs)
    chest = trunk * smoothstep(0.17, 0.24, z) * smoothstep(0.32, 0.22, y) * smoothstep(0.3, 0.8, N[:, 2])
    under = trunk * smoothstep(-0.45, -0.85, N[:, 1]) * smoothstep(0.06, 0.03, np.abs(x))
    toes = legs * smoothstep(0.035, 0.018, y)
    inside, rho = eye_ring(P)
    spect = head * smoothstep(-0.006, -0.0025, inside) * smoothstep(0.0, -0.0015, inside) * (rho < 0.026)
    cr = np.clip(np.maximum.reduce([muzzle, throat * 0.95, chest * 0.85, under * 0.8, toes * 0.9, spect * 0.6]), 0, 1)
    c = c * (1 - cr[:, None]) + cream[None] * cr[:, None]
    # The lids' dark rim; the nose leather; the mouth; the ears' pink inside.
    rim = head * smoothstep(-0.0026, -0.0006, inside) * (rho < 0.026)
    c = c * (1 - rim[:, None]) + np.array([0.16, 0.08, 0.05])[None] * rim[:, None]
    nm = nose_mask(P)
    c = c * (1 - nm[:, None]) + np.array([0.86, 0.5, 0.46])[None] * nm[:, None]
    ml = mouth_line(P)
    c = c * (1 - ml[:, None] * 0.85) + np.array([0.3, 0.14, 0.1])[None] * ml[:, None] * 0.85
    c = c * (1 - inner[:, None] * 0.9) + np.array([0.93, 0.62, 0.58])[None] * inner[:, None] * 0.9
    return np.clip(c, 0, 1), inner


def make_coat(skin):
    P, N, T = M.mesh_arrays(skin)
    bvh = BVHTree.FromObject(skin, bpy.context.evaluated_depsgraph_get())
    roots, normals = M.sample_surface(P, N, T, int(STRANDS * 1.25))
    L, lift, F = coat(roots, normals)
    keep = L > 0.0018
    roots, normals, L, lift, F = roots[keep][:STRANDS], normals[keep][:STRANDS], L[keep][:STRANDS], lift[keep][:STRANDS], F[keep][:STRANDS]
    n = len(roots)
    L = L * RNG.uniform(0.75, 1.15, n)
    tang = norm(F - normals * (F * normals).sum(1)[:, None])
    jitter = RNG.normal(0, 0.18, (n, 3))
    tang = norm(tang + jitter - normals * (jitter * normals).sum(1)[:, None])
    lift = lift + RNG.normal(0, 0.08, n)
    d = norm(tang * np.cos(lift)[:, None] + normals * np.sin(lift)[:, None])
    S = 4
    pts = np.zeros((n, S + 1, 3))
    pts[:, 0] = roots - normals * 0.0006
    for k in range(1, S + 1):
        # (Each hair lies down a little more toward its tip, and wanders.)
        d = norm(d + tang * 0.22 - normals * 0.04 + RNG.normal(0, 0.06, d.shape))
        pts[:, k] = pts[:, k - 1] + d * (L / S)[:, None]
    for i in range(n):
        for k in (2, 4):
            q = Vector(g2b(pts[i, k]).tolist())
            loc, nrm, _, _ = bvh.find_nearest(q)
            if loc is None:
                continue
            off = (q - loc).dot(nrm)
            gap = 0.0004 * k
            if off < gap:
                q = q + nrm * (gap - off)
                pts[i, k] = b2g(np.array(q))
                if k == 2:
                    pts[i, 1] = (pts[i, 0] + pts[i, 2]) / 2
                else:
                    pts[i, 3] = (pts[i, 2] + pts[i, 4]) / 2
    f = np.linspace(0, 1, S + 1)
    seg = np.gradient(pts, axis=1)
    side = norm(np.cross(seg, normals[:, None, :]))
    width = (0.00062 * (1 - 0.7 * f))[None, :, None]
    V = np.stack([pts - side * width, pts + side * width], 2).reshape(-1, 3)
    base = (np.arange(n) * (S + 1) * 2)[:, None] + np.arange(S)[None, :] * 2
    Fq = np.stack([base, base + 1, base + 3, base + 2], -1).reshape(-1, 4)
    me = bpy.data.meshes.new("coat")
    me.vertices.add(len(V))
    me.vertices.foreach_set("co", g2b(V).reshape(-1).astype(np.float32))
    me.loops.add(len(Fq) * 4)
    me.loops.foreach_set("vertex_index", Fq.reshape(-1).astype(np.int32))
    me.polygons.add(len(Fq))
    me.polygons.foreach_set("loop_start", (np.arange(len(Fq)) * 4).astype(np.int32))
    me.polygons.foreach_set("loop_total", np.full(len(Fq), 4, dtype=np.int32))
    me.update(calc_edges=True)
    o = bpy.data.objects.new("coat", me)
    bpy.context.scene.collection.objects.link(o)
    # Colours: the coat's pattern where each hair grows, every hair a little its own, darker at the root, paler at the tip.
    col, inner = pattern(roots, normals)
    col = col * RNG.uniform(0.93, 1.06, (n, 1))
    tuft = (inner > 0.5)[:, None]
    col = np.where(tuft, np.array([0.97, 0.92, 0.84])[None] * RNG.uniform(0.92, 1.04, (n, 1)), col)
    shade = (0.86 + 0.2 * f ** 0.8)[None, :, None]
    c = np.clip(col[:, None, :] * shade, 0, 1)
    c = np.repeat(c[:, :, None, :], 2, 2).reshape(-1, 3)
    M.paint_vertices(o, M.srgb_lin(c))
    print("COAT", n, "strands", len(Fq) * 2, "triangles")
    return o, L


def colour_skin(skin):
    P, N, _ = M.mesh_arrays(skin)
    col, _ = pattern(P, N)
    M.paint_vertices(skin, M.srgb_lin(col * 0.9))


def eyeballs():
    """The eyes: a ball each, looking out through its lids, its picture laid on from the front."""
    out = []
    for c, f in EYES:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=18, radius=EYE_R)
        eo = bpy.context.active_object
        P, N, T = M.mesh_arrays(eo)
        bpy.data.objects.remove(eo)
        a = norm(np.cross(np.array([0, 1.0, 0]), f))
        b = np.cross(f, a)
        # (The ball's own z toward its look; the cornea bulging a little in front.)
        R = np.stack([a, b, f], 1)
        front = smoothstep(0.55, 0.95, P[:, 2] / EYE_R)
        Q = P * (1 + 0.06 * front)[:, None]
        U = np.stack([0.5 + P[:, 0] / (2 * EYE_R) * 0.98, 0.5 + P[:, 1] / (2 * EYE_R) * 0.98], 1)
        out.append((Q @ R.T + c, N @ R.T, T, U))
    return out


def whiskers():
    """Stiff white whiskers in four rows on each whisker pad, a few over each eye and on the cheeks: thin tapering
    tubes, curving out, forward and down."""
    V, F = [], []
    sides, S = 5, 10

    def tube(root, d0, bend, length, r0):
        pts, d = [root], norm(d0)
        for k in range(S):
            d = norm(d + bend * (length / S) * 6)
            pts.append(pts[-1] + d * length / S)
        pts = np.array(pts)
        t = norm(np.gradient(pts, axis=0))
        a = norm(np.cross(t, np.array([0, 1.0, 0.2])))
        b = np.cross(t, a)
        base = len(V)
        for i, p in enumerate(pts):
            r = r0 * (1 - 0.85 * i / S) + 0.00008
            for k in range(sides):
                ang = 2 * math.pi * k / sides
                V.append(p + r * (a[i] * math.cos(ang) + b[i] * math.sin(ang)))
        for i in range(S):
            for k in range(sides):
                k2 = (k + 1) % sides
                F.append((base + i * sides + k, base + i * sides + k2, base + (i + 1) * sides + k2, base + (i + 1) * sides + k))

    for s in (-1, 1):
        for row in range(4):
            for k in range(4):
                root = np.array([s * (0.007 + 0.0055 * k), 0.4465 - 0.0042 * row - 0.001 * k, 0.379 - 0.003 * k])
                spread = (row - 1.5) * 0.22 + RNG.normal(0, 0.05)
                d0 = np.array([s * 1.0, 0.2 - spread, 0.55 - 0.1 * k])
                long = 0.07 + 0.025 * (1 - abs(row - 1.2) / 2) + RNG.uniform(-0.008, 0.008) - 0.006 * k
                tube(root, d0, np.array([0, -0.5, -0.35]), long, 0.0007)
        for k in range(3):
            root = np.array([s * (0.018 + 0.006 * k), 0.494 + 0.002 * k, 0.348 - 0.004 * k])
            tube(root, np.array([s * 0.5, 1.0, 0.45]), np.array([s * 0.4, -0.3, -0.5]), 0.035 + 0.006 * k, 0.00045)
        for k in range(2):
            root = np.array([s * 0.055, 0.447 - 0.006 * k, 0.318])
            tube(root, np.array([s * 1.0, 0.1, -0.3]), np.array([0, -0.4, -0.5]), 0.032, 0.0004)
    return np.array(V), np.array(F)


# ─────────────── the shell the game draws ───────────────


def make_shell(skin, tris):
    """The skin swollen by its fur (as far as the hairs stand off it), thinned to about `tris` triangles."""
    sh = skin.copy()
    sh.data = skin.data.copy()
    bpy.context.scene.collection.objects.link(sh)
    sh.name = "shell"
    P, N, _ = M.mesh_arrays(sh)
    L, lift, _ = coat(P, N)
    off = np.minimum(L, 0.034) * (0.34 + 0.3 * np.clip(lift - 0.2, 0, 1)) + 0.0006
    # (Smoothed a little over the skin, so the swelling has no steps where the fur's length changes.)
    M.set_points(sh, P + N * off[:, None])
    M.apply(sh, ("SMOOTH", {"factor": 0.5, "iterations": 3}))
    Q, _, _ = M.mesh_arrays(sh)
    Q[:, 1] = np.maximum(Q[:, 1], 0.0)
    M.set_points(sh, Q)
    n = len(sh.data.polygons)
    M.apply(sh, ("DECIMATE", {"ratio": min(1.0, tris / max(1, 2 * n))}), ("TRIANGULATE", {}))
    sh.data.polygons.foreach_set("use_smooth", [True] * len(sh.data.polygons))
    print("SHELL", n, "->", len(sh.data.polygons))
    return sh


def unwrap(o):
    """The picture's layout, worked out on a smoothed copy (the thinned shell's facets would cut it into crumbs) and
    given back to the shell, the same vertices in the same order."""
    proxy = o.copy()
    proxy.data = o.data.copy()
    bpy.context.scene.collection.objects.link(proxy)
    M.apply(proxy, ("SMOOTH", {"factor": 1.0, "iterations": 12}))
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = proxy
    proxy.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.003, area_weight=1.0)
    bpy.ops.uv.pack_islands(margin=0.003, rotate=True)
    bpy.ops.object.mode_set(mode="OBJECT")
    uv = np.empty(len(proxy.data.loops) * 2)
    proxy.data.uv_layers.active.data.foreach_get("uv", uv)
    if not o.data.uv_layers:
        o.data.uv_layers.new(name="UVMap")
    o.data.uv_layers.active.data.foreach_set("uv", uv)
    bpy.data.objects.remove(proxy)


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
    b.cage_extrusion = 0.012
    b.max_ray_distance = 0.03
    b.margin = 8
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


def eye_picture(size=256):
    """The iris (sRGB, rows from the bottom as Blender keeps them): green round the rim warming to gold at the pupil,
    fine fibres running out from it, a dark ring at its edge, a slit pupil open for the evening, the white beyond."""
    v, u = np.mgrid[0:size, 0:size]
    x = (u + 0.5) / size - 0.5
    y = (v + 0.5) / size - 0.5
    r = np.hypot(x, y)
    ang = np.arctan2(y, x)
    k = np.clip(r / 0.4, 0, 1)
    gold, green, olive = np.array([0.86, 0.66, 0.2]), np.array([0.5, 0.66, 0.22]), np.array([0.33, 0.44, 0.13])
    c = gold * (1 - smoothstep(0.15, 0.55, k))[..., None] + green * (smoothstep(0.15, 0.55, k) - smoothstep(0.75, 1.0, k))[..., None] + olive * smoothstep(0.75, 1.0, k)[..., None]
    rng = np.random.default_rng(3)
    fib = np.zeros_like(r)
    for f, a in zip(rng.uniform(20, 70, 6), rng.uniform(0.04, 0.1, 6)):
        fib += a * np.sin(ang * f + rng.uniform(0, 6) + 6 * r)
    c = c * (1 + fib)[..., None] * (0.85 + 0.15 * np.cos(r * 90))[..., None]
    ring = smoothstep(0.34, 0.405, r)
    c = c * (1 - ring[..., None] * 0.8)
    white = smoothstep(0.405, 0.415, r)
    c = c * (1 - white[..., None]) + np.array([0.78, 0.74, 0.6]) * white[..., None]
    pupil = smoothstep(1.06, 0.96, np.hypot(x / 0.065, y / 0.31))
    c = c * (1 - pupil[..., None]) + np.array([0.012, 0.01, 0.01]) * pupil[..., None]
    return np.clip(c, 0, 1)


BONE_AT = {}


def joints():
    BONE_AT.update({"root": (0, 0, 0), "torso": (0, 0, 0), "chest": tuple(CHEST), "head": tuple(HEAD)})
    BONE_AT["eyes"] = tuple(((EYES[0][0] + EYES[1][0]) / 2) * np.array([0, 1, 1]))
    for i, base in enumerate(EAR_BASE):
        BONE_AT[f"ear{i}"] = tuple(base)
    for i, leg in enumerate(LEGS):
        BONE_AT[f"leg{i}"] = tuple(leg)
    for k in range(7):
        BONE_AT[f"tail{k}"] = tuple(TAIL[k][0])


def weights(P, N):
    """The two joints that move each vertex of the shell, and the first one's weight."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    n = len(P)
    W = np.zeros((n, len(BONES)))
    a = np.array([0, 0.35, 0.16])
    axis = norm(np.array([0, 0.47, 0.3]) - a)
    head = smoothstep(0.06, 0.1, (P - a) @ axis)
    for i, (s, base) in enumerate(zip((-1, 1), EAR_BASE)):
        up, side, fwd = ear_frame(s)
        q = P - base
        u = q @ up
        half = 0.037 * np.clip(1 - u / 0.062, 0, 1) + 0.012
        ear = smoothstep(-0.008, 0.0, u) * smoothstep(half + 0.006, half, np.abs(q @ side)) * smoothstep(0.03, 0.02, np.abs(q @ fwd)) * head
        W[:, BI[f"ear{i}"]] = ear
        head = head * (1 - ear)
    W[:, BI["head"]] = head
    rest = 1 - W.sum(1)
    t, dist, _ = along_tail(P)
    tail = ((dist < 0.055) & (z < -0.24)).astype(float) * smoothstep(0.0, 0.035, t)
    seg = np.clip(t * 7, 0, 6.999)
    k = np.floor(seg).astype(int)
    f = seg - k
    for j in range(7):
        here = (k == j)
        # (Each joint's piece of the tail its own, blended with the one before over the first third of it.)
        w_here = np.where(here, np.where(j > 0, smoothstep(0.0, 0.35, f) * 0.5 + 0.5, 1.0), 0.0)
        W[:, BI[f"tail{j}"]] += tail * rest * w_here
        if j > 0:
            W[:, BI[f"tail{j - 1}"]] += tail * rest * np.where(here, 1 - w_here, 0)
    rest = 1 - W.sum(1)
    for i, (lx, ly, lz) in enumerate(LEGS):
        top = 0.19 if i < 2 else 0.215
        near = smoothstep(0.075, 0.05, np.hypot(x - lx, (z - lz) * 0.75)) * (x * lx > 0)
        W[:, BI[f"leg{i}"]] = near * smoothstep(top + 0.035, top - 0.035, y) * rest
    W[:, BI["chest"]] = np.clip(1 - W.sum(1), 0, 1)
    order = np.argsort(-W, 1)
    j0, j1 = order[:, 0], order[:, 1]
    w0, w1 = W[np.arange(n), j0], W[np.arange(n), j1]
    tot = np.maximum(w0 + w1, 1e-9)
    return np.stack([j0, j1], 1), w0 / tot


def rigid(n, bone):
    return np.tile(np.array([BI[bone], BI[bone]]), (n, 1)), np.ones(n)


def write(path, shell, picture, eyes, eye_pic, whisk):
    """The GLB: the shell (its vertices split where its picture's pieces meet), the eyes, the whiskers."""
    P, N, U, T, _ = M.split_by_uv(shell)
    J, Wt = weights(P, N)
    prims = {"tex:cat": {"P": P, "N": N, "U": np.stack([U[:, 0], 1 - U[:, 1]], 1), "J": J, "W": Wt, "A": np.ones(len(P)), "C0": M.sample(picture, U), "T": T}}
    if eyes is not None:
        EP = np.concatenate([e[0] for e in eyes])
        EN = np.concatenate([e[1] for e in eyes])
        EU = np.concatenate([e[3] for e in eyes])
        ET = np.concatenate([eyes[0][2], eyes[1][2] + len(eyes[0][0])])
        j, w = rigid(len(EP), "eyes")
        prims["eye"] = {"P": EP, "N": EN, "U": np.stack([EU[:, 0], 1 - EU[:, 1]], 1), "J": j, "W": w, "A": np.ones(len(EP)), "C0": M.sample(eye_pic, EU), "T": ET}
    if whisk is not None:
        WV, WF = whisk
        WN, WT = tri(WV, WF)
        j, w = rigid(len(WV), "head")
        prims["whisker"] = {"P": WV, "N": WN, "U": np.zeros((len(WV), 2)), "J": j, "W": w, "A": np.ones(len(WV)), "C0": np.full((len(WV), 3), 0.95), "T": WT}
    extras = {"bones": BONES, "joints": {k: [round(float(c), 4) for c in v] for k, v in BONE_AT.items()}}
    size = M.write_glb(path, prims, extras)
    print(f"DONE {os.path.basename(path)}: {size} bytes, {sum(len(d['T']) for d in prims.values())} triangles")


def tri(V, F):
    F = np.asarray(F)
    T = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])
    N = np.zeros_like(V)
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    for k in range(3):
        np.add.at(N, T[:, k], fn)
    return norm(N), T


if __name__ == "__main__":
    reset()
    skin = skin_object()
    place_eyes(skin)
    sculpt(skin)
    skin.data.polygons.foreach_set("use_smooth", [True] * len(skin.data.polygons))
    skin.data.materials.append(M.material("skinm", (0.55, 0.28, 0.1), rough=0.7))
    print("SKIN", len(skin.data.vertices), "verts")
    if STAGE == "skin":
        eyes = []
        for c, f in EYES:
            bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=EYE_R, location=Vector(g2b(c).tolist()))
            eo = bpy.context.active_object
            eo.data.materials.append(M.material("eyem", (0.3, 0.5, 0.1), rough=0.2))
            eyes.append(eo)
        objs = [skin, *eyes]
        M.preview(os.path.join(WORK, "skin.png"), objs, eye=(0.9, 0.7, 1.3), look=(0, 0.3, 0.0), samples=12)
        M.preview(os.path.join(WORK, "skin-side.png"), objs, eye=(1.8, 0.4, 0.0), look=(0, 0.35, 0.0), samples=12)
        M.preview(os.path.join(WORK, "skin-face.png"), objs, eye=(0.12, 0.5, 0.75), look=(0, 0.46, 0.3), samples=12)
        sys.exit(0)
    coat_o, Lstrand = make_coat(skin)
    coat_o.data.materials.append(M.material("coatm", attr="col", rough=0.6))
    colour_skin(skin)
    vm = M.material("vcol", attr="col", rough=0.7)
    skin.data.materials.clear()
    skin.data.materials.append(vm)
    if STAGE == "fur":
        eo = []
        for P, N, T, U in eyeballs():
            ob = M.mesh_from("eyeP", P, np.concatenate([T, T[:, :1]], 1))
            ob.data.materials.append(M.material("eyem", (0.35, 0.45, 0.08), rough=0.1))
            eo.append(ob)
        WV, WF = whiskers()
        wo = M.mesh_from("whisk", WV, np.array(WF))
        wo.data.materials.append(M.material("whm", (0.95, 0.95, 0.92), rough=0.4))
        objs = [skin, coat_o, *eo, wo]
        M.preview(os.path.join(WORK, "fur.png"), objs, eye=(0.9, 0.7, 1.3), look=(0, 0.3, 0.0), samples=16)
        M.preview(os.path.join(WORK, "fur-face.png"), objs, eye=(0.16, 0.52, 0.72), look=(0, 0.46, 0.3), samples=16)
        M.preview(os.path.join(WORK, "fur-side.png"), objs, eye=(1.8, 0.4, 0.0), look=(0, 0.35, 0.0), samples=16)
        sys.exit(0)
    eyes = eyeballs()
    whisk = whiskers()
    joints()
    shell = make_shell(skin, TRIS)
    unwrap(shell)
    bm = bpy.data.materials.new("bakem")
    bm.use_nodes = True
    node = bm.node_tree.nodes.new("ShaderNodeTexImage")
    node.name = "bake"
    shell.data.materials.clear()
    shell.data.materials.append(bm)
    highs = [skin, coat_o]
    big = TEX * int(os.environ.get("CAT_OVER", "2"))
    col, nrm, ao = M.new_image("col", big), M.new_image("nrm", big, True), M.new_image("ao", big, True)
    import time

    t0 = time.time()
    bake(shell, highs, col, "COLOR", 4)
    bake(shell, highs, nrm, "NORMAL", 4)
    print("TIME colour and relief", round(time.time() - t0))
    bake(shell, highs, ao, "AO", SAMPLES)
    print("TIME shade", round(time.time() - t0))
    C, Nm, A = M.pixels(col), M.pixels(nrm), M.pixels(ao)
    while C.shape[0] > TEX:
        C, Nm, A = [(a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) / 4 for a in (C, Nm, A)]
    # The colour (sRGB, as the picture holds it) with the shade the hairs throw on one another in it.
    final = np.clip(C[..., :3] * (0.5 + 0.5 * A[..., :1]), 0, 1)
    tex = os.path.join(WORK, "tex")
    os.makedirs(tex, exist_ok=True)
    M.save_png(final, os.path.join(tex, "cat.png"), data=True)
    M.save_png(Nm[..., :3], os.path.join(tex, "cat_n.png"), data=True)
    pic = eye_picture()
    M.save_png(pic, os.path.join(tex, "cat_eye.png"), data=True)
    write(os.path.join(OUT, "cat.glb"), shell, final, eyes, pic, whisk)
    # A lighter copy for where the processor draws: the shell thinned further, the same picture, no whiskers' tubes.
    light = shell.copy()
    light.data = shell.data.copy()
    bpy.context.scene.collection.objects.link(light)
    M.apply(light, ("DECIMATE", {"ratio": int(os.environ.get("CAT_LIGHT", "7000")) / len(light.data.polygons)}), ("TRIANGULATE", {}))
    write(os.path.join(OUT, "catl.glb"), light, final, eyes, pic, whisk)
    if os.environ.get("PREVIEW"):
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, "cat.blend"))
