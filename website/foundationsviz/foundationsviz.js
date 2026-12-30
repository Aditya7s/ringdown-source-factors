/*
 * foundationsviz/foundationsviz.js — potential-barrier scattering showcase
 *
 * Standalone page renderer for foundationsviz/index.html. A WebGL 3D
 * heightfield landscape of the scalar tortoise-coordinate potential barrier
 * V_*(r) for (l,m)=(2,2), extruded along a second axis, with a schematic
 * wavepacket that falls in from infinity, splits at the barrier peak
 * (reflect / transmit / trapped), and then leaks away as damped ringing
 * on the peak. Sibling to ../binary/ (page chrome, URL contract, capture
 * pipeline) and ../photon/.
 *
 * Barrier formula (reused verbatim from visuals/scripts/teukolsky_potential.py,
 * function v_scalar): the exact s=0 scalar tortoise barrier obtained from
 *   Delta d/dr(Delta dR/dr) + [K^2 - Delta*lambda] R = 0,  K=(r^2+a^2)omega-am,
 * via u=sqrt(r^2+a^2) R, dr-star/dr=(r^2+a^2)/Delta, evaluated at the scalar
 * fundamental frequency from visuals/data/qnm_scalar_fundamental.csv
 * (row a=0.6920851868170296: Mf_omega_re=0.6526808171107228,
 *  A_re=5.97130865110395). At a=0, lambda=6 this reproduces the known
 * Schwarzschild scalar potential Delta/r^4 (6+2/r) exactly (verified in
 * teukolsky_potential.py). Units M_f=1 throughout; a=0.692085 (BBH:0305-like
 * remnant spin). Radii: r+ = 1+sqrt(1-a^2) = 1.7218, prograde photon ring
 * r_ph = 2[1+cos((2/3)arccos(-a))] = 2.0280. The barrier peak
 * (Vmax ~= 0.4896 M_f^-2 at r ~= 2.266 M_f) sits just outside the light ring.
 *
 * Tortoise coordinate: r*(r) is built by numerical (trapezoid) integration
 * of drstar/dr=(r^2+a^2)/Delta over a horizon-dense r-grid, then shifted by a
 * constant so r*=0 at the barrier peak (r* is only defined up to an additive
 * constant; the horizon is at r*->-inf). Note the source convention
 * V_* = omega^2 - Omega^2 tends to omega^2-(omega-m*Omega_H)^2 ~= 0.363 at
 * the horizon and to 0 at infinity, so the terrain's left shelf is the true
 * shape of the plotted formula (see teukolsky_potential.py panel A).
 *
 * Wavepacket: SCHEMATIC, a pure function of timeline t (see computeState):
 * Gaussian bands on the surface. Approach 0-0.30, scattering/split
 * 0.30-0.55, leakage ringing 0.55-1. Illustrative energy split at the peak:
 * reflected 50% / transmitted 30% / trapped 20% (amplitudes 0.71/0.55/0.45).
 * The trapped part rings on the peak with a damped oscillation standing in
 * for QNM leakage. This is NOT a time-domain Teukolsky evolution.
 *
 * URL contract (binding for GIF capture, exactly as ../binary/):
 *   ?t=<0..1>   start / set timeline position
 *   ?still=1    render ONE static frame at t (no rAF loop); re-rendered on
 *               scrub / resize / stage jump / camera drag. Every visual
 *               state is a pure function of t (plus user camera drag).
 *   (no params) autoplays, looping (24 s at 1x), brief fade at the seam.
 *
 * Robustness: WebGL -> 2D-canvas schematic fallback sharing computeState();
 * prefers-reduced-motion -> static frame at t=0.45; rAF paused when hidden.
 * window.__FOUND_STATS__ updated every frame; window.FoundationsViz and
 * module.exports expose the pure timeline/potential functions for tests.
 */
