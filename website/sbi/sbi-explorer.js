/* Neural SBI Explorer — zero-dependency Canvas 2D renderer.
 * Reads ../data/sbi_explorer.json and renders:
 *   1. #sbi-post-canvas  — Corner-style (M_f, chi_f) posterior with 68%/90% ellipses & 1D marginals
 *   2. #sbi-wave-canvas  — Stacked H1/L1 whitened strain + 90% credible band
 *   3. #sbi-bench-canvas — Phase 2 full-NR benchmarks (t0 Bias / Prior Gain vs SNR / Aligned vs Precessing)
 *   4. #sbi-diag-canvas  — Diagnostics (P-P Calibration KS p-values / LIGO H1 & L1 ASD)
 */
(function () {
  'use strict';

  var COLOR_AGNOSTIC = '#4f6d8f';
  var COLOR_SXS1 = '#c75b39';
  var COLOR_SXS3 = '#5f7161';
  var COLOR_REF = '#a97b1f';
  var COLOR_PASS = '#3f7a5e';

  // Chi-squared(df=2) radii: sqrt(2.2957) for 68.3%, sqrt(4.6052) for 90%
  var CHI2_68 = Math.sqrt(2.2957489);
  var CHI2_90 = Math.sqrt(4.6051702);

  var state = {
    data: null,
    error: null,
    eventId: 'gw250114_nr',
    priorId: 'both',
    waveMaxMs: 25,
    benchTab: 't0_bias',
    diagTab: 'pp_cal'
  };

  var EVENT_INSIGHTS = {
    gw150914: 'Real 4096 s GWOSC O1 strain (2048 Hz matched ACF whitening, 200-window gate PASS) aligned at +6.84 ms H1\u2013L1 delay. DilatedResNet FMPE + DINGO-IS matches dynesty within |\u0394 log Z| = 0.33 nats at 4.3\u00d7 speedup.',
    gw250114_real: 'Real 4096 s GWOSC O4b GW250114 strain (2048 Hz matched ACF whitening) aligned at +2.44 ms H1\u2013L1 delay. DilatedResNet FMPE + DINGO-IS matches dynesty within |\u0394 log Z| = 0.72 nats; (2,2,1) peaks at t\u2080 = \u22121 ms (ln B = +2.26) and quadratic (220\u00d7220) peaks at t\u2080 = 0 ms.',
    gw250114_nr: 'Full numerical-relativity GW250114-class injection at SNR 35: conditioning the overtone ratio on SXS source factors (FMPE-SXS) visibly tightens the 90% (M\u1da0, \u03c7\u1da0) credible area.',
    o5_high_snr: 'Next-generation O5 high-SNR injection (SNR 60): the likelihood dominates both priors, collapsing Agnostic and SXS posteriors tightly onto the true remnant.',
    precessing_nr: 'Precessing NR injection at SNR 35: strong spin precession shifts the effective overtone excitation relative to an aligned-spin SXS prior, highlighting prior-mismatch bias.'
  };

  var canvases = {
    post: document.getElementById('sbi-post-canvas'),
    wave: document.getElementById('sbi-wave-canvas'),
    bench: document.getElementById('sbi-bench-canvas'),
    diag: document.getElementById('sbi-diag-canvas')
  };

  var statusEl = document.getElementById('sbi-status');

  function cssVar(name, fallback) {
    var val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return val || fallback;
  }

  function themePalette() {
    return {
      ink: cssVar('--ink', '#292420'),
      inkSoft: cssVar('--ink-soft', '#4a4238'),
      muted: cssVar('--muted', '#756a5a'),
      grid: cssVar('--grid', 'rgba(41, 36, 32, 0.14)'),
      axis: cssVar('--axis', 'rgba(41, 36, 32, 0.35)'),
      panel: cssVar('--chart-panel', 'rgba(255, 253, 247, 0.94)')
    };
  }

  function setupCanvas(canvas) {
    if (!canvas) return null;
    var rect = canvas.getBoundingClientRect();
    var w = Math.floor(rect.width);
    var h = Math.floor(rect.height);
    if (w <= 0 || h <= 0) return null;
    var dpr = window.devicePixelRatio || 1;
    var targetW = Math.floor(w * dpr);
    var targetH = Math.floor(h * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx: ctx, w: w, h: h };
  }

  function drawEmptyState(canvas, message) {
    var s = setupCanvas(canvas);
    if (!s) return;
    var pal = themePalette();
    s.ctx.fillStyle = pal.muted;
    s.ctx.font = '13px system-ui, -apple-system, sans-serif';
    s.ctx.textAlign = 'center';
    s.ctx.textBaseline = 'middle';
    s.ctx.fillText(message, s.w / 2, s.h / 2);
  }

  function drawStar(ctx, cx, cy, outerR, innerR, color, stroke) {
    var spikes = 5;
    var rot = (Math.PI / 2) * 3;
    var step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerR);
    for (var i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.25;
      ctx.stroke();
    }
  }

  function fmt(v, digits) {
    if (v === null || v === undefined || Number.isNaN(Number(v))) return '\u2014';
    return Number(v).toFixed(digits === undefined ? 2 : digits);
  }

  function getEvent() {
    if (!state.data || !state.data.events) return null;
    return state.data.events[state.eventId] || null;
  }

  function getPrior(evt, key) {
    if (!evt || !evt.priors) return null;
    return evt.priors[key] || null;
  }

  function updateExplainer() {
    var el = document.getElementById('step2-copy');
    if (!el || !state.data) return;
    var ag = state.data.training && state.data.training.agnostic_h1l1;
    var dev = state.data.device || 'RTX 5080';
    if (ag && ag.online_simulations) {
      var simsM = (ag.online_simulations / 1e6).toFixed(2) + 'M';
      var sec = ag.train_time_sec !== undefined ? ag.train_time_sec.toFixed(1) + ' s' : '<10 s';
      el.innerHTML = '<strong>OT-CFM</strong> trains on ' + simsM + ' sims in ' + sec + ' on ' + dev + '; <strong>DINGO-IS</strong> reweights samples for exact posteriors &amp; evidence.';
    }
  }

  function updateMetrics() {
    var evt = getEvent();
    var mfEl = document.getElementById('metric-mf');
    var chifEl = document.getElementById('metric-chif');
    var areaEl = document.getElementById('metric-area90');
    var essEl = document.getElementById('metric-ess');
    var lnbEl = document.getElementById('metric-lnb');
    var lnbSub = document.getElementById('metric-lnb-sub');

    if (!evt) {
      mfEl.textContent = '\u2014';
      chifEl.textContent = '\u2014';
      areaEl.textContent = '\u2014';
      essEl.textContent = '\u2014';
      lnbEl.textContent = '\u2014';
      return;
    }

    var gridLnb = evt.ln_b_221_vs_220_grid;
    if (state.priorId === 'both') {
      var a = getPrior(evt, 'agnostic');
      var s = getPrior(evt, 'sxs_alpha1');
      mfEl.textContent = (a && s) ? (fmt(a.m_f_mean, 1) + ' / ' + fmt(s.m_f_mean, 1)) : '\u2014';
      chifEl.textContent = (a && s) ? (fmt(a.chi_f_mean, 2) + ' / ' + fmt(s.chi_f_mean, 2)) : '\u2014';
      areaEl.textContent = (a && s) ? (fmt(a.area90, 2) + ' / ' + fmt(s.area90, 2)) : '\u2014';
      essEl.textContent = (a && s) ? (fmt(a.ess, 0) + ' / ' + fmt(s.ess, 0)) : '\u2014';
      if (gridLnb !== undefined) {
        lnbEl.textContent = fmt(gridLnb, 2);
        lnbSub.textContent = 'Grid overtone Bayes factor';
      } else {
        lnbEl.textContent = '\u2014';
      }
    } else {
      var p = getPrior(evt, state.priorId);
      if (p) {
        mfEl.textContent = p.m_f_mean !== undefined ? (fmt(p.m_f_mean, 1) + ' \u00b1 ' + fmt(p.m_f_std, 1)) : '\u2014';
        chifEl.textContent = p.chi_f_mean !== undefined ? (fmt(p.chi_f_mean, 3) + ' \u00b1 ' + fmt(p.chi_f_std, 3)) : '\u2014';
        areaEl.textContent = p.area90 !== undefined ? fmt(p.area90, 3) : '\u2014';
        var effStr = p.efficiency_pct !== undefined ? (' (' + fmt(p.efficiency_pct, 1) + '%)') : '';
        essEl.textContent = p.ess !== undefined ? (fmt(p.ess, 0) + effStr) : '\u2014';
      }
      if (gridLnb !== undefined) {
        lnbEl.textContent = fmt(gridLnb, 2);
        lnbSub.textContent = 'Grid overtone Bayes factor';
      } else {
        lnbEl.textContent = '\u2014';
      }
    }
  }

  function eigen2x2(cov) {
    var a = cov[0][0], b = cov[0][1], d = cov[1][1];
    var trace = a + d;
    var disc = Math.sqrt(Math.max(0, (a - d) * (a - d) + 4 * b * b));
    var l1 = Math.max(0, (trace + disc) / 2);
    var l2 = Math.max(0, (trace - disc) / 2);
    var angle = Math.abs(b) > 1e-12 ? Math.atan2(l1 - a, b) : (a >= d ? 0 : Math.PI / 2);
    return { l1: l1, l2: l2, angle: angle };
  }

  function updateInsight() {
    var el = document.getElementById('sbi-event-insight');
    if (!el) return;
    var evt = getEvent();
    var text = (evt && evt.insight) || EVENT_INSIGHTS[state.eventId] || '';
    el.textContent = text;
    el.hidden = !text;
  }

  function safeCov2x2(p) {
    if (!p) return null;
    var cov = p.cov_m_chi;
    var valid = Array.isArray(cov) && cov.length === 2 &&
      Array.isArray(cov[0]) && cov[0].length === 2 &&
      Array.isArray(cov[1]) && cov[1].length === 2 &&
      Number.isFinite(cov[0][0]) && Number.isFinite(cov[0][1]) &&
      Number.isFinite(cov[1][0]) && Number.isFinite(cov[1][1]) &&
      cov[0][0] > 0 && cov[1][1] > 0;
    if (valid) return cov;
    var sx = Number(p.m_f_std);
    var sy = Number(p.chi_f_std);
    if (Number.isFinite(sx) && sx > 0 && Number.isFinite(sy) && sy > 0) {
      return [[sx * sx, 0], [0, sy * sy]];
    }
    return null;
  }

  function drawCovEllipse(ctx, mx, my, cov, scale, tx, ty, fill, stroke, lineWidth, dash) {
    if (!cov || !Array.isArray(cov) || cov.length !== 2) return;
    var eig = eigen2x2(cov);
    var r1 = Math.sqrt(eig.l1) * scale;
    var r2 = Math.sqrt(eig.l2) * scale;
    var cosA = Math.cos(eig.angle);
    var sinA = Math.sin(eig.angle);
    var steps = 64;
    ctx.beginPath();
    for (var i = 0; i <= steps; i++) {
      var th = (i / steps) * Math.PI * 2;
      var dx = r1 * Math.cos(th);
      var dy = r2 * Math.sin(th);
      var px = mx + dx * cosA - dy * sinA;
      var py = my + dx * sinA + dy * cosA;
      if (i === 0) ctx.moveTo(tx(px), ty(py));
      else ctx.lineTo(tx(px), ty(py));
    }
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.save();
      if (dash && dash.length) ctx.setLineDash(dash);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth || 1.5;
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawHistogram1D(ctx, values, minV, maxV, bins, drawBar) {
    if (!values.length) return;
    var counts = new Array(bins).fill(0);
    var span = maxV - minV || 1;
    for (var i = 0; i < values.length; i++) {
      var idx = Math.floor(((values[i] - minV) / span) * bins);
      if (idx >= 0 && idx < bins) counts[idx]++;
    }
    var maxC = Math.max.apply(null, counts) || 1;
    for (var b = 0; b < bins; b++) {
      drawBar(b, counts[b] / maxC);
    }
  }

  function renderPosterior() {
    var evt = getEvent();
    if (!evt) {
      drawEmptyState(canvases.post, state.error || 'Waiting for SBI explorer data');
      return;
    }
    var s = setupCanvas(canvases.post);
    if (!s) return;
    var ctx = s.ctx, w = s.w, h = s.h;
    var pal = themePalette();

    var keys = state.priorId === 'both' ? ['agnostic', 'sxs_alpha1'] : [state.priorId];
    var xs = [], ys = [];
    keys.forEach(function (k) {
      var p = getPrior(evt, k);
      if (p && Array.isArray(p.samples_m_chi)) {
        p.samples_m_chi.forEach(function (pt) {
          xs.push(pt[0]);
          ys.push(pt[1]);
        });
      }
      if (p && p.m_f_mean !== undefined && p.m_f_std !== undefined) {
        xs.push(p.m_f_mean - 2.3 * p.m_f_std, p.m_f_mean + 2.3 * p.m_f_std);
        ys.push(p.chi_f_mean - 2.3 * p.chi_f_std, p.chi_f_mean + 2.3 * p.chi_f_std);
      }
    });
    if (evt.ref_lvk) {
      xs.push(evt.ref_lvk.m_f_det);
      ys.push(evt.ref_lvk.chi_f);
    }
    if (!xs.length) {
      drawEmptyState(canvases.post, 'No posterior samples available for this selection.');
      return;
    }

    var minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs);
    var minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys);
    var padX = (maxX - minX) * 0.08 || 2;
    var padY = (maxY - minY) * 0.08 || 0.05;
    minX -= padX; maxX += padX;
    minY -= padY; maxY += padY;

    var ml = 52, mt = 14, mb = 38, mr = 14;
    var histSize = 48;
    var gap = 6;
    var pw = w - ml - mr - histSize - gap;
    var ph = h - mt - mb - histSize - gap;
    if (pw < 80 || ph < 80) {
      drawEmptyState(canvases.post, 'Resize panel to view posterior.');
      return;
    }
    var plotLeft = ml;
    var plotTop = mt + histSize + gap;

    function tx(v) { return plotLeft + ((v - minX) / (maxX - minX)) * pw; }
    function ty(v) { return plotTop + ph - ((v - minY) / (maxY - minY)) * ph; }

    // Grid & ticks on 2D panel
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    ctx.font = '10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = pal.muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (var i = 0; i <= 4; i++) {
      var gx = minX + (i / 4) * (maxX - minX);
      var px = tx(gx);
      ctx.beginPath(); ctx.moveTo(px, plotTop); ctx.lineTo(px, plotTop + ph); ctx.stroke();
      ctx.fillText(gx.toFixed(0), px, plotTop + ph + 5);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (var j = 0; j <= 4; j++) {
      var gy = minY + (j / 4) * (maxY - minY);
      var py = ty(gy);
      ctx.beginPath(); ctx.moveTo(plotLeft, py); ctx.lineTo(plotLeft + pw, py); ctx.stroke();
      ctx.fillText(gy.toFixed(2), plotLeft - 6, py);
    }

    // Clip to 2D panel for ellipses & scatter
    ctx.save();
    ctx.beginPath();
    ctx.rect(plotLeft, plotTop, pw, ph);
    ctx.clip();

    // Filled 90% then 68% covariance ellipses
    keys.forEach(function (k) {
      var p = getPrior(evt, k);
      var cov = safeCov2x2(p);
      if (!p || !cov) return;
      var isSxs = k === 'sxs_alpha1';
      drawCovEllipse(
        ctx, p.m_f_mean, p.chi_f_mean, cov, CHI2_90, tx, ty,
        isSxs ? 'rgba(199, 91, 57, 0.14)' : 'rgba(79, 109, 143, 0.14)',
        isSxs ? 'rgba(199, 91, 57, 0.72)' : 'rgba(79, 109, 143, 0.72)',
        1.0, [4, 3]
      );
      drawCovEllipse(
        ctx, p.m_f_mean, p.chi_f_mean, cov, CHI2_68, tx, ty,
        isSxs ? 'rgba(199, 91, 57, 0.24)' : 'rgba(79, 109, 143, 0.24)',
        isSxs ? COLOR_SXS1 : COLOR_AGNOSTIC,
        1.75
      );
    });

    // Higher-contrast scatter dots
    keys.forEach(function (k) {
      var p = getPrior(evt, k);
      if (!p || !Array.isArray(p.samples_m_chi)) return;
      ctx.fillStyle = k === 'sxs_alpha1' ? 'rgba(199, 91, 57, 0.42)' : 'rgba(79, 109, 143, 0.40)';
      p.samples_m_chi.forEach(function (pt) {
        ctx.beginPath();
        ctx.arc(tx(pt[0]), ty(pt[1]), 2.5, 0, Math.PI * 2);
        ctx.fill();
      });
    });

    ctx.restore();

    // Panel border
    ctx.strokeStyle = pal.axis;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(plotLeft, plotTop, pw, ph);

    // 1D Marginals: top (M_f) and right (chi_f)
    var bins = 18;
    var topBottom = plotTop - gap;
    var rightLeft = plotLeft + pw + gap;

    ctx.strokeStyle = pal.axis;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(plotLeft, topBottom); ctx.lineTo(plotLeft + pw, topBottom);
    ctx.moveTo(rightLeft, plotTop); ctx.lineTo(rightLeft, plotTop + ph);
    ctx.stroke();

    keys.forEach(function (k) {
      var p = getPrior(evt, k);
      if (!p || !Array.isArray(p.samples_m_chi)) return;
      var mVals = p.samples_m_chi.map(function (pt) { return pt[0]; });
      var cVals = p.samples_m_chi.map(function (pt) { return pt[1]; });
      var isSxs = k === 'sxs_alpha1';
      var fill = isSxs ? 'rgba(199, 91, 57, 0.38)' : 'rgba(79, 109, 143, 0.36)';
      var stroke = isSxs ? COLOR_SXS1 : COLOR_AGNOSTIC;

      var bw = pw / bins;
      drawHistogram1D(ctx, mVals, minX, maxX, bins, function (b, norm) {
        var bh = norm * (histSize - 4);
        if (bh <= 0) return;
        ctx.fillStyle = fill;
        ctx.fillRect(plotLeft + b * bw, topBottom - bh, bw - 0.5, bh);
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 0.8;
        ctx.strokeRect(plotLeft + b * bw, topBottom - bh, bw - 0.5, bh);
      });

      var bhY = ph / bins;
      drawHistogram1D(ctx, cVals, minY, maxY, bins, function (b, norm) {
        var bLen = norm * (histSize - 4);
        if (bLen <= 0) return;
        var yTop = plotTop + ph - (b + 1) * bhY;
        ctx.fillStyle = fill;
        ctx.fillRect(rightLeft, yTop, bLen, bhY - 0.5);
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 0.8;
        ctx.strokeRect(rightLeft, yTop, bLen, bhY - 0.5);
      });
    });

    // Reference marker
    if (evt.ref_lvk) {
      var rx = tx(evt.ref_lvk.m_f_det);
      var ry = ty(evt.ref_lvk.chi_f);
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = COLOR_REF;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(rx, topBottom); ctx.lineTo(rx, topBottom - histSize + 2);
      ctx.moveTo(rightLeft, ry); ctx.lineTo(rightLeft + histSize - 2, ry);
      ctx.stroke();
      ctx.restore();
      drawStar(ctx, rx, ry, 7.5, 3.4, COLOR_REF, pal.ink);
    }

    // Axis labels
    ctx.fillStyle = pal.inkSoft;
    ctx.font = '12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('M\u2098 (detector frame, M\u2609)'.replace('\u2098', '\u1da0'), plotLeft + pw / 2, h - 5);
    ctx.save();
    ctx.translate(12, plotTop + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('\u03c7\u1da0 (remnant spin)', 0, 0);
    ctx.restore();
  }

  function renderWaveforms() {
    var evt = getEvent();
    var t = state.data && state.data.t_ms;
    if (!evt || !Array.isArray(t) || !t.length) {
      drawEmptyState(canvases.wave, state.error || 'Waiting for waveform data');
      return;
    }
    var s = setupCanvas(canvases.wave);
    if (!s) return;
    var ctx = s.ctx, w = s.w, h = s.h;
    var pal = themePalette();

    var keys = state.priorId === 'both' ? ['agnostic', 'sxs_alpha1'] : [state.priorId];
    var detectors = [
      { id: 'H1', strain: evt.d_white_h1 || [], medKey: 'h1_pred_med', p05Key: 'h1_pred_p05', p95Key: 'h1_pred_p95' },
      { id: 'L1', strain: evt.d_white_l1 || [], medKey: 'l1_pred_med', p05Key: 'l1_pred_p05', p95Key: 'l1_pred_p95' }
    ];

    var ml = 46, mr = 14, mt = 14, mb = 36, gap = 18;
    var panelH = (h - mt - mb - gap) / 2;
    var pw = w - ml - mr;
    var maxLimit = state.waveMaxMs || 25;
    var maxIdx = t.length;
    for (var kIdx = 0; kIdx < t.length; kIdx++) {
      if (t[kIdx] > maxLimit) { maxIdx = kIdx; break; }
    }
    if (maxIdx < 2) maxIdx = t.length;
    var tView = t.slice(0, maxIdx);
    var minT = tView[0], maxT = tView[tView.length - 1];
    function tx(v) { return ml + ((v - minT) / (maxT - minT || 1)) * pw; }

    detectors.forEach(function (det, idx) {
      var top = mt + idx * (panelH + gap);
      var maxAbs = 1;
      det.strain.slice(0, maxIdx).forEach(function (v) { maxAbs = Math.max(maxAbs, Math.abs(v)); });
      keys.forEach(function (k) {
        var p = getPrior(evt, k);
        if (!p) return;
        (p[det.p05Key] || []).slice(0, maxIdx).forEach(function (v) { maxAbs = Math.max(maxAbs, Math.abs(v)); });
        (p[det.p95Key] || []).slice(0, maxIdx).forEach(function (v) { maxAbs = Math.max(maxAbs, Math.abs(v)); });
      });
      maxAbs *= 1.14;
      function ty(v) { return top + panelH / 2 - (v / maxAbs) * (panelH / 2); }

      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ml, ty(0)); ctx.lineTo(ml + pw, ty(0));
      ctx.stroke();

      ctx.strokeStyle = pal.axis;
      ctx.strokeRect(ml, top, pw, panelH);

      ctx.fillStyle = pal.inkSoft;
      ctx.font = 'bold 11px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(det.id, ml + 8, top + 6);

      // Y ticks
      ctx.fillStyle = pal.muted;
      ctx.font = '10px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText((maxAbs / 1.14).toFixed(1), ml - 5, top + 10);
      ctx.fillText('0', ml - 5, ty(0));
      ctx.fillText((-maxAbs / 1.14).toFixed(1), ml - 5, top + panelH - 10);

      // 90% credible bands
      keys.forEach(function (k) {
        var p = getPrior(evt, k);
        if (!p || !Array.isArray(p[det.p05Key]) || !Array.isArray(p[det.p95Key])) return;
        var p05 = p[det.p05Key], p95 = p[det.p95Key];
        ctx.fillStyle = k === 'sxs_alpha1' ? 'rgba(199, 91, 57, 0.22)' : 'rgba(79, 109, 143, 0.22)';
        ctx.beginPath();
        for (var i = 0; i < tView.length && i < p95.length; i++) {
          var px = tx(tView[i]), py = ty(p95[i]);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        for (var j = Math.min(tView.length, p05.length) - 1; j >= 0; j--) {
          ctx.lineTo(tx(tView[j]), ty(p05[j]));
        }
        ctx.closePath();
        ctx.fill();
      });

      // Real whitened data trace
      if (det.strain.length) {
        ctx.strokeStyle = pal.muted;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        for (var i = 0; i < tView.length && i < det.strain.length; i++) {
          var sx = tx(tView[i]), sy = ty(det.strain[i]);
          if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }

      // Median traces
      keys.forEach(function (k) {
        var p = getPrior(evt, k);
        if (!p || !Array.isArray(p[det.medKey])) return;
        var med = p[det.medKey];
        ctx.strokeStyle = k === 'sxs_alpha1' ? COLOR_SXS1 : COLOR_AGNOSTIC;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (var i = 0; i < tView.length && i < med.length; i++) {
          var mx = tx(tView[i]), my = ty(med[i]);
          if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
        }
        ctx.stroke();
      });
    });

    // X ticks on bottom panel
    ctx.fillStyle = pal.muted;
    ctx.font = '10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (var ti = 0; ti <= 4; ti++) {
      var tv = minT + (ti / 4) * (maxT - minT);
      ctx.fillText(tv.toFixed(0), tx(tv), mt + 2 * panelH + gap + 4);
    }

    ctx.fillStyle = pal.inkSoft;
    ctx.font = '12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('Time since t\u2080 (ms)', ml + pw / 2, h - 4);
  }

  function drawAxes(ctx, pal, ml, mt, pw, ph, minX, maxX, minY, maxY, xLabel, yLabel, xDigits, yDigits) {
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    ctx.font = '10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = pal.muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (var i = 0; i <= 4; i++) {
      var gx = minX + (i / 4) * (maxX - minX);
      var px = ml + (i / 4) * pw;
      ctx.beginPath(); ctx.moveTo(px, mt); ctx.lineTo(px, mt + ph); ctx.stroke();
      ctx.fillText(gx.toFixed(xDigits !== undefined ? xDigits : 1), px, mt + ph + 5);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (var j = 0; j <= 4; j++) {
      var gy = minY + (j / 4) * (maxY - minY);
      var py = mt + ph - (j / 4) * ph;
      ctx.beginPath(); ctx.moveTo(ml, py); ctx.lineTo(ml + pw, py); ctx.stroke();
      ctx.fillText(gy.toFixed(yDigits !== undefined ? yDigits : 2), ml - 6, py);
    }
    ctx.strokeStyle = pal.axis;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(ml, mt); ctx.lineTo(ml, mt + ph); ctx.lineTo(ml + pw, mt + ph);
    ctx.stroke();

    ctx.fillStyle = pal.inkSoft;
    ctx.font = '12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(xLabel, ml + pw / 2, mt + ph + 38);
    ctx.save();
    ctx.translate(13, mt + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(yLabel, 0, 0);
    ctx.restore();
  }

  function drawSeries(ctx, xs, ys, tx, ty, color) {
    if (!xs.length || !ys.length) return;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (var i = 0; i < xs.length && i < ys.length; i++) {
      var px = tx(xs[i]), py = ty(ys[i]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    for (var j = 0; j < xs.length && j < ys.length; j++) {
      ctx.beginPath();
      ctx.arc(tx(xs[j]), ty(ys[j]), 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function renderBenchmarks() {
    var noteEl = document.getElementById('bench-note');
    var legendEl = document.getElementById('bench-legend');
    var capEl = document.getElementById('bench-caption');

    if (state.benchTab === 't0_bias') {
      noteEl.innerHTML = 'Median bias z-scores across start-time offsets t<sub>0</sub>/M<sub>f</sub> with shaded &lt;1&sigma; unbiased band.';
      legendEl.innerHTML =
        '<span class="sbi-legend-item"><span class="sbi-swatch" style="background:#4f6d8f;"></span>|z<sub>M</sub>|</span>' +
        '<span class="sbi-legend-item"><span class="sbi-swatch" style="background:#c75b39;"></span>|z<sub>&chi;</sub>|</span>' +
        '<span class="sbi-legend-item"><span class="sbi-swatch" style="background:#3f7a5e;"></span>&lt;1&sigma; unbiased zone</span>';
      if (capEl) {
        capEl.innerHTML = 'On full numerical-relativity <em>h</em><sub>22</sub>(<em>t</em>) injections, start times <em>t</em><sub>0</sub> &lt; 3&nbsp;<em>M<sub>f</sub></em> suffer systematic pull from unmodeled higher overtones (<em>n</em> &ge; 2), prompt response, and nonlinearities. Between 3 and 8&nbsp;<em>M<sub>f</sub></em>, median |<em>z<sub>M</sub></em>| and |<em>z<sub>&chi;</sub></em>| settle inside the unbiased &lt;1&sigma; window; beyond <em>t</em><sub>0</sub> &ge; 15&nbsp;<em>M<sub>f</sub></em>, exponential damping erodes overtone SNR.';
      }
    } else if (state.benchTab === 'prior_gain') {
      noteEl.innerHTML = '90% credible area (Area90) vs SNR comparing Agnostic, SXS (&alpha;=3), and SXS (&alpha;=1) priors with tightening ratio badges.';
      legendEl.innerHTML =
        '<span class="sbi-legend-item"><span class="sbi-swatch" style="background:#4f6d8f;"></span>Agnostic</span>' +
        '<span class="sbi-legend-item"><span class="sbi-swatch" style="background:#5f7161;"></span>SXS (&alpha;=3)</span>' +
        '<span class="sbi-legend-item"><span class="sbi-swatch" style="background:#c75b39;"></span>SXS (&alpha;=1)</span>';
      if (capEl) {
        capEl.innerHTML = 'Conditioning the overtone ratio <em>C</em><sub>221</sub>/<em>C</em><sub>220</sub> on the SXS factorization <em>C</em> = <em>E</em> &times; <em>T</em> breaks the amplitude&ndash;spin degeneracy at low-to-moderate SNR, shrinking the 90% credible area by up to 3.2&times; at SNR&nbsp;15 under &alpha;&nbsp;=&nbsp;1 while the relaxed &alpha;&nbsp;=&nbsp;3 prior interpolates smoothly. At high SNR (&ge;50), the likelihood dominates and all three priors converge.';
      }
    } else {
      noteEl.innerHTML = 'Grouped comparison of median |z<sub>M</sub>| and |z<sub>&chi;</sub>| between aligned-spin and precessing NR binaries.';
      legendEl.innerHTML =
        '<span class="sbi-legend-item"><span class="sbi-swatch" style="background:#4f6d8f;"></span>|z<sub>M</sub>|</span>' +
        '<span class="sbi-legend-item"><span class="sbi-swatch" style="background:#c75b39;"></span>|z<sub>&chi;</sub>|</span>' +
        '<span class="sbi-legend-item"><span class="sbi-swatch" style="background:#a97b1f;"></span>1&sigma; line</span>';
      if (capEl) {
        capEl.innerHTML = 'A source-factor prior calibrated exclusively on aligned-spin binaries remains unbiased on aligned mergers (|<em>z<sub>M</sub></em>| &lt; 1), but induces systematic remnant-mass bias on strongly precessing binaries whose (<em>&#8467;</em>&nbsp;=&nbsp;2,&nbsp;<em>m</em>) modes mix across frames&mdash;motivating remnant-frame (<em>&chi;&#770;<sub>f</sub></em>) two-component priors.';
      }
    }

    if (!state.data) {
      drawEmptyState(canvases.bench, state.error || 'Waiting for SBI explorer data');
      return;
    }

    var s = setupCanvas(canvases.bench);
    if (!s) return;
    var ctx = s.ctx, w = s.w, h = s.h;
    var pal = themePalette();
    var ml = 54, mr = 20, mt = 18, mb = 44;
    var pw = w - ml - mr, ph = h - mt - mb;

    if (state.benchTab === 't0_bias') {
      var rows = state.data.phase2_t0_scan || [];
      if (!rows.length) {
        drawEmptyState(canvases.bench, 'No t\u2080 bias scan data in JSON.');
        return;
      }
      var xs = rows.map(function (r) { return r.t0_over_mf; });
      var zM = rows.map(function (r) { return r.median_abs_z_M; });
      var zC = rows.map(function (r) { return r.median_abs_z_chi; });
      var minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs);
      var maxY = Math.max(1.5, Math.max.apply(null, zM.concat(zC))) * 1.15;
      function tx(v) { return ml + ((v - minX) / (maxX - minX || 1)) * pw; }
      function ty(v) { return mt + ph - (v / maxY) * ph; }

      // Green shaded <1 sigma unbiased band
      var yOne = ty(1);
      ctx.fillStyle = 'rgba(63, 122, 94, 0.14)';
      ctx.fillRect(ml, yOne, pw, (mt + ph) - yOne);

      drawAxes(ctx, pal, ml, mt, pw, ph, minX, maxX, 0, maxY, 't\u2080 / M\u1da0', 'Median |z-score|', 0, 2);

      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = COLOR_PASS;
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(ml, yOne); ctx.lineTo(ml + pw, yOne); ctx.stroke();
      ctx.restore();

      drawSeries(ctx, xs, zM, tx, ty, COLOR_AGNOSTIC);
      drawSeries(ctx, xs, zC, tx, ty, COLOR_SXS1);
    } else if (state.benchTab === 'prior_gain') {
      var snrRows = state.data.phase2_snr_sweep || [];
      if (!snrRows.length) {
        drawEmptyState(canvases.bench, 'No SNR sweep data in JSON.');
        return;
      }
      var snr = snrRows.map(function (r) { return r.snr; });
      var a0 = snrRows.map(function (r) { return r.agnostic ? r.agnostic.median_area90 : 0; });
      var a3 = snrRows.map(function (r) { return r.sxs_alpha3 ? r.sxs_alpha3.median_area90 : 0; });
      var a1 = snrRows.map(function (r) { return r.sxs_alpha1 ? r.sxs_alpha1.median_area90 : 0; });
      var minS = Math.min.apply(null, snr), maxS = Math.max.apply(null, snr);
      var maxA = Math.max(0.1, Math.max.apply(null, a0.concat(a3, a1))) * 1.2;
      function txS(v) { return ml + ((v - minS) / (maxS - minS || 1)) * pw; }
      function tyA(v) { return mt + ph - (v / maxA) * ph; }

      drawAxes(ctx, pal, ml, mt, pw, ph, minS, maxS, 0, maxA, 'Network SNR', 'Median 90% Area', 0, 2);
      drawSeries(ctx, snr, a0, txS, tyA, COLOR_AGNOSTIC);
      drawSeries(ctx, snr, a3, txS, tyA, COLOR_SXS3);
      drawSeries(ctx, snr, a1, txS, tyA, COLOR_SXS1);

      // Tightening ratio badges (Agnostic / SXS alpha=1)
      ctx.font = 'bold 10px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      for (var i = 0; i < snrRows.length; i++) {
        if (a0[i] > 0 && a1[i] > 0) {
          var ratio = (a0[i] / a1[i]).toFixed(1) + '\u00d7';
          var bx = txS(snr[i]);
          var by = Math.max(mt + 18, tyA(a0[i]) - 7);
          ctx.fillStyle = pal.panel;
          ctx.fillRect(bx - 18, by - 13, 36, 15);
          ctx.strokeStyle = COLOR_SXS1;
          ctx.lineWidth = 0.9;
          ctx.strokeRect(bx - 18, by - 13, 36, 15);
          ctx.fillStyle = COLOR_SXS1;
          ctx.fillText(ratio, bx, by);
        }
      }
    } else {
      var avp = state.data.phase2_aligned_vs_precessing;
      if (!avp || !avp.aligned || !avp.precessing) {
        drawEmptyState(canvases.bench, 'Aligned vs Precessing benchmark pending in JSON.');
        return;
      }
      var groups = [
        { label: 'Aligned', d: avp.aligned },
        { label: 'Precessing', d: avp.precessing }
      ];
      var maxZ = Math.max(1.4,
        avp.aligned.median_abs_z_M || 0,
        avp.aligned.median_abs_z_chi || 0,
        avp.precessing.median_abs_z_M || 0,
        avp.precessing.median_abs_z_chi || 0
      ) * 1.25;
      function tyZ(v) { return mt + ph - (v / maxZ) * ph; }

      drawAxes(ctx, pal, ml, mt, pw, ph, 0, 2, 0, maxZ, 'Binary spin configuration', 'Median |z-score|', 0, 2);

      // Cover numeric x-ticks with clean group labels
      ctx.fillStyle = pal.panel;
      ctx.fillRect(ml, mt + ph + 2, pw, 18);

      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = COLOR_REF;
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(ml, tyZ(1)); ctx.lineTo(ml + pw, tyZ(1)); ctx.stroke();
      ctx.restore();

      var barW = Math.min(44, pw * 0.14);
      groups.forEach(function (g, gi) {
        var cx = ml + (gi === 0 ? pw * 0.3 : pw * 0.7);
        var vals = [
          { v: g.d.median_abs_z_M || 0, color: COLOR_AGNOSTIC, dx: -barW / 2 - 4 },
          { v: g.d.median_abs_z_chi || 0, color: COLOR_SXS1, dx: barW / 2 + 4 }
        ];
        vals.forEach(function (item) {
          var top = tyZ(item.v);
          ctx.fillStyle = item.color;
          ctx.fillRect(cx + item.dx - barW / 2, top, barW, (mt + ph) - top);
          ctx.fillStyle = pal.ink;
          ctx.font = 'bold 10.5px ui-monospace, SFMono-Regular, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(item.v.toFixed(2), cx + item.dx, top - 3);
        });
        ctx.fillStyle = pal.inkSoft;
        ctx.font = 'bold 11.5px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        var essTxt = g.d.median_ess_pct !== undefined ? (' (ESS ' + fmt(g.d.median_ess_pct, 1) + '%)') : '';
        ctx.fillText(g.label + essTxt, cx, mt + ph + 5);
      });
    }
  }

  function renderDiagnostics() {
    var noteEl = document.getElementById('diag-note');
    var legendEl = document.getElementById('diag-legend');
    var capEl = document.getElementById('diag-caption');

    if (state.diagTab === 'pp_cal') {
      noteEl.innerHTML = 'KS p-values from simulation-based P&ndash;P calibration across all 6 ringdown parameters.';
      legendEl.innerHTML =
        '<span class="sbi-legend-item"><span class="sbi-swatch" style="background:#3f7a5e;"></span>Pass (p &ge; 0.05)</span>' +
        '<span class="sbi-legend-item"><span class="sbi-swatch" style="background:#c75b39;"></span>Fail (p &lt; 0.05)</span>' +
        '<span class="sbi-legend-item"><span class="sbi-swatch" style="background:#a97b1f;"></span>p = 0.05 threshold</span>';
      if (capEl) {
        capEl.innerHTML = 'Simulation-based rank-uniformity calibration tests whether true parameter ranks across synthetic injections are distributed uniformly on [0, 1]. Kolmogorov&ndash;Smirnov <em>p</em> &ge; 0.05 across all six parameters (<em>M<sub>f</sub></em>, <em>&chi;<sub>f</sub></em>, <em>x</em><sub>0</sub>, <em>y</em><sub>0</sub>, <em>x</em><sub>1</sub>, <em>y</em><sub>1</sub>) confirms that the OT-CFM neural proposal is unbiased prior to <code>DINGO-IS</code> reweighting.';
      }
    } else {
      noteEl.innerHTML = 'Log-log LIGO H1/L1 Amplitude Spectral Density (20&ndash;1800 Hz) with fundamental mode f<sub>220</sub> reference.';
      legendEl.innerHTML =
        '<span class="sbi-legend-item"><span class="sbi-swatch" style="background:#4f6d8f;"></span>H1 ASD</span>' +
        '<span class="sbi-legend-item"><span class="sbi-swatch" style="background:#c75b39;"></span>L1 ASD</span>' +
        '<span class="sbi-legend-item"><span class="sbi-swatch" style="background:#a97b1f;"></span>f<sub>220</sub> &approx; 251 Hz</span>';
      if (capEl) {
        capEl.innerHTML = 'Empirical off-source H1/L1 Amplitude Spectral Densities (ASD(<em>f</em>) = &radic;<em>S<sub>n</sub></em>(<em>f</em>)) characterize detector noise across frequency. Seismic motion dominates below 30&nbsp;Hz, narrow suspension-violin and calibration lines punctuate the mid-band, and the fundamental ringdown tones (<em>f</em><sub>220</sub> &approx; 251&nbsp;Hz for GW150914; &approx; 270&nbsp;Hz for GW250114) fall squarely inside LIGO&rsquo;s most sensitive quantum-shot and thermal bucket.';
      }
    }

    if (!state.data) {
      drawEmptyState(canvases.diag, state.error || 'Waiting for SBI explorer data');
      return;
    }

    var s = setupCanvas(canvases.diag);
    if (!s) return;
    var ctx = s.ctx, w = s.w, h = s.h;
    var pal = themePalette();
    var ml = 54, mr = 20, mt = 18, mb = 44;
    var pw = w - ml - mr, ph = h - mt - mb;

    if (state.diagTab === 'pp_cal') {
      var pp = state.data.phase2_pp_calibration;
      if (!pp || !pp.ks_pvalues) {
        drawEmptyState(canvases.diag, 'P\u2013P calibration data pending in JSON.');
        return;
      }
      var keys = Object.keys(pp.ks_pvalues);
      var labels = {
        M_f_det: 'M\u1da0',
        chi_f: '\u03c7\u1da0',
        x_0: 'x\u2080',
        y_0: 'y\u2080',
        x_1: 'x\u2081',
        y_1: 'y\u2081'
      };
      var maxP = 1.0;
      function tyP(v) { return mt + ph - (v / maxP) * ph; }

      // Grid
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      ctx.font = '10.5px ui-monospace, SFMono-Regular, monospace';
      ctx.fillStyle = pal.muted;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (var j = 0; j <= 4; j++) {
        var pv = j * 0.25;
        var py = tyP(pv);
        ctx.beginPath(); ctx.moveTo(ml, py); ctx.lineTo(ml + pw, py); ctx.stroke();
        ctx.fillText(pv.toFixed(2), ml - 6, py);
      }
      ctx.strokeStyle = pal.axis;
      ctx.lineWidth = 1.25;
      ctx.beginPath(); ctx.moveTo(ml, mt); ctx.lineTo(ml, mt + ph); ctx.lineTo(ml + pw, mt + ph); ctx.stroke();

      // p = 0.05 threshold
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = COLOR_REF;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(ml, tyP(0.05)); ctx.lineTo(ml + pw, tyP(0.05)); ctx.stroke();
      ctx.restore();

      var slot = pw / keys.length;
      var bw = Math.min(46, slot * 0.62);
      keys.forEach(function (k, i) {
        var v = pp.ks_pvalues[k];
        var cx = ml + (i + 0.5) * slot;
        var top = tyP(Math.min(1, v));
        ctx.fillStyle = v >= 0.05 ? COLOR_PASS : COLOR_SXS1;
        ctx.fillRect(cx - bw / 2, top, bw, (mt + ph) - top);
        ctx.fillStyle = pal.ink;
        ctx.font = 'bold 10.5px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(v.toFixed(2), cx, top - 3);
        ctx.fillStyle = pal.inkSoft;
        ctx.font = '12px system-ui, -apple-system, sans-serif';
        ctx.textBaseline = 'top';
        ctx.fillText(labels[k] || k, cx, mt + ph + 6);
      });

      ctx.fillStyle = pal.inkSoft;
      ctx.font = '11.5px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('Parameter (n = ' + (pp.n_injections || 100) + ' injections)', ml + pw / 2, h - 5);
      ctx.save();
      ctx.translate(13, mt + ph / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('KS p-value', 0, 0);
      ctx.restore();
    } else {
      var diag = state.data.diagnostics;
      if (!diag || !Array.isArray(diag.psd_freqs_hz) || !diag.psd_freqs_hz.length) {
        drawEmptyState(canvases.diag, 'LIGO H1/L1 ASD diagnostics pending in JSON.');
        return;
      }
      var freqs = diag.psd_freqs_hz;
      var h1 = diag.asd_h1 || [];
      var l1 = diag.asd_l1 || [];
      var fMin = 20, fMax = 1800;
      var logFMin = Math.log10(fMin), logFMax = Math.log10(fMax);

      var yLogs = [];
      for (var i = 0; i < freqs.length; i++) {
        if (freqs[i] >= fMin && freqs[i] <= fMax) {
          if (h1[i] > 0) yLogs.push(Math.log10(h1[i]));
          if (l1[i] > 0) yLogs.push(Math.log10(l1[i]));
        }
      }
      if (!yLogs.length) {
        drawEmptyState(canvases.diag, 'No valid ASD points in 20\u20131800 Hz band.');
        return;
      }
      var logYMin = Math.floor(Math.min.apply(null, yLogs) * 2) / 2;
      var logYMax = Math.ceil(Math.max.apply(null, yLogs) * 2) / 2;

      function txF(f) { return ml + ((Math.log10(f) - logFMin) / (logFMax - logFMin)) * pw; }
      function tyY(v) { return mt + ph - ((Math.log10(v) - logYMin) / (logYMax - logYMin)) * ph; }

      // Grid & ticks
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      ctx.font = '10.5px ui-monospace, SFMono-Regular, monospace';
      ctx.fillStyle = pal.muted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      [20, 50, 100, 250, 500, 1000, 1800].forEach(function (ft) {
        var px = txF(ft);
        ctx.beginPath(); ctx.moveTo(px, mt); ctx.lineTo(px, mt + ph); ctx.stroke();
        ctx.fillText(String(ft), px, mt + ph + 5);
      });
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (var e = Math.ceil(logYMin); e <= Math.floor(logYMax); e++) {
        var py = mt + ph - ((e - logYMin) / (logYMax - logYMin)) * ph;
        ctx.beginPath(); ctx.moveTo(ml, py); ctx.lineTo(ml + pw, py); ctx.stroke();
        ctx.fillText('1e' + e, ml - 6, py);
      }

      ctx.strokeStyle = pal.axis;
      ctx.lineWidth = 1.25;
      ctx.beginPath(); ctx.moveTo(ml, mt); ctx.lineTo(ml, mt + ph); ctx.lineTo(ml + pw, mt + ph); ctx.stroke();

      // Draw H1 & L1 curves
      [
        { arr: h1, color: COLOR_AGNOSTIC },
        { arr: l1, color: COLOR_SXS1 }
      ].forEach(function (ser) {
        ctx.strokeStyle = ser.color;
        ctx.lineWidth = 1.65;
        ctx.beginPath();
        var started = false;
        for (var i = 0; i < freqs.length && i < ser.arr.length; i++) {
          var fv = freqs[i], av = ser.arr[i];
          if (fv < fMin || fv > fMax || av <= 0) continue;
          var px = txF(fv), py = tyY(av);
          if (!started) { ctx.moveTo(px, py); started = true; }
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      });

      // Vertical f220 line
      var f220 = diag.f220_gw150914_hz || 251;
      var fx = txF(f220);
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = COLOR_REF;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(fx, mt); ctx.lineTo(fx, mt + ph); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = COLOR_REF;
      ctx.font = 'bold 10.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('f\u2082\u2082\u2080 \u2248 ' + f220.toFixed(0) + ' Hz', fx + 5, mt + 6);

      ctx.fillStyle = pal.inkSoft;
      ctx.font = '12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('Frequency (Hz)', ml + pw / 2, h - 5);
      ctx.save();
      ctx.translate(12, mt + ph / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('ASD (Hz\u207b\u00bd)', 0, 0);
      ctx.restore();
    }
  }

  function renderAll() {
    updateExplainer();
    updateInsight();
    updateMetrics();
    renderPosterior();
    renderWaveforms();
    renderBenchmarks();
    renderDiagnostics();
  }

  function bindControls() {
    document.querySelectorAll('[data-event]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.eventId = btn.getAttribute('data-event');
        document.querySelectorAll('[data-event]').forEach(function (b) {
          var active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        renderAll();
      });
    });

    document.querySelectorAll('[data-wave-max]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.waveMaxMs = Number(btn.getAttribute('data-wave-max')) || 25;
        document.querySelectorAll('[data-wave-max]').forEach(function (b) {
          var active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        renderWaveforms();
      });
    });

    document.querySelectorAll('[data-prior]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.priorId = btn.getAttribute('data-prior');
        document.querySelectorAll('[data-prior]').forEach(function (b) {
          b.classList.toggle('is-active', b === btn);
        });
        renderAll();
      });
    });

    document.querySelectorAll('[data-bench]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.benchTab = btn.getAttribute('data-bench');
        document.querySelectorAll('[data-bench]').forEach(function (b) {
          var active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        renderBenchmarks();
      });
    });

    document.querySelectorAll('[data-diag]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.diagTab = btn.getAttribute('data-diag');
        document.querySelectorAll('[data-diag]').forEach(function (b) {
          var active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        renderDiagnostics();
      });
    });

    var themeBtn = document.getElementById('sbi-theme-toggle');
    if (themeBtn) {
      function syncThemeBtn() {
        var isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        themeBtn.textContent = isDark ? 'Light mode' : 'Dark mode';
        themeBtn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
        themeBtn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
      }
      syncThemeBtn();
      themeBtn.addEventListener('click', function () {
        var root = document.documentElement;
        var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        if (next === 'dark') {
          root.setAttribute('data-theme', 'dark');
        } else {
          root.removeAttribute('data-theme');
        }
        try { localStorage.setItem('ringdown-theme', next); } catch (e) { /* ignore */ }
        syncThemeBtn();
        renderAll();
      });
    }
  }

  function observeResizes() {
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', renderAll);
      return;
    }
    var ro = new ResizeObserver(function () {
      renderAll();
    });
    Object.keys(canvases).forEach(function (k) {
      if (canvases[k] && canvases[k].parentElement) {
        ro.observe(canvases[k].parentElement);
      }
    });
  }

  function loadData() {
    fetch('../data/sbi_explorer.json')
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (json) {
        state.data = json;
        state.error = null;
        if (statusEl) statusEl.hidden = true;
        renderAll();
      })
      .catch(function (err) {
        state.data = null;
        state.error = 'SBI explorer dataset not available (' + err.message + ').';
        if (statusEl) {
          statusEl.hidden = false;
          statusEl.textContent = state.error;
        }
        renderAll();
      });
  }

  bindControls();
  observeResizes();
  renderAll();
  loadData();
})();
