"""
The fish's pictures, worked out texel by texel from where each texel lies on the fish (plain numpy; fishlib's frame):
the body's colour (back, flank and belly, the kind's own marks), its scales (rows of overlapping scales, each a
little raised toward its free edge, darker at its rim), the lateral line, the gill cover's edge and the mouth; the
fins' membrane and rays (the rays more opaque, the membrane see-through, spines standing out of a notched membrane);
the eye (iris, pupil, a wet cornea). Each gives colour (linear rgb), alpha, height (metres, made into the relief),
roughness and metal.
"""
import numpy as np
from fishlib import hexc, mix, sstep, fbm, vnoise, cells, gill_edge, norm


def relief(H, P, strength=1.0):
    """Tangent-space normals from a height field H over the texels whose surface points are P (u along columns, v along rows)."""
    du = np.linalg.norm(np.gradient(P, axis=1), axis=-1) + 1e-7
    dv = np.linalg.norm(np.gradient(P, axis=0), axis=-1) + 1e-7
    gx = np.gradient(H, axis=1) / du * strength
    gy = np.gradient(H, axis=0) / dv * strength
    n = np.stack([-gx, -gy, np.ones_like(H)], -1)
    return norm(n)


def scales(X, A, size, seed=0):
    """
    Overlapping scales in rows along X (toward the tail) and round A (down the side): the scale on top here (the one
    nearest the head of those whose disc covers the point), how far toward its free edge the point is (0..1), and
    a rim mask (its free edge). Staggered rows; each scale a little uneven.
    """
    # Columns of scales `sx` apart toward the tail, each column's scales `sy` apart down the side, every other
    # column half a scale lower; each scale's disc reaches over the next column (the classic overlapping rows).
    sx, sy = size * 0.56, size
    i0 = np.floor(X / sx)
    best_i = np.full(X.shape, 1e9)
    best_q = np.zeros(X.shape)
    best_d = np.full(X.shape, 9.0)
    R = size * 0.6
    for di in (-2, -1, 0, 1):
        i = i0 + di
        off = 0.5 * np.mod(i, 2)
        j0 = np.floor(A / sy - off)
        for dj in (-1, 0, 1):
            j = j0 + dj
            cx = i * sx + (vnoise(i * 3.1, j * 1.7, seed) - 0.5) * size * 0.12
            cy = (j + off + 0.5) * sy + (vnoise(i * 2.3, j * 4.1, seed + 3) - 0.5) * size * 0.12
            dx, dy = X - cx, A - cy
            d = np.hypot(dx * 1.0, dy * 1.05)
            cover = d < R
            better = cover & ((i < best_i) | ((i == best_i) & (d < best_d)))
            best_i = np.where(better, i, best_i)
            best_d = np.where(better, d, best_d)
            best_q = np.where(better, np.clip((dx + R) / (2 * R), 0, 1), best_q)
    rim = sstep(0.78, 0.97, best_d / R)
    return best_q, rim, best_d / R


def body_texels(body, s, th):
    """The surface at texels (s, th): its points, its height above the belly (0 belly .. 1 back), its arc from the back."""
    x, y, z, ny, nz = body.ring(s, th)
    d = body.dent(s, th)
    y = y + ny * d
    z = z + nz * d
    P = np.stack([x, y, z], -1)
    top, bot, w = body.prof(s)
    yn = np.clip((y + bot) / np.maximum(top + bot, 1e-6), 0, 1)
    step = np.linalg.norm(np.diff(P, axis=0), axis=-1)
    A = np.concatenate([np.zeros((1, P.shape[1])), np.cumsum(step, axis=0)], 0)
    return P, yn, A, d


