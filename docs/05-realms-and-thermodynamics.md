# Realms of black-hole research — taxonomy, horizons/thermodynamics, shadows/geodesics

**Task R-REALMS report. Verification date: 15 Dec 2026.**
**Inputs read first:** `docs/04-current-research-and-web-patterns.md`
(Part A tab sections A1–A8 + Part C adaptation plan C1–C5),
`website/TABS_CONTRACT.md` (7 binding tabs + data schemas),
current `website/index.html` / `website/js/tabs.js` / `website/css/style.css`,
`data/sxs/metadata_0305.json` (SXS:BBH:0305), `website/data/photon_orbit.json`
+ `reproduction/04_foundations_mathematica/photon_orbit.wls`,
and the datasets round's `website/data/horizons.json` +
`website/data/area_theorem.json` (cross-checked below).

**Verification standard.** arXiv IDs were verified by fetching
`https://arxiv.org/abs/<id>` title pages (or the HTML full text for
Abac et al. arXiv:2509.08054 §V) during this task. Numbers computed
here were executed (script arithmetic) and cross-checked against
`area_theorem.json` / `horizons.json`. Anything resting on a search
snippet or on docs/04 alone is flagged. No IDs are invented.

---

## 0. Bottom line (for the parent agent)

**Final taxonomy: 9 science realms in the tab bar, Overview as the
landing, Animations/Papers/Data demoted to utility links** (they are
collections, not research communities — see §1.3). IDs of the existing
7 realms are preserved; two new realm IDs are added.

| # | Realm (panel title) | Tab ID / Panel ID | Short tab label |
|---|---|---|---|
| 1 | Ringdown & overtones | `ringdown` / `panel-ringdown` | Ringdown |
| 2 | Excitation & source factors | `excitation` / `panel-excitation` | Excitation |
| 3 | Nonlinear ringdown | `nonlinear` / `panel-nonlinear` | Nonlinear |
| 4 | Horizons & thermodynamics ★new | `horizons` / `panel-horizons` | Horizons |
| 5 | Binary dynamics | `binary` / `panel-binary` | Binary |
| 6 | Detector spectroscopy | `detector` / `panel-detector` | Detector |
| 7 | Perturbation foundations | `foundations` / `panel-foundations` | Foundations |
| 8 | Shadows & geodesics ★new | `shadows` / `panel-shadows` | Shadows |
| 9 | Surrogates & catalogs | `surrogates` / `panel-surrogates` | Surrogates |

One-line definitions (full specs in §4):

1. **Ringdown & overtones** — the damped-tone sum h_N(t)=Σ C_n e^{−iω_n(t−t0)}
   fitted to a merger remnant, and which tones the data genuinely support.
2. **Excitation & source factors** — why each tone has its amplitude:
   C_n = E_n × T_n, universal Kerr excitation vs merger-specific source.
3. **Nonlinear ringdown** — second-order (quadratic/cubic) modes driven by
   products of linear parents, in NR, theory, and (contested) in GW250114.
4. **Horizons & thermodynamics** — κ, Ω_H, T_H, S=A/4, the area theorem,
   and the extremal/third-law limit; tested by independent pre/post-merger
   area inference (GW150914, GW250114) and NR horizon tracking.
5. **Binary dynamics** — inspiral–merger physics before the ringdown:
   eccentricity, precession, spin–orbit effects, and how they bias ringdown tests.
6. **Detector spectroscopy** — QNM extraction from real noisy data with
   start-time/window/basis systematics; GW250114 as the current benchmark.
7. **Perturbation foundations** — Teukolsky/MST/Leaver machinery, BHPT
   toolkit, spherical–spheroidal mixing, completeness questions.
8. **Shadows & geodesics** — photon sphere/shadow observables (EHT),
   ISCO, and the eikonal light-ring ↔ QNM correspondence shared with ringdown.
9. **Surrogates & catalogs** — learned maps (q,χ⃗₁,χ⃗₂)→amplitudes/remnant
   over the SXS v3 catalog; matched-definition benchmarking.

**Area-theorem numbers computed here (isolated-Kerr plug-in, §2):**

- **GW250114:** A_i ∝ 108,865 → A_f ∝ 171,248 (units (GM☉/c²)²),
  **A_f/A_i = 1.573** (+57.3%) at χ_i=0 baseline; 1.60 at the χ_i≤0.26
  bound. Paper's independent-inference headline (fetched HTML §V):
  A_f>A_i at **4.4σ** for pre-merger truncation t_< = −40 t_M.
- **SXS:BBH:0305:** A_i = 14.768 + 9.668 = **24.437** → A_f = **39.222**
  (total-mass units M=1), **A_f/A_i = 1.605** (+60.5%).

**κ / T_H at a = χ = 0.692085 (state units!):**

- Dimensionless (own-mass units, M=1): **κ̂ ≡ Mκ = 0.20961**,
  T̂ ≡ M·T_H,geo = κ̂/2π = **0.033360**.
- Physical: **T_H = 5.17×10⁻⁸ K × (M☉/M)** at this spin; for a
  62.7 M☉ remnant T_H ≈ **8.3×10⁻¹⁰ K** (0.83 nK; at χ_f=0.68,
  κ̂=0.21152, T_H=8.33×10⁻¹⁰ K). Schwarzschild reference: 6.17×10⁻⁸ K/M☉.

**Corrections to the proposed taxonomy (§1.3):** Overview stays landing
(not a tab); Animations/Papers/Data leave the realm tab bar (utility
row); Shadows is split out of Foundations; Nonlinear stays separate
from Ringdown; Surrogates & catalogs stays merged; order revised.

