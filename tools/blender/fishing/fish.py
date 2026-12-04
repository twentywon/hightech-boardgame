"""
낚시's catches made in Blender (see README.md here): every kind of fish of the lake and the sea modelled from its
own profiles (fishlib.py) with its own fins (kinds.py), its pictures worked out texel by texel (paint.py), Cycles'
ambient occlusion baked onto them, and written as the game's GLBs.

    blender -b -t 2 --python-exit-code 1 -P fish.py -- <out dir> <work dir> [kind keys...]

writes <out dir>/<key>.glb (the full shape), <out dir>/<key>l.glb (a light copy for where the processor draws) and
<work dir>/tex/<key>.png (colour; the fins' see-through in its alpha), <key>_n.png (relief), <key>_m.png (AO in red,
roughness in green, metal in blue); `webp.py` here makes the game's WebPs of them. `FISH_TEX` sets the pictures' size
(2048), `AO_SAMPLES` the shade's samples (32), `PREVIEW=1` renders a Cycles picture of each into <work dir>.
"""
import math, os, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fishlib import TOTAL, Body, Mesh, body_mesh, sheet, tube, eyeball, shelf_pack, skin_weights, write_glb, pchip, norm, sstep, hexc  # noqa: E402
from paint import paint_body, paint_fin, paint_eye, relief  # noqa: E402
from kinds import KINDS  # noqa: E402

try:
    import bpy
except ImportError:  # (the pictures alone can be worked out outside Blender, without the shade)
    bpy = None

ARGV = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
OUT = ARGV[0] if ARGV else "/tmp/fish-out"
WORK = ARGV[1] if len(ARGV) > 1 else "/tmp/fish-work"
WHICH = ARGV[2:] or list(KINDS)
TEX = int(os.environ.get("FISH_TEX", "2048"))
AO_SAMPLES = int(os.environ.get("AO_SAMPLES", "32"))
# The joints along the body: eight, from the mouth to the tail's base (the last carries the tail fin).
NJ = 8
# The pictures' layout: the +z side of the body, the -z side, then the fins, eyes and barbels in the strip below.
RECT_R = (0.0, 0.0, 1.0, 0.355)
RECT_L = (0.0, 0.36, 1.0, 0.715)
STRIP = (0.0, 0.722, 1.0, 1.0)
# Detail: the full shape's rings along and round the body and its fins' steps, and the light copy's.
FULL = {"m": 170, "n": 76, "na": 44, "nr": 14, "eye": (18, 28), "tube": 10}
LIGHT = {"m": 64, "n": 28, "na": 16, "nr": 6, "eye": (8, 12), "tube": 6}


# ─────────────── fins from the specs ───────────────


def side_point(body, s, yfrac, side=1):
    """The point on the body's side at s and height y (in body lengths), and the outward direction there."""
    L = body.L
    top, bot, w = body.prof(np.array([s]))
    y = yfrac * L
    R = top[0] if y >= 0 else bot[0]
    c = np.clip(abs(y) / max(R, 1e-6), 0, 0.999) ** (body.p / 2)
    th = math.acos(c) if y >= 0 else math.pi - math.acos(c)
    x, yy, z, ny, nz = body.ring(np.array([s]), np.array([th]))
    p = np.array([x[0], yy[0], z[0] * side])
    n = np.array([0.0, ny[0], nz[0] * side])
    return p, n


def curve(edge, na, cols):
    """An edge list [(a, c1, c2, ...)] interpolated at na places of a in [0, 1]: one array per column."""
    e = np.array(edge, float)
    a = np.linspace(0, 1, na)
    return a, [pchip(e[:, 0], e[:, k], a) for k in cols]


