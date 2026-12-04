"""
The weapons of 시대 전쟁 (w<era><kind>.glb) and what flies (s<name>.glb), made as machine.py makes the field gun, the
tank and the turrets (see ../README.md): the game's shape modelled at full detail, the smallest things (stitches, a
grip's cord, rivets, a jacket's holes, rail slots) for the pictures only, procedural materials (ash, walnut and yew
with their grain, forged steel polished along its length and bright at its edges, blued and browned gun steel, leather
with its pores, knapped flint with its ripples and cortex, horn, bone, linen, polymer, brass) baked by Cycles into one
picture for the weapons (`arms`) and one for what flies (`shots`): colour with its shade, relief, roughness (green) and
metal (blue). What takes the side's colour (the spear's streamer, the kite shield's face, the lance's stripe and its
vamplate) is baked pale and goes in its own primitive, `tint:<picture>`, which the game tints with the side's colour.

Every weapon is in the frame of the game's pivot that holds it (`soldier` in models.ts), as the first round's were:
its grip where the fist closes (at the pivot), its length along +y, its muzzle where the game puts the flash.

All original designs: a knotted club with a pecked stone head lashed on with rawhide and set with flint; a braided
sling with its leather cradle and stone; a spear of ash with a knapped flint leaf lashed with sinew and a streamer;
a sword (wheel pommel, cord-wrapped grip, cross-guard, a fullered blade) and a kite shield (planks under painted
leather, an iron edging, a boss, a gilt cross, straps behind); a yew longbow (sapwood back, heartwood belly, horn nocks,
a twisted string with its serving, a leather grip); a lance of ash with a painted spiral stripe, a vamplate, a grip and
a steel head on langets; a flintlock musket (walnut stock, browned barrel, the lock with its cock, flint, frizzen and
pan, brass furniture, a ramrod; the fusilier's socket bayonet); a rifle (polymer furniture, a railed receiver, a small
sight, a curved magazine, a flash hider); a belt-fed machine gun (a riveted receiver, a perforated jacket, a carrying
handle, a folded bipod, a walnut stock, its belt of rounds). What flies: an arrow, a sling stone, a cannonball, a shell,
a bomb.

    blender -b --python weapon.py -- <out dir> <work dir> [arms|shots ...]

writes the GLBs into <out dir> and <work dir>/tex/arms(_n,_m).png, shots(_n,_m).png (webp.py makes them WebP).
`MACHINE_TEX` sets the weapons' picture size (2048; what flies, half), `BAKE_SAMPLES` the shade's samples (24).
"""
import math, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import machine as M
from machine import Piece  # noqa
from lib import Shape, lathe, loft, tube, box, ellipsoid, slab, rot, at, norm, fbm, catmull, reset  # noqa
from turret import rock, ring, helix  # noqa

WHICH = M.ARGV[2:] or ["arms", "shots"]
# Small things: finer patterns, narrower worn edges and dark corners, a shorter shade; laid out piece by piece.
M.DETAIL, M.EDGE, M.CREVICE, M.AO_REACH = 3.0, 0.0025, 0.03, 0.07
M.UV_PIECES, M.UV_ANGLE, M.UV_GAP, M.UV_CELL = True, 66, 3, 0.3


# ─────────────── shapes ───────────────
def sweep(path, polys, up=(1, 0, 0), caps=True):
    """A solid through cross-sections: polys[i] is a polygon (p, q) laid at path[i] in its frame (p along `up` made
    square to the path, q across); every polygon has as many points. Ends closed flat."""
    C = np.asarray(path, dtype=np.float64)
    m, n = len(C), len(polys[0])
    verts, faces = [], []
    for i in range(m):
        t = norm(C[min(i + 1, m - 1)] - C[max(i - 1, 0)])
        ref = np.asarray(up, dtype=np.float64)
        u = ref - np.dot(ref, t) * t
        if np.linalg.norm(u) < 1e-6:
            u = np.array([0, 0, 1.0]) - t[2] * t
        u = norm(u)
        v = np.cross(t, u)
        for p, q in polys[i]:
            verts.append(C[i] + p * u + q * v)
    for i in range(m - 1):
        for j in range(n):
            j2 = (j + 1) % n
            faces.append((i * n + j, i * n + j2, (i + 1) * n + j2, (i + 1) * n + j))
    if caps:
        for i in (0, m - 1):
            c = len(verts)
            verts.append(np.mean([verts[i * n + j] for j in range(n)], axis=0))
            for j in range(n):
                faces.append((c, i * n + j, i * n + (j + 1) % n))
    return Shape(np.array(verts), faces, "paint")


def rrect(w, h, r, k=3):
    """A rounded rectangle's outline (half sizes w along p, h along q, corners of radius r)."""
    out = []
    r = min(r, w * 0.99, h * 0.99)
    for cx, cy, a0 in ((w - r, h - r, 0), (-w + r, h - r, 90), (-w + r, -h + r, 180), (w - r, -h + r, 270)):
        for i in range(k + 1):
            a = math.radians(a0 + 90 * i / k)
            out.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return out


def plate(outline, thick, bend=lambda x, y: 0.0, rings=8, centre=None, front=True, back=True, edge=True):
    """A flat outline (x, y) made a solid of that thickness along z, in rings so that it can bend (z += bend(x, y));
    without its front (+z), back or edge where another part covers it."""
    O = np.asarray(outline, dtype=np.float64)
    c = np.asarray(centre if centre is not None else O.mean(0))
    n = len(O)
    verts, faces = [], []

    def at_(k, j, side):
        return k * n + j + side * (rings * n + 1)

    for side, z0 in ((0, thick / 2), (1, -thick / 2)):
        for k in range(rings):
            s = 1 - k / rings
            for x, y in c + (O - c) * s:
                verts.append((x, y, z0 + bend(x, y)))
        verts.append((c[0], c[1], z0 + bend(c[0], c[1])))
    for side in [s for s, keep in ((0, front), (1, back)) if keep]:
        for k in range(rings - 1):
            for j in range(n):
                j2 = (j + 1) % n
                faces.append((at_(k, j, side), at_(k, j2, side), at_(k + 1, j2, side), at_(k + 1, j, side)))
        cc = rings * n + side * (rings * n + 1)
        for j in range(n):
            faces.append((at_(rings - 1, j, side), at_(rings - 1, (j + 1) % n, side), cc))
    for j in range(n if edge else 0):
        j2 = (j + 1) % n
        faces.append((at_(0, j, 0), at_(0, j2, 0), at_(0, j2, 1), at_(0, j, 1)))
    used = sorted({i for f in faces for i in f})
    remap = {v: i for i, v in enumerate(used)}
    return Shape(np.array(verts)[used], [tuple(remap[i] for i in f) for f in faces], "paint")


def facing(piece, direction):
    """An open surface's faces turned to face `direction` (game frame) on the whole."""
    import bmesh
    from lib import g2b
    me = piece.part.obj.data
    d = g2b(np.asarray(direction, dtype=np.float64))
    n = np.array([p.normal for p in me.polygons])
    if (n @ d).mean() < 0:
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        me.update()
    return piece


def resample(outline, step):
    """An outline (closed) with points about `step` apart."""
    O = np.asarray(outline, dtype=np.float64)
    out = []
    for i in range(len(O)):
        a, b = O[i], O[(i + 1) % len(O)]
        k = max(1, int(np.linalg.norm(b - a) / step))
        for t in range(k):
            out.append(a + (b - a) * t / k)
    return np.array(out)


def strap_helix(y0, y1, radius, turns, width, thick, cx=0.0, cz=0.0, phase=0.0, n=None):
    """A strap wound round the y axis (at x=cx, z=cz) from y0 to y1, `radius(y)` the surface under it."""
    n = n or int(turns * 28) + 2
    secs = []
    for i in range(n):
        t = i / (n - 1)
        y = y0 + (y1 - y0) * t
        a = phase + 2 * math.pi * turns * t
        r = radius(y) + thick / 2
        d = np.array([math.cos(a), 0, math.sin(a)])
        secs.append({"c": (cx + r * d[0], y, cz + r * d[2]), "a": thick / 2, "b": width / 2, "p": 3.0, "u": tuple(d)})
    return loft(secs, n=8, paint="paint", caps=(True, True), cap_len=0.0005)


def knobbly(shape, seed, amount, axis_x=0.0, axis_z=0.0, knots=()):
    """A turned shape pushed in and out from its axis: noise, and knots (y, angle, size)."""
    v = shape.v
    d = np.stack([v[:, 0] - axis_x, np.zeros(len(v)), v[:, 2] - axis_z], 1)
    r = np.linalg.norm(d, axis=1)
    dirn = d / np.maximum(r, 1e-9)[:, None]
    k = amount * fbm(v * np.array([30, 9, 30]), 3, seed)
    ang = np.arctan2(v[:, 2] - axis_z, v[:, 0] - axis_x)
    for y, a, s in knots:
        da = np.angle(np.exp(1j * (ang - a)))
        k += s * np.exp(-((v[:, 1] - y) / (s * 2.2)) ** 2 - (da / 0.7) ** 2)
    shape.v = v + dirn * (k * (r > 1e-6))[:, None]
    return shape


def dense_lathe(outline, n, kind, step=0.01, **kw):
    """A lathe with its outline resampled every `step` (to be pushed about afterwards)."""
    O = np.asarray(outline, dtype=np.float64)
    pts = [O[0]]
    for a, b in zip(O[:-1], O[1:]):
        k = max(1, int(abs(b[1] - a[1]) / step))
        for t in range(1, k + 1):
            pts.append(a + (b - a) * t / k)
    return lathe([tuple(p) for p in pts], n, kind, **kw)


def along(shape, axis):
    """A shape made along +y turned to run along `axis`."""
    a = norm(np.asarray(axis, dtype=np.float64))
    y = np.array([0, 1.0, 0])
    v = np.cross(y, a)
    if np.linalg.norm(v) < 1e-9:
        return shape if a[1] > 0 else shape.moved(rot("x", math.pi))
    ang = math.acos(np.clip(np.dot(y, a), -1, 1))
    v = norm(v)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    R = np.eye(4)
    R[:3, :3] = np.eye(3) + math.sin(ang) * K + (1 - math.cos(ang)) * K @ K
    return shape.moved(R)


def dome(c, normal, r, h=None, kind="iron", n=8):
    """A rivet or nail head: a low dome at c facing along normal."""
    h = h if h is not None else r * 0.6
    s = lathe([(r, 0.0), (r * 0.92, h * 0.5), (r * 0.6, h * 0.9), (0.0, h)], n, kind)
    return along(s, normal).moved(at(*c))


