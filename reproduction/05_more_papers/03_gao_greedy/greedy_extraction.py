#!/usr/bin/env python
"""
Stage — Gao et al. (2025, arXiv:2502.15921) greedy QNM extraction,
scoped implementation on SXS:BBH:0305 h22.

Paper algorithm (extracted from the PDF, see EXPLANATION.md for section
references): Gao et al.'s "linear greedy" (Sec. II D, III C.2) is NOT a
mismatch-stepwise mode-selection algorithm. It orders modes by overtone
n ascending, extracts n=0 first, FIXES those coefficients (to values
determined from a lowest-uncertainty-window/bootstrap analysis,
Sec. III A/D, Criteria 1-2), then extracts n=1 with n=0 held fixed,
etc. (their Eq. 30: uC = (uB)^{-1}(uA - cB^dagger fC)). Fitting is the
multimode "eigenvalue method" (Sec. II B, Eqs. 15-19) with QNM
rescaling at ti (Sec. II C, Eqs. 23-25), simultaneously to signal
modes (2..4,2) with spheroidal QNMs w+_{(2~4)2(0~N)}.

This script implements, scoped to the single spherical mode h22
(no spheroidal mixing; mixing coefficient = 1 for (2,2)):

  Variant A (task's natural forward-stepwise greedy):
    At each step try adding every remaining candidate, refit ALL
    coefficients by linear least squares over [t0, 90], keep the
    addition with lowest mismatch. Stopping rule (ours, documented):
    stop WITHOUT accepting a candidate whose relative mismatch
    improvement is < 10% (first mode always accepted). Full
    (unstopped) trajectories are also recorded.

  Variant B1 (paper-ordered fixing, fixed t0 adaptation):
    For n=0..7: fit absorber model {n..min(7,n+2)} with all modes
    <n FIXED to their stage-determined values (Eq. 30 subtraction),
    record target-n coefficient, then fix it. This mirrors
    Sec. III C.2 ordering in a single-window setting.

  Variant B2 (paper-faithful robustness/fixing determination):
    For each target n, for absorber models N=n+1..n+3 (Criterion 2:
    N>n), compute C_n(ti) over ti in [0,40] (step 0.25M, window
    [ti,90]), with lower modes fixed as in B1 but only if previously
    judged robust. Slide windows (10M for n<2, 5M for n>=2,
    Sec. III A / Table I), bootstrap (2000 resamples; Gao use
    100000) the median amplitude/phase, form joint relative
    uncertainty Delta(tw) (their Eq. 31), take Delta_min window.
    Robust iff Criterion 1 (Delta_min < 0.01) and Criterion 2
    (N>n); the fixed value for later stages is the model-fit
    median over passing models (Sec. III A/D). Non-robust modes
    are tentative and NOT fixed (Gao's C321 precedent, Sec. III D).
    Deviations (single spherical mode, te=90 not 100M, bootstrap
    count, decay-eligibility window cap, phase branch alignment)
    are documented in EXPLANATION.md.

Candidate set (task scoping): prograde (2,2,n,+) n=0..7 from
stage-1 qnm_omegas_0305.csv (total-mass units) plus TWO mirror
fundamental candidates, distinguished explicitly:
  * "220m": the true h22 mirror/retrograde-mirror frequency
    omega^-_{220} = -conj(omega^+_{2,-2,0}) (Gao Eq. 3 applied
    with m -> -m; = qnmfits (2,2,0,-)). omega^+_{2,-2,0} from
    the qnm package at the same (Mf, chif) via the WSL audit
    venv (hardcoded; see OMEGA_RETRO_MIRROR220 below).
  * "220-": omega = -conj(omega^+_{220}), the task's shorthand
    branch (= omega^-_{2,-2,0}, which by Gao Eq. 32 belongs to
    signal mode h_{2,-2}, not h22). Included so the shorthand
    can be tested rather than assumed.
Variant B uses prograde only (Gao Sec. III B: "no retrograde
modes were robustly fit").

Mismatch: stage-1 convention, 1 - <h,model>/|h||model| with
trapezoidal inner products over [t0,90]; coefficients by
(unweighted-sample) linear least squares on basis
exp(-i omega_k (t-t0)) (Gao rescaling, Sec. II C: each basis
has unit magnitude at window start).

Run (Windows python, numpy/scipy/matplotlib only):
    python greedy_extraction.py
Outputs in results/: CSVs, summary.json, figures/.
"""
import csv
import json
from pathlib import Path

