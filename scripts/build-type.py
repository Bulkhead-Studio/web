#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["fonttools[woff]==4.60.1"]
# ///
"""Cut the site's one typeface down to what the site sets, and trace the eight letters of the water scene.

Owns: src/assets/archivo.woff2 (Archivo, weight and width axes, printable ASCII and a few marks) and
      src/scripts/glyphs.json (B U L K H E A D at three widths, point-compatible, so the page can blend between them).
Run:  uv run scripts/build-type.py    after bumping @fontsource-variable/archivo or using a new character.
WHY:  43 KB instead of 90 KB, and canvas text has no font-stretch in Safari, so the letters are drawn from outlines.
"""
import json
from pathlib import Path

from fontTools import subset
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2"
CHARACTERS = [*range(0x20, 0x7F), 0xA0, 0xB7, 0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2026]
WIDTHS = (62, 100, 125)


def cut_font() -> None:
    options = subset.Options(flavor="woff2", hinting=False, desubroutinize=True, layout_features=["kern", "liga", "calt", "ccmp"])
    font = subset.load_font(str(SOURCE), options)
    cutter = subset.Subsetter(options)
    cutter.populate(unicodes=CHARACTERS)
    cutter.subset(font)
    subset.save_font(font, str(ROOT / "src/assets/archivo.woff2"), options)


def trace(font: TTFont, letter: str) -> tuple[str, list[float], float]:
    """Commands (M, L, Q, Z), their points from the left edge of the ink in 1/1000 em, and the width of the ink."""
    glyphs, name = font.getGlyphSet(), font.getBestCmap()[ord(letter)]
    pen, bounds, scale = DecomposingRecordingPen(glyphs), BoundsPen(glyphs), 1000 / font["head"].unitsPerEm
    glyphs[name].draw(pen)
    glyphs[name].draw(bounds)
    left, _, right, _ = bounds.bounds
    commands, points = "", []
    for op, args in pen.value:
        if op in ("moveTo", "lineTo"):
            commands += op[0].upper()
            points += [args[0][0] - left, args[0][1]]
        elif op == "qCurveTo":  # TrueType leaves out the on-curve points halfway between two controls
            for i, control in enumerate(args[:-1]):
                last = i == len(args) - 2
                end = args[-1] if last else tuple((a + b) / 2 for a, b in zip(control, args[i + 1]))
                commands += "Q"
                points += [control[0] - left, control[1], end[0] - left, end[1]]
        elif op in ("closePath", "endPath"):
            commands += "Z"
        else:
            raise ValueError(f"{letter}: unexpected {op}")
    return commands, [round(p * scale) for p in points], round((right - left) * scale)


def trace_letters() -> None:
    masters = [instantiateVariableFont(TTFont(SOURCE), {"wght": 900, "wdth": w}, overlap=0) for w in WIDTHS]
    out = []
    for letter in "BULKHEAD":
        traced = [trace(m, letter) for m in masters]
        assert len({t[0] for t in traced}) == 1, f"{letter}: outlines differ between widths and cannot be blended"
        out.append({"c": traced[0][0], "p": [t[1] for t in traced], "w": [t[2] for t in traced]})
    (ROOT / "src/scripts/glyphs.json").write_text(json.dumps(out, separators=(",", ":")) + "\n")


cut_font()
trace_letters()
