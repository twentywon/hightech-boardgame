"""
러시안 룰렛's players' clothes (see README.md): a suit made from Quaternius' base body itself (CC0), as 시대 전쟁's
uniforms are (tools/blender/erawar/assets/uniform.py, whose rasteriser and noise this borrows): a copy of the body,
its head and hands cut away, smoothed where cloth hangs loose (the toes run together into shoes), and pushed out along
its normals by what lies there: a jacket over the chest, back and arms with raised lapels, the shirt lower in the V
of the neck and at the cuffs, trousers, shoes. It keeps the body's skin weights (so it bends with him at every joint)
and its uvs.

Its pictures are painted where each texel lies on the body (the rest pose rasterised in uv space): the jacket in the
seat's colour, a fine wool weave, the V with the shirt and its collar, a tie, a bow or an open collar, lapels with
their notch and stitching, two buttons, flap pockets and a breast welt, seams, the shirt's cuffs, trousers with their
crease, shoes with their soles; and from a height map of the same things, its relief (`_n`, tangent space, v up).

people.py builds the garment (`garment`); run alone this paints every seat's pictures:

    blender -b --python suit.py -- <packs dir> <work dir> [size]
"""
import math, os, sys
import numpy as np
import bpy, bmesh

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "erawar", "assets"))
import uniform as U  # noqa: E402  (the rasteriser, the noise and the body's groups)

step, fbm, vnoise, raster, hexrgb, mix, GROUPS = U.step, U.fbm, U.vnoise, U.raster, U.hexrgb, U.mix, U.GROUPS

# How far the cloth stands off the skin (pack metres), by what it covers.
STANDOFF = {"torso": 0.021, "neck": 0.007, "head": 0.0, "uarm": 0.019, "larm": 0.016, "hand": 0.006, "thigh": 0.012, "calf": 0.011, "foot": 0.009}


def marks(arm):
    """Where the suit's lines fall on a body (pack metres, the rest pose): from its bones."""
    at = lambda b: arm.matrix_world @ arm.pose.bones[b].head
    neck, pelvis, wrist, knee, ankle = at("neck_01").z, at("pelvis").z, at("hand_l").x, at("calf_l").z, at("foot_l").z
    button = pelvis + 0.27 * (neck - pelvis)
    limbs = {l: [np.array(at(f"{b}_{l}")) for b in ("upperarm", "lowerarm", "hand")] for l in ("l", "r")}
    return dict(neck=neck, pelvis=pelvis, wrist=wrist, knee=knee, ankle=ankle, button=button, hem=pelvis - 0.085, height=at("Head").z / 1.6, limbs=limbs)