import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]                     # ringdown-source-factors/
DATA = ROOT / "data" / "sxs" / "h0305.npz"
OMEGA_CSV = (ROOT / "reproduction" / "01_thesis_python_mathematica"
             / "results" / "tables" / "qnm_omegas_0305.csv")
OUT = HERE / "results"
FIGS = OUT / "figures"
OUT.mkdir(parents=True, exist_ok=True)
FIGS.mkdir(parents=True, exist_ok=True)

T_END = 90.0
MAIN_T0S = [0.0, 10.0, 20.0]
SCAN_T0S = list(range(-5, 41, 5))
STOP_REL = 0.10
BOOT_B = 2000
BOOT_SEED = 12345
TI_STEP = 0.25
TI_MAX = 40.0
DECAY_FLOOR = 1e-2      # window-start envelope eligibility (B2)

# ---------------------------------------------------------------- data
_d = np.load(DATA)
_t_abs, _h_abs = _d["t"], _d["h22"]
_t_peak = float(_t_abs[np.argmax(np.abs(_h_abs))])
T = _t_abs - _t_peak                       # peak-aligned, as stage 1
H22 = _h_abs

OMEGAS = []
with open(OMEGA_CSV) as f:
    for r in csv.DictReader(f):
        OMEGAS.append(complex(float(r["omega_total_mass_re"]),
                              float(r["omega_total_mass_im"])))
OMEGAS = np.array(OMEGAS)                  # (2,2,n,+) n=0..7, total-mass

# omega^+_{2,-2,0} (total-mass) from qnm 0.4.4 at Mf=0.9520329397043087,
# chif=0.6920851868170296 (WSL bbh-simulation venv, audit run);
# mirror in h22: omega^-_{220} = -conj(omega^+_{2,-2,0}).
OMEGA_RETRO_MIRROR220 = -np.conj(complex(0.3259781400670708, -0.09320283329034296))

# candidate registry: (label, omega, n_or_None, kind)
CANDS = [(f"22{n}+", OMEGAS[n], n, "prograde") for n in range(8)]
CANDS.append(("220m", OMEGA_RETRO_MIRROR220, 0, "mirror_true_h22"))
CANDS.append(("220-", -np.conj(OMEGAS[0]), 0, "mirror_task_shorthand"))
LABELS = [c[0] for c in CANDS]
OMEGA_ALL = np.array([c[1] for c in CANDS])
N_OF = [c[2] for c in CANDS]

# Gao et al. Table II model-fit medians (Sec. III B), for comparison.
GAO_TABLE2 = {   # label: (modA, modphi) ; (3,2,0)/(4,2,0)/(3,2,1) not in h22 scope
    "220+": (0.97100, 1.482222),
    "221+": (4.224, -0.658),
    "222+": (11.92, 2.762),
    "320+": (0.037814, -0.8288),
    "420+": (0.00200, -2.307),
    "321+": (0.268, -2.930),               # tentative in Gao (fails full criteria)
}

_trapz = getattr(np, "trapezoid", None) or np.trapz


def segment(t0):
    m = (T >= t0) & (T <= T_END)
    return T[m], H22[m]


def design(t_seg, t0, omegas):
    """Basis exp(-i w (t-t0)); unit magnitude at t0 (Gao rescaling)."""
    return np.exp(-1j * np.outer(t_seg - t0, omegas))


def mismatch(h_seg, h_mod, t_seg):
    num = _trapz(h_seg * np.conj(h_mod), x=t_seg)
    n1 = np.sqrt(np.real(_trapz(h_seg * np.conj(h_seg), x=t_seg)))
    n2 = np.sqrt(np.real(_trapz(h_mod * np.conj(h_mod), x=t_seg)))
    if n1 < 1e-300 or n2 < 1e-300:
        return 1.0
    return 1.0 - float(np.real(num) / (n1 * n2))


def fit_ls(t0, cand_idx):
    """Simultaneous LSQ fit of candidates cand_idx over [t0,90].
    Returns (C_segment_origin_at_t0, mismatch, cond)."""
    t_seg, h_seg = segment(t0)
    A = design(t_seg, t0, OMEGA_ALL[list(cand_idx)])
    C, *_ = np.linalg.lstsq(A, h_seg, rcond=None)
    mm = mismatch(h_seg, A @ C, t_seg)
    cond = float(np.linalg.cond(A))
    return C, mm, cond


