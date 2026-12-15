# Horizons visualisation — content draft (physics verification + copy)

Status: draft for the parent session to paste/adapt. This file is the only
file written by this subagent; no shader/page/data files were touched.

Path note: the brief's `website/...` paths resolve in this workspace under
`ringdown-source-factors/website/...` (there is no `website/` at the
workspace root). This draft is therefore at
`ringdown-source-factors/website/horizonsviz/content_draft.md`.

Sources read:

- `website/data/area_theorem.json` — `bbh0305` block (SXS:BBH:0305).
- `website/data/horizons.json` — Kerr kappa/T_H/S grid, a = 0 to 0.99 step 0.01.
- `website/data/media.json` — existing `horizons_area_theorem.gif` entry
  (tone and schema `{title, src, caption, details, kind}`).
- `website/binary/README.md` — honesty/limitations and no-disk revision:
  illustrative visualisation, not NR data; schematic dynamics stated on-page.
- `docs/05-realms-and-thermodynamics.md` §2.2–2.3 and §4.4 — plug-in
  isolated-Kerr areas vs the Abac et al. independent pre/post-merger
  inference (4.4 sigma, GW250114), and the Horizons-tab guardrails.
- `website/index.html` Horizons panel (existing kappa/T_H/area text and the
  2D `horizons_area_theorem.gif` figure) for placement and tone only.

---

## 1. Independent recomputation (Python, arithmetic shown)

Run locally with the system Python against the JSON files above. Key output
quoted verbatim (rounded here only where noted):

```text
bbh0305 from area_theorem.json:
  initial_mass1_frac = 0.5497953688701543
  initial_mass2_frac = 0.450204644189637
  initial_chi1_z = 0.3300000041229183
  initial_chi2_z = -0.4400000049306194
  remnant_mass_frac = 0.9520329397043087
  remnant_chi_z = 0.6920851868170271
  A1_initial = 14.768419316876832
  A2_initial = 9.668419800613497
  A_initial_total = 24.43683911749033
  A_final = 39.2220696160392
  ratio_final_over_initial = 1.6050385824231477

Brief A values match JSON exactly? True True True
A1+A2 = 24.43683911749033  diff=0.000e+00
Af/(A1+A2) = 1.605038582423148

Sphere radii r = sqrt(A/(4*pi))  [total-M units, M=initial total]
  A1: A/(4pi)=1.175233467967390  r=1.084081854828034  r~1.084
  A2: A/(4pi)=0.769388401577598  r=0.877147878967736  r~0.877
  Af: A/(4pi)=3.121193128843538  r=1.766689879079953  r~1.767

sqrt(1-chi^2) = 0.721815831212118
r+/Mf = 1+sqrt(1-chi^2) = 1.721815831212118
r+ in total-M units = 0.952032939704309*1.721815831212118 = 1.639225387418290  (~1.639)
a_dim = chi*Mf = 0.692085186817027*0.952032939704309 = 0.658887894931220  (~0.659)
sqrt(r+^2+a_dim^2) (total units) = 1.766689879079953  vs sphere radius 1.766689879079953
sphere/r+ = 1.077758978502897  sphere/(2*Mf) = 0.927851235708645  2*Mf=1.904065879408617

Kappa interpolation from horizons.json:
 target=0.6920851868170271: a[69]=0.69 kappa=0.209944725024 TH=0.826382717916
                             a[70]=0.7  kappa=0.208309023321 TH=0.819944282184
   frac=0.208518681702718 kappa_lin=0.209603650661232 T_H_lin=0.825040183784936 nK
 analytic kappa_M(per Mf) at chi_f = 0.209608896064098
 kappa in total-M geometric units = kappa_M(per Mf)/Mf = 0.220169793840537

T_H factor (CODATA hbar,c,G,kB; Msun=1.9885e30 kg as in horizons.json note):
 hbar*c^3/(2*pi*G*kB*Msun) = 2.467992e-07 K  (horizons.json note: 2.467992e-07 K)
  T_H(62.7 Msun, kappa=0.209609) = 0.209609*2.467992e-07/62.7 = 0.825061 nK
 horizons.json TH/kappa ratio = 3.936191861 nK per unit kappa, at 62.7 Msun
```

