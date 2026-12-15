# Rust learning roadmap — converting this repo to a Rust desktop app

**Purpose.** A self-paced 10-week starter curriculum (≈5–8 h/week) that learns Rust
*by porting this repository*, paired week-by-week with the black-hole physics that
the ported code embodies. End state: one native desktop binary (`cargo build --release`)
that (a) loads the already-generated JSON/CSV artifacts in this repo, (b) recomputes
the pure maths (overtone sum, mismatch, linear least-squares fit) natively, (c) shows
the website's charts in egui, and (d) re-renders two of the WebGL shader showcases
as wgpu/WGSL scenes.

**Ground rules (inherited from `HANDOFF.md` §9 and `docs/00`).**

1. **Python/JS stays the reference oracle.** Every Rust port is validated against an
   existing number in this repo (a test, a CSV, a JSON file, a Node check). Rust
   replaces display + pure maths; it does not replace the research pipelines (§3).
2. **Units are stated on every file, figure and test.** G = c = 1. QNM ω from `qnm`
   are in *remnant-mass* units (`Mfω220 = 0.5291 − 0.0811i`); fit times/coefficients
   are in *total-mass* units (M = 1: `ω220 = 0.5558/M`, `τ220 = 12.33 Mf = 11.74 M`).
   BBH:0305: `Mf = 0.9520329M`, `χf = 0.6920852`, t = 0 at peak `|h22|`.
3. **Convention:** `h ~ e^{−iωt}`, Im ω < 0, `τ = −1/Im ω`. Mismatch (thesis Eq. 21):
   `1 − Re⟨h_NR, h_model⟩ / (‖NR‖‖model‖)`.
4. Each week ends in a **runnable artifact** with an explicit pass criterion. If a
   week slips, slip the stretch goal, not the oracle check.

---

## 1. Resource shelf

Only standard, well-known texts. Anything I am not sure of is collected in §1.3 —
check it there before citing, buying, or quoting chapter numbers.

### 1.1 Rust and graphics

| Resource | What it is for here | Notes |
|---|---|---|
| Steve Klabnik & Carol Nichols, *The Rust Programming Language*, 2nd ed., No Starch Press, 2018 (also free online at doc.rust-lang.org/book) | Weeks 1–5 core language: cargo, ownership/borrowing, structs/enums/traits, `Result` | The book to actually read end-to-end. Chapters on ownership (4), structs (5), enums/`Result` (6, 9), iterators (13) map onto Weeks 1–5. |
| Tim McNamara, *Rust in Action*, Manning, 2021 | Weeks 4–8: numerics, bit-level/data-layout thinking, first graphics code | Good second pass after the Book; its float/bit chapters are useful before the W8 big-float spike. |
| Jim Blandy, Jason Orendorff (et al.), *Programming Rust*, 2nd ed., O'Reilly, 2021 | Reference shelf: traits, lifetimes, error handling, closures | Use as a lookup second opinion, not a first read. **Verify the exact author line of the 2nd-ed. title page** (§1.3). |
| `egui` / `eframe` official docs and examples (egui.rs, docs.rs) | Weeks 3, 5, 9–10: immediate-mode desktop UI | The app shell. Learn `eframe::App` + central panel first; everything else is widgets. |
| `egui_plot` crate docs/examples | Week 5 charts | Line plots with log axes for mismatch/chirp curves; replaces the website's hand-drawn canvas charts. |
| **Learn WGPU** tutorial (sotrhys.com/wgpu-tutorial), wgpu.rs guide and the `gfx-rs/wgpu` examples repo | Weeks 6–7: instance/adapter/device/queue, render pipelines, WGSL | Follow the tutorial in order (window → pipeline → triangle → model → camera). The examples repo is the API truth when the tutorial lags the crate version. **Verify the tutorial author's name before citing it** (§1.3) — cite the site, not a person. |
| learnopengl.com (Joey de Vries) | *Concepts only, if at all*: getting started, camera, coordinate systems | Only needed if a `glow`/OpenGL route is chosen instead of wgpu. Skip if staying with wgpu — the concepts transfer, the API does not. |

Crate candidates named in the weeks below (`serde`/`serde_json`, `csv`,
`num-complex`, `nalgebra`, `egui`/`eframe`, `egui_plot`, `wgpu`/`winit`,
`bytemuck`, `rug`) are all long-lived, mainstream crates. Pin versions at the
time you scaffold (`cargo add`), and re-check their docs.rs pages — do not
transcribe version numbers from any roadmap, including this one.

### 1.2 Physics — textbooks and spine papers

