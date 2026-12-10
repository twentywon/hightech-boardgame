"""
강 건너기's people from artist-made models (see README.md here): Quaternius' CC0 Universal Base Characters (the body,
head, eyes, brows, hair, beard) in his Modular Character Outfits - Fantasy (the peasant's: the man's shirt, vest,
trousers and shoes; the woman's blouse, bodice, skirt and boots), dressed and written as 시대 전쟁's people are (its
`assets/people.py` does the work: this file says who is who). The farmer in the pack's own colours under a straw hat
with a band; a husband with his shirt and sleeves dyed in his family's colour; a wife in the woman's outfit, her
blouse and her whole dress dyed the same (tex.py dyes the pictures, one per family: `peasant<k>`, `peasantF<k>`; where
her dress lies in the picture `STAGE=uvmask` finds first).

    blender -b --python people.py -- <packs dir> <work dir (tex.py's PNGs)> <out dir>

writes <out dir>/farmer.glb, husband.glb, wife.glb (lit, ~14k triangles, each part a primitive named after its picture
("tex:peasant" or "tex:peasantF", which the game takes in the family's variant) or a game paint ("straw", "band")) and, for the
processor's drawing, farmerl.glb, husband<k>l.glb and wife<k>l.glb (~4k triangles, the family's picture's colours in
the vertices). `RIVER_PEOPLE` limits it to some (e.g. "wife"); `AO_SAMPLES` sets Cycles' samples.
"""
import math, os, sys

import numpy as np
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "erawar", "assets"))
import people as P  # noqa: E402  (its argv: <packs dir> <work dir> <out dir>, the same as ours)

FAMILIES = 4
# The game's frame at the figures' size: the man's 1.81 m stands 2.0 (the river's people are about two tall).
P.SCALE = 2.0 / 1.81
RICH, LO = 14000, 4200
FEMALE = os.path.join(P.UBC, "Base Characters", "Godot - UE", "Superhero_Female_FullBody.gltf")
MALE = P.BODY

# Who is who. `tex` the picture the peasant's clothes wear ("peasant" and the wives' "peasantF" are dyed per family).
DRESS = {
    "farmer": dict(hands=("rest", "rest"), body=MALE, outfit="Male_Peasant", tex="farmer", hair="Hair_Buzzed", hairTint=(0.36, 0.3, 0.24), beard=True, extras=["strawhat"]),
    "husband": dict(hands=("rest", "rest"), body=MALE, outfit="Male_Peasant", tex="peasant", hair="Hair_SimpleParted", hairTint=(0.24, 0.15, 0.08), beard=False, extras=[]),
    "wife": dict(hands=("rest", "rest"), body=FEMALE, outfit="Female_Peasant", tex="peasantF", hair="Hair_Buns", hairTint=(0.3, 0.17, 0.08), beard=False, extras=[]),
}


def tex_key(img, dress):
    """The packs' pictures to the game's (tex.py makes them)."""
    if img is None:
        return None
    n = img.split(".")[0]
    if n.startswith("T_Superhero_Male"):
        return "skin"
    if n.startswith("T_Superhero_Female"):
        return "skinF"
    if n.startswith("T_Regular_Male"):
        return "hands"
    if n.startswith("T_Regular_Female"):
        return "handsF"
    if n.startswith("T_Hair_1"):
        return "hair1"
    if n.startswith("T_Hair_2"):
        return "hair2"
    if n.startswith("T_Eye"):
        return "eye"
    if n.startswith("T_Peasant"):
        return dress["tex"]
    return None


P.tex_key = tex_key
P.TEAM = ()


def strawhat(arm):
    """A wide straw hat: a round crown with a dent, a broad brim drooping a little at its edge, a red band."""
    hb = P.head_frame(arm)
    hx, hy, hz = hb.x, hb.y + 0.014, hb.z + 0.058
    on_head = lambda co: [("Head", 1.0)]
    out = []
    crown = [(0.118, hz + 0.105), (0.122, hz + 0.15), (0.118, hz + 0.2), (0.105, hz + 0.235), (0.07, hz + 0.252), (0.03, hz + 0.246), (0.0, hz + 0.24)]
    V, F = P.lathe_shape(crown, 40, hx, hy, 1.0, 1.08)
    out.append(P.new_mesh("crown", V, F, on_head, "straw"))
    # The brim: rings from the crown's foot out, falling toward the edge, its rim rolled under; both faces.
    V, F = [], []
    n = 64
    rings = [(0.118, 0.0), (0.15, -0.004), (0.19, -0.012), (0.23, -0.026), (0.255, -0.04), (0.262, -0.05)]
    for r, dz in rings:
        for i in range(n):
            a = 2 * math.pi * i / n
            wob = 1 + 0.015 * math.sin(a * 3 + 0.7)
            V.append((hx + r * wob * math.cos(a), hy + r * wob * 1.06 * math.sin(a), hz + 0.112 + dz))
    m = len(V)
    for r, dz in rings:
        for i in range(n):
            a = 2 * math.pi * i / n
            wob = 1 + 0.015 * math.sin(a * 3 + 0.7)
            V.append((hx + r * wob * math.cos(a), hy + r * wob * 1.06 * math.sin(a), hz + 0.104 + dz))
    for j in range(len(rings) - 1):
        for i in range(n):
            a, b = j * n + i, j * n + (i + 1) % n
            F.append((a, b, b + n, a + n))
            F.append((m + a + n, m + b + n, m + b, m + a))
    last = (len(rings) - 1) * n
    for i in range(n):
        a, b = last + i, last + (i + 1) % n
        F.append((a, a + m, b + m, b))
    out.append(P.new_mesh("brim", V, F, on_head, "straw", recalc=False))
    V, F = P.ring_shape([(hz + 0.112, hx, hy, 0.1205, 0.1305, 0), (hz + 0.15, hx, hy, 0.1245, 0.1345, 0)], 40)
    out.append(P.new_mesh("band", V, F, on_head, "band"))
    for o in out:
        o.parent = arm
    return out


