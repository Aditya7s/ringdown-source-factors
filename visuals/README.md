# Ringdown visuals — SXS:BBH:0305 and Sharma thesis (UT Austin, Dec 2022)

Animations and figures built **only** from the stage-1 reproduction outputs already in
this project. No fits were recomputed; every number annotated on screen is read from
`data/sxs/h0305.npz`, `reproduction/01_thesis_python_mathematica/results/tables/*.csv`,
`.../results/fit_summary.json`, or
`.../mathematica/results/excitation_factors_mathematica.csv` (plus the two `qnm`-generated
caches under `visuals/data/`, documented below).

**Conventions (all visuals).** Geometric units $G=c=1$. Times are in units of the
*total* (ADM) mass $M=1$ unless labelled $M_f$ (remnant mass,
$M_f = 0.9520329\,M$, $\chi_f = a = 0.6920852$ for SXS:BBH:0305). Time is aligned so
$t=0$ is the peak of $|h_{22}|$ ($t_{\rm peak}=3692.6469\,M$). QNM time dependence is
$e^{-i\omega_n t}$ with ${\rm Im}\,\omega_n<0$ and damping time
$\tau_n=-1/{\rm Im}\,\omega_n$. The ringdown model is the thesis Eq. 20/23 form
$h_N(t)=\sum_{n=0}^{N} C_n\,e^{-i\omega_n(t-t_0)}$, scored by the Eq. 21 mismatch
$\mathcal{M}=1-|\langle h_{\rm NR}|h_N\rangle|$ over the fit window.

**Style (all visuals).** One dark ink-navy theme, Okabe–Ito colourblind-safe categorical
palette, DejaVu Sans ≥ 11 pt at final size, claim-stating titles, units on every axis,
and the source caption *"Data: SXS:BBH:0305 Lev6 (SXS v3.0.0); fits: stage-1 reproduction"*.
GIFs are 1000×620 px, 7–8 fps (125–140 ms/frame), < 2 MB each. QA stills for every
animation type are in `visuals/frames/` (first/middle/last) and were inspected frame by
frame; text collisions found in QA were fixed and re-rendered.

| # | File | Format | Frames | Concept in one line |
|---|------|--------|--------|---------------------|
| 1 | `inspiral_merger_ringdown.gif` | GIF, 1.16 MB | 44 @ 8 fps | The full (2,2) story: chirp → merger → ringdown locks onto $\omega_{220}$ |
| 2 | `overtone_superposition.gif` | GIF, 0.76 MB | 24 @ 7 fps | Adding overtones at $t_0{=}+20M$: huge cancelling amplitudes, only the full $N{=}7$ sum works |
| 3 | `mismatch_start_time.gif` | GIF, 1.98 MB | 36 @ 8 fps | Early fits need overtones; late fits the fundamental alone suffices |
| 4 | `excitation_source_factorization.gif` | GIF, 0.89 MB | 24 @ 7 fps | $C=E\times T$: the overtone hierarchy is mostly the universal Kerr factor $E$ |
| 5 | `qnm_spectrum_vs_spin.gif` | GIF, 1.17 MB | 36 @ 8 fps | $\omega_{22n}(a)$ as spin rises 0 → 0.9: frequencies rise, damping times stretch |
| 6 | `teukolsky_potential.png` | PNG (200 dpi), 0.39 MB | static | Light-ring barrier: QNMs as leakage from the photon-orbit potential peak |

**Priority/cuts statement.** All six requested visuals are delivered (1–5 animated,
6 static as permitted). Nothing was cut; the only fallbacks are documented in
§2 (fixed-coefficient partial sums vs refits) and §6 (scalar-analogue barrier vs the
$s=-2$ Eq. 15 potential in Boyer–Lindquist $r$).

---

## 1. `inspiral_merger_ringdown.gif` — the story animation

**Teaches:** what inspiral, merger and ringdown actually look like in one waveform,
and *why* the late waveform is a single damped sinusoid at the Kerr $(2,2,0)$ frequency.

