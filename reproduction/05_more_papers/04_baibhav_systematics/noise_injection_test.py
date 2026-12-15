#!/usr/bin/env python
"""
TASK P4 -- Simplified noise-injection test of Baibhav et al. start-time /
systematics claims.

Papers:
  * Baibhav, Berti, Cardoso & Khanna (2018), arXiv:1710.02156:
    noiseless least-squares QNM fits to SXS / point-particle waveforms.
    Single-mode fits are biased; >=1 overtone (preferably 2-3) are needed
    for the fundamental (2,2,0) to ~1% and for (Mf, af) to ~1%.
  * Baibhav & Berti (2018), arXiv:1809.03500:
    frequency-domain GLRT detectability (rho_crit = 8) of fundamental
    *angular* modes (2,2), (3,3), (2,1), (4,4), ... with coloured PSDs
    (AdvLIGO design / Voyager / ET-B / LISA). No time-domain injections,
    no overtones n>0, dominant modes assumed known and subtracted.

This script (Windows, numpy/scipy only, seeded) is deliberately much
simpler -- see EXPLANATION.md for the full deviation list:

  Signals (t in [0, 90] M, t=0 at peak |h22|, dt ~ 0.1 M, 901 samples):
    nr    : SXS:BBH:0305 h22 Lev6 (data/sxs/h0305.npz), peak-aligned.
    synth : noise-free stage-1 N=7 model
            sum_n C_n exp(-i omega_n t) with C_n at t0=0 from
            reproduction/01.../results/tables/coeffs_0305.csv and
            omega_n from .../qnm_omegas_0305.csv (total-mass units).
  Noise: white (flat-PSD) complex Gaussian in the time domain.
    SNR_rms is DEFINED here as RMS(signal)/RMS(noise) over the full
    [0,90]M window, SNR_rms in {10, 20, 50, 100} plus noiseless.
    This is NOT the matched-filter rho of arXiv:1809.03500 Eq. (10),
    and NOT Baibhav et al.'s (nonexistent) noise SNR in arXiv:1710.02156.
    Common random numbers: one standardised complex noise draw per
    (SNR-definition-independent) realisation index is reused, scaled,
    across SNRs, signals and start times t0 (one detector-data realisation
    analysed at several t0, as in a real start-time scan).
  Fits per (signal, SNR_rms, t0 in {0,10,20,30,40}M):
    (a) fundamental-only, (A, omega) both free, nonlinear least_squares
        (TRF, wide bounds; stage-1 used unbounded LM on noiseless data --
        see EXPLANATION.md). Starts at the true omega220 / max|h|.
    (b) fixed-omega N=7 (n=0..7) linear least squares via a precomputed
        pseudo-inverse per t0 (identical optimum to stage-1 lstsq).
  Realisations: --nreal (default 20) per SNR.

Outputs (results/): per-realisation CSVs, aggregated summary CSVs,
recoverable-overtone table, summary.json, figures.

Run:
  C:\\Python314\\python.exe noise_injection_test.py
  C:\\Python314\\python.exe noise_injection_test.py --nreal 3 --outdir results/prototype
"""
import argparse
import csv
import json
import sys
from pathlib import Path

import numpy as np
import scipy.optimize
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from scipy.optimize import least_squares

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]  # ringdown-source-factors/
DATA_NPZ = ROOT / "data" / "sxs" / "h0305.npz"
META_JSON = ROOT / "data" / "sxs" / "metadata_0305.json"
STAGE1_TABLES = ROOT / "reproduction" / "01_thesis_python_mathematica" / "results" / "tables"

T0S = [0.0, 10.0, 20.0, 30.0, 40.0]
SNRS = [10, 20, 50, 100]
SEED = 20261215
N_OVERTONE = 7
TMAX = 90.0

# (no trapezoid use in this script)


def load_inputs():
    meta = json.loads(META_JSON.read_text())
    mf = float(meta["dataframe"]["remnant_mass"])
    chi_f = float(meta["dataframe"]["remnant_dimensionless_spin_mag"])

    omegas = []
    with open(STAGE1_TABLES / "qnm_omegas_0305.csv") as f:
        for row in csv.DictReader(f):
            omegas.append(int(row["n"]))
    # reread in n order
    rows = {}
    with open(STAGE1_TABLES / "qnm_omegas_0305.csv") as f:
        for row in csv.DictReader(f):
            rows[int(row["n"])] = row
    omega = np.array([complex(float(rows[n]["omega_total_mass_re"]),
                               float(rows[n]["omega_total_mass_im"]))
                      for n in range(N_OVERTONE + 1)])

    coeffs = {}
    with open(STAGE1_TABLES / "coeffs_0305.csv") as f:
        for row in csv.DictReader(f):
            if float(row["t0_over_M"]) == 0.0:
                coeffs[int(row["n"])] = complex(float(row["C_re"]), float(row["C_im"]))
    C0 = np.array([coeffs[n] for n in range(N_OVERTONE + 1)])

    d = np.load(DATA_NPZ)
    t_abs, h_abs = d["t"], d["h22"]
    t_peak = float(t_abs[np.argmax(np.abs(h_abs))])
    t_rel = t_abs - t_peak
    mask = (t_rel >= 0.0) & (t_rel <= TMAX)
    t_seg = t_rel[mask]
    h_nr = h_abs[mask].astype(complex)
    h_synth = np.exp(-1j * np.outer(t_seg, omega)) @ C0
    return mf, chi_f, t_peak, t_seg, h_nr, h_synth, omega, C0


