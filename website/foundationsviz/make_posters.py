#!/usr/bin/env python
"""Extract mid-frame poster PNGs for the foundationsviz GIFs (lightbox pause).

Same pattern as binary/make_posters.py and photon/make_posters.py: seek to
the middle frame of each GIF in website/assets/ and save it as
website/assets/posters/<name>.png.
"""
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parent / "assets"
POSTERS = ASSETS / "posters"
POSTERS.mkdir(parents=True, exist_ok=True)

for name in ["foundationsviz_scattering", "foundationsviz_leakage",
             "foundationsviz_full_sequence"]:
    src = ASSETS / f"{name}.gif"
    im = Image.open(src)
    n = getattr(im, "n_frames", 1)
    im.seek(n // 2)
    frame = im.convert("RGB")
    out = POSTERS / f"{name}.png"
    frame.save(out, optimize=True)
    print(out.name, frame.size, out.stat().st_size, f"frame {n//2}/{n}")
