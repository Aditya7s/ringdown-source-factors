/*
 * photon-viz.js — equatorial-plane Kerr photon geodesics (2D canvas).
 *
 * Modelled on binary/binary-shader.js (URL contract, HUD, stats export).
 *
 * Physics (geometric units M=1, equatorial plane theta=pi/2, Carter Q=0):
 *   E = 1, signed Lz = b (prograde b>0, retrograde b<0).
 *   Radial potential  R(r) = (r^2+a^2-a*b)^2 - Delta*(b-a)^2,
 *                     Delta = r^2-2r+a^2.
 *   dr/dlambda   = sigma * sqrt(R) / r^2          (sigma = sign of dr)
 *   dphi/dlambda = ((b-a) + a*(r^2+a^2-a*b)/Delta) / r^2
 * integrated with RK4 in lambda (affine parameter), step halved whenever a
 * trial point would give R<0 (radial turning point: sigma flips). Rays
 * terminate at the horizon r_+ (captured) or when they escape to r>=17.5.
 * Step budget is capped (LAM_MAX / MAX_STEPS); near-critical rays in this
 * family (b within 0.04% of b_crit) wind ~2 turns before fate decides.
 *
 * Radii/b_crit readouts come from PHOTON_TABLE below: the arrays in
 * website/data/photon_orbit.json (a = 0..0.99 step 0.01; Bardeen r_+,
 * r_ISCO and a numeric R=R'=0 solve for r_ph,pro and b_crit), embedded
 * here (rounded) so the page is standalone-safe in an iframe, linearly
 * interpolated. The retrograde photon orbit (not in that file) uses the
 * analytic Bardeen formula r_ph,ret = 2(1+cos[(2/3) arccos(a)]) and
 * |b_crit,ret| = r_ph,ret^(3/2) - a. Ray impact parameters are defined as
 * fractions of the analytic prograde/retrograde critical values
 * b_crit = r_ph^(3/2) +/- a, so fate (captured vs escaped, decided by the
 * integration itself) is stable under the spin-cache quantisation.
 *
 * GUARDRAIL (docs/05 section 4.8): b_crit(a>0) is the equatorial critical
 * impact parameter (the prograde shadow-edge impact parameter in the
 * equatorial plane), NOT the shadow diameter. It is never labelled a
 * diameter anywhere on this page.
 *
 * Timeline: every visual state is a pure function of t in [0,1] (via
 * computeState(t, aBase, sweepOn)). 24 s loop at 1x.
 *   0.00-0.03  ready (circles + orbiting photon only)
 *   0.03-0.26  ray family launches (staggered, launch order = RAY_DEFS)
 *   0.26-0.70  near-critical winding resolves; full family held
 *   0.70-0.82  spin sweep aBase -> 0          (only if sweepOn)
 *   0.82-0.93  spin sweep 0 -> 0.90
 *   0.93-1.00  spin sweep 0.90 -> aBase       (aBase = 0.692085 default)
 * Manually moving the spin slider turns the sweep off (aEff = aBase for
 * all t); the "Full" stage button restores the default sweep.
 * The orbiting photon circulates at Omega_ph = 1/(r_ph^(3/2)+a) (prograde)
 * under a visual clock of TVIS=170M per loop (orbit angle is the integral
 * of Omega_ph(aEff(s)) * TVIS ds over normalised time s).
 *
 * URL contract (exactly as binary/):
 *   ?t=<0..1>   timeline position
 *   ?still=1    render ONE static frame at t (no rAF loop)
 *   ?a=<0..0.95> (extra) initial spin; counts as a manual spin (sweep off)
 */
