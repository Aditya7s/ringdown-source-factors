# Ringdown website — run & test

Static site (no build step, no CDN dependencies — works offline).

## Run

From this `website/` folder:

```
python -m http.server 8000
```

Then open http://localhost:8000/

(fetch() of the JSON data requires http serving; opening index.html
as a file:// URL will show graceful error messages instead of charts.)

## Structure

- `index.html` + `css/style.css` — page structure & design (dark ink-navy, Okabe–Ito accents)
- `hero/blackhole.js` — WebGL lensed-accretion-disk black hole (2D fallback), controls: spin / tilt / speed / pause
- `js/core.js` — pure QNM math (overtone sum, mismatch), unit-testable in Node
- `js/charts.js` — interactive charts: overtone explorer, mismatch scan, QNM spectrum vs spin, C=E×T bars
- `js/gallery.js` — animations gallery + modern-papers timeline from JSON
- `data/*.json` — datasets generated from project results (see `data/generate_data.py` if present)
- `assets/` — GIFs/PNGs copied from `../visuals` and stage-1 figures
- `INTERFACE_CONTRACT.md` — the subagent/component contract this site was built to

## Test

```
python tests/check_assets.py                       # ids, links, JSON, node --check
node tests/test_core.js                            # RingdownCore unit tests
```

Plus browser QA (console errors, screenshots, slider interaction)
— see `../tests/`? Website test results are recorded in
`TEST_REPORT.md` in this folder after integration.
