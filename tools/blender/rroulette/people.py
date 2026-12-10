"""
러시안 룰렛's four players from artist-made models (see README.md): Quaternius' CC0 Universal Base Characters (two men
and two women: the body with its eyes and brows, the hair, a beard), dressed in a suit made from the body itself
(suit.py), each with a felt hat made here. Blender sits each one down on the game's chair (the thighs forward, the
shins down to the floor), lays the arms forward toward the table, makes the head a little larger than life (they are
seen from across a room) and writes, per seat:

- p<seat>.glb: subdivided once (about 120k triangles), for the graphics card's draw; p<seat>l.glb: the pack's own
  resolution with the suit and hair thinned (about 20k), for the processor's.
- Each part a primitive wearing its picture (skin, eyes, hair, suit, hat), every vertex carrying up to four of the
  game's joints (body, head, each arm's shoulder, elbow and wrist) and Cycles' ambient occlusion.
- Morph targets the game blends for the faces and hands: blink, wide (eyes wide open), browsUp, knit (brows drawn up
  in the middle), press (lips pressed), smile, gasp (the jaw dropped, the mouth open round), fist0 and fist1 (each
  hand closed round the toy's grip). They are made by moving the posed mesh: the lids turn about each eyeball's
  middle down to the lower lid (so they slide over the eye and never through it), the jaw turns about its hinge (the
  lips are split in the pack's mesh; a dark mouth behind them shows when it opens), the brows and lips by soft fields
  round them; the fists by bending the finger bones.
- asset.extras: the joints' places, each arm's rest (shoulder, elbow, wrist, the hand's forward and back), the fist's
  middle, the right temple (where the toy's muzzle goes) and the hat's place on the head.

    blender -b --python people.py -- <packs dir> <work dir> <out dir> [seat ...]

The game's frame: the player faces -z, y up, x to its right, its seat's middle at the origin, scaled to the table.
"""
import math, os, sys, json, struct
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

S = 2.5  # pack metres to the game's units
HEAD_SCALE = 1.12  # the head a little larger than life
SEAT_Y, FLOOR_Y, BACK_Z = -0.70, -1.9, 0.47  # the seat's top, the floor, where the hips' back sits on it
SAMPLES = int(os.environ.get("AO_SAMPLES", "32"))

# The four players, as the code's figures were (view.ts LOOKS): skin, hair and its style, eyes, the hat's colour.
SEATS = [
    dict(female=False, hair=["Hair_SimpleParted"], beard=False, skin="#f0c4a0", hairc="#3b2618", eyes="#5a3a22", hat="#e0453a"),
    dict(female=True, hair=["Hair_Long"], beard=False, skin="#e2a982", hairc="#7a4524", eyes="#3f6f8a", hat="#2f7fd8"),
    dict(female=False, hair=["Hair_Buzzed"], beard=True, skin="#c98d64", hairc="#17141a", eyes="#3a2516", hat="#f2b81f"),
    dict(female=True, hair=["Hair_Buns"], beard=False, skin="#9c6646", hairc="#d8ad5c", eyes="#5b6a3a", hat="#3fae5a"),
]
BONES = ["body", "head", "arm0", "elbow0", "hand0", "arm1", "elbow1", "hand1"]
MORPHS = ["blink", "wide", "browsUp", "knit", "press", "smile", "gasp", "fist0", "fist1"]
FINGERS = ("index", "middle", "ring", "pinky")
CURL = {"fist": (80, 98, 64), "rest": (12, 18, 12)}
THUMB = {"fist": (34, 40, 42), "rest": (6, 8, 8)}


def body_path(packs, female):
    return os.path.join(packs, "Universal Base Characters[Standard]", "Base Characters", "Godot - UE", f"Superhero_{'Female' if female else 'Male'}_FullBody.gltf")


