/* Ringdown modes visualisation — newborn Kerr remnant (BBH:0305).
 *
 * WebGL raymarched schematic modelled on ../binary and ../horizonsviz
 * (chrome, URL contract, capture loop): a near-black OBLATE spheroid
 * (schematic remnant body, polar semi-axis shorter than equatorial — an
 * illustrative stand-in for Kerr oblateness, NOT a horizon embedding and
 * NOT a ray-traced Kerr shadow) with an amber Fresnel limb rim, a
 * faint latitude/longitude grid, a dim procedural starfield and NO
 * accretion disk. IMPORTANT (audit-3d-quality defect #2): the amber rim
 * is the body's Fresnel limb at the spheroid radius (R_EQ ~ 1.78 scene
 * units) — it is NOT a photon ring and NOT a black-hole shadow, and no
 * text on the page calls it one. Straight rays are marched (no geodesic
 * bending), so no shadow can form. For scale reference only, a faint
 * dashed circle at the shadow critical impact parameter
 * b_crit ~ 3.58 M_f is drawn in the observer's screen plane and labelled
 * "shadow scale b_crit≈3.58M_f (reference only — straight rays)".
 * (vacuum remnant). The surface carries a quadrupole wobble
 * proportional to Re h(t) of the selected mode sum (the equatorial ellipse
 * of the spheroid stretches/flips along the rotating (2,2,0) GW phase),
 * the overall radius/rim/surface brightness follow |h(t)| / Re h(t) as in
 * the former 2D version, and expanding GW ripple rings in the equatorial
 * plane (quadrupole-weighted) are tinted per mode. The waveform strip is a
 * separate 2D-canvas overlay along the bottom. If WebGL is unavailable a
 * 2D-canvas fallback (sharing computeState) draws the same scene
 * schematically; if both fail a graceful message is shown instead.
 * Everything drawn is a pure function of timeline t in [0,1] and the
 * selected mode:  computeState(t, mode) -> { h(t), components, ... }.
 * The auto-orbit camera is likewise a pure function of t (drag offsets
 * are 0 until dragged), so ?still=1 frames are deterministic.
 *
 * URL contract (for GIF capture, same as binary):
 *   ?t=<0..1>     timeline position
 *   ?still=1      render ONE static frame at t (no rAF loop)
 *   ?mode=<m>     fundamental | overtones | quad | full | auto
 *                 (auto, physics-ordered: t<0.35 quad, 0.35<=t<0.65
 *                  fundamental, t>=0.65 full — overtones/quad decay fast
 *                  (tau221=4.08 Mf) so they only live early; used for the
 *                  full-sequence GIF)
 * Strip y-scale: per mode, 1.15 * max|Re h| for t>=2 Mf (221: t>=5 Mf);
 * the violent t<2 Mf spike of the truncated N=7 components is clipped
 * (labelled on the strip) so the late waveform stays legible.
 * window.__RDVIZ_STATS__ = { playing, t, mode }  (mode = resolved mode)
 * window.RingdownViz = { computeState, setT, setMode, getState }
 *
 * Physics embedded (provenance):
 *   Remnant SXS:BBH:0305: Mf = 0.9520329397043087 M, chi_f = 0.6920851868170296
 *     (reproduction/05_more_papers/01_mitman_bucciotti_44_quadratic/results/
 *      summary.json).
 *   QNM frequencies omega_(2,2,n) in total-mass M units, n=0..7:
 *     reproduction/01_thesis_python_mathematica/results/tables/
 *       qnm_omegas_0305.csv  (omega220 = 0.5558-0.0852i /M,
 *       tau220 = 12.332 Mf; omega221 tau = 4.079 Mf).
 *   Excitation coefficients C_n at t0=0 (t_rel = t - t_peak|h22|, fit window
 *     [0,80] M), thesis "N=7" fit (csv rows n=0..7, mismatch 6.73e-7):
 *     reproduction/01_thesis_python_mathematica/results/tables/coeffs_0305.csv
 *     h(t) = sum_n C_n exp(-i omega_n t),  t in total-mass M units here,
 *     converted from the displayed t_rel in Mf units by t_M = t_Mf * Mf.
 *   Modes are TRUNCATIONS of that single N=7 fit (components C_0, C_1, ...
 *   as fitted), NOT separate refits per mode — stated on the page.
 *   Quadratic 220x220 term (h22): stage-3 Cheung et al. fit
 *     reproduction/03_modern_papers/03_cheung_etal_2310.04489_nonlinear_qnms/
 *       results/quadratic_fit_0305.csv, t0=0 row:
 *       A_quad = -0.0005690384072103427 + 0.0021694595475540424 i,
 *       |A_quad|/|C_220| = 0.00230 (0.23%), omega_quad = 2*omega_220
 *       = 1.1115638220948525 - 0.1703446915655801 i (total M).
 *     NOTE the stage-05 h44 quadratic amplitude (0.085-0.29) is a (4,4)-mode
 *     coefficient and is NOT used here: it does not belong in an h22 sum.
 *     Drawn x200 amplified in the strip (labelled); summed at true size.
 *
 * Timeline: 24 s loop at 1x; t in [0,1] -> t_rel in [0,30] Mf.
 *   i.e. 0.8 s on screen per Mf at 1x; the (2,2,0) period 11.87 Mf takes
 *   ~9.5 s on screen, its e-folding tau220=12.33 Mf ~9.9 s. There is no
 *   mass-independent "slowdown factor": the page states the 0.8 s/Mf mapping.
 */
