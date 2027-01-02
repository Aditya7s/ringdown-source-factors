/*
 * hero/blackhole.js — real-time gravitationally lensed black hole (Agent A)
 *
 * Plain browser-global script (no imports/exports, no dependencies).
 * Auto-initialises #bh-canvas on DOMContentLoaded; no-ops if absent.
 *
 * Rendering technique (WebGL):
 *   Per-pixel ray marching of an approximate null geodesic in a
 *   Schwarzschild-like field (M = 1 units, horizon at r = 2, photon
 *   sphere at r = 3). The trajectory is integrated with the standard
 *   geodesic equation  d2p/dlambda2 = -3.0 * |p x v|^2 * p / |p|^5
 *   using a symplectic (semi-implicit Euler) step whose size shrinks
 *   towards the hole. Because the rays genuinely bend, the far side
 *   of the accretion disk is imaged above and below the shadow (the
 *   "Gargantua" look) and a bright photon ring forms at the critical
 *   impact parameter, with no texture assets at all:
 *     - disk crossings are detected analytically (ray segment vs the
 *       y = 0 plane) and shaded from procedural value-noise turbulence
 *       in differentially-rotating disk coordinates;
 *     - relativistic Doppler beaming (D^3-ish boost, blue-shift on the
 *       approaching side) and gravitational redshift (sqrt(1-2/r))
 *       tint/weight each disk sample;
 *     - rays whose closest approach nears the photon sphere accumulate
 *       a soft photon-ring glow; rays inside r = 2 are captured (shadow);
 *     - the background is a procedural starfield + faint galactic band.
 *   Up to 128 integration steps per ray (uniform uSteps budget, lowered
 *   by the adaptive-quality tiers below; 160-step compile cap), with a
 *   radius-aware step size tight near the photon sphere so every tier
 *   reaches the lensed back-disk crossing (see march loop below).
 *   Rendering is ON-DEMAND (see README "Performance optimisation"):
 *   frames are drawn only while playing onscreen, or once per parameter
 *   change while paused/idle — never continuously when idle, paused,
 *   at speed 0, hidden, or scrolled offscreen. A <select id="bh-quality">
 *   (Auto/High/Medium/Low/Threaded (2D)) is injected into .hero-controls
 *   when present, and window.__BH_STATS__ reports {framesRendered,
 *   qualityTier, mode, renderer, ...}.
 *
 * Fallback: if WebGL (or shader compilation) is unavailable, a stylised
 * 2D-canvas rendering (lensed elliptical disk arcs + shadow + photon
 * ring + starfield) is drawn instead. It never throws. The Threaded
 * (2D) quality preset forces that same 2D renderer (full arc/knot
 * fidelity) even when WebGL is available; it is manual-only and the
 * Auto ladder never selects it.
 *
 * Controls wired when present (see INTERFACE_CONTRACT.md):
 *   #bh-spin  (0..0.95)  -> Kerr ISCO radius => disk inner edge,
 *                           photon-ring radius, disk rotation rate
 *   #bh-tilt  (-60..60 deg) -> camera elevation / disk inclination
 *   #bh-speed (0..2)     -> animation time multiplier
 *   #bh-pause (button)   -> toggles the animation loop
 *   #bh-spin-val / #bh-tilt-val / #bh-speed-val readouts updated.
 * Pointer drag on the canvas orbits (azimuth/elevation); double-click
 * resets the orbit. prefers-reduced-motion renders one static frame.
 * The loop stops entirely while the document is hidden or the canvas
 * is scrolled offscreen (IntersectionObserver), resuming with a reset
 * time baseline so there is no time jump.
 */
