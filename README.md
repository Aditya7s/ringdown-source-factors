# Ringdown Source Factors — thesis reproduction & modern extensions

A staged reproduction/extension of Aditya Sharma's senior honors
thesis, *"Extracting Source Factors from the Ringdown of Binary
Black Hole Mergers"* (UT Austin, Dec 2022), plus post-thesis
literature (2022–2026) on black-hole ringdown overtones, quasinormal
excitation factors (QNEFs), and source factors T = C/E.

Work proceeded step by step, orchestrated with parallel subagents:
stage 1 (Python + Mathematica recreation) → stage 2 (Python-only)
→ stage 3 (modern papers). Verifiable tests: `tests/` (run them —
see below). Animations: `visuals/` (6 visuals, see visuals/README.md).

## Structure

```
ringdown-source-factors/
├── README.md                  this file
├── docs/
│   ├── 00-thesis-and-local-code-audit.md   thesis extraction + local code/data inventory
│   ├── 01-sxs-catalog-new-site.md          SXS v3.0.0 / new website / API / counts
│   └── 02-python-tooling-qnm-mst.md        qnm/MST tooling audit + porting plan
├── references/
│   ├── bibliography.md        thesis refs [1]–[10] + modern papers, local-PDF inventory
│   ├── modern-papers-research.md  verified 18-paper post-thesis catalog
│   └── papers/                35 PDFs (thesis, thesis refs, modern papers)
├── data/sxs/                  BBH:0305 npz + metadata, Oshita ratios,
│                              thesis_sweep_2022/ (589-sim coefficients,
│                              qnm frequencies, NuValues, qnmExF)
├── reproduction/
│   ├── 01_thesis_python_mathematica/   stage 1 (Python fits + Mathematica MST)
│   ├── 02_thesis_python_only/          stage 2 (pure-Python MST, mpmath+qnm)
│   └── 03_modern_papers/               stage 3 (10 papers, EXPLANATION.md each)
├── visuals/                   5 animations + 1 figure (+ scripts, QA frames, README)
└── tests/                     verifiable test suite (see Tests below)
```

## Headline results

- **Thesis fits reproduce** on SXS v3 BBH:0305: best mismatch
  6.63×10⁻⁷ (N=7, t0=−0.7M); sweep mean/median amplitudes peak at
  n=5 for all start times/spin bins (589 thesis-era sims).
- **Mathematica MST excitation factors reproduce**: E^(O) vs Oshita
  Tables I/IV within 0.4%; E^(ZB) at a=0.8 vs Zhang–Berti exact.
- **Python-only MST port matches Mathematica** to ≤0.08% in E^(O)
  (PCHIP t_s) — Mathematica no longer needed.
- **Corrections to thesis claims** (see stage-1 README): flat-T is a
  t0=0 slice; hardcoded E used wrong spin column; "n=8 zero" is the
  algebraically-special branch confusion (ordinary ω_228 exists and
  converges).
- **Modern papers**: Lo et al. QNEF tables cross-validated; Pacilio
  postmerger and NRSur3dq8_RD surrogates verified on BBH:0305
  (≈0.5–2% amplitudes, remnant to 1e-4); quadratic (second-order)
  QNMs improve early-time fits ×4; SXS v3 catalog counts including
  the thesis's exact 590-sim filter reproduced.

## Environments (all code is pinned to these)

| task | environment |
|---|---|
| Stage-1 Python fit (qnm) | WSL `ringdown-review/.venv` (Python 3.12.3, qnm 0.4.4, sxs 2026.0.8) |
| Stage-1 sweep / stage-3 lightweight scripts | Windows `C:\Python314\python.exe` (numpy/scipy/matplotlib) |
| Mathematica driver | `wolframscript -local "…\Wolfram\14.3\wolfram.exe"` — **pin 14.3**: bare wolframscript defaults to the unactivated 15.0 install and license-errors (this also explains early-session license errors: default-kernel selection, not the data) |
| Stage-2 Python MST | WSL `bbh-simulation/.venv` (mpmath 1.3.0, qnm 0.4.4, scipy 1.17) |
| Stage-3.7/3.8 surrogates | WSL bbh-simulation venv + `postmerger` (git), `surfinBH` (PyPI) |
| Stage-3.10 SXS counts | WSL ringdown-review venv, offline cache `~/astroproject/reproduce/.sxs-cache` |

Data provenance: SXS v3.0.0 `Lev6:Strain_N2.h5` for BBH:0305 was
already on disk (WSL cache + D: v2 copy) — no large downloads were
needed; small downloads: Kubota/Motohashi (2,2) QNEF tables +
a=0.700 Ψ4 waveform (GitHub), Lo et al. s=-2 tables (Center of
Gravity, (2,2) files extracted from 61 MB tarball), missing arXiv
PDFs (2504.00084, 2505.13378, 2509.08099).

## Tests

```
# Windows Python (numpy/scipy only):
python tests/test_stage1.py        # fit numbers, sweep peaks, conversion
python tests/test_mathematica.py   # MMA E vs Oshita/Zhang-Berti tables
python tests/test_stage3.py        # SXS counts, quadratic, Gao, Kubota, Lo

# WSL bbh-simulation venv (qnm/mpmath stack):
/home/adi/google-antigravity/bbh-simulation/.venv/bin/python tests/test_stage2.py
```
Each test prints PASS/FAIL per assertion and exits nonzero on
failure. See `tests/test_report.md` for the recorded run.

## Visuals

`visuals/` — five GIF animations (inspiral→ringdown story, overtone
superposition building, mismatch/start-time scan, C=E×T
factorization, QNM spectrum vs spin) + Teukolsky-potential figure,
with per-visual physics guides in `visuals/README.md`. Audience
assumed: physics/astronomy bachelor's level.

## Caveats / open items (honest status)

- Stage 3.9 (GW250114 detector analysis) is scaffolded, not rerun
  (needs strain data + Bayesian pipelines).
- Stage 3.6 extraction uses plain LSQ; Kubota's iterative method
  is the documented next step.
- Stage 2: E_228 (ordinary branch) and full spin-grid E(a) not yet
  computed; a=0.8,n=0 ν-continuation is slow (518 s once).
- Thesis sweep refit on v3.0.0 IDs (590-set) is the natural next
  catalog-wide step (stage 3.10 EXPLANATION).
