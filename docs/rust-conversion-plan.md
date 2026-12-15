# Rust conversion plan — ringdown-source-factors desktop app

Date: 2026-12-15. Scope: assess converting the static website + reproduction
codebase into a small native Rust desktop app for personal (Windows-only) use.
Method: inspected `website/hero/blackhole.js`, `website/binary/binary-shader.js`,
`website/js/tabcharts.js` (`drawXY`), sampled 6 files in `website/data/*.json`,
the header/machinery of `reproduction/02_thesis_python_only/src/mst_excitation.py`,
`HANDOFF.md` §5 (environments), `website/tests/{check_assets.py,test_core.js}`,
`website/js/core.js`, `website/surrogatesviz/surrogatesviz.js`, and probed the
toolchain on this machine (below). No code was written or changed for this plan.

> **In-flight churn warning:** sibling agents are concurrently editing
> `website/hero/` and integrating `website/mergersync/` (shared-clock duo:
> binary shader + spectrogram/chirp canvas, `?t=&still=1&view=spec|chirp`).
> Line counts and constants for those two areas may move. This plan therefore
> ports *interfaces* (`computeState(t)` → uniforms, `?t=&still=1` contract),
> not hero/mergersync line-by-line internals, and puts mergersync last.

## 0. Verified inventory (measured 2026-12-15, this machine)

| Item | Measured | Notes |
|---|---|---|
| Rust toolchain | **`rustc`/`cargo`/`rustup`: NOT FOUND** | Phase 0 must install rustup. Present: VS Build Tools 2022 (via `vswhere`, `cl` not on PATH — rustup finds MSVC via vswhere), Strawberry gcc, Node, WebView2 runtime 158.x |
| Website JS showcases | 10 pages, ~9.5k lines in the showcase files alone (`hero` 1187, `binary` 1122, `ringdownviz` 1254, `excitationviz` 1232, `nonlinearviz` 713, `foundationsviz` 728, `surrogatesviz` 902, `horizonsviz` 1144, `photon` 680, `mergersync` 634) | All share the `?t=<0..1>&still=1` deterministic-still contract (e.g. `binary/binary-shader.js:45-50`) |
| Charts/UI JS | `js/tabcharts.js` + `js/charts.js` (~2.4k LOC per brief), `js/core.js`, `js/tabs.js`, `js/gallery.js`, `js/lightbox.js` | `index.html` is 1641 lines, 13 tab buttons/panels |
| Website data | `website/data/*.json` ≈ 0.41 MB (23 entries incl. generators); 54 JSONs repo-wide | Entirely plain JSON, no HDF5 on the website path |
| GIFs | ~161 MB repo-wide | Captured outputs of the stills pipeline, not source data; do **not** embed wholesale |
| Reproduction | 83 `.py` files repo-wide, 3 `.wls`, 3 Stein `.m` packages | Python in 3 disjoint environments (HANDOFF §5) |

The single most conversion-friendly design fact: every showcase already
separates a **pure timeline function** — e.g. `computeState(t)` in
`binary/binary-shader.js:236-295`, exported for Node tests at
`binary-shader.js:1108-1121` — from its renderers (WebGL + a 2D-canvas
fallback that shares the same `computeState`). The Rust port keeps that seam:
`compute_state(t) -> Uniforms` in Rust, one renderer per backend.

## 1. Executive verdict

**Feasible, and worth doing only if the goal is a native app (offline single
`.exe`, instant startup, learning Rust); not worth doing if the goal is merely
"the website in a window."**

Recommended path (3 lines):

1. **Primary: native `eframe`/egui** (+ `egui_plot`, custom shader views),
   data embedded as JSON via `serde_json`, Python/Mathematica kept offline as
   the data-generation source of truth.
2. **Fallback: Tauri webview** reusing `website/` verbatim — 2–4 days, near-zero
   risk, shipped first if the native spike (Phase 0) stalls.
3. **Hybrid boundary is permanent:** MST/QNM/SXS/GP numerics stay Python (WSL)
   + Mathematica (offline); Rust consumes precomputed JSON and does only
   display, interpolation, and light refits (LSQ, STFT) live.

Full native effort: **~100–180 focused hours** (Phases 0–3 below) to parity
with the current site; the Tauri fallback alone is ~12–30 hours. The hard
parts are *not* where a web port usually hurts (data is 0.41 MB of JSON;
shaders are single-`main()` arithmetic) — they are (a) long-form prose layout
without HTML/CSS, (b) 8 shader translations, and (c) any attempt to re-derive
MST factors in Rust, which this plan recommends **against**.

## 2. Component-by-component portability