**Physics.** Top panel: $|h_{22}|$ over the whole simulation ($t-t_{\rm peak}\in[-3660,+150]M$;
15 orbits are compressed into the slow rise at left — note the vertical time scale).
Bottom-left: ${\rm Re}\,h_{22}$ with the $\pm|h_{22}|$ envelope on a zoomed window.
Bottom-right: instantaneous frequency $\omega_{\rm inst}=-d\arg h_{22}/dt$ (SXS
convention $h_{22}\sim|h|e^{i\phi}$, $\phi$ decreasing), smoothed after resampling to a
uniform 0.5$M$ grid. It rises from $\approx0.07/M$ at $t=-500M$ through $0.22/M$ at
$t=-20M$ and $0.36/M$ at the peak, then settles onto the dashed line
${\rm Re}\,\omega_{220}=0.5558/M$ (total-mass units; $M_f\omega_{220}=0.5291-0.0811i$,
$\tau_{220}=12.33\,M_f=11.74\,M$). Peak $|h_{22}|=0.389$ at $t=0$ (red dashed).

**Frame by frame.** The yellow cursor sweeps $t-t_{\rm peak}$ with a piecewise time
warp (slow through the merger/ringdown so the oscillations are visible). The phase
banner switches INSPIRAL → MERGER ($|t|\lesssim20M$) → RINGDOWN. The frequency trace
is only drawn for $t\ge-600M$ and stops at $t=+58M$, beyond which $|h_{22}|$ reaches
the NR noise floor and $\omega_{\rm inst}$ is meaningless — that truncation is labelled
on screen.

**Data:** `data/sxs/h0305.npz`; $\omega_{220}$ from `qnm_omegas_0305.csv`.
**Script:** `scripts/inspiral_merger_ringdown.py`.

## 2. `overtone_superposition.gif` — cumulative overtone fit at $t_0=+20M$

**Teaches:** the thesis's central, uncomfortable fact — at early start times the
overtone amplitudes are enormous and cancel almost exactly.

**Physics / important subtlety.** The curve shown is the *partial sum of the joint
$N=7$ fit* at $t_0=+20M$: coefficients $C_n$ from `coeffs_0305.csv` (t0=20 rows) are
held **fixed** while tones are added one at a time,
$h_N=\sum_{0}^{N}C_n e^{-i\omega_n(t-t_0)}$. A truncated sum of a joint fit is **not**
the refit at that $N$ — and here the distinction is dramatic:
$|C_n|=(0.18,\,0.07,\,0.51,\,2.52,\,6.26,\,7.84,\,4.82,\,1.18)$ at $t_0=20M$ with
$\tau_n=(11.74,\,3.88,\,2.30,\,1.62,\,1.26,\,1.03,\,0.86,\,0.74)M$, so intermediate
partial sums overshoot the NR data by factors of $\sim$20 (max $|h_N|=3.15$ at $N=5$,
off-scale in the main panel and flagged in the annotation) before collapsing onto NR
at $N=7$. The annotation box therefore shows **both** numbers per frame: the
partial-sum mismatch (Eq. 21 over $[20,90]M$: $2.90{\times}10^{-3},\,1.00{\times}10^{-2},
\,2.56{\times}10^{-1},\,1.02,\,0.53,\,1.23,\,0.24,\,3.07{\times}10^{-6}$ for $N=0\ldots7$)
and, for comparison, the stage-1 *refit-at-each-$N$* mismatch from
`mismatch_scan.csv` interpolated to $t_0=20M$ (monotone $7.2{\times}10^{-4}\to3.1{\times}10^{-6}$).
Do not read the intermediate partial sums as "the $N$-tone model" — that is exactly the
misreading this figure guards against. The end frame is the thesis Fig. 3 analogue
($N=7$, mismatch $3.07{\times}10^{-6}$).

**Frame by frame.** Each overtone gets 3 frames (newest tone dashed, fading in);
the red curve is always the current partial sum. Bottom-left: tone envelopes
$|C_n|e^{-(t-t_0)/\tau_n}$ on a log scale — watch the $n\ge3$ tones die within a few
$M$ ($\tau_7=0.74M<1M$). Bottom-right: $|{\rm NR}-h_N|$ residual; note the floor at
$\sim10^{-4}$ is the NR waveform's own level, not the fit.

