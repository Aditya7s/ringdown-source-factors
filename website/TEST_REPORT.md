# Website test report

Site: `ringdown-source-factors/website/` (static, no build step).
Served locally: `python -m http.server 8123` from `website/`.

## Automated tests (all pass)

```
python tests/check_assets.py     # contract IDs, local links, JSON parse, media assets, node --check ×4 — ALL PASS
node tests/test_core.js          # RingdownCore: single-mode sum, two-mode sum, mismatch identity/scale-invariance — ALL PASS (7/7)
```

Charts agent also verified independently: Python recomputation from
the website JSONs reproduces stage-1 mismatches (6.7298e-7 @t0=0,
1.0823e-6 @10M, 3.0725e-6 @20M) and coefficient-propagation
invariance to 1.8×10⁻¹⁴; headless-Edge render + slider extremes +
forced fetch-failure paths passed.

## Browser QA (in-app browser, this session)

- Page loads with **zero console errors** (checked on load and after
  interactions).
- Live DOM: 11 gallery cards, 10 paper cards populated; overtone
  stats read "N=7 … Mismatch vs NR over [0,90]M = 6.73e-7" with the
  correct |Cₙ|/|C₀| ladder.
- Slider interactions verified live: overtone count 7→2 updates
  stats/mismatch; hero spin slider updates readout (0.70→0.30);
  QNM spin slider updates readout (0.690→0.400). Page then reloaded
  to defaults.
- Screenshots visually inspected (hero, story, overtone explorer +
  chart, QNM spectrum chart, mismatch chart, C=E×T bars, gallery,
  papers): all render correctly, legible, no overlaps/clipping.
  Hero screenshot retained at `tests/screenshot_hero.png`
  (1400×950, headless Edge/SwiftShader).
- HTTP smoke test: `/`, all `data/*.json`, all JS, and GIF assets
  return 200 with correct sizes.

## Known minor cosmetics

- QNM spin slider (step 0.01) sanitises the initial 0.692085 to
  0.690 in the readout — consistent labelling, no functional issue.
- Overtone/QNM slider rows show value + unit in separate spans
  (slight duplication in layout, readable).
- Charts require http serving (fetch of JSON); on file:// they show
  a graceful error message instead of data.

## Hero GPU performance (verified in-app browser, __BH_STATS__)

- Playing onscreen: continuous frames (fps 60 reported).
- Paused: **+0 frames over 1.6 s** (637→637 after the pause frame).
- Slider input while paused: **exactly +1 frame**.
- Quality=Low: tier 3, 80 raymarch steps, 0.55 render scale (radius-aware step
  clamp; pre-fix 32 steps truncated back-disk rays — see hero README measured results.
  Threaded (2D) preset additionally forces the laminar threaded-arc fallback.)
  (canvas 1231×994 → 677×547), +1 frame for the change.
- Offscreen IntersectionObserver pause and adaptive auto step-down
  share the tested loop path but were not separately driven in
  headless tests (see hero/README.md).

## Tabs redesign + themes (verified in-app browser)