def garment(body, mk, seat):
    """A copy of the base body (in its rest pose, before it sits) made into the suit."""
    g = body.copy()
    g.data = body.data.copy()
    g.name = "Suit"
    bpy.context.scene.collection.objects.link(g)
    me = g.data
    W = U.weights(g)
    P = np.array([v.co[:] for v in me.vertices])
    gi = {n: i for i, n in enumerate(GROUPS)}
    head = W[:, gi["head"]] + W[:, gi["neck"]] * (P[:, 2] > mk["neck"] + 0.042 * mk["height"])
    hand = W[:, gi["hand"]]
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    gone = [f for f in bm.faces if any(head[v.index] > 0.3 or hand[v.index] > 0.55 for v in f.verts)]
    bmesh.ops.delete(bm, geom=gone, context="FACES")
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.verts.ensure_lookup_table()
    deform = bm.verts.layers.deform.active
    names = {x.index: U.group_of(x.name) for x in g.vertex_groups}
    loose, feet, body = [], [], []
    for v in bm.verts:
        w = {}
        for gi_, wt in v[deform].items():
            k = names.get(gi_)
            w[k] = w.get(k, 0) + wt
        tight = w.get("hand", 0) + w.get("head", 0) + w.get("neck", 0)
        if tight < 0.05 and not v.is_boundary:
            (feet if w.get("foot", 0) > 0.3 else loose).append(v)
            if w.get("torso", 0) + w.get("uarm", 0) > 0.5:
                body.append(v)
    # (Cloth hides the muscles: a wool jacket hangs straight over the chest, the belly and the arms, its volume
    # kept; trousers less so.)
    for _ in range(7):
        bmesh.ops.smooth_vert(bm, verts=loose, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    for _ in range(30):
        bmesh.ops.smooth_laplacian_vert(bm, verts=body, lambda_factor=0.6, lambda_border=0.0, use_x=True, use_y=True, use_z=True, preserve_volume=True)
    for _ in range(14):
        bmesh.ops.smooth_vert(bm, verts=feet, factor=0.6, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    fill = np.array([v.index for v in body])
    rim = np.array([v.index for v in bm.verts if v.is_boundary])
    bm.to_mesh(me)
    bm.free()
    bridge(me, fill)
    slim(me, U.weights(g), mk)
    keep = me.uv_layers.active.name
    for name in [l.name for l in me.uv_layers if l.name != keep]:
        me.uv_layers.remove(me.uv_layers[name])
    me.uv_layers.active = me.uv_layers[keep]
    me.materials.clear()
    me.materials.append(bpy.data.materials.get(f"tex:suit{seat}") or bpy.data.materials.new(f"tex:suit{seat}"))
    W = U.weights(g)
    P = np.array([v.co[:] for v in me.vertices])
    me.update()
    N = np.array([v.normal[:] for v in me.vertices])
    off = W @ np.array([STANDOFF[k] for k in GROUPS]) + 0.004 * (1 - W[:, gi["hand"]] - W[:, gi["foot"]] - W[:, gi["neck"]])
    z = zones(P, N, W, mk, seat)
    # The shirt lies lower than the jacket in the V and at the cuffs; the lapels stand on it; the jacket's skirt.
    off = off - 0.011 * z["vee"] * (1 - z["lapel"]) + 0.003 * z["lapel"] - 0.008 * z["cuff"] + 0.006 * z["bow"]
    off += 0.006 * z["skirt"]
    # (Its edges at the neck and the wrists lie on the skin, so that no gap shows into it.)
    E = np.empty(len(me.edges) * 2, dtype=np.int64)
    me.edges.foreach_get("vertices", E)
    E = E.reshape(-1, 2)
    on = np.zeros(len(P), bool)
    on[rim] = True
    near = np.zeros(len(P), bool)
    near[E[on[E[:, 0]], 1]] = True
    near[E[on[E[:, 1]], 0]] = True
    off = np.where(on, 0.0015, np.where(near, off * 0.5, off))
    cloth = 1 - W[:, gi["hand"]] - W[:, gi["foot"]]
    s = np.abs(P[:, 0])
    arm = W[:, gi["uarm"]] + W[:, gi["larm"]]
    folds = fbm(P * 14, 3, 7) - 0.5
    bunch = 1 + step(0.06, 0.0, np.abs(s - 0.46 * mk["height"])) * arm + step(0.06, 0.0, np.abs(P[:, 2] - mk["knee"])) * (W[:, gi["thigh"]] + W[:, gi["calf"]])
    off += 0.005 * folds * cloth * bunch
    for v, d, n in zip(me.vertices, off, N):
        v.co = (v.co[0] + n[0] * d, v.co[1] + n[1] * d, v.co[2] + n[2] * d)
    me.update()
    for p in me.polygons:
        p.use_smooth = True
    return g


def bridge(me, idx, rounds=120, rate=0.5):
    """Cloth bridges hollows: the torso's and upper arms' points moved only outward (along their normals) toward their
    neighbours' middle, so that the grooves between the muscles fill while the shoulders and chest keep their round."""
    n = len(me.vertices)
    E = np.empty(len(me.edges) * 2, dtype=np.int64)
    me.edges.foreach_get("vertices", E)
    E = E.reshape(-1, 2)
    P = np.empty(n * 3)
    me.vertices.foreach_get("co", P)
    P = P.reshape(-1, 3)
    move = np.zeros(n, bool)
    move[idx] = True
    deg = np.bincount(E.ravel(), minlength=n).astype(float)
    P0 = P.copy()
    for r in range(rounds):
        if r % 8 == 0:
            me.vertices.foreach_set("co", P.ravel())
            me.update()
            N = np.empty(n * 3)
            me.vertices.foreach_get("normal", N)
            N = N.reshape(-1, 3)
        S = np.zeros_like(P)
        np.add.at(S, E[:, 0], P[E[:, 1]])
        np.add.at(S, E[:, 1], P[E[:, 0]])
        d = S / np.maximum(deg, 1)[:, None] - P
        out = np.maximum((d * N).sum(1), 0)
        P[move] += rate * (N * out[:, None])[move]
        # (Never more than a few centimetres out: the armpits' and the waist's deep folds are not to balloon.)
        far = P - P0
        L = np.linalg.norm(far, axis=1)
        P = np.where((L > 0.025)[:, None], P0 + far * (0.025 / np.maximum(L, 1e-9))[:, None], P)
    me.vertices.foreach_set("co", P.ravel())
    me.update()


def slim(me, W, mk):
    """The pack's hero's arms brought nearer a tailor's: the sleeves drawn in toward the bones (the upper arm's most,
    the shoulder's cap with it), so that the jacket hangs rather than bulges. (The body under it is cut away.)"""
    gi = {n: i for i, n in enumerate(GROUPS)}
    n = len(me.vertices)
    P = np.empty(n * 3)
    me.vertices.foreach_get("co", P)
    P = P.reshape(-1, 3)
    for l in ("l", "r"):
        S, E, H = mk["limbs"][l]
        mine = np.sign(P[:, 0]) == np.sign(S[0])
        for a, b, w, k in ((S, E, W[:, gi["uarm"]], 0.2), (E, H, W[:, gi["larm"]], 0.1)):
            ab = b - a
            t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
            near = a + t[:, None] * ab
            pull = (k * w * mine)[:, None]
            P = P - pull * (P - near)
    me.vertices.foreach_set("co", P.ravel())
    me.update()


# ─────────────── what lies where ───────────────

# Each seat's suit: the jacket, the shirt, the trousers, the neck (0 a tie, 1 open, 2 a bow), the tie's or bow's
# colour, the skin (seen in an open collar). The same colours as the code's figures had (view.ts LOOKS).
SUITS = [
    dict(jacket="#8e2a24", shirt="#f2ede4", trousers="#2a2420", neck=0, tie="#5b1e22", skin="#f0c4a0"),
    dict(jacket="#24497e", shirt="#e9eef5", trousers="#22242c", neck=1, tie="#000000", skin="#e2a982"),
    dict(jacket="#9c7414", shirt="#f4efe2", trousers="#2b2620", neck=2, tie="#1d1a22", skin="#c98d64"),
    dict(jacket="#2d6b3c", shirt="#efe8dc", trousers="#26261f", neck=1, tie="#000000", skin="#9c6646"),
]


def zones(P, N, W, mk, seat):
    """How much each part of the suit covers each point (0..1): the V of the shirt, the lapels, the collar, the tie or
    bow, the cuffs, the trousers, the shoes, the jacket's skirt."""
    g = {n: W[..., i] for i, n in enumerate(GROUPS)}
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    s = np.abs(x)
    h = mk["height"]
    torso = g["torso"] + g["neck"]
    front = step(-0.2, -0.5, N[..., 1])
    neck, button = mk["neck"], mk["button"]
    # The V: from the collar's width at the neck to a point at the top button.
    t = np.clip((z - button) / (neck - button), 0, 1)
    half = 0.012 + 0.068 * h * t ** 0.9
    inV = torso * front * step(button - 0.004, button + 0.006, z) * step(half + 0.003, half - 0.003, s)
    lapw = 0.03 * h + 0.018 * h * t
    lapel = torso * front * step(button - 0.01, button + 0.0, z) * step(half - 0.002, half + 0.002, s) * step(half + lapw + 0.003, half + lapw - 0.003, s)
    # (The lapels stop at the collar; the notch a little below it.)
    notch = step(neck - 0.085 * h, neck - 0.07 * h, z) * step(neck - 0.05 * h, neck - 0.065 * h, z)
    lapel = lapel * (1 - 0.85 * notch * step(half + 0.012, half + 0.02, s))
    collar = step(0.4, 0.6, g["neck"]) * step(neck - 0.02 * h, neck - 0.01 * h, z)
    vee = np.clip(inV + collar, 0, 1)
    suit = SUITS[seat]
    tie = np.zeros_like(z)
    bow = np.zeros_like(z)
    if suit["neck"] == 0:
        w = 0.011 * h + 0.017 * h * step(neck - 0.06 * h, button + 0.02, z)
        tie = front * step(w + 0.002, w - 0.002, s) * step(neck + 0.012 * h, neck + 0.0, z) * step(button + 0.002, button + 0.014, z)
    elif suit["neck"] == 2:
        # A bow: two wings widening out from the knot at the collar's front.
        dz = np.abs(z - (neck - 0.012 * h))
        lim = 0.005 * h + 0.011 * h * np.clip(s / (0.045 * h), 0, 1)
        bow = front * step(lim + 0.0015, lim, dz) * step(0.047 * h, 0.042 * h, s)
    arm = g["uarm"] + g["larm"] + g["hand"]
    cuff = step(0.3, 0.5, arm) * step(mk["wrist"] - 0.03 * h, mk["wrist"] - 0.022 * h, s)
    hips = torso * step(mk["pelvis"] + 0.04, mk["pelvis"], z)
    legs = np.clip(g["thigh"] + g["calf"] + g["foot"] + hips, 0, 1)
    # The jacket's skirt over the hips, cut away in front below the lower button.
    away = front * step(0.02, 0.06 * h, s + (button - 0.1 - z) * 0.5) * step(button - 0.09, button - 0.13, z)
    skirt = step(0.3, 0.6, g["torso"] + g["thigh"] * 0.6) * step(mk["hem"] - 0.004, mk["hem"] + 0.004, z) * step(mk["pelvis"] + 0.06, mk["pelvis"] - 0.02, z) * (1 - away)
    trousers = np.clip(legs * (1 - skirt) * step(mk["hem"] + 0.03, mk["hem"], z) + legs * away, 0, 1) * step(mk["pelvis"] + 0.07, mk["pelvis"] + 0.03, z)
    shoes = step(0.3, 0.6, g["foot"] + g["calf"] * step(mk["ankle"] + 0.03, mk["ankle"] + 0.0, z)) * step(mk["ankle"] + 0.035 * h, mk["ankle"] + 0.02 * h, z)
    return dict(vee=vee, lapel=lapel, collar=collar, tie=tie, bow=bow, cuff=cuff, skirt=skirt, trousers=trousers, shoes=shoes, away=away, front=front, torso=torso, arm=arm, inV=inV, half=half)


def dots(x, z, pts, radius):
    """Coverage and dome of round things at points (x, z) on the front, the nearest for each texel."""
    d = np.full(z.shape, 9.0)
    for px, pz in pts:
        d = np.minimum(d, np.hypot(x - px, z - pz))
    return step(radius, radius * 0.75, d), np.sqrt(np.clip(1 - (d / radius) ** 2, 0, 1))


def paint(F, mk, seat):
    """The suit's colour and its height (mm, for the relief), for one seat."""
    P, N, W = F[..., 0:3], F[..., 3:6], F[..., 6:]
    g = {n: W[..., i] for i, n in enumerate(GROUPS)}
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    s = np.abs(x)
    h = mk["height"]
    suit = SUITS[seat]
    Z = zones(P, N, W, mk, seat)
    jacket, shirt, trousers = hexrgb(suit["jacket"]), hexrgb(suit["shirt"]), hexrgb(suit["trousers"])
    # Wool: a fine twill (diagonal ribs), flecks, slow mottling.
    twill = 0.5 + 0.5 * np.sin((x + z) * 2600 + vnoise(P * 400, 3) * 2.0)
    fleck = fbm(P * 380, 2, 5)
    mottle = fbm(P * 16, 3, 9) - 0.5
    wool = 0.9 + 0.06 * twill + 0.08 * (fleck - 0.5) + 0.07 * mottle
    H = 0.08 * twill + 0.12 * (fleck - 0.5)
    col = jacket * wool[..., None]
    # Folds: deeper in the crooks of the elbows and across the waist.
    crease = 0.5 + 0.5 * np.sin(z * 90 + fbm(P * 8, 2, 11) * 6)
    elbow = step(0.06, 0.0, np.abs(s - 0.46 * h)) * Z["arm"]
    col *= (1 - 0.13 * crease * elbow)[..., None]
    H += 0.5 * crease * elbow
    # Trousers: their own wool, the crease down the front of each leg, a seam down the outside.
    tw = 0.92 + 0.05 * np.sin((x - z) * 2400) + 0.08 * (fbm(P * 300, 2, 15) - 0.5)
    legfront = step(-0.2, -0.6, N[..., 1]) * step(0.004, 0.0, np.abs(s - 0.11 * h))
    tcol = trousers * tw[..., None] * (1 + 0.25 * legfront)[..., None]
    col = mix(col, tcol, Z["trousers"])
    H += Z["trousers"] * (0.6 * legfront - 0.3 * step(0.004, 0.0, np.abs(y - 0.03)) * step(0.3, 0.6, np.abs(N[..., 0])))
    # Shoes: dark polished leather, a welt and sole.
    leather = np.array([0.07, 0.05, 0.04]) * (0.9 + 0.2 * fbm(P * 60, 2, 21))[..., None] + 0.1 * step(0.6, 0.95, N[..., 2])[..., None]
    sole = step(0.024, 0.016, z - 0.0) * g["foot"]
    shoe = mix(leather, np.array([0.03, 0.025, 0.02]), sole)
    col = mix(col, shoe, Z["shoes"])
    H += Z["shoes"] * (0.8 * sole + 0.4 * step(0.03, 0.026, z) * step(0.022, 0.026, z))
    # The shirt in the V, at the collar and at the cuffs: fine cotton.
    cot = 0.95 + 0.04 * np.sin(z * 5200) * np.sin(x * 5200)
    scol = shirt * cot[..., None]
    shade = 1 - 0.18 * step(0.004, 0.0, np.abs(s - Z["half"])) * Z["inV"]
    col = mix(col, scol * shade[..., None], np.clip(Z["vee"] + Z["cuff"], 0, 1) * (1 - Z["lapel"]))
    # The collar's points turned down on the chest, their edges.
    neck = mk["neck"]
    pts = step(0.003, 0.0, np.abs(z - (neck - 0.012 * h) + (s - 0.02) * 0.9)) * step(0.06 * h, 0.05 * h, s) * Z["vee"]
    col *= (1 - 0.3 * pts)[..., None]
    H += 0.5 * pts
    if suit["neck"] == 0:
        # A tie: silk with diagonal stripes, knotted at the collar.
        tie = hexrgb(suit["tie"])
        stripe = step(0.25, 0.35, np.abs(((z - x) * 70) % 1 - 0.5)) * 0.0 + step(0.42, 0.46, ((z - x * 0.9) * 55) % 1)
        tcol = mix(tie, np.array([0.75, 0.6, 0.3]), stripe * 0.8)
        knot = step(neck - 0.03 * h, neck - 0.02 * h, z)
        tcol = tcol * (1 - 0.25 * knot * step(0.006, 0.012, s))[..., None]
        col = mix(col, tcol, Z["tie"] * (1 - Z["lapel"]))
        H += Z["tie"] * (1.2 + 0.8 * knot)
    elif suit["neck"] == 2:
        bow = hexrgb(suit["tie"])
        knot = step(0.009 * h, 0.006 * h, s)
        bcol = bow * (0.8 + 0.5 * step(0.3, 0.9, N[..., 2]))[..., None] * (1 - 0.3 * knot)[..., None]
        col = mix(col, bcol, Z["bow"])
        H += Z["bow"] * (1.5 + 0.6 * knot)
    else:
        # An open collar: the throat in a narrow V below it.
        tt = np.clip((z - (neck - 0.075 * h)) / (0.06 * h), 0, 1)
        throat = Z["front"] * step(0.004 + 0.03 * h * tt, 0.03 * h * tt, s) * step(neck - 0.075 * h, neck - 0.07 * h, z) * Z["vee"]
        col = mix(col, hexrgb(suit["skin"]) * 0.82, throat)
        H -= throat * 0.8
    # The lapels: the jacket's cloth a shade lighter (catching light), their edge darker, stitching beside it.
    lap = Z["lapel"]
    col = mix(col, jacket * (wool * 1.06)[..., None], lap)
    half = Z["half"]
    edge = lap * step(0.004, 0.0, np.abs(s - half))
    stitch = lap * step(0.0012, 0.0, np.abs(s - half - 0.007)) * (0.5 + 0.5 * np.sign(np.sin(z * 900)))
    col *= (1 - 0.35 * edge - 0.12 * stitch)[..., None]
    H += 1.6 * lap - 0.4 * stitch
    # The front below the V: the closing line, two buttons, the cut away skirts.
    button = mk["button"]
    closing = Z["torso"] * Z["front"] * step(0.003, 0.0, np.abs(x)) * step(button + 0.005, button - 0.005, z) * (1 - Z["trousers"])
    col *= (1 - 0.45 * closing)[..., None]
    H -= 0.8 * closing
    cv, dm = dots(x, z, [(-0.006, button - 0.012), (-0.006, button - 0.085 * h)], 0.009 * h)
    cv = cv * Z["front"] * Z["torso"] * (1 - Z["trousers"])
    horn = np.array([0.1, 0.07, 0.05]) * (0.6 + 0.7 * dm)[..., None]
    col = mix(col, horn, cv)
    H += cv * (1.2 + 1.5 * dm)
    # Flap pockets on the hips, a breast welt on the left.
    pz = button - 0.115 * h
    flap = Z["front"] * Z["torso"] * step(0.06 * h, 0.055 * h, np.abs(s - 0.1 * h)) * step(0.022 * h, 0.018 * h, np.abs(z - pz)) * (1 - Z["trousers"])
    col *= (1 - 0.08 * flap)[..., None]
    fedge = flap * (step(0.003, 0.0, np.abs(z - pz + 0.02 * h)) + step(0.003, 0.0, np.abs(np.abs(s - 0.1 * h) - 0.057 * h)))
    col *= (1 - 0.3 * np.clip(fedge, 0, 1))[..., None]
    H += 0.9 * flap
    wz = button + 0.6 * (neck - button)
    welt = Z["front"] * Z["torso"] * step(0.045 * h, 0.04 * h, np.abs(x - 0.105 * h)) * step(0.008 * h, 0.006 * h, np.abs(z - wz + (x - 0.105 * h) * 0.15)) * (1 - lap)
    col *= (1 - 0.15 * welt)[..., None]
    H += 0.6 * welt
    # Seams: the shoulders, the sleeves' heads, down the back, the sides.
    seam = step(0.004, 0.0, np.abs(s - 0.2 * h)) * step(mk["neck"] - 0.12, mk["neck"] - 0.06, z) * Z["arm"]
    seam += Z["torso"] * step(0.2, 0.5, N[..., 1]) * step(0.003, 0.0, s) * step(mk["pelvis"], mk["pelvis"] + 0.03, z)
    seam += Z["torso"] * step(0.5, 0.8, np.abs(N[..., 0])) * step(0.0035, 0.0, np.abs(y - 0.02)) * step(mk["neck"] - 0.18, mk["neck"] - 0.24, z)
    seam = np.clip(seam, 0, 1) * (1 - Z["trousers"]) * (1 - Z["vee"])
    col *= (1 - 0.3 * seam)[..., None]
    H -= 0.7 * seam
    # The jacket's hem and the sleeves' ends: a turned edge.
    hem = step(0.005, 0.0, np.abs(z - mk["hem"])) * Z["torso"] * (1 - Z["away"])
    sleeve = Z["arm"] * step(0.005, 0.0, np.abs(s - (mk["wrist"] - 0.03 * h)))
    col *= (1 - 0.3 * np.clip(hem + sleeve, 0, 1))[..., None]
    H += 0.6 * np.clip(hem + sleeve, 0, 1)
    # (Grime in the creases is left to the baked shade.)
    return np.clip(col, 0, 1), H


def relief(H, mask, mm_per_texel):
    """A tangent-space normal map (x along u, y along v up, OpenGL) from a height map in mm."""
    Hm = np.where(mask, H, 0)
    gx = np.zeros_like(H)
    gy = np.zeros_like(H)
    gx[:, 1:-1] = (Hm[:, 2:] - Hm[:, :-2]) / 2
    gy[1:-1, :] = (Hm[2:, :] - Hm[:-2, :]) / 2
    # (Not across an island's edge.)
    ok = mask.copy()
    ok[:, 1:-1] &= mask[:, 2:] & mask[:, :-2]
    ok[1:-1, :] &= mask[2:, :] & mask[:-2, :]
    k = 1.0 / mm_per_texel
    n = np.stack([-gx * k * ok, -gy * k * ok, np.ones_like(H)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


def main():
    argv = sys.argv[sys.argv.index("--") + 1:]
    packs, work = argv[0], argv[1]
    size = int(argv[2]) if len(argv) > 2 else 2048
    sys.path.insert(0, HERE)
    import people as Pp
    os.makedirs(work, exist_ok=True)
    for female in (False, True):
        Pp.reset()
        objs = Pp.imp(Pp.body_path(packs, female))
        body = next(o for o in objs if o.type == "MESH" and o.name.startswith("Super"))
        arm = next(o for o in objs if o.type == "ARMATURE")
        mk = marks(arm)
        seats = [k for k, seat in enumerate(Pp.SEATS) if seat["female"] == female]
        g = garment(body, mk, seats[0])
        me = g.data
        W = U.weights(g)
        P = np.array([v.co[:] for v in me.vertices])
        me.update()
        N = np.array([v.normal[:] for v in me.vertices])
        F, mask = raster(g, size, np.concatenate([P, N, W], 1).astype(np.float32))
        # (How long a texel is on the body: the uvs' scale against the surface, a typical triangle's.)
        mm = 1000 * area_scale(g) / size
        for seat in seats:
            col, H = paint(F, mk, seat)
            U.save(col, os.path.join(work, f"suit{seat}.png"))
            U.save(relief(H, mask, mm), os.path.join(work, f"suit{seat}_n.png"))
            print("PAINTED suit", seat, "mm/texel", round(mm, 3), flush=True)


def area_scale(o):
    """Metres of surface per unit of uv (the square root of their areas' ratio)."""
    me = o.data
    me.calc_loop_triangles()
    uv = me.uv_layers.active.data
    a3 = a2 = 0.0
    for t in me.loop_triangles:
        p = [me.vertices[i].co for i in t.vertices]
        q = [uv[i].uv for i in t.loops]
        a3 += ((p[1] - p[0]).cross(p[2] - p[0])).length / 2
        a2 += abs((q[1].x - q[0].x) * (q[2].y - q[0].y) - (q[2].x - q[0].x) * (q[1].y - q[0].y)) / 2
    return math.sqrt(a3 / max(a2, 1e-9))


if __name__ == "__main__":
    main()