def design(t_seg, t0, omegas):
    return np.exp(-1j * np.outer(t_seg - t0, omegas))


def fundamental_fit(t_seg, h_seg, t0, w0):
    """Free (A, omega) single damped sinusoid. TRF with wide bounds.

    Stage-1 used method='lm' unbounded on noiseless data; bounds here are
    deliberately wide ([0.1,1.2] x [0.05, 1.5] x |w_im|) and only prevent
    runaway/growing exponentials in the SNR_rms=10, late-t0 corner where
    the in-window signal RMS is below the noise RMS. Hits are flagged.
    """
    def resid(p):
        A_ = p[0] + 1j * p[1]
        w_ = p[2] + 1j * p[3]
        dd = A_ * np.exp(-1j * w_ * (t_seg - t0)) - h_seg
        return np.concatenate([dd.real, dd.imag])

    p0 = np.array([float(np.max(np.abs(h_seg))), 0.0, w0.real, w0.imag])
    lo = np.array([-2.0, -2.0, 0.1, -0.6])
    hi = np.array([2.0, 2.0, 1.2, -0.005])
    p0 = np.clip(p0, lo + 1e-9, hi - 1e-9)
    r = least_squares(resid, p0, bounds=(lo, hi), method="trf",
                      x_scale=np.array([0.1, 0.1, 0.5, 0.1]), max_nfev=2000)
    at_bound = bool(np.any(r.x <= lo + 1e-6) or np.any(r.x >= hi - 1e-6))
    return (complex(r.x[0], r.x[1]), complex(r.x[2], r.x[3]),
            bool(r.success), at_bound)


def multimode_fit(t_seg, h_seg, t0, omegas_k):
    """Free-(A, omega) fit with k modes (Baibhav et al. method (i), small-k).

    Per-mode wide bounds anchored on the true omegas keep mode identity
    (stage-1 fundamental_fit likewise starts at the true omega220):
    Re w in [0.5, 1.5] x true, Im w in [0.25, 3] x |true| (signed negative).
    Amplitudes start from the linear fit at the true omegas.
    """
    k = len(omegas_k)
    A_des = design(t_seg, t0, omegas_k)
    C_init, *_ = np.linalg.lstsq(A_des, h_seg, rcond=None)
    p0, lo, hi, xs = [], [], [], []
    for j in range(k):
        p0 += [C_init[j].real, C_init[j].imag]
        lo += [-50.0, -50.0]; hi += [50.0, 50.0]
        xs += [max(1.0, abs(C_init[j])), max(1.0, abs(C_init[j]))]
    for j in range(k):
        wr, wi = omegas_k[j].real, omegas_k[j].imag
        p0 += [wr, wi]
        lo += [0.5 * wr, 3.0 * wi]; hi += [1.5 * wr, 0.25 * wi]
        xs += [0.5, 0.3]
    p0 = np.clip(np.array(p0, float), np.array(lo) + 1e-9, np.array(hi) - 1e-9)

    def resid(p):
        A_ = p[0:2 * k:2] + 1j * p[1:2 * k:2]
        w_ = p[2 * k::2] + 1j * p[2 * k + 1::2]
        dd = design(t_seg, t0, w_) @ A_ - h_seg
        return np.concatenate([dd.real, dd.imag])

    r = least_squares(resid, p0, bounds=(lo, hi), method="trf",
                      x_scale=np.array(xs), max_nfev=4000)
    A_fit = r.x[0:2 * k:2] + 1j * r.x[1:2 * k:2]
    w_fit = r.x[2 * k::2] + 1j * r.x[2 * k + 1::2]
    at_bound = bool(np.any(r.x <= np.array(lo) + 1e-6) or
                    np.any(r.x >= np.array(hi) - 1e-6))
    return A_fit, w_fit, bool(r.success), at_bound


