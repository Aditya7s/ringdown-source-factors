#!/usr/bin/env python
"""Extract mid-frame poster PNGs for the binary GIFs (lightbox pause)."""
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parent / "assets"
POSTERS = ASSETS / "posters"
POSTERS.mkdir(parents=True, exist_ok=True)

for name in ["binary_inspiral", "binary_merger", "binary_ringdown",
             "binary_full_sequence"]:
    src = ASSETS / f"{name}.gif"
    im = Image.open(src)
    n = getattr(im, "n_frames", 1)
    im.seek(n // 2)
    frame = im.convert("RGB")
    out = POSTERS / f"{name}.png"
    frame.save(out, optimize=True)
    print(out.name, frame.size, out.stat().st_size, f"frame {n//2}/{n}")
