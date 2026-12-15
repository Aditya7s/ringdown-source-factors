# Hero black hole — `hero/blackhole.js`

Plain-script (no imports/exports, no dependencies, no assets). Auto-inits
`#bh-canvas` on `DOMContentLoaded`; no-ops silently if the canvas is absent.

## Rendering technique (WebGL)

Per-pixel ray marching of an approximate null geodesic in a Schwarzschild
field (geometric units, M = 1: horizon at r = 2, photon sphere at r = 3):

- Trajectory integrated with the geodesic equation
  `d²p/dλ² = −1.5·|p×v|²·p/|p|⁵` (semi-implicit Euler) with a
  **radius-aware step size**:
  `ds = clamp(mix(0.040, 0.090, smoothstep(3.0, 8.0, r))·r, 0.06, 1.9)` —
  i.e. `ds ≤ 0.040·r` near the photon sphere (0.08 at the horizon, ~0.12
  at r = 3, so a step cannot jump across the capture region or the
  segment where lensed back-disk crossings occur), relaxing to
  `0.090·r` by r = 8 where gravity is weak, which keeps the inbound leg
  cheap enough for every tier budget to reach the back disk. Tier
  budgets are **128/112/96/80 steps/ray** (Auto tiers 0–3; manual
  High/Medium/Low = 128/96/80) under a 160-step compile cap. Because
  rays genuinely bend, the far side of the disk is lensed above/below
  the shadow (the Gargantua look) and the critical impact parameter
  forms a photon ring — no fakery needed.
- Disk crossings found analytically (segment vs. y = 0 plane; the
  radius-aware clamp keeps a step from skipping a crossing near the
  plane inside the disk radius) and shaded with procedural value-noise
  turbulence in differentially rotating (Keplerian Ω ∝ r^-3/2) disk
  coordinates, with ragged inner/outer edges (outer edge feathered:
  `edgeOut` smoothsteps to `uDiskOuter·(1.02+0.28·detail)`, crossings
  gated at `hr < uDiskOuter·1.35`), a white-amber → orange → dull-red
  temperature gradient, and a bright inner rim. Multiple crossings
  accumulate front-to-back.
- **Doppler beaming + gravitational redshift** per disk sample: orbital
  β ≈ 1.55/√r along the tangent matching the pattern motion;
  shift = D·√(1−2/r) weights intensity (≈shift^1.9) and tints the
  approaching side blue-white, the receding side red/dim.
- Shadow: rays reaching r < 2.03 are captured. Rays still looping at the
  photon sphere when the step budget ends are treated as captured;
  near-critical rays (`r_min < r_ph+0.45`) have their background and
  glow suppressed whether they escape within budget or time out, so
  the shadow-to-disk gap stays black at every tier (disk samples along
  the way still accumulate). A thin photon ring is painted from
  closest-approach distance (exp(−((r_min−r_ph)/0.10)²), occluded by
  opaque disk via transmittance), plus a soft accumulated glow near
  r_ph (capped/rescaled so long-orbit rays at High cannot paint a grey
  annulus), suppressed inside the shadow.
- Background: procedural two-layer starfield + faint galactic band +
  nebula fbm on ink-navy. Exponential tonemap + gamma + subtle vignette.