### 2.1 WebGL shaders → wgpu/WGSL (manual) or glow/GLSL (near-verbatim)

Verified structure (both files read in full):

- **GLSL ES 1.00**: `attribute vec2 aPos; varying vec2 vUv;`
  (`hero/blackhole.js:80-87`, `binary/binary-shader.js:298-305`),
  conditional `precision highp/mediump` (`blackhole.js:100-104`),
  `gl_FragColor`, `texture2D` (hero blit only, `blackhole.js:92-97`).
- **Fullscreen-triangle raymarchers** (hero, binary, excitationviz,
  ringdownviz, nonlinearviz, horizonsviz): one triangle
  `[-1,-1, 3,-1, -1,3]`, no depth/stencil, all work in the fragment shader.
  Hero: 11 uniforms (`uRes…uDetail`, incl. `int uSteps`, `blackhole.js:106-117`),
  160-step compile-capped loop with early `break` (`:286-320`). Binary:
  20 uniforms (`binary-shader.js:313-332`), two-centre summed bending +
  tidal deformation, same helper functions (`hash13/noise3/fbm3/starLayer`
  are near-identical copies in both files — port once, reuse).
- **3D-mesh shaders** (surrogatesviz: `attribute vec3 aPos/aColor/aNormal`,
  `surrogatesviz.js:276-303`; foundationsviz: `aPos/aNor/aCol/aKind`):
  vertex transform with hand-rolled column-major `mat4` helpers
  (`surrogatesviz.js:203-220`). In Rust these become `nalgebra`/`glam`
  matrices + real vertex buffers; the mesh/grid generation logic
  (`ratioAt` bilinear, `surrogatesviz.js:90-106`) ports trivially.
- **Canvas-2D showcases** (photon: `photon/photon-viz.js:488` `getContext('2d')`;
  mergersync: `mergersync/mergersync.js:138`): no shader at all — port as
  egui `Painter` shapes / `egui_plot`, or as wgpu line rendering if fidelity
  demands. Cheapest class to port.
- Every WebGL showcase ships a **2D fallback renderer** sharing
  `computeState` (hero `create2DRenderer`, `blackhole.js:514-689`; binary
  `:652-855`). Native implication: the fallback becomes *optional* (only
  worth keeping as a cheap thumbnail/degraded path); `computeState` itself
  is the reusable asset.

**wgpu/WGSL path:** manual translation per shader. The fragment bodies are
pure arithmetic (hash/noise/fbm/geodesic step) — helpers translate 1:1
(`mix`, `fract`, `smoothstep` exist in WGSL). Real work is plumbing, not math:
uniforms become a `#[repr(C)]` uniform-buffer struct (WGSL uniform layout
pads `vec3` to 16 B — order fields or promote centres/axes to `Vec4`), the
`int uSteps` loop-break is legal WGSL, `varying` → `@location` struct fields,
`gl_FragColor` → `@fragment fn main(...) -> @location(0) vec4<f32>`.
Do **not** plan on automated GLSL→WGSL via naga's experimental GLSL frontend;
these shaders (dynamic loop break on a uniform, precision qualifiers,
`texture2D`) are exactly its weak spots. Manual WGSL ≈ 2–6 h per raymarcher
including uniform-layout debugging; mesh shaders ≈ 4–8 h.

**eframe+glow path (assess honestly):** eframe's glow backend exposes a
`glow::Context` to paint callbacks, and JS `gl.uniform1f/3f` calls map 1:1
to `glow::uniform_*` — the uniform plumbing above disappears. Caveat to
verify in Phase 0: desktop GL drivers vary on accepting ESSL 1.00
(`attribute`/`gl_FragColor`) under core-profile contexts; worst case is a
mechanical ~20-line rewrite to `#version 330` (`in/out`) — still much cheaper
than WGSL and keeps shader text close to the audited JS originals. glow has
no compute shaders and a dated feel, but these showcases need neither.
**Recommendation: spike both in Phase 0 (hero only), pick on evidence.**
Long-term, wgpu/WGSL is the better skill asset and unlocks headless readback
capture (§2.6) in the same stack; glow is the fast path to parity.

### 2.2 Canvas charts → `egui_plot` (primary), `plotters` (static only)

`website/js/tabcharts.js:343-471` `drawXY(canvasId, cfg)` is already a
data-driven plot spec: `{dataKey,title,xLabel,yLabel,xMin/xMax,xTicks,xFmt,
xLog?,yLog?,series:[{xs,ys,color,dash,width,markers,label}],
vlines?,hlines?,annotate?(ctx,box,xFn,yFn,cols)}`, called ~15 times
(`drawLo`, `drawFn`, … at `:484-1230`). Behaviour to preserve: log axes with
line-breaking outside range (`inRange`, `:377-382`), wrapped legends
(`legendRows`, `:226-237`), CSS-variable colours read fresh at draw time so
theme swaps recolour (`colors()`, `:73-86`), lazy draw on tab activation
(`:27-33`).