def fins_of(spec, body, na):
    """Every fin as (key, B, E, paint, mirrored?) — B its base, E its edge, na points each (game frame)."""
    L = body.L
    out = []
    for f in spec["fins"]:
        t = f["t"]
        key = f.get("key", t)
        if t in ("dorsal", "anal"):
            a, (dx, h) = curve(f["edge"], na, (1, 2))
            s = f["s0"] + (f["s1"] - f["s0"]) * a
            top, bot, w = body.prof(s)
            inset = f.get("inset", 0.012) * L
            up = 1 if t == "dorsal" else -1
            by = top - inset if up > 0 else -bot + inset
            B = np.stack([-s * L, by, 0 * s], -1)
            E = np.stack([-s * L - dx * L, by + up * h * L, 0 * s], -1)
            out.append((key, B, E, f, False))
        elif t == "caudal":
            a, (dx, ey) = curve(f["edge"], na, (1, 2))
            sb = f.get("s", 0.975)
            top, bot, w = body.prof(np.array([sb]))
            inset = f.get("inset", 0.006) * L
            by = (top[0] - inset) + (-bot[0] + inset - top[0] + inset) * a
            B = np.stack([np.full(na, -sb * L), by, 0 * a], -1)
            E = np.stack([-L - dx * L, ey * L, 0 * a], -1)
            out.append((key, B, E, f, False))
        elif t == "fluke":
            a, (dx, ez) = curve(f["edge"], na, (1, 2))
            sb = f.get("s", 0.97)
            top, bot, w = body.prof(np.array([sb]))
            yc = (top[0] - bot[0]) / 2
            bz = (-w[0] * 0.8) + (1.6 * w[0]) * a
            B = np.stack([np.full(na, -sb * L), np.full(na, yc), bz], -1)
            E = np.stack([-L - dx * L, np.full(na, yc) + f.get("lift", 0.0) * L, ez * L], -1)
            out.append((key, B, E, f, False))
        elif t == "pair":
            a, (al, ou) = curve(f["edge"], na, (1, 2))
            for side in (1, -1):
                Bs, Es = [], []
                dip = f.get("dip", 0.6)
                e2 = np.array([0.0, -math.sin(dip), math.cos(dip) * side])
                e1 = np.array([-math.cos(f.get("tilt", 0.0)), math.sin(f.get("tilt", 0.0)), 0.0])
                for k in range(na):
                    p, n = side_point(body, f["s"] + f["len"] * a[k], f["y"] + f.get("slope", 0.0) * a[k], side)
                    p = p - n * f.get("inset", 0.006) * L
                    Bs.append(p)
                    Es.append(p + al[k] * L * e1 + ou[k] * L * e2)
                out.append((key, np.array(Bs), np.array(Es), f, side < 0))
        elif t == "finlets":
            n = f["count"]
            for k in range(n):
                s0 = f["s0"] + (f["s1"] - f["s0"]) * k / n
                s1 = s0 + (f["s1"] - f["s0"]) / n * 0.8
                sub = {"t": "dorsal" if f["where"] == "top" else "anal", "s0": s0, "s1": s1, "edge": [(0, 0.012, f["h"]), (0.6, 0.02, f["h"] * 0.6), (1, 0.012, 0.004)], "inset": 0.006}
                for item in fins_of({"fins": [sub]}, body, max(6, na // 4)):
                    out.append((key, item[1], item[2], f, False))
    return out


def extras_of(spec, body):
    """The barbels and the bill: tubes (key, path, r0, r1), mirrored where they come in pairs."""
    L = body.L
    out = []
    for f in spec.get("tubes", []):
        path = np.array(f["path"], float) * L
        if f.get("pair", True):
            for side in (1, -1):
                q = path.copy()
                q[:, 2] *= side
                out.append((f.get("key", "barbel"), q, f["r0"] * L, f["r1"] * L, f))
        else:
            out.append((f.get("key", "bill"), path, f["r0"] * L, f["r1"] * L, f))
    return out


def eyes_of(spec, body):
    """The eyes: (centre, axis, radius) each; on both sides, or both on the +z side (a flatfish's)."""
    L = body.L
    out = []
    for e in spec["eyes"]:
        sides = e.get("sides", (1, -1))
        for side in sides:
            p, n = side_point(body, e["s"], e["y"], side)
            axis = norm(n + np.array([e.get("fwd", 0.15), e.get("up", 0.0), 0.0]))
            r = e["r"] * L
            out.append((p - n * r * e.get("sink", 0.45), axis, r))
    return out


# ─────────────── the shape ───────────────


def build_mesh(spec, body, detail, layout):
    mesh = Mesh()
    body_mesh(mesh, body, RECT_R, RECT_L, detail["m"], detail["n"])
    for key, B, E, f, mirror in fins_of(spec, body, detail["na"]):
        nr = detail["nr"] if f["t"] != "finlets" else max(4, detail["nr"] // 2)
        if len(B) != detail["na"]:
            a0 = np.linspace(0, 1, len(B))
            a1 = np.linspace(0, 1, max(6, detail["na"] // 4))
            B = np.stack([np.interp(a1, a0, B[:, k]) for k in range(3)], -1)
            E = np.stack([np.interp(a1, a0, E[:, k]) for k in range(3)], -1)
        sheet(mesh, B, E, layout[key], len(B), nr, ripple=f.get("ripple", 0.0025) * body.L, rays=f.get("rays", 12) // 2, cup=f.get("cup", 0.0) * body.L, flip=mirror)
    for key, path, r0, r1, f in extras_of(spec, body):
        k = len(path)
        a0 = np.linspace(0, 1, k)
        a1 = np.linspace(0, 1, 12 if detail is FULL else 5)
        q = np.stack([pchip(a0, path[:, c], a1) for c in range(3)], -1)
        tube(mesh, q, r0, r1, layout[key], n=detail["tube"])
    for centre, axis, r in eyes_of(spec, body):
        eyeball(mesh, centre, axis, r, layout["eye"], *detail["eye"])
    return mesh.done()


def vertex_normals(V, T):
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    N = np.zeros_like(V)
    for k in range(3):
        np.add.at(N, T[:, k], fn)
    return norm(N)


def split(V, T, UV, N):
    """One vertex per (vertex, uv) corner: positions, normals, uvs, the source vertex, and the triangles."""
    corners = T.reshape(-1)
    uvc = UV.reshape(-1, 2)
    key = np.stack([corners, np.round(uvc[:, 0] * 65536).astype(np.int64), np.round(uvc[:, 1] * 65536).astype(np.int64)], 1)
    uniq, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    vi = corners[first]
    return V[vi], N[vi], uvc[first], vi, inv.reshape(-1, 3)


def layout_for(spec, body, detail):
    """The strip's rects: one per fin key (pairs and finlets share theirs), the barbels', the bill's and the eye's."""
    sizes, keys = [], []
    seen = {}
    for key, B, E, f, mirror in fins_of(spec, body, 24):
        mid = (B + E) / 2
        w = np.sum(np.linalg.norm(np.diff(mid, axis=0), axis=1))
        h = np.mean(np.linalg.norm(E - B, axis=1))
        if key in seen:
            continue
        seen[key] = True
        keys.append(key)
        sizes.append((max(w, 0.02), max(h, 0.02)))
    for key, path, r0, r1, f in extras_of(spec, body):
        if key in seen:
            continue
        seen[key] = True
        keys.append(key)
        ln = np.sum(np.linalg.norm(np.diff(path, axis=0), axis=1))
        sizes.append((max(2 * math.pi * r0, 0.01), max(ln, 0.02)))
    er = max(e[2] for e in eyes_of(spec, body))
    keys.append("eye")
    sizes.append((max(er * 4, 0.03), max(er * 4, 0.03)))
    rects = shelf_pack(sizes, STRIP, 6 / TEX)
    lay = {keys[i]: rects[i] for i in range(len(keys))}
    return lay


# ─────────────── the pictures ───────────────


def texel_grid(rect, size=TEX):
    u0, v0, u1, v1 = rect
    c0, c1 = int(round(u0 * size)), int(round(u1 * size))
    r0, r1 = int(round(v0 * size)), int(round(v1 * size))
    cs = (np.arange(c0, c1) + 0.5) / size
    rs = (np.arange(r0, r1) + 0.5) / size
    U, Vv = np.meshgrid((cs - u0) / (u1 - u0), (rs - v0) / (v1 - v0))
    return (slice(r0, r1), slice(c0, c1)), U, Vv


def paint_all(spec, body, layout):
    """The whole picture: colour + alpha, relief normal, AO slot, roughness, metal; and the mask of texels painted."""
    col = np.zeros((TEX, TEX, 3))
    alpha = np.zeros((TEX, TEX))
    nrm = np.zeros((TEX, TEX, 3))
    nrm[..., 2] = 1
    rough = np.full((TEX, TEX), 0.5)
    metal = np.zeros((TEX, TEX))
    mask = np.zeros((TEX, TEX), bool)
    t0 = time.time()
    for rect, side in ((RECT_R, 1), (RECT_L, -1)):
        sl, U, Vv = texel_grid(rect)
        s = np.clip(U, 0.0015, 1)
        th = Vv * math.pi if side > 0 else 2 * math.pi - Vv * math.pi
        c, H, r, m, P = paint_body(spec, body, s, th, side)
        col[sl], rough[sl], metal[sl] = c, r, m
        nrm[sl] = relief(H, P, spec["skin"].get("relief", 1.0))
        alpha[sl] = 1
        mask[sl] = True
    print("  body painted", round(time.time() - t0, 1), "s", flush=True)
    done = set()
    for key, B, E, f, mirror in fins_of(spec, body, 64):
        if key in done:
            continue
        done.add(key)
        sl, U, Vv = texel_grid(layout[key])
        # The fin's surface at each texel (for its relief's scale): its base and edge at a, out along r.
        a0 = np.linspace(0, 1, len(B))
        Bi = np.stack([np.interp(U, a0, B[:, k]) for k in range(3)], -1)
        Ei = np.stack([np.interp(U, a0, E[:, k]) for k in range(3)], -1)
        P = Bi + (Ei - Bi) * Vv[..., None]
        fp = dict(f.get("paint", {}))
        fp.setdefault("rays", f.get("rays", 12))
        fp.setdefault("col", spec["skin"]["flank"])
        c, al, H, r = paint_fin(fp, U, Vv, P)
        col[sl], alpha[sl], rough[sl] = c, al, r
        nrm[sl] = relief(H * body.L, P, 1.0)
        metal[sl] = 0
        mask[sl] = True
    for key, path, r0, r1, f in extras_of(spec, body):
        if key in done:
            continue
        done.add(key)
        sl, U, Vv = texel_grid(layout[key])
        base, tip = hexc(f.get("col", "#2a2620")), hexc(f.get("tip", f.get("col", "#2a2620")))
        c = base * (1 - Vv[..., None]) + tip * Vv[..., None]
        c = c * (0.85 + 0.15 * np.cos(U * 2 * math.pi * 3)[..., None])
        col[sl] = c
        alpha[sl] = 1
        rough[sl] = f.get("rough", 0.35)
        mask[sl] = True
    sl, U, Vv = texel_grid(layout["eye"])
    c, H, r = paint_eye(spec["eye_paint"], U, Vv)
    col[sl], rough[sl] = c, r
    alpha[sl] = 1
    mask[sl] = True
    print("  fins painted", round(time.time() - t0, 1), "s", flush=True)
    return col, alpha, nrm, rough, metal, mask


def dilate(arrs, mask, steps=8):
    """Carries the painted texels' values out over the unpainted ones nearby (so that the islands' edges do not bleed dark)."""
    m = mask.copy()
    for _ in range(steps):
        grown = m.copy()
        acc = [np.zeros_like(a) for a in arrs]
        cnt = np.zeros(m.shape)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            mm = np.roll(m, (dy, dx), (0, 1))
            for a, ac in zip(arrs, acc):
                sh = np.roll(a, (dy, dx), (0, 1))
                ac += sh * (mm[..., None] if a.ndim == 3 else mm)
            cnt += mm
        new = (~m) & (cnt > 0)
        for a, ac in zip(arrs, acc):
            v = ac / np.maximum(cnt, 1)[..., None] if a.ndim == 3 else ac / np.maximum(cnt, 1)
            a[new] = v[new]
        grown |= new
        m = grown


# ─────────────── Blender: the shade ───────────────


def bake_ao(V, T, UV, size=1024):
    """Cycles' ambient occlusion of the whole catch (body, fins and eyes shading one another) onto its picture's layout."""
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    me = bpy.data.meshes.new("fish")
    Vb = np.stack([V[:, 0], -V[:, 2], V[:, 1]], -1)
    me.from_pydata(Vb.tolist(), [], T.tolist())
    me.update()
    uvl = me.uv_layers.new(name="UVMap")
    # Blender's pictures run bottom-up: its v is 1 - ours.
    uv = UV.reshape(-1, 2).copy()
    uv[:, 1] = 1 - uv[:, 1]
    uvl.data.foreach_set("uv", uv.reshape(-1).astype(np.float32))
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new("fish", me)
    bpy.context.scene.collection.objects.link(ob)
    img = bpy.data.images.new("ao", size, size, alpha=False, float_buffer=False)
    img.colorspace_settings.name = "Non-Color"
    mat = bpy.data.materials.new("bake")
    mat.use_nodes = True
    nd = mat.node_tree.nodes.new("ShaderNodeTexImage")
    nd.image = img
    mat.node_tree.nodes.active = nd
    me.materials.append(mat)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = AO_SAMPLES
    scene.cycles.use_denoising = False
    world = bpy.data.worlds.get("sky") or bpy.data.worlds.new("sky")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
    world.light_settings.distance = 0.12
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    b = scene.render.bake
    b.use_selected_to_active = False
    b.margin = 6
    b.margin_type = "EXTEND"
    bpy.ops.object.bake(type="AO")
    a = np.empty(size * size * 4, np.float32)
    img.pixels.foreach_get(a)
    a = a.reshape(size, size, 4)[::-1, :, 0]
    return a


def save_png(arr, path, alpha=None, srgb=True):
    """A picture top row first (as the game reads it, flipY false); colour encoded to sRGB when `srgb`."""
    h, w = arr.shape[:2]
    rgba = np.ones((h, w, 4), np.float32)
    c = np.clip(arr, 0, 1)
    if srgb:
        c = np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)
    rgba[..., :3] = c
    if alpha is not None:
        rgba[..., 3] = np.clip(alpha, 0, 1)
    if bpy is None:
        from PIL import Image

        Image.fromarray((rgba * 255 + 0.5).astype(np.uint8), "RGBA" if alpha is not None else None).save(path)
        return
    im = bpy.data.images.new(os.path.basename(path), w, h, alpha=alpha is not None, float_buffer=False)
    im.colorspace_settings.name = "Non-Color"
    im.pixels.foreach_set(rgba[::-1].reshape(-1))
    im.filepath_raw = path
    im.file_format = "PNG"
    im.save()
    bpy.data.images.remove(im)


def up(a, size):
    """A smaller picture brought up to `size` (bilinear)."""
    h = a.shape[0]
    x = (np.arange(size) + 0.5) * h / size - 0.5
    x0 = np.clip(np.floor(x).astype(int), 0, h - 1)
    x1 = np.clip(x0 + 1, 0, h - 1)
    f = np.clip(x - x0, 0, 1)
    rows = a[x0] * (1 - f)[:, None] + a[x1] * f[:, None]
    return rows[:, x0] * (1 - f)[None, :] + rows[:, x1] * f[None, :]


def sample(img, uv):
    h, w = img.shape[:2]
    x = np.clip((uv[:, 0] * w).astype(int), 0, w - 1)
    y = np.clip((uv[:, 1] * h).astype(int), 0, h - 1)
    return img[y, x]


def make(key):
    spec = KINDS[key]
    body = Body(spec)
    L = body.L
    print("MAKING", key, flush=True)
    t0 = time.time()
    layout = layout_for(spec, body, FULL)
    joints = [-L * k / (NJ - 1) for k in range(NJ)]
    files = {}
    tex = os.path.join(WORK, "tex")
    os.makedirs(tex, exist_ok=True)
    for name, detail in (("", FULL), ("l", LIGHT)):
        V, T, UV, prim = build_mesh(spec, body, detail, layout)
        N = vertex_normals(V, T)
        files[name] = (V, T, UV, prim, N)
        print(f"  shape{name or ' full'}: {len(V)} vertices, {len(T)} triangles", flush=True)
    col, alpha, nrm, rough, metal, mask = paint_all(spec, body, layout)
    ao = np.ones((TEX, TEX))
    if bpy is not None:
        V, T, UV, prim, N = files[""]
        t1 = time.time()
        ao = up(bake_ao(V, T, UV, TEX // 2), TEX)
        print("  AO baked", round(time.time() - t1, 1), "s", flush=True)
    shade = spec.get("ao_floor", 0.42)
    final = col * (shade + (1 - shade) * ao)[..., None]
    dilate([final, nrm, rough, metal, alpha], mask, 10)
    nmap = nrm * 0.5 + 0.5
    rm = np.stack([ao, rough, metal], -1)
    save_png(final, os.path.join(tex, f"{key}.png"), alpha)
    save_png(nmap, os.path.join(tex, f"{key}_n.png"), srgb=False)
    save_png(rm, os.path.join(tex, f"{key}_m.png"), srgb=False)
    # The GLBs: a primitive for the body (with its eyes and barbels) and one for the see-through fins.
    srgb_final = np.where(final <= 0.0031308, final * 12.92, 1.055 * np.power(np.clip(final, 0, 1), 1 / 2.4) - 0.055)
    for name, (V, T, UV, prim, N) in files.items():
        prims = {}
        for pi, pname in ((0, "body"), (1, "fin")):
            sel = prim == pi
            if not sel.any():
                continue
            Pp, Np, Up, vi, Tp = split(V, T[sel], UV[sel], N)
            J, W = skin_weights(Pp[:, 0], joints)
            C0 = np.concatenate([sample(srgb_final, Up), sample(alpha, Up)[:, None]], 1)
            A = sample(ao, Up)
            prims[pname] = {"P": Pp, "N": Np, "U": Up, "J": J, "W": W, "A": A, "C0": C0, "T": Tp}
        extras = {"bones": [f"j{k}" for k in range(NJ)], "joints": [[float(j), 0.0, 0.0] for j in joints], "picture": key, "length": TOTAL, "body": L}
        size = write_glb(os.path.join(OUT, f"{key}{name}.glb"), prims, extras)
        print(f"  {key}{name}.glb {size} bytes, triangles", {k: len(d['T']) for k, d in prims.items()}, flush=True)
    print("DONE", key, round(time.time() - t0, 1), "s", flush=True)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(WORK, exist_ok=True)
    for key in WHICH:
        make(key)
