"""
What the fishing game's catches share (run inside Blender, headless; see README.md here): a fish's body lofted
round its length from side and top profiles, its fins as ruled sheets between a base on the body and an outline,
the eyes, barbels and bills; the picture layout (each side of the body an island of its own, the fins and the eyes
packed below); the pictures worked out texel by texel from where each texel lies on the fish (scales, patterns,
fin rays, the eye); Cycles' ambient occlusion baked onto that layout; and the GLB.

The game's frame: the mouth at the origin, the body along -x, y up, z across (+z the fish's right side as it hangs
before the angler). Lengths in the specs are in body lengths (`L`, snout to the tail's base); the whole fish, tail
fin included, is `TOTAL` long.
"""
import math, os, json, struct
import numpy as np

TOTAL = 1.15


# ─────────────── small maths ───────────────


def pchip(xk, yk, x):
    """Monotone cubic through (xk, yk) (Fritsch-Carlson), at x."""
    xk, yk = np.asarray(xk, float), np.asarray(yk, float)
    x = np.asarray(x, float)
    if len(xk) == 1:
        return np.full_like(x, yk[0])
    h = np.diff(xk)
    d = np.diff(yk) / h
    m = np.zeros_like(yk)
    for i in range(1, len(xk) - 1):
        if d[i - 1] * d[i] > 0:
            w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
            m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    m[0], m[-1] = d[0], d[-1]
    i = np.clip(np.searchsorted(xk, x) - 1, 0, len(xk) - 2)
    t = np.clip((x - xk[i]) / h[i], 0, 1)
    t2, t3 = t * t, t * t * t
    return (2 * t3 - 3 * t2 + 1) * yk[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * yk[i + 1] + (t3 - t2) * h[i] * m[i + 1]


def sstep(a, b, v):
    u = np.clip((np.asarray(v, float) - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def norm(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def hash2(i, j, seed=0):
    """A repeatable random number in [0, 1) for each lattice point."""
    h = np.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453
    return h - np.floor(h)


def vnoise(x, y, seed=0):
    i, j = np.floor(x), np.floor(y)
    fx, fy = x - i, y - j
    ux, uy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a, b = hash2(i, j, seed), hash2(i + 1, j, seed)
    c, d = hash2(i, j + 1, seed), hash2(i + 1, j + 1, seed)
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy


def fbm(x, y, octaves=4, seed=0):
    total, amp, f, norm_ = 0.0, 0.5, 1.0, 0.0
    for o in range(octaves):
        total = total + amp * vnoise(x * f, y * f, seed + o * 13)
        norm_ += amp
        amp *= 0.5
        f *= 2.03
    return total / norm_


def cells(x, y, seed=0, jitter=0.8):
    """Worley noise: the distance to the nearest of one random point per unit cell, and that point's own random."""
    i, j = np.floor(x), np.floor(y)
    best = np.full(np.shape(x), 9.0)
    rnd = np.zeros(np.shape(x))
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            ci, cj = i + di, j + dj
            px = ci + 0.5 + (hash2(ci, cj, seed) - 0.5) * jitter
            py = cj + 0.5 + (hash2(ci, cj, seed + 7) - 0.5) * jitter
            d = np.hypot(x - px, y - py)
            near = d < best
            best = np.where(near, d, best)
            rnd = np.where(near, hash2(ci, cj, seed + 19), rnd)
    return best, rnd


def hexc(h):
    """A colour '#rrggbb' as linear rgb."""
    h = h.lstrip("#")
    c = np.array([int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def mix(a, b, t):
    t = np.asarray(t, float)[..., None]
    return np.asarray(a) * (1 - t) + np.asarray(b) * t


# ─────────────── the body ───────────────


class Body:
    """
    The body from its profiles: at each place s along it (0 the snout, 1 the tail's base) the height of the back
    above the mouth's level (`top`), the depth of the belly below it (`bot`) and the half width (`w`), in body
    lengths; each cross-section a superellipse of exponent `p`. Interpolated over √s, so that the snout is rounded.
    """

    def __init__(self, spec):
        self.L = spec["L"] * TOTAL
        pr = np.array(spec["prof"], float)
        self.ks = np.sqrt(pr[:, 0])
        self.kt, self.kb, self.kw = pr[:, 1], pr[:, 2], pr[:, 3]
        self.p = spec.get("p", 2.0)
        # The fish's own sides may differ (a flatfish's eyed side is the rounder): its +z side is `bulge` times as wide.
        self.bulge = spec.get("bulge", 1.0)
        self.spec = spec
        self.dents = []

    def prof(self, s):
        u = np.sqrt(np.clip(s, 0, 1))
        L = self.L
        return pchip(self.ks, self.kt, u) * L, pchip(self.ks, self.kb, u) * L, pchip(self.ks, self.kw, u) * L

    def ring(self, s, th):
        """Points (x, y, z) at s and angles th (0 the back, pi/2 the +z side, pi the belly), and the outward direction in the section."""
        top, bot, w = self.prof(s)
        c, sn = np.cos(th), np.sin(th)
        e = 2.0 / self.p
        R = np.where(c >= 0, top, bot)
        y = R * np.sign(c) * np.abs(c) ** e
        ww = w * np.where(sn > 0, self.bulge, 1.0)
        z = ww * np.sign(sn) * np.abs(sn) ** e
        x = -np.asarray(s, float) * self.L + 0 * y
        # The section's outward direction (the gradient of the superellipse).
        gy = np.sign(c) * np.abs(c) ** (2 - e) / np.maximum(R, 1e-6)
        gz = np.sign(sn) * np.abs(sn) ** (2 - e) / np.maximum(ww, 1e-6)
        g = np.hypot(gy, gz) + 1e-12
        return x, y, z, gy / g, gz / g

    def dent(self, s, th):
        """How far the surface is pushed out (+) or in (-) here: the mouth's groove, the gill cover's step."""
        sp = self.spec
        out = np.zeros(np.broadcast(np.asarray(s), np.asarray(th)).shape)
        x, y, z, _, _ = self.ring(s, th)
        L = self.L
        m = sp.get("mouth")
        if m:
            sm, y0, y1 = m["s"], m["y0"] * L, m["y1"] * L
            ym = y0 + (y1 - y0) * np.clip(s / sm, 0, 1)
            width = m.get("w", 0.012) * L
            fade = 1 - sstep(sm * 0.85, sm * 1.05, s)
            out = out - m.get("depth", 0.012) * L * np.exp(-(((y - ym) / width) ** 2)) * fade
        if sp.get("gill"):
            # The gill cover stands a little proud just ahead of its edge (fading toward the head).
            edge = gill_edge(self, s, y)
            out = out + sp["gill"].get("step", 0.0022) * L * sstep(0.0, 0.012, -edge) * (1 - sstep(0.05, 0.2, -edge))
        return out


def gill_edge(body, s, y):
    """Where the gill cover's edge is, as s past it (+ behind the edge): a curve bowed back at its middle."""
    o = body.spec.get("gill")
    if not o:
        return np.full(np.shape(s), 1.0)
    L = body.L
    top, bot, _ = body.prof(np.full(np.shape(s), o["s"]))
    yc = (top - bot) / 2
    half = (top + bot) / 2 * 0.95
    q = np.clip((y - yc) / half, -1, 1)
    so = o["s"] + o.get("bow", 0.05) * (1 - q * q) - o.get("lean", 0.0) * q
    return s - so


# ─────────────── meshes ───────────────


class Mesh:
    """Vertices, triangles with each corner's uv, per vertex the joint position along x (for the skin), and parts."""

    def __init__(self):
        self.V, self.T, self.UV, self.prim = [], [], [], []
        self.n = 0

    def add(self, V, T, UV, prim):
        """V (n, 3) vertices, T (m, 3) triangles into V, UV (m, 3, 2) each corner's uv, prim "body" or "fin"."""
        V = np.asarray(V, float)
        self.V.append(V)
        self.T.append(np.asarray(T, np.int64) + self.n)
        self.UV.append(np.asarray(UV, float))
        self.prim.append(np.full(len(T), 0 if prim == "body" else 1))
        self.n += len(V)

    def done(self):
        return np.concatenate(self.V), np.concatenate(self.T), np.concatenate(self.UV), np.concatenate(self.prim)


def grid_tris(rows, cols, wrap=False):
    """Two triangles per cell of a rows x cols grid of vertices (row-major)."""
    T = []
    cc = cols if wrap else cols - 1
    for i in range(rows - 1):
        for j in range(cc):
            j2 = (j + 1) % cols
            a, b, c, d = i * cols + j, i * cols + j2, (i + 1) * cols + j2, (i + 1) * cols + j
            T.append((a, b, c))
            T.append((a, c, d))
    return np.array(T, np.int64)


def body_mesh(mesh, body, rect_r, rect_l, m=160, n=72):
    """
    The body: `m` rings along it (closer at the snout and the tail), `n` round (even, so that the back and the belly
    are on rings' vertices: the islands meet there). The +z side's uv in `rect_r`, the -z side's in `rect_l`
    (u0, v0, u1, v1): u along s, v from the back down to the belly.
    """
    t = np.linspace(0, 1, m)
    s = 0.5 - 0.5 * np.cos(np.pi * t)
    s = 0.35 * s + 0.65 * t
    s[0] = 0.0015
    th = np.linspace(0, 2 * np.pi, n, endpoint=False)
    S, TH = np.meshgrid(s, th, indexing="ij")
    x, y, z, ny, nz = body.ring(S, TH)
    d = body.dent(S, TH)
    y = y + ny * d
    z = z + nz * d
    V = np.stack([x, y, z], -1).reshape(-1, 3)
    # The snout's tip and the closed end behind the tail fin's base.
    top0, bot0, _ = body.prof(np.array([0.0]))
    tip = np.array([[0.0015 * body.L * 0.2, float((top0 - bot0)[0]) * 0.5, 0.0]])
    tail_end = np.array([[-body.L * 1.05, float(np.mean(y[-1])), 0.0]])
    V = np.concatenate([V, tip, tail_end])
    T = grid_tris(m, n, wrap=True)

    def uv_of(si, thi):
        side = np.where((thi > 1e-6) & (thi < np.pi - 1e-6), 1, 0)
        return side

    UV = np.zeros((len(T), 3, 2))
    flat_s = np.repeat(s, n)
    flat_th = np.tile(th, m)
    keep = []
    for k, tri in enumerate(T):
        ths = flat_th[tri]
        # A cell on the +z side has its angles in [0, pi]; else the -z side (2pi taken as 0's other end).
        mid = np.mean(np.where(ths < 1e-9, np.where(np.max(ths) > np.pi + 1e-6, 2 * np.pi, 0), ths))
        right = mid < np.pi
        tt = ths.copy()
        if not right:
            tt = np.where(tt < 1e-9, 2 * np.pi, tt)
        UV[k] = island_uv(flat_s[tri], tt, right, rect_r, rect_l)
    # Caps: the snout's apex and the tail's end.
    ia, ie = m * n, m * n + 1
    capT, capUV = [], []
    for j in range(n):
        j2 = (j + 1) % n
        a, b = j, j2
        capT.append((ia, b, a))
        tha, thb = th[j], th[j2] if j2 else 2 * np.pi
        right = (tha + thb) / 2 < np.pi
        sa = np.array([0.0, s[0], s[0]])
        capUV.append(island_uv(sa, np.array([(tha + thb) / 2, thb, tha]), right, rect_r, rect_l))
        a, b = (m - 1) * n + j, (m - 1) * n + j2
        capT.append((ie, a, b))
        capUV.append(island_uv(np.array([1.0, 1.0, 1.0]), np.array([(tha + thb) / 2, tha, thb]), right, rect_r, rect_l))
    T = np.concatenate([T, np.array(capT)])
    UV = np.concatenate([UV, np.array(capUV)])
    # (Wound so that the faces look outward.)
    mesh.add(V, T[:, [0, 2, 1]], UV[:, [0, 2, 1]], "body")


def island_uv(s, th, right, rect_r, rect_l):
    """uv of points (s, th) on the body: the +z side's island (th 0..pi), or the -z side's (th 2pi..pi), back at the top."""
    if right:
        u0, v0, u1, v1 = rect_r
        v = th / np.pi
    else:
        u0, v0, u1, v1 = rect_l
        v = (2 * np.pi - th) / np.pi
    return np.stack([u0 + (u1 - u0) * s, v0 + (v1 - v0) * v], -1)


def sheet(mesh, B, E, rect, na, nr, prim="fin", ripple=0.0, rays=10, normal=None, cup=0.0, flip=False):
    """
    A fin: a ruled sheet from its base B(a) to its edge E(a) (arrays of points, `na` each), `nr` steps along each ray;
    rippled across its rays (`ripple` metres, `rays` of them) and cupped (`cup`), its uv `rect` (u along a, v along r).
    """
    r = np.linspace(0, 1, nr)
    a = np.linspace(0, 1, na)
    P = B[:, None, :] + (E - B)[:, None, :] * r[None, :, None]
    if normal is None:
        da = np.gradient(B + (E - B) * 0.6, axis=0)
        nrm = norm(np.cross(da, E - B))
    else:
        nrm = np.broadcast_to(np.asarray(normal, float), (na, 3))
    wave = ripple * np.sin(np.pi * a * rays * 2)[:, None] * np.sqrt(r)[None, :] + cup * (r * r)[None, :] * np.sin(np.pi * a)[:, None]
    P = P + nrm[:, None, :] * wave[..., None]
    V = P.reshape(-1, 3)
    T = grid_tris(na, nr)
    u0, v0, u1, v1 = rect
    AU = np.repeat(a, nr)
    RV = np.tile(r, na)
    uvv = np.stack([u0 + (u1 - u0) * AU, v0 + (v1 - v0) * RV], -1)
    if flip:
        T = T[:, ::-1]
    mesh.add(V, T, uvv[T], prim)


def tube(mesh, path, r0, r1, rect, n=10, prim="body"):
    """A tapering tube along `path` (k, 3), closed at its end; uv round it and along it in `rect`."""
    path = np.asarray(path, float)
    k = len(path)
    tg = norm(np.gradient(path, axis=0))
    ref = np.array([0, 1.0, 0])
    rings = []
    for i in range(k):
        u = ref - np.dot(ref, tg[i]) * tg[i]
        if np.linalg.norm(u) < 1e-6:
            u = np.array([0, 0, 1.0])
        u = norm(u)
        v = np.cross(tg[i], u)
        rr = r0 + (r1 - r0) * i / (k - 1)
        ang = np.linspace(0, 2 * np.pi, n + 1)
        rings.append(path[i] + rr * (np.cos(ang)[:, None] * u + np.sin(ang)[:, None] * v))
    V = np.concatenate(rings + [path[-1:] + tg[-1:] * r1])
    T = grid_tris(k, n + 1)
    u0, v0, u1, v1 = rect
    UVv = np.zeros((len(V), 2))
    for i in range(k):
        for j in range(n + 1):
            UVv[i * (n + 1) + j] = (u0 + (u1 - u0) * j / n, v0 + (v1 - v0) * i / (k - 1))
    UVv[-1] = (u0 + (u1 - u0) * 0.5, v1)
    cap = [(len(V) - 1, (k - 1) * (n + 1) + j, (k - 1) * (n + 1) + j + 1) for j in range(n)]
    T = np.concatenate([T, np.array(cap)])
    mesh.add(V, T, UVv[T], prim)


def eyeball(mesh, centre, axis, radius, rect, nlat=18, nlon=28):
    """An eye: a sphere looking along `axis`, its uv by the angle from that axis (`rect`: the iris at its middle)."""
    axis = norm(axis)
    u = norm(np.cross(axis, [0, 1.0, 0]) if abs(axis[1]) < 0.9 else np.cross(axis, [1.0, 0, 0]))
    v = np.cross(axis, u)
    lat = np.linspace(0, np.pi, nlat)
    lon = np.linspace(0, 2 * np.pi, nlon + 1)
    L, O = np.meshgrid(lat, lon, indexing="ij")
    # The cornea stands a little proud of the ball.
    bulge = 1 + 0.12 * np.clip(np.cos(L), 0, 1) ** 3
    dirs = np.cos(L)[..., None] * axis + np.sin(L)[..., None] * (np.cos(O)[..., None] * u + np.sin(O)[..., None] * v)
    P = centre + radius * bulge[..., None] * dirs
    V = P.reshape(-1, 3)
    T = grid_tris(nlat, nlon + 1)[:, [0, 2, 1]]
    u0, v0, u1, v1 = rect
    # Polar layout: the eye's front at the rect's middle, its back at the rim.
    rr = (L / np.pi * 0.5).reshape(-1)
    oo = O.reshape(-1)
    UVv = np.stack([u0 + (u1 - u0) * (0.5 + rr * np.cos(oo)), v0 + (v1 - v0) * (0.5 + rr * np.sin(oo))], -1)
    mesh.add(V, T, UVv[T], "body")


# ─────────────── the picture's layout ───────────────


def shelf_pack(sizes, region, pad):
    """Rects for (w, h) sizes in `region` (u0, v0, u1, v1), all scaled alike as large as they fit, in shelves."""
    u0, v0, u1, v1 = region
    W, H = u1 - u0, v1 - v0
    order = sorted(range(len(sizes)), key=lambda i: -sizes[i][1])

    def fit(k):
        x, y, shelf, out = 0.0, 0.0, 0.0, {}
        for i in order:
            w, h = sizes[i][0] * k, sizes[i][1] * k
            if x + w > W:
                x, y, shelf = 0.0, y + shelf + pad, 0.0
            if y + h > H or w > W:
                return None
            out[i] = (u0 + x, v0 + y, u0 + x + w, v0 + y + h)
            x += w + pad
            shelf = max(shelf, h)
        return out

    lo, hi = 0.01, 20.0
    for _ in range(40):
        mid = (lo + hi) / 2
        if fit(mid):
            lo = mid
        else:
            hi = mid
    return fit(lo)


# ─────────────── the skin's joints ───────────────


def skin_weights(x, joints):
    """Two joints per vertex and the first's weight, by where along the body (x) it is: tents round each bone's middle."""
    J = np.asarray(joints)  # joint places along x, descending (0 at the mouth)
    nb = len(J)
    ends = np.append(J, J[-1] - 0.6)
    mids = (ends[:-1] + ends[1:]) / 2
    # Bone k's tent peaks at its middle; a vertex between two middles is shared by those two bones.
    xs = -np.asarray(x)
    m = -mids
    k = np.clip(np.searchsorted(m, xs) - 1, -1, nb - 1)
    j0 = np.clip(k, 0, nb - 1)
    j1 = np.clip(k + 1, 0, nb - 1)
    span = np.where(j1 > j0, m[j1] - m[j0], 1.0)
    t = np.where(j1 > j0, np.clip((xs - m[j0]) / span, 0, 1), 0.0)
    return np.stack([j0, j1], 1), 1 - t


# ─────────────── the GLB ───────────────


def write_glb(path, prims, extras):
    """
    As 시대 전쟁's (tools/blender/erawar/units/machine.py): POSITION SHORT (its box in the node's extras), NORMAL
    BYTE, TEXCOORD_0 SHORT x1/4096, _SKIN UBYTE (joint, joint, first weight, light), COLOR_0 UBYTE (the picture's
    colour, for the processor's look).
    """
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
        c0[:, :4] = np.round(np.clip(d["C0"], 0, 1) * 255)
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
        nodes.append({"name": name, "mesh": len(meshes) - 1, "extras": {"lo": lo.tolist(), "hi": hi.tolist()}})
    while len(blob) % 4:
        blob += b"\0"
    doc = {
        "asset": {"version": "2.0", "generator": "tools/blender/fishing/fish.py", "extras": extras},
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