def paint_body(spec, body, s, th, side):
    """One side of the body (side +1 the +z, -1 the -z): colour, height, roughness, metal over its texels."""
    sk = spec["skin"]
    L = body.L
    P, yn, A, dent = body_texels(body, s, th)
    x, y = P[..., 0], P[..., 1]
    X = s * L
    seed = spec.get("seed", 1) + (0 if side > 0 else 50)
    # Back, flank and belly, the boundaries a little broken.
    wob = (fbm(X / L * 9, y / L * 9, 3, seed) - 0.5) * sk.get("wobble", 0.06)
    t = yn + wob
    col = mix(hexc(sk["belly"]), hexc(sk["flank"]), sstep(sk.get("belly_at", 0.22) - 0.08, sk.get("belly_at", 0.22) + 0.1, t))
    col = mix(col, hexc(sk["back"]), sstep(sk.get("back_at", 0.62) - 0.12, sk.get("back_at", 0.62) + 0.14, t))
    if side < 0 and sk.get("under"):
        # (A flatfish's blind side: pale all over.)
        col = np.broadcast_to(hexc(sk["under"]), col.shape) * (0.92 + 0.08 * fbm(X / L * 12, y / L * 12, 3, seed)[..., None])
    H = np.zeros(s.shape)
    rough = np.full(s.shape, sk.get("rough", 0.32))
    metal = np.zeros(s.shape)
    # A soft mottle over everything (no two fish alike).
    mott = fbm(X / L * sk.get("mottle_f", 14), y / L * sk.get("mottle_f", 14), 4, seed + 2)
    col = col * (1 + (mott[..., None] - 0.5) * sk.get("mottle", 0.25))
    edge = gill_edge(body, s, y)
    head = 1 - sstep(-0.01, 0.02, edge) if spec.get("gill") else np.zeros(s.shape)
    if spec.get("gill") is None:
        head = 1 - sstep(0.12, 0.2, s)
    # Scales, but none on the head.
    if sk.get("scale"):
        q, rim, dr = scales(X, A, sk["scale"] * L, seed)
        on = (1 - head) * sstep(0.0, 0.05, 1 - s)
        H = H + on * (q * 0.55 - rim * 0.45) * sk["scale"] * L * sk.get("scale_relief", 0.09)
        shade = 1 - on * rim * sk.get("rim", 0.35)
        shade = shade * (1 + on * (q - 0.5) * sk.get("scale_sheen", 0.12))
        # (The bare head as dark as the scales are on the whole, so that it does not stand out as a pale cap.)
        shade = shade - (1 - on) * 0.3 * sk.get("rim", 0.35)
        col = col * shade[..., None]
        rough = rough + on * rim * 0.12
        if sk.get("rim_col"):
            col = mix(col, hexc(sk["rim_col"]), (on * rim + (1 - on) * 0.25) * sk.get("rim_mix", 0.4))
    elif sk.get("skin_relief"):
        # Scaleless skin: a fine, soft pebbling (a shark's denticles, a catfish's slime pores).
        f = sk.get("skin_f", 400)
        n1 = fbm(X / L * f, A / L * f, 2, seed + 5)
        H = H + (n1 - 0.5) * sk["skin_relief"] * L
    # The kind's marks.
    for m in sk.get("marks", []):
        col, H, rough = mark(m, col, H, rough, X, y, yn, A, s, body, side, seed, head)
    # The lateral line: a row of pores, raised a little, a shade darker or paler.
    ll = sk.get("lateral")
    if ll:
        yl = ll["y"] + ll.get("arch", 0.0) * (1 - sstep(ll.get("arch_end", 0.55) - 0.25, ll.get("arch_end", 0.55), s))
        dist = (yn - yl) * (body.prof(s)[0] + body.prof(s)[1]) / L
        line = np.exp(-((dist / ll.get("w", 0.006)) ** 2)) * sstep(0.18, 0.26, s) * (1 - head)
        pores = 0.5 + 0.5 * np.cos(X / L * 2 * np.pi / max(sk.get("scale") or 0.02, 0.01))
        col = mix(col, hexc(ll["col"]), line * ll.get("mix", 0.45) * (0.6 + 0.4 * pores))
        H = H + line * 0.0012 * L * pores
    # The gill cover's edge: a fine dark crease and the step at it.
    if spec.get("gill"):
        crease = np.exp(-((edge / 0.006) ** 2))
        col = col * (1 - crease * 0.45)[..., None]
        H = H - crease * 0.002 * L
        H = H + 0.0015 * L * sstep(-0.02, 0.0, -edge) * sstep(0.0, 0.015, -edge + 0.02)
        g = spec["gill"].get("col")
        if g:
            col = mix(col, hexc(g), sstep(0.0, 0.03, -edge) * (1 - sstep(0.06, 0.12, -edge)) * 0.35)
    # The mouth: its gape a dark line, the lips paler.
    m = spec.get("mouth")
    if m:
        sm = m["s"]
        ym = (m["y0"] + (m["y1"] - m["y0"]) * np.clip(s / sm, 0, 1)) * L
        gape = np.exp(-(((y - ym) / (m.get("w", 0.012) * L * 0.45)) ** 2)) * (1 - sstep(sm * 0.9, sm * 1.03, s))
        col = col * (1 - gape * 0.8)[..., None]
        lip = np.exp(-(((np.abs(y - ym) - m.get("w", 0.012) * L * 0.9) / (m.get("w", 0.012) * L * 0.5)) ** 2)) * (1 - sstep(sm * 0.9, sm * 1.05, s))
        if m.get("lip"):
            col = mix(col, hexc(m["lip"]), lip * 0.6)
        rough = rough - gape * 0.1
    H = H + dent * 0.15
    # Wet: the belly glossier, a sheen of silver where the kind has it.
    rough = np.clip(rough - (1 - yn) * 0.06, 0.08, 1)
    if sk.get("silver"):
        metal = metal + sk["silver"] * sstep(0.1, 0.5, yn) * (1 - sstep(0.75, 0.95, yn)) * (1 - head * 0.15)
    if sk.get("metal"):
        metal = metal + sk["metal"]
    # Dark at the mouth's corner and round the eye's socket (a soft shade, the AO does the rest).
    return np.clip(col, 0, 1), H, np.clip(rough, 0.05, 1), np.clip(metal, 0, 1), P


