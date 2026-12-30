/* Neural SBI Explorer — zero-dependency Canvas 2D renderer.
 * Reads ../data/sbi_explorer.json and renders:
 *   1. #sbi-post-canvas  — (M_f, chi_f) posterior scatter + LVK/NR reference
 *   2. #sbi-wave-canvas  — stacked H1/L1 whitened strain + 90% credible band
 *   3. #sbi-bench-canvas — Phase 2 full-NR benchmarks (t0 Bias Scan / Prior Gain vs SNR)
 */
(function () {
  'use strict';

  var COLOR_AGNOSTIC = '#4f6d8f';
  var COLOR_SXS1 = '#c75b39';
  var COLOR_SXS3 = '#5f7161';
  var COLOR_REF = '#a97b1f';

  var state = {
    data: null,
    error: null,
    eventId: 'gw150914',
    priorId: 'agnostic',
    benchTab: 't0_bias'
  };

  var canvases = {
    post: document.getElementById('sbi-post-canvas'),
    wave: document.getElementById('sbi-wave-canvas'),
    bench: document.getElementById('sbi-bench-canvas')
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
    s.ctx.font = '14px system-ui, -apple-system, sans-serif';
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

  function updateMetrics() {
    var evt = getEvent();
    var mfEl = document.getElementById('metric-mf');
    var chifEl = document.getElementById('metric-chif');
    var areaEl = document.getElementById('metric-area90');
    var essEl = document.getElementById('metric-ess');
    var lnbEl = document.getElementById('metric-lnb');

    if (!evt) {
      mfEl.textContent = '\u2014';
      chifEl.textContent = '\u2014';
      areaEl.textContent = '\u2014';
      essEl.textContent = '\u2014';
      lnbEl.textContent = '\u2014';
      return;
    }

    if (state.priorId === 'both') {
      var a = getPrior(evt, 'agnostic');
      var s = getPrior(evt, 'sxs_alpha1');
      mfEl.textContent = (a && s) ? (fmt(a.metrics && a.metrics.mf_median, 1) + ' / ' + fmt(s.metrics && s.metrics.mf_median, 1) + ' M\u2609') : '\u2014';
      chifEl.textContent = (a && s) ? (fmt(a.metrics && a.metrics.chif_median, 2) + ' / ' + fmt(s.metrics && s.metrics.chif_median, 2)) : '\u2014';
      areaEl.textContent = (a && s) ? (fmt(a.metrics && a.metrics.area90, 2) + ' / ' + fmt(s.metrics && s.metrics.area90, 2)) : '\u2014';
      essEl.textContent = (a && s) ? (fmt(a.metrics && a.metrics.ess, 0) + ' / ' + fmt(s.metrics && s.metrics.ess, 0)) : '\u2014';
      lnbEl.textContent = (a && s) ? (fmt(a.metrics && a.metrics.ln_b_221_220, 2) + ' / ' + fmt(s.metrics && s.metrics.ln_b_221_220, 2)) : '\u2014';
    } else {
      var p = getPrior(evt, state.priorId);
      var m = p && p.metrics ? p.metrics : {};
      mfEl.textContent = m.mf_median !== undefined ? (fmt(m.mf_median, 1) + ' M\u2609') : '\u2014';
      chifEl.textContent = m.chif_median !== undefined ? fmt(m.chif_median, 3) : '\u2014';
      areaEl.textContent = m.area90 !== undefined ? fmt(m.area90, 3) : '\u2014';
      essEl.textContent = m.ess !== undefined ? fmt(m.ess, 0) : '\u2014';
      lnbEl.textContent = m.ln_b_221_220 !== undefined ? fmt(m.ln_b_221_220, 2) : '\u2014';
    }
  }

  function renderPosterior() {
    var evt = getEvent();
    if (!evt) {
      drawEmptyState(canvases.post, state.error || 'Waiting for ../data/sbi_explorer.json');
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
      if (p && Array.isArray(p.samples)) {
        p.samples.forEach(function (pt) {
          xs.push(pt[0]);
          ys.push(pt[1]);
        });
      }
    });
    if (evt.reference) {
      xs.push(evt.reference.mf);
      ys.push(evt.reference.chif);
    }
    if (!xs.length) {
      drawEmptyState(canvases.post, 'No posterior samples available for this selection.');
      return;
    }

    var minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs);
    var minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys);
    var padX = (maxX - minX) * 0.1 || 2;
    var padY = (maxY - minY) * 0.1 || 0.05;
    minX -= padX; maxX += padX;
    minY -= padY; maxY += padY;

    var ml = 54, mr = 18, mt = 18, mb = 40;
    var pw = w - ml - mr, ph = h - mt - mb;
    function tx(v) { return ml + ((v - minX) / (maxX - minX)) * pw; }
    function ty(v) { return mt + ph - ((v - minY) / (maxY - minY)) * ph; }

    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    ctx.font = '11px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = pal.muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (var i = 0; i <= 4; i++) {
      var gx = minX + (i / 4) * (maxX - minX);
      var px = tx(gx);
      ctx.beginPath(); ctx.moveTo(px, mt); ctx.lineTo(px, mt + ph); ctx.stroke();
      ctx.fillText(gx.toFixed(1), px, mt + ph + 6);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (var j = 0; j <= 4; j++) {
      var gy = minY + (j / 4) * (maxY - minY);
      var py = ty(gy);
      ctx.beginPath(); ctx.moveTo(ml, py); ctx.lineTo(ml + pw, py); ctx.stroke();
      ctx.fillText(gy.toFixed(2), ml - 8, py);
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
    ctx.fillText('M_f (detector frame, M\u2609)', ml + pw / 2, h - 6);
    ctx.save();
    ctx.translate(14, mt + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('\u03c7_f (dimensionless spin)', 0, 0);
    ctx.restore();

    keys.forEach(function (k) {
      var p = getPrior(evt, k);
      if (!p || !Array.isArray(p.samples)) return;
      ctx.fillStyle = k === 'sxs_alpha1' ? 'rgba(199, 91, 57, 0.32)' : 'rgba(79, 109, 143, 0.32)';
      p.samples.forEach(function (pt) {
        ctx.beginPath();
        ctx.arc(tx(pt[0]), ty(pt[1]), 2.6, 0, Math.PI * 2);
        ctx.fill();
      });
    });

    if (evt.reference) {
      drawStar(ctx, tx(evt.reference.mf), ty(evt.reference.chif), 8, 3.6, COLOR_REF, pal.ink);
    }
  }

  function renderWaveforms() {
    var evt = getEvent();
    if (!evt || !evt.waveforms) {
      drawEmptyState(canvases.wave, state.error || 'Waiting for ../data/sbi_explorer.json');
      return;
    }
    var s = setupCanvas(canvases.wave);
    if (!s) return;
    var ctx = s.ctx, w = s.w, h = s.h;
    var pal = themePalette();
    var wf = evt.waveforms;
    var t = wf.time_ms || [];
    if (!t.length) {
      drawEmptyState(canvases.wave, 'No waveform data available.');
      return;
    }

    var keys = state.priorId === 'both' ? ['agnostic', 'sxs_alpha1'] : [state.priorId];
    var detectors = [
      { id: 'H1', label: 'H1', data: wf.H1 || {} },
      { id: 'L1', label: 'L1', data: wf.L1 || {} }
    ];

    var ml = 48, mr = 16, mt = 14, mb = 36, gap = 22;
    var panelH = (h - mt - mb - gap) / 2;
    var pw = w - ml - mr;
    var minT = t[0], maxT = t[t.length - 1];
    function tx(v) { return ml + ((v - minT) / (maxT - minT || 1)) * pw; }

    detectors.forEach(function (det, idx) {
      var top = mt + idx * (panelH + gap);
      var vals = [];
      if (Array.isArray(det.data.strain)) vals = vals.concat(det.data.strain);
      keys.forEach(function (k) {
        var b = det.data[k];
        if (b) {
          if (Array.isArray(b.q05)) vals = vals.concat(b.q05);
          if (Array.isArray(b.q95)) vals = vals.concat(b.q95);
        }
      });
      var maxAbs = Math.max(1, vals.reduce(function (m, v) { return Math.max(m, Math.abs(v)); }, 0)) * 1.15;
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
      ctx.fillText(det.label, ml + 8, top + 6);

      keys.forEach(function (k) {
        var band = det.data[k];
        if (!band || !Array.isArray(band.q05) || !Array.isArray(band.q95)) return;
        ctx.fillStyle = k === 'sxs_alpha1' ? 'rgba(199, 91, 57, 0.22)' : 'rgba(79, 109, 143, 0.22)';
        ctx.beginPath();
        for (var i = 0; i < t.length; i++) {
          var px = tx(t[i]), py = ty(band.q95[i]);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        for (var j = t.length - 1; j >= 0; j--) {
          ctx.lineTo(tx(t[j]), ty(band.q05[j]));
        }
        ctx.closePath();
        ctx.fill();
      });

      if (Array.isArray(det.data.strain)) {
        ctx.strokeStyle = pal.muted;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        for (var i = 0; i < t.length; i++) {
          var sx = tx(t[i]), sy = ty(det.data.strain[i]);
          if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }

      keys.forEach(function (k) {
        var band = det.data[k];
        if (!band || !Array.isArray(band.median)) return;
        ctx.strokeStyle = k === 'sxs_alpha1' ? COLOR_SXS1 : COLOR_AGNOSTIC;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (var i = 0; i < t.length; i++) {
          var mx = tx(t[i]), my = ty(band.median[i]);
          if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
        }
        ctx.stroke();
      });
    });

    ctx.fillStyle = pal.inkSoft;
    ctx.font = '12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('Time since t\u2080 (ms)', ml + pw / 2, h - 6);
  }

  function renderBenchmarks() {
    var b = state.data && state.data.benchmarks;
    var noteEl = document.getElementById('bench-note');
    var legendEl = document.getElementById('bench-legend');

    if (state.benchTab === 't0_bias') {
      noteEl.textContent = 'Bias z-scores |z(M_f)| and |z(\u03c7_f)| across start-time offsets t\u2080/M_f with 1\u03c3 reference line.';
      legendEl.innerHTML =
        '<span class="sbi-legend-item"><span class="sbi-swatch" style="background:#4f6d8f;"></span>|z(M_f)|</span>' +
        '<span class="sbi-legend-item"><span class="sbi-swatch" style="background:#c75b39;"></span>|z(\u03c7_f)|</span>' +
        '<span class="sbi-legend-item"><span class="sbi-swatch" style="background:#a97b1f;"></span>1\u03c3 threshold</span>';
    } else {
      noteEl.textContent = '90% credible area (Area90) vs SNR comparing Agnostic, SXS (\u03b1=3), and SXS (\u03b1=1) priors.';
      legendEl.innerHTML =
        '<span class="sbi-legend-item"><span class="sbi-swatch" style="background:#4f6d8f;"></span>Agnostic</span>' +
        '<span class="sbi-legend-item"><span class="sbi-swatch" style="background:#5f7161;"></span>SXS (\u03b1=3)</span>' +
        '<span class="sbi-legend-item"><span class="sbi-swatch" style="background:#c75b39;"></span>SXS (\u03b1=1)</span>';
    }

    if (!b) {
      drawEmptyState(canvases.bench, state.error || 'Waiting for ../data/sbi_explorer.json');
      return;
    }

    var s = setupCanvas(canvases.bench);
    if (!s) return;
    var ctx = s.ctx, w = s.w, h = s.h;
    var pal = themePalette();
    var ml = 56, mr = 24, mt = 20, mb = 44;
    var pw = w - ml - mr, ph = h - mt - mb;

    if (state.benchTab === 't0_bias' && b.t0_bias) {
      var x = b.t0_bias.t0_over_mf || [];
      var zmf = b.t0_bias.z_mf || [];
      var zcf = b.t0_bias.z_chif || [];
      if (!x.length) {
        drawEmptyState(canvases.bench, 'No t\u2080 bias scan data available.');
        return;
      }
      var minX = Math.min.apply(null, x), maxX = Math.max.apply(null, x);
      var maxY = Math.max(1.5, Math.max.apply(null, zmf.concat(zcf))) * 1.15;
      function tx(v) { return ml + ((v - minX) / (maxX - minX || 1)) * pw; }
      function ty(v) { return mt + ph - (v / maxY) * ph; }

      drawAxes(ctx, pal, ml, mt, pw, ph, minX, maxX, 0, maxY, 't\u2080 / M_f', '|z-score|');

      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = COLOR_REF;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(ml, ty(1)); ctx.lineTo(ml + pw, ty(1)); ctx.stroke();
      ctx.restore();

      drawSeries(ctx, x, zmf, tx, ty, COLOR_AGNOSTIC);
      drawSeries(ctx, x, zcf, tx, ty, COLOR_SXS1);
    } else if (state.benchTab === 'prior_gain' && b.prior_gain) {
      var snr = b.prior_gain.snr || [];
      var a0 = b.prior_gain.agnostic || [];
      var a3 = b.prior_gain.sxs_alpha3 || [];
      var a1 = b.prior_gain.sxs_alpha1 || [];
      if (!snr.length) {
        drawEmptyState(canvases.bench, 'No prior-gain data available.');
        return;
      }
      var minS = Math.min.apply(null, snr), maxS = Math.max.apply(null, snr);
      var maxA = Math.max(0.1, Math.max.apply(null, a0.concat(a3, a1))) * 1.15;
      function txS(v) { return ml + ((v - minS) / (maxS - minS || 1)) * pw; }
      function tyA(v) { return mt + ph - (v / maxA) * ph; }

      drawAxes(ctx, pal, ml, mt, pw, ph, minS, maxS, 0, maxA, 'Network SNR', 'Area90');
      drawSeries(ctx, snr, a0, txS, tyA, COLOR_AGNOSTIC);
      drawSeries(ctx, snr, a3, txS, tyA, COLOR_SXS3);
      drawSeries(ctx, snr, a1, txS, tyA, COLOR_SXS1);
    } else {
      drawEmptyState(canvases.bench, 'Benchmark series not present in JSON.');
    }
  }

  function drawAxes(ctx, pal, ml, mt, pw, ph, minX, maxX, minY, maxY, xLabel, yLabel) {
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    ctx.font = '11px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = pal.muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (var i = 0; i <= 4; i++) {
      var gx = minX + (i / 4) * (maxX - minX);
      var px = ml + (i / 4) * pw;
      ctx.beginPath(); ctx.moveTo(px, mt); ctx.lineTo(px, mt + ph); ctx.stroke();
      ctx.fillText(gx.toFixed(1), px, mt + ph + 6);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (var j = 0; j <= 4; j++) {
      var gy = minY + (j / 4) * (maxY - minY);
      var py = mt + ph - (j / 4) * ph;
      ctx.beginPath(); ctx.moveTo(ml, py); ctx.lineTo(ml + pw, py); ctx.stroke();
      ctx.fillText(gy.toFixed(2), ml - 8, py);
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
    ctx.translate(14, mt + ph / 2);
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

  function renderAll() {
    updateMetrics();
    renderPosterior();
    renderWaveforms();
    renderBenchmarks();
  }

  function bindControls() {
    document.querySelectorAll('[data-event]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.eventId = btn.getAttribute('data-event');
        document.querySelectorAll('[data-event]').forEach(function (b) {
          b.classList.toggle('is-active', b === btn);
        });
        renderAll();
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

    var themeBtn = document.getElementById('sbi-theme-toggle');
    if (themeBtn) {
      themeBtn.addEventListener('click', function () {
        var root = document.documentElement;
        var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        if (next === 'dark') {
          root.setAttribute('data-theme', 'dark');
        } else {
          root.removeAttribute('data-theme');
        }
        try { localStorage.setItem('ringdown-theme', next); } catch (e) { /* ignore */ }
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
        state.error = 'Data file ../data/sbi_explorer.json not yet available (' + err.message + ').';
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
