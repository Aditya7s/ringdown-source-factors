#!/usr/bin/env python3
"""Sanity-check surrogate_grid.json against surrogate_pacilio.json + metadata."""
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
g = json.loads((HERE / "surrogate_grid.json").read_text())
pac = json.loads((ROOT / "website" / "data" / "surrogate_pacilio.json").read_text())
meta = json.loads((ROOT / "data" / "sxs" / "metadata_0305.json").read_text())["dataframe"]

qs, chis, R = g["q"], g["chi_eff"], g["ratio_A221_A220_20M"]
flat = [v for row in R for v in row]
print(f"grid {len(qs)}x{len(chis)} ratio finite={all(v == v and abs(v) != float('inf') for v in flat)} "
      f"min={min(flat):.6f} max={max(flat):.6f}")
print(f"A220 finite={all(abs(v) < 1e9 for row in g['A220_20M'] for v in row)} "
      f"range=[{min(min(r) for r in g['A220_20M']):.6f},{max(max(r) for r in g['A220_20M']):.6f}]")


def bilinear(q, chi):
    i = min(range(len(qs) - 1), key=lambda k: abs(qs[k] - q)) if q < qs[0] else \
        max(k for k in range(len(qs) - 1) if qs[k] <= q)
    j = max(k for k in range(len(chis) - 1) if chis[k] <= chi)
    i = min(i, len(qs) - 2); j = min(j, len(chis) - 2)
    fq = (q - qs[i]) / (qs[i + 1] - qs[i]); fc = (chi - chis[j]) / (chis[j + 1] - chis[j])
    return ((1-fq)*(1-fc)*R[j][i] + fq*(1-fc)*R[j][i+1] +
            (1-fq)*fc*R[j+1][i] + fq*fc*R[j+1][i+1])


m1, m2 = meta["reference_mass1"], meta["reference_mass2"]
c1, c2 = meta["reference_dimensionless_spin1_z"], meta["reference_dimensionless_spin2_z"]
chi_eff = (m1 * c1 + m2 * c2) / (m1 + m2)
q0305 = meta["reference_mass_ratio"]
slice_val = bilinear(q0305, chi_eff)
true_val = g["bbh0305"]["ratio_at_true_progenitors"]
print(f"metadata: q={q0305:.10f} chi_eff={chi_eff:.12f} (file ref {meta['reference_chi_eff']})")
print(f"grid bilinear at slice marker (q,chi_eff): {slice_val:.6f}")
print(f"grid true-progenitor ratio (chi1z=0.330,chi2z=-0.440): {true_val:.6f} "
      f"vs slice diff {5*0+100*(slice_val/true_val-1):+.2f}%")

# surrogate_pacilio.json curve (slice chi1z=0.3, chi2z=0.0) interpolated at q0305
pq, pa = pac["q"], pac["A221_rel"]
k = max(i for i in range(len(pq) - 1) if pq[i] <= q0305)
f = (q0305 - pq[k]) / (pq[k + 1] - pq[k])
pac_val = pa[k] * (1 - f) + pa[k + 1] * f
print(f"surrogate_pacilio.json (chi1z=0.3,chi2z=0 slice) interp at q=1.2212: {pac_val:.6f} "
      f"(neighbours q=1.0:{pa[0]:.6f} q=1.25:{pa[1]:.6f})")
print(f"slice marker vs pacilio curve: {100*(slice_val/pac_val-1):+.2f}%  "
      f"(different spin slices, so exact match is NOT expected)")
print(f"its chi_eff at q=1.2212: {(q0305/(1+q0305))*0.3:.4f} vs BBH:0305 chi_eff {chi_eff:.4f}")
# reproducibility of the pacilio slice from our grid generation method is checked
# in generate_grid.py sanity (0.125196 vs stage-3.7 0.1252).