def to_peak_origin(C_seg, cand_idx, t0):
    """C(t) model sum C_seg exp(-iw(t-t0)) = sum C_pk exp(-iw t),
    C_pk = C_seg * exp(i w t0)  (tpeak = 0; Gao Eq. 33 convention)."""
    return np.asarray(C_seg) * np.exp(1j * OMEGA_ALL[list(cand_idx)] * t0)


def model_h(t_seg, cand_idx, C_peak):
    """Waveform from peak-origin coefficients, prograde/mirror generic."""
    out = np.zeros(len(t_seg), dtype=complex)
    for c, w in zip(C_peak, OMEGA_ALL[list(cand_idx)]):
        out += c * np.exp(-1j * w * t_seg)
    return out


# ------------------------------------------------- Variant A: stepwise
def stepwise(t0, stop_rel=STOP_REL, full=False):
    """Forward stepwise selection. Returns (steps, stopped_set,
    stopped_mm, rejected_label_or_None).
    Each step dict: step, added, mismatch, rel_improvement,
    accepted (under stopping rule), selected(list), C_seg, C_peak."""
    sel = []
    steps = []
    prev_mm = 1.0                     # empty-model mismatch
    rejected = None
    n_steps_max = len(CANDS)
    for step in range(1, n_steps_max + 1):
        best = None
        for i in range(len(CANDS)):
            if i in sel:
                continue
            C, mm, _cd = fit_ls(t0, sel + [i])
            if best is None or mm < best[1]:
                best = (i, mm, C)
        i, mm, C = best
        rel = (prev_mm - mm) / prev_mm if prev_mm > 0 else 0.0
        accept = True if step == 1 else (rel >= stop_rel)
        if full:
            accept_recorded = accept
        else:
            accept_recorded = accept
        steps.append({
            "step": step, "added_idx": i, "added": LABELS[i],
            "mismatch": mm, "rel_improvement": float(rel),
            "accepted_by_stopping_rule": bool(accept_recorded),
            "selected_idx": list(sel + [i]) if accept_recorded else list(sel),
            "C_seg_newset": C, "cand_newset": list(sel + [i]),
        })
        if not accept_recorded and not full:
            rejected = LABELS[i]
            break
        if not accept_recorded and full:
            # record rejection but continue full trajectory; remember first reject
            if rejected is None:
                rejected = LABELS[i]
            # do not add this candidate to sel for full continuation?
            # Full trajectory = greedy continuation: add it anyway but flag.
            sel = sel + [i]
            prev_mm = mm
            continue
        sel = sel + [i]
        prev_mm = mm
    return steps, rejected


def stepwise_stopped_set(t0):
    """Stopping-rule set (rejected candidate NOT included)."""
    steps, rejected = stepwise(t0, full=False)
    if steps and steps[-1]["accepted_by_stopping_rule"]:
        sel = steps[-1]["selected_idx"]
        mm = steps[-1]["mismatch"]
        C = steps[-1]["C_seg_newset"]
    elif steps:
        sel = steps[-2]["selected_idx"] if len(steps) > 1 else []
        # refit stopped set for its coefficients/mismatch
        if sel:
            C, mm, _ = fit_ls(t0, sel)
        else:
            C, mm = np.array([]), 1.0
    else:
        sel, C, mm = [], np.array([]), 1.0
    return sel, C, mm, rejected, steps


# ------------------------------------------------- fixed N ladder
def fixed_ladder(t0):
    rows = []
    for N in range(8):
        idx = list(range(N + 1))          # prograde 22n, n<=N (candidates 0..N)
        C, mm, cond = fit_ls(t0, idx)
        rows.append({"t0": t0, "N": N, "mismatch": mm, "cond": cond,
                     "C_seg": C, "idx": idx})
    return rows


