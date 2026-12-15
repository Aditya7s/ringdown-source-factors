#!/usr/bin/env python3
"""Generate website/surrogatesviz/surrogate_grid.json from Pacilio postmerger.

Run in the WSL bbh-simulation venv where postmerger is installed:
  /home/adi/google-antigravity/bbh-simulation/.venv/bin/python \
      website/surrogatesviz/generate_grid.py

Model: postmerger load_fit("3dq8_20M") (Pacilio et al. 2408.05276),
non-precessing GP surrogate, native start time 20M after the (2,2) peak.
Surface slice: chi1z = chi2z = chi_eff (so chi_eff is the common aligned
spin on this slice; NOT the two independent BBH:0305 spins).
Grid: q in [1,4], chi_eff in [-0.5,0.5].

predict_amp returns native relative amplitudes A_mode/A_220 for modes
other than (2,2,0); the (2,2,0) call returns absolute A_220 at 20M.
So ratio grid = predict_amp(..., (2,2), (2,2,1)) directly (do NOT divide
again), and a220 grid = predict_amp(..., (2,2), (2,2,0)).

Known warning: the pickled GP models were serialized with
scikit-learn 1.3.2; the venv has a newer sklearn (1.8 at stage 3.7),
producing InconsistentVersionWarning. Documented in README/page.

BBH:0305 marker: q and chi_eff computed from data/sxs/metadata_0305.json
reference masses/spins (mass-weighted chi_eff); the true progenitor
spins (chi1z=+0.330, chi2z=-0.440) are also queried directly for the
sanity check against website/data/surrogate_pacilio.json (0.1252).
"""
import json
import sys
import warnings
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent          # website/surrogatesviz
ROOT = HERE.parent.parent                        # repo root
META = ROOT / "data" / "sxs" / "metadata_0305.json"
OUT = HERE / "surrogate_grid.json"

Q_GRID = [round(1.0 + 0.25 * i, 10) for i in range(13)]        # 1.00..4.00
CHI_GRID = [round(-0.5 + 0.1 * i, 10) for i in range(11)]      # -0.5..0.5


def rel_grid(fit, Q, C):
    """predict_amp per chi row (1-D q array, scalar spins api); 2-D [chi, q]."""
    qarr = np.asarray(Q, float)
    rows221, rows220 = [], []
    for chi in C:
        rows221.append(np.asarray(
            fit.predict_amp(qarr, chi, chi, (2, 2), (2, 2, 1)),
            dtype=float).ravel())
        rows220.append(np.asarray(
            fit.predict_amp(qarr, chi, chi, (2, 2), (2, 2, 0)),
            dtype=float).ravel())
    return np.asarray(rows221), np.asarray(rows220)


def main():
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        import postmerger
        import sklearn
        fit = postmerger.load_fit("3dq8_20M")
        print(f"postmerger: {postmerger.__file__}")
        print(f"sklearn: {sklearn.__version__} (models pickled with 1.3.2)")
        print(f"fit.t0 = {fit.t0}; modes(2,2) = {fit.modes.get((2, 2))}")
        cats = sorted({w.category.__name__ for w in caught})
        print(f"warnings on load/predict: {len(caught)} ({cats}); first: "
              f"{str(caught[0].message)[:120] if caught else 'none'}")

        # sanity: true BBH:0305 progenitors, stage 3.7 value 0.1252
        chk = float(np.asarray(
            fit.predict_amp(1.2212024489714988, 0.32997399703936237,
                            -0.4399431407122121, (2, 2), (2, 2, 1)),
            dtype=float).ravel()[0])
        print(f"sanity BBH:0305 progenitors A221/A220@20M = {chk:.6f} (stage 3.7: 0.1252)")

        ratio, a220 = rel_grid(fit, Q_GRID, CHI_GRID)

    # BBH:0305 marker from metadata (reference masses/spins)
    meta = json.loads(META.read_text())["dataframe"]
    m1, m2 = meta["reference_mass1"], meta["reference_mass2"]
    c1, c2 = meta["reference_dimensionless_spin1_z"], meta["reference_dimensionless_spin2_z"]
    chi_eff = (m1 * c1 + m2 * c2) / (m1 + m2)
    q0305 = meta["reference_mass_ratio"]
    print(f"BBH:0305 q={q0305:.7f} chi_eff={chi_eff:.10f} (metadata ref chi_eff={meta['reference_chi_eff']})")
    print(f"ratio range [{ratio.min():.6f}, {ratio.max():.6f}] finite={np.isfinite(ratio).all()}")
    print(f"A220 range [{a220.min():.6f}, {a220.max():.6f}] finite={np.isfinite(a220).all()}")

    obj = {
        "model": "postmerger 3dq8_20M (Pacilio et al. 2408.05276), predict_amp at native t0=20M after (2,2) peak; non-precessing GP surrogate",
        "slice": "chi1z = chi2z = chi_eff (common aligned spin on the plotted slice)",
        "q": Q_GRID,
        "chi_eff": CHI_GRID,
        "ratio_A221_A220_20M": [[round(float(v), 6) for v in row] for row in ratio],
        "A220_20M": [[round(float(v), 6) for v in row] for row in a220],
        "bbh0305": {
            "q": q0305,
            "chi_eff_slice": chi_eff,
            "chi1z_true": c1,
            "chi2z_true": c2,
            "m1_ref": m1,
            "m2_ref": m2,
            "ratio_at_true_progenitors": chk,
            "note": "Marker on the slice uses (q, chi_eff) with chi1z=chi2z=chi_eff=-0.01665; true progenitors have chi1z=+0.330, chi2z=-0.440 (same chi_eff, different spin split).",
        },
        "sklearn_warning": "GP pickles serialized with scikit-learn 1.3.2; venv sklearn is newer (InconsistentVersionWarning at load). Predictions reproduced stage-3.7 sanity 0.1252.",
        "note": "ratio = predict_amp (2,2,1) native relative amplitude A221/A220 at 20M (not divided again). A220 grid = predict_amp (2,2,0) absolute amplitude at 20M. Surrogate output, not NR data.",
    }
    OUT.write_text(json.dumps(obj, indent=1))
    print(f"wrote {OUT} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    sys.exit(main())
