#!/usr/bin/env python
"""
P5 -- BMS-frame / CCE availability audit + (2,2) ringdown refits for SXS:BBH:0305.

Paper context: Magana Zertuche et al. (2022), arXiv:2110.15922, PRD 105, 104015
("High Precision Ringdown Modeling: Multimode Fits and BMS Frames").

What this script does (all outputs under results/ next to this file):
  1. Inventory of SXS v3.0.0 SXS:BBH:0305 Lev6 file list (sim.files), the
     Lev6 ExtraWaveforms.h5 contents (if downloaded/cached), and the
     thesis-era v2 Lev6 rhOverM file groups on D:.
  2. ExtCCE catalog audit (hardcoded from the fetched catalog pages / APIs
     listed in EXPLANATION.md; no network needed for this table).
  3. Optional download of the GW150914 CCE strain (+ Weyl files) from the
     CaltechDATA "SXS BBH CCE Catalog" (dg36q-8nm21) zip *container*
     (per-file URLs inside GW150914.zip). Each file is < 50 MB.
     Use: --download-cce  (rhOverM only, ~15.6 MB)
          --download-cce-weyl (adds the five Weyl files, needed for superrest)
  4. Stage-1-convention (2,2) N=0..7 mismatch scans (omegas from
     reproduction/01_thesis_python_mathematica/results/tables/
     qnm_omegas_0305.csv; window [t0, t_peak+90M]; t0=linspace(-25,60,50);
     linear lstsq refit per (N,t0); mismatch Eq.21) for:
       - extrapolated v3 Strain_N2 raw and memory-removed
       - CCE raw (Lev6, R=267 worldtube, preferred radius in 2110.15922 Tab.I)
       - CCE minus its late-time constant (mean over t_rel>300M; a (2,2)-only
         proxy for removing the BMS constant offset -- NOT a superrest map)
       - CCE + fitted constant d (thesis Eq.23) at exact t0 = 0,30,60M
       - CCE superrest-frame h22 IF the superrest npz exists in the CCE cache
         (produce it with --make-superrest under a venv that has scri+qnmfits,
          e.g. /home/adi/google-antigravity/bbh-simulation/.venv/bin/python)
     Optionally --cce-remove-memory tries sxs WaveformModes.remove_memory on
     the CCE waveform (documented in EXPLANATION.md; off by default).

Environments:
  Inventory + scans:  WSL ringdown-review venv
    /home/adi/astroproject/ringdown-review/.venv/bin/python
  Superrest mapping:  WSL bbh-simulation venv (has scri + qnmfits)
    /home/adi/google-antigravity/bbh-simulation/.venv/bin/python bms_cce_check.py --make-superrest

Cache location for downloaded CCE files (searched in order):
  $BMS_CCE_CACHE, ./results/cce_cache,
  /home/adi/astroproject/reproduce/.sxs-cache/cce-gw150914-lev6-r0267,
  ~/.cache/sxs-cce-gw150914-lev6-r0267
Downloads go to $BMS_CCE_CACHE or the last of those (never into results/
unless that is the first existing dir). The large .h5 files are NOT part of
the deliverable; results/ stores their manifest (size/md5/URL) instead.
"""
import argparse
import csv
import hashlib
import json
import os
import sys
import time
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
RESULTS = HERE / "results"
PROJECT = HERE.parents[2]  # ringdown-source-factors/
OMEGAS_CSV = (PROJECT / "reproduction/01_thesis_python_mathematica/results/tables"
              / "qnm_omegas_0305.csv")
H0305_NPZ = PROJECT / "data/sxs/h0305.npz"
V2_FILE_WIN = (r"D:\Adi ASUS PC Files\Documents\College\Research\2022 Summer "
               r"Fellowship\SXS_BBH_0305v2\Lev6\rhOverM_Asymptotic_GeometricUnits_CoM.h5")
V2_FILE_WSL = ("/mnt/d/Adi ASUS PC Files/Documents/College/Research/2022 Summer "
               "Fellowship/SXS_BBH_0305v2/Lev6/rhOverM_Asymptotic_GeometricUnits_CoM.h5")

CALTECH_CCE_BASE = ("https://data.caltech.edu/api/records/dg36q-8nm21/files/"
                    "GW150914.zip/container/GW150914/Lev6/bondi_cce")
CCE_FILES = {  # name -> (filename, note)  all <= 50 MB individually
    "rhOverM": "rhOverM_BondiCce_R0267.h5",
    "rMPsi4": "rMPsi4_BondiCce_R0267.h5",
    "r2Psi3": "r2Psi3_BondiCce_R0267.h5",
    "r3Psi2OverM": "r3Psi2OverM_BondiCce_R0267.h5",
    "r4Psi1OverM2": "r4Psi1OverM2_BondiCce_R0267.h5",
    "r5Psi0OverM3": "r5Psi0OverM3_BondiCce_R0267.h5",
}
WIN_END = 90.0
T0_SCAN = None  # set in main (np.linspace(-25,60,50))


