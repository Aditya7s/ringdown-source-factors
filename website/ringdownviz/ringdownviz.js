/* Ringdown modes visualisation — newborn Kerr remnant (BBH:0305).
 *
 * 2D-canvas schematic modelled on ../binary (chrome, URL contract, capture
 * loop). Everything drawn is a pure function of timeline t in [0,1] and the
 * selected mode:  computeState(t, mode) -> { h(t), components, ... }.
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

  function clamp(x, lo, hi) { return x < lo ? lo : (x > hi ? hi : x); }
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
      text: '(2,2,1) decays with τ≈4.08 Mf, far faster than the fundamental — by ~15 Mf only one tone remains.'
    };
    return {
      key: 'late',
      name: 'Single-tone ringdown',
      text: 'Only (2,2,0) survives (τ₂₂₀=12.33 Mf): the remnant settles to stationary Kerr.'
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
      /* remnant modulation (schematic, follows the real fitted h): */
      photonRadiusFactor: 1 + 0.20 * clamp(reOverRef, -1, 1),
      shadowRadiusFactor: 1 + 0.09 * clamp(reOverRef, -1, 1),
      photonBrightness: clamp(0.45 + 0.65 * envNow, 0.25, 1.15),
      rippleAmplitude: envNow,
      gwPhase: -OMEGA_TOTAL[0][0] * tMf * MF,   /* phase of (2,2,0) */
      segment: segmentAt(tMf),
      tau220Mf: TAU220_MF,
      tau221Mf: TAU221_MF
    };
  }

  /* ---------------- deterministic starfield (seeded LCG) ---------------- */
  var STARS = (function () {
    var seed = 123456789, arr = [];
    function rnd() { seed = (1103515245 * seed + 12345) % 2147483648; return seed / 2147483648; }
    for (var i = 0; i < 160; i++) arr.push([rnd(), rnd(), 0.4 + rnd() * 1.3, 0.25 + rnd() * 0.75]);
    return arr;
  })();

  /* ---------------- page wiring ---------------- */
  function init() {
    var canvas = document.getElementById('ringdown-canvas');
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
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

    function fitCanvas() {
      var w = canvas.clientWidth || (canvas.parentElement && canvas.parentElement.clientWidth) || window.innerWidth || 1280;
      var h = canvas.clientHeight || (canvas.parentElement && canvas.parentElement.clientHeight) || window.innerHeight || 720;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var W = Math.max(2, Math.round(w * dpr)), H = Math.max(2, Math.round(h * dpr));
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      return { w: w, h: h, dpr: dpr };
    }

    /* ---------------- drawing (pure function of state) ---------------- */
    function drawScene(st) {
      var dims = fitCanvas();
      var W = dims.w, H = dims.h;
      ctx.setTransform(dims.dpr, 0, 0, dims.dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      var stripH = clamp(H * 0.26, 118, 185);
      var sceneH = H - stripH;
      /* shift right on wide screens so the title panel never covers the ring */
      var cx = W > 900 ? W * 0.60 : W * 0.5, cy = sceneH * 0.54;

      /* background */
      var bg = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(W, H) * 0.75);
      bg.addColorStop(0, '#101c33'); bg.addColorStop(0.55, '#0a1120'); bg.addColorStop(1, '#060a14');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#cfe0ff';
      for (var i = 0; i < STARS.length; i++) {
        var s = STARS[i];
        ctx.globalAlpha = s[3] * 0.8;
        ctx.beginPath(); ctx.arc(s[0] * W, s[1] * sceneH, s[2], 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;

      var sceneR = Math.min(W * 0.46, sceneH * 0.58);
      var Rshadow0 = sceneR * 0.42;
      var Rshadow = Rshadow0 * st.shadowRadiusFactor;
      var Rphoton = Rshadow * 1.24 * st.photonRadiusFactor / Math.max(0.6, st.shadowRadiusFactor);
      var Rmax = sceneR * 1.55;
      var amp = st.rippleAmplitude;

      /* GW ripple rings: expanding, quadrupole-weighted, fading with radius;
         overall strength follows |h(t)| (pure function of t via st). */
      var NRINGS = 12;
      var cycle = (st.tRelMf / 5.5) % 1;    /* one ring emitted every 5.5 Mf (visual) */
      for (var j = 0; j < NRINGS; j++) {
        var prog = ((j + cycle) / NRINGS + 1) % 1;
        var r = Rphoton + prog * (Rmax - Rphoton);
        var fade = Math.pow(1 - prog, 1.6) * amp * 0.55;
        if (fade < 0.01) continue;
        var segs = 40;
        for (var k = 0; k < segs; k++) {
          var a0 = (k / segs) * Math.PI * 2, a1 = ((k + 1) / segs) * Math.PI * 2;
          var amid = (a0 + a1) / 2;
          var quad_w = 0.62 + 0.38 * Math.cos(2 * (amid - st.gwPhase));
          ctx.strokeStyle = 'rgba(150,195,255,' + (fade * quad_w).toFixed(3) + ')';
          ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.arc(cx, cy, r, a0, a1); ctx.stroke();
        }
      }

      /* faint lensed halo outside the photon ring */
      ctx.strokeStyle = 'rgba(180,205,255,0.18)';
      ctx.lineWidth = Math.max(2, Rshadow * 0.06);
      ctx.beginPath(); ctx.arc(cx, cy, Rphoton * 1.12, 0, Math.PI * 2); ctx.stroke();

      /* bare shadow (no disk — vacuum remnant) */
      var shGrad = ctx.createRadialGradient(cx, cy, Rshadow * 0.1, cx, cy, Rshadow);
      shGrad.addColorStop(0, '#000000'); shGrad.addColorStop(0.85, '#010204'); shGrad.addColorStop(1, '#05070d');
      ctx.fillStyle = shGrad;
      ctx.beginPath(); ctx.arc(cx, cy, Rshadow, 0, Math.PI * 2); ctx.fill();

      /* photon ring: radius & brightness modulated by live h(t) */
      var bright = st.photonBrightness;
      var lw = clamp(Rshadow * 0.07 * (0.7 + bright), 2, 10);
      /* brighter on the approaching (left) side — spin schematic */
      for (var k2 = 0; k2 < 48; k2++) {
        var b0 = (k2 / 48) * Math.PI * 2, b1 = ((k2 + 1) / 48) * Math.PI * 2;
        var bm = (b0 + b1) / 2;
        var side = 0.65 + 0.35 * Math.cos(bm - Math.PI); /* max at angle PI (left) */
        var al = clamp(bright * side, 0.08, 1);
        ctx.strokeStyle = 'rgba(255,' + Math.round(205 + 35 * al) + ',' + Math.round(150 + 70 * al) + ',' + al.toFixed(3) + ')';
        ctx.lineWidth = lw;
        ctx.beginPath(); ctx.arc(cx, cy, Rphoton, b0, b1); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(232,238,252,0.92)';
      ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Mf = 0.952M · χf = 0.692 · BBH:0305 remnant', cx, cy + Rphoton + 30);

      drawStrip(st, W, H, stripH);
    }

    function stripCurve(st, kind, x0, x1, yMid, yHalf) {
      var N = 420;
      ctx.beginPath();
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
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    function drawStrip(st, W, H, stripH) {
      var x0 = 58, x1 = W - 52;
      var top = H - stripH + 10, bottom = H - 30;
      var yMid = (top + bottom) / 2, yHalf = (bottom - top) / 2 - 6;
      ctx.fillStyle = 'rgba(8,14,28,0.72)';
      ctx.fillRect(0, H - stripH, W, stripH);
      ctx.strokeStyle = 'rgba(140,180,255,0.25)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, H - stripH); ctx.lineTo(W, H - stripH); ctx.stroke();

      /* zero line + y tick */
      ctx.strokeStyle = 'rgba(169,184,216,0.45)';
      ctx.beginPath(); ctx.moveTo(x0, yMid); ctx.lineTo(x1, yMid); ctx.stroke();
      ctx.fillStyle = '#a9b8d8'; ctx.font = '12px "Segoe UI", system-ui, sans-serif'; ctx.textAlign = 'right';
      ctx.fillText('+' + st.yMax.toFixed(2), x0 - 6, top + 14);
      ctx.fillText('Re h', x0 - 6, yMid + 4);

      /* tau220 marker */
      var xTau = x0 + (x1 - x0) * (TAU220_MF / T_REL_MAX_MF);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(xTau, top); ctx.lineTo(xTau, bottom); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#e8eefc'; ctx.textAlign = 'left';
      ctx.fillText('τ220 = 12.33 Mf', xTau + 5, top + 14);

      /* x ticks every 5 Mf */
      ctx.fillStyle = '#a9b8d8'; ctx.textAlign = 'center';
      for (var tm = 0; tm <= 30; tm += 5) {
        var x = x0 + (x1 - x0) * tm / T_REL_MAX_MF;
        ctx.fillText(String(tm), x, H - 12);
      }
      ctx.textAlign = 'right';
      ctx.fillText('t / Mf', W - 8, H - 12);

      /* curves — components not in the summed mode are not drawn */
      if (st.draws221) {
        ctx.lineWidth = 1.6; ctx.setLineDash([6, 4]);
        ctx.strokeStyle = '#e08a5a'; stripCurve(st, '221', x0, x1, yMid, yHalf);
        ctx.setLineDash([]);
      }
      ctx.strokeStyle = '#3ec6d8'; ctx.lineWidth = 3.2; stripCurve(st, '220', x0, x1, yMid, yHalf);
      if (st.showQuad) {
        ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 1.8; ctx.setLineDash([5, 4]);
        stripCurve(st, 'quad', x0, x1, yMid, yHalf); ctx.setLineDash([]);
      }
      ctx.strokeStyle = '#f5efdd'; ctx.lineWidth = 2.0; stripCurve(st, 'total', x0, x1, yMid, yHalf);

      /* legend (short labels, large enough to survive GIF downscaling) */
      var lx = x0 + 8, ly = top + 16;
      var legH = st.showQuad ? 64 : (st.draws221 ? 46 : 28);
      ctx.fillStyle = 'rgba(8,14,28,0.78)';
      ctx.fillRect(lx - 6, ly - 14, 138, legH);
      ctx.font = '600 14px "Segoe UI", system-ui, sans-serif'; ctx.textAlign = 'left';
      function legend(label, colour, y) {
        ctx.strokeStyle = colour; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(lx, y - 4); ctx.lineTo(lx + 20, y - 4); ctx.stroke();
        ctx.fillStyle = '#e8eefc'; ctx.fillText(label, lx + 26, y);
      }
      legend('total', '#f5efdd', ly);
      legend('(2,2,0)', '#3ec6d8', ly + 18);
      if (st.draws221) legend('(2,2,1)', '#e08a5a', ly + 36);
      if (st.showQuad) legend('quad×200', '#f2c14e', ly + 54);

      /* mode label (+ clipping note), top right of strip */
      ctx.fillStyle = '#ffd28a'; ctx.textAlign = 'right';
      ctx.font = '600 14px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(st.modeLabel, x1 - 4, top + 16);
      if (st.draws221) {
        ctx.fillStyle = '#a9b8d8';
        ctx.font = '11px "Segoe UI", system-ui, sans-serif';
        ctx.fillText('scale from t≥2Mf — early spike clipped', x1 - 4, top + 32);
      }

      /* playhead synced to the remnant modulation */
      var px = x0 + (x1 - x0) * st.t;
      ctx.strokeStyle = '#ffb35c'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px, top); ctx.lineTo(px, bottom); ctx.stroke();
      var compNow = componentsAt(st.tRelMf);
      var totNow = sumFor(st.mode, compNow)[0];
      var py = yMid - clamp(totNow / st.yMax, -1, 1) * yHalf;
      ctx.fillStyle = '#ffb35c';
      ctx.beginPath(); ctx.moveTo(px - 6, top); ctx.lineTo(px + 6, top); ctx.lineTo(px, top + 9); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(px, py, 4.5, 0, Math.PI * 2); ctx.fill();
    }

    var lastUiKey = '';
    function updateUI(st) {
      if (scrub && document.activeElement !== scrub) scrub.value = String(Math.round(st.t * 1000));
      var key = st.mode + '|' + st.segment.key;
      if (key !== lastUiKey) {
        lastUiKey = key;
        if (stageNameEl) stageNameEl.textContent = st.segment.name + ' — ' + st.modeLabel;
        if (stageTextEl) stageTextEl.textContent = st.segment.text;
      }
      for (var i = 0; i < modeBtns.length; i++) {
        var on = modeBtns[i].getAttribute('data-mode') === st.mode;
        modeBtns[i].classList.toggle('is-active', on);
        modeBtns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      if (readoutEl) {
        readoutEl.textContent = 't/Mf = ' + st.tRelMf.toFixed(1) + ' / 30 · |h| = ' +
          st.h.abs.toFixed(3) + ' · 0.8 s per Mf at 1× (24 s loop)';
      }
      try { window.__RDVIZ_STATS__ = { playing: (!state.paused && !stillMode), t: st.t, mode: st.mode, modeRequested: st.modeRequested, tRelMf: st.tRelMf }; } catch (e) { /* ignore */ }
      try { canvas.dataset.t = st.t.toFixed(4); canvas.dataset.mode = st.mode; } catch (e) { /* ignore */ }
    }

    function draw() {
      try { drawScene(computeState(state.t, state.modeRequested)); } catch (e) { /* never throw in frame */ }
      updateUI(computeState(state.t, state.modeRequested));
    }

    var rafId = 0, lastTs = 0;
    function frame(ts) {
      rafId = 0;
      if (state.paused || stillMode || document.hidden) { lastTs = 0; return; }
      var dtMs = lastTs ? (ts - lastTs) : 16.7;
      lastTs = ts;
      var dt = clamp(dtMs / 1000, 0, 0.05);
      state.t += (dt * state.speed) / TOTAL_SEC;
      if (state.t >= 1) state.t -= 1;
      draw();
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
      else if (e.key >= '1' && e.key <= '4') { setMode(MODE_ORDER[parseInt(e.key, 10) - 1]); }
    });
    window.addEventListener('resize', function () { if (state.paused || stillMode) draw(); });
    if (window.ResizeObserver) {
      try {
        var ro = new window.ResizeObserver(function () { if (state.paused || stillMode) draw(); });
        ro.observe(canvas);
        if (canvas.parentElement) ro.observe(canvas.parentElement);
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
      TAU220_MF: TAU220_MF, TAU221_MF: TAU221_MF, QUAD_GAIN_STRIP: QUAD_GAIN_STRIP
    };
  }
})();
