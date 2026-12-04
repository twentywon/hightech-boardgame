"""
The pictures 강 건너기's people wear (see README.md here): the packs' colour maps cut down to 1024 px, the peasant's
in the pack's own colours for the farmer (`farmer`) and, for each family, with its pale linen (the man's shirt, the
woman's blouse and sleeves) dyed in the family's colour, its folds and shading kept (`peasant0`..`peasant3`); and the
peasant's relief (`peasant_n`), which every one of them shares. Plain Python with Pillow and NumPy:

    python3 tex.py <packs dir> <work dir> <game texture dir>

writes PNGs (for people.py to read each vertex's colour) to the work dir and WebPs (for the game, through 시대 전쟁's
`webp.py`) to the texture dir.
"""
import os, sys
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "erawar", "units"))
import webp  # noqa: E402  (every map at its kind's quality)

SRC, WORK, GAME = sys.argv[1:4]
SIZE = 1024
# The families' colours (FAMILY in src/games/river/view.ts).
FAMILY = ["#d04a34", "#2f6ad0", "#3c9c56", "#e3a81f"]
UBC = os.path.join(SRC, "Universal Base Characters[Standard]", "Base Characters", "Godot - UE")
OUT = os.path.join(SRC, "Modular Character Outfits - Fantasy[Standard]", "Exports", "glTF (Godot-Unreal)", "Outfits")


def load(path, size=SIZE):
    return np.asarray(Image.open(path).convert("RGB").resize((size, size), Image.LANCZOS)).astype(np.float64) / 255


def hsv(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx, mn = a.max(-1), a.min(-1)
    d = mx - mn
    m = d > 1e-6
    rc = np.where(m, (mx - r) / np.where(m, d, 1), 0)
    gc = np.where(m, (mx - g) / np.where(m, d, 1), 0)
    bc = np.where(m, (mx - b) / np.where(m, d, 1), 0)
    h = np.where(r == mx, bc - gc, np.where(g == mx, 2 + rc - bc, 4 + gc - rc))
    h = (h / 6) % 1
    s = np.where(mx > 1e-6, d / np.maximum(mx, 1e-6), 0)
    return h, s, mx


def step(a, b, x):
    u = np.clip((x - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def hexrgb(c):
    return np.array([int(c[i : i + 2], 16) / 255 for i in (1, 3, 5)])


def save(name, a):
    im = Image.fromarray(np.clip(np.round(a * 255), 0, 255).astype(np.uint8))
    im.save(os.path.join(WORK, name + ".png"))
    print(name, webp.save(im, os.path.join(GAME, name + ".webp")))


def lift(a, g=0.82):
    """The peasant's dark browns a little lighter (at the table's distance they read as black)."""
    return a**g


def dye(a, colour, strength=0.9):
    """The pale linen (low saturation, bright, warm) dyed `colour`, its folds and shading kept."""
    h, s, v = hsv(a)
    lum = a.mean(-1, keepdims=True)
    pale = step(0.42, 0.32, s) * step(0.36, 0.48, v) * step(0.06, 0.09, h) * step(0.2, 0.16, h)
    # (Grown by a pixel, so that the dye reaches the pieces' edges.)
    g = pale.copy()
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        g = np.maximum(g, np.roll(np.roll(pale, dx, 1), dy, 0) * 0.85)
    shade = np.clip(lum / 0.62, 0, 1.3) ** 1.25
    return a * (1 - g[..., None] * strength) + colour * shade * g[..., None] * strength


os.makedirs(WORK, exist_ok=True)
os.makedirs(GAME, exist_ok=True)
save("skin", load(os.path.join(UBC, "T_Superhero_Male_Dark.png")))
save("skinF", load(os.path.join(UBC, "T_Superhero_Female_Dark_BaseColor.png")))
save("hands", load(os.path.join(OUT, "T_Regular_Male_Dark_BaseColor.png")))
save("hair1", load(os.path.join(UBC, "T_Hair_1_BaseColor.png")))
save("hair2", load(os.path.join(UBC, "T_Hair_2_BaseColor.png")))
save("eye", load(os.path.join(UBC, "T_Eye_Brown.png"), 256))
peasant = lift(load(os.path.join(OUT, "T_Peasant_BaseColor.png")))
save("farmer", peasant)
for k, c in enumerate(FAMILY):
    save(f"peasant{k}", dye(peasant, hexrgb(c)))


def dress_mask(path):
    """The woman's bodice and skirt in the picture, from the triangles people.py found there (STAGE=uvmask)."""
    import json
    from PIL import ImageDraw

    im = Image.new("L", (SIZE, SIZE), 0)
    pen = ImageDraw.Draw(im)
    for tri in json.load(open(path)):
        pen.polygon([(u * SIZE, (1 - v) * SIZE) for u, v in tri], fill=255)
    m = np.asarray(im).astype(np.float64) / 255
    g = m.copy()
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        g = np.maximum(g, np.roll(np.roll(m, dx, 1), dy, 0))
    return g


def dye_dress(a, mask, colour, strength=0.88):
    """The dress's browns dyed a deeper `colour`, their folds and shading kept (the linen as `dye` does it)."""
    lum = a.mean(-1, keepdims=True)
    shade = np.clip(lum / 0.42, 0, 1.25) ** 0.9 * 0.82
    return a * (1 - mask[..., None] * strength) + colour * shade * mask[..., None] * strength


# The wives' picture: the linen and the whole dress in the family's colour (so the couple reads from afar too).
DRESS = os.path.join(WORK, "wife-dress.json")
if os.path.exists(DRESS):
    mask = dress_mask(DRESS)
    for k, c in enumerate(FAMILY):
        save(f"peasantF{k}", dye_dress(dye(peasant, hexrgb(c)), mask, hexrgb(c)))
save("peasant_n", load(os.path.join(OUT, "T_Peasant_Normal.png")))
print("done")
