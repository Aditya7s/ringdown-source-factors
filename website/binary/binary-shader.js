/*
 * binary/binary-shader.js — binary black-hole merger visualisation
 *
 * Standalone page renderer for binary/index.html. Technique closely follows
 * hero/blackhole.js (single-hole version): per-pixel ray marching of
 * approximate null geodesics, d2p/dlambda2 = -1.5*|p x v|^2 * p/|p|^5,
 * with the acceleration here SUMMED over two moving point masses frozen
 * at their positions p1(t), p2(t) for the frame ("rays instant, centres
 * frozen at time t" — no retardation across the binary, an illustration
 * approximation). VACUUM merger: there is NO accretion disk around either
 * hole or the remnant. The visual is the gravitationally lensed starfield
 * (escaped rays sample the background along their BENT final direction),
 * the black shadows, per-centre photon-ring glow at closest approach, and
 * faint GW ripple rings marking orbital-plane crossings. Through merger
 * the two centres are driven smoothly together (m1 -> Mf, m2 -> 0), so
 * the two shadows crossfade into a single remnant shadow with no pop.
 *
 * Tidal deformation with rotational lag (schematic, mirrors horizonsviz):
 * before the merger each capture/photon region is stretched into a
 * volume-preserving prolate spheroid (axial semi-axis (1+eps), transverse
 * 1/sqrt(1+eps)) whose centre is shifted 0.35*eps*r toward the companion
 * (teardrop bias), along an axis that LAGS the line of centres by
 * delta = clamp(Omega(d)*0.05s, 0, 0.58 rad) trailing the orbital motion
 * (axis at phase phi-delta: ~5deg at 14M, ~17deg at 6M, ~32deg near plunge).
 * eps is a mass-weighted, soft-capped profile normalised to ~0.02 at 14M,
 * ~0.10 at 6M and ~0.32 at 4.2M (see tidalProfileAt), faded to exactly 0
 * through the merger (by coalescence t~0.66) so the ringdown remnant is
 * undeformed.
 * The SAME deformed distance (tidalLen in the shader) drives the capture
 * test, the closest-approach glow and minD1/minD2, so the photon rings
 * follow the deformed shadow boundary by construction. Geodesic bending
 * keeps the undeformed centres/directions (summed point masses) but its
 * radial falloff uses the same warped distance, so the critical curve --
 * not just the capture surface -- follows the deformed masses; with
 * eps = 0 this is exactly the previous undeformed bending.
 *
 * Timeline (t in [0,1], 24 s loop at 1x):
 *   0.00-0.30 Orbit    sep 14M -> ~11.6M, slow wide orbit
 *   0.30-0.62 Inspiral sep -> 5M, Omega ~ sep^-3/2 integrated for phase
 *   0.62-0.70 Merger   sep -> 0, centres converge, coalescence flash ~0.66
 *   0.70-1.00 Ringdown single Kerr-like remnant, damped oscillation
 * Masses in total-mass units (M=1): q=1.22 (BBH:0305-like),
 * m1=0.5495, m2=0.4505, remnant Mf=0.952, chi_f=0.692085.
 *
 * URL contract (binding for GIF capture):
 *   ?t=<0..1>   start / set timeline position
 *   ?still=1    render ONE static frame at t (no rAF loop); re-rendered
 *               on scrub / resize / stage jump. All shader uniforms are a
 *               pure function of t, so stills are deterministic.
 *   (no params) autoplays, looping.
 *
 * Robustness: WebGL -> 2D-canvas schematic fallback sharing computeState();
 * prefers-reduced-motion -> static frame at t=0.35; rAF paused when the
 * tab is hidden; DPR capped at 2 with adaptive-resolution back-off.
 * Plain browser-global script, no dependencies. Also exports the pure
 * timeline functions via module.exports when available (Node tests).
 */
