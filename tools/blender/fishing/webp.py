"""낚시's catches' pictures as the game's WebPs (plain Python with Pillow), through 시대 전쟁's `save` (its qualities):

    python3 webp.py <work dir>/tex src/assets/models/fishing/tex [keys...]

A colour map (`<key>.png`) keeps its alpha (the fins' see-through) at colour quality; the relief (`_n`) and the AO,
roughness and metal (`_m`) at the maps' quality.
"""
import os, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "erawar", "units"))
from PIL import Image  # noqa: E402
from webp import save  # noqa: E402

if __name__ == "__main__":
    src, dst = sys.argv[1], sys.argv[2]
    keys = set(sys.argv[3:])
    os.makedirs(dst, exist_ok=True)
    for name in sorted(os.listdir(src)):
        if not name.endswith(".png"):
            continue
        stem = name[:-4]
        if keys and stem.split("_")[0] not in keys:
            continue
        out = os.path.join(dst, stem + ".webp")
        colour = not stem.endswith(("_n", "_m"))
        print(out, save(Image.open(os.path.join(src, name)), out, alpha=colour))