def mark(m, col, H, rough, X, y, yn, A, s, body, side, seed, head):
    L = body.L
    kind = m["t"]
    if m.get("side") and m["side"] != side:
        return col, H, rough
    if kind == "spots":
        f = 1 / (m["size"] * 2.6)
        d, r = cells(X / L * f, A / L * f * m.get("squash", 1.0), seed + m.get("seed", 3))
        rad = m.get("r", 0.32) * (0.6 + 0.8 * r)
        on = (r < m.get("density", 0.6)) & (yn > m.get("ymin", 0)) & (yn < m.get("ymax", 1))
        spot = (1 - sstep(rad * 0.75, rad, d)) * on * sstep(m.get("s0", 0.0), m.get("s0", 0.0) + 0.04, s) * (1 - sstep(m.get("s1", 1.0) - 0.04, m.get("s1", 1.0), s))
        if m.get("ring"):
            ringm = np.exp(-(((d - rad * 1.15) / (rad * 0.18)) ** 2)) * on
            col = mix(col, hexc(m["ring"]), ringm * 0.7)
        col = mix(col, hexc(m["col"]), spot * m.get("mix", 0.9))
    elif kind == "bars":
        # Upright bands across the flank, a little wavy, fading toward the belly.
        n = m["n"]
        u = s * n + 0.25 * np.sin(yn * 5 + s * 3) * m.get("wavy", 0.3)
        band = sstep(1 - m.get("width", 0.35), 1, 0.5 + 0.5 * np.cos(2 * np.pi * u))
        band = band * sstep(m.get("ymin", 0.3), m.get("ymin", 0.3) + 0.2, yn) * sstep(m.get("s0", 0.2), m.get("s0", 0.2) + 0.05, s) * (1 - sstep(m.get("s1", 0.95) - 0.05, m.get("s1", 0.95), s))
        col = mix(col, hexc(m["col"]), band * m.get("mix", 0.5))
    elif kind == "waves":
        # A mackerel's back: dark wavy bands running down and back over the blue-green.
        u = X / L * m.get("f", 16) + yn * 3.2 + 0.6 * np.sin(yn * 14 + X / L * 9) + 0.8 * (fbm(X / L * 10, y / L * 10, 2, seed + 9) - 0.5)
        band = sstep(0.55, 0.8, 0.5 + 0.5 * np.sin(2 * np.pi * u))
        band = band * sstep(m.get("ymin", 0.55), m.get("ymin", 0.55) + 0.08, yn) * sstep(0.2, 0.26, s) * (1 - sstep(0.93, 0.99, s))
        col = mix(col, hexc(m["col"]), band * 0.92)
    elif kind == "band":
        b = np.exp(-(((yn - m["y"] - m.get("tilt", 0.0) * (s - 0.5)) / m["w"]) ** 2)) * sstep(m.get("s0", 0.08), m.get("s0", 0.08) + 0.08, s) * (1 - sstep(m.get("s1", 1.0) - 0.05, m.get("s1", 1.0), s))
        col = mix(col, hexc(m["col"]), b * m.get("mix", 0.75))
    elif kind == "mottle":
        f = m.get("f", 10)
        n1 = fbm(X / L * f, A / L * f, 4, seed + m.get("seed", 11))
        blot = sstep(m.get("cut", 0.55), m.get("cut", 0.55) + 0.08, n1) * sstep(m.get("ymin", 0.0), m.get("ymin", 0.0) + 0.15, yn)
        col = mix(col, hexc(m["col"]), blot * m.get("mix", 0.6))
    elif kind == "spot1":
        d = np.hypot(X / L - m["s"], (y / L - m["y"]) * 1.2)
        col = mix(col, hexc(m["col"]), 1 - sstep(m["r"] * 0.7, m["r"], d))
    elif kind == "scutes":
        # Bony plates along the rear of the lateral line (a horse mackerel's): a raised ridge of shields.
        yl = m["y"] + m.get("arch", 0.0) * (1 - sstep(0.3, 0.55, s))
        dist = (yn - yl) * (body.prof(s)[0] + body.prof(s)[1]) / L
        size = m.get("size", 0.022)
        u = np.mod(X / L / size, 1.0)
        plate = np.exp(-((dist / (m.get("w", 0.02) * (0.6 + 0.6 * sstep(0.4, 0.8, s)))) ** 2)) * sstep(m.get("s0", 0.35), m.get("s0", 0.35) + 0.08, s) * (1 - sstep(0.97, 1.0, s))
        shield = plate * (1 - sstep(0.75, 0.98, u)) * (0.4 + 0.6 * u)
        H = H + shield * 0.004 * L + plate * 0.0015 * L
        col = mix(col, hexc(m["col"]), plate * (0.3 + 0.3 * u))
        rough = rough + plate * 0.05
    elif kind == "slits":
        # A shark's five gill slits.
        for k in range(m.get("n", 5)):
            sc = m["s0"] + (m["s1"] - m["s0"]) * k / (m.get("n", 5) - 1)
            ex = np.exp(-(((s - sc - (yn - 0.45) * 0.03) / 0.0025) ** 2)) * sstep(0.18, 0.3, yn) * (1 - sstep(0.62, 0.72, yn))
            col = col * (1 - ex * 0.55)[..., None]
            H = H - ex * 0.003 * L
    elif kind == "pleats":
        # A rorqual's throat grooves: long folds down the belly from the chin.
        g = 0.5 + 0.5 * np.cos(A / L * 2 * np.pi * m.get("f", 70))
        on = (1 - sstep(m.get("ymax", 0.4) - 0.1, m.get("ymax", 0.4), yn)) * sstep(0.03, 0.08, s) * (1 - sstep(m["s1"] - 0.08, m["s1"], s))
        H = H - on * sstep(0.7, 1.0, g) * 0.004 * L
        col = col * (1 - on * sstep(0.75, 1.0, g) * 0.25)[..., None]
    elif kind == "blowhole":
        d = np.hypot(X / L - m["s"], A / L * 2.2) if side > 0 else np.hypot(X / L - m["s"], A / L * 2.2)
        hole = 1 - sstep(0.004, 0.01, d)
        col = col * (1 - hole * 0.7)[..., None]
        H = H - hole * 0.004 * L
    elif kind == "keel":
        # The peduncle's keel: a ridge along the side, darker.
        yl = m.get("y", 0.5)
        dist = (yn - yl) * (body.prof(s)[0] + body.prof(s)[1]) / L
        k = np.exp(-((dist / 0.01) ** 2)) * sstep(m["s0"], m["s0"] + 0.04, s)
        H = H + k * 0.004 * L
        col = mix(col, hexc(m["col"]), k * 0.6)
    elif kind == "wrinkles":
        f = m.get("f", 120)
        n1 = fbm(X / L * f * 0.3, A / L * f, 3, seed + 21)
        H = H + (n1 - 0.5) * m.get("h", 0.0015) * L
    return col, H, rough