| Resource | Role in this repo | Local copy? |
|---|---|---|
| E. Berti, V. Cardoso & A. Starinets, "Quasinormal modes of black holes and black holes in higher dimensions", *Class. Quantum Grav.* **26**, 164001 (2009), arXiv:0905.2975 | **The spine.** QNM definition/boundary conditions, Kerr spectrum, excitation, eikonal/Love-number companions. Read alongside Weeks 3, 7, 8. | **Yes — `references/papers/0905.2975.pdf`** (confirmed on disk). |
| R. M. Wald, *General Relativity*, University of Chicago Press, 1984 | Kerr geometry, black-hole horizon/ergosphere background; the language the codes assume | No — library/buy. Chapter numbers: **verify in your printing** (§1.3); cite by topic. |
| M. Maggiore, *Gravitational Waves* Vol. 1: *Theory and Experiments*, Oxford University Press, 2008 | Black-hole perturbation theory, QNM excitation, ringdown in BBH signals (Weeks 7–8 reading) | No. Chapter numbers: **verify in your printing** (§1.3). |
| K. D. Kokkotas & B. G. Schmidt, "Quasi-Normal Modes of Black Holes and Stars", *Living Rev. Relativity* **2**, 2 (1999) | Accessible survey of QNM spectra/computation; good first read before Berti et al. 2009 | No (publisher page). **Verify** volume/article details before formal citation (§1.3). |
| E. W. Leaver, continued-fraction method for QNM frequencies (see §1.3 on 1985 vs 1986) | The algorithm `qnm`, Mathematica `KerrLeaverNu.m`, and the W8 MST spike all descend from it | Via repo: `references/bibliography.md` ref [6]. |
| S. A. Teukolsky, "Perturbations of a rotating black hole. I…", *Astrophys. J.* **185**, 635 (1973) | Separated Teukolsky equation behind every fit/figure (thesis Eqs. 12–16) | No. |
| M. Sasaki & T. Nakamura (1982), Sasaki–Nakamura reformulation of the Teukolsky equation | Numerical stability form used by modern QNEF work (Lo et al.); see §1.3 to verify | No. |
| M. Sasaki & H. Tagoshi, "Analytic Black Hole Perturbation Approach to Gravitational Radiation", *Living Rev. Relativity* **6**, 6 (2003) | MST formalism (§3.1 of the thesis, Eqs. 26–48); the W8 port target's theory | Thesis ref [5] (`references/bibliography.md`). |
| Thesis anchor papers (local PDFs): Giesler et al. PRX **9**, 041060 (2019); Oshita, PRD **104**, 124032 (2021); Sharma thesis (UT Austin, Dec 2022), Eq. 24 `C = E×T` | The exact claims this repo reproduces (Stages 1–2) | Yes — `references/papers/` (see `references/bibliography.md` inventory). |
| Stage-3/5 papers (2023–2026) | Excitation/robustness/nonlinear extensions used in Weeks 7, 10 and §4 | Yes — verified catalog in `references/modern-papers-research.md`; PDFs in `references/papers/` (35 files). |

Deliberately **not** on the shelf: Poisson & Israel, *Black Holes in
General Relativity* (Cambridge). I am not certain of the exact title/year from
memory — see §1.3. Wald + Maggiore + Berti et al. cover everything this
roadmap needs; add Poisson & Israel only after verifying the edition.

### 1.3 Flagged citations — verify before use

- **Leaver year/paper.** `references/bibliography.md` ref [6] lists E. W. Leaver,
  "Spectral decomposition of the perturbation response of the Schwarzschild
  geometry", *Phys. Rev. D* **34**, 384 (**1986**). The Kerr continued-fraction
  method is also commonly cited as Leaver (1985), *Proc. R. Soc. Lond. A*,
  "Analytic representation of the quasinormal modes of Kerr black holes in slow
  rotation" — I am not certain of the exact title/pages from memory. **Verify
  which Leaver paper you need** (Schwarzschild-spectral 1986 vs Kerr-analytic
  1985) before citing; the repo's own bibliography is the safe local anchor.
- **Poisson & Israel.** Prompted title "Black Holes in General Relativity"
  (Cambridge) may be right but the year/edition is **unverified** here. Do not
  cite it from this roadmap; verify on the publisher page first.
- **Wald (1984) / Maggiore Vol. 1 (2008) chapter numbers.** The books/editions
  are standard; specific chapter numbers for "black holes" / "perturbations &
  ringdown" sections are **not verified** in this document — cite by section
  topic and check your printing's table of contents.
- **Sasaki–Nakamura (1982).** Title/authors/year are standard; volume/page
  (*Prog. Theor. Phys.* **67**, 1788, from memory) is **verify before formal
  citation**. The operational companion in this repo is Sasaki–Tagoshi 2003.
- **Kokkotas & Schmidt (1999).** *Living Rev. Relativity* **2**, 2 (1999) from
  memory — re-check volume/article number before a formal bibliography entry.
- ***Programming Rust* 2nd ed. author line** and the **Learn WGPU tutorial
  author** (sotrhys.com): cite Blandy & Orendorff / the sotrhys.com site
  respectively, and **verify** the full title-page/site credit before writing
  either in a bibliography.
- **Berti–Cardoso–Starinets (2009), arXiv:0905.2975 — NOT flagged:** journal
  reference (*Class. Quantum Grav.* **26**, 164001) is from memory but the
  arXiv ID and local file `references/papers/0905.2975.pdf` are verified on
  disk; cite the arXiv ID if in doubt.

---

## 2. Ten-week curriculum (≈5–8 h/week)

Each week: **Rust** concept → **physics** reading → **exercise** ending in a
runnable artifact with a pass criterion. Repo paths are relative to the repo
root (`ringdown-source-factors/`).

