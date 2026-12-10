"""시대 전쟁's pictures as the game's WebPs (plain Python with Pillow), every map at the quality of its kind:

    python3 webp.py <work dir>/tex <out dir>/tex [colour quality]
    python3 webp.py --again <game texture dir>...   (the game's WebPs made again at their kind's quality, in place)

A colour map at 75 (or the quality given), a relief map (`_n`) and a roughness and metal map (`_m`) at 60: at the
lane's distance and close up alike they look the same as at 82, and the single-file page stays small. Every other
writer of the game's WebPs (assets/tex.py, bake-all.sh) saves with `save` here, so a new map follows on its own.
"""
import os, sys
from PIL import Image

COLOUR, MAPS = 75, 60


def quality(name, colour=COLOUR):
    """The quality for a picture by its name: its colour at `colour`, its relief and its roughness and metal lower."""
    stem = os.path.splitext(os.path.basename(name))[0]
    return MAPS if stem.endswith(("_n", "_m")) else colour


def save(im, path, colour=COLOUR, alpha=False):
    """With `alpha` its cut-out kept (the leaves' sheet), lossless enough at the edges to cut clean."""
    if alpha:
        im.convert("RGBA").save(path, "WEBP", quality=quality(path, colour), alpha_quality=90, method=6)
    else:
        im.convert("RGB").save(path, "WEBP", quality=quality(path, colour), method=6)
    return os.path.getsize(path)


if __name__ == "__main__":
    if sys.argv[1] == "--again":
        for d in sys.argv[2:]:
            for name in sorted(os.listdir(d)):
                if name.endswith(".webp"):
                    p = os.path.join(d, name)
                    print(p, os.path.getsize(p), "->", save(Image.open(p), p))
        sys.exit()
    src, dst = sys.argv[1], sys.argv[2]
    colour = int(sys.argv[3]) if len(sys.argv) > 3 else COLOUR
    os.makedirs(dst, exist_ok=True)
    for name in sorted(os.listdir(src)):
        if name.endswith(".png"):
            out = os.path.join(dst, name[:-4] + ".webp")
            print(out, save(Image.open(os.path.join(src, name)), out, colour))
