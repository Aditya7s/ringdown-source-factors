# P1 · Mitman et al. (2022/23) + Bucciotti et al. (2024) — quadratic mode in (4,4)

**Status: PARTIAL.** The core Mitman claims reproduce quantitatively on
SXS:BBH:0305 at the late start time $t_0=20M$ (coupling ratio, phase,
peak-referenced $|A_{\rm quad}/A_{440}|\approx4.8$, mismatch improvement),
but the exact $\sim$100$\times$ mismatch factor and absolute mismatch
levels of Mitman et al. Fig. 3 do not: with an equal-parameter Mitman-like
comparison we get $23.7\times$ at $t_0=20M$, and the task-specified
two-term comparison (440+441 vs 440+quad) gives only $4.5\times$.
We also omit spheroidal–spherical mixing (see Limitations), which
Mitman et al. include. Details and numbers below; every number quoted
from the papers was extracted from the local PDFs with PyMuPDF
(WSL `ringdown-review` venv) — page refs are PDF/journal pages of the
arXiv versions on disk.

## Citations

- K. Mitman, M. Lagos, L. C. Stein, S. Ma, L. Hui, Y. Chen et al.,
  "Nonlinearities in Black Hole Ringdowns", arXiv:2208.07380,
  *Phys. Rev. Lett.* **130**, 081402 (2023).
  Local PDF: `references/papers/2208.07380_Nonlinearities_in_Black_Hole_Ringdowns.pdf` (8 pp.).
- B. Bucciotti, L. Juliano, A. Kuntz & E. Trincherini,
  "Quadratic Quasi-Normal Modes of a Schwarzschild Black Hole",
  arXiv:2405.06012, *Phys. Rev. D* **110**, 104048 (2024).
  Local PDF: `references/papers/2405.06012_Quadratic_Quasi-Normal_Modes_of_a_Schwarzschild_Black_Hole.pdf` (7 pp.).
- Companion: "Amplitudes and Polarizations of Quadratic Quasi-Normal
  Modes for a Schwarzschild Black Hole", arXiv:2406.14611,
  *JHEP* **09** (2024) 119.
  Local PDF: `references/papers/2406.14611_Amplitudes_and_Polarizations_of_Quadratic_Quasi-Normal_Modes_for_a_Schwarzschild_Black_Hole.pdf` (34 pp.).

## What Mitman et al. did

Second-order perturbation theory predicts damped sinusoids at sum
frequencies $\omega=\omega_a+\omega_b$ (their Eq. 2, p. 2). For the
$(4,4)$ harmonic the dominant quadratic QNM is
$(2,2,0)\times(2,2,0)$ at $\omega_{\rm quad}=2\omega_{220}$; it
"outlives" the linear fundamental's first overtone in decay ordering:
faster than $(4,4,0)$, slower than $(4,4,1)$ "regardless of BH spin"
(p. 2). They fit 17 SXS simulations ($q\in[1,8]$; $\chi_f\approx0.5$ and
$0.7$ families, plus SXS:BBH:0305, $q=1.22$, $\chi_f=0.69$ — Table I, p. 3;
waveforms CCE-extracted and mapped to the super-rest frame) with
fixed GR frequencies and free complex amplitudes, window
$u\in[u_0,u_f=100M]$:

- $(2,2)$: linear $N=1$ model [(220)+(221)] (pp. 2–3).
- $(4,4)$ linear (their Eq. 4, $N=2$): (4,4,0)+(4,4,1)+(4,4,2).
- $(4,4)$ quadratic (their Eq. 5): (4,4,0)+(4,4,1) $+$ quad$(220\times220)$.

The two $(4,4)$ models have the **same number of free parameters**
(p. 3). Linear amplitudes have spheroidal–spherical mixing coefficients
factored out (via `qnm`, their Eq. 6 of ref. [17]); the quadratic
amplitude absorbs the nonlinear angular structure (p. 3). Amplitudes
are referenced to $u_{\rm peak}$ ("peak amplitudes", Eq. 4).