### Week 1 — Toolchain, crates, JSON: read `mismatch.json`, print its minimum

- **Rust:** `rustup`/`cargo new`, `Cargo.toml` dependencies, modules, `serde`
  derives. Read: Book ch. 1–2 + ch. 7 (crate structure).
- **Physics:** Units discipline (HANDOFF §9). `website/data/mismatch.json` is the
  *memory-removed v3* scan (see its `note` field; `docs/03b`) — not the raw
  stage-1 scan. Know which mass your ω are in before plotting anything.
- **Exercise:** CLI program that loads `website/data/mismatch.json`
  (`t0`: 50 points; `series`: keys `"0"`..`"7"`, the memory-removed curves;
  plus `raw_N7`, `giesler_N7` overlays), prints for each N the minimum mismatch
  and the t0 where it occurs, and the overall minimum.
- **Pass:** output matches an independent check, e.g. Python:
  `min(series["7"])`, and you can state (a) the file is memory-removed v3,
  (b) whether each number is in M or Mf units. (Expect minima of order
  10⁻⁷–10⁻⁶, not the stage-1 headline 6.63×10⁻⁷ — different scan, §W10.)
- **Stretch:** refuse to hardcode the schema — discover keys at runtime
  (`serde_json::Value`) before committing to typed structs (Week 3).

### Week 2 — Ownership/borrowing + complex numbers: port the JS mismatch core

- **Rust:** ownership, borrowing, slices vs `Vec`, `num-complex::Complex64`.
  Read: Book ch. 4, ch. 10 (traits preview only).
- **Physics:** Thesis Eq. 20 (overtone sum `h = Σ C_n e^{−iω_n(t−t0)}`) and
  Eq. 21/22 (trapezoid mismatch). Read Berti et al. 2009, QNM definition
  section (boundary conditions, Im ω < 0).
- **Exercise:** port `website/js/core.js` — `overtoneSum` and `mismatch`
  (trapezoid `1 − Re∫h·conj(m) / (‖h‖‖m‖)`, zero-norm → 1, ratio clamped to
  [−1, 1]) — to a small `ringdown-core` module with `Complex64` slices:
  `fn mismatch(h_nr: &[Complex64], h_mod: &[Complex64], t: &[f64]) -> f64`.
- **Pass:** `cargo test` reproduces every check in `website/tests/test_core.js`
  (7 checks): identical series → 0, scale-invariance → 0, single-mode decay/
  rotation `e^{−0.1}(cos 0.5 − i sin 0.5)`, two-mode sum at t0 = C0+C1 — all to
  1e-12. Run `node website/tests/test_core.js` from `website/` first and keep
  its output as your oracle sheet.

### Week 3 — Structs/enums/traits + egui hello: QNM spectrum data viewer

- **Rust:** structs/enums, defining and using traits, first `eframe` app.
  Read: Book ch. 5–6, 10; egui examples (`hello_world`).
- **Physics:** Kerr QNM spectrum vs spin: Re ω rises, |Im ω| falls with χ
  (longer-lived modes). Read Berti et al. 2009 Kerr section + `docs/02` §4.
  **The n = 8 trap:** `docs/02` §4.3 — the default `qnm` spin-sequence n = 8
  root is the unconverged *algebraically-special* branch
  (ω228 ordinary branch at a = 0.692 is `0.41945 − 1.49463i`, HANDOFF §3);
  never display an n = 8 row from a spin sequence as ordinary ω228.
- **Exercise:** egui window loading `website/data/qnm_spectrum.json`
  (`a`: 0…0.95 in 39 steps; `omega`: keys `"0"`..`"7"`). Sliders/selectors for
  spin a (snap to grid) and overtone n (0–7 only — the file has no n = 8, and
  the UI must not invent one). Show Re/Im (Mf ω), damping time `τ = −1/Im ω`
  in Mf, and a small table. Model the data as
  `struct QnmSpectrum { a: Vec<f64>, omega: BTreeMap<String, Vec<[f64;2]>> }`
  (or `Vec<Complex64>` via a serde helper) — Week 3 is where typed structs
  replace Week 1's `Value` guessing.
- **Pass:** at a = 0.692085… slider-nearest grid point, n = 0 shows
  `Mfω220 ≈ 0.5291 − 0.0811i` (cf. `results/tables/qnm_omegas_0305.csv`).
  Attempting n = 8 in the UI is visibly impossible, with a comment citing
  `docs/02` §4.3.

### Week 4 — `std::fs`, iterators, linear algebra: port the stage-1 linear fit

- **Rust:** file I/O, iterators/chaining, `csv` crate, `nalgebra` matrices.
  Read: Book ch. 13 (iterators); McNamara numerics chapters.
- **Physics:** Thesis Eq. 20/21 as implemented in
  `reproduction/01_thesis_python_mathematica/python/fit_bbh0305.py`:
  design matrix `A = exp(−i·outer(t−t0, ω))`, model **linear in C** given ω,
  solved by least squares; window [t0, +90M], t0 scan −25…+60M, N = 0…7.
  Note the honest subtlety: the thesis's "fundamental fit" (Fig. 2) frees
  *both* A and ω (nonlinear `least_squares`); the N-ladder fits fix ω from
  `qnm` and solve linearly for C. Port the linear one first.
