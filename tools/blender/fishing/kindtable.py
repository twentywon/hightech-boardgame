"""The kinds of fish, one by one (see kinds.py for what each field means)."""
from kinds import fin, CARP_PROF, carp_fins, CARP_BARBELS


def forked(depth, spread, notch=0.12, lobe=0.0):
    """A forked tail: its lobes `depth` behind the base and `spread` up and down, its fork `notch` behind."""
    return [(0, depth, spread), (0.18, depth * 0.72 + lobe, spread * 0.62), (0.5, notch, 0.0), (0.82, depth * 0.72 + lobe, -spread * 0.62), (1, depth, -spread)]


def lunate(depth, spread, notch=0.05):
    """A crescent tail (tuna, marlin): long thin lobes swept back, its middle hardly behind the base."""
    return [(0, depth, spread), (0.12, depth * 0.62, spread * 0.68), (0.3, notch * 1.6, spread * 0.25), (0.5, notch, 0.0), (0.7, notch * 1.6, -spread * 0.25), (0.88, depth * 0.62, -spread * 0.68), (1, depth, -spread)]


def rounded(depth, spread):
    return [(0, depth * 0.45, spread), (0.2, depth * 0.85, spread * 0.7), (0.5, depth, 0.0), (0.8, depth * 0.85, -spread * 0.7), (1, depth * 0.45, -spread)]


