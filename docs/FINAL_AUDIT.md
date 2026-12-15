# Final site audit — ringdown-source-factors

**Date / status:** Drafted 2026-12-15 (this audit pass). A single self-contained
record for a fresh reader: what the project is, what the website contains,
what reproductions actually achieved, what checks pass or fail, and what is
still open. Everything below was verified on disk during this pass
(file reads, greps, live JSON counts, and a live run of
`website/tests/check_assets.py` + `node website/tests/test_core.js`),
except where a line is explicitly marked *reported* (evidence in
`website/TEST_REPORT.md` from in-app-browser sessions, not re-driven here).

**Repo root:** `ringdown-source-factors/` (git, branch `main`, no remote;
HEAD at draft time `d2ee64b` "Quality round: rotational tidal lag in
binary+horizons, audit fixes site-wide", plus uncommitted in-flight work —
see §7.4).

> **In flight at draft time — parent to re-verify:**
> 1. **Hero quality tiers** (`website/hero/blackhole.js`, uncommitted):
>    step budgets raised 64/48/48/32 → **128/112/96/80**, loop cap 64 → 160,
>    radius-aware step size, wider disk sampling. Intended to stop every
>    tier timing out before the lensed back-disk crossing. Perf on a real
>    GPU is **unverified** (roughly 2× the ray-march work at top tier).
> 2. **MergerSync tab integration** (`website/mergersync/`, new folder;
>    embeddings in the Binary and Detector tabs; 3 gallery entries):
>    landed in the working tree *during* this audit, so counts moved
>    mid-pass (media 38 → **41**). One live test failure resulted (§6, §7.4).
>
> Everything else in this document is settled/committed state.

**How to read the numbers:** counts quoted as "live" were recomputed from
disk this pass (method in §3.0). Where older documents disagree with disk,
disk wins and the discrepancy is listed in §7.5.

---

## 1. What this project is

A staged reproduction and extension of Aditya Sharma's UT Austin senior
honours thesis (Dec 2022), *Extracting Source Factors from the Ringdown of
Binary Black Hole Mergers*. The thesis claim under test is the factorisation

$$C_{lmn} = E_{lmn}\,T_{lmn}\qquad\text{(thesis Eq. 24)}$$

where each ringdown overtone amplitude $C_n$ splits into a universal Kerr
excitation factor $E_n$ (funny-modal/source-independent, from MST/Leaver
theory) and a merger-specific source factor $T_n$. The protagonist
simulation throughout is **SXS:BBH:0305** (remnant $M_f = 0.9520329\,M$,
$\chi_f = 0.6920852$, $t=0$ aligned to peak $|h_{22}|$).

The arc, in folder order under `reproduction/`:

| Stage | Folder | What it is |
|---|---|---|
| 1 | `01_thesis_python_mathematica/` | Thesis recreation with its own division of labour: Python (`qnm` + SXS data) for frequencies/fits, Mathematica (KerrMSTNu/KerrLeaverNu) for MST excitation factors. |
| 2 | `02_thesis_python_only/` | Pure-Python port of the Mathematica MST step (`mpmath` + `qnm`, no Mathematica), validated against stage 1. |
| 3 | `03_modern_papers/` | Ten post-thesis papers (2022–26), one folder + `EXPLANATION.md` each (§5.3). |
| 4 | `04_foundations_mathematica/` | Mathematica Kerr photon-orbit/ISCO/horizon/$b_{\rm crit}$ table feeding the website (§5.5). |
| 5 | `05_more_papers/` | Five further paper audits (Mitman/Bucciotti, Dhani, Gao-greedy, Baibhav, BMS/CCE), integrated into the website (§5.4). |

Around the reproductions sit: `docs/` (thesis extraction, SXS/tooling
audits, the mismatch late-rise investigation 03a–c, and the 3D-quality
audit), `references/` (thesis refs + modern-paper catalog, ~35 PDFs on
disk), `data/sxs/` (BBH:0305 waveform/metadata, Oshita ratio tables, the
archived 589-sim thesis sweep), `visuals/` (the original 5 GIFs + 1
Teukolsky-potential figure with per-visual physics guides), `tests/`
(top-level verifiable suites, §8), and **`website/` — a static,
no-build, no-CDN site** (must be served over HTTP; `fetch()` of JSON
fails on `file://`, where charts show a graceful error instead). The
website is a research-field "lab notebook": every chart plots the
project's own reproduced numbers, and every animation is either a
capture of a live page on the site or a figure from the reproduction
stages.

**Conventions that recur everywhere** (HANDOFF §9, restated because
getting these wrong silently corrupts comparisons):

- $G=c=1$. `qnm`-package frequencies are in **remnant-mass** units
  ($M_f\omega_{220} = 0.5291 - 0.0811i$); fit start times/coefficient
  tables are in **total-mass** units ($M=1$: $\omega_{220}=0.5558/M$,
  $\tau_{220}=12.33\,M_f = 11.74\,M$). Every file/figure must say which.
- $h \sim e^{-i\omega t}$, $\mathrm{Im}\,\omega<0$, $\tau=-1/\mathrm{Im}\,\omega$.
- Mismatch is thesis Eq. 21, $1-\mathrm{Re}\langle NR,\mathrm{model}\rangle/
  (\|NR\|\,\|\mathrm{model}\|)$, with linear least-squares refit per
  (start time $t_0$, overtone count $N$) over the fixed Giesler window
  $[t_0,\ t_{\rm peak}+90M]$.
- SXS v3 waveforms *contain* gravitational-wave memory (v2-era files do
  not); Giesler-convention comparisons remove it per-simulation
  (`remove_memory`, relaxation time 1375.5$M$ for BBH:0305). This one
  fact explains the whole late-time mismatch "rise" (§5.2, docs/03a–c).
- Mathematica must be pinned to the activated **14.3** kernel; bare
  `wolframscript` defaults to an unactivated 15.0 and license-errors
  (§8.1). This caused the project's earliest false alarm.

Corrections to the thesis established by the reproduction (detail in
stage-1/stage-2 READMEs): the "flat-$T$" ladder is a $t_0=0$ slice only
(it changes shape qualitatively at $t_0=5\ldots25M$); the thesis
hardcoded $E$ from Oshita's $j=0.7$ column while $\chi_f=0.6921$
(0.7–4.2% high); its Python MST backend was a `NotImplementedError`
scaffold (tabulated lookup only); and "the $n=8$ mode vanishes /
Leaver fails" is false for the ordinary branch — $\omega_{228}$ exists
and converges ($\omega_{228}(a{=}0.692)=0.41945-1.49463i$ in $M_f$
units); the `qnm` spin-sequence $n=8$ root is the unconverged
algebraically-special branch.

---

## 2. Site map

### 2.0 Frame: header, themes, print

- **Two-row sticky header** (`website/index.html`, `.site-nav`):
  row 1 = brand "Ringdown." (→ `#top`), utility links (Story,
  Animations, Papers, Data), and the **theme toggle**; row 2 = the tab
  bar (`role="tablist"`, 13 `role="tab"` buttons, §2.1). Tab activation
  scrolls the panel top to just below the measured sticky header
  (114 px desktop; *reported* in TEST_REPORT).
- **Themes:** light "paper/scholar" is the default (flat paper
  background — an earlier notebook-ruling background was removed —
  serif display headings, framed hero plate); dark theme via
  `html[data-theme="dark"]` (warm ink), persisted in
  `localStorage['ringdown-theme']`, falling back to
  `prefers-color-scheme`, then light (`js/tabs.js:322–387`). Charts
  recolor via CSS variables on toggle (*reported* verified both themes).
- **Container:** 1360 px; tab bar shares the container inset with the
  brand (Δx = 0; *reported*).
- **Overview-as-tab:** the landing hero + story live in
  `panel-overview`, the first of the 13 panels — there is no separate
  non-tab landing scroll. Exactly one panel is visible at a time;
  hidden canvases are `display:none` (0-size), so charts redraw *after*
  a panel becomes visible (`js/tabs.js`, `js/tabcharts.js`).
- **Print:** `@media print` in `css/style.css` forces white background/
  black text, hides nav/hero-controls/scroll-cue/skip-link, and hides
  `#bh-canvas` + hero overlay (so the printed hero plate is blank — a
  known pre-existing cosmetic defect, §7.3). Cards lose shadows; links
  render black (URLs are not expanded — audit nit).
- **Scripts (end of body, in order):** `hero/blackhole.js`, `js/core.js`,
  `js/charts.js`, `js/tabcharts.js`, `js/gallery.js`, `js/tabs.js`.
  (`js/lightbox.js` exists on disk and is referenced by name in
  `gallery.js`; there is no separate `<script>` tag for it in
  `index.html` — see §7.5.) Styles: `css/style.css` + `css/animations.css`
  (gallery/lightbox enlargement), plus an inline SVG favicon.
- **No-JS / offline:** static HTML carries final SXS counter numbers
  and a static factorisation table as no-JS fallbacks; the site needs
  no network (all assets local).

### 2.1 The 13 tabs (live-verified: 13 `data-tab` = 13 panels)

