# 02 — Python tooling audit: `qnm`, SXS readers, and a Python-only MST excitation-factor implementation

**Task D — research + testing subagent report**
Date of runs: 2026-12-14 (system date in environment). All numbers below are either
(1) output of commands actually run in this audit (quoted verbatim, trimmed only for
length), or (2) values read from named local files. Claims not verified by a run or a
file read are explicitly marked **UNVERIFIED**.

Scope: Sharma thesis (Dec 2022) used Leo Stein's `qnm` for Kerr QNM frequencies
$\omega_{lmn}$ ($s=-2,\ l=m=2,\ n=0\ldots7$) and Mathematica for spheroidal eigenvalues
and MST excitation factors $E_{lmn}$ (calibrated to Zhang–Berti 2013 Table I at
$\chi=0.8$ and Oshita 2021). Goal: replace Mathematica with pure Python.

---

## TL;DR

| Question | Answer |
|---|---|
| Does `qnm` work? | **Yes, for $n=0\ldots7$, in the existing WSL venvs (`qnm 0.4.4`), with one monkeypatch.** $n=8$ via the default spin-sequence is **not trustworthy** (see §4.3). |
| $\omega_{220}$ at BBH:0305 remnant ($\chi_f=0.692085$)? | $M\omega_{220}=0.5291226055-0.0810868855\,i$ (measured). The locally claimed `0.3737-0.0890i at chi=0.69` is the **Schwarzschild ($a=0$)** value mislabelled — the script that produces it calls `qnm` at `a=0.0` (§5.1). |
| Python MST $E_{lmn}$ on disk? | **No working implementation exists.** The only Python "MST" code (`utils/mst_solver.py`, two identical copies) is a *tabulated* lookup with a `NotImplementedError` MST backend (§7.1, run-verified). The Mathematica MST code *does* work and its output (`qnmExF.csv`, ZB normalization) converts to Oshita Table IV within 0.4–1.1% (§8.5, verified). A Python port is feasible: the $K_\nu$/$B^{inc}$/$B^{ref}$ formulas need only $\Gamma$/Pochhammer sums over $f_n^\nu$ — no hypergeometric evaluation (§11). |
| Recommended environment? | **WSL Ubuntu, Python 3.12.3, a dedicated venv cloned from the `ringdown-review` venv versions + `mpmath` added.** Exact pins and commands in §12. Windows `C:\Python314` (3.14.3) is **not** recommended (wheels exist; import UNVERIFIED, §3.3). |

---

## 1. Method and ground rules obeyed

- No project files were edited except this report. All test scripts were written to
  `C:\Users\adiso\AppData\Local\Temp\opencode\taskd\` and run read-only / in-memory.
- No packages were installed into any system or existing venv. `pip download` /
  `pip index` only were used on Windows Python (wheels saved to temp, not installed).
- WSL was driven via script files (`wsl -d Ubuntu -- bash <script>`) because
  PowerShell→`bash -lc "..."` quoting repeatedly mangled `$`, `|`, and quotes.
- Reading the existing Python MST code was done in-memory (`sys.path.insert` + import +
  call). Note: importing `bbh-ringdown/config.py` executes `mkdir(exist_ok=True)` on
  already-existing results/data dirs and prints banners — no new project data created.

---

## 2. Environments audited

### 2.1 WSL venvs (all Python 3.12.3, `/usr/bin/python3`-based)

Output of `probe1.sh` / `probe_envs.sh` (abridged, verbatim versions):

| Venv | qnm | numpy | scipy | numba | sxs | h5py | mpmath | sympy | Other relevant |
|---|---|---|---|---|---|---|---|---|---|
| `~/astroproject/ringdown-review/.venv` | **0.4.4** | 2.5.5 | 1.18.1 | 0.68.1 | **2026.0.8** | 3.16.0 | **absent** | absent | pymupdf 2.2, spherical 1.1.4, quaternionic 1.0.18, spinsfast, pandas 3.1.2, matplotlib 3.11.2 |
| `~/google-antigravity/bbh-simulation/.venv` | **0.4.4** | 2.3.5 | 1.17.0 | 0.63.1 | 2025.0.23 | 3.15.1 | **1.3.0** | 1.14.0 | **pykerr 0.2.0**, lalsuite 7.26.4, PyCBC 2.10.0, gwpy, astropy |
| `~/personal/bbh-ringdown/.venv` | 0.4.4 | 2.3.5 | 1.17.0 | 0.63.1 | 2025.0.23 | 3.15.1 | absent | absent | (the thesis-reproduction venv) |
| `~/personal/sourcefactors/.venv` | 0.4.4 | 2.3.5 | 1.17.0 | 0.63.1 | 2025.0.23 | 3.15.1 | absent | absent | |
| `~/personal/neural_ringdown_surrogate/.venv` | 0.4.4 | 2.3.5 | 1.17.0 | 0.63.1 | 2025.0.23 | 3.15.1 | 1.3.0 | 1.14.0 | |

System `python3` (3.12.3) in WSL: numpy 2.4.6 / scipy 1.17.1 / mpmath 1.3.0 present,
**no `qnm`** (`ModuleNotFoundError: No module named 'qnm'` — verified).

`qnm` location per venv: `…/.venv/lib/python3.12/site-packages/qnm/__init__.py`,
`__version__ = 0.4.4` (verified by import in both primary venvs).

**`scri` is absent from every venv** (`find_spec('scri') is None`). This is not a
blocker: the modern `sxs` package (+ `spherical`, `quaternionic`, `spinsfast`) is the
SXS reader actually used by all local scripts, and it works (§6).

### 2.2 Windows Python

```
C:\Python314\python.exe --version   ->  Python 3.14.3
numpy 2.4.6 / scipy 1.17.1 / matplotlib 3.11.0   (only these relevant pkgs)
import numba                        ->  ModuleNotFoundError
```

`pip index versions qnm` → latest `0.4.4` (pure wheel `qnm-0.4.4-py3-none-any.whl`,
95 kB, downloaded to temp only — **not installed**). Wheel metadata:
`Requires-Dist: numpy, scipy, numba, tqdm`; no `Requires-Python` cap.
`pip download numba` → `numba-0.68.1-cp314-cp314-win_amd64.whl` exists.
Conclusion: wheels for a 3.14 install appear to exist, but **import/run on 3.14 is
UNVERIFIED** (per instructions I did an index/download check only and did not install
into the system Python). `qnm` uses numba `@njit(cache=True)` heavily; whether
numba 0.68.1 + numpy 2.4.6 + `qnm 0.4.4` actually runs on CPython 3.14 must be tested
in a throwaway venv before any reliance. Not recommended as canonical (§12).

---

## 3. `qnm 0.4.4` — actual API (vs the names in the task brief)

The brief hypothesised `qnm.modes_cache(s,l,m,n, angular='spin-spheroidal'/...)`,
`KerrModes`, `compute_kwargs`. **None of those exist in 0.4.4.** Verified by
introspection (`probe_qnm*.py`):

```
qnm.__file__ = …/site-packages/qnm/__init__.py ; __version__ = 0.4.4
[q for q in dir(qnm) if not q.startswith('_')] =
['angular','cached','contfrac','download_data','modes_cache','nearby','radial',
 'schwarzschild','spinsequence']
getattr(qnm,'KerrModes',None)     -> None
getattr(qnm,'compute_kwargs',None)-> None
qnm.modes_cache : <qnm.cached.KerrSeqCache object>   (a singleton instance, callable)
signature: (s, l, m, n, compute_if_not_found=None, compute_pars=None)
```

Real API:

```python
import qnm
seq = qnm.modes_cache(s=-2, l=2, m=2, n=0)   # -> qnm.spinsequence.KerrSpinSeq
omega, A, C = seq(a=0.68)                     # -> (complex, complex, complex ndarray)
# spinsequence.KerrSpinSeq.__call__(a, store=False, interp_only=False, resolve_if_found=False)
```

- `KerrSpinSeq` kwargs (the real equivalent of "compute_kwargs"), defaults from source:
  `a_max=0.99, delta_a=0.005, delta_a_min=1e-5, delta_a_max=4e-3, s=-2, m=2, l=2,
  l_max=20, tol=sqrt(eps)≈1.49e-8, cf_tol=1e-10, n=0, Nr=300, Nr_max=4000, r_N=0j`,
  plus optional `omega_guess` (defaults to the Schwarzschild tabulated value
  `QNMDict()(s,l,n)[0]`). These are passed **only if the mode must be computed**;
  on-the-fly values are passed per-call as
  `qnm.modes_cache(s,l,m,n, compute_pars={'a_max':0.9})` (verified working for n=8, §4).
- Return tuple: `omega` = $M\omega$ ($M=1$ units, $e^{-i\omega t}$ convention,
  Im $\omega<0$ for decaying modes); `A` = angular separation constant
  (Stein/Berti $A_{lm}$; at $a\omega=0$, $A=l(l+1)-s(s+1)=4$ for $l=2,s=-2$ — verified);
  `C` = spherical–spheroidal mixing coefficients, length `l_max-l_min+1`.
  Format (`qnm.angular.ells(s,m,l_max)`): index 0 ↔ $l=l_{\min}(s,m)=2$ for $s=-2,m=2$,
  index 1 ↔ $l=3$, etc. $C$ is **not** normalised to $C_0=1$ in general
  (e.g. at $a=0.692085,n=0$: $C_0=0.99755427$ real, $C_1=0.06898715-0.01058059i$ — §4).
- Angular helpers needed for MST $\lambda(\omega)$ at *fixed* $\omega$ (the spin
  sequence only solves at the QNM $\omega(a)$):
  `qnm.angular.C_and_sep_const_closest(A0, s, c, m, l_max) -> (A, C)` with
  `c = a*omega`, and `qnm.angular.sep_consts(s, c, m, l_max)`,
  `qnm.angular.M_matrix(s, c, m, l_max)`. Verified in §11.3.
- Radial engine: `qnm.nearby.NearbyRootFinder(a, s, m, l_max, omega_guess,
  A_closest_to, tol, n_inv=n, Nr, Nr_max)` — Leaver continued-fraction root polish
  (`scipy.optimize.root(..., method='hybr')`), `get_cf_err() -> (cf_err, n_frac)`.
  This direct solver is essential for the ordinary $n=8$ branch (§4.3).
- Caching: `~/.cache/qnm/` on this machine is **empty** (verified `ls -la`, Feb 8 2026
  dir, no files). All results below were therefore computed from scratch in-memory
  (~0.2 s per mode $n\le7$; the sequence is built $a=0\to a_{\max}$ adaptively).
  `qnm.download_data()` would fetch `https://duetosymmetry.com/files/qnm/data-0.4.0.tar.bz2`
  (`cached.py:502`) into `get_cachedir()` (`$QNMCACHEDIR` or `~/.cache/qnm` on Linux).
  I did **not** download it (would mutate the user cache; also unnecessary — from-scratch
  computation reproduces the downloaded-sequence physics for $n\le7$). Whether the
  downloaded $n=8$ pickle follows the same AS branch as from-scratch is **UNVERIFIED**.

