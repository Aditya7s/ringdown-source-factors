# Merger Sync — binary shader × BBH:0305 spectrogram/chirp, one clock

Standalone synced duo page: the illustrative binary-merger shader
(`../binary/`, in an iframe) beside a real-data spectrogram / chirp track
(canvas), both driven by **one shared clock** so the merger and the graph
line up in time. Serve the parent `website/` folder
(e.g. `python -m http.server 8123`) and open `mergersync/index.html`.

Files (this folder owns only these plus the GIFs/posters it captures):

- `index.html` — two-panel layout, transport, sync-mapping banner, About.
- `mergersync.js` — shared clock, piecewise sync mapping, iframe driving,
  spectrogram/chirp drawing, `?view=` handling, keyboard controls.
- `spectrogram_grid.json` — precomputed STFT grid + chirp series (below).
- `build_spectrogram_grid.py` — regenerates the grid from the website data.
- `capture_gifs.py` — Edge SwiftShader stills → GIFs/posters pipeline.
- `media_entries.json` — 3 paste-ready `media.json` entries.
- `qa_cdp.py` — CDP QA (stats, setT drive, play/pause, mobile overflow,
  console errors). `qa/`, `qa-capture/` hold QA screenshots/raw frames.

## Sync mapping (the contract, also stated on the page)

Shared timeline `u ∈ [0,1]` — the binary page's 24 s loop at 1×.
Binary time is `t_b = u` (its coalescence flash is at `t_b ≈ 0.66`;
see `../binary/README.md`). Waveform time `t_rel` (total-mass units `M`,
relative to the `|h22|` peak of SXS:BBH:0305) warps piecewise:

| shared u | binary t_b | waveform t_rel | meaning |
|----------|-----------|----------------|---------|
| 0 → 0.66 | 0 → 0.66 | −120M → 0 | orbit/inspiral beside the rising chirp |
| **0.66** | **0.66 (flash)** | **0 (peak)** | **coalescence anchor** |
| 0.66 → 1 | 0.66 → 1 | 0 → +90M | ringdown beside the settled tone / noise floor |

This warp is deliberate and stated on the page: the binary loop is
stretched and schematic; the spectrogram window is real BBH:0305 time.
There is no claim the two run at the same physical rate — only that
coalescence is aligned. Phase labels on the right follow waveform time
(Inspiral `t_rel < −15M`, Merger `−15…+12M`, Ringdown `> +12M`, as in
`visuals/scripts/make_spectrogram_horizons_gifs.py`).

`computeState(u)` in `mergersync.js` is the pure mapping
(`{u, t, tRel, phase, phaseKey, binaryStage}`), exported as
`window.MergerSync.computeState` and via `module.exports` for Node checks.

## Left panel — binary shader via iframe

`<iframe src="../binary/index.html">` (**no** `?still=` param). The parent
drives it every frame with `contentWindow.BinaryMerger.setT(u)` (same-origin,
served over http), waiting for load + API presence. Two best-effort
same-origin cleanups make the parent the sole clock and sole transport,
both in try/catch: the child's own loop is paused via its
`#binary-playpause` button, and the child's title/back-link/transport are
hidden by an injected `<style>`. If the API never appears (e.g. `file://`,
where iframes are cross-origin), the right panel still works and a fallback
note explains how to serve over http; the child may then drift slightly
behind `setT` because its own loop cannot be paused — the parent still
calls `setT(u)` every frame.

## Right panel — views

`?view=spec` (default): STFT spectrogram on a dark viridis panel,
revealed left of the playhead (future dimmed), white `f_inst` track to
+58M (faint dashed ahead of the playhead, solid white revealed, dot at
the current time), dashed remnant line at 0.0885/M, merger vline at
`t_rel=0`, colour bar (−28…0 dB). Readout chip: `t_rel`, `f_inst(t_rel)`
(`-- (noise floor)` past +58M), phase.

`?view=chirp`: `f_inst(t)` line chart like `drawChirp` in
`../js/tabcharts.js`, but with the full raw tail to +120M and
`y ∈ [−0.04, 0.13]/M` so the noisy sign-changing tail stays in frame.
Playhead dot rides the curve at the current `t_rel`; amber revealed
segment, faint blue future, dashed (2,2,0) asymptote, merger vline.
**Correction to the brief:** in the raw `chirp_track.json` data, 10 of
490 points in [−120,+120]M (extreme noise-floor spikes past ~+95M,
range −0.067…+0.204/M) fall outside [−0.04, 0.13] and clip at the panel
edge; this is labelled on the page/caption rather than hidden by a
wider domain.

Both views share the clock, transport and readout. Layout is
side-by-side at ≥760 px wide and stacked below; each panel is labelled.

## STFT provenance (`spectrogram_grid.json`, 25.9 KiB)

Regenerate with `python build_spectrogram_grid.py`. Recipe is exactly
that of `visuals/scripts/make_spectrogram_horizons_gifs.py`, with the
h22 series read from `../data/waveform.json` (`{t, h22_re, h22_im}`,
t relative to the peak):

- uniform `dt=0.1M` grid on [−260,+240]M; STFT of `conj(h22)`;
- Hann window 1024 samples = **102.4M**, hop 64 samples = **6.4M**,
  `nfft=2048`; displayed `t ∈ [−120,+90]M`, `f ∈ [0, 0.25]/M`;
- power `10·log10(P/Pmax)` clipped at **−28 dB** → grid rows are
  frequency-ascending (52 rows × 33 time columns at the native hop,
  dB rounded to 1 dp; no resampling of the STFT grid itself — the page
  smooths when drawing);