def paint_fin(fp, a, r, P, alpha_base=0.62):
    """
    A fin's texels at (a along its base, r out along its rays): membrane and rays, its colour from the base to the
    edge, spots, a pale or dark edge, spines standing out of a notched membrane. Returns colour, alpha, height, rough.
    """
    rays = fp.get("rays", 12)
    seed = fp.get("seed", 5)
    # The rays fan and fork toward the edge: two stripes for each past the middle.
    phase = a * rays
    fork = sstep(0.45, 0.75, r)
    ray1 = np.exp(-((np.sin(np.pi * phase) / 0.16) ** 2))
    ray2 = np.exp(-((np.sin(np.pi * (phase + 0.5) * 1.0) / 0.12) ** 2)) * 0
    split = np.exp(-((np.sin(np.pi * phase * 2) / 0.22) ** 2))
    ray = ray1 * (1 - fork) + split * fork * 0.85
    ray = ray * (1 - sstep(0.94, 1.0, r) * 0.6)
    # The rays' joints: fine cross ticks along them.
    joints = sstep(0.75, 1.0, 0.5 + 0.5 * np.cos(r * fp.get("joints", 30) * 2 * np.pi)) * ray * sstep(0.2, 0.4, r)
    base = hexc(fp["col"])
    tip = hexc(fp.get("tip", fp["col"]))
    col = mix(base, tip, sstep(0.15, 0.95, r))
    col = mix(col, hexc(fp.get("ray", fp["col"])), ray * fp.get("ray_mix", 0.45))
    col = col * (1 - joints * 0.15)[..., None]
    alpha = fp.get("alpha", alpha_base) + ray * fp.get("ray_alpha", 0.28)
    H = ray * 0.0012 - joints * 0.0002
    spines = fp.get("spines", 0.0)
    if spines:
        # Spines to `spines` of the base: the membrane between them cut back from the edge, each spine pale-tipped.
        on = a < spines
        sp_phase = a / max(spines, 1e-3) * fp.get("spine_n", 10)
        gap = np.abs(np.sin(np.pi * sp_phase))
        cut = 1 - fp.get("notch", 0.3) * gap
        spine = np.exp(-((np.sin(np.pi * sp_phase) / 0.1) ** 2))
        alpha = np.where(on, np.where(r > cut, spine * 0.95, alpha), alpha)
        col = np.where(on[..., None], mix(col, hexc(fp.get("spine", fp["col"])), spine * 0.6), col)
        H = H + on * spine * 0.0015
    if fp.get("spots"):
        d, rr = cells(a * fp.get("spot_f", 8), r * fp.get("spot_f", 8) * fp.get("spot_squash", 1.0), seed)
        spot = (1 - sstep(0.18, 0.26, d)) * (rr < fp.get("spot_density", 0.7))
        col = mix(col, hexc(fp["spots"]), spot * 0.9)
        alpha = np.maximum(alpha, spot * 0.9)
    if fp.get("edge"):
        e = sstep(1 - fp.get("edge_w", 0.1), 1 - fp.get("edge_w", 0.1) * 0.3, r)
        col = mix(col, hexc(fp["edge"]), e * 0.85)
        alpha = alpha + e * 0.25
    if fp.get("lead"):
        # A pale leading edge (a trout's lower fins).
        lw = fp.get("lead_w", 0.08)
        l = 1 - sstep(lw * 0.5, lw, a)
        col = mix(col, hexc(fp["lead"]), l * 0.9)
        alpha = np.maximum(alpha, l * 0.95)
    # The edge frays: the membrane gives out raggedly at the very rim; the root is solid.
    rag = fbm(a * 40, r * 6, 3, seed) * 0.05
    alpha = alpha * (1 - sstep(0.93 - rag, 1.0 - rag * 0.5, r) * fp.get("fray", 1.0))
    alpha = np.maximum(alpha, 1 - sstep(0.0, fp.get("solid", 0.1), r))
    if fp.get("opaque"):
        alpha = np.maximum(alpha, fp["opaque"] * (1 - sstep(0.97, 1.0, r)))
    rough = np.full(a.shape, fp.get("rough", 0.38)) - ray * 0.05
    return np.clip(col, 0, 1), np.clip(alpha, 0, 1), H, rough