# ------------------------------------------------- Variant B1 ordered fixing
def paper_fixed_t0(t0):
    """Gao Sec. II D / III C.2 ordering at a single t0 (adaptation):
    stage n fits absorber {n..min(7,max(4,n+2))} (Gao use N up to 4
    absorber models even for low n, Fig. 5) with <n fixed (Eq. 30
    subtraction), records target, fixes it. Fixed dict peak-origin."""
    t_seg, h_seg = segment(t0)
    fixed = {}                            # cand idx -> C_peak
    rows = []
    for n in range(8):
        n_abs = min(7, max(4, n + 2))
        free = list(range(n, n_abs + 1))  # prograde cand idx == n
        resid = h_seg.copy()
        for fi, Cp in fixed.items():
            resid -= Cp * np.exp(-1j * OMEGA_ALL[fi] * t_seg)
        A = design(t_seg, t0, OMEGA_ALL[free])
        Cfree_seg, *_ = np.linalg.lstsq(A, resid, rcond=None)
        Cfree_pk = to_peak_origin(Cfree_seg, free, t0)
        target_Cpk = Cfree_pk[free.index(n)]
        # stage-model mismatch (fixed + fitted absorbers)
        Cp_all = dict(fixed)
        for fi, cp in zip(free, Cfree_pk):
            Cp_all[fi] = cp
        idx_all = sorted(Cp_all)
        mod_stage = model_h(t_seg, idx_all, [Cp_all[i] for i in idx_all])
        mm_stage = mismatch(h_seg, mod_stage, t_seg)
        # fix target, cumulative fixed-only mismatch
        fixed[n] = target_Cpk
        idx_fx = sorted(fixed)
        mod_fx = model_h(t_seg, idx_fx, [fixed[i] for i in idx_fx])
        mm_cumfixed = mismatch(h_seg, mod_fx, t_seg)
        rows.append({
            "t0": t0, "stage_n": n, "absorber_N": n_abs,
            "target_A_peak": float(abs(target_Cpk)),
            "target_phi_peak": float(np.angle(target_Cpk)),
            "target_A_seg": float(abs(Cfree_seg[free.index(n)])),
            "target_phi_seg": float(np.angle(Cfree_seg[free.index(n)])),
            "stage_model_mismatch": mm_stage,
            "cumulative_fixed_mismatch": mm_cumfixed,
            "fixed_so_far": ";".join(LABELS[i] for i in idx_fx),
        })
    return rows, fixed


# ------------------------------------------------- Variant B2 window/bootstrap
def fit_series_fixed(free_idx, fixed_peak, tis):
    """C_peak(ti) series for free candidates with fixed subtracted.
    fixed_peak: dict cand idx -> C_peak (prograde idx>=0 only here)."""
    series = []
    for ti in tis:
        t_seg, h_seg = segment(float(ti))
        resid = h_seg.copy()
        for fi, Cp in fixed_peak.items():
            resid -= Cp * np.exp(-1j * OMEGA_ALL[fi] * t_seg)
        A = design(t_seg, float(ti), OMEGA_ALL[list(free_idx)])
        C, *_ = np.linalg.lstsq(A, resid, rcond=None)
        series.append(to_peak_origin(C, free_idx, float(ti)))
    return np.array(series)


def unwrap_phases(ph):
    """Align phases to circular-mean branch (avoids +/-pi jumps)."""
    ref = float(np.angle(np.mean(np.exp(1j * ph))))
    return ref + ((ph - ref + np.pi) % (2 * np.pi) - np.pi)


def boot_delta(A, ph, rng, B=BOOT_B):
    """Gao Sec. III A bootstrap (B resamples here vs 100000 in paper):
    delta = sqrt((dA/eA)^2 + (dphi/ephi)^2), d* = 95% CI width of
    bootstrapped medians, e* = median of bootstrapped medians."""
    n = len(A)
    idx = rng.integers(0, n, size=(B, n))
    mA = np.median(A[idx], axis=1)
    mp = np.median(ph[idx], axis=1)
    eA, ep = float(np.median(mA)), float(np.median(mp))
    dA = float(np.percentile(mA, 97.5) - np.percentile(mA, 2.5))
    dp = float(np.percentile(mp, 97.5) - np.percentile(mp, 2.5))
    if eA == 0 or ep == 0:
        return np.inf, eA, ep
    return float(np.sqrt((dA / eA) ** 2 + (dp / ep) ** 2)), eA, ep


