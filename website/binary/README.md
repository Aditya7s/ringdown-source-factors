# Binary black-hole merger visualisation

Standalone page: `index.html` (inline CSS, no dependencies) + `binary-shader.js`.
Serve the parent `website/` folder (e.g. `python -m http.server 8123`) and open
`binary/index.html`.

## Technique

WebGL ray-marching in the same style as `../hero/blackhole.js`:

- Per-pixel null geodesics integrated with
  `d²p/dλ² = −1.5·|p×v|²·p/|p|⁵`, with the acceleration **summed over two
  moving point masses** frozen at their positions p₁(t), p₂(t) for the frame
  (no retardation across the binary).
- Each centre has its own accretion disk in the common orbital plane (y=0).
  Plane crossings are detected analytically along each ray segment and shaded
  procedurally: Keplerian differential rotation with tangentially stretched
  fBm turbulence, Doppler beaming + gravitational redshift (including the
  bulk orbital velocity of each centre), temperature gradient, ragged edges.
- Photon-ring glow per centre from closest approach; rays inside either
  horizon (2.04·m) are captured (shadow); near-critical rays that exhaust the
  step budget are treated as shadow (as in the hero).
- GW ripple rings are added at orbital-plane crossings, quadrupole-weighted
  (`0.55+0.45·cos2(θ−φ)`), with wavenumber ∝ orbital frequency, so the
  wavelength shrinks through inspiral.
- Through merger the centres converge to the barycentre, m₁→M_f, m₂→0, disk A
  morphs into the remnant disk and disk B fades (∝(1−blend)^1.5), so there is
  no pop. A flash term (Gaussian at t≈0.66, suppressed for captured rays)
  marks coalescence; afterwards a damped sinusoid modulates the remnant
  photon-ring radius/brightness and disk brightness.
- 110 steps/ray, step size ∝ distance to nearest centre, DPR capped at 2,
  adaptive resolution back-off when the frame rate drops, rAF paused when
  hidden. If WebGL is unavailable, a 2D-canvas schematic (projected disks,
  shadows, ripple ellipses, flash) is driven by the same `computeState(t)`.

## Timeline (t ∈ [0,1], 24 s loop at 1×)

Total-mass units M=1: q=1.22 → m₁=0.5495, m₂=0.4505; remnant M_f=0.952,
χ_f=0.692085 (BBH:0305-like).

| t | stage | separation |
|---|-------|-----------|
| 0.00–0.30 | Orbit | 14.0M → 11.4M |
| 0.30–0.62 | Inspiral | → 5.0M |
| 0.62–0.70 | Merger | 5.0M → 0 (coalescence flash at t≈0.66) |
| 0.70–1.00 | Ringdown | single remnant, damped oscillation (visual τ≈0.085 in t, period ≈0.042; real τ₂₂₀≈12.3 M_f) |

- `r(t)` for t≤0.62: `14 − 9·(t/0.62)^1.7` (slow early, accelerating late);
  merger uses a cubic matched in value and slope at t=0.62, arriving at 0
  with zero slope at t=0.68.
- Orbital phase φ(t) is precomputed by integrating Ω = 90·r^−3/2 rad/s
  (visual scaling) → **7.16 revolutions** in orbit+inspiral (verified in Node
  via the exported `computeState`/`orbitsBeforeInspiralEnd`).
- Disk pattern phase and GW wave phase (=2φ) are likewise pure functions of t.
- Camera distance shrinks with separation (19.6 → 15.5) and the scene is
  shifted up slightly so the bottom panels never cover the binary.

## URL contract (for GIF capture)

- `?t=<0..1>` — timeline position.
- `?still=1` — render **one** static frame at t (no rAF loop). Every shader
  uniform is a pure function of t, so stills are deterministic; the frame is
  re-rendered on scrub input, stage-jump buttons, resize, and camera drag.
- No parameters — autoplays and loops (with a brief fade at the loop point).

Controls: Play/Pause (`#binary-playpause`), scrub slider `#binary-scrub`
(0–1000), stage buttons Orbit/Inspiral/Merger/Ringdown/Full
(`.binary-stage-btn`, data-t = 0.15/0.46/0.66/0.85/0), speed select
`#binary-speed` (0.5×/1×/2×). Drag on canvas orbits the camera, double-click
resets. `prefers-reduced-motion` → static frame at t=0.35.

## QA (headless Edge, SwiftShader, 1300×800, localhost:8123)

Screenshots in `qa/` (`t015.png`, `t050.png`, `t066.png`, `t085.png` required
set, plus `t000`, `autoplay`, `reduced`, `fallback2d`):

- t=0.15 Orbit: two distinct holes with separate tilted disks, faint ripples. ✔
- t=0.50 Inspiral: pair compressed (sep 7.8M), disks closer/brighter, ripple
  wavelength shorter. ✔
- t=0.66 Merger: single black merged shadow inside a bright disrupted disk,
  strong ripples, flash suppressed inside the shadow. ✔ (disk’s left tip
  passes just behind the caption panel corner)
