/*
 * tabcharts.js — charts for the tabbed site (v2 panels).
 *
 * Self-contained canvas-2D module (no external libraries), mirroring the
 * palette / axis / DPR conventions of js/charts.js. Fetches the tab data
 * files (data/lo_comparison.json, data/fn_coeffs.json,
 * data/quadratic.json, data/photon_orbit.json, data/mixing.json,
 * data/surrogate_pacilio.json, data/qnm_spectrum.json,
 * data/horizons.json, data/chirp_track.json,
 * data/more_papers.json (stage-05 paper reproductions) — paths relative to the
 * page, with a ../data/ fallback for pages below the root) and draws,
 * when the canvases exist:
 *   #lo-canvas, #fn-canvas          (excitation tab)
 *   #quadratic-canvas               (nonlinear tab)
 *   #horizons-canvas                (horizons tab)
 *   #chirp-canvas                   (binary tab)
 *   #photon-canvas                  (shadows tab)
 *   #mixing-canvas                  (foundations tab)
 *   #surrogate-canvas               (surrogates tab)
 *   #detector-canvas                (detector tab, slider #gw-mass)
 *   #mitman44-canvas                (nonlinear tab, data/more_papers.json)
 *   #dhani-mirror-canvas, #dhani-mixing-canvas, #bms-cce-canvas
 *                                   (foundations tab, more_papers.json)
 *   #gao-greedy-canvas              (ringdown tab, more_papers.json)
 *   #baibhav-bias-canvas            (detector tab, more_papers.json)
 *
 * Charts are lazy-drawn: hidden canvases (display:none panels) have zero
 * size and are skipped. Drawing happens on first tab activation
 * ('rd-tab-change', dispatched after the panel becomes visible), on
 * load if a canvas is already visible, on debounced window resize
 * (visible canvases only), and via window.RingdownTabCharts.redrawAll()
 * / .drawAll(). A failed fetch draws a short error message on the
 * canvas instead of the chart. Missing canvases are no-ops.
 */