### 3.1 Minimal working recipe (measured)

```python
import scipy.optimize, scipy.optimize.nonlin
if not hasattr(scipy.optimize.nonlin, "NoConvergence"):      # REQUIRED on scipy>=1.17, see §4.1
    scipy.optimize.nonlin.NoConvergence = scipy.optimize.NoConvergence

import qnm
for n in range(8):
    omega, A, C = qnm.modes_cache(s=-2, l=2, m=2, n=n)(a=0.692085)
# n=8 spin-sequence (AS branch — see warning §4.3):
omega8, A8, C8 = qnm.modes_cache(s=-2, l=2, m=2, n=8,
                                 compute_pars={'a_max': 0.9})(a=0.692085)
```

`interp_only=True` vs resolve-polish at $a=0.692085,n=0$: difference
$\Delta\omega=(-4.6-0.9i)\times10^{-11}$, $\Delta A\sim10^{-10}$ (measured) — irrelevant
at thesis precision, but resolve-polish is the default and cheap.

---

## 4. Measured $\omega_{lmn}$ tables and convergence audit

Run: `final_qnm_tables.py` in **both** primary venvs. Tables below are the
`ringdown-review` venv (scipy 1.18.1) output, verbatim numbers. Cross-venv agreement:
$n=0\ldots7$ agree to all printed digits in both venvs; $n=8$ **disagrees** (§4.3).

### 4.1 The NoConvergence monkeypatch (required)

`qnm 0.4.4` raises `scipy.optimize.nonlin.NoConvergence` in `spinsequence.py:178`
and `cached.py` paths. In scipy 1.17.0 **and** 1.18.1 (both tested):
`scipy.optimize.nonlin` no longer exports `NoConvergence`
(`dir()` verified; the class lives at `scipy.optimize.NoConvergence` /
`scipy.optimize._nonlin.NoConvergence`). Without the patch, a failed sequence
surfaces as a misleading

```
AttributeError: `scipy.optimize.nonlin` has no attribute `NoConvergence`;
furthermore, `scipy.optimize.nonlin` is deprecated and will be removed in SciPy 2.0.0.
```

With the patch, the intended `scipy.optimize._nonlin.NoConvergence: Failed to find QNM in sequence at a=…`
is raised. **Apply the 3-line patch before any `qnm` use on scipy ≥1.17.**

### 4.2 Tables ($s=-2,\ l=m=2$; $M\omega$, $A$; $\tau=1/|\mathrm{Im}\,\omega|$ in $M$)

**$a=0$ (Schwarzschild)** — note $n=8$: $\omega=8.89\times10^{-12}-2.0322692553i$
(printed `0.0000000000` at 10 dp in the run; full value from `probe_n8_branch.py`):

| n | Re $M\omega$ | Im $M\omega$ | $A$ | $\tau/M$ |
|---|---|---|---|---|
|0|0.3736716844|−0.0889623157|4|11.2407|
|1|0.3467109969|−0.2739148753|4|3.6508|
|2|0.3010534546|−0.4782769832|4|2.0908|
|3|0.2515049622|−0.7051482024|4|1.4181|
|4|0.2075145798|−0.9468448909|4|1.0561|
|5|0.1692994031|−1.1956080541|4|0.8364|
|6|0.1332523402|−1.4479106262|4|0.6907|
|7|0.0928223354|−1.7038411718|4|0.5869|
|8|~0 (−2.0322692553i)|−2.0322692553|4|0.4921|

**$a=0.692085$ (SXS:BBH:0305 remnant spin)** — $C_0,C_1$ are the $l=2,3$ mixing coeffs:

| n | Re $M\omega$ | Im $M\omega$ | $A$ | $C_0$ | $C_1$ | $\tau/M$ |
|---|---|---|---|---|---|---|
|0|0.5291226055|−0.0810868855|2.92453772+0.18115380i|0.99755427|0.06898715−0.01058059i|12.3325|
|1|0.5174454193|−0.2451717181|2.97097220+0.54531979i|0.99719724|0.06748462−0.03201152i|4.0788|
|2|0.4958140045|−0.4139620035|3.06115903+0.91312772i|0.99642181|0.06468709−0.05411704i|2.4157|
|3|0.4669326331|−0.5869151998|3.18998611+1.27996745i|0.99515091|0.06091715−0.07686356i|1.7038|
|4|0.4359883002|−0.7576566964|3.34348157+1.63146559i|0.99336770|0.05682334−0.09943872i|1.3199|
|5|0.4188100290|−0.9236606933|3.48539987+1.97226757i|0.99099764|0.05451294−0.12150219i|1.0826|
|6|0.4185472814|−1.1025451003|3.62312993+2.34672723i|0.98769327|0.05447738−0.14541421i|0.9070|
|7|0.4198916832|−1.2954114174|3.79593098+2.74753554i|0.98336028|0.05471084−0.17141258i|0.7720|
|8‡|0.0088271465|−2.9300051163|7.09311854+4.85780510i|0.90372596|−0.01607664−0.40843480i|0.3413|

**$a=0.7$:**

| n | Re $M\omega$ | Im $M\omega$ |
|---|---|---|
|0|0.5326002436|−0.0807928732|
|1|0.5211607653|−0.2442383158|
|2|0.4999062578|−0.4122615362|
|3|0.4713362988|−0.5843007160|
|4|0.4403849906|−0.7537996534|
|5|0.4234503718|−0.9179495322|
|6|0.4238535655|−1.0954075261|
|7|0.4255373235|−1.2871194385|
|8‡|0.0090480727|−2.9634652003|

**$a=0.8$:**

| n | Re $M\omega$ | Im $M\omega$ | $A$ |
|---|---|---|---|
|0|0.5860169749|−0.0756295524|2.58529397+0.20529749i|
|1|0.5779223972|−0.2281489400|2.63129772+0.61712450i|
|2|0.5622398152|−0.3838952106|2.72298385+1.03121592i|
|3|0.5389559794|−0.5428881236|2.86131259+1.44312601i|
|4|0.5062629856|−0.6979623853|3.04639395+1.82822643i|
|5|0.4862834345|−0.8308026605|3.20261481+2.15455687i|
|6|0.4991649092|−0.9830836149|3.31252598+2.55527133i|
|7|0.5066516207|−1.1567075604|3.48655955+3.00397817i|
|8‡|0.0272272554|−3.5720121283|10.68584655+5.59433690i|

Teukolsky $\lambda \equiv A-2am\omega+(a\omega)^2$ from these (measured):
$a=0.692085$: $n{=}0$: $1.59069794+0.36452854i$; $n{=}1$: $1.63796338+1.10250838i$;
$n{=}7$: $1.91420215+5.81260743i$. $a=0.8$: $n{=}0$: $0.92616513+0.39058220i$.

**‡ $n=8$ rows are the spin-sequence (algebraically-special) branch — read §4.3 before use.**

### 4.3 ⚠️ The $n=8$ problem: two branches, one unconverged sequence

This audit's most important `qnm` finding. Three distinct facts, all measured:

1. **Default sequence fails at high spin.** With default `a_max=0.99`, the $n=8$
   sequence raises (after monkeypatch)
   `NoConvergence: Failed to find QNM in sequence at a=0.9349608600237665`.
   With `compute_pars={'a_max':0.9}` it completes (311 pts, ringdown venv) and gives
   the ‡ values above: $0.008827-2.930005i$ at 0.692085, $0.009048-2.963465i$ at 0.7,
   $0.027227-3.572012i$ at 0.8. (Local note `10-Thesis Review Findings.md` §5 quotes
   $0.0088-2.9301i$ / $0.0090-2.9635i$ / $0.0272-3.5721i$ — consistent with the
   ringdown-venv sequence to rounding.)
