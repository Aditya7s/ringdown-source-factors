# Hero black hole — `hero/blackhole.js`

Plain-script (no imports/exports, no dependencies, no assets). Auto-inits
`#bh-canvas` on `DOMContentLoaded`; no-ops silently if the canvas is absent.

## Rendering technique (WebGL)

Per-pixel ray marching of an approximate null geodesic in a Schwarzschild
field (geometric units, M = 1: horizon at r = 2, photon sphere at r = 3):

- Trajectory integrated with the geodesic equation
  `d²p/dλ² = −1.5·|p×v|²·p/|p|⁵` (semi-implicit Euler, step size ∝ r,
  clamped), **64 steps/ray**. Because rays genuinely bend, the far side of
  the disk is lensed above/below the shadow (the Gargantua look) and the
  critical impact parameter forms a photon ring — no fakery needed.
- Disk crossings found analytically (segment vs. y = 0 plane) and shaded
  with procedural value-noise turbulence in differentially rotating
  (Keplerian Ω ∝ r^-3/2) disk coordinates, with ragged inner/outer edges,
  a white-amber → orange → dull-red temperature gradient, and a bright
  inner rim. Multiple crossings accumulate front-to-back.
- **Doppler beaming + gravitational redshift** per disk sample: orbital
  β ≈ 1.55/√r along the tangent matching the pattern motion;
  shift = D·√(1−2/r) weights intensity (≈shift^1.9) and tints the
  approaching side blue-white, the receding side red/dim.
- Shadow: rays reaching r < 2.03 are captured. Rays still looping at the
  photon sphere when the step budget ends are treated as captured, and a
  thin photon ring is painted from closest-approach distance
  (exp(−((r_min−r_ph)/0.10)²), occluded by opaque disk via transmittance),
  plus a soft accumulated glow near r_ph, suppressed inside the shadow.
- Background: procedural two-layer starfield + faint galactic band +
  nebula fbm on ink-navy. Exponential tonemap + gamma + subtle vignette.

Uniforms: `uRes, uTime, uSpin, uAzimuth, uElevation, uCamDist,
uDiskInner, uDiskOuter, uPhotonR, uSteps, uDetail` (fullscreen triangle,
no textures). `uSteps` is the tier step budget (loop is capped at
MAX_STEPS 64 with `if (i >= uSteps) break;`); `uDetail` gates the
nebula/fine-star layer and the second disk `fbm2` at the Low tier.

## Controls (wired if present, per INTERFACE_CONTRACT.md)

| Element | Effect |
|---|---|
| `#bh-spin` 0–0.95 | Kerr ISCO radius (Bardeen formula) → disk inner edge (clamped ≥2.8M); photon-ring radius 3.0→2.82M; faster inner disk rotation |
| `#bh-tilt` −60–60° | Camera elevation / disk inclination |
| `#bh-speed` 0–2 | Animation time multiplier |
| `#bh-pause` | Toggles loop; label Play/Pause, `aria-pressed`, `.bh-paused` class |
| `#bh-spin-val` / `#bh-tilt-val` / `#bh-speed-val` | Readouts updated (`0.70`, `18°`, `1.00×`) |
| `#bh-quality` (injected *) | Auto/High/Medium/Low render-quality override (see below) |

\* Injected by `blackhole.js` as a labelled `<select>` appended to the
`.hero-controls` card when no `#bh-quality` element exists (a static one
in the HTML is reused instead); a guarded no-op if the card is absent.

Pointer drag on the canvas orbits azimuth/elevation (syncs the tilt
slider + readout; `touch-action: pan-y` so mobile scrolling still works);
double-click resets the orbit. A very slow azimuth drift (0.012 rad/s ×
speed) adds life when not interacting.

## Fallback & robustness

- WebGL unavailable or shader compile/link failure → **2D canvas
  fallback**: stylised lensed disk (back arcs behind the shadow, front
  arcs with a Doppler gradient over it), black shadow, cyan-white photon
  ring, orbiting knots, deterministic starfield. Never throws.
- `prefers-reduced-motion`: single static frame (t = 14 s), no loop;
  slider/drag changes re-render that one frame. Button starts as “Play”.
- Loop stops entirely on `visibilitychange` (hidden) **and** when the
  canvas scrolls out of the viewport (`IntersectionObserver`), resuming
  with a reset time baseline (no jump). Resize handled via
  `ResizeObserver` + window resize; the canvas backing store is only
  touched when the computed size actually changes.
- Camera distance adapts to aspect (19 landscape / 22.5 near-square /
  30 portrait) so the disk fits narrow viewports.

## Performance notes / limitations

- Up to 64 geodesic steps + ≤2–3 disk-noise samples (4-octave fbm) only
  on plane-crossing rays → 60 fps expected on a normal laptop GPU at
  hero sizes *while playing*; adaptive quality (above) protects weaker
  devices, and on-demand rendering means an idle/paused/offscreen hero
  costs ~0 fps. SwiftShader (software) renders it too, just slowly —
  under software rendering Auto will (correctly) step down tiers.
- Honest approximations: Schwarzschild geodesics only (spin enters via
  ISCO/photon-ring radius/rotation rate, not Kerr frame-dragging);
  geometrically thin disk sampled at plane crossings; the photon ring is
  partly an explicit closest-approach term because near-critical rays
  would otherwise need ≫64 steps to escape/capture — step-budget
  timeouts are folded into the shadow, which slightly softens the
  shadow's outer edge. Disk noise shears into azimuthal streaks over
  minutes (differential rotation), which is physical but means the
  cloudiest look is in the first minute.

