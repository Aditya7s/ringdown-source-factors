#!/usr/bin/env python
"""Generate thermodynamics/horizon datasets for the website.

Outputs (written next to this script):
  * horizons.json      -- Kerr horizon quantities vs dimensionless spin a
                          on the grid a = 0, 0.01, ..., 0.99 (100 points).
  * area_theorem.json  -- isolated-Kerr horizon-area estimates, before and
                          after merger, for GW250114 and SXS:BBH:0305.
  * chirp_track.json is NOT written here: it already exists (previous
    agent).  It is only sanity-checked (schema/lengths/finiteness) and
    left untouched.

Run:
    C:\\Python314\\python.exe website\\data\\generate_realms_data.py
(numpy only; no server needed.)

Formulas used (standard Kerr results in geometric units G = c = 1,
stated here as required; a parallel check in docs/05 was in progress):

  * M = 1 units: r+/- = 1 +/- sqrt(1 - a^2),
    surface gravity  kappa = (r+ - r-) / (2 (r+^2 + a^2))
    [dimensionless combination M*kappa; a = dimensionless spin chi].

  * Hawking temperature: T_H = kappa/(2 pi) in geometric units.  In SI,
    with kappa_phys = kappa_dimless * c^3/(G M_phys) [1/s],
        T_H(K) = hbar * kappa_phys / (2 pi k_B c)
               = kappa_dimless * hbar c^3 / (2 pi G k_B M_phys).
    Conversion-constant check / normalisation (IMPORTANT): at a = 0,
    kappa_dimless = 1/4 (Schwarzschild, kappa = 1/(4M)), so
        T_H(a=0) = (1/4) * hbar c^3/(2 pi G k_B M)
                 = hbar c^3 / (8 pi G k_B M)
                 = 6.169...e-8 K * (M_sun/M),
    i.e. the prefactor multiplying kappa_dimless is FOUR times the
    solar-mass Schwarzschild temperature:
        hbar c^3/(2 pi G k_B M_sun) ~= 2.468e-7 K ~= 4 * 6.169e-8 K.
    This script computes that prefactor from physical constants
    (hbar, c, G, k_B, M_sun below) and asserts it reproduces
    T_H(a=0, M=M_sun) = 6.169e-8 K before any temperature is trusted.
    (Writing T = kappa_dimless * 6.169e-8 * (M_sun/M) would be wrong
    by a factor 4 at a = 0; the 6.169e-8 K figure already includes
    the kappa = 1/4 Schwarzschild factor.)

  * Horizon area: A = 4 pi (r+^2 + a^2) (M = 1 form); for a black hole
    of mass m the physical/geometric area scales as m^2 times that
    factor.  Entropy S = A/4 in Planck units, hence
        S / (pi M^2) = r+^2 + a^2        (M = 1 form).

Sanity values built in as asserts: at a = 0, kappa_M = 0.25 exactly,
S/(pi M^2) = 4 exactly, and T_H(62.7 M_sun, a=0) ~= 0.984 nK.

Area-theorem assumptions (flagged in area_theorem.json notes too):
  * Areas are ISOLATED-Kerr estimates  A = 4 pi (r+^2 + a^2) m^2
    evaluated from (initial-data / supplied) masses and spins.  They
    are not apparent-horizon areas measured in a numerical-relativity
    simulation or from GW data.  Hawking's area theorem says the true
    final area >= total initial area; ratios > 1 here are consistency
    checks of that analytic estimate, not measurements.
  * GW250114 component spins are unknown: baseline assumes a_i = 0;
    a sensitivity case with |chi_i| = 0.25 for both components is
    also reported.
  * BBH:0305 uses SXS initial-data masses/spins (fractions of the
    initial total mass) and the SXS remnant mass/spin.  Spin parameter
    per hole is |chi_z| (in-plane spins in the metadata are ~1e-12,
    negligible).
"""
import json
import math
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent          # website/data
ROOT = HERE.parents[1]                          # project root
SXS_METADATA_0305 = ROOT / "data" / "sxs" / "metadata_0305.json"

# ---------------------------------------------------------------- constants
# CODATA/IAU-rounded values.  hbar, c and k_B are exact in the SI;
# G is the CODATA 2018 value; M_sun is the conventional rounded value
# 1.9885e30 kg (uncertainty in G/M_sun affects T_H only at ~1e-4 level).
HBAR = 6.62607015e-34 / (2.0 * math.pi)         # J s
C_LIGHT = 299_792_458.0                         # m/s
G_NEWTON = 6.67430e-11                          # m^3 kg^-1 s^-2
K_BOLTZMANN = 1.380649e-23                      # J/K
M_SUN_KG = 1.9885e30                            # kg

