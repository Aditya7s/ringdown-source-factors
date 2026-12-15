/*
 * binary/binary-shader.js — binary black-hole merger visualisation
 *
 * Standalone page renderer for binary/index.html. Technique closely follows
 * hero/blackhole.js (single-hole version): per-pixel ray marching of
 * approximate null geodesics, d2p/dlambda2 = -1.5*|p x v|^2 * p/|p|^5,
 * with the acceleration here SUMMED over two moving point masses frozen
 * at their positions p1(t), p2(t) for the frame ("rays instant, centres
 * frozen at time t" — no retardation across the binary, an illustration
 * approximation). Each centre carries its own accretion disk in the common
 * orbital plane y=0; plane crossings are shaded procedurally with
 * differential rotation, Doppler beaming / gravitational redshift and
 * turbulence, exactly as in the hero. Through merger the two centres are
 * driven smoothly together, the heavier hole's disk becomes the remnant
 * disk and the other disk fades out, so there is no pop.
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
  var KOMEGA = 90.0;               /* visual Omega = KOMEGA * sep^-3/2 (rad/s) */
  var PHI0 = -0.78;                /* orbital phase at t=0 (chosen so the
                                      binary axis is ~side-on at t=0.15/0.50) */
  var T_INSP_END = 0.62, T_MERGE_END = 0.68, T_COAL = 0.66;

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(a, b, x) {
    var s = clamp((x - a) / Math.max(b - a, 1e-9), 0, 1);
    return s * s * (3 - 2 * s);
  }
  function iscoRadius(a) {
    if (a <= 0.000001) return 6;
    var z1 = 1 + Math.pow(1 - a * a, 1 / 3) *
      (Math.pow(1 + a, 1 / 3) + Math.pow(1 - a, 1 / 3));
    var z2 = Math.sqrt(3 * a * a + z1 * z1);
    return 3 + z2 - Math.sqrt(Math.max(0, (3 - z1) * (3 + z1 + 2 * z2)));
  }

  /* ---------------- timeline profiles (pure functions of t) ---------------- */
  function sepAt(t) {
    t = clamp(t, 0, 1);
    if (t <= T_INSP_END) {
      var s = t / T_INSP_END;
      return 14 - 9 * Math.pow(s, 1.7);
    }
    if (t < T_MERGE_END) {
      /* cubic with g(0)=0, g(1)=1, g'(0) matching inspiral slope, g'(1)=0 */
      var u = (t - T_INSP_END) / (T_MERGE_END - T_INSP_END);
      var g = 0.296 * u + 2.408 * u * u - 1.704 * u * u * u;
      return Math.max(0, 5 * (1 - g));
    }
    return 0;
  }
  function omegaSecAt(t) {
    var sepEff = clamp(sepAt(t), 4.2, 14);
    return KOMEGA * Math.pow(sepEff, -1.5);
  }
  function diskRateAt(t) {
    var sep = sepAt(t);
    var heat = clamp((14 - sep) / 9, 0, 1);
    var r = 2.0 + 3.0 * Math.pow(heat, 1.2);
    /* merger spin-up / disruption bump, then ringdown settles */
    var u = (t - T_INSP_END) / Math.max(T_MERGE_END - T_INSP_END, 1e-9);
    if (t > T_INSP_END && t < T_MERGE_END) r += 2.5 * Math.sin(Math.PI * clamp(u, 0, 1));
    if (t >= T_MERGE_END) r = lerp(r, 3.2, smoothstep(T_MERGE_END, T_MERGE_END + 0.06, t));
    return r;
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
    if (t < 0.30) a = 0.38;
    else if (t < T_INSP_END) a = lerp(0.38, 0.80, smoothstep(0.30, T_INSP_END, t));
    else if (t < T_MERGE_END) a = lerp(0.80, 1.45, smoothstep(T_INSP_END, T_COAL, t));
    else a = 1.45 * Math.exp(-(t - T_MERGE_END) / 0.11) + 0.07;
    return a;
  }
  function rippleKAt(t) {
    var ratio = omegaSecAt(t) / (KOMEGA * Math.pow(14, -1.5));
    var k = 0.75 * Math.pow(Math.max(ratio, 1), 0.9);
    if (t >= T_MERGE_END) k = lerp(k, 2.3, smoothstep(T_MERGE_END, T_MERGE_END + 0.04, t));
    return clamp(k, 0.75, 2.9);
  }

  /* Precomputed integrated tables: phi(t), wave phase (=2*phi), disk phase.
     Integration in seconds domain: d(phi)/dt_norm = Omega_sec * TOTAL_SEC. */
  var TABLE_N = 2401;
  var phiTable = new Float64Array(TABLE_N);
  var diskTable = new Float64Array(TABLE_N);
  (function buildTables() {
    var dt = 1 / (TABLE_N - 1);
    var phi = PHI0, disk = 0;
    for (var i = 0; i < TABLE_N; i++) {
      var t = i * dt;
      phiTable[i] = phi;
      diskTable[i] = disk;
      if (i < TABLE_N - 1) {
        var tm = t + dt * 0.5;
        phi += omegaSecAt(tm) * TOTAL_SEC * dt;
        disk += diskRateAt(tm) * TOTAL_SEC * dt;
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
            'The orbital frequency climbs roughly as r\u2212\u00B3/\u00B2, the ripple wavelength shortens, and the accretion disks heat up as the holes spiral together.' },
    { key: 'merger', name: 'Merger', t0: 0.62, t1: 0.70,
      text: 'The horizons overlap and coalesce into a single remnant, with a burst of gravitational radiation. ' +
            'The bright flash and disrupted disk here are schematic stand-ins for the violent non-linear dynamics near coalescence.' },
    { key: 'ringdown', name: 'Ringdown', t0: 0.70, t1: 1.01,
      text: 'The remnant rings like a struck bell: its photon ring and disk oscillate with a damped sinusoid. ' +
            'For BBH:0305 the real (2,2,0) mode has \u03C7f \u2248 0.69, Mf \u2248 0.952M and \u03C4\u2082\u2082\u2080 \u2248 12.3 Mf \u2014 the oscillation is slowed here so it can be seen.' }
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
    var diskPhase = tableAt(diskTable, t);
    var blend = mergeBlendAt(t);
    var flash = flashAt(t);
    var ringOsc = ringOscAt(t);
    var heat = smoothstep(0.30, T_INSP_END, t);

    var cosP = Math.cos(phi), sinP = Math.sin(phi);
    /* barycentric centres along (cos phi, sin phi) in the xz-plane */
    var c1 = { x: sep * M2 * cosP, y: 0, z: sep * M2 * sinP };
    var c2 = { x: -sep * M1 * cosP, y: 0, z: -sep * M1 * sinP };

    /* centre velocities (world units / timeline-second), for Doppler tint */
    var eps = 0.0008;
    var dsepDt = (sepAt(Math.min(1, t + eps)) - sepAt(Math.max(0, t - eps))) /
                 (Math.min(1, t + eps) - Math.max(0, t - eps)) / TOTAL_SEC;
    var om = omegaSecAt(t);
    function centreVel(fracSign, frac) {
      /* d/dt [ fracSign*frac*sep*(cos,sin) ] */
      var a = fracSign * frac;
      return {
        x: a * (dsepDt * cosP - sep * om * sinP),
        y: 0,
        z: a * (dsepDt * sinP + sep * om * cosP)
      };
    }
    var v1 = centreVel(1, M2), v2 = centreVel(-1, M1);
    if (t >= T_MERGE_END) { v1 = { x: 0, y: 0, z: 0 }; v2 = { x: 0, y: 0, z: 0 }; }

    var m1 = lerp(M1, MF, blend);
    var m2 = lerp(M2, 0, blend);
    var a1 = lerp(A1, CHI_F, blend);

    /* disk outer edge grows with separation (tidal truncation at small sep) */
    var outerFac = clamp(sep * 0.78, 7.5, 10.5);
    var inner1 = lerp(iscoRadius(A1) * M1 * 0.98, iscoRadius(CHI_F) * MF * 0.98, blend);
    var outer1 = lerp(outerFac * M1, 8.2 * MF, blend);
    var inner2 = lerp(iscoRadius(A2) * M2 * 0.98, iscoRadius(CHI_F) * MF * 0.90, blend);
    var outer2 = lerp(outerFac * M2, 7.4 * MF, blend);
    var diskMass1 = lerp(M1, MF, blend);
    var diskMass2 = lerp(M2, MF, blend);

    var bright1 = (0.92 + 0.45 * heat) * (1 + 0.18 * flash) * (1 + 0.22 * ringOsc);
    var bright2 = (0.92 + 0.45 * heat) * (1 + 0.18 * flash) * Math.pow(1 - blend, 1.5);

    var photon1 = (3.0 - 0.25 * a1) * m1 * (1 + 0.045 * ringOsc);
    var photon2 = (3.0 - 0.25 * A2) * m2;

    var camDist = clamp(9.5 + sep * 0.72, 15.5, 20);
    /* loop crossfade: fade out at the end; fade in from a 25% floor so a
       still at exactly t=0 is dimmed but never black (and no flash cut) */
    var fadeIn = 0.25 + 0.75 * smoothstep(0.0, 0.016, t);
    var fadeOut = 1 - smoothstep(0.982, 1.0, t);
    var fade = Math.min(fadeIn, fadeOut);

    return {
      t: t, sep: sep, phi: phi, wavePhase: 2 * phi, diskPhase: diskPhase,
      c1: c1, c2: c2, v1: v1, v2: v2,
      m1: m1, m2: m2, diskMass1: diskMass1, diskMass2: diskMass2,
      inner1: inner1, outer1: outer1, inner2: inner2, outer2: outer2,
      bright1: bright1, bright2: bright2,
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
    'uniform float uDiskTime;',
    'uniform float uAzimuth;',
    'uniform float uElevation;',
    'uniform float uCamDist;',
    'uniform vec3 uC1;',
    'uniform vec3 uC2;',
    'uniform vec3 uV1;',
    'uniform vec3 uV2;',
    'uniform float uM1;',
    'uniform float uM2;',
    'uniform vec4 uDiskA;',   /* inner, outer, bright, seed */
    'uniform vec4 uDiskB;',
    'uniform float uDiskMassA;',
    'uniform float uDiskMassB;',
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
    'float hash12(vec2 p) {',
    '  vec3 p3 = fract(vec3(p.xyx) * 0.1031);',
    '  p3 += dot(p3, p3.yzx + 33.33);',
    '  return fract((p3.x + p3.y) * p3.z);',
    '}',
    'float hash13(vec3 p3) {',
    '  p3 = fract(p3 * 0.1031);',
    '  p3 += dot(p3, p3.zyx + 31.32);',
    '  return fract((p3.x + p3.y) * p3.z);',
    '}',
    'float noise2(vec2 p) {',
    '  vec2 i = floor(p);',
    '  vec2 f = fract(p);',
    '  vec2 u = f * f * (3.0 - 2.0 * f);',
    '  float a = hash12(i);',
    '  float b = hash12(i + vec2(1.0, 0.0));',
    '  float c = hash12(i + vec2(0.0, 1.0));',
    '  float d = hash12(i + vec2(1.0, 1.0));',
    '  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);',
    '}',
    'float fbm2(vec2 p) {',
    '  float v = 0.0;',
    '  float amp = 0.55;',
    '  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);',
    '  for (int i = 0; i < 4; i++) {',
    '    v += amp * noise2(p);',
    '    p = rot * p * 2.03 + vec2(11.3, 7.1);',
    '    amp *= 0.5;',
    '  }',
    '  return v;',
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
    '  col += starLayer(dir, 30.0, 0.950, 0.080) * 2.20;',
    '  col += starLayer(dir, 64.0, 0.982, 0.060) * 1.60;',
    '  return col;',
    '}',
    '',
    '/* disk sample: rel radius in units of the disk central mass */',
    'vec4 diskSample(vec3 hitP, vec3 rayDir, vec3 centre, vec3 bulkVel,',
    '                vec4 dp, float mass) {',
    '  vec3 rel = hitP - centre;',
    '  float r = length(rel.xz);',
    '  float m = max(mass, 0.08);',
    '  float rn = r / m;',
    '  float omega = 2.8 / pow(max(rn, 1.0), 1.5);',
    '  float ang = omega * uDiskTime + dp.w * 17.0',
    '            + 1.25 * log(max(r / dp.x, 1.0));',
    '  float ca = cos(ang);',
    '  float sa = sin(ang);',
    '  vec2 q = vec2(ca * rel.x - sa * rel.z, sa * rel.x + ca * rel.z) / m;',
    '  vec2 qS = vec2(q.x * 0.38, q.y * 1.35); /* tangentially stretched: flow streaks */',
    '  float turb = fbm2(qS * 0.8);',
    '  float angD = ang * 0.38 + dp.w * 9.0;',
    '  float cd = cos(angD);',
    '  float sd = sin(angD);',
    '  vec2 qd = vec2(cd * rel.x - sd * rel.z, sd * rel.x + cd * rel.z) / m;',
    '  float detail = fbm2(qd * 1.6 + vec2(17.3, 9.1));',
    '  float n = clamp(turb * 0.85 + detail * 0.32, 0.0, 1.0);',
    '  float rInEff = dp.x * (0.92 + 0.18 * turb);',
    '  float edgeIn = smoothstep(rInEff - 0.18 * m, rInEff + 0.30 * m, r);',
    '  float edgeOut = 1.0 - smoothstep(dp.y * 0.78,',
    '                                   dp.y * (0.97 + 0.08 * detail), r);',
    '  float density = edgeIn * edgeOut * (0.20 + 1.05 * smoothstep(0.22, 0.85, n));',
    '  float alpha = clamp(density * 1.5, 0.0, 0.96);',
    '  float tt = clamp((r - dp.x) / max(dp.y - dp.x, 0.001), 0.0, 1.0);',
    '  vec3 hot  = vec3(1.35, 1.08, 0.72);',
    '  vec3 mid  = vec3(1.25, 0.52, 0.13);',
    '  vec3 cold = vec3(0.42, 0.13, 0.04);',
    '  vec3 base = mix(hot, mid, smoothstep(0.0, 0.42, tt));',
    '  base = mix(base, cold, smoothstep(0.38, 1.0, tt));',
    '  float heat = pow(clamp(1.0 - tt, 0.0, 1.0), 1.5);',
    '  float intensity = (0.22 + 1.85 * heat) * (0.42 + 1.15 * n);',
    '  float rimD = (r - dp.x) / (0.32 * m);',
    '  intensity += exp(-rimD * rimD) * 1.6;',
    '  float fil = pow(clamp(detail, 0.0, 1.0), 3.0);',
    '  intensity += fil * 1.1 * heat;',
    '  vec3 tangent = normalize(vec3(rel.z, 0.0, -rel.x) + vec3(1e-5, 0.0, 0.0));',
    '  float beta = clamp(1.25 / sqrt(max(rn, 1.0)), 0.0, 0.85);',
    '  vec3 bulk = bulkVel * 0.018;',
    '  float bl = length(bulk);',
    '  if (bl > 0.35) bulk = bulk * (0.35 / bl);',
    '  vec3 velVec = tangent * beta + bulk;',
    '  vec3 toCam = -normalize(rayDir);',
    '  float bd = dot(velVec, toCam);',
    '  float gamma = 1.0 / sqrt(max(1.0 - dot(velVec, velVec), 0.05));',
    '  float doppler = 1.0 / (gamma * max(1.0 - bd, 0.05));',
    '  float grav = sqrt(clamp(1.0 - 2.0 / max(rn, 2.05), 0.03, 1.0));',
    '  float shift = clamp(doppler * grav, 0.06, 4.0);',
    '  float beam = clamp(pow(shift, 1.9), 0.08, 3.0);',
    '  float s = clamp(log(shift) / 0.6931, -1.2, 1.2);',
    '  vec3 tint = mix(vec3(1.0), vec3(1.28, 0.68, 0.42), clamp(-s, 0.0, 1.0) * 0.8);',
    '  tint = mix(tint, vec3(0.82, 0.94, 1.28), clamp(s, 0.0, 1.0) * 0.8);',
    '  vec3 col = base * intensity * beam * tint * dp.z;',
    '  return vec4(col, alpha);',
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
    '',
    '  for (int i = 0; i < 110; i++) {',
    '    vec3 rel1 = p - uC1;',
    '    vec3 rel2 = p - uC2;',
    '    float r21 = dot(rel1, rel1);',
    '    float r22 = dot(rel2, rel2);',
    '    float d1 = sqrt(r21);',
    '    float d2 = sqrt(r22);',
    '    minD1 = min(minD1, d1);',
    '    minD2 = min(minD2, d2);',
    '    minOrigin = min(minOrigin, length(p));',
    '    if (d1 < 2.04 * uM1 || (uM2 > 0.01 && d2 < 2.04 * uM2)) {',
    '      captured = true; break;',
    '    }',
    '    if (length(p) > max(48.0, uCamDist + 18.0) && i > 3) {',
    '      escaped = true; break;',
    '    }',
    '    float dmin = min(d1, d2);',
    '    float ds = clamp(0.075 * dmin, 0.045, 2.0);',
    '    vec3 hv1 = cross(rel1, v);',
    '    float h21 = dot(hv1, hv1);',
    '    float s1 = r21 + 0.01;',
    '    vec3 accel = -1.5 * uM1 * h21 * rel1 / (s1 * s1 * sqrt(s1));',
    '    if (uM2 > 0.001) {',
    '      vec3 hv2 = cross(rel2, v);',
    '      float h22 = dot(hv2, hv2);',
    '      float s2 = r22 + 0.01;',
    '      accel += -1.5 * uM2 * h22 * rel2 / (s2 * s2 * sqrt(s2));',
    '    }',
    '    float gd1 = (d1 - uPhoton1) / (0.35 * uM1 + 0.04);',
    '    glow += trans * exp(-gd1 * gd1) * ds;',
    '    if (uM2 > 0.01) {',
    '      float gd2 = (d2 - uPhoton2) / (0.35 * uM2 + 0.04);',
    '      glow += trans * exp(-gd2 * gd2) * ds;',
    '    }',
    '    v += accel * ds;',
    '    prevP = p;',
    '    p += v * ds;',
    '    if (prevP.y * p.y < 0.0) {',
    '      float tt2 = prevP.y / (prevP.y - p.y);',
    '      vec3 hit = mix(prevP, p, tt2);',
    '      /* GW ripple rings in the orbital plane (quadrupole-weighted) */',
    '      float rho = length(hit.xz);',
    '      if (uRippleAmp > 0.003 && rho > 0.6 && rho < 34.0) {',
    '        float theta = atan(hit.z, hit.x);',
    '        float quad = 0.55 + 0.45 * cos(2.0 * (theta - uPhase));',
    '        float wave = sin(uRippleK * rho - uWavePhase);',
    '        float ringLine = pow(max(wave, 0.0), 3.0);',
    '        float decay = exp(-rho * 0.11) * smoothstep(0.8, 3.0, rho);',
    '        vec3 rippleCol = vec3(0.55, 0.72, 1.05) * ringLine * quad',
    '                       * uRippleAmp * decay * 0.040;',
    '        accCol += trans * rippleCol;',
    '      }',
    '      float rA = length((hit - uC1).xz);',
    '      if (uDiskA.z > 0.01 && rA > uDiskA.x * 0.72 && rA < uDiskA.y) {',
    '        vec4 samp = diskSample(hit, normalize(v), uC1, uV1, uDiskA, uDiskMassA);',
    '        accCol += trans * samp.rgb * samp.a;',
    '        trans *= (1.0 - samp.a);',
    '        if (trans < 0.015) break;',
    '      }',
    '      float rB = length((hit - uC2).xz);',
    '      if (uDiskB.z > 0.01 && rB > uDiskB.x * 0.72 && rB < uDiskB.y) {',
    '        vec4 samp2 = diskSample(hit, normalize(v), uC2, uV2, uDiskB, uDiskMassB);',
    '        accCol += trans * samp2.rgb * samp2.a;',
    '        trans *= (1.0 - samp2.a);',
    '        if (trans < 0.015) break;',
    '      }',
    '    }',
    '  }',
    '',
    '  vec3 col = accCol;',
    '  bool timeoutDark = (!captured && !escaped',
    '    && (minD1 < uPhoton1 + 0.40 * uM1',
    '        || (uM2 > 0.05 && minD2 < uPhoton2 + 0.40 * uM2))',
    '    && length(p) < 13.0);',
    '  if (!captured && !timeoutDark) {',
    '    col += trans * background(rd);',
    '  }',
    '  if (captured) { glow *= 0.02; }',
    '  else if (timeoutDark) { glow *= 0.05; }',
    '  col += vec3(0.92, 0.94, 1.06) * glow * 0.012;',
    '  /* merger flash halo around the coalescence point; suppressed for',
    '     captured rays so the merged shadow stays black */',
    '  float flashGlow = uFlash * exp(-minOrigin * minOrigin / 7.0);',
    '  if (captured) flashGlow *= 0.01;',
    '  else if (timeoutDark) flashGlow *= 0.15;',
    '  col += vec3(1.25, 0.88, 0.55) * flashGlow * 0.35 * (0.25 + 0.75 * trans);',
    '  /* photon rings per centre (remnant ring oscillates in ringdown) */',
    '  float w1 = 0.17 * uM1 + 0.02;',
    '  float ringD1 = (minD1 - uPhoton1) / w1;',
    '  float ring1 = exp(-ringD1 * ringD1);',
    '  col += vec3(0.82, 0.90, 1.08) * ring1 * 0.40 * trans',
    '         * (1.0 + 0.35 * uRingOsc);',
    '  if (uM2 > 0.02) {',
    '    float w2 = 0.17 * uM2 + 0.02;',
    '    float ringD2 = (minD2 - uPhoton2) / w2;',
    '    float ring2 = exp(-ringD2 * ringD2);',
    '    col += vec3(0.82, 0.90, 1.08) * ring2 * 0.40 * trans',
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
      var names = ['uRes', 'uDiskTime', 'uAzimuth', 'uElevation', 'uCamDist',
        'uC1', 'uC2', 'uV1', 'uV2', 'uM1', 'uM2', 'uDiskA', 'uDiskB',
        'uDiskMassA', 'uDiskMassB', 'uPhoton1', 'uPhoton2', 'uPhase',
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
        gl.uniform1f(U.uDiskTime, st.diskPhase * 0.38);
        gl.uniform1f(U.uAzimuth, view.azimuth);
        gl.uniform1f(U.uElevation, view.elevation);
        gl.uniform1f(U.uCamDist, view.camDist);
        gl.uniform3f(U.uC1, st.c1.x, st.c1.y, st.c1.z);
        gl.uniform3f(U.uC2, st.c2.x, st.c2.y, st.c2.z);
        gl.uniform3f(U.uV1, st.v1.x, st.v1.y, st.v1.z);
        gl.uniform3f(U.uV2, st.v2.x, st.v2.y, st.v2.z);
        gl.uniform1f(U.uM1, st.m1);
        gl.uniform1f(U.uM2, st.m2);
        gl.uniform4f(U.uDiskA, st.inner1, st.outer1, st.bright1, 1.0);
        gl.uniform4f(U.uDiskB, st.inner2, st.outer2, st.bright2, 2.31);
        gl.uniform1f(U.uDiskMassA, st.diskMass1);
        gl.uniform1f(U.uDiskMassB, st.diskMass2);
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
    function bandColor(t, alpha) {
      var rC = Math.round(lerp(255, 150, t));
      var gC = Math.round(lerp(214, 74, t));
      var bC = Math.round(lerp(150, 22, t));
      return 'rgba(' + rC + ',' + gC + ',' + bC + ',' + alpha + ')';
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
          var tw = 0.55 + 0.45 * Math.sin(st.diskPhase * 0.1 + stt.ph);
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

        var holes = [
          { c: st.c1, m: st.m1, inner: st.inner1, outer: st.outer1, bright: st.bright1, photon: st.photon1 },
          { c: st.c2, m: st.m2, inner: st.inner2, outer: st.outer2, bright: st.bright2, photon: st.photon2 }
        ];
        var sinE = Math.max(Math.abs(Math.sin(el)), 0.16);

        function drawHole(h, phase) {
          if (h.bright <= 0.01 || h.m <= 0.005) return;
          var pc = project(h.c);
          var sc = scale0 * pc.persp;
          var shadowR = Math.max(h.photon, h.inner * 0.92) * sc;
          var outerRx = h.outer * sc;
          var innerRx = Math.max(h.inner, shadowR / sc * 1.05) * sc;
          var backRy = Math.max(h.outer * sc * sinE * 0.85, shadowR * 1.45);
          var frontRy = Math.max(innerRx * 0.6, S * 0.012) +
            (outerRx - innerRx) * sinE * 0.62;
          /* back (lensed) arcs */
          var bands = 14, b;
          for (b = 0; b < bands; b++) {
            var tb = b / (bands - 1);
            ctx.beginPath();
            ctx.ellipse(pc.x, pc.y, lerp(innerRx, outerRx * 0.96, tb),
              lerp(Math.max(shadowR * 1.28, S * 0.01), backRy, tb), 0, Math.PI, 2 * Math.PI);
            ctx.lineWidth = Math.max(1, S * (0.011 - 0.006 * tb) * Math.min(h.bright, 1.4));
            ctx.strokeStyle = bandColor(tb, (0.34 - 0.16 * tb) * Math.min(h.bright, 1.4));
            ctx.shadowBlur = S * 0.016;
            ctx.shadowColor = 'rgba(255,140,40,0.5)';
            ctx.stroke();
            ctx.shadowBlur = 0;
          }
          if (phase === 'shadow') {
            var shG = ctx.createRadialGradient(pc.x, pc.y, shadowR * 0.55, pc.x, pc.y, shadowR * 1.02);
            shG.addColorStop(0, '#000000');
            shG.addColorStop(0.88, '#000000');
            shG.addColorStop(1, 'rgba(0,0,0,0.65)');
            ctx.fillStyle = shG;
            ctx.beginPath();
            ctx.arc(pc.x, pc.y, shadowR * 1.02, 0, 6.2832);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(pc.x, pc.y, shadowR * 1.09 * (1 + 0.04 * st.ringOsc * (h === holes[0] ? 1 : 0)), 0, 6.2832);
            ctx.lineWidth = Math.max(1.2, S * 0.005);
            ctx.strokeStyle = 'rgba(205,232,255,0.95)';
            ctx.shadowBlur = S * 0.02;
            ctx.shadowColor = 'rgba(150,210,255,0.9)';
            ctx.stroke();
            ctx.shadowBlur = 0;
          } else {
            var dop = ctx.createLinearGradient(pc.x - outerRx, 0, pc.x + outerRx, 0);
            dop.addColorStop(0, 'rgba(150,55,25,0.85)');
            dop.addColorStop(0.45, 'rgba(235,120,35,0.95)');
            dop.addColorStop(0.8, 'rgba(255,190,100,0.98)');
            dop.addColorStop(1, 'rgba(255,225,170,1)');
            for (b = 0; b < bands; b++) {
              var tf = b / (bands - 1);
              ctx.beginPath();
              ctx.ellipse(pc.x, pc.y, lerp(innerRx, outerRx, tf),
                lerp(Math.max(shadowR * 0.60, S * 0.016), frontRy, tf), 0, 0, Math.PI);
              ctx.lineWidth = Math.max(1, S * (0.011 - 0.006 * tf) * Math.min(h.bright, 1.4));
              ctx.strokeStyle = dop;
              ctx.globalAlpha = Math.min(0.75, 0.55 * h.bright);
              ctx.shadowBlur = S * 0.014;
              ctx.shadowColor = 'rgba(255,150,50,0.5)';
              ctx.stroke();
              ctx.shadowBlur = 0;
              ctx.globalAlpha = 1;
            }
          }
        }
        drawHole(holes[0], 'back');
        drawHole(holes[1], 'back');
        drawHole(holes[0], 'shadow');
        drawHole(holes[1], 'shadow');
        drawHole(holes[0], 'front');
        drawHole(holes[1], 'front');

        /* merger flash */
        if (st.flash > 0.02) {
          var po = project({ x: 0, y: 0, z: 0 });
          var fr = S * 0.34 * st.flash + 10;
          var fg = ctx.createRadialGradient(po.x, po.y, 2, po.x, po.y, fr);
          fg.addColorStop(0, 'rgba(255,235,200,' + (0.85 * Math.min(st.flash, 1)).toFixed(3) + ')');
          fg.addColorStop(0.35, 'rgba(255,170,90,' + (0.45 * Math.min(st.flash, 1)).toFixed(3) + ')');
          fg.addColorStop(1, 'rgba(255,140,50,0)');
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
        if (stageTextEl) stageTextEl.textContent = st.stage.text;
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
      TOTAL_SEC: TOTAL_SEC,
      M1: M1, M2: M2, MF: MF, CHI_F: CHI_F
    };
  }
})();
