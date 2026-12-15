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
uDiskInner, uDiskOuter, uPhotonR` (fullscreen triangle, no textures).

## Controls (wired if present, per INTERFACE_CONTRACT.md)

| Element | Effect |
|---|---|
| `#bh-spin` 0–0.95 | Kerr ISCO radius (Bardeen formula) → disk inner edge (clamped ≥2.8M); photon-ring radius 3.0→2.82M; faster inner disk rotation |
| `#bh-tilt` −60–60° | Camera elevation / disk inclination |
| `#bh-speed` 0–2 | Animation time multiplier |
| `#bh-pause` | Toggles loop; label Play/Pause, `aria-pressed`, `.bh-paused` class |
| `#bh-spin-val` / `#bh-tilt-val` / `#bh-speed-val` | Readouts updated (`0.70`, `18°`, `1.00×`) |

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
- Loop pauses on `visibilitychange` (hidden); resize handled via
  `ResizeObserver` + window resize; DPR capped at 2 with an adaptive
  render-scale back-off (down to 0.55) if frame times degrade.
- Camera distance adapts to aspect (19 landscape / 22.5 near-square /
  30 portrait) so the disk fits narrow viewports.

## Performance notes / limitations

- 64 geodesic steps + ≤2–3 disk-noise samples (4-octave fbm) only on
  plane-crossing rays → 60 fps expected on a normal laptop GPU at hero
  sizes; adaptive resolution protects weaker devices. SwiftShader
  (software) renders it too, just slowly.
- Honest approximations: Schwarzschild geodesics only (spin enters via
  ISCO/photon-ring radius/rotation rate, not Kerr frame-dragging);
  geometrically thin disk sampled at plane crossings; the photon ring is
  partly an explicit closest-approach term because near-critical rays
  would otherwise need ≫64 steps to escape/capture — step-budget
  timeouts are folded into the shadow, which slightly softens the
  shadow's outer edge. Disk noise shears into azimuthal streaks over
  minutes (differential rotation), which is physical but means the
  cloudiest look is in the first minute.

## Verified (headless Chrome, this machine)

- `node --check hero/blackhole.js` passes (Node v24).
- WebGL renders correctly at spin 0.7/tilt 18° (default), spin 0, spin
  0.95/tilt 50°, and portrait 500×820 — no console errors.
- `--disable-webgl` → 2D fallback renders; missing `#bh-canvas` page →
  silent no-op; `--force-prefers-reduced-motion` → static frame, “Play”.
