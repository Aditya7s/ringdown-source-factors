#!/usr/bin/env python
import pathlib, re, json
import fitz  # pymupdf old name, prints warning
pdfs = [
    pathlib.Path("/mnt/c/Users/adiso/Documents/Projects/Opencode/ringdown-source-factors/references/papers/Black hole ringdown, the importance of overtones, Matthew Giesler et al., 2019, v2.pdf"),
    pathlib.Path(r"C:\Users\adiso\Documents\Projects\Opencode\ringdown-source-factors\references\papers\Black hole ringdown, the importance of overtones, Matthew Giesler et al., 2019, v2.pdf"),
]
pdf = next((p for p in pdfs if p.exists()), None)
print("pdf", pdf)
doc = fitz.open(str(pdf))
print("pages", len(doc))
full=[]
for i,page in enumerate(doc):
    txt=page.get_text()
    full.append(f"\n===== PAGE {i+1} =====\n"+txt)
text="\n".join(full)
out = pathlib.Path(__file__).parent / "giesler_full_text.txt"
out.write_text(text, encoding="utf-8")
print("wrote", out, len(text))
# keyword contexts
keywords = ["extrapolat","highest resolution","resolution","truncat","window","filter","junk","relaxation","BBH:0305","SXS:BBH:0305","Fig. 1","FIG. 1","Fig. 2","FIG. 2","numerical noise","T =","90M","tpeak","t_peak"]
for kw in keywords:
    print(f"\n### KEYWORD {kw}")
    for m in re.finditer(re.escape(kw), text, flags=re.IGNORECASE):
        s=max(0,m.start()-350); e=min(len(text), m.end()+350)
        snippet=text[s:e].replace("\n"," ")
        print("...", snippet, "...")
        print("---")
