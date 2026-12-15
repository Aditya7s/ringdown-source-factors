#!/usr/bin/env python
"""
Assemble chart-ready final_mismatch_plot.csv + overlay figure + plot spec.
Inputs (all in this folder except the bit-identical 03b raw scan):
  mismatch_scan_nomemory_v3_recomputed.csv   (investigate2_main.py, WSL)
  ../investigation/mismatch_scan_raw_v3.csv  (03b; raw_N7 source -- main
      script recomputed grid_raw in memory for sanity, the 03b file is
      bit-identical to stage-1 per docs/03b)
  resolution_floor2.csv                      (Lev5-vs-Lev6 phasemax/global)
  extraction_interorder_mismatch.csv         (v2 N2-vs-N4 phasemax floor)
  mismatch_scan_v2_extrapolation_orders.csv  (v2 N2 N7 cross-check column)
  giesler_digitized_scan_grid.csv            (digitize_giesler_fig1.py)
Outputs:
  final_mismatch_plot.csv   t0_over_M, nomemory_N0..N7, raw_N7,
                            floor_resolution, floor_extraction,
                            giesler_digitized_N0, giesler_digitized_N7
                            (+ raw_N0, v2_N2_N7 as extra trailing columns)
  figs/overlay_ours_vs_giesler_digitized.png
  final_plot_spec.json      (axis range, curves, annotations, caption numbers)
Also merges the Giesler section into investigation2_summary.json.
Run (Windows or WSL): python assemble_final.py
Run order: investigate2_main.py -> digitize_giesler_fig1.py -> assemble_final.py
"""
import csv
import json
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
RESULTS = HERE.parent
INV1 = RESULTS / "investigation"
FIGS = HERE / "figs"
FIGS.mkdir(parents=True, exist_ok=True)


def read_csv(path):
    return list(csv.DictReader(open(path)))