def ribbon(points, width, thick, up=(0, 0, 1)):
    """A flat strip along a curve (a strap, a streamer), its width across `up`'s square."""
    P = catmull(np.asarray(points, dtype=np.float64), max(6, len(points) * 6))
    return loft([{"c": tuple(p), "a": thick / 2, "b": width / 2, "p": 4.0} for p in P], n=8, paint="paint", caps=(True, True), up=up, cap_len=0.0005)


# ─────────────── 석기 ───────────────
def club():
    """A knotted branch, its handle wrapped in rawhide with a wrist loop, a pecked stone head lashed on with rawhide
    crossing over it, set in pitch, flint chips set into it."""
    shaft = dense_lathe([(0.0, -0.075), (0.026, -0.072), (0.029, -0.06), (0.022, -0.045), (0.024, 0.0), (0.026, 0.1), (0.031, 0.25), (0.034, 0.35), (0.03, 0.38), (0.0, 0.385)], 18, "branch", step=0.012)
    knobbly(shaft, 3, 0.003, knots=((0.16, 0.6, 0.006), (0.24, 2.8, 0.005), (0.29, 4.6, 0.004)))
    Piece("shaft", shaft, "branch", "club", subdiv=1, uv=(0, 1, 0))
    Piece("wrap", strap_helix(-0.045, 0.075, lambda y: 0.0245 + 0.002 * y / 0.1, 6.5, 0.011, 0.0022), "hide", "club")
    Piece("loop", tube([(0.022, -0.05, 0.0), (0.045, -0.09, 0.01), (0.03, -0.14, 0.02), (0.0, -0.13, 0.01), (-0.018, -0.07, 0.0)], 0.003, n=6, paint="hide"), "hide", "club")
    head = rock((0, 0.43, 0), (0.085, 0.1, 0.076), seed=4, n=22, m=16)
    # (Pecked flat here and there, as a stone shaped by striking it.)
    d = head.v - (0, 0.43, 0)
    for k in range(7):
        a, b = k * 2.1, 0.4 + 0.3 * math.sin(k * 1.7)
        nrm = np.array([math.cos(a) * math.cos(b), math.sin(b), math.sin(a) * math.cos(b)])
        depth = d @ nrm - 0.07
        head.v -= np.outer(np.maximum(depth, 0) * 0.5, nrm)
    Piece("stone", head, "stone", "club", sharp=70)
    Piece("pitch", ellipsoid((0.045, 0.03, 0.043), (0, 0.345, 0), "resin", 16, 10), "resin", "club", subdiv=1)
    # Rawhide crossing over the head, two ways, and wound round the haft under it.
    for j, a in enumerate((0.35, 0.35 + math.pi / 2)):
        h = np.array([math.cos(a), 0, math.sin(a)])
        pts = []
        for t in np.linspace(0, 2 * math.pi, 40):
            dirn = math.cos(t) * np.array([0, 1.0, 0]) + math.sin(t) * h
            r = 1 / math.sqrt((dirn[0] / 0.085) ** 2 + (dirn[1] / 0.1) ** 2 + (dirn[2] / 0.076) ** 2)
            pts.append(np.array([0, 0.43, 0]) + dirn * (r * 1.05 + 0.002))
        pts = [p if p[1] > 0.36 else np.array([p[0] * 0.55, max(p[1], 0.335), p[2] * 0.55]) for p in pts]
        Piece(f"thong{j}", loft([{"c": tuple(p), "a": 0.0022, "b": 0.0055, "p": 3.0, "u": tuple(norm(p - np.array([0, 0.43, 0])))} for p in pts], n=8, paint="hide", caps=(False, False)), "hide", "club")
    Piece("binding", strap_helix(0.3, 0.345, lambda y: 0.0335, 3.2, 0.008, 0.0025), "hide", "club")
    for i in range(5):
        a = i / 5 * 2 * math.pi + 0.4
        c = (math.cos(a) * 0.08, 0.44 + (i % 2) * 0.03, math.sin(a) * 0.07)
        chip = slab([(0, 0), (0.026, 0.012), (0.004, 0.056), (-0.024, 0.014)], 0.011, "flint").moved(at(*c) @ rot("y", -a) @ rot("z", -math.pi / 2 + 0.3))
        Piece(f"chip{i}", chip, "flint", "club", bevel=0.002, segments=1)
    return {"bones": ["club"]}


def sling():
    """Two braided cords from a finger loop to a leather cradle round the stone, knotted at its ends."""
    c = np.array([0, -0.165, 0])
    Piece("fingerloop", ring((0, 0.004, 0), (0, 0, 1), 0.011, 0.0028, n=20, kind="linen"), "linen", "hand")
    for s in (-1, 1):
        a = (s * 0.006, -0.004, 0.0)
        b = (s * 0.029, -0.158, 0.002 * s)
        mid = (s * 0.016, -0.08, 0.004)
        pts = catmull(np.array([a, mid, b]), 30)
        Piece(f"cord{s}", Shape.join([tube(pts, 0.0019, n=6, paint="linen", samples=30)] + [helix(pts[k], pts[k + 1], 0.0018, 0.0011, strands=3, turns=2.0, kind="linen", n=8) for k in range(0, 29, 1)]), "linen", "hand", role="detail")
        Piece(f"cordlow{s}", tube(pts, 0.0028, n=8, paint="linen", samples=30), "linen", "hand")
        Piece(f"knot{s}", ellipsoid((0.006, 0.005, 0.006), b, "linen", 10, 8), "linen", "hand")
    # The cradle: a strip of leather cupped round the stone's under side.
    R = 0.031
    nu, nv = 14, 7
    top, bot = [], []
    for i in range(nu):
        phi = (i / (nu - 1) * 2 - 1) * math.radians(78)
        for j in range(nv):
            psi = (j / (nv - 1) * 2 - 1) * math.radians(48) * (1 - 0.35 * abs(i / (nu - 1) * 2 - 1))
            d = np.array([math.sin(phi) * math.cos(psi), -math.cos(phi) * math.cos(psi), math.sin(psi)])
            top.append(c + d * R)
            bot.append(c + d * (R + 0.0028))
    V = np.array(top + bot)
    F = []
    off = nu * nv
    for i in range(nu - 1):
        for j in range(nv - 1):
            a, b, cc, d = i * nv + j, (i + 1) * nv + j, (i + 1) * nv + j + 1, i * nv + j + 1
            F.append((a, b, cc, d))
            F.append((d + off, cc + off, b + off, a + off))
    for i in range(nu - 1):
        for j in (0, nv - 1):
            a, b = i * nv + j, (i + 1) * nv + j
            F.append((a, b, b + off, a + off))
    for j in range(nv - 1):
        for i in (0, nu - 1):
            a, b = i * nv + j, i * nv + j + 1
            F.append((a, b, b + off, a + off))
    Piece("cradle", Shape(V, F, "leather"), "leather", "hand")
    Piece("slit", box((0.016, 0.001, 0.0016), (0, -0.165 - R - 0.0012, 0), "leatherDark"), "leatherDark", "hand", role="detail")
    Piece("stone", rock(tuple(c + (0, 0.004, 0)), (0.027, 0.025, 0.027), seed=7, n=16, m=12), "stone", "hand")
    return {"bones": ["hand"]}


def leaf(length, width, thick, seed, n=12, rows=18, serr=0.0):
    """A knapped leaf of flint along +y from 0: a lens in section (its faces ±x, its edges ±z), flake scars on both
    faces, its edge a little wavy."""
    secs = []
    for i in range(rows):
        t = i / (rows - 1)
        w = width * (math.sin(math.pi * min(1, t * 1.15)) ** 0.8) * (1 - 0.2 * t) + 1e-4
        if t > 0.86:
            w *= (1 - t) / 0.14
        th = thick * (0.35 + 0.65 * math.sin(math.pi * min(1, 0.15 + t * 0.95))) * (w / width) ** 0.4 + 1e-4
        secs.append({"c": (0, t * length, 0), "a": th, "b": max(w, 1e-4), "p": 1.25, "u": (1, 0, 0)})
    s = loft(secs, n=n, paint="flint", caps=(True, True), cap_len=0.001)
    rng = np.random.default_rng(seed)
    v = s.v
    k = np.zeros(len(v))
    for _ in range(26):
        cy, cz = rng.uniform(0, length), rng.uniform(-width, width)
        side = rng.choice([-1, 1])
        r = rng.uniform(0.012, 0.025)
        d2 = ((v[:, 1] - cy) ** 2 + (v[:, 2] - cz) ** 2) / r**2
        k += np.where(np.sign(v[:, 0]) == side, np.exp(-d2 * 2.5) * 0.0018, 0)
    v[:, 0] -= np.sign(v[:, 0]) * np.minimum(k, np.abs(v[:, 0]) * 0.6)
    if serr:
        v[:, 2] += np.sign(v[:, 2]) * serr * np.sin(v[:, 1] * 300) * (np.abs(v[:, 2]) > width * 0.3)
    return s


def spear():
    """The mammoth rider's spear: an ash shaft with an antler butt, a leather grip wound on, a knapped flint leaf set in
    a split head bound with sinew over pitch, a strip of cloth in the side's colour tied below it."""
    shaft = dense_lathe([(0.0, -0.235), (0.016, -0.232), (0.018, -0.2), (0.019, 0.3), (0.0175, 0.5), (0.016, 0.64), (0.0, 0.645)], 12, "ash", step=0.03)
    knobbly(shaft, 5, 0.0012)
    Piece("shaft", shaft, "ash", "spear", subdiv=1, uv=(0, 1, 0))
    Piece("butt", along(dense_lathe([(0.0, 0.0), (0.017, 0.0), (0.022, 0.012), (0.02, 0.03), (0.017, 0.045), (0.0, 0.048)], 12, "bone", step=0.008), (0, -1, 0)).moved(at(0, -0.215, 0)), "bone", "spear", subdiv=1)
    Piece("grip", strap_helix(-0.07, 0.08, lambda y: 0.0188, 5.0, 0.012, 0.0022), "leather", "spear")
    head = leaf(0.19, 0.037, 0.0075, 11, serr=0.0006)
    Piece("head", head.moved(at(0, 0.615, 0)), "flint", "spear", sharp=55)
    Piece("pitch", dense_lathe([(0.0, 0.585), (0.017, 0.585), (0.021, 0.6), (0.02, 0.63), (0.012, 0.655), (0.0, 0.66)], 14, "resin", step=0.01), "resin", "spear", subdiv=1)
    Piece("sinew", strap_helix(0.592, 0.648, lambda y: 0.02 - 0.12 * max(0, y - 0.63), 5.5, 0.0045, 0.0018), "linen", "spear")
    # The streamer: two tails of cloth tied round the shaft, hanging and lifting a little.
    Piece("tie", ring((0, 0.565, 0), (0, 1, 0), 0.0185, 0.004, n=16, kind="cloth"), "cloth", "spear", tint=True)
    for k, (dz, ln) in enumerate(((0.004, 0.11), (-0.004, 0.085))):
        pts = [(0.019, 0.565, dz), (0.05, 0.56 - 0.005 * k, dz * 2), (0.08 + 0.01 * k, 0.545, dz * 3 + 0.006), (0.02 + ln, 0.525 - 0.01 * k, dz * 4)]
        r = ribbon(pts, 0.022 - 0.004 * k, 0.0018, up=(0, 0, 1))
        r.v[:, 2] += 0.004 * np.sin(r.v[:, 0] * 70 + k)
        Piece(f"streamer{k}", r, "cloth", "spear", tint=True)
    return {"bones": ["spear"]}