# Prefactor multiplying kappa_dimless * (M_sun/M) to give T_H in K:
#     T_H = kappa_M * T_PREFACTOR_K * (M_sun / M)
T_PREFACTOR_K = HBAR * C_LIGHT**3 / (2.0 * math.pi * G_NEWTON * K_BOLTZMANN * M_SUN_KG)
# Schwarzschild (a=0, kappa_M=1/4) temperature for one solar mass:
T_SCHWARZSCHILD_SUN_K = 0.25 * T_PREFACTOR_K    # = hbar c^3/(8 pi G k_B M_sun)
assert abs(T_SCHWARZSCHILD_SUN_K - 6.169e-8) / 6.169e-8 < 1e-3, (
    f"conversion constant failed Schwarzschild check: "
    f"T_sun = {T_SCHWARZSCHILD_SUN_K:.6e} K, expected ~6.169e-8 K")

M_REF_MSUN = 62.7                               # for T_H_nK_for_62p7Msun


# ------------------------------------------------------------------- Kerr
def r_plus(a):
    """Outer horizon radius r+ = 1 + sqrt(1-a^2) (M=1 units)."""
    return 1.0 + np.sqrt(np.maximum(0.0, 1.0 - np.asarray(a, dtype=float) ** 2))


def kappa_M(a):
    """Dimensionless surface gravity M*kappa = (r+-r-)/(2(r+^2+a^2))."""
    a = np.asarray(a, dtype=float)
    rp = r_plus(a)
    rm = 1.0 - np.sqrt(np.maximum(0.0, 1.0 - a ** 2))
    return (rp - rm) / (2.0 * (rp ** 2 + a ** 2))


def s_over_pi_m2(a):
    """S/(pi M^2) = r+^2 + a^2  (since S = A/4, A = 4 pi (r+^2+a^2) M^2)."""
    a = np.asarray(a, dtype=float)
    return r_plus(a) ** 2 + a ** 2


def horizon_area(m, a):
    """Isolated-Kerr horizon area A = 4 pi (r+^2+a^2) m^2.

    m and a may be scalars; m in whatever mass unit the caller wants
    the area expressed in (mass^2 geometric units)."""
    return 4.0 * math.pi * float(s_over_pi_m2(abs(float(a)))) * float(m) ** 2


def hawking_T_nK(a, mass_msun):
    """Hawking temperature in nanoKelvin for spin a, mass mass_msun (in M_sun)."""
    return float(kappa_M(a)) * T_PREFACTOR_K * (1.0 / float(mass_msun)) * 1e9


def write_json(name, obj):
    path = HERE / name
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(obj, fh, indent=2, allow_nan=False)
        fh.write("\n")
    print(f"wrote {path}  ({path.stat().st_size} bytes)")


# ---------------------------------------------------------------- horizons
def gen_horizons():
    a_grid = np.array([i / 100.0 for i in range(100)], dtype=float)  # 0..0.99
    ks = kappa_M(a_grid)
    ss = s_over_pi_m2(a_grid)
    ts_nk = ks * T_PREFACTOR_K * (1.0 / M_REF_MSUN) * 1e9

    # Exact a=0 checks required by the brief.
    assert len(a_grid) == 100
    assert float(ks[0]) == 0.25, ks[0]
    assert float(ss[0]) == 4.0, ss[0]
    assert abs(float(ts_nk[0]) - 0.984) < 0.002, ts_nk[0]  # ~0.984 nK

    a_head = 0.692085  # BBH:0305 remnant spin (rounded, as briefed)
    print(f"conversion: hbar c^3/(2 pi G k_B M_sun) = {T_PREFACTOR_K:.6e} K; "
          f"Schwarzschild T(M_sun) = {T_SCHWARZSCHILD_SUN_K:.6e} K "
          f"(check vs 6.169e-8 K)")
    print(f"a=0: kappa_M={float(ks[0]):.10g}, S/(pi M^2)={float(ss[0]):.10g}, "
          f"T_H(62.7 Msun)={float(ts_nk[0]):.6f} nK")
    print(f"a={a_head}: kappa_M={float(kappa_M(a_head)):.10f}, "
          f"S/(pi M^2)={float(s_over_pi_m2(a_head)):.10f}, "
          f"T_H(62.7 Msun)={hawking_T_nK(a_head, M_REF_MSUN):.6f} nK")

    note = (
        "M=1 Kerr formulas: r+ = 1+sqrt(1-a^2) (r- = 1-sqrt(1-a^2)); "
        "dimensionless surface gravity kappa_M = M*kappa = "
        "(r+-r-)/(2(r+^2+a^2)); S/(pi M^2) = r+^2+a^2 (from S=A/4, "
        "A=4*pi*(r+^2+a^2)*M^2). Hawking temperature "
        "T_H(nanoKelvin) = kappa_M * [hbar*c^3/(2*pi*G*k_B*M_sun)] "
        f"* (M_sun/M) * 1e9 with M=62.7 M_sun here; the bracket is "
        f"{T_PREFACTOR_K:.6e} K computed from hbar, c, G, k_B and "
        f"M_sun=1.9885e30 kg. Normalisation check: at a=0 kappa_M=1/4 "
        f"so T_H = {T_SCHWARZSCHILD_SUN_K:.6e} K * (M_sun/M) "
        "(Schwarzschild value 6.169e-8 K for M=M_sun). a is the "
        "dimensionless spin chi. Grid: a = 0, 0.01, ..., 0.99 (100 pts)."
    )
    obj = {
        "a": [round(float(x), 10) for x in a_grid],
        "kappa_M": [round(float(x), 12) for x in ks],
        "T_H_nK_for_62p7Msun": [round(float(x), 12) for x in ts_nk],
        "S_over_piM2": [round(float(x), 12) for x in ss],
        "note": note,
    }
    write_json("horizons.json", obj)
    return obj


