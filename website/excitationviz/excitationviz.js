/*
 * excitationviz/excitationviz.js — excitation-factor showcase
 *
 * A perturbation wavefront reaches a Kerr remnant stand-in, whose tones ring,
 * surface glow following the real stage-1 BBH:0305 overtone amplitudes, and
 * then (last third of the loop) an on-canvas ladder panel factorises each
 * tone: C_n = E_n x T_n. Sibling of ../binary (chrome, URL contract, capture
 * loop) and ../ringdownviz (embedded stage-1 constants).
 *
 * Technique:
 *   WebGL ray-marching of an oblate spheroid SDF (schematic stand-in for the
 *   remnant horizon/photon region — NOT a ray-traced Kerr shadow, and there
 *   is no physical surface and NO accretion disk), slowly rotating about its
 *   spin axis, drag to orbit. The incoming wavefront is an expanding
 *   spherical shell (carrier bands + envelope, limb-brightened arc) centred
 *   far to the left at the default camera; it reaches the spheroid at
 *   t = 0.15 (flash at closest approach). Surface glow afterwards follows the summed
 *   fitted waveform h(tau) = sum_n C_n exp(-i omega_n tau)
 *   (magnitude |h| drives brightness; an m=2 lobe pattern rotates with
 *   arg h; tint runs gold (overtone-rich) -> sky (fundamental only)).
 *   Escaped rays sample a procedural starfield. If WebGL is unavailable a
 *   2D-canvas schematic (ellipse spheroid, wavefront bands, ripples) driven
 *   by the same computeState(t) is shown; the ladder panel is a separate 2D
 *   overlay canvas drawn in both cases.
 *
 * Timeline (t in [0,1], 24 s loop at 1x, pure function of t):
 *   0.00-0.15 Approach  wavefront packet travels in from the left
 *   0.15      strike    flash; ringing clock tau starts
 *   0.15-0.55 Ringing   tau: 0 -> ~9.4 Mf; glow follows |h(tau)|
 *   0.55-1.00 Ladder    tau -> 20 Mf; panel cycles highlighted n = 0..7
 *                       (8 equal slices; n=4 spans t in [0.775, 0.83125))
 *
 * URL contract (binding for GIF capture):
 *   ?t=<0..1>   start / set timeline position
 *   ?still=1    render ONE static frame at t (no rAF loop); re-rendered on
 *               scrub / resize / stage jump / camera drag.
 *   (no params) autoplays, looping.
 * window.__EXC_STATS__ = { playing, t, n }   (n = highlighted overtone in
 *   the ladder phase, -1 before it; extra fields stage/tauMf/equation also
 *   present). window.ExcitationViz = { computeState, setT, getState }.
 *
 * Physics embedded (provenance):
 *   Remnant / stage-1 fit: SXS:BBH:0305, MF = 0.9520329397043087 M,
 *   chi_f = 0.6920851868170296 (stage-05 summary.json, as in ringdownviz).
 *   QNM frequencies omega_(2,2,n), total-mass units, n = 0..7:
 *     reproduction/01_thesis_python_mathematica/results/tables/
 *       qnm_omegas_0305.csv
 *   Excitation coefficients C_n at t0 = 0 (thesis "N=7" fit, rows n=0..7):
 *     reproduction/01_thesis_python_mathematica/results/tables/
 *       coeffs_0305.csv
 *   Ladder ratios |C_n|/|C_0|, |E_n|/|E_0| (thesis-era E^(ZB)), |T_n|/|T_0|
 *   at a = 0.6921, t0 = 0, joint N=7 fit — EXACT values embedded from
 *   website/data/factorization.json (stage-1/2 C, stage-2 E^(ZB), T = C/E).
 *   Peak: |C_4|/|C_0| = 34.617... ~= 23.3 x 1.4857; |T| stays O(1) to n=5
 *   then falls to 0.2016 at n=7.
 *
 * Robustness: prefers-reduced-motion -> static frame at t = 0.35; rAF
 * paused when hidden; DPR capped at 2 with adaptive back-off. Plain
 * browser-global script; also module.exports for Node tests.
 */