Rust mapping: a `ChartSpec` struct mirroring `cfg` field-for-field, rendered
with `egui_plot::Plot` (log axes, `Line`/`Points`, legend, cursor readout
come free — better than the JS). Gaps requiring custom work: dashed v/hlines
with edge-aware labels (`:391-432`), free-form `annotate` callbacks (port as
fixed annotations per chart, not arbitrary closures), scientific-notation
tick formatting (`fmtSciSup`, `:107-112` — port as a tick formatter).
`plotters` is the wrong primary tool (static bitmap/SVG, no interactivity);
keep it only if publication-quality static exports are wanted later.
`js/charts.js` (Overview-tab charts) follows the same conventions per its
header in `tabcharts.js:4-6` and ports the same way.

### 2.3 Tabs / gallery / lightbox UI → egui (primary), Dioxus/Tauri (fallback paths)

13 tabs in `website/index.html` (overview, ringdown, excitation, nonlinear,
horizons, binary, detector, foundations, shadows, surrogates + animations,
papers, data), currently HTML/CSS (`website/css/`, ~2.1k LOC) + `js/tabs.js`,
`js/gallery.js`, `js/lightbox.js`.

egui mapping is direct: tabs = a radio-row + match on enum, panels =
`ScrollArea` with rich text, gallery = thumbnail grid (`TextureHandle` from
embedded PNG posters), lightbox = fullscreen image widget. Two honest costs:

1. **Prose.** `index.html` is 1641 lines, much of it physics prose with
   sub/superscripts and entities (no MathJax/KaTeX — verified by grep — so
   Unicode sub/superscripts work, but tables, two-column layouts, and
   floated figures must be re-laid-out by hand in egui). This is the largest
   *hidden* cost after shaders; budget it explicitly (§4, Phase 1) and allow
   scope cuts (§7).
2. **Themes.** The current light "scholar paper" / dark themes key off CSS
   custom properties (`--ink --accent --sky …`, read by `tabcharts.js:68-86`).
   egui: define a `Theme` struct with both palettes and style chart colours
   from it — straightforward, arguably cleaner than CSS vars.

Dioxus desktop and Tauri both render through a system WebView
(WebView2 158.x is present here), so the HTML/CSS/JS UI could be reused —
but then the "Rust app" is a shell around the website (see §3).

### 2.4 Data layer → `serde_json` + `include_bytes!` (easy; already the architecture)

Sampled schemas (all flat, `serde` derive-friendly; `HashMap<String,…>`
stringified-int keys are the only friction — map to `BTreeMap<u32,…>` or
enums at parse time):

| File | Schema (sampled) | Size |
|---|---|---|
| `website/data/waveform.json` | `{t_peak_M, t[3397], h22_re/im/abs[3397]}` | 151 KB |
| `website/data/mismatch.json` | `{t0[50], series:{N→[50]}, raw_N7/raw_N0, floor_*}` | 19 KB |
| `website/data/qnm_spectrum.json` | `{a[39], omega:{n→[[re,im]×39]}}` | 19 KB |
| `website/data/photon_orbit.json` | `{a[100], r_plus, r_ph_pro, r_isco_pro, b_crit}` | 18 KB |
| `website/data/coeffs.json` | `{omegas_total:{n→[re,im]}, coeffs:{t0→{n→[re,im]}}, mf, chi_f}` | 2.7 KB |
| `website/data/surrogate_pacilio.json` | `{q[21], A221_rel, A330_rel, A221_rel_t0, chi1z, chi2z}` | 2.7 KB |

Plan: `include_bytes!` each JSON (total 0.41 MB — embedding cost is nil,
and it kills the current `file://` fetch failure mode, HANDOFF §4.8),
`serde_json::from_slice` lazily per tab (mirrors the JS lazy-draw), typed
structs in a `data` module. Complex numbers are `[re, im]` pairs throughout
(`js/core.js:13-19`) → `nalgebra::Complex<f64>`/`num-complex` adapter with a
custom `Deserialize`.