2. **That sequence is unconverged and scipy-version-dependent.** Stored
   `cf_err` for $n=8$: median $0.13$, max $5.16$, `n_frac` hitting the 4000 cap —
   vs $n=0$: cf_err $\sim10^{-16}$; $n=7$: $\sim10^{-10}$ (measured, `probe_n8_seq.py`).
   The sequence already diverges between venvs at the *second* point ($a=0.005$:
   ringdown venv $0.001031-2.133384i$ vs bbh-simulation venv $0.002004-2.098438i$),
   ending at different roots at $a=0.692085$:
   $0.008827-2.930005i$ (scipy 1.18.1) vs $0.009513-2.983612i$ (scipy 1.17.0).
   Both are literal roots of the truncated CF equation (residual $\sim10^{-10}$,
   verified by direct `NearbyRootFinder` evaluation) with large cf_err
   (0.066 vs 0.473) — i.e. distinct, poorly-converged CF roots, not a converged mode.
3. **The ordinary Kerr $22n{=}8$ mode (Oshita's label) is a different, well-converged
   root.** Direct `NearbyRootFinder(n_inv=8, A_closest_to≈4+3i)` at the Oshita
   Table V frequencies (÷2 to $M=1$ units, §9.1) converges in **both** venvs to
   identical values (agreement $\sim10^{-12}$) with cf_err $\sim10^{-10}$:
   $a{=}0.692085$: $0.4194525997-1.4946315999i$, $A=4.00870228+3.15412144i$;
   $a{=}0.7$: $0.4252594212-1.4851455102i$; $a{=}0.8$: $0.5089810586-1.3356641599i$.
   These sit on the smooth overtone ladder ($n=7$ at 0.692085 is $0.419892-1.295411i$)
   and $A$ continues smoothly ($n{=}7$: $3.796+2.748i$ → ordinary $n{=}8$: $4.009+3.154i$),
   unlike the sequence branch ($A=7.09+4.86i$).

Root cause (measured): the sequence seeds at $a=0$ from `QNMDict` tabulated
Schwarzschild $n=8$ value $1.26\times10^{-9}-2.0135205575i$ — the **algebraically
special (AS) mode** — and the solver warns
`Danger! At a=0.0, found Re[omega]=(8.89e-12-2.032269255277311j), within tol=… of the imaginary axis.`
(verbatim warning, both venvs). Near $a=0$ the ordinary $n=8$ branch and the AS
branch are nearly degenerate (direct solve at $a=0$ from a generic guess collapses
to $\sim-1.984i$, cf_err $2.6\times10^{-3}$, cap — `probe_n8_branch.py`), so
continuation from $a=0$ with `n_inv=8` follows the AS branch, whose CF converges
badly. By $a\approx0.1$–$0.2$ the ordinary branch is cleanly resolvable directly.

**Consequences:**
- Do **not** use `modes_cache(...,n=8)(a=…)` frequencies for MST $E_{228}$ or for
  ringdown fits claiming Oshita $n=8$. Use the ordinary-branch root (direct
  `NearbyRootFinder` seeded e.g. by extrapolation in $n$ / Oshita Table V, or by
  continuation in $a$ starting at $a\gtrsim0.2$), and always report `cf_err`.
- The local vault note's correction ("`qnm` finds $n=8$ fine at thesis spins") is
  **half-wrong**: it correctly refutes "Leaver cannot find $n=8$" (the ordinary
  root exists and is well converged), but the specific frequencies it quotes are
  the AS-sequence branch, not Oshita's $n=8$ frequencies. The thesis's "$n=8$ is
  zero / algebraically special" claim conflates the AS mode with the ordinary
  eighth overtone — Oshita Table I $|E_{228}|=1.48\ (j{=}0.7),\ 1.92\ (j{=}0.8)$
  refers to the ordinary branch.
- For $n\le7$ none of this matters: sequences are converged (cf_err $\le10^{-9}$)
  and venv-identical.

---

## 5. Cross-checks against local thesis-era claims

### 5.1 "`Mω_220 = 0.3737-0.0890i` at χ=0.69" is wrong — it's $a=0$

`~/astroproject/ringdown-review/scripts/timedomain_ringdown.py` (read in full) computes
ground truth as

```python
for n in range(7):
    w, *_ = qnm.modes_cache(s=-2, l=2, m=2, n=n)(a=0.0)   # <-- a=0.0, Schwarzschild RW evolution
```

and prints `qnm n=0: omega=0.373672 Gamma=0.088962`. The roadmap note
(`09-Study Roadmap.md`: "watch the fit reproduce $M\omega=0.3737-0.0890i$") drops the
$a=0$ context. Correct value at the 0305 remnant spin: $\boxed{0.5291226055-0.0810868855i}$
at $a=0.692085$; $0.5282-0.0812i$ quoted in `05-Quasinormal Modes.md` §2 for "$a=0.69$"
is consistent with this (my $a=0.7$ value is $0.532600-0.080793i$; linear interpolation
to 0.69 gives ≈0.530 — the note's 0.5282 is within its rounding; **UNVERIFIED** exact
$a=0.69$ run, not needed).

(Restmass bookkeeping: `reproduce/code/bbh-ringdown/results/qnm/qnm_table_SXS_BBH_0305.txt`
lists $\omega/M_{f}$ with $M_f=0.9520$: e.g. $0.5291226055/0.9520329=0.55578$ ✓ matches
its row 0 `0.55578191-0.08517235`; $A$ column matches my $A$ to $\sim5\times10^{-7}$.)

Minor: `05-Quasinormal Modes.md` $a=0$ table lists $n=4$ as $0.195325-0.933677i$;
measured `qnm` $a=0,n=4$ is $0.2075145798-0.9468448909i$ (also `pykerr`, §9.4, agrees
with the latter). The note's $n=4$ row appears erroneous — flag, don't propagate.

### 5.2 Mathematica-era frequency in notebooks matches `qnm`

`NeededFunctions.nb` test cell sets `freq = 0.5860169749088701 - 0.07562955235605928i`,
`a=0.8` — identical to my $a=0.8,n=0$ `qnm` value $0.5860169749-0.0756295524i$ ✓.
`SourceFactorsOptimized.nb` first grid point: spin `0.686461676493`,
$\omega=0.5267036313744298-0.08128835787167508i$ — consistent with the $a$-ladder
between my 0.692085 and lower-spin values (not independently recomputed; **UNVERIFIED**
beyond plausibility).

---

## 6. SXS / h5py reading (verified working)

In `ringdown-review` venv (`sxs 2026.0.8`, `h5py 3.16.0`), offline (cached data):

```python
import sxs
sim = sxs.load("SXS:BBH:0305", download=False)
# -> Simulation_v3("SXS:BBH:0305v3.0/Lev6")
sim.metadata["remnant_mass"]                    # 0.9520329397043087
sim.metadata["remnant_dimensionless_spin"]      # [5.25e-08, -2.46e-08, 0.6920851868170271]
sim.h.t                                          # 13746 pts, 0.4802 .. 3844.42
sim.h.index(2,2)                                 # 4
```

(measured, `probe_sxs2.py`.) Caveats: `sxs.load("SXS:BBH:0305/metadata.json")` raises
`KeyError` under sxs 2026.0.8 (API changed vs the thesis-era notebooks, which use
`…/Lev/metadata.json` + `download=False`); use the `Simulation` object API above
(as `reproduce/code/bbh-simulation/ringdown_analysis.py` already does).
`scri` is not installed anywhere and not needed. Direct `.h5` files for 0305 are
under `~/.cache/sxs/SXS:BBH:0305v3.0/…` (directory listing verified; individual
rhOverM file read **UNVERIFIED** via h5py in this audit — the `sxs` API path above
is the verified one).

---

## 7. Python MST code on disk — assessment

### 7.1 `~/personal/bbh-ringdown/utils/mst_solver.py` (= `~/astroproject/reproduce/code/bbh-ringdown/utils/mst_solver.py`, md5-identical `97774720…`)

**This is the only Python file claiming to compute $E_{lmn}$, and it does not implement MST.**

- Header (lines 5–10): two backends, `'tabulated'` (working) and `'mst'`
  ("scaffold … (to be completed)").
- `_E_mst_full()` (lines 177–194): docstring lists what *would* be needed
  ("ν eigenvalue via continued fraction, recurrence for $a_n^\nu$, $B^{inc}$,
  $B^{trans}$, $B^{ref}$, $E\sim -A_{out}/(2i\omega\alpha)$") then
  `raise NotImplementedError("Full MST backend not yet implemented. Use backend='tabulated' for now.")`
  — **run-verified**: `ExcitationFactorCalculator(backend="mst").excitation_factor(0.7,1.0,0)`
  raises exactly this.
- `_E_tabulated()` (lines 118–172) returns hard-coded `config.py` tables:
  - $\chi=0.7\pm0.05$: `OSHITA_CHI_07` magnitudes — **run-verified exact** vs Oshita
    Table I $j=0.7$: $|E|=[0.136,0.557,1.29,2.28,3.26,3.44,2.77,2.02]$ (my run output,
    §7.1 table below). **But phases for $n=1,4,6$ have flipped signs** in `config.py`
    vs the PDF: config `[0.879, +1.31, 2.64, 0.155, +2.56, 0.825, +2.04, 1.49]`;
    Oshita Table I args are `[0.879, −1.31, 2.64, 0.155, −2.56, 0.825, −2.04, 1.49]`
    (extracted from the local PDF, §9.1).
  - $\chi=0.8\pm0.05,\ n\le3$: `ZHANG_BERTI_CHI_08` — magnitudes $[0.164,0.725,1.80,3.50]$
    are actually **Oshita Table I $j=0.8$**, not Zhang–Berti's $E^{(ZBC)}$
    (Table VI: $[0.28376,2.1452,9.9924,38.437]$); phases $n=1,2$ sign-flipped
    (config $+0.917,+3.10$ vs Table I $-0.917,-3.10$).
  - $n\ge4$ at $\chi=0.8$: geometric-decay fallback `base * 0.7**k` — **wrong**:
    run gives $|E|=[…,1.596,2.282,2.408,1.939]$ for $n=4\ldots7$ vs Oshita Table I
    $j=0.8$ $[6.01,6.75,4.72,2.93]$.
  - $\chi=0.692085$ (0305): within 0.05 of 0.7 ⇒ returns the **$j=0.7$ table unchanged**
    (run-verified identical output to $\chi=0.7$) — reproducing the thesis's spin
    bookkeeping error (correct $j=0.6921$ magnitudes, Oshita Table IV:
    $[0.135,0.546,1.26,2.21,3.13,3.31,2.69,1.98]$, i.e. 0.7–4.2% lower).
  - $\chi=0.6$: clipped interpolation returns $j=0.7$ values for $n\le3$ — also wrong
    (run-verified). No $\chi$-dependence is trustworthy outside the two hard-coded points.
- `_convert_to_strain_norm()` (lines 206–221, only reached via the dead MST backend):
  `E_teuk * exp(1j * omega.real * a_s)` with
  `OSHITA_AS_DATA = [[0.6,2.15],[0.65,2.18],[0.7,2.21],[0.75,2.25],[0.8,2.28],[0.85,2.32],[0.9,2.35]]`
  (`config.py:96-104`). **This $a_s$ table matches neither** Oshita Table VI $t_s$
  ($[0.649046@0.6, 0.962042@0.7, 1.424616@0.8,\ldots]$) **nor** $2t_s$
  ($[1.298,1.924,2.849]$) (§9.2). The conversion also drops the $(2\omega)^2$ factor
  and uses only $\mathrm{Re}\,\omega$ in the exponent. Dead code, but wrong if revived naively.
- `03_mst_excitation_factors.py` merely calls the tabulated backend and pickles/plots it
  (existing artifacts: `results/mst/excitation_factors_chi_{0.700,0.800}.pkl`,
  `figures/mst/E22n_vs_n_chi_*.png` — listed, contents **UNVERIFIED** beyond filenames).
- `utils/qnm_wrapper.py`: correct thin `qnm` wrapper for $n\le7$, but swallows *all*
  exceptions into `NaN` (lines 51–55) — with current scipy this would turn the
  $n=8$ `AttributeError` into silent NaNs. `get_damping_times` returns `1/Im(ω)`
  (negative for decaying modes; callers must use $|\cdot|$).
- Stale constants: `MST_N_MAX=50, MST_NU_GUESS=2.0, MST_TOL=1e-10, MST_FINITE_DIFF=1e-9`
  in `config.py:57-60` are never used by any MST computation (no MST code exists to use them).

Run-verified tabulated output (`run_mst_tab2.py`, bbh-ringdown venv):

```
chi=0.7      |E|=[0.136, 0.557, 1.29, 2.28, 3.26, 3.44, 2.77, 2.02]
             arg=[0.879, 1.31, 2.64, 0.155, 2.56, 0.825, 2.04, 1.49]     <- n=1,4,6 signs wrong vs PDF
chi=0.8      |E|=[0.164, 0.725, 1.8, 3.5, 1.596, 2.282, 2.408, 1.939]     <- n>=4 wrong (Table I: 6.01,6.75,4.72,2.93)
chi=0.692085 |E|=[0.136, 0.557, 1.29, 2.28, 3.26, 3.44, 2.77, 2.02]       <- j=0.7 table verbatim
chi=0.6      |E|=[0.136, 0.557, 1.29, 2.28, 1.596, 2.282, 2.408, 1.939]   <- wrong
mst backend  -> NotImplementedError: Full MST backend not yet implemented.
```

### 7.2 `sourcefactors` Python (`~/personal/sourcefactors/src/python/`, mirrored in `reproduce/code/sourcefactors/`)

- `01_extract_coefficients.py`: SXS fitting only (`sxs` + `qnm` + `h5py`), caps
  `MAX_SIMS=10` (line 76) — cannot have produced any "~590 sim" sweep. No MST/$E$ code.
- `03_analyze_results.py`: reads `data/theory_grids/excitation_grid.h5` and interpolates —
  but `02_generate_theory_grid.m` (the Mathematica grid generator) is **entirely
  commented out** (every line prefixed `(*`), and the local
  `reproduce/data/excitation_grid.h5` is an **800-byte empty file** (no datasets —
  verified with h5py). The commented skeleton is also physically wrong as written:
  `FindNu[a,s,m,omega,0]`, `Binc[nu,a,s,m,omega,0]` pass `lambda=0`, and its
  `E = Bref/(2iω·derivAin)` omits the phase factors and $\omega$ powers of the
  working driver (§8.4). Treat as an abandoned draft, not a reference.

### 7.3 `bbh-simulation` Python (`~/astroproject/reproduce/code/bbh-simulation/`)

`ringdown_analysis.py:run_excitation` fits $C_{lmn}$ amplitudes to NR data and plots
$|C_{22n}|$ — it does **not** compute $E_{lmn}$ (misleading filename `excitation-factors.py`
→ `run_excitation`). `source_factor_analysis.py` consumes digitised Oshita ratios
(`data/oshita_qnef_ratios_j06921_l2_m2.csv`, listed; contents not audited here).
No MST implementation in this tree either.

### 7.4 Verdict

**No Python code on disk computes $E_{lmn}$ from MST.** Python everywhere else uses
`qnm.modes_cache(s=-2,l=2,m=2,n)(a=spin)` correctly for frequencies (thesis notebooks,
`01_extract_coefficients.py`, `ringdown_analysis.py:get_qnm_frequencies` — the latter
divides by remnant mass, correct for NR fitting).

---

## 8. Mathematica MST code on disk — what must be ported

Locations (all read): `D:\Personal\Projects\SourceFactors\MathematicaNB\`
(copies also in `~/personal/sourcefactors/src/mathematica/packages/` and
`~/astroproject/reproduce/code/sourcefactors/src/mathematica/packages/`, md5-identical
for `KerrLeaverNu.m`; `KerrMSTNu.m` Personal copy md5 `83adc0c8…` = Research copy,
College copy differs only in `FindNu` defaults `Nfrac_:25,n0_:-1 → 15,0` + trailing blanks —
diff verified).

### 8.1 `KerrMSTNu.m` (217 lines) — the package to port

Functions: `nuappx[s,l,ω]`, `FindNu`/`FindNuInterval`/`FindNuSeed`,
`fnBuildUp`/`fnBuildDown`/`fn`, `Knu`, `AnuP`, `AnuM`, `Btrans`, `Binc`, `Bref`.
Conventions: $\epsilon=2\omega$, $\kappa=\sqrt{1-a^2}$, $\tau=(\epsilon-ma)/\kappa$,
$\epsilon_p=(\epsilon+\tau)/2$; $\lambda$ = Teukolsky radial eigenvalue
($\lambda = A_{lm}-2am\omega+(a\omega)^2$, cf. thesis §3.1).

Three-term recurrence (Sasaki–Tagoshi Eq. 124; thesis Eq. 31 — note the thesis PDF
text-layer garbles the $\alpha_n^\nu$ numerator grouping; the `.m` source is authoritative):

$$\alpha_n^\nu=\frac{i\epsilon\kappa\,(n{+}\nu{+}1{+}s{+}i\epsilon)(n{+}\nu{+}1{+}s{-}i\epsilon)(n{+}\nu{+}1{+}i\tau)}{(n{+}\nu{+}1)(2n{+}2\nu{+}3)}$$
$$\beta_n^\nu=-\lambda-s(s{+}1)+(n{+}\nu)(n{+}\nu{+}1)+\epsilon^2+\epsilon(\epsilon-ma)+\frac{\epsilon(\epsilon-ma)(s^2+\epsilon^2)}{(n{+}\nu)(n{+}\nu{+}1)}$$
$$\gamma_n^\nu=\frac{-i\epsilon\kappa\,(n{+}\nu{-}s{+}i\epsilon)(n{+}\nu{-}s{-}i\epsilon)(n{+}\nu{-}i\tau)}{(n{+}\nu)(2n{+}2\nu{-}1)}$$

$\nu$ condition (thesis Eq. 32): $\beta_{n_0}+\alpha_{n_0}R_{n_0+1}+\gamma_{n_0}L_{n_0-1}=0$
with upward/downward continued fractions $R,L$ (package defaults `Nfrac=25`, `n0=-1`
in `FindNuInterval/Seed`; wrapper `FindNu` defaults changed to `15,0` in the Personal copy).
$f_n^\nu$: $f_0=1$, built up via $R$ and down via $L$ (each coefficient recomputes a CF —
$O(n_f\cdot N_{frac})$; see BHPT improvement §8.6), $n_f=15$ default.

$K_\nu$ (package, $r$ integer parameter, default $r=-1$): ratio `Sum2/Sum1` of
$\Gamma$/Pochhammer-weighted $f_n$ sums times
$e^{i\epsilon\kappa}(2\epsilon\kappa)^{s-\nu-r}2^{-s}i^r\,
\Gamma[1-s-2i\epsilon_p]\Gamma[r+2\nu+2]\big/\big(\Gamma[r+\nu+1-s+i\epsilon]\Gamma[r+\nu+1+i\tau]\Gamma[r+\nu+1+s+i\epsilon]\big)$.
**No hypergeometric functions appear** — this is the key simplification for Python (§10).

Amplitudes (package signatures take $\nu$ *explicitly* — the "Nu" suffix change vs
`KerrMST.m` §8.2):
$B^{trans}=(\epsilon\kappa/\omega)^{2s}e^{i\kappa\epsilon_p(1+2\log\kappa/(1+\kappa))}\sum_n f_n$;
$B^{inc}=\omega^{-1}\big[K_\nu-i\,e^{-i\pi\nu}\tfrac{\sin\pi(\nu-s+i\epsilon)}{\sin\pi(\nu+s-i\epsilon)}K_{-\nu-1}\big]A^+_\nu e^{-i(\epsilon\log\epsilon-(1-\kappa)\epsilon/2)}$;
$B^{ref}=\omega^{-1-2s}\big[K_\nu+i\,e^{+i\pi\nu}K_{-\nu-1}\big]A^-_\nu e^{+i(\epsilon\log\epsilon-(1-\kappa)\epsilon/2)}$ (thesis Eqs. 36–38, modulo phase factors §8.4);
$A^+_\nu,A^-_\nu$ as in thesis Eqs. 39–40.

### 8.2 `KerrMST.m` / `KerrLeaver.m` (College copies, Sep 2022) — superseded

Same $\alpha\beta\gamma$/$f_n$/$K_\nu$ core, but `Btrans/Binc/Bref[a,s,m,ω,λ,method,…]`
call `FindNu` internally per evaluation (expensive; $\nu$ re-solved at every
$\omega+\delta$ step). The Nu variants exist precisely to inject precomputed $\nu$.
**Port from `KerrMSTNu.m`, not `KerrMST.m`.**

### 8.3 `KerrLeaverNu.m` (167 lines) — spheroidal λ and Leaver ω (with traps)

- `sAlm[a,s,l,m,ω,Nmax=50]`: angular eigenvalue via 3-term CF + `FindRoot` seeded by
  `Alm[a,l,m,ω]=SpheroidalEigenvalue[l,m,i aω]-(aω)²` (Mathematica builtin — **must be
  replaced in Python**; `qnm.angular` matrix diagonalisation or `pykerr.harmonics.kerr_alm`
  splines are the Python equivalents, §11.3).
- `sAlmExpansion[a,s,l,m,ω]`: Berti–Cardoso–Casals series to $(a\omega)^6$ — long,
  with explicit `Limit[…,ll→2]` patches for $l=2$ terms ($f_5,f_6$). Only a seed/check;
  do not port (use `qnm.angular` instead).
- `LeaverSearchInv[spin,s,l,m,n,…]`: **unit trap** — internally `a = spin/2` and returns
  `ω/2` (i.e. $M=2$ units; $\epsilon=2\omega$ then equals the $4M\omega_{M=1}$ …).
  Anyone porting Leaver from this file must track the factor-of-2 conventions through
  `Binc/Bref` ($\epsilon=2\omega$ with *their* $\omega$). The working driver (§8.4)
  instead feeds $M=1$ frequencies (from `qnm`-era `all_qnm_freq.txt`) into `KerrMSTNu`
  functions — verified by the $a=0.8$ freq match in §5.2. **Recommendation: get
  $\omega,A$ from `qnm` (done, §4) and port only the MST-amplitude half.**
- `LeaverSearchInvS`, `LeaverInvScaled`, `LeaverSearchHS`, `ΩZDM`: Schwarzschild /
  near-extremal variants — not needed for $\chi\in[0.6,0.9]$ $n\le7$ (and $n=8$
  ordinary branch is handled by direct `NearbyRootFinder`, §4.3). Skip in v1.

### 8.4 The working driver: `SourceFactorsOptimized.nb` (and its siblings)

`NeededFunctions.nb` contains *private redefinitions* with **different argument
orders** (`fn[ν,ω,λ,m,s,a,…]`, `Knu[ftab,r,ν,ω,m,s,a]`, `sAlmExpansion[l,m,Γ,s]`),
an `ExciteFactor = Aout/(2iω³·derivAin)` (extra $1/i\omega^2$ vs the package driver),
and a `Bref` with $e^{-i\pi\nu}$ where the package/`KerrMSTNu.m` has $e^{+i\pi\nu}$.
Its final test cell `ZBExcitationFactor[freq=0.5860…−0.0756…i, a=0.8]` **fails**:
the saved output is a 59,768,800-byte unevaluated symbolic expression containing
`mylamb[0.586…]` (1-arg call to a 2-arg function) — i.e. `NeededFunctions.nb` as saved
never produced a numeric $E$. **Do not port from `NeededFunctions.nb`.**

`SourceFactorsOptimized.nb` (uses `Needs["KerrMSTNu`"]`, package signatures) is the
working production driver. Extracted definitions (verbatim logic):

```mathematica
PhaseCorrectInc[a,ω] := Exp[-I(1-κ)ε/2]/2
PhaseCorrectRef[a,s,ω] := 2^(-1-2s) * Exp[I(1-κ)ε/2]
derivAin[AinShifted,Ain] := (AinShifted-Ain)/ShiftValue        (* ShiftValue = 10^-9 *)
ExcitationFactorZB[χ,Ω,ΩShift,ν,νShift] :=
  Alms = sAlm[χ,-2,2,2,Ω][[1]];  λ = LambdaTeuk[χ,2,Ω,Alms]    (* + shifted copies *)
  BInc = Binc[ν,χ,-2,2,Ω,λ];  BRef = Bref[ν,χ,-2,2,Ω,λ];  BIncShift = Binc[νShift,χ,-2,2,ΩShift,λShift]
  BRef*PhaseCorrectRef[χ,-2,Ω] / (PhaseCorrectInc[χ,Ω] * 2*Ω * derivAin[BIncShift,BInc])
ExcitationFactorO[…] := ExcitationFactorZB[…] / (Exp[2 I Ω aVals[χ]] * (2Ω)^2)
aVals = Interpolation[{0.3,0.146100},{0.4,0.262800},{0.5,0.424605},{0.6,0.649046},
                      {0.7,0.962042},{0.8,1.424616},{0.9,2.227500},{0.99,4.778240}]
```

Notes:
- This matches thesis Eq. 47, $E_{lmn}=B^{ref}P^{ref}\big/\big(P^{inc}\,2\omega\,(dB^{inc}/d\omega)^{-1}\big)$
  — with the derivative taken on **raw** $B^{inc}$ and $P^{inc}$ outside it
  (thesis Eqs. 44–46; $P^{trans}$ never enters $E$ since $B^{trans}$ cancels,
  thesis Eqs. 41–43). The $\omega$-shift is **real** $\delta\omega=10^{-9}$
  (Oshita p.5 fn.3 confirms $10^{-9}$ and $i10^{-9}$ agree).
- $\nu$, $\omega$, spins are **not** solved per-mode in the loop: they are imported
  from precomputed grids `Values/NuValues.mx`, `Values/all_qnm_freq.txt`,
  `Values/All_Spins.txt`. $\nu$ seeds/continuation live in `NuSeedValues.csv`
  ($\chi=0.65\ldots0.74$ grid) and the $\omega$-line continuation
  (`NuLineFinder`: $\omega(t)=0.01+( \omega-0.01)t$, $t=0\to1$ step 0.01, seeding
  each $\nu$ from the previous — `NeededFunctions.nb` In[25], conceptually; its
  `nuappx[om0,2,-2]` call has scrambled arguments, use package `nuappx[s,l,ω]`).

### 8.5 Proof the Mathematica pipeline was correct: `qnmExF.csv` → Oshita Table IV

`MathematicaNB/qnmExF.csv` has 595 rows (spins 0.6500–0.7497), columns
`ExF0…ExF7` = `ExcitationFactorZB` output (ZB normalization). Row `Name=305`
($\chi=0.692085186818$) magnitudes: $[0.1795,1.1322,4.5571,14.8773,39.3888,76.3562,117.0641,164.6467]$
(monotonically growing — ZB raw values, *not* Oshita-normalized).
Applying thesis Eq. 48 inverted, $E^{(O)} = E^{ZB}\big/\big[(2\omega)^2 e^{2i\omega t_s}\big]$
with $\omega$ from my §4.2 table and $t_s(a)$ linearly interpolated from Table VI
($t_s(0.692085)\approx0.9373$):

| n | $|E^{(O)}|$ from `qnmExF` | Oshita Table IV $j{=}0.6921$ | ratio |
|---|---|---|---|
|0|0.1345|0.135|0.996|
|1|0.5452|0.546|0.999|
|2|1.2568|1.26|0.998|
|3|2.2006|2.21|0.996|
|4|3.1141|3.13|0.995|
|5|3.2855|3.31|0.993|
|6|2.6639|2.69|0.990|
|7|1.9575|1.98|0.989|

(measured this audit, `probe_qnmexf_conv.py`; args also land within ~0.03–0.08 rad of
Table I $j=0.7$ args, spin difference expected.) Using a constant $t_s(0.7)$ instead
degrades $n=7$ to 7% error — **$t_s(a)$ interpolation matters** (Mathematica
`Interpolation[]` default = cubic Hermite spline through the Table VI points;
exact spline variant used for the thesis grid is **UNVERIFIED**, linear already
achieves ≲1%).

Stored $\nu$ for 0305 (`NuValues.csv`, same 595-row grid):
$\nu_{22n}=[-2.7213-0.4285i,\,-2.5857-0.4757i,\,-2.9549-0.7301i,\,-3.3071-0.8280i,\,
-3.6467-0.8676i,\,-3.9700-0.9028i,\,-4.3159-0.9572i,\,-4.6934-1.0047i]$.
These are the $-\nu-1$ counterparts of the conventional branch
(e.g. $-\nu_0-1 = 1.7213+0.4285i$) — the CF equation is invariant under
$\nu\to-\nu-1$, and `Binc/Bref` consume *both* $\nu$ and $-\nu-1$ explicitly, so
either labelling works if applied consistently. A Python port must pick one
convention and test $K_\nu$ $r$-independence (§11).

### 8.6 Modern reference on disk: BHPT `Teukolsky` paclet (Mathematica)

`D:\Adi ASUS PC Files\Documents\College\Research\Teukolsky\Kernel\MST\`
(`MST.m` 650 lines, `RenormalizedAngularMomentum.m` 236 lines; git checkout Sep 2022).
This is the BlackHolePerturbationToolkit Teukolsky package — **prefer it over
`KerrMSTNu.m` as the porting reference** for new code:
- `Amplitudes[s,l,m,q,ε,ν,λ,{wp,prec,acc}]` implements ST Eqs. 157/158 ($A^\pm$),
  165 ($K_\nu$, $r=0$ split sums), 167–170 ($B^{trans/inc/ref}$, $C^{trans}$) with
  **adaptive summation** ("summing until the result doesn't change") instead of fixed
  `nf=15`; $B^{ref}$ uses $e^{+i\pi\nu}$ (agreeing with `KerrMSTNu.m`, contradicting
  `NeededFunctions.nb`).
- `fn` via ratio continued fractions (up: $CF[-\alpha_{i-1}\gamma_i,\beta_i]/\alpha_{nf-1}$;
  down analogously) — $O(n_f)$ CF evaluations, not $O(n_f N_{frac})$.
- $\nu$ via `RenormalizedAngularMomentum`: monodromy method (arbitrary precision,
  $\cos2\pi\nu$ from confluent-Heun series $a_1,a_2$ recurrences) or series-coefficient
  (`nu_coeffs.h5`) + CF root-find $\beta_0+R_1+L_{-1}=0$ with the three cases
  $\nu$ real / $\nu=\tfrac12+i\nu_i$ / $\nu=i\nu_i$ according to $\cos2\pi\nu$.
  **This is the robust $\nu$ strategy to replicate** (§11.2) — naive root-finding
  at complex $\omega$ fails (§11.5, measured prototype failure).

---

## 9. Reference data verified from local PDFs

### 9.1 Oshita (2021) — `references/papers/On the ease of excitation….pdf` (25 pp., pymupdf text layer)

Table I (p.9), $l=m=2$:

| $j$ | $|E_{22n}|$, $n=0\ldots7$ | arg $E_{22n}$ |
|---|---|---|
|0.7|[0.136, 0.557, 1.29, 2.28, 3.26, 3.44, 2.77, 2.02]|[0.879, −1.31, 2.64, 0.155, −2.56, 0.825, −2.04, 1.49]|
|0.8|[0.164, 0.725, 1.80, 3.50, 6.01, 6.75, 4.72, 2.93]|[1.17, −0.917, −3.10, 0.885, −1.68, 1.70, −1.13, 2.62]|
|0.6921 (Table IV, p.12)|[0.135, 0.546, 1.26, 2.21, 3.13, 3.31, 2.69, 1.98]|— (magnitudes only)|

Also $n=8$: $|E_{228}|=1.48\ (j{=}0.7),\ 1.92\ (j{=}0.8)$ — nonzero, refuting the
thesis's "$n=8$ zero" claim (as local note 10 already established).

Table V (p.20) QNM frequencies are in $M=0.5$ units ($\omega_{\text{Oshita}}=2\omega_{M=1}$,
verified: $j{=}0.7,n{=}0$: $1.065200487-0.1615857463i \Rightarrow 0.532600-0.080793i$ =
my `qnm` $a=0.7$ value ✓; $n=8$: $0.8505188425-2.970291020i \Rightarrow
\boxed{0.4252594213-1.4851455100i}$ = ordinary-branch root §4.3 ✓).

### 9.2 Zhang–Berti (via Oshita Table VI, p.22) and the conversion factor

$E^{(ZBC)}_{22n}$ at $j=0.8$ (Zhang et al. column): $|E|=[0.28376,2.1452,9.9924,38.437]$,
arg $=[2.584,-0.02289,-2.696,0.8427]$ ($n=0\ldots3$). $t_s$ column (all $n$ at given $j$):
$j{=}0.3{:}0.146100,\ 0.4{:}0.262800,\ 0.5{:}0.424605,\ 0.6{:}0.649046,\ 0.7{:}0.962042,\
0.8{:}1.424616,\ 0.9{:}2.227500,\ 0.99{:}4.778240$ — exactly `aVals` in §8.4.

**Conversion verified numerically this audit** (`probe_conversion.py`, using my §4.2
$\omega$'s, $M=1$): for $j=0.7$ and $0.8$, $n=0\ldots3$,
$$\frac{E^{(ZBC)}}{E^{(O)}}=(2\omega)^2\,e^{\,2i\omega t_s}\quad\text{to }0.1\text{–}0.35\%$$
(table rounding). E.g. $j{=}0.8,n{=}0$: ratio/candidate $=0.9988+0.0010i$.
This is thesis Eq. 48 inverted with $a_s=2t_s$, **without** the "$i$" of Oshita's
printed Eq. E2 as extracted by pymupdf ($E^{(ZBC)}=ie^{-i\omega t_s}\omega^2E$ —
the text-layer extraction of E2 is ambiguous, likely a reciprocal/fraction
misread; **the equation image on p.19 should be visually checked before coding** —
flagged UNVERIFIED as typeset, VERIFIED as numeric relation above).
Thesis footnote 1 (p.18) admits its Eq. 48 "differs from Oshita's Eq. E2 by an
extra i factor and the sign in the exponent is flipped" — numerically, the thesis
form is the one matching Tables I+VI, so use §9.2's verified form and document it.
Units: formula as verified uses $M=1$ $\omega$ with $t_s$ numerals as printed.

Zhang & Berti (2013) themselves tabulate only $n\le3$ at $\chi=0.8$
(thesis §3.3; Oshita Table VI reproduces their values). No local ZB PDF was found
(search: no `*Zhang*` PDF under `~/astroproject`/`~/personal` outside venvs) —
**ZB Table I direct verification UNVERIFIED**; Table VI values above are the
verified chain.

### 9.3 Sasaki–Tagoshi / thesis equation map

Thesis Eqs. 26–34: MST In solution, $p_\nu^{in}$ hypergeometric series (Eqs. 28–29 =
ST Pin series), recurrence (30–31), $\nu$ CF condition (32), Coulomb form (33–35).
Eqs. 36–40: $B^{trans/inc/ref}$, $A^\pm_\nu$. Eqs. 41–43: $E^{(ZB)}=-A^{out}_T/(2i\omega\alpha)$,
$\alpha=i\,dA^{in}_T/d\omega$. Eqs. 44–47: phase factors $P^{trans/ref/inc}$ and
$E=B^{ref}P^{ref}/(P^{inc}2\omega)(dB^{inc}/d\omega)^{-1}$. Eq. 48: Oshita conversion (§9.2).
BHPT `Amplitudes` cites ST (157),(158),(165),(167)–(170) for the same objects —
equation numbering differs between ST versions; **code to the formulas, not the numbers**.

### 9.4 `pykerr 0.2.0` (bbh-simulation venv only) — splines, no excitation

`pykerr.qnmfreq(mass,spin,l,m,n)` (Hz, $M_\odot$), `qnmtau`, `pykerr.harmonics.kerr_alm(spin,l,m,n)`
(spline separation constant along the QNM branch). Measured: converts to my `qnm`
values exactly for $n\le7$ (e.g. $a=0.692085$: $f=17097.276$ Hz $\Rightarrow M\omega=0.529123$;
`kerr_alm` $=2.9245377196+0.1811537986i$ vs `qnm` $A=2.92453772+0.18115380i$ ✓).
**$n\ge8$ unavailable** (`Unable to synchronously open object (object '228' doesn't exist)` —
Berti-fit HDF5 stops at $n=7$ for $l=2$). No excitation factors. Useful only as an
independent $\omega/A$ cross-check for $n\le7$.

---

## 10. Other Python options (web, Oct–Dec 2026 searches)

| Option | What it is | Gives $E_{lmn}$? | Verdict |
|---|---|---|---|
| Stein `qnm` (BHPT listing) | Leaver CF $\omega,A,C$ (§3) | **No** (frequencies/mixing only) | Use for $\omega,\lambda$ input. BHPT web page claims "Cook–Zalutskiy spectral" — inaccurate vs the shipped Leaver code (UNVERIFIED page claim; code is authoritative). |
| BHPT `Teukolsky` (Mathematica paclet, §8.6) | MST radial solutions + amplitudes, monodromy $\nu$ | Amplitudes yes (not packaged as $E_{lmn}$) | Best porting reference; already on disk. |
| **`pybhpt`** (Nasipak, PyPI `pybhpt`, Python ≥3.12, GPL-3) | Python/Cython BHPT: `pybhpt.radial.RadialTeukolsky` (methods AUTO/HBL/TEUK/**GSN**/ASYMP; MST deprecated), `renormalized_angular_momentum*` (series + monodromy, complex $\omega$ accepted there), SWSH module | **No excitation-factor API found** in docs (fetched `pybhpt.radial` page in full); $\omega$ documented as `float` for `RadialTeukolsky` | Not installed in any local venv. Wheels: macOS/Linux PyPI; source build needs GSL/CMake/Cython. **UNVERIFIED** whether GSN/In–Up amplitudes at *complex* QNM $\omega$ can be extracted to form $E$ — a possible shortcut/pkg-validation path, not a drop-in. Do not base the plan on it without a spike test. |
| Lo–Sabani–Cardoso GSN code (`GeneralizedSasakiNakamura.jl`, Julia; PRD 111, 124002 (2025), arXiv:2504.00084) | Generalized Sasaki–Nakamura solver computing QNM frequencies **and excitation factors**, benchmarked vs Mathematica MST | Yes (in Julia) | Scientifically the modern alternative; **not Python**. Useful as an external validation target / fallback if a Julia runtime becomes acceptable (out of scope for "pure Python" deliverable). `pybhpt`'s GSN method derives from the same formalism. |
| Berti ringdown page Mathematica notebook (`Bq.nb`, linked from `pages.jh.edu/~eberti2/ringdown`) | Zhang–Berti excitation code | Yes (Mathematica) | **UNVERIFIED** (not downloaded/run) — candidate reference for $B^{inc}$ conventions; `KerrMSTNu.m` lineage likely overlaps. |
| `PezzLa/Excitation-Coefficients-Kerr` (GitHub) | Sasaki–Nakamura excitation-factor dataset | Data only | **UNVERIFIED** (not fetched) — possible spot-check data. |
| `scri` | — | — | Absent locally; superseded by `sxs` (§6). |

**`mpmath` vs `scipy.special` (measured):**
- `scipy.special.hyp2f1`: complex OK ($1.5,2,3,0.3{+}0.1i \to 1.3924725386+0.1902158057i$).
- `scipy.special.hyperu`: **real-only** — complex argument raises
  `TypeError: ufunc 'hyperu' not supported for the input types…` (both scipy 1.17/1.18, verified).
- `mpmath` (1.3.0, bbh-simulation venv): `hyperu(1.5,2,1+0.5i)`, `hyp2f1`, `gamma`, `rf`
  (Pochhammer) all work at 30–50 dps (values recorded in audit logs).
- **`E_{lmn}$ via $K_\nu$ needs no hypergeometric evaluation at all** (§8.1):
  only $\Gamma$, Pochhammer, $\sin$, $\exp$, $\log$ sums over $f_n^\nu$.
  Hypergeometric functions would only be needed to (a) validate radial solutions at
  finite $r$, or (b) implement the monodromy $\nu$ via BHPT's confluent-Heun series
  ($a_1,a_2$ recurrences — also $\Gamma$/Pochhammer-only). Use `mpmath` ≥40 dps for
  $\nu$/$B^{inc}$/derivative; use float64 `qnm` only for $\omega,A,C$ seeds.

---

## 11. Concrete plan: pure-Python $E_{lmn}$

### 11.1 Modules / functions to write (single new package, e.g. `src/mst.py`)

```python
# --- recurrence & continued fractions (mpmath, dps>=40) ---
def alpha_beta_gamma(nu, n, eps, kap, tau, lam, s, m): ...      # §8.1 formulas
def cf_backward(a_of_k, b_of_k, k_min, k_max):                   # Lentz or plain backward; test both
def R_ratio(nu, n, ...):  # f_n/f_{n-1} = -gamma_n/(beta_n + alpha_n*R_{n+1})
def L_ratio(nu, n, ...):  # f_n/f_{n+1} = -alpha_n/(beta_n + gamma_n*L_{n-1})
def nu_condition(nu, omega, lam, n0=-1):                         # beta + alpha*R + gamma*L  (+ crosscheck R*L-1)
def find_nu(omega, lam, a, s, m, seed): ...                      # §11.2 — NOT naive findroot
def fn_coeffs(nu, omega, lam, nf=25, Nfrac=60): ...              # BHPT ratio method; return dict/array f[-nf..nf], f0=1
# --- K_nu & amplitudes (BHPT Amplitudes, r=0 split) ---
def K_nu(nu, omega, lam, f, ...): ...                            # up/down Gamma/Pochhammer sums, adaptive truncation
def A_plus(...), A_minus(...), B_trans(...), B_inc(...), B_ref(...)
# --- physics driver ---
def lambda_of(omega, A_prev, a, s=-2, m=2):                      # qnm.angular.C_and_sep_const_closest -> A -2amw+(aw)^2
def excitation_ZB(a, n, omega, A, ...):                          # nu continuation, Binc/Bref, dBinc/dw (delta=1e-9, lam+nu recomputed at shifted w)
def excitation_oshita(a, n, ...):                                # Eq48: /[(2w)^2 exp(2i w t_s(a))], t_s spline from Table VI (§9.2)
def omega_A(a, n):                                               # qnm modes_cache n<=7; ordinary-branch direct solve for n=8 (§4.3)
```

Port `Amplitudes`/`fn` from BHPT `MST.m` (§8.6) rather than `KerrMSTNu.m`'s
fixed-`nf` loops, but cross-check formulas against `KerrMSTNu.m` +
thesis Eqs. 36–40 (they agree modulo $K_\nu$ $r$-parametrisation).

### 11.2 $\nu$ determination — the hard part (design constraint from measured failure)

A quick `mpmath.findroot` prototype (this audit, bbh-simulation venv, $a=0.8,n=0$,
$\omega,A$ from `qnm`, $\alpha\beta\gamma$+backward-CF ratios as in §8.1, dps=50)
**failed instructively**: from `nuappx` and several other seeds it converged to
spurious exact half-integer roots $\nu=1.0,\ 1.5,\ 0.5$ with $F(\nu)\approx0$ but
$\sum f_n\approx10^{-22}$, $B^{inc}\sim10^{12}$ — garbage $E\sim10^{-9}$.
(Grid scan: smallest $|F|$ on a 0.1-grid is $\sim0.25$ near $\nu\approx-0.7\mp0.7i$
equivalents; $\nu$ at complex $\omega$ lives near the $\mathrm{Re}\,\nu=\tfrac12$ /
$-\bar\nu-1$ structure, not near `nuappx`.) **Do not ship a direct-at-target-$\omega$
root finder.** Use continuation, as both thesis-era and BHPT codes do:

1. Start at small real $\omega_0$ (thesis: $\omega_{\rm line}(0)=0.01$) where
   $\nu\approx l$ + `nuappx` correction [package `nuappx[s,l,ω]`, §8.1 — **not** the
   scrambled notebook call], $\lambda(\omega_0)$ from `qnm.angular`.
2. March $\omega(t)=(1-t)\omega_0+t\,\omega_{\rm target}$, $t=0\to1$ in ≥100 steps
   (thesis used step 0.01), re-solving $\nu$ each step seeded by the previous $\nu$
   (Newton/secant on $F(\nu;\omega(t),\lambda(t))=0$, mpmath), tracking
   crosscheck $|R_{n_0}L_{n_0-1}-1|$ (package diagnostic).
3. Store branch label: either $\nu$ or $-\nu-1$ consistently (cf. stored grid §8.5);
   `Binc/Bref` need both, so labelling is internal.
4. Alternative (BHPT monodromy): compute $\cos2\pi\nu$ at *real* $\omega$, classify
   $\nu\in\{\text{real},\ \tfrac12+i\nu_i,\ i\nu_i\}$, then continue in complex
   $\omega$ as in (2). Implement only if continuation (2) proves fragile at $n\ge6$.

Prototype result to reuse: $\alpha\beta\gamma$ + backward ratios code (in temp
`proto_mst.py`) evaluated $F(\nu)$ correctly (analytic-continuation seeds above
$|F|\sim1$ at `nuappx`, $\to0$ at spurious roots) — the machinery works, the
*root selection* is the research task. Budget accordingly.

### 11.3 Per-mode pipeline (for each $a$, $n$)

1. $\omega,A,C$: `qnm` sequence for $n\le7$ (assert `cf_err<1e-8` from the stored
   sequence; cross-check `pykerr` where available). For $n=8$: ordinary-branch
   direct `NearbyRootFinder(n_inv=8, A_closest_to≈A_7-extrapolated)` seeded by
   $n$-extrapolation (or Oshita Table V ÷2), assert cf_err $<10^{-8}$ —
   **never** the `a_max=0.9` sequence value (§4.3).
2. $\lambda=A-2am\omega+(a\omega)^2$; shifted copies $\lambda(\omega+\delta)$ via
   `qnm.angular.C_and_sep_const_closest(A_prev,s,aω,m,20)` (verified:
   $a=0.8,n=0$, $\delta=10^{-4}$: $dA/d\omega\approx-2.714+0.079i$).
3. $\nu(\omega)$, $\nu(\omega+\delta)$ by §11.2 continuation (seed shifted from unshifted).
4. $f_n^\nu$, $f_n^{-\nu-1}$ with adaptive truncation: increase $nf$ until
   $|f_{\pm nf}|$ and the $K_\nu$/$A^\pm$ sums are stable to target tol
   (thesis Fig. 8 claims $10^{-15}$ by 15 iterations — **UNVERIFIED** regime;
   BHPT adaptive loops are the safe default). Test $K_\nu$ $r$-independence
   ($r=-1$ KerrMSTNu vs $r=0$ BHPT split).
5. $B^{inc},B^{ref}$ (§8.1/BHPT), phase factors $P^{inc},P^{ref}$ (thesis Eqs. 45–46;
   do not mix with BHPT `prefac*` normalisations — pick one convention end-to-end
   and validate against §11.4 tests, which pin the convention absolutely).
6. $E^{(ZB)}=B^{ref}P^{ref}/(P^{inc}\,2\omega\,(dB^{inc}/d\omega))$,
   $dB^{inc}/d\omega$ by real $\delta=10^{-9}$ (test $10^{-8},10^{-9},10^{-10}$ and
   $i10^{-9}$; mpmath dps≥40 makes $\delta=10^{-9}$ safe; float64 would be marginal).
   Sanity: $B^{inc}(\omega_{\rm QNM})\approx0$ relative to $B^{ref}$ scale.
7. $E^{(O)}=E^{(ZB)}/[(2\omega)^2e^{2i\omega t_s(a)}]$ with $t_s(a)$ = cubic spline
   through Table VI points (§9.2) — document $M=1$ units (verified §8.5/§9.2).

### 11.4 Validation tests (acceptance criteria, in order)

1. **$\nu$**: reproduce stored grid branch (§8.5) at $a=0.692085$, $n=0\ldots7$
   (up to $\nu\leftrightarrow-\nu-1$), $|F(\nu)|<10^{-10}$ (mpmath units), crosscheck
   $|RL-1|<10^{-8}$.
2. **ZB calibration**: $a=0.8$, $n=0\ldots3$: $E^{(ZB)}$ vs Table VI
   $|E|=[0.28376,2.1452,9.9924,38.437]$, arg $=[2.584,-0.02289,-2.696,0.8427]$,
   target ≲1–2% (table rounding is 3–4 sig figs; thesis claimed agreement).
   (Thesis §3.3 calibration point.)
3. **Oshita Table I**: $a=0.7$, $n=0\ldots7$ magnitudes **and** args (§9.1), args
   modulo $2\pi$, target ≲2% mag / ≲0.05 rad (cf. §8.5 achieved 0.4–1.1% from
   Mathematica grid); $a=0.8$, $n=0\ldots7$ likewise.
4. **Oshita Table IV**: $a=0.692085$, $n=0\ldots7$ magnitudes
   $[0.135,0.546,1.26,2.21,3.13,3.31,2.69,1.98]$ — the actual 0305 deliverable.
5. **Convergence**: $E$ stable under $nf\uparrow$, $N_{frac}=25/40/60/80$,
   $\delta\omega\times10^{\pm1}$ (real & imaginary), $K_\nu$ $r=-1$ vs $0$,
   continuation step halving. Report all drifts; fail loudly if $>1\%$.
6. **$\omega$($n{=}8$ ordinary)**: only after 1–5 pass for $n\le7$; compare
   $E^{(O)}_{228}$ at $j=0.7,0.8$ to Table I $1.48,1.92$ (magnitudes).

### 11.5 Risks

- **$\nu$ branch/root selection at complex $\omega$** — highest risk (§11.2 measured).
  Mitigation: continuation + BHPT monodromy fallback; never accept a root without
  $|F|$, crosscheck, and $f_n$-decay diagnostics.
- **High-$n$ convergence/cancellation**: $f_n$ and $K_\nu$ down-sums
  ($(-n)!$/${}_2F_1$-Pochhammer ratios for $n\to-\infty$) can cancel catastrophically
  in float64; mpmath 40–60 dps + adaptive truncation (BHPT) required. $n=7$ at
  $a=0.8$ ($|\mathrm{Im}\,\omega|\approx1.16$) and ordinary $n=8$ are the stress cases.
- **Algebraically-special $n=8$** (§4.3): wrong-branch $\omega$ ⇒ wrong everything,
  silently. Guard: cf_err assert + $A$-smoothness in $n$ + $\omega$ ladder smoothness.
- **Branch conventions**: principal $\log\epsilon$ ($\epsilon=2\omega$ complex),
  $(2\epsilon\kappa)^{s-\nu-r}$, $e^{\pm i\pi\nu}$ signs (package vs notebook
  discrepancy §8.4 — BHPT agreed with package), $\sin\pi(\nu\pm\cdots)$ denominators
  near $\nu$ half-integers. Mitigation: single convention + tests 2–3 pin it;
  any sign flip shows up as arg errors $\sim\pi$ or mag errors $\gg2\%$.
- **Units traps**: KerrLeaverNu $M=2$ (§8.3), Oshita Tables V/VI $M=0.5$ (§9.1),
  `qnm` $M=1$, $t_s$ numerals (§9.2). Mitigation: convert once at I/O boundaries,
  assert $\omega_{220}(a{=}0.8)=0.5860169749-0.0756295524i$ in tests.
- **$t_s(a)$ interpolation**: thesis spline variant unknown (**UNVERIFIED**);
  sensitivity measured (§8.5: const-$t_s$ ⇒ 7% error at $n=7$). Use monotone/cubic
  spline through Table VI and report sensitivity; note $t_s$ only affects
  $E^{(O)}$ phase/magnitude via $e^{2i\omega t_s}$ — $E^{(ZB)}$ is convention-free
  and should be the primary archived output alongside $E^{(O)}$.

---

## 12. Recommended canonical environment (exact commands)

**Canonical: WSL Ubuntu + Python 3.12.3 + a fresh dedicated venv with pinned
versions** (mirrors the verified `ringdown-review` stack, plus `mpmath` which that
venv lacks). Do not build on `C:\Python314` (3.14) until a throwaway-venv import
test passes (UNVERIFIED, §2.2), and do not mutate the existing thesis venvs.

```bash
# in WSL Ubuntu (PowerShell: wsl -d Ubuntu)
python3 --version            # expect Python 3.12.3
cd ~/astroproject            # or the new project checkout root
python3 -m venv ringdown-mst/.venv
source ringdown-mst/.venv/bin/activate
pip install --upgrade pip
pip install \
  "numpy==2.5.5" "scipy==1.18.1" "numba==0.68.1" \
  "qnm==0.4.4" "mpmath==1.3.0" \
  "sxs==2026.0.8" "h5py==3.16.0" \
  "matplotlib==3.11.2" "pandas==3.1.2" "pymupdf==2.2"
# optional cross-check only (bbh-simulation venv already has it; NOT needed for MST):
# pip install "pykerr==0.2.0"
```

Immediately after creation, run the §3.1 smoke recipe (monkeypatch + $n=0$ at
$a=0.692085$ ⇒ `0.5291226055-0.0810868855j`) before any production runs.
Short-term (no new venv): `~/google-antigravity/bbh-simulation/.venv` already has
`mpmath+pykerr+sympy+qnm+sxs` and reproduces $n\le7$ identically (verified) — suitable
for prototyping §11, with the caveat that its scipy is 1.17.0 (n=8 sequence differs,
§4.3 — another reason to pin and assert cf_err).

---

## 13. Inventory of files read (audit trail)

| Path | What / verdict |
|---|---|
| `~/personal/bbh-ringdown/utils/mst_solver.py`, `03_mst_excitation_factors.py`, `utils/qnm_wrapper.py`, `config.py` (+ md5-identical copies in `~/astroproject/reproduce/code/bbh-ringdown/`) | Tabulated-only MST stub; §7.1. Ran tabulated + MST-backend paths. |
| `~/personal/sourcefactors/src/python/01_extract_coefficients.py`, `03_analyze_results.py`; `…/src/mathematica/02_generate_theory_grid.m` | Fitting only; grid generator fully commented + wrong (§7.2). |
| `~/astroproject/reproduce/code/bbh-simulation/ringdown_analysis.py`, `excitation-factors.py` | Fitted-$C$ "excitation", not $E$ (§7.3). |
| `~/astroproject/ringdown-review/scripts/timedomain_ringdown.py`, `thesis_text.txt` | `a=0.0` ground truth (§5.1); thesis Eqs. 24–49 (§9.3). |
| `~/astroproject/ringdown-review/notes/05-…, 10-Thesis Review Findings.md` | $n=8$ claim audited in §4.3; $n=4$ $a=0$ row flagged §5.1. |
| `…/references/papers/On the ease of excitation….pdf` | Tables I/IV/V/VI, Eq. E2, p.5 δω footnote (§9). |
| `D:\Personal\Projects\SourceFactors\MathematicaNB\KerrMSTNu.m`, `KerrLeaverNu.m`, `NeededFunctions.nb`, `SourceFactorsOptimized.nb`, `ExcitationFactors.nb` (grep), `qnmExF.csv`, `NuValues.csv`, `NuSeedValues.csv`, `Values/{All_Spins,only_amplitudes,only_phases}.txt` | §8. `ExcitationFactors.nb` (701 kB) grep-only — driver duplicating §8.4 patterns (UNVERIFIED beyond grep hits). |
| `D:\…\College\Research\MathematicaNB\KerrMST.m`, `KerrLeaver.m`, `KerrMSTNu.m` (College) | Older variants; diffs in §8. |
| `D:\…\College\Research\Teukolsky\Kernel\MST\{MST.m,RenormalizedAngularMomentum.m}` | BHPT paclet; §8.6 porting reference. |
| `D:\Personal\Projects\SourceFactors\{SourceFactors,ExcitationFactors}.ipynb` | NR-fitting notebooks; no MST (§7, cell-dumped). |
| `qnm` package source (both venvs): `__init__.py`, `cached.py`, `spinsequence.py`, `nearby.py`, `angular.py`, `schwarzschild/tabulated.py` | API/conventions §3–4. |
| `pykerr` (`harmonics.py`, `qnmfreq`) in bbh-simulation venv | §9.4 splines; $n\le7$ only. |

**UNVERIFIED items (explicit list):** qnm import on CPython 3.14; `qnm.download_data()`
cache branch for $n=8$; BHPT web-page "Cook–Zalutskiy" description; Oshita Eq. E2
typeset form (p.19 image); Zhang–Berti Table I direct (no local PDF); `pybhpt`
complex-$\omega$ GSN amplitude extraction; Berti `Bq.nb` notebook; `PezzLa` dataset;
thesis Fig. 8 "$f_n\to10^{-15}$ at 15 iterations" regime; exact Mathematica
`Interpolation` spline variant for $t_s(a)$; `ExcitationFactors.nb` full driver
(grep only); contents of pre-existing `results/mst/*.pkl` artifacts.

---

*End of report. Companion measured outputs (probe scripts) were kept in the temp
audit directory only, per "do not edit any other project files"; re-running §3.1/§4
recipes in the §12 environment reproduces every number above.*
