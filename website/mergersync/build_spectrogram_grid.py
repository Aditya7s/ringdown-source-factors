#!/usr/bin/env python3
"""Precompute the spectrogram grid for mergersync/index.html.

Exact STFT recipe of visuals/scripts/make_spectrogram_horizons_gifs.py,
but reading the h22 series from website/data/waveform.json
({t, h22_re, h22_im}, t relative to the |h22| peak):

  uniform dt=0.1M grid on [-260,+240]M, STFT of conj(h22),
  Hann window 1024 samples = 102.4M, hop 64 samples = 6.4M,
  nfft=2048, displayed t in [-120,+90]M, f in [0,0.25]/M,
  power 10*log10(P/Pmax) clipped at -28 dB.

Also embeds, from website/data/chirp_track.json:
  * track_*: f_inst on [-120,+58]M with the same 5-point running-median
    de-glitch as the visuals script (white spectrogram track);
  * chirp_*: raw f_inst on [-120,+120]M (chirp-view line chart, full tail).

Output: website/mergersync/spectrogram_grid.json (compact: dB rounded
to 1 decimal place, t/f rounded to 4-6 dp). No resampling of the STFT
grid itself (52 freq rows x ~33 time columns at the native 6.4M hop);
the page smooths when drawing.

Run:  python website/mergersync/build_spectrogram_grid.py
"""
import json
from pathlib import Path

import numpy as np
from scipy.signal import stft

try:
    from numpy.lib.stride_tricks import sliding_window_view
except ImportError:
    sliding_window_view = None

HERE = Path(__file__).resolve().parent          # website/mergersync
WEBSITE = HERE.parent                            # website

DT = 0.1
FS = 1.0 / DT
NPERSEG, HOP, NFFT = 1024, 64, 2048
DR_DB = 28.0
T_MIN, T_MAX = -120.0, 90.0
F_MAX = 0.25
REMNANT_F = 0.08846  # Re omega_220 / 2pi, labelled 0.0885/M

# --- waveform (h22 series) ---
w = json.loads((WEBSITE / "data" / "waveform.json").read_text())
t_rel = np.asarray(w["t"], dtype=float)
h22 = np.asarray(w["h22_re"], dtype=float) + 1j * np.asarray(w["h22_im"], dtype=float)

tu = np.arange(-260.0, 240.0 + DT / 2, DT)
hu = np.interp(tu, t_rel, h22.real) + 1j * np.interp(tu, t_rel, h22.imag)
freqs, tt_hop, Z = stft(np.conj(hu), fs=FS, window="hann", nperseg=NPERSEG,
                        noverlap=NPERSEG - HOP, nfft=NFFT,
                        boundary=None, padded=False)
tt = tt_hop + tu[0]
f_sel = (freqs >= 0) & (freqs <= F_MAX)
t_sel = (tt >= T_MIN) & (tt <= T_MAX)
P = (np.abs(Z) ** 2)[f_sel][:, t_sel]
tt_d, f_d = tt[t_sel], freqs[f_sel]
Pdb = np.clip(10 * np.log10(P / P.max() + 1e-12), -DR_DB, 0.0)
df_bin = float(f_d[1] - f_d[0])
hop_M = HOP * DT
print(f"[spec] window={NPERSEG*DT:.1f}M hop={hop_M:.1f}M df={df_bin:.5f}/M "
      f"cols={len(tt_d)} rows={len(f_d)} Pmax={P.max():.4g} "
      f"t_centres {tt_d[0]:.2f}..{tt_d[-1]:.2f}M f {f_d[0]:.4f}..{f_d[-1]:.4f}/M")

f_edges = np.concatenate([f_d - df_bin / 2, [f_d[-1] + df_bin / 2]])

# --- chirp track ---
chirp = json.loads((WEBSITE / "data" / "chirp_track.json").read_text())
ct_all = np.asarray(chirp["t"], dtype=float)
cf_all = np.asarray(chirp["f_inst"], dtype=float)

sel58 = (ct_all >= T_MIN) & (ct_all <= 58.0)
ct58, cf58_raw = ct_all[sel58], cf_all[sel58]
if sliding_window_view is not None:
    cf58 = np.median(sliding_window_view(np.pad(cf58_raw, (2, 2), mode="edge"), 5), axis=1)
else:
    cf58 = cf58_raw.copy()

sel_full = (ct_all >= T_MIN) & (ct_all <= 120.0)
ct_full, cf_full = ct_all[sel_full], cf_all[sel_full]
print(f"[chirp] track58 n={len(ct58)} f(-120..58); full n={len(ct_full)} "
      f"raw f range [{cf_full.min():.4f},{cf_full.max():.4f}] "
      f"(outside [-0.04,0.13]: {int(((cf_full < -0.04) | (cf_full > 0.13)).sum())} pts)")

out = {
    "meta": {
        "source": "SXS:BBH:0305 via website/data/waveform.json (t, h22_re, h22_im; t rel. |h22| peak)",
        "recipe": "STFT of conj(h22) on uniform dt=0.1M grid [-260,+240]M; Hann 1024 samples=102.4M, hop 64=6.4M, nfft=2048; t in [-120,+90]M, f in [0,0.25]/M; power 10*log10(P/Pmax) clipped -28 dB",
        "window_M": NPERSEG * DT,
        "hop_M": hop_M,
        "nfft": NFFT,
        "clip_db": -DR_DB,
        "remnant_f": REMNANT_F,
        "track_note": "track_* : chirp_track.json f_inst on [-120,+58]M, 5-point running-median de-glitched (as visuals/scripts/make_spectrogram_horizons_gifs.py). chirp_* : raw f_inst on [-120,+120]M, unsanitised.",
        "db_rows_f_ascending": True,
    },
    "t_centers": [round(float(x), 4) for x in tt_d],
    "f_edges": [round(float(x), 6) for x in f_edges],
    "db": [[round(float(v), 1) for v in row] for row in Pdb],
    "track_t": [round(float(x), 4) for x in ct58],
    "track_f": [round(float(x), 6) for x in cf58],
    "chirp_t": [round(float(x), 4) for x in ct_full],
    "chirp_f": [round(float(x), 6) for x in cf_full],
}
p = HERE / "spectrogram_grid.json"
p.write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
print(f"[done] wrote {p} ({p.stat().st_size/1024:.1f} KiB)")

for tq in [-100, -60, -20, 0, 20, 40]:
    j = int(np.argmin(np.abs(tt_d - tq)))
    mm = (f_d >= 0.005) & (f_d <= 0.2)
    ridge = float(f_d[mm][np.argmax(P[mm, j])])
    print(f"   ridge t={tq:+4d}M centre={tt_d[j]:+.1f}M ridge_f={ridge:.4f} "
          f"track_f={np.interp(tq, ct58, cf58):.4f}")