**HDF5/SXS:** do not bring `h5py`/`sxs` semantics into Rust. They live only
in WSL venvs (HANDOFF §5: `ringdown-review` and `bbh-simulation`;
§4.10: "Windows Python has no h5py/qnm stack"), with fragile env pins
(`SXSCONFIGDIR`, catalog `tag="3.0.0"`, ~18 s/sim `remove_memory`, §4.6).
The existing pipeline already extracts to JSON/CSV offline
(`website/data/generate_*.py`, `data/sxs/h0305.npz` → `waveform.json`) —
keep it. Direct Rust HDF5 (`hdf5` crate = HDF5 C-library binding) would add
a Windows native-library build problem (vcpkg/MSYS2) to read files the app
never needs raw. Only revisit if a future tab needs `Horizons.h5` directly.
`.npz` likewise: pre-extract offline; ad-hoc npy-in-zip parsing is possible
but buys nothing over the JSON boundary.

### 2.5 Python/Mathematica numerics → mostly *stay offline* (honest hybrid boundary)

| Numerics | Where it lives now | Rust verdict |
|---|---|---|
| Overtone sum + mismatch (`Σ Cₙ e^{−iωₙ(t−t0)}`, Eq. 21) | `website/js/core.js` (pure JS, node-tested) | **Port first** — `cargo test` vectors copied from `website/tests/test_core.js:21-52`. Trivial, high value. |
| Linear LSQ fits (numpy `lstsq`, per `(t0,N)`) | Stage-1 Python (WSL/Windows) | **Portable live** — complex LSQ via `nalgebra` SVD on the real-stacked block system `[[ReA,−ImA],[ImA,ReA]]`; mimics numpy `gelsd` conditioning. This *adds* capability: interactive `t0`/`N` refit sliders vs today's static JSON. Validate against `mismatch.json` (6.73e-7 @ t0=0, N=7 headline). |
| PCHIP `t_s(a)` (Oshita Table VI) | scipy `PchipInterpolator` in `mst_excitation.py:51-74`; linear errs 1.2%, PCHIP ≤0.08% (HANDOFF §4.5) | **Port the algorithm** (Fritsch–Carlson monotone cubic, ~100 lines) + unit-test against the 8 table points (`mst_excitation.py:43-45`). Needed by both MST-table interpolation and any live E^(O) display. |
| QNM frequencies `ω(a,n)` | `qnm` 0.4.4 in WSL (Leaver/AS root-finding; n=8 AS-branch trap, HANDOFF §4.4) | **Tables.** `qnm_spectrum.json` already is a 39-point `a`-grid × overtones; Rust interpolates (cubic/PCHIP in `a`). Re-deriving Leaver roots in Rust = research project, zero display value. |
| **MST excitation factors** | Python port with **mpmath at `dps=50`** (`mst_excitation.py:34-36`): continued fractions `R/L` (`:125-140`), complex-γ sums in `Knu` (`:152-172`, uses `mp.gamma`, `mp.rf`, `mp.fsum`), ν-continuation from ω=0.01 (`:25-30`); ~10 s/mode typical, 518 s outlier, ~810 s full run (HANDOFF §3) | **Hardest component; do not port in the app.** No mpmath equivalent exists. `rug` (MPFR/MPC via GMP) covers arbitrary-precision complex arithmetic and complex γ in principle, but on Windows it drags in GMP/MPFR native builds, and ν-continuation/spurious-root rejection (§4.3 lessons) must be reimplemented and revalidated to ≤1e-5 rel. (ZB) / 0.08% (EO). **Precomputed `a`-grid tables + PCHIP in Rust** matches the website's existing pattern (coeffs/qnm JSONs) at <1% of the risk. Optional Phase 4 research spike only. |
| `postmerger` sklearn GP surrogate (Pacilio 3dq8_20M) | WSL `bbh-simulation` venv; pickles pinned to sklearn 1.3.2 (HANDOFF §4.7) | **Already precomputed:** `surrogatesviz` embeds a 13×11 `(q,χ_eff)` grid (`ratio`, `a220`) generated offline (`surrogatesviz.js:4-11,60-62`) and bilinear-interpolates (`:90-106`). Rust: embed a denser grid if wanted (51×41 still <100 KB) + same bilinear code. ONNX (`ort` crate) is possible but exporting sklearn GP→ONNX is brittle and the runtime bloats the binary — unjustified when the grid is smooth and small. |
| STFT spectrogram (mergersync) | Precomputed grid `mergersync/spectrogram_grid.json`: Hann 1024, hop 64, nfft 2048 over `waveform.json` (3397 pts) | Either embed the grid as a texture (simplest) **or** compute live with `rustfft` — 3397 points is nothing. Live STFT is a nice Phase 4 demo, not a blocker. |
| Mathematica MST (Stein pkgs) | 3 `.wls` + 3 `.m`, kernel pinned to **14.3** (`wolframscript -local …14.3…`, HANDOFF §4.1/§5) | **Keep offline corpus.** Rust app never invokes Wolfram (licence + path fragility). Results enter via the same CSV→JSON extraction as today. |
| Mathematica/Python figure generation | `visuals/`, `website/data/generate_*.py` | Stay offline; Rust app displays PNG posters/textures. |