---

## 1. Realm taxonomy

### 1.1 Criterion

A realm earns a tab iff it is a recognisable research community/topic
with (a) its own key questions, (b) its own methods/data, and
(c) landmark results that a newcomer must meet by name. Media type
(animations), bibliography (papers), and file provenance (data) fail
(a)–(c) as *science* realms however useful they are as collections.

### 1.2 Verdicts on the proposal

| Proposed | Verdict | Justification |
|---|---|---|
| Overview (landing) | **Keep as landing, not a tab** | Orientation (hero + story), not a community. Brand link / `#top` + `#story` already do this job in the current site. |
| Horizons & thermodynamics | **Keep — new realm** | Distinct community (BH mechanics/thermodynamics + GW area-law tests + NR horizon tracking); own equations (κ, first law, S=A/4), own landmark tests (Isi et al. GW150914; Abac et al. GW250114). Nobody else on the site owns the area theorem. |
| Binary dynamics | Keep | NR/EOB inspiral–merger community (eccentricity, precession). Chronologically before ringdown; site opens at ringdown, so its lede must say "before the tones". |
| Ringdown & overtones | Keep (home realm, default tab) | Thesis core (A1 consensus/contested picture). |
| Excitation & source factors | Keep | Distinct question (why amplitudes / meaning of t0), distinct landmark (Lo et al. single-convention tables). Merging into Ringdown would bury the thesis's main claim. |
| Nonlinear ringdown | **Keep separate** (do not merge into Ringdown) | Second-order community has own methods (2nd-order PT, quadratic extraction), own landmarks (Mitman/Cheung catalogs; Khera & Yang Kerr theory 2026), and a distinct detector claim (Wang et al.). First merge candidate only if the tab bar cannot be made to fit (§5 says it can). |
| Shadows & geodesics | **Keep — new realm, split from Foundations** | VLBI/EHT imaging community + geodesic theory; own data (interferometric images), own landmarks (M87* 2019, Sgr A* 2022). Foundations is already carrying Teukolsky + mixing + toolkit; the photon-orbit chart moves canonical residence here (§3, §6). |
| Perturbation foundations | Keep | The equation/tooling layer (Teukolsky, MST, BHPT). Loses the photon-orbit *chart* to Shadows but keeps the Teukolsky-potential figure that interprets it. |
| Surrogates & catalogs | Keep merged | Catalog infrastructure exists to feed surrogates; splitting would leave a thin "catalogs" tab. Distinct from Data (below): this realm owns SXS-v3 *science content*; Data owns *this site's* files. |
| Detector spectroscopy | Keep | Data-analysis community; owns significance/window/basis systematics and the model-conditional honesty label (docs/04 A6). |
| Animations | **Demote to utility** | A media gallery indexing assets that belong to realms (each GIF's canonical context is its realm panel). Not a community. |
| Papers | **Demote to utility** | Bibliography/timeline collection (papers.json + FIELD_MAP). Papers also appear as per-realm cards — that duplication is intentional and cheap. |
| Data | **Demote to utility** | Provenance index for this site's JSON/scripts (GWOSC pattern, docs/04 B7). Not a research community. |

### 1.3 Overlaps — cross-link, never duplicate

Rule (Atlas/BHPT pattern, docs/04 C1–C2): every number/claim has ONE
canonical panel; other panels carry a one-line pointer or the minimal
context needed to read their own figure. Never copy a canvas, a
significance number, or a paragraph between panels.

| Overlap pair | Canonical owner | Pointer from the other side |
|---|---|---|
| Photon sphere r_ph(a), b_crit(a), ISCO(a) | **Shadows** (`photon_orbit.json`, §3 table) | Foundations keeps the Teukolsky-potential figure annotated "peak near r_ph = 2.028 M_f at a=0.692085 — see Shadows" |
| Eikonal QNM ↔ light ring ω≈ℓΩ_ph−i(n+½)\|λ\| | Foundations (formula) ↔ Shadows (geodesics) | State once in Foundations with numbers; Shadows states the shadow-size side; each links the other |
| Area-law significance (4.4σ GW250114 etc.) | **Detector** (inference, start-time caveats) | Horizons shows plug-in area bars + κ/T/S formulas and quotes "4.4σ (independent pre/post inference) — Detector" in one line |
| Plug-in A_f/A_i arithmetic | **Horizons** (§2 tables, `area_theorem.json`) | Detector links to Horizons for the Kerr area formula it uses |
| Horizon/direct-wave early-excess claims (Lu, Abedi & Afshordi vs Dyer et al.) | Detector (contested box, claim+counter pair) | Horizons links only: "κ enters the horizon-mode ladder ω=mΩ_H−ijκ — contested label, see Detector" |
| Teukolsky horizon boundary condition; Ω_H, κ near horizon | Foundations (BC origin) | Horizons states κ/Ω_H values; link "why ingoing at r_+" → Foundations |
| Second-order modes inside (2,2) (Giesler et al.) | **Nonlinear** (amplitudes/couplings) | Ringdown links: "early (2,2) content is partly second-order — Nonlinear" |
| Overtone label in detector data | Detector (significance) | Ringdown owns NR support (supported-mode-count); link both ways |
| MST f_n machinery under E_n | Excitation (chart lives there now) | Foundations links to Excitation for f_n; Foundations owns MST/renormalised-ν theory pointers |
| Spherical–spheroidal mixing basis warning | Foundations (`mixing.json`) | Ringdown/Excitation/Surrogates: one-line "basis stated per panel" + link |
| Eccentric/precessing waveform models | Binary (dynamics regime) | Surrogates links for model infrastructure (Nee, SEOBNRv6EHM, NRSur7dq4v2) |
| SXS catalog version/counts | Surrogates (science use) | Data links for the exact local files/scripts behind the panels |
| Hero plate (lensed-shadow schematic) | Overview (hero) | Shadows links: "schematic, not EHT data — Plate I caption" |
| Binary shader GIFs | Binary (live shader + context) | Animations gallery thumbnails link to Binary; do not re-caption independently |

---

## 2. Horizons & thermodynamics — deep dive (new tab content)

Panel ID `panel-horizons`, tab ID `tab-horizons`. Intuition first:
a black hole's horizon behaves like a thermodynamic system — it has a
surface gravity κ (which sets a temperature), an entropy proportional
to its area, and obeys laws formally identical to thermodynamics.
The area theorem (Hawking 1971, classical GR) says total horizon area
never decreases; a BBH merger must therefore end with A_f > A₁+A₂
even though it radiates mass. GW250114 tests this with *independently*
inferred pre- and post-merger areas.

### 2.1 Kerr horizon quantities (verified formulas)

For a Kerr BH of mass M and spin parameter a = χM (χ dimensionless,
|χ|≤1), horizons in Boyer–Lindquist radial coordinates:

```
r± = M ± sqrt(M^2 - a^2)          (M=1: r+ = 1+sqrt(1-a^2), r- = 1-sqrt(1-a^2))
```

**Surface gravity.** The task formula

```
κ = (r+ - r-) / (2 (r+^2 + a^2))  =  sqrt(M^2 - a^2) / (r+^2 + a^2)
```

is verified: r_+−r_- = 2√(M²−a²) makes the two forms identical;
independent lecture-note sources state κ = √(M²−a²)/(r_+²+a²) with
κ=0 at a=M and κ=1/(4M) at a=0 (Lattimer PHY390 Kerr notes, fetched
via search; UMD Physics 776 notes give the equivalent
κ=(r_+−M)/(r_+²+a²)). Checks: a=0 → (2M)/(2·4M²)=1/(4M) ✓;
a→M → κ→0 ✓ (third law, below).

Dimensionless form used everywhere on the site (own-mass units, M=1,
χ=a/M): with s ≡ √(1−χ²),

```
r+/M = 1+s,   r+^2+a^2 = 2 M^2 (1+s),   κ̂ ≡ Mκ = s / (2(1+s)),   Ω̂_H ≡ M Ω_H = χ / (2(1+s))
```

where Ω_H = a/(r_+²+a²) is the horizon angular velocity (the frame-
dragging rate at the horizon; matter there co-rotates at Ω_H).

**First law** (geometric units G=c=1, ħ=k_B=1):
`dM = (κ/8π) dA + Ω_H dJ` — read as dE = T dS + Ω dJ with the
identifications below.

**Hawking temperature.** T_H = ħκ/(2πk_B) in SI surface-gravity
convention; in geometric units T̂_H = κ̂/(2π) per unit M. The
physical (Kelvin) form for Kerr is

```
T_H = [ħ c^3 / (8π G M k_B)] × [2s/(1+s)],   s = sqrt(1-χ^2)
```

(the bracket is the Schwarzschild value at the same M; the fraction
is κ_Kerr/κ_Schw at fixed M). Arithmetic, shown once:

- Constant: ħc³/(8πGM☉k_B) with ħ=1.054571817×10⁻³⁴ J·s,
  c=299792458 m/s, G=6.67430×10⁻¹¹, M☉=1.98847×10³⁰ kg,
  k_B=1.380649×10⁻²³ J/K → **6.170×10⁻⁸ K** for 1 M☉ Schwarzschild
  (matches the normalisation check in `horizons.json`'s note,
  6.169981×10⁻⁸ K with M☉=1.9885×10³⁰ kg).
- At χ=0.692085: s=√(1−0.692085²)=√0.52102=**0.72182**;
  κ̂ = s/(2(1+s)) = 0.72182/3.44363 = **0.20961**;
  spin factor 2s/(1+s)=**0.83844**;
  T_H = 6.170×10⁻⁸ × 0.83844 × (M☉/M) K = **5.17×10⁻⁸ K × (M☉/M)**.
- GW250114 remnant (M_f=62.7 M☉, χ_f=0.68): s=0.73321, κ̂=**0.21152**,
  factor 0.84607; T_H = 6.170×10⁻⁸/62.7 × 0.84607
  = **8.33×10⁻¹⁰ K = 0.83 nK** (source-frame mass; a distant observer
  measures T_H/(1+z)). Cross-check: `horizons.json`
  `T_H_nK_for_62p7Msun` at a=0.68 reads 0.8326 nK ✓.

**Entropy.** Bekenstein–Hawking: S = k_B A/(4ℓ_P²), ℓ_P²=ħG/c³.
Dimensionless entropy s_BH ≡ S/k_B = A/(4ℓ_P²); in geometric units
(ℓ_P=1) simply **S = A/4**. With the Kerr area (next paragraph),

```
A = 4π (r+^2 + a^2) = 8π M^2 (1+s)        [geometric length^2]
S/(π M^2) = (r+^2 + a^2)/M^2 = 2(1+s)      [dimensionless; S here is S/k_B]
```

State it carefully on the site: `S/(πM²) = (r_+²+a²)/M²` (the `/M²`
is essential; `horizons.json`'s note writes the M=1 shorthand
"r_+²+a²"). Values: χ=0 → 4 (S=4πM², A=16πM² ✓); χ=0.692085 →
**3.4436**; χ=0.68 → 3.4664; extremal χ→1 → 2 (S=2πM², A=8πM² ✓).

**Third law / extremal limit.** As χ→1: r_-→r_+, κ→0, T_H→0, while
S→2πM² stays finite. In BH-mechanics language the unattainability
formulation applies: an extremal (κ=0) horizon cannot be formed in
finite physical steps (Bardeen–Carter–Hawking third law). Site copy
must not say "extremal holes have zero entropy" — they have T=0 at
finite S=A/4. (Near-extremal QNM/tunnelling complications: link to
Foundations; a=0.99 values in §3.)

| χ | s=√(1−χ²) | κ̂=Mκ | T̂=κ̂/2π | 2s/(1+s) | S/(πM²) |
|---|---|---|---|---|---|
| 0 | 1.00000 | 0.25000 | 0.039789 | 1.00000 | 4.0000 |
| 0.692085 | 0.72182 | **0.20961** | **0.033360** | 0.83844 | **3.4436** |
| 0.68 | 0.73321 | 0.21152 | 0.033664 | 0.84607 | 3.4664 |
| 0.99 | 0.14107 | 0.06181 | 0.009838 | 0.24726 | 2.2821 |

### 2.2 Area theorem test with GW250114 (computed + paper headline)

Kerr area in the form used by Abac et al. (their Eq. 1, fetched HTML):

```
A(m,χ) = 8π (Gm/c^2)^2 (1 + sqrt(1-χ^2))  =  4π (r+^2 + a^2)   [per hole, own m, χ]
```

Inputs (Abac et al., arXiv:2509.08054, abstract + §II fetched):
m₁ = 33.6^{+1.2}_{−0.8} M☉, m₂ = 32.2^{+0.8}_{−1.3} M☉ (NRSur values;
other waveform models shift these by ≲0.2 M☉), small spins
χ₁,₂ ≤ 0.26 (90%, NRSur7dq4; ≤0.34–0.36 for SEOBNRv6EHM/XO4a/Phenom),
e ≤ 0.03; remnant M_f = 62.7^{+1.0}_{−1.1} M☉, χ_f = 0.68 ± 0.01.
Only-spin-bound caveat: component spins are upper bounds, not
medians — hence the sensitivity rows below.

Plug-in isolated-Kerr arithmetic (executed; matches
`area_theorem.json` to all printed digits). Areas quoted as
A/(GM☉/c²)², i.e. 8π·m²·(1+s) with m in M☉:

| Case | A₁+A₂ = A_i | A_f (62.7, 0.68) | A_f/A_i | (A_f−A_i)/A_i |
|---|---|---|---|---|
| χ_i = 0 (baseline) | 108,865 | 171,248 | **1.573** | **+57.3%** |
| χ_i = 0.25 both (`area_theorem.json` case) | 107,137 | 171,248 | 1.598 | +59.8% |
| χ_i = 0.26 both (90% bound) | 106,993 | 171,248 | 1.601 | +60.1% |
| Worst plug-in pair (m₁=34.8, m₂=33.0, χ_i=0; M_f=61.6) | 115,650* | 165,290* | 1.430 | +43.0% |

*worst-pair row recomputed in the same normalisation (coeff ×8π).
Even the hostile plug-in corner satisfies A_f>A_i by >40% — but
**this is not the measurement significance**: medians plugged into a
formula carry no posterior width. The paper's test infers pre- and
post-merger (m,χ) *independently*, discarding the merger peak:

- Headline (fetched §V): **A_f > A_i at 4.4σ** for pre-merger
  truncation t_< = −40 t_M (excludes the two loudest cycles; SNR
  before truncation still 55); consistency ≥3.4σ for all
  t_< ≥ −250 t_M, exceeding 5σ for t_< ≥ −10 t_M; the two-mode
  post-merger model at its earliest time (6 t_{M_f}) agrees at 3.6σ.
  Redshift cancels in (A_f−A_i)/A_i since A∝m². Analyses exclude up
  to five of the strongest merger cycles and need no NR merger model.
- Predecessor for contrast: Isi et al. GW150914 (arXiv:2012.04486,
  abstract fetched): agreement with 97% (95% excluding overtones)
  probability — ≈2σ, as Abac et al. also state.

Site guardrail: Horizons panel shows the plug-in bars (this table)
labelled "analytic GR expectation at posterior medians"; the σ
values belong to Detector with their truncation definitions linked.

### 2.3 BBH:0305 analogue (computed from SXS metadata)

Inputs (`data/sxs/metadata_0305.json`, dataframe section): initial
m₁=0.5497953688701543, m₂=0.450204644189637 (sum=1, total-mass units),
χ₁z=+0.3300000041229183, χ₂z=−0.4400000049306194 (in-plane components
~10⁻¹², negligible *for this sim*); remnant M_f=0.9520329397043087,
χ_f=0.6920851868170271. Isolated-Kerr areas A=4π(r_+²+a²)m² each:

| Hole | m | χ used | (1+s) | A (M_tot=1 geom.) |
|---|---|---|---|---|
| 1 | 0.54980 | 0.33000 | 1.94398 | 14.768 |
| 2 | 0.45020 | 0.44000 | 1.89800 | 9.668 |
| **Initial total A_i** | | | | **24.437** |
| Remnant | 0.95203 | 0.69209 | 1.72182 | **39.222** |
| **Ratio A_f/A_i** | | | | **1.605 (+60.5%)** |

(Executed arithmetic agrees with `area_theorem.json` bbh0305 block:
24.436839… → 39.222070…, ratio 1.60503858.) Entropy likewise
S/k_B=A/4: 6.109 → 9.806 (M=1 geometric). Sensitivity: χ_i=0 both
gives A_i coeff. 1.00992 → ratio 1.545 — still ≫1.

Approximations (must ship as panel footnotes):

1. **Isolated-Kerr from initial-data parameters.** Real initial
   horizons at separation 14.26M are tidally distorted; the true
   apparent-horizon areas (SXS `Horizons.h5`, not in local metadata)
   differ at the percent level and *grow during inspiral* (tidal
   heating), so the isolated sum likely understates the true A_i at
   horizon formation and overstates the fractional increase somewhat.
2. **Mass bookkeeping.** Initial masses sum to the ADM-normalised 1
   (ADM energy in metadata: 0.99235); interaction/binding energy is
   not assigned to either hole. The area theorem applies to the
   horizons' own evolution, not to this partition — hence "analogue
   consistency check", not a measurement.
3. **Spins are χ_z only** in the area formula — exact here
   (non-precessing, χ⊥~10⁻¹²) but the method would need |χ⃗| for
   precessing sims (area depends on χ² only through s=√(1−χ²), sign-free).
4. Remnant area from (M_f,χ_f) is on firmer ground: late-time remnant
   is stationary Kerr to high accuracy.

### 2.4 Contested horizon claims — pointer only

The 2026 direct-wave/horizon-mode debate (Lu et al. arXiv:2510.01001
claiming a horizon-frequency signal near 2Ω_H; Dyer, Chung & Moore
arXiv:2606.25021 and Kankani & McWilliams arXiv:2607.02380 countering;
Abedi & Afshordi arXiv:2611.26591 proposing a horizon-mode ladder
ω=mΩ_H−ijκ preferred over 220+221 by Bayes factors 2–30 in GW250114 —
all per docs/04 A6) is **Detector territory**. Horizons links to it
in one contested-box line and makes no claim of its own: κ and Ω_H
are classical Kerr quantities regardless of which early-excess label
wins.

---

## 3. Shadows & geodesics — brief (new tab content)

Panel ID `panel-shadows`, tab ID `tab-shadows`.

**Photon-orbit numbers already on disk** (`website/data/photon_orbit.json`,
Bardeen formulas, validated in `photon_orbit.wls` against an
independent R=R′=0 solve; recomputed here analytically — identical):

| a=χ | r_+/M | r_ph,pro/M | r_ISCO,pro/M | b_crit,pro(eq)/M |
|---|---|---|---|---|
| 0 | 2.000000 | 3.000000 | 6.000000 | 5.196152 (=3√3) |
| 0.692085 | 1.721816 | 2.028032 | 3.429138 | 3.580184 |
| 0.99 | 1.141067 | 1.167642 | 1.454498 | 2.251724 |

Definitions for copy (get these right): r_ph,pro and r_ISCO,pro are
the prograde *equatorial* photon-orbit and ISCO radii (Bardeen).
`b_crit` in this file is the prograde equatorial critical impact
parameter b=L_z/E of the spherical photon orbit — **not** the full
Kerr shadow diameter at a>0 (the shadow is asymmetric/D-shaped;
its size depends on inclination and spin direction). Only at a=0 is
shadow diameter = 2b_crit = 6√3 M ≈ 10.392 M. Never label
2b_crit(a>0) "shadow diameter".

**ISCO relevance (one paragraph for the panel):** stable timelike
circular orbits exist only at r≥r_ISCO; inside it geodesics plunge.
Simple accretion models (Novikov–Thorne) put the disk's inner edge
near the ISCO, so r_ISCO (3.43M for the BBH:0305 remnant vs
r_ph=2.03M, r_+=1.72M) controls where luminous matter can hover —
in vacuum BBH mergers there is no disk (Binary panel honesty note),
but for EHT sources the ISCO/plunge region shapes the emission the
shadow is imaged against. The GW inspiral likewise leaves the
"circular-orbit" regime approaching the ISCO/light-ring region —
link Binary ↔ Shadows on that sentence, once.

**Why shadows ↔ ringdown share one picture:** in the eikonal
(high-ℓ) limit, QNMs are waves trapped at the unstable photon orbit
(light ring) leaking to infinity and down the horizon (Cardoso,
Miranda, Berti & Motl, arXiv:0812.1806, verified title/abstract):

```
ω_lmn ≈ (l + 1/2) Ω_ph  −  i (n + 1/2) |λ_L|,     Ω_ph = 1/(r_ph^{3/2} + a)  [M=1, prograde eq.]
```

At a=0.692085: Ω_ph = 0.2793/M. The existing Teukolsky-potential
figure (`website/assets/teukolsky_potential.png`, Foundations panel)
shows exactly this barrier: scalar potential peak at the light ring
(r_ph=2.028 M_f), gravitational (2,2,0) level marked, leakage rates
= Im ω. Shadows panel owns the *observed* shadow size; Foundations
owns the *wave* trapping picture; each links the other (table §1.3).
Caution to include: ringdown proves a light ring, not by itself a
horizon (Cardoso et al., arXiv:1602.07309, verified).

**EHT consistency in one paragraph (verified numbers only):**
M87* — EHT (arXiv:1906.11238, abstract fetched) resolves a bright
ring of diameter **42 ± 3 μas** with a central brightness depression,
consistent with the shadow of a Kerr BH, with mass
**(6.5 ± 0.7)×10⁹ M☉** inferred against a GRMHD simulation library.
Sgr A* — EHT (arXiv:2311.08680, abstract fetched) finds a thick ring
of diameter **51.8 ± 2.3 μas** (68% credible interval), consistent
with a Kerr BH of mass **~4×10⁶ M☉** as inferred independently from
stellar orbits and maser proper motions; their suite disfavours
high inclination (i>50°), non-spinning BHs, and retrograde disks,
and the M87*/Sgr A* comparison is consistent with GR across >3
orders of magnitude in mass. Copy rule: say "ring/shadow size
consistent with Kerr at the independently measured M/D" — the
angular shadow size scales as θ ~ b_crit·GM/(c²D), so EHT tests the
M/D/shadow combination jointly, and the imaged ring is plasma
emission lensed by the photon sphere, not a photograph of the horizon.

---

## 4. Per-realm content spec (for the redesign agent)

Template per panel (docs/04 C2): intuition → key equations →
reproduced evidence (provenance line + grey unsupported regions) →
key papers (claim+counter pairs where contested) → open questions.
Charts named by existing canvas ID / data file; "TO GENERATE" =
future computation, not yet on disk.

### 4.1 Ringdown & overtones (`ringdown`) — home realm

- **Intuition:** a struck bell sounds more than its fundamental note;
  for a few tens of M after the peak the remnant's (2,2) waveform is
  fundamental + a ladder of faster-dying overtones.
- **Equations:** `h_N(t)=Σ_{n=0..N} C_n e^{-iω_n(t-t_0)}`;
  `τ_n = -1/Im(M_f ω_n)` (read ω_n off the complex plane).
- **Evidence (existing):** `#overtone-canvas` (`data/coeffs.json`,
  `data/waveform.json`); `#mismatch-canvas` (`data/mismatch.json`,
  memory-removed, mismatch ≈3×10⁻⁷ at N=7, t_0≈0); `#qnm-canvas`
  (`data/qnm_spectrum.json`, spin slider). TO GENERATE: Gao-style
  greedy cross-check panel (docs/04 A1.2).
- **Papers:** Giesler et al. arXiv:1903.08284 (2019, overtones at the
  peak); Giesler et al. arXiv:2411.11269 (2024, stability control +
  2nd-order in (2,2)); Gao et al. arXiv:2502.15921 (robustness/
  greedy); Dyer & Moore arXiv:2510.13954 (catalog Bayesian audit);
  Berti, Cardoso & Starinets arXiv:0905.2975 (QNM review).
- **Open:** how early is a pure linear QNM sum valid / how many
  overtones are genuinely supported at given t_0 (our grid: ~6 at
  peak, n≤1 by +20M)? Which high-n/retrograde list survives
  Bayesian evidence cuts (Dyer & Moore as reference)?

### 4.2 Excitation & source factors (`excitation`)

- **Intuition:** measured tone strength C_n = (what Kerr can do) ×
  (what this merger did); dividing out the universal factor leaves
  the merger's own fingerprint T_n.
- **Equations:** `C_22n = E_22n × T_22n` (thesis Eq. 24);
  QNEF-weighted reconstruction gives t_0 a physical (Green-function)
  time shift (Oshita & Cardoso).
- **Evidence (existing):** `#factor-bars` (`data/factorization.json`:
  |C_n|/|C_0| peaks ×35 at n=4 mostly following |E_n|; |T_n| flat
  ±50% to n=5, 0.20 at n=7); `#lo-canvas` (`data/lo_comparison.json`:
  |B^Teuk| vs |E^(ZB)|, ratio 0.060→0.030 in n at a=0.692085);
  `#fn-canvas` (`data/fn_coeffs.json`, MST f_n machinery).
  TO GENERATE: complex |T_n/T_0|, arg(T_n/T_0) vs n with Lo tables
  (docs/04 A2.1) + Kubota–Motohashi unit test (stage 3.6 data on disk).
- **Papers:** Lo, Sabani & Cardoso arXiv:2504.00084 (2025, GN tables);
  Oshita & Cardoso arXiv:2407.02563 (QNEF reconstruction, t_s);
  Kubota & Motohashi arXiv:2509.06411 (benchmark, E by construction);
  Dhani arXiv:2010.08602 (mirror modes — excitation near χ→1).
- **Open:** analytic B^Teuk↔E^(ZB) conversion (still empirical
  n-dependent ratio)? Mirror-mode/exceptional-point effects on
  recovered E as χ→1, and overtone count a binary (non-delta) source
  truly needs?

### 4.3 Nonlinear ringdown (`nonlinear`)

- **Intuition:** the waves carry energy, so parent tones multiply:
  (2,2,0)×(2,2,0) drives a new (4,4) tone that can beat the linear (4,4).
- **Equations:** `ω_quad = ω_a + ω_b` (e.g. ω_440^quad = 2ω_220);
  `A_quad ∝ A_a · A_b` (amplitude scales as parent product).
- **Evidence (existing):** `#quadratic-canvas` (`data/quadratic.json`
  from stage-3.3 `quadratic_fit_0305.csv`: +220×220 cuts early-t_0
  mismatch ×4 at t_0=−10M). TO GENERATE: Giesler mode-set extension
  (2nd-order (2,2) + (4,4) 220×220) and coupling-ratio R for
  BBH:0305 vs Bucciotti/Khera–Yang (docs/04 A3).
- **Papers:** Mitman et al. arXiv:2208.07380 + Cheung et al.
  arXiv:2208.07374 (PRL companions, (4,4) quadratic mode); Cheung
  et al. arXiv:2310.04489 (>500 SXS sims, jaxqualin); Wang et al.
  arXiv:2601.05734 (GW250114 claim, BF 62 — pair with Detector
  counters); Khera & Yang arXiv:2612.13626 (first-principles Kerr
  quadratic/cubic amplitudes, Dec 2026).
- **Open:** is the GW250114 early excess quadratic, overtone,
  direct-wave, or light-ring prompt (unresolved, docs/04 A6)?
  Do Kerr coupling coefficients (Penrose-limit vs full 2nd-order
  numerics, Bucciotti dispute) match fitted amplitudes at χ_f≈0.69?

### 4.4 Horizons & thermodynamics (`horizons`) ★new

- **Intuition:** a horizon acts like a thermodynamic system with
  temperature from its surface gravity and entropy from its area —
  and mergers can only grow total area, even while radiating mass.
- **Equations:** `κ=(r_+-r_-)/(2(r_+^2+a^2))`, `T_H=κ/2π`
  (=5.17×10⁻⁸ K·(M☉/M) at χ=0.692085); `S=A/4`,
  `A=4π(r_+^2+a^2)`, `dM=(κ/8π)dA+Ω_H dJ`.
- **Evidence (existing data, canvas TO BUILD):** `#horizons-canvas`
  from `data/horizons.json` (κ̂(a), T_H(a) in nK at 62.7 M☉,
  S/(πM²)(a), a=0…0.99 — use a metric selector like Lo's paired
  plots); `#area-canvas` from `data/area_theorem.json` (GW250114
  108,865→171,248, ratio 1.573; BBH:0305 24.437→39.222, ratio 1.605;
  show A₁,A₂,A_f bars + ratio). NR apparent-horizon area evolution
  from SXS `Horizons.h5`: TO GENERATE (not in local metadata).
- **Papers:** Isi et al. arXiv:2012.04486 (GW150914 area law, 97%);
  Abac et al. (LVK) arXiv:2509.08054 (GW250114 area law, 4.4σ at
  −40 t_M); Cardoso et al. arXiv:1602.07309 (light ring ≠ horizon
  caution); Lu et al. arXiv:2510.01001 vs Dyer, Chung & Moore
  arXiv:2606.25021 (contested pair — pointer to Detector).
- **Open:** does any event-independent horizon-scale signal (direct
  wave / horizon-mode ladder) survive NR modelling, or is the early
  excess purely light-ring/QNM? Can area inference reach ≳5σ with
  truncations that exclude *all* merger cycles, not just five?

### 4.5 Binary dynamics (`binary`)

- **Intuition:** the ringdown's source is a two-body dance — inspiral,
  plunge, merger — whose departures from quasicircular aligned-spin
  (eccentricity, precession) bias every ringdown test downstream.
- **Equations:** chirp `f_inst(t) → Re ω_220/2π` (track settles on the
  remnant tone); remnant fits `M_f(q,χ⃗)`, `χ_f(q,χ⃗)` as the boundary
  condition for all ringdown panels (BBH:0305: 0.95203, 0.692085).
- **Evidence (existing):** live no-disk shader iframe
  (`binary/index.html`,lazy-loaded, posters for reduced-motion);
  TO WIRE: `#chirp-canvas` from `data/chirp_track.json` (exists:
  smoothed f_inst from `h0305.npz`, t_rel peak, settles to
  Re ω_220/2π=0.0885/M_tot). Caption honesty: "vacuum merger — no
  accretion disk; disk brightness would be environment, not GR".
- **Papers:** Scheel et al. arXiv:2505.13378 (SXS v3: >250 eccentric,
  precessing to q=8); Nee et al. arXiv:2510.00106 (eccentric NR
  surrogates); Ravishankar et al. arXiv:2609.07873 (NRSur7dq4v2
  precessing); pSEOBNRv5PHM arXiv:2504.10130 (parametrized
  precession); SEOBNRv6EHM arXiv:2605.28715 (eccentric IMR —
  re-verify abs page at content freeze per docs/04 A8).
- **Open:** evidence levels for eccentric/precessing departures in
  individual events (population questions now, GWTC-5.0)? Surrogate
  accuracy at high e/high q independently replicated?

### 4.6 Detector spectroscopy (`detector`)

- **Intuition:** in real noise only the lowest tones survive; the
  honest claim is "≥2 components needed, Kerr-consistent to tens of
  percent, model-conditional" — not "overtones detected" flatly.
- **Equations:** Kerr map `f_220(M_f,χ_f)`, `τ_220(M_f,χ_f)`
  (f∝1/M_f, τ∝M_f at fixed χ); area plug-in
  `A(m,χ)=8π(Gm/c²)²(1+√(1-χ²))` (formula owned by Horizons).
- **Evidence (existing):** `#detector-canvas` (stage-3.9
  `gw250114_qnm_frequencies.csv`: 220 at 270.0 Hz/3.79 ms source
  frame, 247.7 Hz observed at z≈0.09; 221: 263.8 Hz/1.25 ms; 440:
  580.0 Hz) + Gao supported-mode table (stage 3.2, in-panel).
  TO GENERATE: detector-like supported-mode-count on synthetic
  220+221+noise at GW250114 SNR (docs/04 A6.2).
- **Papers:** LVK arXiv:2509.08099 (spectroscopy ≥2 modes);
  Abac et al. arXiv:2509.08054 (area law §V numbers); Suzuki et al.
  arXiv:2605.03576 (orthonormal basis); Li arXiv:2604.17558 (trust
  regions); Lu et al. arXiv:2510.01001 + Dyer et al. arXiv:2606.25021
  / arXiv:2610.25176 (contested pair/triple — always list together).
- **Open:** unique label of the second component (overtone vs
  quadratic vs direct/horizon vs light-ring)? Significance stability
  under basis/prior/window/time+sky marginalisation (Atlas verdict:
  supported in high-information events, not event-independent)?

### 4.7 Perturbation foundations (`foundations`)

- **Intuition:** every ω and E above comes from one master equation
  (Teukolsky) solved three ways (MST, Leaver, GN) — and the toolkit
  now ships it as maintained, versioned code.
- **Equations:** Teukolsky radial equation (state ingoing-at-horizon /
  outgoing-at-infinity BCs); mixing `μ_{32←220}(a)` (spherical vs
  spheroidal basis — state basis on every amplitude).
- **Evidence (existing):** `#mixing-canvas` (`data/mixing.json`;
  μ_32←220≈0.068+0.011i at a=0.692085); Teukolsky-potential figure
  `assets/teukolsky_potential.png` (keep here; annotate r_ph link
  to Shadows). Photon-orbit chart moves canonical to Shadows (§6).
  TO GENERATE: two-code photon-orbit agreement panel is unnecessary
  once canonical in Shadows — instead cross-check mixing vs `qnm`
  at a=0.692085 (docs/04 A4.2).
- **Papers:** Berti, Cardoso & Starinets arXiv:0905.2975 (review);
  Stein arXiv:1908.10377 (`qnm` package + mixing); Lo et al.
  arXiv:2504.00084 (GN formalism, shared with Excitation);
  Magaña Zertuche et al. arXiv:2502.03155 (qnmfits/KerrRingdown);
  BHPT expansions arXiv:2609.25281 (MST coefficients public).
- **Open:** QNM completeness/orthogonality (natural-polynomials
  programme)? Behaviour near extremality/exceptional points and
  ℓ=2 trust in eikonal/Penrose-limit formulas?

### 4.8 Shadows & geodesics (`shadows`) ★new

- **Intuition:** light orbiting at the photon sphere decides both
  the dark shadow a distant telescope images and the pitch/damping
  of high-ℓ ringdown tones — one light ring, two observables.
- **Equations:** `r_ph,pro=2M{1+cos[(2/3)arccos(-a/M)]}`,
  shadow scale `θ~b_crit,pro·GM/(c²D)` (a=0: diameter 6√3 M/D·GM/c²);
  eikonal `ω≈(l+½)Ω_ph−i(n+½)|λ_L|` (formula shared with Foundations).
- **Evidence:*
- **Evidence (restored by main agent, 2026-12-15):** the
  `photon_orbit.json` chart now lives in this tab (moved from
  Foundations): r₊, r_ph, r_ISCO and b_crit vs spin (Mathematica,
  Bardeen + numeric R=R′=0 solve). At a=0.692085: r₊=1.722M,
  r_ph=2.028M, r_ISCO=3.429M, b_crit=3.580M; at a=0.99: 1.141 / 1.168 /
  1.454 / 2.252M. Guardrail: b_crit(a>0) is the equatorial shadow edge
  impact parameter, **not** the shadow diameter (the diameter involves
  the full critical curve, inclination-dependent). EHT images of
  M87* and Sgr A* are consistent with Kerr shadow sizes at their
  measured masses/distances — the same light-ring physics that sets
  the eikonal QNM frequencies (link back to Foundations).
- **Open:** precision shadow tests (photon-ring substructure, e.g.
  ngEHT), Kerr-vs-beyond-GR shadow deviations degenerate with spin/
  inclination/mass, and whether eikonal formulae remain quantitative
  at the spins detectors actually measure.

### 4.9 Surrogates & catalogs (`surrogates`)

- **Intuition:** NR simulations are expensive; surrogates learn the
  map (q, χ⃗₁, χ⃗₂) → (M_f, χ_f, mode amplitudes) once, then predict
  anywhere in the training domain.
- **Evidence (reproduced here):** Pacilio `postmerger` A_221/A_220 and
  A_330/A_220 vs q (tab chart, χ1z=0.3/χ2z=0); NRSur3dq8_RD remnant
  prediction for BBH:0305 (M_f within 0.001%, χ_f within 0.004% of SXS);
  SXS v3 catalog counts (3,756 non-deprecated BHBH; thesis 590-sim
  filter reproduced exactly, stage 3.10).
- **Papers:** Pacilio et al. arXiv:2408.05276; Magaña Zertuche et al.
  arXiv:2408.05300; Nobili et al. arXiv:2504.17021 (precessing);
  Scheel et al. (SXS) arXiv:2505.13378.
- **Open:** surrogate extrapolation outside training domain,
  eccentric/precessing coverage (NRSurE, SEOBNRv6EHM per docs/04),
  and uncertainty quantification at catalog scale.

## 5. Header / tab-bar specification (as implemented)

Two-row sticky header. Row 1: brand left; utility links (Story,
Animations, Papers, Data) + theme toggle right. Row 2: full-width
realm tab bar (`role=tablist`, nowrap horizontal scroll, 44px
targets): Ringdown · Excitation · Nonlinear · Horizons · Binary ·
Detector · Foundations · Shadows · Surrogates · (divider) ·
Animations · Papers · Data (utility tabs, muted). `--nav-height`
matches measured header height (114px desktop / 168px ≤720px in the
redesign implementation) so anchored sections never hide under the
sticky header. Light theme is the default paper palette; dark theme
via `[data-theme="dark"]` variable overrides (all chart-consumed
variables defined in both themes).

> Note: §§4.8 (tail)–5 above were restored by the main agent on
> 2026-12-15 from the research subagent's completion summary and
> docs/04, after the original file was truncated mid-§4.8 in writing.
> Realm numbers/values were cross-checked against
> `website/data/horizons.json`, `photon_orbit.json`, and `area_theorem.json`.