Key quantitative claims (all extracted from the PDF):

| Claim | Value | Source |
|---|---|---|
| $A_{\rm quad}/(A_{220})^2$ across 17 sims | **0.20 to 0.15** (their wording) for $u_0\in[15,30]M$ | p. 3, Fig. 1 (p. 2) |
| Phase of $A_{\rm quad}/A_{220}^2$ | always **within 0.4 rad of 0**, $u_0\in[15,30]M$ | p. 3, footnote 4 |
| $A_{\rm quad}$ vs linear $A_{440}$ | "comparable to or larger (by a factor of $\sim$4 in cases with $q\approx1$)" at the peak; abstract: "comparable to or even larger than that of the linear (4,4) mode" | p. 4; abstract p. 1 |
| Mismatch improvement, SXS:BBH:0305 | "**about 2 orders of magnitude** better in the quadratic model" at $u_0\approx20M$ (also abstract: "up to 2 orders of magnitude") | pp. 4–5, Fig. 3 (p. 5); residual $\sim$10$\times$ better at $u_0=20M$, Fig. 2 (p. 4) |
| Decay rates at $\chi_f=0.7$ | ${\rm Im}[M\omega_{\rm quad}]=-0.16$, ${\rm Im}[M\omega_{440}]=-0.08$ (and ${\rm Im}[M\omega_{441}]=-0.25$, footnote 5) — quad still $>$ linear 440 beyond $10M$ after peak for equal mass | p. 4 |
| Amplitude stability | $A_{440}$ extremely stable for $u_0\gtrsim10M$; $A_{\rm quad}$ varies $\sim$20% over $u_0\in[15,30]M$ vs $\sim$90% for $A_{441}$; use $u_0\ge15M$ | p. 5, Fig. 3 bottom |
| Frequency check | free-third-frequency scan at $u_0=20M$ "clearly prefers" $2\omega_{220}$ over $\omega_{442}$ | p. 5, Fig. 4 |

## What Bucciotti et al. did

First-principles second-order amplitudes for a **Schwarzschild**
($a=0$) background: regularised Regge–Wheeler–Zerilli variables,
Leaver algorithm, reconstructed TT-gauge strain
$h_+-ih_\times=\frac{M}{r}\sum A_{\ell mN}e^{i\omega(r^*-t)}\,{}_{-2}Y_{\ell m}$
(2405.06012 Eq. 8, p. 2). The **nonlinear ratio**

$$R \;=\; \frac{A^{(2)}_{\ell mN}}{\left(A^{(1)}_{\ell_1m_1N_1}\,A^{(1)}_{\ell_2m_2N_2}\right)}$$

(2405.06012, p. 4) for the loudest mode is

$$R_{(220^+)\times(220^+)\to(44)} \;\simeq\; 0.154\,e^{-0.068i}$$

(2405.06012 abstract, p. 1 and p. 4 text; 2406.14611 Eq. 5.6, PDF p. 21 /
printed p. 20), $\sim$10% above a Kerr semi-analytic calculation and in
"perfect agreement" with NR fits at zero spin (2405.06012, p. 4);
$|R|<1$ for all modes in their Fig. 1 (p. 3). Caveats stated by the
authors: the single number assumes **reflection symmetry**
($\kappa_i=(-1)^{\ell_i+m_i}$); generically the ratio depends on the
linear-mode polarisation parameters $\kappa_i^{(1)}$ (2406.14611
§§3.4, 5.1) — so $R$ is not universal across setups without that
assumption. The un-hatted $R$ above is the full strain-amplitude ratio;
a normalised variant $\hat R$ (dividing out the factoring 3j symbol) is
defined separately (2406.14611 §5.2, PDF p. 22) and is **not** the
0.154 value. For their GW150914-like illustration they extrapolate
Schwarzschild $R$ to the spinning case "by simply neglecting the spin
dependence of the nonlinear ratio $R$ … approximately supported by NR
simulations" (2405.06012, p. 5, Fig. 2), leaving Kerr extension to
future work (Conclusions, p. 5).