# ─────────────── 중세 ───────────────
def kite_outline():
    pts = [(math.cos(math.pi - i / 12 * math.pi) * 0.15, 0.2 + math.sin(math.pi - i / 12 * math.pi) * 0.1) for i in range(13)]
    return pts + [(0.14, 0.08), (0.125, 0.0), (0.09, -0.12), (0.045, -0.24), (0.0, -0.34), (-0.045, -0.24), (-0.09, -0.12), (-0.125, 0.0), (-0.14, 0.08)]


def blade_section(w, t, fw, fd):
    """A blade's section (p across its flat, ±t; q along its width, ±w): flat bevels to the edges, a fuller of half
    width fw and depth fd down the middle of each face."""
    edge = 0.0004
    pts = [(edge, w), (t * 0.55, w * 0.62), (t, w * 0.3)]
    if fd > 1e-5:
        pts += [(t, fw * 1.25), (t - fd * 0.7, fw * 0.7), (t - fd, 0.0), (t - fd * 0.7, -fw * 0.7), (t, -fw * 1.25)]
    else:
        pts += [(t, w * 0.1), (t, 0.0), (t, -w * 0.1), (t, -w * 0.15), (t, -w * 0.2)]
    pts += [(t, -w * 0.3), (t * 0.55, -w * 0.62), (edge, -w)]
    back = [(-p, -q) for p, q in pts]
    return pts + back


def sword_and_shield():
    """A sword (a wheel pommel of brass, a grip of leather over cord with risers, a forged cross-guard with its
    langets, a blade fullered for half its length) and a kite shield (planks under the side's painted leather, an iron
    edging nailed on, a boss, a gilt cross, the straps and pad behind)."""
    # The blade: flats facing ±x, edges ±z.
    ys = np.linspace(0.07, 0.585, 22)
    polys = []
    for y in ys:
        u = (y - 0.07) / 0.515
        w = 0.024 - 0.008 * u
        if u > 0.82:
            w *= max((1 - u) / 0.18, 0.02) ** 0.8
        t = 0.0052 - 0.0028 * u
        f = max(0.0, 1 - u / 0.62)
        polys.append(blade_section(w, t, 0.0045 * f ** 0.5, 0.0016 * f ** 0.5))
    Piece("blade", sweep([(0, y, 0) for y in ys], polys, up=(1, 0, 0)), "steel", "sword", sharp=25)
    Piece("ricasso", box((0.012, 0.016, 0.036), (0, 0.075, 0), "steel"), "steel", "sword", bevel=0.0015, segments=1)
    # The cross-guard: a bar along z, its quillons swept a little toward the blade and flared at their ends.
    secs = []
    for z in np.linspace(-0.095, 0.095, 21):
        u = abs(z) / 0.095
        secs.append({"c": (0, 0.06 + 0.012 * u**2, z), "a": 0.0085 + 0.003 * u**4, "b": 0.0075 + 0.0035 * u**6, "p": 3.0, "u": (1, 0, 0)})
    Piece("guard", loft(secs, n=12, paint="steelDark", caps=(True, True), up=(1, 0, 0), cap_len=0.004), "steelDark", "sword")
    Piece("langets", box((0.016, 0.03, 0.012), (0, 0.06, 0), "steelDark"), "steelDark", "sword", bevel=0.003, segments=2)
    # The grip: leather over a cord wound round it, three risers, a collar each end.
    Piece("grip", lathe([(0.0, -0.05), (0.0165, -0.05), (0.0185, -0.02), (0.019, 0.0), (0.0185, 0.02), (0.0165, 0.048), (0.0, 0.048)], 16, "leatherDark"), "leatherDark", "sword", subdiv=1, uv=(0, 1, 0))
    for y in (-0.022, 0.0, 0.022):
        Piece(f"riser{y}", ring((0, y, 0), (0, 1, 0), 0.0185, 0.0018, n=20, kind="leatherDark"), "leatherDark", "sword")
    Piece("cord", helix((0, -0.046, 0), (0, 0.046, 0), 0.0188, 0.0011, strands=1, turns=26, kind="leatherDark", n=600), "leatherDark", "sword", role="detail")
    for y in (-0.05, 0.05):
        Piece(f"collar{y}", lathe([(0.0158, y - 0.004), (0.0178, y - 0.004), (0.0182, y), (0.0178, y + 0.004), (0.0158, y + 0.004)], 16, "steelDark", closed=(False, False)), "steelDark", "sword")
    # The wheel pommel, its faces ±x, a raised boss on each, the tang peened over on top.
    wheel = lathe([(0.0, -0.011), (0.012, -0.0115), (0.017, -0.009), (0.026, -0.008), (0.029, -0.004), (0.029, 0.004), (0.026, 0.008), (0.017, 0.009), (0.012, 0.0115), (0.0, 0.011)], 28, "brass")
    Piece("pommel", along(wheel, (1, 0, 0)).moved(at(0, -0.078, 0)), "brass", "sword", subdiv=1)
    Piece("peen", ellipsoid((0.006, 0.005, 0.006), (0, -0.108, 0), "steelDark", 10, 8), "steelDark", "sword")
    # The shield on its own pivot: face +z, curved round the arm behind it.
    bend = lambda x, y: -1.1 * x * x - 0.18 * max(0.0, y - 0.1) ** 2
    O = resample(kite_outline(), 0.02)
    # (The board's back and edge, the face's front: what the edging and each other hide is left out.)
    Piece("board", plate(O * 0.985, 0.018, bend, rings=9, centre=(0, 0.05), front=False).moved(at(0, 0, -0.003)), "ash", "shield")
    facing(Piece("face", plate(O * 0.985, 0.0, bend, rings=9, centre=(0, 0.05), back=False, edge=False).moved(at(0, 0, 0.0065)), "teamPaint", "shield", tint=True), (0, 0, 1))
    # The edging: iron bent round the board's edge, nailed through.
    rim = [np.array([x, y, bend(x, y) + 0.001]) for x, y in O]
    rim.append(rim[0])
    Piece("edging", loft([{"c": tuple(p), "a": 0.0125, "b": 0.0045, "p": 3.0, "u": (0, 0, 1)} for p in catmull(np.array(rim), 160)], n=10, paint="steelDark", caps=(False, False), up=(0, 0, 1)), "steelDark", "shield")
    for i, (x, y) in enumerate(O[::2]):
        z = bend(x, y)
        Piece(f"nail{i}", dome((x * 0.988, y * 0.988 + 0.0006, z + 0.0133), (0, 0, 1), 0.0032, kind="iron"), "iron", "shield", role="detail")
    # The boss: a dome on a flange, riveted.
    boss = lathe([(0.052, 0.0), (0.052, 0.003), (0.038, 0.005), (0.034, 0.016), (0.024, 0.032), (0.01, 0.039), (0.0, 0.04)], 24, "iron")
    Piece("boss", along(boss, (0, 0, 1)).moved(at(0, 0.1, bend(0, 0.1) + 0.0085)), "iron", "shield", subdiv=1)
    for k in range(6):
        a = k / 6 * 2 * math.pi
        x, y = 0.044 * math.cos(a), 0.1 + 0.044 * math.sin(a)
        Piece(f"bossrivet{k}", dome((x, y, bend(x, y) + 0.0112), (0, 0, 1), 0.004, kind="iron"), "iron", "shield")
    # The gilt cross on the face (two arms of metal strip, each end a trefoil), riveted.
    cross = []
    for y in np.linspace(-0.25, 0.27, 27):
        if abs(y - 0.1) > 0.052:
            cross.append((0.0, y))
    def strip(points, w):
        P = [np.array([x, y, bend(x, y) + 0.0105]) for x, y in points]
        return loft([{"c": tuple(p), "a": 0.0012, "b": w, "p": 4.0, "u": (0, 0, 1)} for p in P], n=8, paint="gilt", caps=(True, True), up=(0, 0, 1), cap_len=0.002)
    Piece("crossv1", strip([(0, y) for y in np.linspace(-0.25, 0.045, 15)], 0.017), "gilt", "shield")
    Piece("crossv2", strip([(0, y) for y in np.linspace(0.155, 0.27, 7)], 0.017), "gilt", "shield")
    Piece("crossh1", strip([(x, 0.1) for x in np.linspace(-0.122, -0.055, 6)], 0.017), "gilt", "shield")
    Piece("crossh2", strip([(x, 0.1) for x in np.linspace(0.055, 0.122, 6)], 0.017), "gilt", "shield")
    for x, y in ((0, -0.25), (0, 0.27), (-0.122, 0.1), (0.122, 0.1)):
        Piece(f"crossend{x}{y}", ellipsoid((0.016, 0.016, 0.002), (x, y, bend(x, y) + 0.0108), "gilt", 14, 6), "gilt", "shield")
        Piece(f"crossrivet{x}{y}", dome((x, y, bend(x, y) + 0.012), (0, 0, 1), 0.003, kind="iron"), "iron", "shield", role="detail")
    # Behind: a pad and two straps for the forearm, a long strap to hang it by.
    Piece("pad", plate(rrect(0.05, 0.035, 0.012, 3), 0.012, rings=3).moved(at(0, 0.07, bend(0, 0.07) - 0.016)), "leather", "shield", subdiv=1)
    for y in (0.17, -0.02):
        Piece(f"enarme{y}", ribbon([(-0.07, y, -0.013), (-0.03, y, -0.03), (0.03, y, -0.03), (0.07, y, -0.013)], 0.02, 0.003, up=(0, 1, 0)), "leather", "shield")
    Piece("guige", ribbon([(-0.11, 0.2, -0.016), (-0.05, 0.26, -0.03), (0.05, 0.26, -0.03), (0.11, 0.2, -0.016)], 0.022, 0.003, up=(0, 1, 0)), "leatherDark", "shield")
    return {"bones": ["sword", "shield"]}