KINDS = {
    # 붕어: a short, deep, high-backed body, bronze-olive, big scales, a long dorsal fin, a forked tail; no barbels.
    "crucian": {
        "L": 0.8,
        "seed": 3,
        "prof": [(0.0, 0, 0, 0), (0.02, 0.036, 0.03, 0.03), (0.07, 0.085, 0.066, 0.055), (0.17, 0.165, 0.125, 0.08), (0.32, 0.225, 0.16, 0.092), (0.46, 0.235, 0.168, 0.09), (0.6, 0.205, 0.152, 0.078), (0.75, 0.145, 0.11, 0.056), (0.89, 0.086, 0.076, 0.034), (1.0, 0.076, 0.07, 0.024)],
        "gill": {"s": 0.235, "bow": 0.05, "lean": 0.02, "col": "#a89050"},
        "mouth": {"s": 0.04, "y0": 0.004, "y1": -0.006, "depth": 0.007, "w": 0.007, "lip": "#b8a070"},
        "eyes": [{"s": 0.105, "y": 0.04, "r": 0.033}],
        "eye_paint": {"col": "#d0b050", "iris": 0.38, "pupil": 0.2},
        "skin": {"back": "#33331a", "flank": "#8a7c3a", "belly": "#dcd2a0", "scale": 0.04, "rim": 0.42, "rim_col": "#2e2a12", "rim_mix": 0.3, "scale_relief": 0.1, "lateral": {"y": 0.5, "col": "#3a3418", "arch": 0.05}, "silver": 0.18, "back_at": 0.64},
        "fins": [
            {"t": "dorsal", "s0": 0.38, "s1": 0.79, "edge": [(0, 0.05, 0.15), (0.08, 0.035, 0.135), (0.35, 0.02, 0.095), (0.75, 0.02, 0.075), (1.0, 0.07, 0.045)], "rays": 18, "paint": fin("#4a4426", "#3a3418", spines=0.05, spine_n=1, notch=0.0)},
            {"t": "anal", "s0": 0.73, "s1": 0.84, "edge": [(0, 0.05, 0.12), (0.5, 0.06, 0.085), (1, 0.07, 0.035)], "rays": 8, "paint": fin("#6a5a30", "#5a4a26")},
            {"t": "caudal", "edge": forked(0.3, 0.2, 0.11), "rays": 19, "paint": fin("#5a5028", "#4a3e1e", alpha=0.6)},
            {"t": "pair", "key": "pectoral", "s": 0.2, "y": -0.1, "len": 0.03, "dip": 0.85, "edge": [(0, 0.12, 0.06), (0.5, 0.14, 0.04), (1, 0.07, 0.012)], "rays": 15, "paint": fin("#7a6a3a", "#6a5a30")},
            {"t": "pair", "key": "pelvic", "s": 0.46, "y": -0.145, "len": 0.03, "dip": 1.15, "edge": [(0, 0.1, 0.045), (0.5, 0.11, 0.03), (1, 0.05, 0.01)], "rays": 9, "paint": fin("#7a6a3a", "#6a5a30")},
        ],
    },
    # 잉어: a long, deep bronze body of big scales, a long dorsal fin with a toothed first spine, two pairs of barbels,
    # its lower fins and tail flushed red-brown.
    "carp": {
        "L": 0.8,
        "seed": 1,
        "prof": CARP_PROF,
        "gill": {"s": 0.215, "bow": 0.04, "lean": 0.02, "col": "#c8a060"},
        "mouth": {"s": 0.045, "y0": -0.004, "y1": -0.012, "depth": 0.008, "w": 0.008, "lip": "#d8b080"},
        "eyes": [{"s": 0.1, "y": 0.034, "r": 0.03}],
        "eye_paint": {"col": "#c8a040", "iris": 0.36, "pupil": 0.2},
        "skin": {"back": "#3a3016", "flank": "#a87e38", "belly": "#ecd8a0", "scale": 0.036, "rim": 0.4, "rim_col": "#3a2a10", "rim_mix": 0.3, "scale_relief": 0.1, "lateral": {"y": 0.52, "col": "#4a3a1a", "arch": 0.04}, "silver": 0.12},
        "fins": carp_fins("#4a3a22", "#8a5a2c", "#b0502a"),
        "tubes": CARP_BARBELS,
    },
    # 송어: a slim trout, olive above, a rose band along its side, silver below, peppered with black spots over its
    # back, dorsal fin and tail; fine scales; an adipose fin; white-edged lower fins.
    "trout": {
        "L": 0.83,
        "seed": 5,
        "prof": [(0.0, 0, 0, 0), (0.02, 0.03, 0.03, 0.026), (0.07, 0.065, 0.058, 0.048), (0.18, 0.105, 0.09, 0.066), (0.35, 0.125, 0.11, 0.072), (0.5, 0.122, 0.108, 0.068), (0.68, 0.096, 0.088, 0.052), (0.85, 0.062, 0.058, 0.032), (1.0, 0.056, 0.054, 0.022)],
        "gill": {"s": 0.205, "bow": 0.04, "lean": 0.03, "col": "#d898a0"},
        "mouth": {"s": 0.095, "y0": -0.002, "y1": -0.012, "depth": 0.009, "w": 0.008, "lip": "#c8c0a8"},
        "eyes": [{"s": 0.085, "y": 0.025, "r": 0.026}],
        "eye_paint": {"col": "#b8a878", "iris": 0.36, "pupil": 0.22},
        "skin": {
            "back": "#384a2c", "flank": "#aab496", "belly": "#f2f2ea", "scale": 0.011, "rim": 0.18, "scale_relief": 0.06, "silver": 0.3, "back_at": 0.66, "belly_at": 0.3,
            "lateral": {"y": 0.52, "col": "#d6708a", "mix": 0.2},
            "marks": [{"t": "band", "col": "#d86a86", "y": 0.5, "w": 0.09, "mix": 0.65, "s0": 0.05}, {"t": "spots", "col": "#141410", "size": 0.016, "density": 0.55, "ymin": 0.34, "r": 0.28}, {"t": "spots", "col": "#1a1a14", "size": 0.01, "density": 0.6, "ymin": 0.55, "r": 0.3, "seed": 9}],
        },
        "fins": [
            {"t": "dorsal", "s0": 0.4, "s1": 0.56, "edge": [(0, 0.04, 0.13), (0.2, 0.04, 0.12), (0.7, 0.03, 0.07), (1.0, 0.05, 0.03)], "rays": 12, "paint": fin("#6a7a5a", "#5a6a4a", spots="#141410", spot_f=6, alpha=0.6)},
            {"t": "dorsal", "key": "adipose", "s0": 0.8, "s1": 0.87, "edge": [(0, 0.01, 0.03), (0.6, 0.03, 0.045), (1.0, 0.04, 0.01)], "rays": 1, "paint": fin("#5a6a4a", "#4a5a3a", alpha=0.95, ray_alpha=0, spots="#141410", spot_f=4, opaque=0.95)},
            {"t": "anal", "s0": 0.66, "s1": 0.77, "edge": [(0, 0.04, 0.1), (0.5, 0.045, 0.07), (1, 0.05, 0.03)], "rays": 10, "paint": fin("#c8a8a0", "#d89090", lead="#f8f4ea")},
            {"t": "caudal", "edge": forked(0.26, 0.17, 0.2), "rays": 19, "paint": fin("#6a7a5a", "#5a6a50", spots="#141410", spot_f=7, alpha=0.62)},
            {"t": "pair", "key": "pectoral", "s": 0.2, "y": -0.07, "len": 0.025, "dip": 0.8, "edge": [(0, 0.11, 0.055), (0.5, 0.13, 0.04), (1, 0.06, 0.012)], "rays": 13, "paint": fin("#c8b098", "#d89888", lead="#f8f4ea")},
            {"t": "pair", "key": "pelvic", "s": 0.5, "y": -0.1, "len": 0.025, "dip": 1.15, "edge": [(0, 0.09, 0.04), (0.5, 0.1, 0.03), (1, 0.05, 0.01)], "rays": 9, "paint": fin("#c8b098", "#d89888", lead="#f8f4ea")},
        ],
    },
    # 메기: a scaleless catfish, its head broad and flat, a wide mouth with one long pair of barbels and a short pair under
    # the chin, tiny eyes set high, a tiny dorsal fin and a long anal fin running into a small rounded tail; mottled
    # dark olive above, pale below.
    "catfish": {
        "L": 0.92,
        "seed": 7,
        "p": 2.3,
        "prof": [(0.0, 0, 0, 0), (0.02, 0.026, 0.024, 0.04), (0.06, 0.05, 0.045, 0.075), (0.14, 0.078, 0.07, 0.1), (0.28, 0.095, 0.085, 0.092), (0.45, 0.096, 0.085, 0.072), (0.65, 0.086, 0.078, 0.05), (0.85, 0.064, 0.06, 0.03), (1.0, 0.038, 0.036, 0.016)],
        "mouth": {"s": 0.075, "y0": 0.0, "y1": -0.006, "depth": 0.012, "w": 0.01, "lip": "#9a9078"},
        "eyes": [{"s": 0.07, "y": 0.035, "r": 0.012, "up": 0.6}],
        "eye_paint": {"col": "#8a7a40", "iris": 0.4, "pupil": 0.25},
        "skin": {
            "back": "#24261c", "flank": "#4a4a38", "belly": "#d0cab4", "rough": 0.22, "skin_relief": 0.0008, "skin_f": 220, "back_at": 0.5, "belly_at": 0.2,
            "lateral": {"y": 0.5, "col": "#7a7a62", "mix": 0.35},
            "marks": [{"t": "mottle", "col": "#141610", "f": 9, "cut": 0.52, "mix": 0.65, "ymin": 0.25}, {"t": "mottle", "col": "#6a6a50", "f": 16, "cut": 0.62, "mix": 0.35, "ymin": 0.3, "seed": 4}],
        },
        "fins": [
            {"t": "dorsal", "s0": 0.3, "s1": 0.36, "edge": [(0, 0.02, 0.05), (0.5, 0.03, 0.04), (1, 0.03, 0.015)], "rays": 5, "paint": fin("#2a2a20", "#24241a", alpha=0.75)},
            {"t": "anal", "s0": 0.4, "s1": 0.985, "edge": [(0, 0.0, 0.02), (0.15, 0.01, 0.05), (0.7, 0.01, 0.055), (1, 0.03, 0.04)], "rays": 40, "ripple": 0.003, "paint": fin("#2e2e24", "#26261c", alpha=0.7, rays=40)},
            {"t": "caudal", "edge": [(0, 0.06, 0.05), (0.3, 0.12, 0.035), (0.5, 0.11, 0.0), (0.7, 0.12, -0.035), (1, 0.06, -0.06)], "rays": 16, "paint": fin("#2e2e24", "#24241a", alpha=0.72)},
            {"t": "pair", "key": "pectoral", "s": 0.15, "y": -0.06, "len": 0.03, "dip": 0.5, "edge": [(0, 0.06, 0.06), (0.5, 0.08, 0.05), (1, 0.04, 0.015)], "rays": 12, "paint": fin("#3a3a2c", "#2e2e24", spines=0.08, spine_n=1, notch=0.0, alpha=0.7)},
            {"t": "pair", "key": "pelvic", "s": 0.36, "y": -0.075, "len": 0.025, "dip": 1.1, "edge": [(0, 0.05, 0.035), (0.5, 0.055, 0.03), (1, 0.03, 0.01)], "rays": 8, "paint": fin("#3a3a2c", "#2e2e24", alpha=0.7)},
        ],
        "tubes": [
            {"path": [(-0.02, 0.01, 0.06), (-0.06, 0.03, 0.14), (-0.13, -0.01, 0.2), (-0.2, -0.07, 0.2)], "r0": 0.006, "r1": 0.0015, "col": "#2a2820", "tip": "#5a5444"},
            {"path": [(-0.03, -0.035, 0.015), (-0.05, -0.06, 0.03), (-0.075, -0.08, 0.04)], "r0": 0.003, "r1": 0.0012, "col": "#4a463a", "tip": "#8a8270"},
        ],
    },
    # 황금 잉어: a carp of shining gold, its scales rimmed bright, its fins orange and clear.
    "golden": {
        "L": 0.8,
        "seed": 2,
        "prof": CARP_PROF,
        "gill": {"s": 0.215, "bow": 0.04, "lean": 0.02, "col": "#ffe080"},
        "mouth": {"s": 0.045, "y0": -0.004, "y1": -0.012, "depth": 0.008, "w": 0.008, "lip": "#ffd8a0"},
        "eyes": [{"s": 0.1, "y": 0.034, "r": 0.03}],
        "eye_paint": {"col": "#e8c060", "iris": 0.36, "pupil": 0.2},
        "skin": {"back": "#c87814", "flank": "#ffb830", "belly": "#fff0b8", "scale": 0.036, "rim": 0.25, "rim_col": "#fff4c0", "rim_mix": 0.45, "scale_relief": 0.12, "scale_sheen": 0.25, "rough": 0.22, "metal": 0.35, "silver": 0.2, "lateral": {"y": 0.52, "col": "#c86a10", "arch": 0.04, "mix": 0.3}},
        "fins": carp_fins("#f08a20", "#ff9a30", "#ff7a20"),
        "tubes": [dict(b, col="#e8a050", tip="#ffd8a0") for b in CARP_BARBELS],
        "ao_floor": 0.55,
    },
    # 전갱이: a horse mackerel, slim and silver, greenish above, a black spot on its gill cover, the line along its side
    # arching over the pectoral fin and armoured behind with a ridge of bony shields; two dorsal fins, a deeply
    # forked yellowish tail.
    "hmackerel": {
        "L": 0.8,
        "seed": 9,
        "prof": [(0.0, 0, 0, 0), (0.02, 0.03, 0.028, 0.024), (0.07, 0.07, 0.062, 0.045), (0.18, 0.115, 0.1, 0.06), (0.35, 0.13, 0.12, 0.062), (0.52, 0.12, 0.112, 0.056), (0.7, 0.085, 0.08, 0.042), (0.88, 0.042, 0.04, 0.03), (1.0, 0.03, 0.03, 0.026)],
        "gill": {"s": 0.24, "bow": 0.035, "lean": 0.03, "col": "#d8dcd4"},
        "mouth": {"s": 0.08, "y0": 0.0, "y1": 0.01, "depth": 0.008, "w": 0.007},
        "eyes": [{"s": 0.085, "y": 0.03, "r": 0.042}],
        "eye_paint": {"col": "#d8d4c0", "iris": 0.38, "pupil": 0.24},
        "skin": {
            "back": "#3a5a62", "flank": "#c2cac4", "belly": "#f4f6f2", "scale": 0.012, "rim": 0.12, "scale_relief": 0.04, "silver": 0.45, "rough": 0.24, "back_at": 0.7,
            "marks": [{"t": "spot1", "s": 0.225, "y": 0.06, "r": 0.016, "col": "#141414"}, {"t": "band", "col": "#d8c870", "y": 0.62, "w": 0.06, "mix": 0.3}, {"t": "scutes", "y": 0.5, "arch": 0.2, "s0": 0.42, "col": "#a8b0a8", "size": 0.022}],
        },
        "fins": [
            {"t": "dorsal", "s0": 0.3, "s1": 0.44, "edge": [(0, 0.03, 0.12), (0.2, 0.02, 0.11), (0.7, 0.02, 0.05), (1.0, 0.03, 0.015)], "rays": 8, "paint": fin("#7a8a80", "#6a7a72", spines=1.0, spine_n=8, notch=0.25)},
            {"t": "dorsal", "s0": 0.46, "s1": 0.86, "edge": [(0, 0.03, 0.09), (0.12, 0.03, 0.08), (0.5, 0.02, 0.045), (1.0, 0.03, 0.025)], "rays": 30, "paint": fin("#8a9a90", "#c8c080", rays=30)},
            {"t": "anal", "s0": 0.56, "s1": 0.86, "edge": [(0, 0.03, 0.07), (0.12, 0.03, 0.065), (0.5, 0.02, 0.04), (1.0, 0.03, 0.02)], "rays": 26, "paint": fin("#c8c0a0", "#d8cc80", rays=26)},
            {"t": "caudal", "edge": forked(0.32, 0.2, 0.06), "rays": 19, "paint": fin("#a8a880", "#d8c860", alpha=0.6, edge="#4a5040", edge_w=0.05)},
            {"t": "pair", "key": "pectoral", "s": 0.23, "y": -0.02, "len": 0.025, "dip": 0.55, "edge": [(0, 0.2, 0.05), (0.3, 0.18, 0.04), (1, 0.04, 0.01)], "rays": 18, "paint": fin("#b8bcb0", "#c8c4a0")},
            {"t": "pair", "key": "pelvic", "s": 0.3, "y": -0.11, "len": 0.02, "dip": 1.2, "edge": [(0, 0.07, 0.03), (0.5, 0.075, 0.025), (1, 0.04, 0.008)], "rays": 6, "paint": fin("#e0dcd0", "#e0dcd0")},
        ],
    },
    # 고등어: a mackerel, a spindle of a body, dark wavy bands over its blue-green back, silver-white below; two dorsal
    # fins far apart, five finlets above and below before a deeply forked tail.
    "mackerel": {
        "L": 0.8,
        "seed": 11,
        "prof": [(0.0, 0, 0, 0), (0.02, 0.028, 0.026, 0.024), (0.08, 0.07, 0.065, 0.056), (0.2, 0.1, 0.095, 0.074), (0.38, 0.11, 0.105, 0.078), (0.56, 0.1, 0.096, 0.07), (0.74, 0.07, 0.066, 0.048), (0.9, 0.034, 0.032, 0.03), (1.0, 0.024, 0.024, 0.028)],
        "gill": {"s": 0.235, "bow": 0.03, "lean": 0.03, "col": "#c8d4d0"},
        "mouth": {"s": 0.085, "y0": 0.0, "y1": 0.004, "depth": 0.008, "w": 0.007},
        "eyes": [{"s": 0.09, "y": 0.025, "r": 0.034}],
        "eye_paint": {"col": "#c8c8b8", "iris": 0.36, "pupil": 0.24},
        "skin": {
            "back": "#1d5a64", "flank": "#a8bcc0", "belly": "#f6f6f2", "rough": 0.22, "skin_relief": 0.0004, "skin_f": 500, "silver": 0.5, "back_at": 0.6, "belly_at": 0.3,
            "marks": [{"t": "waves", "col": "#0a1c22", "f": 18, "ymin": 0.56}, {"t": "keel", "y": 0.5, "s0": 0.86, "col": "#2a3a40"}],
        },
        "fins": [
            {"t": "dorsal", "s0": 0.3, "s1": 0.45, "edge": [(0, 0.03, 0.1), (0.2, 0.02, 0.09), (0.7, 0.01, 0.04), (1.0, 0.01, 0.01)], "rays": 10, "paint": fin("#5a6a6a", "#4a5a5a", spines=1.0, spine_n=10, notch=0.2)},
            {"t": "dorsal", "s0": 0.58, "s1": 0.67, "edge": [(0, 0.02, 0.06), (0.4, 0.03, 0.05), (1.0, 0.04, 0.012)], "rays": 11, "paint": fin("#6a7a7a", "#6a7a7a")},
            {"t": "anal", "s0": 0.6, "s1": 0.69, "edge": [(0, 0.02, 0.055), (0.4, 0.03, 0.045), (1.0, 0.04, 0.012)], "rays": 11, "paint": fin("#c0c4c0", "#c0c4c0")},
            {"t": "finlets", "key": "finlet", "where": "top", "s0": 0.7, "s1": 0.92, "count": 5, "h": 0.035, "paint": fin("#5a6a6a", "#5a6a6a", alpha=0.85)},
            {"t": "finlets", "key": "finlet", "where": "bottom", "s0": 0.71, "s1": 0.92, "count": 5, "h": 0.03, "paint": fin("#5a6a6a", "#5a6a6a", alpha=0.85)},
            {"t": "caudal", "edge": forked(0.3, 0.2, 0.05), "rays": 19, "paint": fin("#4a5a5e", "#3a4a4e", alpha=0.7)},
            {"t": "pair", "key": "pectoral", "s": 0.24, "y": 0.0, "len": 0.025, "dip": 0.6, "edge": [(0, 0.1, 0.045), (0.5, 0.11, 0.035), (1, 0.05, 0.01)], "rays": 18, "paint": fin("#6a7a7a", "#5a6a6a")},
            {"t": "pair", "key": "pelvic", "s": 0.3, "y": -0.09, "len": 0.02, "dip": 1.2, "edge": [(0, 0.06, 0.028), (0.5, 0.065, 0.022), (1, 0.03, 0.008)], "rays": 6, "paint": fin("#d8dcd8", "#d8dcd8")},
        ],
    },
    # 우럭: a rockfish, a big head and a wide upturned mouth, large eyes high up, mottled dark grey-brown with faint
    # bands; a long spiny dorsal fin with notched membranes before a soft rounded one, broad fanned pectorals.
    "rockfish": {
        "L": 0.83,
        "seed": 13,
        "prof": [(0.0, 0, 0, 0), (0.02, 0.035, 0.045, 0.035), (0.08, 0.1, 0.09, 0.068), (0.2, 0.17, 0.135, 0.092), (0.38, 0.195, 0.145, 0.088), (0.55, 0.17, 0.13, 0.074), (0.72, 0.12, 0.1, 0.054), (0.88, 0.078, 0.074, 0.036), (1.0, 0.07, 0.068, 0.026)],
        "gill": {"s": 0.27, "bow": 0.05, "lean": 0.02, "col": "#5a5244"},
        "mouth": {"s": 0.13, "y0": 0.0, "y1": 0.025, "depth": 0.013, "w": 0.011, "lip": "#5a5040"},
        "eyes": [{"s": 0.12, "y": 0.08, "r": 0.045, "up": 0.25}],
        "eye_paint": {"col": "#a88a40", "iris": 0.36, "pupil": 0.22},
        "skin": {
            "back": "#24201a", "flank": "#4c4438", "belly": "#b8b0a0", "scale": 0.024, "rim": 0.3, "rim_col": "#1a1610", "rim_mix": 0.3, "scale_relief": 0.09, "rough": 0.34, "back_at": 0.55, "belly_at": 0.18,
            "lateral": {"y": 0.66, "col": "#6a6050", "arch": 0.05, "mix": 0.35},
            "marks": [{"t": "mottle", "col": "#14120e", "f": 10, "cut": 0.54, "mix": 0.55, "ymin": 0.2}, {"t": "bars", "col": "#16140f", "n": 5, "width": 0.3, "ymin": 0.35, "mix": 0.4, "s0": 0.25}, {"t": "spots", "col": "#7a7060", "size": 0.012, "density": 0.35, "ymin": 0.2, "r": 0.25, "mix": 0.5}],
        },
        "fins": [
            {"t": "dorsal", "s0": 0.24, "s1": 0.6, "edge": [(0, 0.02, 0.09), (0.15, 0.02, 0.13), (0.45, 0.02, 0.12), (0.85, 0.02, 0.06), (1.0, 0.02, 0.05)], "rays": 13, "paint": fin("#2e2a22", "#3a342a", spines=1.0, spine_n=13, notch=0.32, spine="#8a8070", alpha=0.7, spots="#14120e", spot_f=7)},
            {"t": "dorsal", "s0": 0.6, "s1": 0.86, "edge": [(0, 0.02, 0.08), (0.3, 0.02, 0.11), (0.75, 0.04, 0.09), (1.0, 0.06, 0.03)], "rays": 13, "paint": fin("#2e2a22", "#3a342a", alpha=0.68, spots="#14120e", spot_f=7)},
            {"t": "anal", "s0": 0.66, "s1": 0.82, "edge": [(0, 0.03, 0.06), (0.25, 0.03, 0.1), (0.75, 0.05, 0.085), (1.0, 0.06, 0.03)], "rays": 9, "paint": fin("#2e2a22", "#3a342a", spines=0.3, spine_n=3, notch=0.2, alpha=0.7)},
            {"t": "caudal", "edge": [(0, 0.2, 0.13), (0.3, 0.23, 0.07), (0.5, 0.23, 0.0), (0.7, 0.23, -0.07), (1, 0.2, -0.13)], "rays": 17, "paint": fin("#2e2a22", "#3a342a", alpha=0.7, spots="#14120e", spot_f=6)},
            {"t": "pair", "key": "pectoral", "s": 0.26, "y": -0.03, "len": 0.06, "dip": 0.7, "edge": [(0, 0.12, 0.08), (0.4, 0.17, 0.08), (0.8, 0.15, 0.05), (1, 0.1, 0.02)], "rays": 17, "cup": 0.01, "paint": fin("#3a342a", "#4a4234", alpha=0.68, spots="#14120e", spot_f=6)},
            {"t": "pair", "key": "pelvic", "s": 0.3, "y": -0.13, "len": 0.025, "dip": 1.2, "edge": [(0, 0.1, 0.045), (0.5, 0.1, 0.035), (1, 0.05, 0.01)], "rays": 6, "paint": fin("#3a342a", "#3a342a", spines=0.2, spine_n=1, notch=0.0)},
        ],
    },
    # 장어: an eel, a long round body, slimy and scaleless, dark olive above, yellowish below; one long low fin from
    # behind its head round the pointed tail to its belly; small rounded pectorals, a small eye.
    "eel": {
        "L": 0.97,
        "seed": 15,
        "prof": [(0.0, 0, 0, 0), (0.015, 0.012, 0.014, 0.012), (0.05, 0.022, 0.024, 0.022), (0.12, 0.034, 0.035, 0.033), (0.3, 0.043, 0.045, 0.04), (0.55, 0.042, 0.044, 0.036), (0.75, 0.035, 0.036, 0.026), (0.9, 0.024, 0.024, 0.015), (1.0, 0.012, 0.012, 0.007)],
        "gill": None,
        "mouth": {"s": 0.035, "y0": -0.001, "y1": -0.004, "depth": 0.004, "w": 0.004},
        "eyes": [{"s": 0.03, "y": 0.012, "r": 0.008}],
        "eye_paint": {"col": "#a89050", "iris": 0.4, "pupil": 0.26},
        "skin": {
            "back": "#1e2216", "flank": "#3e3e24", "belly": "#d8cc96", "rough": 0.16, "skin_relief": 0.0003, "skin_f": 300, "back_at": 0.5, "belly_at": 0.26, "mottle": 0.15,
            "lateral": {"y": 0.5, "col": "#5a5a38", "mix": 0.3},
            "marks": [{"t": "wrinkles", "f": 160, "h": 0.0004}],
        },
        "fins": [
            {"t": "dorsal", "s0": 0.3, "s1": 0.995, "edge": [(0, 0.02, 0.012), (0.1, 0.02, 0.032), (0.6, 0.02, 0.036), (1.0, 0.0, 0.03)], "rays": 60, "ripple": 0.002, "paint": fin("#2a2a1c", "#3a3a24", alpha=0.6, rays=60, edge="#5a5a34", edge_w=0.12)},
            {"t": "anal", "s0": 0.42, "s1": 0.995, "edge": [(0, 0.02, 0.01), (0.1, 0.02, 0.026), (0.6, 0.02, 0.032), (1.0, 0.0, 0.028)], "rays": 54, "ripple": 0.002, "paint": fin("#5a5634", "#3a3a24", alpha=0.6, rays=54, edge="#5a5a34", edge_w=0.12)},
            {"t": "caudal", "s": 0.985, "edge": [(0, 0.0, 0.035), (0.3, 0.03, 0.02), (0.5, 0.035, 0.0), (0.7, 0.03, -0.02), (1, 0.0, -0.032)], "rays": 10, "paint": fin("#2a2a1c", "#3a3a24", alpha=0.65)},
            {"t": "pair", "key": "pectoral", "s": 0.11, "y": -0.005, "len": 0.012, "dip": 0.3, "edge": [(0, 0.025, 0.02), (0.5, 0.035, 0.025), (1, 0.02, 0.01)], "rays": 12, "paint": fin("#4a4a2c", "#3a3a24", alpha=0.65)},
        ],
    },
    # 감성돔: a black porgy, a deep, flattened oval with a steep forehead and thick lips, dark silvery grey with faint
    # upright bands, big scales; a strong spiny dorsal fin, a forked tail, dark fins.
    "porgy": {
        "L": 0.8,
        "seed": 17,
        "prof": [(0.0, 0, 0, 0), (0.02, 0.04, 0.034, 0.028), (0.07, 0.1, 0.07, 0.052), (0.15, 0.17, 0.11, 0.066), (0.28, 0.235, 0.155, 0.074), (0.42, 0.25, 0.17, 0.074), (0.58, 0.225, 0.155, 0.066), (0.75, 0.15, 0.11, 0.046), (0.9, 0.082, 0.072, 0.028), (1.0, 0.074, 0.068, 0.022)],
        "gill": {"s": 0.25, "bow": 0.04, "lean": 0.03, "col": "#7a8086"},
        "mouth": {"s": 0.06, "y0": -0.002, "y1": -0.012, "depth": 0.009, "w": 0.009, "lip": "#8a8e92"},
        "eyes": [{"s": 0.12, "y": 0.07, "r": 0.038}],
        "eye_paint": {"col": "#b0b4b0", "iris": 0.36, "pupil": 0.22},
        "skin": {
            "back": "#262a30", "flank": "#7e868c", "belly": "#e6e8ea", "scale": 0.034, "rim": 0.35, "rim_col": "#1e2226", "rim_mix": 0.25, "scale_relief": 0.1, "silver": 0.35, "rough": 0.28, "back_at": 0.6,
            "lateral": {"y": 0.7, "col": "#3a3e44", "arch": 0.04, "mix": 0.4},
            "marks": [{"t": "bars", "col": "#2a2e34", "n": 6, "width": 0.28, "ymin": 0.3, "mix": 0.3, "s0": 0.22}],
        },
        "fins": [
            {"t": "dorsal", "s0": 0.3, "s1": 0.62, "edge": [(0, 0.03, 0.12), (0.2, 0.03, 0.15), (0.5, 0.03, 0.13), (1.0, 0.02, 0.07)], "rays": 11, "paint": fin("#2a2e34", "#22262a", spines=1.0, spine_n=11, notch=0.25, spine="#6a6e72", alpha=0.72)},
            {"t": "dorsal", "s0": 0.62, "s1": 0.84, "edge": [(0, 0.02, 0.07), (0.3, 0.03, 0.08), (0.8, 0.05, 0.06), (1.0, 0.06, 0.02)], "rays": 11, "paint": fin("#2a2e34", "#22262a", alpha=0.65)},
            {"t": "anal", "s0": 0.66, "s1": 0.84, "edge": [(0, 0.04, 0.08), (0.2, 0.04, 0.09), (0.7, 0.05, 0.06), (1.0, 0.06, 0.02)], "rays": 10, "paint": fin("#2a2e34", "#22262a", spines=0.25, spine_n=3, notch=0.2, alpha=0.7)},
            {"t": "caudal", "edge": forked(0.3, 0.2, 0.12), "rays": 17, "paint": fin("#2a2e34", "#1e2226", alpha=0.68, edge="#141618", edge_w=0.08)},
            {"t": "pair", "key": "pectoral", "s": 0.23, "y": -0.04, "len": 0.025, "dip": 0.6, "edge": [(0, 0.2, 0.05), (0.3, 0.19, 0.045), (1, 0.05, 0.01)], "rays": 15, "paint": fin("#4a4e54", "#3a3e44")},
            {"t": "pair", "key": "pelvic", "s": 0.3, "y": -0.15, "len": 0.025, "dip": 1.25, "edge": [(0, 0.1, 0.045), (0.5, 0.1, 0.035), (1, 0.05, 0.01)], "rays": 6, "paint": fin("#2a2e34", "#22262a", spines=0.2, spine_n=1, notch=0.0, alpha=0.7)},
        ],
    },
    # 광어: an olive flounder, a broad thin oval with both eyes on its upper (+z) side, olive-brown flecked with pale
    # and dark spots above, white beneath; one fin fringing all the way along its back, another along its belly.
    "flatfish": {
        "L": 0.86,
        "seed": 19,
        "bulge": 1.5,
        "prof": [(0.0, 0, 0, 0), (0.02, 0.04, 0.035, 0.016), (0.07, 0.11, 0.08, 0.026), (0.16, 0.18, 0.15, 0.034), (0.32, 0.215, 0.2, 0.038), (0.5, 0.21, 0.2, 0.036), (0.68, 0.17, 0.16, 0.03), (0.85, 0.09, 0.085, 0.02), (1.0, 0.055, 0.052, 0.014)],
        "gill": {"s": 0.2, "bow": 0.06, "lean": 0.04, "col": "#6a5a40"},
        "mouth": {"s": 0.1, "y0": 0.0, "y1": -0.04, "depth": 0.007, "w": 0.008},
        "eyes": [{"s": 0.1, "y": 0.085, "r": 0.03, "sides": (1,), "fwd": 0.1}, {"s": 0.13, "y": 0.025, "r": 0.03, "sides": (1,), "fwd": 0.1}],
        "eye_paint": {"col": "#b89a50", "iris": 0.38, "pupil": 0.22, "squash": 0.4},
        "skin": {
            "back": "#4a3c26", "flank": "#5e4e34", "belly": "#5a4a30", "under": "#f2eee4", "scale": 0.01, "rim": 0.15, "scale_relief": 0.04, "rough": 0.3, "mottle": 0.35, "mottle_f": 8,
            "lateral": {"y": 0.5, "col": "#7a6a4a", "arch": 0.12, "arch_end": 0.4, "mix": 0.4},
            "marks": [{"t": "spots", "col": "#2a2014", "size": 0.03, "density": 0.45, "r": 0.34, "side": 1}, {"t": "spots", "col": "#c8b890", "size": 0.02, "density": 0.3, "r": 0.22, "side": 1, "seed": 8, "mix": 0.6}, {"t": "spots", "col": "#2a2014", "size": 0.03, "density": 0.22, "r": 0.26, "side": 1, "seed": 12, "ring": "#a89870"}],
        },
        "fins": [
            {"t": "dorsal", "s0": 0.06, "s1": 0.97, "edge": [(0, 0.01, 0.02), (0.1, 0.02, 0.06), (0.5, 0.02, 0.075), (0.85, 0.02, 0.06), (1.0, 0.03, 0.02)], "rays": 70, "ripple": 0.003, "paint": fin("#4a3c26", "#3a2e1c", alpha=0.75, rays=70, spots="#22180e", spot_f=14, spot_squash=0.25)},
            {"t": "anal", "s0": 0.27, "s1": 0.97, "edge": [(0, 0.01, 0.02), (0.1, 0.02, 0.06), (0.5, 0.02, 0.07), (0.85, 0.02, 0.055), (1.0, 0.03, 0.02)], "rays": 55, "ripple": 0.003, "paint": fin("#4a3c26", "#3a2e1c", alpha=0.75, rays=55, spots="#22180e", spot_f=12, spot_squash=0.25)},
            {"t": "caudal", "edge": rounded(0.17, 0.08), "rays": 17, "paint": fin("#4a3c26", "#3a2e1c", alpha=0.75, spots="#22180e", spot_f=6)},
            {"t": "pair", "key": "pectoral", "s": 0.21, "y": 0.0, "len": 0.02, "dip": -0.2, "edge": [(0, 0.08, 0.04), (0.5, 0.09, 0.035), (1, 0.04, 0.01)], "rays": 11, "paint": fin("#4a3c26", "#3a2e1c", alpha=0.7)},
        ],
    },
    # 방어: a yellowtail amberjack, long and torpedo-shaped, steel-blue above and silver below with a yellow stripe from
    # its eye to its tail; a low, long second dorsal fin and a deeply forked yellow tail.
    "yellowtail": {
        "L": 0.8,
        "seed": 21,
        "prof": [(0.0, 0, 0, 0), (0.02, 0.03, 0.03, 0.026), (0.08, 0.075, 0.068, 0.056), (0.2, 0.11, 0.1, 0.072), (0.38, 0.122, 0.112, 0.078), (0.56, 0.11, 0.1, 0.07), (0.74, 0.075, 0.07, 0.05), (0.9, 0.036, 0.034, 0.028), (1.0, 0.028, 0.026, 0.026)],
        "gill": {"s": 0.24, "bow": 0.035, "lean": 0.03, "col": "#c8d0d4"},
        "mouth": {"s": 0.09, "y0": 0.0, "y1": -0.004, "depth": 0.008, "w": 0.008},
        "eyes": [{"s": 0.085, "y": 0.025, "r": 0.03}],
        "eye_paint": {"col": "#c8c0a0", "iris": 0.36, "pupil": 0.22},
        "skin": {
            "back": "#24405e", "flank": "#a6b4c0", "belly": "#f4f4f0", "scale": 0.01, "rim": 0.1, "scale_relief": 0.03, "silver": 0.45, "rough": 0.24, "back_at": 0.64, "belly_at": 0.28,
            "marks": [{"t": "band", "col": "#e4c838", "y": 0.56, "w": 0.06, "mix": 0.85, "s0": 0.06, "tilt": -0.04}, {"t": "keel", "y": 0.5, "s0": 0.88, "col": "#b8a040"}],
        },
        "fins": [
            {"t": "dorsal", "s0": 0.3, "s1": 0.38, "edge": [(0, 0.01, 0.03), (0.5, 0.01, 0.035), (1.0, 0.01, 0.015)], "rays": 6, "paint": fin("#4a5a6a", "#4a5a6a", spines=1.0, spine_n=6, notch=0.3)},
            {"t": "dorsal", "s0": 0.4, "s1": 0.84, "edge": [(0, 0.03, 0.1), (0.08, 0.03, 0.085), (0.3, 0.02, 0.04), (1.0, 0.02, 0.025)], "rays": 32, "paint": fin("#5a6a5a", "#d8c040", rays=32)},
            {"t": "anal", "s0": 0.6, "s1": 0.84, "edge": [(0, 0.03, 0.075), (0.1, 0.03, 0.065), (0.4, 0.02, 0.035), (1.0, 0.02, 0.02)], "rays": 20, "paint": fin("#d8d4b8", "#e8d060", rays=20)},
            {"t": "caudal", "edge": forked(0.33, 0.21, 0.06), "rays": 19, "paint": fin("#c8a830", "#e8c830", alpha=0.7)},
            {"t": "pair", "key": "pectoral", "s": 0.24, "y": -0.01, "len": 0.025, "dip": 0.6, "edge": [(0, 0.11, 0.04), (0.5, 0.12, 0.032), (1, 0.05, 0.01)], "rays": 18, "paint": fin("#b8b8a0", "#d8c860")},
            {"t": "pair", "key": "pelvic", "s": 0.3, "y": -0.095, "len": 0.02, "dip": 1.2, "edge": [(0, 0.08, 0.035), (0.5, 0.085, 0.028), (1, 0.04, 0.008)], "rays": 6, "paint": fin("#e8e0c0", "#e8d070")},
        ],
    },
    # 참치: a bluefin tuna, a thick torpedo, deep metallic navy above and silver below with faint pale flecks; a short
    # spiny dorsal fin, a tall sickle second dorsal and anal fin, yellow finlets edged in black, keels on its slender
    # tail stock and a high crescent tail.
    "tuna": {
        "L": 0.84,
        "seed": 23,
        "p": 2.1,
        "prof": [(0.0, 0, 0, 0), (0.02, 0.04, 0.044, 0.034), (0.08, 0.1, 0.1, 0.082), (0.2, 0.15, 0.148, 0.122), (0.36, 0.172, 0.165, 0.136), (0.52, 0.155, 0.148, 0.118), (0.7, 0.1, 0.095, 0.078), (0.86, 0.042, 0.04, 0.04), (1.0, 0.024, 0.024, 0.04)],
        "gill": {"s": 0.25, "bow": 0.04, "lean": 0.03, "col": "#a8b0bc"},
        "mouth": {"s": 0.075, "y0": 0.0, "y1": 0.0, "depth": 0.008, "w": 0.008},
        "eyes": [{"s": 0.085, "y": 0.035, "r": 0.03}],
        "eye_paint": {"col": "#6a7070", "iris": 0.4, "pupil": 0.26},
        "skin": {
            "back": "#0c1a32", "flank": "#8a98a8", "belly": "#eef0f2", "rough": 0.2, "skin_relief": 0.0003, "skin_f": 500, "silver": 0.55, "metal": 0.08, "back_at": 0.6, "belly_at": 0.3,
            "marks": [{"t": "spots", "col": "#d8e0e8", "size": 0.012, "density": 0.4, "ymin": 0.1, "ymax": 0.5, "r": 0.22, "squash": 0.35, "mix": 0.5}, {"t": "keel", "y": 0.5, "s0": 0.84, "col": "#1a2430"}],
        },
        "fins": [
            {"t": "dorsal", "s0": 0.3, "s1": 0.46, "edge": [(0, 0.03, 0.085), (0.2, 0.03, 0.08), (0.7, 0.02, 0.03), (1.0, 0.01, 0.01)], "rays": 13, "paint": fin("#1a2a40", "#1a2a40", spines=1.0, spine_n=13, notch=0.25, alpha=0.8)},
            {"t": "dorsal", "s0": 0.48, "s1": 0.58, "edge": [(0, 0.1, 0.2), (0.15, 0.1, 0.17), (0.5, 0.05, 0.06), (1.0, 0.03, 0.02)], "rays": 13, "paint": fin("#2a3040", "#5a5a40", alpha=0.85)},
            {"t": "anal", "s0": 0.54, "s1": 0.63, "edge": [(0, 0.1, 0.18), (0.15, 0.1, 0.15), (0.5, 0.05, 0.05), (1.0, 0.03, 0.02)], "rays": 13, "paint": fin("#a8acb0", "#a8a880", alpha=0.85)},
            {"t": "finlets", "key": "finlet", "where": "top", "s0": 0.62, "s1": 0.9, "count": 8, "h": 0.04, "paint": fin("#f0c830", "#e8b820", alpha=0.98, edge="#1a1a14", edge_w=0.25, opaque=0.95)},
            {"t": "finlets", "key": "finlet", "where": "bottom", "s0": 0.66, "s1": 0.9, "count": 7, "h": 0.035, "paint": fin("#f0c830", "#e8b820", alpha=0.98, edge="#1a1a14", edge_w=0.25, opaque=0.95)},
            {"t": "caudal", "edge": lunate(0.26, 0.34, 0.04), "rays": 19, "paint": fin("#1a2436", "#141c2a", alpha=0.9, opaque=0.9)},
            {"t": "pair", "key": "pectoral", "s": 0.25, "y": 0.02, "len": 0.03, "dip": 0.45, "edge": [(0, 0.2, 0.04), (0.3, 0.19, 0.035), (1, 0.05, 0.01)], "rays": 18, "paint": fin("#1e2838", "#1a2232", alpha=0.85)},
            {"t": "pair", "key": "pelvic", "s": 0.29, "y": -0.13, "len": 0.02, "dip": 1.2, "edge": [(0, 0.07, 0.03), (0.5, 0.07, 0.025), (1, 0.035, 0.008)], "rays": 6, "paint": fin("#c8ccd0", "#a8acb0")},
        ],
    },
    # 청새치: a marlin, its upper jaw drawn out into a long spear, a tall sail of a dorsal fin at the front, long narrow
    # pectorals, a great crescent tail; cobalt above with pale blue upright stripes, silver-white below.
    "marlin": {
        "L": 0.83,
        "seed": 25,
        "prof": [(0.0, 0, 0, 0), (0.02, 0.026, 0.028, 0.022), (0.08, 0.07, 0.07, 0.05), (0.2, 0.115, 0.11, 0.07), (0.36, 0.135, 0.125, 0.076), (0.52, 0.125, 0.11, 0.07), (0.7, 0.085, 0.075, 0.05), (0.88, 0.036, 0.034, 0.032), (1.0, 0.024, 0.024, 0.032)],
        "gill": {"s": 0.21, "bow": 0.04, "lean": 0.03, "col": "#a8b4c4"},
        "mouth": {"s": 0.07, "y0": -0.004, "y1": -0.008, "depth": 0.006, "w": 0.006},
        "eyes": [{"s": 0.075, "y": 0.02, "r": 0.024}],
        "eye_paint": {"col": "#3a4a5a", "iris": 0.4, "pupil": 0.26},
        "skin": {
            "back": "#0a2452", "flank": "#5a7aa8", "belly": "#eef2f4", "rough": 0.2, "skin_relief": 0.0004, "skin_f": 400, "silver": 0.45, "back_at": 0.6, "belly_at": 0.32,
            "marks": [{"t": "bars", "col": "#8ac0ff", "n": 15, "width": 0.18, "ymin": 0.3, "mix": 0.55, "s0": 0.2, "s1": 0.9, "wavy": 0.1}, {"t": "keel", "y": 0.5, "s0": 0.86, "col": "#0a1a30"}],
        },
        "fins": [
            {"t": "dorsal", "s0": 0.13, "s1": 0.78, "edge": [(0, 0.0, 0.36), (0.06, 0.05, 0.34), (0.2, 0.05, 0.2), (0.4, 0.03, 0.12), (0.8, 0.02, 0.08), (1.0, 0.02, 0.03)], "rays": 40, "paint": fin("#0e2a5e", "#1a3a7a", rays=40, alpha=0.78, spots="#06142e", spot_f=9)},
            {"t": "dorsal", "s0": 0.85, "s1": 0.9, "edge": [(0, 0.02, 0.04), (0.5, 0.03, 0.035), (1.0, 0.03, 0.01)], "rays": 6, "paint": fin("#0e2a5e", "#0e2a5e")},
            {"t": "anal", "s0": 0.56, "s1": 0.72, "edge": [(0, 0.06, 0.13), (0.2, 0.05, 0.11), (0.6, 0.02, 0.05), (1.0, 0.02, 0.02)], "rays": 13, "paint": fin("#a8b4c8", "#6a7a98", alpha=0.75)},
            {"t": "caudal", "edge": lunate(0.32, 0.42, 0.05), "rays": 19, "paint": fin("#0e1e3a", "#0a1830", alpha=0.9, opaque=0.9)},
            {"t": "pair", "key": "pectoral", "s": 0.22, "y": -0.04, "len": 0.025, "dip": 0.9, "edge": [(0, 0.26, 0.035), (0.3, 0.24, 0.03), (1, 0.05, 0.008)], "rays": 16, "paint": fin("#1a2a48", "#1a2a48", alpha=0.85)},
            {"t": "pair", "key": "pelvic", "s": 0.27, "y": -0.1, "len": 0.01, "dip": 1.3, "edge": [(0, 0.2, 0.012), (0.5, 0.2, 0.01), (1, 0.18, 0.004)], "rays": 3, "paint": fin("#1a2a48", "#1a2a48", alpha=0.9)},
        ],
        "tubes": [{"key": "bill", "pair": False, "path": [(0.005, 0.002, 0.0), (0.1, 0.0, 0.0), (0.22, -0.006, 0.0), (0.34, -0.012, 0.0)], "r0": 0.018, "r1": 0.002, "col": "#20283a", "tip": "#3a4458", "rough": 0.3}],
    },
    # 상어: a shark, a grey back and a white belly sharply parted, a pointed snout over an underslung mouth, five gill
    # slits, a tall triangular first dorsal fin, broad pectorals and a tail whose upper lobe is the longer; its skin
    # of fine denticles.
    "shark": {
        "L": 0.76,
        "seed": 27,
        "p": 2.15,
        "prof": [(0.0, 0, 0, 0), (0.02, 0.022, 0.024, 0.026), (0.08, 0.06, 0.062, 0.062), (0.2, 0.1, 0.1, 0.095), (0.35, 0.122, 0.11, 0.105), (0.5, 0.118, 0.1, 0.092), (0.68, 0.08, 0.068, 0.058), (0.86, 0.042, 0.035, 0.03), (1.0, 0.03, 0.024, 0.022)],
        "gill": None,
        "mouth": {"s": 0.12, "y0": -0.04, "y1": -0.06, "depth": 0.01, "w": 0.008},
        "eyes": [{"s": 0.1, "y": 0.025, "r": 0.016}],
        "eye_paint": {"col": "#20282a", "iris": 0.44, "pupil": 0.3, "ring": "#0a0c0e"},
        "skin": {
            "back": "#4e5a64", "flank": "#6e7a84", "belly": "#f2f2ee", "rough": 0.5, "skin_relief": 0.0007, "skin_f": 600, "back_at": 0.55, "belly_at": 0.4, "wobble": 0.02, "mottle": 0.1,
            "marks": [{"t": "slits", "s0": 0.21, "s1": 0.28, "n": 5}, {"t": "keel", "y": 0.5, "s0": 0.88, "col": "#3a444c"}],
        },
        "fins": [
            {"t": "dorsal", "s0": 0.36, "s1": 0.5, "edge": [(0, 0.1, 0.24), (0.3, 0.12, 0.2), (0.75, 0.1, 0.06), (1.0, 0.12, 0.03)], "rays": 6, "paint": fin("#4a5660", "#3e4a54", alpha=1.0, ray_alpha=0, opaque=1.0, ray_mix=0.08, edge="#2a3238", edge_w=0.06)},
            {"t": "dorsal", "s0": 0.8, "s1": 0.85, "edge": [(0, 0.03, 0.05), (0.5, 0.04, 0.04), (1.0, 0.05, 0.01)], "rays": 3, "paint": fin("#4a5660", "#3e4a54", alpha=1.0, opaque=1.0, ray_mix=0.08)},
            {"t": "anal", "s0": 0.78, "s1": 0.83, "edge": [(0, 0.03, 0.045), (0.5, 0.04, 0.035), (1.0, 0.05, 0.01)], "rays": 3, "paint": fin("#b8bcbc", "#9aa0a4", alpha=1.0, opaque=1.0, ray_mix=0.08)},
            {"t": "caudal", "edge": [(0, 0.46, 0.27), (0.12, 0.38, 0.19), (0.38, 0.12, 0.03), (0.5, 0.1, -0.01), (0.72, 0.15, -0.07), (0.9, 0.2, -0.14), (1, 0.12, -0.11)], "rays": 9, "paint": fin("#4a5660", "#3a444e", alpha=1.0, opaque=1.0, ray_mix=0.08)},
            {"t": "pair", "key": "pectoral", "s": 0.27, "y": -0.07, "len": 0.08, "dip": 0.35, "edge": [(0, 0.12, 0.22), (0.4, 0.17, 0.2), (0.8, 0.12, 0.08), (1, 0.08, 0.02)], "rays": 6, "paint": fin("#4a5660", "#3e4a54", alpha=1.0, opaque=1.0, ray_mix=0.08)},
            {"t": "pair", "key": "pelvic", "s": 0.62, "y": -0.06, "len": 0.04, "dip": 0.9, "edge": [(0, 0.06, 0.06), (0.5, 0.07, 0.05), (1, 0.05, 0.015)], "rays": 4, "paint": fin("#5a646c", "#4a5660", alpha=1.0, opaque=1.0, ray_mix=0.08)},
        ],
    },
    # 고래: a small baleen whale (a rorqual, original in its marks), a pointed head with a long mouthline, grooves down
    # its throat, a blowhole, slate-grey with a white belly and a white band across each flipper, a small hooked
    # dorsal fin and broad flukes lying flat.
    "whale": {
        "L": 0.88,
        "seed": 29,
        "p": 2.05,
        "prof": [(0.0, 0, 0, 0), (0.02, 0.022, 0.03, 0.03), (0.08, 0.055, 0.08, 0.075), (0.2, 0.1, 0.13, 0.12), (0.36, 0.13, 0.15, 0.14), (0.52, 0.125, 0.135, 0.125), (0.68, 0.09, 0.095, 0.08), (0.84, 0.055, 0.058, 0.036), (1.0, 0.03, 0.03, 0.022)],
        "gill": None,
        "mouth": {"s": 0.22, "y0": -0.005, "y1": -0.035, "depth": 0.008, "w": 0.006},
        "eyes": [{"s": 0.235, "y": -0.03, "r": 0.012}],
        "eye_paint": {"col": "#1a1a1a", "iris": 0.44, "pupil": 0.3, "ring": "#0a0a0a"},
        "skin": {
            "back": "#1e2630", "flank": "#36414e", "belly": "#e8eaea", "rough": 0.3, "skin_relief": 0.0004, "skin_f": 200, "back_at": 0.5, "belly_at": 0.3, "wobble": 0.1,
            "marks": [{"t": "pleats", "s1": 0.45, "f": 90, "ymax": 0.35}, {"t": "blowhole", "s": 0.17}, {"t": "wrinkles", "f": 60, "h": 0.0006}, {"t": "mottle", "col": "#525e6a", "f": 6, "cut": 0.6, "mix": 0.25, "ymin": 0.3}],
        },
        "fins": [
            {"t": "dorsal", "s0": 0.66, "s1": 0.74, "edge": [(0, 0.06, 0.06), (0.4, 0.07, 0.06), (0.8, 0.06, 0.025), (1.0, 0.05, 0.01)], "rays": 3, "paint": fin("#1e2630", "#1a2028", alpha=1.0, opaque=1.0, ray_mix=0.0)},
            {"t": "fluke", "edge": [(0, 0.22, -0.3), (0.15, 0.16, -0.22), (0.4, 0.06, -0.04), (0.5, 0.07, 0.0), (0.6, 0.06, 0.04), (0.85, 0.16, 0.22), (1, 0.22, 0.3)], "rays": 3, "paint": fin("#1e2630", "#161c24", alpha=1.0, opaque=1.0, ray_mix=0.0)},
            {"t": "pair", "key": "pectoral", "s": 0.3, "y": -0.1, "len": 0.06, "dip": 0.9, "edge": [(0, 0.14, 0.16), (0.4, 0.16, 0.15), (0.8, 0.12, 0.06), (1, 0.08, 0.02)], "rays": 2, "paint": fin("#2a323c", "#e8eaea", alpha=1.0, opaque=1.0, ray_mix=0.0)},
        ],
    },
}

# The slender paired fins ripple less than the broad ones.
for _spec in KINDS.values():
    for _f in _spec["fins"]:
        _f.setdefault("ripple", 0.0018 if _f["t"] == "pair" else 0.0025)