Order is binding in the header: **Overview · Ringdown · Excitation ·
Nonlinear · Horizons · Binary · Detector · Foundations · Shadows ·
Surrogates** (10 field tabs) — divider — **Animations · Papers · Data**
(3 utility tabs, class `tab--utility`).

| # | Tab (id / panel) | Contents (live-verified from `index.html`) |
|---|---|---|
| 1 | **Overview** (`overview`) | Hero Plate I (live WebGL canvas, §3.1) + controls; "A bell, a merger, and a factorisation" story; headline stat cards (best mismatch, peak overtone $n=5$, $\chi_f$, 3,756 SXS sims) with animated counters; thesis-in-one-paragraph with the $C=E\times T$ equation. |
| 2 | **Ringdown** (`ringdown`) | Overtone explorer chart (interactive $N$, $t_0$ sliders; §3.2) → **ringdownviz iframe** → mismatch explorer chart → QNM spectrum-vs-spin chart → stage-5 Gao-greedy chart → per-tab papers row. |
| 3 | **Excitation** (`excitation`) | $C=E\times T$ factorisation bars (`#factor-bars`, no-JS static table fallback) → **excitationviz iframe** → Lo-comparison chart → MST $f_n$-coefficients chart → papers row. |
| 4 | **Nonlinear** (`nonlinear`) | Quadratic-mode mismatch chart (stage 3.3/3.4) → **nonlinearviz iframe** → stage-5 Mitman (4,4) chart → papers row. |
| 5 | **Horizons** (`horizons`) | Area-theorem chart (`horizons-canvas`) → **horizonsviz iframe** (3D horizon merger) *above* the kept 2D area-theorem GIF → papers row. |
| 6 | **Binary** (`binary`) | Chirp-track chart ($f_{\rm inst}(t)$) → **binary iframe** (no-disk shader) → **mergersync iframe `?view=chirp`** *(in flight, §7.4)* → papers row. |
| 7 | **Detector** (`detector`) | GW250114 $f$–$\tau$ chart with mass slider → detector spectrogram GIF (static `<img>`) → **mergersync iframe `?view=spec`** *(in flight)* → stage-5 Baibhav bias chart → papers row. |
| 8 | **Foundations** (`foundations`) | **foundationsviz iframe** (wavepacket on the real scalar barrier) → Teukolsky-potential figure (`<img>`) → spherical–spheroidal mixing chart → stage-5 Dhani mirror chart → stage-5 Dhani $h_{32}$-mixing chart → stage-5 BMS/CCE chart → papers row. |
| 9 | **Shadows** (`shadows`) | Photon-orbit radii-vs-spin chart (`photon-canvas`, from stage-4 Mathematica data) → **photon iframe** (equatorial Kerr geodesics) → papers row. |
| 10 | **Surrogates** (`surrogates`) | **surrogatesviz iframe** (Pacilio GP surface) → NRSur3dq8_RD remnant-check numbers (stage 3.8) → papers row. |
| 11 | **Animations** (`animations`, utility) | `#gallery-grid`: all **41** media cards (§3.4), populated by `js/gallery.js` from `data/media.json`; click → lightbox with caption + long-form "details". |
| 12 | **Papers** (`papers`, utility) | `#papers-grid`: all **24** papers (§4), filter/status badges, arXiv/DOI links. |
| 13 | **Data** (`data`, utility) | Provenance page: the BBH:0305 simulation, local data inventory, reproducibility statement (how every number was produced), and how to run the site. |

**Deep links:** `#tab-<field>` and `#panel-<field>` hash routing via
`history.replaceState` (no jump), intercepted nav anchors, legacy
anchors (`#overtones`, `#binary`, `#gallery`, …) normalised to tabs,
keyboard arrow navigation with roving tabindex and `aria-selected`
(`js/tabs.js`). *Reported* verified in TEST_REPORT (fresh load, tab
clicks, deep links, keyboard, theme toggle — zero console errors).

**Per-tab papers rows:** each field tab ends with a "Key papers in this
field" row populated from `data/papers.json` (counts *reported*:
detector 8, foundations 11, ringdown 9, nonlinear 5 links).

### 2.2 Main-page charts (19 canvases + 1 bar widget, live-verified)

| Canvas / widget | Tab | Data | Interactive? |
|---|---|---|---|
| `#bh-canvas` (hero) | Overview | procedural shader | spin/tilt/speed/pause/quality (§3.1) |
| `#overtone-canvas` + `#ov-stats` | Ringdown | `waveform.json`, `coeffs.json` | $N$ (0–7), $t_0$ sliders; stats line updates mismatch (default $N=7$, $t_0=0$: 6.73×10⁻⁷) |
| `#mismatch-canvas` | Ringdown | `mismatch.json` | hover crosshair/readout |
| `#qnm-canvas` | Ringdown | `qnm_spectrum.json` | spin slider (sanitises 0.692085 → 0.690 readout; known cosmetic, §7.3) |
| `#gao-greedy-canvas` | Ringdown | `more_papers.json` | stage-5 chart, static |
| `#factor-bars` | Excitation | `factorization.json` | bars normalised to $n=0$; static table fallback |
| `#lo-canvas` | Excitation | `lo_comparison.json` | $|B^{\rm Teuk}|$ vs $|E^{(ZB)}|$ |
| `#fn-canvas` | Excitation | `fn_coeffs.json` | MST $|f_n|$ convergence |
| `#quadratic-canvas` | Nonlinear | `quadratic.json` | linear vs +quad vs +2-quads mismatch |
| `#mitman44-canvas` | Nonlinear | `more_papers.json` | stage-5 (4,4) coupling |
| `#horizons-canvas` | Horizons | `horizons.json`, `area_theorem.json` | $\kappa(a)$, $S(a)$, $T_H$ |
| `#chirp-canvas` | Binary | `chirp_track.json` | $f_{\rm inst}(t)$ |
| `#detector-canvas` | Detector | computed in JS (Kerr $f$–$\tau$) | remnant-mass slider |
| `#baibhav-bias-canvas` | Detector | `more_papers.json` | stage-5 systematics |
| `#mixing-canvas` | Foundations | `mixing.json` | $\mu_{32\leftarrow220}(a)$ |
| `#dhani-mirror-canvas`, `#dhani-mixing-canvas`, `#bms-cce-canvas` | Foundations | `more_papers.json` | stage-5 charts |
| `#photon-canvas` | Shadows | `photon_orbit.json` (stage 4) | $r_+, r_{\rm ph}, r_{\rm ISCO}, b_{\rm crit}$ vs $a$ |
| `#surrogate-canvas` | Surrogates | `surrogate_pacilio.json` | $A_{221}/A_{220}$, $A_{330}/A_{220}$ vs $q$ |

All charts draw on panel activation (hidden-canvas resizing), honour
`devicePixelRatio`, and recolor with the theme via CSS variables.

---

## 3. Every visualisation inventoried

### 3.0 Verification method for counts

This pass recomputed, from disk: `media.json` length and kinds,
`papers.json` length/statuses, tab/panel counts and iframe `src`s in
`index.html`, canvas ids per panel, `website/data/*.json` inventory,
asset/poster/figure files under `website/assets/`, showcase-folder
contents, back-link `target` attributes, `__*_STATS__` globals, stage
folder counts, and ran the website test suite live. Because the two
sibling workstreams were editing the tree concurrently, media/iframe
counts are quoted at their **post-landing** values (41 entries, 10
iframes) with the pre-landing values (38, 8) noted where the history
matters — parent should re-run the same counts after committing the
in-flight work (§7.4).

### 3.1 Live pages (10 pages: 1 embedded canvas + 9 iframe pages)

**Shared contract** (all showcase pages, `docs/audit-3d-quality.md` S-5 —
verified consistent): deterministic stills via **`?t=<0..1>&still=1`**
(plus page-specific extras such as `?mode=`, `?view=`), stage buttons,
scrub + speed controls, `prefers-reduced-motion` handling, a stats
global for QA (`window.__*_STATS__`), a back-link to the main site with
**`target="_top"`** (no iframe recursion — live-verified on all 9
showcase `index.html` files this pass), and an "About this
visualisation" honest-note. Two known contract nits remain (§7.1):
`binary/` exposes no `__STATS__` global, and its back-link lacks the
`#tab-*` anchor its siblings carry.