## Relation to the thesis / stage 1 / stage 3.3

The thesis fits a purely linear overtone superposition to $h_{22}$
(stage 1, `reproduction/01_thesis_python_mathematica/`): source factors
$C_{22n}=E_{22n}T_{22n}$ at fixed start times. Quadratic modes are the
first correction beyond that model. Stage 3.3
(`reproduction/03_modern_papers/03_cheung_etal_2310.04489_nonlinear_qnms/`)
added $(220)\times(220)$ to the $h_{22}$ N=7 fit (improvement
$6.44\times10^{-4}\to4.03\times10^{-4}$ at $t_0=-10M$). This folder P1
instead tests the quadratic mode where Mitman et al. show it naturally
lives — in $h_{44}$, via the angular selection
$(2,2)\times(2,2)\to(4,4)$ — and compares the fitted coupling with
Mitman's NR-extracted value and Bucciotti's Schwarzschild prediction.
(Spherical–spheroidal mixing, treated in Mitman et al. and flagged as
stage-3.3 "next steps", is again not included here; see Limitations.)

## Our method

`fit_h44_quadratic.py` (Windows Python, numpy/scipy; matplotlib only
for figures). Data `data/sxs/h0305.npz`, SXS:BBH:0305 Lev6,
$q=1.2212$, $M_f=0.9520329M$, $\chi_f=0.6920852$; $t=0$ at
$\arg\max|h_{22}|$ ($t_{\rm peak}=3692.6469M$), as in stage 1.
Fits on $t_{\rm rel}\in[t_0,t_0+80]M$, $t_0\in\{-10,-5,0,5,10,20\}M$,
fixed frequencies, complex linear least squares, amplitudes referenced
to $t_0$ (peak-referenced values also computed, see below).
Mismatch $=1-{\rm Re}\langle{\rm NR,model}\rangle/
(\|{\rm NR}\|\,\|{\rm model}\|)$ over the fit window (thesis Eq. 21 =
Mitman Eq. 8).

Frequencies (total-mass units, $M=1$): $\omega_{22n}$ from the stage-1
table `qnm_omegas_0305.csv`
($\omega_{220}=0.555782-0.085172i$, $\omega_{\rm quad}=2\omega_{220}
=1.111564-0.170345i$). $\omega_{44n}$ are embedded constants with
provenance in the script header: `qnm` 0.4.4 (`modes_cache`,
$s=-2$, $l=m=4$), WSL `bbh-simulation` venv, $a=0.6920851868170296$,
scipy `NoConvergence` monkeypatch per stage-2
`mst_excitation.qnm_omega_A`, computed 2026-12-15:

| mode | $M_f\omega$ (qnm) | $\omega$ (total $M$) | $\tau$ ($M_f$) | $\tau$ (total $M$) |
|---|---|---|---|---|
| (4,4,0) | $1.135720-0.084598i$ | $1.192942-0.088860i$ | 11.82 | 11.25 |
| (4,4,1) | $1.131110-0.254324i$ | $1.188100-0.267138i$ | 3.93 | 3.74 |
| (4,4,2) | $1.122208-0.425584i$ | $1.178749-0.447027i$ | 2.35 | 2.24 |
| quad $2\omega_{220}$ | $1.058245-0.162174i$ | $1.111564-0.170345i$ | 6.17 | 5.87 |

