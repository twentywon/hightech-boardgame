"""
The turrets of 시대 전쟁 (t0..t3.glb, one per era) and the soldiers' small gear (pennant.glb, stonebag.glb,
ammobox.glb), made as machine.py makes the field gun and the tank (see ../README.md): the game's shape modelled at
full detail, small things for the pictures only, procedural materials baked by Cycles into one picture each for the
turrets (`turret`) and the gear (`props`): colour with its shade, relief, roughness (green) and metal (blue).

All original designs: a sling-thrower of lashed timber with a torsion skein of rope and a stone in a hide cup; a great
crossbow on a post with an iron-shod stock, steel bow arms, a twisted string, a windlass and a bolt; a fortress gun of
banded iron on a garrison carriage with iron trucks, quoin, cap-squares, rammer and a pile of shot; a twin cannon in an
armoured turret on a ring, its ammunition fed from boxes, a sight and a hatch. Each turret has two joints (`turret`, and
`barrel`, which kicks back when it fires); the barrel's place and the muzzle go in `asset.extras`.

The gear: the knight's swallowtail pennant (the side's colour, a gold edge, tied on; three joints along it so that it
ripples), the slinger's leather bag of stones, the machine gunner's steel ammunition can with its belt.

    blender -b --python turret.py -- <out dir> <work dir> [turrets|props ...]

writes the GLBs into <out dir> and <work dir>/tex/turret(_n,_m).png, props(_n,_m).png (webp.py makes them WebP).
`MACHINE_TEX` sets the turrets' picture size (2048; the gear's is half), `BAKE_SAMPLES` the shade's samples (24).
"""
import math, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import machine as M
from machine import Piece, hexbolt, prism, extrude_z, beads  # noqa
from lib import Shape, lathe, loft, tube, box, ellipsoid, slab, rot, at, norm, fbm, chain, reset  # noqa

WHICH = M.ARGV[2:] or ["turrets", "props"]


def rock(c, r, seed=0, n=14, m=10, kind="stone"):
    """A lumpy stone."""
    s = ellipsoid(r, (0, 0, 0), kind, n, m)
    d = norm(s.v)
    s.v = s.v * (1 + 0.18 * fbm(s.v / max(r) * 1.6 + seed * 3.1, 3, seed)[:, None]) + np.asarray(c)
    return s


def ring(c, axis, R, r, n=18, kind="rope", m=6):
    """A ring (a lashing, a hoop) round an axis through c."""
    a = norm(np.asarray(axis, dtype=np.float64))
    u = norm(np.cross(a, [0, 1, 0] if abs(a[1]) < 0.9 else [1, 0, 0]))
    v = np.cross(a, u)
    secs = [{"c": np.asarray(c) + R * (math.cos(t) * u + math.sin(t) * v), "a": r, "b": r} for t in np.linspace(0, 2 * math.pi, n + 1)]
    return loft(secs, n=m, paint=kind, caps=(False, False))


def lashing(c, axis, R, turns=4, r=0.006, spread=0.012, kind="rope"):
    """Rope wound round a joint: rings side by side along the axis."""
    a = norm(np.asarray(axis, dtype=np.float64))
    return Shape.join([ring(np.asarray(c) + a * spread * (k - (turns - 1) / 2), a, R + r, r, kind=kind) for k in range(turns)])


def helix(c0, c1, R, r, strands=3, turns=3.0, kind="rope", n=40):
    """Strands twisted round the line from c0 to c1 (a skein, a string)."""
    c0, c1 = np.asarray(c0, dtype=np.float64), np.asarray(c1, dtype=np.float64)
    a = norm(c1 - c0)
    u = norm(np.cross(a, [0, 1, 0] if abs(a[1]) < 0.9 else [1, 0, 0]))
    v = np.cross(a, u)
    out = []
    for k in range(strands):
        pts = []
        for t in np.linspace(0, 1, n):
            ang = 2 * math.pi * (turns * t + k / strands)
            pts.append(c0 + (c1 - c0) * t + R * (math.cos(ang) * u + math.sin(ang) * v))
        out.append(tube(pts, r, n=6, paint=kind, samples=n))
    return Shape.join(out)


def log(p0, p1, r0, r1=None, kind="wood", n=12):
    """A trimmed log or pole, a little lumpy."""
    s = tube([p0, p1], r0, r1 if r1 is not None else r0 * 0.9, n=n, paint=kind, samples=8)
    s.v = s.v + norm(s.v - (np.asarray(p0) + np.asarray(p1)) / 2) * 0.004 * fbm(s.v * 18, 2)[:, None]
    return s


