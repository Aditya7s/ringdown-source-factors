#!/usr/bin/env python
import pathlib
import fitz
pdf = pathlib.Path("/mnt/c/Users/adiso/Documents/Projects/Opencode/ringdown-source-factors/references/papers/Black hole ringdown, the importance of overtones, Matthew Giesler et al., 2019, v2.pdf")
if not pdf.exists():
    pdf = pathlib.Path(r"C:\Users\adiso\Documents\Projects\Opencode\ringdown-source-factors\references\papers\Black hole ringdown, the importance of overtones, Matthew Giesler et al., 2019, v2.pdf")
doc = fitz.open(str(pdf))
page = doc[2]  # page 3
print("page rect", page.rect)
imgs = page.get_images(full=True)
print("images", imgs)
drawings = page.get_drawings()
print("n drawings", len(drawings))
from collections import Counter
cols = Counter()
for d in drawings:
    cols[(str(d.get('color')), str(d.get('fill')), d.get('width'), d.get('type'))] += 1
for k,v in cols.most_common(40):
    print(v,k)
# large rects likely axes
drawings_sorted = sorted(drawings, key=lambda d: -(d['rect'].width*d['rect'].height))
for d in drawings_sorted[:20]:
    print("RECT", d['rect'], "color", d['color'], "fill", d['fill'], "width", d['width'], "nitems", len(d['items']), "type", d['type'])
# longest paths (curves): count points
for d in sorted(drawings, key=lambda d: -len(d['items']))[:20]:
    print("PATH len", len(d['items']), "color", d['color'], "rect", d['rect'], "first items", d['items'][:3])
# text blocks with positions for ticks
print("\n--- words page3 ---")
for w in page.get_text("words"):
    print(w)
