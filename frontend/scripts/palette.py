"""Build the Rembug four-family palette in OKLCH and verify every pair.

Emitted hexes are gamut-mapped by chroma reduction (holds L and H), which is
what the browser does for oklch() too — so authored hex and derived ramp agree.
"""

import math

def srgb_to_lin(c):
    c = c / 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

def lin_to_srgb(c):
    c = max(0.0, min(1.0, c))
    return 12.92 * c if c <= 0.0031308 else 1.055 * (c ** (1 / 2.4)) - 0.055

def oklch_to_rgb(L, C, H):
    a = C * math.cos(math.radians(H))
    b = C * math.sin(math.radians(H))
    l_ = L + 0.3963377774 * a + 0.2158037573 * b
    m_ = L - 0.1055613458 * a - 0.0638541728 * b
    s_ = L - 0.0894841775 * a - 1.2914855480 * b
    l, m, s = l_ ** 3, m_ ** 3, s_ ** 3
    return (
        4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
    )

def in_gamut(rgb, eps=1e-4):
    return all(-eps <= v <= 1 + eps for v in rgb)

def to_hex(L, C, H):
    # reduce chroma until the colour fits sRGB (holds L and H)
    lo, hi = 0.0, C
    if in_gamut(oklch_to_rgb(L, C, H)):
        rgb = oklch_to_rgb(L, C, H)
    else:
        for _ in range(40):
            mid = (lo + hi) / 2
            if in_gamut(oklch_to_rgb(L, mid, H)):
                lo = mid
            else:
                hi = mid
        rgb = oklch_to_rgb(L, lo, H)
    return "#%02x%02x%02x" % tuple(round(lin_to_srgb(v) * 255) for v in rgb)

def lum(h):
    h = h.lstrip("#")
    r, g, b = (srgb_to_lin(int(h[i:i + 2], 16)) for i in (0, 2, 4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b

def contrast(h1, h2):
    a, b = lum(h1), lum(h2)
    hi, lo = max(a, b), min(a, b)
    return (hi + 0.05) / (lo + 0.05)

# ---------------------------------------------------------------- families
# Hue anchors, spread wide enough that no two families read as "the same colour".
FAMILIES = [
    # name,        ink L, ink C, hue,  soft L, soft C
    ("indigo",     0.235, 0.075, 282,   0.925, 0.040),  # cover cloth, seals
    ("vermilion",  0.510, 0.170,  29,   0.920, 0.035),  # the stamp (kept from contract)
    ("moss",       0.380, 0.070, 156,   0.915, 0.035),  # settled money
    ("brass",      0.600, 0.095,  85,   0.880, 0.055),  # accent metadata / rules
]

def family(ink_l, ink_c, hue, soft_l, soft_c):
    return {
        "base": to_hex(ink_l, ink_c, hue),
        "soft": to_hex(soft_l, soft_c, hue),
        "deep": to_hex(0.80, ink_c * 0.55, hue),
        "inline": to_hex(0.30, ink_c * 0.95, hue),
        # On the dark hero the same family needs a lifted, less-chromatic step:
        # vermilion at 51% L only reaches 3.0:1 on the cover.
        "lift": to_hex(min(0.92, ink_l + 0.16), ink_c * 0.72, hue),
        "hue": hue,
    }

fams = {}
for name, il, ic, hue, sl, sc in FAMILIES:
    fams[name] = family(il, ic, hue, sl, sc)
    fams[name]["hue"] = hue

# ------------------------------------------------------------------ paper
# Two-pole: the hero is a solvent-dark indigo; the ledger is warm paper.
DARK = {
    "cover": to_hex(0.175, 0.055, 282),
    "cover_deep": to_hex(0.125, 0.048, 284),
    "cover_raise": to_hex(0.245, 0.060, 282),
    "on_cover": to_hex(0.955, 0.020, 275),
}

LIGHT = {
    "paper": "#f2efe6",
    "paper_deep": to_hex(0.905, 0.028, 84),
    "rail": to_hex(0.868, 0.030, 84),
    "ink": to_hex(0.215, 0.020, 150),
    "ink_soft": to_hex(0.445, 0.018, 150),
    "rule": to_hex(0.835, 0.026, 84),
}

print("=== families ===")
for name, f in fams.items():
    print(f"{name:10s} base {f['base']}  inline {f['inline']}  deep {f['deep']}  soft {f['soft']}  (h{f['hue']})")

print("\n=== paper ===")
for k, v in {**DARK, **LIGHT}.items():
    print(f"{k:12s} {v}")

print("\n=== contrast on paper ===")
paper = LIGHT["paper"]
checks = [
    ("ink", LIGHT["ink"]), ("ink_soft", LIGHT["ink_soft"]),
    ("indigo inline", fams["indigo"]["inline"]),
    ("vermilion (large/graphic)", fams["vermilion"]["base"]),
    ("moss inline", fams["moss"]["inline"]),
    ("brass (graphic only)", fams["brass"]["base"]),
]
for label, c in checks:
    print(f"{label:28s} {c}  {contrast(c, paper):.2f}:1")

print("\n=== contrast on cover (dark hero) ===")
cover = DARK["cover"]
for label, c in [
    ("on_cover text", DARK["on_cover"]),
    ("vermilion base (graphic)", fams["vermilion"]["base"]),
    ("vermilion lift (text)", fams["vermilion"]["lift"]),
    ("brass base (graphic)", fams["brass"]["base"]),
    ("brass lift (text)", fams["brass"]["lift"]),
    ("moss lift (text)", fams["moss"]["lift"]),
    ("indigo lift", fams["indigo"]["lift"]),
]:
    print(f"{label:26s} {c}  {contrast(c, cover):.2f}:1")

print("\n=== separation ===")
print("paper vs cover", f"{contrast(LIGHT['paper'], cover):.2f}:1")
print("paper_deep vs paper", f"{contrast(LIGHT['paper_deep'], paper):.2f}:1")
print("rail vs paper", f"{contrast(LIGHT['rail'], paper):.2f}:1")

print("\n=== css ===")
print(f"--cover: {DARK['cover']}; --cover-deep: {DARK['cover_deep']}; --cover-raise: {DARK['cover_raise']}; --on-cover: {DARK['on_cover']};")
for name, f in fams.items():
    print(
        f"--{name}: {f['base']}; --{name}-inline: {f['inline']}; "
        f"--{name}-deep: {f['deep']}; --{name}-soft: {f['soft']}; --{name}-lift: {f['lift']};"
    )