# ─────────────── the turrets ───────────────
def sling_thrower():
    """Era 0: a frame of lashed logs, an A-frame with its padded crossbar, a torsion skein of twisted rope, the arm with
    a hide cup and its stone; stakes driven through the rails."""
    for z in (-0.18, 0.18):
        Piece(f"rail{z}", log((-0.34, 0.05, z), (0.32, 0.05, z), 0.045), "wood", "turret")
        Piece(f"post{z}", log((-0.08, 0.06, z * 0.9), (-0.06, 0.52, z * 0.8), 0.035), "wood", "turret")
        Piece(f"brace{z}", log((0.22, 0.08, z), (-0.05, 0.44, z * 0.82), 0.026), "wood", "turret")
        Piece(f"lash{z}a", lashing((-0.075, 0.1, z * 0.9), (0, 1, 0), 0.04), "rope", "turret")
        Piece(f"lash{z}b", lashing((-0.055, 0.43, z * 0.82), (0, 1, 0), 0.035, 3), "rope", "turret")
        for x in (-0.3, 0.28):
            Piece(f"stake{z}{x}", log((x, 0.12, z + 0.05 * np.sign(z)), (x, -0.02, z + 0.05 * np.sign(z)), 0.014, 0.008, kind="woodDark", n=8), "woodDark", "turret")
    for x in (-0.26, 0.24):
        Piece(f"cross{x}", log((x, 0.11, -0.25), (x, 0.11, 0.25), 0.038), "wood", "turret")
        for z in (-0.18, 0.18):
            Piece(f"lashX{x}{z}", lashing((x, 0.09, z), (1, 0, 0), 0.05, 3), "rope", "turret")
    Piece("crossbar", log((-0.06, 0.5, -0.21), (-0.06, 0.5, 0.21), 0.03), "wood", "turret")
    Piece("pad", tube([(-0.06, 0.5, -0.08), (-0.06, 0.5, 0.08)], 0.05, 0.05, n=14, paint="hide"), "hide", "turret")
    Piece("padTie", Shape.join([ring((-0.06, 0.5, z), (0, 0, 1), 0.052, 0.006) for z in (-0.06, 0.0, 0.06)]), "rope", "turret")
    # The skein: rope twisted between the posts, the arm thrust through it.
    Piece("skein", helix((-0.1, 0.22, -0.17), (-0.1, 0.22, 0.17), 0.035, 0.012, strands=6, turns=2.5), "rope", "turret")
    for z in (-0.15, 0.15):
        Piece(f"lever{z}", log((-0.1, 0.16, z), (-0.1, 0.30, z), 0.012, kind="woodDark", n=8), "woodDark", "turret")
    # The arm (it kicks back when it throws), its cup and stone.
    A, B = np.array([-0.13, 0.2, 0.0]), np.array([0.3, 0.62, 0.0])
    mid = (A + B) / 2 + np.array([-0.03, 0.03, 0])
    Piece("arm", tube([A, mid, B], 0.032, 0.024, n=12, paint="wood", samples=12), "wood", "barrel")
    Piece("armLash", lashing(B - norm(B - A) * 0.05, B - A, 0.025, 4), "rope", "barrel")
    cup = at(0.33, 0.655, 0.0) @ rot("z", 0.5)
    Piece("cup", lathe([(0.0, -0.035), (0.05, -0.03), (0.085, 0.0), (0.095, 0.03), (0.09, 0.035), (0.075, 0.005), (0.04, -0.018), (0.0, -0.022)], 16, "hide").moved(cup), "hide", "barrel")
    Piece("stone", rock((0.33, 0.7, 0.0), (0.07, 0.06, 0.065), seed=2), "stone", "barrel")
    Piece("stoneHi", rock((0.33, 0.7, 0.0), (0.071, 0.061, 0.066), seed=2, n=28, m=18), "stone", "barrel", role="detail")
    return {"joints": {"barrel": [-0.1, 0.22, 0.0]}, "muzzle": [0.45, 0.7, 0.0]}