(function () {
  'use strict';

  var TOTAL_SEC = 24;          // loop length at 1x
  var DEFAULT_A = 0.692085;    // BBH:0305-like remnant spin
  var TVIS = 170;              // visual coordinate time (M) per loop
  var ORBIT_PHASE0 = 2.2;      // orbiting-photon angle at t=0 (rad)
  var XMAX = 10.4, YMAX = 6.9; // world half-extents fitted to the canvas
  var LAM_MAX = 160, MAX_STEPS = 9000;
  var SWEEP_T0 = 0.70, SWEEP_T1 = 0.82, SWEEP_T2 = 0.93;

  /* ---- embedded photon_orbit.json table (a step 0.01, rounded) ---- */
  var PHOTON_TABLE = {
      "r_plus": [2.0,1.99995,1.9998,1.99955,1.9992,1.998749,1.998198,1.997547,1.996795,1.995942,1.994987,1.993932,1.992774,1.991514,1.990152,1.988686,1.987117,1.985444,1.983667,1.981784,1.979796,1.977701,1.9755,1.973191,1.970773,1.968246,1.965609,1.96286,1.96,1.957027,1.953939,1.950737,1.947418,1.943981,1.940425,1.93675,1.932952,1.929032,1.924986,1.920815,1.916515,1.912086,1.907524,1.902829,1.897998,1.893029,1.887919,1.882666,1.877268,1.871722,1.866025,1.860174,1.854166,1.847998,1.841665,1.835165,1.828493,1.821645,1.814616,1.807403,1.8,1.792401,1.784602,1.776595,1.768375,1.759934,1.751266,1.742361,1.733212,1.723809,1.714143,1.704202,1.693974,1.683447,1.672607,1.661438,1.649923,1.638044,1.62578,1.613107,1.6,1.58643,1.572364,1.557763,1.542586,1.526783,1.510294,1.493052,1.474974,1.455961,1.43589,1.414608,1.391918,1.36756,1.341174,1.31225,1.28,1.243105,1.198997,1.141067],
      "r_ph_pro": [3.0,2.988431,2.976816,2.965156,2.953449,2.941696,2.929894,2.918044,2.906144,2.894194,2.882194,2.870141,2.858036,2.845878,2.833665,2.821397,2.809072,2.796691,2.784251,2.771752,2.759193,2.746572,2.733889,2.721143,2.708331,2.695453,2.682508,2.669494,2.65641,2.643255,2.630026,2.616723,2.603344,2.589887,2.576351,2.562733,2.549033,2.535248,2.521376,2.507415,2.493363,2.479217,2.464976,2.450638,2.436198,2.421656,2.407008,2.392251,2.377382,2.362398,2.347296,2.332073,2.316724,2.301246,2.285635,2.269886,2.253995,2.237958,2.221769,2.205423,2.188914,2.172236,2.155384,2.138349,2.121126,2.103705,2.086079,2.068239,2.050175,2.031877,2.013334,1.994533,1.975462,1.956105,1.936448,1.916472,1.89616,1.87549,1.854439,1.83298,1.811086,1.788723,1.765854,1.742438,1.718425,1.69376,1.668377,1.642198,1.61513,1.587062,1.557855,1.527333,1.495274,1.46138,1.425244,1.386281,1.34359,1.29566,1.239545,1.167642],
      "r_isco_pro": [6.0,5.967301,5.934523,5.901665,5.868725,5.835703,5.802597,5.769405,5.736126,5.702759,5.669303,5.635755,5.602114,5.568379,5.534547,5.500618,5.46659,5.43246,5.398227,5.363889,5.329443,5.294889,5.260223,5.225444,5.190549,5.155537,5.120404,5.085148,5.049766,5.014257,4.978617,4.942843,4.906932,4.870882,4.834689,4.79835,4.761861,4.725219,4.68842,4.65146,4.614335,4.577042,4.539575,4.50193,4.464102,4.426087,4.387879,4.349472,4.310861,4.27204,4.233003,4.193742,4.154251,4.114523,4.07455,4.034323,3.993835,3.953075,3.912035,3.870703,3.829069,3.787122,3.744849,3.702237,3.659271,3.615937,3.572219,3.528098,3.483557,3.438574,3.393128,3.347196,3.30075,3.253764,3.206205,3.158039,3.10923,3.059735,3.009507,2.958497,2.906644,2.853884,2.800141,2.745332,2.689356,2.632101,2.573431,2.513188,2.45118,2.387175,2.320883,2.251939,2.179871,2.104047,2.023593,1.937238,1.843006,1.737517,1.61403,1.454498],
      "b_crit": [5.196152,5.176123,5.156036,5.135889,5.115681,5.095412,5.07508,5.054685,5.034225,5.0137,4.993107,4.972447,4.951718,4.930919,4.910048,4.889104,4.868086,4.846993,4.825823,4.804574,4.783246,4.761836,4.740343,4.718766,4.697102,4.675351,4.653509,4.631576,4.609549,4.587427,4.565206,4.542886,4.520464,4.497938,4.475304,4.452562,4.429707,4.406738,4.383652,4.360445,4.337115,4.313659,4.290073,4.266354,4.242498,4.218501,4.19436,4.170071,4.145628,4.121029,4.096267,4.071338,4.046236,4.020957,3.995495,3.969842,3.943994,3.917942,3.89168,3.8652,3.838494,3.811553,3.784368,3.756929,3.729225,3.701246,3.67298,3.644412,3.61553,3.586318,3.55676,3.526838,3.496534,3.465825,3.434689,3.403101,3.371034,3.338456,3.305333,3.271628,3.237298,3.202294,3.166564,3.130043,3.092662,3.054336,3.01497,2.974448,2.932633,2.88936,2.844421,2.79756,2.748442,2.696627,2.641508,2.582212,2.5174,2.444812,2.360046,2.251724]
    };

  function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }
  function smoothstep(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }

  function tableInterp(arr, a) {
    var x = clamp(a, 0, 0.99) * 100;
    var i = Math.min(98, Math.floor(x));
    var f = x - i;
    return arr[i] * (1 - f) + arr[i + 1] * f;
  }

  /* Analytic prograde photon orbit (Bardeen), M=1. */
  function rPhProAnalytic(a) { return 2 * (1 + Math.cos((2 / 3) * Math.acos(clamp(-a, -1, 1)))); }
  function rPhRetroAnalytic(a) { return 2 * (1 + Math.cos((2 / 3) * Math.acos(clamp(a, -1, 1)))); }
  function bCritProAnalytic(a) { var r = rPhProAnalytic(a); return Math.pow(r, 1.5) + a; }
  function bCritRetroAbsAnalytic(a) { var r = rPhRetroAnalytic(a); return Math.pow(r, 1.5) - a; }

  /* Radii/readout values at spin a (table-interpolated + analytic retro). */
  function valuesAt(a) {
    a = clamp(a, 0, 0.95);
    var rPhRet = rPhRetroAnalytic(a);
    return {
      a: a,
      rPlus: tableInterp(PHOTON_TABLE.r_plus, a),
      rPh: tableInterp(PHOTON_TABLE.r_ph_pro, a),
      rPhRetro: rPhRet,
      rIsco: tableInterp(PHOTON_TABLE.r_isco_pro, a),
      bCrit: tableInterp(PHOTON_TABLE.b_crit, a),
      bCritRetro: -bCritRetroAbsAnalytic(a),       // signed
      bCritRetroAbs: bCritRetroAbsAnalytic(a),
      omegaPh: 1 / (Math.pow(rPhProAnalytic(a), 1.5) + a)  // = 1/b_crit,pro (analytic)
    };
  }

  /* ---- equatorial null-geodesic integrator ---- */
  function integrateRay(a, b) {
    // Ray starts far west (offscreen in the fitted framing) moving east
    // (+x, math coords, y up). Position (-19, -b): eastward motion there
    // gives Lz/E = b (signed), so a prograde ray (b>0) approaches along
    // the southern side (y<0) and a retrograde ray (b<0) along the north.
    var rPlus = 1 + Math.sqrt(Math.max(0, 1 - a * a));
    var x0 = -19, y0 = -b;
    var r = Math.hypot(x0, y0);
    var phi = Math.atan2(y0, x0);
    var sigma = -1;
    var lam = 0, turns = 0, status = 'capped';

    function Rpot(rr) {
      var P = rr * rr + a * a - a * b;
      var D = rr * rr - 2 * rr + a * a;
      return P * P - D * (b - a) * (b - a);
    }
    function phidot(rr) {
      var P = rr * rr + a * a - a * b;
      var D = rr * rr - 2 * rr + a * a;
      if (Math.abs(D) < 1e-12) return 0;
      return ((b - a) + a * P / D) / (rr * rr);
    }
    function deriv(rr) {
      var Rv = Rpot(rr);
      return [Rv > 0 ? sigma * Math.sqrt(Rv) / (rr * rr) : 0, phidot(rr)];
    }

    var pts = [[r * Math.cos(phi), r * Math.sin(phi), 0]];
    var steps = 0;
    while (lam < LAM_MAX && steps < MAX_STEPS) {
      steps++;
      var hBase = 0.06 * (r < 8 ? (0.4 + 0.6 * clamp((r - 1.5) / 6, 0, 1)) : 1.8);
      var hh = hBase, accepted = false;
      for (var attempt = 0; attempt < 28 && !accepted; attempt++) {
        var k1 = deriv(r);
        var r2 = r + 0.5 * hh * k1[0], p2 = phi + 0.5 * hh * k1[1];
        if (Rpot(r2) <= 0 && sigma < 0) { hh *= 0.5; continue; }
        var k2 = deriv(r2);
        var r3 = r + 0.5 * hh * k2[0], p3 = phi + 0.5 * hh * k2[1];
        if (Rpot(r3) <= 0 && sigma < 0) { hh *= 0.5; continue; }
        var k3 = deriv(r3);
        var r4 = r + hh * k3[0], p4 = phi + hh * k3[1];
        if (Rpot(r4) < 0) {
          if (sigma < 0) {
            // Radial turning point inside this step: advance to it, flip.
            phi += 0.5 * hh * k1[1]; lam += 0.5 * hh;
            sigma = 1; turns++; accepted = true;
          } else { hh *= 0.5; }
          continue;
        }
        var k4 = deriv(r4);
        var rNew = r + hh * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]) / 6;
        var phiNew = phi + hh * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]) / 6;
        if (!(rNew > 0) || Rpot(rNew) < -1e-9) { hh *= 0.5; continue; }
        r = rNew; phi = phiNew; lam += hh; accepted = true;
      }
      if (!accepted) { status = 'capped'; break; }
      pts.push([r * Math.cos(phi), r * Math.sin(phi), lam]);
      if (r <= rPlus + 0.015) { status = 'captured'; break; }
      if (sigma > 0 && r >= 17.5) { status = 'escaped'; break; }
      if (sigma < 0 && Rpot(r) < 1e-10) { sigma = 1; turns++; }
    }
    return {
      a: a, b: b, fate: status, turns: turns,
      lamTotal: lam, points: pts,
      endR: r, endPhi: phi
    };
  }

  /* Ray family in launch order: [dir, fraction of |b_crit| for that dir].
     Near-critical pairs are within 0.8% (and 0.04%) of critical. */
  var RAY_DEFS = [
    ['pro', 1.38], ['pro', 0.0], ['ret', 1.15], ['pro', 0.68],
    ['pro', 1.22], ['ret', 0.55], ['pro', 0.38], ['pro', 1.06],
    ['ret', 0.86], ['pro', 0.88], ['pro', 0.97], ['pro', 1.008],
    ['pro', 0.992], ['ret', 1.003], ['ret', 0.997], ['pro', 1.0004],
    ['pro', 0.9996]
  ];

  var familyCache = {};
  function integrateFamily(a) {
    // Quantise spin for the cache (0.002 steps); ray fractions are relative
    // to b_crit at the quantised spin, so fates are unaffected.
    var aq = clamp(Math.round(a * 500) / 500, 0, 0.95);
    var key = aq.toFixed(3);
    if (familyCache[key]) return familyCache[key];
    var bcPro = bCritProAnalytic(aq);
    var bcRet = bCritRetroAbsAnalytic(aq);
    var rays = RAY_DEFS.map(function (def, rank) {
      var dir = def[0], frac = def[1];
      var bMag = frac * (dir === 'pro' ? bcPro : bcRet);
      var b = dir === 'pro' ? bMag : -bMag;
      var integ = integrateRay(aq, b);
      var nearCrit = dir === 'pro' ? Math.abs(frac - 1) <= 0.0085
                                   : Math.abs(frac - 1) <= 0.0035;
      return {
        rank: rank, dir: dir, frac: frac, b: b,
        fate: integ.fate, turns: integ.turns,
        lamTotal: integ.lamTotal, points: integ.points,
        nearCritical: nearCrit,
        launchT: 0.03 + rank * 0.011,
        travelDur: clamp(0.34 + 0.0042 * integ.lamTotal, 0.36, 0.48)
      };
    });
    var fam = { a: aq, rays: rays };
    familyCache[key] = fam;
    // keep the cache small
    var keys = Object.keys(familyCache);
    if (keys.length > 24) delete familyCache[keys[0]];
    return fam;
  }

  /* ---- effective spin along the timeline ---- */
  function aEffAt(t, aBase, sweepOn) {
    if (!sweepOn || t < SWEEP_T0) return aBase;
    if (t < SWEEP_T1) return aBase * (1 - smoothstep((t - SWEEP_T0) / (SWEEP_T1 - SWEEP_T0)));
    if (t < SWEEP_T2) return 0.90 * smoothstep((t - SWEEP_T1) / (SWEEP_T2 - SWEEP_T1));
    return 0.90 + (aBase - 0.90) * smoothstep((t - SWEEP_T2) / (1 - SWEEP_T2));
  }

  function omegaPhAt(a) {
    var r = rPhProAnalytic(clamp(a, 0, 0.95));
    return 1 / (Math.pow(r, 1.5) + a);
  }

  /* Orbiting-photon angle: integral of Omega_ph(aEff(s)) * TVIS ds. */
  function orbitAngleAt(t, aBase, sweepOn) {
    if (t <= 0) return ORBIT_PHASE0;
    var n = 240, dt = t / n, sum = 0;
    for (var i = 0; i < n; i++) {
      sum += omegaPhAt(aEffAt((i + 0.5) * dt, aBase, sweepOn));
    }
    return ORBIT_PHASE0 + sum * dt * TVIS;
  }

  function phaseAt(t) {
    if (t < 0.03) return { name: 'Ready', text: 'The horizon (r\u2092), prograde photon ring (r_ph), retrograde photon orbit and ISCO are marked. A photon is already circling the light ring; the ray family fires next.' };
    if (t < 0.26) return { name: 'Firing the ray family', text: 'Rays stream in from the left in the equatorial plane. Rust rays (b small) fall straight in; sky-blue rays with b above critical bend around the hole and escape.' };
    if (t < SWEEP_T0) return { name: 'Near-critical winding', text: 'The gold rays sit within a fraction of a percent of b_crit: they spiral around the photon ring at r_ph, some dropping in, some escaping — the unstable light ring deciding their fate.' };
    // Sweep captions describe direction only (audit-3d defect #1): no
    // endpoint radii/b_crit numbers are hardcoded here, because mid-sweep
    // they would contradict the live readout. The readout row below the
    // transport shows the current a, r_ph and b_crit throughout the sweep.
    if (t < SWEEP_T1) return { name: 'Spin sweep \u2192 0', text: 'Spin is swept downward toward zero (Schwarzschild): the photon ring and ISCO move outward and b_crit grows \u2014 the readout tracks current a, r_ph and b_crit.' };
    if (t < SWEEP_T2) return { name: 'Spin sweep \u2192 0.9', text: 'Spin is swept upward toward high spin: frame dragging pulls the horizon, photon ring and ISCO inward and b_crit shrinks \u2014 the readout tracks current values.' };
    return { name: 'Spin sweep \u2192 a\u2080', text: 'Spin returns toward its starting value and the loop restarts; the readout tracks current a, r_ph and b_crit on the way back.' };
  }

  /* Pure timeline state (the binary/ contract). aBase/sweepOn default to
     the page defaults; the live page passes its current control values. */
  function computeState(tNorm, aBase, sweepOn) {
    var t = clamp(Number(tNorm) || 0, 0, 1);
    if (typeof aBase !== 'number' || !isFinite(aBase)) aBase = DEFAULT_A;
    if (typeof sweepOn !== 'boolean') sweepOn = true;
    var aEff = aEffAt(t, aBase, sweepOn);
    var vals = valuesAt(aEff);
    var fam = integrateFamily(aEff);
    var rays = fam.rays.map(function (ray) {
      var progress = clamp((t - ray.launchT) / ray.travelDur, 0, 1);
      if (t >= SWEEP_T0) progress = 1;
      return {
        rank: ray.rank, dir: ray.dir, frac: ray.frac, b: ray.b,
        fate: ray.fate, nearCritical: ray.nearCritical,
        launchT: ray.launchT, travelDur: ray.travelDur,
        progress: progress, lamTotal: ray.lamTotal,
        pointCount: ray.points.length
      };
    });
    var ang = orbitAngleAt(t, aBase, sweepOn);
    return {
      t: t, aBase: aBase, sweepOn: sweepOn,
      aEff: aEff, spin: aEff,
      rPlus: vals.rPlus, rPh: vals.rPh, rPhRetro: vals.rPhRetro,
      rIsco: vals.rIsco, bCrit: vals.bCrit, bCritRetro: vals.bCritRetro,
      omegaPh: vals.omegaPh,
      orbitAngle: ang,
      orbitPos: { x: vals.rPh * Math.cos(ang), y: vals.rPh * Math.sin(ang) },
      phase: phaseAt(t),
      rays: rays
    };
  }

  /* ================= drawing (2D canvas) ================= */
  var RUST = '#e0653a', SKY = '#6db9ff', GOLD = '#ffc95e', PALE = '#9fb6d8';

  function seededStars(n) {
    var out = [], s = 1234567;
    function rnd() { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }
    for (var i = 0; i < n; i++) {
      out.push({ x: rnd(), y: rnd(), r: 0.5 + rnd() * 1.1, a: 0.12 + rnd() * 0.5 });
    }
    return out;
  }
  var STARS = seededStars(260);

  function rayColor(ray) {
    if (ray.nearCritical) return GOLD;
    return ray.fate === 'captured' ? RUST : SKY;
  }

  function drawScene(ctx, W, H, st) {
    var cx = W * (W < 700 ? 0.54 : 0.585), cy = H * 0.5;
    var s = Math.min((cx - 12) / XMAX, (W - cx - 12) / XMAX,
                     (cy - 12) / YMAX, (H - cy - 12) / YMAX);
    if (!(s > 0)) s = Math.min(W, H) / 24;
    function X(wx) { return cx + wx * s; }
    function Y(wy) { return cy - wy * s; }   // math y up, screen y down

    // background
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0a1224'); bg.addColorStop(0.55, '#060b18'); bg.addColorStop(1, '#03060e');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    // starfield (dim schematic background points, no disk)
    for (var i = 0; i < STARS.length; i++) {
      var stp = STARS[i];
      ctx.globalAlpha = stp.a;
      ctx.fillStyle = '#cfe0ff';
      ctx.beginPath(); ctx.arc(stp.x * W, stp.y * H, stp.r, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // (no full-width plane axes: the b_crit dimension at the left edge
    // marks the centreline; a full axis reads as a seam across the frame)

    var fam = integrateFamily(st.aEff);
    var fs = clamp(Math.min(W, H) * 0.034, 13, 21);

    function circle(rad, style, width, dash) {
      ctx.save();
      ctx.strokeStyle = style; ctx.lineWidth = width;
      if (dash) ctx.setLineDash(dash);
      ctx.beginPath(); ctx.arc(cx, cy, rad * s, 0, 6.2832); ctx.stroke();
      ctx.restore();
    }
    // ISCO (dashed) + retrograde photon orbit (faint dotted), under rays
    circle(st.rIsco, 'rgba(126,196,255,0.55)', 1.6, [7, 6]);
    circle(st.rPhRetro, 'rgba(180,190,215,0.38)', 1.4, [2, 5]);

    // rays
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    fam.rays.forEach(function (ray, idx) {
      var info = st.rays[idx];
      var p = info.progress;
      if (p <= 0) return;
      var col = rayColor(info);
      var cutLam = p * ray.lamTotal;
      var pts = ray.points;
      // wide halo pass then core pass
      for (var pass = 0; pass < 2; pass++) {
        ctx.beginPath();
        var started = false, lastX = 0, lastY = 0;
        for (var j = 0; j < pts.length; j++) {
          var pt = pts[j];
          var px = pt[0], py = pt[1];
          if (pt[2] > cutLam && j > 0) {
            var prev = pts[j - 1];
            var span = pt[2] - prev[2];
            var f = span > 0 ? (cutLam - prev[2]) / span : 0;
            px = prev[0] + (pt[0] - prev[0]) * f;
            py = prev[1] + (pt[1] - prev[1]) * f;
            if (!started) { ctx.moveTo(X(px), Y(py)); started = true; }
            else ctx.lineTo(X(px), Y(py));
            lastX = px; lastY = py;
            break;
          }
          if (!started) { ctx.moveTo(X(px), Y(py)); started = true; }
          else ctx.lineTo(X(px), Y(py));
          lastX = px; lastY = py;
        }
        if (pass === 0) {
          ctx.strokeStyle = col; ctx.globalAlpha = info.nearCritical ? 0.20 : 0.13;
          ctx.lineWidth = (info.nearCritical ? 6.5 : 4.5);
        } else {
          ctx.strokeStyle = col; ctx.globalAlpha = info.nearCritical ? 0.97 : 0.82;
          ctx.lineWidth = info.nearCritical ? 2.3 : 1.7;
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
        if (pass === 1 && p < 1) {
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.arc(X(lastX), Y(lastY), info.nearCritical ? 3.4 : 2.8, 0, 6.2832); ctx.fill();
        }
      }
    });

    // black-hole shadow disk (the horizon disc in this equatorial diagram)
    ctx.fillStyle = '#010204';
    ctx.beginPath(); ctx.arc(cx, cy, st.rPlus * s, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = 'rgba(226,238,255,0.9)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(cx, cy, st.rPlus * s, 0, 6.2832); ctx.stroke();

    // prograde photon ring (over the rays; near-critical rays wind on it)
    circle(st.rPh, 'rgba(255,201,94,0.95)', 2.2, null);
    circle(st.rPh, 'rgba(255,201,94,0.22)', 6, null);

    // orbiting photon: trail arc + bright dot on r_ph
    var ang = st.orbitAngle;
    for (var k = 11; k >= 1; k--) {
      ctx.strokeStyle = 'rgba(255,220,150,' + (0.05 * (12 - k)).toFixed(3) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, st.rPh * s, -(ang - k * 0.09), -(ang - (k - 1) * 0.09));
      ctx.stroke();
    }
    var ox = X(st.orbitPos.x), oy = Y(st.orbitPos.y);
    var glow = ctx.createRadialGradient(ox, oy, 0, ox, oy, fs * 0.95);
    glow.addColorStop(0, 'rgba(255,240,200,0.95)');
    glow.addColorStop(0.35, 'rgba(255,210,120,0.55)');
    glow.addColorStop(1, 'rgba(255,210,120,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(ox, oy, fs * 0.95, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#fff6dd';
    ctx.beginPath(); ctx.arc(ox, oy, Math.max(2.6, fs * 0.2), 0, 6.2832); ctx.fill();

    /* b_crit dimension on the incoming (western) asymptote, prograde side.
       The south-west ray family approaches along y = -b; the dimension line
       shows the perpendicular distance |b_crit| from the centreline. */
    var bc = st.bCrit;
    var dxW = -10.55;
    var dimX = X(dxW);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,201,94,0.85)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(dimX, Y(0)); ctx.lineTo(dimX, Y(-bc)); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(dimX - 6, Y(0)); ctx.lineTo(dimX + 6, Y(0));
    ctx.moveTo(dimX - 6, Y(-bc)); ctx.lineTo(dimX + 6, Y(-bc));
    ctx.stroke();
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = 'rgba(255,201,94,0.55)';
    ctx.beginPath(); ctx.moveTo(X(-11.4), Y(-bc)); ctx.lineTo(X(-8.0), Y(-bc)); ctx.stroke();
    ctx.setLineDash([3, 5]);
    ctx.strokeStyle = 'rgba(200,220,255,0.35)';
    ctx.beginPath(); ctx.moveTo(X(-11.4), Y(0)); ctx.lineTo(X(-7.2), Y(0)); ctx.stroke();
    ctx.restore();

    function labelPill(text, tx, ty, align, color) {
      ctx.save();
      ctx.font = '700 ' + fs + 'px "Segoe UI", system-ui, sans-serif';
      var tw = ctx.measureText(text).width;
      var bx = align === 'left' ? tx - 6 : (align === 'right' ? tx - tw - 2 : tx - tw / 2 - 4);
      ctx.fillStyle = 'rgba(4,8,17,0.82)';
      ctx.fillRect(bx, ty - fs * 0.72, tw + 12, fs * 1.44);
      ctx.textAlign = align; ctx.textBaseline = 'middle';
      ctx.fillStyle = color;
      ctx.fillText(text, tx, ty);
      ctx.restore();
    }
    function label(rad, deg, text, color) {
      var th = deg * Math.PI / 180;
      var wx = rad * Math.cos(th), wy = rad * Math.sin(th);
      var px = X(wx), py = Y(wy);
      var out = 16;
      var tx = px + Math.cos(th) * out, ty = py - Math.sin(th) * out;
      ctx.save();
      ctx.strokeStyle = color; ctx.lineWidth = 1.4; ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.moveTo(px, py);
      ctx.lineTo(px + Math.cos(th) * 10, py - Math.sin(th) * 10); ctx.stroke();
      ctx.restore();
      var align = Math.cos(th) > 0.35 ? 'left' : (Math.cos(th) < -0.35 ? 'right' : 'center');
      labelPill(text, tx, ty, align, color);
    }
    label(st.rPlus, 150, 'r+ horizon', '#dfe9ff');
    label(st.rPh, 38, 'r_ph photon ring', GOLD);
    label(st.rIsco, -42, 'r_ISCO', '#7ec4ff');
    label(st.rPhRetro, 10, 'r_ph,retro', PALE);
    // b_crit label beside the dimension line
    labelPill('b_crit = ' + bc.toFixed(3) + 'M', dimX + 10, Y(-bc / 2), 'left', GOLD);
  }

  /* ================= page wiring ================= */
  function param(name) {
    var m = new RegExp('[?&]' + name + '=([^&]*)').exec(location.search);
    return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : null;
  }

  var stats = { playing: true, t: 0, spin: DEFAULT_A, aEff: DEFAULT_A, aBase: DEFAULT_A, still: false };
  try { window.__PHOTON_STATS__ = stats; } catch (e) { /* ignore */ }

  function init() {
    var canvas = document.getElementById('photon-canvas');
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    var playBtn = document.getElementById('photon-playpause');
    var fireBtn = document.getElementById('photon-fire');
    var scrub = document.getElementById('photon-scrub');
    var speedSel = document.getElementById('photon-speed');
    var spinSlider = document.getElementById('photon-spin');
    var tReadout = document.getElementById('photon-readout');
    var stageName = document.getElementById('photon-stage-name');
    var stageText = document.getElementById('photon-stage-text');
    var ro = {
      a: document.getElementById('ro-a'), rPlus: document.getElementById('ro-rplus'),
      rPh: document.getElementById('ro-rph'), rIsco: document.getElementById('ro-risco'),
      bCrit: document.getElementById('ro-bcrit'), omega: document.getElementById('ro-omega'),
      spinVal: document.getElementById('photon-spin-val')
    };
    var stageBtns = Array.prototype.slice.call(document.querySelectorAll('.photon-stage-btn'));

    var stillMode = param('still') === '1';
    var aParam = param('a');
    var reduced = false;
    try { reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* ignore */ }
    var tParam = param('t');
    var state = {
      t: tParam !== null ? clamp(parseFloat(tParam) || 0, 0, 1) : (reduced ? 0.35 : 0),
      aBase: aParam !== null ? clamp(parseFloat(aParam) || 0, 0, 0.95) : DEFAULT_A,
      sweepOn: aParam === null,      // explicit ?a= counts as a manual spin
      paused: stillMode || reduced,
      speed: 1
    };
    if (spinSlider) spinSlider.value = String(state.aBase);
    stats.still = stillMode;

    var lastPhase = '';
    var lastState = null;

    function setPaused(p) {
      state.paused = p;
      if (playBtn) {
        playBtn.textContent = p ? 'Play' : 'Pause';
        playBtn.setAttribute('aria-pressed', p ? 'false' : 'true');
      }
      stats.playing = !p && !stillMode;
    }

    function updateHUD(st) {
      if (document.activeElement !== scrub && scrub) {
        scrub.value = String(Math.round(st.t * 1000));
      }
      if (tReadout) tReadout.textContent = 't = ' + st.t.toFixed(2);
      if (ro.a) ro.a.textContent = st.aEff.toFixed(3);
      if (ro.rPlus) ro.rPlus.textContent = st.rPlus.toFixed(3) + 'M';
      if (ro.rPh) ro.rPh.textContent = st.rPh.toFixed(3) + 'M';
      if (ro.rIsco) ro.rIsco.textContent = st.rIsco.toFixed(3) + 'M';
      if (ro.bCrit) ro.bCrit.textContent = st.bCrit.toFixed(3) + 'M';
      if (ro.omega) ro.omega.textContent = st.omegaPh.toFixed(3);
      if (ro.spinVal) ro.spinVal.textContent = 'a = ' + st.aEff.toFixed(3);
      if (spinSlider && document.activeElement !== spinSlider) {
        spinSlider.value = String(st.aEff);
      }
      if (st.phase.name !== lastPhase) {
        lastPhase = st.phase.name;
        if (stageName) stageName.textContent = st.phase.name;
        if (stageText) stageText.textContent = st.phase.text;
        stageBtns.forEach(function (b) {
          var bt = parseFloat(b.getAttribute('data-t'));
          b.classList.toggle('is-active', Math.abs(bt - st.t) < 0.03);
        });
      }
      stats.t = st.t; stats.spin = st.aEff; stats.aEff = st.aEff;
      stats.aBase = st.aBase; stats.playing = !state.paused && !stillMode;
    }

    function draw() {
      var W = canvas.clientWidth, H = canvas.clientHeight;
      if (W <= 0 || H <= 0) return;
      var st = computeState(state.t, state.aBase, state.sweepOn);
      lastState = st;
      drawScene(ctx, W, H, st);
      updateHUD(st);
    }

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var W = canvas.clientWidth, H = canvas.clientHeight;
      if (W <= 0 || H <= 0) return;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    }

    var rafId = 0, lastTs = 0;
    function frame(ts) {
      rafId = 0;
      if (state.paused || stillMode || document.hidden) { lastTs = 0; return; }
      if (!lastTs) lastTs = ts;
      var dt = Math.min(50, ts - lastTs); lastTs = ts;
      state.t = (state.t + dt / 1000 * state.speed / TOTAL_SEC) % 1;
      draw();
      rafId = requestAnimationFrame(frame);
    }
    function start() {
      if (rafId || state.paused || stillMode || document.hidden) return;
      lastTs = 0;
      rafId = requestAnimationFrame(frame);
    }

    if (playBtn) playBtn.addEventListener('click', function () {
      if (stillMode) { stillMode = false; stats.still = false; }
      setPaused(!state.paused);
      if (!state.paused) start(); else { if (rafId) cancelAnimationFrame(rafId); rafId = 0; }
    });
    if (fireBtn) fireBtn.addEventListener('click', function () {
      state.t = 0.02;
      if (!stillMode) { setPaused(false); start(); }
      draw();
    });
    if (scrub) scrub.addEventListener('input', function () {
      state.t = clamp(parseFloat(scrub.value) / 1000, 0, 1);
      if (!stillMode) setPaused(true);
      draw();
    });
    if (speedSel) speedSel.addEventListener('change', function () {
      state.speed = parseFloat(speedSel.value) || 1;
    });
    if (spinSlider) spinSlider.addEventListener('input', function () {
      state.aBase = clamp(parseFloat(spinSlider.value) || 0, 0, 0.95);
      state.sweepOn = false;   // manual spin: timeline sweep stands down
      draw();
    });
    stageBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (btn.getAttribute('data-stage') === 'full') {
          state.aBase = DEFAULT_A; state.sweepOn = true;
          if (spinSlider) spinSlider.value = String(DEFAULT_A);
        }
        state.t = clamp(parseFloat(btn.getAttribute('data-t')) || 0, 0, 1);
        draw();
      });
    });
    canvas.addEventListener('keydown', function (ev) {
      var handled = true;
      if (ev.key === 'ArrowRight') state.t = clamp(state.t + 0.02, 0, 1);
      else if (ev.key === 'ArrowLeft') state.t = clamp(state.t - 0.02, 0, 1);
      else if (ev.key === 'Home') state.t = 0;
      else if (ev.key === 'End') state.t = 1;
      else handled = false;
      if (handled) { ev.preventDefault(); draw(); }
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { if (rafId) cancelAnimationFrame(rafId); rafId = 0; }
      else if (stillMode) draw();
      else if (!state.paused) start();
    });
    window.addEventListener('resize', resize);
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(resize).observe(canvas.parentElement || canvas);
    }

    resize();
    setPaused(state.paused);
    draw();
    if (!state.paused && !stillMode) start();

    try {
      window.PhotonGeodesics = {
        computeState: computeState,
        setT: function (tv) { state.t = clamp(tv, 0, 1); draw(); },
        getState: function () { return computeState(state.t, state.aBase, state.sweepOn); },
        integrateRay: integrateRay,
        integrateFamily: integrateFamily,
        valuesAt: valuesAt,
        TOTAL_SEC: TOTAL_SEC, DEFAULT_A: DEFAULT_A
      };
    } catch (e) { /* ignore */ }
    void lastState;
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
      integrateRay: integrateRay,
      integrateFamily: integrateFamily,
      valuesAt: valuesAt,
      aEffAt: aEffAt,
      orbitAngleAt: orbitAngleAt,
      TOTAL_SEC: TOTAL_SEC, DEFAULT_A: DEFAULT_A
    };
  }
})();