- `track_*`: `f_inst` from `../data/chirp_track.json` on [−120,+58]M,
  5-point running-median de-glitched (the white spectrogram track);
- `chirp_*`: raw `f_inst` on [−120,+120]M (chirp view).

Window caveat (on the page too): a 102.4M Hann window smears time by
±51M and broadens the ridge by ~0.02/M, so the coloured band is broad,
especially near merger — the white curve, not the ridge, is the exact
instantaneous frequency.

## URL / capture contract

- `?t=<0..1>&still=1&view=spec|chirp` — deterministic still: no parent
  rAF; the page draws once and polls the iframe until `setT` answers,
  leaving the driven frame set for the screenshot.
- `window.__MSYNC_STATS__ = {playing, u, tRel, view, phase}` per frame.
- Controls: Play/Pause (`#msync-playpause`), scrub `#msync-scrub`
  (0–1000; 660 = merger), speed `#msync-speed` (0.5×/1×/2×), view
  buttons, "Jump to merger". Keyboard: Space play/pause, ←/→ scrub
  (±0.01, Shift ±0.05). Back link: `../index.html#tab-detector`
  (`target="_top"`).

Capture (`capture_gifs.py`, adapted from `../ringdownviz/capture_gifs.py`;
Edge headless SwiftShader stills at `?t=&still=1&view=…`, full
1180×760 frame retained so the transport/readout make sync state
self-verifying):

| GIF | view | t (u) | frames × ms | width | bytes | poster t |
|-----|------|-------|-------------|-------|-------|----------|
| `assets/mergersync_spectrogram.gif` | spec | 0.02–0.98 step .02 | 49 × 130 ms (~6.4 s) | 640px | 4,240,377 | 0.66 |
| `assets/mergersync_chirp.gif` | chirp | 0.02–0.98 step .02 | 49 × 130 ms (~6.4 s) | 640px | 4,353,185 | 0.66 |
| `assets/mergersync_full_sequence.gif` | spec | 0.02–0.98 step .015 | 65 × 140 ms (~9.1 s) | 560px | 4,599,097 | 0.85 |

Posters: `assets/posters/mergersync_*.png` (1000 px wide).
Raw frames live in `qa-capture/frames_raw/` (delete before recapturing
a changed page — `frame_ok()` skips existing frames).

## QA (headless Edge, SwiftShader, localhost:8123)

`python qa_cdp.py` — **pass**: stats at `?t=0.66&still=1&view=spec` are
`{playing:false, u:0.66, tRel:0, view:'spec', phase:'Merger'}`; iframe
`BinaryMerger.getState().t` = 0.66 in the still and = 0.85 exactly after
the parent scrub is set to 0.85 (proves `setT` drives the child);
Play advances u (0.85 → 0.933 in 2 s), Pause holds it; view toggle
switches `__MSYNC_STATS__.view`; mobile emulation at 420×900:
`scrollWidth == innerWidth`, no overflowing elements (stacked layout);
**zero console errors** (after an inline data-URI favicon removed the
server's favicon 404).

Stills in `qa/` (`spec_t025.png`, `spec_t066.png`, `spec_t085.png`,
`chirp_t066.png`, `cdp_mobile.png`):

- u=0.25: two holes left; spectrogram playhead at −74.5M over the
  low-frequency bright band, chip "Inspiral, f_inst=0.0212/M". ✔
- u=0.66: single merged shadow + flash left; playhead exactly on the
  t=0 merger line, dot on the white track at 0.0571/M, "Merger". ✔
- u=0.85: single remnant left; spectrogram revealed to +50.3M with the
  white track settled on the dashed 0.0885/M tone, "Ringdown". ✔
- chirp u=0.66: playhead at the peak, dot on the curve at 0.0571/M,
  asymptote dashed, noisy tail faint to +120M. ✔

Note: an Edge `--window-size=420,900` screenshot is **not** a valid
mobile-width check here (Edge's minimum window width crops a wider
layout); the CDP device-emulation check above is the authoritative one.
GIFs verified with PIL (frames/durations/bytes as tabled, all < 8 MB).

Node: `node --check mergersync.js` clean; `computeState` verified at
u = 0 / 0.25 / 0.33 / 0.66 / 0.85 / 0.98 / 1 (t_rel = −120 / −74.5 / −60 /
0 / +50.3 / +84.7 / +90M).

## Limitations

- The sync is an editorial warp, stated on the page: binary time and
  waveform time share only the coalescence anchor u=0.66 ↔ t_rel=0;
  rates elsewhere differ by construction (the shader's 24 s loop is
  stretched, its orbit/inspiral/ringdown proportions are its own).
- Left panel is illustrative, not NR data (tidal-lag schematic,
  point-mass bending, no disk, stretched timescales — see
  `../binary/README.md`).
- Right panel is real NR data, but the 102.4M Hann window (±51M smear,
  ~0.02/M main lobe) makes the coloured ridge broad near merger; read
  frequencies off the white `f_inst` track, not the ridge.
- Chirp view: 10/490 raw tail points exceed the [−0.04, 0.13]/M domain
  and clip at the panel edge (labelled); past ~+80M the track is NR
  noise floor shown as-is.
- Iframe driving needs same-origin http serving; over `file://` the
  child cannot be paused/hidden, so it may drift from the parent clock
  (fallback note shown; `setT` is still called every frame).
- Spectrogram grid is the native 6.4M-hop STFT (33 columns), smoothed
  only by canvas scaling — do not read sub-hop timing off the colours.