### 2.6 GIF capture pipeline → wgpu headless readback (genuine upgrade)

Today: per-showcase `capture_gifs.py` drives headless Edge/SwiftShader at
`?t=&still=1`, ~49–157 stills per GIF (e.g. `website/photon/capture_gifs.py:10-11`),
then assembles GIFs (~161 MB repo-wide). Rust replacement: a headless wgpu
render target in the same crate that owns the shaders — render
`compute_state(t)` to an offscreen texture, `copy_texture_to_buffer`
(respecting the 256-byte row alignment), unpad rows, encode PNG sequence
(`png`/`image` crates; assemble GIF/MP4 offline as today). CLI:
`--still <t> --out frame.png` / `--capture t0..t1 --fps N --dir …`.
Wins: real GPU instead of SwiftShader, exact deterministic pixels, no Edge
CDP plumbing. This requires the wgpu path (or an offscreen glow FBO readback)
— another point for making the shader module backend-shared and headless-
testable from day one. GIFs themselves: embed only posters/thumbnails;
full GIFs stay as external files the gallery can load from a folder.

### 2.7 Tests → `cargo test` + one `xtask` checker

Current gates: `website/tests/check_assets.py` (DOM ids, local hrefs exist,
JSON parses, media paths, `node --check`; `:1-80`),
`website/tests/test_core.js` (7 PASS, pure-math vectors),
`tests/test_stage1.py` (19), `test_mathematica.py` (6), `test_stage3.py` (17),
`test_stage2.py` (10) — all recorded ALL PASS (HANDOFF §6).

Rust equivalents:

- `test_core.js` vectors → unit tests verbatim (single-mode decay, two-mode
  sum, mismatch 0 / scale-invariance / orthogonality).
- Golden-number tests: LSQ refit reproduces `mismatch.json` headline values
  (6.73e-7 @ t0=0 N=7; |C₂₂ₙ| ladder HANDOFF §3); t_s PCHIP vs table;
  `ratioAt` slice value 0.120180 vs true-progenitor 0.125196
  (`surrogatesviz.js:31-34`).
- Asset checker → a small `xtask`/integration test: every embedded JSON
  parses into its typed struct, every gallery media path resolves, every
  tab enum variant has a panel. (DOM-id checks die with the DOM — replaced
  by compile-time exhaustiveness, an actual improvement.)
- Shader stills → tolerance-based golden-image tests (mean-abs-diff vs
  stored PNG); byte-exact is impossible across GPUs (`f32` contraction
  differs), so assert *perceptual* closeness, ideally on the headless wgpu
  path with a software adapter for CI determinism.
- Python suites stay as-is: they gate the *reproduction*, which remains
  Python/Mathematica. The Rust app adds its own gate; neither replaces the other.

## 3. Architecture options compared

| | **A. Tauri + WebView (site verbatim)** | **B. Native eframe/egui + egui_plot + wgpu/glow** | **C. Dioxus desktop** | **D. Axum server + WASM modules** |
|---|---|---|---|---|
| What it is | Rust shell, `website/` assets embedded, system WebView2 renders existing HTML/JS/WebGL | Immediate-mode native UI; charts via `egui_plot`; shaders via `PaintCallback` (wgpu/WGSL or glow/GLSL) | RSX-component UI rendered through a WebView (wry) on desktop | Rust HTTP server serving the site; `core.js` math recompiled to WASM for the browser |
| Effort to parity | **12–30 h (2–4 d)** | **100–180 h (Phases 0–3)** | 60–120 h (UI rewrite in RSX, shaders still JS-in-webview) | 60–100 h, and still a website |
| Binary size (est., release, stripped) | ~3–8 MB + system WebView2 (present here) | ~8–18 MB (wgpu) / ~5–10 MB (glow), everything embedded | ~10–20 MB | Server ~10–20 MB + browser |
| Perf | Identical to today's browser WebGL (incl. adaptive tiers) | Native-res shaders, no iframe/compositor overhead, instant tab switches | WebView-bound, ≈ A | Browser-bound, ≈ A |
| Learning value | Low (packaging exercise) | **High** (egui, wgpu/WGSL, serde, numerics — the actual point of the exercise) | Medium (RSX/reactivity, webview quirks) | Medium (WASM toolchain, server) |
| Risk | **Lowest**; asset protocol even fixes `file://` fetch (HANDOFF §4.8) | Shader-translation + prose-layout labour; no showstopper found | Framework maturity/churn; awkward JS interop for canvas/WebGL | Solves a problem nobody has (personal, offline, single user) |
| Capture pipeline | Unchanged (Edge stills) | **Headless wgpu readback replaces SwiftShader** | Unchanged | Unchanged |

