#!/usr/bin/env python
"""
qnmfits AUDIT (arXiv:2502.03155, Magana Zertuche et al.).

Run ONLY in the WSL bbh-simulation venv where qnmfits 2025.3.1 was
pip-installed (timeboxed trial; system python untouched):
    /home/adi/google-antigravity/bbh-simulation/.venv/bin/python \
        .../results/qnmfits_audit.py [--greedy]

Fits h22 of SXS:BBH:0305 (peak-aligned, same h0305.npz as the main
script) at t0=0 over [0,90] with (a) regular (2,2,n,+) n=0..7 —
the paper's "Set 2" (Sec. 3) — and (b) the same plus mirror
(2,2,0,-). Amplitudes are at t_ref=t0=0, directly comparable to
greedy_extraction.py peak-origin coefficients at t0=0.
Optionally (--greedy) calls qnmfits.pick_nmodes_greedy
(their power-ordering greedy, Sec. 2.3 / add_modes) incrementally.

Writes qnmfits_audit.json next to this file.
"""
import json
import sys
import traceback
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]                    # ringdown-source-factors/
DATA = ROOT / "data" / "sxs" / "h0305.npz"
META = ROOT / "data" / "sxs" / "metadata_0305.json"
OUT = HERE / "qnmfits_audit.json"


def main():
    import qnmfits
    print("qnmfits file:", qnmfits.__file__)
    try:
        print("qnmfits version:", qnmfits.__version__)
    except Exception:
        pass

    meta = json.loads(META.read_text())
    df = meta.get("dataframe", {})
    Mf = float(df.get("remnant_mass") or meta["metadata"]["remnant_mass"])
    chif = float(df.get("remnant_dimensionless_spin_mag")
                 or np.linalg.norm(df["remnant_dimensionless_spin"]))

    d = np.load(DATA)
    t_abs, h22 = d["t"], d["h22"]
    t = t_abs - float(t_abs[np.argmax(np.abs(h22))])

    data = qnmfits.dict_to_WaveformModes(
        times=t, data={(2, 2): h22}, ell_min=2, ell_max=2)

    result = {"Mf": Mf, "chif": chif, "t0": 0.0, "T_window": 90.0,
              "spherical_modes": [[2, 2]]}

    def run_fit(qnms, label):
        bf = qnmfits.fit(data=data, chif=chif, Mf=Mf, t0=0.0, T=90.0,
                         qnms=qnms, spherical_modes=[(2, 2)], t_ref=0.0)
        amps = {}
        for k, v in bf["amplitudes"].items():
            key = f"{k[0]},{k[1]},{k[2]},{'+' if k[3] > 0 else '-'}"
            amps[key] = {"re": float(np.real(v)), "im": float(np.imag(v)),
                         "A": float(abs(v)), "phi": float(np.angle(v))}
        freqs = {}
        for k, v in bf["frequencies"].items():
            key = f"{k[0]},{k[1]},{k[2]},{'+' if k[3] > 0 else '-'}"
            freqs[key] = {"re": float(np.real(v)), "im": float(np.imag(v))}
        print(f"{label}: mismatch={bf['mismatch']:.6e}")
        for k in amps:
            print(f"  {k}: A={amps[k]['A']:.6f} phi={amps[k]['phi']:.6f} "
                  f"omega={freqs[k]['re']:+.6f}{freqs[k]['im']:+.6f}i")
        return {"mismatch": float(bf["mismatch"]), "amplitudes": amps,
                "frequencies": freqs}

    qnms_reg = [(2, 2, n, 1) for n in range(8)]
    result["fit_regular_22n_n0_7"] = run_fit(qnms_reg, "regular ladder")
    result["fit_regular_plus_mirror220"] = run_fit(
        qnms_reg + [(2, 2, 0, -1)], "regular+mirror")

    if "--greedy" in sys.argv:
        greedy = {"runs": []}
        prev_keys = set()
        for kmax in range(1, 10):
            try:
                amp_dict, Q, diff, frac, mm = qnmfits.pick_nmodes_greedy(
                    data=data, chif=chif, Mf=Mf, t0=0.0, target_frac=0.0,
                    num_modes_max=kmax, T=90.0, t_ref=0.0, n_max=7)
                keys = sorted(amp_dict.keys())
                added = [k for k in keys if k not in prev_keys]
                greedy["runs"].append({
                    "num_modes_max": kmax,
                    "keys": [[int(x) for x in k] for k in keys],
                    "added_at_this_kmax": [[int(x) for x in k] for k in added],
                    "frac_unmodeled_power": float(frac),
                    "wf_mismatch": float(mm),
                    "amplitudes": {f"{int(k[0])},{int(k[1])},{int(k[2])},{int(k[3])}":
                                   float(abs(v)) for k, v in amp_dict.items()},
                })
                print(f"greedy kmax={kmax}: added={added} mm={mm:.4e} frac={frac:.3e}")
                prev_keys = set(keys)
            except Exception as e:
                greedy["runs"].append({"num_modes_max": kmax,
                                       "error": repr(e),
                                       "traceback": traceback.format_exc()[-2000:]})
                print(f"greedy kmax={kmax} FAILED: {e!r}")
                break
        result["greedy_pick_nmodes"] = greedy

    OUT.write_text(json.dumps(result, indent=1, default=str))
    print("wrote", OUT)


if __name__ == "__main__":
    main()