(function () {
  'use strict';

  var TAU_OVER_180 = Math.PI / 180;

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* Prograde Kerr ISCO radius in units of M (Bardeen et al.). */
  function iscoRadius(a) {
    if (a <= 0.000001) return 6;
    var z1 = 1 + Math.pow(1 - a * a, 1 / 3) *
      (Math.pow(1 + a, 1 / 3) + Math.pow(1 - a, 1 / 3));
    var z2 = Math.sqrt(3 * a * a + z1 * z1);
    var r = 3 + z2 - Math.sqrt(Math.max(0, (3 - z1) * (3 + z1 + 2 * z2)));
    return r;
  }

  /* ------------------------------------------------------------------ */
  /* Shaders                                                             */
  /* ------------------------------------------------------------------ */

  var VERT_SRC = [
    'attribute vec2 aPos;',
    'varying vec2 vUv;',
    'void main() {',
    '  vUv = aPos * 0.5 + 0.5;',
    '  gl_Position = vec4(aPos, 0.0, 1.0);',
    '}'
  ].join('\n');

  /* Blit program: presents the 2D fallback's offscreen canvas as a
     fullscreen texture on the (already WebGL-locked) #bh-canvas.
     Used only by the Threaded (2D) quality preset. */
  var BLIT_FRAG_SRC = [
    'precision mediump float;',
    'uniform sampler2D uTex;',
    'varying vec2 vUv;',
    'void main() { gl_FragColor = texture2D(uTex, vUv); }'
  ].join('\n');

  var FRAG_SRC = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    '',
    'uniform vec2  uRes;',
    'uniform float uTime;',
    'uniform float uSpin;',
    'uniform float uAzimuth;',
    'uniform float uElevation;',
    'uniform float uCamDist;',
    'uniform float uDiskInner;',
    'uniform float uDiskOuter;',
    'uniform float uPhotonR;',
    'uniform int   uSteps;',
    'uniform float uDetail;',
    'varying vec2 vUv;',
    '',
    '/* ---- value noise (hash without sin) ---- */',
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
    '',
    '/* ---- procedural starfield ---- */',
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
    '  /* uDetail==0 (Low tier): skip the nebula fbm pair + fine star layer. */',
    '  if (uDetail > 0.5) {',
    '    float neb = fbm3(dir * 3.1 + vec3(11.3, 4.1, 7.7));',
    '    col += band * neb * vec3(0.005, 0.008, 0.015);',
    '    col += fbm3(dir * 1.7 + vec3(4.7, 9.2, 2.3)) * vec3(0.002, 0.003, 0.006);',
    '  }',
    '  col += starLayer(dir, 30.0, 0.950, 0.080) * 2.20;',
    '  if (uDetail > 0.5) { col += starLayer(dir, 64.0, 0.982, 0.060) * 1.60; }',
    '  return col;',
    '}',
    '',
    '/* ---- accretion disk sample at a plane crossing ----',
    '   Returns premultiplied-style vec4(emissionRGB, alpha).        ---- */',
    'vec4 diskSample(vec3 hitP, vec3 rayDir) {',
    '  float r = length(hitP.xz);',
    '  /* Keplerian differential rotation + fixed spiral twist. */',
    '  float omega = 2.6 / pow(max(r, 1.0), 1.5);',
    '  float ang = omega * uTime * (0.75 + 0.45 * uSpin)',
    '            + 1.35 * log(max(r / uDiskInner, 1.0));',
    '  float ca = cos(ang);',
    '  float sa = sin(ang);',
    '  vec2 q = vec2(ca * hitP.x - sa * hitP.z, sa * hitP.x + ca * hitP.z);',
    '  float turb = fbm2(q * 0.42);',
    '  /* Low tier (uDetail==0): reuse turb instead of a 2nd fbm2 sample. */',
    '  float detail = turb;',
    '  if (uDetail > 0.5) { detail = fbm2(q * 1.35 + vec2(17.3, 9.1)); }',
    '  float n = clamp(turb * 0.85 + detail * 0.45, 0.0, 1.0);',
    '  /* ragged inner/outer edges driven by the turbulence */',
    '  float rInEff = uDiskInner * (0.92 + 0.18 * turb);',
    '  float edgeIn = smoothstep(rInEff - 0.35, rInEff + 0.55, r);',
    '  float edgeOut = 1.0 - smoothstep(uDiskOuter * 0.55,',
    '                                   uDiskOuter * (1.02 + 0.28 * detail), r);',
    '  float density = edgeIn * edgeOut * (0.22 + 1.05 * smoothstep(0.22, 0.85, n));',
    '  float alpha = clamp(density * 1.75, 0.0, 0.99);',
    '  /* temperature gradient: white-amber inside -> orange -> dull red */',
    '  float t = clamp((r - uDiskInner) / max(uDiskOuter - uDiskInner, 0.001), 0.0, 1.0);',
    '  vec3 hot  = vec3(1.35, 1.08, 0.72);',
    '  vec3 mid  = vec3(1.25, 0.52, 0.13);',
    '  vec3 cold = vec3(0.42, 0.13, 0.04);',
    '  vec3 base = mix(hot, mid, smoothstep(0.0, 0.42, t));',
    '  base = mix(base, cold, smoothstep(0.38, 1.0, t));',
    '  float heat = pow(clamp(1.0 - t, 0.0, 1.0), 1.5);',
    '  float intensity = (0.18 + 1.9 * heat) * (0.42 + 1.15 * n);',
    '  float rimD = (r - uDiskInner) / 0.55;',
    '  intensity += exp(-rimD * rimD) * 1.6;',
    '  float fil = pow(clamp(detail, 0.0, 1.0), 3.0);',
    '  intensity += fil * 1.1 * heat;',
    '  /* relativistic beaming + gravitational redshift. Material',
    '     velocity is along tangent = normalize(cross(up, p)), which',
    '     matches the pattern motion produced by the rotation above. */',
    '  vec3 tangent = normalize(vec3(hitP.z, 0.0, -hitP.x));',
    '  float beta = clamp(1.55 / sqrt(max(r, 0.5)), 0.0, 0.90);',
    '  vec3 toCam = -normalize(rayDir);',
    '  float bd = dot(tangent * beta, toCam);',
    '  float gamma = 1.0 / sqrt(max(1.0 - beta * beta, 0.05));',
    '  float doppler = 1.0 / (gamma * max(1.0 - bd, 0.05));',
    '  float grav = sqrt(clamp(1.0 - 2.0 / max(r, 2.05), 0.03, 1.0));',
    '  float shift = clamp(doppler * grav, 0.06, 4.0);',
    '  float beam = clamp(pow(shift, 1.9), 0.08, 3.0);',
    '  float s = clamp(log(shift) / 0.6931, -1.2, 1.2);',
    '  vec3 tint = mix(vec3(1.0), vec3(1.28, 0.68, 0.42), clamp(-s, 0.0, 1.0) * 0.8);',
    '  tint = mix(tint, vec3(0.82, 0.94, 1.28), clamp(s, 0.0, 1.0) * 0.8);',
    '  vec3 col = base * intensity * beam * tint;',
    '  return vec4(col, alpha);',
    '}',
    '',
    'void main() {',
    '  vec2 uv = vUv * 2.0 - 1.0;',
    '  float aspect = uRes.x / max(uRes.y, 1.0);',
    '  uv.x *= aspect;',
    '  float ce = cos(uElevation);',
    '  float se = sin(uElevation);',
    '  float ca = cos(uAzimuth);',
    '  float sa = sin(uAzimuth);',
    '  vec3 camPos = uCamDist * vec3(ce * ca, se, ce * sa);',
    '  vec3 forward = -normalize(camPos);',
    '  vec3 right = normalize(cross(forward, vec3(0.0, 1.0, 0.0)));',
    '  vec3 upCam = cross(right, forward);',
    '  float focal = 1.45;',
    '  vec3 rd = normalize(forward * focal + right * uv.x + upCam * uv.y);',
    '',
    '  vec3 p = camPos;',
    '  vec3 v = rd;',
    '  vec3 prevP = p;',
    '  vec3 accCol = vec3(0.0);',
    '  float trans = 1.0;',
    '  float minR = 100000.0;',
    '  float glow = 0.0;',
    '  bool captured = false;',
    '  bool escaped = false;',
    '',
    '  vec3 hv0 = cross(p, v);',
    '  float h2 = dot(hv0, hv0);',
    '',
    '  for (int i = 0; i < 160; i++) {',
    '    if (i >= uSteps) break; /* MAX_STEPS=160; tier budgets 128/112/96/80 */',
    '    float r2 = dot(p, p);',
    '    float r = sqrt(r2);',
    '    minR = min(minR, r);',
    '    if (r < 2.05) { captured = true; break; }',
    '    if (r > max(32.0, uCamDist + 10.0) && i > 2) { escaped = true; break; }',
    '    /* Radius-aware step cap: ds <= 0.035*r near the photon sphere',
    '       (0.07 at the horizon, ~0.105 at r=3 -- a step cannot jump',
    '       across the capture region or the segment where lensed',
    '       back-disk crossings occur), relaxing to 0.095*r by r=9',
    '       where gravity is weak so the inbound leg stays cheap',
    '       enough for every tier budget to reach the back disk. */',
    '    float prox = smoothstep(3.0, 9.0, r);',
    '    float ds = clamp(mix(0.035, 0.095, prox) * r, 0.05, 2.1);',
    '    vec3 accel = -3.0 * h2 * p / (r2 * r2 * max(r, 0.001));',
    '    v += accel * ds;',
    '    prevP = p;',
    '    p += v * ds;',
    '    float gd = (r - uPhotonR) / 0.55;',
    '    glow += trans * exp(-gd * gd) * ds;',
    '    if (prevP.y * p.y < 0.0) {',
    '      float tt = prevP.y / (prevP.y - p.y);',
    '      vec3 hit = mix(prevP, p, tt);',
    '      float hr = length(hit.xz);',
    '      if (hr > uDiskInner * 0.72 && hr < uDiskOuter * 1.35) {',
    '        vec4 samp = diskSample(hit, normalize(v));',
    '        accCol += trans * samp.rgb * samp.a;',
    '        trans *= (1.0 - samp.a);',
    '        if (trans < 0.015) { break; }',
    '      }',
    '    }',
    '  }',
    '',
    '  vec3 col = accCol;',
    '  /* Rays still looping near the photon sphere when the step budget',
    '     runs out are effectively captured: treat them as shadow. */',
    '  bool timeoutDark = (!captured && !escaped && minR < uPhotonR + 0.45',
    '                      && length(p) < 11.0);',
    '  /* Near-critical rays (minR within 0.45 of the photon sphere) form',
    '     the shadow edge: suppress their background whether they escape',
    '     within budget or time out, so the gap between shadow and disk',
    '     inner rim stays black at every tier (disk samples already',
    '     accumulated along the way are unaffected). */',
    '  bool nearCritical = (minR < uPhotonR + 0.45);',
    '  if (!captured && !timeoutDark && !nearCritical) {',
    '    col += trans * background(rd);',
    '  }',
    '  /* photon-ring glow (pale cyan-white), accumulated near r = uPhotonR;',
    '     suppressed for captured rays so the shadow interior stays black.',
    '     Capped + rescaled: with the larger tier budgets near-critical',
    '     rays now escape after long photon-sphere orbits instead of',
    '     timing out (suppressed), so uncapped accumulation would paint',
    '     a thick grey annulus at High that the baseline did not have. */',
    '  if (captured) { glow *= 0.02; }',
    '  else if (timeoutDark || nearCritical) { glow *= 0.05; }',
    '  col += vec3(0.92, 0.94, 1.06) * min(glow, 0.35) * 0.005;',
    '  /* explicit thin photon ring from closest approach (near-critical',
    '     rays from either side of the capture boundary); occluded by',
    '     any opaque disk crossings via trans */',
    '  float ringD = (minR - uPhotonR) / 0.12;',
    '  float ring = exp(-ringD * ringD);',
    '  if (!captured) {',
    '    col += vec3(0.82, 0.90, 1.08) * ring * 0.26 * trans;',
    '  }',
    '',
    '  float vig = 1.0 - 0.45 * dot(vUv - 0.5, vUv - 0.5);',
    '  col *= clamp(vig, 0.65, 1.0);',
    '',
    '  col = max(col, vec3(0.0));',
    '  col = 1.0 - exp(-col * 1.05);',
    '  col = pow(col, vec3(0.4545));',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  /* ------------------------------------------------------------------ */
  /* WebGL renderer                                                      */
  /* ------------------------------------------------------------------ */

  function createWebGLRenderer(canvas) {
    var gl = null;
    try {
      gl = canvas.getContext('webgl', {
        alpha: false, antialias: false, depth: false, stencil: false,
        powerPreference: 'high-performance'
      });
    } catch (e) { gl = null; }
    if (!gl) return null;

    var lost = false;
    var program = null;
    var blitProgram = null;
    var blitTex = null;
    var blitUniforms = {};
    var buffer = null;
    var uniforms = {};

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
      uniforms = {
        uRes: gl.getUniformLocation(program, 'uRes'),
        uTime: gl.getUniformLocation(program, 'uTime'),
        uSpin: gl.getUniformLocation(program, 'uSpin'),
        uAzimuth: gl.getUniformLocation(program, 'uAzimuth'),
        uElevation: gl.getUniformLocation(program, 'uElevation'),
        uCamDist: gl.getUniformLocation(program, 'uCamDist'),
        uDiskInner: gl.getUniformLocation(program, 'uDiskInner'),
        uDiskOuter: gl.getUniformLocation(program, 'uDiskOuter'),
        uPhotonR: gl.getUniformLocation(program, 'uPhotonR'),
        uSteps: gl.getUniformLocation(program, 'uSteps'),
        uDetail: gl.getUniformLocation(program, 'uDetail'),
        aPos: gl.getAttribLocation(program, 'aPos')
      };
      /* Threaded (2D) blit program; failure only disables that preset's
         texture path (drawTexture then no-ops), never the raymarch. */
      blitProgram = null;
      var bvs = compile(gl.VERTEX_SHADER, VERT_SRC);
      var bfs = compile(gl.FRAGMENT_SHADER, BLIT_FRAG_SRC);
      if (bvs && bfs) {
        var bp = gl.createProgram();
        if (bp) {
          gl.attachShader(bp, bvs);
          gl.attachShader(bp, bfs);
          gl.linkProgram(bp);
          if (gl.getProgramParameter(bp, gl.LINK_STATUS)) {
            blitProgram = bp;
            blitUniforms = {
              uTex: gl.getUniformLocation(bp, 'uTex'),
              aPos: gl.getAttribLocation(bp, 'aPos')
            };
            if (!blitTex) blitTex = gl.createTexture();
          } else {
            gl.deleteProgram(bp);
          }
        }
      }
      if (bvs) gl.deleteShader(bvs);
      if (bfs) gl.deleteShader(bfs);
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
      draw: function (state, derived) {
        if (lost || !program) return;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.enableVertexAttribArray(uniforms.aPos);
        gl.vertexAttribPointer(uniforms.aPos, 2, gl.FLOAT, false, 0, 0);
        gl.uniform2f(uniforms.uRes, canvas.width, canvas.height);
        gl.uniform1f(uniforms.uTime, state.time);
        gl.uniform1f(uniforms.uSpin, state.spin);
        gl.uniform1f(uniforms.uAzimuth, state.azimuth);
        gl.uniform1f(uniforms.uElevation, state.elevation);
        gl.uniform1f(uniforms.uCamDist, derived.camDist);
        gl.uniform1f(uniforms.uDiskInner, derived.diskInner);
        gl.uniform1f(uniforms.uDiskOuter, derived.diskOuter);
        gl.uniform1f(uniforms.uPhotonR, derived.photonR);
        gl.uniform1i(uniforms.uSteps, derived.steps || 128);
        gl.uniform1f(uniforms.uDetail, derived.detail == null ? 1 : derived.detail);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.disableVertexAttribArray(uniforms.aPos);
      },
      /* Present a 2D-canvas source (Threaded preset) fullscreen. */
      drawTexture: function (src) {
        if (lost || !blitProgram || !blitTex || !src || !src.width || !src.height) return;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.useProgram(blitProgram);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.enableVertexAttribArray(blitUniforms.aPos);
        gl.vertexAttribPointer(blitUniforms.aPos, 2, gl.FLOAT, false, 0, 0);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, blitTex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.uniform1i(blitUniforms.uTex, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.disableVertexAttribArray(blitUniforms.aPos);
      }
    };
  }

  /* ------------------------------------------------------------------ */
  /* 2D fallback renderer (stylised lensed disk + shadow + photon ring) */
  /* ------------------------------------------------------------------ */

  function create2DRenderer(canvas) {
    var ctx = null;
    try { ctx = canvas.getContext('2d'); } catch (e) { ctx = null; }
    if (!ctx) return null;

    /* Deterministic starfield & plasma filaments so frames never shimmer. */
    var seed = 123456789;
    function rnd() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    var stars = [];
    var i;
    for (i = 0; i < 190; i++) {
      stars.push({
        x: rnd(), y: rnd(), r: 0.45 + rnd() * 1.25,
        ph: rnd() * 6.283, warm: rnd() > 0.76
      });
    }
    var filaments = [];
    for (i = 0; i < 72; i++) {
      var rf = Math.pow(rnd(), 0.78);
      filaments.push({
        f: rf,
        a0: rnd() * 6.2832,
        len: 0.35 + rnd() * 1.25,
        w: 0.7 + rnd() * 2.1,
        br: 0.25 + rnd() * 0.75
      });
    }

    return {
      isGL: false,
      draw: function (state, derived) {
        var W = canvas.width, H = canvas.height;
        if (!W || !H) return;
        var S = Math.min(W, H);
        var cx = W * 0.5, cy = H * 0.51;
        var elev = state.elevation;
        var sinE = Math.abs(Math.sin(elev));
        var isLow = !!(derived && derived.steps && derived.steps <= 80);

        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.shadowBlur = 0;

        /* Deep space backdrop matching WebGL */
        var bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#04060c');
        bg.addColorStop(0.5, '#090d18');
        bg.addColorStop(1, '#04050a');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        /* Starfield */
        for (var s = 0; s < stars.length; s++) {
          var st = stars[s];
          var tw = 0.55 + 0.45 * Math.sin(state.time * 0.65 + st.ph);
          ctx.fillStyle = st.warm
            ? 'rgba(255,232,200,' + (0.72 * tw).toFixed(3) + ')'
            : 'rgba(195,220,255,' + (0.72 * tw).toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(st.x * W, st.y * H, st.r * (S / 960 + 0.35), 0, 6.2832);
          ctx.fill();
        }

        var shadowR = S * 0.148 * (1.03 - 0.09 * state.spin);
        var innerRx = shadowR * 1.12;
        var outerRx = S * 0.48;
        var outerRyFront = Math.max(outerRx * Math.max(sinE, 0.14) * 0.68, shadowR * 0.78);
        var innerRyFront = Math.max(shadowR * Math.max(sinE, 0.14) * 0.90, shadowR * 0.24);
        var upperRy = shadowR * 1.62;
        var lowerRy = shadowR * (1.18 + 0.22 * (1 - sinE));

        /* Ambient warm corona */
        var corona = ctx.createRadialGradient(cx, cy, shadowR * 0.75, cx, cy, outerRx * 1.12);
        corona.addColorStop(0, 'rgba(255,165,75,0.24)');
        corona.addColorStop(0.32, 'rgba(215,96,32,0.10)');
        corona.addColorStop(0.68, 'rgba(120,40,12,0.03)');
        corona.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = corona;
        ctx.fillRect(0, 0, W, H);

        /* Relativistic Doppler gradient: bright left (approaching) -> dim right (receding) */
        var dop = ctx.createLinearGradient(cx - outerRx, 0, cx + outerRx, 0);
        dop.addColorStop(0.0, 'rgba(255,244,218,0.92)');
        dop.addColorStop(0.24, 'rgba(255,208,132,0.94)');
        dop.addColorStop(0.50, 'rgba(232,126,46,0.88)');
        dop.addColorStop(0.78, 'rgba(168,66,24,0.72)');
        dop.addColorStop(1.0, 'rgba(92,28,10,0.22)');

        var dopSoft = ctx.createLinearGradient(cx - outerRx * 0.85, 0, cx + outerRx * 0.85, 0);
        dopSoft.addColorStop(0.0, 'rgba(255,232,188,0.0)');
        dopSoft.addColorStop(0.22, 'rgba(255,212,140,0.85)');
        dopSoft.addColorStop(0.52, 'rgba(232,122,42,0.72)');
        dopSoft.addColorStop(0.82, 'rgba(160,60,22,0.52)');
        dopSoft.addColorStop(1.0, 'rgba(92,28,10,0.0)');

        /* Seamless upper lensed arch (radial-gradient feathered ring, zero flat cut) */
        ctx.save();
        var archGrad = ctx.createRadialGradient(cx, cy, shadowR * 0.96, cx, cy, upperRy * 1.18);
        archGrad.addColorStop(0.0, 'rgba(255,220,160,0.0)');
        archGrad.addColorStop(0.14, 'rgba(255,218,150,0.86)');
        archGrad.addColorStop(0.36, 'rgba(236,128,46,0.68)');
        archGrad.addColorStop(0.68, 'rgba(160,62,22,0.26)');
        archGrad.addColorStop(1.0, 'rgba(0,0,0,0.0)');
        ctx.translate(cx, cy);
        ctx.scale(1.16, 1.0);
        ctx.beginPath();
        ctx.ellipse(0, 0, upperRy * 1.08, upperRy * 1.08, 0, Math.PI * 0.92, Math.PI * 2.08);
        ctx.fillStyle = archGrad;
        ctx.fill();
        ctx.restore();

        /* Subtle lower secondary lensed arch beneath the shadow */
        ctx.save();
        var lowGrad = ctx.createRadialGradient(cx, cy, shadowR * 0.98, cx, cy, lowerRy * 1.16);
        lowGrad.addColorStop(0.0, 'rgba(255,212,145,0.0)');
        lowGrad.addColorStop(0.18, 'rgba(255,204,132,0.60)');
        lowGrad.addColorStop(0.48, 'rgba(210,98,34,0.34)');
        lowGrad.addColorStop(1.0, 'rgba(0,0,0,0.0)');
        ctx.translate(cx, cy);
        ctx.scale(1.08, 1.0);
        ctx.beginPath();
        ctx.ellipse(0, 0, lowerRy * 1.06, lowerRy * 1.06, 0, Math.PI * 0.06, Math.PI * 0.94);
        ctx.fillStyle = lowGrad;
        ctx.fill();
        ctx.restore();

        /* Smooth upper/lower arch filaments (feathered with alpha tapering at flanks) */
        var archSteps = isLow ? 10 : 18;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        for (var b = 0; b < archSteps; b++) {
          var tb = b / (archSteps - 1);
          var arx = lerp(shadowR * 1.07, outerRx * 0.72, tb);
          var ary = lerp(shadowR * 1.08, upperRy * 1.02, tb);
          ctx.globalAlpha = (1 - tb) * (1 - tb) * 0.13 + 0.025;
          ctx.strokeStyle = dopSoft;
          ctx.lineWidth = Math.max(1.2, S * lerp(0.022, 0.008, tb));
          ctx.beginPath();
          ctx.ellipse(cx, cy, arx, ary, 0, Math.PI * 1.05, Math.PI * 1.95);
          ctx.stroke();
        }
        ctx.restore();

        /* Black hole shadow with tight dark edge */
        var shG = ctx.createRadialGradient(cx, cy, shadowR * 0.65, cx, cy, shadowR * 1.04);
        shG.addColorStop(0, '#000000');
        shG.addColorStop(0.90, '#000000');
        shG.addColorStop(1, 'rgba(0,0,0,0.82)');
        ctx.fillStyle = shG;
        ctx.beginPath();
        ctx.arc(cx, cy, shadowR * 1.04, 0, 6.2832);
        ctx.fill();

        /* Crisp pale cyan-white photon ring hugging the true shadow boundary */
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, shadowR * 1.06, 0, 6.2832);
        ctx.lineWidth = Math.max(1.1, S * 0.0045);
        ctx.strokeStyle = 'rgba(208,228,255,0.82)';
        ctx.shadowBlur = S * 0.018;
        ctx.shadowColor = 'rgba(155,205,255,0.75)';
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.restore();

        /* Seamless front accretion disk: smooth feathered elliptical glow + striations */
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(cx, cy, outerRx, outerRyFront, 0, -Math.PI * 0.08, Math.PI * 1.08);
        ctx.ellipse(cx, cy, innerRx * 0.96, innerRyFront * 0.96, 0, Math.PI * 1.08, -Math.PI * 0.08, true);
        ctx.closePath();
        ctx.fillStyle = dop;
        ctx.globalAlpha = 0.28;
        ctx.fill();
        ctx.restore();

        var frontSteps = isLow ? 12 : 24;
        ctx.save();
        ctx.lineCap = 'round';
        for (var fb = 0; fb < frontSteps; fb++) {
          var tf = fb / (frontSteps - 1);
          var frx = lerp(innerRx, outerRx, tf);
          var fry = lerp(innerRyFront, outerRyFront, tf);
          ctx.globalAlpha = (0.34 - 0.26 * tf) * (fb === 0 ? 1.35 : 1.0);
          ctx.strokeStyle = dopSoft;
          ctx.lineWidth = Math.max(1.5, S * lerp(0.032, 0.010, tf));
          ctx.beginPath();
          ctx.ellipse(cx, cy, frx, fry, 0, Math.PI * 0.02, Math.PI * 0.98);
          ctx.stroke();
        }
        ctx.restore();

        /* Differentially rotating Keplerian plasma filaments (Doppler boosted left) */
        var filCount = isLow ? 28 : filaments.length;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        for (var k = 0; k < filCount; k++) {
          var fl = filaments[k];
          var omega = 0.55 / Math.pow(0.28 + fl.f, 1.5);
          var ang = fl.a0 - state.time * omega * (0.65 + 0.45 * state.spin);
          var aStart = ang;
          var aEnd = ang + fl.len * 0.55;
          var mid = 0.5 * (aStart + aEnd);
          var sinMid = Math.sin(mid);
          if (sinMid < -0.15) continue; // draw front hemisphere filaments seamlessly
          var rxk = lerp(innerRx * 1.02, outerRx * 0.96, fl.f);
          var ryk = lerp(innerRyFront * 1.02, outerRyFront * 0.96, fl.f);
          var mx = cx + rxk * Math.cos(mid);
          var boost = clamp(0.32 + 0.72 * ((cx + outerRx * 0.65 - mx) / (outerRx * 1.3)), 0.12, 1.0);
          var fade = clamp((1 - fl.f * 0.72) * fl.br * boost * clamp(sinMid + 0.25, 0, 1), 0, 0.65);
          if (fade < 0.02) continue;
          ctx.strokeStyle = 'rgba(255,' + Math.round(lerp(130, 232, boost)) + ',' +
            Math.round(lerp(56, 175, boost)) + ',' + fade.toFixed(3) + ')';
          ctx.lineWidth = fl.w * (S / 850 + 0.4);
          ctx.beginPath();
          ctx.ellipse(cx, cy, rxk, ryk, 0, aStart, aEnd);
          ctx.stroke();
        }
        ctx.restore();
      }
    };
  }

  /* ------------------------------------------------------------------ */
  /* Main initialisation                                                 */
  /* ------------------------------------------------------------------ */

  function init() {
    var canvas = document.getElementById('bh-canvas');
    if (!canvas) return;

    var spinInput = document.getElementById('bh-spin');
    var tiltInput = document.getElementById('bh-tilt');
    var speedInput = document.getElementById('bh-speed');
    var pauseBtn = document.getElementById('bh-pause');
    var spinVal = document.getElementById('bh-spin-val');
    var tiltVal = document.getElementById('bh-tilt-val');
    var speedVal = document.getElementById('bh-speed-val');

    var reduced = false;
    try {
      reduced = !!(window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) { reduced = false; }

    function numFrom(el, fallback) {
      if (!el) return fallback;
      var v = parseFloat(el.value);
      return isFinite(v) ? v : fallback;
    }

    var DEFAULT_AZIMUTH = 0.85;
    var state = {
      spin: clamp(numFrom(spinInput, 0.7), 0, 0.95),
      tiltDeg: clamp(numFrom(tiltInput, 18), -60, 60),
      elevation: 0,
      azimuth: DEFAULT_AZIMUTH,
      speed: clamp(numFrom(speedInput, 1), 0, 2),
      time: reduced ? 14.0 : 6.0,
      paused: reduced
    };
    state.elevation = state.tiltDeg * TAU_OVER_180;

    function derived() {
      var isco = iscoRadius(state.spin);
      var diskInner = clamp(isco, 2.8, 6.0) * 0.98;
      var aspect = canvas.height > 0 ? canvas.width / canvas.height : 1.6;
      var q = currentQuality();
      return {
        diskInner: diskInner,
        diskOuter: Math.max(12.0, diskInner + 7.0),
        photonR: 3.02,
        camDist: aspect < 0.75 ? 36 : (aspect < 1.05 ? 28 : 24),
        steps: q.steps,
        detail: q.detail
      };
    }

    function updateReadouts() {
      if (spinVal) spinVal.textContent = state.spin.toFixed(2);
      if (tiltVal) tiltVal.textContent = Math.round(state.tiltDeg) + '°';
      if (speedVal) speedVal.textContent = state.speed.toFixed(2) + '×';
    }

    /* renderers: WebGL raymarch first, 2D fallback, never throws.
       A canvas that holds a WebGL context cannot also vend a 2d
       context, so when WebGL exists the fallback renders into an
       offscreen canvas and the Threaded (2D) preset blits it via the
       WebGL texture path; without WebGL the fallback owns #bh-canvas
       directly (the original fallback behaviour). */
    var glRenderer = null;
    try { glRenderer = createWebGLRenderer(canvas); } catch (e) { glRenderer = null; }
    var renderer = glRenderer;
    var fallbackRenderer = null;
    var fallbackCanvas = null;
    if (glRenderer) {
      fallbackCanvas = document.createElement('canvas');
      try { fallbackRenderer = create2DRenderer(fallbackCanvas); } catch (e) { fallbackRenderer = null; }
      if (!fallbackRenderer) fallbackCanvas = null;
    } else {
      fallbackCanvas = canvas;
      try { renderer = create2DRenderer(canvas); } catch (e) { renderer = null; }
      fallbackRenderer = renderer;
    }
    if (!renderer) return;

    /* ---- quality tiers (adaptive Auto ladder + manual override) ----
       Auto ladder (tier 0..3): scale 1.0/0.85/0.70/0.55, steps
       128/112/96/80, detail off only at tier 3. Auto peak DPR capped
       at 1.75 (2.0 only in explicit High). Manual: High = DPR<=2 +
       128 steps, Medium = 0.75 + 96 steps, Low = 0.55 + 80 steps.
       Every budget exceeds the step index at which lensed back-disk
       crossings occur (median ~43, tilt-0 band ~63-68 at the old step
       size; see README), so no tier times out into a wedge/bowl.
       Threaded (2D) is a manual-only preset forcing the 2D fallback
       renderer at full fidelity (steps sentinel 128 > the low-tier
       cutoff, so 16 arc bands + orbiting knots stay on); the Auto
       ladder never selects it. */
    var TIERS = [
      { scale: 1.0, steps: 128, detail: 1 },
      { scale: 0.85, steps: 112, detail: 1 },
      { scale: 0.7, steps: 96, detail: 1 },
      { scale: 0.55, steps: 80, detail: 0 }
    ];
    var qualityMode = 'auto'; /* 'auto'|'high'|'medium'|'low'|'threaded' */
    var qualityTier = 0;      /* Auto ladder index 0..3 */
    function currentQuality() {
      if (qualityMode === 'high') return { scale: 1.0, steps: 128, detail: 1, dprCap: 2.0 };
      if (qualityMode === 'medium') return { scale: 0.75, steps: 96, detail: 1, dprCap: 1.75 };
      if (qualityMode === 'low') return { scale: 0.55, steps: 80, detail: 0, dprCap: 1.75 };
      /* Threaded (2D): scale 1.0; steps=128 is a full-fidelity sentinel
         for the 2D renderer (above its <=80 low-tier reductions). */
      if (qualityMode === 'threaded') return { scale: 1.0, steps: 128, detail: 1, dprCap: 1.75 };
      var t = TIERS[clamp(qualityTier, 0, 3)];
      return { scale: t.scale, steps: t.steps, detail: t.detail, dprCap: 1.75 };
    }
    function reportedTier() {
      if (qualityMode === 'high') return 0;
      if (qualityMode === 'medium') return 2;
      if (qualityMode === 'low') return 3;
      if (qualityMode === 'threaded') return 0; /* full scale; mode/renderer disambiguate */
      return clamp(qualityTier, 0, 3);
    }
    function activeRendererName() {
      if (qualityMode === 'threaded' && fallbackRenderer) return 'fallback2d';
      return (renderer && renderer.isGL) ? 'webgl' : 'fallback2d';
    }

    /* ---- sizing (only touches canvas backing store when size changes) ---- */
    function fitCanvas() {
      var w = canvas.clientWidth || 0;
      var h = canvas.clientHeight || 0;
      if (!w && canvas.parentElement) w = canvas.parentElement.clientWidth || 0;
      if (!h && canvas.parentElement) h = canvas.parentElement.clientHeight || 0;
      if (!w) w = window.innerWidth || 1280;
      if (!h) h = window.innerHeight || 720;
      var q = currentQuality();
      var dpr = Math.min(window.devicePixelRatio || 1, q.dprCap) * q.scale;
      var W = Math.max(2, Math.round(w * dpr));
      var H = Math.max(2, Math.round(h * dpr));
      if (W !== canvas.width || H !== canvas.height) {
        canvas.width = W;
        canvas.height = H;
        return true;
      }
      return false;
    }

    /* ---- on-demand rendering core ----
       A frame is drawn ONLY when: (a) the rAF loop is actively playing
       (not paused, speed>0, onscreen, visible) — one frame per tick; or
       (b) invalidate() fires while idle/paused/offscreen-speed0 — drawn
       synchronously/immediately (slider drags feel instant), coalesced
       while playing via the dirty flag + single pending rAF. Hidden /
       offscreen invalidations are deferred (dirty) until re-entry. */
    var rafId = 0;
    var lastTs = 0;
    var onscreen = true;
    var dirty = true;
    var dragging = false;
    var framesRendered = 0;
    var lastFps = 0;
    var fpsWindowStart = 0;
    var fpsFrames = 0;
    var goodWindows = 0;

    var stats = null;
    try {
      stats = window.__BH_STATS__ || {};
      window.__BH_STATS__ = stats;
    } catch (e) { stats = {}; }

    function isPlayingActive() {
      return !state.paused && state.speed > 0 && onscreen && !document.hidden;
    }
    function updateStats() {
      if (!stats) return;
      var q = currentQuality();
      stats.framesRendered = framesRendered;
      stats.qualityTier = reportedTier();
      stats.mode = qualityMode;
      stats.qualityMode = qualityMode;
      stats.steps = q.steps;
      stats.renderScale = q.scale;
      stats.detail = q.detail;
      stats.renderer = activeRendererName();
      stats.fallback = (stats.renderer !== 'webgl');
      stats.fps = lastFps;
      stats.playing = isPlayingActive();
      stats.paused = state.paused;
      stats.speed = state.speed;
      stats.onscreen = onscreen;
      stats.width = canvas.width;
      stats.height = canvas.height;
    }
    function drawNow() {
      fitCanvas();
      try {
        var d = derived();
        if (qualityMode === 'threaded' && fallbackRenderer) {
          if (glRenderer && fallbackCanvas && fallbackCanvas !== canvas) {
            /* WebGL-locked canvas: fallback drew offscreen, blit it up. */
            if (fallbackCanvas.width !== canvas.width ||
                fallbackCanvas.height !== canvas.height) {
              fallbackCanvas.width = canvas.width;
              fallbackCanvas.height = canvas.height;
            }
            fallbackRenderer.draw(state, d);
            glRenderer.drawTexture(fallbackCanvas);
          } else {
            fallbackRenderer.draw(state, d);
          }
        } else {
          renderer.draw(state, d);
        }
      } catch (e) { /* never throw in frame */ }
      framesRendered++;
      dirty = false;
      updateStats();
    }

    function resetFpsWindow() {
      fpsWindowStart = 0;
      fpsFrames = 0;
      goodWindows = 0;
    }
    function measureFps(ts) {
      if (!fpsWindowStart) { fpsWindowStart = ts; fpsFrames = 0; return; }
      fpsFrames++;
      var elapsed = ts - fpsWindowStart;
      if (elapsed < 1000) return;
      var fps = fpsFrames * 1000 / elapsed;
      lastFps = Math.round(fps * 10) / 10;
      if (qualityMode === 'auto') {
        if (fps < 45 && qualityTier < 3) {
          qualityTier++;
          goodWindows = 0;
          fitCanvas();
        } else if (fps > 55 && qualityTier > 0) {
          goodWindows++; /* step back up only after ~3 good 1s windows */
          if (goodWindows >= 3) {
            qualityTier--;
            goodWindows = 0;
            fitCanvas();
          }
        } else {
          goodWindows = 0;
        }
      }
      fpsWindowStart = ts;
      fpsFrames = 0;
      updateStats();
    }

    function frame(ts) {
      rafId = 0;
      if (!isPlayingActive()) { lastTs = 0; return; } /* do not reschedule */
      var dtMs = lastTs ? (ts - lastTs) : 16.7;
      lastTs = ts;
      var dt = clamp(dtMs / 1000, 0, 0.05);
      var sdt = dt * state.speed;
      state.time += sdt;
      if (!dragging) state.azimuth += sdt * 0.012; /* very slow drift */
      drawNow();
      measureFps(ts);
      if (isPlayingActive()) rafId = window.requestAnimationFrame(frame);
    }
    function ensureLoop() {
      if (rafId || !isPlayingActive()) return;
      lastTs = 0; /* fresh baseline: no time jump after pause/offscreen */
      resetFpsWindow();
      rafId = window.requestAnimationFrame(frame);
      updateStats();
    }
    function stopLoop() {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = 0;
      lastTs = 0;
      resetFpsWindow();
    }
    function syncLoop() {
      if (isPlayingActive()) ensureLoop(); else stopLoop();
    }
    function invalidate() {
      dirty = true;
      syncLoop();
      if (document.hidden || !onscreen) { updateStats(); return; } /* deferred */
      if (!isPlayingActive()) drawNow(); /* synchronous, instant when idle */
      /* else: pending rAF tick draws once (bursts coalesce into one frame) */
    }

    function setPaused(p) {
      state.paused = p;
      if (pauseBtn) {
        pauseBtn.setAttribute('aria-pressed', p ? 'true' : 'false');
        pauseBtn.textContent = p ? 'Play' : 'Pause';
        if (pauseBtn.classList) {
          if (p) pauseBtn.classList.add('bh-paused');
          else pauseBtn.classList.remove('bh-paused');
        }
      }
      if (p) stopLoop(); else syncLoop();
      updateStats();
    }

    /* ---- quality select: reuse a static #bh-quality if present, else
       inject one into the .hero-controls card (guarded no-op if absent) ---- */
    var qualitySelect = null;
    try { qualitySelect = document.getElementById('bh-quality'); } catch (e) { qualitySelect = null; }
    if (!qualitySelect) {
      try {
        var card = document.querySelector('.hero-controls');
        if (card) {
          var wrap = document.createElement('div');
          wrap.className = 'control bh-quality-control';
          wrap.style.marginTop = '0.75rem';
          var lab = document.createElement('label');
          lab.setAttribute('for', 'bh-quality');
          var labText = document.createElement('span');
          labText.className = 'control-label';
          labText.textContent = 'Quality';
          lab.appendChild(labText);
          var sel = document.createElement('select');
          sel.id = 'bh-quality';
          sel.setAttribute('aria-label', 'Render quality');
          sel.style.font = 'inherit';
          var opts = [['auto', 'Auto'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low'], ['threaded', 'Threaded (2D)']];
          for (var oi = 0; oi < opts.length; oi++) {
            var opt = document.createElement('option');
            opt.value = opts[oi][0];
            opt.textContent = opts[oi][1];
            sel.appendChild(opt);
          }
          sel.value = 'auto';
          lab.appendChild(sel);
          wrap.appendChild(lab);
          card.appendChild(wrap);
          qualitySelect = sel;
        }
      } catch (e) { qualitySelect = null; }
    }
    if (qualitySelect) {
      /* Reused static select: ensure the Threaded (2D) preset exists. */
      var hasThreaded = false;
      for (var ti = 0; ti < qualitySelect.options.length; ti++) {
        if (qualitySelect.options[ti].value === 'threaded') hasThreaded = true;
      }
      if (!hasThreaded) {
        var tOpt = document.createElement('option');
        tOpt.value = 'threaded';
        tOpt.textContent = 'Threaded (2D)';
        qualitySelect.appendChild(tOpt);
      }
      var qv = String(qualitySelect.value || 'auto').toLowerCase();
      if (qv === 'high' || qv === 'medium' || qv === 'low' || qv === 'threaded') qualityMode = qv;
    }
    function onQuality() {
      if (!qualitySelect) return;
      var v = String(qualitySelect.value || 'auto').toLowerCase();
      var next = (v === 'high' || v === 'medium' || v === 'low' || v === 'threaded') ? v : 'auto';
      if (next === qualityMode) return; /* dedupe change+input double-fire */
      qualityMode = next;
      qualityTier = 0;
      resetFpsWindow();
      fitCanvas();
      invalidate();
    }
    if (qualitySelect) {
      qualitySelect.addEventListener('change', onQuality);
      qualitySelect.addEventListener('input', onQuality);
    }

    /* ---- controls (every change goes through invalidate(): one frame
       when idle/paused, next tick when playing) ---- */
    function onSpin() {
      state.spin = clamp(numFrom(spinInput, state.spin), 0, 0.95);
      updateReadouts();
      invalidate();
    }
    function onTilt() {
      state.tiltDeg = clamp(numFrom(tiltInput, state.tiltDeg), -60, 60);
      state.elevation = state.tiltDeg * TAU_OVER_180;
      updateReadouts();
      invalidate();
    }
    function onSpeed() {
      state.speed = clamp(numFrom(speedInput, state.speed), 0, 2);
      updateReadouts();
      invalidate(); /* speed 0 stops the loop; >0 (unpaused) restarts it */
    }
    if (spinInput) spinInput.addEventListener('input', onSpin);
    if (tiltInput) tiltInput.addEventListener('input', onTilt);
    if (speedInput) speedInput.addEventListener('input', onSpeed);
    if (pauseBtn) {
      pauseBtn.addEventListener('click', function () { setPaused(!state.paused); });
    }

    /* ---- pointer orbit (drag) + double-click reset ---- */
    var lastX = 0, lastY = 0;
    try { canvas.style.touchAction = 'pan-y'; } catch (e) { /* ignore */ }
    try { canvas.style.cursor = 'grab'; } catch (e) { /* ignore */ }

    canvas.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      dragging = true;
      lastX = e.clientX; lastY = e.clientY;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      try { canvas.style.cursor = 'grabbing'; } catch (err) { /* ignore */ }
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - lastX;
      var dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      state.azimuth -= dx * 0.0052;
      var el = clamp(state.elevation - dy * 0.0052, -60 * TAU_OVER_180, 60 * TAU_OVER_180);
      state.elevation = el;
      state.tiltDeg = el / TAU_OVER_180;
      if (tiltInput) tiltInput.value = String(Math.round(state.tiltDeg));
      updateReadouts();
      invalidate();
    });
    function endDrag() {
      dragging = false;
      try { canvas.style.cursor = 'grab'; } catch (e) { /* ignore */ }
    }
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('dblclick', function () {
      state.azimuth = DEFAULT_AZIMUTH;
      state.tiltDeg = clamp(numFrom(tiltInput, 18), -60, 60);
      state.elevation = state.tiltDeg * TAU_OVER_180;
      updateReadouts();
      invalidate();
    });

    /* ---- resize + visibility + offscreen ---- */
    function onResize() {
      var changed = fitCanvas();
      if (changed || dirty) invalidate(); /* unchanged size + clean: no draw */
    }
    window.addEventListener('resize', onResize);
    if (window.ResizeObserver) {
      try {
        var ro = new window.ResizeObserver(onResize);
        ro.observe(canvas);
        if (canvas.parentElement) ro.observe(canvas.parentElement);
      } catch (e) { /* window resize listener still covers us */ }
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        stopLoop();
      } else {
        lastTs = 0;
        resetFpsWindow();
        syncLoop();
        if (!isPlayingActive() && dirty && onscreen) drawNow();
      }
      updateStats();
    });
    if (window.IntersectionObserver) {
      try {
        var io = new window.IntersectionObserver(function (entries) {
          for (var i = 0; i < entries.length; i++) {
            if (entries[i].target !== canvas) continue;
            var now = !!entries[i].isIntersecting;
            if (now === onscreen) continue;
            onscreen = now;
            if (!onscreen) {
              stopLoop(); /* zero rAF while hero is out of viewport */
            } else {
              lastTs = 0; /* no time jump on re-entry */
              resetFpsWindow();
              syncLoop();
              if (!isPlayingActive() && dirty) drawNow();
            }
            updateStats();
          }
        }, { threshold: 0 });
        io.observe(canvas);
      } catch (e) { onscreen = true; }
    }

    /* ---- go ---- */
    updateReadouts();
    setPaused(state.paused); /* syncs button; loop only if playing-active */
    drawNow();               /* first frame even when reduced-motion/paused */
    updateStats();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