def log(*a):
    print(*a, flush=True)


def md5_of(path):
    h = hashlib.md5()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def find_cce_dir(create=False):
    cands = []
    env = os.environ.get("BMS_CCE_CACHE")
    if env:
        cands.append(Path(env).expanduser())
    cands.append(RESULTS / "cce_cache")
    cands.append(Path("/home/adi/astroproject/reproduce/.sxs-cache/cce-gw150914-lev6-r0267"))
    cands.append(Path.home() / ".cache/sxs-cce-gw150914-lev6-r0267")
    for c in cands:
        if (c / CCE_FILES["rhOverM"]).exists():
            return c
    if create:
        target = Path(env).expanduser() if env else cands[-1]
        target.mkdir(parents=True, exist_ok=True)
        return target
    return cands[2]  # default documented location (may not exist yet)


def download(url, dest: Path):
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 0:
        log(f"  have {dest.name} ({dest.stat().st_size} B)")
        return dest
    log(f"  downloading {url}\n    -> {dest}")
    tmp = dest.with_suffix(dest.suffix + ".part")
    urllib.request.urlretrieve(url, tmp)
    tmp.rename(dest)
    log(f"  done {dest.stat().st_size} B md5={md5_of(dest)}")
    return dest


# ---------------------------------------------------------------- ExtCCE audit
# Rows transcribed from https://data.black-holes.org/waveforms/extcce_catalog.html
# (fetched; page now carries a Deprecated banner) and qnmfits/data/cce-catalog.json
# (preferred_R + Zenodo record). Remnant values for 0001/0005 are from their
# Zenodo Lev5/metadata.json files (fetched); others marked UNVERIFIED here.
EXTCCE_ROWS = [
    # id, alt_name, q, chi1z, chi2z, orbits, zenodo_old_doi, zenodo_v2_record, preferred_R
    ("0001", "q1_nospin", 1.0, 0.0, 0.0, 20.78, "10.5281/zenodo.4734835", 10783245, 292),
    ("0002", "q1_aligned_chi0_2", 1.0, 0.2, 0.2, 18.99, "10.5281/zenodo.4734901", 10783515, 261),
    ("0003", "q1_aligned_chi0_4", 1.0, 0.4, 0.4, 19.26, "10.5281/zenodo.4734941", 10783526, 250),
    ("0004", "q1_aligned_chi0_6", 1.0, 0.6, 0.6, 19.35, "10.5281/zenodo.4735037", 10783534, 236),
    ("0005", "q1_antialigned_chi0_2", 1.0, 0.2, -0.2, 18.84, "10.5281/zenodo.4735070", 10783547, 274),
    ("0006", "q1_antialigned_chi0_4", 1.0, 0.4, -0.4, 18.84, "10.5281/zenodo.4735114", 10783566, 273),
    ("0007", "q1_antialigned_chi0_6", 1.0, 0.6, -0.6, 18.77, "10.5281/zenodo.4735162", 10783575, 270),
    ("0008", "q1_precessing", 1.0, -0.327, -0.227, 20.47, "10.5281/zenodo.4735212", 10783582, 305),
    ("0009", "q1_superkick", 1.0, 0.0, 0.0, 18.78, "10.5281/zenodo.4735278", 10783596, 270),
    ("0010", "q4_nospin", 4.0, 0.0, 0.0, 20.07, "10.5281/zenodo.4735321", 10783609, 235),
    ("0011", "q4_aligned_chi0_4", 4.0, 0.4, 0.4, 19.00, "10.5281/zenodo.4735373", 10783616, 222),
    ("0012", "q4_antialigned_chi0_4", 4.0, 0.4, -0.4, 18.76, "10.5281/zenodo.4735423", 10783631, 223),
    ("0013", "q4_precessing", 4.0, -0.327, -0.227, 17.43, "10.5281/zenodo.4735477", 10783640, 237),
]
# remnant (Mf, chif) verified by fetching Zenodo Lev5/metadata.json for these two:
EXTCCE_REMNANT_VERIFIED = {
    "0001": (0.951619189699, 0.686441922817),
    "0005": (0.951587720863, 0.686299702021),
}


def write_extcce_audit():
    path = RESULTS / "extcce_catalog_audit.csv"
    with open(path, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["extcce_id", "alt_name", "q", "chi1z", "chi2z", "n_orbits",
                    "zenodo_old_doi", "zenodo_v2_record", "preferred_R",
                    "remnant_mass_verified", "remnant_spin_verified", "notes"])
        for (i, alt, q, c1, c2, norb, doi, rec, R) in EXTCCE_ROWS:
            mf, cf = EXTCCE_REMNANT_VERIFIED.get(i, ("", ""))
            w.writerow([f"SXS:BBH_ExtCCE:{i}", alt, q, c1, c2, norb, doi,
                        f"https://zenodo.org/records/{rec}", R, mf, cf,
                        "Lev5/metadata.json fetched" if mf else "remnant UNVERIFIED in this audit"])
    log(f"wrote {path}")
    return path