# ------------------------------------------------------------- area theorem
# GW250114 values as supplied in the brief (component spins unknown).
GW = {"m1_Msun": 33.6, "m2_Msun": 32.2, "Mf_Msun": 62.7, "chi_f": 0.68}
GW_CHI_I_SENSITIVITY = 0.25


def gen_gw250114():
    a_init0 = horizon_area(GW["m1_Msun"], 0.0) + horizon_area(GW["m2_Msun"], 0.0)
    a_init_sens = (horizon_area(GW["m1_Msun"], GW_CHI_I_SENSITIVITY)
                   + horizon_area(GW["m2_Msun"], GW_CHI_I_SENSITIVITY))
    a_final = horizon_area(GW["Mf_Msun"], GW["chi_f"])
    ratio0 = a_final / a_init0
    ratio_sens = a_final / a_init_sens
    print(f"GW250114: A_initial(a_i=0)={a_init0:.6f} Msun^2, "
          f"A_initial(|chi_i|=0.25)={a_init_sens:.6f}, A_final={a_final:.6f}, "
          f"ratio(a_i=0)={ratio0:.6f}, ratio(sens)={ratio_sens:.6f}")
    return {
        "m1_Msun": GW["m1_Msun"],
        "m2_Msun": GW["m2_Msun"],
        "Mf_Msun": GW["Mf_Msun"],
        "chi_f": GW["chi_f"],
        "A_initial_total": a_init0,
        "A_final": a_final,
        "ratio_final_over_initial": ratio0,
        "chi_i_baseline_assumed": 0.0,
        "A_initial_total_chi_i_0p25": a_init_sens,
        "ratio_final_over_initial_chi_i_0p25": ratio_sens,
        "note": (
            "Areas in geometric units of M_sun^2, i.e. numeric values of "
            "A/(G*M_sun/c^2)^2, from the isolated-Kerr formula "
            "A = 4*pi*(r+^2+a^2)*m^2 evaluated per black hole with the "
            "supplied masses. ASSUMPTION: GW250114 component spins are "
            "unknown, so the baseline total initial area assumes "
            "a_1=a_2=0 (each factor r+^2+a^2 = 4). Sensitivity case: "
            "|chi_i|=0.25 for both components gives "
            "A_initial_total_chi_i_0p25 and a slightly larger ratio "
            "(spinning holes have smaller area at fixed mass). Final "
            "area uses Mf and chi_f as supplied. These are analytic "
            "isolated-Kerr estimates, not horizon areas measured from "
            "the data/NR; ratio > 1 is consistent with Hawking's area "
            "theorem under these assumptions."
        ),
    }


def _load_bbh0305_params():
    """Read BBH:0305 initial/remnant params from SXS metadata."""
    with open(SXS_METADATA_0305, encoding="utf-8") as fh:
        raw = json.load(fh)
    df = raw.get("dataframe", {})
    keys = ["initial_mass1", "initial_mass2",
            "initial_dimensionless_spin1_z", "initial_dimensionless_spin2_z",
            "remnant_mass", "remnant_dimensionless_spin_z",
            "remnant_dimensionless_spin_mag"]
    if all(k in df for k in keys):
        return {k: float(df[k]) for k in keys}
    # Fallback: parse the string-valued "metadata" section.
    import ast
    md = raw.get("metadata", {})

    def vec(key):
        return [float(x) for x in ast.literal_eval(str(md[key]))]

    s1, s2, sf = (vec("initial_dimensionless_spin1"),
                  vec("initial_dimensionless_spin2"),
                  vec("remnant_dimensionless_spin"))
    return {
        "initial_mass1": float(md["initial_mass1"]),
        "initial_mass2": float(md["initial_mass2"]),
        "initial_dimensionless_spin1_z": s1[2],
        "initial_dimensionless_spin2_z": s2[2],
        "remnant_mass": float(md["remnant_mass"]),
        "remnant_dimensionless_spin_z": sf[2],
        "remnant_dimensionless_spin_mag": float(np.linalg.norm(sf)),
    }


