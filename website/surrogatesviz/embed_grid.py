#!/usr/bin/env python3
"""Inject surrogate_grid.json values into surrogatesviz.js between markers.

The page embeds an identical copy of the grid so that deterministic stills
(?t=&still=1) render correctly on the first frame (and over file://);
when served over http it also fetch()es surrogate_grid.json and rebuilds
from the fetched copy (same numbers). Re-run after regenerating the grid:
  python embed_grid.py
"""
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
grid = json.loads((HERE / "surrogate_grid.json").read_text())
js_path = HERE / "surrogatesviz.js"
js = js_path.read_text()
start = js.index("// EMBEDDED_GRID_START")
end = js.index("// EMBEDDED_GRID_END") + len("// EMBEDDED_GRID_END")
payload = {
    "q": grid["q"], "chi_eff": grid["chi_eff"],
    "ratio": grid["ratio_A221_A220_20M"], "a220": grid["A220_20M"],
    "bbh0305": grid["bbh0305"],
}
block = ("// EMBEDDED_GRID_START\n"
         "var EMBEDDED_GRID = " + json.dumps(payload) + ";\n"
         "// EMBEDDED_GRID_END")
js_path.write_text(js[:start] + block + js[end:])
print(f"embedded grid into {js_path.name}")