def agg_fund(rows):
    """rows: list of dicts for one (signal, snr_label, t0) group."""
    wre = np.array([r["w_re"] for r in rows], float)
    wim = np.array([r["w_im"] for r in rows], float)
    return wre, wim


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--nreal", type=int, default=20)
    ap.add_argument("--outdir", default="results")
    ap.add_argument("--snrs", default="10,20,50,100")
    args = ap.parse_args()
    snrs = [int(s) for s in args.snrs.split(",") if s.strip()]
    nreal = int(args.nreal)
    outdir = HERE / args.outdir
    (outdir / "figures").mkdir(parents=True, exist_ok=True)

    mf, chi_f, t_peak, t_full, h_nr_full, h_synth_full, omega, C0 = load_inputs()
    w_true = omega[0]                      # total-mass units
    mf_w_true = mf * w_true
    signals = {"nr": h_nr_full, "synth": h_synth_full}
    sig_rms = {k: float(np.sqrt(np.mean(np.abs(v) ** 2))) for k, v in signals.items()}

    # per-t0 slices, design, pinv, noiseless NR N=7 coefficients (reference)
    per_t0 = {}
    for t0 in T0S:
        m = (t_full >= t0) & (t_full <= TMAX)
        A7 = design(t_full[m], t0, omega)
        pinv7 = np.linalg.pinv(A7)
        C_ref_nr = pinv7 @ h_nr_full[m]
        # analytic synth coefficients propagated to this t0
        C_true_synth = C0 * np.exp(-1j * omega * t0)
        per_t0[t0] = dict(mask=m, t=t_full[m], A7=A7, pinv7=pinv7,
                          cond=float(np.linalg.cond(A7)),
                          C_ref_nr=C_ref_nr, C_true_synth=C_true_synth,
                          npts=int(m.sum()))

    fund_rows = []   # per realisation fundamental fits
    n7_rows = []     # per realisation N=7 coefficients
    mm_rows = []     # supplemental free-omega 2-/3-mode fits

    def record_multimode(sig_name, snr_label, real_idx, noisy_full, t0_list):
        for t0 in t0_list:
            info = per_t0[t0]
            h_seg = noisy_full[info["mask"]]
            for k in (2, 3):
                A_fit, w_fit, ok, atb = multimode_fit(
                    info["t"], h_seg, t0, omega[:k])
                w0_fit = w_fit[0]
                mm_rows.append(dict(
                    signal=sig_name, snr_rms=snr_label, t0_over_M=t0,
                    realisation=real_idx, n_modes=k,
                    w_re=w0_fit.real, w_im=w0_fit.imag,
                    Mf_w_re=mf * w0_fit.real, Mf_w_im=mf * w0_fit.imag,
                    abs_A0=abs(A_fit[0]), success=ok, at_bound=atb,
                    frac_bias_re=(w0_fit.real - w_true.real) / w_true.real,
                    frac_bias_im=(w0_fit.imag - w_true.imag) / w_true.imag,
                ))

    def record(sig_name, snr_label, real_idx, noisy_full):
        for t0 in T0S:
            info = per_t0[t0]
            h_seg = noisy_full[info["mask"]]
            t_seg = info["t"]
            A_fit, w_fit, ok, atb = fundamental_fit(t_seg, h_seg, t0, omega[0])
            fund_rows.append(dict(
                signal=sig_name, snr_rms=snr_label, t0_over_M=t0,
                realisation=real_idx, w_re=w_fit.real, w_im=w_fit.imag,
                Mf_w_re=mf * w_fit.real, Mf_w_im=mf * w_fit.imag,
                A_re=A_fit.real, A_im=A_fit.imag, abs_A=abs(A_fit),
                success=ok, at_bound=atb,
                frac_bias_re=(w_fit.real - w_true.real) / w_true.real,
                frac_bias_im=(w_fit.imag - w_true.imag) / w_true.imag,
            ))
            C_rec = info["pinv7"] @ h_seg
            # Physical reference for BOTH signals: peak-anchored coefficients
            # propagated to t0.  Using the NR refit at the same late t0 as
            # denominator would be misleading: that refit is severely
            # ill-conditioned (cond_N7 >> 1) and its high-n amplitudes are
            # cancellation artefacts (stage-1/Gao supported-mode lesson),
            # not physical excitations, which have decayed as exp(-t0/tau_n).
            C_true = info["C_true_synth"]
            for n in range(N_OVERTONE + 1):
                n7_rows.append(dict(
                    signal=sig_name, snr_rms=snr_label, t0_over_M=t0,
                    realisation=real_idx, n=n,
                    C_re=C_rec[n].real, C_im=C_rec[n].imag,
                    abs_C=abs(C_rec[n]),
                    abs_C_ref_or_true=abs(C_true[n]),
                    rel_complex_err=abs(C_rec[n] - C_true[n]) / abs(C_true[n])
                    if abs(C_true[n]) > 0 else np.nan,
                ))

    # ---- noiseless (snr label inf, realisation -1) ----
    for sig_name, h_sig in signals.items():
        record(sig_name, "inf", -1, h_sig.copy())

    # ---- noisy: common random numbers across SNR / signal / t0 ----
    rng = np.random.default_rng(SEED)
    # standardised draws: E|z|^2 = 1 per sample (two components / sqrt(2))
    z_draws = [(rng.standard_normal(len(t_full)) +
                1j * rng.standard_normal(len(t_full))) / np.sqrt(2.0)
               for _ in range(nreal)]
    for ireal, z in enumerate(z_draws):
        for snr in snrs:
            for sig_name, h_sig in signals.items():
                sigma_rms = sig_rms[sig_name] / snr   # RMS(noise) over [0,90]
                record(sig_name, str(snr), ireal, h_sig + sigma_rms * z)

    # ---- supplemental multimode free-omega fits (Baibhav method (i)) ----
    # Noiseless: all t0.  Noisy: SNR 10 & 100 (if tested), t0 in {0,10,20},
    # where overtones are still present; late-t0 multimode is ill-posed.
    for sig_name, h_sig in signals.items():
        record_multimode(sig_name, "inf", -1, h_sig.copy(), T0S)
    mm_t0s = [t for t in (0.0, 10.0, 20.0) if t in T0S]
    mm_snrs = [s for s in (10, 100) if s in snrs]
    for ireal, z in enumerate(z_draws):
        for snr in mm_snrs:
            for sig_name, h_sig in signals.items():
                sigma_rms = sig_rms[sig_name] / snr
                record_multimode(sig_name, str(snr), ireal,
                                 h_sig + sigma_rms * z, mm_t0s)

    # ---------------- write per-realisation CSVs ----------------
    def write_csv(path, rows, fields):
        with open(path, "w", newline="") as f:
            w = csv.DictWriter(f, fieldnames=fields)
            w.writeheader()
            for r in rows:
                w.writerow({k: r[k] for k in fields})

    write_csv(outdir / "fundamental_fits.csv", fund_rows,
              ["signal", "snr_rms", "t0_over_M", "realisation", "w_re", "w_im",
               "Mf_w_re", "Mf_w_im", "A_re", "A_im", "abs_A", "success",
               "at_bound", "frac_bias_re", "frac_bias_im"])
    write_csv(outdir / "n7_fits.csv", n7_rows,
              ["signal", "snr_rms", "t0_over_M", "realisation", "n", "C_re",
               "C_im", "abs_C", "abs_C_ref_or_true", "rel_complex_err"])

    # ---------------- aggregate fundamental ----------------
    fund_summary = []
    keys = sorted({(r["signal"], r["snr_rms"], r["t0_over_M"]) for r in fund_rows},
                  key=lambda x: (x[0], x[2], x[1]))
    # deterministic ordering: signal, t0 numeric, snr numeric-ish
    def snr_key(s): return float("inf") if s == "inf" else float(s)
    keys = sorted({(r["signal"], r["snr_rms"], r["t0_over_M"]) for r in fund_rows},
                  key=lambda x: (x[0], x[2], snr_key(x[1])))
    for sig_name, snr_label, t0 in keys:
        rows = [r for r in fund_rows if r["signal"] == sig_name
                and r["snr_rms"] == snr_label and r["t0_over_M"] == t0]
        wre, wim = agg_fund(rows)
        bre = np.array([r["frac_bias_re"] for r in rows])
        bim = np.array([r["frac_bias_im"] for r in rows])
        fund_summary.append(dict(
            signal=sig_name, snr_rms=snr_label, t0_over_M=t0, n_fit=len(rows),
            n_success=sum(r["success"] for r in rows),
            n_at_bound=sum(r["at_bound"] for r in rows),
            mean_w_re=float(np.mean(wre)), std_w_re=float(np.std(wre, ddof=1)) if len(rows) > 1 else 0.0,
            mean_w_im=float(np.mean(wim)), std_w_im=float(np.std(wim, ddof=1)) if len(rows) > 1 else 0.0,
            mean_Mf_w_re=float(mf * np.mean(wre)), mean_Mf_w_im=float(mf * np.mean(wim)),
            true_Mf_w_re=float(mf_w_true.real), true_Mf_w_im=float(mf_w_true.imag),
            mean_frac_bias_re=float(np.mean(bre)),
            std_frac_bias_re=float(np.std(bre, ddof=1)) if len(rows) > 1 else 0.0,
            median_frac_bias_re=float(np.median(bre)),
            mean_frac_bias_im=float(np.mean(bim)),
            std_frac_bias_im=float(np.std(bim, ddof=1)) if len(rows) > 1 else 0.0,
            median_frac_bias_im=float(np.median(bim)),
        ))
    write_csv(outdir / "fundamental_summary.csv", fund_summary, list(fund_summary[0].keys()))

    write_csv(outdir / "multimode_fits.csv", mm_rows,
              ["signal", "snr_rms", "t0_over_M", "realisation", "n_modes",
               "w_re", "w_im", "Mf_w_re", "Mf_w_im", "abs_A0", "success",
               "at_bound", "frac_bias_re", "frac_bias_im"])
    mm_summary = []
    mm_keys = sorted({(r["signal"], r["snr_rms"], r["t0_over_M"], r["n_modes"])
                      for r in mm_rows},
                     key=lambda x: (x[0], x[2], snr_key(x[1]), x[3]))
    for sig_name, snr_label, t0, k in mm_keys:
        rows = [r for r in mm_rows if r["signal"] == sig_name
                and r["snr_rms"] == snr_label and r["t0_over_M"] == t0
                and r["n_modes"] == k]
        bre = np.array([r["frac_bias_re"] for r in rows])
        bim = np.array([r["frac_bias_im"] for r in rows])
        mm_summary.append(dict(
            signal=sig_name, snr_rms=snr_label, t0_over_M=t0, n_modes=k,
            n_fit=len(rows), n_success=sum(r["success"] for r in rows),
            n_at_bound=sum(r["at_bound"] for r in rows),
            mean_frac_bias_re=float(np.mean(bre)),
            std_frac_bias_re=float(np.std(bre, ddof=1)) if len(rows) > 1 else 0.0,
            median_frac_bias_re=float(np.median(bre)),
            mean_frac_bias_im=float(np.mean(bim)),
            std_frac_bias_im=float(np.std(bim, ddof=1)) if len(rows) > 1 else 0.0,
            median_frac_bias_im=float(np.median(bim)),
            mean_Mf_w_re=float(np.mean([r["Mf_w_re"] for r in rows])),
            mean_Mf_w_im=float(np.mean([r["Mf_w_im"] for r in rows])),
        ))
    write_csv(outdir / "multimode_summary.csv", mm_summary, list(mm_summary[0].keys()))

    # ---------------- aggregate N=7 ----------------
    n7_summary = []
    for sig_name in ["nr", "synth"]:
        for t0 in T0S:
            for snr_label in [str(s) for s in snrs] + ["inf"]:
                for n in range(N_OVERTONE + 1):
                    rows = [r for r in n7_rows if r["signal"] == sig_name
                            and r["snr_rms"] == snr_label
                            and r["t0_over_M"] == t0 and r["n"] == n]
                    if not rows:
                        continue
                    C = np.array([r["C_re"] + 1j * r["C_im"] for r in rows])
                    aref = rows[0]["abs_C_ref_or_true"]
                    rms_rel = (float(np.sqrt(np.mean(
                        [r["rel_complex_err"] ** 2 for r in rows])))
                        if aref > 0 else float("nan"))
                    n7_summary.append(dict(
                        signal=sig_name, snr_rms=snr_label, t0_over_M=t0, n=n,
                        n_fit=len(rows), abs_C_ref_or_true=float(aref),
                        abs_C_NR_noiseless_refit_at_t0=float(abs(per_t0[t0]["C_ref_nr"][n])),
                        mean_abs_C=float(np.mean(np.abs(C))),
                        std_abs_C=float(np.std(np.abs(C), ddof=1)) if len(rows) > 1 else 0.0,
                        frac_scatter_absC=float(np.std(np.abs(C), ddof=1) / np.mean(np.abs(C)))
                        if len(rows) > 1 and np.mean(np.abs(C)) > 0 else 0.0,
                        rms_rel_complex_err=rms_rel,
                        cond_N7=per_t0[t0]["cond"],
                    ))
    write_csv(outdir / "n7_summary.csv", n7_summary, list(n7_summary[0].keys()))

    # ---------------- recoverable overtone table ----------------
    # "Recoverable" (this work's criterion, stated explicitly):
    #   rms |C_rec - C_ref/true| / |C_ref/true| < thresh, contiguous from n=0.
    rec_rows = []
    for sig_name in ["nr", "synth"]:
        for t0 in T0S:
            for snr_label in [str(s) for s in snrs] + ["inf"]:
                entry = dict(signal=sig_name, snr_rms=snr_label, t0_over_M=t0)
                for thresh, tag in [(0.5, "0.5"), (1.0, "1.0")]:
                    maxn = -1
                    for n in range(N_OVERTONE + 1):
                        r = next(x for x in n7_summary if x["signal"] == sig_name
                                 and x["snr_rms"] == snr_label
                                 and x["t0_over_M"] == t0 and x["n"] == n)
                        if r["rms_rel_complex_err"] < thresh:
                            maxn = n
                        else:
                            break
                    entry[f"max_recoverable_n_rmsrel_lt_{tag}"] = maxn
                rec_rows.append(entry)
    write_csv(outdir / "recoverable_summary.csv", rec_rows, list(rec_rows[0].keys()))

    # ---------------- figures ----------------
    plt.rcParams.update({"figure.dpi": 140, "font.size": 10})
    snr_plot = [(10, "C0", "o"), (20, "C1", "s"), (50, "C2", "^"), (100, "C3", "D")]
    fig, axs = plt.subplots(2, 1, figsize=(8.5, 7), sharex=True)
    for ax, sig_name in zip(axs, ["nr", "synth"]):
        title_sig = ("NR BBH:0305 h22 (noiseless reference = stage-1 fit)"
                     if sig_name == "nr" else
                     "Synthetic N=7 control (true omega220 known exactly)")
        for snr, col, mk in snr_plot:
            pts = [r for r in fund_summary if r["signal"] == sig_name
                   and r["snr_rms"] == str(snr)]
            pts.sort(key=lambda r: r["t0_over_M"])
            x = np.array([r["t0_over_M"] for r in pts])
            y = 100 * np.array([r["mean_frac_bias_re"] for r in pts])
            e = 100 * np.array([r["std_frac_bias_re"] for r in pts])
            ax.errorbar(x, y, yerr=e, marker=mk, color=col, capsize=3,
                        lw=1.2, label=f"SNR_rms={snr} (mean±1σ, n={nreal})")
        pts0 = [r for r in fund_summary if r["signal"] == sig_name
                and r["snr_rms"] == "inf"]
        pts0.sort(key=lambda r: r["t0_over_M"])
        ax.plot([r["t0_over_M"] for r in pts0],
                [100 * r["frac_bias_re"] if "frac_bias_re" in r else
                 100 * r["mean_frac_bias_re"] for r in pts0],
                "k-", lw=2, marker="x", label="noiseless")
        ax.axhline(0, color="0.6", lw=0.8)
        ax.set_ylabel(r"mean $\delta{\rm Re}\,\omega/{\rm Re}\,\omega_{220}$ [%]" "\n"
                      r"($\equiv \delta f_{220}/f_{220}$)")
        ax.set_title(f"{'NR' if sig_name=='nr' else 'Synthetic'}: {title_sig}", fontsize=10)
        ax.set_ylim(-15.0, 4.0)
        ax.set_yticks([-15, -10, -5, 0])
        ax.grid(alpha=0.25, which="both")
        ax.legend(fontsize=8, ncol=2)
    axs[-1].set_xlabel(r"fit start time $t_0$ [$M$]  (window $[t_0,90M]$)")
    fig.suptitle("Fundamental-only free-$\\omega$ bias vs start time and SNR_rms\n"
                 "BBH:0305 ringdown, white-noise injections (see EXPLANATION.md)", fontsize=11)
    fig.tight_layout(rect=[0, 0, 1, 0.94])
    fig.savefig(outdir / "figures" / "fundamental_bias_vs_t0.png")
    plt.close(fig)

    # multimode free-omega figure (noiseless, N=1 vs 2 vs 3 modes)
    fig, axs = plt.subplots(1, 2, figsize=(10, 4), sharey=True)
    for ax, sig_name in zip(axs, ["nr", "synth"]):
        pts1 = [r for r in fund_summary if r["signal"] == sig_name
                and r["snr_rms"] == "inf"]
        pts1.sort(key=lambda r: r["t0_over_M"])
        ax.plot([r["t0_over_M"] for r in pts1],
                [100 * r["mean_frac_bias_re"] for r in pts1],
                "k-o", lw=1.6, label="N=1 fundamental only (noiseless)")
        for k, col, mk in [(2, "C1", "s"), (3, "C2", "^")]:
            pts = [r for r in mm_summary if r["signal"] == sig_name
                   and r["snr_rms"] == "inf" and r["n_modes"] == k]
            pts.sort(key=lambda r: r["t0_over_M"])
            ax.plot([r["t0_over_M"] for r in pts],
                    [100 * r["mean_frac_bias_re"] for r in pts],
                    color=col, marker=mk, lw=1.4,
                    label=f"N={k} modes free-$\\omega$ (noiseless)")
        ax.axhline(0, color="0.6", lw=0.8)
        ax.set_xlabel(r"fit start time $t_0$ [$M$]")
        ax.set_title(f"{'NR' if sig_name=='nr' else 'Synthetic'}")
        ax.set_yscale("symlog", linthresh=0.1)
        ax.set_ylim(-16.0, 1.0)
        ax.set_yticks([-10, -1, -0.1, 0, 0.1, 1.0])
        ax.grid(alpha=0.25, which="both")
        ax.legend(fontsize=8)
    axs[0].set_ylabel(r"$\delta{\rm Re}\,\omega_{220}/{\rm Re}\,\omega_{220}$ [%] (noiseless)")
    fig.suptitle("Multimode free-$\\omega$ fits remove most of the fundamental bias\n"
                 "(Baibhav et al. method (i), cf. their Fig. 1)", fontsize=11)
    fig.tight_layout(rect=[0, 0, 1, 0.9])
    fig.savefig(outdir / "figures" / "multimode_bias_vs_t0_noiseless.png")
    plt.close(fig)

    # N=7 relative scatter figure (NR + synth, t0 = 0, 10, 20)
    fig, axs = plt.subplots(1, 3, figsize=(11, 3.8), sharey=True)
    for ax, t0 in zip(axs, [0.0, 10.0, 20.0]):
        for snr, col, mk in snr_plot:
            for sig_i, sig_name in enumerate(["nr", "synth"]):
                pts = [r for r in n7_summary if r["signal"] == sig_name
                       and r["snr_rms"] == str(snr) and r["t0_over_M"] == t0]
                pts.sort(key=lambda r: r["n"])
                ls = "-" if sig_name == "nr" else "--"
                ax.plot([r["n"] for r in pts],
                        [r["rms_rel_complex_err"] for r in pts],
                        marker=mk, color=col, ls=ls, lw=1.1,
                        label=f"SNR={snr} {'NR' if sig_name=='nr' else 'synth'}")
        ax.axhline(1.0, color="k", lw=0.8, ls=":")
        ax.set_yscale("log")
        ax.set_xlabel("overtone n")
        ax.set_title(f"t0 = {t0:.0f}M")
        ax.grid(alpha=0.25, which="both")
    axs[0].set_ylabel(r"RMS $|C_n^{rec}-C_n^{ref/true}|/|C_n^{ref/true}|$")
    axs[0].legend(fontsize=7, ncol=2)
    fig.suptitle("Fixed-$\\omega$ N=7 amplitude scatter vs overtone (white noise)\n"
                 "dotted line = 100% (noise-dominated criterion)", fontsize=11)
    fig.tight_layout(rect=[0, 0, 1, 0.88])
    fig.savefig(outdir / "figures" / "n7_amplitude_scatter_vs_n.png")
    plt.close(fig)

    # waveform / noise illustration (1 realisation, SNR_rms = 10 and 50, synth)
    fig, axs = plt.subplots(2, 1, figsize=(8.5, 5), sharex=True)
    z0 = z_draws[0]
    for ax, snr in zip(axs, [10, 50]):
        noisy = h_synth_full + (sig_rms["synth"] / snr) * z0
        ax.plot(t_full, h_synth_full.real, "k-", lw=1.2, label="synthetic (true)")
        ax.plot(t_full, noisy.real, ".", ms=2, alpha=0.5, label=f"synthetic + noise, SNR_rms={snr}")
        ax.plot(t_full, h_nr_full.real, "r--", lw=0.8, alpha=0.8, label="NR BBH:0305 (for reference)")
        ax.set_ylabel(r"Re $h_{22}$")
        ax.legend(fontsize=8)
        ax.grid(alpha=0.2)
    axs[-1].set_xlabel(r"$t$ [$M$] (peak-aligned, $t=0$ at peak $|h_{22}|$)")
    fig.suptitle("Illustration: one white-noise realisation (index 0)\n"
                 "SNR_rms = RMS(signal)/RMS(noise) over [0,90]M -- NOT matched-filter $\\rho$",
                 fontsize=11)
    fig.tight_layout(rect=[0, 0, 1, 0.9])
    fig.savefig(outdir / "figures" / "waveform_noise_illustration.png")
    plt.close(fig)

    # ---------------- summary.json ----------------
    def pick(sig, snr, t0):
        return next(r for r in fund_summary if r["signal"] == sig
                    and r["snr_rms"] == str(snr) and r["t0_over_M"] == t0)

    def pick_rec(sig, snr, t0):
        return next(r for r in rec_rows if r["signal"] == sig
                    and r["snr_rms"] == str(snr) and r["t0_over_M"] == t0)

    counterintuitive = {}
    headline = {}
    for sig_name in ["nr", "synth"]:
        for snr in snrs:
            for t0 in T0S:
                r = pick(sig_name, snr, t0)
                headline[f"{sig_name}_SNR{snr}_t0{int(t0)}"] = dict(
                    mean_frac_bias_re=r["mean_frac_bias_re"],
                    std_frac_bias_re=r["std_frac_bias_re"],
                    mean_frac_bias_im=r["mean_frac_bias_im"],
                    std_frac_bias_im=r["std_frac_bias_im"],
                    mean_Mf_w_re=r["mean_Mf_w_re"], mean_Mf_w_im=r["mean_Mf_w_im"],
                    n_at_bound=r["n_at_bound"])

    summary = dict(
        experiment="Baibhav-systematics simplified white-noise injections (TASK P4)",
        seed=SEED, nreal=nreal, snrs_tested=snrs, t0s=T0S,
        signal_rms_0_90M=sig_rms, Mf=mf, chi_f=chi_f, t_peak_abs=t_peak,
        true_Mf_omega220=dict(re=float(mf_w_true.real), im=float(mf_w_true.imag)),
        omega220_total_mass=dict(re=float(w_true.real), im=float(w_true.imag)),
        cond_N7_by_t0={str(t0): per_t0[t0]["cond"] for t0 in T0S},
        in_window_signal_rms_nr={
            str(t0): float(np.sqrt(np.mean(np.abs(h_nr_full[per_t0[t0]["mask"]]) ** 2)))
            for t0 in T0S},
        noiseless_fundamental={
            f"{sig}_t0{int(t0)}": dict(
                frac_bias_re=pick(sig, "inf", t0)["mean_frac_bias_re"],
                frac_bias_im=pick(sig, "inf", t0)["mean_frac_bias_im"],
                Mf_w_re=pick(sig, "inf", t0)["mean_Mf_w_re"],
                Mf_w_im=pick(sig, "inf", t0)["mean_Mf_w_im"])
            for sig in ["nr", "synth"] for t0 in T0S},
        multimode_free_omega={
            f"{r['signal']}_SNR{r['snr_rms']}_t0{int(r['t0_over_M'])}_N{r['n_modes']}modes": dict(
                mean_frac_bias_re=r["mean_frac_bias_re"],
                std_frac_bias_re=r["std_frac_bias_re"],
                median_frac_bias_re=r["median_frac_bias_re"],
                mean_frac_bias_im=r["mean_frac_bias_im"],
                median_frac_bias_im=r["median_frac_bias_im"],
                n_at_bound=r["n_at_bound"])
            for r in mm_summary},
        headline_fundamental=headline,
        recoverable={
            f"{sig}_SNR{snr}_t0{int(t0)}": pick_rec(sig, snr, t0)
            for sig in ["nr", "synth"] for snr in snrs + ["inf"] for t0 in T0S},
        definitions=dict(
            snr_rms="RMS(signal)/RMS(complex noise) over full [0,90]M window; "
                    "noise RMS fixed per SNR across t0 (in-window effective SNR falls at late t0)",
            frac_bias_re="(Re w_rec - Re w220)/Re w220 = delta f220 / f220",
            frac_bias_im="(Im w_rec - Im w220)/Im w220 (both Im negative)",
            recoverable="rms_rel_complex_err < 0.5 (strict) / < 1.0 (noise-dominated threshold), "
                        "contiguous from n=0; reference for BOTH signals = peak-anchored "
                        "C_n exp(-i w_n t0) (synth exact; NR physical excitation). "
                        "NR noiseless refit-at-t0 amplitudes are stored separately "
                        "(abs_C_NR_noiseless_refit_at_t0) and are ill-conditioned at late t0.",
            noise="white complex Gaussian, common random numbers across SNR/signal/t0, "
                  "seed 20261215 (see script)"),
        caveats=[
            "White noise, not aLIGO/ET/LISA coloured PSD (1809.03500 Eq. 10 route not used).",
            "Single NR sim BBH:0305 vs 1710.02156 SXS:BBH:0180 (q=1) / 0183 (q=3) nonspinning + point particles.",
            "No Bayesian marginalisation, no (Mf, af) Kerr-enforced fit (1710.02156 method ii), "
            "no GLRT / rho_crit=8 thresholding (1809.03500), no sky/inclination averaging.",
            "Fundamental fit: TRF bounded (wide) vs stage-1 unbounded LM; starts at true omega220.",
            "NR reference amplitudes at late t0 are themselves ill-conditioned (cond_N7 grows); "
            "scatter is quoted relative to that reference, so 'recoverable' at late t0 can be vacuous "
            "for high n whose reference amplitude is a cancellation artefact (see EXPLANATION.md).",
        ],
    )
    (outdir / "summary.json").write_text(json.dumps(summary, indent=1))

    # console headline
    print(f"signals RMS[0,90]: nr={sig_rms['nr']:.4f} synth={sig_rms['synth']:.4f} "
          f"Mf={mf:.7f} chi_f={chi_f:.4f} npts={len(t_full)} dt~0.1M")
    print(f"true Mf*omega220 = {mf_w_true.real:.6f} {mf_w_true.imag:+.6f}i")
    for sig_name in ["nr", "synth"]:
        print(f"-- {sig_name} noiseless fundamental frac bias (re%, im%):")
        for t0 in T0S:
            r = pick(sig_name, "inf", t0)
            print(f"   t0={t0:4.0f}  {100*r['mean_frac_bias_re']:+8.2f}  {100*r['mean_frac_bias_im']:+8.2f}"
                  f"   Mfw=({r['mean_Mf_w_re']:.4f},{r['mean_Mf_w_im']:+.4f})")
    print("-- fundamental mean frac bias re% (std%) by SNR:")
    for sig_name in ["nr", "synth"]:
        for t0 in T0S:
            cells = []
            for snr in snrs:
                r = pick(sig_name, snr, t0)
                cells.append(f"SNR{snr}: {100*r['mean_frac_bias_re']:+.2f}({100*r['std_frac_bias_re']:.2f})"
                             f"[bnd{r['n_at_bound']}]")
            print(f"   {sig_name} t0={t0:4.0f}  " + "  ".join(cells))
    print("-- recoverable max n (rms_rel<1.0):")
    for sig_name in ["nr", "synth"]:
        for t0 in T0S:
            cells = [f"SNR{snr}:n<={pick_rec(sig_name, snr, t0)['max_recoverable_n_rmsrel_lt_1.0']}"
                     for snr in snrs]
            cells.append(f"inf:n<={pick_rec(sig_name, 'inf', t0)['max_recoverable_n_rmsrel_lt_1.0']}")
            print(f"   {sig_name} t0={t0:4.0f}  " + "  ".join(cells))
    print("-- multimode free-omega fundamental frac bias re% (median, std):")
    for r in mm_summary:
        print(f"   {r['signal']} SNR{r['snr_rms']} t0={r['t0_over_M']:4.0f} N={r['n_modes']} "
              f"mean {100*r['mean_frac_bias_re']:+.3f} med {100*r['median_frac_bias_re']:+.3f} "
              f"std {100*r['std_frac_bias_re']:.3f} [bnd{r['n_at_bound']}/{r['n_fit']}, "
              f"im med {100*r['median_frac_bias_im']:+.3f}]")
    print(f"wrote {outdir}  (fundamental_fits={len(fund_rows)} rows, n7_fits={len(n7_rows)} rows)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