**Recommendation — primary: B (eframe/egui).** It is the only option that
delivers the stated goal ("small native Rust desktop app"): single `.exe`,
no server, no WebView, embedded data, fast startup, and real Rust learning.
The codebase is unusually well-prepared for it: pure `computeState(t)`
functions, a data-driven chart spec, <0.5 MB JSON data, and precomputed-grid
precedent (`surrogatesviz`) already endorse the hybrid boundary.

**Recommendation — fallback: A (Tauri).** Build it first *only* if Phase 0
spike fails or stalls (e.g. shader plumbing fights back); it banks a working
app in days and its embedded-asset structure can host the site while native
tabs replace panels incrementally. C is dominated (A's reuse without A's
simplicity, B's rewrite without B's nativeness). D is rejected outright for
personal desktop use.

## 4. Phased migration plan

Estimates are focused hours for one developer new-ish to Rust (calendar time
×2–3 for a side project). Rust is **not installed** on this machine today —
Phase 0 includes `rustup` (MSVC target; VS Build Tools 2022 already present).

### Phase 0 — Shell + proof spike (10–18 h, 1–3 days elapsed) → **go/no-go gate**

- Install rustup; create workspace: `app` (eframe binary), `core` (math/data,
  no UI), `shaders` (uniform structs + shader source, backend-agnostic).
- Window with tab row (all 13 stubs), dark/light theme struct.
- Embed 2 JSONs (`coeffs.json`, `mismatch.json`) via `include_bytes!` +
  `serde_json` typed structs; render the mismatch chart with `egui_plot`
  from a `ChartSpec` mirroring `drawXY` cfg.
- Shader spike, hero only: same GLSL body compiled (a) via glow
  `PaintCallback`, (b) hand-translated to WGSL via egui-wgpu. Record which
  path hurts less (uniform layout vs context quirks) — this decides §2.1.
- **Deliverable:** runnable `.exe`, one real chart, one live shader.
  **Gate:** if neither shader path works in ~1 day, fall back to Tauri (A)
  and revisit.

### Phase 1 — Core math + data layer + chart system (24–40 h)

- `core` crate: `overtoneSum`, `mismatch`, `propagateCoeffs` ported from
  `website/js/core.js`; `cargo test` = `test_core.js` vectors verbatim.
- Typed `serde` structs for all `website/data/*.json` (+ `factorization`,
  `horizons`, `chirp_track`, `more_papers`, `papers`, `media`); lazy
  per-tab loading mirroring `tabcharts.js:27-33`.
- `ChartSpec` widget wrapping `egui_plot`: series, dashes, markers, v/hlines
  with labels, log axes, custom tick formatters, legend; port all ~15
  `tabcharts` charts + `charts.js` Overview charts. Colours from the egui
  `Theme` (both palettes from the CSS vars).
- Tab panels with prose for the chart-led tabs (Ringdown, Excitation,
  Nonlinear, Horizons, Binary, Detector, Foundations, Shadows, Surrogates);
  Unicode math text (no MathJax exists today — nothing to stay compatible with).
- **Deliverable:** every chart live in Rust; numbers match website JSON.

### Phase 2 — Shader showcases (50–90 h; ~6–12 h per page incl. debugging)

Order (cheapest/highest-value first), noting hero/mergersync churn:

1. `hero` (finish Phase 0 spike; drop the 2D blit path natively, keep
   `iscoRadius`→uniforms derivation in `core`).
2. `binary` (20 uniforms; `computeState` + tidal profiles port as pure Rust
   — the JS tables/profiles at `binary-shader.js:87-233` are already pure).
3. `photon` (canvas-2D → egui painter/plot; no shader).
4. `ringdownviz`, `excitationviz`, `nonlinearviz`, `horizonsviz`
   (fullscreen raymarchers; shared hash/noise/fbm helpers from hero/binary).
5. `foundationsviz`, `surrogatesviz` (mesh shaders; `glam` matrices,
   vertex buffers from the embedded grid / `area_theorem.json`).
6. `mergersync` **last** (sibling integration in flight; port the frozen
   contract: shared clock `u`, `BinaryMerger.setT`-equivalent, spec/chirp
   toggle; STFT grid embedded or `rustfft` live).