def main():
    nomem = read_csv(HERE / "mismatch_scan_nomemory_v3_recomputed.csv")
    raw = read_csv(INV1 / "mismatch_scan_raw_v3.csv")
    res = read_csv(HERE / "resolution_floor2.csv")
    extr = read_csv(HERE / "extraction_interorder_mismatch.csv")
    v2 = read_csv(HERE / "mismatch_scan_v2_extrapolation_orders.csv")
    gies = read_csv(HERE / "giesler_digitized_scan_grid.csv")
    assert len(nomem) == len(raw) == len(res) == len(extr) == len(v2) == len(gies) == 50

    rows = []
    for j in range(50):
        t0 = float(nomem[j]["t0_over_M"])
        assert abs(t0 - float(raw[j]["t0_over_M"])) < 1e-9
        row = {"t0_over_M": t0}
        for N in range(8):
            row[f"nomemory_N{N}"] = float(nomem[j][f"mismatch_N{N}"])
        row["raw_N7"] = float(raw[j]["mismatch_N7"])
        row["floor_resolution"] = float(res[j]["resolution_phasemax"])  # Lev5-vs-Lev6 phasemax, [t0,90]
        row["floor_extraction"] = float(extr[j]["N2_vs_N4_phasemax"])  # v2 widest extrapolated spread
        g0 = gies[j].get("giesler_digitized_N0", ""); g7 = gies[j].get("giesler_digitized_N7", "")
        row["giesler_digitized_N0"] = float(g0) if g0 not in ("", None) else ""
        row["giesler_digitized_N7"] = float(g7) if g7 not in ("", None) else ""
        row["raw_N0"] = float(raw[j]["mismatch_N0"])
        row["v2_N2_N7"] = float(v2[j]["N2_mismatch_qnmN7"])
        row["floor_resolution_globalphase"] = float(res[j]["resolution_globalphase"])
        rows.append(row)

    cols = ["t0_over_M"] + [f"nomemory_N{N}" for N in range(8)] + \
           ["raw_N7", "floor_resolution", "floor_extraction",
            "giesler_digitized_N0", "giesler_digitized_N7",
            "raw_N0", "v2_N2_N7", "floor_resolution_globalphase"]
    with open(HERE / "final_mismatch_plot.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=cols); w.writeheader()
        for r in rows:
            w.writerow(r)

    t0s = np.array([r["t0_over_M"] for r in rows])

    def col(name):
        return np.array([float(r[name]) if r[name] != "" else np.nan for r in rows])

    def at(name, tq):
        j = int(np.argmin(np.abs(t0s - tq)))
        v = rows[j][name]
        return float(v) if v != "" else float("nan")

    spec = {
        "file": "final_mismatch_plot.csv",
        "columns_required": ["t0_over_M", "nomemory_N0..N7", "raw_N7", "floor_resolution",
                             "floor_extraction", "giesler_digitized_N0", "giesler_digitized_N7"],
        "columns_extra": ["raw_N0", "v2_N2_N7", "floor_resolution_globalphase"],
        "column_definitions": {
            "nomemory_Nk": "SXS v3.0.0 Lev6, memory removed via sxs remove_memory(relaxation_time=1375.5M); qnm N=k; linear lstsq per t0; mismatch Eq.21 over [t0,90]M; omegas from stage-1 qnm_omegas_0305.csv.",
            "raw_N7/raw_N0": "same but v3 with memory (stage-1/03b scan, bit-identical).",
            "floor_resolution": "Lev5-vs-Lev6 (raw v3, each own-peak aligned) phase-maximised mismatch over [t0,90]; global-phase variant in floor_resolution_globalphase (from [0,60]M phase; ~3x the phasemax at 60M). Do NOT use the naive own-peak column (3% alignment artefact, docs/03b).",
            "floor_extraction": "v2 file Lev6 Extrapolated_N2 (as NR) vs Extrapolated_N4 (as model), phase-maximised per window over [t0,90]; widest extrapolated-order spread. N2-vs-N3 in extraction_interorder_mismatch.csv.",
            "giesler_digitized_N0/N7": "Giesler et al. 2019 Fig.1 vector-stroke extraction (digitize_giesler_fig1.py); blank for t0>+50M (printed axis ends at +50M; text scan to +60M not plotted). Uncertainty ~5% (stroke width).",
            "v2_N2_N7": "thesis-era v2 Extrapolated_N2 scan, qnm N=7 (cross-check curve).",
        },
        "recommended_axis": {
            "x_t0_minus_tpeak_M": [-25, 60],
            "x_display_main_panel": [-25, 50],
            "note": "Main website panel: plot to +50M to overlay Giesler Fig.1 exactly; either truncate there or extend to +60M with a marker/shading at +50M labelled 'Giesler Fig.1 plotted range ends'. Data file retains full [-25,60] for nomemory/raw/floors.",
            "y_mismatch": [1e-7, 1.0],
            "y_scale": "log10",
        },
        "curves_to_draw": {
            "main_solid": "nomemory_N0..N7 (8 curves, Giesler palette in docs/03a Fig.1: N0 cornflower, N1 brown, N2 orange, N3 purple, N4 teal, N5 grey, N6 salmon, N7 black)",
            "dashed_grey": "raw_N7 (memory diagnostic) -- dashed, labelled 'raw v3 with memory (diagnostic only)'",
            "floor_band_or_lines": "floor_resolution (phasemax) and floor_extraction as dotted lines / light band (max of the two) labelled 'NR floor (resolution/extraction)'",
            "giesler_overlay_optional": "giesler_digitized_N0/N7 as markers/dashed for direct overlay in a comparison panel only, with '+50M axis end' note; do not present the digitisation as our data.",
        },
        "annotations": [
            "Shade t0 > +30M (turnover/floor regime): caption must state all-N convergence there diagnoses the waveform floor (residual quasi-constant offset/tail), not overtone content (Giesler p.3 turnover paragraph).",
            "Horizontal dotted line / label at the nomemory N=7 minimum (~2.9e-7 at t0~13M) and at ~2e-5 at 60M.",
            "Vertical line at t0=+50M if axis extends to 60: 'end of Giesler Fig.1 plotted range'.",
            "Tick marks at Giesler Table I first-minimum times per N (optional, docs/03a sec.2).",
        ],
        "caption_numbers": {
            "nomemory_N7_min": {"value": float(np.nanmin(col("nomemory_N7")[t0s >= 0])),
                                "t0_at_min": float(t0s[t0s >= 0][int(np.nanargmin(col("nomemory_N7")[t0s >= 0]))])},
            "nomemory_N7_at_scan_nearest": {str(int(t)): at("nomemory_N7", t) for t in (0, 30, 50, 60)},
            "nomemory_N0_at_scan_nearest": {str(int(t)): at("nomemory_N0", t) for t in (0, 30, 50, 60)},
            "raw_N7_at_scan_nearest": {str(int(t)): at("raw_N7", t) for t in (0, 30, 50, 60)},
            "floor_resolution_at": {str(int(t)): at("floor_resolution", t) for t in (0, 30, 50, 60)},
            "floor_extraction_at": {str(int(t)): at("floor_extraction", t) for t in (0, 30, 50, 60)},
            "giesler_N7_at_exact_interp": {r["t0_minus_tpeak_M"]: float(r["giesler_N7"]) for r in read_csv(HERE / "giesler_digitized_at_t0s.csv")},
            "giesler_N0_at_exact_interp": {r["t0_minus_tpeak_M"]: float(r["giesler_N0"]) for r in read_csv(HERE / "giesler_digitized_at_t0s.csv")},
            "giesler_N7_at_scan_nearest": {str(int(t)): at("giesler_digitized_N7", t) for t in (0, 10, 20, 30, 40, 50)},
            "giesler_N0_at_scan_nearest": {str(int(t)): at("giesler_digitized_N0", t) for t in (0, 10, 20, 30, 40, 50)},
            "ratio_nomemN7_60_over_min_ge0": float(at("nomemory_N7", 60) / np.nanmin(col("nomemory_N7")[t0s >= 0])),
        },
        "verbatim_caption_suggestion": (
            "SXS:BBH:0305 (2,2), SXS v3.0.0 Lev6 with gravitational-wave memory removed "
            "(remove_memory, relaxation_time=1375.5M); fixed remnant (Mf,chi), linear least-squares "
            "amplitudes refit at each start time t0, mismatch over [t0, t_peak+90M]. Dashed: raw v3 "
            "with memory (constant h22 offset 1.18e-4; diagnostic only). Dotted: Lev5-Lev6 resolution "
            "and inter-extrapolation (N2-N4) floors. The memory-removed curve plateaus at ~3e-7 (N=7) "
            "to t0~30M, then rises to 2.1e-5 at +60M, ~8x above the resolution floor: a residual "
            "quasi-constant offset (|d|~2.2e-5, common to the v2 and v3-nomemory public waveforms; "
            "adding thesis Eq.23's constant reduces the 60M mismatch to 8e-8) divided by the decaying "
            "signal in the shrinking window -- not resolution noise, extraction error, window choice, "
            "or remnant error (docs/03c). Past each curve's first minimum (shaded, >+30M) retained "
            "overtones overfit this floor (Giesler et al. 2019, p.3); Giesler Fig.1 (digitized, dashed "
            "in comparison panel) stays flat to its plotted +50M edge, implying their waveform's "
            "effective offset was <~3e-6 (mechanism unspecified in the paper)."
        ),
    }
    (HERE / "final_plot_spec.json").write_text(json.dumps(spec, indent=1, default=str))

    # merge giesler into investigation2_summary.json
    summ_path = HERE / "investigation2_summary.json"
    if summ_path.exists():
        summ = json.loads(summ_path.read_text())
        try:
            summ["giesler_digitized_meta"] = json.loads((HERE / "giesler_digitized_meta.json").read_text())
        except Exception as e:
            summ["giesler_digitized_meta_error"] = repr(e)
        summ["final_mismatch_plot_spec"] = spec
        summ_path.write_text(json.dumps(summ, indent=1, default=str))

    # ------------------------------------------------ overlay figure
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        plt.rcParams.update({"figure.dpi": 140, "font.size": 10})
        fig, ax = plt.subplots(figsize=(9, 6.2))
        ax.axvspan(30, 60, color="0.92", zorder=0)
        ax.text(45, 2e-3, "turnover / floor regime\n(all-N convergence)", ha="center", fontsize=9)
        ax.axvline(50, color="0.6", ls=":", lw=1.2)
        ax.text(50.7, 5e-7, "Giesler Fig.1\naxis ends (+50M)", fontsize=8, color="0.35")
        ax.plot(t0s, col("nomemory_N7"), "k-", lw=2.0, label="ours: nomemory v3, N=7")
        ax.plot(t0s, col("nomemory_N0"), color="#6495ed", lw=1.6, label="ours: nomemory v3, N=0")
        ax.plot(t0s, col("giesler_digitized_N7"), "k--", lw=1.4, label="Giesler Fig.1 digitized (vector), N=7")
        ax.plot(t0s, col("giesler_digitized_N0"), color="#6495ed", ls="--", lw=1.4, label="Giesler Fig.1 digitized, N=0")
        ax.plot(t0s, col("raw_N7"), color="0.55", ls=":", lw=1.4, label="ours: raw v3 with memory, N=7")
        ax.plot(t0s, col("floor_resolution"), "b:", lw=1.4, label="floor: Lev5-Lev6 phasemax")
        ax.plot(t0s, col("floor_extraction"), "r:", lw=1.4, label="floor: extraction N2-N4 phasemax")
        ax.set_yscale("log"); ax.set_xlim(-25, 60); ax.set_ylim(2e-8, 1.5)
        ax.set_xlabel(r"fit start time $t_0-t_{\rm peak}\ [M]$"); ax.set_ylabel("mismatch over $[t_0,90]M$")
        ax.set_title("BBH:0305 mismatch scan: memory-removed v3 (ours) vs Giesler et al. 2019 Fig. 1\n(digitized vector strokes, about 5% geometry uncertainty)")
        ax.grid(True, which="both", alpha=0.25)
        ax.legend(fontsize=8, loc="upper center", bbox_to_anchor=(0.5, -0.14), ncol=3, frameon=False)
        fig.tight_layout(); fig.savefig(FIGS / "overlay_ours_vs_giesler_digitized.png"); plt.close(fig)
    except Exception as e:
        print("overlay fig failed:", repr(e))

    print(json.dumps(spec["caption_numbers"], indent=1, default=str))
    print("DONE assemble ->", HERE / "final_mismatch_plot.csv")


if __name__ == "__main__":
    main()
