#!/usr/bin/env python
"""Regenerate website/data/mismatch.json from the memory-removed v3 scan.

Source: reproduction/01_thesis_python_mathematica/results/investigation/
mismatch_scan_nomemory_v3.csv (SXS v3.0.0 Lev6 with gravitational-wave
memory removed via sxs remove_memory — the Giesler/thesis-era convention;
see docs/03a + docs/03b). The raw-v3 scan (with memory) rises to ~8e-4 at
t0=60M because of a constant 1.18e-4 memory offset in h22; the
memory-removed scan stays ~3e-7..2e-5 and matches the v2 thesis-era file.

Run: python make_mismatch_nomemory.py
"""
import csv
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SRC = (ROOT / "reproduction" / "01_thesis_python_mathematica" / "results"
       / "investigation" / "mismatch_scan_nomemory_v3.csv")

t0, series = [], {str(n): [] for n in range(8)}
with open(SRC, newline="") as f:
    for row in csv.DictReader(f):
        t0.append(float(row["t0_over_M"]))
        for n in range(8):
            series[str(n)].append(float(row[f"mismatch_N{n}"]))

out = {
    "t0": t0,
    "series": series,
    "note": ("Memory-removed SXS v3.0.0 Lev6 h22 (remove_memory), "
             "Giesler window [t0, t_peak+90M]; see docs/03a-03b. "
             "Raw-v3 scan rises to ~8e-4 at t0=60M from the constant "
             "1.18e-4 memory offset."),
}
dst = HERE / "mismatch.json"
dst.write_text(json.dumps(out, indent=1))
best = min((series["7"][i], t0[i]) for i in range(len(t0)))
print(f"wrote {dst}: {len(t0)} t0 points; N=7 min {best[0]:.3e} at t0={best[1]:+.2f}M; "
      f"N=7 at t0=60M: {series['7'][-1]:.3e}")
