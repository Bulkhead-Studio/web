#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["fonttools[woff]==4.60.1"]
# ///
"""Cut the site's one typeface down to what the site sets.

Owns: src/assets/lettering.woff2, from Routed Gothic 1.0.0: the letters of drafting templates, one weight, like the drawing.
Run:  uv run scripts/build-type.py    after using a character the font was cut without.
WHY the new name: under the SIL Open Font License a changed font may not keep the name "Routed Gothic".
"""
import hashlib
import io
import urllib.request
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

SOURCE = "https://cdn.jsdelivr.net/gh/dse/routed-gothic@1.0.0/dist/ttf/routed-gothic.ttf"
SHA256 = "0bb69e4a35bffae221e576957b70735e5eee819d9141781eb4cb79042e8e4c33"
TARGET = Path(__file__).resolve().parent.parent / "src/assets/lettering.woff2"
CHARACTERS = [*range(0x20, 0x7F), 0xA0, 0xB7, 0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D]
NAME = "Bulkhead Lettering"

with urllib.request.urlopen(SOURCE, timeout=30) as reply:
    data = reply.read()
if hashlib.sha256(data).hexdigest() != SHA256:
    raise SystemExit(f"{SOURCE} is not the file this script was written for")
font = TTFont(io.BytesIO(data))
missing = [chr(c) for c in CHARACTERS if c not in font.getBestCmap()]
if missing:
    raise SystemExit(f"the font has no {' '.join(missing)}")
del font["FFTM"]
options = subset.Options(flavor="woff2", hinting=False, layout_features=["kern", "liga", "ccmp"], name_IDs=[0, 1, 2, 4, 6, 13, 14])
cutter = subset.Subsetter(options)
cutter.populate(unicodes=CHARACTERS)
cutter.subset(font)
for record in font["name"].names:
    if record.nameID in (1, 4, 6):
        record.string = NAME.replace(" ", "") if record.nameID == 6 else NAME
subset.save_font(font, str(TARGET), options)
print(f"{TARGET.name}: {TARGET.stat().st_size:,} bytes")