def bow():
    """A longbow of yew: the pale sapwood its back (+x, away from the string), the heartwood its belly, horn nocks at
    its tips, a leather grip bound with thread and an arrow pass, a twisted string looped on with its serving."""
    pts = np.array([(-0.03, -0.46, 0), (0.06, -0.36, 0), (0.14, -0.18, 0), (0.165, 0, 0), (0.14, 0.18, 0), (0.06, 0.36, 0), (-0.03, 0.46, 0)])
    C = catmull(pts, 72)
    belly, back = [], []
    for c in C:
        u = abs(c[1]) / 0.46
        w = 0.0155 - 0.0095 * u**1.3  # half width (across, z)
        d = 0.019 - 0.012 * u**1.2  # depth (belly to back)
        s = 0.0045 - 0.002 * u  # the sapwood's
        arc = [(-(d - s) * math.cos(a) + 0.0, w * math.sin(a)) for a in np.linspace(math.pi / 2, -math.pi / 2, 11)]
        belly.append([(p - s / 2, q) for p, q in arc] + [(-s / 2 + 0.0002, -w * 0.97), (-s / 2 + 0.0002, w * 0.97)][::-1][:0])
        back.append([(-s / 2, w), (s * 0.3, w * 0.97), (s / 2, w * 0.6), (s / 2 + 0.0004, 0.0), (s / 2, -w * 0.6), (s * 0.3, -w * 0.97), (-s / 2, -w), (-s / 2 - 0.0002, 0.0)])
    # (The frame's p points out of the bow's curve, toward its back: square to the path, in the xy plane.)
    out = []
    for i, c in enumerate(C):
        t = norm(C[min(i + 1, len(C) - 1)] - C[max(i - 1, 0)])
        out.append(np.array([t[1], -t[0], 0]))
    def frame_sweep(polys, offset):
        verts, faces = [], []
        n = len(polys[0])
        for i, c in enumerate(C):
            p_ax = out[i]
            for p, q in polys[i]:
                verts.append(c + p_ax * (p + offset) + np.array([0, 0, 1.0]) * q)
        for i in range(len(C) - 1):
            for j in range(n):
                j2 = (j + 1) % n
                faces.append((i * n + j, i * n + j2, (i + 1) * n + j2, (i + 1) * n + j))
        for i in (0, len(C) - 1):
            cc = len(verts)
            verts.append(np.mean([verts[i * n + j] for j in range(n)], axis=0))
            for j in range(n):
                faces.append((cc, i * n + j, i * n + (j + 1) % n))
        return Shape(np.array(verts), faces, "paint")
    Piece("belly", frame_sweep(belly, 0.0), "yew", "bow", grain=None)
    Piece("back", frame_sweep(back, 0.0), "sapwood", "bow")
    # Horn nocks on the tips, grooved for the string.
    for s in (-1, 1):
        tip = C[0] if s < 0 else C[-1]
        dirn = norm(C[0] - C[3]) if s < 0 else norm(C[-1] - C[-4])
        nock = dense_lathe([(0.0, -0.03), (0.0065, -0.03), (0.0075, -0.012), (0.0062, -0.006), (0.0075, 0.0), (0.0055, 0.012), (0.0, 0.02)], 12, "horn", step=0.004)
        Piece(f"nock{s}", along(nock, dirn).moved(at(*(tip - dirn * 0.004))), "horn", "bow", subdiv=1)
    # The grip, bound top and bottom; an arrow pass of horn on its left.
    Piece("grip", dense_lathe([(0.0, -0.05), (0.0215, -0.05), (0.0235, -0.03), (0.024, 0.0), (0.0235, 0.03), (0.0215, 0.05), (0.0, 0.05)], 18, "leather", step=0.01, sx=1.0, sz=0.92).moved(at(0.163, 0, 0)), "leather", "bow", subdiv=1, uv=(0, 1, 0))
    for y in (-0.05, 0.05):
        Piece(f"binding{y}", lathe([(0.021, y - 0.006), (0.0222, y - 0.005), (0.0222, y + 0.005), (0.021, y + 0.006)], 16, "linen", closed=(False, False)).moved(at(0.163, 0, 0)), "linen", "bow")
        Piece(f"bindthread{y}", helix((0.163, y - 0.005, 0), (0.163, y + 0.005, 0), 0.0222, 0.0007, strands=1, turns=9, kind="linen", n=120), "linen", "bow", role="detail")
    Piece("stitch", Shape.join([box((0.0012, 0.004, 0.0012), (0.163 - 0.0235, y, 0.0), "linen") for y in np.linspace(-0.04, 0.04, 9)]), "linen", "bow", role="detail")
    Piece("pass", ellipsoid((0.006, 0.018, 0.006), (0.15, 0.062, 0.017), "horn", 10, 8), "horn", "bow")
    # The string: two plies twisted, its loops round the nocks, a serving at the middle.
    a, b = np.array([-0.03, -0.452, 0]), np.array([-0.03, 0.452, 0])
    Piece("string", tube([a, b], 0.0021, n=6, paint="linen", samples=2), "linen", "bow")
    Piece("stringply", helix(a, b, 0.0012, 0.0012, strands=2, turns=60, kind="linen", n=900), "linen", "bow", role="detail")
    Piece("serving", lathe([(0.0022, -0.07), (0.0027, -0.068), (0.0027, 0.068), (0.0022, 0.07)], 8, "linen", closed=(False, False)).moved(at(-0.03, 0, 0)), "linen", "bow")
    Piece("servthread", helix((-0.03, -0.068, 0), (-0.03, 0.068, 0), 0.0027, 0.0006, strands=1, turns=70, kind="linen", n=900), "linen", "bow", role="detail")
    for s in (-1, 1):
        Piece(f"loop{s}", ring((-0.03, s * 0.455, 0), (1, 0, 0), 0.0065, 0.0018, n=14, kind="linen"), "linen", "bow")
    Piece("nockpoint", lathe([(0.0027, 0.006), (0.0034, 0.007), (0.0034, 0.013), (0.0027, 0.014)], 8, "leatherDark", closed=(False, False)).moved(at(-0.03, 0, 0)), "leatherDark", "bow")
    return {"bones": ["bow"]}


LANCE = [(0.0, -0.3), (0.03, -0.28), (0.045, -0.05), (0.04, 0.2), (0.016, 1.33), (0.0, 1.34)]


def lance_r(y):
    for (r0, y0), (r1, y1) in zip(LANCE[1:-1], LANCE[2:-1]):
        if y0 <= y <= y1:
            return r0 + (r1 - r0) * (y - y0) / (y1 - y0)
    return 0.03 if y < -0.28 else 0.016


def lance():
    """A lance of ash: a steel cap at its butt, a grip of leather, a ring stop behind it, a vamplate in the side's
    colour with its rolled edge, a stripe of the side's colour wound up the shaft, a steel head on its socket and
    langets nailed on."""
    shaft = dense_lathe([(0.0, -0.3), (0.03, -0.28), (0.045, -0.05), (0.04, 0.2), (0.016, 1.33), (0.0, 1.34)], 14, "ash", step=0.05)
    Piece("shaft", shaft, "ash", "lance", subdiv=1, uv=(0, 1, 0))
    Piece("cap", lathe([(0.0, -0.312), (0.026, -0.31), (0.032, -0.295), (0.0315, -0.26), (0.03, -0.255)], 16, "steelDark", closed=(True, False)), "steelDark", "lance", subdiv=1, uv=(0, 1, 0))
    Piece("grip", lathe([(0.044, -0.05), (0.0475, -0.048), (0.0475, 0.048), (0.044, 0.05)], 18, "leatherDark", closed=(False, False)), "leatherDark", "lance", uv=(0, 1, 0))
    Piece("gripstitch", helix((0, -0.045, 0), (0, 0.045, 0), 0.0476, 0.0009, strands=1, turns=9, kind="leatherDark", n=200), "leatherDark", "lance", role="detail")
    Piece("graper", lathe([(0.0455, -0.072), (0.052, -0.068), (0.052, -0.058), (0.0455, -0.054)], 18, "steelDark", closed=(False, False)), "steelDark", "lance")
    for k in range(4):
        a = k * math.pi / 2 + 0.4
        Piece(f"graperpin{k}", dome((0.052 * math.cos(a), -0.063, 0.052 * math.sin(a)), (math.cos(a), 0, math.sin(a)), 0.0035, kind="steelDark"), "steelDark", "lance")
    # The vamplate: a cone of painted steel, its edge rolled, riveted to the shaft's collar.
    vamp = lathe([(0.046, 0.03), (0.05, 0.035), (0.088, 0.14), (0.093, 0.15), (0.095, 0.158)], 32, "teamPaint", closed=(False, False))
    inner = lathe([(0.093, 0.153), (0.086, 0.143), (0.047, 0.04), (0.044, 0.035)], 32, "teamPaint", closed=(False, False))
    Piece("vamplate", Shape.join([vamp, inner, lathe([(0.044, 0.035), (0.046, 0.03)], 32, "teamPaint", closed=(False, False)), lathe([(0.095, 0.158), (0.093, 0.153)], 32, "teamPaint", closed=(False, False))]), "teamPaint", "lance", tint=True, subdiv=1, uv=(0, 1, 0))
    Piece("roll", ring((0, 0.156, 0), (0, 1, 0), 0.096, 0.0045, n=40, kind="steelDark"), "steelDark", "lance")
    for k in range(8):
        a = k / 8 * 2 * math.pi
        c = np.array([0.062 * math.cos(a), 0.08, 0.062 * math.sin(a)])
        Piece(f"vrivet{k}", dome(tuple(c), (math.cos(a) * 0.95, -0.3, math.sin(a) * 0.95), 0.0042, kind="steelDark"), "steelDark", "lance")
    # The stripe: a band of paint wound four times up the shaft.
    Piece("stripe", strap_helix(0.2, 1.22, lambda y: lance_r(y) - 0.0004, 4.0, 0.03, 0.0012, n=260), "teamPaint", "lance", tint=True)
    # The head: a socket on the shaft's end, two langets nailed down the shaft, a square-sectioned point.
    Piece("socket", dense_lathe([(0.0178, 1.255), (0.0195, 1.26), (0.0185, 1.31), (0.0145, 1.345), (0.0, 1.35)], 14, "steelDark", step=0.01), "steelDark", "lance", subdiv=1)
    for s in (-1, 1):
        lg = box((0.003, 0.11, 0.012), (0, 0, 0), "steelDark")
        y = 1.2
        r = lance_r(y)
        Piece(f"langet{s}", lg.moved(at(s * (r + 0.0008), y, 0)), "steelDark", "lance", bevel=0.001, segments=1)
        for yy in (1.17, 1.22):
            Piece(f"lnail{s}{yy}", dome((s * (lance_r(yy) + 0.0025), yy, 0), (s, 0, 0), 0.0028, kind="iron"), "iron", "lance", role="detail")
    point = lathe([(0.0, 1.345), (0.02, 1.35), (0.027, 1.385), (0.0005, 1.495)], 4, "steel")
    Piece("point", point.moved(rot("y", math.pi / 4)), "steel", "lance", sharp=30)
    return {"bones": ["lance"]}