| Page (folder) | Embeds in tab | Technique | Driven by real data? | Stats hook |
|---|---|---|---|---|
| **Hero** `hero/blackhole.js` (no own `index.html`; canvas `#bh-canvas` in Overview) | — (Plate I) | WebGL geodesic ray-march (64→**160-step cap, in-flight tiers**, §7.4), lensed disk plane-crossings, Doppler/redshift, starfield; 2D-canvas fallback | No — illustrative accreting hole (see honesty) | `__BH_STATS__` |
| **Binary** `binary/` | Binary | Per-pixel ray-marched geodesics, summed two-centre bending along the *bent* direction, capture + per-centre photon rings, GW ripples, merger crossfade, **tidal deformation with rotational lag** (quality round) | Schematic orbit (Newtonian centres); $\chi_f\approx0.69$ remnant | — none found |
| **Photon** `photon/` | Shadows | Flat 2D but genuine: equatorial Kerr null geodesics integrated with RK4; capture vs escape vs near-critical winding physically drawn | Yes — $r_+, r_{\rm ph}, r_{\rm ISCO}, b_{\rm crit}(a)$ (stage-4 formulas, Node-verified) | `__PHOTON_STATS__` |
| **Ringdown modes** `ringdownviz/` | Ringdown | WebGL straight-ray oblate spheroid (rewritten in quality round from a 2D disc), quadrupole wobble $\propto\mathrm{Re}\,h$, waveform strip with synced playhead | Yes — stage-1 $N=7$ BBH:0305 fit, truncatable by mode toggles; quad term ×200 *display* gain labelled, true amplitude in the sum | `__RDVIZ_STATS__` |
| **Excitation** `excitationviz/` | Excitation | Straight-ray SDF spheroid + $C=E\times T$ ladder panel | Glow envelope/tint follow the fitted $h(t)$; pattern *shape* schematic (stated) | `__EXC_STATS__` |
| **Nonlinear (4,4)** `nonlinearviz/` | Nonlinear | Sphere-traced deformed sphere; linear (4,4,0) then +quadratic 220×220 from mid-loop | Yes — stage-5 fitted amplitudes ($R=0.188e^{-0.008i}$); angular pattern $\cos4\varphi\sin^2\theta$ (true: $\sin^4\theta$) **stated on-page**, fix still open (§7.1) | `__NL_STATS__` |
| **Foundations** `foundationsviz/` | Foundations | 3D heightfield of the **real** $s=0$, $(2,2)$ scalar tortoise barrier ($V_{\max}=0.4896$ at $r^*=2.266\,M_f$) | Barrier yes; wavepacket schematic (no carrier fringes yet, §7.1) | `__FOUND_STATS__` |
| **Surrogates** `surrogatesviz/` | Surrogates | Heightfield + viridis colour of the real Pacilio GP grid (13×11), $\chi_{\rm eff}$ slice, BBH:0305 marker | Yes — `surrogate_grid.json`; camera timeline a pure function of $t$ (pixel-deterministic) | `__SURROGATES_STATS__` (+ `__SURR_STATS__` alias) |
| **Horizons** `horizonsviz/` | Horizons | Sphere-traced smooth-min SDF merger; **tidal lag deformation** (ε→0.27, δ→~32°; tips meet before sphere-touch) — implemented in working tree pre-audit, verified live in audit | Schematic $A(t)$ (2D area GIF kept below it) | `__HZ_STATS__` |
| **MergerSync** `mergersync/` *(in flight)* | Binary (`?view=chirp`) + Detector (`?view=spec`) | Synced duo: binary shader (left, via `BinaryMerger.setT`) beside real-data panel (right): STFT spectrogram or $f_{\rm inst}$ track on **one shared clock** warped so coalescence $u\approx0.66 \leftrightarrow t_{\rm rel}=0$ | Right panel yes — STFT of `conj(h22)` (`spectrogram_grid.json`, Hann 102.4$M$, hop 6.4$M$, −28 dB clip) + `chirp_track.json`; left panel schematic | `__MSYNC_STATS__` |

