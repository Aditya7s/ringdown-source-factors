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

## Tidal-deformation revision (rotational lag) — supersedes the rigid shadows above

The two shadow centres are no longer rigid spheres. Before the merger each
hole's capture region (2.04·m) and photon region (≈2.9·m) are stretched into
a volume-preserving prolate spheroid along an axis that **lags the line of
centres, trailing the orbital motion** — the same schematic model as
`../horizonsviz/horizonsviz.js`, adapted to this shadow (not horizon)
raymarcher. Everything below is a pure function of t (`computeState`
exports `eps1/eps2`, `axis12`, `axisLag12`, `lag/lagDeg`).

### Model

- **Lagged axis.** True line of centres `axis12` (hole 1 → hole 2) rotated by
  −δ·sign(Ω) (Ω > 0 here, so −δ) in orbital phase: the elongation axis is the
  line of centres at the earlier phase φ−δ. Hole 1 elongates toward
  +axisLag12, hole 2 toward −axisLag12, so each bulge trails its companion's
  current direction and the tips are *not* aimed exactly at each other.
- **Lag.** δ = clamp(Ω(d)·0.05 s, 0, 0.58 rad) with Ω the visual orbital rate
  `90·d^−3/2` rad/s (d clamped below at 4M): **4.9° at 14M, 17.5° at 6M,
  23° at 5M, 32° near plunge** (cap 33°).
- **Elongation ε.** Mass-weighted, soft-capped (≤0.36/hole) profile
  normalised to **ε̄ ≈ 0.02 at 14M, ≈ 0.10 at 6M, ≈ 0.32 at 4.2M** (pair mean;
  1.09×/0.89× per hole). The horizonsviz scaling is ε ∝ (m_comp/m_self)·(r/d)³
  soft-capped; a pure cubic is too steep between 14M and 6M for this wider
  binary (0.02 at 14M would imply 0.25 at 6M), so the profile is a log-log
  interpolation through those anchors (local exponent ≈1.9 wide, ≈3.1 through
  plunge, flattening into the cap). Actual ε in `computeState` peaks at
  ε̄ ≈ 0.26 (ε₁ = 0.29) at t ≈ 0.63, then fades to **exactly 0 by coalescence
  (t ≈ 0.66)**; the ringdown remnant is undeformed (ε = 0, so the shader
  reduces exactly to the previous undeformed version there).
- **Shape.** Axial semi-axis r(1+ε), transverse r/√(1+ε) (volume-preserving),
  with the spheroid centre shifted 0.35·ε·r toward the lagged companion —
  a teardrop/egg biased along the lagged axis.
- **Shader.** One warped distance per centre (`tidalLen`: axial component
  scaled by 1/(1+ε), transverse by √(1+ε), from the shifted centre) drives
  the capture test, the closest-approach glow, the `minD` tracking behind
  both explicit photon rings and the timeout-shadow test, **and** the radial
  falloff of the summed bending acceleration (directions/centres stay
  undeformed). Photon rings therefore follow the deformed shadow boundary by
  construction — they are computed from the same deformed distance, verified
  in the QA stills below (rings sit on the oval shadow edges at t = 0.55/0.63).
  88-step budget unchanged (the warp is a few dot products per centre/step).
- **2D fallback** mirrors it: shadow/photon-ring silhouettes are the projected
  ellipses of the same lagged, centre-shifted spheroids (ε = 0 → old discs).

### QA (headless Edge, SwiftShader, 1300×800, localhost:8123, `qa-tidal/`)

- `t015.png` (Orbit, sep 13.2M, ε̄ ≈ 0.022, δ ≈ 5°): near-round shadows. ✔
- `t035.png` (Inspiral, sep 10.6M, ε̄ ≈ 0.034, δ ≈ 7.5°): slight oval. ✔
- `t055.png` (Inspiral, sep 6.7M, ε̄ ≈ 0.081, δ ≈ 15°): visibly oval shadows,
  long axes rotated off the centre-line. ✔
- `t063.png` (Merger approach, sep 4.5M, ε̄ ≈ 0.26, δ ≈ 27°): clear lagged
  teardrops — both ovals tilted the same way, tips trailing the motion rather
  than pointing at each other. ✔
- `t066.png` (Coalescence): single round merged shadow, ε = 0, flash
  suppressed inside the shadow — unchanged from the no-disk revision. ✔
- `t085.png` (Ringdown): single round remnant, unchanged. ✔
- `fallback2d.png` (`--disable-webgl`, t = 0.63): lagged ellipse silhouettes. ✔
- Zero page console errors (only SwiftShader ReadPixels performance notices);
  drag/scrub/stage controls, readouts and ripples unchanged.

Known limitation: the apparent deformation is diluted by the summed
point-mass bending (the critical curve is an emergent feature of the bent
rays, not a material surface), so the on-screen ovality is smaller than ε
itself — most noticeable at close separation where the companion's bending
also distorts each shadow. The warped bending falloff above compensates
partly, at the cost of making the "gravity" of a deformed hole schematic
rather than a solution of any field equations.

### Limitations (tidal model)

Schematic, Newtonian-scaling-inspired — **not numerical-relativity data**.
Real apparent horizons deform more strongly than this, a common horizon
forms before the individual horizons touch, and isolated black holes have
zero tidal Love numbers in GR (the real deformation is a non-linear merger
phenomenon, not an equilibrium tide): the ε profile, the 0.35 teardrop
shift, the lag response time (0.05 visual s) and the warped bending are
stand-ins chosen to read correctly on screen, in the same honesty spirit as
the horizonsviz caption. The pre-merger shadows are still summed
Schwarzschild-like point-mass geodesics with no retardation, Kerr
frame-dragging or spin effects beyond the existing scalings.