## Performance optimisation: on-demand rendering + adaptive quality

Previously the hero ran a continuous `requestAnimationFrame` loop
(64 steps/pixel, DPR ≤ 2) whenever the tab was visible — including
while paused-behind-the-sliders, at speed 0, and scrolled offscreen —
so the GPU stayed busy indefinitely. It now renders **only when
something changed**:

- **Playing + onscreen + visible + speed > 0**: one frame per rAF tick
  (the only continuous mode). **Paused, speed 0, hidden, or offscreen:
  zero continuous frames.** Parameter input (spin/tilt/speed), drag
  orbit, resize, and quality changes call `invalidate()`:
  - while idle/paused it draws **synchronously/immediately** (one
    frame, so slider drags feel instant — no queueing behind a loop);
  - while playing it just sets a dirty flag, so bursts of input events
    coalesce into the single next tick's frame;
  - while hidden/offscreen the draw is deferred (dirty) and flushed
    once on re-entry/visibility return.
- **Offscreen pause**: `IntersectionObserver` on the canvas stops the
  rAF loop entirely when the hero leaves the viewport (even while
  “playing”); re-entry resumes with `lastTs` reset, so animation time
  does not jump. `document.hidden` does the same.
- **Adaptive quality (Auto, default)**: FPS is measured over rolling
  ~1 s windows while playing. Below 45 fps the tier steps down
  (scale 1.0→0.85→0.70→0.55, raymarch budget 64→48→48→32 via the
  `uSteps` uniform; `uDetail`=0 at the lowest tier drops the nebula
  fbm pair, the fine star layer, and the second disk-noise sample).
  Above 55 fps for ~3 consecutive windows it steps back up. Auto peak
  DPR is capped at 1.75. Tier changes never reload or lose state.
- **Manual override** (`#bh-quality` select): **High** = DPR ≤ 2.0,
  scale 1.0, 64 steps; **Medium** = scale 0.75, 48 steps; **Low** =
  scale 0.55, 32 steps, detail off; **Auto** = adaptive, starts High.
  (In the 2D fallback, Low additionally halves the disk arc bands and
  skips the orbiting knots; canvas size follows the same scales.)
- **Diagnostics**: `window.__BH_STATS__` is kept updated with
  `{framesRendered, qualityTier (0=High…3=Low; manual Medium reports
  2), mode, steps, renderScale, detail, fps, playing, paused, speed,
  onscreen, width, height}` — e.g. read it from devtools/CDP to prove
  frames stop when paused/offscreen. It is read-only by convention;
  drive quality via the `#bh-quality` select.
- Honest limit: a drawn frame still costs GPU work (64-step raymarch
  at High). The win is **zero frames when idle/paused/offscreen** and
  a bounded, adaptive cost while playing or adjusting — not zero GPU
  ever. At Low, expect a softer/smaller render, coarser photon-ring
  and shadow edge (fewer steps), less nebula/fine-star detail, and
  slightly streakier disk turbulence (single-octave detail).

### Measured optimisation results (headless Edge + SwiftShader, 2026-12-14)

Real-time CDP drive of a minimal hero page (774×700 canvas) reading
`__BH_STATS__`; screenshots on the real `index.html`:

- **Playing onscreen**: `framesRendered` 23 → 863 in 3.5 s (headless
  rAF is uncapped — measured ~240 fps at this size, so tier correctly
  stayed 0/High; a vsync display caps at refresh rate as before).
- **Paused**: +0 frames over 2 s (887 → 887). **Paused slider input**:
  exactly +1 frame per input event (synchronous draw). **Speed 0**:
  +0 frames over 1.5 s after the single sync frame at the change.
- **Manual Low**: `mode:"low", qualityTier:3, steps:32, renderScale:0.55`,
  canvas 774×700 → 426×385. **0 console errors, 0 exceptions** in the
  CDP run, in every mode exercised.
- **Screenshots**: default (Auto) unchanged look, Quality select
  injected in the card; spin 0.95 / tilt 50° paused shows the lensed
  disk above/below the shadow + photon ring, readouts 0.95/50°;
  settled Low frame renders (softer upscale, smoother disk noise,
  photon glow reads as a soft blob inside the shadow — the expected
  32-step tradeoff; a capture taken *immediately* after the resize
  can catch the cleared buffer black, which is a capture-timing
  artifact, not the settled frame); `--disable-webgl` 2D fallback
  renders; reduced-motion DOM shows “Play”, `aria-pressed="true"`,
  `.bh-paused`.
- **Not conclusively measured here** (stated honestly): adaptive
  step-*down* never triggered because uncapped headless rAF measured
  >55 fps — the 45/55 fps 1 s-window logic is code-inspected, and
  manual tiers are verified instead; the offscreen segment was
  invalidated when headless flipped `document.hidden` mid-run
  (loop correctly frozen, `onscreen` never updated while hidden) —
  the IntersectionObserver stop/resume path shares the tested
  `syncLoop()` logic but was not empirically driven to completion.
  Reduced-motion *frame delta* likewise not separately counted
  (DOM state verified; it uses the same paused/invalidate path).

## Verified (headless Chrome, this machine)

- `node --check hero/blackhole.js` passes (Node v24).
- WebGL renders correctly at spin 0.7/tilt 18° (default), spin 0, spin
  0.95/tilt 50°, and portrait 500×820 — no console errors.
- `--disable-webgl` → 2D fallback renders; missing `#bh-canvas` page →
  silent no-op; `--force-prefers-reduced-motion` → static frame, “Play”.
