# Website interface contract (all subagents MUST follow)

Static site, no build step, no external CDN dependencies (must work offline).
Serve from this `website/` folder: `python -m http.server 8000` then open index.html.

## File ownership (do not edit other agents' files)

- Agent A (hero shader): `website/hero/blackhole.js` ONLY (plus optionally `website/hero/README.md`).
- Agent B (data + charts): `website/data/*.json`, `website/js/core.js`, `website/js/charts.js` ONLY.
- Agent C (page + CSS): `website/index.html`, `website/css/style.css` ONLY.
- Agent D (gallery/papers/media): `website/js/gallery.js`, `website/data/media.json`, `website/data/papers.json`, copies in `website/assets/` ONLY (do not touch index.html/css).
- Main agent integrates and fixes conflicts afterwards.

## DOM contract (index.html must contain these IDs; JS attaches to them)

Hero / black hole:
- `<canvas id="bh-canvas">` — Agent A animates this (WebGL, 2D fallback). Auto-init on DOMContentLoaded.
- Hero controls (Agent A wires if present): `<input id="bh-spin" type="range" min="0" max="0.95" step="0.01" value="0.7">`, `<input id="bh-tilt" type="range" min="-60" max="60" step="1" value="18">` (degrees), `<input id="bh-speed" type="range" min="0" max="2" step="0.05" value="1">`, button `<button id="bh-pause">`. Readouts `<span id="bh-spin-val">` etc. optional.

Overtone explorer (Agent B):
- `<canvas id="overtone-canvas">`
- `<input id="ov-n" type="range" min="0" max="7" step="1" value="7">` + `<span id="ov-n-val">`
- `<input id="ov-t0" type="range" min="-10" max="40" step="1" value="0">` + `<span id="ov-t0-val">`
- `<div id="ov-stats">` text summary (mismatch etc.)

Mismatch explorer (Agent B):
- `<canvas id="mismatch-canvas">` (hover crosshair optional but nice)

QNM spectrum explorer (Agent B):
- `<canvas id="qnm-canvas">`
- `<input id="qnm-spin" type="range" min="0" max="0.95" step="0.01" value="0.692085">` + `<span id="qnm-spin-val">`

Factorization (Agent B):
- `<div id="factor-bars">` container (Agent B renders bars inside; simple divs or a canvas `<canvas id="factor-canvas">` — pick ONE and note it in your report; the div container must exist, canvas may be created by JS inside it if needed).

Gallery (Agent D):
- `<div id="gallery-grid">` — Agent D JS populates from `data/media.json`.

Papers timeline (Agent D):
- `<div id="papers-grid">` — Agent D JS populates from `data/papers.json`.

SXS counters (Agent C static HTML numbers OR Agent D JS animates; either way elements):
- `<span class="counter" data-target="3756">0</span>` etc. (Agent C writes static final numbers as text content too, so no-JS still reads correctly.)

Script tags at end of body (Agent C writes these exact tags):
```html
<script src="hero/blackhole.js"></script>
<script src="js/core.js"></script>
<script src="js/charts.js"></script>
<script src="js/gallery.js"></script>
```

## JS API

`js/core.js` (Agent B): pure functions, attached to `globalThis.RingdownCore`
AND `module.exports` when available (for Node tests):
- `overtoneSum(tArray, t0, coeffsArray, omegasArray)` → complex array [{re,im}...] or Float arrays; document return shape.
- `mismatch(hNR, hModel, tArray)` → number (thesis Eq.21 inner product, trapezoid).
- `dampedExp(t, t0, omega)` helper.
Must pass `node --check` and be unit-testable in Node without DOM/qnm.

`js/charts.js` (Agent B): on DOMContentLoaded fetches `data/*.json` (relative paths from index.html), draws the four canvases/div, wires sliders listed above. Handle canvas resize + devicePixelRatio. If a canvas is absent, skip gracefully. Colors: use CSS variables if present (--accent etc.), else sensible defaults.

`hero/blackhole.js` (Agent A): on DOMContentLoaded init `#bh-canvas` if present. WebGL fragment shader black hole (gravitationally lensed accretion disk + photon ring + relativistic beaming tint + starfield), animated, respecting prefers-reduced-motion (render one static frame), pausing when tab hidden, and the bh-* controls when present. 2D-canvas fallback if WebGL unavailable. No external assets/textures (procedural noise in shader). Must not throw console errors if canvas missing.

`js/gallery.js` (Agent D): fetches `data/media.json` + `data/papers.json`, populates `#gallery-grid` (figure+figcaption+img/GIF) and `#papers-grid` (article cards: year, title, authors, arXiv/DOI link, status badge, one-line relation). Graceful no-op if containers absent. Escapes text (use textContent/DOM building, not innerHTML with unescaped data — or a small escape helper).

## JSON schemas (Agent B/D produce, charts/gallery consume)

- `data/waveform.json`: `{t_peak_M, dt_note, t:[...], h22_re:[...], h22_im:[...], h22_abs:[...]}` — downsampled to <=4000 points around peak window incl. ringdown (keep t relative to peak, range approx [-300, 200] plus a coarse inspiral tail if feasible; document).
- `data/coeffs.json`: `{omegas_total: {"0":[re,im],...}, coeffs: {"0": {"0":[re,im],...}, "10": {...}, "20": {...}}, mf: 0.95203, chi_f: 0.692085}` — C_n at t0=0,10,20 from stage-1 CSVs (total-mass units).
- `data/mismatch.json`: `{t0:[...], series: {"0":[...], ..., "7":[...]}}` from mismatch_scan.csv (50 t0 points).
- `data/qnm_spectrum.json`: `{a:[...grid...], omega: {"0":[[re,im] per a], ..., "7":[...]}}` M_f*omega from qnm (WSL venv), a grid 0..0.95 step 0.025 (39 pts), n=0..7. Also include `tau` derivable client-side.
- `data/factorization.json`: `{n:[0..7], C_ratio:[...], E_ratio:[...], T_ratio:[...]}` at a=0.6921 t0=0 (stage-1/stage-2 values).
- `data/media.json` (Agent D): `[{title, src, caption, kind}]` src relative like `assets/inspiral_merger_ringdown.gif`.
- `data/papers.json` (Agent D): `[{year, title, authors, arxiv, doi, url, status, blurb}]` for the 10 stage-3 papers + thesis.

## Design (Agent C)

Dark theme matching visuals/ (ink-navy background ~#0a1120, Okabe-Ito accents), sticky nav, hero full-viewport with canvas + big title, sections: hero, story (thesis in one paragraph + key numbers/counters), overtone explorer, mismatch, QNM spectrum, factorization, animations gallery, papers timeline, SXS/data provenance, references/footer. Responsive (single column <720px), accessible (labels for sliders, alt text placeholders, focus styles, sufficient contrast). Copy must be physically accurate (numbers from project READMEs: best mismatch 6.63e-7, chi_f 0.692085, 3756 sims, peak overtone n=5 sweep, etc.). No lorem ipsum.

## Assets (Agent D copies)

Copy from `../visuals/*.gif` + `../visuals/teukolsky_potential.png` into `website/assets/`, and stage-1 figures from `../reproduction/01_thesis_python_mathematica/results/figures/*.png` into `website/assets/figures-stage1/` (only fig1..fig5). Verify sizes <2MB each file (GIFs already ~1-2MB ok).

## Quality gates (all agents)

- `node --check` passes on every JS file you write.
- No console errors on load (main agent will browser-test).
- Works from file:// ? fetch() of JSON fails on file:// in some browsers — the documented run method is the local http.server above; still, charts/gallery should fail gracefully (show a short message) if fetch fails.