- **Exercise:** load the waveform from `website/data/waveform.json`
  (`t`, `h22_re`, `h22_im` — generated from `data/sxs/h0305.npz`; reading
  `.npz` natively is a stretch goal, not Week-4 scope) and ω from
  `reproduction/01_thesis_python_mathematica/results/tables/qnm_omegas_0305.csv`.
  Build the design matrix for t0 = 0, N = 7, window [0, 90]M, solve the
  complex least-squares problem with nalgebra (QR or normal equations — state
  which, and check the condition number story in `fit_summary.json`), then
  score with your Week-2 `mismatch`.
- **Pass (oracle = `results/tables/coeffs_0305.csv`, t0 = 0 rows):**
  recovered `|C_n| ≈ [0.976, 4.279, 11.620, 23.596, 33.793, 29.904, 14.341,
  2.893]` (peak at **n = 4** for this single sim at t0 = 0 — the sweep peak
  n = 5 is a different statistic, `tests/test_stage1.py`) and mismatch
  `≈ 6.73×10⁻⁷`. Also reproduce the fixed-ω fundamental-only (N = 0) mismatch
  and label it as such (not the free-ω nonlinear Fig. 2 fit).
- **Stretch:** CSV export of your recovered coeffs in exactly the
  `coeffs_0305.csv` column layout (`t0_over_M,mismatch_N7,n,C_re,…`).

### Week 5 — Error handling + plotting: instantaneous-frequency (chirp) chart

- **Rust:** `Result<T, E>` with a small custom error enum (`#[from]`-style
  conversions by hand if you avoid extra derives), `egui_plot` line plots,
  log axes. Read: Book ch. 9.
- **Physics:** Instantaneous frequency `f_inst(t) = (1/2π)·d(arg h22)/dt`
  chirps up through merger, then *settles onto* Re ω220/2π = 0.0885/M
  (total-mass) — and the late tail past ~+80M is noise floor, not signal.
  Cross-read `docs/03b`: SXS v3 memory is a constant offset
  (1.178×10⁻⁴ in h22 for t > 60M) that must be removed before late-time
  quantities mean anything; raw-v3 late mismatch (t0 = 60: 7.96×10⁻⁴)
  collapses ×37.5 on memory removal (2.12×10⁻⁵).
- **Exercise:** port `drawChirp` (`website/js/tabcharts.js`, "9. chirp track")
  to egui_plot: load `website/data/chirp_track.json` (`t`, `f_inst`, `h_abs`),
  window t ∈ [−100, 120]M, horizontal dashed line at 0.0885/M, vertical at
  t = 0 (peak), y-range with headroom ([−0.08, 0.22] in the JS). All load/
  parse failures surface as a rendered error panel via your `Result` type —
  no `unwrap()` on file paths (the website had to learn the `file://` fetch
  lesson the hard way, HANDOFF §4.8).
