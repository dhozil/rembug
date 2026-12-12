"""Migrate v1 colour tokens to the v2 four-family system.

Not a blind rename: the old single accent split by meaning.

  --stamp       -> --vermilion        (accent identity: decisive button, stamp, active)
  --stamp-soft  -> --vermilion-soft   (ink bleed behind the verdict block)
  --moss        -> --moss-inline      (text/marks on paper need the dark step; the
                                       v1 --moss at 44.9% L was 5.4:1, the new
                                       base is only ~3:1 on paper)
  --stamp-motion, --stamp (motion)  -> untouched when they are the timing token

Indigo and brass are then applied deliberately, per selector, afterwards.
"""

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "src" / "styles"
FILES = ["base.css", "shell.css", "components.css", "views.css", "landing.css"]

# Order matters: longest first so --stamp-soft is handled before --stamp.
RENAMES = [
    ("var(--stamp-soft)", "var(--vermilion-soft)"),
    ("var(--stamp)", "var(--vermilion)"),
    ("var(--moss)", "var(--moss-inline)"),
    ("var(--stamp-motion)", "var(--stamp-motion)"),  # keep timing token name
]

total = 0
for name in FILES:
    path = ROOT / name
    src = path.read_text(encoding="utf-8")
    before = src

    # Protect the motion token, which must keep its v1 name.
    src = src.replace("var(--stamp-motion)", "\0MOTION\0")
    for old, new in RENAMES:
        if old == "var(--stamp-motion)":
            continue
        src = src.replace(old, new)
    src = src.replace("\0MOTION\0", "var(--stamp-motion)")

    if src != before:
        count = sum(before.count(o) for o, _ in RENAMES if o != "var(--stamp-motion)")
        total += count
        path.write_text(src, encoding="utf-8", newline="\n")
        print(f"{name}: {count} replacements")
    else:
        print(f"{name}: unchanged")

print(f"\ntotal {total}")
