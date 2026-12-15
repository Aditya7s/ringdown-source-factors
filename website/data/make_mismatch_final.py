#!/usr/bin/env python
"""
Regenerate website/data/mismatch.json from the final plot-spec CSV
(reproduction/.../results/investigation2/final_mismatch_plot.csv,
docs/03c-mismatch-residual-rise.md §8).

Schema: {t0, series:{0..7 nomemory}, raw_N7, raw_N0, floor_resolution,
floor_extraction, giesler_N0, giesler_N7, note}. Nulls where a series is
absent (e.g. Giesler digitised beyond +50M). Run: python make_mismatch_final.py
"""
import csv
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SRC = (ROOT / "reproduction" / "01_thesis_python_mathematica" / "results"
       / "investigation2" / "final_mismatch_plot.csv")

rows = list(csv.DictReader(open(SRC, newline="")))
cols = list(rows[0].keys())
print("columns:", cols)

def find(*names):
    for n in names:
        if n in cols:
            return n
    raise KeyError(f"none of {names} in {cols}")

def series_of(col):
    out = []
    for r in rows:
        v = r[col]
        out.append(float(v) if v not in ("", None) else None)
    return out

t0_col = find("t0_over_M", "t0")
out = {
    "t0": [float(r[t0_col]) for r in rows],
    "series": {str(n): series_of(find(f"nomemory_N{n}", f"N{n}"))
               for n in range(8)},
    "raw_N7": series_of(find("raw_N7")),
    "raw_N0": series_of(find("raw_N0")) if any("raw_N0" == c for c in cols) else None,
    "floor_resolution": series_of(find("floor_resolution")),
    "floor_extraction": series_of(find("floor_extraction")) if "floor_extraction" in cols else None,
    "giesler_N0": series_of(find("giesler_digitized_N0")) if "giesler_digitized_N0" in cols else None,
    "giesler_N7": series_of(find("giesler_digitized_N7")) if "giesler_digitized_N7" in cols else None,
    "note": ("Memory-removed v3 main curves; raw/floors/Giesler-digitised "
             "overlays per docs/03c final plot spec. Giesler series end at +50M."),
}
dst = HERE / "mismatch.json"
dst.write_text(json.dumps(out, indent=1))
s7 = out["series"]["7"]
clean = [v for v in s7 if v]
print(f"wrote {dst}: N7 min {min(clean):.3e} at t0={out['t0'][s7.index(min(clean))]:+.2f}M; "
      f"N7@60M={s7[-1]:.3e}; raw_N7@60M={out['raw_N7'][-1]:.3e}")