(function () {
  'use strict';

  /* ---------------- physics constants (see header) ---------------- */
  var MF = 0.9520329397043087;          /* remnant mass / total mass M */
  var CHI_F = 0.6920851868170296;
  var TOTAL_SEC = 24;                   /* loop length at 1x */
  var T_REL_MAX_MF = 30;                /* t=1 maps to t_rel = 30 Mf */
  var TAU220_MF = 12.332451508488607;   /* 1/|Im omega220_Mf| */
  var TAU221_MF = 4.078774239058471;
  var PERIOD220_MF = 11.87;             /* 2*pi / Re(omega220_Mf), approx */

  /* omega_(2,2,n), total-mass units: [Re, Im] (Im < 0) */
  var OMEGA_TOTAL = [
    [0.5557819110474262, -0.08517234578279005],
    [0.5435163893520376, -0.25752438420640533],
    [0.5207951103789151, -0.4348189509220246],
    [0.4904585927264002, -0.616486168151215],
    [0.45795516611239634, -0.7958302435290849],
    [0.4399113942407281, -0.9701981115354754],
    [0.43963542456474514, -1.158095364329708],
    [0.441047570736349, -1.3606789958639876]
  ];

  /* C_n at t0=0 from the stage-1 N=7 fit: [Re, Im] */
  var COEFFS_N7_T0 = [
    [0.03816104699700377, 0.975432592961616],
    [3.489559916861401, -2.4765872129731736],
    [-11.345641749330944, 2.511712227071029],
    [23.092525366336762, -4.850026874684072],
    [-30.919735634058814, 13.635077692239165],
    [23.04018592031689, -19.063114440005055],
    [-8.25923584735134, 11.72434947002015],
    [1.2147304058329627, -2.626054846035305]
  ];

  /* Quadratic 220x220 in h22, stage-3 fit at t0=0 (see header) */
  var QUAD_A = [-0.0005690384072103427, 0.0021694595475540424];
  var QUAD_OMEGA_TOTAL = [1.1115638220948525, -0.1703446915655801]; /* = 2*omega220 */
  var QUAD_GAIN_STRIP = 200;            /* strip-only amplification, labelled */

  var MODES = {
    fundamental: { label: '220 only',        ns: [0],                       quad: false },
    overtones:   { label: '220+221',         ns: [0, 1],                    quad: false },
    quad:        { label: '220+221+quad',    ns: [0, 1],                    quad: true },
    full:        { label: 'full N=7',        ns: [0, 1, 2, 3, 4, 5, 6, 7],  quad: false }
  };
  var MODE_ORDER = ['fundamental', 'overtones', 'quad', 'full'];

  /* Per-mode tints for the equatorial GW ripples (and a faint equator glow
     on the body): fundamental teal, overtones rust, quad gold, full cream.
     The Fresnel limb rim itself stays amber in every mode. */
  var MODE_TINT = {
    fundamental: [0.30, 0.80, 0.88],
    overtones:   [1.00, 0.52, 0.32],
    quad:        [1.00, 0.74, 0.30],
    full:        [1.00, 0.86, 0.58]
  };

  /* Schematic remnant body: oblate spheroid semi-axes in scene units
     (total mass M = 1). Ratio RPOL/REQ ~ 0.78 is illustrative of Kerr
     oblateness only — not the true horizon embedding (see README). */
  var R_EQ = 1.78;
  var R_POL = 1.38;
  var QUAD_WOBBLE = 0.16;   /* max quadrupole deformation amplitude, ∝ Re h/ref */
  /* Shadow critical impact parameter for this remnant (chi_f = 0.692),
     b_crit ~ 3.58 M_f (audit reference value). Drawn ONLY as a faint
     dashed reference circle in the observer screen plane — straight
     rays are marched here, so no true shadow/photon ring exists in
     this rendering. In scene units (total M = 1): */
  var B_CRIT_MF = 3.58;
  var B_CRIT = B_CRIT_MF * MF;   /* ~3.41 scene units */

  function clamp(x, lo, hi) { return x < lo ? lo : (x > hi ? hi : x); }
  function smoothstep(a, b, x) {
    var s = clamp((x - a) / Math.max(b - a, 1e-9), 0, 1);
    return s * s * (3 - 2 * s);
  }
  /* Auto-orbit camera (pure functions of t; user drag offsets are added
     by the page and are 0 in still mode until dragged). */
  function azimuthBaseAt(t) { return 0.85 + 0.95 * clamp(t, 0, 1); }
  function elevationBaseAt(t) {
    return 0.42 + 0.07 * Math.sin(2 * Math.PI * clamp(t, 0, 1) - 0.4);
  }
  function resolveMode(mode, t) {
    if (mode === 'auto') return t < 0.35 ? 'quad' : (t < 0.65 ? 'fundamental' : 'full');
    return MODES[mode] ? mode : 'overtones';
  }
  /* C * exp(-i omega tM): omega = wr + i wi (wi<0) */
  function termC(C, om, tM) {
    var dec = Math.exp(om[1] * tM);
    var ph = -om[0] * tM;
    var c = Math.cos(ph), s = Math.sin(ph);
    /* (cr + i ci)(c + i s) * dec */
    return [dec * (C[0] * c - C[1] * s), dec * (C[0] * s + C[1] * c)];
  }
  function componentsAt(tMf) {
    var tM = tMf * MF;
    var out = [];
    for (var n = 0; n < 8; n++) out.push(termC(COEFFS_N7_T0[n], OMEGA_TOTAL[n], tM));
    return { byN: out, quad: termC(QUAD_A, QUAD_OMEGA_TOTAL, tM) };
  }
  function sumFor(modeKey, comp) {
    var m = MODES[modeKey], re = 0, im = 0;
    for (var i = 0; i < m.ns.length; i++) { re += comp.byN[m.ns[i]][0]; im += comp.byN[m.ns[i]][1]; }
    if (m.quad) { re += comp.quad[0]; im += comp.quad[1]; }
    return [re, im];
  }

  /* Per-mode normalisation sampled over the span (deterministic).
     yMax/reRef/hAbsRef exclude the t<2 Mf spike (see header). */
  var MODE_SCALE = {};
  (function buildScales() {
    MODE_ORDER.forEach(function (key) {
      var yMax = 0, hAbsMax = 0, reRef = 0;
      var draws221 = MODES[key].ns.indexOf(1) >= 0;
      for (var i = 0; i <= 600; i++) {
        var tMf = T_REL_MAX_MF * i / 600;
        var comp = componentsAt(tMf);
        var tot = sumFor(key, comp);
        if (tMf >= 2) {
          reRef = Math.max(reRef, Math.abs(tot[0]), Math.abs(comp.byN[0][0]));
          hAbsMax = Math.max(hAbsMax, Math.hypot(tot[0], tot[1]));
        }
        if (draws221 && tMf >= 5) yMax = Math.max(yMax, Math.abs(comp.byN[1][0]));
      }
      yMax = Math.max(yMax, reRef);
      MODE_SCALE[key] = {
        yMax: yMax * 1.15 || 1,
        reRef: reRef || 1,
        hAbsMax: hAbsMax || 1,
        draws221: draws221
      };
    });
  })();

  function segmentAt(tMf) {
    if (tMf < 8) return {
      key: 'early',
      name: 'Overtone-rich start',
      text: 'Just after the peak, overtones ring with the fundamental and mostly cancel in the total.'
    };
    if (tMf < 16) return {
      key: 'mid',
      name: 'Overtones die away',
      text: '(2,2,1) decays with &tau;<sub>221</sub> &asymp; 4.08 M<sub>f</sub>, far faster than the fundamental — by ~15 M<sub>f</sub> only one tone remains.'
    };
    return {
      key: 'late',
      name: 'Single-tone ringdown',
      text: 'Only (2,2,0) survives (&tau;<sub>220</sub> = 12.33 M<sub>f</sub>): the remnant settles to stationary Kerr.'
    };
  }

  function computeState(t, mode) {
    var tt = clamp(isFinite(t) ? t : 0, 0, 1);
    var requested = (mode === 'auto' || MODES[mode]) ? mode : 'overtones';
    var resolved = resolveMode(requested, tt);
    var tMf = T_REL_MAX_MF * tt;
    var comp = componentsAt(tMf);
    var tot = sumFor(resolved, comp);
    var sc = MODE_SCALE[resolved];
    var reOverRef = tot[0] / sc.reRef;
    var envNow = clamp(Math.hypot(tot[0], tot[1]) / sc.hAbsMax, 0, 1);
    return {
      t: tt,
      tRelMf: tMf,
      tRelM: tMf * MF,
      mode: resolved,
      modeRequested: requested,
      modeLabel: MODES[resolved].label,
      h: { re: tot[0], im: tot[1], abs: Math.hypot(tot[0], tot[1]) },
      h220: { re: comp.byN[0][0], im: comp.byN[0][1], abs: Math.hypot(comp.byN[0][0], comp.byN[0][1]) },
      h221: { re: comp.byN[1][0], im: comp.byN[1][1], abs: Math.hypot(comp.byN[1][0], comp.byN[1][1]) },
      hQuad: { re: comp.quad[0], im: comp.quad[1], abs: Math.hypot(comp.quad[0], comp.quad[1]) },
      showQuad: MODES[resolved].quad,
      quadGain: QUAD_GAIN_STRIP,
      yMax: sc.yMax,
      hAbsRef: sc.hAbsMax,
      draws221: sc.draws221,
      envelope: envNow,
      reOverRef: reOverRef,
      /* remnant modulation (schematic, follows the real fitted h):
         primary names say LIMB (the Fresnel rim at the body radius);
         the photon/shadow aliases below are kept only for backward
         compatibility with older consumers. */
      limbRadiusFactor: 1 + 0.20 * clamp(reOverRef, -1, 1),
      bodyRadiusFactor: 1 + 0.09 * clamp(reOverRef, -1, 1),
      limbBrightness: clamp(0.45 + 0.65 * envNow, 0.25, 1.15),
      photonRadiusFactor: 1 + 0.20 * clamp(reOverRef, -1, 1),
      shadowRadiusFactor: 1 + 0.09 * clamp(reOverRef, -1, 1),
      photonBrightness: clamp(0.45 + 0.65 * envNow, 0.25, 1.15),
      rippleAmplitude: envNow,
      gwPhase: -OMEGA_TOTAL[0][0] * tMf * MF,   /* phase of (2,2,0) */
      /* 3D remnant (WebGL raymarched spheroid; all pure functions of t): */
      rEq: R_EQ * (1 + 0.09 * clamp(reOverRef, -1, 1)),
      rPol: R_POL * (1 + 0.09 * clamp(reOverRef, -1, 1)),
      quadWobble: QUAD_WOBBLE * clamp(reOverRef, -1, 1),
      quadAngle: -OMEGA_TOTAL[0][0] * tMf * MF,
      rippleK: 3.4,
      ripplePhase: 2 * OMEGA_TOTAL[0][0] * tMf * MF,
      rippleTint: MODE_TINT[resolved].slice(),
      rimBrightness: clamp(0.45 + 0.65 * envNow, 0.25, 1.15),
      surfaceBrightness: 0.65 + 0.60 * envNow,
      bCrit: B_CRIT,
      bCritMf: B_CRIT_MF,
      azimuthBase: azimuthBaseAt(tt),
      elevationBase: elevationBaseAt(tt),
      camDist: 8.6,   /* chosen so the b_crit reference circle fits the frame */
      fade: Math.min(0.25 + 0.75 * smoothstep(0.0, 0.016, tt),
                     1 - smoothstep(0.982, 1.0, tt)),
      segment: segmentAt(tMf),
      tau220Mf: TAU220_MF,
      tau221Mf: TAU221_MF
    };
  }

  /* ---------------- shaders (WebGL raymarched spheroid) ---------------- */
  var VERT_SRC = [
    'attribute vec2 aPos;',
    'varying vec2 vUv;',
    'void main() {',
    '  vUv = aPos * 0.5 + 0.5;',
    '  gl_Position = vec4(aPos, 0.0, 1.0);',
    '}'
  ].join('\n');

  var FRAG_SRC = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'uniform vec2 uRes;',
    'uniform float uAzimuth;',
    'uniform float uElevation;',
    'uniform float uCamDist;',
    'uniform vec2 uShift;',      /* centre offset in uv units (aspect-scaled x): right past the title panel, up clear of the strip */
    'uniform float uReq;',       /* equatorial semi-axis (incl. limb breath) */
    'uniform float uRpol;',      /* polar semi-axis */
    'uniform float uQuad;',      /* quadrupole wobble amplitude, ~ Re h(t) (signed) */
    'uniform float uQuadAngle;', /* quadrupole axis angle = (2,2,0) GW phase */
    'uniform float uRippleK;',
    'uniform float uRipplePhase;',
    'uniform float uRippleAmp;',
    'uniform vec3 uRippleTint;', /* per-mode ripple tint */
    'uniform float uRimBright;',
    'uniform float uSurfBright;',
    'uniform float uFade;',
    'uniform float uBCritR;',    /* shadow-scale reference circle radius in uv units (0 = off) */
    'varying vec2 vUv;',
    '',
    'float hash13(vec3 p3) {',
    '  p3 = fract(p3 * 0.1031);',
    '  p3 += dot(p3, p3.zyx + 31.32);',
    '  return fract((p3.x + p3.y) * p3.z);',
    '}',
    'vec3 starLayer(vec3 dir, float scale, float thresh, float rad) {',
    '  vec3 p = dir * scale;',
    '  vec3 id = floor(p);',
    '  vec3 rnd = vec3(hash13(id), hash13(id + 19.19), hash13(id + 47.47));',
    '  vec3 pos = fract(p) - 0.5 + (rnd - 0.5) * 0.65;',
    '  float d = length(pos);',
    '  float star = smoothstep(rad, 0.0, d);',
    '  float bright = step(thresh, rnd.x) * (0.30 + 0.70 * hash13(id + 7.7));',
    '  vec3 tint = mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.90, 0.74), step(0.78, rnd.y));',
    '  return tint * star * bright;',
    '}',
    '/* dim procedural starfield (horizonsviz-style, deliberately faint and',
    '   NOT deflected: this is an opaque ray-marched body schematic) */',
    'vec3 background(vec3 dir) {',
    '  float h = dir.y * 0.5 + 0.5;',
    '  vec3 col = mix(vec3(0.006, 0.0045, 0.012), vec3(0.0015, 0.003, 0.008), h);',
    '  col += starLayer(dir, 34.0, 0.910, 0.105) * 1.15;',
    '  col += starLayer(dir, 72.0, 0.955, 0.075) * 1.25;',
    '  col += starLayer(dir, 13.0, 0.935, 0.120) * 0.80;',
    '  return col * 0.55;',
    '}',
    '/* Rotate into the quadrupole frame and un-deform: the body is elongated',
    '   along local x by (1+uQuad) and compressed along local z by (1-uQuad)',
    '   (volume-preserving to first order). uQuad flips sign with Re h(t), so',
    '   the equatorial ellipse flips axis each half (2,2,0) cycle — the',
    '   visible 3D ringing. */',
    'vec3 deformPoint(vec3 p) {',
    '  float c = cos(-uQuadAngle), s = sin(-uQuadAngle);',
    '  vec3 r = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z);',
    '  return vec3(r.x / (1.0 + uQuad), r.y, r.z / (1.0 - uQuad));',
    '}',
    'float scene(vec3 p) {',
    '  vec3 d = deformPoint(p);',
    '  vec3 e = vec3(d.x / uReq, d.y / uRpol, d.z / uReq);',
    '  float l = length(e);',
    '  /* (l-1)*uRpol underestimates the true distance (uRpol is the smallest',
    '     semi-axis), safe for sphere tracing; extra divisor covers the',
    '     deformation Jacobian. */',
    '  return (l - 1.0) * uRpol / (1.0 + 1.5 * abs(uQuad));',
    '}',
    'vec3 calcNormal(vec3 p) {',
    '  vec2 k = vec2(1.0, -1.0);',
    '  float e = 0.0025;',
    '  return normalize(',
    '    k.xyy * scene(p + k.xyy * e) +',
    '    k.yyx * scene(p + k.yyx * e) +',
    '    k.yxy * scene(p + k.yxy * e) +',
    '    k.xxx * scene(p + k.xxx * e));',
    '}',
    'float gridLine(float coord, float wInner, float wOuter) {',
    '  float f = fract(coord);',
    '  float d = min(f, 1.0 - f);',
    '  return smoothstep(wOuter, wInner, d);',
    '}',
    '',
    'void main() {',
    '  vec2 uv = vUv * 2.0 - 1.0;',
    '  float aspect = uRes.x / max(uRes.y, 1.0);',
    '  uv.x *= aspect;',
    '  uv.x -= uShift.x;',
    '  uv.y -= uShift.y;',
    '  float ce = cos(uElevation);',
    '  float se = sin(uElevation);',
    '  float ca = cos(uAzimuth);',
    '  float sa = sin(uAzimuth);',
    '  vec3 camPos = uCamDist * vec3(ce * ca, se, ce * sa);',
    '  vec3 forward = -normalize(camPos);',
    '  vec3 right = normalize(cross(forward, vec3(0.0, 1.0, 0.0)));',
    '  vec3 upCam = cross(right, forward);',
    '  float focal = 1.75;',
    '  vec3 rd = normalize(forward * focal + right * uv.x + upCam * uv.y);',
    '',
    '  /* sphere-trace the oblate spheroid SDF */',
    '  vec3 p = camPos;',
    '  float tN = 0.0;',
    '  float tHit = 1e9;',
    '  float minD = 1e9;',
    '  bool hit = false;',
    '  for (int i = 0; i < 110; i++) {',
    '    float d = scene(p);',
    '    minD = min(minD, d);',
    '    if (d < 0.0012 + 0.0008 * tN) { hit = true; tHit = tN; break; }',
    '    float step = clamp(d * 0.9, 0.02, 2.0);',
    '    tN += step;',
    '    p = camPos + rd * tN;',
    '    if (tN > 40.0) break;',
    '  }',
    '',
    '  vec3 col;',
    '  if (!hit) {',
    '    col = background(rd);',
    '    /* faint amber halo where the ray grazed the body (limb glow) */',
    '    float halo = exp(-pow(max(minD, 0.0) / 0.11, 2.0));',
    '    col += vec3(1.0, 0.62, 0.28) * halo * 0.08 * uRimBright;',
    '  } else {',
    '    vec3 hitP = p;',
    '    vec3 N = calcNormal(hitP);',
    '    vec3 V = normalize(camPos - hitP);',
    '    vec3 L = normalize(vec3(-0.45, 0.75, 0.55));',
    '    float diff = max(dot(N, L), 0.0);',
    '    float ndv = max(dot(N, V), 0.0);',
    '    float fres = pow(1.0 - ndv, 3.0);',
    '    float fresSharp = pow(1.0 - ndv, 6.0);',
    '    /* near-black body; surface brightness follows |h(t)| (uSurfBright) */',
    '    col = vec3(0.003, 0.004, 0.006)',
    '        + diff * vec3(0.008, 0.011, 0.016) * uSurfBright;',
    '    /* latitude/longitude grid in the deformed local frame, so the',
    '       lines stretch with the quadrupole wobble instead of clinging',
    '       to the undeformed spheroid */',
    '    vec3 dp = deformPoint(hitP);',
    '    vec3 ld = normalize(vec3(dp.x / uReq, dp.y / uRpol, dp.z / uReq) + vec3(1e-5));',
    '    float lon = atan(ld.z, ld.x);',
    '    float lonLine = gridLine(lon / 6.2831853 * 12.0, 0.008, 0.055)',
    '                  * (0.45 + 0.55 * (1.0 - abs(ld.y)));',
    '    float latCoord = asin(clamp(ld.y, -1.0, 1.0)) / 0.5235988;',
    '    float latLine = gridLine(latCoord, 0.010, 0.070);',
    '    float equator = smoothstep(0.10, 0.02, abs(ld.y));',
    '    float grid = max(max(lonLine, latLine) * 0.85, equator * 0.55);',
    '    col += vec3(0.36, 0.55, 0.85) * grid * (0.05 + 0.14 * diff + 0.08 * fres);',
    '    /* mode-tinted equator glow where the ripples are emitted */',
    '    col += uRippleTint * equator * uRippleAmp * 0.05;',
    '    /* amber Fresnel limb rim (at the BODY radius — not a photon ring),',
    '       (spin schematic: surface velocity Omega x r about +y) */',
    '    vec3 vel = vec3(0.0);',
    '    float hl = length(hitP.xz);',
    '    if (hl > 0.001) { vel = vec3(-hitP.z, 0.0, hitP.x) / hl; }',
    '    float approach = 0.5 + 0.5 * clamp(dot(vel, V) * 1.4, -1.0, 1.0);',
    '    float rimSide = 0.72 + 0.50 * approach;',
    '    col += vec3(1.0, 0.55, 0.22) * fres * 0.55 * uRimBright * rimSide;',
    '    col += vec3(1.0, 0.72, 0.42) * fresSharp * 1.05 * uRimBright * rimSide;',
    '  }',
    '',
    '  /* Expanding GW ripple rings in the equatorial plane: analytic plane',
    '     crossing of the (straight) ray, quadrupole-weighted, tinted by',
    '     the selected mode, strength following |h(t)|. Only crossings',
    '     outside the body count; the front arc passes in front of the',
    '     lower face like a physical equatorial ring. */',
    '  if (uRippleAmp > 0.01 && abs(rd.y) > 0.0001) {',
    '    float tp = -camPos.y / rd.y;',
    '    if (tp > 0.0 && (!hit || tp < tHit + 0.5)) {',
    '      vec3 hp = camPos + rd * tp;',
    '      float rho = length(hp.xz);',
    '      if (rho > uReq * 1.06 && rho < 8.5 && scene(hp) > 0.03) {',
    '        float th = atan(hp.z, hp.x);',
    '        float quadw = 0.62 + 0.38 * cos(2.0 * (th - uQuadAngle));',
    '        float wave = sin(uRippleK * rho - uRipplePhase);',
    '        /* thin crests only (pow 8): GW ripples, NOT a disk — keep them',
    '           faint and narrow so they never read as matter rings */',
    '        float line = pow(max(wave, 0.0), 12.0);',
    '        float decay = exp(-(rho - uReq) * 0.70)',
    '                    * smoothstep(uReq * 1.06, uReq * 1.9, rho);',
    '        col += uRippleTint * line * quadw * decay * uRippleAmp * 0.22;',
    '      }',
    '    }',
    '  }',
    '',
    '  /* Shadow-scale REFERENCE circle at b_crit ~ 3.58 M_f in the observer',
    '     screen plane (uv offset from remnant centre): faint dashed grey-blue,',
    '     for scale comparison ONLY — straight rays, no shadow is formed. */',
    '  if (uBCritR > 0.01 && uBCritR < 1.8) {',
    '    float ruv = length(uv);',
    '    float ang = atan(uv.y, uv.x);',
    '    float dash = step(0.45, fract(ang / 6.2831853 * 18.0));',
    '    float dring = exp(-pow((ruv - uBCritR) / 0.005, 2.0));',
    '    col += vec3(0.55, 0.66, 0.88) * dring * dash * 0.28;',
    '  }',
    '',
    '  float vig = 1.0 - 0.45 * dot(vUv - 0.5, vUv - 0.5);',
    '  col *= clamp(vig, 0.65, 1.0);',
    '  col = max(col, vec3(0.0));',
    '  col = 1.0 - exp(-col * 1.15);',
    '  col = pow(col, vec3(0.4545));',
    '  col *= uFade;',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  /* ---------------- WebGL renderer ---------------- */
  function createWebGLRenderer(canvas) {
    var gl = null;
    try {
      gl = canvas.getContext('webgl', {
        alpha: false, antialias: false, depth: false, stencil: false,
        powerPreference: 'high-performance'
      });
    } catch (e) { gl = null; }
    if (!gl) return null;
    var lost = false, program = null, buffer = null, U = null;
    function compile(type, src) {
      var sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    }
    function setup() {
      var vs = compile(gl.VERTEX_SHADER, VERT_SRC);
      var fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
      if (!vs || !fs) {
        if (vs) gl.deleteShader(vs);
        if (fs) gl.deleteShader(fs);
        return false;
      }
      program = gl.createProgram();
      if (!program) { gl.deleteShader(vs); gl.deleteShader(fs); return false; }
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        gl.deleteProgram(program);
        program = null;
        return false;
      }
      buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      U = {};
      var names = ['uRes', 'uAzimuth', 'uElevation', 'uCamDist', 'uShift',
        'uReq', 'uRpol', 'uQuad', 'uQuadAngle', 'uRippleK', 'uRipplePhase',
        'uRippleAmp', 'uRippleTint', 'uRimBright', 'uSurfBright', 'uFade', 'uBCritR'];
      for (var i = 0; i < names.length; i++) {
        U[names[i]] = gl.getUniformLocation(program, names[i]);
      }
      U.aPos = gl.getAttribLocation(program, 'aPos');
      return true;
    }
    canvas.addEventListener('webglcontextlost', function (e) {
      e.preventDefault();
      lost = true;
    });
    canvas.addEventListener('webglcontextrestored', function () {
      lost = false;
      setup();
    });
    if (!setup()) return null;
    return {
      isGL: true,
      draw: function (st, view) {
        if (lost || !program) return;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.enableVertexAttribArray(U.aPos);
        gl.vertexAttribPointer(U.aPos, 2, gl.FLOAT, false, 0, 0);
        gl.uniform2f(U.uRes, canvas.width, canvas.height);
        gl.uniform1f(U.uAzimuth, view.azimuth);
        gl.uniform1f(U.uElevation, view.elevation);
        gl.uniform1f(U.uCamDist, view.camDist);
        gl.uniform2f(U.uShift, view.shiftX, view.shiftY);
        gl.uniform1f(U.uReq, st.rEq);
        gl.uniform1f(U.uRpol, st.rPol);
        gl.uniform1f(U.uQuad, st.quadWobble);
        gl.uniform1f(U.uQuadAngle, st.quadAngle);
        gl.uniform1f(U.uRippleK, st.rippleK);
        gl.uniform1f(U.uRipplePhase, st.ripplePhase);
        gl.uniform1f(U.uRippleAmp, st.rippleAmplitude);
        gl.uniform3f(U.uRippleTint, st.rippleTint[0], st.rippleTint[1], st.rippleTint[2]);
        gl.uniform1f(U.uRimBright, st.rimBrightness);
        gl.uniform1f(U.uSurfBright, st.surfaceBrightness);
        gl.uniform1f(U.uFade, st.fade);
        gl.uniform1f(U.uBCritR, view.bcR || 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.disableVertexAttribArray(U.aPos);
      }
    };
  }

  /* ---------------- 2D fallback renderer (main canvas scene only;
     the waveform strip is drawn separately in both paths) ---------------- */
  function create2DRenderer(canvas) {
    var ctx = null;
    try { ctx = canvas.getContext('2d'); } catch (e) { ctx = null; }
    if (!ctx) return null;
    var seed = 987654321;
    function rnd() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    var stars = [], i;
    for (i = 0; i < 200; i++) {
      stars.push({ x: rnd(), y: rnd(), r: 0.5 + rnd() * 1.3, warm: rnd() > 0.75 });
    }
    return {
      isGL: false,
      draw: function (st, view) {
        var W = canvas.width, H = canvas.height;
        if (!W || !H) return;
        var stripPx = H * (view.stripFrac || 0);
        var sceneH = Math.max(10, H - stripPx);
        var S = Math.min(W, sceneH);
        var cx = W * (view.cxFrac || 0.5), cy = H * (1 - (view.shiftY || 0.26)) / 2;
        var az = view.azimuth, el = view.elevation;
        var camDist = view.camDist;
        var right = { x: Math.cos(az), y: 0, z: -Math.sin(az) };
        var pfwd = { x: Math.sin(az), y: 0, z: Math.cos(az) };
        var toCam = {
          x: Math.cos(el) * Math.cos(az), y: Math.sin(el),
          z: Math.cos(el) * Math.sin(az)
        };
        var upW = { x: pfwd.x * Math.sin(el), y: Math.cos(el), z: pfwd.z * Math.sin(el) };
        var scale0 = (S * 0.92) / Math.max(camDist, 1);
        function project(p) {
          var xr = p.x * right.x + p.y * right.y + p.z * right.z;
          var xp = p.x * pfwd.x + p.y * pfwd.y + p.z * pfwd.z;
          var toward = p.x * toCam.x + p.y * toCam.y + p.z * toCam.z;
          var persp = camDist / Math.max(camDist - toward, 1);
          return {
            x: cx + xr * scale0 * persp,
            y: cy - (xp * Math.sin(el) + p.y * Math.cos(el)) * scale0 * persp,
            persp: persp
          };
        }
        function strokePts(pts, style, width) {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (var j = 1; j < pts.length; j++) ctx.lineTo(pts[j].x, pts[j].y);
          ctx.lineWidth = Math.max(1, width);
          ctx.strokeStyle = style;
          ctx.stroke();
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.shadowBlur = 0;
        var bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#060b18');
        bg.addColorStop(0.5, '#0a1120');
        bg.addColorStop(1, '#04060d');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);
        for (var s = 0; s < stars.length; s++) {
          var stt = stars[s];
          ctx.fillStyle = stt.warm
            ? 'rgba(255,232,200,0.55)'
            : 'rgba(195,220,255,0.55)';
          ctx.beginPath();
          ctx.arc(stt.x * W, stt.y * sceneH, stt.r * (S / 900 + 0.4) + 0.4, 0, 6.2832);
          ctx.fill();
        }
        /* GW ripple rings in the equatorial plane, mode-tinted */
        var tint = st.rippleTint;
        var tintCss = Math.round(tint[0] * 255) + ',' + Math.round(tint[1] * 255) + ',' + Math.round(tint[2] * 255);
        if (st.rippleAmplitude > 0.01) {
          var NRINGS = 12;
          var cycle = (st.tRelMf / 5.5) % 1;
          for (var j = 0; j < NRINGS; j++) {
            var prog = ((j + cycle) / NRINGS + 1) % 1;
            var rr = st.rEq * 1.15 + prog * 9.5;
            var fade = Math.pow(1 - prog, 1.6) * st.rippleAmplitude * 0.5;
            if (fade < 0.01) continue;
            var pts = [];
            for (var k = 0; k <= 56; k++) {
              var a = (k / 56) * Math.PI * 2;
              pts.push(project({ x: rr * Math.cos(a), y: 0, z: rr * Math.sin(a) }));
            }
            strokePts(pts, 'rgba(' + tintCss + ',' + fade.toFixed(3) + ')', Math.max(1, S * 0.0035));
          }
        }
        /* Silhouette ellipse of the tri-axial spheroid (quadrupole-deformed
           equatorial axes + polar axis), eigen-decomposed like the
           horizonsviz fallback; with quadWobble = 0 it is the plain
           oblate spheroid silhouette. */
        var ca = Math.cos(st.quadAngle), sa2 = Math.sin(st.quadAngle);
        var axes = [
          { v: { x: ca, y: 0, z: -sa2 }, semi: st.rEq * (1 + st.quadWobble) },
          { v: { x: sa2, y: 0, z: ca }, semi: st.rEq * (1 - st.quadWobble) },
          { v: { x: 0, y: 1, z: 0 }, semi: st.rPol }
        ];
        var qxx = 0, qyy = 0, qxy = 0, ai;
        for (ai = 0; ai < axes.length; ai++) {
          var ax = axes[ai].v;
          var px = ax.x * right.x + ax.y * right.y + ax.z * right.z;
          var py = -(ax.x * upW.x + ax.y * upW.y + ax.z * upW.z);
          var w2 = axes[ai].semi * axes[ai].semi;
          qxx += w2 * px * px; qyy += w2 * py * py; qxy += w2 * px * py;
        }
        var avg = 0.5 * (qxx + qyy);
        var disc = Math.sqrt(Math.max(0, 0.25 * (qxx - qyy) * (qxx - qyy) + qxy * qxy));
        var lamMax = Math.max(0, avg + disc), lamMin = Math.max(0, avg - disc);
        var semiMajor = Math.sqrt(lamMax) * scale0;
        var semiMinor = Math.sqrt(lamMin) * scale0;
        var v1x = lamMax - qyy, v1y = qxy, v2x = qxy, v2y = lamMax - qxx;
        var evx = (v1x * v1x + v1y * v1y >= v2x * v2x + v2y * v2y) ? v1x : v2x;
        var evy = (v1x * v1x + v1y * v1y >= v2x * v2x + v2y * v2y) ? v1y : v2y;
        var rot = (evx === 0 && evy === 0) ? 0 : Math.atan2(evy, evx);
        var pc = project({ x: 0, y: 0, z: 0 });
        if (semiMajor > 1) {
          /* faint halo just outside the rim */
          ctx.save();
          ctx.translate(pc.x, pc.y);
          ctx.rotate(rot);
          ctx.beginPath();
          ctx.ellipse(0, 0, semiMajor * 1.12, semiMinor * 1.12, 0, 0, 6.2832);
          ctx.lineWidth = Math.max(1.5, S * 0.012);
          ctx.strokeStyle = 'rgba(255,179,92,' + (0.20 * st.rimBrightness).toFixed(3) + ')';
          ctx.stroke();
          /* body + grid, clipped to the silhouette */
          ctx.beginPath();
          ctx.ellipse(0, 0, semiMajor, semiMinor, 0, 0, 6.2832);
          ctx.clip();
          var bodyG = ctx.createRadialGradient(-semiMajor * 0.3, -semiMinor * 0.4, semiMinor * 0.2, 0, 0, semiMajor * 1.1);
          bodyG.addColorStop(0, '#101623');
          bodyG.addColorStop(0.7, '#04060b');
          bodyG.addColorStop(1, '#020308');
          ctx.fillStyle = bodyG;
          ctx.fillRect(-semiMajor, -semiMinor, semiMajor * 2, semiMinor * 2);
          ctx.strokeStyle = 'rgba(140,180,255,0.30)';
          ctx.lineWidth = Math.max(1, S * 0.0025);
          var fr;
          for (fr = -0.75; fr <= 0.75; fr += 0.25) {
            ctx.beginPath();
            ctx.ellipse(0, fr * semiMinor, semiMajor * Math.sqrt(Math.max(0, 1 - fr * fr)),
              semiMinor * 0.22, 0, 0, 6.2832);
            ctx.stroke();
          }
          for (fr = -0.75; fr <= 0.75; fr += 0.25) {
            ctx.beginPath();
            ctx.ellipse(fr * semiMajor, 0, semiMajor * 0.22,
              semiMinor * Math.sqrt(Math.max(0, 1 - fr * fr)), 0, 0, 6.2832);
            ctx.stroke();
          }
          ctx.strokeStyle = 'rgba(' + tintCss + ',0.45)';
          ctx.beginPath();
          ctx.moveTo(-semiMajor, 0);
          ctx.lineTo(semiMajor, 0);
          ctx.stroke();
          ctx.restore();
          /* amber Fresnel limb rim (at the body radius — not a photon ring) */
          ctx.save();
          ctx.translate(pc.x, pc.y);
          ctx.rotate(rot);
          ctx.beginPath();
          ctx.ellipse(0, 0, semiMajor, semiMinor, 0, 0, 6.2832);
          ctx.lineWidth = Math.max(1.4, S * 0.006 * (0.6 + 0.6 * st.rimBrightness));
          ctx.strokeStyle = 'rgba(255,179,92,' + clamp(0.85 * st.rimBrightness, 0.15, 0.98).toFixed(3) + ')';
          ctx.shadowBlur = S * 0.02;
          ctx.shadowColor = 'rgba(255,180,92,0.9)';
          ctx.stroke();
          ctx.restore();
          ctx.shadowBlur = 0;
          ctx.fillStyle = 'rgba(232,238,252,0.92)';
          ctx.font = '600 ' + Math.max(11, S * 0.018) + 'px "Segoe UI", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('Mf = 0.952M · χf = 0.692 · BBH:0305 remnant', pc.x, pc.y + semiMinor + Math.max(18, S * 0.035));
        }
        /* shadow-scale reference circle at b_crit (same uv radius as the
           WebGL path; labelled by the scene-labels overlay) */
        if (view.bcR > 0.01 && view.bcR < 1.8) {
          ctx.save();
          ctx.setLineDash([Math.max(4, S * 0.012), Math.max(4, S * 0.012)]);
          ctx.beginPath();
          ctx.arc(cx, cy, view.bcR * H / 2, 0, 6.2832);
          ctx.lineWidth = Math.max(1, S * 0.003);
          ctx.strokeStyle = 'rgba(140,168,224,0.55)';
          ctx.stroke();
          ctx.restore();
        }
        if (st.fade < 0.999) {
          ctx.fillStyle = 'rgba(2,4,10,' + (1 - st.fade).toFixed(3) + ')';
          ctx.fillRect(0, 0, W, H);
        }
      }
    };
  }

  /* ---------------- page wiring ---------------- */
  function init() {
    var canvas = document.getElementById('ringdown-canvas');
    if (!canvas) return;
    var stripCanvas = document.getElementById('ringdown-strip');
    var sctx = null;
    try { sctx = stripCanvas ? stripCanvas.getContext('2d') : null; } catch (e) { sctx = null; }
    var labelCanvas = document.getElementById('ringdown-scene-labels');
    var lctx = null;
    try { lctx = labelCanvas ? labelCanvas.getContext('2d') : null; } catch (e) { lctx = null; }
    var glMsg = document.getElementById('ringdown-gl-msg');
    var scrub = document.getElementById('ringdown-scrub');
    var playBtn = document.getElementById('ringdown-playpause');
    var speedSel = document.getElementById('ringdown-speed');
    var readoutEl = document.getElementById('ringdown-readout');
    var stageNameEl = document.getElementById('ringdown-stage-name');
    var stageTextEl = document.getElementById('ringdown-stage-text');
    var modeBtns = document.querySelectorAll('.ringdown-mode-btn');

    var params = null;
    try { params = new URLSearchParams(window.location.search || ''); } catch (e) { params = null; }
    function param(n) { if (!params) return null; try { return params.get(n); } catch (e) { return null; } }
    var tParam = param('t');
    var hasT = tParam !== null && isFinite(parseFloat(tParam));
    var stillMode = param('still') === '1';
    var modeParam = param('mode');
    var reduced = false;
    try {
      reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) { reduced = false; }

    var state = {
      t: hasT ? clamp(parseFloat(tParam), 0, 1) : (reduced ? 0.35 : 0),
      speed: 1,
      paused: stillMode || reduced,
      modeRequested: (modeParam === 'auto' || MODES[modeParam]) ? modeParam : 'overtones'
    };

    /* user camera offsets (drag / wheel), added to the pure-function-of-t
       auto-orbit base view; both zero until the user acts */
    var azOffset = 0, elOffset = 0, zoomFactor = 1;
    function viewFor(st) {
      var cw = canvas.clientWidth || canvas.width || 1280;
      var ch = canvas.clientHeight || canvas.height || 720;
      var aspect = ch > 0 ? cw / ch : 1.6;
      var extra = aspect < 0.8 ? 1.35 : (aspect < 1.1 ? 1.15 : 1.0);
      var stripH = stripCanvas ? (stripCanvas.clientHeight || 0) : 0;
      var stripFrac = clamp(stripH / Math.max(ch, 1), 0, 0.45);
      var cxFrac = aspect > 1.15 ? 0.62 : 0.5;
      var camD = st.camDist * extra * zoomFactor;
      return {
        azimuth: st.azimuthBase + azOffset,
        elevation: clamp(st.elevationBase + elOffset, -1.25, 1.25),
        camDist: camD,
        /* uv radius of the b_crit reference circle: focal * B / camDist
           (focal = 1.75 in the shader; straight-ray scale reference) */
        bcR: 1.75 * st.bCrit / Math.max(camD, 0.1),
        shiftX: (2 * cxFrac - 1) * aspect,
        shiftY: stripFrac + 0.02,
        cxFrac: cxFrac,
        stripFrac: stripFrac
      };
    }

    var renderer = null;
    try { renderer = createWebGLRenderer(canvas); } catch (e) { renderer = null; }
    if (!renderer) {
      try { renderer = create2DRenderer(canvas); } catch (e) { renderer = null; }
    }
    try { canvas.dataset.renderer = renderer ? (renderer.isGL ? 'webgl' : '2d') : 'none'; } catch (e) { /* ignore */ }
    if (!renderer && glMsg) {
      glMsg.hidden = false;
    }

    var renderScale = 1.0;
    function fitCanvas() {
      var w = canvas.clientWidth || 0;
      var h = canvas.clientHeight || 0;
      if (!w && canvas.parentElement) w = canvas.parentElement.clientWidth || 0;
      if (!h && canvas.parentElement) h = canvas.parentElement.clientHeight || 0;
      if (!w) w = window.innerWidth || 1280;
      if (!h) h = window.innerHeight || 720;
      var dpr = Math.min(window.devicePixelRatio || 1, 2) * renderScale;
      var W = Math.max(2, Math.round(w * dpr));
      var H = Math.max(2, Math.round(h * dpr));
      if (W !== canvas.width || H !== canvas.height) {
        canvas.width = W;
        canvas.height = H;
      }
      return { w: w, h: h, dpr: dpr };
    }
    function fitStrip() {
      if (!stripCanvas) return { w: 0, h: 0, dpr: 1 };
      var w = stripCanvas.clientWidth || 0;
      var h = stripCanvas.clientHeight || 0;
      if (!w && stripCanvas.parentElement) w = stripCanvas.parentElement.clientWidth || 0;
      if (!w) w = window.innerWidth || 1280;
      if (!h) h = 140;
      var dpr = Math.min(window.devicePixelRatio || 1, 2) * renderScale;
      var W = Math.max(2, Math.round(w * dpr));
      var H = Math.max(2, Math.round(h * dpr));
      if (stripCanvas.width !== W || stripCanvas.height !== H) {
        stripCanvas.width = W;
        stripCanvas.height = H;
      }
      return { w: w, h: h, dpr: dpr };
    }
    function fitLabels() {
      if (!labelCanvas) return { w: 0, h: 0, dpr: 1 };
      var w = labelCanvas.clientWidth || 0;
      var h = labelCanvas.clientHeight || 0;
      if (!w && labelCanvas.parentElement) w = labelCanvas.parentElement.clientWidth || 0;
      if (!h && labelCanvas.parentElement) h = labelCanvas.parentElement.clientHeight || 0;
      if (!w) w = window.innerWidth || 1280;
      if (!h) h = window.innerHeight || 720;
      var dpr = Math.min(window.devicePixelRatio || 1, 2) * renderScale;
      var W = Math.max(2, Math.round(w * dpr));
      var H = Math.max(2, Math.round(h * dpr));
      if (labelCanvas.width !== W || labelCanvas.height !== H) {
        labelCanvas.width = W;
        labelCanvas.height = H;
      }
      return { w: w, h: h, dpr: dpr };
    }

    /* Scene annotation overlay: labels the dashed b_crit reference circle
       at its bottom arc (inside the circle, clear of the strip). */
    function drawSceneLabels(st, view) {
      if (!lctx || !labelCanvas) return;
      var dims = fitLabels();
      var W = dims.w, H = dims.h;
      if (!W || !H) return;
      lctx.setTransform(dims.dpr, 0, 0, dims.dpr, 0, 0);
      lctx.clearRect(0, 0, W, H);
      if (!view.bcR || view.bcR < 0.05 || view.bcR > 1.8) return;
      var cx = W * view.cxFrac;
      var cy = H * (1 - view.shiftY) / 2;
      var rPx = view.bcR * H / 2;
      var text = 'shadow scale b_crit≈3.58M_f (reference only — straight rays)';
      lctx.font = '600 12.5px "Segoe UI", system-ui, sans-serif';
      var tw = lctx.measureText(text).width;
      var tx = clamp(cx, tw / 2 + 8, Math.max(tw / 2 + 8, W - tw / 2 - 8));
      var ty = cy + rPx - 10;
      if (ty < 16) ty = 16;
      lctx.fillStyle = 'rgba(8,14,28,0.68)';
      lctx.fillRect(tx - tw / 2 - 8, ty - 15, tw + 16, 21);
      lctx.fillStyle = 'rgba(178,198,235,0.92)';
      lctx.textAlign = 'center';
      lctx.fillText(text, tx, ty);
    }

    /* ---------------- waveform strip (2D overlay canvas) ---------------- */
    function stripCurve(st, kind, x0, x1, yMid, yHalf) {
      var N = 420;
      sctx.beginPath();
      for (var i = 0; i <= N; i++) {
        var tMf = T_REL_MAX_MF * i / N;
        var comp = componentsAt(tMf);
        var v;
        if (kind === 'total') v = sumFor(st.mode, comp)[0];
        else if (kind === '220') v = comp.byN[0][0];
        else if (kind === '221') v = comp.byN[1][0];
        else v = comp.quad[0] * QUAD_GAIN_STRIP;
        var x = x0 + (x1 - x0) * i / N;
        var y = yMid - clamp(v / st.yMax, -1.08, 1.08) * yHalf;
        if (i === 0) sctx.moveTo(x, y); else sctx.lineTo(x, y);
      }
      sctx.stroke();
    }

    function drawStrip(st) {
      if (!sctx || !stripCanvas) return;
      var dims = fitStrip();
      var W = dims.w, H = dims.h;
      if (!W || !H) return;
      sctx.setTransform(dims.dpr, 0, 0, dims.dpr, 0, 0);
      sctx.clearRect(0, 0, W, H);
      var x0 = 58, x1 = W - 52;
      var top = 10, bottom = H - 30;
      if (bottom - top < 40) { top = 8; bottom = H - 24; }
      var yMid = (top + bottom) / 2, yHalf = (bottom - top) / 2 - 6;
      sctx.fillStyle = 'rgba(8,14,28,0.72)';
      sctx.fillRect(0, 0, W, H);
      sctx.strokeStyle = 'rgba(140,180,255,0.25)'; sctx.lineWidth = 1;
      sctx.beginPath(); sctx.moveTo(0, 0); sctx.lineTo(W, 0); sctx.stroke();

      /* zero line + y tick */
      sctx.strokeStyle = 'rgba(169,184,216,0.45)';
      sctx.beginPath(); sctx.moveTo(x0, yMid); sctx.lineTo(x1, yMid); sctx.stroke();
      sctx.fillStyle = '#a9b8d8'; sctx.font = '12px "Segoe UI", system-ui, sans-serif'; sctx.textAlign = 'right';
      sctx.fillText('+' + st.yMax.toFixed(2), x0 - 6, top + 14);
      sctx.fillText('Re h', x0 - 6, yMid + 4);

      /* tau220 marker */
      var xTau = x0 + (x1 - x0) * (TAU220_MF / T_REL_MAX_MF);
      sctx.strokeStyle = 'rgba(255,255,255,0.55)'; sctx.setLineDash([4, 4]);
      sctx.beginPath(); sctx.moveTo(xTau, top); sctx.lineTo(xTau, bottom); sctx.stroke();
      sctx.setLineDash([]);
      sctx.fillStyle = '#e8eefc'; sctx.textAlign = 'left';
      sctx.fillText('τ220 = 12.33 Mf', xTau + 5, top + 14);

      /* x ticks every 5 Mf */
      sctx.fillStyle = '#a9b8d8'; sctx.textAlign = 'center';
      for (var tm = 0; tm <= 30; tm += 5) {
        var x = x0 + (x1 - x0) * tm / T_REL_MAX_MF;
        sctx.fillText(String(tm), x, H - 12);
      }
      sctx.textAlign = 'right';
      sctx.fillText('t / Mf', W - 8, H - 12);

      /* curves — components not in the summed mode are not drawn */
      if (st.draws221) {
        sctx.lineWidth = 1.6; sctx.setLineDash([6, 4]);
        sctx.strokeStyle = '#e08a5a'; stripCurve(st, '221', x0, x1, yMid, yHalf);
        sctx.setLineDash([]);
      }
      sctx.strokeStyle = '#3ec6d8'; sctx.lineWidth = 3.2; stripCurve(st, '220', x0, x1, yMid, yHalf);
      if (st.showQuad) {
        sctx.strokeStyle = '#f2c14e'; sctx.lineWidth = 1.8; sctx.setLineDash([5, 4]);
        stripCurve(st, 'quad', x0, x1, yMid, yHalf); sctx.setLineDash([]);
      }
      sctx.strokeStyle = '#f5efdd'; sctx.lineWidth = 2.0; stripCurve(st, 'total', x0, x1, yMid, yHalf);

      /* legend (short labels, large enough to survive GIF downscaling) */
      var lx = x0 + 8, ly = top + 16;
      var legH = st.showQuad ? 64 : (st.draws221 ? 46 : 28);
      sctx.fillStyle = 'rgba(8,14,28,0.78)';
      sctx.fillRect(lx - 6, ly - 14, 138, legH);
      sctx.font = '600 14px "Segoe UI", system-ui, sans-serif'; sctx.textAlign = 'left';
      function legend(label, colour, y) {
        sctx.strokeStyle = colour; sctx.lineWidth = 3;
        sctx.beginPath(); sctx.moveTo(lx, y - 4); sctx.lineTo(lx + 20, y - 4); sctx.stroke();
        sctx.fillStyle = '#e8eefc'; sctx.fillText(label, lx + 26, y);
      }
      legend('total', '#f5efdd', ly);
      legend('(2,2,0)', '#3ec6d8', ly + 18);
      if (st.draws221) legend('(2,2,1)', '#e08a5a', ly + 36);
      if (st.showQuad) legend('quad×200', '#f2c14e', ly + 54);

      /* mode label (+ clipping note), top right of strip */
      sctx.fillStyle = '#ffd28a'; sctx.textAlign = 'right';
      sctx.font = '600 14px "Segoe UI", system-ui, sans-serif';
      sctx.fillText(st.modeLabel, x1 - 4, top + 16);
      if (st.draws221) {
        sctx.fillStyle = '#a9b8d8';
        sctx.font = '11px "Segoe UI", system-ui, sans-serif';
        sctx.fillText('scale from t≥2Mf — early spike clipped', x1 - 4, top + 32);
      }

      /* playhead synced to the remnant modulation */
      var px = x0 + (x1 - x0) * st.t;
      sctx.strokeStyle = '#ffb35c'; sctx.lineWidth = 2;
      sctx.beginPath(); sctx.moveTo(px, top); sctx.lineTo(px, bottom); sctx.stroke();
      var compNow = componentsAt(st.tRelMf);
      var totNow = sumFor(st.mode, compNow)[0];
      var py = yMid - clamp(totNow / st.yMax, -1, 1) * yHalf;
      sctx.fillStyle = '#ffb35c';
      sctx.beginPath(); sctx.moveTo(px - 6, top); sctx.lineTo(px + 6, top); sctx.lineTo(px, top + 9); sctx.closePath(); sctx.fill();
      sctx.beginPath(); sctx.arc(px, py, 4.5, 0, Math.PI * 2); sctx.fill();
    }

    var lastUiKey = '';
    function updateUI(st) {
      if (scrub && document.activeElement !== scrub) scrub.value = String(Math.round(st.t * 1000));
      var key = st.mode + '|' + st.segment.key;
      if (key !== lastUiKey) {
        lastUiKey = key;
        if (stageNameEl) stageNameEl.textContent = st.segment.name + ' — ' + st.modeLabel;
        if (stageTextEl) stageTextEl.innerHTML = st.segment.text;
      }
      for (var i = 0; i < modeBtns.length; i++) {
        var on = modeBtns[i].getAttribute('data-mode') === st.mode;
        modeBtns[i].classList.toggle('is-active', on);
        modeBtns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      if (readoutEl) {
        readoutEl.innerHTML = 't/M<sub>f</sub> = ' + st.tRelMf.toFixed(1) + ' / 30 · |h| = ' +
          st.h.abs.toFixed(3) + ' · 0.8 s per M<sub>f</sub> at 1× (24 s loop)';
      }
      try { window.__RDVIZ_STATS__ = { playing: (!state.paused && !stillMode), t: st.t, mode: st.mode, modeRequested: st.modeRequested, tRelMf: st.tRelMf }; } catch (e) { /* ignore */ }
      try { canvas.dataset.t = st.t.toFixed(4); canvas.dataset.mode = st.mode; } catch (e) { /* ignore */ }
    }

    function draw() {
      var st = computeState(state.t, state.modeRequested);
      fitCanvas();
      fitStrip();
      var view = viewFor(st);
      if (renderer) {
        try { renderer.draw(st, view); } catch (e) { /* never throw in frame */ }
      }
      try { drawSceneLabels(st, view); } catch (e) { /* never throw in frame */ }
      try { drawStrip(st); } catch (e) { /* never throw in frame */ }
      updateUI(st);
    }

    var rafId = 0, lastTs = 0, emaMs = 16.7, frameCount = 0;
    function frame(ts) {
      rafId = 0;
      if (state.paused || stillMode || document.hidden) { lastTs = 0; return; }
      var dtMs = lastTs ? (ts - lastTs) : 16.7;
      lastTs = ts;
      emaMs = emaMs * 0.95 + dtMs * 0.05;
      var dt = clamp(dtMs / 1000, 0, 0.05);
      state.t += (dt * state.speed) / TOTAL_SEC;
      if (state.t >= 1) state.t -= 1;
      draw();
      frameCount++;
      if (frameCount >= 80) {
        frameCount = 0;
        if (emaMs > 26 && renderScale > 0.55) {
          renderScale = Math.max(0.55, renderScale - 0.1);
          fitCanvas(); fitStrip();
        } else if (emaMs < 11.5 && renderScale < 1.0) {
          renderScale = Math.min(1.0, renderScale + 0.1);
          fitCanvas(); fitStrip();
        }
      }
      rafId = window.requestAnimationFrame(frame);
    }
    function start() { if (!rafId && !state.paused && !stillMode && !document.hidden) { lastTs = 0; rafId = window.requestAnimationFrame(frame); } }
    function stop() { if (rafId) window.cancelAnimationFrame(rafId); rafId = 0; lastTs = 0; }
    function setPaused(p) {
      state.paused = p;
      if (playBtn) {
        playBtn.setAttribute('aria-pressed', p ? 'false' : 'true');
        playBtn.textContent = p ? 'Play' : 'Pause';
        playBtn.classList.toggle('is-paused', p);
      }
      if (p) stop(); else start();
    }
    function setMode(m) {
      state.modeRequested = (m === 'auto' || MODES[m]) ? m : state.modeRequested;
      draw();
    }
    function setT(tv) { state.t = clamp(tv, 0, 1); draw(); }

    if (playBtn) playBtn.addEventListener('click', function () {
      if (stillMode) stillMode = false;
      setPaused(!state.paused);
      if (!state.paused) draw();
    });
    if (scrub) scrub.addEventListener('input', function () {
      var v = parseFloat(scrub.value);
      if (isFinite(v)) state.t = clamp(v / 1000, 0, 1);
      if (!stillMode) setPaused(true);
      draw();
    });
    if (speedSel) {
      speedSel.addEventListener('change', function () {
        var v = parseFloat(speedSel.value); if (isFinite(v) && v > 0) state.speed = v;
      });
      var sv = parseFloat(speedSel.value); if (isFinite(sv) && sv > 0) state.speed = sv;
    }
    for (var bi = 0; bi < modeBtns.length; bi++) {
      (function (btn) {
        btn.addEventListener('click', function () { setMode(btn.getAttribute('data-mode')); });
      })(modeBtns[bi]);
    }
    /* keyboard: space play/pause, arrows scrub, 1-4 modes (when not typing) */
    document.addEventListener('keydown', function (e) {
      var tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space') { e.preventDefault(); if (playBtn) playBtn.click(); }
      else if (e.key === 'ArrowRight') { setT(state.t + 0.01); }
      else if (e.key === 'ArrowLeft') { setT(state.t - 0.01); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        /* orbit the camera (canvas-focused handled below too) */
        elOffset = clamp(elOffset + (e.key === 'ArrowUp' ? 0.12 : -0.12), -1.2, 1.2);
        e.preventDefault();
        if (state.paused || stillMode) draw();
      }
      else if (e.key >= '1' && e.key <= '4') { setMode(MODE_ORDER[parseInt(e.key, 10) - 1]); }
    });
    /* drag on canvas: azimuth/elevation offsets on the auto-orbit view,
       wheel zoom, double-click reset */
    var dragging = false, lastX = 0, lastY = 0;
    try { canvas.style.cursor = 'grab'; } catch (e) { /* ignore */ }
    canvas.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      dragging = true;
      lastX = e.clientX; lastY = e.clientY;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      azOffset -= (e.clientX - lastX) * 0.005;
      elOffset = clamp(elOffset - (e.clientY - lastY) * 0.005, -1.2, 1.2);
      lastX = e.clientX; lastY = e.clientY;
      if (state.paused || stillMode) draw();
    });
    function endDrag() { dragging = false; }
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('wheel', function (e) {
      var f = Math.exp(clamp(e.deltaY, -200, 200) * 0.0012);
      zoomFactor = clamp(zoomFactor * f, 0.55, 1.9);
      if (state.paused || stillMode) draw();
      try { e.preventDefault(); } catch (err) { /* ignore */ }
    }, { passive: false });
    function resetView() {
      azOffset = 0; elOffset = 0; zoomFactor = 1;
      if (state.paused || stillMode) draw();
    }
    canvas.addEventListener('dblclick', resetView);

    window.addEventListener('resize', function () { if (state.paused || stillMode) draw(); });
    if (window.ResizeObserver) {
      try {
        var ro = new window.ResizeObserver(function () { if (state.paused || stillMode) draw(); });
        ro.observe(canvas);
        if (canvas.parentElement) ro.observe(canvas.parentElement);
        if (stripCanvas) ro.observe(stripCanvas);
        if (labelCanvas) ro.observe(labelCanvas);
      } catch (e) { /* resize listener still covers us */ }
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop(); else if (!state.paused && !stillMode) start();
    });

    if (scrub) scrub.value = String(Math.round(state.t * 1000));
    setPaused(state.paused);
    draw();
    if (!state.paused && !stillMode) start();

    try {
      window.__RDVIZ_STATS__ = { playing: (!state.paused && !stillMode), t: state.t, mode: resolveMode(state.modeRequested, state.t), modeRequested: state.modeRequested, tRelMf: state.t * T_REL_MAX_MF };
      window.RingdownViz = {
        computeState: computeState,
        setT: setT,
        setMode: setMode,
        getState: function () { return computeState(state.t, state.modeRequested); }
      };
    } catch (e) { /* ignore */ }
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      computeState: computeState, resolveMode: resolveMode, MODES: MODES, MODE_ORDER: MODE_ORDER,
      TOTAL_SEC: TOTAL_SEC, T_REL_MAX_MF: T_REL_MAX_MF, MF: MF, CHI_F: CHI_F,
      TAU220_MF: TAU220_MF, TAU221_MF: TAU221_MF, QUAD_GAIN_STRIP: QUAD_GAIN_STRIP,
      MODE_TINT: MODE_TINT, R_EQ: R_EQ, R_POL: R_POL, QUAD_WOBBLE: QUAD_WOBBLE,
      B_CRIT: B_CRIT, B_CRIT_MF: B_CRIT_MF,
      azimuthBaseAt: azimuthBaseAt, elevationBaseAt: elevationBaseAt
    };
  }
})();