# ─────────────── 화약 ───────────────
def musket(bayonet):
    """A flintlock musket: a walnut stock (butt with its comb, wrist, lock panels, a fore-stock to the nose cap), a
    browned barrel octagonal at the breech, the lock (plate, cock with its jaws and flint, frizzen over the pan, its
    spring), a brass butt plate, trigger guard, side plate, ramrod pipes, nose cap and bands, a steel ramrod and
    trigger; the fusilier's socket bayonet on the muzzle. Its length along +y, its top -x, the lock on its near side."""
    # (Sections along y: the stock's top and bottom in x, its half thickness in z.)
    S = [(-0.207, -0.027, 0.074, 0.021), (-0.2, -0.027, 0.075, 0.022), (-0.15, -0.026, 0.069, 0.0225), (-0.09, -0.022, 0.053, 0.021), (-0.045, -0.017, 0.036, 0.017), (-0.01, -0.015, 0.03, 0.016), (0.03, -0.014, 0.032, 0.019), (0.07, -0.013, 0.03, 0.02), (0.12, -0.012, 0.022, 0.018), (0.17, -0.011, 0.014, 0.015), (0.4, -0.011, 0.012, 0.0135), (0.6, -0.011, 0.011, 0.0125), (0.615, -0.011, 0.0105, 0.012)]
    secs = [{"c": ((top + bot) / 2, y, 0), "a": (bot - top) / 2, "b": t, "p": 2.6, "u": (1, 0, 0)} for y, top, bot, t in S]
    Piece("stock", loft(secs, n=20, paint="walnut", caps=(True, True), cap_len=0.002), "walnut", "gun", subdiv=1)
    # The barrel: octagonal at the breech, then round, a little swelling at the muzzle, its front sight.
    Piece("breech", along(lathe([(0.0, 0.0), (0.0172, 0.0), (0.0172, 0.16), (0.0162, 0.18)], 8, "blued", closed=(True, False)), (0, 1, 0)).moved(at(-0.022, 0.0, 0) @ rot("y", math.pi / 8)), "blued", "gun", sharp=30)
    Piece("barrel", dense_lathe([(0.0158, 0.175), (0.0148, 0.3), (0.0122, 0.78), (0.0126, 0.81), (0.0126, 0.822), (0.0072, 0.822), (0.0072, 0.8)], 20, "blued", step=0.05, closed=(False, False)).moved(at(-0.022, 0, 0)), "blued", "gun", sharp=50, uv=(0, 1, 0))
    Piece("bore", lathe([(0.0072, 0.79), (0.0072, 0.8205)], 14, "black", closed=(True, False)).moved(at(-0.022, 0, 0)), "black", "gun")
    Piece("foresight", box((0.006, 0.008, 0.002), (-0.022 - 0.0145, 0.8, 0), "brass"), "brass", "gun", bevel=0.0008, segments=1)
    Piece("tang", box((0.002, 0.07, 0.009), (-0.0275, -0.03, 0), "blued"), "blued", "gun", bevel=0.0008, segments=1)
    Piece("tangscrew", dome((-0.0285, -0.05, 0), (-1, 0, 0), 0.0035, kind="blued"), "blued", "gun", role="detail")
    # The lock on the near side (+z): plate, cock, flint, frizzen and pan, its spring; the side plate on the far side.
    lp = [(-0.012, 0.012), (-0.008, 0.02), (0.0, 0.1), (0.006, 0.118), (0.01, 0.1), (0.012, 0.04), (0.008, 0.02), (0.0, 0.01)]
    Piece("lockplate", plate([(y, x) for x, y in lp], 0.003, rings=2).moved(rot("z", math.pi / 2) @ rot("x", 0) @ at(0, 0, 0)).moved(at(0, 0, 0.0205)), "steelDark", "gun", bevel=0.0007, segments=1)
    cock = [(0.0, 0.0), (0.004, -0.004), (0.012, -0.004), (0.02, 0.0), (0.026, 0.006), (0.024, 0.012), (0.018, 0.01), (0.012, 0.006), (0.006, 0.006), (0.002, 0.004)]
    Piece("cock", plate(cock, 0.005, rings=2).moved(at(-0.004, 0.036, 0.025) @ rot("z", 1.9)), "steelDark", "gun", bevel=0.0009, segments=1)
    Piece("jaws", box((0.008, 0.006, 0.006), (-0.02, 0.058, 0.025), "steelDark"), "steelDark", "gun", bevel=0.0008, segments=1)
    Piece("flint", box((0.004, 0.012, 0.008), (-0.02, 0.067, 0.025), "flint"), "flint", "gun", bevel=0.0012, segments=1)
    Piece("jawscrew", lathe([(0.0016, 0.0), (0.0016, 0.012), (0.004, 0.012), (0.004, 0.016), (0.0, 0.016)], 8, "steelDark").moved(at(-0.02, 0.058, 0.025) @ rot("z", math.pi / 2)), "steelDark", "gun")
    Piece("frizzen", Shape.join([box((0.026, 0.004, 0.009), (-0.03, 0.081, 0.024), "steel"), box((0.004, 0.014, 0.009), (-0.018, 0.088, 0.024), "steel")]), "steel", "gun", bevel=0.0008, segments=1)
    Piece("pan", box((0.007, 0.016, 0.008), (-0.016, 0.085, 0.022), "brass"), "brass", "gun", bevel=0.001, segments=1)
    Piece("fspring", tube([(-0.006, 0.112, 0.0225), (-0.012, 0.1, 0.0235), (-0.014, 0.09, 0.0235)], 0.0017, n=6, paint="steelDark"), "steelDark", "gun")
    for y in (0.045, 0.09):
        Piece(f"lockscrew{y}", dome((0.0, y, -0.021), (0, 0, -1), 0.004, kind="steelDark"), "steelDark", "gun")
    Piece("sideplate", plate([(0.035, -0.006), (0.1, -0.004), (0.1, 0.006), (0.035, 0.008), (0.03, 0.001)], 0.0016, rings=2).moved(rot("z", math.pi / 2)).moved(at(0, 0, -0.0205)), "brass", "gun", bevel=0.0005, segments=1)
    # Brass: butt plate, trigger guard, ramrod pipes, nose cap.
    Piece("buttplate", Shape.join([box((0.104, 0.004, 0.045), (0.024, -0.208, 0), "brass"), box((0.004, 0.05, 0.016), (-0.026, -0.185, 0), "brass")]), "brass", "gun", bevel=0.0012, segments=1)
    for y in (-0.205, -0.175):
        Piece(f"buttscrew{y}", dome((-0.028 if y > -0.2 else 0.05, y if y > -0.2 else -0.2105, 0), (-1, 0, 0) if y > -0.2 else (0, -1, 0), 0.003, kind="brass"), "brass", "gun", role="detail")
    guard = [(0.03, 0.0, 0), (0.04, -0.005, 0), (0.048, 0.005, 0), (0.05, 0.03, 0), (0.046, 0.06, 0), (0.034, 0.072, 0), (0.03, 0.085, 0)]
    Piece("guard", tube(guard, 0.0032, n=8, paint="brass", samples=30), "brass", "gun")
    Piece("guardplate", box((0.004, 0.1, 0.011), (0.031, 0.03, 0), "brass"), "brass", "gun", bevel=0.001, segments=1)
    Piece("trigger", tube([(0.03, 0.032, 0), (0.038, 0.034, 0), (0.044, 0.03, 0)], 0.0022, 0.0016, n=6, paint="steelDark", samples=10), "steelDark", "gun")
    for y in (0.3, 0.48, 0.6):
        Piece(f"pipe{y}", lathe([(0.0042, y - 0.012), (0.0058, y - 0.011), (0.0058, y + 0.011), (0.0042, y + 0.012)], 12, "brass", closed=(False, False)).moved(at(0.0155, 0, 0)), "brass", "gun")
    Piece("nosecap", loft([{"c": (-0.001, y, 0), "a": 0.013, "b": 0.0135, "p": 2.6, "u": (1, 0, 0)} for y in (0.605, 0.625)], n=18, paint="brass", caps=(True, True), cap_len=0.002), "brass", "gun")
    for y in (0.33, 0.5):
        Piece(f"band{y}", loft([{"c": (-0.008, yy, 0), "a": 0.0285, "b": 0.0148, "p": 2.4, "u": (1, 0, 0)} for yy in (y - 0.006, y + 0.006)], n=20, paint="steelDark", caps=(True, True), cap_len=0.0005), "steelDark", "gun")
    Piece("ramrod", dense_lathe([(0.0, 0.2), (0.0034, 0.2), (0.0034, 0.6), (0.0048, 0.61), (0.0052, 0.635), (0.0, 0.64)], 10, "steel", step=0.1).moved(at(0.0155, 0, 0)), "steel", "gun", uv=(0, 1, 0))
    Piece("swivel", ring((0.019, 0.35, 0), (0, 0, 1), 0.008, 0.0014, n=14, kind="steelDark"), "steelDark", "gun")
    if bayonet:
        # The socket round the muzzle, its neck bent out to the side, a three-sided blade with a fuller.
        Piece("socket", lathe([(0.0158, 0.745), (0.0172, 0.748), (0.0172, 0.815), (0.0158, 0.818)], 18, "steelDark", closed=(False, False)).moved(at(-0.022, 0, 0)), "steelDark", "gun")
        Piece("neck", tube([(-0.036, 0.808, 0), (-0.043, 0.814, 0), (-0.044, 0.826, 0)], 0.003, n=8, paint="steelDark", samples=10), "steelDark", "gun")
        ys = np.linspace(0.824, 1.03, 16)
        polys = []
        for y in ys:
            u = (y - 0.824) / 0.206
            w = 0.0075 * max(1 - u, 0) ** 0.85 + 0.0002
            polys.append([(w * 0.9, 0.0), (-w * 0.45, w * 0.95), (-w * 0.2, 0.0), (-w * 0.45, -w * 0.95)])
        Piece("bayonet", sweep([(-0.044, y, 0) for y in ys], polys, up=(1, 0, 0)), "steel", "gun", sharp=30)
        Piece("zigzag", box((0.0015, 0.04, 0.004), (-0.022 - 0.0172, 0.78, 0.0), "black"), "black", "gun", role="detail")
    return {"bones": ["gun"]}