def hair_path(packs, name):
    return os.path.join(packs, "Universal Base Characters[Standard]", "Hairstyles", "Rigged to Head Bone", "glTF (Godot -Unreal)", name + ".gltf")


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def imp(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    for o in list(new):
        if o.type == "MESH" and o.name.startswith("Icosphere"):
            bpy.data.objects.remove(o)
            new.remove(o)
    return new


def gather(packs, seat):
    """The body (with its eyes and brows), hair and beard on one armature; each mesh's role."""
    arm, meshes = None, []

    def take(objs, role):
        nonlocal arm
        a = next(o for o in objs if o.type == "ARMATURE")
        for o in objs:
            if o.type != "MESH":
                continue
            o["role"] = role if role else ("body" if o.name.startswith("Super") else o.name.split(".")[0].lower())
            meshes.append(o)
            if arm is not None and a is not arm:
                mw = o.matrix_world.copy()
                o.parent = arm
                o.matrix_world = mw
                for m in o.modifiers:
                    if m.type == "ARMATURE":
                        m.object = arm
        if arm is None:
            arm = a
        elif a is not arm:
            bpy.data.objects.remove(a)

    take(imp(body_path(packs, seat["female"])), None)
    for h in seat["hair"]:
        take(imp(hair_path(packs, h)), "hair")
    if seat["beard"]:
        take(imp(hair_path(packs, "Hair_Beard")), "beard")
    return arm, meshes


# ─────────────── posing ───────────────


def update():
    bpy.context.view_layer.update()


def turn_bone(arm, name, axis, degrees, about=None):
    """A pose bone turned about a world axis through its head (or `about`); its children follow."""
    update()
    pb = arm.pose.bones[name]
    inv = arm.matrix_world.inverted().to_3x3()
    M = pb.matrix.copy()
    head = M.translation.copy() if about is None else arm.matrix_world.inverted() @ about
    R = Matrix.Rotation(math.radians(degrees), 4, (inv @ Vector(axis)).normalized())
    pb.matrix = Matrix.Translation(head) @ R @ Matrix.Translation(-head) @ M
    update()


def aim(arm, name, d):
    """A pose bone pointed along a world direction (the least turn); its children follow."""
    update()
    inv = arm.matrix_world.inverted()
    pb = arm.pose.bones[name]
    M = pb.matrix.copy()
    head = M.translation.copy()
    cur = (pb.tail - pb.head).normalized()
    target = (inv.to_3x3() @ Vector(d)).normalized()
    R = cur.rotation_difference(target).to_matrix().to_4x4()
    pb.matrix = Matrix.Translation(head) @ R @ Matrix.Translation(-head) @ M
    update()


def hand_bones():
    out = []
    for l in ("l", "r"):
        for f in FINGERS + ("thumb",):
            for j in (1, 2, 3):
                out.append(f"{f}_0{j}_{l}")
    return out


def curls(arm):
    """In the packs' T (palms down), each finger joint's own turn for a hand at rest and for a fist round a grip."""
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    names = hand_bones()
    start = {n: arm.pose.bones[n].matrix_basis.copy() for n in names}
    out = {}
    for how in ("rest", "fist"):
        for n in names:
            arm.pose.bones[n].matrix_basis = start[n].copy()
        update()
        for l, s in (("l", 1), ("r", -1)):
            a, b, c = CURL[how]
            for f in FINGERS:
                for j, deg in ((1, a), (2, b), (3, c)):
                    turn_bone(arm, f"{f}_0{j}_{l}", (0, s, 0), deg)
            t1, t2, t3 = THUMB[how]
            turn_bone(arm, f"thumb_01_{l}", (s, 0, 0), -t1)
            turn_bone(arm, f"thumb_01_{l}", (0, 0, 1), s * t1 * 0.6)
            turn_bone(arm, f"thumb_02_{l}", (0, s, 0), t2)
            turn_bone(arm, f"thumb_03_{l}", (0, s, 0), t3)
        out[how] = {n: arm.pose.bones[n].matrix_basis.copy() for n in names}
    bpy.ops.object.mode_set(mode="OBJECT")
    return out


def set_hands(arm, pose):
    for n, m in pose.items():
        arm.pose.bones[n].matrix_basis = m.copy()
    update()


def sit(arm):
    """Seated on the chair: thighs forward, arms forward toward the table with the backs of the hands up, the head
    a little larger. (The shins are set by `shins` once the seat's height is known.)"""
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    # (The back of each hand, in its bone's own frame, while the palms are still down.)
    back = {l: arm.pose.bones[f"hand_{l}"].matrix.to_3x3().inverted() @ Vector((0, 0, 1)) for l in ("l", "r")}
    for s, l in ((1, "l"), (-1, "r")):
        aim(arm, f"thigh_{l}", (s * 0.07, -1.0, -0.1))
        aim(arm, f"clavicle_{l}", (s * 1.0, 0.02, -0.1))
        aim(arm, f"upperarm_{l}", (s * 0.22, -0.42, -0.88))
        aim(arm, f"lowerarm_{l}", (s * -0.1, -1.0, -0.12))
        aim(arm, f"hand_{l}", (s * -0.08, -1.0, -0.14))
        # The forearm rolled about itself so that the back of the hand is up.
        pb = arm.pose.bones[f"lowerarm_{l}"]
        axis = (arm.matrix_world.to_3x3() @ (pb.tail - pb.head)).normalized()
        b = arm.matrix_world.to_3x3() @ (arm.pose.bones[f"hand_{l}"].matrix.to_3x3() @ back[l])
        up = Vector((0, 0, 1))
        bp, upp = (b - axis * b.dot(axis)).normalized(), (up - axis * up.dot(axis)).normalized()
        ang = math.degrees(math.atan2(axis.dot(bp.cross(upp)), bp.dot(upp)))
        turn_bone(arm, f"lowerarm_{l}", tuple(axis), ang)
    arm.pose.bones["Head"].scale = (HEAD_SCALE,) * 3
    update()
    bpy.ops.object.mode_set(mode="OBJECT")
    return back


def shins(arm, contact):
    """The shins down from the knees to the floor (forward as far as the leg is longer than the knee is high)."""
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    floor = contact + (FLOOR_Y - SEAT_Y) / S
    for s, l in ((1, "l"), (-1, "r")):
        update()
        knee = arm.matrix_world @ arm.pose.bones[f"calf_{l}"].head
        length = arm.data.bones[f"calf_{l}"].head_local.z * arm.matrix_world.to_scale().z + 0.012
        c = min(1.0, (knee.z - floor) / length)
        th = math.acos(c)
        aim(arm, f"calf_{l}", (s * 0.03, -math.sin(th), -math.cos(th)))
        aim(arm, f"foot_{l}", (s * 0.02, -1.0, -0.55))
        aim(arm, f"ball_{l}", (0, -1.0, 0.0))
    bpy.ops.object.mode_set(mode="OBJECT")


# ─────────────── meshes made here ───────────────


def new_mesh(name, verts, faces, group_of, role, uvs=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o["role"] = role
    mat = bpy.data.materials.get("paint:" + role) or bpy.data.materials.new("paint:" + role)
    me.materials.append(mat)
    for i, v in enumerate(me.vertices):
        for bone, w in group_of(v.co):
            g = o.vertex_groups.get(bone) or o.vertex_groups.new(name=bone)
            g.add([i], w, "REPLACE")
    if uvs is not None:
        layer = me.uv_layers.new(name="UVMap")
        for p in me.polygons:
            for li in p.loop_indices:
                layer.data[li].uv = uvs[me.loops[li].vertex_index]
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    return o


def lips(body):
    """The pack's lips are split along the mouth (two boundary loops at one place): those vertices marked upper and
    lower (vertex groups `lipU`, `lipL`); the mouth's middle and half-width."""
    me = body.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    eyez = max(v.co.z for v in bm.verts) - 0.12
    seam = [v for v in bm.verts if v.is_boundary and abs(v.co.x) < 0.04 and eyez - 0.13 < v.co.z < eyez - 0.03 and v.co.y < -0.06]
    up, lo = [], []
    for v in seam:
        fz = sum(f.calc_center_median().z for f in v.link_faces) / max(1, len(v.link_faces))
        (lo if fz < v.co.z else up).append(v.index)
    m = Vector(np.mean([tuple(bm.verts[i].co) for i in up + lo], 0))
    width = max(abs(bm.verts[i].co.x - m.x) for i in up + lo)
    bm.free()
    gu = body.vertex_groups.new(name="lipU")
    gl = body.vertex_groups.new(name="lipL")
    gu.add(up, 1.0, "REPLACE")
    gl.add(lo, 1.0, "REPLACE")
    print("lips", len(up), len(lo), tuple(round(x, 4) for x in m), round(width, 4), flush=True)
    return m, width


def cavity(m, width):
    """The mouth's inside: a dark sack just behind the lips (hidden while they meet), on the head."""
    V, F = [], []
    n, k = 20, 12
    c = m + Vector((0, 0.019, -0.004))
    for j in range(k + 1):
        a = math.pi * j / k
        for i in range(n):
            b = 2 * math.pi * i / n
            V.append((c.x + width * 0.82 * math.sin(a) * math.cos(b), c.y + 0.016 * math.sin(a) * math.sin(b), c.z + 0.015 * math.cos(a)))
    for j in range(k):
        for i in range(n):
            F.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    o = new_mesh("Mouth", V, F, lambda co: [("Head", 1.0)], "mouth")
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    return o


def keep_head(o):
    """Of the body under the suit, only the head, the neck and the hands (the rest is hidden)."""
    groups = {g.index: g.name for g in o.vertex_groups}
    keep = np.zeros(len(o.data.vertices), dtype=bool)
    hand = ("hand", "thumb", "index", "middle", "ring", "pinky")
    for v in o.data.vertices:
        w = sum(g.weight for g in v.groups if groups.get(g.group) in ("Head", "neck_01"))
        h = sum(g.weight for g in v.groups if groups.get(g.group, "").startswith(hand))
        keep[v.index] = (w > 0.3 and v.co.z > 1.38) or h > 0.3
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.verts.ensure_lookup_table()
    gone = [f for f in bm.faces if not all(keep[v.index] for v in f.verts)]
    bmesh.ops.delete(bm, geom=gone, context="FACES")
    bm.to_mesh(o.data)
    bm.free()


def smoothstep(a, b, x):
    u = np.clip((np.asarray(x, dtype=np.float64) - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def hat(head_pts, brow_z, eye):
    """A felt hat (an original fedora): a crown with a teardrop dent and front pinches, a brim snapped down in front
    and turned up behind and at the sides, a ribbon band with a bow at the left. Fitted to the head and hair and worn
    pushed back. Returns the object (in the posed pack frame) and its origin."""
    tilt = Matrix.Rotation(math.radians(-13), 3, "X") @ Matrix.Rotation(math.radians(6), 3, "Y")
    C = Vector((0, float(np.mean(head_pts[:, 1])) + 0.004, brow_z + 0.045 * HEAD_SCALE))
    q = (np.array(head_pts) - np.array(C)) @ np.array(tilt)
    band = q[np.abs(q[:, 2]) < 0.012]
    cy = (band[:, 1].max() + band[:, 1].min()) / 2
    a = np.abs(band[:, 0]).max() + 0.006
    b = (band[:, 1].max() - band[:, 1].min()) / 2 + 0.006
    top = q[:, 2].max()
    hc = max(0.11, top + 0.035) * 1.0
    C = C + tilt @ Vector((0, cy, 0))
    n = 72
    V, F, Uv = [], [], []

    def ring(th):
        """The base ellipse's point and outward direction at angle th (front at -90 degrees)."""
        p = Vector((a * math.cos(th), b * math.sin(th), 0))
        o = Vector((math.cos(th) / a, math.sin(th) / b, 0)).normalized()
        return p, o

    # The profile: brim underside out, its rolled edge, the brim's top back in, the crown up, its rounded top in.
    prof = []
    for t in np.linspace(0, 1, 6):
        prof.append(("brim", t, -0.003))
    prof += [("edge", 0.0, 0), ("edge", 1.0, 0)]
    for t in np.linspace(1, 0, 6):
        prof.append(("brim", t, 0.003))
    for t in np.linspace(0, 1, 9):
        prof.append(("wall", t, 0))
    for t in np.linspace(0, 1, 7):
        prof.append(("top", t, 0))
    rows = len(prof)
    # (A column more than the ring has, at u = 1, where the picture's seam is: Blender merges its points below.)
    for i in range(n + 1):
        th = 2 * math.pi * i / n
        p0, o = ring(th)
        fr = math.cos(th + math.pi / 2)  # 1 at the front (-y), -1 behind
        side = abs(math.sin(th + math.pi / 2))
        width = 0.058 + 0.008 * max(fr, 0)
        curl = 0.022 * (1 - max(fr, 0)) * (0.6 + 0.4 * side) - 0.012 * max(fr, 0) ** 2
        for kind, t, dz in prof:
            if kind == "brim":
                d = width * t
                z = curl * t**2 + dz
                p = p0 + o * d + Vector((0, 0, z))
            elif kind == "edge":
                d = width + 0.003
                z = curl + (0.003 if t else -0.003) * 0.0
                p = p0 + o * d + Vector((0, 0, z + (0.0025 if t else -0.0025)))
            elif kind == "wall":
                # The crown narrows a little, is pinched in at the front's sides, rounds over at the top.
                ang = abs(((th + math.pi / 2 + math.pi) % (2 * math.pi)) - math.pi)  # 0 at the front
                pin = math.exp(-((ang - 0.55) ** 2) / 0.05) * smoothstep(0.35, 0.9, t)
                d = -0.006 * t - 0.012 * pin - 0.012 * (t > 0.85) * (t - 0.85) / 0.15
                p = p0 + o * d + Vector((0, 0, hc * 0.92 * t))
            else:
                ang = abs(((th + math.pi / 2 + math.pi) % (2 * math.pi)) - math.pi)
                pin = math.exp(-((ang - 0.55) ** 2) / 0.05)
                edge = p0 + o * (-0.018 - 0.012 * pin)
                p = edge * (1 - t)
                rise = hc * (0.92 + 0.08 * math.sin(math.pi * min(1, t * 2.5) / 2))
                # The teardrop dent down the middle, front to back.
                dent = 0.026 * math.exp(-((p.x / 0.03) ** 2)) * float(smoothstep(0.98, 0.55, abs(p.y) / b)) * float(smoothstep(0.0, 0.35, t))
                p = Vector((p.x, p.y, rise - dent))
            V.append(tuple(p))
            Uv.append((i / n, 0.88 * (len(Uv) % rows) / (rows - 1)))
    for i in range(n):
        for r in range(rows - 1):
            a0, b0 = i * rows + r, (i + 1) * rows + r
            F.append((a0, b0, b0 + 1, a0 + 1))
    # (The top's middle closed.)
    centre = len(V)
    V.append((0, 0, hc - 0.026))
    Uv.append((0.5, 1.0))
    for i in range(n):
        F.append((i * rows + rows - 1, (i + 1) * rows + rows - 1, centre))
    # The band: a ribbon round the crown's foot, standing off it, and a flat bow at the left.
    base = len(V)
    bands = [0.004, 0.012, 0.022, 0.032]
    for i in range(n + 1):
        th = 2 * math.pi * i / n
        p0, o = ring(th)
        for h in bands:
            t = h / (hc * 0.92)
            p = p0 + o * (0.002 - 0.006 * t) + Vector((0, 0, h))
            V.append(tuple(p))
            Uv.append((i / n, 0.9 + 0.1 * bands.index(h) / 3))
    for i in range(n):
        for r in range(len(bands) - 1):
            a0, b0 = base + i * len(bands) + r, base + (i + 1) * len(bands) + r
            F.append((a0, b0, b0 + 1, a0 + 1))
    for s in (-1, 1):
        bb = len(V)
        p0, o = ring(0.0)
        for (dy, dz) in ((0, 0.018), (s * 0.03, 0.008), (s * 0.03, 0.03)):
            V.append(tuple(p0 + o * 0.004 + Vector((0, dy, dz))))
            Uv.append((0.02, 0.95))
        F.append((bb, bb + 1, bb + 2))
    o = new_mesh("Hat", V, F, lambda co: [], "hat", uvs=Uv)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bm.to_mesh(o.data)
    bm.free()
    o.matrix_world = Matrix.Translation(C) @ tilt.to_4x4()
    print("hat", round(a, 3), round(b, 3), round(hc, 3), flush=True)
    return o, C


# ─────────────── the game's frame ───────────────


class Frame:
    """Pack metres (x the left, -y forward, z up) to the game's units (x the right, y up, -z forward)."""

    def __init__(self, off):
        self.off = np.asarray(off, dtype=np.float64)

    def p(self, P):
        P = np.asarray(P, dtype=np.float64).reshape(-1, 3)
        return np.stack([-P[:, 0], P[:, 2], P[:, 1]], 1) * S + self.off

    @staticmethod
    def d(D, scale=S):
        D = np.asarray(D, dtype=np.float64).reshape(-1, 3)
        return np.stack([-D[:, 0], D[:, 2], D[:, 1]], 1) * scale


def bone_joint(name):
    if name in ("Head", "neck_01"):
        return "head"
    side = "0" if name.endswith("_l") else "1" if name.endswith("_r") else None
    if side is None:
        return "body"
    if name.startswith("upperarm"):
        return "arm" + side
    if name.startswith("lowerarm"):
        return "elbow" + side
    if name.startswith(("hand", "thumb", "index", "middle", "ring", "pinky")):
        return "hand" + side
    return "body"


# ─────────────── reading the posed meshes ───────────────


SEAT_TOP = None  # (the seat's height and the hips' place, pack frame, once the player sits: see `evaluated`)


def evaluated(o):
    """The posed mesh's vertices (pack frame), normals, loops' uvs and vertices, triangles (as loops)."""
    dg = bpy.context.evaluated_depsgraph_get()
    e = o.evaluated_get(dg)
    me = e.to_mesh()
    mw = o.matrix_world
    n = len(me.vertices)
    co = np.empty(n * 3)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    co = co @ np.array(mw.to_3x3()).T + np.array(mw.translation)
    no = np.empty(n * 3)
    me.vertices.foreach_get("normal", no)
    no = no.reshape(-1, 3) @ np.array(mw.to_3x3()).T
    no /= np.maximum(np.linalg.norm(no, axis=1, keepdims=True), 1e-9)
    if SEAT_TOP and o.get("role") in ("suit", "body"):
        # (Nothing through the chair's seat: what the hips' bend drags below it, the jacket's skirt and the seat of
        # the trousers, is pressed up flat onto it, where the chair hides it.)
        top, hy = SEAT_TOP
        under = (co[:, 2] < top) & (co[:, 1] > hy - 0.38) & (co[:, 1] < hy + 0.3) & (np.abs(co[:, 0]) < 0.3)
        co[under, 2] = top
    me.calc_loop_triangles()
    nl = len(me.loops)
    luv = np.zeros((nl, 2))
    if me.uv_layers.active:
        t = np.empty(nl * 2)
        me.uv_layers.active.data.foreach_get("uv", t)
        luv = t.reshape(-1, 2)
    lv = np.empty(nl, dtype=np.int64)
    me.loops.foreach_get("vertex_index", lv)
    tris = np.empty(len(me.loop_triangles) * 3, dtype=np.int64)
    me.loop_triangles.foreach_get("loops", tris)
    e.to_mesh_clear()
    return co, no, luv, lv, tris.reshape(-1, 3)


def weights_of(o):
    """Each vertex's weight per game joint, and per named group (lipU, lipL)."""
    groups = {g.index: g.name for g in o.vertex_groups}
    nv = len(o.data.vertices)
    W = np.zeros((nv, len(BONES)))
    extra = {"lipU": np.zeros(nv), "lipL": np.zeros(nv), "Head": np.zeros(nv)}
    for v in o.data.vertices:
        for g in v.groups:
            name = groups.get(g.group)
            if name is None:
                continue
            if name in extra:
                extra[name][v.index] += g.weight
                if name != "Head":
                    continue
            W[v.index, BONES.index(bone_joint(name))] += g.weight
    W[W.sum(1) < 1e-6, 0] = 1
    return W, extra


# ─────────────── the faces' morphs ───────────────


class Face:
    """What the faces' morphs need, measured on the posed head: each eye's middle, size and the opening of its lids
    (the elevations of the upper and lower lids' edges, by the angle across), the mouth, the brows, the jaw's hinge."""

    def __init__(self, eyes_P, skin_P, brows_P, mouth, mouth_w):
        self.eyes = []
        for s in (1, -1):
            pts = eyes_P[eyes_P[:, 0] * s > 0]
            c, r = fit_sphere(pts)
            rel = skin_P - c
            d = np.linalg.norm(rel, axis=1)
            fwd = -rel[:, 1]
            near = (d < r * 1.4) & (fwd > 0.45 * d)
            phi = np.arctan2(rel[near, 2], fwd[near])
            lam = np.arctan2(rel[near, 0] * s, fwd[near])
            bins = np.linspace(-1.1, 1.1, 23)
            up, lo = np.full(len(bins), np.nan), np.full(len(bins), np.nan)
            for k, b0 in enumerate(bins):
                # The opening: the widest gap between the skin's elevations seen across this angle.
                ph = np.sort(phi[(np.abs(lam - b0) < 0.13) & (np.abs(phi) < 0.9)])
                if len(ph) < 2:
                    continue
                g = np.diff(ph)
                j = int(g.argmax())
                if g[j] > 0.15 and ph[j] < 0.35 and ph[j + 1] > -0.35:
                    lo[k], up[k] = ph[j], ph[j + 1]
            # (Where both lids are found and they part, the eye is open; holes inside the opening are filled from
            # either side; outside it nothing moves.)
            ok = ~np.isnan(up) & ~np.isnan(lo)
            idx = np.nonzero(ok)[0]
            if len(idx) >= 2:
                inner = np.arange(idx[0], idx[-1] + 1)
                up[inner] = np.interp(inner, idx, up[idx])
                lo[inner] = np.interp(inner, idx, lo[idx])
                ok[inner] = True
                # (Smoothed along the lid, so that neighbouring bits of a lid turn alike.)
                for arr in (up, lo):
                    sm = arr[inner].copy()
                    for _ in range(2):
                        sm[1:-1] = (sm[:-2] + 2 * sm[1:-1] + sm[2:]) / 4
                    arr[inner] = sm
            self.eyes.append(dict(s=s, c=c, r=r, bins=bins, up=np.where(ok, up, 0), lo=np.where(ok, lo, 0), ok=ok))
            print("eye", s, np.round(c, 4), round(r, 4), "open", np.round(np.where(ok, up - lo, 0), 2), flush=True)
        self.m = np.asarray(mouth, dtype=np.float64)
        self.mw = mouth_w
        self.brow = []
        for s in (1, -1):
            b = brows_P[brows_P[:, 0] * s > 0]
            self.brow.append(dict(s=s, c=b.mean(0), inner=np.abs(b[:, 0]).min(), outer=np.abs(b[:, 0]).max(), z=b[:, 2].mean()))
        self.hinge = self.m + np.array([0, 0.085, 0.035]) * HEAD_SCALE

    def lids(self, P, amount_up, amount_lo, target):
        """The lids turned about each eye's middle: the upper by `amount_up` of its way to `target` (0 the lower lid's
        edge, 1 the upper's), the lower likewise (negative amounts open them wider)."""
        D = np.zeros_like(P)
        for e in self.eyes:
            c, r = e["c"], e["r"]
            rel = P - c
            d = np.linalg.norm(rel, axis=1)
            fwd = -rel[:, 1]
            phi = np.arctan2(rel[:, 2], fwd)
            lam = np.arctan2(rel[:, 0] * e["s"], fwd)
            up = np.interp(lam, e["bins"], e["up"])
            lo = np.interp(lam, e["bins"], e["lo"])
            okw = np.interp(lam, e["bins"], e["ok"].astype(float))
            meet = lo + target * (up - lo)
            mid = (up + lo) / 2
            radial = smoothstep(r * 2.25, r * 1.3, d) * smoothstep(-0.2, 0.3, fwd / np.maximum(d, 1e-9))
            upper = smoothstep(mid - 0.05, mid + 0.05, phi)
            # The upper lid's skin turns with its edge, less the further above it is.
            above = smoothstep(up + 0.55, up + 0.12, phi)
            below = smoothstep(lo - 0.6, lo - 0.15, phi)
            ang = (amount_up * (up - meet) * upper * above - amount_lo * (meet - lo) * (1 - upper) * below) * radial * okw
            ca, sa = np.cos(ang), np.sin(ang)
            y, z = rel[:, 1], rel[:, 2]
            ny, nz = y * ca - z * sa, y * sa + z * ca
            D[:, 1] += ny - y
            D[:, 2] += nz - z
        return D

    def brows(self, P, lift, knit):
        """The brows and the forehead over them: raised (`lift`, metres), and drawn up in the middle (`knit`)."""
        D = np.zeros_like(P)
        h = HEAD_SCALE
        for b, e in zip(self.brow, self.eyes):
            x = P[:, 0] * b["s"]
            on = (x > -0.005) * smoothstep(b["outer"] + 0.025 * h, b["outer"], x)
            fwd = smoothstep(e["c"][1] + 0.03 * h, e["c"][1] - 0.0, P[:, 1])
            z = P[:, 2]
            g = on * fwd * smoothstep(e["c"][2] + e["r"] * 0.8, e["c"][2] + e["r"] * 1.7, z) * smoothstep(b["z"] + 0.05 * h, b["z"] + 0.012 * h, z)
            inner = smoothstep(b["outer"] - 0.004, b["inner"] + 0.004, x)
            D[:, 2] += lift * g + knit * g * (0.0045 * h * inner - 0.0015 * h * (1 - inner))
            D[:, 0] += -b["s"] * knit * g * inner * 0.0022 * h
        return D

    def mouth(self, P, press, smile):
        D = np.zeros_like(P)
        h = HEAD_SCALE
        rel = P - self.m
        fwd = smoothstep(self.m[1] + 0.03 * h, self.m[1] + 0.005 * h, P[:, 1])
        e = (rel[:, 0] / (self.mw * 1.35)) ** 2 + (rel[:, 2] / (0.02 * h)) ** 2
        w = smoothstep(1.0, 0.35, e) * fwd
        D[:, 2] += press * (-rel[:, 2] * 0.4 * w)
        D[:, 1] += press * 0.0016 * h * w
        D[:, 0] += press * (-rel[:, 0] * 0.08 * w)
        corner = np.exp(-(((np.abs(rel[:, 0]) - self.mw * 0.95) / (0.012 * h)) ** 2)) * np.exp(-((rel[:, 2] / (0.016 * h)) ** 2)) * fwd
        cheek = np.exp(-(((np.abs(rel[:, 0]) - self.mw * 1.3) / (0.02 * h)) ** 2)) * np.exp(-(((rel[:, 2] - 0.025 * h) / (0.02 * h)) ** 2)) * fwd
        D[:, 2] += smile * (0.0042 * h * corner + 0.0018 * h * cheek)
        D[:, 0] += smile * np.sign(rel[:, 0]) * 0.0022 * h * corner
        D[:, 1] += smile * 0.0016 * h * corner
        return D

    def jaw(self, P, lipU, lipL, angle):
        """The jaw dropped: what lies below the lips' parting turns about the hinge (the lower lip's own vertices
        always, the upper's never)."""
        h = HEAD_SCALE
        rel = P - self.m
        below = smoothstep(0.003 * h, -0.006 * h, rel[:, 2])
        side = np.clip(below + lipL * (1 - below) - lipU * below, 0, 1)
        lat = smoothstep(0.078 * h, 0.03 * h, np.abs(rel[:, 0]))
        front = smoothstep(self.hinge[1] + 0.02, self.hinge[1] - 0.05 * h, P[:, 1])
        low = smoothstep(-0.12 * h, -0.075 * h, rel[:, 2])
        w = side * lat * front * low
        ang = angle * w
        q = P - self.hinge
        ca, sa = np.cos(ang), np.sin(ang)
        D = np.zeros_like(P)
        D[:, 1] = q[:, 1] * ca - q[:, 2] * sa - q[:, 1]
        D[:, 2] = q[:, 1] * sa + q[:, 2] * ca - q[:, 2]
        # (The lips round a little as they part.)
        D[:, 0] += -rel[:, 0] * 0.12 * w * smoothstep(0.0, self.mw, np.abs(rel[:, 0])) * smoothstep(-0.03 * h, 0.0, rel[:, 2])
        return D

    def morphs(self, P, ex, role):
        """Every face morph's moves for these vertices (pack frame)."""
        out = {}
        if role == "body":
            out["blink"] = self.lids(P, 1.0, 1.0, 0.25)
            out["wide"] = self.lids(P, -0.22, -0.12, 0.25)
        if role in ("body", "eyebrows"):
            out["browsUp"] = self.brows(P, 0.0065 * HEAD_SCALE, 0)
            out["knit"] = self.brows(P, 0, 1.0)
        if role in ("body", "beard"):
            out["press"] = self.mouth(P, 1.0, 0)
            out["smile"] = self.mouth(P, 0, 1.0)
        if role in ("body", "beard", "mouth"):
            out["gasp"] = self.jaw(P, ex["lipU"], ex["lipL"], 0.26)
        return out


def fit_sphere(pts):
    A = np.c_[2 * pts, np.ones(len(pts))]
    f = (pts**2).sum(1)
    c, *_ = np.linalg.lstsq(A, f, rcond=None)
    centre = c[:3]
    r = math.sqrt(c[3] + (centre**2).sum())
    return centre, r


def vertex_normals(P, T):
    """Area-weighted normals, shared by every vertex at one place (so splits by uv show no crease)."""
    a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
    fn = np.cross(b - a, c - a)
    N = np.zeros_like(P)
    for k in range(3):
        np.add.at(N, T[:, k], fn)
    key = np.round(P * 1e5).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    acc = np.zeros((inv.max() + 1, 3))
    np.add.at(acc, inv, N)
    N = acc[inv]
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)


# ─────────────── AO ───────────────


def bake_ao(objs, floor=0.5, reach=0.25):
    scene = bpy.context.scene
    world = bpy.data.worlds.get("sky") or bpy.data.worlds.new("sky")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
    world.light_settings.distance = reach
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = SAMPLES
    scene.cycles.use_denoising = False
    for o in objs:
        for mat in o.data.materials:
            if mat and not mat.use_nodes:
                mat.use_nodes = True
        attrs = o.data.color_attributes
        if "ao" not in attrs:
            attrs.new("ao", "FLOAT_COLOR", "POINT")
        attrs.active_color = attrs["ao"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
    out = {}
    for o in objs:
        a = o.data.color_attributes["ao"]
        v = np.empty(len(a.data) * 4, dtype=np.float32)
        a.data.foreach_get("color", v)
        out[o.name] = floor + (1 - floor) * np.clip(v[0::4], 0, 1)
    return out


# ─────────────── pictures ───────────────


def picture_of(o):
    for mat in o.data.materials:
        if mat and mat.use_nodes:
            for n in mat.node_tree.nodes:
                if n.type == "TEX_IMAGE" and n.image and "Normal" not in n.image.name and "ORM" not in n.image.name and "Rough" not in n.image.name:
                    return n.image.name
    return None


def prim_of(o, seat):
    role = o["role"]
    if role == "body":
        return "skin", f"skin{seat}"
    if role == "eyes":
        return "eyes", f"eye{seat}"
    if role in ("eyebrows", "hair", "beard"):
        img = picture_of(o) or ""
        pic = "hair2" if "Hair_2" in img else "hair1"
        return ("brows" if role == "eyebrows" else role), pic
    if role == "suit":
        return "suit", f"suit{seat}"
    if role == "mouth":
        return "mouth", None
    if role == "hat":
        return "hat", "hat"
    return None, None


def lin(hexc):
    c = np.array([int(hexc[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


HAIR_MEAN = {}


def hair_tint(pic, colour):
    """The multiplier that brings a hair picture's (grey) mean to the seat's hair colour (linear)."""
    if pic not in HAIR_MEAN:
        img = next((i for i in bpy.data.images if ("Hair_2" if pic == "hair2" else "Hair_1") in i.name and "Normal" not in i.name), None)
        a = np.empty(img.size[0] * img.size[1] * 4, dtype=np.float32)
        img.pixels.foreach_get(a)
        a = a.reshape(-1, 4)
        a = a[a[:, 3] > 0.5, :3]
        HAIR_MEAN[pic] = np.median(a, 0)
    return lin(colour) / np.maximum(HAIR_MEAN[pic], 1e-3)


# ─────────────── the file ───────────────


def collect(objs, seat, frame, face, ao, fist, head_joint, hat_origin):
    """Per primitive: positions, normals, uvs, joints and weights, light, triangles and morphs (game frame)."""
    out = {}
    for o in objs:
        prim, pic = prim_of(o, seat)
        if prim is None:
            continue
        co, no, luv, lv, tris = evaluated(o)
        W, ex = weights_of(o)
        light = ao.get(o.name, np.ones(len(co)))
        loops = np.unique(tris)
        keyv = np.stack([lv[loops], np.round(luv[loops, 0] * 8192), np.round(luv[loops, 1] * 8192)], 1)
        _, first, inv = np.unique(keyv, axis=0, return_index=True, return_inverse=True)
        reps = loops[first]
        remap = np.full(len(lv), -1)
        remap[loops] = inv.reshape(-1)
        vi = lv[reps]
        d = out.setdefault(prim, dict(P=[], N=[], U=[], W=[], A=[], T=[], M={}, n=0, pic=pic, rawP=[], ex={"lipU": [], "lipL": []}, fist={}))
        d["T"].append(remap[tris] + d["n"])
        d["rawP"].append(co[vi])
        d["P"].append(frame.p(co[vi]) - (hat_origin if prim == "hat" else 0))
        d["N"].append(Frame.d(no[vi], 1.0))
        d["U"].append(np.stack([luv[reps, 0], 1 - luv[reps, 1]], 1))
        d["W"].append(W[vi])
        d["A"].append(light[vi])
        for k in ("lipU", "lipL"):
            d["ex"][k].append(ex[k][vi])
        # Morphs: the faces' (by fields round the features) and the fists' (the fingers bent), game frame.
        moves = face.morphs(co[vi], {k: ex[k][vi] for k in ex}, o["role"]) if o["role"] in ("body", "eyebrows", "beard", "mouth") else {}
        if o.name in fist:
            fc, fn = fist[o.name]
            for i in (0, 1):
                mine = (W[vi, BONES.index(f"hand{i}")] > 1e-3)[:, None]
                moves[f"fist{i}"] = ("abs", np.where(mine, fc[vi], co[vi]), np.where(mine, fn[vi], no[vi]))
        n = len(vi)
        for k in MORPHS:
            mv = moves.get(k)
            if mv is None:
                arr = (np.zeros((n, 3)), None)
            elif isinstance(mv, tuple):
                arr = (Frame.d(mv[1] - co[vi]), Frame.d(mv[2], 1.0) - Frame.d(no[vi], 1.0))
            else:
                arr = (Frame.d(mv), None)
            d["M"].setdefault(k, []).append(arr)
        d["n"] += n
    for prim, d in out.items():
        for k in ("P", "N", "U", "W", "A", "T", "rawP"):
            d[k] = np.concatenate(d[k])
        for k in ("lipU", "lipL"):
            d["ex"][k] = np.concatenate(d["ex"][k])
        morphs = {}
        base_n = None
        for k, parts in d["M"].items():
            dp = np.concatenate([a for a, _ in parts])
            if np.abs(dp).max() < 1e-5:
                continue
            if all(b is not None for _, b in parts):
                dn = np.concatenate([b for _, b in parts])
            else:
                # (The normals of the moved shape, against the shape's own by the same reckoning.)
                if base_n is None:
                    base_n = vertex_normals(d["P"], d["T"])
                dn = vertex_normals(d["P"] + dp, d["T"]) - base_n
            morphs[k] = (dp, dn)
        d["M"] = morphs
        # Four strongest joints.
        Wm = d["W"]
        order = np.argsort(-Wm, axis=1)[:, :4]
        ww = np.take_along_axis(Wm, order, 1)
        ww /= np.maximum(ww.sum(1, keepdims=True), 1e-9)
        d["J"], d["WW"] = order, ww
    return out


def write_glb(path, prims, extras):
    """POSITION SHORT (its box in the node's extras), NORMAL BYTE, TEXCOORD_0 SHORT ×1/4096, JOINTS_0 UBYTE×4,
    WEIGHTS_0 UBYTE×4, COLOR_0 UBYTE (the baked light, grey); morph targets: POSITION SHORT (×scale in extras),
    NORMAL BYTE."""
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

    def q3(v, scale):
        q = np.zeros((len(v), 4), dtype=np.int16)
        q[:, :3] = np.round(np.clip(v / scale, -1, 1) * 32767).astype(np.int16)
        return q

    def n3(v):
        q = np.zeros((len(v), 4), dtype=np.int8)
        q[:, :3] = np.round(np.clip(v, -1, 1) * 127).astype(np.int8)
        return q

    for name, d in prims.items():
        P = d["P"]
        N = d["N"] / np.maximum(np.linalg.norm(d["N"], axis=1, keepdims=True), 1e-9)
        n = len(P)
        lo, hi = P.min(0), P.max(0)
        span = np.maximum(hi - lo, 1e-6)
        qp = np.zeros((n, 4), dtype=np.int16)
        qp[:, :3] = np.round((P - lo) / span * 65535 - 32768).astype(np.int16)
        quv = np.clip(np.round(d["U"] * 4096), -32768, 32767).astype(np.int16)
        J = d["J"].astype(np.uint8)
        WW = np.round(d["WW"] * 255)
        WW[:, 0] += 255 - WW.sum(1)
        light = np.zeros((n, 4), dtype=np.uint8)
        light[:, :3] = np.round(np.clip(d["A"], 0, 1) * 255)[:, None]
        light[:, 3] = 255
        tri = d["T"].reshape(-1)
        big = n > 65535
        attrs = {
            "POSITION": add(qp.tobytes(), 5122, "VEC3", n, stride=8),
            "NORMAL": add(n3(N).tobytes(), 5120, "VEC3", n, normalized=True, stride=4),
            "TEXCOORD_0": add(quv.tobytes(), 5122, "VEC2", n),
            "JOINTS_0": add(J.tobytes(), 5121, "VEC4", n),
            "WEIGHTS_0": add(np.clip(WW, 0, 255).astype(np.uint8).tobytes(), 5121, "VEC4", n, normalized=True),
            "COLOR_0": add(light.tobytes(), 5121, "VEC4", n, normalized=True),
        }
        targets, names, scales = [], [], []
        for k in MORPHS:
            if k not in d["M"]:
                continue
            dp, dn = d["M"][k]
            sc = float(np.abs(dp).max())
            targets.append({"POSITION": add(q3(dp, sc).tobytes(), 5122, "VEC3", n, stride=8), "NORMAL": add(n3(dn).tobytes(), 5120, "VEC3", n, normalized=True, stride=4)})
            names.append(k)
            scales.append(round(sc, 6))
        ia = add(tri.astype(np.uint32 if big else np.uint16).tobytes(), 5125 if big else 5123, "SCALAR", len(tri), target=34963)
        prim = {"attributes": attrs, "indices": ia}
        if targets:
            prim["targets"] = targets
        meshes.append({"name": name, "primitives": [prim], **({"extras": {"targetNames": names}} if names else {})})
        ex = {"lo": lo.tolist(), "hi": hi.tolist(), "picture": d["pic"], "morphs": names, "scales": scales}
        if "tint" in d:
            ex["tint"] = [round(float(x), 4) for x in d["tint"]]
        if d.get("relief"):
            ex["relief"] = d["relief"]
        nodes.append({"name": name, "mesh": len(meshes) - 1, "extras": ex})
    while len(blob) % 4:
        blob += b"\0"
    doc = {
        "asset": {"version": "2.0", "generator": "tools/blender/rroulette/people.py", "extras": extras},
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


# ─────────────── one player ───────────────


def one(packs, work, out, seat_no):
    import suit as SU

    global SEAT_TOP
    SEAT_TOP = None
    reset()
    seat = SEATS[seat_no]
    arm, meshes = gather(packs, seat)
    body = next(o for o in meshes if o["role"] == "body")
    mk = SU.marks(arm)
    garm = SU.garment(body, mk, seat_no)
    garm["role"] = "suit"
    meshes.append(garm)
    m, mw = lips(body)
    meshes.append(cavity(m, mw))
    for o in meshes:
        if o.parent is not arm:
            mw_ = o.matrix_world.copy()
            o.parent = arm
            o.matrix_world = mw_
        if not any(md.type == "ARMATURE" for md in o.modifiers):
            md = o.modifiers.new("arm", "ARMATURE")
            md.object = arm
    keep_head(body)
    hands = curls(arm)
    set_hands(arm, hands["rest"])
    sit(arm)
    # The seat's height from where the posed suit rests on it; then the shins down to the floor.
    co = evaluated(garm)[0]
    hip = arm.matrix_world @ arm.pose.bones["pelvis"].head
    # (Under the buttocks and thighs, not the middle: the crotch of the women's body hangs lower when seated.)
    seatband = co[(np.abs(co[:, 0]) > 0.05) & (np.abs(co[:, 0]) < 0.2) & (co[:, 1] > hip.y - 0.3) & (co[:, 1] < hip.y + 0.1) & (co[:, 2] < hip.z)]
    contact = float(np.percentile(seatband[:, 2], 1))
    back = co[(np.abs(co[:, 0]) < 0.18) & (co[:, 2] < contact + 0.15)][:, 1].max()
    print("sat", round(float(contact), 4), round(float(back), 4), "hip", [round(x, 4) for x in hip], "lowest", co[co[:, 2].argmin()].round(3).tolist(), "seatband", len(seatband), flush=True)
    shins(arm, contact)
    SEAT_TOP = (contact, hip.y)
    frame = Frame([0, SEAT_Y - S * contact, BACK_Z - S * back])
    # The face's measures, posed.
    eyes = next(o for o in meshes if o["role"] == "eyes")
    brows = next(o for o in meshes if o["role"] == "eyebrows")
    skinP = evaluated(body)[0]
    browP = evaluated(brows)[0]
    _, lipw = weights_of(body)
    seam = skinP[(lipw["lipU"] + lipw["lipL"]) > 0.5]
    m_posed = seam.mean(0)
    face = Face(evaluated(eyes)[0], skinP, browP, m_posed, float(np.abs(seam[:, 0] - m_posed[0]).max()))
    # The hat, fitted to the posed head and hair.
    headpts = [skinP[skinP[:, 2] > face.eyes[0]["c"][2] - 0.02]]
    for o in meshes:
        if o["role"] == "hair":
            headpts.append(evaluated(o)[0])
    hat_o, hat_C = hat(np.concatenate(headpts), float(browP[:, 2].mean()), face.eyes[0])
    # Joints and each arm's rest, in the game's frame.
    pb = arm.pose.bones
    at = lambda b: np.array(arm.matrix_world @ pb[b].head)
    head_joint = frame.p(at("neck_01"))[0]
    joints = {"body": [0.0, 0.0, 0.0], "head": head_joint.round(4).tolist()}
    arms = []
    for i, l in enumerate(("l", "r")):
        sh, el, wr = frame.p(at(f"upperarm_{l}"))[0], frame.p(at(f"lowerarm_{l}"))[0], frame.p(at(f"hand_{l}"))[0]
        knuckle = frame.p(np.mean([at(f"{f}_01_{l}") for f in ("index", "middle", "ring", "pinky")], 0))[0]
        fwd = knuckle - wr
        fwd /= np.linalg.norm(fwd)
        joints.update({f"arm{i}": sh.round(4).tolist(), f"elbow{i}": el.round(4).tolist(), f"hand{i}": wr.round(4).tolist()})
        arms.append(dict(forward=fwd.round(4).tolist()))
    # (The back of each hand: away from where the fingers close.)
    tips = {l: np.mean([at(f"{f}_03_{l}") for f in FINGERS], 0) for l in ("l", "r")}
    set_hands(arm, hands["fist"])
    for i, l in enumerate(("l", "r")):
        closed = np.mean([at(f"{f}_03_{l}") for f in FINGERS], 0)
        f = np.array(arms[i]["forward"])
        b = -Frame.d(closed - tips[l], 1.0)[0]
        b -= f * b.dot(f)
        arms[i]["back"] = (b / np.linalg.norm(b)).round(4).tolist()
        grip = np.mean([at(f"{fg}_0{j}_{l}") for fg in FINGERS for j in (1, 2, 3)], 0)
        arms[i]["grip"] = (frame.p(grip)[0] - np.array(joints[f"hand{i}"])).round(4).tolist()
    set_hands(arm, hands["rest"])
    # The right temple: the head's side at the eyes' height, a little behind them.
    e = face.eyes[1]["c"] if face.eyes[1]["s"] < 0 else face.eyes[0]["c"]
    band = skinP[(np.abs(skinP[:, 2] - e[2] - 0.012) < 0.012) & (np.abs(skinP[:, 1] - e[1] - 0.04) < 0.015)]
    side = band[band[:, 0].argmin()]
    temple = frame.p(side)[0]
    hat_origin = frame.p(np.array(hat_C))[0]
    extras = {
        "bones": BONES, "joints": joints, "arms": arms, "temple": temple.round(4).tolist(),
        "hat": (hat_origin - head_joint).round(4).tolist(), "scale": S, "headScale": HEAD_SCALE,
        "eyes": [frame.p(x["c"])[0].round(4).tolist() for x in face.eyes],
    }
    print("seat", seat_no, json.dumps(extras), flush=True)
    meshes.append(hat_o)
    for lod in ("", "l"):
        objs = []
        for o in meshes:
            c = o.copy()
            c.data = o.data.copy()
            c["role"] = o["role"]
            bpy.context.scene.collection.objects.link(c)
            objs.append(c)
        for c in objs:
            bpy.context.view_layer.objects.active = c
            if lod == "":
                if c["role"] in ("mouth",):
                    continue
                md = c.modifiers.new("sub", "SUBSURF")
                md.levels = 1
                md.render_levels = 1
                md.uv_smooth = "PRESERVE_BOUNDARIES"
                bpy.ops.object.modifier_move_to_index(modifier=md.name, index=0)
                bpy.ops.object.modifier_apply(modifier=md.name)
            elif c["role"] in ("suit", "hair") and len(c.data.polygons) > 1500:
                md = c.modifiers.new("thin", "DECIMATE")
                md.ratio = 0.45 if c["role"] == "suit" else 0.6
                md.use_collapse_triangulate = True
                bpy.ops.object.modifier_move_to_index(modifier=md.name, index=0)
                bpy.ops.object.modifier_apply(modifier=md.name)
        # Fists: the hands' vertices with the fingers bent, in the posed frame.
        set_hands(arm, hands["fist"])
        fist = {c.name: evaluated(c)[:2] for c in objs if c["role"] == "body"}
        set_hands(arm, hands["rest"])
        # (Only this version's copies in the light's way: the originals stand at the same places.)
        for o in meshes:
            o.hide_render = True
        ao = bake_ao(objs)
        for o in meshes:
            o.hide_render = False
        prims = collect(objs, seat_no, frame, face, ao, fist, head_joint, hat_origin)
        for name, d in prims.items():
            if d["pic"] in ("hair1", "hair2"):
                colour = seat["hairc"]
                if name == "brows":
                    colour = "#" + "".join(f"{int(int(seat['hairc'][i:i + 2], 16) * 0.85):02x}" for i in (1, 3, 5))
                d["tint"] = hair_tint(d["pic"], colour)
            # (The picture's relief, pictures.py's: the skin's is the man's or the woman's.)
            d["relief"] = {"skin": "skinf_n" if seat["female"] else "skinm_n", "eyes": None, "mouth": None}.get(name, d["pic"] and d["pic"] + "_n")
            if name == "hat":
                d["J"][:] = 0
                d["WW"][:] = 0
                d["WW"][:, 0] = 1
        size = write_glb(os.path.join(out, f"p{seat_no}{lod}.glb"), prims, extras)
        print("DONE", seat_no, lod or "rich", {k: len(d["T"]) for k, d in prims.items()}, sum(len(d["T"]) for d in prims.values()), size, flush=True)
        for c in objs:
            bpy.data.objects.remove(c)


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:]
    packs, work, out = argv[:3]
    os.makedirs(out, exist_ok=True)
    for s in [int(a) for a in argv[3:]] or range(len(SEATS)):
        one(packs, work, out, s)