- t=0.85 Ringdown: single remnant, clean shadow + photon ring, streaky disk. ✔
- Autoplay (no params): button reads Pause, t advances; reduced-motion flag:
  static t=0.35 with Play button; `--disable-webgl`: 2D schematic fallback
  renders (cruder, diagram-like, but timeline-correct).

Known limitation: at wide separation the disks read as tilted glowing annuli
around each shadow rather than the hero’s single “band across the shadow”
look — with two disks that must fit inside the frame at sep≈14M, the front
disk’s angular radius is comparable to the shadow’s, so the hero look is
geometrically unavailable early; it emerges by the inspiral/merger frames.

## Limitations (stated on the page too)

Illustrative visualisation, **not numerical-relativity data**. Newtonian
centres, instantaneous (non-retarded) summed Schwarzschild-like bending, no
Kerr frame-dragging, no spin effects beyond disk inner-edge/photon-radius
scalings, disks are a schematic device (real BBH mergers are not expected to
have luminous accretion disks like these), merger-ringdown timescales are
stretched, and the coalescence “flash” is a stand-in for non-linear dynamics.

## No-disk revision (vacuum merger) — supersedes disk descriptions above

A vacuum binary merger has no accretion disk, so all disk shading was
removed. Honesty note now shown on the page (and in the stage captions):

> No accretion disk: a vacuum binary merger has none — the glow here is
> lensed starlight and the photon ring.

### Removed

- GLSL: the `diskSample()` function and both plane-crossing disk samples
  (pre-merger disks and the remnant disk), with their orange Doppler /
  temperature palette, turbulence fBm (`noise2`/`fbm2`/`hash12`), and
  transmittance absorption (`trans *= 1-alpha`).
- Uniforms: `uDiskTime`, `uDiskA`, `uDiskB`, `uDiskMassA`, `uDiskMassB`,
  `uV1`, `uV2`.
- JS timeline: `diskRateAt()`, the disk-phase table, `iscoRadius()`, and
  the `computeState()` fields `diskPhase`, `inner1/2`, `outer1/2`,
  `diskMass1/2`, `bright1/2`, `v1`, `v2` (centre velocities existed only
  for disk Doppler tint).
- 2D fallback: back/front disk ellipse arcs, `bandColor()`, and the
  orange Doppler gradient — the fallback now draws shadow discs, photon
  rings, a faint lensed halo, the starfield, and ripple-ring orbits only.
- Ray-march steps reduced 110 → 88 (two centres still cost more than the
  hero's 64; adaptive DPR back-off unchanged).

### Kept / changed

- Kept exactly: timeline, stage boundaries/text timing, controls, the
  `?t=` / `?still=1` URL contract, and the `computeState()` export
  (plus `sepAt`, `stageAt`, `orbitsBeforeInspiralEnd`, masses).
- Kept: summed two-centre geodesic bending, capture inside 2.04·m,
  per-centre closest-approach photon-ring glow + explicit thin rings,
  merger crossfade (m₁→M_f, m₂→0) to a single remnant, the coalescence
  flash (dimmer, amber-white, suppressed for captured rays), and the
  ringdown damped oscillation — now ±6.5% in photon-ring radius with
  brightness modulation on both the accumulated glow and the explicit
  ring.
- Changed (the main visual): escaped rays now sample the starfield along
  their **bent** final direction `background(normalize(v))` (previously
  the unbent camera direction), so stars/nebula actually lens and streak
  around both centres; star layers were made denser/brighter and the
  palette restricted to starfield + white/amber photon-ring accents —
  no orange disk glow anywhere.
- GW ripples: the plane-crossing term is kept but reworked as faint
  background/spacetime rings (pale blue, quadrupole-weighted, slightly
  stronger) — it no longer modulates any disk brightness.

### QA (headless Edge, 1300×800, localhost:8123, `qa-nodisk/`)

- `t015.png` (Orbit): two distinct black shadows with white/amber
  photon rings, lensed star arcs, no disks. ✔
- `t050.png` (Inspiral): compressed pair (sep 7.8M), shorter-wavelength
  ripple rings, stronger lensing, no disks. ✔
- `t066.png` (Merger): single merged shadow, flash suppressed inside
  the shadow, strong spacetime ripple rings, no remnant disk. ✔
- `t085.png` (Ringdown): single remnant with clean photon ring;
  extra pair `t072.png`/`t075.png` shows the ring brighter/thicker at
  t=0.72 than at t=0.75 (damped oscillation sign/magnitude change). ✔
- `fallback2d.png` (`--disable-webgl`, t=0.50): schematic fallback
  renders two shadow discs + photon rings + ripple ellipses, no disk
  ellipses. ✔

Known limitation of the no-disk look: with no opaque disk to cover the
capture boundary, the closest-approach photon-ring locus can sit
slightly off the distorted two-centre shadow edge (a thin crescent of
lensed background inside the ring). This is the summed-field schematic
showing through; it was hidden under the old disks.
