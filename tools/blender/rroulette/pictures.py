"""
The pictures 러시안 룰렛's players wear (see README.md), as the game's WebPs. Plain Python with Pillow and NumPy:

    python3 pictures.py <packs dir> <work dir> <game texture dir>

- skin<seat>: the pack's light skin picture (the man's or the woman's) brought to the seat's skin colour; skinm_n,
  skinf_n: the pack's relief for each (its OpenGL-handed copy, as Blender's own maps are).
- eye<seat>: the pack's eye with its iris in the seat's eye colour.
- hair1, hair2 (and their reliefs): the pack's grey hair pictures, which the game tints with each seat's hair colour.
- hat, hat_n: felt for the hats, painted here (fine fibres, a stitched brim, a ribbed band), white so that each seat's
  hat colour tints it.
- suit<seat>, suit<seat>_n: suit.py's paintings (in the work dir), cut down.

Every map is saved by tools/blender/erawar/units/webp.py's `save` (colours at 75, reliefs at 60).
"""
import os, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "erawar", "units"))
import webp  # noqa: E402

SIZE = 1024
# The seats' skin and eye colours (people.py SEATS, view.ts LOOKS); seats 1 and 3 are women.
SKIN = ["#f0c4a0", "#e2a982", "#c98d64", "#9c6646"]
EYES = ["#5a3a22", "#3f6f8a", "#3a2516", "#5b6a3a"]
FEMALE = [False, True, False, True]


def hexrgb(c):
    return np.array([int(c[i : i + 2], 16) / 255 for i in (1, 3, 5)])


def lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def load(path, size=SIZE):
    return np.asarray(Image.open(path).convert("RGB").resize((size, size), Image.LANCZOS)).astype(np.float64) / 255


def image(a):
    return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))