(function () {
  'use strict';

  /* ---------------- constants (see header) ---------------- */
  var TOTAL_SEC = 24.0;
  var MF = 0.9520329397043087;
  var CHI_F = 0.6920851868170296;
  var A_FIT = 0.6921;
  var T_STRIKE = 0.15;
  var T_LADDER = 0.55;
  var TAU_MAX_MF = 20;                 /* tau at t=1 (0.15->1 maps 0->20 Mf) */
  var SPIN_REVS = 1.25;                /* spheroid revolutions per loop */
  /* chosen so the m=2 glow lobes sit at the left/right limbs at t=0.30
     (lobe world azimuth = arg h - spinPhase; camera azimuth 0.9) */
  var SPIN_PHASE0 = 2.876567;
  var CAM_DIST = 9.4;
  var WAVE_SRC_DIST = 13;              /* wavefront shell source, far left */
  var WAVE_R_STRIKE = 10.95;           /* shell radius at the strike */

  /* omega_(2,2,n) total-mass units: [Re, Im] (Im < 0), n = 0..7 */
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

  /* Stage-1 C_n at t0=0 from the joint N=7 fit: [Re, Im] */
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

  /* Exact ladder ratios from website/data/factorization.json:
     C = stage-1 fitted amplitudes, E = stage-2 MST E^(ZB), T = C/E,
     all normalised to n=0 at a=0.6921, t0=0. */
  var C_RATIO = [
    1.0,
    4.38349877208074,
    11.903904826953111,
    24.17215505514122,
    34.617309136293585,
    30.63378915492275,
    14.69135175569699,
    2.9640010168416966
  ];
  var E_RATIO = [1.0, 4.06, 9.37, 16.4, 23.3, 24.6, 20.0, 14.7];
  var T_RATIO = [
    1.0,
    1.0796795005124977,
    1.2704274094933952,
    1.4739118936061721,
    1.4857214221585229,
    1.2452759819074288,
    0.7345675877848495,
    0.20163272223412904
  ];

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(a, b, x) {
    var s = clamp((x - a) / Math.max(b - a, 1e-9), 0, 1);
    return s * s * (3 - 2 * s);
  }

  /* ---------------- fitted waveform (pure functions) ---------------- */
  /* h(tau) = sum_n C_n exp(-i omega_n tau_M), tau_M = tau_Mf * MF.
     Returns complex sum, |h|, the incoherent envelope sum_n |C_n|
     exp(Im omega_n tau_M) (i.e. sum_n |C_n e^{-i omega_n tau}|), and the
     per-overtone magnitudes. */
  function hat(tauMf) {
    var tauM = tauMf * MF;
    var re = 0, im = 0, incoh = 0;
    var mags = [];
    for (var n = 0; n < 8; n++) {
      var C = COEFFS_N7_T0[n], om = OMEGA_TOTAL[n];
      var dec = Math.exp(om[1] * tauM);
      var ph = -om[0] * tauM;
      var c = Math.cos(ph), s = Math.sin(ph);
      re += dec * (C[0] * c - C[1] * s);
      im += dec * (C[0] * s + C[1] * c);
      var mag = Math.hypot(C[0], C[1]) * dec;
      mags.push(mag);
      incoh += mag;
    }
    return {
      re: re, im: im, abs: Math.hypot(re, im),
      incoh: incoh, mags: mags,
      phase: Math.atan2(im, re)
    };
  }
  var H_MAX = (function () {
    var m = 0;
    for (var i = 0; i <= 800; i++) m = Math.max(m, hat(TAU_MAX_MF * i / 800).abs);
    return m || 1;
  })();
  var INCOH0 = hat(0).incoh;

  function tauMfAt(t) {
    if (t <= T_STRIKE) return 0;
    return (t - T_STRIKE) / (1 - T_STRIKE) * TAU_MAX_MF;
  }
  /* Spherical wavefront shell centred WAVE_SRC_DIST from the origin along
     -waveDir (far left at the default camera); radius at the strike puts
     the shell's closest point at the spheroid surface along waveDir. */
  function waveRadiusAt(t) {
    if (t <= T_STRIKE) return lerp(2.0, WAVE_R_STRIKE, t / T_STRIKE);
    return WAVE_R_STRIKE + (t - T_STRIKE) / (1 - T_STRIKE) * 16;
  }
  function wavePosAt(t) {              /* closest-approach coordinate */
    return waveRadiusAt(t) - WAVE_SRC_DIST;
  }
  function waveAmpAt(t) {
    if (t <= T_STRIKE) return 0.55 + 0.45 * smoothstep(0, T_STRIKE, t);
    return Math.exp(-(t - T_STRIKE) / 0.05);
  }
  function flashAt(t) {
    var d1 = (t - T_STRIKE) / 0.012;
    var d2 = (t - (T_STRIKE - 0.01)) / 0.03;
    return Math.exp(-d1 * d1) + 0.35 * Math.exp(-d2 * d2);
  }
  function ladderNAt(t) {
    if (t < T_LADDER) return -1;
    return clamp(Math.floor((t - T_LADDER) / (1 - T_LADDER) * 8), 0, 7);
  }
  function equationFor(n) {
    if (n < 0) return null;
    return 'n=' + n + ': C = E × T — ' + C_RATIO[n].toFixed(2) +
      ' ≈ ' + E_RATIO[n].toFixed(2) + ' × ' + T_RATIO[n].toFixed(3);
  }

  var STAGES = [
    { key: 'approach', name: 'Approach', t0: 0.00, t1: 0.15,
      text: 'A perturbation wavefront speeds in from the left and reaches the remnant stand-in at t≈0.15 — ' +
            'the merger that populates the tones C\u2099.' },
    { key: 'ringing', name: 'Ringing', t0: 0.15, t1: 0.55,
      text: 'Glow follows |&Sigma; C<sub>n</sub> e<sup>&minus;i&omega;<sub>n</sub>&tau;</sup>| (stage-1 BBH:0305 fit): overtones beat, then decay ' +
            '(&tau;<sub>221</sub> &asymp; 4.08 M<sub>f</sub>) leaving the fundamental.' },
    { key: 'ladder', name: 'Ladder C = E × T', t0: 0.55, t1: 1.01,
      text: 'C\u2099 = E\u2099 \u00d7 T\u2099: E (gold) is universal Kerr; T (sky) is this merger\u2019s source factor, ' +
            'O(1) — the ×35 peak at n=4 is mostly E.' }
  ];
  function stageAt(t) {
    for (var i = 0; i < STAGES.length; i++) {
      if (t < STAGES[i].t1) return STAGES[i];
    }
    return STAGES[STAGES.length - 1];
  }

  /* Full per-frame state from t alone (shared by WebGL, 2D fallback, overlay). */
  function computeState(tNorm) {
    var t = clamp(isFinite(tNorm) ? tNorm : 0, 0, 1);
    var tauMf = tauMfAt(t);
    var h = hat(tauMf);
    var hNorm = clamp(h.abs / H_MAX, 0, 1);
    var incohNorm = clamp(h.incoh / INCOH0, 0, 1);
    var overtoneFrac = h.incoh > 1e-12 ? clamp(1 - h.mags[0] / h.incoh, 0, 1) : 0;
    var struck = t >= T_STRIKE;
    var flash = flashAt(t);
    var ladderAlpha = smoothstep(T_LADDER, 0.615, t) * (1 - smoothstep(0.975, 1.0, t));
    var n = ladderNAt(t);
    var sliceLocal = n >= 0
      ? ((t - T_LADDER) / (1 - T_LADDER) * 8) - n : 0;
    var fadeIn = 0.25 + 0.75 * smoothstep(0.0, 0.016, t);
    var fadeOut = 1 - smoothstep(0.982, 1.0, t);

    return {
      t: t,
      tauMf: tauMf,
      tauM: tauMf * MF,
      stage: stageAt(t),
      struck: struck,
      spinPhase: 2 * Math.PI * SPIN_REVS * t + SPIN_PHASE0,
      waveR: waveRadiusAt(t),
      wavePos: wavePosAt(t),
      waveAmp: waveAmpAt(t),
      wavePhase: -2.2 * t * TOTAL_SEC,       /* carrier phase (visual) */
      flash: flash,
      glow: {
        hAbs: h.abs, hRe: h.re, hIm: h.im, hPhase: h.phase,
        hNorm: hNorm, incohNorm: incohNorm,
        overtoneFrac: overtoneFrac,
        level: struck ? clamp(0.16 + 0.95 * hNorm + 0.45 * flash, 0, 1.25) : 0.004
      },
      /* rim/glow tint: gold when overtone-rich, sky when fundamental only */
      tintMix: overtoneFrac,
      rippleAmp: struck ? hNorm : 0,
      gwPhase: -OMEGA_TOTAL[0][0] * tauMf * MF,
      n: n,
      ladderAlpha: ladderAlpha,
      ladderPulse: Math.exp(-sliceLocal * 4.0),
      ratios: n >= 0 ? { E: E_RATIO[n], C: C_RATIO[n], T: T_RATIO[n] } : null,
      equation: equationFor(n),
      camDist: CAM_DIST,
      shiftX: 0.16 + 0.20 * ladderAlpha,
      fade: Math.min(fadeIn, fadeOut)
    };
  }

  /* ---------------- shaders ---------------- */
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
    'uniform float uSpin;',
    'uniform float uGlow;',
    'uniform float uHPhase;',
    'uniform float uTintMix;',
    'uniform float uFlash;',
    'uniform float uWaveR;',
    'uniform float uWaveAmp;',
    'uniform float uWavePhase;',
    'uniform float uRippleAmp;',
    'uniform float uRipplePhase;',
    'uniform float uShiftX;',
    'uniform float uFade;',
    'varying vec2 vUv;',
    '',
    'float hash13(vec3 p3) {',
    '  p3 = fract(p3 * 0.1031);',
    '  p3 += dot(p3, p3.zyx + 31.32);',
    '  return fract((p3.x + p3.y) * p3.z);',
    '}',
    'float noise3(vec3 p) {',
    '  vec3 i = floor(p);',
    '  vec3 f = fract(p);',
    '  vec3 u = f * f * (3.0 - 2.0 * f);',
    '  float n000 = hash13(i);',
    '  float n100 = hash13(i + vec3(1.0, 0.0, 0.0));',
    '  float n010 = hash13(i + vec3(0.0, 1.0, 0.0));',
    '  float n110 = hash13(i + vec3(1.0, 1.0, 0.0));',
    '  float n001 = hash13(i + vec3(0.0, 0.0, 1.0));',
    '  float n101 = hash13(i + vec3(1.0, 0.0, 1.0));',
    '  float n011 = hash13(i + vec3(0.0, 1.0, 1.0));',
    '  float n111 = hash13(i + vec3(1.0, 1.0, 1.0));',
    '  return mix(',
    '    mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y),',
    '    mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y), u.z);',
    '}',
    'float fbm3(vec3 p) {',
    '  float v = 0.0;',
    '  float amp = 0.6;',
    '  for (int i = 0; i < 3; i++) {',
    '    v += amp * noise3(p);',
    '    p = p * 2.11 + vec3(5.2, 1.3, 2.8);',
    '    amp *= 0.5;',
    '  }',
    '  return v;',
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
    'vec3 background(vec3 dir) {',
    '  float h = dir.y * 0.5 + 0.5;',
    '  vec3 col = mix(vec3(0.006, 0.0045, 0.012), vec3(0.0015, 0.003, 0.008), h);',
    '  float bandD = dot(dir, normalize(vec3(0.35, 0.85, 0.40)));',
    '  float band = exp(-bandD * bandD * 7.0);',
    '  float neb = fbm3(dir * 3.1 + vec3(11.3, 4.1, 7.7));',
    '  col += band * neb * vec3(0.005, 0.008, 0.015);',
    '  col += fbm3(dir * 1.7 + vec3(4.7, 9.2, 2.3)) * vec3(0.002, 0.003, 0.006);',
    '  col += starLayer(dir, 34.0, 0.900, 0.115) * 2.20;',
    '  col += starLayer(dir, 72.0, 0.950, 0.085) * 2.40;',
    '  col += starLayer(dir, 13.0, 0.920, 0.130) * 1.60;',
    '  return col;',
    '}',
    '/* oblate spheroid SDF (chi_f = 0.692 Kerr proportion: ratio 0.927) */',
    'float sdSpheroid(vec3 p) {',
    '  vec3 r = vec3(2.05, 1.90, 2.05);',
    '  vec3 q = p / r;',
    '  float k0 = length(q);',
    '  float k1 = length(p / (r * r));',
    '  return k0 * (k0 - 1.0) / max(k1, 1e-6);',
    '}',
    '',
    'void main() {',
    '  vec2 uv = vUv * 2.0 - 1.0;',
    '  float aspect = uRes.x / max(uRes.y, 1.0);',
    '  uv.x *= aspect;',
    '  uv.x += uShiftX; /* scene left of centre, clear of the ladder panel */',
    '  uv.y -= 0.09;',
    '  float ce = cos(uElevation);',
    '  float se = sin(uElevation);',
    '  float ca = cos(uAzimuth);',
    '  float sa = sin(uAzimuth);',
    '  vec3 camPos = uCamDist * vec3(ce * ca, se, ce * sa);',
    '  vec3 forward = -normalize(camPos);',
    '  vec3 right = normalize(cross(forward, vec3(0.0, 1.0, 0.0)));',
    '  vec3 upCam = cross(right, forward);',
    '  float focal = 1.20;',
    '  vec3 rd = normalize(forward * focal + right * uv.x + upCam * uv.y);',
    '',
    '  /* fixed world travel direction of the perturbation packet; at the',
    '     default camera this is screen-right, so it enters from the left */',
    '  vec3 waveDir = vec3(0.783, 0.0, -0.622);',
    '  vec3 glowTint = mix(vec3(0.30, 0.55, 1.15), vec3(1.25, 0.80, 0.32), uTintMix);',
    '',
    '  vec3 p = camPos;',
    '  vec3 prevP = p;',
    '  float tt = 0.0;',
    '  float minD = 100000.0;',
    '  float waveGlow = 0.0;',
    '  vec3 accCol = vec3(0.0);',
    '  bool hit = false;',
    '  vec3 hitP = vec3(0.0);',
    '',
    '  for (int i = 0; i < 88; i++) {',
    '    float d = sdSpheroid(p);',
    '    minD = min(minD, d);',
    '    if (d < 0.004) { hit = true; hitP = p; break; }',
    '    if (length(p) > 42.0 && i > 3) break;',
    '    float ds = clamp(d * 0.9, 0.035, 0.85);',
    '    if (uWaveAmp > 0.03 && length(p) < 16.0) ds = min(ds, 0.25);',
    '    /* incoming perturbation: expanding spherical shell (centre far',
    '       left; limb-brightened arc) with radial carrier bands */',
    '    vec3 srcP = vec3(-10.179, 0.0, 8.086);',
    '    float shellD = length(p - srcP) - uWaveR;',
    '    float env = exp(-shellD * shellD * 0.45);',
    '    float carrier = 0.15 + 0.85 * pow(0.5 + 0.5 * sin(shellD * 6.0 - uWavePhase), 3.0);',
    '    float eqConf = exp(-p.y * p.y * 0.08);',
    '    float radFade = exp(-length(p) * 0.03);',
    '    waveGlow += uWaveAmp * env * carrier * eqConf * radFade * ds;',
    '    prevP = p;',
    '    p += rd * ds;',
    '    tt += ds;',
    '    /* GW ripple rings at equatorial-plane crossings, amplitude',
    '       following |h(tau)| (schematic spacetime rings, sky tint) */',
    '    if (prevP.y * p.y < 0.0 && uRippleAmp > 0.003) {',
    '      float tt2 = prevP.y / (prevP.y - p.y);',
    '      vec3 hp = mix(prevP, p, tt2);',
    '      float rho = length(hp.xz);',
    '      if (rho > 2.25 && rho < 22.0) {',
    '        float theta = atan(hp.z, hp.x);',
    '        float spPhase = 2.0 * theta + rho * 1.8 - uRipplePhase;',
    '        float ringLine = pow(max(cos(spPhase), 0.0), 3.2);',
    '        float decay = exp(-rho * 0.20) * smoothstep(2.4, 4.4, rho);',
    '        accCol += vec3(0.55, 0.72, 1.05) * ringLine * uRippleAmp * decay * 0.065;',
    '      }',
    '    }',
    '  }',
    '',
    '  vec3 col;',
    '  if (hit) {',
    '    vec3 rr = vec3(2.05, 1.90, 2.05);',
    '    vec3 n = normalize(hitP / (rr * rr));',
    '    float cs = cos(uSpin), sn = sin(uSpin);',
    '    vec3 lp = vec3(cs * hitP.x - sn * hitP.z, hitP.y, sn * hitP.x + cs * hitP.z);',
    '    float az = atan(lp.z, lp.x);',
    '    float m2 = 0.5 + 0.5 * cos(2.0 * (az - uHPhase));',
    '    float poleFade = clamp(1.0 - abs(n.y) * 1.4, 0.0, 1.0);',
    '    m2 = 0.5 + (m2 - 0.5) * poleFade;',
    '    float latBand = 0.85 + 0.15 * sin(n.y * 8.0 - uHPhase);',
    '    float ndv = max(dot(-rd, n), 0.0);',
    '    float fres = pow(1.0 - ndv, 4.0);',
    '    float fresCore = pow(1.0 - ndv, 6.0);',
    '    float facing = clamp(dot(n, -waveDir), 0.0, 1.0);',
    '    float latPos = clamp(hitP.y / 1.90, -1.0, 1.0);',
    '    float patFade = clamp(1.15 - abs(latPos) * 0.9, 0.0, 1.0);',
    '    float wavePat = mix(1.0, 0.5 + 0.5 * sin(4.0 * az - 8.0 * n.y - 2.0 * uHPhase), patFade);',
    '    /* deep obsidian core — excitation glow concentrates along the limb */',
    '    col = vec3(0.0002, 0.0003, 0.0007);',
    '    float limbAura = pow(1.0 - ndv, 1.6);',
    '    col += glowTint * uGlow * (0.04 + 1.35 * pow(m2, 3.0)) * latBand * wavePat * limbAura;',
    '    col += vec3(1.08, 0.96, 0.78) * fresCore * (0.55 + 0.65 * uGlow);',
    '    col += vec3(1.02, 0.82, 0.56) * fres * (0.18 + 0.42 * uGlow);',
    '    col += vec3(1.20, 1.00, 0.78) * uFlash * (0.25 + 0.75 * facing) * (0.4 + 0.6 * m2) * limbAura;',
    '    col += accCol * 0.45;',
    '  } else {',
    '    col = background(rd);',
    '    col += accCol;',
    '    col += vec3(0.62, 0.78, 1.05) * waveGlow * 0.11;',
    '    float haloD = minD / 0.14;',
    '    float halo = exp(-haloD * haloD);',
    '    col += mix(vec3(0.85, 0.90, 1.05), glowTint, clamp(uGlow, 0.0, 1.0)) * halo * (0.16 + 0.22 * uGlow);',
    '  }',
    '  if (uFlash > 0.01 && !hit) {',
    '    float md = minD;',
    '    float fl = uFlash * exp(-md * md / 3.0);',
    '    col += vec3(1.15, 0.95, 0.70) * fl * 0.20;',
    '  }',
    '',
    '  float vig = 1.0 - 0.45 * dot(vUv - 0.5, vUv - 0.5);',
    '  col *= clamp(vig, 0.65, 1.0);',
    '  col = max(col, vec3(0.0));',
    '  col = 1.0 - exp(-col * 1.05);',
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
      var names = ['uRes', 'uAzimuth', 'uElevation', 'uCamDist', 'uSpin',
        'uGlow', 'uHPhase', 'uTintMix', 'uFlash', 'uWaveR', 'uWaveAmp',
        'uWavePhase', 'uRippleAmp', 'uRipplePhase', 'uShiftX', 'uFade'];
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
        gl.uniform1f(U.uSpin, st.spinPhase);
        gl.uniform1f(U.uGlow, st.glow.level);
        gl.uniform1f(U.uHPhase, st.glow.hPhase);
        gl.uniform1f(U.uTintMix, st.tintMix);
        gl.uniform1f(U.uFlash, st.flash);
        gl.uniform1f(U.uWaveR, st.waveR);
        gl.uniform1f(U.uWaveAmp, st.waveAmp);
        gl.uniform1f(U.uWavePhase, st.wavePhase);
        gl.uniform1f(U.uRippleAmp, st.rippleAmp);
        gl.uniform1f(U.uRipplePhase, st.gwPhase);
        gl.uniform1f(U.uShiftX, st.shiftX);
        gl.uniform1f(U.uFade, st.fade);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.disableVertexAttribArray(U.aPos);
      }
    };
  }

  /* ---------------- 2D fallback renderer ---------------- */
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
      stars.push({ x: rnd(), y: rnd(), r: 0.5 + rnd() * 1.3, ph: rnd() * 6.283, warm: rnd() > 0.75 });
    }
    return {
      isGL: false,
      draw: function (st, view) {
        var W = canvas.width, H = canvas.height;
        if (!W || !H) return;
        var S = Math.min(W, H);
        var cx = W * (0.5 - st.shiftX * 0.28), cy = H * 0.44;
        var az = view.azimuth, el = view.elevation;
        var camDist = view.camDist;
        var right = { x: Math.cos(az), y: 0, z: -Math.sin(az) };
        var pfwd = { x: Math.sin(az), y: 0, z: Math.cos(az) };
        var toCam = {
          x: Math.cos(el) * Math.cos(az), y: Math.sin(el),
          z: Math.cos(el) * Math.sin(az)
        };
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
        function circlePoints(radius, n) {
          var pts = [];
          for (var j = 0; j <= n; j++) {
            var a = (j / n) * 2 * Math.PI;
            pts.push(project({
              x: radius * Math.cos(a), y: 0, z: radius * Math.sin(a)
            }));
          }
          return pts;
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
        for (var si = 0; si < stars.length; si++) {
          var stt = stars[si];
          var tw = 0.55 + 0.45 * Math.sin(st.wavePhase * 0.05 + stt.ph);
          ctx.fillStyle = stt.warm
            ? 'rgba(255,232,200,' + (0.75 * tw).toFixed(3) + ')'
            : 'rgba(195,220,255,' + (0.75 * tw).toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(stt.x * W, stt.y * H, stt.r * (S / 900 + 0.4) + 0.4, 0, 6.2832);
          ctx.fill();
        }

        /* GW ripples in the equatorial plane after the strike */
        if (st.rippleAmp > 0.01) {
          var lam = 3.3;
          var off = ((-st.gwPhase / 1.9) % lam + lam) % lam;
          for (var ri = 0; ri < 8; ri++) {
            var rr = 2.8 + off + ri * lam;
            if (rr > 30) break;
            var alpha2 = st.rippleAmp * 0.13 * Math.exp(-rr * 0.14);
            if (alpha2 < 0.005) continue;
            strokePts(circlePoints(rr, 72),
              'rgba(140,180,255,' + alpha2.toFixed(3) + ')', Math.max(1, S * 0.0035));
          }
        }

        /* incoming wavefront packet: curved bands sweeping in from the left
           (screen-space direction of the fixed world waveDir) */
        if (st.waveAmp > 0.02) {
          var o = project({ x: 0, y: 0, z: 0 });
          var e1 = project({ x: 0.783, y: 0, z: -0.622 });
          var dx = e1.x - o.x, dy = e1.y - o.y;
          var dl = Math.hypot(dx, dy) || 1;
          dx /= dl; dy /= dl;
          var pxv = -dy, pyv = dx;
          var span = S * 0.62;
          for (var k = 0; k < 4; k++) {
            var spos = (st.wavePos - k * 0.9) * scale0;
            var bx = cx + dx * spos, by = cy + dy * spos;
            var a3 = st.waveAmp * Math.exp(-k * 0.55) * 0.55;
            if (a3 < 0.01) continue;
            ctx.beginPath();
            for (var jj = 0; jj <= 24; jj++) {
              var u = jj / 24 - 0.5;
              var curve = -Math.sign(dx) * u * u * S * 0.10;
              var X = bx + pxv * u * span + dx * curve;
              var Y = by + pyv * u * span + dy * curve;
              if (jj === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
            }
            ctx.lineWidth = Math.max(1.5, S * 0.008);
            ctx.strokeStyle = 'rgba(160,195,255,' + a3.toFixed(3) + ')';
            ctx.shadowBlur = S * 0.02;
            ctx.shadowColor = 'rgba(140,190,255,0.8)';
            ctx.stroke();
            ctx.shadowBlur = 0;
          }
        }

        /* spheroid: dark oblate ellipse + glow (tint gold->sky) */
        var rx = 2.30 * scale0 * 0.80;
        var ry = 1.72 * scale0 * 0.80 * (0.82 + 0.18 * Math.abs(Math.sin(el)));
        var tintR = Math.round(lerp(107, 293, st.tintMix));
        var tintG = Math.round(lerp(163, 199, st.tintMix));
        var tintB = Math.round(lerp(255, 97, st.tintMix));
        var glowA = clamp(st.glow.level, 0, 1);
        var halo = ctx.createRadialGradient(cx, cy, Math.min(rx, ry) * 0.6, cx, cy, rx * 1.6);
        halo.addColorStop(0, 'rgba(' + tintR + ',' + tintG + ',' + tintB + ',' + (0.30 * glowA).toFixed(3) + ')');
        halo.addColorStop(1, 'rgba(' + tintR + ',' + tintG + ',' + tintB + ',0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx * 1.6, ry * 1.6, 0, 0, 6.2832);
        ctx.fill();
        var body = ctx.createRadialGradient(cx - rx * 0.3, cy - ry * 0.3, 4, cx, cy, rx * 1.25);
        body.addColorStop(0, 'rgb(' + Math.round(lerp(10, 60, glowA)) + ',' +
          Math.round(lerp(14, 48, glowA)) + ',' + Math.round(lerp(26, 34, glowA)) + ')');
        body.addColorStop(0.7, '#05070d');
        body.addColorStop(1, '#02030a');
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, 6.2832);
        ctx.fill();
        /* m=2 glow lobes + equator band */
        if (glowA > 0.03) {
          var lobe = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
          lobe.addColorStop(0, 'rgba(' + tintR + ',' + tintG + ',' + tintB + ',' + (0.35 * glowA).toFixed(3) + ')');
          lobe.addColorStop(1, 'rgba(' + tintR + ',' + tintG + ',' + tintB + ',0)');
          ctx.fillStyle = lobe;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, 0, 0, 6.2832);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx * 1.02, ry * 1.02, 0, 0, 6.2832);
        ctx.lineWidth = Math.max(1.2, S * 0.004);
        ctx.strokeStyle = 'rgba(255,240,205,0.55)';
        ctx.stroke();

        if (st.flash > 0.02) {
          var fr = S * 0.30 * st.flash + 10;
          var fg = ctx.createRadialGradient(cx, cy, 2, cx, cy, fr);
          fg.addColorStop(0, 'rgba(255,242,214,' + (0.65 * Math.min(st.flash, 1)).toFixed(3) + ')');
          fg.addColorStop(0.35, 'rgba(255,208,145,' + (0.28 * Math.min(st.flash, 1)).toFixed(3) + ')');
          fg.addColorStop(1, 'rgba(255,220,170,0)');
          ctx.fillStyle = fg;
          ctx.fillRect(cx - fr, cy - fr, fr * 2, fr * 2);
        }

        if (st.fade < 0.999) {
          ctx.fillStyle = 'rgba(2,4,10,' + (1 - st.fade).toFixed(3) + ')';
          ctx.fillRect(0, 0, W, H);
        }
      }
    };
  }

  /* ---------------- ladder / HUD overlay (2D canvas) ---------------- */
  function roundRectPath(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  function drawOverlay(octx, st, W, H) {
    if (!W || !H) return;
    octx.clearRect(0, 0, W, H);
    octx.textAlign = 'left';
    octx.textBaseline = 'alphabetic';

    /* ringing HUD (approach is self-evident; ladder has its own panel) */
    var hudA = smoothstep(0.15, 0.20, st.t) * (1 - smoothstep(0.50, 0.56, st.t));
    if (hudA > 0.01) {
      var hw = clamp(W * 0.30, 240, 330), hh = 86;
      var hx = W - hw - 16, hy = H - hh - 18;
      octx.globalAlpha = hudA;
      roundRectPath(octx, hx, hy, hw, hh, 12);
      octx.fillStyle = 'rgba(8,14,28,0.82)';
      octx.fill();
      octx.strokeStyle = 'rgba(140,180,255,0.30)';
      octx.lineWidth = 1;
      octx.stroke();
      octx.fillStyle = '#ffd28a';
      octx.font = '600 15px "Segoe UI", system-ui, sans-serif';
      octx.fillText('RINGING  Σ Cₙ e^(−iωₙτ)', hx + 14, hy + 24);
      octx.fillStyle = '#a9b8d8';
      octx.font = '13px "Segoe UI", system-ui, sans-serif';
      octx.fillText('τ = ' + st.tauMf.toFixed(1) + ' Mf · |h|/|h|max = ' +
        st.glow.hNorm.toFixed(2), hx + 14, hy + 45);
      octx.fillStyle = 'rgba(232,238,252,0.16)';
      octx.fillRect(hx + 14, hy + 56, hw - 28, 10);
      var tintMix = st.tintMix;
      var tr = Math.round(lerp(109, 242, tintMix));
      var tg = Math.round(lerp(182, 193, tintMix));
      var tb = Math.round(lerp(255, 78, tintMix));
      octx.fillStyle = 'rgb(' + tr + ',' + tg + ',' + tb + ')';
      octx.fillRect(hx + 14, hy + 56, (hw - 28) * st.glow.hNorm, 10);
      octx.fillStyle = '#a9b8d8';
      octx.font = '11.5px "Segoe UI", system-ui, sans-serif';
      octx.fillText('glow follows the fitted waveform |h(τ)|', hx + 14, hy + 80);
      octx.globalAlpha = 1;
    }

    if (st.ladderAlpha <= 0.01 || st.n < 0) return;
    var n = st.n, R = st.ratios;
    if (!R) return;
    var PW = clamp(W * 0.36, 300, 450);
    if (W < 560) PW = Math.max(250, W - 20);
    var PH = 338;
    if (PH > H - 96) PH = Math.max(280, H - 96);
    var fs = PH / 338;
    var PX = W - PW - 16, PY = 66;
    if (W < 560) PX = W - PW - 10;
    var pad = 18 * fs;
    var innerW = PW - 2 * pad;

    octx.globalAlpha = st.ladderAlpha;
    roundRectPath(octx, PX, PY, PW, PH, 14);
    octx.fillStyle = 'rgba(8,14,28,0.88)';
    octx.fill();
    octx.strokeStyle = 'rgba(255,179,92,' + (0.35 + 0.40 * st.ladderPulse).toFixed(3) + ')';
    octx.lineWidth = 1.5;
    octx.stroke();

    var y = PY + 30 * fs;
    octx.fillStyle = '#e8eefc';
    octx.font = '700 ' + Math.round(21 * fs) + 'px "Segoe UI", system-ui, sans-serif';
    octx.fillText('Cₙ = Eₙ × Tₙ', PX + pad, y);
    octx.fillStyle = '#a9b8d8';
    octx.font = Math.round(12.5 * fs) + 'px "Segoe UI", system-ui, sans-serif';
    octx.textAlign = 'right';
    octx.fillText('BBH:0305 · a=0.6921 · t₀=0', PX + PW - pad, y);
    octx.textAlign = 'left';

    y += 34 * fs;
    octx.fillStyle = '#f2c14e';
    octx.font = '700 ' + Math.round(30 * fs) + 'px "Segoe UI", system-ui, sans-serif';
    octx.fillText('n = ' + n, PX + pad, y);
    var nw = octx.measureText('n = ' + n).width;
    octx.fillStyle = '#a9b8d8';
    octx.font = Math.round(15 * fs) + 'px "Segoe UI", system-ui, sans-serif';
    octx.fillText('(2,2,' + n + ')', PX + pad + nw + 10 * fs, y);

    /* bars on one shared 0-35 scale */
    var rows = [
      { label: 'E — universal (Kerr only)', val: R.E, col: '#f2c14e', disp: R.E.toFixed(2) },
      { label: 'C — fitted (= E × T)', val: R.C, col: '#e8eefc', disp: R.C.toFixed(2) },
      { label: 'T — this merger’s source factor', val: R.T, col: '#6db6ff', disp: R.T.toFixed(3) }
    ];
    var SCALE_MAX = 35;
    var barX = PX + pad, barY0 = y + 16 * fs;
    var rowH = 52 * fs, barH = 17 * fs;
    /* gridlines */
    octx.font = Math.round(11 * fs) + 'px "Segoe UI", system-ui, sans-serif';
    var gridVals = [0, 10, 20, 30, 35];
    for (var gi = 0; gi < gridVals.length; gi++) {
      var gv = gridVals[gi];
      var gx = barX + innerW * gv / SCALE_MAX;
      octx.strokeStyle = 'rgba(169,184,216,0.22)';
      octx.lineWidth = 1;
      octx.beginPath();
      octx.moveTo(gx, barY0 - 4 * fs);
      octx.lineTo(gx, barY0 + rowH * 3 - 18 * fs);
      octx.stroke();
      octx.fillStyle = 'rgba(169,184,216,0.75)';
      octx.textAlign = 'center';
      octx.fillText(String(gv), gx, barY0 + rowH * 3 - 4 * fs);
      octx.textAlign = 'left';
    }
    for (var ri = 0; ri < rows.length; ri++) {
      var row = rows[ri];
      var ry = barY0 + ri * rowH;
      octx.fillStyle = '#e8eefc';
      octx.font = '600 ' + Math.round(14.5 * fs) + 'px "Segoe UI", system-ui, sans-serif';
      octx.fillText(row.label, barX, ry + 2 * fs);
      octx.textAlign = 'right';
      octx.fillStyle = row.col;
      octx.font = '700 ' + Math.round(16 * fs) + 'px "Segoe UI", system-ui, sans-serif';
      octx.fillText(row.disp + '×', PX + PW - pad, ry + 2 * fs);
      octx.textAlign = 'left';
      var bw = Math.max(2, innerW * clamp(row.val, 0, SCALE_MAX) / SCALE_MAX);
      octx.fillStyle = 'rgba(232,238,252,0.10)';
      octx.fillRect(barX, ry + 7 * fs, innerW, barH);
      octx.fillStyle = row.col;
      octx.fillRect(barX, ry + 7 * fs, bw, barH);
    }

    var ey = barY0 + rowH * 3 + 16 * fs;
    octx.fillStyle = '#ffd28a';
    octx.font = '700 ' + Math.round(16.5 * fs) + 'px "Segoe UI", system-ui, sans-serif';
    octx.fillText(st.equation || '', PX + pad, ey);

    octx.fillStyle = '#a9b8d8';
    octx.font = Math.round(12 * fs) + 'px "Segoe UI", system-ui, sans-serif';
    octx.fillText('One shared 0–35 scale: T stays O(1) — the ×35 peak', PX + pad, ey + 20 * fs);
    octx.fillText('at n=4 is mostly Kerr’s E. T falls to 0.20 at n=7.', PX + pad, ey + 37 * fs);

    /* n ticks 0..7 */
    var tickY = PY + PH - 34 * fs;
    var tickW = innerW / 8;
    octx.font = '700 ' + Math.round(13 * fs) + 'px "Segoe UI", system-ui, sans-serif';
    for (var ti = 0; ti < 8; ti++) {
      var tx = PX + pad + ti * tickW;
      if (ti === n) {
        octx.fillStyle = '#f2c14e';
        roundRectPath(octx, tx + 2, tickY, tickW - 4, 22 * fs, 5 * fs);
        octx.fill();
        octx.fillStyle = '#0a1120';
      } else {
        octx.strokeStyle = 'rgba(169,184,216,0.45)';
        octx.lineWidth = 1;
        roundRectPath(octx, tx + 2, tickY, tickW - 4, 22 * fs, 5 * fs);
        octx.stroke();
        octx.fillStyle = '#a9b8d8';
      }
      octx.textAlign = 'center';
      octx.fillText(String(ti), tx + tickW / 2, tickY + 16 * fs);
      octx.textAlign = 'left';
    }
    octx.globalAlpha = 1;
  }

  /* ---------------- page init ---------------- */
  function init() {
    var canvas = document.getElementById('excitation-canvas');
    if (!canvas) return;
    var overlay = document.getElementById('excitation-ladder');
    var octx = null;
    if (overlay) {
      try { octx = overlay.getContext('2d'); } catch (e) { octx = null; }
    }
    var scrub = document.getElementById('excitation-scrub');
    var playBtn = document.getElementById('excitation-playpause');
    var speedSel = document.getElementById('excitation-speed');
    var stageNameEl = document.getElementById('excitation-stage-name');
    var stageTextEl = document.getElementById('excitation-stage-text');
    var readoutEl = document.getElementById('excitation-readout');
    var stageBtns = document.querySelectorAll('.excitation-stage-btn');

    var params = null;
    try { params = new URLSearchParams(window.location.search || ''); } catch (e) { params = null; }
    function param(name) {
      if (!params) return null;
      try { return params.get(name); } catch (e) { return null; }
    }
    var tParam = param('t');
    var hasT = tParam !== null && isFinite(parseFloat(tParam));
    var stillMode = param('still') === '1';
    var reduced = false;
    try {
      reduced = !!(window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) { reduced = false; }

    var state = {
      t: hasT ? clamp(parseFloat(tParam), 0, 1) : (reduced ? 0.35 : 0),
      speed: 1,
      paused: stillMode || reduced
    };

    var azimuth = 0.9, elevation = 0.48;

    function viewFor(st) {
      var aspect = canvas.height > 0 ? canvas.width / canvas.height : 1.6;
      var extra = aspect < 0.8 ? 1.35 : (aspect < 1.1 ? 1.15 : 1.0);
      return { azimuth: azimuth, elevation: elevation, camDist: st.camDist * extra };
    }

    var renderer = null;
    try { renderer = createWebGLRenderer(canvas); } catch (e) { renderer = null; }
    if (!renderer) {
      try { renderer = create2DRenderer(canvas); } catch (e) { renderer = null; }
    }
    if (!renderer) return;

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
      if (overlay && (W !== overlay.width || H !== overlay.height)) {
        overlay.width = W;
        overlay.height = H;
      }
      return { w: w, h: h, scale: W / Math.max(w, 1) };
    }

    var lastStageKey = null;
    function updateUI(st) {
      if (scrub && document.activeElement !== scrub) {
        scrub.value = String(Math.round(st.t * 1000));
      }
      if (st.stage.key !== lastStageKey) {
        lastStageKey = st.stage.key;
        if (stageNameEl) stageNameEl.textContent = st.stage.name;
        if (stageTextEl) stageTextEl.innerHTML = st.stage.text;
        for (var i = 0; i < stageBtns.length; i++) {
          var k = stageBtns[i].getAttribute('data-stage');
          var active = (k === st.stage.key);
          if (active) stageBtns[i].classList.add('is-active');
          else stageBtns[i].classList.remove('is-active');
          stageBtns[i].setAttribute('aria-pressed', active ? 'true' : 'false');
        }
      }
      if (readoutEl) {
        var txt;
        if (st.n >= 0) {
          txt = 't = ' + st.t.toFixed(2) + ' · ' + (st.equation || '');
        } else if (st.struck) {
          txt = 't = ' + st.t.toFixed(2) + ' · τ = ' + st.tauMf.toFixed(1) + ' M<sub>f</sub>' +
            ' · |h|/|h|<sub>max</sub> = ' + st.glow.hNorm.toFixed(2);
        } else {
          txt = 't = ' + st.t.toFixed(2) + ' · wavefront approaching';
        }
        readoutEl.innerHTML = txt;
      }
      try {
        window.__EXC_STATS__ = {
          playing: (!state.paused && !stillMode),
          t: st.t, n: st.n,
          stage: st.stage.key, tauMf: st.tauMf,
          equation: st.equation
        };
      } catch (e) { /* ignore */ }
      try { canvas.dataset.t = st.t.toFixed(4); canvas.dataset.n = String(st.n); } catch (e) { /* ignore */ }
    }

    function draw() {
      var dims = fitCanvas();
      var st = computeState(state.t);
      try { renderer.draw(st, viewFor(st)); } catch (e) { /* never throw in frame */ }
      if (octx) {
        try {
          octx.setTransform(dims.scale, 0, 0, dims.scale, 0, 0);
          drawOverlay(octx, st, dims.w, dims.h);
        } catch (e) { /* never throw in frame */ }
      }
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
          fitCanvas();
        } else if (emaMs < 11.5 && renderScale < 1.0) {
          renderScale = Math.min(1.0, renderScale + 0.1);
          fitCanvas();
        }
      }
      rafId = window.requestAnimationFrame(frame);
    }
    function start() {
      if (rafId || state.paused || stillMode || document.hidden) return;
      lastTs = 0;
      rafId = window.requestAnimationFrame(frame);
    }
    function stop() {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = 0;
      lastTs = 0;
    }
    function setPaused(p) {
      state.paused = p;
      if (playBtn) {
        playBtn.setAttribute('aria-pressed', p ? 'false' : 'true');
        playBtn.textContent = p ? 'Play' : 'Pause';
        if (p) playBtn.classList.add('is-paused');
        else playBtn.classList.remove('is-paused');
      }
      if (p) stop(); else start();
    }
    function setT(tv) {
      state.t = clamp(isFinite(tv) ? tv : 0, 0, 1);
      draw();
    }

    if (playBtn) {
      playBtn.addEventListener('click', function () {
        if (stillMode) { stillMode = false; }
        setPaused(!state.paused);
        if (!state.paused) draw();
      });
    }
    if (scrub) {
      scrub.addEventListener('input', function () {
        var v = parseFloat(scrub.value);
        if (isFinite(v)) state.t = clamp(v / 1000, 0, 1);
        if (!stillMode) setPaused(true);
        draw();
      });
    }
    if (speedSel) {
      speedSel.addEventListener('change', function () {
        var v = parseFloat(speedSel.value);
        if (isFinite(v) && v > 0) state.speed = v;
      });
      var sv = parseFloat(speedSel.value);
      if (isFinite(sv) && sv > 0) state.speed = sv;
    }
    for (var bi = 0; bi < stageBtns.length; bi++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          var tv = parseFloat(btn.getAttribute('data-t') || '0');
          if (isFinite(tv)) state.t = clamp(tv, 0, 1);
          if (stillMode) {
            draw();
          } else {
            setPaused(false);
            draw();
          }
        });
      })(stageBtns[bi]);
    }
    document.addEventListener('keydown', function (e) {
      var tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space') { e.preventDefault(); if (playBtn) playBtn.click(); }
      else if (e.key === 'ArrowRight') { setT(state.t + 0.01); }
      else if (e.key === 'ArrowLeft') { setT(state.t - 0.01); }
    });

    window.addEventListener('resize', function () {
      fitCanvas();
      if (state.paused || stillMode) draw();
    });
    if (window.ResizeObserver) {
      try {
        var ro = new window.ResizeObserver(function () {
          fitCanvas();
          if (state.paused || stillMode) draw();
        });
        ro.observe(canvas);
        if (canvas.parentElement) ro.observe(canvas.parentElement);
      } catch (e) { /* window resize listener still covers us */ }
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop();
      else if (!state.paused && !stillMode) start();
    });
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
      azimuth -= (e.clientX - lastX) * 0.005;
      elevation = clamp(elevation - (e.clientY - lastY) * 0.005, -1.0, 1.0);
      lastX = e.clientX; lastY = e.clientY;
      if (state.paused || stillMode) draw();
    });
    function endDrag() { dragging = false; }
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('dblclick', function () {
      azimuth = 0.9; elevation = 0.48;
      if (state.paused || stillMode) draw();
    });

    if (scrub) scrub.value = String(Math.round(state.t * 1000));
    setPaused(state.paused);
    try {
      window.__EXC_STATS__ = { playing: (!state.paused && !stillMode), t: state.t, n: ladderNAt(state.t) };
    } catch (e) { /* ignore */ }
    draw();
    if (!state.paused && !stillMode) start();

    try {
      window.ExcitationViz = {
        computeState: computeState,
        setT: setT,
        getState: function () { return computeState(state.t); }
      };
    } catch (e) { /* ignore */ }
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      computeState: computeState,
      stageAt: stageAt,
      hat: hat,
      ladderNAt: ladderNAt,
      equationFor: equationFor,
      C_RATIO: C_RATIO, E_RATIO: E_RATIO, T_RATIO: T_RATIO,
      TOTAL_SEC: TOTAL_SEC, T_STRIKE: T_STRIKE, T_LADDER: T_LADDER,
      TAU_MAX_MF: TAU_MAX_MF, MF: MF, CHI_F: CHI_F, H_MAX: H_MAX
    };
  }
})();