- Each page: scrub/play/speed controls + drag-orbit in egui (replaces the
  DOM slider/drag wiring, e.g. `binary-shader.js:1000-1079`), adaptive
  quality retained as render-scale tiers (hero tier table,
  `blackhole.js:786-803`, maps to a Rust enum).
- **Deliverable:** all showcases live, scrubbing identical timelines.

### Phase 3 — Gallery, papers/data tabs, capture CLI, packaging (20–35 h)

- Gallery grid + lightbox over embedded poster PNGs (not the 161 MB GIF set;
  optionally load GIFs/anims from a user folder path at runtime).
- Papers tab (24 entries, `papers.json`) as a table/list; Data tab as
  dataset summaries (link out to repo folders).
- Headless capture in `shaders`/`app` CLI mode (`--still`, `--capture` →
  PNG sequence; optional GIF via `gif` crate), replacing Edge/SwiftShader.
- `xtask` asset checker (embedded JSON parses, media resolved, tab/panel
  exhaustiveness); golden-image shader tests with tolerance.
- Release profile (opt, LTO, strip, `panic=abort`); single `.exe`, target
  <20 MB, cold start <1 s.
- **Deliverable:** parity app. Tauri fallback (if built) retired or kept as
  the "website viewer".

### Phase 4 — Optional live numerics (40–120 h+, research-risk, only if wanted)

- Interactive LSQ refit: sliders for `t0`/`N` recompute `Cₙ` + mismatch live
  from embedded `waveform.json` (SVD via `nalgebra`) — new capability the
  static site cannot offer; validate vs `mismatch.json`.
- Live STFT (`rustfft`) for mergersync; denser GP grid regeneration script
  (still Python/WSL-generated, Rust interpolates).
- **MST in Rust via `rug`/MPC** — explicitly a research spike, not a
  deliverable: reimplement ν-continuation + CF machinery
  (`mst_excitation.py:82-180`+) at 192-bit precision, validate against
  Mathematica/Oshita tables to the §3 tolerances. Weeks, not days, and
  blocked on Windows GMP/MPFR builds. Default answer remains tables.

### What stays Python/Mathematica offline (permanent boundary)

SXS fetch + `remove_memory` sweeps (~18 s/sim), `qnm` root-finding, MST
(mpmath, dps=50), `postmerger` GP evaluation, Mathematica Stein/MST drivers
(14.3-pinned), all figure/JSON generation (`generate_*.py`), and the Python
test suites gating reproduction validity. Rust *consumes and interpolates*
their outputs; it does not re-derive them. Any new data enters the app by
re-running a generator and rebuilding — same as the website today.

## 5. Wins available only in the native app vs losses

**Wins**

- **No server, no `file://` fetch failures** (HANDOFF §4.8): data is
  `include_bytes!`-embedded; double-click-and-run.
- **GPU shaders at native resolution** without iframe embedding: the site
  embeds 8 showcase iframes in `index.html` (HANDOFF §7); native removes
  iframe sizing/pointer/scroll workarounds in one stroke, and the hero's
  adaptive-tier machinery can target the real GPU instead of SwiftShader.
- **Precomputed grids stay cheap:** spectrogram grid, surrogate grid,
  qnm/coeff tables all embed as-is; Phase 4 can densify them freely.
- **Instant startup / tab switches:** 0.41 MB JSON parses in ms; no HTTP,
  no JS parse, no CDN (there is none today — but also no dev-server dance).
- **New interactivity:** live LSQ refit, live STFT, headless native-res
  capture; one `.exe` to copy to another Windows machine.
- **Compile-time integrity:** tab/panel/data exhaustiveness replaces
  `check_assets.py` string-matching.

**Losses (honest)**

- **Browser dev tools gone:** shader debugging = wgpu validation layers /
  RenderDoc / `println!` — slower loop than Chrome's WebGL inspector.
- **Typesetting downgrade:** HTML sub/superscripts, tables, and multi-column
  prose have no egui equivalent; long-form tabs (Overview/Papers) will look
  plainer. (Mitigated by: no MathJax/KaTeX to lose parity with.)
- **No linkability:** no URLs, no open-in-new-tab, no anchor deep-links to
  tabs; sharing = sending the `.exe`.
- **Update friction:** a data/text fix = rebuild + redistributed `.exe`
  (trivial locally, annoying vs editing a text file).
- **Single-implementation risk:** egui/egui_plot/wgpu API churn across
  versions is real; pin versions in `Cargo.lock` from day one.

## 6. Risks / open questions