($M_f$ conversions divide by 0.9520329; cross-check: the same run gives
$M_f\omega_{220}=0.529123-0.081087i$, matching the stage-1 table.
Decay ordering quad between 440 and 441, and
${\rm Im}[M_f\omega_{\rm quad}]=-0.162$, ${\rm Im}[M_f\omega_{440}]=-0.085$
vs Mitman's $-0.16/-0.08$ at $\chi_f=0.7$ — consistent.)

Models: task-specified **(a)** (440), **(b)** (440+441),
**(c)** (440+quad); plus clearly-labelled supplementary Mitman-like
**(dQ)** (440+441+quad, Mitman Eq. 5) and **(dL)**
(440+441+442, Mitman Eq. 4, $N=2$) for the equal-parameter comparison
Mitman et al. actually make. $A_{220}$ for the coupling diagnostic is
refit on $h_{22}$ over the *same* $[t_0,t_0+80]$ window under three
definitions — `single` (220 only), `N1` (220+221; Mitman's $(2,2)$
model), `N7` stage-1-style (220…227) — because the ratio's value
depends on this choice at early $t_0$ (see below). Our `N7` refit
reproduces stage-1 `coeffs_0305.csv` $C_{220}$ to
$2\times10^{-6}$ ($t_0=0$), exact ($t_0=10$; same window end $90M$),
$5\times10^{-6}$ ($t_0=20$).

## Results

### Mismatches (task models a/b/c, plus supplementary Mitman-like dQ/dL)

| $t_0$ ($M$) | (a) 440 | (b) +441 | (c) +quad | (dQ) supp | (dL) supp | $b/c$ | dL/dQ |
|---|---|---|---|---|---|---|---|
| −10 | 8.93×10⁻¹ | 7.55×10⁻¹ | 7.82×10⁻¹ | 7.36×10⁻¹ | 7.15×10⁻¹ | 0.97 | 0.97 |
| −5 | 8.38×10⁻¹ | 7.44×10⁻¹ | 6.75×10⁻¹ | 3.20×10⁻¹ | 4.60×10⁻¹ | 1.10 | 1.44 |
| 0 | 8.13×10⁻¹ | 3.74×10⁻¹ | 2.42×10⁻¹ | 6.53×10⁻² | 1.33×10⁻¹ | 1.55 | 2.04 |
| +5 | 4.26×10⁻¹ | 1.03×10⁻¹ | 4.28×10⁻² | 8.52×10⁻³ | 2.01×10⁻² | 2.41 | 2.36 |
| +10 | 1.68×10⁻¹ | 2.03×10⁻² | 5.14×10⁻³ | 1.02×10⁻³ | 2.71×10⁻³ | 3.94 | 2.66 |
| +20 | 1.87×10⁻² | 1.58×10⁻³ | 3.52×10⁻⁴ | **1.23×10⁻⁵** | 2.92×10⁻⁴ | **4.49** | **23.7** |

Full table in `results/h44_mismatch_by_t0.csv` (incl. $a/b=11.8$ and
$a/c=53.0$ at $t_0=20$, and $b/{\rm dQ}=128$ — note dQ has one more
parameter than (b), so that factor is *not* an equal-parameter
comparison). Reading: single-mode (a) is useless before $t_0=20M$;
adding the quad instead of the overtone (c vs b) helps increasingly
with $t_0$ ($0.97\times$ at $-10M$ → $4.5\times$ at $+20M$) but is *not*
the $\sim$100$\times$ of Mitman Fig. 3 — that figure compares 3-term
models (dL vs dQ), where we find $23.7\times$ at $t_0=20M$ (window end
$100M$ coincides with Mitman's $u_f$ only at this $t_0$). Pre-peak and
near-peak fits ($t_0\le0$) remain poor in all models
(${\cal M}\ge6.5\times10^{-2}$): prompt/merger content, higher
overtones and mixing are not in these bases. See
`results/figures/mismatch_vs_t0.png` and
`results/figures/h44_fit_overlay_t0_0.png`.

### Does the quadratic exceed the linear (4,4)?

Amplitudes must be compared at a **common reference time**: Mitman et
al. quote amplitudes referenced to the peak, where the faster-decaying
quad is relatively larger. Converting our $t_0$-referenced amplitudes
to peak reference ($C_{\rm pk}=C_{t_0}e^{+i\omega t_0}$) at $t_0=20M$:
$|A_{\rm quad}/A_{440}|=4.83$ (supp dQ) and $4.80$ (task model c) —
vs Mitman's "factor of $\sim$4 for $q\approx1$" (p. 4), and their
statement that the quad remains larger than the linear fundamental
$10M$ past the peak. (At the $t_0=20M$ reference itself the ratio is
0.95 — the two modes cross at $t\approx+19M$.) Peak-referenced
$|A_{440}|=0.037$, $|A_{\rm quad}|=0.180$ (dQ), $|A_{220}|_{\rm N1}=0.979$
(close to stage-1 $|C_{220}|=0.976$ at $t_0=0$, N=7). Peak-referenced
ratios at $t_0\le10M$ are unstable (extrapolating the fast-decaying
441/quad back to the peak amplifies fit errors) — consistent with
Mitman et al.'s instruction to use $u_0\ge15M$; our task scan contains
only $t_0=20M$ inside their stable $[15,30]M$ window.

### Coupling diagnostic $R=A_{\rm quad}/(A_{220})^2$ at $t_0=20M$

$R$ is invariant under a common time-origin (and $r^*$) shift when
$\omega_{\rm quad}=2\omega_{220}$, so our $t_0$-referenced amplitudes
compare directly with Mitman's peak amplitudes and Bucciotti's
strain amplitudes, modulo the definition differences below.

| $A_{\rm quad}$ from | $A_{220}$ variant | $|R|$ | phase (rad) |
|---|---|---|---|
| task (c) 440+quad | single | 0.186 | −0.35 |
| task (c) | N1 (Mitman $(2,2)$ model) | 0.178 | −0.47 |
| task (c) | N7 stage-1-style | 0.180 | −0.48 |
| supp (dQ) 440+441+quad | single | 0.196 | +0.11 |
| supp (dQ) | N1 | **0.188** | **−0.01** |
| supp (dQ) | N7 | 0.190 | −0.02 |

Full table (all $t_0$, all variants) in `results/coupling_ratio.csv`;
complex values in `results/summary.json`. At $t_0=20M$ all definitions
converge. Comparison:

- **Mitman et al.:** $|R|\in[0.15,0.20]$, phase within 0.4 rad of 0.
  Our supp-(dQ)/N1 value $0.188\angle-0.01$ sits inside both ranges;
  task-model (c) gives the right magnitude (0.178) but phase
  $-0.47$ rad — just outside their 0.4 rad bound — because omitting
  (4,4,1) biases the quad phase.
- **Bucciotti et al.:** $R\simeq0.154\,e^{-0.068i}$ (Schwarzschild).
  Our closest analogue (spherical strain amplitudes, dQ/N1 basis)
  is $0.188\,e^{-0.008i}$: magnitude **+22%**, phase within 0.06 rad.
  Task-model (c)/N1: $0.178\,e^{-0.470i}$ (+15% in magnitude, phase
  off by 0.40 rad).

**Implied Bucciotti $R$ from our fit — definition check.** Bucciotti's
$R$ *is* extractable (2406.14611 Eq. 5.6): TT-strain spherical
amplitude ratio $A^{(2)}_{44}/(A^{(1)}_{220})^2$ under reflection
symmetry, un-hatted (no extra 3j division). Formally that is the same
ratio of spherical NR coefficients we compute, and $R$'s shift
invariance makes the $t_0$- vs peak-reference distinction immaterial.
Remaining mismatches, stated plainly: (i) **spin** — ours is Kerr
$a=0.692$, theirs Schwarzschild $a=0$ (they themselves neglect this
difference for GW150914-like signals, 2405.06012 p. 5, so a $\sim$20%
offset is within their stated approximation); (ii) **reflection
symmetry / polarisations** — their single number assumes
$\kappa_i=(-1)^{\ell_i+m_i}$, generic $R$ depends on $\kappa_i^{(1)}$
(2406.14611 §§3.4–5.1); (iii) **mixing** — Mitman's $A_{220}$ has
spheroidal–spherical mixing factored out, ours does not (Bucciotti's
Schwarzschild parents have no spin mixing); (iv) **extraction basis** —
parent/quad amplitudes here come from $(2,2)$ N=1 and $(4,4)$ dQ fits.

**Definition trap (important):** at early $t_0$ the three $A_{220}$
definitions disagree wildly ($t_0=0$: single $|A_{220}|=0.491$ vs
N1 0.873 vs N7 0.976, giving e.g. $R_{\rm dQ}=1.20\angle+0.25$ /
$0.38\angle-1.03$ / $0.30\angle-1.85$). A single-mode $A_{220}$ is
contaminated by overtones near the peak; only at $t_0\gtrsim10$–$20M$,
where Mitman et al. also start their stability window, is
$A_{\rm quad}/A_{220}^2$ a meaningful coupling diagnostic. This mirrors
the stage-3.7 lesson that amplitude comparisons need matched extraction.

### Sanity

$|h_{44}|$ peaks at **0.0221 at $t=+3.4M$** (not $\sim$0.07), vs
$|h_{22}|$ peak 0.3893 at $t=0$ — peak ratio 0.057. $|h_{44}(0)|=0.0215$.
$|h_{44}|$ first falls below 50% / 10% / 1% of its peak at
$t=+18.3M$ / $+34.1M$ / $+57.4M$; damping times $\tau_{440}=11.25M$,
$\tau_{\rm quad}=5.87M$, $\tau_{441}=3.74M$ (total-$M$). Sampling near
peak $\Delta t\approx0.10M$. All values in `results/summary.json`.

## Verdict: PARTIAL

Reproduced on SXS:BBH:0305 at $t_0=20M$: quadratic scaling coupling
$|R|=0.19$ inside Mitman's $[0.15,0.20]$ with phase $\approx0$
(Bucciotti Schwarzschild $0.154\,e^{-0.068i}$ matched to 22% in
magnitude, 0.06 rad in phase, under the stated spin/symmetry
differences); peak-referenced $|A_{\rm quad}/A_{440}|\approx4.8$
(Mitman $\sim$4 at $q\approx1$; quad still dominant $\sim$19M past
peak); equal-parameter mismatch improvement $23.7\times$ (dL→dQ).
Not reproduced: Mitman's "$\sim$2 orders of magnitude" mismatch factor
(we get $24\times$ fair, $4.5\times$ for the task two-term models) —
absolute mismatches are also higher than their Fig. 3 trend suggests.

## Limitations

- No spheroidal–spherical mixing decomposition (Mitman et al. include
  it via `qnm`); spherical $h_{44}$ contains other-$\ell$ spheroidal
  QNMs at distinct frequencies, which can matter at
  ${\cal M}\sim10^{-5}$.
- Data are SXS v3 spherical coefficients from `h0305.npz`, not
  Mitman et al.'s CCE waveforms in the super-rest/BMS frame; no
  numerical-error floor (resolution comparison) is computed, so the
  $1.2\times10^{-5}$ dQ mismatch at $20M$ may be data-limited.
- Window $[t_0,t_0+80]M$ (task) vs Mitman's $[u_0,100M]$ — identical
  only at $t_0=20M$; sparse task scan (only $20M$ in Mitman's stable
  $[15,30]M$ range); single simulation (no $q$/$\chi_f$ sweep, so the
  quadratic-scaling *relationship* of Mitman Fig. 1 is tested at one
  point, not across mass ratios).
- $A_{220}$ definition dependence at early $t_0$ (above); Bucciotti
  comparison is Kerr-vs-Schwarzschild under reflection symmetry.

## Files / rerun

```
C:\Python314\python.exe reproduction\05_more_papers\01_mitman_bucciotti_44_quadratic\fit_h44_quadratic.py
```

Outputs in `results/`: `h44_mismatch_by_t0.csv`, `h44_amplitudes.csv`
($t_0$-referenced amplitudes per component),
`coupling_ratio.csv` (all $R$ variants), `summary.json` (frequencies
with provenance, sanity, headline $t_0=20M$ values, extracted paper
numbers), `figures/h44_fit_overlay_t0_0.png`,
`figures/mismatch_vs_t0.png`.