**Data:** `coeffs_0305.csv` (t0=20), `qnm_omegas_0305.csv`, `mismatch_scan.csv`,
`data/sxs/h0305.npz`. **Script:** `scripts/overtone_superposition.py`.

## 3. `mismatch_start_time.gif` — mismatch vs start time

**Teaches:** *when* overtones are needed. A fit started at the peak ($t_0\approx0$)
with only the fundamental misses at the $\mathcal{M}\approx0.18$ level; eight tones
reach $6.7{\times}10^{-7}$. Started $\gtrsim20M$ later, the overtones have decayed,
the curves merge, and the fundamental suffices.

**Physics.** Each curve is the stage-1 scan $\mathcal{M}(t_0,N)$: at every $(t_0,N)$
the amplitudes $C_n$ were refit by linear least squares over $[t_0,+90M]$ with
$\omega_n$ fixed at the remnant-spin ($a=0.6921$) QNM values (thesis Eq. 21). The gold
star is the scan minimum: $N=7$, $t_0=-0.71M$, $\mathcal{M}=6.63{\times}10^{-7}$
(`fit_summary.json`). The rising branch at $t_0\gtrsim30M$ (all curves converge to
$\sim10^{-3}$) is the NR noise floor on a shortening tail — not new physics, and the
side panel says so.

**Frame by frame.** Frames 0–15 draw the $N=0\ldots7$ curves in one by one
(left-to-right reveal). Frames 16–35 sweep a $t_0$ cursor across the full range,
marking every curve and reading out $\mathcal{M}$ for $N=0,3,7$ at the cursor in the
side panel. Dashed gold line: $t_0=0$ (peak), where the thesis's headline fits live.

**Data:** `mismatch_scan.csv` (50 start times × $N=0\ldots7$). **Script:**
`scripts/mismatch_start_time.py`.

## 4. `excitation_source_factorization.gif` — $C = E\times T$ (thesis Eq. 24)

**Teaches:** the thesis punchline. The fitted amplitude of each overtone factorises
(following Oshita et al.) as $C_{22n}=E_{22n}\times T_{22n}$, where the excitation
factor $E_{22n}$ depends **only** on the remnant Kerr black hole (computable from
Leaver/MST scattering theory — "how well Kerr *can* ring at this tone"), and the source
factor $T_{22n}$ encodes how this particular plunge/merger populated the tones.

**Numbers (all normalised to $n=0$, $a=0.6921$).**
$|C_n|/|C_0|$ from the $t_0=0$ joint $N=7$ fit:
$(1,\,4.38,\,11.90,\,24.17,\,34.62,\,30.63,\,14.69,\,2.96)$, peaking at $n=4$.
$|E_n|/|E_0|$ (MST, Oshita normalisation, `EO` columns of
`excitation_factors_mathematica.csv`): $(1,\,4.06,\,9.37,\,16.44,\,23.30,\,24.62,\,20.00,\,14.72)$.
$|T_n|/|T_0|=(|C_n|/|E_n|)/(|C_0|/|E_0|)$:
$(1.00,\,1.08,\,1.27,\,1.47,\,1.49,\,1.24,\,0.73,\,0.20)$ — flat to within $\pm50\%$
through $n=5$, then dropping. Hence the $\times35$ rise-and-fall of $|C_n|$ is mostly
the universal rise-and-fall of $|E_n|$; the merger-specific remainder $T_n$ is order
unity. (Cross-check: the project's `source_factor_ratios_bbh0305.csv` tabulates
Oshita's Table-IV $T$ ratios $(1.00,1.071,1.243,1.442,1.456,1.215,0.723,0.204)$ —
within $\sim2\%$ of the values computed here from the Mathematica $E_O$ columns;
the small differences are normalisation/rounding in the tabulated source.)