(function () {
  'use strict';

  /* ---------------- constants ---------------- */
  var TOTAL_SEC = 24.0;
  var Q = 1.22;
  var M1 = Q / (1 + Q);            /* 0.5495 (heavier) */
  var M2 = 1.0 / (1 + Q);          /* 0.4505 */
  var MF = 0.952;                  /* remnant mass (BBH:0305) */
  var CHI_F = 0.692085;
  var A1 = 0.60, A2 = 0.55;        /* illustrative component spins */
  var KOMEGA = 58.0;               /* visual Omega = KOMEGA * sep^-3/2 (rad/s) */
  var PHI0 = -0.78;                /* orbital phase at t=0 (chosen so the
                                      binary axis is ~side-on at t=0.15/0.50) */
  var T_INSP_END = 0.62, T_MERGE_END = 0.68, T_COAL = 0.66;
  var TIDE_SHIFT = 0.35;            /* teardrop bias: deformed centre shifted
                                       this * eps * r toward the lagged companion
                                       (shader + 2D fallback use the same fraction) */
  var TIDE_CAP = 0.36;              /* soft cap for per-hole eps */
  var TIDE_LAG_TAU = 0.05;          /* tidal-lag response time, visual seconds:
                                       delta = clamp(Omega(d)*tau, 0, TIDE_LAG_MAX) */
  var TIDE_LAG_MAX = 0.58;          /* lag cap, rad (~33 deg) */

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(a, b, x) {
    var s = clamp((x - a) / Math.max(b - a, 1e-9), 0, 1);
    return s * s * (3 - 2 * s);
  }
  /* ---------------- timeline profiles (pure functions of t) ---------------- */
  function sepAt(t) {
    t = clamp(t, 0, 1);
    if (t <= T_INSP_END) {
      var s = t / T_INSP_END;
      return 14.0 - 9.4 * Math.pow(s, 2.15);
    }
    if (t < T_MERGE_END) {
      /* steep post-Newtonian plunge from 4.6M through coalescence to 0 */
      var u = (t - T_INSP_END) / (T_MERGE_END - T_INSP_END);
      var g = 0.25 * u + 2.50 * u * u - 1.75 * u * u * u;
      return Math.max(0, 4.6 * (1 - g));
    }
    return 0;
  }
  function omegaSecAt(t) {
    t = clamp(t, 0, 1);
    var omegaPeak = KOMEGA * Math.pow(2.05, -1.5);
    if (t <= T_COAL) {
      var sepEff = clamp(sepAt(t), 2.05, 14.0);
      return KOMEGA * Math.pow(sepEff, -1.5);
    }
    /* Smoothly relax from plunge chirp peak to Kerr remnant (2,2,0) rate */
    var omegaRd = 13.5;
    return lerp(omegaPeak, omegaRd, smoothstep(T_COAL, T_MERGE_END + 0.03, t));
  }
  function mergeBlendAt(t) {
    return smoothstep(T_INSP_END, T_MERGE_END, t);
  }
  function flashAt(t) {
    var d1 = (t - T_COAL) / 0.012;
    var d2 = (t - (T_COAL - 0.01)) / 0.03;
    return Math.exp(-d1 * d1) + 0.35 * Math.exp(-d2 * d2);
  }
  function ringOscAt(t) {
    if (t < T_MERGE_END) return 0;
    var dt = t - T_MERGE_END;
    return Math.exp(-dt / 0.085) * Math.cos(2 * Math.PI * dt / 0.042);
  }
  function rippleAmpAt(t) {
    var a;
    if (t < 0.30) a = lerp(0.28, 0.45, smoothstep(0.0, 0.30, t));
    else if (t < T_INSP_END) a = lerp(0.45, 1.05, smoothstep(0.30, T_INSP_END, t));
    else if (t < T_MERGE_END) a = lerp(1.05, 2.15, smoothstep(T_INSP_END, T_COAL, t));
    else a = 2.15 * Math.exp(-(t - T_MERGE_END) / 0.11) + 0.05;
    return a;
  }
  function rippleKAt(t) {
    var ratio = omegaSecAt(t) / (KOMEGA * Math.pow(14, -1.5));
    var k = 0.62 * Math.pow(Math.max(ratio, 1), 0.72);
    if (t >= T_MERGE_END) k = lerp(k, 2.5, smoothstep(T_MERGE_END, T_MERGE_END + 0.04, t));
    return clamp(k, 0.62, 3.4);
  }
  /* Schematic tidal elongation profile eps_bar(d), mean over the two holes,
     normalised to ~0.02 at 14M, ~0.10 at 6M, ~0.32 at 4.2M (deep plunge),
     soft-saturating at 0.34 below 3.2M. The underlying tidal scaling in
     horizonsviz is eps_raw ~ (m_companion/m_self)*(r_self/d)^3, soft-capped;
     here the pure cubic is too steep between 14M and 6M for this wider
     binary (it would give 0.25 at 6M for 0.02 at 14M), so the profile is a
     log-log (local power-law) interpolation through the anchor points
     above: local exponent ~1.9 wide, steepening to ~3.1 through plunge
     (6M -> 4.2M), then flattening into the cap. It is a schematic
     normalisation, not a derived NR result (see README). Per hole the
     profile is multiplied by the mass-weighted factor below and capped. */
  var TIDE_D = [3.2, 4.2, 6.0, 14.0];
  var TIDE_E = [0.34, 0.32, 0.10, 0.02];
  function tidalProfileAt(sep) {
    if (!(sep > TIDE_D[0])) return TIDE_E[0];
    if (sep >= TIDE_D[TIDE_D.length - 1]) return TIDE_E[TIDE_E.length - 1];
    for (var i = 0; i < TIDE_D.length - 1; i++) {
      if (sep <= TIDE_D[i + 1]) {
        var f = (Math.log(sep) - Math.log(TIDE_D[i])) /
                (Math.log(TIDE_D[i + 1]) - Math.log(TIDE_D[i]));
        return Math.exp(lerp(Math.log(TIDE_E[i]), Math.log(TIDE_E[i + 1]), f));
      }
    }
    return TIDE_E[TIDE_E.length - 1];
  }
  /* Mass-weighted per-hole factor: (m_companion/m_self)*(r_capture,self/r_ref)^3
     with r_capture = 2.04*m and r_ref = 1.02 (m=0.5). Gives ~1.09 for the
     heavier hole and ~0.89 for the lighter one (mean ~0.99), so the anchor
     values above describe the pair mean. */
  function tidalWeight(selfM, compM) {
    return (compM / selfM) * Math.pow(2.04 * selfM / 1.02, 3);
  }
  function tidalEpsAt(selfM, compM, sep, blend) {
    var eps = Math.min(tidalProfileAt(sep) * tidalWeight(selfM, compM), TIDE_CAP);
    /* Fade out through the merger: 1 at blend <= 0.08 (t <= ~0.63, so the
       plunge peak survives), 0 at blend >= 0.65 (t >= ~0.657) — exactly
       zero by coalescence (t ~ 0.66) and throughout ringdown. */
    var fade = 1 - smoothstep(0.08, 0.65, clamp(blend, 0, 1));
    return eps * fade;
  }
  /* Rotational tidal lag (rad), pure function of separation (hence of t):
     delta = clamp(Omega(d)*TIDE_LAG_TAU, 0, TIDE_LAG_MAX) with Omega the same
     visual orbital rate as the phase table (KOMEGA*d^-3/2, rad/s) evaluated
     at d clamped below at 4.0M (plunge floor), so delta holds near its cap
     while eps fades through the merger. ~0.086 rad (5 deg) at 14M, ~0.31 rad
     (17.5 deg) at 6M, ~0.56 rad (32 deg) at 4M. The lagged axis is the line
     of centres at the earlier orbital phase phi-delta (Omega > 0 here, so
     rotated by -delta*sign(Omega) = -delta): each bulge trails its
     companion's current direction, tips not aimed exactly at each other. */
  function tidalLagAt(sep) {
    var dEff = clamp(Math.max(sep, 2.8), 2.8, 14);
    var omega = KOMEGA * Math.pow(dEff, -1.5);
    return clamp(omega * TIDE_LAG_TAU, 0, TIDE_LAG_MAX);
  }

  /* Precomputed integrated table: phi(t); wave phase = 2*phi.
     Integration in seconds domain: d(phi)/dt_norm = Omega_sec * TOTAL_SEC. */
  var TABLE_N = 2401;
  var phiTable = new Float64Array(TABLE_N);
  (function buildTables() {
    var dt = 1 / (TABLE_N - 1);
    var phi = PHI0;
    for (var i = 0; i < TABLE_N; i++) {
      var t = i * dt;
      phiTable[i] = phi;
      if (i < TABLE_N - 1) {
        var tm = t + dt * 0.5;
        phi += omegaSecAt(tm) * TOTAL_SEC * dt;
      }
    }
  })();
  function tableAt(arr, t) {
    var x = clamp(t, 0, 1) * (TABLE_N - 1);
    var i = Math.floor(x), f = x - i;
    if (i >= TABLE_N - 1) return arr[TABLE_N - 1];
    return lerp(arr[i], arr[i + 1], f);
  }
  function orbitsBefore(tEnd) {
    return (tableAt(phiTable, tEnd) - PHI0) / (2 * Math.PI);
  }

  var STAGES = [
    { key: 'orbit', name: 'Orbit', t0: 0.00, t1: 0.30,
      text: 'Two black holes circle their common centre of mass on a wide orbit. ' +
            'Gravitational waves already carry away orbital energy, but at a separation of ~14M the inspiral is still slow.' },
    { key: 'inspiral', name: 'Inspiral', t0: 0.30, t1: 0.62,
      text: 'Gravitational-wave emission shrinks the orbit from ~14M toward ~5M. ' +
            'The orbital frequency climbs roughly as r<sup>&minus;3/2</sup> and the ripple wavelength shortens; starlight is lensed ever more strongly around the two shadows.' },
    { key: 'merger', name: 'Merger', t0: 0.62, t1: 0.70,
      text: 'The horizons overlap and coalesce into a single remnant, with a burst of gravitational radiation. ' +
            'The brief flash here is a schematic stand-in for the violent non-linear dynamics near coalescence.' },
    { key: 'ringdown', name: 'Ringdown', t0: 0.70, t1: 1.01,
      text: 'The remnant rings like a struck bell: its photon ring oscillates with a damped sinusoid. ' +
            'For BBH:0305 the real (2,2,0) mode has &chi;<sub>f</sub> &asymp; 0.69, M<sub>f</sub> &asymp; 0.952M and &tau;<sub>220</sub> &asymp; 12.3 M<sub>f</sub> \u2014 the oscillation is slowed here so it can be seen.' }
  ];
  function stageAt(t) {
    for (var i = 0; i < STAGES.length; i++) {
      if (t < STAGES[i].t1) return STAGES[i];
    }
    return STAGES[STAGES.length - 1];
  }

  /* Full per-frame state from t alone (shared by WebGL + 2D fallback). */
  function computeState(tNorm) {
    var t = clamp(isFinite(tNorm) ? tNorm : 0, 0, 1);
    var sep = sepAt(t);
    var phi = tableAt(phiTable, t);
    var blend = mergeBlendAt(t);
    var flash = flashAt(t);
    var ringOsc = ringOscAt(t);

    var cosP = Math.cos(phi), sinP = Math.sin(phi);
    /* barycentric centres along (cos phi, sin phi) in the xz-plane */
    var c1 = { x: sep * M2 * cosP, y: 0, z: sep * M2 * sinP };
    var c2 = { x: -sep * M1 * cosP, y: 0, z: -sep * M1 * sinP };

    var m1 = lerp(M1, MF, blend);
    var m2 = lerp(M2, 0, blend);
    var a1 = lerp(A1, CHI_F, blend);

    /* photon-ring (closest-approach) radii per centre; the remnant's
       radius oscillates in ringdown via ringOsc */
    var photon1 = (3.0 - 0.25 * a1) * m1 * (1 + 0.065 * ringOsc);
    var photon2 = (3.0 - 0.25 * A2) * m2;

    /* Tidal elongation + lagged axes (pure functions of t). axis12 is the
       true line of centres, hole 1 -> hole 2. The elongation/teardrop axis
       is axisLag12: the same direction rotated by -lag in orbital phase
       (trailing the motion, aligned with the line of centres at phi-lag;
       Omega > 0, so -delta*sign(Omega) = -lag). Hole 1 elongates toward
       +axisLag12, hole 2 toward -axisLag12, so each bulge trails its
       companion's current direction by lag radians (same lag for both:
       lag1 = lag2 = lag). eps1/eps2 fade to exactly 0 by coalescence
       (see tidalEpsAt) and are 0 for the ringdown remnant. Both axes stay well defined
       (from phi) even as sep -> 0, by which point eps has faded to 0. */
    var lag = tidalLagAt(sep);
    var cosLagP = Math.cos(phi - lag), sinLagP = Math.sin(phi - lag);
    var axis12 = { x: -cosP, y: 0, z: -sinP };
    var axisLag12 = { x: -cosLagP, y: 0, z: -sinLagP };
    var eps1 = tidalEpsAt(M1, M2, sep, blend);
    var eps2 = tidalEpsAt(M2, M1, sep, blend);

    var camDist = clamp(9.5 + sep * 0.72, 15.5, 20);
    /* loop crossfade: fade out at the end; fade in from a 25% floor so a
       still at exactly t=0 is dimmed but never black (and no flash cut) */
    var fadeIn = 0.25 + 0.75 * smoothstep(0.0, 0.016, t);
    var fadeOut = 1 - smoothstep(0.982, 1.0, t);
    var fade = Math.min(fadeIn, fadeOut);

    return {
      t: t, sep: sep, phi: phi, wavePhase: 2 * phi,
      c1: c1, c2: c2,
      m1: m1, m2: m2,
      eps1: eps1, eps2: eps2,
      axis12: axis12, axisLag12: axisLag12,
      lag: lag, lag1: lag, lag2: lag, lagDeg: lag * 180 / Math.PI,
      tidalShift: TIDE_SHIFT,
      photon1: photon1, photon2: photon2,
      camDist: camDist, flash: flash, ringOsc: ringOsc,
      rippleK: rippleKAt(t), rippleAmp: rippleAmpAt(t),
      blend: blend, fade: fade, stage: stageAt(t)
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
    'uniform vec3 uC1;',
    'uniform vec3 uC2;',
    'uniform vec3 uAxisLag;',   /* lagged tidal axis hole1->hole2 (see tidalLen) */
    'uniform float uEps1;',
    'uniform float uEps2;',
    'uniform float uM1;',
    'uniform float uM2;',
    'uniform float uPhoton1;',
    'uniform float uPhoton2;',
    'uniform float uPhase;',
    'uniform float uWavePhase;',
    'uniform float uRippleK;',
    'uniform float uRippleAmp;',
    'uniform float uFlash;',
    'uniform float uRingOsc;',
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
    '/* Tidally deformed distance to a centre: rel is measured from the',
    '   teardrop-shifted centre (c + toward*0.35*eps*2.04*m, computed in main);',
    '   the axial component is scaled by 1/(1+eps) and the transverse by',
    '   sqrt(1+eps), mapping the volume-preserving prolate spheroid (axial',
    '   semi-axis r*(1+eps), transverse r/sqrt(1+eps)) back to a sphere of',
    '   radius r. length(tp) < r therefore tests inside the deformed region',
    '   for ANY r (capture 2.04*m, photon radius), so capture, glow and the',
    '   minD photon-ring locus all follow the same deformed boundary.',
    '   eps = 0 reduces exactly to |rel|. sqEps = sqrt(1+eps) is passed in. */',
    'float tidalLen(vec3 rel, vec3 toward, float eps, float sqEps) {',
    '  float ax = dot(rel, toward);',
    '  vec3 tr = rel - toward * ax;',
    '  vec3 tp = toward * (ax / (1.0 + eps)) + tr * sqEps;',
    '  return length(tp);',
    '}',
    '',
    'void main() {',
    '  vec2 uv = vUv * 2.0 - 1.0;',
    '  float aspect = uRes.x / max(uRes.y, 1.0);',
    '  uv.x *= aspect;',
    '  uv.y -= 0.09; /* shift scene up, clear of the bottom panels */',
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
    '  vec3 p = camPos;',
    '  vec3 v = rd;',
    '  vec3 prevP = p;',
    '  vec3 accCol = vec3(0.0);',
    '  float trans = 1.0;',
    '  float minD1 = 100000.0;',
    '  float minD2 = 100000.0;',
    '  float minOrigin = 100000.0;',
    '  float glow = 0.0;',
    '  bool captured = false;',
    '  bool escaped = false;',
    '  /* teardrop-shifted centres + deformation factors (uniforms, so this',
    '     is once per pixel, not per step): hole 1 toward +uAxisLag, hole 2',
    '     toward -uAxisLag, each lagging behind its companion. */',
    '  vec3 c1s = uC1 + uAxisLag * (0.35 * uEps1 * 2.04 * uM1);',
    '  vec3 c2s = uC2 - uAxisLag * (0.35 * uEps2 * 2.04 * uM2);',
    '  float sqE1 = sqrt(1.0 + uEps1);',
    '  float sqE2 = sqrt(1.0 + uEps2);',
    '',
    '  for (int i = 0; i < 88; i++) {',
    '    vec3 rel1 = p - uC1;   /* undeformed: geodesic bending + step size */',
    '    vec3 rel2 = p - uC2;',
    '    float r21 = dot(rel1, rel1);',
    '    float r22 = dot(rel2, rel2);',
    '    float d1 = sqrt(r21);',
    '    float d2 = sqrt(r22);',
    '    /* deformed distances drive capture, glow and minD (photon rings) */',
    '    float deff1 = tidalLen(p - c1s, uAxisLag, uEps1, sqE1);',
    '    float deff2 = tidalLen(p - c2s, -uAxisLag, uEps2, sqE2);',
    '    minD1 = min(minD1, deff1);',
    '    minD2 = min(minD2, deff2);',
    '    minOrigin = min(minOrigin, length(p));',
    '    if (deff1 < 2.04 * uM1 || (uM2 > 0.01 && deff2 < 2.04 * uM2)) {',
    '      captured = true; break;',
    '    }',
    '    if (length(p) > max(48.0, uCamDist + 18.0) && i > 3) {',
    '      escaped = true; break;',
    '    }',
    '    float dmin = min(d1, d2);',
    '    float ds = clamp(0.075 * dmin, 0.045, 2.0);',
    '    vec3 hv1 = cross(rel1, v);',
    '    float h21 = dot(hv1, hv1);',
    '    float s1 = deff1 * deff1 + 0.01;   /* warped distance: bending follows the deformed mass distribution */',
    '    vec3 accel = -1.5 * uM1 * h21 * rel1 / (s1 * s1 * sqrt(s1));',
    '    if (uM2 > 0.001) {',
    '      vec3 hv2 = cross(rel2, v);',
    '      float h22 = dot(hv2, hv2);',
    '      float s2 = deff2 * deff2 + 0.01;',
    '      accel += -1.5 * uM2 * h22 * rel2 / (s2 * s2 * sqrt(s2));',
    '    }',
    '    float gd1 = (deff1 - uPhoton1) / (0.35 * uM1 + 0.04);',
    '    glow += trans * exp(-gd1 * gd1) * ds;',
    '    if (uM2 > 0.01) {',
    '      float gd2 = (deff2 - uPhoton2) / (0.35 * uM2 + 0.04);',
    '      glow += trans * exp(-gd2 * gd2) * ds;',
    '    }',
    '    v += accel * ds;',
    '    prevP = p;',
    '    p += v * ds;',
    '    if (prevP.y * p.y < 0.0) {',
    '      float tt2 = prevP.y / (prevP.y - p.y);',
    '      vec3 hit = mix(prevP, p, tt2);',
    '      /* True retarded outgoing quadrupole spiral: crests propagate',
    '         outward (+rho) as uWavePhase increases and trail behind',
    '         the rotating pair. */',
    '      float rho = length(hit.xz);',
    '      if (uRippleAmp > 0.003 && rho > 0.5 && rho < 36.0) {',
    '        float theta = atan(hit.z, hit.x);',
    '        float kEff = uRippleK * (1.0 + 0.18 * exp(-rho * 0.10));',
    '        float spPhase = 2.0 * theta + kEff * rho - uWavePhase;',
    '        float crest = pow(max(cos(spPhase), 0.0), 2.6);',
    '        float fineCrest = pow(max(cos(spPhase), 0.0), 8.0);',
    '        float decay = exp(-rho * 0.095) * smoothstep(0.7, 2.6, rho);',
    '        vec3 strainTint = mix(vec3(0.46, 0.66, 1.02), vec3(0.92, 0.84, 1.05), fineCrest);',
    '        vec3 rippleCol = strainTint * (0.65 * crest + 0.55 * fineCrest)',
    '                       * uRippleAmp * decay * 0.135;',
    '        accCol += trans * rippleCol;',
    '      }',
    '    }',
    '  }',
    '',
    '  vec3 col = accCol;',
    '  /* minD1/minD2 are minima of the DEFORMED distance deff, so the',
    '     timeout-shadow test and both explicit photon rings below follow',
    '     the tidally elongated shadow boundary, not the undeformed sphere. */',
    '  bool timeoutDark = (!captured && !escaped',
    '    && (minD1 < uPhoton1 + 0.40 * uM1',
    '        || (uM2 > 0.05 && minD2 < uPhoton2 + 0.40 * uM2))',
    '    && length(p) < 13.0);',
    '  if (!captured && !timeoutDark) {',
    '    /* lensed starfield: sample along the BENT final ray direction */',
    '    col += trans * background(normalize(v));',
    '  }',
    '  if (captured) { glow *= 0.02; }',
    '  else if (timeoutDark) { glow *= 0.05; }',
    '  col += vec3(1.05, 0.96, 0.80) * glow * 0.014',
    '         * max(1.0 + 0.50 * uRingOsc, 0.30);',
    '  /* merger flash halo around the coalescence point; suppressed for',
    '     captured rays so the merged shadow stays black */',
    '  float flashGlow = uFlash * exp(-minOrigin * minOrigin / 7.0);',
    '  if (captured) flashGlow *= 0.01;',
    '  else if (timeoutDark) flashGlow *= 0.15;',
    '  col += vec3(1.15, 0.95, 0.70) * flashGlow * 0.22 * (0.25 + 0.75 * trans);',
    '  /* photon rings per centre: white/amber lensed-starlight accents',
    '     (remnant ring radius+brightness oscillate in ringdown) */',
    '  float w1 = 0.13 * uM1 + 0.015;',
    '  float ringD1 = (minD1 - uPhoton1) / w1;',
    '  float ring1 = exp(-ringD1 * ringD1);',
    '  col += vec3(1.10, 0.96, 0.76) * ring1 * 0.65 * trans',
    '         * max(1.0 + 0.70 * uRingOsc, 0.25);',
    '  if (uM2 > 0.02) {',
    '    float w2 = 0.13 * uM2 + 0.015;',
    '    float ringD2 = (minD2 - uPhoton2) / w2;',
    '    float ring2 = exp(-ringD2 * ringD2);',
    '    col += vec3(1.10, 0.96, 0.76) * ring2 * 0.65 * trans',
    '           * clamp(uM2 * 2.2, 0.0, 1.0);',
    '  }',
    '',
    '  float vig = 1.0 - 0.45 * dot(vUv - 0.5, vUv - 0.5);',
    '  col *= clamp(vig, 0.65, 1.0);',
    '',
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
      var names = ['uRes', 'uAzimuth', 'uElevation', 'uCamDist',
        'uC1', 'uC2', 'uAxisLag', 'uEps1', 'uEps2', 'uM1', 'uM2',
        'uPhoton1', 'uPhoton2', 'uPhase',
        'uWavePhase', 'uRippleK', 'uRippleAmp', 'uFlash', 'uRingOsc', 'uFade'];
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
        gl.uniform3f(U.uC1, st.c1.x, st.c1.y, st.c1.z);
        gl.uniform3f(U.uC2, st.c2.x, st.c2.y, st.c2.z);
        var axLag = st.axisLag12 || st.axis12 || { x: 1, y: 0, z: 0 };
        gl.uniform3f(U.uAxisLag, axLag.x, axLag.y, axLag.z);
        gl.uniform1f(U.uEps1, st.eps1 || 0);
        gl.uniform1f(U.uEps2, st.eps2 || 0);
        gl.uniform1f(U.uM1, st.m1);
        gl.uniform1f(U.uM2, st.m2);
        gl.uniform1f(U.uPhoton1, st.photon1);
        gl.uniform1f(U.uPhoton2, st.photon2);
        gl.uniform1f(U.uPhase, st.phi);
        gl.uniform1f(U.uWavePhase, st.wavePhase);
        gl.uniform1f(U.uRippleK, st.rippleK);
        gl.uniform1f(U.uRippleAmp, st.rippleAmp);
        gl.uniform1f(U.uFlash, st.flash);
        gl.uniform1f(U.uRingOsc, st.ringOsc);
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
        var cx = W * 0.5, cy = H * 0.44;
        var az = view.azimuth, el = view.elevation;
        var camDist = view.camDist;
        /* camera basis (world): right / plane-forward / toward-camera */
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
        function circlePoints(centre, radius, n) {
          var pts = [];
          for (var j = 0; j <= n; j++) {
            var a = (j / n) * 2 * Math.PI;
            pts.push(project({
              x: centre.x + radius * Math.cos(a), y: 0,
              z: centre.z + radius * Math.sin(a)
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
        for (var s = 0; s < stars.length; s++) {
          var stt = stars[s];
          var tw = 0.55 + 0.45 * Math.sin(st.wavePhase * 0.05 + stt.ph);
          ctx.fillStyle = stt.warm
            ? 'rgba(255,232,200,' + (0.75 * tw).toFixed(3) + ')'
            : 'rgba(195,220,255,' + (0.75 * tw).toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(stt.x * W, stt.y * H, stt.r * (S / 900 + 0.4) + 0.4, 0, 6.2832);
          ctx.fill();
        }

        /* GW ripple rings in the orbital plane */
        if (st.rippleAmp > 0.01) {
          var lam = 2 * Math.PI / Math.max(st.rippleK, 0.05);
          var off = (st.wavePhase / Math.max(st.rippleK, 0.05)) % lam;
          for (var ri = 0; ri < 14; ri++) {
            var rr = off + ri * lam;
            if (rr > 38 || rr < 1.2) continue;
            var alpha2 = st.rippleAmp * 0.11 * Math.exp(-rr * 0.07);
            if (alpha2 < 0.005) continue;
            strokePts(circlePoints({ x: 0, y: 0, z: 0 }, rr, 72),
              'rgba(140,180,255,' + alpha2.toFixed(3) + ')', Math.max(1, S * 0.0035));
          }
        }

        /* Tidal lag in the fallback too: axisLag12 (line of centres rotated
           by -lag trailing the orbit) is hole 1's elongation direction;
           hole 2 elongates toward -axisLag12. With eps = 0 (ringdown) the
           ellipses below reduce exactly to the old discs. */
        var axLagF = st.axisLag12 || st.axis12 || { x: 1, y: 0, z: 0 };
        var holes = [
          { c: st.c1, m: st.m1, photon: st.photon1, remnant: true,
            eps: st.eps1 || 0, toward: axLagF },
          { c: st.c2, m: st.m2, photon: st.photon2, remnant: false,
            eps: st.eps2 || 0,
            toward: { x: -axLagF.x, y: -axLagF.y, z: -axLagF.z } }
        ];

        /* No disks in the fallback either: black shadow silhouette + photon
           ring only, over the starfield and GW ripple rings. The silhouette
           is the projected ellipse of the same tidally elongated,
           centre-shifted spheroid used in the WebGL capture test
           (orthographic silhouette: Q = B^2 I + (A^2-B^2) pa pa^T in the
           screen basis, eigen-decomposed below, as in horizonsviz). */
        function drawHole(h) {
          if (h.m <= 0.005 || h.photon <= 0.01) return;
          var shiftFrac = (typeof st.tidalShift === 'number') ? st.tidalShift : 0.35;
          var osc = h.remnant ? st.ringOsc : 0;
          var rBaseW = h.photon * 1.38 * (1 + 0.065 * osc); /* world units */
          var cc = {
            x: h.c.x + h.toward.x * shiftFrac * h.eps * rBaseW,
            y: h.c.y + h.toward.y * shiftFrac * h.eps * rBaseW,
            z: h.c.z + h.toward.z * shiftFrac * h.eps * rBaseW
          };
          var pc = project(cc);
          var sc = scale0 * pc.persp;
          var shadowR = rBaseW * sc;
          var semiAxW = rBaseW * (1 + h.eps);
          var semiTrW = rBaseW / Math.sqrt(1 + h.eps);
          var upW = { x: pfwd.x * Math.sin(el), y: Math.cos(el), z: pfwd.z * Math.sin(el) };
          var pax = h.toward.x * right.x + h.toward.y * right.y + h.toward.z * right.z;
          var pay = -(h.toward.x * upW.x + h.toward.y * upW.y + h.toward.z * upW.z);
          var dd = semiAxW * semiAxW - semiTrW * semiTrW;
          var qxx = semiTrW * semiTrW + dd * pax * pax;
          var qyy = semiTrW * semiTrW + dd * pay * pay;
          var qxy = dd * pax * pay;
          var avg = 0.5 * (qxx + qyy);
          var disc = Math.sqrt(Math.max(0, 0.25 * (qxx - qyy) * (qxx - qyy) + qxy * qxy));
          var lamMax = Math.max(0, avg + disc), lamMin = Math.max(0, avg - disc);
          var semiMajor = Math.sqrt(lamMax) * sc;
          var semiMinor = Math.sqrt(lamMin) * sc;
          var v1x = lamMax - qyy, v1y = qxy, v2x = qxy, v2y = lamMax - qxx;
          var evx = (v1x * v1x + v1y * v1y >= v2x * v2x + v2y * v2y) ? v1x : v2x;
          var evy = (v1x * v1x + v1y * v1y >= v2x * v2x + v2y * v2y) ? v1y : v2y;
          var rot = (evx === 0 && evy === 0) ? 0 : Math.atan2(evy, evx);
          var maxSemi = Math.max(semiMajor, semiMinor, shadowR);
          var fade2 = h.remnant ? 1 : clamp(h.m * 2.2, 0.2, 1);
          var ringA = clamp(fade2 * (1 + 0.4 * osc) * (1 + 0.15 * st.flash), 0, 1);
          /* faint lensed-starlight halo just outside the shadow */
          var halo = ctx.createRadialGradient(pc.x, pc.y, maxSemi * 0.9, pc.x, pc.y, maxSemi * 1.55);
          halo.addColorStop(0, 'rgba(240,225,190,0)');
          halo.addColorStop(0.55, 'rgba(240,225,190,' + (0.10 * fade2).toFixed(3) + ')');
          halo.addColorStop(1, 'rgba(240,225,190,0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(pc.x, pc.y, maxSemi * 1.55, 0, 6.2832);
          ctx.fill();
          /* shadow: ellipse-clipped black fill */
          var shG = ctx.createRadialGradient(pc.x, pc.y, maxSemi * 0.55, pc.x, pc.y, maxSemi * 1.02);
          shG.addColorStop(0, '#000000');
          shG.addColorStop(0.88, '#000000');
          shG.addColorStop(1, 'rgba(0,0,0,0.65)');
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(pc.x, pc.y, Math.max(semiMajor, 0.01), Math.max(semiMinor, 0.01), rot, 0, 6.2832);
          ctx.clip();
          ctx.fillStyle = shG;
          ctx.fillRect(pc.x - maxSemi, pc.y - maxSemi, maxSemi * 2, maxSemi * 2);
          ctx.restore();
          /* photon ring (white/amber) on the deformed silhouette,
             oscillating in ringdown */
          var ringF = 1.04 * (1 + 0.04 * osc);
          ctx.beginPath();
          ctx.ellipse(pc.x, pc.y, semiMajor * ringF, semiMinor * ringF, rot, 0, 6.2832);
          ctx.lineWidth = Math.max(1.2, S * 0.005);
          ctx.strokeStyle = 'rgba(255,240,205,' + (0.95 * ringA).toFixed(3) + ')';
          ctx.shadowBlur = S * 0.02;
          ctx.shadowColor = 'rgba(255,230,180,0.9)';
          ctx.stroke();
          ctx.shadowBlur = 0;
        }
        drawHole(holes[0]);
        drawHole(holes[1]);

        /* merger flash */
        if (st.flash > 0.02) {
          var po = project({ x: 0, y: 0, z: 0 });
          var fr = S * 0.34 * st.flash + 10;
          var fg = ctx.createRadialGradient(po.x, po.y, 2, po.x, po.y, fr);
          fg.addColorStop(0, 'rgba(255,242,214,' + (0.70 * Math.min(st.flash, 1)).toFixed(3) + ')');
          fg.addColorStop(0.35, 'rgba(255,208,145,' + (0.30 * Math.min(st.flash, 1)).toFixed(3) + ')');
          fg.addColorStop(1, 'rgba(255,220,170,0)');
          ctx.fillStyle = fg;
          ctx.fillRect(po.x - fr, po.y - fr, fr * 2, fr * 2);
        }

        if (st.fade < 0.999) {
          ctx.fillStyle = 'rgba(2,4,10,' + (1 - st.fade).toFixed(3) + ')';
          ctx.fillRect(0, 0, W, H);
        }
      }
    };
  }

  /* ---------------- page init ---------------- */
  function init() {
    var canvas = document.getElementById('binary-canvas');
    if (!canvas) return;
    var scrub = document.getElementById('binary-scrub');
    var playBtn = document.getElementById('binary-playpause');
    var speedSel = document.getElementById('binary-speed');
    var stageNameEl = document.getElementById('binary-stage-name');
    var stageTextEl = document.getElementById('binary-stage-text');
    var readoutEl = document.getElementById('binary-readout');
    var stageBtns = document.querySelectorAll('.binary-stage-btn');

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
      paused: stillMode || reduced /* autoplay unless still / reduced-motion */
    };

    var azimuth = 0.9, elevation = 0.48; /* ~27 deg, fixed camera */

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
        readoutEl.textContent =
          't = ' + st.t.toFixed(2) +
          ' · separation ' + (st.sep > 0.05 ? st.sep.toFixed(1) + 'M' : '— remnant —') +
          ' · ' + (st.t * TOTAL_SEC).toFixed(1) + 's / ' + TOTAL_SEC.toFixed(0) + 's loop';
      }
      try { canvas.dataset.t = st.t.toFixed(4); } catch (e) { /* ignore */ }
    }

    function draw() {
      fitCanvas();
      var st = computeState(state.t);
      try { renderer.draw(st, viewFor(st)); } catch (e) { /* never throw in frame */ }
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

    /* controls */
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
    /* drag on canvas: subtle azimuth/elevation orbit, double-click reset */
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

    /* go */
    if (scrub) scrub.value = String(Math.round(state.t * 1000));
    setPaused(state.paused);
    draw();
    if (!state.paused && !stillMode) start();

    /* debug / integration handle (harmless) */
    try {
      window.BinaryMerger = {
        computeState: computeState,
        setT: function (tv) {
          state.t = clamp(tv, 0, 1);
          draw();
        },
        getState: function () { return computeState(state.t); },
        orbitsBeforeInspiralEnd: orbitsBefore(T_INSP_END)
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
      sepAt: sepAt,
      stageAt: stageAt,
      orbitsBeforeInspiralEnd: orbitsBefore(T_INSP_END),
      tidalProfileAt: tidalProfileAt, tidalEpsAt: tidalEpsAt,
      tidalLagAt: tidalLagAt, tidalWeight: tidalWeight,
      TIDE_CAP: TIDE_CAP, TIDE_SHIFT: TIDE_SHIFT,
      TIDE_LAG_TAU: TIDE_LAG_TAU, TIDE_LAG_MAX: TIDE_LAG_MAX,
      TOTAL_SEC: TOTAL_SEC,
      M1: M1, M2: M2, MF: MF, CHI_F: CHI_F
    };
  }
})();