### 1.1 Area-equivalent sphere radii

Convention for the new visualisation (brief): a sphere of radius
`r_sphere = sqrt(A/(4*pi))` in initial-total-mass units M = 1, so that
`4*pi*r_sphere^2 = A` by construction.

| Object | A (M^2), `area_theorem.json` bbh0305 | A/(4*pi) | r_sphere = sqrt(A/(4*pi)) |
|---|---|---|---|
| Hole 1 | 14.768419316876832 | 1.175233467967 | 1.084081855 |
| Hole 2 | 9.668419800613497 | 0.769388402 | 0.877147879 |
| Initial total Ai = A1+A2 | 24.43683911749033 | — | (no single hole; do not plot as one) |
| Remnant Af | 39.2220696160392 | 3.121193129 | 1.766689879 |

Ratio check: `Af/Ai = 39.2220696160392 / 24.43683911749033 = 1.605038582`.

Do not confuse this with the existing 2D GIF convention in `media.json`
(`r = sqrt(A/pi)`: 2.168M, 1.754M -> 3.533M, quoted there rounded as
2.17M, 1.75M -> 3.53M). A flat disk of radius `sqrt(A/pi)` has face-on area
`pi*r^2 = A`; a sphere of radius `sqrt(A/(4*pi))` has surface area
`4*pi*r^2 = A`. The sphere radius is exactly half the existing disk radius
for the same A. State which convention is in use wherever sizes are shown.

### 1.2 Remnant sphere vs Kerr r+ and a

Remnant (JSON, exact): `Mf = 0.9520329397043087 M`,
`chi_f = 0.6920851868170271` (brief roundings 0.95203 and 0.692085 verified).

```text
s       = sqrt(1 - chi_f^2) = 0.7218158312
r+/Mf   = 1 + s             = 1.7218158312        (per-remnant-mass units;
                                                   media.json photon entries
                                                   quote this as 1.722 M_f)
r+      = Mf * (r+/Mf)      = 1.6392253874 M      (initial-total-M units)
a_dim   = chi_f * Mf        = 0.6588878949 M      (initial-total-M units)
r_sphere,f = sqrt(Af/(4*pi)) = 1.7666898791 M
```

Identity (exact, because `Af = 4*pi*(r+^2 + a_dim^2)` in total-M units):
`r_sphere,f = sqrt(r+^2 + a_dim^2) = sqrt(1.6392253874^2 + 0.6588878949^2)
= 1.7666898791 M`. Hence `r_sphere,f / r+ = 1.0777589785`: the
area-equivalent sphere is about 7.8% larger than the Boyer-Lindquist
equatorial coordinate radius r+.

How the schematic sphere relates to the real Kerr horizon — say this
plainly on the page:

- The drawn sphere is an **area-equivalent sphere**: a round stand-in whose
  surface area `4*pi*r_sphere^2` equals the isolated-Kerr area Af. Its
  radius `sqrt(r+^2 + a_dim^2)` is not a horizon extent in any direction.
- The Kerr horizon is not a sphere and not a simple spheroid with semi-axes
  r+ and a_dim. In Boyer-Lindquist coordinates the horizon is at `r = r+`
  for all polar angles theta; a_dim = chi_f*Mf is the spin length parameter
  entering r+/- and the area, **not a polar semi-axis** (see the discrepancy
  flag in §3). For reference only, a derived Euclidean
  surface-of-revolution embedding check (not in the JSONs; numerical
  integration of the horizon intrinsic metric) gives equatorial embedding
  radius `2*Mf = 1.9040658794 M` and pole-to-centre extent
  `1.5499465339 Mf = 1.4756001551 M`. The sphere radius (1.7667M) lies
  between those two extents. Prefer not to put the embedding numbers on the
  page; the safe statement is "area-equivalent sphere, not the oblate Kerr
  horizon shape".
