#!/usr/bin/env python
"""
Stage 3.7 — Pacilio et al. (2024, arXiv:2408.05276) `postmerger` surrogate
test on SXS:BBH:0305.

The `postmerger` package (github.com/cpacilio/postmerger) provides
Gaussian-process fits `3dq8_20M` mapping progenitor parameters
(q, chi1z, chi2z) -> ringdown (spheroidal) mode amplitudes/phases at
t_start = 20M after the (2,2) peak, trained on SXS non-precessing sims.

Test: predict A_22n (n=0..7) for BBH:0305's progenitors and compare with
the stage-1 fresh fit coefficients at t0=+20M (coeffs_0305.csv), in both
absolute |C_n| and ratios |C_n|/|C_0|. Phases compared under Pacilio's
relative-phase convention phi_tilde_n = phi_n - phi_220 (m=2).

Run in WSL bbh-simulation venv (postmerger pip-installed from GitHub):
  /home/adi/google-antigravity/bbh-simulation/.venv/bin/python \
      test_postmerger_0305.py
"""
import csv
import json
from pathlib import Path

import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import postmerger as pm

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = HERE / "results"
FIGS = OUT / "figures"
OUT.mkdir(parents=True, exist_ok=True)
FIGS.mkdir(parents=True, exist_ok=True)

# BBH:0305 progenitors (SXS v3.0.0 metadata, reference spins)
Q = 1.2212024489714988
CHI1Z = 0.32997399703936237
CHI2Z = -0.4399431407122121

fit = pm.load_fit("3dq8_20M")
modes22 = fit.modes.get((2, 2), [])
print("modes available for (2,2):", modes22)
# NOTE: at t_start=20M the 3dq8_20M model only carries (2,2,0) and (2,2,1)
# for the (2,2) spherical mode — higher overtones have decayed by 20M.

# stage-1 fresh-fit coefficients at t0=+20M and t0=0
stage1 = {20.0: {}, 0.0: {}}
with open(ROOT / "reproduction" / "01_thesis_python_mathematica"
          / "results" / "tables" / "coeffs_0305.csv", newline="") as f:
    for row in csv.DictReader(f):
        tt = float(row["t0_over_M"])
        if tt in stage1:
            stage1[tt][int(row["n"])] = complex(float(row["C_re"]),
                                                float(row["C_im"]))

rows = []
for start_time, t0_stage1 in [(20, 20.0), (0, 0.0)]:
    amp220 = None
    for mode in modes22:
        n = mode[2]
        amp, samp = fit.predict_amp(Q, CHI1Z, CHI2Z, (2, 2), mode,
                                    return_std=True, start_time=start_time)
        phi, sphi = fit.predict_phase(Q, CHI1Z, CHI2Z, (2, 2), mode,
                                      return_std=True, start_time=start_time)
        if n == 0:
            amp220 = float(amp[0])
        # postmerger amplitudes are relative to A_220 except A_220 itself
        abs_amp = float(amp[0]) * (amp220 if n > 0 else 1.0)
        c1 = stage1[t0_stage1][n]
        rows.append({
            "start_time": start_time,
            "n": n,
            "pacilio_abs_amp": abs_amp,
            "pacilio_rel_amp": float(amp[0]),
            "pacilio_rel_sigma": float(samp[0]),
            "pacilio_rel_phase": float(phi[0]),
            "pacilio_phase_sigma": float(sphi[0]),
            "stage1_abs_C": float(abs(c1)),
            "stage1_rel_C": float(abs(c1) / abs(stage1[t0_stage1][0])),
            "rel_err_abs_pct": float(100 * (abs_amp / abs(c1) - 1)),
        })
        print(f"t_start={start_time} n={n}: pacilio |A|={abs_amp:.4f} "
              f"stage1 |C|={abs(c1):.4f} "
              f"relerr={rows[-1]['rel_err_abs_pct']:+.1f}% "
              f"rel_amp={float(amp[0]):.3f}+/-{float(samp[0]):.3f}")

with open(OUT / "postmerger_vs_stage1_0305.csv", "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
    w.writeheader()
    w.writerows(rows)
(OUT / "postmerger_summary.json").write_text(json.dumps({
    "params": {"q": Q, "chi1z": CHI1Z, "chi2z": CHI2Z},
    "rows": rows}, indent=1))

plt.rcParams.update({"figure.dpi": 120, "font.size": 10})
fig, ax = plt.subplots(figsize=(8, 4.5))
rows20 = [r for r in rows if r["start_time"] == 20]
ns = [r["n"] for r in rows20]
ax.plot(ns, [r["pacilio_abs_amp"] for r in rows20], "o-", label="postmerger 3dq8_20M")
ax.plot(ns, [r["stage1_abs_C"] for r in rows20], "s--", label="stage-1 fit (t0=20M)")
ax.set_yscale("log"); ax.set_xlabel("overtone n"); ax.set_ylabel(r"$|A_{22n}|$")
ax.set_title("Pacilio et al. surrogate vs stage-1 fit: BBH:0305 amplitudes at 20M")
ax.legend(); ax.grid(alpha=0.3, which="both")
fig.tight_layout()
fig.savefig(FIGS / "postmerger_vs_stage1.png"); plt.close(fig)
print("saved", OUT / "postmerger_vs_stage1_0305.csv")