- 10 tabs (7 fields + Animations/Papers/Data), one panel visible at a
  time; deep links (#tab-*, legacy #overtones/#binary/#gallery) verified.
- Light paper theme (framed hero plate, serif headings, single-ink KPI
  numbers); dark theme via nav toggle (persisted, charts recolor via
  CSS variables — verified both).
- New tab charts drawn on activation (Lo, f_n, quadratic, photon-orbit,
  mixing, Pacilio surrogate, detector f–tau with mass slider).
- Binary GIFs recaptured disk-free with slim caption bar (panel-fix
  marker protocol); gallery/lightbox verified with 15 media cards.

## Realms, Overview-as-tab, and stage-05 papers (2026-12-15)

- 12 realm/utility tabs + **Overview** (hero+story in `panel-overview`); exactly one
  panel visible; every activation lands the panel top directly below the measured
  sticky header (114px desktop). Hero pause/resume across hide/show verified
  (`__BH_STATS__` playing + frames resume; canvas restores to 809×606 client).
- Flat paper backgrounds (notebook ruling removed), 1360px container, 4/3 hero plate
  (disk ~58% of plate width), tab bar shares the container inset (Δx=0 vs brand).
- Stage-05 integration: six new charts from `data/more_papers.json` — Mitman (4,4)
  quadratic (Nonlinear), Dhani mirrors + h32 mixing + BMS/CCE frames (Foundations),
  Gao greedy (Ringdown), Baibhav bias (Detector). papers.json now 24 entries;
  per-tab papers rows verified populated (detector 8, foundations 11, ringdown 9,
  nonlinear 5 links).
- Verified in-app browser this session: fresh load, tab clicks, deep links,
  keyboard, theme toggle spot-checks — **zero console errors**.
  `python tests/check_assets.py` **ALL PASS**; `node tests/test_core.js` **7/7**;
  top-level stage1/stage2/stage3/mathematica suites **ALL PASS** (re-run Dec 15).

## New graphics: photon geodesics, ringdown modes, spectrogram, area theorem (2026-12-15)

- Live shader-style pages (binary `?t=&still=1` contract, GIF capture <8 MB each):
  `photon/` equatorial Kerr geodesics (Shadows tab iframe) and `ringdownviz/`
  remnant-mode modulation from the real stage-1 BBH:0305 fit (Ringdown tab iframe).
- GIFs: `detector_spectrogram.gif` (Detector tab), `horizons_area_theorem.gif`
  (Horizons tab); gallery 15 → **23 entries** with derived posters; lightbox verified.
- Verified in-app browser: Shadows/Ringdown embeds render (lazy iframes load on
  scroll), dark theme spot-check, **zero console errors**;
  `python tests/check_assets.py` **ALL PASS** (media n=23).
- Known cosmetic: 640px panel GIFs displayed ~1300px wide are soft (sharp in gallery);
  raw QA capture frames under `photon/qa*/`, `ringdownviz/qa*/` are regenerable via
  each folder's `capture_gifs.py` and intentionally not committed.

## Five more 3D showcases (2026-12-15)

- Live WebGL pages embedded like Binary: `horizonsviz/` (3D horizon merger,
  Horizons tab below the kept 2D area GIF), `excitationviz/` (wavefront strike →
  ringing → C=E×T ladder), `nonlinearviz/` ((4,4) deformation, linear→quadratic),
  `foundationsviz/` (wavepacket on the real scalar barrier), `surrogatesviz/`
  (postmerger GP surface, BBH:0305 χeff marker) — each with 3 captured GIFs <8 MB.
- Gallery 23 → **38 entries** with posters; lightbox verified.
- Verified in-app browser + agent CDP: all five embeds render on scroll, dark-theme
  spot-check, deep links OK, **zero console errors**;
  `python tests/check_assets.py` **ALL PASS** (media n=38). 8 shader iframes total
  (binary, photon, ringdownviz, + these five… minus overlaps = binary/photon/
  ringdownviz/horizons/excitation/nonlinear/foundations/surrogates).

## Quality round: tidal lag everywhere + audit fixes (2026-12-15)

- Audit `docs/audit-3d-quality.md`: hero/binary/photon meet the binary bar;
  nonlinear/foundations/surrogates/horizons close; ringdownviz/excitation below.
- Tidal deformation with ROTATIONAL LAG in binary + horizonsviz shaders
  (ε→0.26–0.27 at plunge, δ→~32°/31.5°, volume-preserving, tips meeting before
  sphere-touch); horizons orbit chirps (1.42 orbits in last 0.1t vs 0.29 first).
- Ringdownviz rewritten WebGL (limb rim rename; b_crit reference circle);
  photon sweep captions de-numbered; excitation on-page schematic disclaimer;
  hero Plate I + horizons tab copy corrected (no-disk/remnant wording).
- All showcase back-links `target="_top"` (no iframe recursion — owner-reported).
- Verified in-app browser (lagged teardrops at t=0.5, lag≈27°, no centre-line,
  zero console errors); `check_assets.py` **ALL PASS**.

## Final round: stacked wide tops, synced duos, hero tiers, audit + Rust plan (2026-12-15)

- Tab tops restacked (owner revision): intro → WIDE animation card → charts
  (two-column hero tested and reverted — compressed embeds were cluttered);
  card captions adaptive full-width (`.card p{max-width:none}`), chips nowrap.
- Mergersync synced duo (binary shader via `BinaryMerger.setT` + spectrogram/chirp
  playhead, coalescence anchored) embedded in Detector (spec view) and Binary
  (chirp view); gallery 38 → **41 entries**.
- Hero tiers fixed (128/96/80 budgets + radius step clamp; Medium/Low coherent
  at all tilts) and **Threaded (2D)** preset added (laminar threaded arcs).
- `docs/FINAL_AUDIT.md` (full inventory + consistency checklist + defects register),
  `docs/rust-conversion-plan.md` + `docs/rust-learning-roadmap.md` (conversion
  feasibility: native egui recommended, Tauri fallback; 10-week learning plan).
- `check_assets.py` query-string fix (`?view=` refs); all back-links `target="_top"`.
  Verified in-app browser: duos render/sync, hero dropdown incl. Threaded,
  **zero console errors**; `check_assets.py` **ALL PASS** (media n=41).