**Quality ratings** (from `docs/audit-3d-quality.md`, against the binary
page as reference bar; only hero + binary + photon actually bend light):
hero *Meets* (caption defect H-1/H-2 since fixed, §6), binary *Meets*
(the bar), photon *Meets* in its class, nonlinear/foundations/
surrogates/horizons *Close*, ringdownviz/excitationviz *Below* before
the quality round. Post-quality-round state per TEST_REPORT §"Quality
round": ringdownviz rewritten WebGL with limb rename + $b_{\rm crit}$
reference circle; tidal lag in binary + horizonsviz; photon captions
de-numbered (live text verified this pass: "the readout tracks current
values"); excitation on-page schematic disclaimer added.

### 3.2 Honesty labelling per item (status at draft time)

The site's rule: **no retained-vacuum-modelling item may imply a disk,
a material surface, or a photon ring that is not there.** Current state:

| Item | Labelled honestly? | Evidence |
|---|---|---|
| Hero (only disk on the site) | **Yes — labelled exception.** Plate I caption (live-verified): *"A solitary Kerr-like hole (not the BBH:0305 remnant): light from behind it, including an illustrative accretion disk that this vacuum merger does not have, is bent around its photon ring… Schwarzschild-like bending — not numerical-relativity data."* Fixes audit H-1/H-2. Spin affects ISCO/photon-ring size only (geodesics are Schwarzschild) — now in the caption. | `index.html` Plate I |
| Binary, MergerSync-left | Yes: "No accretion disk: a vacuum binary merger has none — the glow here is lensed starlight and the photon ring" (aria + honest-note). Tidal-lag mention added in quality round. | `binary/index.html`, `mergersync/index.html` |
| Photon | Yes: "Illustrative numerical integration — not a radiative-transfer image"; $b_{\rm crit}(a{>}0)$ explicitly *not* the shadow diameter (only at $a=0$ is $2b_{\rm crit}=6\sqrt3\,M$). Sweep captions no longer contradict the readout (P-1 fixed). | `photon/index.html`, `photon-viz.js:250–251` |
| Ringdownviz | Yes after rename: Fresnel **limb rim at body radius — "NOT a photon ring and NOT a shadow"** (title, aria, honest-note, shader comments, README); dashed $b_{\rm crit}\approx3.58\,M_f$ circle labelled "reference only — straight rays". R-1 fixed. | `ringdownviz/index.html:202,240` |
| Excitationviz | Mostly: on-page schematic disclaimer added; glow follows the fit, pattern shape schematic. Residual: rigid solid spheroid still reads as a material body (E-1 restyle is the open M-effort item, §7.1). | `excitationviz/index.html` |
| Nonlinearviz | Yes: pattern $\sin^2\theta$ vs true $\sin^4\theta$, ×2 deformation gain, (4,4,1) omission, $t=0.5$ model-comparison switch all stated on-page. | `nonlinearviz/index.html` |
| Foundationsviz | Yes: scalar (not gravitational) barrier, schematic packet, illustrative 50/30/20 split stated. | `foundationsviz/index.html` |
| Surrogatesviz | Yes — the honesty model for the site: slice restriction, height exaggeration, sklearn-version caveat, 20$M$ native time all on-page. (GP-uncertainty clause S-3 was still open at audit; parent to confirm.) | `surrogatesviz/index.html` |
| Horizonsviz | Yes: tidal elongation + lag stated; sphere-vs-Kerr-oblateness, schematic $A(t)$, no-disk, stretched timescales stated. Straight-ray starfield disclosure (HZ-2) per audit still to confirm on-page. | `horizonsviz/index.html` |
| MergerSync | Yes: warp stated on-page (binary loop stretched/schematic; right window real BBH:0305 time); STFT ±51$M$ smearing stated in README/media details. | `mergersync/README.md`, `media.json` |
| Charts (main page) | Yes: every chart caption states units ($M$ vs $M_f$), window $[t_0,t_{\rm peak}+90M]$, memory-removed vs raw curves, and status (PARTIAL etc.) where a paper is only partly reproduced. | `index.html` captions |

**"Photon ring" usage audit (live grep this pass):** the phrase now
appears only where a true photon ring/shadow exists — hero (closest-
approach ring from the ray-march), binary + mergersync (per-centre
closest-approach glows), photon (the prograde photon orbit at
$r_{\rm ph}$) — or in explicit negations ("not a photon ring" in
ringdownviz everywhere). No live `horizonsviz.js` hits remain (audit
HZ-3 code-comment misnomer appears fixed). Remaining mentions in
`website/AUDIT.md`/`INTERFACE_CONTRACT.md` are historical documents.

### 3.3 GIF gallery + figures

- **Gallery (Animations tab): 41 entries** = **35 animations + 6 figures**
  (live count; was 38 = 32 + 6 before MergerSync landed).
  Composition: 5 original `visuals/` GIFs (inspiral–ringdown waveform,
  overtone superposition, mismatch-vs-$t_0$, factorisation slow,
  QNM-spectrum-vs-spin) + spectrogram + area-theorem GIFs + 4 binary
  shader captures + 3 each from photon, ringdownviz, excitationviz,
  nonlinearviz, foundationsviz, horizonsviz, surrogatesviz, and
  mergersync (in flight) = 35; figures = Teukolsky potential + stage-1
  Figs. 1–5.
- **Posters:** 35 PNG posters in `website/assets/posters/` — exactly
  one per animation (live-verified), used as `<img>` previews/lightbox
  stills. (`visuals/`-origin GIFs are the exception that proves the
  rule in reverse: `excitation_source_factorization.gif` (non-slow)
  sits in `website/assets/` but is **not** in `media.json` — the slow
  version is the gallery entry. It is the only top-level GIF without a
  gallery entry or poster.)
- **In-panel GIF figures:** `<img>` cards for `horizons_area_theorem.gif`
  (Horizons tab) and `detector_spectrogram.gif` (Detector tab) sit
  beside their tabs' live embeds; `teukolsky_potential.png` sits in
  Foundations. Known cosmetic (*reported*): 640 px panel GIFs shown
  ~1300 px wide are soft in-panel (sharp in the gallery).
- **Every gallery entry** carries `title`, `caption` (one line,
  claim-stating, with honesty qualifiers such as "(visualisation)" or
  "(shader)", and exact frame counts/provenance in `details` —
  live captures state `?t=&still=1` provenance, timescales stretched,
  and what is real vs schematic). All GIFs < 8 MB (largest:
  `nonlinearviz_full_sequence.gif` 7.67 MB). Lightbox verified
  (*reported*). Each showcase folder keeps its own `media_entries.json`
  (3 entries each; binary's entries live directly in `media.json`) and
  a `capture_gifs.py` to regenerate captures deterministically;
  raw QA frames (`qa*/`) are regenerable and intentionally uncommitted.

---

## 4. Data inventory

### 4.1 `website/data/*.json` (17 files, live-verified) + generators

| File | Purpose | Source stage / generator |
|---|---|---|
| `waveform.json` (151 KB) | BBH:0305 $h_{22}$ window around peak (t rel. peak) | Stage 1 · `data/sxs/h0305.npz` · `generate_data.py` |
| `coeffs.json` | $C_n$ at $t_0=0,10,20$ + $\omega_{nlm}$ (total-mass units), $M_f$, $\chi_f$ | Stage 1 fits |
| `mismatch.json` | Memory-removed v3 mismatch scan ($N=0\ldots7$ main curves) + raw-v3 $N=0/N=7$, Lev5–Lev6 resolution floor, extraction floor, digitised Giesler Fig. 1 overlays (to $t_0=+50M$) | Stages 1 + 03b/03c investigation · `make_mismatch_final.py` (supersedes `make_mismatch_nomemory.py`) |
| `qnm_spectrum.json` | $M_f\omega_{nlm}(a)$, $a=0\ldots0.95$ step 0.025, $n=0\ldots7$ | `qnm` (WSL) |
| `factorization.json` | $C/E/T$ ratios at $a=0.6921$, $t_0=0$ | Stages 1–2 |
| `lo_comparison.json` | Lo et al. $B^{\rm Teuk}$ vs stage-2 $E^{(ZB)}$, $a=0.692085$ | Stage 3.1 |
| `fn_coeffs.json` | Stage-2 MST $|f_n|$, $n=-15\ldots15$, at $\omega_{220}$ | Stage 2 `MSTRecurrence.fn_coeffs` |
| `quadratic.json` | Linear vs +quad vs +2-quads mismatch vs $t_0$ | Stage 3.3 `quadratic_fit_0305.csv` |
| `mixing.json` | Spherical–spheroidal $\mu_{32\leftarrow220}(a)$ (BK14 fits) | `postmerger` · `generate_tab_data.py` (WSL bbh-simulation) |
| `surrogate_pacilio.json` | Pacilio `3dq8_20M` $A_{221},A_{330}$ vs $q$ at $\chi_{1z}=0.3,\chi_{2z}=0$, $t_0=20M$ | Stage 3.7 `postmerger` |
| `chirp_track.json` | $f_{\rm inst}(t)=-d(\arg h_{22})/dt/2\pi$ (median-deglitched), $|h_{22}|$ | `h0305.npz` |
| `photon_orbit.json` | $r_+, r_{\rm ph}, r_{\rm ISCO}, b_{\rm crit}$ vs $a$ (100 pts, $M=1$) | **Stage 4 Mathematica** `photon_orbit.wls` (do not hand-edit; rerun script) |
| `horizons.json` | $\kappa(a)$, $S/\pi M^2(a)$, $T_H$ for 62.7 $M_\odot$ | `generate_realms_data.py` (Kerr formulas) |
| `area_theorem.json` | Isolated-Kerr $A_1+A_2$ vs remnant $A_f$ for GW250114 + BBH:0305 | `generate_realms_data.py` |
| `more_papers.json` (65 KB) | Stage-5 chart series: Mitman (4,4) quad, Dhani mirrors+mixing, Gao greedy, Baibhav bias, BMS/CCE — keys: `metadata, mitman_44_quadratic, dhani_mirrors_mixing, gao_greedy, baibhav_systematics, bms_cce_frames` | Stage 5 · `generate_more_papers_data.py` |
| `media.json` | **41** gallery entries `{title, src, caption, details, kind}` | Showcase `media_entries.json` files + `visuals/` (merged by parent) |
| `papers.json` | **24** papers `{year,title,authors,arxiv,doi,url,status,blurb}` — status mix: REPRODUCED 5, PARTIAL 16, SCAFFOLD 3 (live count) | Stage 3 + stage 5 + background literature |

Generators on disk: `generate_data.py`, `generate_tab_data.py` (WSL
bbh-simulation venv — has `postmerger`/`qnm`/`mpmath`),
`generate_more_papers_data.py`, `generate_realms_data.py`,
`make_mismatch_final.py`, `make_mismatch_nomemory.py` (superseded).
Showcase-local data (not in `website/data/`): `surrogatesviz/surrogate_grid.json`
(real Pacilio grid), `mergersync/spectrogram_grid.json` (STFT grid;
regenerate via `mergersync/build_spectrogram_grid.py`).

**Caveat on `papers.json` statuses:** they are site-facing simplifications
and do not map 1:1 onto EXPLANATION statuses — e.g. the three GW250114
entries carry PARTIAL/PARTIAL/SCAFFOLD while stage 3.9's own verdict is
"PARTIAL (scaffold)". Use §5 for reproduction truth, `papers.json` for
display badges.

### 4.2 Reproduction results locations

| Stage | Results live at | Website consumes |
|---|---|---|
| 1 | `reproduction/01_thesis_python_mathematica/results/` — `fit_summary.json`, `sweep_summary.json`, `figures/fig1…fig11*.png`, `tables/`; `mathematica/results/excitation_factors_mathematica.csv`; mismatch investigation in `results/investigation/` (03b) + `investigation2/` (03c final) | Figs. 1–5 → gallery; fits → `waveform/coeffs/mismatch.json` |
| 2 | `reproduction/02_thesis_python_only/results/` — `stage2_summary.json`, `tables/{excitation_factors_python, excitation_comparison, convergence_checks, source_factor_ratios_python}.csv`, 2 figures | `factorization.json`, `fn_coeffs.json`, `lo_comparison.json` (E^(ZB) side) |
| 3 | Per-paper `results/` (23 files: summaries JSON + CSVs + figures) under each `NN_*/` folder; inputs in `data/` where mirrored (Lo s=-2 tables, Kubota a=0.700 tables) | `quadratic/mixing/surrogate_pacilio/lo_comparison.json`, detector chart inputs |
| 4 | Output **is** `website/data/photon_orbit.json` (generated, checked in twice-recomputed: Mathematica 30-digit checks <10⁻¹⁰ + independent Python recompute ≤1.1×10⁻¹³) | `photon-canvas` (Shadows tab) |
| 5 | Per-paper `results/` (54 files: `summary.json`, coupling/amplitude/mismatch CSVs, fit-overlay figures) | `more_papers.json` (6 charts) |
| — | `data/sxs/`: `h0305.npz`, `metadata_0305.json`, Oshita ratio CSVs, `thesis_sweep_2022/` (589-sim coeffs/qnm/Nu/qnmExF), `sweep_ids_chi_065_075.json` | sweep chart numbers, `chirp_track.json` |

---

## 5. Reproduction status table

Statuses below are taken from each folder's `EXPLANATION.md` status line
(stage 3/5 — live-grepped this pass) or stage README/test report
(stages 1, 2, 4), cross-checked against `reproduction/03_modern_papers/README.md`
and `tests/test_report.md`. Headline numbers are the ones the tests assert.

### 5.1 Stages 1–2 (thesis)

| Stage | Headline verified result |
|---|---|
| **1 — Python + Mathematica** | Best mismatch **6.63×10⁻⁷** ($N=7$, $t_0=-0.7M$, window $[t_0,+90M]$; at $t_0=0$, mismatch by $N$: 0.184, 0.0217, 0.00224, 2.37e-4, 2.59e-5, 3.05e-6, 8.06e-7, 6.73e-7 ✓ thesis Fig. 4). $|C_{22n}|$ at $t_0=0$, $N=7$: [0.976, 4.279, 11.620, 23.596, 33.793, 29.904, 14.341, 2.893] (peaks $n=4$ this sim; 589-sim sweep mean/median peak **$n=5$ at all 6 start times × 3 spin bins** ✓ Figs. 6–7). Mathematica $E^{(O)}$ vs Oshita Table I ($a=0.7$) within **+0.35%**, Table IV ($a=0.692085$) within **0.4%** (test bound ≤0.30% on the tabulated subset); $E^{(ZB)}$ at $a=0.8$ vs Zhang–Berti Table VI **exact to 4 digits**. Eq. 23 offset-$d$ test: 6.73e-7 → 3.38e-7 (thesis "did not change" ≈ factor-2 at the floor). |
| **2 — Python-only MST** | $|E^{(ZB)}|$ vs stage-1 Mathematica ~10⁻⁵ rel.; $|E^{(O)}|$ max dev **0.079%** (PCHIP $t_s$; tests assert <0.2%) vs Oshita Tables I/IV ≤~0.5–1%. $|T|$ ratios ($t_0=0$): [1, 1.080, 1.270, 1.471, 1.486, 1.245, 0.735, 0.202] vs Oshita IV within ~2.5%. Convergence drifts ≤0.001%. Full run ~810 s (one $a=0.8,n=0$ ν-continuation took 518 s once; typical mode ~10 s). **Open:** ordinary-branch $E_{228}$ + full spin grid $E(a)$ not yet computed (§9). |

### 5.2 The mismatch late-rise (docs/03a–c — why the website curve looks flat)

SXS v3 `Strain_N2` contains a constant memory offset **1.178×10⁻⁴** in
$h_{22}$ for $t>60M$. Exact fits $[t_0,90]M$, $N=7$, at $t_0=60M$: raw v3
**7.964e-4** → memory-removed **2.123e-5** (×37.5) → v2 file 1.723e-5;
nomem↔v2 ratio ≤1.23 everywhere (plateau to $t_0\approx30M$ restored, as
in Giesler Fig. 1). The residual rise to ~2×10⁻⁵ at $t_0=60M$ is common
to v2 and nomem-v3 (dataset tail/systematics; Lev5–Lev6 phase-aligned
floor over $[60,90]M$ = 2.5e-6, ~8× below fit level — the naive
own-peak "floor" of 3e-2 is a phase-alignment artefact and must never
be quoted). **The website's main mismatch curve is the memory-removed
scan** (`data/mismatch.json`, with raw/floor/Giesler overlays labelled).

### 5.3 Stage 3 — 10 modern papers (`03_modern_papers/`, statuses live-verified)

| # | Paper (arXiv) | Status (EXPLANATION) | Headline number |
|---|---|---|---|
| 3.1 | Lo, Sabani & Cardoso (2504.00084) | REPRODUCED (cross-val.) | $\omega$ exact vs `qnm` (max diff 1.5e-7); $B^{\rm Teuk}/E^{(ZB)}$ smooth, $n$-dependent 0.060→0.030 ($a=0.692$) — different normalisation, not a constant rescale |
| 3.2 | Gao et al. (2502.15921) | PARTIAL | Supported-mode diagnostic on stage-1 grid: ≥5 modes at $t_0\approx0M$, ≤1 at $+20M$ (full greedy implementation is stage 5.3) |
| 3.3 | Cheung et al. (2310.04489) | PARTIAL | +quadratic (220×220): $t_0=-10M$ mismatch 6.44e-7→4.03e-7 (→1.71e-7 with 2 quads); $t_0=-5M$: 1.31e-6→6.64e-7 (→2.17e-7); $|A_{\rm quad}/C_0|$ = 0.060/0.014 |
| 3.4 | Giesler et al. (2411.11269) | PARTIAL | Shared quadratic test with 3.3 (same script/results; folder carries the Giesler-side discussion) |
| 3.5 | Oshita & Cardoso (2407.02563) | REPRODUCED | $t_s$ interpolation: **PCHIP ≤0.08%** vs Mathematica; linear −1.2% at $n=7$ |
| 3.6 | Kubota & Motohashi (2509.06411) | PARTIAL | Prediction rel. L2 $[10,210]M$ = **1.1×10⁻³**; plain-LSQ extraction $n=2$ err 4.4% (their iterative method <n=3 is next, §9) |
| 3.7 | Pacilio et al. (2408.05276, `postmerger`) | REPRODUCED (2,2,0/1, matched extraction) | $A_{220}$@20$M$ −0.4% (0.1766 vs 0.1773); $A_{221}/A_{220}$ ✓ only under matched 2-mode extraction (0.129 vs 0.125±0.010; joint $N=7$ gives 0.381 — definition trap, never mix) |
| 3.8 | Magaña Zertuche et al. (2408.05300, NRSur3dq8_RD) | REPRODUCED | $M_f$ −0.001%, $\chi_f$ +0.004%, $|A_{220}|$ −0.69%, $|A_{221}|$ −2.14% (amps ≲2%, remnant ~10⁻⁴) |
| 3.9 | LVK GW250114 (2509.08099) | PARTIAL (scaffold) | Kerr frequencies at remnant only: $f_{220}=270.03$ Hz, $\tau_{220}=3.789$ ms, $\tau_{221}=1.253$ ms ($M_f=62.7\,M_\odot$, $\chi_f=0.68$). No detector data/pipeline rerun |
| 3.10 | Scheel et al., SXS v3 (2505.13378) | REPRODUCED | **4,170** rows / **3,756** non-deprecated ✓; $\chi_f\in[0.65,0.75]$: 1,341 (1,188 non-depr.); +initial $q\in[1,2]$: 597; +ref $q\in[1,2]$ & ecc≤0.01: **590 exactly** = thesis filter |

### 5.4 Stage 5 — 5 more paper audits (`05_more_papers/`, statuses live-verified)

| # | Paper(s) | Status (EXPLANATION) | Headline number |
|---|---|---|---|
| 5.1 | Mitman (2208.07380) + Bucciotti (2405.06012/2406.14611) | PARTIAL | (4,4) quad coupling $R=0.188e^{-0.008i}$ @ $t_0=20M$ (Mitman band 0.15–0.20; Bucciotti Schwarzschild $0.154e^{-0.068i}$); fair mismatch gain 23.7×, not ~100×; spheroidal–spherical mixing omitted |
| 5.2 | Dhani (2010.08602) + Dhani & Sathyaprakash (2107.14195) | REPRODUCED (full mirror set) / PARTIAL (phase conv.; (3,3) formulation flawed) | Full mirror set **419×** @ $t_0=-10M$; prograde Table-II amps ≤3%, mirrors ≤15.6%; $h_{32}$ mixing ratio 0.9995 @20$M$ (phase matches $\mathrm{conj}(\mu)$, +2.9°, not $\mu$, −15.8°). Note: (3,3)←(2,2,0) is $m$-forbidden — correct channel is (3,2) |
| 5.3 | Gao greedy (2502.15921) + qnmfits audit (2502.03155) | PARTIAL (h22-scoped) | Greedy @$t_0=0$ = fixed $N=7$ ladder (6.73e-7); B2: only 220+ robust, 221+ $\Delta_{\min}=0.0103$ borderline; qnmfits −0.08% |
| 5.4 | Baibhav et al. (1710.02156 + 1809.03500) | PARTIAL (white-noise bridge, by design) | Fundamental-only Re bias −12.8% @0$M$ → −0.2% @30$M$, ~SNR-independent; recoverable $n\le6$@0$M$/SNR100, ≤1@10$M$, ≤0@≥20$M$. $\mathrm{SNR_{rms}}\ne\rho$; coloured-PSD/GLRT **not** reproduced |
| 5.5 | Magaña Zertuche BMS/CCE (2110.15922) | PARTIAL ((2,2)-only quantitative) | Superrest CCE 6.29e-6 @60$M$ beats EXT-nomemory 2.16e-5; raw CCE offset $|d|\approx0.0301$ persists under `remove_memory`. BBH:0305 has **no public ExtCCE** — CCE used is GW150914 Lev6 R0267 |

### 5.5 Stage 4 — foundations Mathematica (complete, not a paper)

`reproduction/04_foundations_mathematica/photon_orbit.wls` + `README.md`
(both present on disk — HANDOFF's earlier "**verify:** completeness"
note is resolved). Computes, for $M=1$, prograde equatorial orbits on
$a=0.00\ldots0.99$ (100 points): $r_+$, $r_{\rm ph}$, $r_{\rm ISCO}$,
$b_{\rm crit}$ (prograde only — no retrograde branch exported).
Checks: 30-digit Mathematica identities ($R=R'=0$ residuals <10⁻¹⁰,
$|R|,|R'|$ residuals <10⁻¹², $0=r_+\!\!<\!r_{\rm ph}\!\!<\!r_{\rm ISCO}$
everywhere, $b_c$ strictly decreasing); independent Python recompute of
the exported JSON agrees to ≤3.1×10⁻¹⁴ ($r_{\rm ISCO}$) / 1.1×10⁻¹³
($b_c$). At the BBH:0305 remnant spin $a=0.692085$: $r_+=1.7218$,
$r_{\rm ph}=2.0280$, $r_{\rm ISCO}=3.4291$, $b_{\rm crit}=3.5802$ (all
$M_f$ units) — the numbers the photon page and ringdownviz reference
circle use. HANDOFF §2's "untracked" remark is stale; the folder is
part of the committed tree at HEAD.

---

## 6. Consistency checklist

Evidence key: **[live]** = verified by execution/grep this pass;
**[reported]** = recorded in `website/TEST_REPORT.md` browser sessions
(not re-driven here); **[code]** = CSS/JS inspection.

| # | Item | Verdict | Evidence |
|---|---|---|---|
| 1 | Back-links `target="_top"` on all showcase pages | **PASS** (1 nit) | [live] All 9 showcase `index.html` (binary, photon, ringdownviz, excitationviz, nonlinearviz, foundationsviz, surrogatesviz, horizonsviz, mergersync) contain `target="_top"`; siblings link to `../index.html#tab-<field>`. Nit: binary's back-link is plain `../index.html` (no `#tab-binary` anchor) and binary has no `__STATS__` global — audit S-3/B-nit, still open. |
| 2 | "Photon ring" only where true (limb rename) | **PASS** | [live] Ringdownviz: limb rim explicitly "NOT a photon ring and NOT a shadow" in meta/aria/honest-note/shader comments/README; $b_{\rm crit}$ circle labelled reference-only. Phrase elsewhere only for hero/binary/photon true rings or negations (§3.2). |
| 3 | No-disk vacuum guardrail; hero labelled illustrative exception | **PASS** | [live] Binary/mergersync/horizons captions: vacuum merger has no disk. Hero Plate I caption names the disk illustrative and "not the BBH:0305 remnant" (§3.2). |
| 4 | Caption adaptive widths | **PASS** | [code] Section prose capped at 68ch; inside wide cards `.card p { max-width: none }` so captions span the card/chart inner width (`style.css:588–594`); chips `white-space:nowrap` with ≤520 px unwrap. Matches the formatting-audit fix intent. |
| 5 | Math-unit formulas (no orphaned fragments) | **PASS** | [live+code] `.math-unit { white-space: nowrap }` + tabular lining numerals (`style.css:682–685`); 100+ uses in `index.html` (e.g. whole `$\chi_f = 0.692085$`, `$[t_0, t_{\rm peak}+90M]$`, `$\tau_{220}=12.33\,M_f$` as single units; long chains split at `=` boundaries). `.eq` display box `white-space:nowrap` + `overflow-x:auto`. |
| 6 | Light/dark themes | **PASS** | [code+reported] `html[data-theme="dark"]`, `localStorage` persistence, `prefers-color-scheme` fallback (`tabs.js:322–387`); charts recolor via CSS variables; both themes screenshot-verified (*reported*). |
| 7 | Mobile stacking | **PASS (code) / PARTIAL evidence** | [code] Breakpoints at 900/720/520/1500 px in `style.css` + `animations.css`; single-column ≤720 px. [reported] Screenshots inspected at desktop sizes; the 3D audit explicitly did **not** screenshot narrow/mobile viewports (headless-Edge min-window artefact; CDP device emulation recommended) — mobile evidence remains the weakest link. |
| 8 | Console clean | **PASS (reported)** | TEST_REPORT records zero console errors on load and after interactions across Dec-15 sessions (all tabs, embeds, theme toggle, gallery/lightbox). Not re-driven with a browser in this pass — parent to re-confirm after the in-flight hero/mergersync commits. |
| 9 | `check_assets.py` | **FAIL (in-flight)** | [live] Run this pass: `ALL PASS` except `all local src/href targets exist` — missing=`mergersync/index.html?view=chirp` (×2), `?view=spec` (×2). Cause: the checker strips `#fragment` (`check_assets.py:44`, `ref.split("#")[0]`) but not `?query`, so the new MergerSync URLs resolve to non-existent filenames. The page URLs themselves are correct; this is a one-line checker fix (also strip `?`). Pre-MergerSync it passed at media n=38 (*reported*); media-existence check itself passes at n=41. |
| 10 | `node tests/test_core.js` | **PASS** | [live] 7/7 this pass (single-mode sum, decay/rotation, two-mode sum, mismatch identity + scale invariance). |
| 11 | Deep links | **PASS** | [code+reported] `#tab-*`/`#panel-*` routing, `replaceState`, legacy-anchor normalisation, keyboard arrows (`tabs.js:262,528–585`); verified in browser (*reported*). |
| 12 | Print | **PASS with known defect** | [code] `@media print` block (§2.0). Defect: hero canvas hidden → blank Plate I page 1 (pre-existing, §7.3); sliders still print (audit Issue 28 nit); URLs not expanded. |
| 13 | Top-level test suites | **PASS (reported Dec 15)** | `tests/test_report.md`: stage1 19, mathematica 6, stage3 17, stage2 10 — ALL PASS, re-run 2026-12-15 per TEST_REPORT. Not re-run in this pass (stage2 needs the WSL venv; §8). |
| 14 | Media/paper counts internally consistent | **PASS post-landing** | [live] media 41 = 35 anim + 6 fig, all `src` exist, 35 posters = 35 animations; papers 24. Pre-landing docs quoting 38 are now stale (§7.5). |

---

## 7. Known defects & limitations register

Consolidated from `docs/audit-3d-quality.md` (3D audit, IDs H/B/P/R/E/N/F/
S/HZ), `website/TEST_REPORT.md`, `website/AUDIT.md` (28-issue formatting
audit), page READMEs, and this pass's live findings. **Fixed** = done in
the committed quality round (`d2ee64b`) and/or verified live here;
**Open** = still outstanding at draft time.

### 7.1 3D/visualisation items

**Fixed in the quality round** (*reported* in TEST_REPORT + spot-verified
live here): **P-1** photon sweep captions now track live values
(`photon-viz.js:250–251`); **R-1** ringdownviz "photon ring" → "limb rim
+ $b_{\rm crit}$ reference circle" everywhere; **H-1/H-2** hero Plate
caption (disk exception + Schwarzschild-bending clause, live-verified);
**HZ tidal lag itself** (binary + horizonsviz: volume-preserving
prolate deformation, ε→0.26–0.27, δ→~32°/31.5°, tips meet before
sphere-touch; horizons orbit chirps); back-links `target="_top"`;
excitation on-page schematic disclaimer (E-2/E-3 wording).

**Still open** (audit IDs; effort S/M/L per audit):

| ID | Defect | Sev./Effort |
|---|---|---|
| E-1 | Excitationviz rigid glowing spheroid reads as a material remnant surface; no $r_+/r_{\rm ph}$ scale markers. Minimum fix (one-line stage-bar disclaimer) reportedly added; shadow-style restyle (M) not done | blocker→cosmetic / M |
| N-1 | Nonlinearviz angular pattern $\sin^2\theta$, true $\sin^4\theta$ (one squaring to fix; honestly stated meanwhile) | cosmetic / S |
| N-2 | Nonlinearviz deformation gain 2.0× → 36% peak (grotesque egg at $t=0.62$); gain ~1.2–1.5 suggested | cosmetic / S |
| N-3 | Nonlinearviz beach-ball body implies material surface | cosmetic / S (disclaimer) – M (restyle) |
| F-1 | Foundationsviz wavepacket has no carrier oscillation (amorphous glow); add `sin(kr*−ωt)` fringes | cosmetic / M |
| F-2 | Foundationsviz label pills float without leader lines, offset from anchors | cosmetic / S |
| F-3 | Foundationsviz extruded-terrain + left-shelf $V\approx0.363$ plateau unexplained on-page | cosmetic / S |
| F-4 | Foundationsviz `__FOUND_STATS__.playing` reads `true` under `?still=1` (stats-contract nit) | cosmetic / S |
| S-1/S-2 (surrogates) | Surrogatesviz axis/tick label collisions at fixed offsets; marker stem invisible at wide view, ball grows with zoom | cosmetic / M, S |
| S-3 (surrogates) | No GP uncertainty shown and on-page note didn't say so (README does) — confirm current copy | cosmetic / S |
| HZ-1 | Horizonsviz lag unverifiable from image: no line-of-centres/orbit-trail reference drawn (M) | cosmetic / M |
| HZ-2 | Horizonsviz straight-ray/unlensed starfield not disclosed on-page (per audit) — confirm current copy | cosmetic / S |
| HZ-4 | Horizonsviz neck grid seam at $t=0.54$ | cosmetic / S–M |
| R-2 | Ringdownviz mode-tinted equatorial ripples read as Saturn-like material rings | cosmetic / M |
| R-3 | Ringdownviz waveform-strip legend clipped at left edge | cosmetic / S |
| B-1 | Binary stage captions truncate at 2-line clamp (Inspiral/Ringdown texts end "…") | cosmetic / S |
| B-2 | Binary tidal deformation undocumented on-page at audit time; no lag reference (quality round added mention per TEST_REPORT — parent to confirm wording) | cosmetic / S |
| P-2 | Photon title panel occludes ray family top-left at $t=0.50/0.85$ | cosmetic / M |
| H-3 | Hero at default tilt: front disk dominates, shadow small in Plate aspect; Auto-tier look on real GPU unverified (now entangled with in-flight tier fix) | cosmetic / M |
| E-4 | Excitationviz ladder overtone not selectable (ticks on `aria-hidden` canvas; auto-cycles) | cosmetic / S–M |
| S-4 (systemic) | README/GIF drift after rewrites: binary + ringdownviz GIFs/posters predated tidal/WebGL versions at audit close; horizons GIFs were recaptured. **Post-quality-round recapture state to be re-verified** (binary GIFs on disk are the tidal versions per TEST_REPORT stills; parent to confirm gallery GIFs match) | cosmetic / M |
| S-1 (systemic) | Honest-notes buried in collapsed `<details>`; visible one-line schematic disclaimer in every stage bar recommended (partially done: excitation, ringdownviz meta). Audit's systemic S fix not uniformly applied | cosmetic→blocker where visible text overclaims / S |

Unverifiable headless (audit §"What could not be verified"): real-GPU
frame rates and adaptive-tier behaviour (all audit stills SwiftShader;
hero Auto fell to tier 3 ~5 fps headless — 60 fps README claims
unverified there); drag-orbit/wheel/keyboard/mode-button interactions
not driven; `--disable-webgl` 2D fallbacks and `prefers-reduced-motion`
paths not screenshot-tested; temporal behaviour judged from stills +
`computeState` values.

### 7.2 Reproduction limitations (honest PARTIALs are features, not bugs)

- Stage 2: ordinary-branch $E_{228}$ and full spin grid $E(a)$ outstanding;
  $a=0.8,n=0$ ν-continuation cost 518 s once (cache ν(ω) per $(a,n)$).
- Stage 3.2/3.3/3.4/3.6 PARTIAL by scope (supported-mode diagnostic only;
  plain-LSQ extraction baseline; shared quadratic test). Stage 3.9 is a
  scaffold: Kerr $f$–$\tau$ table only, no Zenodo strain, no detector
  pipeline, mirror-pair handling open.
- Stage 5: Mitman comparison omits spheroidal–spherical mixing and does
  not reproduce the ~100× Fig. 3 factor (23.7× fair); Dhani (3,3)
  formulation is $m$-forbidden (correct channel (3,2) reproduces);
  Gao-greedy is h22-spherical-only; Baibhav bridge is white-noise only
  ($\mathrm{SNR_{rms}}\ne\rho$, no PSD/GLRT/angular modes); BMS/CCE is
  (2,2)-only and BBH:0305 has no public ExtCCE (GW150914 R0267 used).
- Thesis sweep refit on SXS v3.0.0 IDs (the exact-590 set, with per-sim
  `remove_memory` ~18 s/sim) not yet done — website sweep numbers still
  derive from the archived thesis-era (v2) sweep.
- `postmerger` GP pickles were serialised with scikit-learn 1.3.2;
  local envs carry 1.8 (`InconsistentVersionWarning`, possible subtle
  degradation). Pin `sklearn==1.3.2` in a dedicated venv for production
  surrogate use. Also: `qnm`+scipy≥1.17 needs the
  `scipy.optimize.nonlin.NoConvergence` monkeypatch
  (`mst_excitation.py:458–463`); WSL `qnm` spin-sequence $n=8$ root is
  the unconverged AS branch — do not use as $\omega_{228}$.
- HANDOFF gotchas that remain operational traps: Mathematica 14.3 pin
  (§8.1); `ContinuedFractionK` indexing (off-by-one silently breaks
  ν/$B^{\rm inc}$ — diagnostics are $B^{\rm inc}(\omega_{\rm QNM})\approx0$,
  $R\!\cdot\!L-1\approx0$); ν spurious integer/half-integer poles must be
  rejected; $E$ invariant under $\nu\to\nu-1$; PCHIP (not linear) for
  $t_s(a)$; peak alignment is flat to ~10⁻⁵ over ±0.3$M$ (argmax shifts
  ~0.5$M$ between resolutions → ~14° phase artefact; Lev5 vs Lev6 peak
  times differ 6.771$M$ — never compare cross-resolution on absolute
  time); surrogate amplitude comparisons only under matched extraction
  definitions.

### 7.3 Website minor defects (TEST_REPORT + formatting audit + HANDOFF §7)

- QNM spin slider sanitises initial 0.692085 → 0.690 in the readout
  (step 0.01) — consistent labelling, no functional issue.
- Hero headless-only artefacts: hidden hero backing store falls back to
  window size while offscreen (corrected on return); headless rAF
  uncapped (~240 fps under SwiftShader) so adaptive step-down never
  triggers in tests; headless-Edge minimum-window artefact for mobile
  screenshots (use CDP device emulation).
- 1280 px tab bar scrolls horizontally — by design.
- Print: hero canvas hidden → blank Plate I (pre-existing); sliders
  print; no page-break protection; URLs not expanded (AUDIT Issues 7/28;
  Issue 7's light-on-white text was fixed by the print block — verify
  current output after in-flight CSS edits).
- Panel GIFs soft at ~1300 px display width (640 px sources; sharp in
  gallery/lightbox).
- 640 px-wide GIF captures are deliberate (<8 MB each); QA `qa*/` frames
  uncommitted by design.
- Overtone/QNM slider rows show value + unit in separate spans (slight
  duplication, readable).
- Charts require HTTP serving (graceful error on `file://`).

### 7.4 In-flight items at draft time (parent to re-verify & commit)

1. **Hero quality tiers** (`website/hero/blackhole.js` +21-line CSS
   companion, uncommitted): tiers 64/48/48/32 → **128/112/96/80**,
   compile cap 160, radius-aware step (`0.040r` near photon sphere →
   `0.090r` by $r=8$), disk outer sampling widened (×1.35 crossing
   window; edge-out smoothstep retuned). **Re-verify:** real-GPU fps at
   every tier (top tier now >2× the old ray cost at DPR≤2), back-disk
   arcs present at Low tier and at tilt extremes, `__BH_STATS__` tier/
   steps reporting, 2D-fallback band thresholds (≤80). Old TEST_REPORT
   hero numbers (tier 3 = 32 steps @0.55 scale; "+0 frames paused, +1
   per slider") predate this change and must be re-measured.
2. **MergerSync integration** (`website/mergersync/` untracked folder;
   `website/index.html`, `website/data/media.json`, `website/js/tabcharts.js`,
   `website/css/style.css` modified; 3 GIFs + 3 posters untracked):
   synced-duo page embedded as `?view=chirp` in Binary and `?view=spec`
   in Detector; media 38→**41**. **Known live failure:** `check_assets.py`
   FAIL on the `?query` URLs (§6 #9) — fix checker to strip `?…` as it
   does `#…`, then re-run. **Re-verify:** both embeds lazy-load and play
   in-frame (`BinaryMerger.setT` clock), `?t=&still=1&view=…` stills,
   mobile layout (README claims 420×900 CDP pass), console clean,
   gallery cards 39–41 + lightbox, poster frames (coalescence `t=0.66`).
3. Working tree at draft: `M website/{css/style.css, data/media.json,
   hero/blackhole.js, index.html, js/tabcharts.js}`, `?? website/mergersync/`,
   `?? website/assets/mergersync_*.gif`, `?? website/assets/posters/mergersync_*.png`.
   Nothing else outstanding vs HEAD `d2ee64b`.

### 7.5 Documentation drift found this pass (docs vs disk)

| Doc | Drift |
|---|---|
| `README.md` (root) | Structure tree stops at stage 3: no `04_*`, `05_*`, `website/`, `docs/03*–05`, `docs/audit-3d-quality.md`; "5 GIFs + 1 PNG" visuals line is still accurate for `visuals/` but the site now carries 35 animations. Headline results predate stage 5. |
| `website/README.md` | Describes the pre-tabs site (4 charts, dark-theme design, server :8000 only). No mention of 13 tabs, themes toggle, showcases, or `tabcharts.js`/`tabs.js`/`lightbox.js`. |
| `website/TEST_REPORT.md` | Accurate through the quality round, but predates MergerSync (quotes gallery 38, 8 iframes) and the hero tier change (quotes 32-step Low tier). Its internal "10 tabs" section is superseded by its own later 12+Overview section. |
| `HANDOFF.md` | §2 stage-04 "**verify:**" resolved (complete, §5.5); §7 commit table superseded (now `d2ee64b` + in-flight); §7 "gallery 38 / 8 shader iframes" superseded by 41 / 10 embeds (9 distinct pages). Otherwise the most current single doc — §8 of HANDOFF is the seed for §9 below. |
| `website/TABS_CONTRACT.md` | Historical (v2 tabs design, 7 tabs). Current reality is 13 tabs (TABS_CONTRACT's `photon_orbit.json` schema/stage-4 deliverable did land as specified). |
| `docs/audit-3d-quality.md` | Ratings predate quality-round fixes for ringdownviz (rewritten) and horizons/binary (tidal); §7.1 above maps which items it marked against are now fixed vs still open. Its "working-tree flux warning" (HEAD horizons/ringdownviz = old versions) is superseded by `d2ee64b`. |
| `website/AUDIT.md` | 28 formatting issues; fixes landed in `3957743` et seq. Used here only for print/mobile nits (§7.3). |
| `js/lightbox.js` | Exists on disk; no `<script>` tag in `index.html` and no reference in `tabs.js` (referenced by `gallery.js`). Parent to confirm intended loading (dynamic import vs dead file) — gallery/lightbox *reported* working, so loading presumably happens via `gallery.js`; flagging because a fresh reader will not find the tag. |
| `papers.json` statuses | Site badges ≠ EXPLANATION verdicts for GW250114 entries (§4.1). |

---

## 8. How to run / serve / test everything

### 8.1 Environments (exact invocations — do not improvise)

| Task | Environment | Invoke |
|---|---|---|
| Stage-1 fit (`qnm`), SXS counts, 03b investigation | WSL `ringdown-review` venv: Py 3.12.3, `qnm` 0.4.4, `sxs` 2026.0.8, numpy 2.5.5, scipy 1.18.1 | `wsl -d Ubuntu -- /home/adi/astroproject/ringdown-review/.venv/bin/python /mnt/c/Users/adiso/Documents/Projects/Opencode/ringdown-source-factors/<script>` |
| Stage-2 MST, postmerger/NRSur checks, tab-data generation | WSL `bbh-simulation` venv: Py 3.12.3, mpmath 1.3.0, `qnm` 0.4.4, scipy 1.17.0 (+`postmerger` git, `surfinBH` PyPI) | `/home/adi/google-antigravity/bbh-simulation/.venv/bin/python …` — via a `.sh` script file (`wsl -d Ubuntu -- bash <script>`); inline `bash -lc "…"` quoting mangles `$ \| "` in PowerShell |
| Stage-1 sweep, lightweight stage-3, visuals, website data gen | Windows `C:\Python314\python.exe` (Py 3.14.3; numpy/scipy/matplotlib only — **no `qnm`/`h5py`**) | `C:\Python314\python.exe <script>` from repo root |
| Mathematica (stages 1, 4) | Wolfram **14.3 kernel pinned** — bare `wolframscript` defaults to unactivated 15.0 → license error (**fatal if missed**) | `wolframscript -local "C:\Program Files\Wolfram Research\Wolfram\14.3\wolfram.exe" -file <script.wls>` |
| Website | Static; serve over HTTP (JSON `fetch` fails on `file://`) | §8.2 |

SXS is pinned `tag="3.0.0"` (the `sxs` *code* package version 2026.0.8 is
separate versioning) with offline cache
`SXSCONFIGDIR=/home/adi/astroproject/reproduce/.sxs-cache`.

### 8.2 Serve the website

```powershell
# from website/  (README convention :8000; QA sessions this project used :8123)
python -m http.server 8000
# then open http://localhost:8000/        (binary page: /binary/index.html)
```

Showcase pages can also be opened directly, e.g.
`http://localhost:8000/photon/index.html?t=0.5&still=1`,
`.../mergersync/index.html?t=0.66&still=1&view=spec`.
Hero diagnostics: `window.__BH_STATS__` in the console (playing, tier,
steps, frames); siblings expose `__PHOTON_STATS__`, `__RDVIZ_STATS__`,
`__EXC_STATS__`, `__NL_STATS__`, `__FOUND_STATS__`, `__SURROGATES_STATS__`,
`__HZ_STATS__`, `__MSYNC_STATS__` (binary: none — §7.1).

### 8.3 Tests (all recorded ALL PASS 2026-12-14/15; website pair re-run live this pass except the one in-flight failure)

```powershell
# Top-level suites — from repo root; each prints PASS/FAIL per check, nonzero exit on failure
C:\Python314\python.exe tests\test_stage1.py        # 19 checks: fit numbers, sweep n=5 peak, conversion
C:\Python314\python.exe tests\test_mathematica.py   #  6 checks: MMA E vs Oshita/Zhang-Berti, CF residuals
C:\Python314\python.exe tests\test_stage3.py        # 17 checks: SXS counts, quadratic, Gao, Kubota, Lo, GW250114 freqs
wsl -d Ubuntu -- /home/adi/google-antigravity/bbh-simulation/.venv/bin/python /mnt/c/.../tests/test_stage2.py   # 10 checks (CSV-only; also runs on Windows Python)

# Website — from website/
python tests\check_assets.py     # contract IDs, local links, JSON parse, media assets, node --check ×4
node tests\test_core.js          # RingdownCore unit tests — 7/7
```

Recorded counts: `tests/test_report.md` (stage suites), `website/TEST_REPORT.md`
(browser QA: zero console errors, slider extremes, hero `__BH_STATS__`
pause/+1-frame/Low-tier measurements, theme/deep-link checks).
**This pass live results:** `test_core.js` 7/7 PASS;
`check_assets.py` **1 FAIL** — the MergerSync `?view=` query-string
issue (§6 #9, §7.4). Fix the checker (strip `?…` alongside `#…`), re-run,
then browser-QA the two new embeds before committing.

### 8.4 Regenerate things (entry points)

```powershell
# Stage 1: WSL ringdown-review: reproduction\01_thesis_python_mathematica\python\fit_bbh0305.py
#          Windows: analyze_thesis_sweep.py ; Mathematica (pinned): mathematica\02_mst_excitation_factors.wls
# Stage 2: WSL bbh-simulation: run_stage2.py (~13 min) ; fast path: recompute_EO_pchip.py (from stored E^(ZB))
# Stage 4: wolframscript -local "…\Wolfram\14.3\wolfram.exe" -file reproduction\04_foundations_mathematica\photon_orbit.wls
#          → rewrites website\data\photon_orbit.json (do not hand-edit that JSON)
# Website data: website\data\generate_data.py / generate_tab_data.py (WSL) / generate_more_papers_data.py / generate_realms_data.py
# Mismatch curve: website\data\make_mismatch_final.py (from results\investigation2\final_mismatch_plot.csv)
# MergerSync grid: website\mergersync\build_spectrogram_grid.py
# Showcase GIFs: per-folder capture_gifs.py (+ make_posters.py where present), served stills ?t=&still=1
# Visuals: visuals\scripts\*.py (Windows Python; QA stills → visuals\frames\*)
```

---

## 9. Suggested next work (prioritised)

Seeded by HANDOFF §8 (items 1–7) and `docs/audit-3d-quality.md`'s
prioritised fix list, re-ordered by cost/benefit with the in-flight
close-out first.

**0. Close out the in-flight work (before anything else).**
Fix `check_assets.py` query-stripping and re-run (§6 #9); browser-QA
both MergerSync embeds + hero tiers on a real GPU via `__BH_STATS__`
(pause/offscreen/adaptive windows, Low-tier back-disk visibility);
recapture any GIF/poster whose page changed (binary/ringdownviz per
audit S-4); commit; then update TEST_REPORT counts (41 media, 10
embeds) and this document's §7.4.

**1. Cheap honesty/legibility fixes (S effort, from the 3D audit).**
Nonlinearviz `sin⁴θ` + gain cap (N-1/N-2); binary caption truncation
(B-1); foundationsviz label leaders + on-page plateau clauses (F-2/F-3);
`__FOUND_STATS__.playing` under `still=1` (F-4); photon title-panel
occlusion (P-2); ringdownviz legend padding (R-3); surrogates marker
stem/ball (S-2) and GP-uncertainty clause (S-3); horizonsviz on-page
straight-ray clause (HZ-2) and main-site Horizons copy check (HZ-5);
excitation ladder overtone buttons (E-4); binary `__STATS__` global +
`#tab-binary` back-link (S-3 chrome). Visible one-line schematic
disclaimers in every stage bar (systemic S-1) as the umbrella item.

**2. E_228 (ordinary branch) + full spin grid E(a)** (HANDOFF §8.1;
stage-2 README): add ordinary $\omega_{228}$ to `qnm_omega_A`; cache
ν(ω) per $(a,n)$ or $a=0.8$-class modes cost ~500 s each. Compare vs
Oshita Table I $|E_{228}|$ = 1.48 ($j=0.7$), 1.92 ($j=0.8$).

**3. Hero real-GPU verification** (HANDOFF §8.7; also item 0 above):
drive offscreen pause + 45/55 fps adaptive windows on hardware GPU via
CDP `__BH_STATS__` — SwiftShader evidence (uncapped rAF, tier never
steps down) is insufficient, and the in-flight 128-step top tier raises
the stakes.

**4. Sweep refit on v3.0.0 IDs** (HANDOFF §8.2; stage-3.10): rerun the
thesis 590-filter fits on SXS v3 with per-sim `remove_memory`
(~18 s/sim budget), replacing thesis-era v2 sweep coefficients.

**5. GW250114 full reanalysis** (HANDOFF §8.3; stage-3.9): Zenodo strain
(DOI 10.5281/zenodo.17018009) + Bayesian pipeline; apply Gao
supported-mode logic; mirror-pair (2,2,$n$)+(2,2,−$n$) handling is open.

**6. Kubota iterative extraction** (HANDOFF §8.4; stage-3.6): replace the
plain-LSQ baseline; target <10% error through $n=3$.

**7. Gao multimode B2** (HANDOFF §8.5; stage-5.3): extend h22-scoped
greedy to (2–4,2) spheroidal multimode fits as in the paper; test
(3,2,1,+) marginality and quadratic $(2,1,0)^2$ in (4,2).

**8. BMS all-mode reproduction** (HANDOFF §8.6; stage-5.5): 100-mode
all-angle mismatch on ExtCCE:0001 (closest public CCE sim; BBH:0305
itself has no public CCE counterpart).

**9. Visibility upgrades (M effort, audit):** horizonsviz lag reference
line + whiskers (HZ-1) so the tidal lag is checkable; foundationsviz
carrier fringes (F-1); surrogatesviz facing-aware label offsets (S-1);
excitationviz shadow-style body (E-1/M).

**10. Documentation tidy:** refresh root `README.md` structure/results
(stages 4–5, website), `website/README.md` (13 tabs, themes, showcases,
both ports), and confirm `lightbox.js` loading story (§7.5). Optional
(L, audit item 12): geodesic-bent imaging parity for
ringdownviz/excitation/nonlinear reusing the hero/binary shader core —
**not** recommended as a blocker; labelled schematics are the correct
cost/benefit.

---

*End of final audit. Companion documents: `HANDOFF.md` (session context,
§8 = origin of §9 above), `website/TEST_REPORT.md` (browser QA record),
`docs/audit-3d-quality.md` (per-page 3D ratings/fix IDs), `website/AUDIT.md`
(28 formatting issues), `tests/test_report.md` (stage-suite assertions).*