def ballista():
    """Era 1: a great crossbow on an iron-banded post that turns on a plate: an iron-shod stock, steel bow arms swept
    back from an iron-bound head, a twisted string drawn to the nut, a bolt laid, a windlass behind, a stirrup before."""
    Piece("flange", lathe([(0.0, 0.0), (0.13, 0.0), (0.13, 0.02), (0.09, 0.03), (0.0, 0.03)], 24, "iron"), "iron", "turret", sharp=50)
    for a in np.linspace(0, 2 * math.pi, 6, endpoint=False):
        Piece(f"fbolt{a}", hexbolt((0.11 * math.cos(a), 0.02, 0.11 * math.sin(a)), (0, 1, 0), 0.009, 0.007), "iron", "turret")
    Piece("post", lathe([(0.0, 0.02), (0.08, 0.02), (0.075, 0.2), (0.068, 0.37), (0.0, 0.37)], 20, "woodDark"), "woodDark", "turret", grain=lambda P: np.stack([P[:, 1] * 3, np.arctan2(P[:, 2], P[:, 0]) * 0.1, P[:, 0] * 0], 1))
    for y in (0.06, 0.33):
        Piece(f"band{y}", lathe([(0.079, y), (0.084, y + 0.004), (0.084, y + 0.026), (0.079, y + 0.03)], 20, "iron", closed=(False, False)), "iron", "turret")
    Piece("plate", lathe([(0.0, 0.37), (0.11, 0.37), (0.11, 0.395), (0.0, 0.395)], 24, "iron"), "iron", "turret")
    for z in (-0.065, 0.065):
        Piece(f"fork{z}", box((0.08, 0.1, 0.018), (0.0, 0.43, z), "iron"), "iron", "turret", bevel=0.004, segments=1)
        Piece(f"pin{z}", hexbolt((0.0, 0.44, z + np.sign(z) * 0.009), (0, 0, np.sign(z)), 0.01, 0.007), "iron", "turret")
    # The stock (it kicks back with each bolt), shod in iron.
    Piece("stock", box((0.86, 0.07, 0.1), (0.05, 0.44, 0), "wood"), "wood", "barrel", bevel=0.008)
    for z in (-0.05, 0.05):
        Piece(f"shoe{z}", box((0.7, 0.012, 0.016), (0.02, 0.477, z * 0.92), "iron"), "iron", "barrel", bevel=0.003, segments=1)
    for x in (-0.36, 0.46):
        Piece(f"cap{x}", box((0.03, 0.08, 0.11), (x, 0.44, 0), "iron"), "iron", "barrel", bevel=0.004, segments=1)
    Piece("nails", Shape.join([ellipsoid((0.005, 0.003, 0.005), (x, 0.484, z * 0.92), "iron", 6, 4) for x in np.linspace(-0.3, 0.34, 9) for z in (-0.05, 0.05)]), "iron", "barrel", role="detail")
    # The head the arms are set in, bound in iron, and the arms.
    Piece("head", box((0.12, 0.1, 0.17), (0.3, 0.455, 0), "woodDark"), "woodDark", "barrel", bevel=0.008)
    for x in (0.26, 0.34):
        Piece(f"headBand{x}", box((0.018, 0.108, 0.178), (x, 0.455, 0), "iron"), "iron", "barrel", bevel=0.003, segments=1)
    tips = []
    for s in (-1, 1):
        secs = []
        for t in np.linspace(0, 1, 10):
            x = 0.31 - 0.13 * t * t
            z = s * (0.07 + 0.33 * t)
            secs.append({"c": (x, 0.458, z), "a": 0.012 - 0.005 * t, "b": 0.022 - 0.008 * t, "p": 4, "u": (1, 0, 0)})
        Piece(f"bowArm{s}", loft(secs, n=8, paint="metal", caps=(True, True), cap_len=0.004), "metal", "barrel")
        tip = np.array([0.18, 0.458, s * 0.4])
        tips.append(tip)
        Piece(f"nock{s}", ellipsoid((0.016, 0.02, 0.016), tip, "iron", 10, 6), "iron", "barrel")
    nut = np.array([-0.17, 0.485, 0.0])
    for s, tip in zip((-1, 1), tips):
        Piece(f"string{s}", helix(tip, nut + (0, 0, s * 0.008), 0.004, 0.0028, strands=2, turns=12), "rope", "barrel")
    Piece("nut", box((0.04, 0.03, 0.05), nut + (0, -0.005, 0), "iron"), "iron", "barrel", bevel=0.004, segments=1)
    Piece("trigger", tube([nut + (0.0, -0.03, 0.0), nut + (-0.02, -0.11, 0.0), nut + (-0.06, -0.13, 0.0)], 0.007, n=6, paint="iron", samples=8), "iron", "barrel")
    # The bolt: its shaft, an iron head, three wooden vanes.
    Piece("bolt", tube([(-0.16, 0.495, 0), (0.6, 0.495, 0)], 0.009, n=10, paint="wood"), "wood", "barrel")
    Piece("boltHead", lathe([(0.0, 0.0), (0.016, 0.0), (0.02, 0.03), (0.0, 0.1)], 4, "iron").moved(at(0.6, 0.495, 0) @ rot("z", -math.pi / 2)), "iron", "barrel", sharp=30)
    for a in (0.0, 2 * math.pi / 3, 4 * math.pi / 3):
        vane = slab([(0.0, 0.0), (0.12, 0.0), (0.1, 0.03), (0.02, 0.03)], 0.003, "wood").moved(at(-0.15, 0.495, 0) @ rot("x", a) @ at(0, 0.008, 0))
        Piece(f"vane{a}", vane, "wood", "barrel")
    # The windlass behind: a drum on an iron axle and two cranks; a stirrup of iron before.
    Piece("drum", tube([(-0.34, 0.44, -0.07), (-0.34, 0.44, 0.07)], 0.03, n=14, paint="woodDark"), "woodDark", "barrel")
    for s in (-1, 1):
        Piece(f"crank{s}", tube([(-0.34, 0.44, s * 0.07), (-0.34, 0.44, s * 0.1), (-0.34, 0.52, s * 0.1), (-0.34, 0.52, s * 0.13)], 0.007, n=6, paint="iron", samples=10), "iron", "barrel")
        Piece(f"knob{s}", tube([(-0.34, 0.52, s * 0.13), (-0.34, 0.52, s * 0.18)], 0.012, n=8, paint="woodDark"), "woodDark", "barrel")
    Piece("rope", helix((-0.34, 0.44, 0.0), nut, 0.003, 0.003, strands=2, turns=8), "rope", "barrel")
    Piece("stirrup", tube([(0.47, 0.42, -0.04), (0.53, 0.36, -0.04), (0.53, 0.36, 0.04), (0.47, 0.42, 0.04)], 0.008, n=6, paint="iron", samples=12), "iron", "barrel")
    return {"joints": {"barrel": [0.0, 0.44, 0.0]}, "muzzle": [0.68, 0.5, 0.0]}


