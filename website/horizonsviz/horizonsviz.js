/*
 * horizonsviz/horizonsviz.js — horizon-merger visualisation
 *
 * Standalone page renderer for horizonsviz/index.html, a sibling of
 * binary/binary-shader.js (same chrome, URL contract and robustness
 * patterns). Technique: per-pixel ray marching of a signed-distance field
 * in the fragment shader — two spheres joined by a polynomial smooth-min
 * (smooth union), so the pair can touch and fuse through a neck into one
 * remnant sphere with no pop. The spheres are drawn near-black with an
 * amber Fresnel rim (photon-ring edge) and a faint latitude/longitude
 * grid over the surface so stretching through the neck is visible. There
 * is NO accretion disk and NO matter anywhere: a vacuum merger has none.
 *
 * Sphere convention (stated on the page): each horizon is replaced by the
 * sphere of radius r = sqrt(A / 4pi) with the SAME area. From the
 * isolated-Kerr estimates in website/data/area_theorem.json (BBH:0305):
 *   A1 = 14.768 M^2  -> r1 = 1.084 M
 *   A2 =  9.668 M^2  -> r2 = 0.877 M        Ai = 24.437 M^2
 *   Af = 39.222 M^2  -> rf = 1.767 M        Af/Ai = 1.605
 * The remnant sphere radius equals sqrt(r+^2 + a^2) exactly — an
 * area-equivalent sphere, not a horizon extent in any direction (a =
 * chi_f*Mf is the Kerr spin length parameter, NOT a polar radius; a
 * spheroid with semi-axes r+ and a would have area 21.53 M^2, not Af).
 * For the real remnant (chi_f = 0.692085, Mf = 0.952M): r+ = 1.722 Mf
 * = 1.639M in total-mass units, kappa-hat ~= 0.2096 from
 * website/data/horizons.json, and the true horizon embedding has
 * equatorial extent 2*Mf = 1.904M and polar extent ~= 1.476M. The
 * equal-area sphere discards that oblateness — it is a schematic
 * device, and the on-page caption says so.
 *
 * Tidal deformation (schematic): before the merge each sphere is stretched
 * into a volume-preserving prolate spheroid along an axis that LAGS the
 * line of centres by delta, trailing behind the orbital motion (tidal lag:
 * the bulge points slightly backward relative to the companion's current
 * position, as if aligned with the line of centres at the earlier phase
 * phi - delta; delta = clamp(Omega(d) * 0.12s, 0, 0.55 rad) with Omega the
 * visual orbital rate KOMEGA*d^-3/2 — ~5 deg at d = 7.2M, ~31 deg at touch).
 * It is a teardrop/egg biased along that lagged axis (the ellipsoid centre
 * is shifted slightly along it, see tidalDistance() in the shader), and the
 * surface grid shears tangentially by up to ~0.70*eps rad near the
 * companion-facing equator, so the warp reads as rotational dragging
 * rather than a static stretch. The fractional elongation
 * eps follows the Newtonian tidal scaling
 * eps_raw = 10 * (m_companion/m_self) * (r_self/d)^3, soft-capped at 0.34
 * (so it saturates near touch instead of diverging as d -> 0), and fades by
 * (1 - mergeBlend) as the individual horizons give way to the common
 * horizon. eps ~= 0.02 at d = 7.2M, ~0.08-0.10 at d = 4.2M and ~0.25-0.27 at
 * sphere touch (d = r1 + r2 = 1.96M), per hole (see computeState). Axial
 * semi-axis = r*(1+eps), transverse = r/sqrt(1+eps): volume is preserved
 * (exactly for this scaling, hence to first order). Real apparent horizons
 * in numerical relativity deform more strongly and a common horizon forms
 * before the individual horizons touch — that is not simulated here; the
 * elongation and the slightly earlier smooth-min neck are stand-ins.
 *
 * A(t) is a SCHEMATIC monotonic interpolation Ai -> Af during the merger
 * (smoothstep over t = 0.55..0.70); only its endpoints are the
 * isolated-Kerr estimates above. It is NOT a measured Horizons.h5
 * apparent-horizon area history.
 *
 * Timeline (t in [0,1], 24 s loop at 1x), centre separation in total-mass
 * units M (initial total mass = 1):
 *   0.00-0.20 Orbit     sep 7.2M -> ~5.8M, wide slow orbit
 *   0.20-0.35 Inspiral  sep -> 4.2M, orbital phase accelerates
 *   0.35-0.55 Touch     plunge, sep -> 1.85M; the spheres touch when
 *                       sep = r1+r2 = 1.961M, near the end of this band
 *   0.55-0.70 Merge     centres coincide, radii morph to rf, smooth-min
 *                       neck peaks mid-merger then relaxes; A(t) -> Af
 *   0.70-1.00 Settling  one sphere, damped wobble (visual tau = 0.10 in
 *                       t, period 0.075 in t; the real tau_220 ~= 12.33 Mf
 *                       is far faster and is stretched here so it can be
 *                       seen — see README)
 *
 * URL contract (binding for GIF capture, exactly as binary/):
 *   ?t=<0..1>   start / set timeline position
 *   ?still=1    render ONE static frame at t (no rAF loop); re-rendered
 *               on scrub / resize / stage jump / camera drag. Every
 *               shader uniform — including the auto-orbit camera — is a
 *               pure function of t in still mode (user drag offsets are
 *               0 until dragged), so stills are deterministic.
 *   (no params) autoplays, looping, with a slow auto-orbit camera.
 * window.__HZ_STATS__ = {playing, t, phase} is updated every frame.
 *
 * Robustness: WebGL -> 2D-canvas schematic fallback sharing
 * computeState(); prefers-reduced-motion -> static frame at t=0.35;
 * rAF paused when the tab is hidden; DPR capped at 2 with adaptive
 * back-off; drag / arrow keys orbit, wheel zooms, double-click resets.
 * Plain browser-global script, no dependencies. Also exports the pure
 * timeline functions via module.exports when available (Node tests).
 */