def gen_bbh0305():
    p = _load_bbh0305_params()
    m1, m2 = p["initial_mass1"], p["initial_mass2"]          # fractions of M_total=1
    chi1_z, chi2_z = (p["initial_dimensionless_spin1_z"],
                      p["initial_dimensionless_spin2_z"])
    mf = p["remnant_mass"]                                   # same normalisation
    chi_f_z = p["remnant_dimensionless_spin_z"]

    a1 = horizon_area(m1, abs(chi1_z))
    a2 = horizon_area(m2, abs(chi2_z))
    a_init = a1 + a2
    a_final = horizon_area(mf, abs(chi_f_z))
    ratio = a_final / a_init
    print(f"BBH:0305: m1={m1:.10f} chi1_z={chi1_z:.10f}, "
          f"m2={m2:.10f} chi2_z={chi2_z:.10f}, Mf={mf:.10f} chi_f={chi_f_z:.10f}; "
          f"A_initial={a_init:.6f}, A_final={a_final:.6f}, ratio={ratio:.6f} "
          f"(units M_total_initial^2)")
    return {
        "initial_mass1_frac": m1,
        "initial_mass2_frac": m2,
        "initial_chi1_z": chi1_z,
        "initial_chi2_z": chi2_z,
        "initial_chi1_abs": abs(chi1_z),
        "initial_chi2_abs": abs(chi2_z),
        "remnant_mass_frac": mf,
        "remnant_chi_z": chi_f_z,
        "remnant_chi": abs(chi_f_z),
        "remnant_chi_mag": p["remnant_dimensionless_spin_mag"],
        "A1_initial": a1,
        "A2_initial": a2,
        "A_initial_total": a_init,
        "A_final": a_final,
        "ratio_final_over_initial": ratio,
        "note": (
            "Source: data/sxs/metadata_0305.json (SXS:BBH:0305, Lev6 "
            "metadata 'dataframe' section): initial_mass1/2 are fractions "
            "of the initial total mass (sum = 1), initial spins are the "
            "z-components initial_dimensionless_spin1/2_z, remnant_mass "
            "is in the same normalisation and remnant spin is "
            "remnant_dimensionless_spin_z (magnitude "
            "remnant_dimensionless_spin_mag, essentially identical). "
            "Areas in units of M_total_initial^2 (geometric), from the "
            "isolated-Kerr formula A = 4*pi*(r+^2+a^2)*m^2 per hole "
            "with spin parameter a_i = |chi_i_z| (in-plane spin "
            "components in the metadata are ~1e-12 and negligible). "
            "These initial-data isolated-Kerr areas are not the "
            "apparent-horizon areas in the simulation; ratio > 1 is a "
            "consistency check of Hawking's area theorem for this "
            "analytic estimate, not a measurement from Horizons.h5."
        ),
    }


def gen_area_theorem():
    gw = gen_gw250114()
    bbh = gen_bbh0305()
    assert gw["ratio_final_over_initial"] > 1.0
    assert bbh["ratio_final_over_initial"] > 1.0
    obj = {"gw250114": gw, "bbh0305": bbh}
    write_json("area_theorem.json", obj)
    return obj


# ------------------------------------------------- chirp_track (check only)
def check_chirp_track():
    """Sanity-check the pre-existing chirp_track.json; never overwrite it."""
    path = HERE / "chirp_track.json"
    if not path.exists():
        print("chirp_track.json: MISSING (not generated by this script)")
        return
    with open(path, encoding="utf-8") as fh:
        d = json.load(fh)
    for key in ("t", "f_inst", "h_abs"):
        assert key in d, f"chirp_track.json missing key {key!r}"
        arr = np.asarray(d[key], dtype=float)
        assert arr.ndim == 1 and np.all(np.isfinite(arr)), key
    n = len(d["t"])
    assert len(d["f_inst"]) == n and len(d["h_abs"]) == n
    t = np.asarray(d["t"], dtype=float)
    print(f"chirp_track.json: OK schema {{t, f_inst, h_abs}} (+note), n={n}, "
          f"t in [{t.min()}, {t.max()}], strictly increasing="
          f"{bool(np.all(np.diff(t) > 0))}; left untouched")


def main():
    gen_horizons()
    gen_area_theorem()
    check_chirp_track()
    # Headline numbers (also printed above).
    a_head = 0.692085
    print(f"HEADLINE a=0.692085: kappa_M={float(kappa_M(a_head)):.6f}, "
          f"T_H(62.7 Msun)={hawking_T_nK(a_head, M_REF_MSUN):.4f} nK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