1. **mpmath-equivalent precision (highest technical risk, avoided by design).**
   MST needs 50-digit complex arithmetic incl. γ/Γ ratios
   (`mst_excitation.py:152-172`). `rug`/MPC can in principle, but Windows
   native-lib builds + ν-continuation revalidation (spurious half-integer
   roots, integer-shift branch invariance — HANDOFF §4.2-4.3) make it a
   multi-week research spike. **Mitigation: tables + PCHIP; revisit only
   as Phase 4.** Open question: grid resolution in `a` needed for ≤0.08%
   E^(O) after interpolation (39-point qnm grid is the template to test).
2. **wgpu vs glow shader cost** is the Phase 0 unknown (uniform-buffer layout
   + WGSL translation vs ESSL-on-desktop-GL acceptance). Bounded: hero spike
   answers it in a day; worst case is Tauri fallback, not failure.
3. **WSL-only extraction:** `sxs`/`qnm`/`postmerger` require the two WSL
   venvs (HANDOFF §5) with fragile shell-quoting (write `.sh` files, §4.10).
   Any Rust-side live-data ambition dies here — by design the app is a
   viewer over frozen extractions. Open question: does the owner want a
   "refresh data" button that shells out to WSL? (Possible later, ugly.)
4. **Windows-personal-use assumptions are safe:** source of truth is one
   machine; no code signing, no store, no macOS/Linux portability required.
   WebView2 (present, 158.x) only matters for the Tauri fallback. MSVC build
   tools are present (rustup will find them); Strawberry gcc is irrelevant.
5. **Prose volume:** `index.html` 1641 lines across 13 tabs — porting all
   prose faithfully could rival shader effort. Mitigation: §7 scope cuts;
   chart/shader tabs first, prose-heavy tabs simplified.
6. **In-flight churn:** hero + mergersync are being edited/integrated by
   siblings *now*. Freeze their contracts (`computeState`, `?t=&still=1`,
   mergersync `view=` param) before Phase 2 touches them; re-measure line
   counts at Phase 2 start.
7. **GPU variance:** golden-image tests must be tolerance-based; Windows
   driver differences (real GPU vs SwiftShader) will produce pixel noise.
   The site already lives with this (headless Edge evidence only,
   HANDOFF §4.9).

## 7. Decision checklist for the owner

- [ ] **Goal check:** native `.exe` + Rust learning (→ eframe, §3B) or just
      "website as an app" (→ Tauri, §3A, stop reading)?
- [ ] **Phase 0 spike outcome:** glow vs wgpu — which compiled the hero
      shader with less pain? (Decides all of Phase 2 tooling.)
- [ ] **Scope cut 1 — which tabs first?** Suggested order: Overview (hero +
      headline charts) → Ringdown → Binary → Excitation → Shadows/Photon →
      Nonlinear → Horizons → Foundations → Surrogates → Detector →
      **mergersync last** (in-flight). Papers/Data/Animations tabs are
      lowest-value in native form (link/list views) — cut or stub first.
- [ ] **Scope cut 2 — prose fidelity:** full port of `index.html` text, or
      condensed captions per tab with the website kept as the long-form
      reading copy? (Largest effort swing in Phase 1.)
- [ ] **GIFs in app?** Embed posters only (recommended) vs runtime folder
      loading vs embedding a curated subset of the 161 MB.
- [ ] **Live numerics wanted?** Interactive LSQ refit (Phase 4, ~1 week,
      genuinely new capability) vs static JSON display (parity only).
- [ ] **MST/QNM in Rust?** Recommended answer: **no — tables** (§2.5, §6.1).
      Confirm before anyone budgets `rug`.
- [ ] **Capture pipeline:** replace Edge/SwiftShader GIF capture with wgpu
      readback in Phase 3, or keep the Python capture scripts against the
      still-running website? (Both can coexist during migration.)

---

*Appendix — key file map for the implementer:* shaders
`website/hero/blackhole.js`, `website/binary/binary-shader.js`,
`website/{photon,ringdownviz,excitationviz,nonlinearviz,foundationsviz,
surrogatesviz,horizonsviz,mergersync}/*.js`; charts `website/js/tabcharts.js`
(`drawXY:343`), `website/js/charts.js`; math `website/js/core.js` +
`website/tests/test_core.js`; data `website/data/*.json` (+ generators);
numerics `reproduction/02_thesis_python_only/src/mst_excitation.py`,
`reproduction/01_thesis_python_mathematica/` (`.wls` + Stein `.m`);
environments/versions `HANDOFF.md` §5; current test gates `HANDOFF.md` §6.