# ─────────────── 현대 ───────────────
def rifle():
    """A rifle of today, an original design: a polymer stock on its buffer tube, upper and lower receivers, a railed
    top with a small sight, a vented handguard, a curved magazine, a pistol grip, a flash hider; a webbing sling.
    Its length along +y, its top -x, its muzzle at (-0.01, 0.58)."""
    # The stock: a polymer shell with a cheek rest, a rubber butt pad, sliding on the buffer tube.
    S = [(-0.203, -0.03, 0.055, 0.017), (-0.195, -0.031, 0.056, 0.019), (-0.15, -0.031, 0.048, 0.018), (-0.1, -0.026, 0.026, 0.016), (-0.075, -0.022, 0.012, 0.0155)]
    Piece("stock", loft([{"c": ((t + b) / 2, y, 0), "a": (b - t) / 2, "b": h, "p": 3.2, "u": (1, 0, 0)} for y, t, b, h in S], n=16, paint="polymer", caps=(True, True), cap_len=0.002), "polymer", "gun", subdiv=1)
    Piece("buttpad", box((0.09, 0.008, 0.038), (0.012, -0.207, 0), "rubber"), "rubber", "gun", bevel=0.003, segments=2)
    Piece("ribs", Shape.join([box((0.002, 0.03, 0.0005), (0.01 + k * 0.008, -0.15, 0.0185), "polymer") for k in range(4)]), "polymer", "gun", role="detail")
    Piece("buffer", lathe([(0.0, -0.09), (0.0135, -0.09), (0.0135, 0.0), (0.0, 0.0)], 18, "gunmetal").moved(at(-0.012, 0, 0)), "gunmetal", "gun")
    # The receivers: upper (its rail on top), lower with the magazine well, the trigger guard.
    Piece("upper", box((0.03, 0.235, 0.026), (-0.017, 0.105, 0), "gunmetal"), "gunmetal", "gun", bevel=0.003, segments=2)
    lower = [(-0.002, -0.005), (0.016, -0.005), (0.024, 0.02), (0.024, 0.155), (0.012, 0.165), (-0.002, 0.165)]
    Piece("lower", plate([(y, x) for x, y in lower], 0.024, rings=2).moved(rot("z", math.pi / 2) @ rot("x", math.pi)), "gunmetal", "gun", bevel=0.0025, segments=2)
    Piece("port", box((0.012, 0.05, 0.001), (-0.015, 0.12, 0.0132), "black"), "black", "gun", role="detail")
    Piece("cover", box((0.013, 0.052, 0.0015), (-0.015, 0.12, 0.0135), "gunmetal"), "gunmetal", "gun", bevel=0.0006, segments=1)
    Piece("charger", box((0.008, 0.02, 0.036), (-0.03, -0.005, 0), "gunmetal"), "gunmetal", "gun", bevel=0.002, segments=1)
    Piece("selector", Shape.join([lathe([(0.0, 0.0), (0.004, 0.0), (0.004, 0.003), (0.0, 0.003)], 10, "gunmetal").moved(at(0.008, 0.012, 0.012) @ rot("x", -math.pi / 2)), box((0.004, 0.014, 0.002), (0.008, 0.018, 0.0145), "gunmetal")]), "gunmetal", "gun")
    Piece("pins", Shape.join([dome((0.01, y, 0.0122), (0, 0, 1), 0.0022, kind="gunmetal") for y in (0.005, 0.045, 0.14)]), "gunmetal", "gun", role="detail")
    Piece("tguard", tube([(0.024, 0.03, 0), (0.036, 0.035, 0), (0.036, 0.075, 0), (0.024, 0.085, 0)], 0.0025, n=6, paint="gunmetal", samples=12), "gunmetal", "gun")
    Piece("trigger", tube([(0.022, 0.058, 0), (0.03, 0.06, 0), (0.034, 0.055, 0)], 0.0018, n=6, paint="gunmetal", samples=8), "gunmetal", "gun")
    # The pistol grip: slanting down and back, finger grooves in front, stippled.
    G = []
    for k, t in enumerate(np.linspace(0, 1, 9)):
        c = np.array([0.022 + 0.05 * t, 0.025 - 0.028 * t, 0])
        groove = 0.0015 * math.sin(t * math.pi * 3) if 0.25 < t < 0.95 else 0
        G.append({"c": tuple(c), "a": 0.0135 + groove, "b": 0.0125, "p": 2.4, "u": (0, 1, 0)})
    Piece("grip", loft(G, n=14, paint="polymer", caps=(False, True), cap_len=0.004, up=(0, 1, 0)), "polymer", "gun", subdiv=1)
    # The rail: a bar with its cross slots; the sight on it (a hood, its lens, two knobs).
    Piece("rail", box((0.008, 0.33, 0.016), (-0.036, 0.13, 0), "gunmetal"), "gunmetal", "gun", bevel=0.0015, segments=1)
    Piece("slots", Shape.join([box((0.0035, 0.004, 0.0172), (-0.0385, y, 0), "black") for y in np.arange(-0.025, 0.29, 0.011)]), "black", "gun", role="detail")
    Piece("sightbase", box((0.008, 0.04, 0.022), (-0.044, 0.1, 0), "gunmetal"), "gunmetal", "gun", bevel=0.002, segments=1)
    hood = loft([{"c": (-0.06, y, 0), "a": 0.013, "b": 0.0135, "p": 3.0, "u": (1, 0, 0)} for y in (0.078, 0.122)], n=16, paint="gunmetal", caps=(False, False))
    hood_in = loft([{"c": (-0.06, y, 0), "a": 0.0105, "b": 0.011, "p": 3.0, "u": (1, 0, 0)} for y in (0.078, 0.122)], n=16, paint="gunmetal", caps=(False, False))
    rims = [loft([{"c": (-0.06, y, 0), "a": a, "b": a + 0.0005, "p": 3.0, "u": (1, 0, 0)} for a in (0.0105, 0.013)], n=16, paint="gunmetal", caps=(False, False)) for y in (0.078, 0.122)]
    Piece("hood", Shape.join([hood, hood_in] + [Shape(np.array([[-0.06 + 0.0105 * math.cos(t) * 0 + 0, 0, 0]]), [], "gunmetal") for t in ()]), "gunmetal", "gun")
    for i, y in enumerate((0.078, 0.122)):
        ring_ = []
        th = np.linspace(0, 2 * math.pi, 16, endpoint=False)
        Piece(f"hoodrim{i}", lathe([(0.0105, 0.0), (0.0132, 0.0)], 20, "gunmetal", closed=(False, False), sz=1.04).moved(at(-0.06, y, 0)), "gunmetal", "gun")
        Piece(f"lens{i}", lathe([(0.0, 0.0), (0.0106, 0.0), (0.0106, 0.002), (0.0, 0.003)], 20, "glass").moved(at(-0.06, y + (0.004 if i == 0 else -0.006), 0)), "glass", "gun")
    for c, n_ in (((-0.06, 0.1, 0.016), (0, 0, 1)), ((-0.075, 0.1, 0.0), (-1, 0, 0))):
        Piece(f"knob{c[2]}", along(lathe([(0.0, 0.0), (0.006, 0.0), (0.006, 0.006), (0.0, 0.007)], 12, "gunmetal"), n_).moved(at(*c)), "gunmetal", "gun")
    # The handguard: eight-sided, olive, vented; its cap; the barrel, the gas block, the flash hider.
    Piece("handguard", along(lathe([(0.0, 0.0), (0.02, 0.0), (0.024, 0.006), (0.024, 0.175), (0.021, 0.18), (0.0, 0.18)], 8, "polymerOlive"), (0, 1, 0)).moved(at(-0.012, 0.225, 0) @ rot("y", math.pi / 8)), "polymerOlive", "gun", sharp=30)
    vents = []
    for k in range(5):
        for s in (-1, 1):
            for x in (-0.017, -0.007):
                vents.append(box((0.005, 0.022, 0.0012), (x, 0.25 + k * 0.03, s * 0.0224), "black"))
    Piece("vents", Shape.join(vents), "black", "gun", role="detail")
    Piece("barrel", lathe([(0.0085, 0.4), (0.0085, 0.53)], 14, "gunmetal", closed=(False, False)).moved(at(-0.01, 0, 0)), "gunmetal", "gun", uv=(0, 1, 0))
    Piece("gasblock", box((0.024, 0.02, 0.022), (-0.014, 0.435, 0), "gunmetal"), "gunmetal", "gun", bevel=0.002, segments=1)
    Piece("post", Shape.join([box((0.026, 0.006, 0.006), (-0.035, 0.44, 0), "gunmetal"), box((0.004, 0.004, 0.012), (-0.048, 0.44, 0), "gunmetal")]), "gunmetal", "gun", bevel=0.001, segments=1)
    hider = lathe([(0.0, 0.528), (0.0115, 0.528), (0.0115, 0.575), (0.0105, 0.579), (0.0048, 0.579), (0.0048, 0.56), (0.0, 0.56)], 18, "gunmetal")
    Piece("hider", hider.moved(at(-0.01, 0, 0)), "gunmetal", "gun", sharp=40)
    Piece("hslots", Shape.join([box((0.002, 0.03, 0.006), (-0.01 + 0.0115 * math.cos(a), 0.56, 0.0115 * math.sin(a)), "black").moved(np.eye(4)) for a in np.linspace(0, 2 * math.pi, 6, endpoint=False)]), "black", "gun", role="detail")
    # The magazine: curved forward, ribbed, its base plate.
    MZ = []
    for t in np.linspace(0, 1, 10):
        a = -0.15 - 0.25 * t
        c = np.array([0.02 + 0.105 * t, 0.142 + 0.03 * t * t, 0])
        MZ.append(c)
    MZ = np.array(MZ)
    Piece("magazine", sweep(MZ, [rrect(0.0255, 0.0125, 0.004) for _ in MZ], up=(0, 1, 0)), "polymer", "gun", subdiv=0, bevel=0.002, segments=1)
    Piece("magbase", box((0.008, 0.056, 0.028), (0.128, 0.172, 0), "polymer"), "polymer", "gun", bevel=0.002, segments=1)
    Piece("magribs", Shape.join([box((0.003, 0.046, 0.001), (0.045 + k * 0.018, 0.142 + 0.03 * ((k * 0.18 + 0.2) ** 2), 0.0128), "polymer") for k in range(4)]), "polymer", "gun", role="detail")
    # The sling: webbing from the stock to the handguard's swivel, slack.
    Piece("sling", ribbon([(0.04, -0.15, 0.019), (0.07, -0.02, 0.022), (0.07, 0.15, 0.024), (0.016, 0.33, 0.024)], 0.02, 0.002, up=(0, 0, 1)), "webbing", "gun")
    return {"bones": ["gun"]}


