"""
Every kind the angler can land, each its own true shape (fishlib.py's frame; lengths in body lengths, `L` the body's
share of the whole fish). `prof` is (s, top, bottom, half width) from the snout (s 0) to the tail's base (s 1);
`fins` are the dorsal and anal fins (on the back or belly from s0 to s1, their edge (a, back, height)), the tail
(`caudal`: its edge (a, behind the base, height)), a whale's flukes (`fluke`), the paired fins (`pair`: at s and
height y on each side, their edge (a, back, out)) and finlets; `tubes` are barbels and bills; `skin` the colours and
marks (paint.py). Original designs: drawn from what each kind looks like, not from any picture.
"""

# Fins' paints share these.
CLEAR = {"alpha": 0.5, "ray_alpha": 0.32}


def fin(col, tip=None, **kw):
    d = dict(CLEAR)
    d.update({"col": col, "tip": tip or col})
    d.update(kw)
    return d


CARP_PROF = [
    (0.0, 0.0, 0.0, 0.0),
    (0.02, 0.034, 0.03, 0.03),
    (0.06, 0.068, 0.056, 0.05),
    (0.14, 0.118, 0.094, 0.074),
    (0.25, 0.158, 0.118, 0.086),
    (0.4, 0.172, 0.128, 0.088),
    (0.55, 0.162, 0.122, 0.08),
    (0.72, 0.118, 0.094, 0.058),
    (0.87, 0.074, 0.064, 0.035),
    (1.0, 0.064, 0.06, 0.024),
]


def carp_fins(dark, low, tail):
    return [
        {"t": "dorsal", "s0": 0.37, "s1": 0.8, "edge": [(0, 0.05, 0.17), (0.07, 0.035, 0.15), (0.3, 0.02, 0.1), (0.7, 0.02, 0.078), (1.0, 0.07, 0.05)], "rays": 22, "paint": fin(dark, dark, spines=0.05, spine_n=1, notch=0.0, rays=22)},
        {"t": "anal", "s0": 0.74, "s1": 0.85, "edge": [(0, 0.05, 0.13), (0.5, 0.06, 0.09), (1, 0.07, 0.035)], "rays": 9, "paint": fin(low, tail, rays=9, alpha=0.6)},
        {"t": "caudal", "edge": [(0, 0.33, 0.18), (0.2, 0.21, 0.1), (0.5, 0.12, 0.0), (0.8, 0.21, -0.1), (1, 0.33, -0.18)], "rays": 19, "paint": fin(dark, tail, rays=19, alpha=0.6)},
        {"t": "pair", "key": "pectoral", "s": 0.19, "y": -0.085, "len": 0.03, "dip": 0.85, "slope": -0.01, "edge": [(0, 0.12, 0.06), (0.5, 0.15, 0.04), (1, 0.07, 0.012)], "rays": 16, "paint": fin(low, tail, rays=16)},
        {"t": "pair", "key": "pelvic", "s": 0.46, "y": -0.11, "len": 0.03, "dip": 1.15, "edge": [(0, 0.11, 0.045), (0.5, 0.12, 0.03), (1, 0.06, 0.01)], "rays": 9, "paint": fin(low, tail, rays=9)},
    ]


CARP_BARBELS = [
    {"path": [(0.0, -0.004, 0.014), (-0.008, -0.016, 0.026), (-0.016, -0.03, 0.032)], "r0": 0.0035, "r1": 0.0014, "col": "#8a6a40", "tip": "#c09a6a"},
    {"path": [(-0.036, -0.012, 0.022), (-0.046, -0.03, 0.038), (-0.058, -0.052, 0.044)], "r0": 0.004, "r1": 0.0015, "col": "#8a6a40", "tip": "#c09a6a"},
]

from kindtable import KINDS  # noqa: E402,F401
