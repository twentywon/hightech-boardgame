"""
The four bases of 시대 전쟁 (f0.glb … f3.glb), modelled in Blender as an artist would make game buildings (see
../README.md): a cave camp behind a stockade, a stone castle, a brick star fort, a concrete bunker, each with the mast
before it where the turrets stand, in real stuffs (ashlar and brick in courses with their mortar, rough rock with moss
and lichen, bark, hide, board-marked concrete, roof tiles, sacking, rusted wire) baked by Cycles into one picture per
base (its colour with its shade, its relief, its roughness and metal).

A base is built at x = 0 facing +x (the lane), the eye at +z, and wears down as it is hurt: its parts are dealt into
lots (fortlib.py: 0 stands always, 2 falls when it breaks, 3 when it is ablaze, 4 and 5 lie about from then on (rubble,
a fallen roof, a broken tower's stump), 6 turns). Where its fires burn, its flags fly, its scorch marks go and its
lights shine go with the GLB (`asset.extras`).

    blender -b --python fort.py -- <out dir> <work dir> [0 1 2 3]

writes <out dir>/f<era>.glb and <work dir>/tex/fort<era>(_n,_m).png (webp.py makes them WebP for the game).
`FORT_TEX` sets the pictures' size (2048), `BAKE_SAMPLES` the shade's samples (32).
"""
import math, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import fortlib as F
from fortlib import piece, blk, logp, rough_stone, log_shape, align, box_map, cyl_map, cone_map, plane_map, pca_map
import machine as M
from lib import Shape, lathe, loft, tube, box, ellipsoid, slab, rot, at, scale, norm, fbm, reset  # noqa

ARGV = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
OUT = ARGV[0] if ARGV else "/tmp/fort-out"
WORK = ARGV[1] if len(ARGV) > 1 else "/tmp/fort-work"
WHICH = [int(a) for a in ARGV[2:]] or [0, 1, 2, 3]

# The turrets' places (sim.ts `turretAt`, side 0, less BASE_X) and the mast's (field.ts `MAST_Z`).
SLOTS = [(0.2 + s * 0.35, 3.1 + s * 0.95) for s in range(3)]
MAST_Z = 1.15
POSTS_X = (-0.15, 1.15)
POSTS_Z = (MAST_Z - 0.32, MAST_Z + 0.32)
TOP = SLOTS[-1][1] + 0.3
rng = np.random.default_rng(7)


def R(a, b):
    return float(rng.uniform(a, b))


# ─────────────── the mast ───────────────


def mast(era):
    """Posts at the four corners, a deck for each turret on beams between them, braces; of the era's stuff."""
    n = 0

    def nm(s):
        nonlocal n
        n += 1
        return f"mast{s}{n}"

    for x in POSTS_X:
        for z in POSTS_Z:
            if era == 0:
                logp(nm("p"), (x + R(-0.02, 0.02), -0.05, z), (x + R(-0.03, 0.03), TOP + 0.15, z + R(-0.03, 0.03)), 0.065)
            elif era in (1, 2):
                base = "ashlar" if era == 1 else "brick"
                blk(nm("b"), (0.36, 1.0, 0.36), (x, 0.5, z), base, bevel=0.02)
                blk(nm("c"), (0.42, 0.08, 0.42), (x, 1.04, z), "ashlarDark", bevel=0.015)
                blk(nm("p"), (0.17, TOP - 1.0, 0.17), (x, 1.08 + (TOP - 1.08) / 2, z), "plank", bevel=0.012, mapping=pca_map)
            else:
                # Angle-iron legs.
                for dx, dz in ((0.03, 0), (0, 0.03)):
                    blk(nm("p"), (0.06 if dx else 0.008, TOP + 0.1, 0.008 if dx else 0.06), (x + (dx - 0.015) * (1 if x > 0.5 else -1), (TOP + 0.1) / 2, z + (dz - 0.015) * (1 if z > MAST_Z else -1)), "steelPaint", bevel=0.002)
                blk(nm("f"), (0.22, 0.03, 0.22), (x, 0.015, z), "steelPaint", bevel=0.004)
    for s, (sx, sy) in enumerate(SLOTS):
        y = sy - 0.12
        # The beams the deck lies on, from post to post, and the deck.
        for z in POSTS_Z:
            if era == 0:
                logp(nm("beam"), (POSTS_X[0] - 0.12, y - 0.02, z + 0.07), (POSTS_X[1] + 0.12, y - 0.02, z + 0.07), 0.045)
                for x in POSTS_X:
                    rope_ring(nm("lash"), (x, y - 0.02, z + 0.035), 0.085)
            elif era in (1, 2):
                blk(nm("beam"), (1.5, 0.14, 0.12), (0.5, y - 0.1, z), "plank", bevel=0.01, mapping=pca_map)
            else:
                blk(nm("beam"), (1.42, 0.08, 0.05), (0.5, y - 0.08, z), "steelPaint", bevel=0.004)
        if era == 0:
            for k in range(7):
                zz = MAST_Z - 0.39 + k * 0.13
                logp(nm("deck"), (sx - 0.4, y + 0.035, zz + R(-0.01, 0.01)), (sx + 0.4, y + 0.035, zz + R(-0.01, 0.01)), 0.055, taper=0.9)
        elif era in (1, 2):
            for k in range(6):
                blk(nm("deck"), (0.82, 0.05, 0.14), (sx, y + 0.035, MAST_Z - 0.37 + k * 0.148), "plank", bevel=0.006, mapping=box_map)
            for z in (MAST_Z - 0.44, MAST_Z + 0.44):
                blk(nm("rail"), (0.82, 0.06, 0.05), (sx, y + 0.0, z), "plank", bevel=0.006)
        else:
            blk(nm("deck"), (0.8, 0.04, 0.9), (sx, y + 0.03, MAST_Z), "steelPaint", bevel=0.005)
            for z in (MAST_Z - 0.43, MAST_Z + 0.43):
                for xx in (sx - 0.36, sx + 0.36):
                    blk(nm("rp"), (0.025, 0.42, 0.025), (xx, y + 0.25, z), "steelPaint", bevel=0.003)
                blk(nm("rr"), (0.76, 0.025, 0.025), (sx, y + 0.45, z), "steelPaint", bevel=0.003)
                blk(nm("rr"), (0.76, 0.02, 0.02), (sx, y + 0.25, z), "steelPaint", bevel=0.003)
    # Braces across each face, between the decks.
    levels = [0.15] + [sy - 0.2 for _, sy in SLOTS]
    for i in range(len(levels) - 1):
        y0, y1 = levels[i] + 0.1, levels[i + 1] - 0.05
        if y1 - y0 < 0.4:
            continue
        for z in POSTS_Z:
            a, b = (POSTS_X[0], y0, z), (POSTS_X[1], y1, z)
            if i % 2:
                a, b = (POSTS_X[1], y0, z), (POSTS_X[0], y1, z)
            if era == 0:
                logp(nm("br"), a, b, 0.035)
            elif era in (1, 2):
                if y0 > 1.1:
                    piece(nm("br"), box((0.1, np.linalg.norm(np.subtract(b, a)), 0.08), (0, 0, 0), "plank").moved(align(a, b) @ at(0, np.linalg.norm(np.subtract(b, a)) / 2, 0)), "plank", bevel=0.008, mapping=pca_map)
            else:
                piece(nm("br"), box((0.04, np.linalg.norm(np.subtract(b, a)), 0.006), (0, 0, 0), "steelPaint").moved(align(a, b) @ at(0, np.linalg.norm(np.subtract(b, a)) / 2, 0)), "steelPaint", bevel=0.002)
    if era == 3:
        # A ladder up its back.
        for z in (MAST_Z + 0.2, MAST_Z + 0.42):
            blk(nm("ls"), (0.03, TOP - 0.3, 0.012), (POSTS_X[0] - 0.08, (TOP - 0.3) / 2, z), "steelPaint", bevel=0.002)
        for y in np.arange(0.3, TOP - 0.4, 0.3):
            piece(nm("lr"), log_shape((POSTS_X[0] - 0.08, y, MAST_Z + 0.2), (POSTS_X[0] - 0.08, y, MAST_Z + 0.42), 0.01, 6, "steelPaint", 1.0), "steelPaint", sharp=None, mapping=pca_map)


def rope_ring(name, c, r, lot=0):
    """A lashing: a few turns of rope round a post."""
    pts = [(c[0] + r * math.cos(a), c[1] + (a / (2 * math.pi)) * 0.025 - 0.04, c[2] + r * math.sin(a)) for a in np.linspace(0, 6 * math.pi, 40)]
    piece(name, tube(pts, 0.011, n=6, paint="rope", samples=60), "rope", lot, mapping=pca_map, sharp=None, detail=False)


# ─────────────── 중세: the castle ───────────────