(function () {
  'use strict';

  /* ---------------- constants ---------------- */
  var TOTAL_SEC = 24.0;
  var A_SPIN = 0.6920851868170296;          /* BBH:0305-like remnant spin */
  var OMEGA_SCAL = 0.6526808171107228;      /* Re(M_f omega_scal), s=0 fund. */
  var LAMBDA_SCAL = 5.97130865110395;       /* Re A_scal, (l,m)=(2,2) */
  var M_AZ = 2;
  var R_PLUS = 1 + Math.sqrt(1 - A_SPIN * A_SPIN);                       /* 1.7218 */
  var R_PH = 2 * (1 + Math.cos((2 / 3) * Math.acos(-A_SPIN)));          /* 2.0280 */
  var X_MIN = -12, X_MAX = 14;             /* displayed r-star/Mf window   */
  var Z_HALF = 5.2;                        /* extrusion half-depth         */
  var HSCALE = 9.0;                        /* height = HSCALE * V_*        */
  var Y_BASE = -1.15;                      /* skirt/floor base height      */
  var CAM_TARGET = [-2.2, 2.3, 0];
  var CAM_DIST = 30.0;

  /* Illustrative energy split at the barrier (amplitudes = sqrt(energy)). */
  var E_REFL = 0.50, E_TRANS = 0.30, E_TRAP = 0.20;
  var AMP_REFL = Math.sqrt(E_REFL), AMP_TRANS = Math.sqrt(E_TRANS), AMP_TRAP = Math.sqrt(E_TRAP);

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(a, b, x) {
    var s = clamp((x - a) / Math.max(b - a, 1e-9), 0, 1);
    return s * s * (3 - 2 * s);
  }

  /* ---------------- scalar tortoise barrier V_*(r) ----------------
     Verbatim port of v_scalar() in visuals/scripts/teukolsky_potential.py
     (M=1 units, tortoise coordinate r*). */
  function potentialAtR(r) {
    var a = A_SPIN, omega = OMEGA_SCAL, lam = LAMBDA_SCAL, m = M_AZ;
    var D = r * r - 2 * r + a * a;
    var Dp = 2 * r - 2;
    var K = (r * r + a * a) * omega - a * m;
    var f = D / (r * r + a * a);
    var q = -r / (r * r + a * a);                          /* phi'/phi */
    var qp_q2 = (2 * r * r - a * a) / Math.pow(r * r + a * a, 2);   /* phi''/phi */
    var Om2 = f * f * (K * K / (D * D) - lam / D + qp_q2 + (Dp / D) * q);
    return omega * omega - Om2;
  }

  /* Barrier peak by golden-section search on [1.9, 3.2]. */
  var PEAK_R = (function () {
    var lo = 1.9, hi = 3.2, gr = (Math.sqrt(5) - 1) / 2;
    var c = hi - gr * (hi - lo), d = lo + gr * (hi - lo);
    for (var i = 0; i < 200; i++) {
      if (potentialAtR(c) < potentialAtR(d)) lo = c; else hi = d;
      c = hi - gr * (hi - lo); d = lo + gr * (hi - lo);
    }
    return (lo + hi) / 2;
  })();
  var VMAX = potentialAtR(PEAK_R);
  var V_HORIZ = OMEGA_SCAL * OMEGA_SCAL -
    Math.pow(OMEGA_SCAL - M_AZ * A_SPIN / (R_PLUS * R_PLUS + A_SPIN * A_SPIN), 2);

  /* ---------------- tortoise table r <-> r* ----------------
     Dense-in-log(r-r+) grid; trapezoid integral of (r^2+a^2)/Delta;
     shifted so r*(PEAK_R)=0. */
  var tblR = [], tblX = [];
  (function buildTortoise() {
    var rs = [], i;
    var lo = Math.log(1e-9), hi = Math.log(0.4), N1 = 900;
    for (i = 0; i <= N1; i++) rs.push(R_PLUS + Math.exp(lo + (hi - lo) * i / N1));
    var N2 = 900, r1 = R_PLUS + 0.4;
    for (i = 1; i <= N2; i++) rs.push(r1 + (20 - r1) * i / N2);
    var cum = new Float64Array(rs.length);
    function g(r) { var D = r * r - 2 * r + A_SPIN * A_SPIN; return (r * r + A_SPIN * A_SPIN) / D; }
    for (i = 1; i < rs.length; i++) cum[i] = cum[i - 1] + 0.5 * (g(rs[i]) + g(rs[i - 1])) * (rs[i] - rs[i - 1]);
    function interpCum(r) {
      var j = 0, a = 0, b = rs.length - 1;
      while (b - a > 1) { var m = (a + b) >> 1; if (rs[m] <= r) a = m; else b = m; }
      j = a;
      var f = (r - rs[j]) / (rs[j + 1] - rs[j]);
      return cum[j] + f * (cum[j + 1] - cum[j]);
    }
    var shift = interpCum(PEAK_R);
    tblR = rs;
    tblX = new Float64Array(rs.length);
    for (i = 0; i < rs.length; i++) tblX[i] = cum[i] - shift;
  })();
  function rStarAtR(r) {
    var a = 0, b = tblR.length - 1;
    if (r <= tblR[0]) return tblX[0] - 1;               /* inside-display horizon */
    while (b - a > 1) { var m = (a + b) >> 1; if (tblR[m] <= r) a = m; else b = m; }
    var f = (r - tblR[a]) / (tblR[a + 1] - tblR[a]);
    return tblX[a] + f * (tblX[a + 1] - tblX[a]);
  }
  function rAtRStar(x) {
    var a = 0, b = tblX.length - 1;
    if (x <= tblX[0]) return tblR[0] + (x - tblX[0]) * 1e-6;
    if (x >= tblX[b]) return tblR[b] + (x - tblX[b]);
    while (b - a > 1) { var m = (a + b) >> 1; if (tblX[m] <= x) a = m; else b = m; }
    var f = (x - tblX[a]) / (tblX[a + 1] - tblX[a]);
    return tblR[a] + f * (tblR[a + 1] - tblR[a]);
  }
  function heightAtX(x) { return HSCALE * Math.max(potentialAtR(rAtRStar(x)), 0); }
  var X_PH = rStarAtR(R_PH);

  /* ---------------- timeline: schematic wavepacket (pure f(t)) ---------------- */
  function stageAt(t) {
    t = clamp(t, 0, 1);
    if (t < 0.30) return 'Approach';
    if (t < 0.55) return 'Scattering';
    return 'Leakage';
  }
  var STAGE_TEXT = {
    Approach: 'A wavepacket falls in from infinity (right) toward the barrier peak near the light ring.',
    Scattering: 'At the peak it splits: reflected \u2192 \u221E, transmitted \u2192 horizon, trapped ringing on the peak. Shown split 50/30/20 (energy, illustrative).',
    Leakage: 'The trapped energy leaks to infinity and down the horizon — the leak rates are Im \u03C9_QNM. (Schematic damped ringing, not a Teukolsky evolution.)'
  };
  var PKT_LABEL = {
    incoming: 'incoming packet', reflected: 'reflected \u2192 \u221E',
    transmitted: 'transmitted \u2192 horizon', trapped: 'trapped \u00B7 ringing',
    leakR: 'leak \u2192 \u221E', leakL: 'leak \u2192 horizon'
  };
  function computeState(t) {
    t = clamp(t, 0, 1);
    var sSplit = smoothstep(0.30, 0.44, t);
    var envSplit = smoothstep(0.35, 0.47, t);
    var travel = smoothstep(0.35, 0.60, t);
    var decay = Math.exp(-Math.max(0, t - 0.55) / 0.30);
    var ringBlend = smoothstep(0.55, 0.62, t);
    var ringMod = 0.78 + 0.34 * Math.cos(2 * Math.PI * (t - 0.55) / 0.085);
    var osc = lerp(1, ringMod, ringBlend);
    var leakEnv = smoothstep(0.55, 0.66, t) * (1 - smoothstep(0.90, 1.0, t));
    var trapAmp = AMP_TRAP * smoothstep(0.33, 0.48, t) * decay;
    var packets = [
      { kind: 'incoming', x: lerp(11.0, 0.2, smoothstep(0.0, 0.38, t)), amp: 1.0 * (1 - sSplit), width: 1.45 },
      { kind: 'reflected', x: lerp(0.2, 10.8, travel), amp: AMP_REFL * envSplit * (1 - 0.55 * smoothstep(0.78, 0.98, t)), width: 1.25 },
      { kind: 'transmitted', x: lerp(0.2, -11.6, travel), amp: AMP_TRANS * envSplit * (1 - 0.45 * smoothstep(0.80, 0.98, t)), width: 1.25 },
      { kind: 'trapped', x: 0.1, amp: trapAmp * osc, width: 1.0 },
      { kind: 'leakR', x: lerp(2.2, 9.5, smoothstep(0.55, 1.0, t)), amp: 0.30 * decay * leakEnv, width: 1.3 },
      { kind: 'leakL', x: lerp(-2.2, -10.8, smoothstep(0.55, 1.0, t)), amp: 0.28 * decay * leakEnv, width: 1.3 }
    ];
    var trapPct = (t > 0.55) ? Math.round(100 * E_TRAP * decay) : Math.round(100 * E_TRAP * smoothstep(0.33, 0.48, t));
    return {
      t: t, phase: stageAt(t), stageText: STAGE_TEXT[stageAt(t)],
      packets: packets,
      trappedAmp: trapAmp * osc, trappedEnv: trapAmp, trappedPct: trapPct,
      ringOsc: osc,
      camAz: 0.22 + 0.08 * Math.sin(2 * Math.PI * t),
      camEl: 0.82 + 0.05 * Math.sin(4 * Math.PI * t + 1.0)
    };
  }

  /* ---------------- small mat4 (column-major) ---------------- */
  function mat4Perspective(fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far), o = new Float32Array(16);
    o[0] = f / aspect; o[5] = f; o[10] = (far + near) * nf; o[11] = -1; o[14] = 2 * far * near * nf;
    return o;
  }
  function mat4LookAt(eye, center, up) {
    var zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
    var zl = Math.hypot(zx, zy, zz); zx /= zl; zy /= zl; zz /= zl;
    var xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    var xl = Math.hypot(xx, xy, xz) || 1; xx /= xl; xy /= xl; xz /= xl;
    var yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    var o = new Float32Array(16);
    o[0] = xx; o[1] = yx; o[2] = zx;
    o[4] = xy; o[5] = yy; o[6] = zy;
    o[8] = xz; o[9] = yz; o[10] = zz;
    o[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    o[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    o[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    o[15] = 1;
    return o;
  }
  function mat4Multiply(a, b) {           /* a*b (b applied first) */
    var o = new Float32Array(16), i, j, k;
    for (j = 0; j < 4; j++) for (i = 0; i < 4; i++) {
      var s = 0;
      for (k = 0; k < 4; k++) s += a[k * 4 + i] * b[j * 4 + k];
      o[j * 4 + i] = s;
    }
    return o;
  }
  function projectPoint(mvp, p, w, h) {
    var x = p[0], y = p[1], z = p[2];
    var cw = mvp[3] * x + mvp[7] * y + mvp[11] * z + mvp[15];
    if (cw <= 0.01) return null;
    var cx = mvp[0] * x + mvp[4] * y + mvp[8] * z + mvp[12];
    var cy = mvp[1] * x + mvp[5] * y + mvp[9] * z + mvp[13];
    return [((cx / cw) + 1) * 0.5 * w, ((1 - cy / cw) * 0.5) * h];
  }

  /* ---------------- URL helpers ---------------- */
  function getParam(name) {
    if (typeof window === 'undefined') return null;
    var m = new RegExp('[?&]' + name + '=([^&]*)').exec(window.location.search);
    return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : null;
  }

  var stats = { playing: true, t: 0, phase: 'Approach', still: false, trappedPct: 0 };
  if (typeof window !== 'undefined') { try { window.__FOUND_STATS__ = stats; } catch (e) { /* ignore */ } }

  /* ---------------- DOM init ---------------- */
  function init() {
    var wrap = document.querySelector('.canvas-wrap');
    var canvas = document.getElementById('foundations-canvas');
    var labelCanvas = document.getElementById('foundations-labels');
    if (!canvas || !wrap) return;
    var playBtn = document.getElementById('foundations-playpause');
    var scrub = document.getElementById('foundations-scrub');
    var speedSel = document.getElementById('foundations-speed');
    var readout = document.getElementById('foundations-readout');
    var stageName = document.getElementById('foundations-stage-name');
    var stageText = document.getElementById('foundations-stage-text');
    var fadeEl = document.getElementById('foundations-fade');

    var tParam = getParam('t');
    var stillMode = getParam('still') === '1';
    var reduced = false;
    try { reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* ignore */ }

    var state = {
      t: tParam !== null ? clamp(parseFloat(tParam) || 0, 0, 1) : (reduced ? 0.45 : 0),
      playing: !stillMode && !(reduced && tParam === null),
      speed: 1, userAz: 0, userEl: 0, dragging: false
    };
    if (stillMode) state.playing = false;
    stats.still = stillMode;

    /* ---- WebGL setup (fall back to 2D schematic on failure) ---- */
    var gl = null, prog = null, uni = {}, vboPos = null, vboNor = null, vboCol = null, vboKind = null, ibo = null, indexCount = 0, mode2d = false;
    var COLORS = {
      ramp: [[0.00, [0.05, 0.11, 0.23]], [0.45, [0.11, 0.25, 0.40]], [0.74, [0.15, 0.38, 0.50]],
             [0.90, [0.24, 0.52, 0.66]], [1.00, [0.62, 0.78, 0.90]]],
      skirtF: [0.20, 0.32, 0.50], skirtB: [0.09, 0.16, 0.27],
      skirtL: [0.16, 0.20, 0.34], skirtR: [0.10, 0.22, 0.36],
      floor: [0.075, 0.12, 0.21], ring: [1.0, 0.78, 0.32]
    };
    function rampColor(f) {
      var st = COLORS.ramp;
      for (var i = 1; i < st.length; i++) {
        if (f <= st[i][0]) {
          var u = (f - st[i - 1][0]) / (st[i][0] - st[i - 1][0]);
          return [lerp(st[i - 1][1][0], st[i][1][0], u), lerp(st[i - 1][1][1], st[i][1][1], u), lerp(st[i - 1][1][2], st[i][1][2], u)];
        }
      }
      return st[st.length - 1][1];
    }

    function buildGeometry() {
      var pos = [], nor = [], col = [], kind = [], idx = [];
      function vtx(p, n, c, k) { pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); col.push(c[0], c[1], c[2]); kind.push(k); return pos.length / 3 - 1; }
      var NX = 260, NZ = 34, ix, iz;
      var xs = [], hs = [];
      for (ix = 0; ix <= NX; ix++) { var x = X_MIN + (X_MAX - X_MIN) * ix / NX; xs.push(x); hs.push(heightAtX(x)); }
      var grid = [];
      for (ix = 0; ix <= NX; ix++) {
        var row = [];
        var dh = (heightAtX(xs[ix] + 0.06) - heightAtX(xs[ix] - 0.06)) / 0.12;
        var nl = Math.hypot(dh, 1);
        var nx = -dh / nl, ny = 1 / nl;
        var c = rampColor(clamp(hs[ix] / (HSCALE * VMAX), 0, 1));
        /* deepen the horizon shelf slightly toward the left edge */
        var x = xs[ix];
        var dk = 1 - 0.25 * (1 - smoothstep(X_MIN, -4, x));
        c = [c[0] * dk, c[1] * dk, c[2] * (0.7 + 0.3 * dk)];
        for (iz = 0; iz <= NZ; iz++) {
          var z = -Z_HALF + 2 * Z_HALF * iz / NZ;
          row.push(vtx([x, hs[ix], z], [nx, ny, 0], c, 0));
        }
        grid.push(row);
      }
      for (ix = 0; ix < NX; ix++) for (iz = 0; iz < NZ; iz++) {
        var a = grid[ix][iz], b = grid[ix + 1][iz], cc = grid[ix][iz + 1], d = grid[ix + 1][iz + 1];
        idx.push(a, d, b, a, cc, d);
      }
      function skirtStrip(pts, nrm, c) {    /* pts: [pTop,...] along edge */
        var ids = [];
        for (var i = 0; i < pts.length; i++) {
          var tId = vtx(pts[i], nrm, c, 2);
          var bId = vtx([pts[i][0], Y_BASE, pts[i][2]], nrm, c, 2);
          ids.push([tId, bId]);
        }
        for (var j = 0; j < ids.length - 1; j++) {
          idx.push(ids[j][0], ids[j + 1][0], ids[j][1], ids[j][1], ids[j + 1][0], ids[j + 1][1]);
        }
      }
      var ptsF = [], ptsB = [], ptsL = [], ptsR = [], k;
      for (ix = 0; ix <= NX; ix++) { ptsF.push([xs[ix], hs[ix], Z_HALF]); ptsB.push([xs[ix], hs[ix], -Z_HALF]); }
      for (k = 0; k <= NZ; k++) {
        var z = -Z_HALF + 2 * Z_HALF * k / NZ;
        ptsL.push([X_MIN, hs[0], z]); ptsR.push([X_MAX, hs[NX], z]);
      }
      skirtStrip(ptsF, [0, 0, 1], COLORS.skirtF);
      skirtStrip(ptsB, [0, 0, -1], COLORS.skirtB);
      skirtStrip(ptsL, [-1, 0, 0], COLORS.skirtL);
      skirtStrip(ptsR, [1, 0, 0], COLORS.skirtR);
      /* floor */
      var f0 = vtx([-26, Y_BASE, -15], [0, 1, 0], COLORS.floor, 2);
      var f1 = vtx([26, Y_BASE, -15], [0, 1, 0], COLORS.floor, 2);
      var f2 = vtx([-26, Y_BASE, 15], [0, 1, 0], COLORS.floor, 2);
      var f3 = vtx([26, Y_BASE, 15], [0, 1, 0], COLORS.floor, 2);
      idx.push(f0, f2, f1, f1, f2, f3);
      /* gold ring ribbon across the ridge at r_ph */
      var NR = 26, ringIds = [];
      for (var side = 0; side < 2; side++) {
        var xr = X_PH + (side === 0 ? -0.075 : 0.075);
        var yr = heightAtX(xr) + 0.05;
        var rrow = [];
        for (var ri = 0; ri <= NR; ri++) {
          var zr = -Z_HALF + 2 * Z_HALF * ri / NR;
          rrow.push(vtx([xr, yr, zr], [0, 1, 0], COLORS.ring, 1));
        }
        ringIds.push(rrow);
      }
      for (var rj = 0; rj < NR; rj++) {
        idx.push(ringIds[0][rj], ringIds[1][rj], ringIds[0][rj + 1],
                 ringIds[0][rj + 1], ringIds[1][rj], ringIds[1][rj + 1]);
      }
      return { pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(col), kind: new Float32Array(kind), idx: new Uint32Array(idx) };
    }

    var VS = [
      'attribute vec3 aPos;', 'attribute vec3 aNor;', 'attribute vec3 aCol;', 'attribute float aKind;',
      'uniform mat4 uMVP;',
      'varying vec3 vCol;', 'varying vec3 vNor;', 'varying vec3 vWorld;',
      'varying float vKind;', 'varying float vX;', 'varying float vZ;', 'varying float vY;',
      'void main(){',
      '  vCol = aCol; vNor = aNor; vWorld = aPos; vKind = aKind;',
      '  vX = aPos.x; vZ = aPos.z; vY = aPos.y;',
      '  gl_Position = uMVP * vec4(aPos, 1.0);',
      '}'
    ].join('\n');
    var FS = [
      'precision mediump float;',
      'varying vec3 vCol;', 'varying vec3 vNor;', 'varying vec3 vWorld;',
      'varying float vKind;', 'varying float vX;', 'varying float vZ;', 'varying float vY;',
      'uniform vec3 uCamPos;',
      'uniform float uPX[6];', 'uniform float uPA[6];', 'uniform float uPW[6];',
      'uniform float uTrap;',
      'float gauss(float x, float c, float w){ float d = (x - c) / max(w, 0.05); return exp(-0.5 * d * d); }',
      'void main(){',
      '  vec3 N = normalize(vNor);',
      '  vec3 L = normalize(vec3(-0.45, 0.8, 0.35));',
      '  float ndl = max(dot(N, L), 0.0);',
      '  vec3 col = vCol * (0.40 + 0.70 * ndl);',
      '  if (vKind < 0.5) {',
      '    vec3 Vv = normalize(uCamPos - vWorld);',
      '    vec3 Hv = normalize(L + Vv);',
      '    col += vec3(0.30) * pow(max(dot(N, Hv), 0.0), 36.0);',
      '    float f = fract(clamp(vY, 0.0, 4.41) / 4.41 * 18.0);',
      '    float dc = min(f, 1.0 - f);',
      '    col *= 1.0 - 0.10 * (1.0 - smoothstep(0.0, 0.06, dc));',
      '    float zt = 1.0 - 0.45 * smoothstep(3.4, 5.2, abs(vZ));',
      '    vec3 add = vec3(0.0);',
      '    add += vec3(0.62, 0.88, 1.00) * gauss(vX, uPX[0], uPW[0]) * uPA[0];',
      '    add += vec3(0.62, 0.88, 1.00) * gauss(vX, uPX[1], uPW[1]) * uPA[1];',
      '    add += vec3(0.70, 0.60, 1.00) * gauss(vX, uPX[2], uPW[2]) * uPA[2];',
      '    add += vec3(1.00, 0.70, 0.30) * gauss(vX, uPX[3], uPW[3]) * uPA[3] * 1.35;',
      '    add += vec3(0.50, 0.75, 0.95) * gauss(vX, uPX[4], uPW[4]) * uPA[4];',
      '    add += vec3(0.62, 0.55, 1.00) * gauss(vX, uPX[5], uPW[5]) * uPA[5];',
      '    col += add * zt * 0.95;',
      '  } else if (vKind < 1.5) {',
      '    col = vCol * (1.15 + 1.25 * uTrap);',
      '  }',
      '  float dist = length(uCamPos - vWorld);',
      '  float fog = 1.0 - exp(-dist * 0.006);',
      '  col = mix(col, vec3(0.039, 0.067, 0.125), fog * 0.5);',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n');

    function compileShader(type, src) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { gl.deleteShader(sh); return null; }
      return sh;
    }
    function initGL() {
      try { gl = canvas.getContext('webgl', { antialias: true, alpha: false }) || canvas.getContext('experimental-webgl'); } catch (e) { gl = null; }
      if (!gl || !gl.getExtension('OES_element_index_uint')) { mode2d = true; return false; }
      var vs = compileShader(gl.VERTEX_SHADER, VS), fs = compileShader(gl.FRAGMENT_SHADER, FS);
      if (!vs || !fs) { mode2d = true; return false; }
      prog = gl.createProgram();
      gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { mode2d = true; return false; }
      gl.useProgram(prog);
      ['uMVP', 'uCamPos', 'uTrap'].forEach(function (n) { uni[n] = gl.getUniformLocation(prog, n); });
      uni.uPX = gl.getUniformLocation(prog, 'uPX[0]');
      uni.uPA = gl.getUniformLocation(prog, 'uPA[0]');
      uni.uPW = gl.getUniformLocation(prog, 'uPW[0]');
      var G = buildGeometry();
      indexCount = G.idx.length;
      function buf(attName, arr, size) {
        var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
        var loc = gl.getAttribLocation(prog, attName);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
        return b;
      }
      vboPos = buf('aPos', G.pos, 3); vboNor = buf('aNor', G.nor, 3);
      vboCol = buf('aCol', G.col, 3); vboKind = buf('aKind', G.kind, 1);
      ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, G.idx, gl.STATIC_DRAW);
      gl.enable(gl.DEPTH_TEST);
      return true;
    }
    var glOk = initGL();

    /* ---- canvas sizing ---- */
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    function resize() {
      var w = wrap.clientWidth, h = wrap.clientHeight;
      if (w < 10 || h < 10) return;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
      if (labelCanvas) {
        labelCanvas.width = Math.round(w * dpr); labelCanvas.height = Math.round(h * dpr);
        labelCanvas.style.width = w + 'px'; labelCanvas.style.height = h + 'px';
      }
      render();
    }

    /* ---- label pills (screen-space, never mirrored) ---- */
    function pill(ctx, x, y, text, fg, border, alpha, align, fontPx) {
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.font = '600 ' + (fontPx || 15) + 'px "Segoe UI", system-ui, sans-serif';
      var tw = ctx.measureText(text).width;
      var pad = 9, bh = (fontPx || 15) + 11;
      var x0 = align === 'left' ? x : (align === 'right' ? x - tw - pad * 2 : x - tw / 2 - pad);
      var y0 = y - bh / 2;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x0, y0, tw + pad * 2, bh, 8); else ctx.rect(x0, y0, tw + pad * 2, bh);
      ctx.fillStyle = 'rgba(6,10,22,0.84)'; ctx.fill();
      ctx.strokeStyle = border; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = fg; ctx.textBaseline = 'middle';
      ctx.fillText(text, x0 + pad, y + 1);
      ctx.restore();
    }

    function drawLabelsGL(ctx, W, H, st, mvp) {
      ctx.clearRect(0, 0, W, H);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var w = W / dpr, h = H / dpr;
      function P(p) { return projectPoint(mvp, p, w, h); }
      var i, pt, anchor, alpha;
      function clampX(v) { return clamp(v, 110, w - 110); }
      /* horizon edge (left): pill beside the left edge, clear of the title panel */
      anchor = P([X_MIN + 0.3, heightAtX(X_MIN) + 0.2, 0]);
      if (anchor) pill(ctx, clampX(anchor[0] + 56), anchor[1] + 38, 'horizon \u00B7 r\u208A = 1.72 Mf', '#ffb3a7', 'rgba(255,150,130,0.7)', 0.95, 'center', 15);
      /* gold ring at light ring: anchored at the ring's front end, pill to its right */
      anchor = P([X_PH, heightAtX(X_PH) + 0.15, Z_HALF]);
      if (anchor) pill(ctx, clampX(anchor[0] + 96), anchor[1] - 6, 'r\u209A\u2093 = 2.03 Mf \u00B7 light ring', '#ffd97a', 'rgba(255,201,94,0.85)', 0.97, 'center', 16);
      /* infinity (right edge) */
      anchor = P([X_MAX - 0.3, heightAtX(X_MAX) + 0.5, Z_HALF]);
      if (anchor) pill(ctx, clamp(anchor[0], 40, w - 40), anchor[1] - 14, '\u221E', '#cfe4ff', 'rgba(140,180,255,0.6)', 0.9, 'center', 17);
      /* r* axis ticks along front-bottom edge */
      var ticks = [-10, -5, 0, 5, 10];
      for (i = 0; i < ticks.length; i++) {
        pt = P([ticks[i], Y_BASE, Z_HALF + 0.2]);
        if (pt) {
          ctx.save();
          ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
          ctx.fillStyle = 'rgba(200,216,245,0.9)'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
          ctx.fillText(ticks[i] === 0 ? '0 (peak)' : String(ticks[i]), pt[0], pt[1] + 4);
          ctx.restore();
        }
      }
      anchor = P([X_MAX, Y_BASE, Z_HALF + 0.2]);
      if (anchor) pill(ctx, clamp(anchor[0] - 4, 90, w - 20), Math.min(anchor[1] + 24, h - 26), 'r*/Mf \u2192', '#e8eefc', 'rgba(140,180,255,0.55)', 0.92, 'right', 14);
      /* packet labels */
      var colMap = {
        incoming: ['#bfe6ff', 'rgba(140,200,255,0.8)'], reflected: ['#bfe6ff', 'rgba(140,200,255,0.8)'],
        transmitted: ['#d9c8ff', 'rgba(190,160,255,0.8)'], trapped: ['#ffe0a3', 'rgba(255,190,110,0.85)'],
        leakR: ['#bfe6ff', 'rgba(140,200,255,0.55)'], leakL: ['#d9c8ff', 'rgba(190,160,255,0.55)']
      };
      var yOff = { incoming: -48, reflected: -48, transmitted: -48, trapped: -96, leakR: -48, leakL: -48 };
      for (i = 0; i < st.packets.length; i++) {
        var pk = st.packets[i];
        /* trapped label tracks the decay envelope, not the ringing oscillation,
           so the pill does not blink on/off with the ring cycle */
        var la = pk.kind === 'trapped' ? Math.max(pk.amp, (st.trappedEnv || 0) * 0.85) : pk.amp;
        var thresh = (pk.kind === 'leakR' || pk.kind === 'leakL') ? 0.20 : 0.16;
        if (la < thresh) continue;
        pt = P([pk.x, heightAtX(clamp(pk.x, X_MIN, X_MAX)) + 1.05, 0]);
        if (!pt) continue;
        alpha = clamp(la * 1.5, 0, 1);
        pill(ctx, clampX(pt[0]), Math.max(pt[1] + yOff[pk.kind], 110), PKT_LABEL[pk.kind], colMap[pk.kind][0], colMap[pk.kind][1], alpha, 'center', 14);
      }
    }

    /* ---- 2D fallback schematic ---- */
    function render2D(st) {
      var ctx = canvas.getContext('2d');
      if (!ctx) return;
      var W = canvas.width / dpr, H = canvas.height / dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#0a1120'; ctx.fillRect(0, 0, W, H);
      var padL = 46, padR = 30, padT = 70, padB = 64;
      var X0 = padL, X1 = W - padR, Y0 = padT, Y1 = H - padB;
      function sx(x) { return X0 + (x - X_MIN) / (X_MAX - X_MIN) * (X1 - X0); }
      function sy(v) { return Y1 - (HSCALE * v) / (HSCALE * VMAX) * (Y1 - Y0); }
      var grad = ctx.createLinearGradient(0, Y0, 0, Y1);
      grad.addColorStop(0, '#7fb8cc'); grad.addColorStop(0.45, '#276b8a'); grad.addColorStop(1, '#12294d');
      ctx.beginPath();
      var i, x;
      for (i = 0; i <= 200; i++) { x = X_MIN + (X_MAX - X_MIN) * i / 200; var px = sx(x), py = sy(potentialAtR(rAtRStar(x))); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
      ctx.lineTo(X1, Y1); ctx.lineTo(X0, Y1); ctx.closePath();
      ctx.fillStyle = grad; ctx.fill();
      ctx.strokeStyle = '#cfe9f7'; ctx.lineWidth = 2; ctx.stroke();
      /* gold ring tick at r_ph */
      ctx.strokeStyle = '#ffc95e'; ctx.lineWidth = 3; ctx.beginPath();
      ctx.moveTo(sx(X_PH), sy(potentialAtR(rAtRStar(X_PH))) - 8); ctx.lineTo(sx(X_PH), Y1); ctx.stroke();
      /* packets */
      var colHex = { incoming: '140,200,255', reflected: '140,200,255', transmitted: '190,160,255', trapped: '255,190,110', leakR: '140,200,255', leakL: '190,160,255' };
      for (i = 0; i < st.packets.length; i++) {
        var pk = st.packets[i];
        if (pk.amp < 0.03) continue;
        var vx = clamp(pk.x, X_MIN, X_MAX);
        var cxp = sx(vx), cyp = sy(potentialAtR(rAtRStar(vx)));
        var rad = pk.width / (X_MAX - X_MIN) * (X1 - X0);
        var rg = ctx.createRadialGradient(cxp, cyp, 0, cxp, cyp, rad);
        rg.addColorStop(0, 'rgba(' + colHex[pk.kind] + ',' + (0.95 * pk.amp) + ')');
        rg.addColorStop(1, 'rgba(' + colHex[pk.kind] + ',0)');
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.ellipse(cxp, cyp, rad, 30, 0, 0, Math.PI * 2); ctx.fill();
      }
      pill(ctx, sx(X_PH) + 70, sy(potentialAtR(rAtRStar(X_PH))) + 34, 'r\u209A\u2093 = 2.03 Mf \u00B7 light ring', '#ffd97a', 'rgba(255,201,94,0.85)', 0.97, 'center', 15);
      pill(ctx, X0 + 70, Y1 + 26, 'horizon \u00B7 r\u208A = 1.72 Mf', '#ffb3a7', 'rgba(255,150,130,0.7)', 0.95, 'center', 14);
      pill(ctx, X1 - 30, Y1 + 26, 'r*/Mf \u2192  \u221E', '#e8eefc', 'rgba(140,180,255,0.55)', 0.92, 'center', 14);
      ctx.fillStyle = 'rgba(200,216,245,0.9)'; ctx.font = '600 13px "Segoe UI", system-ui, sans-serif'; ctx.textAlign = 'center';
      var ticks = [-10, -5, 0, 5, 10];
      for (i = 0; i < ticks.length; i++) ctx.fillText(ticks[i] === 0 ? '0 (peak)' : String(ticks[i]), sx(ticks[i]), Y1 + 18);
      if (labelCanvas) { var lc = labelCanvas.getContext('2d'); if (lc) { lc.setTransform(1, 0, 0, 1, 0, 0); lc.clearRect(0, 0, labelCanvas.width, labelCanvas.height); } }
    }

    /* ---- main render ---- */
    function camEye(st) {
      var az = clamp(st.camAz + state.userAz, 0.02, 1.30);
      var el = clamp(st.camEl + state.userEl, 0.22, 1.15);
      var ce = Math.cos(el);
      return {
        eye: [CAM_TARGET[0] + CAM_DIST * ce * Math.sin(az), CAM_TARGET[1] + CAM_DIST * Math.sin(el), CAM_TARGET[2] + CAM_DIST * ce * Math.cos(az)],
        az: az, el: el
      };
    }
    function render() {
      var st = computeState(state.t);
      stats.t = state.t; stats.phase = st.phase; stats.trappedPct = st.trappedPct;
      if (stageName) stageName.textContent = st.phase;
      if (stageText && stageText.textContent !== st.stageText) stageText.textContent = st.stageText;
      if (readout) {
        readout.textContent = 't = ' + state.t.toFixed(2) + ' \u00B7 ' + st.phase +
          (st.phase === 'Leakage' ? ' \u00B7 trapped \u2248 ' + st.trappedPct + '%' : '');
      }
      if (scrub && document.activeElement !== scrub) scrub.value = String(Math.round(state.t * 1000));
      document.querySelectorAll('.foundations-stage-btn').forEach(function (b) {
        var on = b.getAttribute('data-stage') === st.phase.toLowerCase();
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      var cam = camEye(st);
      stats.camAz = cam.az; stats.camEl = cam.el;
      if (fadeEl) {
        var fo = 0;
        if (state.playing) {
          fo = Math.max(smoothstep(0.982, 1.0, state.t), (1 - smoothstep(0, 0.018, state.t))) * 0.85;
        }
        fadeEl.style.opacity = String(fo);
      }
      if (mode2d || !glOk) { render2D(st); return; }
      var W = canvas.width, H = canvas.height;
      if (W < 10 || H < 10) return;
      gl.viewport(0, 0, W, H);
      gl.clearColor(0.039, 0.067, 0.125, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      var proj = mat4Perspective(42 * Math.PI / 180, W / H, 0.5, 120);
      var view = mat4LookAt(cam.eye, CAM_TARGET, [0, 1, 0]);
      var mvp = mat4Multiply(proj, view);
      gl.uniformMatrix4fv(uni.uMVP, false, mvp);
      gl.uniform3f(uni.uCamPos, cam.eye[0], cam.eye[1], cam.eye[2]);
      gl.uniform1f(uni.uTrap, clamp(st.trappedAmp / AMP_TRAP, 0, 1.2));
      var px = new Float32Array(6), pa = new Float32Array(6), pw = new Float32Array(6);
      for (var i = 0; i < 6; i++) { px[i] = st.packets[i].x; pa[i] = st.packets[i].amp; pw[i] = st.packets[i].width; }
      gl.uniform1fv(uni.uPX, px); gl.uniform1fv(uni.uPA, pa); gl.uniform1fv(uni.uPW, pw);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_INT, 0);
      if (labelCanvas) {
        var lctx = labelCanvas.getContext('2d');
        if (lctx) drawLabelsGL(lctx, labelCanvas.width, labelCanvas.height, st, mvp);
      }
    }

    /* ---- playback loop ---- */
    var lastTs = 0;
    function loop(ts) {
      if (!state.playing) return;
      if (!lastTs) lastTs = ts;
      var dt = Math.min((ts - lastTs) / 1000, 0.05);
      lastTs = ts;
      state.t += dt * state.speed / TOTAL_SEC;
      if (state.t >= 1) state.t -= 1;
      render();
      requestAnimationFrame(loop);
    }
    function setPlaying(p) {
      state.playing = p;
      stats.playing = p;
      if (playBtn) { playBtn.textContent = p ? 'Pause' : 'Play'; playBtn.setAttribute('aria-pressed', p ? 'true' : 'false'); }
      if (p) { lastTs = 0; requestAnimationFrame(loop); }
    }
    function setT(tv) { state.t = clamp(tv, 0, 1); lastTs = 0; render(); }

    /* ---- controls ---- */
    if (playBtn) playBtn.addEventListener('click', function () { setPlaying(!state.playing); });
    if (scrub) scrub.addEventListener('input', function () { setT(parseInt(scrub.value, 10) / 1000); });
    if (speedSel) speedSel.addEventListener('change', function () { state.speed = parseFloat(speedSel.value) || 1; });
    document.querySelectorAll('.foundations-stage-btn').forEach(function (b) {
      b.addEventListener('click', function () { setT(parseFloat(b.getAttribute('data-t')) || 0); });
    });
    /* camera drag */
    var dragId = null, lastX = 0, lastY = 0;
    canvas.addEventListener('pointerdown', function (ev) {
      dragId = ev.pointerId; lastX = ev.clientX; lastY = ev.clientY;
      state.dragging = true;
      try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
    });
    canvas.addEventListener('pointermove', function (ev) {
      if (!state.dragging || ev.pointerId !== dragId) return;
      state.userAz = clamp(state.userAz + (ev.clientX - lastX) * 0.005, -0.6, 0.8);
      state.userEl = clamp(state.userEl + (ev.clientY - lastY) * 0.005, -0.4, 0.55);
      lastX = ev.clientX; lastY = ev.clientY;
      render();
    });
    function endDrag(ev) { if (ev.pointerId === dragId) { state.dragging = false; dragId = null; } }
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('dblclick', function () { state.userAz = 0; state.userEl = 0; render(); });
    canvas.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowRight') { setT(state.t + 0.02); ev.preventDefault(); }
      else if (ev.key === 'ArrowLeft') { setT(state.t - 0.02); ev.preventDefault(); }
      else if (ev.key === 'Home') { setT(0); ev.preventDefault(); }
      else if (ev.key === 'End') { setT(1); ev.preventDefault(); }
    });
    window.addEventListener('resize', resize);
    if (typeof ResizeObserver !== 'undefined') {
      try {
        var ro = new ResizeObserver(function () { resize(); });
        ro.observe(wrap);
      } catch (e) { /* resize listener covers us */ }
    }
    document.addEventListener('visibilitychange', function () { lastTs = 0; });

    /* ---- exports ---- */
    try {
      window.FoundationsViz = {
        computeState: computeState, setT: setT,
        getState: function () { return computeState(state.t); },
        potentialAtR: potentialAtR, rStarAtR: rStarAtR, rAtRStar: rAtRStar,
        stageAt: stageAt, PEAK_R: PEAK_R, VMAX: VMAX, V_HORIZ: V_HORIZ,
        R_PLUS: R_PLUS, R_PH: R_PH, X_PH: X_PH, TOTAL_SEC: TOTAL_SEC
      };
    } catch (e) { /* ignore */ }

    resize();
    if (state.playing && !stillMode) setPlaying(true);
    else if (playBtn) { playBtn.textContent = 'Play'; playBtn.setAttribute('aria-pressed', 'false'); }
    if (!state.playing) render();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      computeState: computeState, stageAt: stageAt,
      potentialAtR: potentialAtR, rStarAtR: rStarAtR, rAtRStar: rAtRStar,
      heightAtX: heightAtX, PEAK_R: PEAK_R, VMAX: VMAX, V_HORIZ: V_HORIZ,
      R_PLUS: R_PLUS, R_PH: R_PH, X_PH: X_PH, TOTAL_SEC: TOTAL_SEC,
      AMP_REFL: AMP_REFL, AMP_TRANS: AMP_TRANS, AMP_TRAP: AMP_TRAP
    };
  }
})();