(function () {
  'use strict';

  /* ---------------- constants ---------------- */
  var TOTAL_SEC = 24.0;
  /* Isolated-Kerr areas (website/data/area_theorem.json, bbh0305), M^2: */
  var A1 = 14.768419316876832;
  var A2 = 9.668419800613497;
  var AI = A1 + A2;                    /* 24.43683911749033 */
  var AF = 39.2220696160392;
  var AREA_RATIO = AF / AI;            /* 1.60503858... */
  /* Equal-area sphere radii r = sqrt(A/4pi): */
  var R1 = Math.sqrt(A1 / (4 * Math.PI));   /* 1.08408... */
  var R2 = Math.sqrt(A2 / (4 * Math.PI));   /* 0.87715... */
  var RF = Math.sqrt(AF / (4 * Math.PI));   /* 1.76669... */
  var M1FRAC = 0.5497953688701543;     /* BBH:0305 initial mass fractions */
  var M2FRAC = 0.450204644189637;
  var MF = 0.9520329397043087;
  var CHI_F = 0.6920851868170271;
  var KAPPA_HAT = 0.2096;              /* kappa-hat(chi_f) ~ 0.20960, horizons.json grid */
  var TAU220_MF = 12.33;               /* real (2,2,0) damping time, Mf units */
  var KOMEGA = 28.0;                   /* visual Omega = KOMEGA * sep^-3/2 (rad/s), chirped into touch */
  var PHI0 = 2.00;                     /* orbital phase at t=0 (retuned after the chirp retiming:
                                          pair axis side-on near t=0.20/0.45/0.62, readable at 0.09/0.50/0.54) */
  var T_TOUCH0 = 0.35, T_MERGE0 = 0.55, T_MERGE1 = 0.70;
  var TAU_VIS = 0.10;                  /* settling e-folding, in t units (visual) */
  var PERIOD_VIS = 0.075;              /* settling period, in t units (visual) */
  var TIDE_K = 7.5;                    /* normalisation of the Newtonian tidal scaling eps_raw */
  var TIDE_CAP = 0.34;                 /* soft-cap asymptote for eps (saturates near touch) */
  var TIDE_SHIFT = 0.35;               /* teardrop bias: ellipsoid centre shifted this * eps * r
                                          toward the companion (shader uses the same fraction) */
  var TIDE_LAG_TAU = 0.12;             /* tidal-lag response time, visual seconds: delta = Omega(d)*tau */
  var TIDE_LAG_MAX = 0.55;             /* lag cap, rad (~31.5 deg) */
  var TIDE_TWIST = 0.70;               /* grid tangential shear coefficient: twist(rad) <= TIDE_TWIST*eps
                                          (shader hard-codes the same 0.70) */

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(a, b, x) {
    var s = clamp((x - a) / Math.max(b - a, 1e-9), 0, 1);
    return s * s * (3 - 2 * s);
  }

  /* ---------------- timeline profiles (pure functions of t) ---------------- */
  function sepAt(t) {
    t = clamp(t, 0, 1);
    if (t <= T_TOUCH0) {
      var s = t / T_TOUCH0;
      return 7.2 - 3.0 * Math.pow(s, 1.4);            /* 7.2 -> 4.2 */
    }
    if (t <= T_MERGE0) {
      var u = (t - T_TOUCH0) / (T_MERGE0 - T_TOUCH0);
      /* Chirp plunge profile (supersedes the old u^1.6): separation falls
         rapidly into the close regime (4.2M at t=0.35 -> ~2.9M at t=0.45,
         ~2.36M at t=0.50) and then whirls there while closing slowly to
         touch (sep = r1+r2 = 1.961M at t~0.539, 1.85M at t=0.55). With
         Omega ∝ sep^-3/2 the pair spins up dramatically: ~0.29 orbits in
         t=0..0.1 vs ~1.42 orbits in t=0.44..0.54 (last 0.1 before touch),
         ~1.87 orbits in the last 15% before touch (t=0.39..0.54), ~3.7
         orbits total before the merger band. Anchors at t=0.35/0.55 and
         the touch time are unchanged. */
      return 4.2 - 2.35 * Math.pow(u, 0.85);          /* 4.2 -> 1.85 (touch at sep=1.961, t~0.54) */
    }
    if (t < T_MERGE1) {
      var u2 = (t - T_MERGE0) / (T_MERGE1 - T_MERGE0);
      return 1.85 * Math.pow(1 - u2, 1.25);           /* 1.85 -> 0 */
    }
    return 0;
  }
  function omegaSecAt(t) {
    if (t >= T_MERGE1) return 0;
    var sepEff = clamp(sepAt(Math.min(t, T_MERGE1)), 1.85, 7.2);
    var base = 1.15 * Math.pow(7.2 / sepEff, 1.80);    /* 0.183 turn/s -> 2.113 turn/s @ 1.85M */
    return base * (1 - smoothstep(T_MERGE0, 0.65, t));
  }
  function rippleAmpAt(t) {
    t = clamp(t, 0, 1);
    if (t < 0.35) return lerp(0.14, 0.28, smoothstep(0.0, 0.35, t));
    if (t < T_MERGE0) return lerp(0.28, 0.72, smoothstep(0.35, T_MERGE0, t));
    if (t < 0.62) return lerp(0.72, 1.00, smoothstep(T_MERGE0, 0.62, t));
    /* Zero floor + smooth cutoff: STRICTLY 0.000 for t >= 0.83 */
    return 1.00 * Math.exp(-(t - 0.62) / 0.048) * (1 - smoothstep(0.76, 0.83, t));
  }
  function rippleKAt(t) {
    var ratio = Math.max(omegaSecAt(Math.min(t, T_MERGE0)) / 1.15, 1);
    var k = 0.55 * Math.pow(ratio, 0.36);
    if (t >= T_MERGE0) k = lerp(k, 1.35, smoothstep(T_MERGE0, 0.72, t));
    return clamp(k, 0.55, 1.45);
  }
  function mergeBlendAt(t) {
    return smoothstep(T_MERGE0, T_MERGE1, t);
  }
  /* smooth-min strength: small before touch (no bridging of the gap),
     peaks mid-merger (the neck), relaxes to ~0.1 as the remnant becomes
     a single sphere (at coincidence smin would otherwise shrink it).
     The rise now starts at t = 0.50 (was 0.52) so a common-horizon neck
     begins to form just as the tidally elongated tips meet, slightly
     before the undeformed sphere centres reach d = r1 + r2 (t ~ 0.54). */
  function smoothKAt(t) {
    var up = smoothstep(0.50, 0.62, t);
    var down = 1 - smoothstep(0.64, 0.70, t);
    return 0.08 + 0.34 * up * down;
  }
  /* Schematic tidal elongation (fractional, per hole). Newtonian tidal
     scaling: distortion ~ (tidal acceleration across the hole)/(its own
     gravity) ~ (m_companion/m_self)*(r_self/d)^3, i.e. roughly the
     (r_companion/d)^3 scaling since r_i is roughly proportional to m_i.
     Soft-capped: eps = CAP*raw/(CAP+raw) (behaves like raw when small,
     saturates at CAP near touch instead of diverging as d -> 0; d is
     also clamped below at sphere-touch separation). Fades with
     (1 - mergeBlend) as the individual horizons are replaced by the
     common horizon, so the settled remnant is again a sphere (plus the
     separate settling wobble). */
  function tidalEpsAt(selfR, selfFrac, compFrac, sep, blend) {
    var dEff = Math.max(sep, R1 + R2);
    var raw = TIDE_K * (compFrac / selfFrac) * Math.pow(selfR / dEff, 3.5);
    var capped = TIDE_CAP * raw / (TIDE_CAP + raw);
    return capped * (1 - clamp(blend, 0, 1));
  }
  /* Rotational tidal lag (rad), pure function of separation (hence of t).
     delta = clamp(Omega(d) * TIDE_LAG_TAU, 0, TIDE_LAG_MAX), with Omega the
     same visual orbital rate used for the phase table (KOMEGA * d^-3/2,
     rad/s) but evaluated at the clamped separation and WITHOUT the merger
     taper, so delta holds its touch value while eps fades through the
     merger instead of swinging back. ~0.087 rad (5 deg) at d = 7.2M,
     ~0.20 rad (11 deg) at 4.2M, capped at 0.55 rad (31.5 deg) at touch
     (reached at d ~2.1M). The lagged
     axis is the line of centres at the earlier orbital phase phi - delta:
     in (x,z) angle terms (orbital phase increases with phi) the axis is
     rotated by -delta from unit(c_companion - c_self) for each hole, i.e.
     it trails the companion's current direction. Both holes share the
     same delta (reported as lag1 = lag2). */
  function tidalLagAt(sep) {
    var dEff = Math.max(sep, R1 + R2);
    var omega = KOMEGA * Math.pow(dEff, -1.5);
    return clamp(omega * TIDE_LAG_TAU, 0, TIDE_LAG_MAX);
  }
  function ringOscAt(t) {
    if (t < T_MERGE1) return 0;
    var dt = t - T_MERGE1;
    return Math.exp(-dt / 0.045) * (1 - smoothstep(0.79, 0.85, t))
         * Math.cos(2 * Math.PI * dt / PERIOD_VIS);
  }
  /* Schematic area: monotonic Ai -> Af across the merger only. */
  function areaAt(t) {
    return AI + (AF - AI) * mergeBlendAt(t);
  }
  /* Auto-orbit camera (pure function of t; drag offsets added by the
     page, zero in still mode until the user drags). */
  function azimuthBaseAt(t) { return 0.75 + 1.05 * clamp(t, 0, 1); }
  function elevationBaseAt(t) {
    return 0.44 + 0.08 * Math.sin(2 * Math.PI * clamp(t, 0, 1) - 0.4);
  }
  function camDistAt(sep, r1, r2) {
    var extent = Math.max(sep * 0.5 + Math.max(r1, r2), RF);
    return clamp(2.4 + extent * 1.60, 6.4, 12.0);
  }

  /* Precomputed integrated table: phi(t); frozen after the merger. */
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
    { key: 'orbit', name: 'Orbit', t0: 0.00, t1: 0.20,
      text: 'Two horizon spheres (r1 = 1.084M, r2 = 0.877M from their areas) circle their centre of mass ' +
            'at \u2248 7.2M separation, still nearly round (tidal stretch \u2248 2%). No disk: vacuum.' },
    { key: 'inspiral', name: 'Inspiral', t0: 0.20, t1: 0.35,
      text: 'Waves shrink the orbit (\u2248 5.8M \u2192 4.2M); each horizon bulges toward its companion but lags ' +
            'behind the orbit (schematic tidal lag, \u2248 10% stretch by 4.2M) \u2014 area mostly arrives at merger.' },
    { key: 'touch', name: 'Touch', t0: 0.35, t1: 0.55,
      text: 'Plunge: whirling ever faster, the lagging tips meet before the sphere centres reach r1 + r2 \u2248 1.96M ' +
            '(near its end) and a neck starts to form. Still vacuum \u2014 no matter, no disk.' },
    { key: 'merge', name: 'Merge', t0: 0.55, t1: 0.70,
      text: 'Common horizon: the deformed horizons fuse through a smooth neck; the individual ' +
            'elongation fades as the common horizon takes over. A(t) is a schematic interpolation; ' +
            'endpoints are the isolated-Kerr estimates (Ai \u2192 Af, \u00D71.605).' },
    { key: 'settling', name: 'Settling', t0: 0.70, t1: 1.01,
      text: 'Remnant sphere r = 1.767M settles with a damped wobble; A<sub>f</sub>/A<sub>i</sub> = 1.605. Real: &chi;<sub>f</sub> &asymp; 0.692085, ' +
            '&kappa;&#770; &asymp; 0.210, &tau;<sub>220</sub> &asymp; 12.33 M<sub>f</sub> \u2014 wobble stretched.' }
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
    var ringOsc = ringOscAt(t);

    var cosP = Math.cos(phi), sinP = Math.sin(phi);
    /* barycentric centres along (cos phi, sin phi) in the xz-plane */
    var c1 = { x: sep * M2FRAC * cosP, y: 0, z: sep * M2FRAC * sinP };
    var c2 = { x: -sep * M1FRAC * cosP, y: 0, z: -sep * M1FRAC * sinP };

    /* Radii morph to the remnant radius through the merger, delayed
       (blend^2) so mid-merger the body is still an elongated peanut
       with a visible neck waist rather than an already-round blob;
       the settled sphere breathes slightly with the ringdown wobble. */
    var breath = 1 + 0.030 * ringOsc;
    var morph = blend * blend;
    var r1 = lerp(R1, RF, morph) * breath;
    var r2 = lerp(R2, RF, morph) * breath;

    /* Tidal elongation per hole + the (pure function of t) axes. axis12 is
       the true line of centres, hole 1 -> hole 2. The elongation/teardrop
       axis is axisLag12: the same direction rotated by -lag in orbital
       phase (trailing the motion, aligned with the line of centres at
       phi - lag). Hole 1 elongates toward +axisLag12, hole 2 toward
       -axisLag12, so each bulge trails its companion's current direction
       by lag radians (same lag for both holes: lag1 = lag2 = lag).
       Both axes stay well defined (from phi) even as sep -> 0, by which
       point eps has faded to 0 with (1 - blend). */
    var axis12 = { x: -cosP, y: 0, z: -sinP };
    var lag = tidalLagAt(sep);
    var cosLagP = Math.cos(phi - lag), sinLagP = Math.sin(phi - lag);
    var axisLag12 = { x: -cosLagP, y: 0, z: -sinLagP };
    var eps1 = tidalEpsAt(R1, M1FRAC, M2FRAC, sep, blend);
    var eps2 = tidalEpsAt(R2, M2FRAC, M1FRAC, sep, blend);

    var area = areaAt(t);
    var camDist = camDistAt(sep, r1, r2);
    /* loop crossfade: fade out at the end; fade in from a 25% floor so a
       still at exactly t=0 is dimmed but never black (and no flash cut) */
    var fadeIn = 0.25 + 0.75 * smoothstep(0.0, 0.016, t);
    var fadeOut = 1 - smoothstep(0.982, 1.0, t);
    var fade = Math.min(fadeIn, fadeOut);

    return {
      t: t, sep: sep, phi: phi,
      c1: c1, c2: c2, r1: r1, r2: r2,
      eps1: eps1, eps2: eps2, axis12: axis12, axisLag12: axisLag12,
      lag: lag, lag1: lag, lag2: lag, lagDeg: lag * 180 / Math.PI,
      tidalShift: TIDE_SHIFT, tidalTwist: TIDE_TWIST,
      blend: blend, kSmooth: smoothKAt(t), ringOsc: ringOsc,
      area: area, areaRatio: area / AI,
      camDist: camDist,
      azimuthBase: azimuthBaseAt(t), elevationBase: elevationBaseAt(t),
      mergeGlow: Math.sin(Math.PI * clamp(blend, 0, 1)),
      rippleAmp: rippleAmpAt(t), rippleK: rippleKAt(t),
      fade: fade, stage: stageAt(t)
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
    'uniform vec3 uAxis;',   /* LAGGED elongation axis hole1 -> hole2: line of centres
                                rotated by -lag trailing orbital motion (pure function of t);
                                hole 1 elongates along +uAxis, hole 2 along -uAxis */
    'uniform float uEps1;',  /* tidal elongation of hole 1 toward hole 2 */
    'uniform float uEps2;',  /* tidal elongation of hole 2 toward hole 1 */
    'uniform float uR1;',
    'uniform float uR2;',
    'uniform float uK;',
    'uniform float uWobble;',
    'uniform float uPhase;',
    'uniform float uBlend;',
    'uniform float uMergeGlow;',
    'uniform float uRippleAmp;',
    'uniform float uRippleK;',
    'uniform float uFade;',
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
    '/* background starfield is deliberately NOT gravitationally deflected:',
    '   this raymarcher casts straight camera rays (no gravitational lensing',
    '   or geodesic bending in this schematic), and deflecting only the backdrop would risk artifacts',
    '   without adding horizon information. So: plain procedural stars. */',
    'vec3 background(vec3 dir) {',
    '  float h = dir.y * 0.5 + 0.5;',
    '  vec3 col = mix(vec3(0.006, 0.0045, 0.012), vec3(0.0015, 0.003, 0.008), h);',
    '  col += starLayer(dir, 34.0, 0.910, 0.105) * 1.15;',
    '  col += starLayer(dir, 72.0, 0.955, 0.075) * 1.25;',
    '  col += starLayer(dir, 13.0, 0.935, 0.120) * 0.80;',
    '  return col * 0.65;',
    '}',
    '',
    '/* polynomial smooth-min (smooth union); k = 0 -> plain min */',
    'float smin(float a, float b, float k) {',
    '  float h = clamp(0.5 + 0.5 * (b - a) / max(k, 1e-4), 0.0, 1.0);',
    '  return mix(b, a, h) - k * h * (1.0 - h);',
    '}',
    'vec3 wobbleScale() {',
    '  return vec3(1.0 + 0.075 * uWobble, 1.0 - 0.045 * uWobble, 1.0 - 0.028 * uWobble);',
    '}',
    '/* Tidally deformed horizon: volume-preserving prolate spheroid elongated',
    '   along toward (unit axis to the companion). Local coords rel to the',
    '   centre shifted slightly toward the companion (teardrop bias, 0.35*eps*r):',
    '   axial semi-axis r*(1+eps), transverse r/sqrt(1+eps) — the sample point is',
    '   mapped back to sphere coords by scaling the axial coordinate by',
    '   1/(1+eps) and the transverse by sqrt(1+eps). Dividing by sqrt(1+eps)',
    '   (the largest singular value of that map) makes the result a',
    '   conservative distance underestimate, safe for sphere tracing. */',
    'float tidalDist(vec3 q, vec3 c, float r, vec3 toward, float eps) {',
    '  vec3 cc = c + toward * (0.35 * eps * r);',
    '  vec3 rel = q - cc;',
    '  float ax = dot(rel, toward);',
    '  vec3 tr = rel - toward * ax;',
    '  vec3 tp = toward * (ax / (1.0 + eps)) + tr * sqrt(1.0 + eps);',
    '  return (length(tp) - r) / sqrt(1.0 + eps);',
    '}',
    'float scene(vec3 p) {',
    '  vec3 sc = wobbleScale();',
    '  vec3 q = p / sc;',
    '  /* tidal axis in q-space (wobble is zero whenever eps > 0, so this is',
    '     just uAxis in practice; eps has faded to 0 by the settling phase) */',
    '  vec3 axisQ = normalize(uAxis / sc);',
    '  float d1 = tidalDist(q, uC1 / sc, uR1, axisQ, uEps1);',
    '  float d2 = tidalDist(q, uC2 / sc, uR2, -axisQ, uEps2);',
    '  return smin(d1, d2, uK) * 0.98;',
    '}',
    'vec3 calcNormal(vec3 p) {',
    '  vec2 k = vec2(1.0, -1.0);',
    '  float e = 0.002;',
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
    '  uv.y -= 0.05; /* shift scene up slightly, clear of the bottom panels */',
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
    '  /* sphere-trace the smooth-union SDF */',
    '  vec3 p = camPos;',
    '  float tN = 0.0;',
    '  bool hit = false;',
    '  for (int i = 0; i < 110; i++) {',
    '    float d = scene(p);',
    '    if (d < 0.0012 + 0.0008 * tN) { hit = true; break; }',
    '    float step = clamp(d * 0.9, 0.02, 2.0);',
    '    tN += step;',
    '    p = camPos + rd * tN;',
    '    if (tN > 45.0) break;',
    '  }',
    '',
    '  vec3 col;',
    '  if (!hit) {',
    '    col = background(rd);',
    '  } else {',
    '    vec3 hitP = p;',
    '    vec3 N = calcNormal(hitP);',
    '    vec3 V = normalize(camPos - hitP);',
    '    vec3 L = normalize(vec3(-0.45, 0.75, 0.55));',
    '    float diff = max(dot(N, L), 0.0);',
    '    float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);',
    '    float fresSharp = pow(1.0 - max(dot(N, V), 0.0), 6.0);',
    '    /* deep obsidian black hole cores */',
    '    col = vec3(0.0004, 0.0006, 0.0012) + diff * vec3(0.0020, 0.0028, 0.0042);',
    '    /* latitude/longitude grid: direction from the nearer centre,',
    '       blended toward the origin through the merger so the grid',
    '       stretches across the neck instead of tearing at a seam (the',
    '       nearer-centre weight is widened to +/-1.8 in d1-d2 so the source',
    '       hands over smoothly across the deformed neck, avoiding a kink); the',
    '       frame co-rotates with the binary (uPhase). The direction is taken',
    '       in the same tidally deformed local coordinates as the SDF',
    '       (axial component scaled by 1/(1+eps), transverse by sqrt(1+eps),',
    '       from the shifted ellipsoid centre), so grid lines stretch with',
    '       the deformed surface instead of clinging to the undeformed sphere. */',
    '    vec3 c1s = uC1 + uAxis * (0.35 * uEps1 * uR1);',
    '    vec3 c2s = uC2 - uAxis * (0.35 * uEps2 * uR2);',
    '    float d1r = length(hitP - c1s) - uR1;',
    '    float d2r = length(hitP - c2s) - uR2;',
    '    float wNear = smoothstep(-1.8, 1.8, d1r - d2r);',
    '    vec3 cN = mix(c1s, c2s, wNear);',
    '    float epsN = mix(uEps1, uEps2, wNear);',
    '    vec3 gridSrc = mix(cN, vec3(0.0), uBlend);',
    '    vec3 ldRaw = hitP - gridSrc + vec3(1e-5);',
    '    float ldAx = dot(ldRaw, uAxis);',
    '    vec3 ldTr = ldRaw - uAxis * ldAx;',
    '    vec3 ld = normalize(uAxis * (ldAx / (1.0 + epsN)) + ldTr * sqrt(1.0 + epsN));',
    '    float cp = cos(-uPhase), sp = sin(-uPhase);',
    '    vec3 lg = vec3(cp * ld.x - sp * ld.z, ld.y, sp * ld.x + cp * ld.z);',
    '    /* tangential shear (rotational dragging of the surface grid): rotate',
    '       the local longitude by a small trailing twist that grows with eps,',
    '       peaks at the equator (1-lg.y^2: nil at the poles) on the side',
    '       facing the companion (faceX = -1 for hole 1, +1 for hole 2 in this',
    '       co-rotating frame, blended by wNear), and vanishes on the far side.',
    '       Max twist = 0.70*eps rad (~6 deg at eps=0.15, ~10 deg at touch).',
    '       Rotating lg.xz by +twist shifts iso-longitude contours to smaller',
    '       longitude = trailing behind the orbital motion. */',
    '    float faceX = mix(-1.0, 1.0, wNear);',
    '    float horizLen = length(lg.xz) + 1e-5;',
    '    float facing = clamp(0.5 + 0.5 * dot(lg.xz / horizLen, vec2(faceX, 0.0)), 0.0, 1.0);',
    '    float twist = 0.70 * epsN * (1.0 - lg.y * lg.y) * facing;',
    '    float ctw = cos(twist), stw = sin(twist);',
    '    float lgx2 = ctw * lg.x - stw * lg.z;',
    '    float lgz2 = stw * lg.x + ctw * lg.z;',
    '    lg.x = lgx2; lg.z = lgz2;',
    '    float lon = atan(lg.z, lg.x);',
    '    float lonLine = gridLine(lon / 6.2831853 * 12.0, 0.015, 0.10)',
    '                  * (0.45 + 0.55 * (1.0 - abs(lg.y)));',
    '    float latCoord = asin(clamp(lg.y, -1.0, 1.0)) / 0.5235988;',
    '    float latLine = gridLine(latCoord, 0.02, 0.13);',
    '    float equator = smoothstep(0.10, 0.02, abs(lg.y));',
    '    float grid = max(max(lonLine, latLine) * 0.85, equator * 0.55);',
    '    col += vec3(0.38, 0.60, 0.90) * grid * (0.032 + 0.065 * fres + 0.08 * uMergeGlow);',
    '    /* crisp warm-gold/white photon-ring limb */',
    '    float fresCore = pow(1.0 - max(dot(N, V), 0.0), 5.5);',
    '    col += vec3(1.0, 0.62, 0.28) * fres * 0.30;',
    '    col += vec3(1.0, 0.82, 0.56) * fresCore * 0.95;',
    '    /* faint warm light on the neck while the common horizon forms */',
    '    col += vec3(1.0, 0.60, 0.26) * uMergeGlow * 0.14',
    '         * exp(-dot(hitP, hitP) * 0.45) * (0.35 + 0.65 * diff);',
    '  }',
    '',
    '  /* Retarded two-armed spiral gravitational-wave emission (fades cleanly to zero by t=0.83) */',
    '  if (uRippleAmp > 0.003 && abs(rd.y) > 0.0001) {',
    '    float tp = -camPos.y / rd.y;',
    '    if (tp > 0.0 && (!hit || tp < tN)) {',
    '      vec3 hp = camPos + rd * tp;',
    '      float rho = length(hp.xz);',
    '      if (rho > 1.5 && rho < 16.0) {',
    '        float th = atan(hp.z, hp.x);',
    '        float sp = 2.0 * th + uRippleK * rho - 2.0 * uPhase;',
    '        float crest = pow(max(cos(sp), 0.0), 3.0);',
    '        float decay = exp(-rho * 0.22) * smoothstep(1.8, 3.6, rho);',
    '        col += vec3(0.55, 0.72, 1.00) * crest * decay * uRippleAmp * 0.065;',
    '      }',
    '    }',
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
      var names = ['uRes', 'uAzimuth', 'uElevation', 'uCamDist',
        'uC1', 'uC2', 'uAxis', 'uEps1', 'uEps2', 'uR1', 'uR2', 'uK', 'uWobble', 'uPhase', 'uBlend',
        'uMergeGlow', 'uRippleAmp', 'uRippleK', 'uFade'];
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
        gl.uniform3f(U.uAxis, st.axisLag12.x, st.axisLag12.y, st.axisLag12.z);
        gl.uniform1f(U.uEps1, st.eps1);
        gl.uniform1f(U.uEps2, st.eps2);
        gl.uniform1f(U.uR1, st.r1);
        gl.uniform1f(U.uR2, st.r2);
        gl.uniform1f(U.uK, st.kSmooth);
        gl.uniform1f(U.uWobble, st.ringOsc);
        gl.uniform1f(U.uPhase, st.phi);
        gl.uniform1f(U.uBlend, st.blend);
        gl.uniform1f(U.uMergeGlow, st.mergeGlow);
        gl.uniform1f(U.uRippleAmp, st.rippleAmp);
        gl.uniform1f(U.uRippleK, st.rippleK);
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
      stars.push({ x: rnd(), y: rnd(), r: 0.5 + rnd() * 1.3, warm: rnd() > 0.75 });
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
            persp: persp,
            toward: toward
          };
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
            ? 'rgba(255,232,200,0.65)'
            : 'rgba(195,220,255,0.65)';
          ctx.beginPath();
          ctx.arc(stt.x * W, stt.y * H, stt.r * (S / 900 + 0.4) + 0.4, 0, 6.2832);
          ctx.fill();
        }
        /* schematic spheroids, far to near; the same dark fill makes the
           overlapping pair read as one body through the merger. The 2D
           fallback draws the projected silhouette ellipse of the same
           tidally elongated, centre-shifted spheroid used in the WebGL SDF
           (orthographic silhouette of a spheroid: Q = B^2 I + (A^2-B^2) pa pa^T
           in screen basis, eigen-decomposed below). With eps = 0 this
           reduces exactly to the old disc. */
        var holes = [
          { c: st.c1, r: st.r1, eps: st.eps1 || 0, toward: st.axisLag12 },
          { c: st.c2, r: st.r2, eps: st.eps2 || 0,
            toward: { x: -st.axisLag12.x, y: -st.axisLag12.y, z: -st.axisLag12.z } }
        ];
        holes.sort(function (a, b) {
          return project(a.c).toward - project(b.c).toward;
        });
        function drawHole(h) {
          var shiftFrac = (typeof st.tidalShift === 'number') ? st.tidalShift : 0.35;
          var cc = {
            x: h.c.x + h.toward.x * shiftFrac * h.eps * h.r,
            y: h.c.y + h.toward.y * shiftFrac * h.eps * h.r,
            z: h.c.z + h.toward.z * shiftFrac * h.eps * h.r
          };
          var pc = project(cc);
          var R = h.r * scale0 * pc.persp;
          if (R < 1) return;
          var semiAx = h.r * (1 + h.eps);
          var semiTr = h.r / Math.sqrt(1 + h.eps);
          var upW = { x: pfwd.x * Math.sin(el), y: Math.cos(el), z: pfwd.z * Math.sin(el) };
          var pax = h.toward.x * right.x + h.toward.y * right.y + h.toward.z * right.z;
          var pay = -(h.toward.x * upW.x + h.toward.y * upW.y + h.toward.z * upW.z);
          var dd = semiAx * semiAx - semiTr * semiTr;
          var qxx = semiTr * semiTr + dd * pax * pax;
          var qyy = semiTr * semiTr + dd * pay * pay;
          var qxy = dd * pax * pay;
          var avg = 0.5 * (qxx + qyy);
          var disc = Math.sqrt(Math.max(0, 0.25 * (qxx - qyy) * (qxx - qyy) + qxy * qxy));
          var lamMax = Math.max(0, avg + disc), lamMin = Math.max(0, avg - disc);
          var semiMajor = Math.sqrt(lamMax) * scale0 * pc.persp;
          var semiMinor = Math.sqrt(lamMin) * scale0 * pc.persp;
          var v1x = lamMax - qyy, v1y = qxy, v2x = qxy, v2y = lamMax - qxx;
          var evx = (v1x * v1x + v1y * v1y >= v2x * v2x + v2y * v2y) ? v1x : v2x;
          var evy = (v1x * v1x + v1y * v1y >= v2x * v2x + v2y * v2y) ? v1y : v2y;
          var rot = (evx === 0 && evy === 0) ? 0 : Math.atan2(evy, evx);
          var maxSemi = Math.max(semiMajor, semiMinor, R);
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(pc.x, pc.y, semiMajor, semiMinor, rot, 0, 6.2832);
          ctx.clip();
          ctx.fillStyle = '#04060b';
          ctx.fillRect(pc.x - maxSemi, pc.y - maxSemi, maxSemi * 2, maxSemi * 2);
          /* faint latitude/longitude grid, clipped to the disc */
          ctx.strokeStyle = 'rgba(140,180,255,0.30)';
          ctx.lineWidth = Math.max(1, S * 0.0025);
          var fr, latY;
          for (fr = -0.75; fr <= 0.75; fr += 0.25) {
            ctx.beginPath();
            ctx.ellipse(pc.x, pc.y + fr * R, R * Math.sqrt(Math.max(0, 1 - fr * fr)),
              R * 0.22, 0, 0, 6.2832);
            ctx.stroke();
          }
          for (fr = -0.75; fr <= 0.75; fr += 0.25) {
            ctx.beginPath();
            ctx.ellipse(pc.x + fr * R, pc.y, R * 0.22,
              R * Math.sqrt(Math.max(0, 1 - fr * fr)), 0, 0, 6.2832);
            ctx.stroke();
          }
          latY = pc.y;
          ctx.strokeStyle = 'rgba(255,179,92,0.35)';
          ctx.beginPath();
          ctx.moveTo(pc.x - R, latY);
          ctx.lineTo(pc.x + R, latY);
          ctx.stroke();
          ctx.restore();
          /* amber Fresnel rim */
          ctx.beginPath();
          ctx.ellipse(pc.x, pc.y, semiMajor, semiMinor, rot, 0, 6.2832);
          ctx.lineWidth = Math.max(1.4, S * 0.006);
          ctx.strokeStyle = 'rgba(255,179,92,0.85)';
          ctx.shadowBlur = S * 0.02;
          ctx.shadowColor = 'rgba(255,180,92,0.9)';
          ctx.stroke();
          ctx.shadowBlur = 0;
        }
        drawHole(holes[0]);
        drawHole(holes[1]);
        if (st.fade < 0.999) {
          ctx.fillStyle = 'rgba(2,4,10,' + (1 - st.fade).toFixed(3) + ')';
          ctx.fillRect(0, 0, W, H);
        }
      }
    };
  }

  /* ---------------- page init ---------------- */
  function init() {
    var canvas = document.getElementById('horizonsviz-canvas');
    if (!canvas) return;
    var scrub = document.getElementById('horizonsviz-scrub');
    var playBtn = document.getElementById('horizonsviz-playpause');
    var speedSel = document.getElementById('horizonsviz-speed');
    var stageNameEl = document.getElementById('horizonsviz-stage-name');
    var stageTextEl = document.getElementById('horizonsviz-stage-text');
    var readoutEl = document.getElementById('horizonsviz-readout');
    var areaEl = document.getElementById('horizonsviz-area-readout');
    var stageBtns = document.querySelectorAll('.horizonsviz-stage-btn');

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

    /* user camera offsets (drag / keys / wheel), added to the auto-orbit
       base view in computeState(t); both zero until the user acts */
    var azOffset = 0, elOffset = 0, zoomFactor = 1;
    function viewFor(st) {
      var aspect = canvas.height > 0 ? canvas.width / canvas.height : 1.6;
      var extra = aspect < 0.8 ? 1.35 : (aspect < 1.1 ? 1.15 : 1.0);
      return {
        azimuth: st.azimuthBase + azOffset,
        elevation: clamp(st.elevationBase + elOffset, -1.25, 1.25),
        camDist: st.camDist * extra * zoomFactor
      };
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
          (st.sep > 0.05
            ? ' \u00B7 sep ' + st.sep.toFixed(1) + 'M'
            : ' \u00B7 remnant') +
          (st.eps1 > 0.01
            ? ' \u00B7 lag \u2248' + st.lagDeg.toFixed(0) + '\u00B0'
            : '') +
          ' \u00B7 ' + (st.t * TOTAL_SEC).toFixed(1) + 's';
      }
      if (areaEl) {
        areaEl.textContent =
          'A(t) \u2248 ' + st.area.toFixed(2) + ' M\u00B2 \u00B7 A/Ai = ' + st.areaRatio.toFixed(3) +
          ' \u00B7 Af/Ai = ' + AREA_RATIO.toFixed(3);
      }
      try { canvas.dataset.t = st.t.toFixed(4); } catch (e) { /* ignore */ }
      try {
        window.__HZ_STATS__ = {
          playing: !state.paused && !stillMode,
          t: st.t,
          phase: st.stage.name,
          phaseKey: st.stage.key,
          sep: st.sep,
          area: st.area,
          areaRatio: st.areaRatio,
          eps1: st.eps1,
          eps2: st.eps2,
          lag1: st.lag1,
          lag2: st.lag2,
          lagDeg: st.lagDeg
        };
      } catch (e) { /* ignore */ }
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
      try {
        if (window.__HZ_STATS__) window.__HZ_STATS__.playing = !p && !stillMode;
      } catch (e) { /* ignore */ }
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
    /* drag on canvas: azimuth/elevation offsets on the auto-orbit view,
       wheel zoom, double-click reset, arrow keys orbit (keyboard) */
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
    canvas.addEventListener('keydown', function (e) {
      var step = e.shiftKey ? 0.30 : 0.12;
      if (e.key === 'ArrowLeft') { azOffset += step; e.preventDefault(); }
      else if (e.key === 'ArrowRight') { azOffset -= step; e.preventDefault(); }
      else if (e.key === 'ArrowUp') { elOffset = clamp(elOffset + step * 0.7, -1.2, 1.2); e.preventDefault(); }
      else if (e.key === 'ArrowDown') { elOffset = clamp(elOffset - step * 0.7, -1.2, 1.2); e.preventDefault(); }
      else if (e.key === '+' || e.key === '=') { zoomFactor = clamp(zoomFactor * 0.9, 0.55, 1.9); e.preventDefault(); }
      else if (e.key === '-' || e.key === '_') { zoomFactor = clamp(zoomFactor * 1.11, 0.55, 1.9); e.preventDefault(); }
      else if (e.key === 'Home') { resetView(); e.preventDefault(); }
      else return;
      if (state.paused || stillMode) draw();
    });

    /* go */
    if (scrub) scrub.value = String(Math.round(state.t * 1000));
    setPaused(state.paused);
    draw();
    if (!state.paused && !stillMode) start();

    /* debug / integration handle (harmless) */
    try {
      window.HorizonsViz = {
        computeState: computeState,
        setT: function (tv) {
          state.t = clamp(tv, 0, 1);
          draw();
        },
        getState: function () { return computeState(state.t); },
        orbitsBeforeTouch: orbitsBefore(T_MERGE0)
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
      areaAt: areaAt,
      orbitsBeforeTouch: orbitsBefore(T_MERGE0),
      TOTAL_SEC: TOTAL_SEC,
      A1: A1, A2: A2, AI: AI, AF: AF, AREA_RATIO: AREA_RATIO,
      R1: R1, R2: R2, RF: RF,
      tidalEpsAt: tidalEpsAt, TIDE_K: TIDE_K, TIDE_CAP: TIDE_CAP, TIDE_SHIFT: TIDE_SHIFT,
      tidalLagAt: tidalLagAt, TIDE_LAG_TAU: TIDE_LAG_TAU, TIDE_LAG_MAX: TIDE_LAG_MAX,
      TIDE_TWIST: TIDE_TWIST,
      smoothKAt: smoothKAt,
      M1FRAC: M1FRAC, M2FRAC: M2FRAC, MF: MF, CHI_F: CHI_F, KAPPA_HAT: KAPPA_HAT
    };
  }
})();