def keep_upper(o):
    """Of the body under clothes, the head, the neck and the top of the chest (seen through an open collar from the
    table's height, where 시대 전쟁's lane keeps only the head and neck); the rest is hidden."""
    import bmesh

    groups = {g.index: g.name for g in o.vertex_groups}
    keep = np.zeros(len(o.data.vertices), dtype=bool)
    for v in o.data.vertices:
        w = sum(g.weight for g in v.groups if groups.get(g.group) in ("Head", "neck_01", "spine_03"))
        keep[v.index] = w > 0.3 and v.co.z > 1.3 and abs(v.co.x) < 0.14
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.verts.ensure_lookup_table()
    gone = [f for f in bm.faces if not all(keep[v.index] for v in f.verts)]
    bmesh.ops.delete(bm, geom=gone, context="FACES")
    bm.to_mesh(o.data)
    bm.free()


def one(name):
    P.reset()
    dress = dict(DRESS[name])
    P.BODY = dress["body"]
    arm, meshes = P.gather_model(dress)
    P.curl_hands(arm, dress["hands"])
    P.pose_arms(arm)
    P.apply_pose(meshes)
    for o in meshes:
        if o.name.startswith("SuperHero") or o.name.startswith("Superhero"):
            keep_upper(o)
    meshes = [o for o in meshes if len(o.data.polygons)]
    if "strawhat" in dress["extras"]:
        meshes += strawhat(arm)
    joints = P.joints_of(arm)
    if os.environ.get("STAGE") == "uvmask":
        dress_uvs(name, meshes)
        return
    if os.environ.get("STAGE") == "preview":
        preview(name, meshes)
        return
    for lod, budget in (("", RICH), ("l", LO)):
        objs = []
        for o in meshes:
            c = o.copy()
            c.data = o.data.copy()
            bpy.context.scene.collection.objects.link(c)
            objs.append(c)
        P.decimate(objs, budget)
        ao = P.bake_ao(objs, floor=0.55, reach=0.24)
        base = dress["tex"]
        variants = [None] if not base.startswith("peasant") else (list(range(FAMILIES)) if lod else [0])
        for k in variants:
            d = dict(dress)
            if k is not None:
                d["tex"] = f"{base}{k}"
            prims = P.collect(objs, arm, d, ao, lod)
            if k is not None:
                # (One shape for every family: the game puts on the family's picture.)
                prims[f"tex:{base}"] = prims.pop(f"tex:{base}{k}")
                prims[f"tex:{base}"]["family"] = True
            stem = f"{name}{k if (k is not None and lod) else ''}{lod}"
            tris = sum(len(p["T"]) for p in prims.values())
            size = P.write_glb(os.path.join(P.OUT, stem + ".glb"), prims, {"bones": P.BONES, "joints": joints, "kind": name, "hairTint": list(dress["hairTint"])})
            print("DONE", stem, tris, "triangles", size, "bytes", flush=True)
        for c in objs:
            bpy.data.objects.remove(c)


def dress_uvs(name, meshes, low=0.42, high=1.38):
    """Where the woman's dress (her bodice and skirt, from below the bust to the shins) lies in the peasant's picture:
    its triangles' uvs, for tex.py to dye there too (`<work>/<name>-dress.json`)."""
    import json

    tris = []
    for o in meshes:
        me = o.data
        if not me.uv_layers:
            continue
        pictures = []
        for slot in o.material_slots:
            m = slot.material
            img = next((n.image.name for n in (m.node_tree.nodes if m and m.use_nodes else []) if n.type == "TEX_IMAGE" and n.image), "")
            pictures.append(img)
        me.calc_loop_triangles()
        uv = me.uv_layers.active.data
        mw = o.matrix_world
        for t in me.loop_triangles:
            if not pictures or not pictures[t.material_index].startswith("T_Peasant"):
                continue
            z = sum((mw @ me.vertices[v].co).z for v in t.vertices) / 3
            if low < z < high:
                tris.append([[uv[l].uv[0], uv[l].uv[1]] for l in t.loops])
    with open(os.path.join(P.WORK, f"{name}-dress.json"), "w") as f:
        json.dump(tris, f)
    print("DRESS", name, len(tris), "triangles", flush=True)


def preview(name, meshes):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 700, 1000
    world = bpy.data.worlds.new("sky")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.72, 0.85, 1)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.lens = 55
    scene.collection.objects.link(cam)
    cam.location = (1.1, -3.6, 1.25)
    from mathutils import Vector
    cam.rotation_euler = (Vector((0, 0, 0.95)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3.5
    sun.rotation_euler = (math.radians(50), 0, math.radians(30))
    scene.collection.objects.link(sun)
    for o in meshes:
        for m in o.data.materials:
            if m and m.name.startswith("paint:"):
                m.use_nodes = True
                m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.8, 0.65, 0.3, 1) if "straw" in m.name else (0.6, 0.1, 0.05, 1)
    scene.render.filepath = os.path.join(P.WORK, f"preview-{name}.png")
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    os.makedirs(P.OUT, exist_ok=True)
    only = os.environ.get("RIVER_PEOPLE")
    for name in only.split(",") if only else DRESS:
        one(name)