def fortress_gun():
    """Era 2: a banded iron gun on a garrison carriage: two stepped oak cheeks, axletrees on four iron trucks, cap-squares
    over the trunnions, a quoin under the breech, a rammer and sponge along the side, a pile of shot behind."""
    cheek = [(-0.32, 0.06), (0.28, 0.06), (0.28, 0.22), (0.12, 0.26), (0.045, 0.29)]
    cheek += [(0.0 + 0.032 * math.cos(a), 0.32 - 0.032 * math.sin(a)) for a in np.linspace(0.3, math.pi - 0.3, 7)]
    cheek += [(-0.045, 0.29), (-0.12, 0.29), (-0.12, 0.24), (-0.22, 0.24), (-0.22, 0.18), (-0.32, 0.18)]
    for z in (-0.17, 0.17):
        Piece(f"cheek{z}", extrude_z(cheek, z - 0.03, z + 0.03, "wood"), "wood", "turret", bevel=0.007)
        cs = [{"c": (0.036 * math.cos(a), 0.32 + 0.036 * math.sin(a), z), "a": 0.005, "b": 0.032, "p": 6, "u": (math.cos(a), math.sin(a), 0)} for a in np.linspace(-0.3, math.pi + 0.3, 12)]
        Piece(f"capsq{z}", loft(cs, n=8, paint="iron", caps=(True, True), cap_len=0.003), "iron", "turret")
        for x in (0.05, -0.05):
            Piece(f"capbolt{z}{x}", hexbolt((x, 0.302, z), (0, 1, 0), 0.008, 0.006), "iron", "turret")
        for x in (-0.25, 0.0, 0.2):
            Piece(f"cbolt{z}{x}", hexbolt((x, 0.13, z + np.sign(z) * 0.03), (0, 0, np.sign(z)), 0.009, 0.006), "iron", "turret")
    for x in (0.18, -0.22):
        Piece(f"axletree{x}", box((0.08, 0.06, 0.46), (x, 0.075, 0), "woodDark"), "woodDark", "turret", bevel=0.006)
        for z in (-0.24, 0.24):
            m = at(x, 0.07, z) @ rot("x", math.pi / 2)
            Piece(f"truck{x}{z}", lathe([(0.0, -0.022), (0.07, -0.022), (0.072, -0.016), (0.072, 0.016), (0.07, 0.022), (0.03, 0.026), (0.0, 0.03)], 22, "iron").moved(m if z > 0 else m @ rot("x", math.pi)), "iron", "turret", sharp=50)
            Piece(f"linch{x}{z}", hexbolt((x, 0.07, z + np.sign(z) * 0.03), (0, 0, np.sign(z)), 0.01, 0.01), "iron", "turret")
    Piece("bed", box((0.26, 0.025, 0.28), (-0.12, 0.17, 0), "wood"), "wood", "turret", bevel=0.005)
    Piece("quoin", extrude_z([(-0.25, 0.183), (-0.04, 0.183), (-0.04, 0.2), (-0.25, 0.22)], -0.06, 0.06, "woodDark"), "woodDark", "turret", bevel=0.004)
    Piece("quoinGrip", ring((-0.26, 0.2, 0.0), (1, 0, 0), 0.018, 0.004, kind="iron"), "iron", "turret")
    # Shot piled on a board behind.
    Piece("board", box((0.14, 0.015, 0.14), (-0.27, 0.205, 0), "woodDark"), "woodDark", "turret", bevel=0.003, segments=1)
    for k, (x, y, z) in enumerate([(-0.3, 0.248, -0.035), (-0.3, 0.248, 0.035), (-0.24, 0.248, -0.035), (-0.24, 0.248, 0.035), (-0.27, 0.297, 0.0)]):
        Piece(f"shot{k}", ellipsoid((0.034, 0.034, 0.034), (x, y, z), "iron", 16, 10), "iron", "turret")
    # The rammer and sponge on hooks along the near cheek.
    Piece("staff", tube([(-0.3, 0.12, 0.215), (0.26, 0.12, 0.215)], 0.008, n=8, paint="wood"), "wood", "turret")
    Piece("sponge", tube([(0.24, 0.12, 0.215), (0.31, 0.12, 0.215)], 0.025, n=12, paint="canvas"), "canvas", "turret")
    Piece("rammer", tube([(-0.33, 0.12, 0.215), (-0.29, 0.12, 0.215)], 0.025, n=12, paint="woodDark"), "woodDark", "turret")
    # The barrel (it kicks back when it fires): cast iron, hooped with bands, its cascabel, trunnions and bore.
    gun = [(0.0, -0.31), (0.022, -0.305), (0.03, -0.285), (0.022, -0.265), (0.016, -0.255), (0.06, -0.24), (0.1, -0.225), (0.115, -0.2)]
    gun += [(0.113, 0.2), (0.1, 0.25), (0.088, 0.58), (0.094, 0.6), (0.104, 0.64), (0.104, 0.675), (0.096, 0.68), (0.05, 0.682), (0.042, 0.675), (0.042, 0.45), (0.0, 0.45)]
    gun = [(r * 0.88 if i < len(gun) - 3 else r, h) for i, (r, h) in enumerate(gun)]
    Piece("barrel", lathe(gun, 36, "iron").moved(at(0, 0.32, 0) @ rot("z", -math.pi / 2)), "iron", "barrel", sharp=55)
    for h in (-0.18, -0.08, 0.04, 0.16, 0.3, 0.44, 0.56):
        r = (0.115 if h < 0.2 else 0.113 - (0.025 * (h - 0.2) / 0.38)) * 0.88
        Piece(f"hoop{h}", lathe([(r - 0.002, h), (r + 0.008, h + 0.004), (r + 0.008, h + 0.022), (r - 0.002, h + 0.026)], 36, "iron", closed=(False, False)).moved(at(0, 0.32, 0) @ rot("z", -math.pi / 2)), "iron", "barrel")
    for s in (-1, 1):
        Piece(f"trunnion{s}", lathe([(0.0, 0.1), (0.04, 0.1), (0.04, 0.12), (0.03, 0.124), (0.03, 0.2), (0.0, 0.2)], 16, "iron").moved(at(0, 0.32, 0) @ rot("x", s * math.pi / 2)), "iron", "barrel", sharp=50)
    Piece("vent", lathe([(0.0, 0.0), (0.016, 0.0), (0.016, 0.006), (0.0, 0.008)], 12, "iron").moved(at(-0.17, 0.432, 0)), "iron", "barrel", role="detail")
    return {"joints": {"barrel": [0.0, 0.32, 0.0]}, "muzzle": [0.68, 0.32, 0.0]}


