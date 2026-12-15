# Audit — 3D/visualisation quality vs the binary shader bar, and physical fidelity

**Scope:** every interactive visualisation on the site — `hero/`, `binary/`, `photon/`,
`ringdownviz/`, `excitationviz/`, `nonlinearviz/`, `foundationsviz/`, `surrogatesviz/`,
`horizonsviz/` — assessed against (a) the binary page as reference standard
(`website/binary/README.md`): per-pixel ray-marched null geodesics, light-bent
(lensed) background, shadow + photon ring, GW ripples, deterministic
`?t=&still=1`, consistent chrome/controls; and (b) basic physical fidelity.

**Method.** Read `website/binary/README.md` first, then each folder's README,
`index.html`, and JS. Served the existing server on `http://localhost:8123`
(reused, not restarted) and screenshot every live page at 2–4 representative
times (1300×800, headless Edge/SwiftShader, `?t=&still=1` where supported; hero
via the main `index.html` with quality forced High). Spot-checked the pure
`computeState`/`valuesAt` exports in Node (photon, foundations, excitation,
nonlinear). No code or assets were modified; screenshots were kept outside the
repo. File/line refs are to the working tree as served at audit close.

> **Working-tree flux warning (material).** During this audit (04:08–04:16 local)
> uncommitted edits landed in `binary/binary-shader.js`, `horizonsviz/`, and a
> `ringdownviz/` rewrite (2D disc → WebGL spheroid). Ratings for those three
> pages refer to the **final served state** (last screenshots 04:13–04:16,
> stats in §Method). The committed HEAD versions differ: HEAD horizons is the
> old rigid-sphere page, HEAD ringdownviz is the old 2D disc. Parent should
> re-QA those three after the concurrent work lands and re-capture GIFs
> (see each section's "drift" item).

**Rating key:** *Meets binary bar* / *Close* / *Below* (rendering + legibility +
chrome, judged against geodesic-bent imaging; diagram pages are judged on
whether the diagram is the honest, legible choice for their subject).
**Severity:** blocker = teaches wrong physics or mislabels a quantity;
cosmetic = legibility/consistency. **Effort:** S ≤ ½ day (text/small uniform),
M ~1–3 days (shader/label work), L multi-day rewrite.

## Summary ratings

| Page | Rating | Headline defect |
|---|---|---|
| hero (`hero/blackhole.js`) | **Meets** | Plate caption calls a disk-bearing accreting hole "the remnant" |
| binary | **Meets** (the bar) | Stage captions truncated; new tidal deformation undocumented on-page |
| photon | **Meets** | Spin-sweep caption states endpoint numbers that contradict the live readout |
| ringdownviz | **Below** | Fresnel limb of a globe labelled "photon ring" |
| excitationviz | **Below** | Glowing rigid solid spheroid read as a material remnant surface |
| nonlinearviz | Close | `sin²θ` pattern (true: `sin⁴θ`), 36% deformation gain |
| foundationsviz | Close | Wavepacket has no carrier oscillation; floating label pills |
| surrogatesviz | Close | Axis/tick label collisions at fixed offsets |
| horizonsviz | Close | Tidal lag implemented but invisible (no reference direction) |

Only three pages actually bend light: hero + binary (ray-marched geodesics)
and photon (true equatorial Kerr RK4 geodesics, 2D). Every other page is
straight-ray SDF, a heightfield, a data surface, or flat 2D — acceptable only
where the subject is not a shadow image *and* the page says so visibly (see
systemic item S-1).

---

## 1. Hero — `website/hero/blackhole.js` (in `website/index.html` Plate I)

**Rendering vs bar.** Meets by definition — it is the technique binary copied:
64-step geodesic ray-march (`blackhole.js:8-16`), analytic disk plane-crossings,
Doppler + gravitational redshift, captured shadow, photon ring from closest
approach, procedural starfield. Forced-High still (64 steps, tier 0, verified via
`__BH_STATS__`) renders correctly: lensed disk, centred shadow, photon ring.
Controls (`#bh-spin/#bh-tilt/#bh-speed/#bh-pause`, `index.html:107-122`) are the
richest on the site; on-demand rendering + adaptive tiers are documented
(`hero/README.md:93-173`).

**Defects**

- **H-1 (blocker, S).** Plate caption: "The remnant as a lensed Kerr shadow"
  (`index.html:100-102`) over a glowing **accretion disk**. A newborn vacuum
  BBH remnant has no disk — the site itself corrected exactly this on binary
  (`binary/README.md:103-110`) and every showcase repeats it. The hero is a
  generic accreting hole; the caption ties it to the merger remnant.
  *Fix:* recaption as an illustrative accreting black hole and state the disk
  is not expected for the BBH:0305 remnant. Text-only.
- **H-2 (cosmetic, S).** "Kerr shadow" but geodesics are Schwarzschild;
  spin enters only via ISCO/photon-ring radius/rotation (`blackhole.js:41-42`;
  honest in `hero/README.md:83-84`, absent from the Plate caption).
  *Fix:* one clause in the caption ("Schwarzschild bending; spin sets the
  ISCO/photon-ring size only").
- **H-3 (cosmetic, M).** At the default tilt (18°) in the Plate card the front
  disk is a large diffuse wedge dominating the frame and the lensed back arcs
  above/below the shadow are weak (forced-High still); the shadow reads small.
  Auto tier on SwiftShader degraded to tier 3 / 32 steps (headless artifact —
  real-GPU look unverified here). *Fix:* camera-distance/aspect default or
  disk outer-radius tweak for the Plate aspect; re-QA on a real GPU.

## 2. Binary — `website/binary/` (the reference bar)

**Rendering vs bar.** Meets. Summed two-centre geodesic bending sampled along
the *bent* direction (`binary-shader.js:378` in the pre-tidal numbering; new
tidal code at `:18-35,390-…`), capture inside 2.04·m, per-centre photon rings,
quadrupole ripples with shortening wavelength, merger crossfade, ringdown
ring oscillation. Stills at t=0.15/0.50/0.66/0.85 all legible; chrome is the
template every sibling copied. (No `__STATS__` global was found live —
minor contract inconsistency vs siblings; cosmetic, S.)

**Defects**

- **B-1 (cosmetic, S).** Stage captions truncate: `#binary-stage-text` is
  clamped to 2 lines (`binary/index.html:119-121`) and the Inspiral/Ringdown
  texts (`binary-shader.js:218-226`) overflow — both stills end in "…".
  *Fix:* shorten the two texts to fit 2 lines (or clamp:3). S.
- **B-2 (cosmetic, S).** The working tree now deforms each capture/photon
  region tidally with rotational lag (`binary-shader.js:18-35`;
  `tidalProfileAt/tidalEpsAt/tidalLagAt` `:146-185`; state `:268-289`), but
  neither the honest-note (`index.html:237-240`) nor any stage text mentions
  it, and with no line-of-centres reference the lag is invisible. Subtle
  elliptical shadows are visible at t=0.50. *Fix:* one sentence in the
  honest-note ("shadows stretch tidally, lagging the line of centres —
  schematic"); optional faint centre-line/orbit trail (M) to make lag checkable.
- **B-3 (none).** Known photon-ring locus crescent vs the two-centre shadow
  edge is documented (`binary/README.md:166-170`). Fixing properly is L;
  leave as documented.
- **B-4 (cosmetic, M — drift).** `binary-shader.js` changed three times during
  the audit (04:10–04:13); `binary/README.md` was updated at 04:15 but the
  captured `website/assets/binary_*.gif` + posters predate the tidal version
  (unmodified in `git status` at audit close). *Fix:* re-run
  `binary/capture_gifs.py` + posters after the tidal edit settles.

## 3. Photon orbits — `website/photon/`

**Rendering vs bar.** Meets (in its class). Not an imaging render and not
trying to be: genuine equatorial Kerr null geodesics integrated with RK4
(`photon/README.md:10-24`; Node-verified `valuesAt(0.692085)` →
r₊=1.7218, r_ph=2.0280, r_ISCO=3.4291, b_crit=3.5802). Bending, capture vs
escape, and near-critical winding are all physically drawn, not schematic
curves. Labels legible (dark pills), readout complete, spin slider extra
control is a plus. This is the fidelity gold standard of the set alongside
binary — the "flat 2D" is the correct choice for an equatorial ray diagram,
and the page says so (`index.html:274-275`).

**Defects**

- **P-1 (blocker, S).** Spin-sweep captions state segment *endpoints* while
  the readout shows mid-sweep values. `phaseAt` (`photon-viz.js:246-248`):
  "Spin sweep → 0.9 … r_ph ≈ 1.56M … b_crit shrinks to ≈ 2.84M" — but at
  t=0.85 the live state (Node-verified) is a_eff=0.164, r_ph=2.804M,
  b_crit=4.859M, and the on-screen readout says exactly that next to the
  caption. Same pattern for the →0 segment (`:246`). *Fix:* interpolate the
  live a_eff/r_ph/b_crit into the phase text, or reword to "heading for
  a = 0.9 (r_ph → 1.56M, b_crit → 2.84M)". S.
- **P-2 (cosmetic, M).** Title panel occludes the ray family top-left at
  t=0.50/0.85 (gold/blue curves pass behind it). *Fix:* shift the scene
  origin right/down in the draw transform, or shrink/alpha the panel. M.
- **P-3 (none/cosmetic, S).** Code comment calls the horizon disc the
  "shadow disk" (`photon-viz.js:388`) — on-page text is correct ("black disc
  is the horizon", `index.html:268`). Rename comment. S.

## 4. Ringdown modes — `website/ringdownviz/`

**Version assessed:** the WebGL spheroid rewrite landed mid-audit
(`ringdownviz.js` 04:13, 52,595 B). The 04:08 stills showed the old 2D disc
(flat black disc + detached thick ring — its own defect, now superseded).

**Rendering vs bar.** Below. Straight-ray sphere-traced oblate spheroid
(`ringdownviz.js:380-398`: `background(rd)` unbent), lat/long grid, quadrupole
wobble ∝ Re h (`:331,248-256`), equatorial ripples, plus the (excellent)
waveform strip with synced playhead. Chrome/controls match binary; mode
toggles work (stats verified live). But there is no shadow, no lensing, and
the body reads as a wireframe globe — further from binary's imaging bar than
the old 2D disc was, because the old disc at least read as shadow+ring.

**Defects**

- **R-1 (blocker, S; optional M).** The amber Fresnel **limb** of the spheroid
  is labelled "photon ring" everywhere: title panel ("its photon ring
  breathes", `index.html:206-209`), aria-label (`:194`), honest-note
  ("amber photon-ring rim", `:226`), shader comments (`ringdownviz.js:429-437`,
  halo at `:399` "where the ray grazed the body (photon-ring glow)").
  The limb sits at R_EQ=1.78 scene units (`:129-130`); the real photon ring /
  shadow edge is at b_crit≈3.58M (≈3.76 M_f). A Fresnel limb is not a photon
  ring. *Fix (S):* rename to "limb rim (schematic)" in all four places.
  *Fix (M, better):* also draw a true-scale dashed shadow/photon-ring circle
  at b_crit (labelled "shadow scale, not to body scale") or toggle.
- **R-2 (cosmetic, M).** Mode-tinted equatorial ripples render as large amber
  elliptical **Saturn-like rings** encircling the globe (stills t=0.15,
  0.20-auto), reading as material rings. *Fix:* fade/thin rings near the body,
  lower amplitude, or break them into arcs. M.
- **R-3 (cosmetic, S).** Waveform-strip legend clipped at the left edge
  ("+1.44 / Re h", stills). *Fix:* left padding. S.
- **R-4 (cosmetic, M — drift).** `ringdownviz/README.md` still describes the
  old 2D-canvas disc (mtime 02:25, §Technique) and `assets/ringdownviz_*.gif`
  are from that version (`capture_gifs.py` was modified 04:1x, GIFs not yet
  recaptured at audit close). *Fix:* update README, recapture GIFs/posters. M.
- **R-5 (none).** Wobble ∝ Re h, truncation-not-refit honesty, ×200 quad gain
  labelling, τ markings — all stated on-page (`index.html:223-235`). Adequate.

## 5. Excitation factors — `website/excitationviz/`

**Rendering vs bar.** Below for the scene; the ladder panel itself meets the
bar. The remnant is a straight-ray SDF spheroid (`excitationviz.js:400-417`,
`p += rd*ds`; background along unbent `rd`, `:461`) — no shadow, no photon
ring, no lensing. Glow/tint genuinely follow the fitted h(τ)
(Node-verified: τ=3.53 M_f at t=0.30, |h|/|h|max=0.98; ladder equation exact
at n=4). Ladder legible at still size (t=0.80). But the 3D body dominates the
page and it reads as a glowing planet, not a black hole.

**Defects**

- **E-1 (blocker, M).** A **rigid, solid, glowing spheroid** (R_eq=2.30,
  R_pol=1.72, `:359-362`) with **no scale markers at all** (no r₊, r_ph,
  shadow outline anywhere on canvas) is presented as "the remnant" being
  "struck" (`index.html:235-237`, aria `:230`). There is no physical surface
  to strike or to glow; the honest-note says so (`:251-254`) but it is inside
  collapsed `<details>`. *Fix (M):* restyle the body as a near-black shadow
  disc/spheroid with a photon rim (binary-remnant style) carrying the glow
  pattern on the rim/ring, add r₊/r_ph scale rings; or (S, minimum) surface
  a one-line "schematic stand-in body — not a surface" in the stage bar.
- **E-2 (blocker→cosmetic once E-1 disclaimer is visible, S).** Same family
  as the old horizons defect: the spheroid is **rigid/undeformed while
  ringing** — shape fixed, rotating 1.25 rev/loop (`:72`); only surface
  colour pattern (m=2 lobes + diagonal bands, `:440-454`) oscillates. The
  README admits pattern *shape* is schematic (`excitationviz/README.md:155-157`)
  but the on-page note (`index.html:254-256`) only claims the glow follows
  the fit, implying the pattern is fitted. *Fix:* add "body shape rigid and
  pattern shape schematic; only glow envelope/tint follow the fit" to the
  on-page note/stage text. S.
- **E-3 (cosmetic, S).** The incoming perturbation is a spherical shell from
  far left (`:388-415`) and stage text calls its strike "the merger that
  populates the C_n" (`:204`). An external shell is not the merger excitation
  mechanism (README `:152-154` says exactly this; the page doesn't).
  *Fix:* "schematic stand-in for the merger's perturbation". S.
- **E-4 (cosmetic, S/M).** Ladder overtone n cannot be selected: ticks are
  drawn on an `aria-hidden` overlay canvas (`index.html:231`) and auto-cycle.
  Ringdown/nonlinear pages expose mode buttons. *Fix:* HTML n=0…7 buttons
  driving the same state. S/M.

## 6. Nonlinear (4,4) — `website/nonlinearviz/`

**Rendering vs bar.** Close. Sphere-traced deformed sphere
(`nonlinearviz.js:323-341`) with fitted (4,4,0)+quad amplitudes driving the
deformation (Node-verified: t=0.25 linear deform440=−0.0395/quad=0;
t=0.62 deformTotal=0.126), equatorial ripples at the active frequency with
(2,2) reference rings, facts panel, mode buttons. Linear-vs-quadratic reads
clearly in stills (t=0.25 teal pinched vs t=0.62 gold lobed). Straight rays,
no shadow/lensing — hence not binary-parity.

**Defects**

- **N-1 (cosmetic, S).** Angular pattern is `cos4φ·sin²θ`
  (`patternAt`, `:281-285`); the true (4,4) pattern is ∝ `sin⁴θ·e^{i4φ}`.
  The page states this (`index.html:221-222`), so honesty is adequate — but
  the fix is one squaring (`st2*st2`). *Fix:* use sin⁴. S.
- **N-2 (cosmetic, S).** Deformation gain 2.0× → quadratic peak 36% of radius
  (`:72-82`, stated `index.html:224`); at t=0.62 the body is a grotesque egg
  with the far-side lobe peeking over the top (README admits, `:154-156`).
  *Fix:* gain ~1.2–1.5 and/or soft-cap |deform|. S.
- **N-3 (cosmetic, M).** Solid beach-ball body (wrap-diffuse + spec +
  Fresnel, `:342-368`) implies a material surface oscillating — no shadow.
  Honest-note covers it in collapsed details (`index.html:217-228`).
  *Fix:* darken toward shadow-like with rim (M), or visible one-line
  disclaimer (S). Recommended: S now, M if revisited.
- **N-4 (none).** Phases chosen for stills, (4,4,1) omission, t=0.5 switch =
  model comparison — all stated on-page. Replay-clock reset at t=0.5 is
  labelled in the readout. Adequate.

## 7. Foundations (potential barrier) — `website/foundationsviz/`

**Rendering vs bar.** Close (as a diagram). The terrain **is** the real
s=0, (2,2) scalar tortoise barrier (Node-verified: PEAK_R=2.266 M_f,
VMAX=0.4896, R_PH=2.028; `foundationsviz.js` exports `potentialAtR` etc.),
extruded as a 3D heightfield with projected label pills and front-edge r*
ticks. Subject-appropriate rendering; not an imaging page, so straight
"rays" are not the issue. Chrome matches binary.

**Defects**

- **F-1 (cosmetic, M).** The wavepacket is a smooth Gaussian glow
  (width 1.0–1.3 r*, amplitudes 0.71/0.55/0.45; `:181-187`) with **no carrier
  oscillation** — stills show an amorphous light patch sliding on the
  terrain, not a wavepacket with a wavelength. Stated schematic
  (`index.html:261-268`), so honesty is adequate; legibility is the issue.
  *Fix:* multiply the packet glow by a carrier `sin(k·r* − ωt)` in the
  fragment shader (fringes inside the envelope). M.
- **F-2 (cosmetic, S).** Label pills float without leaders and are offset
  from their anchors: horizon pill is anchored at the left edge then pushed
  (+56,+38) (`:499-500`) and sits mid-slope in all stills; at t=0.80 the
  "transmitted → horizon" pill is clamped (`:538`, y≥110) to the top-left,
  detached from the violet band at the left edge. *Fix:* leader ticks from
  pill to anchor, or place pills outside the terrain silhouette. S.
- **F-3 (cosmetic, S).** Two faithful-but-unexplained features: the terrain
  is extruded (constant along z — a landscape device, README-only) and the
  left shelf plateaus at V≈0.363, not 0 (correct for V*(r) at the horizon,
  README `:33-36`). Neither is mentioned on-page; both invite misreading.
  *Fix:* one clause each in the honest-note. S.
- **F-4 (cosmetic, S).** `__FOUND_STATS__.playing` reads `true` under
  `?still=1` (live-verified; init `:247`, still path never calls
  `setPlaying`). Invisible to users; breaks the stats contract siblings keep.
  *Fix:* initialise from `stillMode`. S.
- **F-5 (none).** Scalar-vs-gravitational barrier, illustrative 50/30/20
  split, schematic ringing — all stated on-page. Adequate.

## 8. Surrogates — `website/surrogatesviz/`

**Rendering vs bar.** Close (as a data surface). Real Pacilio GP grid
(13×11, ratio range 0.046–0.257), height + viridis colour encoding the same
quantity (`surrogatesviz.js:108-138`), colourbar, BBH:0305 marker at the
χeff projection (slice 0.120 vs true-split 0.125 — stated on-page). Camera
timeline (orbit→zoom→pulse) is a pure function of t; determinism previously
verified pixel-identical (README). Not a BH image, so no lensing expectation.

**Defects**

- **S-1 (cosmetic, M).** Axis/tick labels use fixed pixel offsets
  (`:650-669`) with no collision handling: ratio min/max labels
  (`0.05`/`0.26`, `:662-664`) stack on the same corner as the χeff ticks
  (`:658-661`), and axis titles collide with ticks at some azimuths
  (stills t=0.20/0.50; README QA admits). Opacity facing-fade exists
  (`:682-685`) but offsets don't adapt. *Fix:* facing-aware offsets or hide
  ratio ticks when their corner is edge-on. M.
- **S-2 (cosmetic, S).** Marker sphere is raised on a stem (`:507-511`,
  stem `:381-391`) but the stem is effectively invisible at wide view (ball
  appears to float beside the surface, t=0.20) and the ball *grows* with
  zoom (`:511`) so at t=0.85 it looms over the surface with its ring reading
  as an orbit. *Fix:* higher-contrast stem/drop-line; shrink or hold ball
  screen-size in close-up. S.
- **S-3 (cosmetic, S).** No GP uncertainty is shown and the on-page note
  (`index.html:297-307`) doesn't say so (README does). *Fix:* add clause. S.
- **S-4 (none).** Slice restriction, height exaggeration, sklearn-version
  caveat, 20M native time — all stated on-page. Adequate; this page's
  honesty copy is the model for the others.

## 9. Horizons — `website/horizonsviz/`

**Headline: the flagged horizons defect is FIXED in the working tree.**
At HEAD the bodies were rigid spheres. As served at audit close they are
volume-preserving prolate spheroids with Newtonian-scaling tidal elongation
(`eps = 0.34·raw/(0.34+raw)`, `raw = 10·(m_c/m_s)(r_s/d)³`) along an axis
**lagging the line of centres** (`tidalLagAt`, δ=Ω·0.12 s capped 0.55 rad),
teardrop-shifted, with tangential grid shear
(`horizonsviz.js:31-51,116-122,182-203,418-424`). Verified live via
`__HZ_STATS__`: t=0.45 eps=0.147/0.128, lag=13.0°; t=0.54 eps=0.267/0.252,
lag=28.4°; t=0.85 eps=0, Af/Ai=1.605. Elongation is clearly visible in the
t=0.45/0.54 stills and the tips meet before sphere-touch, as captioned.
The on-page honest-note now states tidal elongation + lag explicitly
(`index.html:252-257`) — the best honesty copy on the site.

**Rendering vs bar.** Close. Sphere-traced smooth-min SDF with grid that
stretches through the neck (a genuinely good idea, visible at t=0.54),
amber Fresnel rim, dim starfield. Straight rays (background not deflected)
— stated in code (`horizonsviz.js:390-391`) and README, **not** on-page.

**Defects**

- **HZ-1 (cosmetic, M).** The lag is **unverifiable from the image**: no
  line-of-centres, orbit trail, or companion-direction reference is drawn,
  so "bulges … but lags behind the orbit" (stage text, `:255-256`) cannot be
  checked by the viewer. *Fix:* faint line-of-centres + lagged-axis whiskers
  (toggleable). M.
- **HZ-2 (cosmetic, S).** Straight rays / undeflected starfield not disclosed
  on-page. *Fix:* add "starfield is not lensed here" to honest-note. S.
- **HZ-3 (cosmetic, S).** Fresnel rim called "(photon-ring edge)" in code
  comments (`horizonsviz.js:10,541`) — same misnomer family as R-1, but
  **not** on-page. Rename comments to "limb rim". S.
- **HZ-4 (cosmetic, S/M).** At t=0.54 the neck still shows two overlapping
  eggs with a visible grid seam on the right body (still), despite the
  widened grid handover. *Fix:* raise smooth-min k slightly earlier /
  widen grid hand-over. S/M.
- **HZ-5 (cosmetic, S — stale integration copy).** Main-site Horizons tab
  still describes "two area-equivalent spheres" with no tidal deformation
  (`website/index.html:842-880`, iframe title `:866`). *Fix:* update copy to
  match the page. S.
- **HZ-6 (none).** Sphere convention vs true Kerr oblateness, schematic
  A(t), no-disk, stretched timescales — all stated on-page (`:244-267`).
  Adequate. Bodies do read as wireframe globes (grid+Fresnel), but the grid
  is the data carrier for the stretch; accept.

---

## Systemic findings (all pages)

- **S-1 (cosmetic→blocker where visible captions overclaim, S).** Every
  page's honest-note is accurate but buried in a collapsed `<details>`
  ("About this visualisation"). Visible title/stage text sometimes claims
  more than the note allows (R-1, E-1/E-2, P-1, H-1). *Fix (S, systemic):*
  add a persistent one-line disclaimer in the stage bar on every page
  ("Schematic body — glow/numbers follow the fit; not a shadow image"),
  tailored per page.
- **S-2 (cosmetic, S).** Stage text is clamped to 2 lines on all eight
  showcase pages (e.g. `binary/index.html:119`, `photon/index.html:123`,
  `horizonsviz/index.html:125`, …). Only binary visibly truncates at
  1300×800; others are one narrow-viewport away. *Fix:* shorten texts or
  clamp:3. S.
- **S-3 (cosmetic, S).** Chrome nits: back-link reads "← Ringdown site" on
  photon/horizons vs "← Back to site" elsewhere; binary's back-link lacks
  the `#tab-*` anchor its siblings carry. *Fix:* unify. S.
- **S-4 (cosmetic, M).** Documentation/asset drift is endemic to the
  rewrite-as-you-go workflow: at audit close, binary + ringdownviz GIFs/
  posters and ringdownviz's README described superseded versions (B-4,
  R-4); horizons GIFs *were* recaptured. *Fix:* after the working tree
  settles, run each page's `capture_gifs.py` + `make_posters.py` once and
  update READMEs in the same commit. M.
- **S-5 (none, credit).** URL contract (`?t=&still=1`), stage buttons,
  scrub/speed, reduced-motion handling, and no-disk honesty are consistent
  across all nine pages — the chrome bar binary set has genuinely been met
  everywhere. Photon and surrogates honesty copy is exemplary.

## Prioritised fix list (across all pages)

1. **P-1 — Photon sweep captions vs live readout (S).** Wrong numbers on
   screen today; text interpolation fix.
2. **R-1 — Ringdownviz "photon ring" → "limb rim" (S; M for true-scale ring).**
   Four on-page locations + shader comments. Blocker mislabel.
3. **H-1/H-2 — Hero Plate caption (S).** Disk/remnant contradiction + Kerr
   claim; two sentences.
4. **S-1 — Visible one-line schematic disclaimers (S, systemic).** Unburies
   honesty on every page; defuses E-1, N-3, HZ-2.
5. **E-2/E-3 — Excitation wording (S), E-1 shadow-style body (M).** Fix
   claims now, restyle body next.
6. **B-1/B-2 — Binary caption truncation + tidal mention (S).**
7. **F-2/F-1 — Foundations label leaders (S), packet carrier fringes (M).**
8. **HZ-1/HZ-5/HZ-4 — Horizons lag reference (M), main-site copy (S), neck
   seam (S/M).** The tidal fix itself is done — make it *visible*.
9. **N-1/N-2 — Nonlinear sin⁴ pattern + gain cap (S).**
10. **S-1/S-2 — Surrogates label collisions (M), marker stem/ball (S).**
11. **S-4 — README/GIF recapture sweep for binary + ringdownviz (M);**
    S-2/S-3/F-4 chrome + stats nits (S) in the same pass.
12. **(Optional, L) Imaging parity:** geodesic-bent remnant renders for
    ringdownviz/excitation/nonlinear reusing the binary/hero shader core.
    Not recommended as a blocker — labelled schematics (items 2/4/5) are
    the correct cost/benefit; reserve L for if the parent wants every tab
    to be a shadow image.

## What could not be verified headless

- **Real-GPU frame rates / adaptive-tier behaviour.** All stills are
  SwiftShader (hero Auto fell to tier 3, ~5 fps; forced High = 64 steps
  renders correctly but slowly). 60 fps claims in READMEs are unverified here.
- **Interactions:** drag-orbit, wheel zoom, keyboard scrub, and mode-button
  clicks were not driven (stats/readouts were read live; slider behaviour is
  as documented in each README's QA, not re-driven).
- **2D fallbacks** (`--disable-webgl`), `prefers-reduced-motion` paths, and
  narrow/mobile viewports (all stills 1300×800) were not screenshot-tested.
- **Temporal behaviour** (lag direction, wobble phase, ripple propagation)
  was judged from stills + `computeState` values, not from playback.
- **Post-audit drift:** binary/ringdownviz/horizons files changed during the
  audit and may change again; re-run the affected stills after the tree
  settles before closing items B-4/R-4/HZ-1.