def machine_gun():
    """A belt-fed machine gun, an original design: a riveted box receiver with its feed cover and latch, a walnut butt
    with a steel plate, a pistol grip, a cooling jacket full of holes, a carrying handle, a bipod folded forward, a
    conical flash hider; the belt of rounds in their links hanging from the feed on the near side. Its length along
    +y, its top -x, its muzzle at (-0.005, 0.75)."""
    Piece("receiver", box((0.065, 0.36, 0.058), (-0.0025, 0.12, 0), "gunmetal"), "gunmetal", "gun", bevel=0.004, segments=2)
    Piece("cover", box((0.012, 0.17, 0.05), (-0.04, 0.09, 0), "gunmetal"), "gunmetal", "gun", bevel=0.003, segments=2)
    Piece("latch", box((0.01, 0.014, 0.03), (-0.045, 0.012, 0), "steelDark"), "steelDark", "gun", bevel=0.002, segments=1)
    Piece("hinge", tube([(-0.036, 0.172, -0.026), (-0.036, 0.172, 0.026)], 0.005, n=10, paint="gunmetal", samples=2), "gunmetal", "gun")
    rivets = [dome((x, y, s * 0.0292), (0, 0, s), 0.0026, kind="gunmetal") for s in (-1, 1) for x in (-0.024, 0.02) for y in np.linspace(-0.04, 0.28, 9)]
    Piece("rivets", Shape.join(rivets), "gunmetal", "gun", role="detail")
    Piece("rearsight", Shape.join([box((0.012, 0.014, 0.02), (-0.052, -0.01, 0), "steelDark"), box((0.012, 0.003, 0.012), (-0.062, -0.01, 0), "steelDark")]), "steelDark", "gun", bevel=0.001, segments=1)
    # The feed on the near side: a tray, its guide.
    Piece("feed", box((0.03, 0.05, 0.016), (-0.012, 0.085, 0.034), "gunmetal"), "gunmetal", "gun", bevel=0.002, segments=1)
    # The butt: walnut, a steel plate, sling loop.
    S = [(-0.215, -0.03, 0.065, 0.02), (-0.205, -0.031, 0.066, 0.022), (-0.15, -0.029, 0.055, 0.021), (-0.09, -0.027, 0.034, 0.02), (-0.05, -0.028, 0.026, 0.022)]
    Piece("butt", loft([{"c": ((t + b) / 2, y, 0), "a": (b - t) / 2, "b": h, "p": 2.8, "u": (1, 0, 0)} for y, t, b, h in S], n=18, paint="walnut", caps=(True, True), cap_len=0.002), "walnut", "gun", subdiv=1)
    Piece("buttplate", box((0.1, 0.005, 0.044), (0.017, -0.218, 0), "steelDark"), "steelDark", "gun", bevel=0.0015, segments=1)
    Piece("buttloop", ring((0.06, -0.12, 0), (0, 0, 1), 0.008, 0.0016, n=14, kind="steelDark"), "steelDark", "gun")
    # The pistol grip (walnut panels on a steel frame) and the trigger in its guard.
    G = [{"c": (0.03 + 0.05 * t, 0.03 - 0.03 * t, 0), "a": 0.015, "b": 0.0135, "p": 2.4, "u": (0, 1, 0)} for t in np.linspace(0, 1, 8)]
    Piece("grip", loft(G, n=14, paint="walnut", caps=(False, True), cap_len=0.004, up=(0, 1, 0)), "walnut", "gun", subdiv=1)
    Piece("tguard", tube([(0.03, 0.04, 0), (0.046, 0.046, 0), (0.046, 0.085, 0), (0.03, 0.095, 0)], 0.003, n=6, paint="steelDark", samples=12), "steelDark", "gun")
    Piece("trigger", tube([(0.028, 0.066, 0), (0.037, 0.068, 0), (0.042, 0.062, 0)], 0.002, n=6, paint="steelDark", samples=8), "steelDark", "gun")
    # The jacket: a perforated tube, its end caps; the barrel and its flash hider.
    Piece("jacket", lathe([(0.0275, 0.3), (0.03, 0.302), (0.03, 0.548), (0.0275, 0.56)], 24, "gunmetal", closed=(False, False)).moved(at(-0.005, 0, 0)), "gunmetal", "gun", sharp=40, uv=(0, 1, 0))
    holes = []
    for k in range(5):
        for j in range(8):
            a = j / 8 * 2 * math.pi + (k % 2) * math.pi / 8
            d = np.array([math.cos(a), 0, math.sin(a)])
            c = np.array([-0.005, 0.33 + k * 0.045, 0]) + d * 0.0302
            holes.append(along(lathe([(0.0, 0.0), (0.007, 0.0), (0.007, 0.0006), (0.0, 0.0006)], 10, "black"), d).moved(at(*c)))
            holes.append(along(lathe([(0.0078, 0.0), (0.0068, 0.0009), (0.0068, 0.0012)], 10, "steelDark", closed=(False, False)), d).moved(at(*c)))
    Piece("holes", Shape.join(holes), "black", "gun", role="detail")
    Piece("frontcap", lathe([(0.012, 0.555), (0.031, 0.555), (0.031, 0.572), (0.012, 0.572)], 24, "steelDark", closed=(False, False)).moved(at(-0.005, 0, 0)), "steelDark", "gun")
    Piece("foresight", box((0.02, 0.008, 0.004), (-0.044, 0.565, 0), "steelDark"), "steelDark", "gun", bevel=0.001, segments=1)
    Piece("barrel", lathe([(0.0105, 0.57), (0.0105, 0.74)], 14, "gunmetal", closed=(False, False)).moved(at(-0.005, 0, 0)), "gunmetal", "gun", uv=(0, 1, 0))
    Piece("hider", lathe([(0.0, 0.735), (0.012, 0.735), (0.0155, 0.782), (0.0105, 0.785), (0.0065, 0.785), (0.0065, 0.76), (0.0, 0.76)], 18, "gunmetal").moved(at(-0.005, 0, 0)), "gunmetal", "gun", sharp=40)
    # The carrying handle and its clamp.
    Piece("clamp", lathe([(0.0305, 0.29), (0.034, 0.292), (0.034, 0.31), (0.0305, 0.312)], 20, "steelDark", closed=(False, False)).moved(at(-0.005, 0, 0)), "steelDark", "gun")
    Piece("handle", tube([(-0.034, 0.27, 0), (-0.07, 0.28, 0), (-0.078, 0.3, 0), (-0.07, 0.33, 0), (-0.034, 0.34, 0)], 0.0055, n=10, paint="steelDark", samples=24), "steelDark", "gun")
    Piece("handlegrip", lathe([(0.0, -0.02), (0.0085, -0.02), (0.009, 0.0), (0.0085, 0.02), (0.0, 0.02)], 14, "polymer").moved(at(-0.0775, 0.305, 0)), "polymer", "gun", subdiv=1)
    # The bipod, folded forward under the jacket: its collar, two legs, their feet.
    Piece("bicollar", lathe([(0.0302, 0.46), (0.035, 0.462), (0.035, 0.48), (0.0302, 0.482)], 20, "steelDark", closed=(False, False)).moved(at(-0.005, 0, 0)), "steelDark", "gun")
    for z in (-0.016, 0.016):
        leg = tube([(0.03, 0.47, z), (0.04, 0.56, z * 1.3), (0.045, 0.66, z * 1.5)], 0.0045, 0.004, n=8, paint="steelDark", samples=12)
        Piece(f"leg{z}", leg, "steelDark", "gun")
        Piece(f"foot{z}", ellipsoid((0.006, 0.012, 0.006), (0.046, 0.668, z * 1.5), "steelDark", 10, 8), "steelDark", "gun")
    # The belt: rounds in their links, hanging out of the feed in a curve.
    path = catmull(np.array([(-0.012, 0.085, 0.045), (0.02, 0.08, 0.05), (0.06, 0.04, 0.052), (0.09, -0.02, 0.05), (0.11, -0.09, 0.048)]), 60)
    L = np.cumsum(np.r_[0, np.linalg.norm(np.diff(path, axis=0), axis=1)])
    for i, s in enumerate(np.arange(0.012, L[-1], 0.0135)[:11]):
        k = np.searchsorted(L, s)
        c = path[min(k, len(path) - 1)]
        case = lathe([(0.0, -0.028), (0.0058, -0.028), (0.0058, -0.026), (0.0052, -0.025), (0.0058, -0.024), (0.0058, 0.006), (0.0044, 0.012), (0.0035, 0.016)], 12, "brass", closed=(True, False))
        bullet = lathe([(0.0035, 0.015), (0.0036, 0.022), (0.0024, 0.032), (0.0, 0.037)], 12, "bronze")
        Piece(f"case{i}", along(case, (0, 0, 1)).moved(at(*c)), "brass", "gun")
        Piece(f"bullet{i}", along(bullet, (0, 0, 1)).moved(at(*c)), "bronze", "gun")
        Piece(f"link{i}", along(lathe([(0.0062, -0.012), (0.0068, -0.012), (0.0068, 0.0), (0.0062, 0.0)], 12, "steelDark", closed=(False, False)), (0, 0, 1)).moved(at(*c)), "steelDark", "gun")
    return {"bones": ["gun"]}