def twin_turret():
    """Era 3: twin cannon in an armoured turret on a bolted ring: faceted plates with extra armour bolted on, a hatch, a
    sight with its glass, ammunition boxes feeding the guns by chutes; the guns in their mantlet, recoil sleeves,
    slotted muzzle brakes."""
    Piece("base", lathe([(0.0, 0.0), (0.27, 0.0), (0.27, 0.035), (0.24, 0.05), (0.24, 0.085), (0.0, 0.085)], 36, "metal"), "metal", "turret", sharp=50)
    for a in np.linspace(0, 2 * math.pi, 12, endpoint=False):
        Piece(f"rbolt{a}", hexbolt((0.255 * math.cos(a), 0.035, 0.255 * math.sin(a)), (0, 1, 0), 0.008, 0.006, "metal"), "metal", "turret")
    Piece("ring", lathe([(0.0, 0.085), (0.235, 0.085), (0.235, 0.12), (0.0, 0.12)], 36, "black"), "black", "turret", sharp=50)
    half = [(0.24, 0.13), (0.1, 0.25), (-0.24, 0.25), (-0.32, 0.15)]
    halfT = [(0.18, 0.1), (0.06, 0.21), (-0.22, 0.21), (-0.29, 0.12)]
    bottom = half + [(x, -z) for x, z in reversed(half)]
    top = halfT + [(x, -z) for x, z in reversed(halfT)]
    Piece("shell", prism(bottom, top, 0.12, 0.46), "paint", "turret", bevel=0.01, segments=2)
    rim = [(x, 0.462, z) for x, z in top] + [(top[0][0], 0.462, top[0][1])]
    Piece("rimWeld", beads(rim, 0.005), "paint", "turret", role="detail")
    for s in (-1, 1):
        th = -s * 0.18
        plate = extrude_z([(-0.2, -0.13), (0.06, -0.13), (0.06, 0.13), (-0.2, 0.13)], -0.012, 0.012, "paint").moved(at(0, 0.29, s * 0.262) @ rot("x", th))
        Piece(f"plate{s}", plate, "paint", "turret", bevel=0.005, segments=1)
        for x in (-0.17, 0.03):
            for y in (0.2, 0.38):
                dy = y - 0.29
                zz = s * 0.262 + dy * math.sin(th) + s * 0.012 * math.cos(th)
                Piece(f"pbolt{s}{x}{y}", hexbolt((x, 0.29 + dy * math.cos(th) - s * 0.012 * math.sin(th), zz), (0, -math.sin(th) * s, math.cos(th) * s), 0.008, 0.006, "metal"), "metal", "turret")
        # An ammunition box each side and its chute to the guns.
        Piece(f"ammo{s}", box((0.18, 0.14, 0.1), (-0.12, 0.27, s * 0.33), "paintPlain"), "paintPlain", "turret", bevel=0.01)
        Piece(f"latch{s}", box((0.03, 0.03, 0.008), (-0.12, 0.33, s * 0.381), "metal"), "metal", "turret", bevel=0.003, segments=1)
        chute = [{"c": p, "a": 0.012, "b": 0.03, "p": 6, "u": (0, 1, 0)} for p in [(-0.04, 0.33, s * 0.33), (0.08, 0.38, s * 0.3), (0.16, 0.41, s * 0.2), (0.2, 0.41, s * 0.12)]]
        Piece(f"chute{s}", loft(chute, n=8, paint="metal", caps=(True, True), cap_len=0.004), "metal", "turret")
    Piece("hatch", lathe([(0.0, 0.0), (0.09, 0.0), (0.09, 0.016), (0.075, 0.026), (0.0, 0.028)], 28, "paint").moved(at(-0.1, 0.46, 0.08)), "paint", "turret", sharp=50)
    Piece("hatchGrip", tube([(-0.13, 0.488, 0.05), (-0.12, 0.505, 0.06), (-0.12, 0.505, 0.1), (-0.13, 0.488, 0.11)], 0.005, n=6, paint="metal", samples=10), "metal", "turret")
    Piece("sight", box((0.12, 0.08, 0.08), (0.06, 0.5, -0.12), "paint"), "paint", "turret", bevel=0.01)
    Piece("sightGlass", box((0.008, 0.05, 0.06), (0.121, 0.505, -0.12), "glass"), "glass", "turret", bevel=0.002, segments=1)
    Piece("sightHood", box((0.04, 0.008, 0.08), (0.12, 0.543, -0.12), "paint"), "paint", "turret", bevel=0.002, segments=1)
    # The guns (they kick back when they fire): the mantlet and both barrels.
    Piece("mantlet", box((0.12, 0.16, 0.3), (0.24, 0.38, 0), "paint"), "paint", "barrel", bevel=0.025, segments=3)
    for s in (-1, 1):
        z = s * 0.08
        g = [(0.0, 0.28), (0.042, 0.28), (0.042, 0.44), (0.034, 0.45), (0.03, 0.7), (0.0, 0.7)]
        Piece(f"gun{s}", lathe(g, 20, "metal").moved(at(0, 0.4, z) @ rot("z", -math.pi / 2)), "metal", "barrel", sharp=50)
        Piece(f"brake{s}", box((0.08, 0.058, 0.058), (0.74, 0.4, z), "black"), "black", "barrel", bevel=0.008)
        for k in range(3):
            Piece(f"slot{s}{k}", box((0.012, 0.052, 0.054), (0.715 + k * 0.022, 0.4, z), "black"), "black", "barrel", role="detail")
        Piece(f"bore{s}", lathe([(0.0, 0.0), (0.012, 0.0), (0.012, 0.004), (0.0, 0.004)], 12, "black").moved(at(0.781, 0.4, z) @ rot("z", -math.pi / 2)), "black", "barrel", role="detail")
    return {"joints": {"barrel": [0.0, 0.38, 0.0]}, "muzzle": [0.78, 0.4, 0.0]}