**Frame by frame.** Bars build overtone by overtone (orange $C$, blue $E$, green $T$;
log $y$). Arrows appear only once their bars exist: "$T$: $1.00\to1.49$ by $n=4$",
"$T$ drops to 0.20 at $n=7$", "$C$ peaks at $n=4$ ($\times34.6$)". The side panel
carries the definitions; the readout tracks the $T$ range revealed so far.

**Data:** `coeffs_0305.csv` (t0=0), `excitation_factors_mathematica.csv` ($a=0.6921$ rows).
**Script:** `scripts/excitation_source_factorization.py`.

## 5. `qnm_spectrum_vs_spin.gif` — $\omega_{22n}(a)$ in the complex plane

**Teaches:** how the entire $(2,2)$ spectrum moves with remnant spin — the backdrop
against which the single-$a$ fits above live. At $a=0$ all overtones share
${\rm Re}\,M_f\omega\approx0.35$–$0.37$ and differ only in damping; spin splits the
frequencies upward and stretches the damping times ($\tau_0$: $11.2\,M_f$ at $a=0$
→ $15.4\,M_f$ at $a=0.9$; $\tau_7$: $0.59\to1.07\,M_f$).

**Physics / data provenance.** Left: $M_f\omega_{22n}(a)$ (damping plotted upward as
$-{\rm Im}\,M_f\omega$, so the physical half-plane ${\rm Im}\,\omega<0$). Right:
$\tau_n(a)=-1/{\rm Im}\,M_f\omega_{22n}$ in units of $M_f$. Gold markers: BBH:0305
remnant $a=0.6921$ (★, $M_f\omega_{220}=0.529-0.081i$, $\tau_0=12.33\,M_f$) and $a=0.8$
(◆, $M_f\omega_{220}=0.586-0.076i$). Values come from Stein's `qnm` 0.4.4
(`modes_cache(s=-2,l=2,m=2,n)`), cached in `data/qnm_omega_22n_vs_spin.csv`
($a=0,0.025,\ldots,0.9$ plus the exact $0.6920852$/$0.8$ rows, 304 rows) by
`scripts/generate_qnm_cache_wsl.py` in the WSL venv; the animation linearly
interpolates in $a$ between cache spins. Validation: the $a=0.6921$, $n=0$ cache value
reproduces `qnm_omegas_0305.csv` exactly. Note the $n=5$ branch bends toward the
$n=6,7$ branches for $a\gtrsim0.85$ (a real feature of the high-spin overtone spectrum
as returned by `qnm`); curves are plotted as computed.

**Frame by frame.** 36 frames sweep $a=0\to0.9$; faint full-spin trails give context,
bright trails show the path already taken, dots mark the current spectrum, and the
readout prints $M_f\omega_{220}$, $\tau_0$, $\tau_7$ at the current spin.

**Script:** `scripts/qnm_spectrum_vs_spin.py` (plain numpy/matplotlib; reads the cache).

## 6. `teukolsky_potential.png` — the light-ring barrier (static)

**Teaches:** the physical picture behind QNMs — perturbations are trapped at the
unstable photon orbit (light ring) and leak away both to infinity and down the horizon;
the leak rates are the ${\rm Im}\,\omega_n$.