def step(a, b, x):
    u = np.clip((x - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def blur(a, r):
    """A box blur, three times (near a gaussian), wrapping round."""
    for _ in range(3):
        for ax in (0, 1):
            a = sum(np.roll(a, k, ax) for k in range(-r, r + 1)) / (2 * r + 1)
    return a


def noise(shape, scale, seed):
    """Smooth value noise at about `scale` texels, wrapping round, -1..1."""
    rng = np.random.default_rng(seed)
    g = rng.uniform(-1, 1, (max(2, shape[0] // scale), max(2, shape[1] // scale)))
    im = Image.fromarray(((g + 1) * 127.5).astype(np.uint8)).resize((shape[1], shape[0]), Image.BICUBIC)
    return np.asarray(im).astype(np.float64) / 127.5 - 1


def skin(src, colour):
    """The picture's skin (its warm, saturated texels: not the white underwear) brought to `colour`, its shading and
    its lips', cheeks' and stubble's variation kept as ratios."""
    L = lin(src)
    mx, mn = src.max(-1), src.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1e-6)
    warm = (sat > 0.25) & (src[..., 0] > src[..., 2])
    # (The middle of the face's colour: the picture's top left quarter is the head.)
    h = src.shape[0]
    face = warm[: h // 5, : h // 5]
    ref = np.median(L[: h // 5, : h // 5][face], 0)
    out = L * (lin(hexrgb(colour)) / ref)
    return srgb(out)


def eye(src, colour):
    """The iris (the brown disc) in `colour`: its light kept, its pupil, white and highlight as they are."""
    L = lin(src)
    r, g, b = src[..., 0], src[..., 1], src[..., 2]
    # (Its middle: the pupil's, the darkest texels; its edge where the brown ends going out from there.)
    dark = src.max(-1) < 0.1
    ys, xs = np.nonzero(dark)
    cy, cx = np.median(ys), np.median(xs)
    yy, xx = np.mgrid[: src.shape[0], : src.shape[1]]
    d = np.hypot(yy - cy, xx - cx)
    brown = (r > g) & (g > b + 0.04) & (r < 0.45) & (d < src.shape[0] * 0.2)
    rad = np.percentile(d[brown], 95) * 1.04
    yy, xx = np.mgrid[: src.shape[0], : src.shape[1]]
    disc = step(rad, rad * 0.92, np.hypot(yy - cy, xx - cx))
    chroma = (src.max(-1) - src.min(-1)) / np.maximum(src.max(-1), 1e-6)
    w = disc * step(0.12, 0.35, chroma)
    lum = L @ np.array([0.2126, 0.7152, 0.0722])
    ref = np.median(lum[(disc > 0.5) & (chroma > 0.35)])
    target = lin(hexrgb(colour))
    new = target[None, None, :] * (lum / ref)[..., None]
    out = L * (1 - w[..., None]) + new * w[..., None]
    print("iris", round(cx), round(cy), round(rad), flush=True)
    return srgb(out)


def felt(n=SIZE):
    """The hats' felt (white): fine fibres, a soft mottle, a stitch round the brim, the band's grosgrain ribs.
    The hat's uvs (people.py `hat`): u round the hat, v 0..0.88 brim underside, edge, brim top, crown wall, top;
    v 0.9..1 the band. Returns the colour and the height (texels)."""
    rng = np.random.default_rng(7)
    v = (np.arange(n) + 0.5) / n
    # Fibres: short strokes in every direction, as felt has (noise blurred a little, sharpened by its square).
    f = rng.normal(0, 1, (n, n))
    fib = blur(f, 1)
    fib = fib / fib.std()
    mott = noise((n, n), 48, 3) * 0.6 + noise((n, n), 12, 4) * 0.4
    H = 0.35 * fib + 0.6 * mott
    col = 0.9 + 0.035 * fib + 0.04 * mott
    V = v[:, None] * np.ones((1, n))
    U = np.ones((n, 1)) * v[None, :]
    # The brim's stitch, just in from its rolled edge on the top, dashed.
    stitch = step(0.006, 0.0, np.abs(V - 0.25)) * (np.sin(U * 2 * np.pi * 180) > 0.1)
    H -= 1.2 * stitch
    col -= 0.06 * stitch
    # The rolled edge a touch darker (worn), the underside a little lighter (unwashed by hands).
    col -= 0.05 * step(0.02, 0.0, np.abs(V - 0.197))
    # The band: grosgrain ribs across it, darker; its edges rolled.
    band = step(0.893, 0.9, V)
    rib = 0.5 + 0.5 * np.sin(U * 2 * np.pi * 420)
    edge = np.minimum(V - 0.9, 1.0 - V) / 0.1
    H = H * (1 - band) + band * (0.8 * rib + 1.4 * step(0.0, 0.25, edge))
    col = col * (1 - band) + band * (0.22 + 0.04 * rib + 0.03 * noise((n, n), 30, 5))
    return np.repeat(col[..., None], 3, -1), H


def relief(H, strength):
    """An OpenGL-handed normal map (v up the picture) from heights (texels), wrapping round."""
    dx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) / 2 * strength
    dy = (np.roll(H, 1, 0) - np.roll(H, -1, 0)) / 2 * strength
    N = np.stack([-dx, -dy, np.ones_like(H)], -1)
    N /= np.linalg.norm(N, axis=-1, keepdims=True)
    return N * 0.5 + 0.5


def main():
    packs, work, out = sys.argv[1:4]
    os.makedirs(out, exist_ok=True)
    ubc = os.path.join(packs, "Universal Base Characters[Standard]")
    tex = os.path.join(ubc, "Base Characters", "Textures")
    gl = os.path.join(tex, "Normals Unity - Godot")
    hair = os.path.join(ubc, "Hairstyles", "Textures")
    hair_gl = os.path.join(hair, "Normals Unity - Godot")
    total = 0

    def put(im, name):
        nonlocal total
        size = webp.save(im, os.path.join(out, name + ".webp"))
        total += size
        print(name, size, flush=True)

    male, female = load(os.path.join(tex, "T_Superhero_Male_Ligh.png")), load(os.path.join(tex, "T_Superhero_Female_Light_BaseColor.png"))
    for s in range(4):
        put(image(skin(female if FEMALE[s] else male, SKIN[s])), f"skin{s}")
    put(Image.open(os.path.join(gl, "T_Superhero_Male_Normal.png")).convert("RGB").resize((SIZE, SIZE), Image.LANCZOS), "skinm_n")
    put(Image.open(os.path.join(gl, "T_Superhero_Female_Normal.png")).convert("RGB").resize((SIZE, SIZE), Image.LANCZOS), "skinf_n")
    e = np.asarray(Image.open(os.path.join(tex, "T_Eye_Brown.png")).convert("RGB")).astype(np.float64) / 255
    for s in range(4):
        put(image(eye(e, EYES[s])), f"eye{s}")
    for k in (1, 2):
        put(Image.open(os.path.join(hair, f"T_Hair_{k}_BaseColor.png")).convert("RGB").resize((SIZE, SIZE), Image.LANCZOS), f"hair{k}")
        put(Image.open(os.path.join(hair_gl, f"T_Hair_{k}_Normal.png")).convert("RGB").resize((SIZE, SIZE), Image.LANCZOS), f"hair{k}_n")
    col, H = felt()
    put(image(col), "hat")
    put(image(relief(H, 0.6)), "hat_n")
    for s in range(4):
        for suffix in ("", "_n"):
            put(Image.open(os.path.join(work, f"suit{s}{suffix}.png")).convert("RGB").resize((SIZE, SIZE), Image.LANCZOS), f"suit{s}{suffix}")
    print("TOTAL", total)


if __name__ == "__main__":
    main()