# ─────────────── the gear ───────────────
def pennant():
    """The knight's swallowtail pennant (in its own frame: its top edge along the lance, +x, hanging below): cloth in
    the side's colour gently folded, a gold edge, tied on at two points; three joints along it so that it ripples."""
    L, H = 0.44, 0.15
    nx, ny = 28, 8
    V, F = [], []

    def edge(v):
        # How far the cloth reaches at a height (a swallowtail: two tails, a notch between).
        t = abs(v - 0.5) * 2
        return L * (0.68 + 0.32 * t)

    grid = []
    for j in range(ny + 1):
        v = j / ny
        row = []
        xe = edge(v)
        for i in range(nx + 1):
            u = i / nx
            x = u * xe
            y = -v * H * (1 - 0.15 * u)
            z = 0.012 * math.sin(x * 21 + v * 1.5) * (x / L) + 0.004 * math.sin(v * 9 + x * 6)
            row.append(len(V))
            V.append((x, y, z))
        grid.append(row)
    for j in range(ny):
        for i in range(nx):
            F.append((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    # (A thin solid: the face, a back just behind it, and its edges closed, so that it is seen from both sides.)
    nv = len(V)
    Vb = np.array(V) + np.array([0, 0, -0.003])
    F2 = list(F) + [tuple(k + nv for k in f[::-1]) for f in F]
    loop = [grid[0][i] for i in range(nx + 1)] + [grid[j][nx] for j in range(1, ny + 1)] + [grid[ny][i] for i in range(nx - 1, -1, -1)] + [grid[j][0] for j in range(ny - 1, 0, -1)]
    for a, b in zip(loop, loop[1:] + loop[:1]):
        F2.append((a, a + nv, b + nv, b))
    cloth = Shape(np.concatenate([np.array(V), Vb]), F2, "paint")
    rig = chain([1, 2, 3], [((0.14, 0, 0), (1, 0, 0), 0.05), ((0.28, 0, 0), (1, 0, 0), 0.05)])
    Piece("cloth", cloth, "paint", "flap0", role="team", rig=rig, prim="team")
    rim = [grid[0][i] for i in range(nx + 1)] + [grid[j][nx] for j in range(1, ny + 1)] + [grid[ny][i] for i in range(nx - 1, -1, -1)]
    pts = np.array([V[k] for k in rim]) + np.array([0, 0, -0.0015])
    Piece("edge", tube(pts[::2], 0.0035, n=6, paint="gold", samples=len(pts[::2])), "gold", "flap0", role="team", rig=rig, prim="gold")
    for x in (0.02, 0.2):
        Piece(f"tie{x}", ring((x, 0.0, -0.0015), (1, 0, 0), 0.018, 0.004), "rope", "flap0", role="team", rig=rig, prim="rope")
    return {"joints": {"flap0": [0.0, 0.0, 0.0], "flap1": [0.14, 0.0, 0.0], "flap2": [0.28, 0.0, 0.0]}}


def stone_bag():
    """The slinger's bag of stones: soft leather gathered at the neck by a drawstring, stones showing, a loop to hang it."""
    s = ellipsoid((0.05, 0.062, 0.044), (0, -0.01, 0), "hide", 20, 14)
    v = s.v
    # Sagging under the stones, wrinkled, gathered toward the neck.
    top = np.clip((v[:, 1] + 0.01) / 0.062, 0, 1)
    v[:, 0] *= 1 - 0.45 * top**2
    v[:, 2] *= 1 - 0.45 * top**2
    v[:, 1] -= 0.01 * (1 - top)
    v += norm(v - (0, -0.01, 0)) * 0.004 * fbm(v * 40, 3)[:, None]
    s.v = v
    Piece("bag", s, "hide", "prop")
    Piece("neck", lathe([(0.016, 0.04), (0.026, 0.05), (0.03, 0.062), (0.024, 0.066), (0.018, 0.05)], 16, "hide"), "hide", "prop")
    Piece("draw", ring((0, 0.048, 0), (0, 1, 0), 0.02, 0.0035), "rope", "prop")
    Piece("tails", Shape.join([tube([(0.02, 0.048, 0.006), (0.034, 0.03, 0.01), (0.03, 0.005, 0.014)], 0.0028, n=5, paint="rope"), tube([(0.02, 0.048, -0.004), (0.038, 0.03, -0.006), (0.04, 0.0, -0.004)], 0.0028, n=5, paint="rope")]), "rope", "prop")
    for k, (x, z) in enumerate([(0.0, 0.0), (0.01, -0.012), (-0.009, 0.01)]):
        Piece(f"pebble{k}", rock((x, 0.066, z), (0.014, 0.011, 0.013), seed=k + 4, n=10, m=7), "stone", "prop")
    Piece("loop", tube([(-0.01, 0.055, 0.0), (-0.03, 0.09, 0.0), (0.0, 0.11, 0.0), (0.03, 0.09, 0.0), (0.012, 0.055, 0.0)], 0.004, n=6, paint="hide", samples=14), "hide", "prop")
    Piece("stitches", Shape.join([ellipsoid((0.002, 0.004, 0.002), (0.0, -0.04 + k * 0.012, 0.043 - abs(k - 3) * 0.002), "hide", 6, 4) for k in range(7)]), "hide", "prop", role="detail")
    return {"joints": {}}


def ammo_box():
    """The machine gunner's steel ammunition can: pressed ribs, a hinged lid with its latch lever, a folding handle, a
    painted band, the end of a belt of rounds hanging out of it."""
    W, Hh, D = 0.1, 0.11, 0.075
    Piece("can", box((W, Hh, D), (0, 0, 0), "paintPlain"), "paintPlain", "prop", bevel=0.006)
    for z in (-1, 1):
        for x in (-0.025, 0.025):
            Piece(f"rib{z}{x}", box((0.012, Hh * 0.7, 0.004), (x, -0.005, z * (D / 2 + 0.001)), "paintPlain"), "paintPlain", "prop", bevel=0.0015, segments=1)
    Piece("lid", box((W + 0.006, 0.016, D + 0.006), (0, Hh / 2 + 0.006, 0), "paintPlain"), "paintPlain", "prop", bevel=0.004)
    Piece("hinge", tube([(-W / 2 - 0.004, Hh / 2 + 0.002, -D / 2), (-W / 2 - 0.004, Hh / 2 + 0.002, D / 2)], 0.004, n=8, paint="metal"), "metal", "prop")
    Piece("latch", box((0.008, 0.04, 0.03), (W / 2 + 0.006, Hh / 2 - 0.012, 0), "metal"), "metal", "prop", bevel=0.002, segments=1)
    Piece("handle", tube([(-0.03, Hh / 2 + 0.015, 0), (-0.03, Hh / 2 + 0.03, 0), (0.03, Hh / 2 + 0.03, 0), (0.03, Hh / 2 + 0.015, 0)], 0.004, n=6, paint="metal", samples=10), "metal", "prop")
    Piece("band", box((W + 0.002, 0.012, D + 0.002), (0, -0.02, 0), "brass"), "brass", "prop", role="detail")
    # The belt: links and rounds hanging over the lid's edge.
    for k in range(5):
        a = k * 0.35
        c = np.array([W / 2 - 0.01 + 0.012 * math.sin(a), Hh / 2 + 0.02 - k * 0.018, 0.0])
        Piece(f"round{k}", lathe([(0.0, -0.028), (0.006, -0.028), (0.006, 0.01), (0.004, 0.018), (0.0, 0.026)], 10, "brass").moved(at(*c) @ rot("x", math.pi / 2)), "brass", "prop")
        Piece(f"link{k}", box((0.006, 0.01, 0.05), c + (0.004, 0, 0), "black"), "black", "prop", bevel=0.0015, segments=1)
    return {"joints": {}}


if __name__ == "__main__":
    os.makedirs(M.OUT, exist_ok=True)
    os.makedirs(M.WORK, exist_ok=True)
    base_tex = M.TEX
    for which in WHICH:
        reset()
        M.PIECES.clear()
        M.MATS.clear()
        if which == "turrets":
            M.BONES[:] = ["turret", "barrel"]
            M.TEX = base_tex
            units = []
            for era, make in enumerate((sling_thrower, ballista, fortress_gun, twin_turret)):
                M.GROUP[0] = era
                M.OFFSET[0] = np.array([era * 2.0, 3.0, 0.0])
                units.append((f"t{era}.glb", make()))
            low, hi, details = M.build_groups("turret", units)
        else:
            M.BONES[:] = ["prop", "flap0", "flap1", "flap2"]
            M.TEX = max(512, base_tex // 2)
            units = []
            for g, (file, make) in enumerate((("pennant.glb", pennant), ("stonebag.glb", stone_bag), ("ammobox.glb", ammo_box))):
                M.GROUP[0] = g
                M.OFFSET[0] = np.array([g * 1.0, 3.0, 0.0])
                units.append((file, make()))
            low, hi, details = M.build_groups("props", units)
        M.GROUP[0], M.OFFSET[0] = 0, np.zeros(3)
        if os.environ.get("PREVIEW"):
            objs = [hi] + [p.part.obj for p in details] + [p.part.obj for p in M.PIECES if p.role == "team"]
            if which == "turrets":
                M.preview(os.path.join(M.WORK, "turrets.png"), objs, (3.0, 4.6, 3.6), (3.0, 3.3, 0.0), size=(1400, 700))
            else:
                M.preview(os.path.join(M.WORK, "props.png"), objs, (1.0, 3.5, 1.4), (1.0, 2.95, 0.0), size=(1200, 700))
