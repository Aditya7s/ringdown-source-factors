#!/usr/bin/env python3
"""PIL-verify the captured surrogatesviz GIFs + posters; print a table."""
import os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
WEBSITE = os.path.dirname(HERE)
ASSETS = os.path.join(WEBSITE, "assets")
POSTERS = os.path.join(ASSETS, "posters")
NAMES = ["surrogatesviz_orbit.gif", "surrogatesviz_marker.gif",
         "surrogatesviz_full_sequence.gif"]
for name in NAMES:
    p = os.path.join(ASSETS, name)
    im = Image.open(p)
    n = getattr(im, "n_frames", 1)
    total = 0
    for i in range(n):
        im.seek(i)
        total += im.info.get("duration", 0) or 0
    im.seek(0)
    print(f"{name}: size={im.size} frames={n} loop={im.info.get('loop')} "
          f"duration={total/1000:.2f}s bytes={os.path.getsize(p)} "
          f"under8MB={os.path.getsize(p) <= 8*1024*1024}")
for name in ["surrogatesviz_orbit.png", "surrogatesviz_marker.png",
             "surrogatesviz_full_sequence.png"]:
    p = os.path.join(POSTERS, name)
    im = Image.open(p)
    print(f"poster {name}: size={im.size} bytes={os.path.getsize(p)}")