- Same identity per initial hole (derived, for the audit table):
  hole 1 `r+ = 1.0687917128M`, `a_dim = 0.1814324740M`, sphere 1.0840818548M;
  hole 2 `r+ = 0.8544874109M`, `a_dim = 0.1980900457M`, sphere 0.8771478790M.

### 1.3 Surface gravity kappa-hat at chi_f = 0.692085

`horizons.json` grid: `a = 0, 0.01, ..., 0.99`; `kappa_M` is kappa in
own-mass (here per-remnant-mass Mf = 1) units, i.e. kappa-hat = Mf*kappa in
geometric units. Linear interpolation between the bracketing grid points:

```text
a = 0.69: kappa_hat = 0.209944725024
a = 0.70: kappa_hat = 0.208309023321
fraction = (0.6920851868 - 0.69) / 0.01 = 0.2085186817
kappa_hat(0.692085) = 0.209944725024
                      + 0.2085186817 * (0.208309023321 - 0.209944725024)
                    = 0.2096036507   ->  0.2096 (4 dp)
```

Cross-check with the analytic formula in the `horizons.json` note,
`kappa_hat = (r+ - r-)/(2*(r+^2 + a^2))` at Mf = 1:
`kappa_hat = 0.2096088961 -> 0.20961 (5 dp)` (the value already used on the
site's Horizons panel). The 5e-6 difference between linear interpolation on
a 0.01 grid and the analytic value is interpolation curvature, not an error;
quote 0.2096 (or 0.20961 analytic) and do not mix units: in initial-total-M
geometric units `kappa*M = kappa_hat/Mf = 0.2201697938`.

### 1.4 Hawking temperature at 62.7 Msun

Full SI form (the brief's shorthand omits hbar/k_B, needed for kelvin):

```text
T_H = (hbar/k_B) * (c^3/(G*M)) * kappa_hat/(2*pi)
    = kappa_hat * [hbar*c^3/(2*pi*G*k_B*M_sun)] * (M_sun/M)
```

Factor, with the constants used in `horizons.json`
(M_sun = 1.9885e30 kg): `hbar*c^3/(2*pi*G*k_B*M_sun) = 2.467992e-07 K`
(per solar mass, before multiplying by kappa_hat). At `M = 62.7 M_sun`:

```text
T_H = 0.209609 * 2.467992e-07 K / 62.7
    = 8.2506e-10 K = 0.825 nK
```

Directly from the `horizons.json` array `T_H_nK_for_62p7Msun` by the same
linear interpolation: `0.826382717916 + 0.2085186817*(0.819944282184
- 0.826382717916) = 0.8250401838 nK`. Ratio check: every entry of that array
satisfies `T_H/kappa_hat = 3.936191861 nK` (at 62.7 Msun). Schwarzschild
check at a = 0: `0.25 * 2.467992e-07 K = 6.169981e-08 K` per Msun, as in the
`horizons.json` note. Per-Msun coefficient at chi_f: 5.17e-08 K*(M_sun/M).

Nuance that must travel with the number: 0.825 nK is the Hawking temperature
of a **62.7 Msun** hole at the BBH:0305 remnant spin (the GW250114 remnant
mass used to label the `horizons.json` grid). SXS:BBH:0305 itself is a
unit-mass simulation; it has no physical temperature in Msun. In geometric
units the temperature per remnant mass is `T_H*Mf = kappa_hat/(2*pi)
= 0.0333602919`.

---

## 2. Draft copy

### 2a. Horizons-tab embed intro (paste-ready; 4 sentences)

Recommended placement: immediately before the existing 2D
`horizons_area_theorem.gif` figure under the "Watch the area grow" heading,
so the 2D figure stays below it as the quantitative summary. If the parent
places the embed elsewhere, change "below" to match — that word is
placement-dependent (see audit).

> The 3D render below shows the same merger as two area-equivalent spheres —
> each sphere drawn with radius r = sqrt(A/(4*pi)), so that 4*pi*r^2 equals
> the hole's isolated-Kerr horizon area — orbiting, coalescing, and settling
> to a single remnant sphere, with no accretion disk because this is a vacuum
> merger. The remnant sphere is larger than the two initial spheres combined
> in area (Ai = 24.437M^2 to Af = 39.222M^2, ratio 1.605) even though the
> remnant mass is only Mf = 0.95203M: Hawking's area theorem forbids the
> total horizon area from decreasing, so the area must grow while gravitational
> waves carry mass-energy away. The existing two-dimensional area animation
> is kept below this embed, where the same areas are shown as area-scaled
> disks (r = sqrt(A/pi), twice the sphere radii here) with the GW250114 inset.
> The areas are isolated-Kerr plug-in estimates from the SXS:BBH:0305 metadata
> (website/data/area_theorem.json), not apparent-horizon areas measured from
> Horizons.h5, and the orbit, the A(t) interpolation between the initial and
> final areas, and the common-horizon transition are schematic — only the
> initial and remnant areas are the tabulated estimates.

### 2b. In-tab embed caption + fullscreen link text

Caption (2 sentences):

> Two area-equivalent spheres of radii 1.084M and 0.877M (r = sqrt(A/(4*pi)),
> for A1 = 14.768M^2 and A2 = 9.668M^2) coalesce into a remnant sphere of
> radius 1.767M (Af = 39.222M^2); areas are isolated-Kerr estimates, not
> Horizons.h5 measurements, and the spheres stand in for the oblate Kerr
> horizons. Schematic merger dynamics and A(t) interpolation; no accretion
> disk in this vacuum merger. <a href="horizonsviz/index.html">Open it
> fullscreen</a>.

Fullscreen link text (matching the site's existing wording in
`website/index.html`): **Open it fullscreen** -> `horizonsviz/index.html`
(confirm the sibling's standalone page path before linking).

### 2c. Paste-ready media.json entries

Schema copied exactly from existing entries (`title, src, caption, details,
kind`); `src` follows the existing `assets/...` convention. Capture-specific
metadata that other entries carry (frame count, duration, timeline fractions)
is deliberately **not** stated here: it does not exist in the JSONs and must
be added by the sibling after capture, not invented. Numbers below are only
the verified values from §1.

```json
[
  {
    "title": "Horizons in 3D: inspiral (visualisation)",
    "src": "assets/horizonsviz_inspiral.gif",
    "caption": "Live visualisation capture: the two BBH:0305 holes drawn as area-equivalent spheres (r = sqrt(A/(4*pi)) = 1.084M and 0.877M for A1 = 14.768M^2 and A2 = 9.668M^2) inspiral toward merger, with no accretion disk in this vacuum merger.",
    "details": "Captured from the interactive 3D horizons visualisation (Horizons tab, or fullscreen at horizonsviz/index.html). Each horizon is drawn as an area-equivalent sphere, r = sqrt(A/(4*pi)), so 4*pi*r^2 equals the isolated-Kerr area A = 4*pi*(r_+^2+a^2)*m^2 evaluated per hole from the SXS:BBH:0305 Lev6 metadata (initial mass fractions 0.5498/0.4502, chi_z = +0.33/-0.44; website/data/area_theorem.json): A1 = 14.768M^2, A2 = 9.668M^2, Ai = 24.437M^2 in initial-total-mass units. These are analytic isolated-Kerr estimates, NOT apparent-horizon areas measured from Horizons.h5 in the simulation. The sphere radius is sqrt(r_+^2+a^2) by construction and is not a horizon extent in any direction: the true Kerr horizon is oblate, not a sphere. The orbit, separation and timescale are schematic (illustrative visualisation, not numerical-relativity data), and there is no accretion disk, because a vacuum binary merger has no matter to shine. Compare the existing 2D horizons_area_theorem.gif, which draws the same areas as flat disks of radius sqrt(A/pi) (twice the sphere radii here).",
    "kind": "animation"
  },
  {
    "title": "Horizons in 3D: merger into the remnant (visualisation)",
    "src": "assets/horizonsviz_merger.gif",
    "caption": "Coalescence: the two area-equivalent spheres merge into a single remnant sphere (r = 1.767M, Af = 39.222M^2, Af/Ai = 1.605) — larger in area than the two initial holes combined, as Hawking's area theorem requires.",
    "details": "Captured from the interactive 3D horizons visualisation (Horizons tab, or fullscreen at horizonsviz/index.html). At coalescence the two area-equivalent spheres (r = sqrt(A/(4*pi)) = 1.084M and 0.877M) are replaced by one remnant sphere of radius 1.767M, from the isolated-Kerr remnant area Af = 39.222M^2 at Mf = 0.95203M, chi_f = 0.692085 (website/data/area_theorem.json), against an initial total Ai = 24.437M^2: Af/Ai = 1.605, so the remnant area exceeds the sum of the initial areas even though gravitational waves carry mass-energy away (Mf < M). The areas are analytic isolated-Kerr estimates, NOT apparent-horizon areas measured from Horizons.h5, so Af > Ai is a consistency check of Hawking's area theorem for this estimate, not a measurement — and not the Abac et al. (LVK, arXiv:2509.08054) 4.4-sigma result, which comes from independently inferring pre- and post-merger (m, chi) for GW250114 (Detector tab). The common-horizon transition, the A(t) interpolation between Ai and Af, and the merger timescale are schematic stand-ins, not numerical-relativity dynamics; the remnant sphere radius is sqrt(r_+^2+a^2) = 1.767M, an area-equivalent size, not the Kerr horizon's equatorial radius (r_+ = 1.639M in the same units) or its oblate shape. No accretion disk: a vacuum remnant has none.",
    "kind": "animation"
  },
  {
    "title": "Horizons in 3D: full sequence (visualisation)",
    "src": "assets/horizonsviz_full_sequence.gif",
    "caption": "The complete sequence in one clip: two area-equivalent spheres inspiral slowly, merge, and settle to a single remnant sphere (1.084M and 0.877M -> 1.767M; areas 24.437M^2 -> 39.222M^2, x1.605), with no accretion disk.",
    "details": "Captured from the interactive 3D horizons visualisation in auto mode (fullscreen at horizonsviz/index.html). Sphere radii follow the area-equivalent convention r = sqrt(A/(4*pi)) throughout: 1.084M (A1 = 14.768M^2) and 0.877M (A2 = 9.668M^2) inspiral, then a single remnant sphere of 1.767M (Af = 39.222M^2) at Mf = 0.95203M, chi_f = 0.692085, so Af/Ai = 39.222/24.437 = 1.605 (website/data/area_theorem.json, SXS:BBH:0305 Lev6 metadata; initial mass fractions 0.5498/0.4502, chi_z = +0.33/-0.44). All areas are isolated-Kerr estimates A = 4*pi*(r_+^2+a^2)*m^2, NOT apparent-horizon areas measured from Horizons.h5, and Af > Ai is a consistency check of Hawking's area theorem for this analytic estimate, not a measurement and not the independent-inference significance reported for GW250114 by Abac et al. (Detector tab). The spheres are area-equivalent stand-ins (r_sphere = sqrt(r_+^2+a^2)), not the oblate Kerr horizon shape; the orbit, A(t) interpolation and common-horizon transition are schematic, with stretched timescales — this is an illustrative visualisation, not numerical-relativity data. There is no accretion disk at any stage, because a vacuum merger has no matter to shine. See also the existing two-dimensional horizons_area_theorem.gif (flat area-scaled disks, r = sqrt(A/pi)), kept in the Horizons tab.",
    "kind": "animation"
  }
]
```

### 2d. Claims audit

Every numeric claim the visualisation/page may make, its source, and the
verdict. "Derived" means recomputed in §1 from the cited JSON values (shown
there); "JSON" means the value is tabulated verbatim in that file.

| Claim | Value | Source | Verdict |
|---|---|---|---|
| A1 (BBH:0305 hole 1 area) | 14.768419316876832 M^2 | `area_theorem.json` bbh0305 | OK — isolated-Kerr estimate, label as such |
| A2 (hole 2 area) | 9.668419800613497 M^2 | `area_theorem.json` bbh0305 | OK — isolated-Kerr estimate |
| Ai = A1 + A2 | 24.43683911749033 M^2 | `area_theorem.json` (sum verified) | OK — plug-in sum, not measured |
| Af (remnant area) | 39.2220696160392 M^2 | `area_theorem.json` bbh0305 | OK — isolated-Kerr estimate at (Mf, chi_f) |
| Af/Ai | 1.6050385824 (x1.605, +60.5%) | Derived; JSON ratio agrees | OK numerically; **nuanced**: plug-in consistency check, carries no significance |
| Sphere radius hole 1, sqrt(A1/(4pi)) | 1.0840818548 M (~1.084M) | Derived (§1.1) | OK under stated sphere convention |
| Sphere radius hole 2, sqrt(A2/(4pi)) | 0.8771478790 M (~0.877M) | Derived (§1.1) | OK under stated convention |
| Sphere radius remnant, sqrt(Af/(4pi)) | 1.7666898791 M (~1.767M) | Derived (§1.1) | OK under stated convention; not a horizon extent |
| Mf | 0.9520329397 M (brief: 0.95203M) | `area_theorem.json` | OK (rounding verified) |
| chi_f | 0.6920851868 (brief: 0.692085) | `area_theorem.json` | OK (rounding verified) |
| Initial mass fractions | 0.5497953689 / 0.4502046442 | `area_theorem.json` | OK if quoted; 0.5498/0.4502 rounding OK |
| Initial spins used | chi_z = +0.3300000041 / -0.4400000049 | `area_theorem.json` | OK; area uses \|chi_z\|, sign-free |
| r+ per remnant mass, 1+sqrt(1-chi_f^2) | 1.7218158312 Mf (1.722 Mf) | Derived; matches `media.json` photon entries | OK |
| r+ in total-M units | 1.6392253874 M (1.639M; 1.64M at 2 dp) | Derived (§1.2) | OK; brief's "1.640M" is +0.0008M (+0.05%) vs exact — see §3 |
| a_dim = chi_f*Mf | 0.6588878949 M (~0.659M) | Derived (§1.2) | Arithmetic OK; **label "polar radius" NOT OK — see §3** |
| r_sphere,f = sqrt(r+^2+a_dim^2); ratio to r+ | 1.7666898791M; x1.0777589785 | Derived identity | OK; use to explain sphere convention |
| Embedding extents (equatorial 2Mf = 1.90407M; pole 1.47560M) | Derived numerical integration (§1.2) | Not in JSONs | **Nuanced/derived only** — omit from page copy unless the parent wants the embedding caveat with method stated |
| kappa-hat at chi_f (per Mf) | 0.2096036507 linear-interp; 0.2096088961 analytic (~0.2096; 0.20961 at 5 dp) | `horizons.json` grid + note formula | OK; state interpolation/analytic rounding, do not over-claim digits |
| kappa in total-M units, kappa*M | 0.2201697938 | Derived (kappa-hat/Mf) | OK only with units stated; do not mix with kappa-hat |
| T_H at 62.7 Msun, chi_f | 0.8250401838 nK (array interp); 0.825061 nK (constants) | `horizons.json` `T_H_nK_for_62p7Msun` | OK; **nuanced**: 62.7 Msun scaling (GW250114 remnant mass label), not a BBH:0305 physical temperature |
| Prefactor hbar*c^3/(2pi*G*k_B*M_sun) | 2.467992e-07 K; /62.7 = 3.936191861 nK per unit kappa-hat | `horizons.json` note (recomputed) | OK |
| T_H*Mf (geometric) | 0.0333602919 (= kappa-hat/(2pi)) | Derived | OK with units stated |
| Existing 2D disk radii sqrt(A/pi) | 2.1681637097 / 1.7542957579 / 3.5333797582 M | Derived; `media.json` quotes 2.17/1.75/3.53 | OK; always distinguish from sphere radii (factor 2) |
| GW250114 inset areas (if referenced) | Ai = 108,865, Af = 171,248 (GM_sun/c^2)^2, ratio 1.573 baseline chi_i = 0; sensitivity chi_i = 0.25: 107,137, ratio 1.598 | `area_theorem.json` gw250114 | OK; **nuanced**: component spins unknown, baseline assumes chi_i = 0 |
| Af > Ai at 4.4 sigma (GW250114) | 4.4 sigma at t_< = -40 t_M | `docs/05` §2.2/§4.4 (Abac et al. arXiv:2509.08054) — **not** in `area_theorem.json` | **Nuanced**: independent pre/post inference; never attach this significance to the plug-in/viz (docs/05 guardrail); Detector tab owns it |
| "Areas are not measured Horizons.h5 apparent-horizon areas" | — | `area_theorem.json` notes; `docs/05` §2.3 footnotes 1–2 | OK — required guardrail; true initial horizons are tidally distorted and already grow during inspiral, so the isolated sum likely understates true initial Ai (docs/05 §2.3) |
| New GIF capture stats (frames, duration, timeline fractions, separations) | Not in any JSON | Sibling capture, pending | **Do not state** until captured and verified; not invented in §2c |

---

## 3. Discrepancies flagged (brief numbers that could not be verified as stated)

1. **"Polar radius a = chi_f*Mf ~ 0.659M" — arithmetic verified, physical
   label not verified and incorrect as a horizon extent.** The product is
   0.6588878949M in total-M units, but `a` is the Kerr spin length parameter,
   not a polar semi-axis of the horizon. Companion tests: (i) in
   Boyer-Lindquist coordinates the horizon is at r = r+ = 1.639M for all
   polar angles; (ii) an oblate spheroid with equatorial semi-axis r+ and
   polar semi-axis a_dim would have area 21.53M^2, not Af = 39.22M^2
   (Python check, §1 run); (iii) the derived Euclidean embedding has
   pole-to-centre extent 1.47560M, not 0.659M. No replacement value has been
   invented for page copy: the draft copy in §2 avoids calling 0.659M a polar
   radius and instead says the sphere radius is `sqrt(r+^2+a^2)` by
   construction and is not a horizon extent. If the sibling shader draws a
   flattened spheroid using a_dim as a polar semi-axis, flag it — its surface
   area will not match Af.
2. **r+ ~ 1.640M (brief) vs exact recomputation 1.6392253874M.** Difference
   +0.0008M (+0.05%); "1.640M" is fine at 2–3 significant figures (1.64M) but
   is not the 3-decimal rounding (that is 1.639M). All other brief values
   verify at their stated precision: sphere radii 1.084/0.877/1.767,
   Mf = 0.95203, chi_f = 0.692085, kappa-hat ~ 0.2096, T_H ~ 0.825 nK.
3. **Brief T_H shorthand omits hbar/k_B.** `T_H = kappa-hat/(2pi)*(c^3/GM)`
   is dimensionally geometric-units only; for kelvin the factor
   `hbar*c^3/(2pi*G*k_B*M_sun) = 2.467992e-07 K` (at 62.7 Msun, 3.936 nK per
   unit kappa-hat) must be included, as shown in §1.4. The numeric value
   0.825 nK itself verifies.
4. **kappa-hat interpolation vs analytic digits.** Linear interpolation on
   the 0.01 `horizons.json` grid gives 0.209604; the analytic formula gives
   0.209609. Both are "0.2096"; the site's existing "0.20961" is the analytic
   rounding. Do not present 0.20961 as a linear-interpolation result.
5. **Nothing else in the brief was found unverifiable.** In particular the
   three areas match `area_theorem.json` bbh0305 exactly (bit-for-bit), and
   the kappa/T_H grid values used above are tabulated in `horizons.json`.
   Capture-specific numbers for the new GIFs are absent from all JSONs by
   necessity (sibling work in parallel) and are flagged "do not state" in
   the audit rather than filled in here.
