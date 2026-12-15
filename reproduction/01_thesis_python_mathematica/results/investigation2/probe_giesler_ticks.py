#!/usr/bin/env python
import pathlib, fitz
pdf = pathlib.Path("/mnt/c/Users/adiso/Documents/Projects/Opencode/ringdown-source-factors/references/papers/Black hole ringdown, the importance of overtones, Matthew Giesler et al., 2019, v2.pdf")
doc=fitz.open(str(pdf)); page=doc[2]
box=(88.52800750732422,59.94792175292969,291.2471923828125,216.8917999267578)
print("tick-like drawings inside/near box:")
for d in page.get_drawings():
    r=d['rect']
    w=r.width; h=r.height
    if (w<0.01 and 0.5<h<3 and box[0]-1<=r.x0<=box[2]+1) or (h<0.01 and 0.5<w<3 and box[1]-1<=r.y0<=box[3]+1):
        print(f"x0={r.x0:.3f} y0={r.y0:.3f} x1={r.x1:.3f} y1={r.y1:.3f} w={w:.3f} h={h:.3f} color={d['color']}")