# ------------------------------------------------------------------ superrest
def make_superrest(cce_dir: Path):
    """Map CCE ABD to superrest frame (scri). Run under bbh-simulation venv.

    Follows qnmfits README recipe: shift t so peak |h22| is at 0, window to
    t>-100M, then map_to_superrest_frame(t_0=300) (300M after peak).
    Saves cce_superrest_h22_h20.npz into the CCE cache dir.
    """
    import scri  # noqa: F401  (only available in bbh-simulation venv)
    d = cce_dir
    files = {k: str(d / v) for k, v in CCE_FILES.items()}
    # scri RPXMB loader expects sidecar "<name>.json" next to "<name>.h5"
    for p in files.values():
        jp = Path(p[:-3] + ".json")
        alt = Path(p + ".json")
        if alt.exists() and not jp.exists():
            alt.rename(jp)
    log("loading ABD (RPXMB) ...")
    t0 = time.time()
    abd = scri.SpEC.create_abd_from_h5(file_format="RPXMB", **files)
    log(f"  loaded in {time.time()-t0:.1f}s t={abd.t.shape}")
    h22 = abd.h.data[:, abd.h.index(2, 2)]
    ipk = int(np.argmax(np.abs(h22)))
    tshift = float(abd.t[ipk])
    log(f"  h22 peak raw t={tshift} |h|={abs(h22[ipk]):.6f} idx={ipk}")
    abd.t = abd.t - tshift
    # Coarse uniform grid (dt=0.5M) for frame determination: the dense
    # dt=0.031M grid (23,702 windowed times) did not finish mapping in
    # >28 min wall-time in this environment (killed; CPU 39 min).
    # dt=0.5M still resolves all QNM scales (period ~11M) by >20x.
    new_times = np.arange(-100.0, float(abd.t.max()), 0.5)
    abd_w = abd.interpolate(new_times)
    log(f"  windowed/coarse t>-100 dt=0.5: {abd_w.t.shape}  mapping to superrest at t0=300 ...")
    tm = time.time()
    abd_prime, trans, rel = abd_w.map_to_superrest_frame(t_0=300, print_conv=True)
    log(f"  mapped in {time.time()-tm:.1f}s rel_err={rel}")
    hh = abd_prime.h
    out = d / "cce_superrest_h22_h20.npz"
    np.savez_compressed(out, t=abd_prime.t,
                        h22=hh.data[:, hh.index(2, 2)],
                        h20=hh.data[:, hh.index(2, 0)],
                        h32=hh.data[:, hh.index(3, 2)],
                        t_peak_raw_shift=np.array(tshift),
                        dt_coarse=np.array(0.5))
    (d / "superrest_transformation.txt").write_text(f"{trans}\nrel_err={rel}\n")
    log(f"  saved {out}")
    return out


# ---------------------------------------------------------------------- fits
import numpy as np
from scipy.linalg import lstsq

_trapz = getattr(np, "trapezoid", None) or np.trapz
OMEGAS = None


def load_omegas():
    global OMEGAS
    rows = list(csv.DictReader(open(OMEGAS_CSV)))
    rows.sort(key=lambda r: int(r["n"]))
    OMEGAS = np.array([complex(float(r["omega_total_mass_re"]),
                               float(r["omega_total_mass_im"])) for r in rows])
    return OMEGAS


def align_peak(t_abs, h):
    i = int(np.argmax(np.abs(h)))
    return np.asarray(t_abs, float) - float(t_abs[i]), np.asarray(h, complex), float(t_abs[i]), i


def mismatch_val(h_nr, h_mod, t_seg):
    num = _trapz(h_nr * np.conj(h_mod), x=t_seg)
    n1 = np.sqrt(np.real(_trapz(h_nr * np.conj(h_nr), x=t_seg)))
    n2 = np.sqrt(np.real(_trapz(h_mod * np.conj(h_mod), x=t_seg)))
    if n1 < 1e-14 or n2 < 1e-14 or not np.isfinite(num):
        return 1.0
    return 1.0 - float(np.real(num) / (n1 * n2))


def fit_mismatch(t, h, t0, N, tmax=WIN_END, add_const=False):
    m = (t >= t0) & (t <= tmax)
    ts, hs = t[m], h[m]
    if len(ts) < N + 3:
        return 1.0, None, len(ts)
    A = np.exp(-1j * np.outer(ts - t0, OMEGAS[:N + 1]))
    if add_const:
        A = np.column_stack([A, np.ones(len(ts), dtype=complex)])
    C, *_ = lstsq(A, hs)
    mm = mismatch_val(hs, A @ C, ts)
    return mm, (C[-1] if add_const else None), len(ts)