def paper_robustness():
    """Variant B2. Returns (rows_per_model, summary_per_target)."""
    rng = np.random.default_rng(BOOT_SEED)
    tis = np.arange(0.0, TI_MAX + TI_STEP / 2, TI_STEP)
    fixed = {}                            # cand idx (prograde) -> C_peak
    model_rows, target_rows = [], []
    for n in range(8):
        dtw = 10.0 if n < 2 else 5.0
        # decay eligibility: window start must satisfy
        # exp(Im[w_n]*tw) > DECAY_FLOOR  (mode envelope not decayed >100x)
        tw_cap = float(np.log(DECAY_FLOOR) / OMEGAS[n].imag)  # Im<0 -> positive
        Nvals = [N for N in range(n + 1, min(7, n + 3) + 1)]
        crit2_possible = len(Nvals) > 0
        if not crit2_possible:
            Nvals = [7]                   # evaluate anyway; Criterion 2 fails
        ests = []
        per_model = []
        for Nmod in Nvals:
            free = [i for i in range(Nmod + 1) if i not in fixed]
            series = fit_series_fixed(free, fixed, tis)
            j = free.index(n)
            Aarr = np.abs(series[:, j])
            pharr = np.angle(series[:, j])
            best = None
            tw = 0.0
            while tw <= TI_MAX - dtw + 1e-9:
                if tw <= tw_cap:
                    sel = (tis >= tw) & (tis < tw + dtw)
                    ph_u = unwrap_phases(pharr[sel])
                    delta, eA, ep = boot_delta(Aarr[sel], ph_u, rng)
                    if best is None or delta < best[0]:
                        best = (delta, float(tw), eA, ep)
                tw += 0.5
            delta, tw_best, eA, ep = best
            passed = bool(delta < 0.01 and Nmod > n)
            per_model.append({"N_model": Nmod, "Delta_min": delta,
                              "t_Delta_min": tw_best, "estA": eA,
                              "estphi_unwrapped": ep,
                              "estphi": float(np.angle(np.exp(1j * ep))),
                              "criterion1_pass": bool(delta < 0.01),
                              "criterion2_pass": bool(Nmod > n),
                              "robust": passed})
            model_rows.append({"target_n": n, "target_label": LABELS[n],
                               "N_model": Nmod, "Delta_min": delta,
                               "t_Delta_min": tw_best, "estA": eA,
                               "estphi": per_model[-1]["estphi"],
                               "criterion1_pass": bool(delta < 0.01),
                               "criterion2_pass": bool(Nmod > n),
                               "robust": passed,
                               "fixed_before": ";".join(LABELS[i] for i in sorted(fixed))})
            if passed:
                ests.append(eA * np.exp(1j * ep))
        if ests:
            As = np.array([abs(x) for x in ests])
            phs = unwrap_phases(np.array([np.angle(x) for x in ests]))
            modA, modp = float(np.median(As)), float(np.median(phs))
            Cfix = modA * np.exp(1j * modp)
            fixed[n] = Cfix
            verdict = "robust"
            recA, recp = modA, float(np.angle(np.exp(1j * modp)))
        else:
            verdict = "tentative (not fixed)"
            recA, recp = per_model[0]["estA"], per_model[0]["estphi"]
            Cfix = None
        target_rows.append({
            "target_n": n, "target_label": LABELS[n], "verdict": verdict,
            "n_passing_models": len(ests), "A_recorded": recA,
            "phi_recorded": recp,
            "Delta_min_by_model": {str(m["N_model"]): m["Delta_min"] for m in per_model},
            "t_Delta_min_by_model": {str(m["N_model"]): m["t_Delta_min"] for m in per_model},
            "fixed_for_later_stages": bool(Cfix is not None),
        })
        print(f"B2 n={n}: verdict={verdict} A={recA:.4f} phi={recp:.4f} "
              f"Delta={[round(m['Delta_min'],4) for m in per_model]}")
    return model_rows, target_rows, fixed