- **Pass:** chart visually matches the website chirp panel; hovering/scrubbing
  is optional. Deliberately point the loader at a missing file and show the
  error panel (screenshot it into your notes — that's the artifact).

### Week 6 — wgpu basics: first triangle → a physics heightfield

- **Rust/GPU:** wgpu instance/adapter/device/queue, surface, render pipeline,
  vertex buffers, WGSL basics. Follow Learn WGPU in order; `pollster`/
  async-init is the standard trick for wgpu's async device request. Read:
  tutorial ch. "window/surface/pipeline/triangle", then the repo examples.
- **Physics:** Potential-barrier picture of ringdown: modes are resonances
  leaking off the Teukolsky barrier peak. Read Berti et al. 2009 (barrier/
  light-ring section) and `website/foundationsviz/README.md`:
  scalar (s = 0) tortoise barrier `V_*(r)`, peak `V_max = 0.4896 Mf⁻²` at
  r = 2.266 Mf, light ring r_ph = 2.0280 Mf, horizon r₊ = 1.7218 Mf at
  a = 0.692085.
- **Exercise (pick one; foundationsviz first):**
  (a) *Heightfield (recommended):* compute `V_*(r)` on CPU in f64 by porting
  `v_scalar` from `visuals/scripts/teukolsky_potential.py` (formula in the
  foundationsviz README: `Δ d/dr(Δ dR/dr) + [K² − Δλ]R = 0`, `u = √(r²+a²)R`,
  `dr*/dr = (r²+a²)/Δ`), build a triangle strip extruded along z, render with
  wgpu + a minimal WGSL lambert+Fresnel fragment shader, orbit with drag.
  (b) *Photon rays:* port the CPU RK4 equatorial geodesic integrator from
  `website/photon/photon-viz.js` (`R(r) = (r²+a²−ab)² − Δ(b−a)²`, 17-ray
  family at fractions of b_crit) and draw the polylines in 3D — bigger job,
  do (a) first.
- **Pass:** rotating barrier landscape on screen at a = 0.692085 with the peak
  numerically at r ≈ 2.266 (assert in a unit test, tolerance 1e-3), honest
  caption copied in spirit from foundationsviz ("real barrier shape,
  schematic packet — not a time-domain evolution"). Triangle-only weeks count
  as half-pass; don't skip Week 7 to polish Week 6.

### Week 7 — WGSL shaders: the ringdown spheroid, driven by real h(t)

- **Rust/GPU:** WGSL fragment shaders, uniforms, fullscreen-pass raymarching
  (no mesh): sphere-tracing an SDF in the fragment shader, Fresnel rim.
  Read: Learn WGPU shader chapters; then re-read the shader sources you are
  porting (`website/ringdownviz/ringdownviz.js` is WebGL/GLSL — the *math*
  ports, the syntax doesn't).
- **Physics:** QNM excitation, `C = E×T` (thesis Eq. 24): what part of each
  amplitude is universal Kerr (`E`, perturbation theory — Oshita 2021,
  LOcal PDF) vs merger-specific (`T`). Read Maggiore Vol. 1 BH-perturbation/
  ringdown sections (§1.3: verify chapters) and Berti et al. 2009 on
  excitation; skim `website/excitationviz/README.md` for the repo's own
  framing. Remember the caveat stack: flat-T is a t0 = 0 slice only
  (HANDOFF §3), and high overtones carry nonlinear contamination
  (Cheung/Giesler 2024–25, §4).
- **Exercise:** wgpu fullscreen fragment shader raymarching the oblate
  spheroid of `website/ringdownviz/` (semi-axes 1.78/1.38 illustrative,
  quadrupole wobble ∝ Re h(t), amber *Fresnel limb* — explicitly **not** a
  photon ring/shadow; straight rays). h(t) comes from your Week-2
  `overtoneSum` driven by `website/data/coeffs.json` (Mf, χf, ω_total,
  coeffs at t0 ∈ {0, 10, 20}M) + `qnm_omegas_0305.csv`, passed as uniforms;
  mode buttons (220-only / +221 / +quad / full N = 7) recompute h on CPU.
  Timeline mapping preserved: t_rel = 30·t Mf, τ220 = 12.33 Mf marked.
- **Pass:** at t = 0, full mode: `|h| ≈ 0.389` (the NR peak — the JS Node
  check `computeState(0,'full').h.abs = 0.3893`); quadrupole term reads
  (−0.000569, +0.002169) with its ×200 strip gain labelled, not hidden.
  A screenshot at the "overtones die away" segment (t_rel ≈ 8–16 Mf).

### Week 8 — Arbitrary precision spike: how far can the MST ν-solver port go?

- **Rust:** big floats via `rug` (GMP/MPFR/MPC bindings) — treat as a
  *feasibility spike*, not a promise. On Windows this needs native MPFR/GMP
  libraries (e.g. MSYS2) before `cargo build` will link; budget for that
  fight and timebox it.
- **Physics:** MST (Mano–Suzuki–Takasugi) excitation factors: ε = 2ω,
  κ = √(1−a²), τ = (ε − ma)/κ, three-term recursion α/β/γ, continued
  fractions R/L, ν from the CF equation (thesis §3.1–3.3, Eqs. 26–48;
  Sasaki–Tagoshi 2003). Read Leaver (§1.3) on why continued fractions are
  the method, and `docs/02` §11 (the Python port plan) before touching code.
- **Exercise:** attempt the mini-port of
  `reproduction/02_thesis_python_only/src/mst_excitation.py` in this order:
  1. f64 `cfk` (bottom-up continued fraction) + α/β/γ + `cf_equation` —
     unit test: `CFK[1,1,{j,3,7}] = 5/8` (the repo's verified indexing check,
     HANDOFF §4.2 — off-by-one here silently breaks everything downstream).
  2. Rising factorials / Γ ratios (`Knu`, `AnuP/M`, `Binc/Bref`) in f64;
     compare `fn_coeffs` magnitudes against `website/data/fn_coeffs.json`
     and ν seeds against
     `reproduction/01_thesis_python_mathematica/mathematica/data/nu_seeds.csv`.
  3. Only then: `rug`/MPFR-complex evaluation at dps ≈ 50 for **one** mode
     (a = 0.7, n = 0), comparing |E^(ZB)| against
     `mathematica/results/excitation_factors_mathematica.csv`.
- **Pass = either** the single-mode MPFR number matches Mathematica to
  ~1e-5 relative (the stage-2 headline), **or** a written blocker list. Known
  blockers to check against (all real, from reading `mst_excitation.py`):
  mpmath `dps = 50` + complex Γ/rising-factorial (`mp.rf`, `mp.gamma`);
  `mp.findroot` at tol 1e-35; ν *continuation* in ω from ω0 = 0.01 (seed
  ν = −2, 100 steps, adaptive subdivision to depth 6) with explicit rejection
  of spurious integer/half-integer CF-pole roots; the a ≥ 0.78 fallback
  (ω-continuation at a = 0.7 then spin continuation — direct path loses the
  branch at a = 0.8, n = 1; that mode once took 518 s in Python, full run
  ~810 s); `qnm.angular` for λ(ω) (Cook–Zalutskiy — no Rust equivalent);
  scipy PCHIP for Oshita's t_s(a) table (implementable in f64 — Fritsch–
  Carlson — but must match Mathematica `Interpolation[]` to ≤0.08% in
  |E^(O)|; linear interpolation errs 1.2%, HANDOFF §4.5); the `qnm`+scipy
  `NoConvergence` monkeypatch (Python-only wart, no Rust analogue needed).
- **Stretch:** implement PCHIP t_s(a) in f64 and pass the stage-3.5 check
  (PCHIP ≤0.08% vs Mathematica; linear −1.2% at n = 7).

### Week 9 — App polish: tabs, embedded assets, settings persistence

- **Rust:** egui layout/tabs, `include_str!`/`include_bytes!` for compile-time
  asset embedding, `std::fs` JSON settings file (write-to-temp + rename for
  atomicity; on Windows resolve `%APPDATA%`, fall back to beside-the-exe).
- **Physics:** none new — this week is information architecture. The website
  is a "field guide organised by subfield tabs" (`website/TABS_CONTRACT.md`:
  ringdown, excitation, nonlinear, foundations, surrogates, detector, binary
  in the v2 contract; the current site has since grown to 12 realm/utility
  tabs + Overview — **take the tab list from the live `website/index.html`
  when you build, not from memory**).
- **Exercise:** restructure the egui app into tabs mirroring the website
  panels that your ports now cover: Overview (headline numbers), Ringdown
  (Weeks 3–5 charts), Fit (Week 4), Chirp (Week 5), Barrier (Week 6),
  Spheroid (Week 7), MST-spike (Week 8 results/blocker note). Embed
  `website/data/*.json` + the stage-1 tables via `include_bytes!` so the
  binary is single-file. Persist {last tab, spin a, overtone N, t0, camera}
  to a settings JSON loaded at startup.
- **Pass:** fresh copy of the `.exe` in an empty folder runs with no repo
  checkout present; settings survive a restart; every tab's numbers still
  match their Week-1–7 oracles.

### Week 10 — Integration, headline tests, packaging, write-up

- **Rust:** `cargo test` suite organisation, release profile, binary size/
  startup sanity. No new concepts — consolidation week is deliberate.
- **Physics:** re-read HANDOFF §3 headlines and make the app *state* its
  provenance for each: which scan (raw v3 / memory-removed v3 / v2), which
  mass units, which extraction definition (matched extraction only —
  HANDOFF §4.12, the Pacilio 0.125-vs-0.381 lesson).
- **Exercise:** a `cargo test` suite mirroring the Python/Node headline
  checks, using embedded data (no network, no WSL):
  - Stage 1 (`tests/test_stage1.py`): best N = 7 mismatch ≈ 6.63×10⁻⁷ near
    t0 = −0.7M (2% tolerance), `|C_n|` at t0 = 0 to 1%, peak overtone n = 4
    (single sim) — recomputed via your Week-4 fit on `waveform.json`, not
    read off `mismatch.json` (different scan!);
  - Stage 2 spot-check (`tests/test_stage2.py`): only if Week 8 succeeded —
    |E^(ZB)| vs Mathematica <0.1%, E^(O) PCHIP <0.2%;
  - Stage 3 (`tests/test_stage3.py`): the catalog counts (3756
    non-deprecated, 590 thesis filter) are `sxs`-package outputs — in Rust
    these become *displayed constants with provenance*, or skip; but
    GW250114 Kerr frequencies f220 = 270.03 Hz, τ220 = 3.789 ms,
    τ221 = 1.253 ms are pure unit-conversion arithmetic from Mfω — test those
    (tolerances ±1 Hz / ±0.05 ms as in `tests/test_stage3.py`);
  - website core (`website/tests/test_core.js`): already Week 2.
  Then `cargo build --release`, copy the exe somewhere clean, run it, and
  write a one-page `docs/` note: what ported, what stayed Python/Mathematica
  (§3), and the Week-8 verdict.
- **Pass:** `cargo test` green from a clean checkout; release exe runs
  standalone; the write-up exists. That is the starter-app milestone —
  everything after is new features, not learning-to-compile.

---

## 3. Prerequisite gaps and honest warnings

**What does not port (stays offline, by design):**

- **`qnm` (Stage 1/2 frequencies + angular λ).** Leaver continued fractions +
  Cook–Zalutskiy spectral angular solver, `qnm 0.4.4` in WSL venvs. There is
  no Rust `qnm`. The app consumes precomputed ω tables
  (`qnm_omegas_0305.csv`, `qnm_spectrum.json`, `photon_orbit.json`). A native
  Leaver ω-solver is a research project, not a week-10 stretch goal — and
  remember the n = 8 AS-branch trap if anyone proposes one (`docs/02` §4.3).
- **`mpmath` MST at dps = 50** (Week 8): see the blocker list there. Even a
  successful single-mode spike leaves continuation, branch-tracking and the
  a ≥ 0.78 fallback — budget days, not hours, and only if the science needs a
  native E(a) grid (Lo et al. 2025 tabulated QNEFs, local PDF
  `2504.00084.pdf`, may make the whole port unnecessary — check before
  building).
- **`sxs` + HDF5 catalog work** (Stage 3.10 counts, `remove_memory` per-sim
  at ~18 s/sim, `SXSCONFIGDIR` cache): Python/WSL only. Rust reads the
  exported JSON/CSV/npz-waveform dumps. Windows Python has no `h5py`/`qnm`
  stack; WSL has no display for egui — develop the app on Windows, keep data
  generation in WSL (HANDOFF §5–6 invocation table).
- **Mathematica** (Stage-1 E^(O), `KerrMSTNu.m`): pinned Wolfram **14.3**
  kernel only — bare `wolframscript` defaults to an unactivated 15.0 and dies
  on licensing (HANDOFF §4.1). Rust never calls it; it reads its CSVs.
- **Surrogates:** `postmerger` GP pickles were serialized with
  scikit-learn 1.3.2; the local 1.8 raises `InconsistentVersionWarning` and
  may degrade predictions (HANDOFF §4.7) — pin `sklearn==1.3.2` in a venv.
  `surfinBH`/NRSur3dq8_RD likewise stay Python. The Rust app can *display*
  `surrogate_pacilio.json` / `surrogate_grid.json`; it cannot evaluate the GPs.
- **Detector work** (GW250114 full reanalysis, Bayesian pipelines): LOW
  tractability in the repo's own grading (`modern-papers-research.md` §5).
  The app shows the Kerr f–τ calculator numbers (Week 10 test); it does not
  touch strain data.

**Rust-specific honesty:**

- **Lifetimes will be the steepest part, specifically where shader/GPU code
  meets borrowed data:** wgpu surface/device lifetimes, async initialisation
  (`pollster` futures dropped before the App struct), and egui's immediate-mode
  closures capturing `&mut` app state. Mitigations that work at this scale:
  own your data (`Vec`, `String` — Week 3 structs own their JSON), keep GPU
  objects in a dedicated struct constructed once, avoid `Rc<RefCell<…>>`
  until you can name the cycle it hides. Expect Week 2 and Weeks 6–7 to fight
  you more than their "concepts" suggest; that is normal Rust, not a sign the
  approach is wrong.
- **Naive f64 is not dps = 50.** Cf. Week 8: continued fractions and Γ ratios
  at QNM frequencies are ill-conditioned near poles; if f64 and MPFR disagree,
  believe MPFR and investigate conditioning before "fixing" precision blindly.
- **Windows native-library friction** appears exactly twice: MPFR/GMP (Week 8)
  and GPU driver stacks (Weeks 6–7, mitigated by wgpu's portability). Both are
  timeboxable; neither blocks Weeks 1–5.
- Compile times for egui+wgpu are minutes on first build. Machine is the
  bottleneck, not you — start builds early, `cargo check` often.

**Prerequisites assumed:** working Python (numpy/scipy level — you have it;
this repo proves it), basic linear algebra (least squares, QR/SVD vocabulary),
and having read Sharma thesis §2–3 once. No prior Rust, no prior WGSL, no prior
HDF5. If the linear algebra is rusty, `docs/00` §1.2 (Eqs. 20–48 with the
operational definitions) is the fastest refresher — it exists precisely
because the thesis text layer garbles some groupings.

---

## 4. Textbook ↔ repo cross-reference

Topic → text/paper → repo artifact to read or run. "Run" = execute the oracle
before porting that week.

| Topic | Read | Repo artifact (read/run) |
|---|---|---|
| Units & conventions (M vs Mf, e^{−iωt}) | HANDOFF §9; Berti et al. 2009 §2 | `data/sxs/metadata_0305.json`; `results/tables/qnm_omegas_0305.csv` (both mass columns side by side) |
| Kerr QNM spectrum vs spin; damping times | Berti et al. 2009 Kerr section; Kokkotas & Schmidt 1999 | `website/data/qnm_spectrum.json`; `docs/02` §4 (incl. §4.3 n = 8 trap); `visuals/` QNM-spectrum GIF |
| Overtone fit, Eq. 20/21/22 | Thesis §2 (local PDF); Giesler et al. 2019 (PRX 9, 041060, local PDF) | Run stage-1: `reproduction/01_thesis_python_mathematica/python/fit_bbh0305.py` (WSL) → `results/tables/coeffs_0305.csv`, `fit_summary.json`; `tests/test_stage1.py` (19 checks) |
| Mismatch late-rise & memory | `docs/03a`, `docs/03b`, `docs/03c` (repo docs, primary) | `results/investigation/mismatch_scan_{raw_v3,nomemory_v3,v2}.csv`; `website/data/mismatch.json` (+ its `note`); `website/data/make_mismatch_nomemory.py` |
| Excitation factorisation `C = E×T`, Eq. 24/25 | Oshita 2021 (local PDF), Tables I/IV/VI; Zhang–Berti–Cardoso 2013 (via Oshita Table VI) | `website/data/factorization.json`; `website/excitationviz/` (README + page); stage-1 `results/tables/source_factor_ratios_bbh0305.csv` |
| t_s(a) phase conversion (PCHIP, not linear) | Oshita 2021 Table VI; stage-3.5 write-up | `mst_excitation.py` `TS_TABLE`/`t_s_of`; `tests/test_stage3.py` PCHIP check (≤0.2% vs linear >0.5%) |
| MST ν/continued fractions, E^(ZB)/E^(O) | Sasaki & Tagoshi 2003 (Living Rev. 6, 6); thesis §3.1–3.3; `docs/02` §8–11 | `reproduction/02_thesis_python_only/src/mst_excitation.py`; `mathematica/results/excitation_factors_mathematica.csv`; `website/data/fn_coeffs.json`; `tests/test_stage2.py` (10 checks) + `tests/test_mathematica.py` (6) |
| Modern QNEF tables (post-MST patchwork) | Lo, Sabani & Cardoso 2025, arXiv:2504.00084 (local PDF); Oshita & Cardoso 2024, arXiv:2407.02563 (local PDF) | `website/data/lo_comparison.json`; `reproduction/03_modern_papers/05_oshita…/` stage-3.5 results |
| Teukolsky equation, barrier, light ring | Teukolsky 1973; Sasaki–Nakamura 1982 (§1.3); Wald 1984 BH chapters (verify numbering) | `visuals/scripts/teukolsky_potential.py`; `website/foundationsviz/` (heightfield README: V_max, r_ph, r₊ numbers); `website/data/photon_orbit.json` |
| Photon geodesics, b_crit (≠ shadow diameter) | Wald 1984 (geodesics/Kerr); `docs/05` §4.8 guardrail | `website/photon/` (RK4 equatorial integrator, README limitations); node check `valuesAt(0.692085)` |
| Nonlinear/quadratic modes | Mitman et al. 2023 (PRL 130, 081402, local PDF); Cheung et al. 2024 arXiv:2310.04489; Giesler et al. 2025 arXiv:2411.11269 | `website/nonlinearviz/`; `website/data/quadratic.json`; `website/data/more_papers.json` (mitman44) |
| Mirror modes & mode mixing | Dhani 2021 arXiv:2010.08602; Dhani & Sathyaprakash arXiv:2107.14195 (local PDFs) | `website/data/mixing.json`; `website/data/more_papers.json` (Dhani mirror/mixing); stage-5.2 results |
| Robust extraction (greedy, supported-N) | Gao et al. 2025, arXiv:2502.15921 (local PDF) | `reproduction/03_modern_papers/02_gao…/`; `tests/test_stage3.py` Gao checks (≥5 modes at t0≈0, ≤1 at +20M) |
| Surrogates & catalogs | Pacilio et al. 2024 arXiv:2408.05276; Magaña Zertuche et al. 2025 arXiv:2408.05300; Scheel et al. (SXS v3) arXiv:2505.13378 (local PDFs) | `website/data/surrogate_pacilio.json`; `website/surrogatesviz/surrogate_grid.json`; `tests/test_stage3.py` SXS counts (3756/1341/597/590) |
| Instantaneous frequency / chirp track | `docs/03b` (memory/noise floor); Berti et al. 2009 (waveform phenomenology) | `website/data/chirp_track.json`; `website/js/tabcharts.js` `drawChirp`; `website/mergersync/` |
| Detector spectroscopy (GW250114) | LVK GW250114, arXiv:2509.08099 (local PDF) — context only, LOW tractability | `tests/test_stage3.py` GW checks (f220 270.03 Hz, τ220 3.789 ms, τ221 1.253 ms); `website/data/papers.json` |
| BMS frames / CCE (error floors) | Magaña Zertuche et al. 2022, arXiv:2110.15922 (local PDF) | `website/data/more_papers.json` (bms_cce); `docs/03b` §6 verdicts |
| Shader showcases to port (semantics, not syntax) | Each folder's README is the spec: technique, timeline, URL/`computeState` contract, limitations | `website/binary/` (no-disk raymarch), `website/hero/blackhole.js`, `website/ringdownviz/` (spheroid, Week 7), `website/foundationsviz/` (heightfield, Week 6), `website/photon/`, `website/horizonsviz/`, `website/excitationviz/`, `website/nonlinearviz/`, `website/mergersync/`, `website/surrogatesviz/` |

**Suggested crate/module layout at Week 10** (single binary, no workspace
until-unless MST gets its own binary):

```
src/main.rs        eframe app shell, tabs (W9)
src/core.rs        overtoneSum / mismatch (W2) — pure, fully unit-tested
src/data.rs        serde structs for website/data/*.json + stage-1 tables (W1, W3)
src/fit.rs         design matrix + nalgebra LSQ (W4)
src/charts.rs      egui_plot panels: mismatch, chirp, spectrum (W3, W5)
src/gpu_barrier.rs foundationsviz heightfield (W6)
src/gpu_spheroid.rs ringdownviz spheroid (W7)
src/mst_spike.rs   Week-8 verdict (f64 CF or MPFR single-mode; may be notes only)
assets/            embedded via include_bytes! (W9)
```

*End of roadmap. Companion docs: `HANDOFF.md` (status + gotchas), `docs/00`
(thesis/code audit), `docs/02` (qnm/MST tooling), `docs/03b` (memory),
`references/bibliography.md` + `references/modern-papers-research.md`
(verified paper catalog — trust these over §1.2 memory for formal citations).*
