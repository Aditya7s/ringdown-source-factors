/*
 * charts.js — interactive ringdown charts (Agent B).
 *
 * Fetches data/waveform.json, data/coeffs.json, data/mismatch.json,
 * data/qnm_spectrum.json and data/factorization.json (paths relative to
 * index.html) and draws, with no external libraries:
 *   1. #overtone-canvas  NR Re h22 vs overtone-sum model (sliders #ov-n,
 *      #ov-t0; stats in #ov-stats). Coefficients are taken at the nearest
 *      fitted t0 (0/10/20 M) and propagated to the slider t0, so the model
 *      curve is invariant under the t0 slider (only the reported |C_n|
 *      ratios and the mismatch window change). Deviation, by necessity:
 *      the model trace is drawn from its fit t0 onward (NR spans the full
 *      [-10, 90] M window) and the mismatch window starts at
 *      max(slider t0, fit t0). Back-extrapolating a fit before its fit
 *      window diverges catastrophically (e.g. for the t0=0, N=7 fit,
 *      |h_model(-10 M)| ~ 1.2e6 vs |h22| ~ 0.32), which would flatline
 *      every other feature of the chart under any readable y-scale.
 *   2. #mismatch-canvas  mismatch vs t0 for N = 0..7 (log y), hover crosshair
 *      with an on-canvas readout.
 *   3. #qnm-canvas       complex-plane QNM frequencies vs spin (#qnm-spin),
 *      faint trails over the spin grid, labels n = 0..7, on-canvas readout
 *      including omega_220. Im(omega) increases upward; damped modes have
 *      Im(omega) < 0 and lie below the Im = 0 axis.
 *   4. #factor-bars      grouped log-scale C/E/T ratio bars (divs) with the
 *      numeric values also rendered as visible text in a table.
 *
 * Maths uses globalThis.RingdownCore (js/core.js, loaded before this file)
 * when present, with a small local fallback. Missing canvases are skipped.
 * Canvas resizing (ResizeObserver + window resize) and devicePixelRatio
 * scaling are handled. If a fetch fails (e.g. opened via file://) a short
 * message div is shown instead of the chart.
 */
