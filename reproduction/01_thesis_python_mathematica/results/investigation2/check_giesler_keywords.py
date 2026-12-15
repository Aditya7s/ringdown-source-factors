#!/usr/bin/env python
import pathlib, re, sys
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
t = pathlib.Path(__file__).parent.joinpath("giesler_full_text.txt").read_text(encoding="utf-8")
for kw in ["extrapolat", r"\bCCE\b", "characteristic", "filter", "junk", "finite radius", "extraction", "Strain", "rhOverM", "Lev5", "Lev6", "BMS", "supertranslation", "memory", "highest"]:
    hits = [m.start() for m in re.finditer(kw, t, re.I)]
    print(f"{kw}: {len(hits)}")
    for h in hits[:4]:
        print("  ", t[max(0,h-140):h+180].replace("\n"," ")[:320])