def paint_eye(ep, uu, vv):
    """The eye's picture: polar about the rect's middle (its front), the iris, a pupil, the dark rim round it."""
    dx, dy = uu - 0.5, vv - 0.5
    rr = np.hypot(dx, dy) * 2  # 0 the front .. 1 the back
    ang = np.arctan2(dy, dx)
    iris_r = ep.get("iris", 0.33)
    pupil_r = ep.get("pupil", 0.17)
    sclera = hexc(ep.get("ring", "#1c1a16"))
    iris = hexc(ep["col"]) * (0.75 + 0.5 * fbm(np.cos(ang) * 6 + 9, np.sin(ang) * 6 + rr * 20, 3, 4))[..., None]
    iris = iris * (0.65 + 0.35 * sstep(pupil_r, iris_r * 0.85, rr))[..., None]
    col = mix(sclera, iris, 1 - sstep(iris_r * 0.92, iris_r, rr))
    pupil = 1 - sstep(pupil_r * 0.9, pupil_r, rr * np.where(np.abs(np.sin(ang)) > 0, 1 + ep.get("squash", 0.0) * np.abs(np.cos(ang)), 1))
    col = mix(col, hexc("#050506"), pupil)
    H = np.zeros(rr.shape)
    rough = np.full(rr.shape, 0.06)
    return np.clip(col, 0, 1), H, rough