(function () {
  'use strict';

  var DATA = {};
  var LOADERR = {};
  var FILES = {
    lo: 'data/lo_comparison.json',
    fn: 'data/fn_coeffs.json',
    quadratic: 'data/quadratic.json',
    photon: 'data/photon_orbit.json',
    mixing: 'data/mixing.json',
    surrogate: 'data/surrogate_pacilio.json',
    qnm: 'data/qnm_spectrum.json',
    horizons: 'data/horizons.json',
    chirp: 'data/chirp_track.json',
    morepapers: 'data/more_papers.json'
  };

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

  // All colours come from CSS custom properties on :root, read fresh at
  // draw time (so a theme swap + redraw recolours the charts). Fallbacks
  // are dark-on-light (cream paper theme) if a variable is undefined:
  //   --ink --muted --accent --accent-2 --sky --green --gold --plum
  //   --grid --axis
  function colors() {
    return {
      fg: cssVar(['--ink'], '#292420'),
      muted: cssVar(['--muted'], '#756a5a'),
      accent: cssVar(['--accent'], '#b3502e'),
      accent2: cssVar(['--accent-2'], '#c75b39'),
      sky: cssVar(['--sky'], '#4f6d8f'),
      green: cssVar(['--green'], '#3f7a5e'),
      gold: cssVar(['--gold'], '#a97b1f'),
      plum: cssVar(['--plum'], '#7d4a68'),
      grid: cssVar(['--grid'], 'rgba(41, 36, 32, 0.14)'),
      axis: cssVar(['--axis'], 'rgba(41, 36, 32, 0.35)')
    };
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

  var SUP = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
              '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  function supExp(e) {
    return String(e).split('').map(function (c) { return SUP[c] || c; }).join('');
  }
  function pow10Label(e) { return '10' + supExp(e); }

  // Short scientific notation, e.g. 7.0×10⁻¹⁸.
  function fmtSciSup(v) {
    if (v === 0) return '0';
    var e = Math.floor(Math.log10(Math.abs(v)));
    var m = v / Math.pow(10, e);
    return m.toPrecision(2) + '×10' + supExp(e);
  }

  // Linear interpolation of a scalar series ys(xs) at x (markers/readouts).
  function interpScalar(xs, ys, x) {
    if (!xs.length) return NaN;
    if (x <= xs[0]) return ys[0];
    var last = xs.length - 1;
    if (x >= xs[last]) return ys[last];
    for (var i = 0; i < last; i++) {
      if (x >= xs[i] && x <= xs[i + 1]) {
        var f = (x - xs[i]) / (xs[i + 1] - xs[i]);
        return ys[i] * (1 - f) + ys[i + 1] * f;
      }
    }
    return ys[last];
  }

  function interpOmega(pairs, grid, a) {
    if (a <= grid[0]) return [pairs[0][0], pairs[0][1]];
    var last = pairs[pairs.length - 1];
    if (a >= grid[grid.length - 1]) return [last[0], last[1]];
    for (var i = 0; i < grid.length - 1; i++) {
      if (a >= grid[i] && a <= grid[i + 1]) {
        var f = (a - grid[i]) / (grid[i + 1] - grid[i]);
        return [pairs[i][0] * (1 - f) + pairs[i + 1][0] * f,
                pairs[i][1] * (1 - f) + pairs[i + 1][1] * f];
      }
    }
    return [pairs[0][0], pairs[0][1]];
  }

  /* ---------------------------------------------------------- canvas setup */

  function setupCanvas(canvas) {
    if (!canvas) return null;
    var rect = canvas.getBoundingClientRect();
    var w = rect.width || canvas.clientWidth || 0;
    var h = rect.height || canvas.clientHeight || 0;
    if (w < 10 || h < 10) return null; // hidden panel: draw later, on activation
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
    yTicks.forEach(function (v) { ctx.fillText(yFmt(v), box.l - 8, yFn(v) + 4); });
    ctx.textAlign = 'center';
    xTicks.forEach(function (v) { ctx.fillText(xFmt(v), xFn(v), box.b + 18); });
    ctx.strokeStyle = cols.axis;
    ctx.strokeRect(box.l + 0.5, box.t + 0.5, box.w - 1, box.h - 1);
    ctx.restore();
  }

  function drawTitle(ctx, box, cols, title) {
    ctx.save();
    ctx.fillStyle = cols.fg;
    ctx.textAlign = 'left';
    ctx.font = '13px system-ui, sans-serif';
    if (ctx.measureText(title).width > box.w) ctx.font = '11px system-ui, sans-serif';
    if (ctx.measureText(title).width > box.w) ctx.font = '10px system-ui, sans-serif';
    ctx.fillText(title, box.l, 16);
    ctx.restore();
  }

  function axisLabels(ctx, box, cols, xLabel, yLabel) {
    ctx.save();
    ctx.fillStyle = cols.fg;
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

  function legendItemWidth(ctx, it) {
    return 26 + ctx.measureText(it.label).width + 10;
  }

  function legendRows(ctx, startX, maxX, items) {
    ctx.save();
    ctx.font = '11px system-ui, sans-serif';
    var x = startX, rows = 1;
    items.forEach(function (it) {
      var wItem = legendItemWidth(ctx, it);
      if (x + wItem > maxX && x > startX) { rows++; x = startX; }
      x += wItem;
    });
    ctx.restore();
    return rows;
  }

  function drawLineLegend(ctx, startX, startY, maxX, items, cols) {
    ctx.save();
    ctx.font = '11px system-ui, sans-serif';
    var x = startX, y = startY;
    items.forEach(function (it) {
      var wItem = legendItemWidth(ctx, it);
      if (x + wItem > maxX && x > startX) { x = startX; y += 15; }
      ctx.save();
      if (it.dash) ctx.setLineDash(it.dash);
      ctx.strokeStyle = it.color;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x + 20, y - 4); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = cols.fg;
      ctx.textAlign = 'left';
      ctx.fillText(it.label, x + 24, y);
      x += wItem;
    });
    ctx.restore();
  }

  function panelWidth(ctx, lines) {
    ctx.save();
    ctx.font = '11px system-ui, sans-serif';
    var w = 0;
    lines.forEach(function (ln) { w = Math.max(w, ctx.measureText(ln.text).width); });
    ctx.restore();
    return w + 18;
  }

  // Annotation text block. Transparent background by design (light paper
  // theme): nothing is filled/stroked behind the text, the card shows
  // through. Callers place it in empty plot areas.
  function drawPanel(ctx, x, y, width, lines, cols) {
    var lh = 15;
    var hgt = lines.length * lh + 12;
    ctx.save();
    // Shrink panel text if a capped panel width would otherwise overflow.
    ctx.font = '11px system-ui, sans-serif';
    var maxTextW = 0;
    lines.forEach(function (ln) { maxTextW = Math.max(maxTextW, ctx.measureText(ln.text).width); });
    if (maxTextW > width - 18) {
      ctx.font = Math.max(7.5, 11 * (width - 18) / maxTextW) + 'px system-ui, sans-serif';
    }
    ctx.textAlign = 'left';
    lines.forEach(function (ln, i) {
      ctx.fillStyle = ln.color || cols.fg;
      ctx.fillText(ln.text, x + 9, y + 16 + i * lh);
    });
    ctx.restore();
    return hgt;
  }

  function starPath(ctx, cx, cy, rOuter, rInner) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var ang = -Math.PI / 2 + i * Math.PI / 5;
      var r = (i % 2 === 0) ? rOuter : rInner;
      var px = cx + r * Math.cos(ang), py = cy + r * Math.sin(ang);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawCanvasMessage(canvas, title, lines, tone) {
    var s = setupCanvas(canvas);
    if (!s) return;
    var cols = colors();
    var ctx = s.ctx;
    var box = makeBox(s.w, s.h, { l: 64, r: 16, t: 46, b: 46 });
    drawTitle(ctx, box, cols, title);
    ctx.save();
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = tone === 'error' ? cols.accent : cols.muted;
    ctx.fillRect(box.l, 40, Math.min(280, box.w), 1);
    lines.forEach(function (ln, i) {
      ctx.fillStyle = i === 0 && tone === 'error' ? cols.accent : cols.muted;
      ctx.fillText(ln, box.l, 60 + i * 18);
    });
    ctx.restore();
  }

  function drawError(canvas, fileLabel, title) {
    drawCanvasMessage(canvas, title, [
      'Chart data could not be loaded (' + fileLabel + ').',
      'Serve this site over HTTP — fetch() of JSON can',
      'fail from file:// in some browsers.'
    ], 'error');
  }

  function drawLoading(canvas, title) {
    drawCanvasMessage(canvas, title, ['Loading chart data…'], 'loading');
  }

  /* ------------------------------------------------- generic XY plot helper
   * cfg: {dataKey, title, xLabel, yLabel, xMin, xMax, xTicks, xFmt,
   *       xLog?, yLog?, yMin, yMax, yTicks, yFmt,
   *       series:[{xs, ys, color, dash?, width?, markers?, markerR?, label}],
   *       vlines?:[{x, color, label}], hlines?:[{y, color, label}],
   *       annotate?(ctx, box, xFn, yFn, cols, size)}
   * Points outside the axis range (or <= 0 on a log axis, or below a log
   * floor) break the line instead of being clamped. */

  function drawXY(canvasId, cfg) {
    var canvas = el(canvasId);
    if (!canvas) return;
    if (!DATA[cfg.dataKey]) {
      if (LOADERR[cfg.dataKey]) drawError(canvas, FILES[cfg.dataKey], cfg.title);
      else drawLoading(canvas, cfg.title);
      return;
    }
    var cols = colors();
    var s = setupCanvas(canvas);
    if (!s) return;
    var ctx = s.ctx;

    var items = [];
    cfg.series.forEach(function (sr) {
      if (sr.label) items.push({ label: sr.label, color: sr.color, dash: sr.dash });
    });
    var mL = s.w < 560 ? 56 : 64;
    var rows = items.length ? legendRows(ctx, mL, s.w - 16, items) : 0;
    var mT = 46 + Math.max(0, rows - 1) * 15 + (rows ? 0 : 6);
    var box = makeBox(s.w, s.h, { l: mL, r: 16, t: mT, b: 50 });

    var xLogLo = cfg.xLog ? Math.log10(cfg.xMin) : 0;
    var xLogHi = cfg.xLog ? Math.log10(cfg.xMax) : 0;
    var yLogLo = cfg.yLog ? Math.log10(cfg.yMin) : 0;
    var yLogHi = cfg.yLog ? Math.log10(cfg.yMax) : 0;
    function xFn(x) {
      if (cfg.xLog) return box.l + (Math.log10(x) - xLogLo) / (xLogHi - xLogLo) * box.w;
      return box.l + (x - cfg.xMin) / (cfg.xMax - cfg.xMin) * box.w;
    }
    function yFn(y) {
      if (cfg.yLog) return box.t + (yLogHi - Math.log10(y)) / (yLogHi - yLogLo) * box.h;
      return box.t + (cfg.yMax - y) / (cfg.yMax - cfg.yMin) * box.h;
    }
    function inRange(x, y) {
      // y > 0 is only required on a log axis; linear axes may carry
      // negative values (e.g. the Baibhav frequency-bias chart).
      return isFinite(x) && isFinite(y) && x >= cfg.xMin && x <= cfg.xMax &&
             y >= cfg.yMin && y <= cfg.yMax && (!cfg.yLog || y > 0);
    }

    drawGrid(ctx, box, cols, cfg.xTicks, cfg.yTicks, xFn, yFn,
             cfg.xFmt || fmtTick, cfg.yFmt || fmtTick);
    drawTitle(ctx, box, cols,
              (s.w < 560 && cfg.titleShort) ? cfg.titleShort : cfg.title);
    axisLabels(ctx, box, cols, cfg.xLabel, cfg.yLabel);
    if (items.length) drawLineLegend(ctx, mL, 34, box.r, items, cols);

    if (cfg.vlines) {
      cfg.vlines.forEach(function (vl) {
        ctx.save();
        ctx.strokeStyle = vl.color || cols.muted;
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(xFn(vl.x), box.t); ctx.lineTo(xFn(vl.x), box.b);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = vl.color || cols.muted;
        ctx.font = '11px system-ui, sans-serif';
        if (xFn(vl.x) > box.r - 96) {
          ctx.textAlign = 'right';
          ctx.fillText(vl.label, xFn(vl.x) - 5, box.t + 12);
        } else {
          ctx.textAlign = 'left';
          ctx.fillText(vl.label, xFn(vl.x) + 5, box.t + 12);
        }
        ctx.restore();
      });
    }

    if (cfg.hlines) {
      cfg.hlines.forEach(function (hl) {
        ctx.save();
        ctx.strokeStyle = hl.color || cols.muted;
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(box.l, yFn(hl.y)); ctx.lineTo(box.r, yFn(hl.y));
        ctx.stroke();
        ctx.setLineDash([]);
        if (hl.label) {
          ctx.fillStyle = hl.color || cols.muted;
          ctx.font = '11px system-ui, sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText(hl.label, box.r - 5, yFn(hl.y) - 5);
        }
        ctx.restore();
      });
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(box.l, box.t, box.w, box.h);
    ctx.clip();
    cfg.series.forEach(function (sr) {
      ctx.save();
      ctx.strokeStyle = sr.color;
      ctx.lineWidth = sr.width || 2;
      if (sr.dash) ctx.setLineDash(sr.dash);
      ctx.beginPath();
      var started = false;
      for (var i = 0; i < sr.xs.length; i++) {
        var x = sr.xs[i], y = sr.ys[i];
        if (!inRange(x, y)) { started = false; continue; }
        var px = xFn(x), py = yFn(y);
        if (!started) { ctx.moveTo(px, py); started = true; }
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
      if (sr.markers) {
        ctx.save();
        for (var j = 0; j < sr.xs.length; j++) {
          if (!inRange(sr.xs[j], sr.ys[j])) continue;
          ctx.fillStyle = sr.color;
          ctx.strokeStyle = cols.fg;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(xFn(sr.xs[j]), yFn(sr.ys[j]), sr.markerR || 3, 0, 2 * Math.PI);
          ctx.fill(); ctx.stroke();
        }
        ctx.restore();
      }
    });
    ctx.restore();

    if (cfg.annotate) cfg.annotate(ctx, box, xFn, yFn, cols, s);
  }

  function logTicks(eMin, eMax) {
    var out = [];
    for (var e = eMin; e <= eMax; e++) out.push(Math.pow(10, e));
    return out;
  }
  function logFmt(v) { return pow10Label(Math.round(Math.log10(v))); }

  /* ------------------------------------------------------- 1. Lo comparison */

  function drawLo() {
    var d = DATA.lo;
    if (!d) { drawXY('lo-canvas', { dataKey: 'lo', title: 'Lo et al. B_Teuk vs our E^(ZB) (a=0.6921)' }); return; }
    var cols = colors();
    var ratio = d.ratio_BTeuk_EZB || d.ratio || [];
    var r0 = ratio.length ? ratio[0] : NaN;
    var rN = ratio.length ? ratio[ratio.length - 1] : NaN;
    drawXY('lo-canvas', {
      dataKey: 'lo',
      title: 'Lo et al. B_Teuk vs our E^(ZB) (a=0.6921)',
      xLabel: 'overtone n',
      yLabel: '|excitation factor| (log scale)',
      xMin: -0.4, xMax: 7.4,
      xTicks: [0, 1, 2, 3, 4, 5, 6, 7],
      yLog: true, yMin: Math.pow(10, -2.3), yMax: Math.pow(10, 2.6),
      yTicks: logTicks(-2, 2), yFmt: logFmt,
      series: [
        { xs: d.n, ys: d.BTeuk_abs, color: cols.accent, width: 2, markers: true,
          label: '|B_Teuk|' },
        { xs: d.n, ys: d.EZB_abs, color: cols.sky, width: 2, markers: true,
          label: '|E_ZB|' },
        { xs: d.n, ys: d.BSN_abs, color: cols.green, width: 1.4, dash: [5, 4],
          markers: true, markerR: 2.4, label: '|B_SN|' }
      ],
      annotate: function (ctx, box, xFn, yFn, c) {
        var lines = [
          { text: '|B_Teuk|/|E_ZB|: ' + r0.toFixed(3) + ' → ' + rN.toFixed(3) +
                   ' (n=0→7)', color: c.fg },
          { text: 'E_ZB larger by ~17–33×, growing with n', color: c.muted }
        ];
        drawPanel(ctx, box.l + 8, box.t + 8,
                  Math.min(panelWidth(ctx, lines), box.w - 16), lines, c);
      }
    });
  }

  /* ------------------------------------------------------------ 2. MST f_n */

  function drawFn() {
    var d = DATA.fn;
    if (!d) { drawXY('fn-canvas', { dataKey: 'fn', title: 'MST expansion coefficients |f_n| (a=0.6921, ω220)' }); return; }
    var cols = colors();
    var i0 = d.n.indexOf(0);
    var f0 = i0 >= 0 ? d.abs_f[i0] : NaN;
    drawXY('fn-canvas', {
      dataKey: 'fn',
      title: 'MST expansion coefficients |f_n| (a=0.6921, ω220)',
      xLabel: 'MST index n',
      yLabel: '|f_n| (log scale)',
      xMin: -15.5, xMax: 15.5,
      xTicks: [-15, -10, -5, 0, 5, 10, 15],
      yLog: true, yMin: 1e-18, yMax: Math.pow(10, 0.3),
      yTicks: [-18, -15, -12, -9, -6, -3, 0].map(function (e) { return Math.pow(10, e); }),
      yFmt: logFmt,
      series: [
        { xs: d.n, ys: d.abs_f, color: cols.accent, width: 2, markers: true,
          markerR: 2.6, label: '|f_n|' }
      ],
      annotate: function (ctx, box, xFn, yFn, c) {
        if (i0 >= 0) {
          ctx.save();
          ctx.strokeStyle = c.fg;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(xFn(0), yFn(f0), 6, 0, 2 * Math.PI);
          ctx.stroke();
          ctx.restore();
        }
        var lines = [
          { text: '|f_0| = ' + f0.toFixed(3) + ' (peak at n=0)', color: c.fg },
          { text: '|f_-15| = ' + fmtSciSup(d.abs_f[0]), color: c.fg },
          { text: '|f_+15| = ' + fmtSciSup(d.abs_f[d.abs_f.length - 1]), color: c.fg }
        ];
        drawPanel(ctx, box.l + 8, box.t + 8,
                  Math.min(panelWidth(ctx, lines), box.w - 16), lines, c);
      }
    });
  }

  /* ------------------------------------------------------------ 3. quadratic */

  function drawQuadratic() {
    var d = DATA.quadratic;
    if (!d) { drawXY('quadratic-canvas', { dataKey: 'quadratic', title: 'Adding quadratic modes improves early-time fits' }); return; }
    var cols = colors();
    var amp0 = d.amp_ratio && d.amp_ratio.length ? d.amp_ratio[0] : NaN;
    var improve = (d.two_quad && d.linear && d.linear[0] > 0)
      ? d.two_quad[0] / d.linear[0] : NaN;
    drawXY('quadratic-canvas', {
      dataKey: 'quadratic',
      title: 'Adding quadratic modes improves early-time fits',
      xLabel: 'fit start time t0 (M)',
      yLabel: 'mismatch (log scale)',
      xMin: -12, xMax: 22,
      xTicks: [-10, -5, 0, 10, 20],
      yLog: true, yMin: Math.pow(10, -6.6), yMax: 1e-3,
      yTicks: logTicks(-6, -3), yFmt: logFmt,
      series: [
        { xs: d.t0, ys: d.linear, color: cols.fg, width: 2.2, markers: true,
          markerR: 3.4, label: 'linear' },
        { xs: d.t0, ys: d.quad, color: cols.sky, width: 2, dash: [6, 4],
          markers: true, markerR: 3.4, label: '+ 220×220 quad' },
        { xs: d.t0, ys: d.two_quad, color: cols.green, width: 2, dash: [2, 3],
          markers: true, markerR: 3.4, label: '+ 2 quadratic' }
      ],
      annotate: function (ctx, box, xFn, yFn, c) {
        var lines = [
          { text: 'quad. amp. ratio at t0=−10M: ' + amp0.toFixed(3), color: c.fg },
          { text: 'two-quad/linear mismatch at −10M = ' + improve.toFixed(2),
            color: c.muted }
        ];
        var pw = Math.min(panelWidth(ctx, lines), box.w - 16);
        drawPanel(ctx, box.r - pw - 8, box.t + 8, pw, lines, c);
      }
    });
  }

  /* ------------------------------------------------------------ 4. photon orbit */

  function drawPhoton() {
    var d = DATA.photon;
    if (!d) { drawXY('photon-canvas', { dataKey: 'photon', title: 'Kerr radii vs spin (Mathematica, Bardeen formulas)' }); return; }
    var cols = colors();
    var aRef = 0.692085;
    var bi = 0;
    d.a.forEach(function (a, i) {
      if (Math.abs(a - aRef) < Math.abs(d.a[bi] - aRef)) bi = i;
    });
    drawXY('photon-canvas', {
      dataKey: 'photon',
      title: 'Kerr radii vs spin (Mathematica, Bardeen formulas)',
      xLabel: 'spin a',
      yLabel: 'r / b_crit (M)',
      xMin: 0, xMax: 1,
      xTicks: [0, 0.2, 0.4, 0.6, 0.8, 1],
      xFmt: function (v) { return v % 1 === 0 ? String(v) : v.toFixed(1); },
      yMin: 0.6, yMax: 6.6,
      yTicks: [1, 2, 3, 4, 5, 6],
      series: [
        { xs: d.a, ys: d.r_plus, color: cols.accent, width: 2, label: 'r_+ (horizon)' },
        { xs: d.a, ys: d.r_ph_pro, color: cols.sky, width: 2, label: 'r_ph (prograde photon)' },
        { xs: d.a, ys: d.r_isco_pro, color: cols.green, width: 2, label: 'r_ISCO (prograde)' },
        { xs: d.a, ys: d.b_crit, color: cols.plum, width: 1.8, dash: [6, 4],
          label: 'b_crit' }
      ],
      vlines: [{ x: aRef, color: cols.fg, label: 'a = 0.6921' }],
      annotate: function (ctx, box, xFn, yFn, c) {
        var lines = [
          { text: 'at a≈0.69: r_+=' + d.r_plus[bi].toFixed(2) + 'M, r_ph=' +
                   d.r_ph_pro[bi].toFixed(2) + 'M', color: c.fg },
          { text: 'r_ISCO=' + d.r_isco_pro[bi].toFixed(2) + 'M, b_crit=' +
                   d.b_crit[bi].toFixed(2) + 'M', color: c.fg }
        ];
        var pw = Math.min(panelWidth(ctx, lines), box.w - 16);
        var ph = lines.length * 15 + 12;
        drawPanel(ctx, box.l + 8, box.b - ph - 8, pw, lines, c);
      }
    });
  }

  /* ------------------------------------------------------------ 5. mixing */

  function drawMixing() {
    var d = DATA.mixing;
    if (!d) { drawXY('mixing-canvas', { dataKey: 'mixing', title: 'Spherical–spheroidal mixing |μ(a)|' }); return; }
    var cols = colors();
    function mags(key) {
      return (d.series[key] || []).map(function (p) { return Math.hypot(p[0], p[1]); });
    }
    var m32 = mags('mu_32_from_220');
    var m22 = mags('mu_22_from_320');
    var m42 = mags('mu_42_from_220');
    function last(arr) { return arr.length ? arr[arr.length - 1] : NaN; }
    drawXY('mixing-canvas', {
      dataKey: 'mixing',
      title: 'Spherical–spheroidal mixing |μ(a)|',
      xLabel: 'spin a',
      yLabel: '|μ| (log scale, floor 10⁻³)',
      xMin: 0, xMax: 0.95,
      xTicks: [0, 0.2, 0.4, 0.6, 0.8],
      xFmt: function (v) { return v.toFixed(1); },
      yLog: true, yMin: 1e-3, yMax: 0.2,
      yTicks: [1e-3, 1e-2, 1e-1], yFmt: logFmt,
      series: [
        { xs: d.a, ys: m32, color: cols.accent, width: 2, markers: true,
          markerR: 2.4, label: 'μ_32 ← 220' },
        { xs: d.a, ys: m22, color: cols.sky, width: 2, markers: true,
          markerR: 2.4, label: 'μ_22 ← 320' },
        { xs: d.a, ys: m42, color: cols.green, width: 2, markers: true,
          markerR: 2.4, label: 'μ_42 ← 220' }
      ],
      annotate: function (ctx, box, xFn, yFn, c) {
        var lines = [
          { text: 'a=0.95: |μ_22←320| = ' + last(m22).toFixed(3), color: c.sky },
          { text: '|μ_32←220| = ' + last(m32).toFixed(3) +
                   ', |μ_42←220| = ' + last(m42).toFixed(3), color: c.fg },
          { text: 'all μ = 0 at a=0; values <10⁻³ not shown', color: c.muted }
        ];
        drawPanel(ctx, box.l + 8, box.t + 8,
                  Math.min(panelWidth(ctx, lines), box.w - 16), lines, c);
      }
    });
  }

  /* ------------------------------------------------------------ 6. surrogate */

  function drawSurrogate() {
    var d = DATA.surrogate;
    if (!d) { drawXY('surrogate-canvas', { dataKey: 'surrogate', title: 'Pacilio postmerger surrogate amplitudes vs mass ratio' }); return; }
    var cols = colors();
    drawXY('surrogate-canvas', {
      dataKey: 'surrogate',
      title: 'Pacilio postmerger surrogate amplitudes vs mass ratio (χ1z=0.3, χ2z=0)',
      titleShort: 'Pacilio surrogate amplitudes vs q (χ1z=0.3, χ2z=0)',
      xLabel: 'mass ratio q',
      yLabel: 'relative amplitude (log scale)',
      xMin: 1, xMax: 6,
      xTicks: [1, 2, 3, 4, 5, 6],
      yLog: true, yMin: 0.01, yMax: 10,
      yTicks: logTicks(-2, 1), yFmt: logFmt,
      series: [
        { xs: d.q, ys: d.A221_rel, color: cols.accent, width: 2,
          label: 'A221_rel (t=20M)' },
        { xs: d.q, ys: d.A330_rel, color: cols.sky, width: 2,
          label: 'A330_rel' },
        { xs: d.q, ys: d.A221_rel_t0, color: cols.gold, width: 1.3, dash: [6, 4],
          label: 'A221_rel_t0 (t0=0)' }
      ],
      vlines: [{ x: 1.22, color: cols.accent, label: 'q = 1.22 (BBH:0305)' }],
      annotate: function (ctx, box, xFn, yFn, c) {
        var lines = [
          { text: 'A330_rel: ' + d.A330_rel[0].toFixed(3) + ' → ' +
                   d.A330_rel[d.A330_rel.length - 1].toFixed(3) + ' (q: 1→6)',
            color: c.sky },
          { text: 'A221_rel_t0 retrodicted to t0=0', color: c.muted }
        ];
        var pw = Math.min(panelWidth(ctx, lines), box.w - 16);
        drawPanel(ctx, box.r - pw - 8, box.t + box.h * 0.18, pw, lines, c);
      }
    });
  }

  /* ------------------------------------------------------------ 7. detector */

  var TSUN = 4.925490947e-6; // solar-mass time scale, seconds

  function gwMass() {
    var s = el('gw-mass');
    var v = s ? parseFloat(s.value) : NaN;
    if (isNaN(v)) v = 62.7;
    return clamp(v, 10, 150);
  }

  function updateGwPill() {
    var pill = el('gw-mass-val');
    if (pill) pill.textContent = gwMass().toFixed(1) + ' M☉';
  }

  function freqTau(omega, mass) {
    return [omega[0] / (2 * Math.PI * mass * TSUN),
            mass * TSUN / Math.abs(omega[1]) * 1000]; // Hz, ms
  }

  function drawDetector() {
    var d = DATA.qnm;
    if (!d) { drawXY('detector-canvas', { dataKey: 'qnm', title: 'Kerr (2,2,n) spectroscopy plane' }); return; }
    var cols = colors();
    var grid = d.a;
    var spins = [0, 0.3, 0.69, 0.9];
    var spinCols = [cols.fg, cols.sky, cols.accent, cols.green];
    var series = [];
    var sweep = [];
    for (var k = 0; k < 61; k++) sweep.push(150 * Math.pow(10 / 150, k / 60));
    spins.forEach(function (aSpin, si) {
      var w = interpOmega(d.omega['0'], grid, aSpin);
      var xs = [], ys = [];
      sweep.forEach(function (mass) {
        var ft = freqTau(w, mass);
        xs.push(ft[0]); ys.push(ft[1]);
      });
      series.push({ xs: xs, ys: ys, color: spinCols[si], width: 2,
                    label: 'n=0, a=' + aSpin.toFixed(2) });
    });
    var w1 = interpOmega(d.omega['1'], grid, 0.69);
    var xs1 = [], ys1 = [];
    sweep.forEach(function (mass) {
      var ft1 = freqTau(w1, mass);
      xs1.push(ft1[0]); ys1.push(ft1[1]);
    });
    series.push({ xs: xs1, ys: ys1, color: cols.plum, width: 1.8, dash: [6, 4],
                  label: 'n=1, a=0.69' });

    var mass = gwMass();
    var wGw = interpOmega(d.omega['0'], grid, 0.68);
    var gwFt = freqTau(wGw, mass);

    drawXY('detector-canvas', {
      dataKey: 'qnm',
      title: 'Kerr (2,2,n) spectroscopy plane',
      xLabel: 'frequency f (Hz, log scale)',
      yLabel: 'damping time τ (ms, log scale)',
      xLog: true, xMin: 50, xMax: 3000,
      xTicks: [100, 200, 500, 1000, 2000],
      yLog: true, yMin: 0.1, yMax: 20,
      yTicks: [0.2, 0.5, 1, 2, 5, 10, 20],
      yFmt: function (v) { return v < 1 ? String(v) : String(Math.round(v)); },
      series: series,
      annotate: function (ctx, box, xFn, yFn, c) {
        // Fixed observed source-frame point (open ring).
        var ox = xFn(270.03), oy = yFn(3.789);
        ctx.save();
        ctx.strokeStyle = c.muted;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(ox, oy, 10, 0, 2 * Math.PI); ctx.stroke();
        ctx.fillStyle = c.muted;
        ctx.beginPath(); ctx.arc(ox, oy, 2, 0, 2 * Math.PI); ctx.fill();
        // Current-mass points on each fixed-spin curve.
        spins.forEach(function (aSpin, si) {
          var w = interpOmega(d.omega['0'], grid, aSpin);
          var ft = freqTau(w, mass);
          ctx.fillStyle = spinCols[si];
          ctx.strokeStyle = c.fg;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(xFn(ft[0]), yFn(ft[1]), 3.5, 0, 2 * Math.PI);
          ctx.fill(); ctx.stroke();
        });
        var ftN1 = freqTau(w1, mass);
        ctx.fillStyle = cols.plum;
        ctx.strokeStyle = c.fg;
        ctx.beginPath();
        ctx.arc(xFn(ftN1[0]), yFn(ftN1[1]), 3.5, 0, 2 * Math.PI);
        ctx.fill(); ctx.stroke();
        // GW250114 star: Kerr (2,2,0) at the slider mass, χ = 0.68.
        // At the default 62.7 M☉ this sits on the observed ring.
        starPath(ctx, xFn(gwFt[0]), yFn(gwFt[1]), 8, 3.4);
        ctx.fillStyle = c.accent2;
        ctx.strokeStyle = c.fg;
        ctx.lineWidth = 1.2;
        ctx.fill(); ctx.stroke();
        ctx.restore();

        var lines = [
          { text: 'GW250114 remnant (' + mass.toFixed(1) + ' M☉, χ=0.68)', color: c.accent },
          { text: 'f220 = ' + gwFt[0].toFixed(0) + ' Hz, τ220 = ' +
                   gwFt[1].toFixed(2) + ' ms', color: c.fg },
          { text: '○ observed source frame: 270.03 Hz, 3.79 ms', color: c.muted }
        ];
        var pw = Math.min(panelWidth(ctx, lines), box.w - 16);
        var ph = lines.length * 15 + 12;
        // Bottom-left is empty (curves sit at high tau there); bottom-right
        // would hide the tail of the dashed n=1 curve.
        drawPanel(ctx, box.l + 8, box.b - ph - 8, pw, lines, c);
      }
    });
  }

  /* ------------------------------------------------------------ 8. horizons */

  function drawHorizons() {
    var d = DATA.horizons;
    if (!d) { drawXY('horizons-canvas', { dataKey: 'horizons', title: 'Kerr surface gravity κ_M(a) = Mκ(a)' }); return; }
    var cols = colors();
    var aBBH = 0.692085; // BBH:0305 remnant spin
    var aGW = 0.68;      // GW250114 remnant spin
    var kBBH = interpScalar(d.a, d.kappa_M, aBBH);
    var kGW = interpScalar(d.a, d.kappa_M, aGW);
    var tH = interpScalar(d.a, d.T_H_nK_for_62p7Msun, aBBH);
    drawXY('horizons-canvas', {
      dataKey: 'horizons',
      title: 'Kerr surface gravity κ_M(a) = Mκ(a)',
      xLabel: 'spin a = χ',
      yLabel: 'κ_M (dimensionless)',
      xMin: 0, xMax: 0.99,
      xTicks: [0, 0.2, 0.4, 0.6, 0.8],
      xFmt: function (v) { return v % 1 === 0 ? String(v) : v.toFixed(1); },
      yMin: 0, yMax: 0.27,
      yTicks: [0, 0.05, 0.1, 0.15, 0.2, 0.25],
      series: [
        { xs: d.a, ys: d.kappa_M, color: cols.accent, width: 2.2, label: 'κ_M(a)' }
      ],
      annotate: function (ctx, box, xFn, yFn, c) {
        [[aBBH, kBBH, c.accent], [aGW, kGW, c.sky]].forEach(function (p) {
          ctx.save();
          ctx.strokeStyle = p[2];
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(xFn(p[0]), box.t); ctx.lineTo(xFn(p[0]), box.b);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = p[2];
          ctx.strokeStyle = c.fg;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(xFn(p[0]), yFn(p[1]), 5, 0, 2 * Math.PI);
          ctx.fill(); ctx.stroke();
          ctx.restore();
        });
        var lines = [
          { text: 'a=0.692085 (BBH:0305): κ_M = ' + kBBH.toFixed(4), color: c.accent },
          { text: 'a=0.68 (GW250114): κ_M ≈ ' + kGW.toFixed(4), color: c.sky },
          { text: 'T_H(62.7 M☉, a=0.692) ≈ ' + tH.toFixed(3) + ' nK', color: c.fg }
        ];
        var pw = Math.min(panelWidth(ctx, lines), box.w - 16);
        var ph = lines.length * 15 + 12;
        drawPanel(ctx, box.l + 8, box.b - ph - 8, pw, lines, c);
      }
    });
  }

  /* ------------------------------------------------------------ 9. chirp track */

  function drawChirp() {
    var d = DATA.chirp;
    if (!d) { drawXY('chirp-canvas', { dataKey: 'chirp', title: 'Instantaneous frequency f_inst(t) — BBH:0305' }); return; }
    var cols = colors();
    var xs = [], ys = [];
    for (var i = 0; i < d.t.length; i++) {
      if (d.t[i] >= -100 && d.t[i] <= 120) { xs.push(d.t[i]); ys.push(d.f_inst[i]); }
    }
    drawXY('chirp-canvas', {
      dataKey: 'chirp',
      title: 'Instantaneous frequency settles onto the (2,2,0) tone',
      titleShort: 'f_inst(t) settles onto (2,2,0)',
      xLabel: 't − t_peak (M)',
      yLabel: 'f_inst (1/M)',
      xMin: -100, xMax: 120,
      xTicks: [-100, -50, 0, 50, 100],
      // Domain covers the true f_inst extremes in [-100,120]
      // (-0.067 at ~+112M, +0.204 at ~+101M) with headroom, so the
      // noise tail is never sliced at the axes.
      yMin: -0.08, yMax: 0.22,
      yTicks: [-0.06, -0.03, 0, 0.03, 0.06, 0.09, 0.12, 0.15, 0.18, 0.21],
      series: [
        { xs: xs, ys: ys, color: cols.accent, width: 2, label: 'f_inst (BBH:0305 h22)' },
        { xs: [-100, 120], ys: [0.0885, 0.0885], color: cols.muted, width: 1.6,
          dash: [6, 4], label: 'Re ω220/2π = 0.0885/M' }
      ],
      hlines: [{ y: 0, color: cols.muted }],
      vlines: [{ x: 0, color: cols.fg, label: 'peak' }],
      annotate: function (ctx, box, xFn, yFn, c) {
        var lines = [
          { text: 'chirp → Re ω220/2π after merger', color: c.fg },
          { text: '|h22| < 10⁻³ after ~+80M: noise floor', color: c.muted },
          { text: 'tail past +80M is noise, shown as-is', color: c.muted }
        ];
        var pw = Math.min(panelWidth(ctx, lines), box.w - 16);
        drawPanel(ctx, box.l + 8, box.t + 8, pw, lines, c);
      }
    });
  }

  /* ------------------------------------------- 10. Mitman (4,4) quadratic
   * Stage-05 reproduction (data/more_papers.json: mitman_44_quadratic):
   * (4,4) mismatch vs fit start time for the equal-parameter Mitman-like
   * linear vs quadratic models, plus the task 440+quad model for reference. */

  function drawMitman44() {
    var d = DATA.morepapers;
    if (!d) { drawXY('mitman44-canvas', { dataKey: 'morepapers', title: 'h44 mismatch vs start time — Mitman quadratic test' }); return; }
    var cols = colors();
    var mp = d.mitman_44_quadratic || {};
    var rows = mp.rows || [];
    var hl = mp.headline_t0_20 || {};
    function col(key) { return rows.map(function (r) { return r[key]; }); }
    var xs = rows.map(function (r) { return r.t0; });
    var fair = hl.factor_suppDL_over_suppDQ_mitman_fair;
    var peakref = hl.peakref_abs_Aquad_over_A440_suppDQ;
    drawXY('mitman44-canvas', {
      dataKey: 'morepapers',
      title: 'h44 mismatch vs start time — Mitman quadratic test',
      titleShort: 'h44 mismatch — Mitman quadratic test',
      xLabel: 'fit start time t0 (M)',
      yLabel: 'h44 mismatch (log scale)',
      xMin: -12, xMax: 22,
      xTicks: [-10, -5, 0, 5, 10, 20],
      yLog: true, yMin: Math.pow(10, -5.3), yMax: 1,
      yTicks: logTicks(-5, 0), yFmt: logFmt,
      series: [
        { xs: xs, ys: col('mitman_like_linear_440_441_442'), color: cols.fg,
          width: 2.2, markers: true, markerR: 3.4,
          label: 'linear 440+441+442' },
        { xs: xs, ys: col('mitman_like_quad_440_441_quad'), color: cols.accent,
          width: 2.2, markers: true, markerR: 3.4,
          label: 'linear + quad (Mitman-like)' },
        { xs: xs, ys: col('task_440_quad'), color: cols.sky, width: 1.8,
          dash: [6, 4], markers: true, markerR: 3, label: '440+quad (task model)' }
      ],
      vlines: [{ x: 20, color: cols.muted, label: 't0 = 20M' }],
      annotate: function (ctx, box, xFn, yFn, c) {
        var lines = [
          { text: 'fair gain at t0=20M: ' + (isFinite(fair) ? fair.toFixed(1) + '×' : '—'),
            color: c.accent },
          { text: 'peak-ref. |Aquad/A440| = ' +
                  (isFinite(peakref) ? peakref.toFixed(2) : '—'), color: c.fg }
        ];
        var pw = Math.min(panelWidth(ctx, lines), box.w - 16);
        drawPanel(ctx, box.r - pw - 8, box.t + box.h * 0.30, pw, lines, c);
      }
    });
  }

  /* --------------------------------------- 11. Dhani mirror modes (foundations)
   * Stage-05 reproduction (dhani_mirrors_mixing.mirror_mismatch_rows):
   * prograde-only vs +single retrograde mirror vs full mirror set. */

  function drawDhaniMirror() {
    var d = DATA.morepapers;
    if (!d) { drawXY('dhani-mirror-canvas', { dataKey: 'morepapers', title: 'Dhani mirror modes: (2,2) mismatch vs start time' }); return; }
    var cols = colors();
    var dm = d.dhani_mirrors_mixing || {};
    var rows = dm.mirror_mismatch_rows || [];
    function col(key) { return rows.map(function (r) { return r[key]; }); }
    var xs = rows.map(function (r) { return r.t0; });
    var improve = dm.full_mirror_improvement_at_t0_minus10;
    var retro0 = NaN;
    rows.forEach(function (r) {
      if (r.t0 === 0) retro0 = r.single_retro_mirror_ratio_at_peak_c;
    });
    drawXY('dhani-mirror-canvas', {
      dataKey: 'morepapers',
      title: 'Dhani mirror modes: (2,2) mismatch vs start time',
      titleShort: 'Mirror modes: (2,2) mismatch vs t0',
      xLabel: 'fit start time t0 (M)',
      yLabel: 'mismatch (log scale)',
      xMin: -12, xMax: 22,
      xTicks: [-10, 0, 10, 20],
      yLog: true, yMin: 1e-7, yMax: 1e-3,
      yTicks: logTicks(-7, -3), yFmt: logFmt,
      series: [
        { xs: xs, ys: col('prograde_N0_7'), color: cols.fg, width: 2.2,
          markers: true, markerR: 3.4, label: 'prograde N0–7' },
        { xs: xs, ys: col('N0_7_plus_retro_mirror0'), color: cols.sky,
          width: 2, dash: [6, 4], markers: true, markerR: 3.2,
          label: 'N0–7 + retro mirror (220−)' },
        { xs: xs, ys: col('full_prograde_and_mirrors_N0_7'), color: cols.accent,
          width: 2.2, markers: true, markerR: 3.4,
          label: 'full prograde + mirrors' }
      ],
      annotate: function (ctx, box, xFn, yFn, c) {
        var lines = [
          { text: 'full mirror set at t0=−10M: ' +
                  (isFinite(improve) ? Math.round(improve) + '× lower' : '—'),
            color: c.accent },
          { text: 'single retro mirror (peak-ref.) at t0=0M: ' +
                  (isFinite(retro0) ? fmtSciSup(retro0) : '—'), color: c.fg }
        ];
        var pw = Math.min(panelWidth(ctx, lines), box.w - 16);
        drawPanel(ctx, box.r - pw - 8, box.t + 8, pw, lines, c);
      }
    });
  }

  /* --------------------------------------- 12. Dhani mixing test (foundations)
   * Stage-05 reproduction (dhani_mirrors_mixing.h32_mcorrect_rows): fitted
   * spherical (3,2) amplitude over the μ32←220 · C220 prediction vs t0. */

  function drawDhaniMixing() {
    var d = DATA.morepapers;
    if (!d) { drawXY('dhani-mixing-canvas', { dataKey: 'morepapers', title: 'Mixing test: (3,2) amplitude vs μ32←220 prediction' }); return; }
    var cols = colors();
    var dm = d.dhani_mirrors_mixing || {};
    var rows = dm.h32_mcorrect_rows || [];
    var xs = rows.map(function (r) { return r.t0; });
    var ys = rows.map(function (r) { return r.fit_over_pred_mag_ratio; });
    function at(t0) {
      var found = null;
      rows.forEach(function (r) { if (r.t0 === t0) found = r; });
      return found || {};
    }
    var r10 = at(10), r20 = at(20);
    drawXY('dhani-mixing-canvas', {
      dataKey: 'morepapers',
      title: 'Mixing test: (3,2) amplitude vs μ32←220 prediction',
      titleShort: '(3,2) amplitude vs μ32 prediction',
      xLabel: 'fit start time t0 (M)',
      yLabel: '|fit| / |predicted|',
      xMin: -1, xMax: 21,
      xTicks: [0, 10, 20],
      yMin: 0, yMax: 1.15,
      yTicks: [0, 0.25, 0.5, 0.75, 1],
      series: [
        { xs: xs, ys: ys, color: cols.accent, width: 2.2, markers: true,
          markerR: 4, label: 'h32 fit / predicted |A|' }
      ],
      hlines: [{ y: 1, color: cols.muted, label: 'prediction = 1' }],
      annotate: function (ctx, box, xFn, yFn, c) {
        var ph = r20.phase_diff_minus_conjpred_deg;
        var lines = [
          { text: 'ratio: ' + (isFinite(r10.fit_over_pred_mag_ratio)
                    ? r10.fit_over_pred_mag_ratio.toFixed(3) : '—') + ' @10M, ' +
                  (isFinite(r20.fit_over_pred_mag_ratio)
                    ? r20.fit_over_pred_mag_ratio.toFixed(4) : '—') + ' @20M',
            color: c.fg },
          { text: 'phase vs conj(pred) @20M: ' +
                  (isFinite(ph) ? (ph >= 0 ? '+' : '') + ph.toFixed(1) + '°' : '—'),
            color: c.muted }
        ];
        var pw = Math.min(panelWidth(ctx, lines), box.w - 16);
        var phgt = lines.length * 15 + 12;
        drawPanel(ctx, box.l + 8, box.b - phgt - 8, pw, lines, c);
      }
    });
  }

  /* --------------------------------------- 13. BMS / CCE frames (foundations)
   * Stage-05 reproduction (bms_cce_frames.scans_N7): N=7 mismatch vs t0 for
   * extrapolated v3 (raw / no-memory) and GW150914 Lev6 CCE variants.
   * cce_remove_memory_540 is deliberately not plotted (see HTML text). */

  function drawBmsCce() {
    var d = DATA.morepapers;
    if (!d) { drawXY('bms-cce-canvas', { dataKey: 'morepapers', title: 'BMS frames: N=7 mismatch vs start time' }); return; }
    var cols = colors();
    var bms = d.bms_cce_frames || {};
    var scans = bms.scans_N7 || {};
    function pts(key) {
      var p = (scans[key] || {}).points_N7 || [];
      return {
        xs: p.map(function (q) { return q[0]; }),
        ys: p.map(function (q) { return q[1]; })
      };
    }
    function seriesOf(key, color, dash, width, label) {
      var p = pts(key);
      var sr = { xs: p.xs, ys: p.ys, color: color, width: width, label: label };
      if (dash) sr.dash = dash;
      return sr;
    }
    var sup = pts('cce_superrest');
    var nomem = pts('extrapolated_v3_nomemory');
    var sup60 = sup.ys.length ? sup.ys[sup.ys.length - 1] : NaN;
    var nom60 = nomem.ys.length ? nomem.ys[nomem.ys.length - 1] : NaN;
    drawXY('bms-cce-canvas', {
      dataKey: 'morepapers',
      title: 'BMS frames: N=7 mismatch vs start time',
      titleShort: 'Frames: N=7 mismatch vs t0',
      xLabel: 'fit start time t0 (M)',
      yLabel: 'N=7 mismatch (log scale)',
      xMin: -27, xMax: 62,
      xTicks: [-20, 0, 20, 40, 60],
      yLog: true, yMin: 1e-7, yMax: 1,
      yTicks: logTicks(-7, 0), yFmt: logFmt,
      series: [
        seriesOf('extrapolated_v3_raw', cols.fg, null, 2, 'v3 extrapolated raw'),
        seriesOf('extrapolated_v3_nomemory', cols.sky, null, 2,
                 'v3 extrapolated, no memory'),
        seriesOf('cce_raw', cols.accent, null, 2, 'CCE raw'),
        seriesOf('cce_const_subtracted', cols.green, null, 2,
                 'CCE const-subtracted'),
        seriesOf('cce_superrest', cols.plum, [6, 4], 2, 'CCE superrest')
      ],
      annotate: function (ctx, box, xFn, yFn, c) {
        var lines = [
          { text: 'superrest @60M: ' + (isFinite(sup60) ? fmtSciSup(sup60) : '—') +
                  ' vs v3 no-memory ' + (isFinite(nom60) ? fmtSciSup(nom60) : '—'),
            color: c.plum },
          { text: 'CCE here is GW150914 Lev6, not BBH:0305 (see text)', color: c.muted }
        ];
        var pw = Math.min(panelWidth(ctx, lines), box.w * 0.62);
        drawPanel(ctx, box.l + box.w * 0.30, box.t + box.h * 0.42, pw, lines, c);
      }
    });
  }

  /* --------------------------------------- 14. Gao greedy selection (ringdown)
   * Stage-05 reproduction (gao_greedy.scan): greedy-selected vs fixed N=7
   * mismatch vs t0, with the selected count annotated at t0=0 and t0=40. */

  function drawGaoGreedy() {
    var d = DATA.morepapers;
    if (!d) { drawXY('gao-greedy-canvas', { dataKey: 'morepapers', title: 'Gao greedy selection vs fixed N=7 mismatch' }); return; }
    var cols = colors();
    var gao = d.gao_greedy || {};
    var rows = gao.scan || [];
    var xs = rows.map(function (r) { return r.t0; });
    function col(key) { return rows.map(function (r) { return r[key]; }); }
    function at(t0) {
      var found = null;
      rows.forEach(function (r) { if (r.t0 === t0) found = r; });
      return found || {};
    }
    var r0 = at(0), r40 = at(40);
    drawXY('gao-greedy-canvas', {
      dataKey: 'morepapers',
      title: 'Gao greedy selection vs fixed N=7 mismatch',
      titleShort: 'Greedy vs fixed N=7 mismatch',
      xLabel: 'fit start time t0 (M)',
      yLabel: 'mismatch (log scale)',
      xMin: -7, xMax: 42,
      xTicks: [-5, 0, 10, 20, 30, 40],
      yLog: true, yMin: 1e-7, yMax: 1e-4,
      yTicks: logTicks(-7, -4), yFmt: logFmt,
      series: [
        { xs: xs, ys: col('mismatch_greedy'), color: cols.accent, width: 2.2,
          markers: true, markerR: 3.2, label: 'greedy (selected modes)' },
        { xs: xs, ys: col('mismatch_fixed_N7'), color: cols.fg, width: 2,
          dash: [6, 4], markers: true, markerR: 3, label: 'fixed N=7' }
      ],
      annotate: function (ctx, box, xFn, yFn, c) {
        [[0, r0.mismatch_greedy], [40, r40.mismatch_greedy]].forEach(function (p) {
          if (!isFinite(p[1])) return;
          ctx.save();
          ctx.strokeStyle = c.accent;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(xFn(p[0]), yFn(p[1]), 7, 0, 2 * Math.PI);
          ctx.stroke();
          ctx.restore();
        });
        var lines = [
          { text: 't0=0M: ' + (isFinite(r0.n_selected) ? r0.n_selected : '—') +
                  ' selected (= fixed N=7 ladder)', color: c.accent },
          { text: 't0=40M: ' + (isFinite(r40.n_selected) ? r40.n_selected : '—') +
                  ' selected (fundamental only)', color: c.fg },
          { text: 'mirrors rejected at t0=0 (first rejected: ' +
                  (r0.first_rejected || '—') + ')', color: c.muted }
        ];
        var pw = Math.min(panelWidth(ctx, lines), box.w - 16);
        drawPanel(ctx, box.l + 8, box.t + 8, pw, lines, c);
      }
    });
  }

  /* --------------------------------------- 15. Baibhav systematics (detector)
   * Stage-05 reproduction (baibhav_systematics): fundamental-only
   * Re-frequency bias (%) vs t0 at SNR_rms 10 / 100 and noiseless.
   * SNR_rms is a time-domain RMS ratio, NOT matched-filter ρ (see HTML). */

  function drawBaibhavBias() {
    var d = DATA.morepapers;
    if (!d) { drawXY('baibhav-bias-canvas', { dataKey: 'morepapers', title: 'Fundamental-only Re-frequency bias vs start time' }); return; }
    var cols = colors();
    var bai = d.baibhav_systematics || {};
    var fund = bai.fundamental_NR || {};
    function pairsToSeries(pairs) {
      return {
        xs: (pairs || []).map(function (q) { return q[0]; }),
        ys: (pairs || []).map(function (q) { return q[1]; })
      };
    }
    var s10 = pairsToSeries((fund['10'] || {}).bias_re_percent);
    var s100 = pairsToSeries((fund['100'] || {}).bias_re_percent);
    var sInf = pairsToSeries(bai.fundamental_noiseless_NR);
    var b0 = sInf.ys.length ? sInf.ys[0] : NaN;
    var b10 = NaN;
    sInf.xs.forEach(function (x, i) { if (x === 10) b10 = sInf.ys[i]; });
    drawXY('baibhav-bias-canvas', {
      dataKey: 'morepapers',
      title: 'Fundamental-only Re-frequency bias vs start time',
      titleShort: 'Re-frequency bias vs t0',
      xLabel: 'fit start time t0 (M)',
      yLabel: 'Re-frequency bias (%)',
      xMin: -2, xMax: 42,
      xTicks: [0, 10, 20, 30, 40],
      yMin: -14, yMax: 2,
      yTicks: [-10, -5, 0],
      series: [
        { xs: s10.xs, ys: s10.ys, color: cols.accent, width: 2.2,
          markers: true, markerR: 3.4, label: 'SNR_rms = 10' },
        { xs: s100.xs, ys: s100.ys, color: cols.sky, width: 2.2,
          markers: true, markerR: 3.4, label: 'SNR_rms = 100' },
        { xs: sInf.xs, ys: sInf.ys, color: cols.fg, width: 2,
          dash: [6, 4], markers: true, markerR: 3.2, label: 'noiseless NR' }
      ],
      hlines: [{ y: 0, color: cols.muted }],
      annotate: function (ctx, box, xFn, yFn, c) {
        var lines = [
          { text: (isFinite(b0) ? b0.toFixed(1) + '% @0M' : '—') +
                  ' at every SNR — omitted-overtone bias', color: c.accent },
          { text: (isFinite(b10) ? b10.toFixed(1) + '% @10M' : '—') +
                  ', → 0 by ≈30M', color: c.fg },
          { text: 'dashed line = zero bias (true frequency)', color: c.muted }
        ];
        var pw = Math.min(panelWidth(ctx, lines), box.w - 16);
        var phgt = lines.length * 15 + 12;
        drawPanel(ctx, box.r - pw - 8, box.b - phgt - 8, pw, lines, c);
      }
    });
  }

  /* ------------------------------------------------------------- data loading */

  function fetchJson(file) {
    function attempt(url) {
      return fetch(url).then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status + ' for ' + url);
        return res.json();
      });
    }
    return attempt(file).catch(function (err) {
      var alt = file.indexOf('../') === 0 ? file.slice(3) : '../' + file;
      return attempt(alt).catch(function () { throw err; });
    });
  }

  function loadAll() {
    var keys = Object.keys(FILES);
    return Promise.all(keys.map(function (key) {
      return fetchJson(FILES[key]).then(function (data) {
        DATA[key] = data;
      }).catch(function (err) {
        LOADERR[key] = err;
        if (typeof console !== 'undefined' && console.warn) {
          console.warn('tabcharts.js: failed to load ' + FILES[key], err);
        }
      });
    })).then(function () { redrawAll(); });
  }

  /* ----------------------------------------------------------- init / wiring */

  var CHARTS = {
    'lo-canvas': drawLo,
    'fn-canvas': drawFn,
    'quadratic-canvas': drawQuadratic,
    'photon-canvas': drawPhoton,
    'mixing-canvas': drawMixing,
    'surrogate-canvas': drawSurrogate,
    'detector-canvas': drawDetector,
    'horizons-canvas': drawHorizons,
    'chirp-canvas': drawChirp,
    'mitman44-canvas': drawMitman44,
    'dhani-mirror-canvas': drawDhaniMirror,
    'dhani-mixing-canvas': drawDhaniMixing,
    'bms-cce-canvas': drawBmsCce,
    'gao-greedy-canvas': drawGaoGreedy,
    'baibhav-bias-canvas': drawBaibhavBias
  };

  var TAB_CANVASES = {
    excitation: ['lo-canvas', 'fn-canvas'],
    ringdown: ['gao-greedy-canvas'],
    nonlinear: ['quadratic-canvas', 'mitman44-canvas'],
    horizons: ['horizons-canvas'],
    binary: ['chirp-canvas'],
    foundations: ['mixing-canvas', 'dhani-mirror-canvas',
                  'dhani-mixing-canvas', 'bms-cce-canvas'],
    shadows: ['photon-canvas'],
    surrogates: ['surrogate-canvas'],
    detector: ['detector-canvas', 'baibhav-bias-canvas']
  };

  function redrawAll() {
    Object.keys(CHARTS).forEach(function (id) { CHARTS[id](); });
  }

  function scheduleDraw(ids) {
    // Draw after the panel is visible/layout has settled. Race a 0ms timer
    // against rAF (the canvas rect read in setupCanvas forces layout, so
    // the timer alone is safe; rAF can be starved in virtual-time runs).
    var done = false;
    function run() {
      if (done) return;
      done = true;
      ids.forEach(function (id) { if (CHARTS[id]) CHARTS[id](); });
    }
    setTimeout(run, 0);
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(run);
    }
  }

  var resizeTimer = null;

  function init() {
    updateGwPill();
    var slider = el('gw-mass');
    if (slider) {
      slider.addEventListener('input', function () {
        updateGwPill();
        drawDetector();
      });
    }

    window.addEventListener('rd-tab-change', function (ev) {
      var detail = (ev && ev.detail) || {};
      var tab = detail.tab || detail.id;
      if (tab && TAB_CANVASES[tab]) scheduleDraw(TAB_CANVASES[tab]);
    });

    window.addEventListener('resize', function () {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(redrawAll, 120);
    });

    loadAll();
  }

  window.RingdownTabCharts = { redrawAll: redrawAll, drawAll: redrawAll };

  // Print: draw every chart first (panels are all shown in print CSS).
  window.addEventListener('beforeprint', function () {
    try { redrawAll(); } catch (e) { /* charts are best-effort in print */ }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