**What is plotted, precisely.** Left: the tortoise-coordinate barrier $V_*(r)$ for
$(l,m)=(2,2)$ *scalar* ($s=0$) waves on Kerr, obtained by transforming
$\Delta\frac{d}{dr}(\Delta\frac{dR}{dr})+[K^2-\Delta\lambda]R=0$,
$K=(r^2+a^2)\omega-am$, with $dr_*/dr=(r^2+a^2)/\Delta$ and $u=\sqrt{r^2+a^2}\,R$.
The closed form in the script was verified symbolically: at $a=0$, $\lambda=6$ it
reduces exactly to the known Schwarzschild scalar potential
$\frac{\Delta}{r^4}(6+\frac{2}{r})$. Each curve is evaluated at that spin's scalar
fundamental (${\rm Re}\,\omega_{\rm scal}$, `data/qnm_scalar_fundamental.csv`, `qnm` $s=0$):
peaks $V_*\approx0.25$ at $r\approx2.95M_f$ ($a=0$), $0.49$ at $2.27M_f$ ($a=0.6921$),
$0.68$ at $1.88M_f$ ($a=0.9$). The dashed white curve is the exact $a=0$ gravitational
Regge–Wheeler potential $\frac{\Delta}{r^4}(6-\frac{6}{r})$ (peak $0.151$ at
$r\approx3.28M_f$), included so the $s=-2$ height scale is visible. Gold dotted line:
$({\rm Re}\,M_f\omega_{220})^2=0.280$, the gravitational fundamental's level — note the
$l=2$ barrier peaks sit *above* it, as expected for low-$l$ WKB (the peak-frequency
rule improves at large $l$). Verticals for $a=0.6921$ (prograde, $M_f=1$):
$r_+=1+\sqrt{1-a^2}=1.722$, $r_{\rm ph}=2[1+\cos(\tfrac23\arccos(-a))]=2.028$,
$r_{\rm ISCO}=3.429$ (Bardeen). Right: the exact equatorial photon radial function
$\tilde R(r;b)/E^2=(r^2+a^2-ab)^2-\Delta(b-a)^2$ at the critical impact parameter
$b_c=3.58\,M_f$; its double root $\tilde R=\tilde R'=0$ at $r_{\rm ph}$ *is* the unstable
circular photon orbit (formula cross-checked by numerically solving
$\tilde R=\tilde R'=0$).

**Caveat (stated on the figure).** The thesis Eqs. (14)–(15) write the $s=-2$ Teukolsky
potential $V(r)$ in Boyer–Lindquist $r$ at the complex $\omega_{220}$; that object is
complex and depends on the radial-function convention, and a first transcription of it
does **not** reproduce the $a=0$ Regge–Wheeler limit, so it is not plotted. The $s=0$
tortoise barrier shown is the sanctioned equivalent-barrier picture: spin-weight terms
change the height, not the light-ring peak location or the leakage interpretation.

**Data:** `data/qnm_scalar_fundamental.csv` (`scripts/generate_scalar_cache_wsl.py`),
`qnm_omegas_0305.csv`. **Script:** `scripts/teukolsky_potential.py`.

---

## Regenerating

Environments used: **Windows** `C:\Python314\python.exe` (numpy 2.x, scipy, matplotlib
3.11, Pillow 12 — GIF export via Pillow, no ffmpeg needed) for visuals 1–6;
**WSL venv** `/home/adi/google-antigravity/bbh-simulation/.venv/bin/python`
(matplotlib 3.10, `qnm` 0.4.4, Pillow) only to (re)generate the two `qnm` caches.

```powershell
# from ringdown-source-factors/
C:\Python314\python.exe visuals\scripts\inspiral_merger_ringdown.py
C:\Python314\python.exe visuals\scripts\overtone_superposition.py
C:\Python314\python.exe visuals\scripts\mismatch_start_time.py
C:\Python314\python.exe visuals\scripts\excitation_source_factorization.py
C:\Python314\python.exe visuals\scripts\qnm_spectrum_vs_spin.py     # reads visuals/data/qnm_omega_22n_vs_spin.csv
C:\Python314\python.exe visuals\scripts\teukolsky_potential.py      # reads visuals/data/qnm_scalar_fundamental.csv
```

```bash
# only if the qnm caches must be regenerated (WSL venv with qnm):
/home/adi/google-antigravity/bbh-simulation/.venv/bin/python visuals/scripts/generate_qnm_cache_wsl.py
/home/adi/google-antigravity/bbh-simulation/.venv/bin/python visuals/scripts/generate_scalar_cache_wsl.py
# (invoke via: wsl -d Ubuntu -- bash -lc "<venv python> /mnt/c/.../visuals/scripts/<script>")
```

Each animation script also writes its QA stills to `visuals/frames/<stem>_f##.png`.
Shared style/data loaders live in `scripts/_ringdown_style.py` (dark theme, palette,
mismatch Eq. 21, stage-1 loaders). Nothing outside `visuals/` was modified.