# ------------------------------------------------- main run
def main():
    summary = {
        "candidate_set": LABELS,
        "omegas_total_mass": {LABELS[i]: {"re": float(OMEGA_ALL[i].real),
                                         "im": float(OMEGA_ALL[i].imag)}
                              for i in range(len(CANDS))},
        "t_end": T_END, "stop_rel_improvement": STOP_REL,
        "gao_table2": {k: {"A": v[0], "phi": v[1]} for k, v in GAO_TABLE2.items()},
        "main_t0s": {}, "scan_t0s": {}, "paper_B1": {}, "paper_B2": {},
    }

    # ---- fixed ladder + Variant A full trajectories at main t0s
    traj_rows, ladder_rows = [], []
    for t0 in MAIN_T0S:
        lad = fixed_ladder(t0)
        for r in lad:
            ladder_rows.append({"t0": t0, "N": r["N"], "mismatch": r["mismatch"],
                                "cond": r["cond"],
                                "selected": ";".join(LABELS[i] for i in r["idx"])})
        steps_full, rejected_full = stepwise(t0, full=True)
        sel_stop, C_stop, mm_stop, rejected_stop, steps_stop = stepwise_stopped_set(t0)
        # full-trajectory rows with peak-origin amplitudes of the (full) set
        for s in steps_full:
            idx = s["cand_newset"]
            Cpk = to_peak_origin(s["C_seg_newset"], idx, t0)
            row = {"t0": t0, "step": s["step"], "added": s["added"],
                   "mismatch": s["mismatch"],
                   "rel_improvement": s["rel_improvement"],
                   "accepted_by_stopping_rule_at_this_step": s["accepted_by_stopping_rule"],
                   "cumulative_set": ";".join(LABELS[i] for i in idx)}
            for lab in LABELS:
                row[f"Apeak_{lab}"] = (float(abs(Cpk[idx.index(CANDS_LABEL_IDX[lab])]))
                                       if CANDS_LABEL_IDX[lab] in idx else "")
                row[f"phipeak_{lab}"] = (float(np.angle(Cpk[idx.index(CANDS_LABEL_IDX[lab])]))
                                         if CANDS_LABEL_IDX[lab] in idx else "")
            traj_rows.append(row)
        Cpk_stop = to_peak_origin(C_stop, sel_stop, t0) if sel_stop else np.array([])
        summary["main_t0s"][str(t0)] = {
            "fixed_ladder_mismatch_by_N": {str(r["N"]): r["mismatch"] for r in lad},
            "stepwise_full_order": [s["added"] for s in steps_full],
            "stepwise_full_mismatch_trajectory": [s["mismatch"] for s in steps_full],
            "stepwise_stopped_order": [LABELS[i] for i in sel_stop],
            "stepwise_stopped_mismatch": mm_stop,
            "stepwise_first_rejected": rejected_stop,
            "stepwise_stopped_Apeak": {LABELS[i]: float(abs(c)) for i, c in zip(sel_stop, Cpk_stop)},
            "stepwise_stopped_phipeak": {LABELS[i]: float(np.angle(c)) for i, c in zip(sel_stop, Cpk_stop)},
            "fixedN7_mismatch": lad[7]["mismatch"],
            "fixedN7_Apeak": {LABELS[r["idx"][k]]: float(abs(v)) for k, v in
                              enumerate(to_peak_origin(lad[7]["C_seg"], lad[7]["idx"], t0))},
        }
        print(f"t0={t0}: stopped order={[LABELS[i] for i in sel_stop]} "
              f"mm={mm_stop:.4e} fixedN7={lad[7]['mismatch']:.4e} rejected={rejected_stop}")

    # ---- robustness scan (Variant A, stopping rule)
    scan_sel_Apeak = {}   # lab -> list over scan t0s (nan if not selected)
    scan_rows = []
    for t0 in SCAN_T0S:
        sel, C, mm, rejected, _steps = stepwise_stopped_set(float(t0))
        lad7 = fixed_ladder(float(t0))[7]["mismatch"]
        # fixed ladder with same number of modes (first k prograde)
        _lad = fixed_ladder(float(t0))
        lad_samek = _lad[min(len(sel) - 1, 7)]["mismatch"] if sel else 1.0
        Cpk = to_peak_origin(C, sel, float(t0)) if sel else np.array([])
        order = [LABELS[i] for i in sel]
        scan_rows.append({
            "t0": float(t0), "selected_order": ";".join(order),
            "n_selected": len(sel), "mismatch_greedy_stopped": mm,
            "mismatch_fixedN7": lad7,
            "mismatch_fixed_ladder_same_count": lad_samek,
            "first_rejected": rejected or "",
            "order_str_nosep": ",".join(order),
        })
        summary["scan_t0s"][str(t0)] = {
            "selected_order": order, "n_selected": len(sel),
            "mismatch_greedy": mm, "mismatch_fixedN7": lad7,
            "first_rejected": rejected,
            "Apeak_selected": {LABELS[i]: float(abs(c)) for i, c in zip(sel, Cpk)},
        }
        for lab in LABELS:
            scan_sel_Apeak.setdefault(lab, []).append(
                float(abs(Cpk[sel.index(CANDS_LABEL_IDX[lab])]))
                if CANDS_LABEL_IDX[lab] in sel else np.nan)
        print(f"scan t0={t0}: order={order} mm={mm:.4e} fixedN7={lad7:.4e}")

    # selection-frequency summary over scan
    from collections import Counter
    first_counter = Counter()
    incl_counter = Counter()
    for t0 in SCAN_T0S:
        o = summary["scan_t0s"][str(t0)]["selected_order"]
        if o:
            first_counter[o[0]] += 1
        for lab in set(o):
            incl_counter[lab] += 1
    summary["scan_selection_counts"] = {
        "n_scan_t0s": len(SCAN_T0S),
        "first_selected_counts": dict(first_counter),
        "included_counts": dict(incl_counter),
    }

    # ---- Variant B1 at main t0s
    b1_rows_all = []
    for t0 in MAIN_T0S:
        rows, fixed = paper_fixed_t0(t0)
        b1_rows_all.extend(rows)
        summary["paper_B1"][str(t0)] = {
            "stages": rows,
            "final_fixed_Apeak": {LABELS[i]: float(abs(c)) for i, c in sorted(fixed.items())},
            "final_fixed_phipeak": {LABELS[i]: float(np.angle(c)) for i, c in sorted(fixed.items())},
            "final_cumulative_fixed_mismatch": rows[-1]["cumulative_fixed_mismatch"],
        }
        print(f"B1 t0={t0}: final cum-fixed mm={rows[-1]['cumulative_fixed_mismatch']:.4e}")

    # ---- Variant B2 robustness determination
    b2_model_rows, b2_target_rows, b2_fixed = paper_robustness()
    summary["paper_B2"] = {
        "settings": {"ti_step": TI_STEP, "ti_max": TI_MAX, "t_end": T_END,
                     "bootstrap_B": BOOT_B, "seed": BOOT_SEED,
                     "decay_floor": DECAY_FLOOR,
                     "absorber_models": "N=n+1..n+3 capped at 7"},
        "targets": b2_target_rows,
        "fixed_coefficients_peak": {LABELS[i]: {"A": float(abs(c)), "phi": float(np.angle(c))}
                                     for i, c in sorted(b2_fixed.items())},
    }

    # ---- write CSVs
    def write_csv(path, rows):
        if not rows:
            return
        with open(path, "w", newline="") as f:
            w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            w.writeheader(); w.writerows(rows)

    write_csv(OUT / "greedy_trajectory.csv", traj_rows)
    write_csv(OUT / "fixed_ladder.csv", ladder_rows)
    write_csv(OUT / "robustness_scan.csv", scan_rows)
    write_csv(OUT / "paper_greedy_fixedt0.csv", b1_rows_all)
    write_csv(OUT / "paper_robustness_models.csv", b2_model_rows)
    write_csv(OUT / "paper_robustness_targets.csv",
              [{k: v for k, v in r.items()} for r in b2_target_rows])

    # incorporate qnmfits audit if present (written by qnmfits_audit.py)
    audit_path = OUT / "qnmfits_audit.json"
    if audit_path.exists():
        summary["qnmfits_audit"] = json.loads(audit_path.read_text())
    else:
        summary["qnmfits_audit"] = {"status": "not run / not present at main-run time"}

    (OUT / "summary.json").write_text(json.dumps(summary, indent=1, default=str))

    # ---- figures
    plt.rcParams.update({"figure.dpi": 120, "font.size": 10})
    # Fig 1: Variant A full mismatch trajectory + stopping point, main t0s
    fig, axs = plt.subplots(1, 2, figsize=(12, 4.5))
    for t0 in MAIN_T0S:
        steps_full, _ = stepwise(t0, full=True)
        mms = [s["mismatch"] for s in steps_full]
        axs[0].plot(range(1, len(mms) + 1), mms, "o-", lw=1.2, label=f"t0={t0:g}M full")
        nstop = len(summary["main_t0s"][str(t0)]["stepwise_stopped_order"])
        axs[0].plot([nstop], [summary["main_t0s"][str(t0)]["stepwise_stopped_mismatch"]],
                    marker="s", ms=9, mfc="none", mew=2)
        lad = summary["main_t0s"][str(t0)]["fixed_ladder_mismatch_by_N"]
        axs[0].plot(range(1, 9), [lad[str(k)] for k in range(8)], ls="--", lw=0.8,
                    label=f"t0={t0:g}M fixed ladder")
    axs[0].set_yscale("log"); axs[0].set_xlabel("number of modes included")
    axs[0].set_ylabel("mismatch"); axs[0].grid(alpha=0.3, which="both")
    axs[0].legend(fontsize=7, ncol=2)
    axs[0].set_title("Variant A stepwise trajectory (square = 10% stop)")
    # panel 2: B1 cumulative-fixed vs fixed ladder at t0=0
    lad0 = [summary["main_t0s"]["0.0"]["fixed_ladder_mismatch_by_N"][str(k)] for k in range(8)]
    b1_final = [r["cumulative_fixed_mismatch"] for r in summary["paper_B1"]["0.0"]["stages"]]
    axs[1].plot(range(8), lad0, "o-", label="fixed ladder N (t0=0)")
    axs[1].plot(range(8), b1_final, "s-", label="B1 cumulative fixed (t0=0)")
    axs[1].set_yscale("log"); axs[1].set_xlabel("highest overtone n fixed")
    axs[1].set_ylabel("mismatch"); axs[1].grid(alpha=0.3, which="both")
    axs[1].legend(fontsize=8)
    axs[1].set_title("Paper-ordered fixing (B1) vs simultaneous ladder")
    fig.tight_layout()
    fig.savefig(FIGS / "greedy_mismatch_trajectory.png"); plt.close(fig)

    # Fig 2: selected-mode SEGMENT-origin amplitudes vs t0 (scan,
    # Variant A stopped). Segment origin (= amplitude at window
    # start, stage-1 convention) is plotted because peak-origin
    # conversion multiplies high-n coefficients by exp(-Im w * t0),
    # exploding ill-conditioned values at late t0 (see summary.json
    # Apeak_* fields and EXPLANATION.md). Recompute segment amps:
    scan_sel_Aseg = {}
    for t0 in SCAN_T0S:
        sel_s, C_s, _mm_s, _rej_s, _st_s = stepwise_stopped_set(float(t0))
        for lab in LABELS:
            scan_sel_Aseg.setdefault(lab, []).append(
                float(abs(C_s[sel_s.index(CANDS_LABEL_IDX[lab])]))
                if CANDS_LABEL_IDX[lab] in sel_s else np.nan)
    fig, ax = plt.subplots(figsize=(10, 5))
    labs_plot = ["220+", "221+", "222+", "223+", "224+", "225+", "226+", "227+", "220m", "220-"]
    for lab in labs_plot:
        y = np.array(scan_sel_Aseg.get(lab, [np.nan] * len(SCAN_T0S)), dtype=float)
        if np.all(np.isnan(y)):
            continue
        ax.plot(SCAN_T0S, y, "o-", lw=1.2, label=f"|Cseg| {lab}")
    ax.set_yscale("log"); ax.set_xlabel("fit start time t0 [M]")
    ax.set_ylabel(r"$|C^{seg}(t_0)|$ (stopped-set fit, stage-1 convention)")
    ax.set_title("Variant A selected modes: segment-origin amplitudes vs t0 (gaps = not selected)")
    ax.grid(alpha=0.3, which="both"); ax.legend(fontsize=8, ncol=3)
    fig.tight_layout()
    fig.savefig(FIGS / "selected_amplitudes_vs_t0.png"); plt.close(fig)

    # Fig 3: B2 Delta_min per target/model
    fig, ax = plt.subplots(figsize=(10, 5))
    for n in range(8):
        xs, ys = [], []
        for r in b2_model_rows:
            if r["target_n"] == n:
                xs.append(r["N_model"]); ys.append(r["Delta_min"])
        ax.plot(xs, ys, "o-", label=f"target n={n}")
    ax.axhline(0.01, color="k", ls="--", lw=1, label="Gao Criterion 1: 0.01")
    ax.set_yscale("log"); ax.set_xlabel("absorber model highest overtone N")
    ax.set_ylabel(r"$\Delta_{min}$ (bootstrap, scoped)")
    ax.set_title("Paper-faithful (B2) Delta_min by target/model — only n=0 passes")
    ax.grid(alpha=0.3, which="both"); ax.legend(fontsize=8, ncol=3)
    fig.tight_layout()
    fig.savefig(FIGS / "paper_robustness_delta.png"); plt.close(fig)

    print("saved results to", OUT)
    print("summary keys:", list(summary.keys()))


CANDS_LABEL_IDX = {lab: i for i, lab in enumerate(LABELS)}

if __name__ == "__main__":
    main()