Uniforms: `uRes, uTime, uSpin, uAzimuth, uElevation, uCamDist,
uDiskInner, uDiskOuter, uPhotonR, uSteps, uDetail` (fullscreen triangle;
the only texture is the Threaded preset's 2D blit, see below).
`uSteps` is the tier step budget (loop is capped at MAX_STEPS 160 with
`if (i >= uSteps) break;`; budgets 128/112/96/80); `uDetail` gates the
nebula/fine-star layer and the second disk `fbm2` at the Low tier.

## Controls (wired if present, per INTERFACE_CONTRACT.md)

| Element | Effect |
|---|---|
| `#bh-spin` 0–0.95 | Kerr ISCO radius (Bardeen formula) → disk inner edge (clamped ≥2.8M); photon-ring radius 3.0→2.82M; faster inner disk rotation |
| `#bh-tilt` −60–60° | Camera elevation / disk inclination |
| `#bh-speed` 0–2 | Animation time multiplier |
| `#bh-pause` | Toggles loop; label Play/Pause, `aria-pressed`, `.bh-paused` class |
| `#bh-spin-val` / `#bh-tilt-val` / `#bh-speed-val` | Readouts updated (`0.70`, `18°`, `1.00×`) |
| `#bh-quality` (injected *) | Auto/High/Medium/Low/Threaded (2D) render-quality override (see below) |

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
  ring, orbiting knots, deterministic starfield. Never throws. The
  **Threaded (2D)** quality preset forces this same fallback renderer
  with WebGL available (full fidelity: 16 arc bands + knots); since a
  WebGL-locked canvas cannot vend a 2d context, the fallback then draws
  to an offscreen canvas that is blitted fullscreen as a WebGL texture
  on `#bh-canvas` (without WebGL it draws on `#bh-canvas` directly, as
  before). Spin/tilt/speed still drive it (ISCO inner radius, tilt,
  knot/pattern rotation).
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

- Up to 128 geodesic steps (radius-aware sizing, above) + ≤2–3
  disk-noise samples (4-octave fbm) only on plane-crossing rays →
  desktop-GPU frame rates at hero sizes *while playing* on a typical
  laptop GPU; adaptive quality (below) protects weaker devices, and
  on-demand rendering means an idle/paused/offscreen hero costs ~0 fps.
  SwiftShader (software) renders it too, just slowly (measured
  2026-12-15: ~4 fps High / ~7 Medium / ~12 Low playing at
  808×606/606×455/444×333 — see Measured results); under software
  rendering Auto will (correctly) step down tiers. Threaded (2D) via
  the WebGL blit measured ~0.8 fps under SwiftShader (software 2D
  shadowBlur + per-frame texture upload); drawn directly to the canvas
  (no WebGL) it is far cheaper (~108 fps reported in the same headless
  no-WebGL check).
- Honest approximations: Schwarzschild geodesics only (spin enters via
  ISCO/photon-ring radius/rotation rate, not Kerr frame-dragging);
  geometrically thin disk sampled at plane crossings; the photon ring is
  partly an explicit closest-approach term because near-critical rays
  would otherwise need ≫128 steps to escape/capture — step-budget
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
  (scale 1.0→0.85→0.70→0.55, raymarch budget 128→112→96→80 via the
  `uSteps` uniform; `uDetail`=0 at the lowest tier drops the nebula
  fbm pair, the fine star layer, and the second disk-noise sample).
  Above 55 fps for ~3 consecutive windows it steps back up. Auto peak
  DPR is capped at 1.75. Tier changes never reload or lose state. The
  Auto ladder never selects Threaded (2D).
- **Step budgets (why 80 is the floor)**: with the old step size the
  first lensed back-disk crossing occurs at median step ~43 (p90 ~52)
  at tilt 30°, and at steps ~63–68 for the tilt-0° band — so the old
  48/32-step tiers timed out before that crossing, cutting the wedge
  notch (Medium) / collapsing to a floating ring over the front disk
  (Low). Budgets 128/112/96/80 with the radius-aware step size cover
  the crossing at every tilt (simulation: ≥99% of eventual back-disk
  rays by step 96 at tilt 30°/55°, 100% by step 80 at tilt 0°), so
  every tier renders a coherent black hole.
- **Manual override** (`#bh-quality` select): **High** = DPR ≤ 2.0,
  scale 1.0, 128 steps; **Medium** = scale 0.75, 96 steps; **Low** =
  scale 0.55, 80 steps, detail off; **Threaded (2D)** = scale 1.0,
  forces the 2D fallback renderer at full fidelity (steps sentinel
  128 — above the fallback's ≤80 low-tier cutoff — so 16 arc bands and
  orbiting knots stay on), manual-only; **Auto** = adaptive, starts
  High. (In the 2D fallback, Low additionally halves the disk arc
  bands and skips the orbiting knots; canvas size follows the same
  scales.)
- **Diagnostics**: `window.__BH_STATS__` is kept updated with
  `{framesRendered, qualityTier (0=High…3=Low; manual Medium reports
  2, Threaded reports 0), mode, qualityMode, steps, renderScale,
  detail, renderer ('webgl' | 'fallback2d'), fallback (bool), fps,
  playing, paused, speed, onscreen, width, height}` — e.g. read it
  from devtools/CDP to prove frames stop when paused/offscreen, and
  which renderer a tier is actually using. It is read-only by
  convention; drive quality via the `#bh-quality` select.
- Honest limit: a drawn frame still costs GPU work (128-step raymarch
  at High). The win is **zero frames when idle/paused/offscreen** and
  a bounded, adaptive cost while playing or adjusting — not zero GPU
  ever. At Low, expect a softer/smaller render (scale 0.55, detail
  off: less nebula/fine-star detail, slightly streakier disk
  turbulence from the single-octave detail) — but a complete shadow,
  lensed back disk and photon rim, as at the other tiers.

### Measured results (headless Edge + SwiftShader, 2026-12-15)

CDP drive of the real `index.html` (canvas client 808×606) reading
`__BH_STATS__`, cache disabled, fresh browser profile per run.

- **Bug reproduced before the fix** (tilt 30°, spin 0.70 paused):
  Medium (48 steps) showed the hard wedge notch cut out of the top of
  the shadow; Low (32 steps) showed a small glowing ring floating
  above a disjoint flat disk bowl; High (64) was correct. Root cause
  confirmed by a vectorised replica of the march: with the old step
  size the first lensed back-disk crossing occurs at median step 43
  (p90 52) at tilt 30° and steps ~63–68 at tilt 0°, so 48/32-step
  budgets timed out before that crossing (64% / 11% of back-disk rays
  reached at tilt 30°; 0% at tilt 0° for 48/32) — rays were folded
  into the shadow (`timeoutDark`) with no disk sample, while the
  closest-approach ring term still painted a ring there. Literal
  tunnelling through the capture sphere was *not* the mechanism
  (old ds at r = 3 was 0.186, far smaller than the capture region);
  the failure is budget truncation plus coarse near-sphere sampling.
- **After the fix — screenshot matrix viewed** (21 shots: High /
  Medium / Low / Threaded × tilt 30°/0°/55° at spin 0.70, plus
  spin 0.30 and 0.90 spot checks at tilt 30° for every tier):
  every WebGL tier shows a centred black shadow, complete lensed
  disk above *and* below the shadow (back disk above the shadow
  restored; no wedge at any tilt), and a thin photon rim; Low is
  softer/upscaled with detail off but coherent (no bowl, no floating
  ring); High matches the pre-fix High look (the near-critical
  background suppression + glow cap prevent a grey annulus from
  long-orbit escaped rays). Disk outer edge stays feathered at all
  tiers (no hard border). At spin 0.30 a smooth navy gap between
  shadow and disk inner rim appears at *all* tiers — pre-existing
  ISCO geometry at that spin, not a wedge. **Threaded (2D)** shows
  the laminar thread-like concentric arcs + dome shadow at tilt
  30°/0°/55°, responds to spin (shadow/disk scale at 0.30 vs 0.90)
  and tilt, and switching back to High restores the WebGL raymarch
  (`renderer:"webgl"`). `--disable-webgl` still renders the fallback
  directly on the canvas.
- **`__BH_STATS__` per tier** (as documented above): High
  `{mode:"high", qualityTier:0, steps:128, renderScale:1, detail:1,
  renderer:"webgl"}` 808×606; Medium `{mode:"medium",
  qualityTier:2, steps:96, renderScale:0.75, detail:1}` 606×455;
  Low `{mode:"low", qualityTier:3, steps:80, renderScale:0.55,
  detail:0}` 444×333; Threaded `{mode:"threaded", qualityTier:0,
  steps:128 (sentinel), renderScale:1, renderer:"fallback2d",
  fallback:true}` 808×606. Auto was observed stepping down under
  SwiftShader (tier 1, steps 112, scale 0.85 at ~4 fps) — the 45/55
  fps thresholds are unchanged, and Auto never selects Threaded.
- **On-demand contract preserved**: paused still **+0 frames** over
  1.2 s and paused slider input **exactly +1 frame** for every one of
  the 21 matrix shots, Threaded included.
- **SwiftShader playing fps** (4 s windows, honest software numbers):
  High ~4.1, Medium ~7.4, Low ~12.1, Threaded via WebGL blit ~0.8
  (software 2D + texture upload). The no-WebGL direct-canvas fallback
  reported ~108 fps in the same headless harness. **0 console
  errors/exceptions** in every run.
- **Not conclusively measured here** (stated honestly): adaptive
  step-*up* (needs ~3 s above 55 fps; logic unchanged/code-inspected,
  step-*down* observed above); IntersectionObserver offscreen
  completion and reduced-motion frame delta (verified in the
  2026-12-14 run; those paths are untouched); real-GPU fps (only
  SwiftShader available here — a repeat run under transient machine
  load collapsed all tiers to ~1 fps, so treat the figures above as
  this-machine software-rendering numbers, not GPU expectations).

## Verified (headless Edge, this machine)

- `node --check hero/blackhole.js` passes (Node v24).
- WebGL matrix above (High/Medium/Low × tilt 0°/30°/55° × spin
  0.30/0.70/0.90 spot checks) renders coherently; Threaded (2D)
  preset renders the fallback look and switches back to WebGL High.
- `--disable-webgl` → 2D fallback renders (Auto and Threaded);
  prior verification also covered spin 0.95/tilt 50°, portrait
  500×820, missing `#bh-canvas` silent no-op, and
  `--force-prefers-reduced-motion` static frame with “Play”.