# ─────────────── what flies (each along +x, its middle at the origin) ───────────────
def shot_arrow():
    """An arrow: an ash shaft, a forged steel head on its socket, three barred fletchings bound on, a horn nock."""
    Piece("shaft", along(lathe([(0.0, -0.3), (0.0055, -0.3), (0.0058, 0.0), (0.0052, 0.27), (0.0, 0.272)], 10, "ash"), (1, 0, 0)), "ash", "shot")
    head = lathe([(0.0, 0.0), (0.006, 0.0), (0.0062, 0.025), (0.0058, 0.03)], 10, "steelDark", closed=(True, False))
    Piece("socket", along(head, (1, 0, 0)).moved(at(0.265, 0, 0)), "steelDark", "shot")
    blade = []
    for x in np.linspace(0.29, 0.375, 10):
        u = (x - 0.29) / 0.085
        w = 0.016 * max(1 - u, 0) ** 0.9 + 0.0004
        blade.append([(0.0035 * (1 - u) + 0.0003, 0.0), (0.0, w), (-0.0035 * (1 - u) - 0.0003, 0.0), (0.0, -w)])
    Piece("head", sweep([(x, 0, 0) for x in np.linspace(0.29, 0.375, 10)], blade, up=(0, 0, 1)), "steel", "shot", sharp=30)
    for k in range(3):
        a = k / 3 * 2 * math.pi + math.pi / 2
        d = np.array([0, math.cos(a), math.sin(a)])
        vane = []
        for x in np.linspace(-0.285, -0.18, 12):
            u = (x + 0.285) / 0.105
            h = 0.022 * math.sin(math.pi * min(1, u * 1.25)) ** 0.7 * (1 - 0.3 * u) + 0.001
            vane.append((x, h))
        pts = [(x, 0.0) for x, _ in vane] + [(x, h) for x, h in vane[::-1]]
        outline = [(x, h) for x, h in vane] + [(x, 0.0) for x, _ in vane[::-1]]
        f = plate(outline, 0.0008, rings=3, centre=(-0.23, 0.008))
        # (Laid along the shaft, standing out from it along d.)
        R = np.eye(4)
        R[:3, 0] = (1, 0, 0)
        R[:3, 1] = d
        R[:3, 2] = np.cross((1, 0, 0), d)
        f = f.moved(R @ at(0, 0.005, 0))
        Piece(f"fletch{k}", f, "feather", "shot", grain=lambda P: np.stack([P[:, 0] * 0.3, np.linalg.norm(P[:, 1:], axis=1), P[:, 0] * 0.2], 1))
    for x in (-0.29, -0.178):
        Piece(f"bind{x}", ring((x, 0, 0), (1, 0, 0), 0.006, 0.0012, n=12, kind="linen"), "linen", "shot")
    Piece("nock", along(lathe([(0.0, 0.0), (0.0062, 0.0), (0.0064, 0.014), (0.0, 0.016)], 10, "horn"), (-1, 0, 0)).moved(at(-0.296, 0, 0)), "horn", "shot")
    return {"bones": ["shot"]}


def shot_rock():
    Piece("stone", rock((0, 0, 0), (0.07, 0.058, 0.066), seed=21, n=22, m=16), "stone", "shot")
    return {"bones": ["shot"]}


def shot_ball():
    """A cast iron ball: its seam, a sprue's stub, pitted."""
    b = ellipsoid((0.1, 0.1, 0.1), (0, 0, 0), "iron", 32, 22)
    b.v += norm(b.v) * (0.0006 * fbm(b.v * 60, 3, 9))[:, None]
    Piece("ball", b, "iron", "shot", subdiv=1)
    Piece("seam", ring((0, 0, 0), (0, 0, 1), 0.1, 0.0012, n=48, kind="iron"), "iron", "shot")
    Piece("sprue", along(lathe([(0.0, 0.0), (0.012, 0.0), (0.009, 0.006), (0.0, 0.007)], 12, "iron"), (0, 1, 0)).moved(at(0, 0.098, 0)), "iron", "shot")
    return {"bones": ["shot"]}


def shot_shell():
    """A shell: a steel body with its ogive, a copper driving band, a tracer at its base."""
    Piece("body", along(dense_lathe([(0.0, -0.11), (0.028, -0.11), (0.03, -0.1), (0.03, 0.02), (0.027, 0.06), (0.018, 0.095), (0.006, 0.11), (0.0, 0.112)], 24, "steelDark", step=0.01), (1, 0, 0)), "steelDark", "shot", subdiv=1)
    Piece("band", along(lathe([(0.0298, -0.085), (0.0318, -0.083), (0.0318, -0.067), (0.0298, -0.065)], 24, "bronze", closed=(False, False)), (1, 0, 0)), "bronze", "shot")
    Piece("tracer", along(lathe([(0.0, -0.112), (0.012, -0.112), (0.012, -0.108)], 16, "brass", closed=(True, False)), (1, 0, 0)), "brass", "shot")
    return {"bones": ["shot"]}


def shot_bomb():
    """A bomb: a painted body, a nose fuze, a band, four fins in a box tail with their struts."""
    Piece("body", along(dense_lathe([(0.0, -0.33), (0.05, -0.32), (0.11, -0.16), (0.13, -0.05), (0.13, 0.08), (0.11, 0.2), (0.06, 0.29), (0.025, 0.31), (0.0, 0.315)], 28, "paintPlain", step=0.02), (1, 0, 0)), "paintPlain", "shot", subdiv=1)
    Piece("fuze", along(lathe([(0.0, 0.3), (0.022, 0.3), (0.02, 0.33), (0.012, 0.345), (0.0, 0.348)], 16, "brass"), (1, 0, 0)), "brass", "shot", subdiv=1)
    Piece("band", along(lathe([(0.1305, 0.03), (0.132, 0.032), (0.132, 0.06), (0.1305, 0.062)], 32, "gilt", closed=(False, False)), (1, 0, 0)), "gilt", "shot")
    Piece("lug", Shape.join([box((0.018, 0.012, 0.03), (0, 0.13, 0), "steelDark"), box((0.03, 0.02, 0.008), (0.0, 0.142, 0), "steelDark")]), "steelDark", "shot", bevel=0.002, segments=1)
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4
        d = np.array([0, math.cos(a), math.sin(a)])
        fin = plate([(-0.43, 0.0), (-0.3, 0.0), (-0.24, 0.0), (-0.32, 0.168), (-0.43, 0.168)], 0.004, rings=2)
        R = np.eye(4)
        R[:3, 0] = (1, 0, 0)
        R[:3, 1] = d
        R[:3, 2] = np.cross((1, 0, 0), d)
        Piece(f"fin{k}", fin.moved(R @ at(0, 0.03, 0)), "paintPlain", "shot", bevel=0.0015, segments=1)
    box_ = lathe([(0.2, -0.43), (0.2, -0.37)], 4, "paintPlain", closed=(False, False))
    inner = lathe([(0.194, -0.37), (0.194, -0.43)], 4, "paintPlain", closed=(False, False))
    tail = Shape.join([box_, inner, lathe([(0.194, -0.43), (0.2, -0.43)], 4, "paintPlain", closed=(False, False)), lathe([(0.2, -0.37), (0.194, -0.37)], 4, "paintPlain", closed=(False, False))])
    Piece("finbox", along(tail.moved(rot("y", math.pi / 4)), (1, 0, 0)), "paintPlain", "shot")
    return {"bones": ["shot"]}


def satin(path):
    """The steel and brass satin, not mirrors (green roughness, blue metal): a held blade turns to every side of the
    sky at once, and in the game's light (the sky's reflection at about half strength, no room round it) a thin,
    polished metal edge-on shows little but the dark below, so its metal is a third of Blender's and its roughness
    at least 0.42; the baked colour then reads as the steel's own grey, lit, with a soft sheen."""
    from PIL import Image
    m = np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
    metal = m[..., 2] / 255
    m[..., 1] = np.maximum(m[..., 1], 255 * 0.42 * np.clip(metal * 2 - 0.4, 0, 1))
    m[..., 2] *= 0.35
    Image.fromarray(m.round().astype(np.uint8)).save(path)


ARMS = [
    ("w00.glb", club),
    ("w01.glb", sling),
    ("w02.glb", spear),
    ("w10.glb", sword_and_shield),
    ("w11.glb", bow),
    ("w12.glb", lance),
    ("w20.glb", lambda: musket(True)),
    ("w21.glb", lambda: musket(False)),
    ("w30.glb", rifle),
    ("w31.glb", machine_gun),
]
SHOTS = [("sarrow.glb", shot_arrow), ("srock.glb", shot_rock), ("sball.glb", shot_ball), ("sshell.glb", shot_shell), ("sbomb.glb", shot_bomb)]

if __name__ == "__main__":
    os.makedirs(M.OUT, exist_ok=True)
    os.makedirs(M.WORK, exist_ok=True)
    base_tex = M.TEX
    only = os.environ.get("ONLY", "").split(",") if os.environ.get("ONLY") else None
    for which in WHICH:
        reset()
        M.PIECES.clear()
        M.MATS.clear()
        # (The bones by place: each GLB names its own in its extras.)
        M.BONES[:] = ["club", "hand", "spear", "sword", "shield", "bow", "lance", "gun", "shot"]
        M.TEX = base_tex if which == "arms" else max(512, base_tex // 2)
        units = []
        for g, (file, make) in enumerate(ARMS if which == "arms" else SHOTS):
            M.GROUP[0] = g
            M.OFFSET[0] = np.array([g * 1.2, 3.0, 0.0])
            ex = make()
            # (Each GLB's joints numbered from 0 in its own bones' order.)
            units.append((file, ex))
        # Renumbered per unit: a piece's joint is its bone's place in its own unit's list.
        for p in M.PIECES:
            names = units[p.group][1]["bones"]
            b = names.index(M.BONES[p.bone])
            if b != p.bone:
                a = p.part.obj.data.attributes["bone"]
                a.data.foreach_set("value", np.full(len(a.data), b, dtype=np.float32))
                p.bone = b
        low, hi, details = M.build_groups(which, units)
        satin(os.path.join(M.WORK, "tex", f"{which}_m.png"))
        M.GROUP[0], M.OFFSET[0] = 0, np.zeros(3)
        if os.environ.get("PREVIEW"):
            objs = [hi] + [p.part.obj for p in details]
            n = len(units)
            M.preview(os.path.join(M.WORK, f"{which}.png"), objs, (n * 0.6 - 0.6, 4.6, 2.6), (n * 0.6 - 0.6, 3.25, 0.0), size=(1800, 700))