(function () {
  'use strict';

  var DATA = {
    waveform: null, coeffs: null, mismatch: null,
    qnm_spectrum: null, factorization: null
  };
  var FILES = {
    waveform: 'data/waveform.json',
    coeffs: 'data/coeffs.json',
    mismatch: 'data/mismatch.json',
    qnm_spectrum: 'data/qnm_spectrum.json',
    factorization: 'data/factorization.json'
  };
  var hoverMismatchIdx = -1;
  var mismatchGeom = null; // {box, xmin, xmax} from the last mismatch draw

  /* Series palette (mismatch/QNM charts): mid-tone colours chosen to stay
   * legible on BOTH the light paper and dark themes. Index 0 (N=0 / n=0)
   * is overwritten in colors() from --ink so it inverts with the theme. */
  var PALETTE = ['#292420', '#d97706', '#2f6da3', '#12836a',
                 '#a08c14', '#d96a3b', '#b0527f', '#7a68b8'];

  /* ------------------------------------------------------------ utilities */

  function el(id) { return document.getElementById(id); }

  function cssVar(names, fallback) {
    try {
      var cs = window.getComputedStyle(document.documentElement);
      for (var i = 0; i < names.length; i++) {
        var v = cs.getPropertyValue(names[i]).trim();
        if (v && v.indexOf('var(') === -1) return v;
      }
    } catch (e) { /* fall through to the default */ }
    return fallback;
  }

  function colors() {
    /* Theme-aware (light paper / dark ink, css/style.css): grid/axis/panel
     * now read --grid/--axis/--chart-panel instead of hardcoded dark-theme
     * rgba values, and PALETTE[0] follows --ink. Read at draw time, so a
     * theme toggle + redrawAll() recolors every chart. */
    var ink = cssVar(['--ink', '--text', '--foreground'], '#292420');
    PALETTE[0] = ink;
    return {
      fg: ink,
      muted: cssVar(['--muted', '--muted-text', '--secondary-text'], '#756a5a'),
      accent: cssVar(['--accent'], '#b3502e'),
      cyan: cssVar(['--sky', '--cyan', '--accent-cyan'], '#4f6d8f'),
      grid: cssVar(['--grid'], 'rgba(41, 36, 32, 0.14)'),
      axis: cssVar(['--axis'], 'rgba(41, 36, 32, 0.35)'),
      panel: cssVar(['--chart-panel'], 'rgba(255, 253, 247, 0.94)')
    };
  }

  function withAlpha(hex, a) {
    if (typeof hex === 'string' && /^#[0-9a-f]{6}$/i.test(hex)) {
      var r = parseInt(hex.slice(1, 3), 16);
      var g = parseInt(hex.slice(3, 5), 16);
      var b = parseInt(hex.slice(5, 7), 16);
      return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + a + ')';
    }
    return hex;
  }

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  function fmtTick(v) {
    if (v === 0) return '0';
    var a = Math.abs(v);
    if (a >= 100) return String(Math.round(v));
    if (a >= 1) return String(Math.round(v * 100) / 100);
    if (a >= 0.1) return String(Math.round(v * 100) / 100);
    return String(Math.round(v * 1000) / 1000);
  }

  function fmtSci(v) {
    if (v === 0) return '0';
    var e = Math.floor(Math.log10(Math.abs(v)));
    var m = v / Math.pow(10, e);
    return m.toPrecision(3) + 'e' + e;
  }

  function fmtRatio(v) {
    if (v < 1) return v.toFixed(3);
    return v.toFixed(2);
  }

  function pow10Label(e) {
    var sup = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
                '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
    return '10' + String(e).split('').map(function (c) { return sup[c] || c; }).join('');
  }

  function linearTicks(min, max, target) {
    if (!(max > min)) return [min];
    var raw = (max - min) / (target || 6);
    var mag = Math.pow(10, Math.floor(Math.log10(raw)));
    var norm = raw / mag;
    var step = norm < 1.5 ? mag : (norm < 3.5 ? 2 * mag : (norm < 7.5 ? 5 * mag : 10 * mag));
    var ticks = [];
    var start = Math.ceil(min / step) * step;
    for (var v = start; v <= max + step * 1e-9 && ticks.length <= 40; v += step) {
      ticks.push(Math.round(v / step) * step);
    }
    return ticks;
  }

  /* ----------------------------------------------------- complex fallbacks
   * Small local versions of the RingdownCore maths, used only if core.js
   * failed to load. Coeffs/omegas are [re, im] pairs. */

  function localExp(dt, w) {
    var env = Math.exp(w[1] * dt);
    var ph = -w[0] * dt;
    return [env * Math.cos(ph), env * Math.sin(ph)];
  }

  function localPropagate(coeffs, omegas, tFrom, tTo) {
    var out = [];
    for (var n = 0; n < coeffs.length; n++) {
      var e = localExp(tTo - tFrom, omegas[n]);
      var c = coeffs[n];
      out.push([c[0] * e[0] - c[1] * e[1], c[0] * e[1] + c[1] * e[0]]);
    }
    return out;
  }

  function localOvertoneSum(ts, t0, coeffs, omegas) {
    var re = new Float64Array(ts.length);
    var im = new Float64Array(ts.length);
    for (var i = 0; i < ts.length; i++) {
      var sre = 0, sim = 0;
      for (var n = 0; n < coeffs.length; n++) {
        var e = localExp(ts[i] - t0, omegas[n]);
        sre += coeffs[n][0] * e[0] - coeffs[n][1] * e[1];
        sim += coeffs[n][0] * e[1] + coeffs[n][1] * e[0];
      }
      re[i] = sre; im[i] = sim;
    }
    return { re: re, im: im };
  }

  function trapzReal(f, t) {
    var s = 0;
    for (var i = 0; i < t.length - 1; i++) s += 0.5 * (f[i] + f[i + 1]) * (t[i + 1] - t[i]);
    return s;
  }

  function localMismatch(hRe, hIm, mRe, mIm, t) {
    var n = t.length;
    var num = new Float64Array(n), hs = new Float64Array(n), ms = new Float64Array(n);
    for (var i = 0; i < n; i++) {
      num[i] = hRe[i] * mRe[i] + hIm[i] * mIm[i];
      hs[i] = hRe[i] * hRe[i] + hIm[i] * hIm[i];
      ms[i] = mRe[i] * mRe[i] + mIm[i] * mIm[i];
    }
    var n1 = Math.sqrt(Math.max(0, trapzReal(hs, t)));
    var n2 = Math.sqrt(Math.max(0, trapzReal(ms, t)));
    if (!(n1 > 1e-14) || !(n2 > 1e-14)) return 1;
    return 1 - clamp(trapzReal(num, t) / (n1 * n2), -1, 1);
  }

  function core() {
    return (typeof globalThis !== 'undefined' && globalThis.RingdownCore) || null;
  }

  /* ---------------------------------------------------------- canvas setup */

  function setupCanvas(canvas, desiredHeight) {
    if (!canvas) return null;
    var rect = canvas.getBoundingClientRect();
    var w = rect.width || canvas.clientWidth || 640;
    var h = rect.height || canvas.clientHeight || 0;
    if (h < 80) {
      canvas.style.height = desiredHeight + 'px';
      h = desiredHeight;
    }
    var dpr = window.devicePixelRatio || 1;
    var cw = Math.max(1, Math.round(w * dpr));
    var ch = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.font = '12px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textBaseline = 'alphabetic';
    return { ctx: ctx, w: w, h: h };
  }

  function makeBox(w, h, m) {
    return { l: m.l, t: m.t, r: w - m.r, b: h - m.b,
             w: w - m.l - m.r, h: h - m.t - m.b };
  }

  function drawGrid(ctx, box, cols, xTicks, yTicks, xFn, yFn, xFmt, yFmt) {
    ctx.save();
    ctx.font = '11px system-ui, sans-serif';
    ctx.strokeStyle = cols.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    yTicks.forEach(function (v) {
      var y = yFn(v);
      ctx.moveTo(box.l, y); ctx.lineTo(box.r, y);
    });
    xTicks.forEach(function (v) {
      var x = xFn(v);
      ctx.moveTo(x, box.t); ctx.lineTo(x, box.b);
    });
    ctx.stroke();
    ctx.fillStyle = cols.muted;
    ctx.textAlign = 'right';
    yTicks.forEach(function (v) {
      ctx.fillText(yFmt(v), box.l - 8, yFn(v) + 4);
    });
    ctx.textAlign = 'center';
    xTicks.forEach(function (v) {
      ctx.fillText(xFmt(v), xFn(v), box.b + 18);
    });
    ctx.strokeStyle = cols.axis;
    ctx.strokeRect(box.l + 0.5, box.t + 0.5, box.w - 1, box.h - 1);
    ctx.restore();
  }

  function axisLabels(ctx, box, cols, xLabel, yLabel, title) {
    ctx.save();
    ctx.fillStyle = cols.fg;
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    if (title) {
      // Shrink long titles rather than overflowing narrow canvases.
      if (ctx.measureText(title).width > box.w) ctx.font = '11px system-ui, sans-serif';
      if (ctx.measureText(title).width > box.w) ctx.font = '10px system-ui, sans-serif';
      ctx.fillText(title, box.l, 16);
    }
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(xLabel, box.l + box.w / 2, box.b + 38);
    ctx.save();
    ctx.translate(14, box.t + box.h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(yLabel, 0, 0);
    ctx.restore();
    ctx.restore();
  }

  function drawLineLegend(ctx, startX, startY, maxX, items, cols) {
    ctx.save();
    ctx.font = '11px system-ui, sans-serif';
    var x = startX, y = startY;
    items.forEach(function (it) {
      var wItem = 26 + ctx.measureText(it.label).width + 10;
      if (x + wItem > maxX && x > startX) { x = startX; y += 16; }
      ctx.strokeStyle = it.color;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x + 20, y - 4); ctx.stroke();
      ctx.fillStyle = cols.fg;
      ctx.textAlign = 'left';
      ctx.fillText(it.label, x + 24, y);
      x += wItem;
    });
    ctx.restore();
    return y;
  }

  function drawPanel(ctx, x, y, width, lines, cols) {
    var lh = 15;
    var hgt = lines.length * lh + 12;
    ctx.save();
    ctx.fillStyle = cols.panel;
    ctx.strokeStyle = cols.axis;
    // Rounded-rect path drawn manually (ctx.roundRect is absent in some browsers).
    var r = 6;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + hgt - r);
    ctx.quadraticCurveTo(x + width, y + hgt, x + width - r, y + hgt);
    ctx.lineTo(x + r, y + hgt);
    ctx.quadraticCurveTo(x, y + hgt, x, y + hgt - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    lines.forEach(function (ln, i) {
      ctx.fillStyle = ln.color || cols.fg;
      ctx.fillText(ln.text, x + 9, y + 16 + i * lh);
    });
    ctx.restore();
    return hgt;
  }

  function showError(anchor, canvasEl, fileLabel) {
    if (!anchor) return;
    var host = canvasEl ? canvasEl.parentNode : anchor;
    if (!host) return;
    if (host.querySelector && host.querySelector('.charts-error[data-file="' + fileLabel + '"]')) return;
    var div = document.createElement('div');
    div.className = 'charts-error';
    div.setAttribute('data-file', fileLabel);
    div.setAttribute('role', 'alert');
    div.style.cssText = 'margin:10px 0;padding:10px 12px;border:1px solid rgba(242,165,65,0.6);' +
      'border-radius:6px;color:#f2a541;background:rgba(242,165,65,0.08);font-size:13px;';
    div.textContent = 'Chart data could not be loaded (' + fileLabel + '). ' +
      'Serve this site over HTTP (python -m http.server 8000 in the website/ folder) — ' +
      'fetch() of JSON is blocked from file:// in some browsers.';
    if (canvasEl && canvasEl.nextSibling) host.insertBefore(div, canvasEl.nextSibling);
    else host.appendChild(div);
  }

  /* ------------------------------------------------------- 1. overtone chart */

  function sliderInt(id, fallback) {
    var s = el(id);
    if (!s) return fallback;
    var v = parseInt(s.value, 10);
    return isNaN(v) ? fallback : v;
  }

  function sliderFloat(id, fallback) {
    var s = el(id);
    if (!s) return fallback;
    var v = parseFloat(s.value);
    return isNaN(v) ? fallback : v;
  }

  function updateOvertoneLabels() {
    var nv = el('ov-n-val');
    if (nv) nv.textContent = String(sliderInt('ov-n', 7));
    var tv = el('ov-t0-val');
    if (tv) tv.textContent = String(Math.round(sliderFloat('ov-t0', 0))) + ' M';
  }

  function drawOvertone() {
    var canvas = el('overtone-canvas');
    if (!canvas || !DATA.waveform || !DATA.coeffs) return;
    var cols = colors();
    var s = setupCanvas(canvas, 360);
    if (!s) return;
    var ctx = s.ctx;

    var N = clamp(sliderInt('ov-n', 7), 0, 7);
    var t0 = clamp(sliderFloat('ov-t0', 0), -10, 40);

    var fitKeys = Object.keys(DATA.coeffs.coeffs).map(Number).sort(function (a, b) { return a - b; });
    var tFit = fitKeys[0];
    fitKeys.forEach(function (k) { if (Math.abs(k - t0) < Math.abs(tFit - t0)) tFit = k; });

    var coeffsFit = [], omegas = [];
    for (var n = 0; n <= 7; n++) {
      coeffsFit.push(DATA.coeffs.coeffs[String(tFit)][String(n)].map(Number));
      omegas.push(DATA.coeffs.omegas_total[String(n)].map(Number));
    }
    var rc = core();
    var coeffsProp = (rc && rc.propagateCoeffs)
      ? rc.propagateCoeffs(coeffsFit, omegas, tFit, t0)
      : localPropagate(coeffsFit, omegas, tFit, t0);
    var coeffsUse = coeffsProp.slice(0, N + 1);
    var omegasUse = omegas.slice(0, N + 1);

    // NR samples in the plot window [-10, 90] M.
    var wt = DATA.waveform.t, wre = DATA.waveform.h22_re, wim = DATA.waveform.h22_im;
    var ts = [], nrRe = [], nrIm = [];
    for (var i = 0; i < wt.length; i++) {
      if (wt[i] >= -10 && wt[i] <= 90) { ts.push(wt[i]); nrRe.push(wre[i]); nrIm.push(wim[i]); }
    }
    var model = (rc && rc.overtoneSum)
      ? rc.overtoneSum(ts, t0, coeffsUse, omegasUse)
      : localOvertoneSum(ts, t0, coeffsUse, omegasUse);
    var mRe = model.re, mIm = model.im;

    // Y-range: NR over the full [-10, 90] window plus the model over its
    // fit window [tFit, 90] only (see header comment: the model extrapolated
    // before its fit t0 diverges by many orders of magnitude).
    var ymin = Infinity, ymax = -Infinity;
    for (var j = 0; j < ts.length; j++) {
      ymin = Math.min(ymin, nrRe[j]);
      ymax = Math.max(ymax, nrRe[j]);
      if (ts[j] >= tFit) {
        ymin = Math.min(ymin, mRe[j]);
        ymax = Math.max(ymax, mRe[j]);
      }
    }
    var pad = (ymax - ymin) * 0.08 || 0.1;
    ymin -= pad; ymax += pad;

    var box = makeBox(s.w, s.h, { l: 58, r: 16, t: 46, b: 46 });
    var xFn = function (x) { return box.l + (x + 10) / 100 * box.w; };
    var yFn = function (y) { return box.t + (ymax - y) / (ymax - ymin) * box.h; };

    drawGrid(ctx, box, cols, linearTicks(-10, 90, s.w < 560 ? 5 : 10), linearTicks(ymin, ymax, 6),
             xFn, yFn, fmtTick, fmtTick);
    axisLabels(ctx, box, cols, 't - t_peak (M)', 'Re h22',
               'SXS:BBH:0305 (2,2) strain: NR vs overtone sum');
    drawLineLegend(ctx, box.l, 34, box.r, [
      { label: 'NR Re h22', color: cols.fg },
      { label: 'model (N=' + N + ')', color: cols.accent }
    ], cols);

    // t0 reference line.
    if (t0 >= -10 && t0 <= 90) {
      ctx.save();
      ctx.strokeStyle = cols.cyan;
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(xFn(t0), box.t); ctx.lineTo(xFn(t0), box.b); ctx.stroke();
      ctx.fillStyle = cols.cyan;
      ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = t0 > 60 ? 'right' : 'left';
      ctx.fillText('t0', xFn(t0) + (t0 > 60 ? -4 : 4), box.t + 12);
      ctx.restore();
    }

    function trace(ys, color, tMin) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      var started = false;
      for (var i2 = 0; i2 < ts.length; i2++) {
        if (ts[i2] < tMin) continue;
        var px = xFn(ts[i2]), py = yFn(ys[i2]);
        if (!started) { ctx.moveTo(px, py); started = true; }
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(box.l, box.t, box.w, box.h);
    ctx.clip();
    trace(nrRe, cols.fg, -Infinity);
    trace(mRe, cols.accent, tFit);
    ctx.restore();

    // Stats: propagated |C_n| ratios + mismatch over [t0, 90] (window start
    // clamped up to the fit t0 when the slider sits below it, since the
    // model is not extrapolated before its fit window — see header comment).
    var absC = coeffsProp.map(function (c) { return Math.hypot(c[0], c[1]); });
    var ratios = absC.slice(0, N + 1).map(function (v) {
      var r = v / absC[0];
      return r >= 1000 ? fmtSci(r) : fmtRatio(r);
    }).join(', ');
    var tStart = Math.max(t0, tFit);
    var segT = [], segNrR = [], segNrI = [], segMR = [], segMI = [];
    for (var k = 0; k < ts.length; k++) {
      if (ts[k] >= tStart && ts[k] <= 90) {
        segT.push(ts[k]); segNrR.push(nrRe[k]); segNrI.push(nrIm[k]);
        segMR.push(mRe[k]); segMI.push(mIm[k]);
      }
    }
    var mm = (rc && rc.mismatch)
      ? rc.mismatch(segNrR, segNrI, segMR, segMI, segT)
      : localMismatch(segNrR, segNrI, segMR, segMI, segT);
    var stats = el('ov-stats');
    if (stats) {
      stats.textContent =
        'N = ' + N + ' (n = 0..' + N + '), t₀ = ' + Math.round(t0) + ' M ' +
        '(fit coefficients at t₀ = ' + tFit + ' M, propagated to the slider t₀; ' +
        'the model curve itself is unchanged). ' +
        'Mismatch vs NR over [' + Math.round(tStart) + ', 90] M = ' + fmtSci(mm) +
        (tStart > t0 ? ' (window starts at the fit t₀; model not extrapolated earlier)' : '') + '. ' +
        '|Cₙ|/|C₀| at this t₀: ' + ratios + '.';
    }
  }

  /* ------------------------------------------------------- 2. mismatch chart */

  function drawMismatch() {
    var canvas = el('mismatch-canvas');
    if (!canvas || !DATA.mismatch) return;
    var cols = colors();
    var s = setupCanvas(canvas, 380);
    if (!s) return;
    var ctx = s.ctx;
    var t0s = DATA.mismatch.t0;
    var series = DATA.mismatch.series;

    var xmin = Math.min.apply(null, t0s), xmax = Math.max.apply(null, t0s);
    var minV = Infinity, maxV = -Infinity;
    for (var n = 0; n <= 7; n++) {
      series[String(n)].forEach(function (v) {
        if (v > 0) { minV = Math.min(minV, v); maxV = Math.max(maxV, v); }
      });
    }
    var eMin = Math.floor(Math.log10(minV));
    var eMax = Math.ceil(Math.log10(maxV));
    if (eMax <= eMin) eMax = eMin + 1;

    var top = s.w < 560 ? 58 : 42;
    var box = makeBox(s.w, s.h, { l: 62, r: 16, t: top, b: 46 });
    var xFn = function (x) { return box.l + (x - xmin) / (xmax - xmin) * box.w; };
    var yFn = function (v) {
      return box.t + (eMax - Math.log10(v)) / (eMax - eMin) * box.h;
    };
    mismatchGeom = { box: box, xmin: xmin, xmax: xmax };

    var yTicks = [];
    for (var e = eMin; e <= eMax; e++) yTicks.push(Math.pow(10, e));
    drawGrid(ctx, box, cols, linearTicks(xmin, xmax, s.w < 560 ? 5 : 9), yTicks,
             xFn, yFn, fmtTick, function (v) { return pow10Label(Math.round(Math.log10(v))); });
    axisLabels(ctx, box, cols, 't0 (M, relative to peak)', 'mismatch (log scale)',
               'Mismatch vs start time t0, by number of overtones N');

    // Turnover-regime shading (t0>+30M) + Giesler Fig.1 axis-end marker (+50M).
    ctx.save();
    var shadeX = xFn(Math.max(30, xmin));
    ctx.fillStyle = 'rgba(242,165,65,0.08)';
    ctx.fillRect(shadeX, box.t, box.r - shadeX, box.h);
    ctx.fillStyle = cols.muted;
    ctx.font = '10px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('turnover regime', box.r - 6, box.t + 12);
    if (xmax > 50) {
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = cols.muted;
      ctx.beginPath(); ctx.moveTo(xFn(50), box.t); ctx.lineTo(xFn(50), box.b); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillText('Giesler Fig.1 ends +50M', xFn(50) - 6, box.t + 26);
    }
    ctx.restore();

    var legendItems = [];
    for (var ln = 0; ln <= 7; ln++) legendItems.push({ label: 'N=' + ln, color: PALETTE[ln] });
    drawLineLegend(ctx, box.l, 32, box.r, legendItems, cols);

    for (var nn = 0; nn <= 7; nn++) {
      ctx.save();
      ctx.strokeStyle = PALETTE[nn];
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      var vals = series[String(nn)];
      for (var i = 0; i < t0s.length; i++) {
        if (!(vals[i] > 0)) continue;
        var px = xFn(t0s[i]), py = yFn(vals[i]);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Diagnostic overlays (docs/03c final plot spec): raw-with-memory dashed,
    // NR floors dotted, Giesler Fig.1 digitised dashed.
    function drawExtra(vals, style, width, dash) {
      if (!vals) return;
      ctx.save();
      ctx.beginPath(); ctx.rect(box.l, box.t, box.w, box.h); ctx.clip();
      ctx.strokeStyle = style;
      ctx.lineWidth = width || 1.2;
      if (dash) ctx.setLineDash(dash);
      ctx.beginPath();
      var started = false;
      for (var i2 = 0; i2 < t0s.length; i2++) {
        var v3 = vals[i2];
        if (!(v3 > 0)) { started = false; continue; }
        var px3 = xFn(t0s[i2]), py3 = yFn(v3);
        if (!started) { ctx.moveTo(px3, py3); started = true; } else ctx.lineTo(px3, py3);
      }
      ctx.stroke();
      ctx.restore();
    }
    drawExtra(DATA.mismatch.raw_N7, '#9fb2c8', 1.4, [6, 4]);
    drawExtra(DATA.mismatch.floor_resolution, 'rgba(86,180,233,0.7)', 1, [2, 3]);
    drawExtra(DATA.mismatch.floor_extraction, 'rgba(0,199,160,0.7)', 1, [2, 3]);
    drawExtra(DATA.mismatch.giesler_N7, 'rgba(230,237,247,0.55)', 1.2, [5, 4]);
    drawExtra(DATA.mismatch.giesler_N0, 'rgba(230,237,247,0.35)', 1.2, [5, 4]);
    // Minimum marker on the N=7 curve.
    (function () {
      var vals7 = series['7'], bi = -1, bv = Infinity;
      for (var j = 0; j < vals7.length; j++) {
        if (vals7[j] > 0 && vals7[j] < bv) { bv = vals7[j]; bi = j; }
      }
      if (bi >= 0) {
        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(xFn(t0s[bi]), yFn(bv), 4.5, 0, 2 * Math.PI);
        ctx.stroke();
        ctx.restore();
      }
    })();

    var readout = el('mismatch-readout');
    if (hoverMismatchIdx >= 0 && hoverMismatchIdx < t0s.length) {
      var hx = xFn(t0s[hoverMismatchIdx]);
      ctx.save();
      ctx.strokeStyle = cols.fg;
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(hx, box.t); ctx.lineTo(hx, box.b); ctx.stroke();
      ctx.setLineDash([]);
      var lines = [{ text: 't0 = ' + fmtTick(t0s[hoverMismatchIdx]) + ' M', color: cols.fg }];
      for (var m2 = 0; m2 <= 7; m2++) {
        var v2 = series[String(m2)][hoverMismatchIdx];
        lines.push({ text: 'N=' + m2 + ':  ' + fmtSci(v2), color: PALETTE[m2] });
        if (v2 > 0) {
          ctx.fillStyle = PALETTE[m2];
          ctx.beginPath(); ctx.arc(hx, yFn(v2), 3.5, 0, 2 * Math.PI); ctx.fill();
        }
      }
      ctx.restore();
      var pw = Math.min(176, box.w * 0.6);
      var px2 = hx + 10 + pw <= box.r ? hx + 10 : hx - pw - 10;
      drawPanel(ctx, clamp(px2, box.l + 2, box.r - pw - 2), box.t + 6, pw, lines, cols);
      if (readout) {
        readout.textContent = lines.map(function (l) { return l.text; }).join('  ·  ');
      }
    } else if (readout) {
      readout.textContent = '';
    }
  }

  function bindMismatchHover() {
    var canvas = el('mismatch-canvas');
    if (!canvas) return;
    function onMove(ev) {
      if (!DATA.mismatch || !mismatchGeom) return;
      var rect = canvas.getBoundingClientRect();
      if (!rect.width) return;
      var x = ((ev.clientX !== undefined ? ev.clientX : (ev.touches && ev.touches[0] ? ev.touches[0].clientX : 0)) - rect.left);
      var g = mismatchGeom;
      var frac = clamp((x - g.box.l) / g.box.w, 0, 1);
      var xv = g.xmin + frac * (g.xmax - g.xmin);
      var t0s = DATA.mismatch.t0;
      var best = 0;
      for (var i = 1; i < t0s.length; i++) {
        if (Math.abs(t0s[i] - xv) < Math.abs(t0s[best] - xv)) best = i;
      }
      if (best !== hoverMismatchIdx) {
        hoverMismatchIdx = best;
        drawMismatch();
      }
    }
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('mousemove', onMove);
    canvas.addEventListener('pointerleave', function () {
      if (hoverMismatchIdx !== -1) { hoverMismatchIdx = -1; drawMismatch(); }
    });
    canvas.addEventListener('mouseleave', function () {
      if (hoverMismatchIdx !== -1) { hoverMismatchIdx = -1; drawMismatch(); }
    });
  }

  /* ------------------------------------------------------------ 3. QNM chart */

  function interpOmega(pairs, grid, a) {
    if (a <= grid[0]) return [pairs[0][0], pairs[0][1]];
    if (a >= grid[grid.length - 1]) {
      var last = pairs[pairs.length - 1];
      return [last[0], last[1]];
    }
    for (var i = 0; i < grid.length - 1; i++) {
      if (a >= grid[i] && a <= grid[i + 1]) {
        var f = (a - grid[i]) / (grid[i + 1] - grid[i]);
        return [pairs[i][0] * (1 - f) + pairs[i + 1][0] * f,
                pairs[i][1] * (1 - f) + pairs[i + 1][1] * f];
      }
    }
    return [pairs[0][0], pairs[0][1]];
  }

  function drawQnm() {
    var canvas = el('qnm-canvas');
    if (!canvas || !DATA.qnm_spectrum) return;
    var cols = colors();
    var s = setupCanvas(canvas, 420);
    if (!s) return;
    var ctx = s.ctx;
    var grid = DATA.qnm_spectrum.a;
    var omega = DATA.qnm_spectrum.omega;
    var spin = clamp(sliderFloat('qnm-spin', 0.692085), 0, 0.95);
    var spinVal = el('qnm-spin-val');
    if (spinVal) spinVal.textContent = spin.toFixed(3);

    var reMin = Infinity, reMax = -Infinity, imMin = Infinity, imMax = -Infinity;
    for (var n = 0; n <= 7; n++) {
      omega[String(n)].forEach(function (p) {
        reMin = Math.min(reMin, p[0]); reMax = Math.max(reMax, p[0]);
        imMin = Math.min(imMin, p[1]); imMax = Math.max(imMax, p[1]);
      });
    }
    var rePad = (reMax - reMin) * 0.07 || 0.1;
    var imRange0 = (imMax - imMin) || 1;
    reMin -= rePad; reMax += rePad;
    imMin -= imRange0 * 0.07;
    imMax = Math.max(imMax, 0) + imRange0 * 0.14; // headroom above Im=0

    var box = makeBox(s.w, s.h, { l: 58, r: 16, t: 46, b: 46 });
    var xFn = function (x) { return box.l + (x - reMin) / (reMax - reMin) * box.w; };
    var yFn = function (y) { return box.t + (imMax - y) / (imMax - imMin) * box.h; };

    drawGrid(ctx, box, cols, linearTicks(reMin, reMax, s.w < 560 ? 5 : 8), linearTicks(imMin, imMax, s.w < 560 ? 5 : 8),
             xFn, yFn, fmtTick, fmtTick);
    axisLabels(ctx, box, cols, 'Re (M_f omega)', 'Im (M_f omega)',
               'QNM frequencies (l=m=2, s=-2): damping downward, Im omega < 0');

    // Im = 0 axis, emphasised.
    ctx.save();
    ctx.strokeStyle = cols.axis;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(box.l, yFn(0)); ctx.lineTo(box.r, yFn(0)); ctx.stroke();
    ctx.fillStyle = cols.muted;
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('Im omega = 0', box.r - 6, yFn(0) - 6);
    ctx.restore();

    // Faint trails across the spin grid.
    for (var tn = 0; tn <= 7; tn++) {
      ctx.save();
      ctx.strokeStyle = withAlpha(PALETTE[tn], 0.35);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      omega[String(tn)].forEach(function (p, i) {
        var px = xFn(p[0]), py = yFn(p[1]);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.restore();
    }

    // Points at the chosen spin; radius grows with sqrt(tau_n), tau_n = -1/Im.
    var omega220 = null;
    for (var pn = 0; pn <= 7; pn++) {
      var w = interpOmega(omega[String(pn)], grid, spin);
      if (pn === 0) omega220 = w;
      var tau = w[1] < 0 ? -1 / w[1] : Infinity;
      var r = isFinite(tau) ? clamp(3 * Math.sqrt(tau), 4, 12) : 6;
      var px3 = xFn(w[0]), py3 = yFn(w[1]);
      ctx.save();
      ctx.fillStyle = PALETTE[pn];
      ctx.strokeStyle = '#0a1120';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(px3, py3, r, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      ctx.fillStyle = cols.fg;
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = px3 > box.r - 52 ? 'right' : 'left';
      ctx.fillText('n=' + pn, px3 + (px3 > box.r - 52 ? -r - 4 : r + 4), py3 - r - 2);
      ctx.restore();
    }

    if (omega220) {
      var tau0 = omega220[1] < 0 ? -1 / omega220[1] : NaN;
      var sign = omega220[1] >= 0 ? '+' : '-';
      var lines = [
        { text: 'a = ' + spin.toFixed(3), color: cols.fg },
        { text: 'omega_220 (M_f=1) = ' + omega220[0].toFixed(6) + ' ' + sign + ' ' +
                Math.abs(omega220[1]).toFixed(6) + 'i', color: cols.fg },
        { text: 'tau_220 = ' + (isNaN(tau0) ? '—' : tau0.toFixed(2) + ' M_f'), color: cols.fg },
        { text: 'marker radius ~ sqrt(tau_n); tau_n = -1/Im(omega_n)', color: cols.muted }
      ];
      if (s.w < 560) lines.pop();
      ctx.save();
      ctx.font = '11px system-ui, sans-serif';
      var need2 = 18;
      lines.forEach(function (ln) { need2 = Math.max(need2, ctx.measureText(ln.text).width + 18); });
      ctx.restore();
      var pw2 = clamp(Math.min(need2, Math.max(170, box.w * 0.55)), 170, Math.max(170, box.w - 16));
      drawPanel(ctx, box.l + 8, box.b - (lines.length * 15 + 12) - 8, pw2, lines, cols);
    }
  }

  /* ------------------------------------------------------ 4. factorization */

  function makeEl(tag, cssText, text) {
    var e = document.createElement(tag);
    if (cssText) e.style.cssText = cssText;
    if (text !== null && text !== undefined) e.textContent = text;
    return e;
  }

  function renderFactorBars() {
    var host = el('factor-bars');
    if (!host || !DATA.factorization) return;
    var cols = colors();
    var d = DATA.factorization;
    host.innerHTML = '';
    host.style.color = cols.fg;

    var all = d.C_ratio.concat(d.E_ratio, d.T_ratio);
    var logMin = Math.floor(Math.log10(Math.min.apply(null, all)));
    var logMax = Math.ceil(Math.log10(Math.max.apply(null, all)));
    if (logMax <= logMin) logMax = logMin + 1;

    host.appendChild(makeEl('p',
      'margin:0 0 8px;font-size:13px;color:' + cols.muted + ';',
      'Ratios at t0 = 0, a = 0.6921 (log scale): C_n/C_0 from the BBH:0305 fit, ' +
      'E_n/E_0 from Oshita (2021) Table IV QNEF ratios, T_n = C_n/E_n.'));

    var legend = makeEl('div', 'display:flex;flex-wrap:wrap;gap:6px 18px;margin:0 0 10px;font-size:12px;');
    [['C ratio', cols.accent], ['E ratio', cols.cyan], ['T = C/E', '#3fb27f']].forEach(function (it) {
      var item = makeEl('span', 'display:inline-flex;align-items:center;gap:6px;');
      item.appendChild(makeEl('span',
        'display:inline-block;width:14px;height:10px;background:' + it[1] + ';border-radius:2px;'));
      item.appendChild(makeEl('span', '', it[0]));
      legend.appendChild(item);
    });
    host.appendChild(legend);

    var wrap = makeEl('div', 'position:relative;margin-left:38px;');
    var plot = makeEl('div', 'position:relative;height:280px;border-bottom:1px solid ' + cols.axis + ';');
    for (var e2 = logMin; e2 <= logMax; e2++) {
      var frac = (e2 - logMin) / (logMax - logMin);
      var gl = makeEl('div',
        'position:absolute;left:0;right:0;top:' + ((1 - frac) * 100) + '%;' +
        'border-top:1px solid ' + cols.grid + ';');
      gl.appendChild(makeEl('span',
        'position:absolute;left:-38px;top:-7px;width:32px;text-align:right;' +
        'font-size:11px;color:' + cols.muted + ';', pow10Label(e2)));
      plot.appendChild(gl);
    }
    var groups = makeEl('div',
      'position:absolute;inset:0;display:flex;align-items:flex-end;justify-content:space-around;');
    var seriesDef = [
      { key: 'C_ratio', color: cols.accent, label: 'C' },
      { key: 'E_ratio', color: cols.cyan, label: 'E' },
      { key: 'T_ratio', color: '#3fb27f', label: 'T' }
    ];
    d.n.forEach(function (n) {
      var idx = d.n.indexOf(n);
      var group = makeEl('div', 'display:flex;align-items:flex-end;gap:3px;height:100%;flex:1 1 0;min-width:0;justify-content:center;max-width:96px;');
      seriesDef.forEach(function (sd) {
        var v = d[sd.key][idx];
        var pct = clamp((Math.log10(v) - logMin) / (logMax - logMin) * 100, 0, 100);
        var bw = makeEl('div',
          'flex:1 1 0;min-width:5px;height:100%;display:flex;align-items:flex-end;', '');
        var bar = makeEl('div',
          'width:100%;height:' + pct + '%;min-height:2px;background:' + sd.color + ';border-radius:2px 2px 0 0;');
        bar.title = sd.label + ' ratio (n=' + n + ') = ' + v;
        bw.appendChild(bar);
        group.appendChild(bw);
      });
      groups.appendChild(group);
    });
    plot.appendChild(groups);
    wrap.appendChild(plot);

    var labels = makeEl('div',
      'display:flex;justify-content:space-around;margin-top:4px;font-size:12px;color:' + cols.fg + ';');
    d.n.forEach(function (n) {
      labels.appendChild(makeEl('span', 'flex:1 1 0;min-width:0;text-align:center;', 'n=' + n));
    });
    wrap.appendChild(labels);
    host.appendChild(wrap);

    // Numeric values as visible, accessible text.
    host.appendChild(makeEl('p', 'margin:14px 0 6px;font-size:13px;', 'Values:'));
    var table = makeEl('table',
      'border-collapse:collapse;font-size:12px;color:' + cols.fg + ';width:100%;max-width:520px;');
    var caption = makeEl('caption',
      'text-align:left;font-size:12px;color:' + cols.muted + ';padding-bottom:6px;',
      'Amplitude ratios, n = 0 normalised');
    table.appendChild(caption);
    var thead = makeEl('thead');
    var hrow = makeEl('tr');
    ['n', 'C ratio', 'E ratio', 'T = C/E'].forEach(function (h) {
      var th = makeEl('th',
        'border:1px solid ' + cols.grid + ';padding:4px 8px;text-align:right;', h);
      th.scope = 'col';
      hrow.appendChild(th);
    });
    thead.appendChild(hrow);
    table.appendChild(thead);
    var tbody = makeEl('tbody');
    d.n.forEach(function (n) {
      var idx = d.n.indexOf(n);
      var row = makeEl('tr');
      [String(n), fmtRatio(d.C_ratio[idx]), fmtRatio(d.E_ratio[idx]),
       fmtRatio(d.T_ratio[idx])].forEach(function (cell, ci) {
        var cellEl = makeEl(ci === 0 ? 'th' : 'td',
          'border:1px solid ' + cols.grid + ';padding:4px 8px;text-align:right;', cell);
        if (ci === 0) cellEl.scope = 'row';
        row.appendChild(cellEl);
      });
      tbody.appendChild(row);
    });
    table.appendChild(tbody);
    var tableWrap = makeEl('div', 'overflow-x:auto;');
    tableWrap.appendChild(table);
    host.appendChild(tableWrap);
  }

  /* ------------------------------------------------------------------ init */

  function redrawAll() {
    drawOvertone();
    drawMismatch();
    drawQnm();
  }

  /* Tabs integration (minimal hook, added for the research-field tabs):
   * js/tabs.js dispatches window 'rd-tab-change' AFTER the newly selected
   * panel becomes visible (canvases in hidden panels have 0 size), and
   * also calls window.RingdownCharts.redrawAll() directly. Redrawing here
   * on the event (deferred one tick so layout has settled) keeps the
   * three charts correctly sized after any tab switch. redrawAll is
   * idempotent, so a double invocation is harmless. */
  if (typeof window !== 'undefined') {
    window.RingdownCharts = { redrawAll: redrawAll };
    window.addEventListener('rd-tab-change', function () {
      setTimeout(redrawAll, 0);
    });
  }

  function loadJson(key) {
    return fetch(FILES[key]).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status + ' for ' + FILES[key]);
      return res.json();
    }).then(function (data) {
      DATA[key] = data;
      return { key: key, ok: true };
    }).catch(function (err) {
      return { key: key, ok: false, err: err };
    });
  }

  var resizeTimer = null;
  function scheduleRedraw() {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(redrawAll, 60);
  }

  function init() {
    // Slider labels + wiring (safe even before data arrives).
    updateOvertoneLabels();
    var spinVal = el('qnm-spin-val');
    if (spinVal) spinVal.textContent = sliderFloat('qnm-spin', 0.692085).toFixed(6);

    var ovN = el('ov-n'), ovT0 = el('ov-t0'), qnmSpin = el('qnm-spin'), qnmSpinReset = el('qnm-spin-reset');
    if (ovN) ovN.addEventListener('input', function () { updateOvertoneLabels(); drawOvertone(); });
    if (ovT0) ovT0.addEventListener('input', function () { updateOvertoneLabels(); drawOvertone(); });
    if (qnmSpin) qnmSpin.addEventListener('input', drawQnm);
    if (qnmSpinReset && qnmSpin) {
      qnmSpinReset.addEventListener('click', function () {
        qnmSpin.value = '0.692085';
        if (spinVal) spinVal.textContent = '0.692085';
        drawQnm();
      });
    }

    bindMismatchHover();

    window.addEventListener('resize', scheduleRedraw);
    if (typeof ResizeObserver !== 'undefined') {
      var ro = new ResizeObserver(function () { scheduleRedraw(); });
      ['overtone-canvas', 'mismatch-canvas', 'qnm-canvas'].forEach(function (id) {
        var c = el(id);
        if (c) ro.observe(c);
      });
    }

    var keys = Object.keys(FILES);
    Promise.all(keys.map(loadJson)).then(function (results) {
      var failed = {};
      results.forEach(function (r) {
        if (!r.ok) {
          failed[r.key] = r.err;
          if (typeof console !== 'undefined' && console.warn) {
            console.warn('charts.js: failed to load ' + FILES[r.key], r.err);
          }
        }
      });
      if (failed.waveform || failed.coeffs) {
        showError(el('overtone-canvas'), el('overtone-canvas'),
                  FILES[failed.waveform ? 'waveform' : 'coeffs']);
      }
      if (failed.mismatch) showError(el('mismatch-canvas'), el('mismatch-canvas'), FILES.mismatch);
      if (failed.qnm_spectrum) showError(el('qnm-canvas'), el('qnm-canvas'), FILES.qnm_spectrum);
      if (failed.factorization) showError(el('factor-bars'), null, FILES.factorization);

      redrawAll();
      renderFactorBars();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