def merlons(prefix, x0, x1, z0, z1, y, along, width=0.26, gap=0.18, h=0.36, depth=0.24, kind="ashlar", lots=(2, 3, 0)):
    """Merlons along a parapet's top, from (x0, z0) to (x1, z1)."""
    L = math.hypot(x1 - x0, z1 - z0)
    n = max(2, int((L + gap) // (width + gap)))
    step = (L - width) / (n - 1)
    d = np.array([x1 - x0, z1 - z0]) / L
    for k in range(n):
        t = width / 2 + k * step
        x, z = x0 + d[0] * t, z0 + d[1] * t
        ry = -math.atan2(d[1], d[0])
        blk(f"{prefix}{k}", (width, h, depth), (x, y + h / 2, z), kind, lot=lots[k % len(lots)], ry=ry, bevel=0.02)


def tower(prefix, cx, cz, r, h, roof, lot_roof=2, stump_lot=4, slits=((1.4, 0.0),)):
    """A round tower: its battered wall in courses, a corbelled parapet, merlons, a cone roof of tiles in the side's colour."""
    wall = lathe([(r * 1.08, -0.02), (r * 1.06, 0.4), (r, 1.0), (r, h - 0.35), (r, h)], 40, "ashlar", closed=(False, True))
    piece(prefix + "w", wall.moved(at(cx, 0, cz)), "ashlar", 0, mapping=cyl_map(cx, cz, r), sharp=None)
    # The corbel ring and the parapet over it.
    for k in range(16):
        a = 2 * math.pi * k / 16
        blk(f"{prefix}c{k}", (0.1, 0.16, 0.12), (cx + (r + 0.04) * math.cos(a), h - 0.08, cz + (r + 0.04) * math.sin(a)), "ashlarDark", ry=-a, bevel=0.012)
    ring = lathe([(r + 0.1, h), (r + 0.1, h + 0.32), (r - 0.06, h + 0.32), (r - 0.06, h + 0.02)], 40, "ashlar", closed=(False, False))
    piece(prefix + "p", ring.moved(at(cx, 0, cz)), "ashlar", 0, mapping=cyl_map(cx, cz, r + 0.1), sharp=60)
    for k in range(8):
        a = 2 * math.pi * (k + 0.5) / 8
        blk(f"{prefix}m{k}", (0.24, 0.3, 0.16), (cx + (r + 0.02) * math.cos(a), h + 0.32 + 0.15, cz + (r + 0.02) * math.sin(a)), "ashlar", lot=lot_roof if k % 2 else 3, ry=-a + math.pi / 2, bevel=0.015)
    # The cone roof, its eaves over the parapet, a gold finial.
    y0, y1 = h + 0.25, h + 0.25 + roof
    cone = lathe([(r + 0.22, y0), (r + 0.16, y0 + 0.05), (0.05, y1 - 0.05), (0.0, y1)], 40, "teamTiles", closed=(True, False))
    piece(prefix + "roof", cone.moved(at(cx, 0, cz)), "teamTiles", lot_roof, team=True, mapping=cone_map(cx, cz, r + 0.2, y0, y1), sharp=None)
    piece(prefix + "fin", lathe([(0.03, y1 - 0.06), (0.035, y1 + 0.1), (0.07, y1 + 0.16), (0.0, y1 + 0.3)], 12, "gold").moved(at(cx, 0, cz)), "gold", lot_roof, sharp=None, mapping=box_map)
    for y, a in slits:
        slit(prefix + f"s{y}", cx + (r - 0.012) * math.cos(a), y, cz + (r - 0.012) * math.sin(a), -a + math.pi / 2)
    # Its stump once the roof has fallen: the wall's top broken off in steps.
    for k in range(10):
        a = 2 * math.pi * k / 10
        hh = R(0.05, 0.45)
        blk(f"{prefix}st{k}", (0.42, hh, 0.2), (cx + (r - 0.02) * math.cos(a), h + hh / 2 - 0.02, cz + (r - 0.02) * math.sin(a)), "ashlar", lot=stump_lot, ry=-a + math.pi / 2, bevel=0.02)


def slit(name, x, y, z, ry, h=0.42, w=0.06, kind="void"):
    """An arrow slit: a dark cross in a dressed stone frame (facing +z, turned by ry)."""
    m = at(x, y, z) @ rot("y", ry)
    piece(name + "f", box((w + 0.12, h + 0.14, 0.04), (0, 0, 0.0), "ashlarDark").moved(m), "ashlarDark", bevel=0.01, mapping=box_map)
    piece(name + "v", box((w, h, 0.03), (0, 0, 0.012), "void").moved(m), "void", bevel=None, mapping=box_map)
    piece(name + "x", box((w * 3.2, w * 0.8, 0.03), (0, h * 0.18, 0.012), "void").moved(m), "void", bevel=None, mapping=box_map)


def banner(name, x, y_top, z, w=0.46, h=1.0, lot=3):
    """A banner in the side's colour hanging from an iron rod, in folds, a gold lozenge on it, a pointed foot."""
    nu, nv = 10, 14
    V, Fc = [], []
    for j in range(nv + 1):
        for i in range(nu + 1):
            u, v = i / nu, j / nv
            yy = y_top - v * h
            point = max(0.0, (v - 0.85) / 0.15) * (abs(u - 0.5) * 2) * 0.15 * h
            if v > 0.85:
                yy = y_top - 0.85 * h - (0.15 * h - point) * ((v - 0.85) / 0.15)
            V.append((x + (u - 0.5) * w, yy, z + 0.025 * math.sin(u * math.pi * 3) * (0.4 + v)))
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i
            Fc.append((a, a + 1, a + nu + 2, a + nu + 1))
    s = Shape(np.array(V), Fc, "teamCloth")
    sv = slab_from_sheet(s, 0.012)
    piece(name, sv, "teamCloth", lot, team=True, mapping=plane_map((x - w / 2, y_top, z), (1, 0, 0), (0, -1, 0)), sharp=None)
    piece(name + "rod", log_shape((x - w / 2 - 0.06, y_top + 0.02, z + 0.01), (x + w / 2 + 0.06, y_top + 0.02, z + 0.01), 0.014, 8, "iron", 1.0), "iron", lot, sharp=None, mapping=pca_map)
    lz = slab([(0, 0.16), (0.1, 0), (0, -0.16), (-0.1, 0)], 0.01, "gold").moved(at(x, y_top - h * 0.42, z + 0.05))
    piece(name + "em", lz, "gold", lot, bevel=0.004, segments=1, mapping=box_map)


def slab_from_sheet(s, t):
    """A sheet given thickness t (its back offset along -z)."""
    n = len(s.v)
    V = np.concatenate([s.v, s.v - np.array([0, 0, t])])
    Fc = list(s.f) + [tuple(i + n for i in reversed(f)) for f in s.f]
    # (Its edges closed.)
    edges = {}
    for f in s.f:
        for a, b in zip(f, f[1:] + f[:1]):
            k = (min(a, b), max(a, b))
            edges[k] = edges.get(k, 0) + 1
    for f in s.f:
        for a, b in zip(f, f[1:] + f[:1]):
            if edges[(min(a, b), max(a, b))] == 1:
                Fc.append((b, a, a + n, b + n))
    return Shape(V, Fc, s.paint[0])


def rubble(prefix, x, z, n, kind, lot=4, spread=0.6, size=0.16, y=0.0):
    for k in range(n):
        r = size * R(0.6, 1.4)
        c = (x + R(-spread, spread), y + r * 0.5, z + R(-spread * 0.7, spread * 0.7))
        if kind in ("ashlar", "brick", "concrete", "ashlarDark"):
            blk(f"{prefix}{k}", (r * R(1.2, 2.0), r, r * R(0.8, 1.4)), c, kind, lot=lot, ry=R(0, 3), rz=R(-0.4, 0.4), rx=R(-0.3, 0.3), bevel=0.02)
        else:
            piece(f"{prefix}{k}", rough_stone(c, (r * 1.3, r * 0.8, r), k + 3, amp=0.3, kind=kind), kind, lot, mapping=box_map, sharp=None)


def castle():
    # The keep: a plinth, courses of ashlar, a string course, a corbelled parapet, merlons, a hip roof of tiles.
    kx0, kx1, kz0, kz1, kh = -1.6, 0.8, -1.45, 0.65, 4.2
    kc = ((kx0 + kx1) / 2, (kz0 + kz1) / 2)
    blk("plinth", (kx1 - kx0 + 0.16, 0.4, kz1 - kz0 + 0.16), (kc[0], 0.2, kc[1]), "ashlarDark", bevel=0.03)
    blk("keep", (kx1 - kx0, kh - 0.4, kz1 - kz0), (kc[0], 0.4 + (kh - 0.4) / 2, kc[1]), "ashlar", bevel=0.025)
    blk("string", (kx1 - kx0 + 0.08, 0.09, kz1 - kz0 + 0.08), (kc[0], 2.95, kc[1]), "ashlarDark", bevel=0.02)
    blk("parapet", (kx1 - kx0 + 0.2, 0.34, kz1 - kz0 + 0.2), (kc[0], kh + 0.12, kc[1]), "ashlar", bevel=0.02)
    for k, x in enumerate(np.arange(kx0 + 0.15, kx1, 0.3)):
        blk(f"kcf{k}", (0.1, 0.18, 0.12), (x, kh - 0.13, kz1 + 0.04), "ashlarDark", bevel=0.012)
    for k, z in enumerate(np.arange(kz0 + 0.15, kz1, 0.3)):
        blk(f"kcs{k}", (0.12, 0.18, 0.1), (kx1 + 0.04, kh - 0.13, z), "ashlarDark", bevel=0.012)
    merlons("kmf", kx0 - 0.04, kz1, kx1 + 0.04, kz1, kh + 0.29, "x", depth=0.22)
    merlons("kms", kx1, kz1 - 0.05, kx1, kz0 + 0.05, kh + 0.29, "z", depth=0.22, lots=(3, 0, 2))
    merlons("kmw", kx0, kz1 - 0.05, kx0, kz0 + 0.05, kh + 0.29, "z", depth=0.22, lots=(0, 3))
    # (The hip roof inside the parapet.)
    rx0, rx1, rz0, rz1, ry0, ry1 = kx0 + 0.22, kx1 - 0.22, kz0 + 0.22, kz1 - 0.22, kh + 0.2, kh + 1.05
    ridge = ((rx0 + rx1) / 2 - 0.4, (rx0 + rx1) / 2 + 0.4)
    V = [(rx0, ry0, rz0), (rx1, ry0, rz0), (rx1, ry0, rz1), (rx0, ry0, rz1), (ridge[0], ry1, kc[1]), (ridge[1], ry1, kc[1])]
    roofs = Shape(np.array(V), [(3, 2, 5, 4), (1, 0, 4, 5), (2, 1, 5), (0, 3, 4), (0, 1, 2, 3)], "teamTiles")
    piece("kroof", roofs, "teamTiles", 3, team=True, mapping=lambda P, N: np.stack([P[:, 0] + P[:, 2] * 0.3, -P[:, 1] * 1.6, np.zeros(len(P))], 1), sharp=30)
    piece("kridge", log_shape((ridge[0] - 0.05, ry1 + 0.01, kc[1]), (ridge[1] + 0.05, ry1 + 0.01, kc[1]), 0.035, 8, "ashlarDark", 1.0), "ashlarDark", 3, sharp=None, mapping=pca_map)
    # Arrow slits and a door in the keep's face.
    for y in (1.45, 2.45):
        for x in (-1.25, -0.4, 0.45):
            if (x, y) == (-0.4, 1.45):
                continue
            if x != -0.4 or y != 2.45:
                slit(f"ks{x}{y}", x, y, kz1 + 0.02, 0.0)
    door_x = -0.4
    arch_shape = slab([(door_x + 0.36, 0.4)] + [(door_x + 0.36 * math.cos(a), 1.3 + 0.36 * math.sin(a)) for a in np.linspace(0, math.pi, 12)] + [(door_x - 0.36, 0.4)], 0.06, "ashlarDark").moved(at(0, 0, kz1 + 0.02))
    piece("kdoorframe", arch_shape, "ashlarDark", bevel=0.015, mapping=box_map)
    door = slab([(door_x + 0.28, 0.4)] + [(door_x + 0.28 * math.cos(a), 1.3 + 0.28 * math.sin(a)) for a in np.linspace(0, math.pi, 10)] + [(door_x - 0.28, 0.4)], 0.05, "plank").moved(at(0, 0, kz1 + 0.04))
    piece("kdoor", door, "plank", bevel=0.006, mapping=lambda P, N: np.stack([P[:, 1], P[:, 0] * 4, P[:, 2]], 1))
    for y in (0.62, 1.05, 1.42):
        blk(f"kstrap{y}", (0.5, 0.04, 0.012), (door_x, y, kz1 + 0.07), "iron", bevel=0.004)
    # Banners down its face.
    banner("kban0", -0.62, 3.82, kz1 + 0.035, w=0.5, h=1.15, lot=3)
    # (Hung clear of the tower's wall, so that the bake does not take the banner for the wall behind it.)
    banner("kban1", kx0 - 0.02, 4.1, kz1 + 0.68, w=0.44, h=1.2, lot=2)
    # The gatehouse at the lane, its arch, the portcullis half raised, machicolations, merlons.
    gx0, gx1, gz0, gz1, gh = 0.78, 1.75, -1.45, 0.5, 2.6
    blk("gplinth", (gx1 - gx0 + 0.1, 0.35, gz1 - gz0 + 0.1), ((gx0 + gx1) / 2, 0.175, (gz0 + gz1) / 2), "ashlarDark", bevel=0.03)
    blk("gate", (gx1 - gx0, gh - 0.35, gz1 - gz0), ((gx0 + gx1) / 2, 0.35 + (gh - 0.35) / 2, (gz0 + gz1) / 2), "ashlar", bevel=0.025)
    gcz = (gz0 + gz1) / 2
    outline = [(gcz + 0.45, 0.0)] + [(gcz + 0.45 * math.cos(a), 1.05 + 0.45 * math.sin(a)) for a in np.linspace(0, math.pi, 14)] + [(gcz - 0.45, 0.0)]
    void = slab(outline, 0.04, "void").moved(at(gx1 + 0.012, 0, 0) @ rot("y", math.pi / 2))
    piece("garch", void, "void", mapping=box_map)
    frame = [(gcz + 0.58, 0.0)] + [(gcz + 0.58 * math.cos(a), 1.05 + 0.58 * math.sin(a)) for a in np.linspace(0, math.pi, 16)] + [(gcz - 0.58, 0.0)]
    piece("garchf", slab(frame, 0.05, "ashlarDark").moved(at(gx1 + 0.004, 0, 0) @ rot("y", math.pi / 2)), "ashlarDark", bevel=0.015, mapping=box_map)
    for k in range(7):
        z = gcz - 0.39 + k * 0.13
        blk(f"gpv{k}", (0.04, 1.0, 0.04), (gx1 + 0.05, 1.0 + 0.5 - 0.02, z), "iron", lot=3 if k % 3 == 0 else 0, bevel=0.005)
        piece(f"gpt{k}", lathe([(0.025, 0.0), (0.0, -0.08)], 6, "iron").moved(at(gx1 + 0.05, 0.98, z)), "iron", sharp=None, mapping=box_map)
    for k in range(4):
        blk(f"gph{k}", (0.04, 0.04, 0.86), (gx1 + 0.05, 1.1 + k * 0.23, gcz), "iron", bevel=0.005)
    for k, z in enumerate(np.arange(gz0 + 0.18, gz1, 0.32)):
        blk(f"gmc{k}", (0.14, 0.2, 0.1), (gx1 + 0.05, gh - 0.12, z), "ashlarDark", bevel=0.012)
    blk("gpar", (gx1 - gx0 + 0.18, 0.3, gz1 - gz0 + 0.16), ((gx0 + gx1) / 2 + 0.05, gh + 0.13, gcz), "ashlar", bevel=0.02)
    merlons("gmx", gx1 + 0.1, gz0 + 0.02, gx1 + 0.1, gz1 + 0.06, gh + 0.28, "z", depth=0.2)
    merlons("gmz", gx0 + 0.02, gz1 + 0.06, gx1 + 0.1, gz1 + 0.06, gh + 0.28, "x", depth=0.2, lots=(3, 2))
    for y in (1.75,):
        slit("gs", gx1 - 0.3, y + 0.25, gz1 + 0.02, 0.0)
    # Two round towers: at the keep's front corner, and at the gatehouse's back.
    tower("t1", kx0 - 0.02, kz1 + 0.02, 0.56, 4.55, 1.45, lot_roof=2, slits=((1.4, math.pi / 2 - 0.3), (2.5, math.pi / 2 + 0.75), (3.6, math.pi / 2 + 0.55)))
    tower("t2", gx1 - 0.15, gz0 - 0.02, 0.5, 3.2, 1.2, lot_roof=3, stump_lot=5, slits=((1.6, 0.2), (2.4, math.pi / 2)))
    # Barrels and a cart wheel by the gate, a mounting block.
    for k, (x, z) in enumerate(((2.05, -1.25), (2.3, -1.05), (2.08, -0.88))):
        barrel(f"bar{k}", x, z, 0.17, 0.48, lot=3 if k == 1 else 0)
    # What lies about once it is broken: stones under the keep's face, at the gate, by the tower; the tower's roof down.
    rubble("rk", -0.55, kz1 + 0.45, 10, "ashlar")
    rubble("rg", 2.05, -0.2, 8, "ashlar", spread=0.35)
    rubble("rt", -2.0, 1.35, 7, "ashlar", spread=0.4)
    rubble("rk5", 0.3, kz1 + 0.35, 8, "ashlar", lot=5)
    fallen = lathe([(0.78, 0.0), (0.72, 0.05), (0.05, 1.4), (0.0, 1.45)], 40, "teamTiles", closed=(True, False))
    m = at(-2.45, 0.42, 1.7) @ rot("y", 0.6) @ rot("z", 1.25)
    piece("fallenroof", fallen.moved(m), "teamTiles", 4, team=True, mapping=lambda P, N: np.stack([P[:, 0] * 3, P[:, 1] * 3, np.zeros(len(P))], 1), sharp=None)
    # (Charred rafters stand over the keep once it burns.)
    for k in range(5):
        x = rx0 + 0.2 + k * 0.38
        logp(f"raft{k}", (x, kh + 0.2, rz0 + 0.1), (x + R(-0.1, 0.1), kh + 0.75 + R(-0.15, 0.1), kc[1] + R(-0.2, 0.2)), 0.04, lot=5, kind="logCharred")
    return {
        "fires": [[-0.9, kh + 0.35, 0.0], [kx0, 4.6, kz1 + 0.05], [1.85, 0.45, gcz]],
        "flags": [[-0.4, kh + 1.0, -0.4, 1.3]],
        "scorches": [[-0.4, 2.1, kz1 + 0.06, 1.7, 1.3, 0.0], [gx1 + 0.08, 1.7, gcz, 1.2, 1.0, 1.5708]],
    }


def barrel(name, x, z, r, h, lot=0, lying=False):
    prof = [(r * 0.86, 0.0), (r * 0.94, h * 0.12), (r, h * 0.5), (r * 0.94, h * 0.88), (r * 0.86, h)]
    m = at(x, 0, z) if not lying else at(x, r, z) @ rot("z", math.pi / 2) @ at(0, -h / 2, 0)
    piece(name, lathe(prof, 20, "plank").moved(m), "plank", lot, sharp=None, mapping=lambda P, N: np.stack([np.arctan2(P[:, 2] - z, P[:, 0] - x) * 0.6, P[:, 1] * 0.2, P[:, 2]], 1))
    for t in (0.1, 0.32, 0.68, 0.9):
        rr = np.interp(t * h, [p[1] for p in prof], [p[0] for p in prof]) + 0.006
        hoop = lathe([(rr, t * h - 0.015), (rr, t * h + 0.015)], 20, "iron", closed=(False, False))
        piece(f"{name}h{t}", hoop.moved(m), "iron", lot, sharp=None, mapping=box_map)




# ─────────────── 석기: the cave camp ───────────────


def outcrop(name, centre, r, seed, amp=0.16, n=56, m=36, mouth=None, kind="rock", lot=0):
    """A rock outcrop: an ellipsoid broken up by noise (ledges, cracks), its foot sunk in the ground; with `mouth`
    (x, y, half width, half height) a cave's mouth hollowed into its face. Returns the shape's points."""
    s = ellipsoid(r, (0, 0, 0), kind, n=n, m=m)
    d = s.v / np.asarray(r)
    # (Big lumps, then sharper ridges and chunks broken off.)
    k = fbm(s.v * 0.75 + seed, 4, seed) * amp * 1.4 + (0.5 - np.abs(fbm(s.v * 2.2 + seed * 2, 3, seed + 5))) * amp * 0.5
    k = k + fbm(s.v * 6.0 + seed * 4, 2, seed + 11) * 0.025
    v = s.v * (1 + k)[:, None] + np.asarray(centre)
    v[:, 1] = np.maximum(v[:, 1], -0.06)
    if mouth is not None:
        mx, my, mw, mh = mouth
        e = ((v[:, 0] - mx) / mw) ** 2 + ((v[:, 1] - my) / mh) ** 2
        front = d[:, 2] > 0.2
        f = np.clip(1 - e, 0, 1) ** 0.6 * front
        v[:, 2] -= f * 0.42
    s.v = v
    piece(name, s, kind, lot, mapping=box_map, sharp=None)
    return v


def tent(prefix, cx, cz, r, h, lot=3):
    """A hide tent over a cone of poles, sagging between them, its seams sewn, a door flap open toward the eye."""
    n, rings = 9, 10
    V, Fc = [], []
    for i in range(rings + 1):
        t = i / rings
        y = h * t
        rr = r * (1 - t) ** 1.05
        for j in range(n * 4):
            a = 2 * math.pi * j / (n * 4)
            sag = 1 - 0.07 * abs(math.sin(a * n / 2)) * (1 - t)
            V.append((cx + rr * sag * math.cos(a), y, cz + rr * sag * math.sin(a)))
    w = n * 4
    for i in range(rings):
        for j in range(w):
            a, b = i * w + j, i * w + (j + 1) % w
            # (The door: a gap in the hide toward +z, low down.)
            ang = 2 * math.pi * (j + 0.5) / w
            if i < 4 and abs(ang - math.pi / 2) < 0.32:
                continue
            Fc.append((a, b, b + w, a + w))
    s = Shape(np.array(V), Fc, "hide")
    piece(prefix + "hide", slab_inward(s, (cx, cz), 0.02), "hide", lot, mapping=box_map, sharp=None)
    piece(prefix + "door", ellipsoid((0.2, 0.45, 0.04), (cx, 0.42, cz + r * 0.62), "void", 10, 8), "void", lot, mapping=box_map, sharp=None)
    for j in range(n):
        a = 2 * math.pi * (j + 0.5) / n
        logp(f"{prefix}pole{j}", (cx + (r + 0.02) * math.cos(a), -0.02, cz + (r + 0.02) * math.sin(a)), (cx - 0.12 * math.cos(a), h + 0.35, cz - 0.12 * math.sin(a)), 0.022, lot=lot)
    # A flap of hide pinned back by the door, a thong round the poles' crossing.
    piece(prefix + "flap", slab([(0, 0), (0.28, 0.05), (0.22, 0.75), (0.02, 0.62)], 0.015, "hide").moved(at(cx + 0.16, 0.02, cz + r * 0.66) @ rot("y", -0.5) @ rot("z", 0.12)), "hide", lot, bevel=0.004, segments=1, mapping=box_map)
    rope_ring(prefix + "thong", (cx, h - 0.02, cz), 0.06, lot)


def slab_inward(s, axis, t):
    """A cone's sheet given thickness inward (toward the upright through axis)."""
    n = len(s.v)
    d = s.v.copy()
    d[:, 1] = 0
    d[:, 0] -= axis[0]
    d[:, 2] -= axis[1]
    l = np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
    inner = s.v - d / l * t
    V = np.concatenate([s.v, inner])
    Fc = list(s.f) + [tuple(i + n for i in reversed(f)) for f in s.f]
    return Shape(V, Fc, s.paint[0])


def stake(name, x, z, h, r, lot, lean=0.0):
    prof = [(r * 0.95, -0.05), (r, 0.05), (r * 0.98, h * 0.7), (r * 0.9, h), (r * 0.35, h + r * 2.2), (0.0, h + r * 3.4)]
    m = at(x, 0, z) @ rot("z", lean) @ rot("y", R(0, 6))
    piece(name, lathe(prof, 10, "log").moved(m), "log", lot, mapping=pca_map, sharp=None)


def camp():
    # The outcrop: a tall crag, a lower shoulder with the cave's mouth in it, a boulder or two at its feet.
    v = outcrop("rock", (-1.15, 1.25, -0.85), (1.25, 2.05, 1.0), 3, amp=0.2)
    top_i = np.argmax(v[:, 1] - 0.4 * np.abs(v[:, 0] + 1.0) - 0.4 * np.abs(v[:, 2] + 0.7))
    top = v[top_i]
    v2 = outcrop("rock1", (0.0, 0.85, -0.5), (1.0, 1.15, 0.92), 7, amp=0.18, mouth=(0.38, 0.72, 0.46, 0.7))
    outcrop("rock2", (0.62, 0.5, -1.2), (0.72, 0.62, 0.58), 11, amp=0.22, n=36, m=24)
    outcrop("rock3", (-2.15, 0.32, 0.05), (0.5, 0.42, 0.45), 17, amp=0.24, n=28, m=18)
    v = v2
    # The cave: its dark inside, a hide hung over its mouth from a pole wedged across it.
    near = v[(np.abs(v[:, 0] - 0.38) < 0.25) & (np.abs(v[:, 1] - 0.7) < 0.3)]
    back = near[:, 2].max() if len(near) else 0.2
    piece("cave", ellipsoid((0.42, 0.62, 0.12), (0.38, 0.62, back - 0.14), "void", 20, 14), "void", mapping=box_map, sharp=None)
    logp("cavepole", (-0.2, 1.3, back + 0.16), (0.94, 1.38, back + 0.12), 0.035)
    nu, nv = 9, 8
    V, Fc = [], []
    for j in range(nv + 1):
        for i in range(nu + 1):
            u, t = i / nu, j / nv
            V.append((-0.14 + u * 1.0, 1.32 - t * 0.55 - 0.05 * math.sin(u * math.pi), back + 0.18 + 0.03 * math.sin(u * 7) + t * 0.05))
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i
            Fc.append((a, a + 1, a + nu + 2, a + nu + 1))
    curtain = slab_from_sheet(Shape(np.array(V), Fc, "hide"), 0.015)
    piece("curtain", curtain, "hide", 3, mapping=box_map, sharp=None)
    # The stockade: sharpened stakes leaning a little, lashed with rope at two heights.
    # (In an arc: across the camp's lane side and curving round toward the eye.)
    zs = np.linspace(-1.6, 1.75, 14)
    xs = [1.95 - 0.42 * max(0.0, z / 1.75) ** 2 for z in zs]
    for k, (x, z) in enumerate(zip(xs, zs)):
        h = R(1.15, 1.65)
        stake(f"stake{k}", x + R(-0.03, 0.03), z, h, R(0.07, 0.09), (2, 3, 0)[k % 3], lean=R(-0.08, 0.04))
    for y in (0.42, 0.88):
        pts = [(x + 0.085 * (1 if k % 2 else -1) * 0.6, y + R(-0.03, 0.03), z) for k, (x, z) in enumerate(zip(xs, zs))]
        piece(f"lash{y}", tube(pts, 0.014, n=6, paint="rope", samples=80), "rope", 0, mapping=pca_map, sharp=None)
    # The fire: a ring of stones, charred logs, ash; the camp's flame is the game's.
    fx, fz = 1.2, 0.05
    piece("ash", ellipsoid((0.3, 0.035, 0.3), (fx, 0.0, fz), "ash", 18, 6), "ash", mapping=box_map, sharp=None)
    for k in range(10):
        a = 2 * math.pi * k / 10 + R(-0.1, 0.1)
        piece(f"ring{k}", rough_stone((fx + 0.36 * math.cos(a), 0.05, fz + 0.36 * math.sin(a)), (0.09, 0.07, 0.08), k + 40, n=12, m=8, amp=0.3), "rock", mapping=box_map, sharp=None)
    for k in range(4):
        a = k * math.pi / 2 + 0.4
        logp(f"fire{k}", (fx + 0.34 * math.cos(a), 0.02, fz + 0.34 * math.sin(a)), (fx + 0.04 * math.cos(a), 0.3, fz + 0.04 * math.sin(a)), 0.035, kind="logCharred")
    # A tusk and bones by the fire, spears leaning on the rock, a pile of firewood.
    piece("tusk", tube([(-1.0, 0.02, 0.85), (-1.15, 0.4, 0.95), (-1.13, 0.85, 0.75), (-0.93, 1.1, 0.55)], 0.07, 0.025, n=10, paint="bone"), "bone", mapping=pca_map, sharp=None)
    for k in range(6):
        a, b = (0.75 + R(-0.25, 0.25), 0.03, 0.55 + R(-0.2, 0.25)), None
        ang = R(0, 6)
        b = (a[0] + 0.3 * math.cos(ang), 0.03, a[2] + 0.3 * math.sin(ang))
        piece(f"bone{k}", tube([a, b], 0.022, n=6, paint="bone", samples=4), "bone", 4 if k > 3 else 0, mapping=pca_map, sharp=None)
        piece(f"knob{k}", ellipsoid((0.035, 0.03, 0.035), a, "bone", 8, 6), "bone", 4 if k > 3 else 0, mapping=box_map, sharp=None)
    for k in range(3):
        x0, z0 = -0.72 + k * 0.17, 0.5 + k * 0.03
        tip = (x0 + 0.22, 1.95, z0 - 0.3)
        logp(f"spear{k}", (x0, 0.0, z0), tip, 0.018, taper=0.8)
        d = norm(np.subtract(tip, (x0, 0.0, z0)))
        piece(f"flint{k}", lathe([(0.03, 0.0), (0.035, 0.05), (0.0, 0.2)], 6, "flint").moved(align(tip, np.add(tip, d))), "flint", mapping=box_map, sharp=30)
    for k in range(6):
        y = 0.06 + (k // 3) * 0.1
        z = -0.55 + (k % 3) * 0.11 + (k // 3) * 0.05
        logp(f"wood{k}", (0.95, y, z), (1.6, y, z + R(-0.04, 0.04)), 0.05, lot=4 if k == 5 else 0)
    # The totem: a carved pole, its middle in the side's colour with eyes and a beak, a skull with horns on top.
    tx, tz = -0.62, 1.58
    logp("totem0", (tx, -0.05, tz), (tx, 0.95, tz), 0.15, taper=0.95)
    carved = lathe([(0.15, 0.95), (0.17, 1.0), (0.17, 1.4), (0.14, 1.45)], 16, "teamPaint")
    piece("totem1", carved.moved(at(tx, 0, tz)), "teamPaint", 2, team=True, mapping=cyl_map(tx, tz, 0.17), sharp=None)
    for dx in (-0.06, 0.06):
        piece(f"teye{dx}", ellipsoid((0.035, 0.045, 0.02), (tx + dx, 1.28, tz + 0.165), "void", 8, 6), "void", 2, mapping=box_map, sharp=None)
    piece("tbeak", lathe([(0.04, 0.0), (0.0, 0.16)], 8, "log").moved(at(tx, 1.16, tz + 0.15) @ rot("x", math.pi / 2 - 0.3)), "log", 2, mapping=pca_map, sharp=None)
    logp("totem2", (tx, 1.45, tz), (tx, 1.95, tz), 0.13, lot=2)
    piece("skull", ellipsoid((0.12, 0.11, 0.13), (tx, 2.06, tz + 0.02), "bone", 14, 10), "bone", 2, mapping=box_map, sharp=None)
    for dx in (-0.045, 0.045):
        piece(f"socket{dx}", ellipsoid((0.03, 0.028, 0.015), (tx + dx, 2.07, tz + 0.14), "void", 8, 6), "void", 2, mapping=box_map, sharp=None)
    for sx in (-1, 1):
        piece(f"horn{sx}", tube([(tx + sx * 0.09, 2.12, tz), (tx + sx * 0.25, 2.2, tz + 0.02), (tx + sx * 0.32, 2.38, tz - 0.04)], 0.035, 0.008, n=8, paint="bone"), "bone", 2, mapping=pca_map, sharp=None)
    # The hide tent.
    tent("tent", -1.5, 1.05, 0.68, 1.65, lot=3)
    # Once broken: stakes down, the totem's top lying; once ablaze: the tent's poles charred on the ground.
    for k in range(5):
        a = (2.15 + R(-0.2, 0.3), 0.06, R(-1.3, 1.3))
        ang = R(-0.6, 0.6)
        logp(f"down{k}", a, (a[0] + 1.3 * math.cos(ang) * 0.6, 0.08, a[2] + 1.3 * math.sin(ang)), 0.075, lot=4)
    logp("totemdown", (-0.3, 0.13, 2.0), (0.5, 0.13, 1.85), 0.13, lot=4)
    piece("skulldown", ellipsoid((0.12, 0.11, 0.13), (0.62, 0.11, 1.95), "bone", 14, 10), "bone", 4, mapping=box_map, sharp=None)
    for k in range(6):
        a = 2 * math.pi * k / 6
        logp(f"charred{k}", (-1.5 + 0.2 * math.cos(a), 0.03, 1.05 + 0.2 * math.sin(a)), (-1.5 + 0.9 * math.cos(a + 0.3), 0.05, 1.05 + 0.9 * math.sin(a + 0.3)), 0.022, lot=5, kind="logCharred")
    piece("hidedown", ellipsoid((0.5, 0.05, 0.4), (-1.45, 0.03, 1.1), "hide", 14, 6), "hide", 5, mapping=box_map, sharp=None)
    return {
        "fires": [[float(top[0]), float(top[1]) - 0.1, float(top[2]) + 0.4], [1.9, 0.7, -0.9], [-1.5, 0.8, 1.05]],
        "flags": [[float(top[0]), float(top[1]) - 0.08, float(top[2]), 1.4]],
        "scorches": [[0.38, 1.35, float(back) + 0.25, 1.4, 1.1, 0.0]],
        "camp": [fx, 0.02, fz],
    }


# ─────────────── 화약: the star fort ───────────────


def poly_edges(poly):
    return list(zip(poly, poly[1:] + poly[:1]))


def fort_star():
    # The bastion's plan: a pointed front toward the lane, its walls battered (leaning back) in brick on a stone foot.
    plan = [(-1.95, -1.5), (0.7, -1.5), (1.72, -0.42), (0.7, 0.62), (-1.95, 0.62)]
    inset = 0.16
    cx_, cz_ = np.mean([p[0] for p in plan]), np.mean([p[1] for p in plan])
    top = [(x + (cx_ - x) * 0.055, z + (cz_ - z) * 0.075) for x, z in plan]
    foot = [(x + (x - cx_) * 0.03, z + (z - cz_) * 0.045) for x, z in plan]
    piece("foot", M.prism(foot, plan, 0.0, 0.42), "ashlarDark", bevel=0.02, mapping=box_map)
    piece("walls", M.prism(plan, top, 0.42, 2.45), "brick", bevel=0.02, mapping=box_map)
    # The cordon: a round stone moulding along the wall's top.
    loop = top + [top[0]]
    for k, (a, b) in enumerate(poly_edges(top)):
        piece(f"cordon{k}", log_shape((a[0], 2.47, a[1]), (b[0], 2.47, b[1]), 0.065, 10, "ashlar", 1.0), "ashlar", mapping=pca_map, sharp=None)
        # The parapet's merlons along the lane faces and the front, gaps (embrasures) between them.
    rampart = M.prism(top, [(x + (cx_ - x) * 0.02, z + (cz_ - z) * 0.03) for x, z in top], 2.45, 2.58)
    piece("rampart", rampart, "earth", mapping=box_map)
    guns = []
    for k, (a, b) in enumerate(poly_edges(top)):
        if k in (4,):
            continue
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        d = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
        out = (d[1], -d[0])
        n = max(2, int(L / 0.62))
        for i in range(n):
            t0, t1 = i / n, (i + 1) / n
            gap = 0.2 / L
            ta, tb = t0 + (gap if i else 0.0), t1 - (gap if i < n - 1 else 0.0)
            pa = (a[0] + (b[0] - a[0]) * ta, a[1] + (b[1] - a[1]) * ta)
            pb = (a[0] + (b[0] - a[0]) * tb, a[1] + (b[1] - a[1]) * tb)
            mid = ((pa[0] + pb[0]) / 2 - out[0] * 0.17, (pa[1] + pb[1]) / 2 - out[1] * 0.17)
            seg = math.hypot(pb[0] - pa[0], pb[1] - pa[1])
            blk(f"merlon{k}_{i}", (seg, 0.55, 0.34), (mid[0], 2.58 + 0.275, mid[1]), "brick", lot=(2, 3, 0)[(i + k) % 3], ry=-math.atan2(d[1], d[0]), bevel=0.02)
            if i < n - 1 and k in (1, 2):
                g = (a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1)
                guns.append((g, out))
    for k, (g, out) in enumerate(guns):
        cannon(f"gun{k}", g[0] - out[0] * 0.55, 2.58, g[1] - out[1] * 0.55, math.atan2(out[1], out[0]), lot=3 if k % 2 else 0)
    # Gun ports low in the bastion's faces, a muzzle in each.
    for k, (a, b) in enumerate(poly_edges(plan)[1:3]):
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        d = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
        out = (d[1], -d[0])
        for t in (0.35, 0.7):
            p = (a[0] + (b[0] - a[0]) * t + out[0] * 0.012, a[1] + (b[1] - a[1]) * t + out[1] * 0.012)
            ry = -math.atan2(out[1], out[0]) + math.pi / 2
            m = at(p[0], 1.2, p[1]) @ rot("y", ry)
            piece(f"port{k}{t}f", box((0.42, 0.42, 0.05), (0, 0, -0.03), "ashlar").moved(m), "ashlar", bevel=0.012, mapping=box_map)
            piece(f"port{k}{t}v", ellipsoid((0.15, 0.15, 0.03), (0, 0, 0.0), "void", 12, 8).moved(m), "void", mapping=box_map, sharp=None)
            piece(f"port{k}{t}m", lathe([(0.075, -0.1), (0.075, 0.08), (0.09, 0.1), (0.06, 0.12)], 14, "iron").moved(m @ rot("x", math.pi / 2)), "iron", mapping=box_map, sharp=None)
    # A sentry box corbelled out at the bastion's point: a round stone turret, slits, a lead dome.
    gx, gz = plan[2]
    gx -= 0.06
    piece("guer", lathe([(0.02, 1.85), (0.2, 2.0), (0.27, 2.2), (0.27, 3.05), (0.3, 3.1), (0.3, 3.16)], 24, "ashlar").moved(at(gx, 0, gz)), "ashlar", 0, mapping=cyl_map(gx, gz, 0.27), sharp=50)
    piece("guerdome", lathe([(0.3, 3.16), (0.26, 3.3), (0.16, 3.42), (0.0, 3.47)], 24, "lead").moved(at(gx, 0, gz)), "lead", 2, mapping=box_map, sharp=None)
    piece("guerknob", ellipsoid((0.04, 0.05, 0.04), (gx, 3.5, gz), "gold", 10, 8), "gold", 2, mapping=box_map, sharp=None)
    for a in (0.0, 1.2, -1.2):
        slit(f"guers{a}", gx + 0.262 * math.cos(a), 2.62, gz - 0.262 * math.sin(a), a + math.pi / 2, h=0.32, w=0.05)
    # A postern in the front face.
    door_x = -1.15
    piece("postf", slab([(door_x + 0.42, 0.0)] + [(door_x + 0.42 * math.cos(a), 0.95 + 0.42 * math.sin(a)) for a in np.linspace(0, math.pi, 14)] + [(door_x - 0.42, 0.0)], 0.06, "ashlar").moved(at(0, 0, 0.64)), "ashlar", bevel=0.012, mapping=box_map)
    piece("postd", slab([(door_x + 0.3, 0.0)] + [(door_x + 0.3 * math.cos(a), 0.95 + 0.3 * math.sin(a)) for a in np.linspace(0, math.pi, 12)] + [(door_x - 0.3, 0.0)], 0.05, "plank").moved(at(0, 0, 0.67)), "plank", bevel=0.006, mapping=lambda P, N: np.stack([P[:, 1], P[:, 0] * 4, P[:, 2]], 1))
    for y in (0.25, 0.7, 1.05):
        blk(f"posts{y}", (0.5, 0.035, 0.012), (door_x, y, 0.705), "iron", bevel=0.004)
    # The barrack on the rampart: brick walls, a door, windows with shutters, a tiled roof in the side's colour, a chimney.
    bx, bz, bw, bd, bh = -1.05, -0.55, 1.35, 1.0, 0.85
    y0 = 2.58
    blk("barrack", (bw, bh, bd), (bx, y0 + bh / 2, bz), "brick", lot=0, bevel=0.015)
    blk("bdoor", (0.32, 0.6, 0.04), (bx + 0.3, y0 + 0.3, bz + bd / 2 + 0.015), "plank", bevel=0.006)
    for x in (bx - 0.3,):
        blk(f"bwin{x}", (0.26, 0.3, 0.03), (x, y0 + 0.5, bz + bd / 2 + 0.01), "void", bevel=None)
        for sx in (-1, 1):
            blk(f"bsh{x}{sx}", (0.13, 0.32, 0.025), (x + sx * 0.2, y0 + 0.5, bz + bd / 2 + 0.02), "plank", bevel=0.004, ry=sx * 0.2)
    rh = 0.62
    V = [(bx - bw / 2 - 0.1, y0 + bh, bz - bd / 2 - 0.1), (bx + bw / 2 + 0.1, y0 + bh, bz - bd / 2 - 0.1), (bx + bw / 2 + 0.1, y0 + bh, bz + bd / 2 + 0.1), (bx - bw / 2 - 0.1, y0 + bh, bz + bd / 2 + 0.1), (bx - bw / 2 - 0.1, y0 + bh + rh, bz), (bx + bw / 2 + 0.1, y0 + bh + rh, bz)]
    roof = Shape(np.array(V), [(3, 2, 5, 4), (1, 0, 4, 5)], "teamTiles")
    piece("broof", slab_down(roof, 0.05), "teamTiles", 2, team=True, mapping=lambda P, N: np.stack([P[:, 0], (y0 + bh + rh - P[:, 1]) * 1.75, np.zeros(len(P))], 1), sharp=30)
    for sx in (-1, 1):
        gx = bx + sx * bw / 2
        piece(f"gable{sx}", slab([(bz - bd / 2, y0 + bh), (bz + bd / 2, y0 + bh), (bz, y0 + bh + rh - 0.04)], bw * 0 + 0.06, "brick").moved(at(gx - sx * 0.03, 0, 0) @ rot("y", math.pi / 2)), "brick", 2, bevel=0.01, mapping=box_map)
    blk("chimney", (0.2, 0.7, 0.2), (bx - 0.35, y0 + bh + 0.45, bz - 0.2), "brick", lot=2, bevel=0.012)
    # The powder store: a vaulted stone house with a lead roof and an iron door, at the back.
    px, pz = 0.2, -1.05
    blk("powder", (0.85, 0.55, 0.6), (px, y0 + 0.275, pz), "ashlar", bevel=0.015)
    vault = lathe([(0.33, 0.0), (0.33, 0.9)], 20, "lead", closed=(True, True))
    piece("pvault", vault.moved(at(px - 0.45, y0 + 0.55, pz) @ rot("z", -math.pi / 2)), "lead", 3, mapping=box_map, sharp=None)
    blk("pdoor", (0.24, 0.4, 0.03), (px + 0.18, y0 + 0.2, pz + 0.31), "iron", bevel=0.004)
    # Gabions and powder barrels before the fort, a pile of shot.
    for k in range(4):
        gx, gz = 1.55 + (k % 2) * 0.38, 1.0 + (k // 2) * 0.4 + (k % 2) * 0.05
        piece(f"gab{k}", lathe([(0.17, 0.0), (0.18, 0.3), (0.17, 0.58)], 16, "wicker", closed=(False, False)).moved(at(gx, 0, gz)), "wicker", (0, 2, 3, 0)[k], mapping=box_map, sharp=None)
        piece(f"gabt{k}", ellipsoid((0.16, 0.05, 0.16), (gx, 0.56, gz), "turf", 12, 6), "turf", (0, 2, 3, 0)[k], mapping=box_map, sharp=None)
    for k, (x, z) in enumerate(((1.6, -1.45), (1.85, -1.3), (1.72, -1.05))):
        barrel(f"pb{k}", x, z, 0.15, 0.42, lot=3 if k == 2 else 0)
    for k in range(10):
        i, j = k % 4, k // 4
        piece(f"shot{k}", ellipsoid((0.05, 0.05, 0.05), (2.05 + i * 0.1 + j * 0.05, 0.05 + j * 0.085, -0.75 + j * 0.03), "iron", 10, 8), "iron", mapping=box_map, sharp=None)
    # Once broken: brick fallen before the bastion and on the rampart, a barrel off its carriage; ablaze: rafters.
    rubble("rb", 1.6, 0.25, 9, "brick", spread=0.4, size=0.13)
    rubble("rf", -0.3, 1.0, 8, "brick", spread=0.5, size=0.12)
    rubble("rr", -0.2, 0.0, 6, "brick", spread=0.35, size=0.11, y=2.58)
    rubble("rb5", -1.0, 1.1, 6, "brick", lot=5, spread=0.4, size=0.13)
    piece("downgun", lathe([(0.1, 0.0), (0.09, 0.6), (0.075, 0.95), (0.09, 1.0), (0.06, 1.02)], 16, "iron").moved(at(2.1, 0.1, 0.35) @ rot("y", 0.5) @ rot("z", -math.pi / 2)), "iron", 4, mapping=box_map, sharp=None)
    for k in range(4):
        logp(f"rafter{k}", (bx - 0.5 + k * 0.33, y0 + 0.6, bz - 0.4), (bx - 0.45 + k * 0.33, y0 + 1.1 + R(-0.2, 0.15), bz + R(-0.1, 0.3)), 0.04, lot=5, kind="logCharred")
    return {
        "fires": [[bx, y0 + 0.9, bz], [1.2, 2.7, -0.42], [0.1, 0.6, 0.75]],
        "flags": [[0.6, 2.58, -1.1, 1.9]],
        "scorches": [[-0.4, 1.6, 0.66, 1.9, 1.4, 0.0]],
    }


def slab_down(s, t):
    """A sheet given thickness downward."""
    n = len(s.v)
    V = np.concatenate([s.v, s.v - np.array([0, t, 0])])
    Fc = list(s.f) + [tuple(i + n for i in reversed(f)) for f in s.f]
    edges = {}
    for f in s.f:
        for a, b in zip(f, f[1:] + f[:1]):
            k = (min(a, b), max(a, b))
            edges[k] = edges.get(k, 0) + 1
    for f in s.f:
        for a, b in zip(f, f[1:] + f[:1]):
            if edges[(min(a, b), max(a, b))] == 1:
                Fc.append((b, a, a + n, b + n))
    return Shape(V, Fc, s.paint[0])


def cannon(name, x, y, z, yaw, lot=0):
    """A fortress gun on its carriage, pointing out along yaw (in plan, from +x toward +z)."""
    m = at(x, y, z) @ rot("y", -yaw)
    piece(name + "c", box((0.5, 0.2, 0.32), (0.0, 0.14, 0.0), "plank").moved(m), "plank", lot, bevel=0.01, mapping=box_map)
    for sx in (-0.16, 0.16):
        for sz in (-0.17, 0.17):
            piece(f"{name}w{sx}{sz}", lathe([(0.07, -0.025), (0.07, 0.025)], 12, "plank").moved(m @ at(sx, 0.07, sz) @ rot("x", math.pi / 2)), "plank", lot, mapping=box_map, sharp=45)
    barrel_ = lathe([(0.0, -0.32), (0.09, -0.3), (0.12, -0.22), (0.11, 0.1), (0.09, 0.42), (0.1, 0.46), (0.075, 0.5), (0.05, 0.5), (0.05, 0.45)], 18, "iron")
    piece(name + "b", barrel_.moved(m @ at(0.0, 0.33, 0) @ rot("z", -math.pi / 2 + 0.05)), "iron", lot, mapping=box_map, sharp=None)


# ─────────────── 현대: the bunker ───────────────


def sandbag(name, x, y, z, ry, lot=0, w=0.42, h=0.14, d=0.24, flat=False):
    s = ellipsoid((w / 2, h / 2 if not flat else h / 4, d / 2), (0, 0, 0), "burlap", 16, 10)
    v = s.v
    # (A pillow: its middle full, its ends tied, its foot flattened by the weight on it.)
    v[:, 1] = np.clip(v[:, 1], -h * 0.42, None)
    v[:, 0] *= 1 + 0.08 * (1 - (v[:, 1] / (h / 2)) ** 2)
    s.v = v
    m = at(x, y + h * 0.42, z) @ rot("y", ry)
    piece(name, s.moved(m), "burlap", lot, mapping=box_map, sharp=None)


def bunker():
    x0, x1, z0, z1, h = -2.1, 1.3, -1.5, 0.6, 2.3
    blk("bunker", (x1 - x0, h, z1 - z0), ((x0 + x1) / 2, h / 2, (z0 + z1) / 2), "concrete", bevel=0.05, segments=1)
    blk("broof", (x1 - x0 + 0.24, 0.22, z1 - z0 + 0.22), ((x0 + x1) / 2, h + 0.11, (z0 + z1) / 2), "concrete", bevel=0.04, segments=1)
    ux0, ux1, uz0, uz1, uh = -1.65, 0.0, -1.3, 0.15, 0.75
    blk("upper", (ux1 - ux0, uh, uz1 - uz0), ((ux0 + ux1) / 2, h + 0.22 + uh / 2, (uz0 + uz1) / 2), "concrete", bevel=0.04, segments=1)
    blk("uroof", (ux1 - ux0 + 0.16, 0.14, uz1 - uz0 + 0.16), ((ux0 + ux1) / 2, h + 0.22 + uh + 0.07, (uz0 + uz1) / 2), "concrete", bevel=0.03, segments=1)
    # Firing slits in the lane's face: stepped frames round a dark slot.
    for k, z in enumerate((-1.0, -0.15)):
        for j, (w, hh, dx) in enumerate(((0.95, 0.42, 0.0), (0.78, 0.3, -0.04), (0.62, 0.18, -0.08))):
            blk(f"slit{k}{j}", (0.1, hh, w), (x1 + 0.03 + dx, 1.38, z), "concrete" if j < 2 else "void", bevel=0.01 if j < 2 else None, segments=1)
    blk("uslit", (0.6, 0.14, 0.06), (-0.85, h + 0.22 + 0.45, uz1 + 0.02), "void", bevel=None)
    # The steel door in the front face, its frame, hinges and a wheel.
    dx = 0.72
    blk("dframe", (0.86, 1.62, 0.08), (dx, 0.81, z1 + 0.02), "concrete", bevel=0.02, segments=1)
    blk("door", (0.66, 1.45, 0.05), (dx, 0.75, z1 + 0.06), "steelPaint", bevel=0.008, segments=1)
    for y in (0.35, 1.2):
        blk(f"hinge{y}", (0.08, 0.1, 0.05), (dx - 0.35, y, z1 + 0.08), "steelPaint", bevel=0.006)
    piece("wheel", lathe([(0.11, -0.012), (0.12, 0.0), (0.11, 0.012), (0.095, 0.0)], 18, "steelPaint", closed=(False, False)).moved(at(dx + 0.12, 0.85, z1 + 0.11) @ rot("x", math.pi / 2)), "steelPaint", mapping=box_map, sharp=None)
    # Pipes and a periscope on the roof.
    for k, (x, z) in enumerate(((-1.95, 0.3), (0.6, -1.25))):
        piece(f"vent{k}", lathe([(0.06, 0.0), (0.06, 0.4), (0.1, 0.42), (0.1, 0.5), (0.0, 0.52)], 14, "steelPaint").moved(at(x, h + 0.22, z)), "steelPaint", (2, 0)[k], mapping=box_map, sharp=None)
    # Sandbags before the slits and along the roof's lane edge.
    k = 0
    for row in range(3):
        for i in range(6):
            z = -1.4 + i * 0.36 + (row % 2) * 0.18
            if z > 0.35:
                continue
            sandbag(f"sb{k}", 1.82 + (row % 2) * 0.02 - row * 0.03, row * 0.13, z, R(-0.06, 0.06) + math.pi / 2, lot=(2, 3, 0)[k % 3])
            k += 1
    for i in range(5):
        sandbag(f"rsb{i}", 1.15, h + 0.22, -1.35 + i * 0.4, math.pi / 2 + R(-0.05, 0.05), lot=(0, 2)[i % 2])
    # Barbed wire in coils on pickets, leaving the lane open.
    # (Along the base's front and back edges, across from the lane: coils seen from the side.)
    for k, (xa, xb, zc) in enumerate(((1.45, 2.55, 1.5), (1.55, 2.6, -1.72))):
        pts, n = [], 200
        for i in range(n):
            t = i / (n - 1)
            a = t * (xb - xa) / 0.1 * 2 * math.pi
            pts.append((xa + (xb - xa) * t, 0.22 + 0.2 * math.sin(a), zc + 0.2 * math.cos(a)))
        piece(f"wire{k}", tube(pts, 0.005, n=4, paint="rebar", samples=n, caps=False), "rebar", (3, 2)[k], mapping=pca_map, sharp=None)
        for x in np.linspace(xa, xb, 3):
            blk(f"pick{k}{x}", (0.008, 0.6, 0.04), (x, 0.28, zc), "steelPaint", lot=(3, 2)[k], rx=R(-0.1, 0.1), bevel=0.002)
        for i in range(2):
            pts2 = [(xa + (xb - xa) * t, 0.47 - i * 0.2 + 0.02 * math.sin(t * 9), zc) for t in np.linspace(0, 1, 12)]
            piece(f"strand{k}{i}", tube(pts2, 0.004, n=4, paint="rebar", samples=24, caps=False), "rebar", (3, 2)[k], mapping=pca_map, sharp=None)
    # Floodlights on poles at the roof's front corners.
    lamps = []
    for k, (x, z) in enumerate(((1.05, 0.45), (-1.95, 0.45))):
        y = h + 0.22
        piece(f"lp{k}", log_shape((x, y, z), (x, y + 1.0, z), 0.03, 10, "steelPaint", 1.0), "steelPaint", 2, mapping=pca_map, sharp=None)
        tilt, ry = 0.55, (0.6 if k == 0 else -0.4)
        m = at(x, y + 1.05, z) @ rot("y", ry) @ rot("x", -tilt)
        piece(f"lh{k}", lathe([(0.0, -0.12), (0.1, -0.11), (0.12, 0.0), (0.12, 0.04)], 16, "steelPaint", closed=(True, False)).moved(m @ rot("x", math.pi / 2)), "steelPaint", 2, mapping=box_map, sharp=None)
        fwd = (m @ np.array([0, 0, 0.055, 1.0]))[:3]
        lamps.append([float(fwd[0]), float(fwd[1]), float(fwd[2]), ry, tilt])
    # The radar: its pedestal on the upper roof, the dish that turns (lot 6), an aerial with its beacon.
    rx, ry_, rz = -1.15, h + 0.22 + uh + 0.14, -0.6
    piece("ped", lathe([(0.2, 0.0), (0.2, 0.05), (0.09, 0.1), (0.07, 0.42), (0.1, 0.45), (0.1, 0.5)], 18, "steelPaint").moved(at(rx, ry_, rz)), "steelPaint", 3, mapping=box_map, sharp=None)
    pivot = (rx, ry_ + 0.5, rz)
    piece("yoke", box((0.08, 0.36, 0.5), (0, 0.18, 0), "steelPaint").moved(at(*pivot)), "steelPaint", 6, mapping=box_map)
    dish = lathe([(0.04, 0.0), (0.2, 0.02), (0.4, 0.08), (0.56, 0.18), (0.55, 0.2), (0.39, 0.105), (0.19, 0.045), (0.0, 0.03)], 32, "steelPaint", closed=(True, True))
    piece("dish", dish.moved(at(pivot[0] + 0.05, pivot[1] + 0.42, pivot[2]) @ rot("z", -math.pi / 2 + 0.35)), "steelPaint", 6, mapping=box_map, sharp=None)
    for a in (0, 2.1, 4.2):
        tip = (pivot[0] + 0.48, pivot[1] + 0.58, pivot[2])
        foot = (pivot[0] + 0.12, pivot[1] + 0.42 + 0.4 * math.cos(a) * 0.9, pivot[2] + 0.4 * math.sin(a))
        piece(f"strut{a}", log_shape(foot, tip, 0.008, 6, "steelPaint", 1.0), "steelPaint", 6, mapping=pca_map, sharp=None)
    piece("feed", ellipsoid((0.05, 0.05, 0.05), (pivot[0] + 0.48, pivot[1] + 0.58, pivot[2]), "steelPaint", 10, 8), "steelPaint", 6, mapping=box_map, sharp=None)
    ax, az = -0.2, -1.15
    piece("aerial", log_shape((ax, h + 0.22, az), (ax, h + 2.3, az), 0.022, 8, "steelPaint", 0.4), "steelPaint", 2, mapping=pca_map, sharp=None)
    # A camouflage net draped over poles at the lane end of the roof.
    nu, nv = 14, 12
    V, Fc = [], []
    for j in range(nv + 1):
        for i in range(nu + 1):
            u, t = i / nu, j / nv
            x = 0.05 + u * 1.25
            z = -1.45 + t * 1.95
            y = h + 0.22 + 0.75 - 0.25 * (math.sin(u * math.pi) * math.sin(t * math.pi)) - 0.45 * (u > 0.85) * (u - 0.85) / 0.15 + 0.04 * float(fbm(np.array([[x * 3, z * 3, 0.0]]), 3, 2)[0])
            V.append((x, y, z))
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i
            Fc.append((a, a + 1, a + nu + 2, a + nu + 1))
    piece("net", slab_down(Shape(np.array(V), Fc, "net"), 0.015), "net", 3, mapping=box_map, sharp=None)
    for x, z in ((0.1, -1.4), (1.25, -1.4), (0.1, 0.45), (1.25, 0.45)):
        piece(f"np{x}{z}", log_shape((x, h + 0.22, z), (x, h + 0.22 + 0.62, z), 0.02, 8, "steelPaint", 1.0), "steelPaint", 3, mapping=pca_map, sharp=None)
    # Ammunition crates and fuel drums by the door.
    for k, (x, y, z, ry) in enumerate(((0.05, 0.0, 0.95, 0.1), (0.05, 0.3, 0.95, -0.05), (-0.42, 0.0, 0.98, 0.3))):
        blk(f"crate{k}", (0.42, 0.28, 0.26), (x, y + 0.14, z), "plank", lot=(0, 3, 0)[k], ry=ry, bevel=0.01)
        for sx in (-1, 1):
            blk(f"crh{k}{sx}", (0.012, 0.06, 0.12), (x + sx * 0.2 * math.cos(ry), y + 0.2, z - sx * 0.2 * math.sin(ry)), "iron", lot=(0, 3, 0)[k], ry=ry, bevel=0.003)
    for k, (x, z) in enumerate(((-1.85, 0.95), (-1.5, 1.0))):
        drum = lathe([(0.17, 0.0), (0.18, 0.02), (0.18, 0.18), (0.185, 0.2), (0.18, 0.22), (0.18, 0.4), (0.185, 0.42), (0.18, 0.44), (0.18, 0.56), (0.17, 0.58), (0.0, 0.58)], 20, "steelPaint")
        piece(f"drum{k}", drum.moved(at(x, 0, z)), "steelPaint", (0, 2)[k], mapping=box_map, sharp=None)
    # Once broken: concrete broken off with its rods, bags burst, a floodlight down; ablaze: the dish fallen.
    for k in range(7):
        c = (R(1.4, 2.1), 0.1, R(-1.2, 0.3))
        blk(f"chunk{k}", (R(0.2, 0.4), R(0.12, 0.25), R(0.18, 0.35)), c, "concrete", lot=4, ry=R(0, 3), rz=R(-0.4, 0.4), bevel=0.03, segments=1)
        for j in range(2):
            a = np.add(c, (R(-0.08, 0.08), 0.05, R(-0.08, 0.08)))
            piece(f"rebar{k}{j}", tube([a, np.add(a, (R(-0.2, 0.2), R(0.15, 0.3), R(-0.2, 0.2)))], 0.008, n=5, paint="rebar", samples=4), "rebar", 4, mapping=pca_map, sharp=None)
    for k in range(4):
        sandbag(f"burst{k}", 2.0 + R(-0.15, 0.15), 0.0, R(-1.2, 0.2), R(0, 3), lot=4, flat=True)
    piece("downlamp", log_shape((1.6, 0.05, 1.0), (2.5, 0.08, 0.6), 0.03, 10, "steelPaint", 1.0), "steelPaint", 4, mapping=pca_map, sharp=None)
    piece("downdish", dish.moved(at(-1.0, h + 0.4, -0.2) @ rot("x", 1.2) @ rot("z", 0.3)), "steelPaint", 5, mapping=box_map, sharp=None)
    for k in range(5):
        c = (R(-1.9, 0.8), h + 0.3, R(-1.3, 0.4))
        blk(f"uchunk{k}", (R(0.15, 0.3), R(0.1, 0.2), R(0.15, 0.3)), c, "concrete", lot=5, ry=R(0, 3), rz=R(-0.3, 0.3), bevel=0.03, segments=1)
    return {
        "fires": [[-0.8, h + 0.3 + uh, -0.4], [x1 + 0.1, 1.4, -0.55], [1.85, 0.5, -0.3]],
        "flags": [[0.95, h + 0.22, -1.25, 1.6]],
        "scorches": [[-0.5, 1.5, z1 + 0.06, 2.2, 1.5, 0.0], [x1 + 0.08, 1.4, -0.6, 1.4, 1.0, 1.5708]],
        "lamps": lamps,
        "dish": list(pivot),
        "beacon": [ax, h + 2.33, az],
    }


BUILD = {0: camp, 1: castle, 2: fort_star, 3: bunker}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(WORK, exist_ok=True)
    for era in WHICH:
        reset()
        M.PIECES.clear()
        M.MATS.clear()
        M.BONES[:] = ["base"]
        rng = np.random.default_rng(7 + era)
        extras = BUILD[era]()
        mast(era)
        extras["slots"] = [list(s) for s in SLOTS]
        pivot = extras.get("dish")
        F.build_fort(f"fort{era}", f"f{era}.glb", extras, OUT, WORK, pivot)