def scan(t, h, add_const=False):
    grid = np.zeros((8, len(T0_SCAN)))
    for N in range(8):
        for j, t0 in enumerate(T0_SCAN):
            grid[N, j], _, _ = fit_mismatch(t, h, float(t0), N, add_const=add_const)
    return grid


def write_scan(path, grid):
    with open(path, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["t0_over_M"] + [f"mismatch_N{N}" for N in range(8)])
        for j, t0 in enumerate(T0_SCAN):
            w.writerow([float(t0)] + list(grid[:, j]))
    log(f"  wrote {path}")


def bin_stats(t, h, bins):
    out = {}
    for lo, hi in bins:
        m = (t >= lo) & (t < hi) if np.isfinite(hi) else (t >= lo)
        seg = h[m]
        if len(seg) == 0:
            continue
        mean = complex(np.mean(seg))
        out[f"{lo:g}..{hi:g}" if np.isfinite(hi) else f">{lo:g}"] = {
            "n": int(len(seg)), "mean_re": float(mean.real), "mean_im": float(mean.imag),
            "mean_abs": float(abs(mean)),
            "rms": float(np.sqrt(np.mean(np.abs(seg) ** 2)))}
    return out


# ---------------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--download-extra", action="store_true",
                    help="download Lev6 ExtraWaveforms.h5 via sxs psi4 load (one file)")
    ap.add_argument("--download-cce", action="store_true",
                    help="download CCE rhOverM Lev6 R0267 (+json) from CaltechDATA container")
    ap.add_argument("--download-cce-weyl", action="store_true",
                    help="also download the five CCE Weyl files (superrest input)")
    ap.add_argument("--make-superrest", action="store_true",
                    help="build superrest h22 npz with scri (needs bbh-simulation venv)")
    ap.add_argument("--cce-remove-memory", action="store_true",
                    help="also try sxs remove_memory on raw CCE (slow; off by default)")
    ap.add_argument("--skip-scans", action="store_true")
    args = ap.parse_args()

    global T0_SCAN
    T0_SCAN = np.linspace(-25.0, 60.0, 50)
    RESULTS.mkdir(parents=True, exist_ok=True)
    load_omegas()
    inv = {"script": "bms_cce_check.py", "errors": {}}
    txt = []
    def L(s=""):
        txt.append(s); log(s)

    cce_dir = find_cce_dir(create=bool(args.download_cce or args.download_cce_weyl or args.make_superrest))
    inv["cce_cache_dir"] = str(cce_dir)

    # ---- downloads (CCE) -------------------------------------------------
    if args.download_cce or args.download_cce_weyl:
        names = ["rhOverM"] + (["rMPsi4", "r2Psi3", "r3Psi2OverM", "r4Psi1OverM2", "r5Psi0OverM3"]
                               if args.download_cce_weyl else [])
        for nm in names:
            fn = CCE_FILES[nm]
            download(f"{CALTECH_CCE_BASE}/{fn}", cce_dir / fn)
            download(f"{CALTECH_CCE_BASE}/{fn[:-3]}.json", cce_dir / (fn[:-3] + ".json"))
        for extra in ["metadata.txt", "metadata.json"]:
            download(f"https://data.caltech.edu/api/records/dg36q-8nm21/files/"
                     f"GW150914.zip/container/GW150914/Lev6/{extra}", cce_dir / extra)

    if args.make_superrest:
        make_superrest(cce_dir)

    # ---- CCE manifest ----------------------------------------------------
    manifest = []
    for nm, fn in CCE_FILES.items():
        p = cce_dir / fn
        if p.exists():
            row = {"key": nm, "file": fn, "bytes": p.stat().st_size, "md5": md5_of(p),
                   "url": f"{CALTECH_CCE_BASE}/{fn}"}
            jp = cce_dir / (fn[:-3] + ".json")
            if jp.exists():
                try:
                    j = json.loads(jp.read_text())
                    row["sidecar_validation_md5"] = j.get("validation", {}).get("md5sum")
                    row["sidecar_n_times"] = j.get("validation", {}).get("n_times")
                    row["md5_matches_sidecar"] = (row["md5"] == row["sidecar_validation_md5"])
                    row["sxs_format"] = j.get("sxs_format")
                    row["ell_min"] = j.get("data_info", {}).get("ell_min")
                except Exception as e:
                    row["sidecar_error"] = repr(e)
            manifest.append(row)
    with open(RESULTS / "cce_file_manifest.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["key", "file", "bytes", "md5", "url",
                                          "sidecar_validation_md5", "sidecar_n_times",
                                          "md5_matches_sidecar", "sxs_format", "ell_min",
                                          "sidecar_error"])
        w.writeheader()
        for r in manifest:
            w.writerow({k: r.get(k, "") for k in w.fieldnames})
    inv["cce_manifest"] = manifest
    write_extcce_audit()

    # ---- sxs v3 inventory ------------------------------------------------
    os.environ.setdefault("SXSCONFIGDIR", "/home/adi/astroproject/reproduce/.sxs-cache")
    datasets = {}  # name -> (t_rel, h22)
    ext_raw = ext_nomem = None
    try:
        import sxs
        inv["sxs_version"] = sxs.__version__
        L(f"sxs {sxs.__version__}  cache={sxs.sxs_directory('cache')} config={sxs.sxs_directory('config')}")
        sim = sxs.load("SXS:BBH:0305", download_file_info=False)
        inv["sim"] = str(sim)
        L(f"sim={sim}  Mf={sim.metadata.remnant_mass} chif={sim.metadata.remnant_dimensionless_spin}")
        L(f"relaxation_time(v3 catalog)={sim.metadata.relaxation_time}")
        files_rows = []
        for k in sorted(sim.files):
            v = sim.files[k]
            files_rows.append({"file": k, "size": v.get("size"), "md5": v.get("checksum", "").replace("md5:", ""), "link": v.get("link")})
        with open(RESULTS / "v3_files.csv", "w", newline="") as f:
            w = csv.DictWriter(f, fieldnames=["file", "size", "md5", "link"]); w.writeheader(); w.writerows(files_rows)
        lev6 = [r for r in files_rows if r["file"].startswith("Lev6:")]
        L(f"\nv3 Lev6 files ({len(lev6)}):")
        for r in lev6:
            L(f"  {r['file']}  {r['size']} B  md5={r['md5']}")
        inv["v3_lev6_files"] = lev6
        inv["v3_all_files_count"] = len(files_rows)

        h = sim.h
        L(f"\nStrain_N2 (sim.h): t {h.t.shape} {h.t[0]:.4f}..{h.t[-1]:.4f} data {h.data.shape} ell {h.ell_min}..{h.ell_max} index22={h.index(2,2)}")
        t_rel, h22, tpk, ipk = align_peak(h.t, h.data[:, h.index(2, 2)])
        inv["extrapolated_v3"] = {"t_peak_raw": tpk, "peak_abs_h22": float(abs(h22[ipk])),
                                  "peak_phase_deg": float(np.degrees(np.angle(h22[ipk]))),
                                  "bins_h22": bin_stats(t_rel, h22, [(0, 10), (30, 60), (60, 90), (120, np.inf)])}
        datasets["extrapolated_v3_raw"] = (t_rel, h22)
        ext_raw = (t_rel, h22)
        # memory-removed (bounded time; ~10-30 s)
        log("  remove_memory on extrapolated v3 ...")
        hn = h.remove_memory(float(sim.metadata.relaxation_time))
        t2, h22n, _, _ = align_peak(hn.t, hn.data[:, hn.index(2, 2)])
        # NOTE align_peak on nomem may pick same peak (memory removal does not move peak)
        datasets["extrapolated_v3_nomemory"] = (t2, h22n)
        ext_nomem = (t2, h22n)
        inv["extrapolated_v3_nomemory_peak"] = {"peak_abs": float(np.max(np.abs(h22n))),
                                                "bins_h22": bin_stats(t2, h22n, [(60, 90), (120, np.inf)])}
        if args.download_extra:
            log("  loading sim.psi4 (downloads Lev6 ExtraWaveforms.h5 via sxs) ...")
            _ = sim.psi4
    except Exception as e:
        import traceback; traceback.print_exc()
        inv["errors"]["sxs_v3"] = repr(e)

    # ---- ExtraWaveforms.h5 inventory (wherever sxs cached it) ------------
    extra_paths = [
        Path.home() / ".cache/sxs/SXS:BBH:0305v3.0/Lev6:ExtraWaveforms.h5",
        Path("/home/adi/astroproject/reproduce/.sxs-cache/cache/SXS:BBH:0305v3.0/Lev6:ExtraWaveforms.h5"),
        RESULTS / "cce_cache/Lev6:ExtraWaveforms.h5",
    ]
    try:
        import h5py
        for p in extra_paths:
            if p.exists():
                L(f"\nExtraWaveforms.h5 found: {p}  {p.stat().st_size} B  md5={md5_of(p)}")
                rows = []
                with h5py.File(p, "r") as f:
                    def visit(name, obj):
                        if isinstance(obj, h5py.Dataset):
                            rows.append({"path": name, "kind": "dataset", "shape": str(obj.shape), "dtype": str(obj.dtype)})
                        else:
                            rows.append({"path": name, "kind": "group", "shape": "", "dtype": "",
                                         "ell_min": obj.attrs.get("ell_min"), "ell_max": obj.attrs.get("ell_max"),
                                         "n_times": obj.attrs.get("n_times"), "sxs_format": obj.attrs.get("sxs_format")})
                    f.visititems(visit)
                with open(RESULTS / "extra_waveforms_inventory.csv", "w", newline="") as fh:
                    w = csv.DictWriter(fh, fieldnames=["path", "kind", "shape", "dtype", "ell_min", "ell_max", "n_times", "sxs_format"])
                    w.writeheader()
                    for r in rows:
                        w.writerow({k: r.get(k, "") for k in w.fieldnames})
                        L(f"  {r['kind']:7s} {r['path']} {r.get('shape','')}")
                inv["extra_waveforms"] = {"path": str(p), "bytes": p.stat().st_size, "md5": md5_of(p),
                                          "groups": [r["path"] for r in rows if r["kind"] == "group"]}
                jp = p.with_suffix(".json")
                if jp.exists():
                    j = json.loads(jp.read_text())
                    summ = {}
                    for k, v in j.items():
                        summ[k] = {"data_type": v.get("data_info", {}).get("data_type"),
                                   "ell_min": v.get("data_info", {}).get("ell_min"),
                                   "ell_max": v.get("data_info", {}).get("ell_max"),
                                   "modifications_keys": sorted(v.get("modifications", {}).keys()),
                                   "space_translation": v.get("modifications", {}).get("transform", {}).get("space_translation"),
                                   "add_memory": v.get("modifications", {}).get("add_memory"),
                                   "extrapolate_CoordRadii_n": len(v.get("modifications", {}).get("extrapolate", {}).get("CoordRadii", []))}
                    inv["extra_waveforms"]["json_summary"] = summ
                    (RESULTS / "extra_waveforms_json_summary.json").write_text(json.dumps(summ, indent=2))
                    L(f"  json sidecar groups: {sorted(summ.keys())}")
                break
        else:
            L("\nExtraWaveforms.h5 NOT FOUND in searched caches (use --download-extra under sxs).")
            inv["extra_waveforms"] = {"found": False, "searched": [str(x) for x in extra_paths]}
    except Exception as e:
        inv["errors"]["extra_waveforms"] = repr(e)

    # ---- v2 file inventory -------------------------------------------------
    try:
        import h5py
        for vp in [V2_FILE_WSL, V2_FILE_WIN]:
            if os.path.exists(vp):
                L(f"\nv2 file: {vp}  {os.path.getsize(vp)} B")
                rows = []
                with h5py.File(vp, "r") as f:
                    def visit2(name, obj):
                        if isinstance(obj, h5py.Dataset):
                            rows.append({"path": name, "shape": str(obj.shape), "dtype": str(obj.dtype),
                                         "space_translation": list(obj.attrs.get("space_translation", [])) if hasattr(obj, "attrs") else ""})
                        else:
                            st = obj.attrs.get("space_translation")
                            rows.append({"path": name, "shape": "", "dtype": "GROUP",
                                         "space_translation": list(st) if st is not None else "",
                                         "boost_velocity": list(obj.attrs.get("boost_velocity")) if obj.attrs.get("boost_velocity") is not None else ""})
                    f.visititems(visit2)
                    # group-level attrs need a second pass (visititems attrs above are dataset-level for leaves)
                # redo group attrs properly
                rows = []
                with h5py.File(vp, "r") as f2:
                    grp_attrs = {}
                    for gname in f2.keys():
                        _st = f2[gname].attrs.get("space_translation")
                        _bv = f2[gname].attrs.get("boost_velocity")
                        grp_attrs[gname] = {"space_translation": [float(x) for x in _st] if _st is not None else "",
                                            "boost_velocity": [float(x) for x in _bv] if _bv is not None else ""}
                    def visit3(name, obj):
                        rows.append({"path": name, "kind": "dataset" if isinstance(obj, h5py.Dataset) else "group",
                                     "shape": str(obj.shape) if isinstance(obj, h5py.Dataset) else "",
                                     "dtype": str(obj.dtype) if isinstance(obj, h5py.Dataset) else ""})
                    f2.visititems(visit3)
                with open(RESULTS / "v2_file_inventory.csv", "w", newline="") as fh:
                    w = csv.writer(fh); w.writerow(["path", "kind", "shape", "dtype"]); w.writerows([[r["path"], r["kind"], r["shape"], r["dtype"]] for r in rows])
                top = sorted(set(r["path"].split("/")[0] for r in rows))
                L(f"  top-level: {top}  total entries={len(rows)}")
                for g, a in grp_attrs.items():
                    L(f"  {g}: space_translation={a['space_translation']} boost={a['boost_velocity']}")
                inv["v2_file"] = {"path": vp, "bytes": os.path.getsize(vp), "top_level": top,
                                  "n_entries": len(rows), "group_attrs": {k: {kk: (list(vv) if isinstance(vv, np.ndarray) else vv) for kk, vv in v.items()} for k, v in grp_attrs.items()}}
                break
    except Exception as e:
        import traceback; traceback.print_exc()
        inv["errors"]["v2_file"] = repr(e)

    # ---- CCE raw load + scans ---------------------------------------------
    cce_superrest = None
    try:
        rh_path = cce_dir / CCE_FILES["rhOverM"]
        if rh_path.exists():
            import sxs
            hc = sxs.load(str(rh_path))
            L(f"\nCCE rhOverM loaded via sxs: t {hc.t.shape} {hc.t[0]:.3f}..{hc.t[-1]:.3f} data {hc.data.shape} ell {hc.ell_min}..{hc.ell_max}")
            t_c, h22c, tpk_c, ipk_c = align_peak(hc.t, hc.data[:, hc.index(2, 2)])
            h20c = hc.data[:, hc.index(2, 0)]  # same raw t grid; bins use t_c (h22-peak aligned)
            inv["cce_raw"] = {"t_peak_raw": tpk_c, "peak_abs_h22": float(abs(h22c[ipk_c])),
                              "peak_phase_deg": float(np.degrees(np.angle(h22c[ipk_c]))),
                              "n_times_file": int(len(hc.t)),
                              "bins_h22": bin_stats(t_c, h22c, [(-25, 0), (0, 10), (10, 30), (30, 60), (60, 90), (90, 120), (120, 200), (200, 400)]),
                              "bins_h20": bin_stats(t_c, h20c, [(60, 90), (200, 400)])}
            L(f"  CCE peak raw t={tpk_c:.4f} |h22|={abs(h22c[ipk_c]):.6f} phase={np.degrees(np.angle(h22c[ipk_c])):.2f} deg")
            for k, v in inv["cce_raw"]["bins_h22"].items():
                L(f"    h22 bin {k}: |mean|={v['mean_abs']:.3e} rms={v['rms']:.3e} n={v['n']}")
            datasets["cce_raw"] = (t_c, h22c)
            late_const = complex(np.mean(h22c[t_c > 300]))
            inv["cce_raw"]["late_const_t_gt_300"] = {"re": late_const.real, "im": late_const.imag, "abs": abs(late_const)}
            datasets["cce_const_subtracted"] = (t_c, h22c - late_const)
            if args.cce_remove_memory:
                try:
                    log("  remove_memory on CCE (integration_start_time=540, metadata.txt relaxation) ...")
                    hm = hc.remove_memory(540.0)
                    tm_, h22m, _, _ = align_peak(hm.t, hm.data[:, hm.index(2, 2)])
                    datasets["cce_remove_memory_540"] = (tm_, h22m)
                    inv["cce_remove_memory"] = {"bins_h22": bin_stats(tm_, h22m, [(60, 90), (200, 400)])}
                    np.savez_compressed(cce_dir / "cce_removemem540_h22.npz",
                                        t=tm_, h22=h22m,
                                        h20=hm.data[:, hm.index(2, 0)])
                except Exception as e:
                    inv["errors"]["cce_remove_memory"] = repr(e)
                    L(f"  CCE remove_memory FAILED: {e!r}")
        else:
            L(f"\nCCE rhOverM not found at {rh_path} (use --download-cce).")
    except Exception as e:
        import traceback; traceback.print_exc()
        inv["errors"]["cce_load"] = repr(e)

    # superrest npz if present
    sr_path = cce_dir / "cce_superrest_h22_h20.npz"
    if sr_path.exists():
        try:
            z = np.load(sr_path)
            tsr, h22sr = z["t"], z["h22"]  # t already peak-shifted in make_superrest (raw peak at 0)
            # re-align on its own peak for stage-1 convention (documented; shift is tiny)
            tsr_rel, h22sr_rel, tpk_sr, _ = align_peak(tsr, h22sr)
            datasets["cce_superrest"] = (tsr_rel, h22sr_rel)
            inv["cce_superrest"] = {"npz": str(sr_path), "t_peak_in_npz_coord": float(tsr[np.argmax(np.abs(h22sr))]),
                                    "peak_abs_h22": float(np.max(np.abs(h22sr))),
                                    "bins_h22": bin_stats(tsr_rel, h22sr_rel, [(0, 10), (30, 60), (60, 90), (200, 400)]),
                                    "bins_h20": bin_stats(tsr_rel, z["h20"], [(60, 90), (200, 400)]) if "h20" in z else {}}
            L(f"\nCCE superrest npz loaded: peak |h22|={np.max(np.abs(h22sr)):.6f}")
            for k, v in inv["cce_superrest"]["bins_h22"].items():
                L(f"    SR h22 bin {k}: |mean|={v['mean_abs']:.3e} rms={v['rms']:.3e}")
        except Exception as e:
            inv["errors"]["cce_superrest"] = repr(e)

    # cached remove_memory-on-CCE result if present (see --cce-remove-memory)
    rm_path = cce_dir / "cce_removemem540_h22.npz"
    if rm_path.exists() and "cce_remove_memory_540" not in datasets:
        try:
            z = np.load(rm_path)
            trm, h22rm, _, _ = align_peak(z["t"], z["h22"])
            datasets["cce_remove_memory_540"] = (trm, h22rm)
            inv["cce_remove_memory_cached"] = {
                "npz": str(rm_path),
                "bins_h22": bin_stats(trm, h22rm, [(60, 90), (200, 400)]),
                "bins_h20": bin_stats(trm, z["h20"], [(60, 90), (200, 400)]) if "h20" in z else {}}
            L("\nCCE remove_memory(540) cached npz loaded (see EXPLANATION §5.2).")
        except Exception as e:
            inv["errors"]["cce_remove_memory_cached"] = repr(e)

    # ---- mismatch scans + exact fits ---------------------------------------
    exact_rows = []
    if not args.skip_scans and datasets:
        L("\n--- stage-1 convention scans ---")
        scan_grids = {}
        for name, (tt, hh) in datasets.items():
            log(f"  scan {name} ...")
            g = scan(tt, hh)
            scan_grids[name] = g
            write_scan(RESULTS / f"mismatch_scan_{name}.csv", g)
            inv.setdefault("scan_min_N7", {})[name] = {
                "min_over_t0ge0": float(np.min(g[7][T0_SCAN >= 0])),
                "at_t0_60_grid": float(g[7][-1]),
                "min_t0": float(T0_SCAN[T0_SCAN >= 0][int(np.argmin(g[7][T0_SCAN >= 0]))])}
        # exact t0 fits incl. +d variant for CCE raw
        for name, (tt, hh) in datasets.items():
            for t0 in [0.0, 30.0, 60.0]:
                for N in [0, 7]:
                    mm, _, npts = fit_mismatch(tt, hh, t0, N)
                    exact_rows.append({"dataset": name, "variant": "plain", "t0": t0, "N": N, "mismatch": mm, "npts": npts, "abs_d": ""})
                    if name == "cce_raw":
                        mm2, dval, _ = fit_mismatch(tt, hh, t0, N, add_const=True)
                        exact_rows.append({"dataset": name, "variant": "plus_constant_d", "t0": t0, "N": N,
                                           "mismatch": mm2, "npts": npts, "abs_d": abs(dval) if dval is not None else ""})
        with open(RESULTS / "mismatch_exact.csv", "w", newline="") as f:
            w = csv.DictWriter(f, fieldnames=["dataset", "variant", "t0", "N", "mismatch", "npts", "abs_d"])
            w.writeheader(); w.writerows(exact_rows)
        inv["mismatch_exact"] = exact_rows
        # headline ratios at t0=60 N=7 (plain)
        def get_exact(ds, t0, N, variant="plain"):
            for r in exact_rows:
                if r["dataset"] == ds and r["t0"] == t0 and r["N"] == N and r["variant"] == variant:
                    return r["mismatch"]
            return None
        ratios = {}
        base60 = get_exact("extrapolated_v3_raw", 60.0, 7)
        for ds in datasets:
            v = get_exact(ds, 60.0, 7)
            if v and base60:
                ratios[ds] = {"mismatch_N7_t0_60": v, "ratio_vs_extrapolated_raw_at_60": base60 / v}
        inv["headline_t0_60_N7"] = ratios
        L(f"\nheadline t0=60 N=7: {json.dumps(ratios, indent=2)}")
        # figure
        try:
            import matplotlib
            matplotlib.use("Agg")
            import matplotlib.pyplot as plt
            fig, ax = plt.subplots(figsize=(8, 5))
            for name, g in scan_grids.items():
                ax.plot(T0_SCAN, g[7], label=f"{name} N=7")
            ax.plot(T0_SCAN, scan_grids.get("extrapolated_v3_raw", scan_grids[list(scan_grids)[0]])[0],
                    ls="--", color="grey", label="extrapolated v3 raw N=0 (ref)")
            ax.set_yscale("log"); ax.set_xlabel(r"$t_0-t_{\rm peak}\ [M]$")
            ax.set_ylabel("mismatch (stage-1 Eq.21, window $[t_0,90]M$)")
            ax.set_title("SXS:BBH:0305 (2,2) mismatch scans: extrapolated vs CCE frames\n"
                         "(CCE raw = arbitrary BMS frame; const-sub / superrest remove offset)")
            ax.set_ylim(1e-9, 1.0); ax.grid(True, which="both", alpha=0.3); ax.legend(fontsize=7)
            fig.tight_layout(); fig.savefig(RESULTS / "mismatch_comparison.png", dpi=160)
            log(f"  wrote {RESULTS/'mismatch_comparison.png'}")
        except Exception as e:
            inv["errors"]["figure"] = repr(e)

    (RESULTS / "inventory.json").write_text(json.dumps(inv, indent=2, default=str))
    (RESULTS / "inventory.txt").write_text("\n".join(txt) + "\n\n[errors]\n" + json.dumps(inv.get("errors", {}), indent=2) + "\n")
    log(f"\nwrote {RESULTS/'inventory.json'} and inventory.txt")


if __name__ == "__main__":
    main()
