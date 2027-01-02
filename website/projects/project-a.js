/* project-a.js — interactive Canvas2D charts for SXS Source Factors (sxs-source-factors) */
(function () {
  'use strict';

  var THEME_KEY = 'ringdown-theme';
  var state = { data: null, mode: 't_ratio', group: 'all', split: 'ood_q35_q95' };
  var scatterCanvas = document.getElementById('pa-scatter-canvas');
  var benchCanvas = document.getElementById('pa-bench-canvas');

  function isDark() {
    return document.documentElement.getAttribute('data-theme') === 'dark';
  }

  function palette() {
    var dark = isDark();
    return {
      panel: dark ? '#131720' : '#fbf9f3',
      ink: dark ? '#ece8df' : '#141311',
      muted: dark ? '#96a0b2' : '#524a40',
      grid: dark ? 'rgba(218,226,238,0.12)' : 'rgba(20,19,17,0.12)',
      axis: dark ? 'rgba(218,226,238,0.38)' : 'rgba(20,19,17,0.40)',
      aligned: '#4f6d8f',
      precessing: dark ? '#8b95a6' : '#6c737f',
      ood: '#c75b39'
    };
  }

  function syncThemeBtn() {
    var btn = document.getElementById('proj-theme-toggle');
    if (!btn) return;
    var dark = isDark();
    btn.textContent = dark ? 'Light mode' : 'Dark mode';
    btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
    btn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
  }

  function setupCanvas(canvas) {
    if (!canvas) return null;
    var rect = canvas.getBoundingClientRect();
    var w = Math.max(260, Math.floor(rect.width));
    var h = Math.max(220, Math.floor(rect.height));
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h };
  }

  function drawScatter() {
    var s = setupCanvas(scatterCanvas);
    if (!s || !state.data) return;
    var ctx = s.ctx, w = s.w, h = s.h, pal = palette();
    ctx.fillStyle = pal.panel;
    ctx.fillRect(0, 0, w, h);

    var ml = 54, mr = 18, mt = 18, mb = 40;
    var pw = w - ml - mr, ph = h - mt - mb;
    var rows = state.data.samples || [];
    var filtered = rows.filter(function (r) {
      return state.group === 'all' || r.group === state.group;
    });

    var minX = 0.0, maxX = 0.96;
    var minY = 0.0, maxY = state.mode === 't_ratio' ? 0.55 : 1.55;
    function tx(v) { return ml + ((v - minX) / (maxX - minX)) * pw; }
    function ty(v) { return mt + ph - ((v - minY) / (maxY - minY)) * ph; }

    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    ctx.font = '10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = pal.muted;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (var yi = 0; yi <= 4; yi++) {
      var yv = minY + (maxY - minY) * (yi / 4);
      var py = ty(yv);
      ctx.beginPath(); ctx.moveTo(ml, py); ctx.lineTo(ml + pw, py); ctx.stroke();
      ctx.fillText(yv.toFixed(2), ml - 6, py);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (var xi = 0; xi <= 4; xi++) {
      var xv = minX + (maxX - minX) * (xi / 4);
      var px = tx(xv);
      ctx.beginPath(); ctx.moveTo(px, mt); ctx.lineTo(px, mt + ph); ctx.stroke();
      ctx.fillText(xv.toFixed(2), px, mt + ph + 6);
    }
    ctx.strokeStyle = pal.axis;
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(ml, mt); ctx.lineTo(ml, mt + ph); ctx.lineTo(ml + pw, mt + ph); ctx.stroke();

    ctx.fillStyle = pal.muted;
    ctx.textAlign = 'center';
    ctx.fillText('Remnant spin \u03c7f', ml + pw / 2, h - 16);

    filtered.forEach(function (r) {
      var col = r.group === 'ood' ? pal.ood : (r.group === 'aligned' ? pal.aligned : pal.precessing);
      if (state.mode === 't_ratio' || state.mode === 'both') {
        ctx.fillStyle = col;
        ctx.globalAlpha = r.group === 'ood' ? 0.92 : (r.group === 'aligned' ? 0.78 : 0.42);
        ctx.beginPath();
        ctx.arc(tx(r.chi_f), ty(r.t_ratio), r.group === 'ood' ? 4.2 : 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      if (state.mode === 'c_ratio' || state.mode === 'both') {
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.2;
        ctx.globalAlpha = r.group === 'ood' ? 0.9 : 0.48;
        ctx.beginPath();
        ctx.arc(tx(r.chi_f), ty(r.c_ratio), r.group === 'ood' ? 4.4 : 2.6, 0, Math.PI * 2);
        ctx.stroke();
      }
    });
    ctx.globalAlpha = 1;

    var cap = document.getElementById('pa-scatter-caption');
    if (cap) {
      if (state.mode === 't_ratio') {
        cap.innerHTML = 'Factorized |<em>T</em><sub>221</sub>/<em>T</em><sub>220</sub>| removes the steep Kerr excitation slope, collapsing aligned-spin binaries (blue, <em>n</em> = 158) onto a tight horizontal manifold around 0.266 (CV = 0.0132, 3.0&times; narrower than raw <em>C</em>).';
      } else if (state.mode === 'c_ratio') {
        cap.innerHTML = 'Raw fitted |<em>C</em><sub>221</sub>/<em>C</em><sub>220</sub>| varies strongly with remnant spin &chi;<sub>f</sub> because the intrinsic Kerr overtone excitability <em>E</em><sub>221</sub>/<em>E</em><sub>220</sub> rises steeply toward high spin.';
      } else {
        cap.innerHTML = 'Overlaying raw |<em>C</em><sub>221</sub>/<em>C</em><sub>220</sub>| (hollow circles) against factorized |<em>T</em><sub>221</sub>/<em>T</em><sub>220</sub>| (solid dots) visualizes the vertical scale compression and spin-slope flattening across all 603 simulations.';
      }
    }
  }

  function drawBench() {
    var s = setupCanvas(benchCanvas);
    if (!s || !state.data || !state.data.benchmark) return;
    var ctx = s.ctx, w = s.w, h = s.h, pal = palette();
    ctx.fillStyle = pal.panel;
    ctx.fillRect(0, 0, w, h);

    var ml = 54, mr = 18, mt = 24, mb = 46;
    var pw = w - ml - mr, ph = h - mt - mb;
    var models = state.data.benchmark.models;
    var bars = [
      { label: 'GP-Raw', val: models['GP-Raw'][state.split].mae, col: pal.aligned },
      { label: 'GP-Fact.', val: models['GP-Factorized'][state.split].mae, col: pal.ood },
      { label: 'ResNet-Raw', val: models['ResNet-Raw'][state.split].mae, col: pal.aligned },
      { label: 'ResNet-Fact.', val: models['ResNet-Factorized'][state.split].mae, col: pal.ood }
    ];
    var maxY = state.split === 'ood_q35_q95' ? 0.34 : 0.16;
    function ty(v) { return mt + ph - (v / maxY) * ph; }

    ctx.strokeStyle = pal.grid;
    ctx.font = '10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = pal.muted;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (var i = 0; i <= 4; i++) {
      var yv = maxY * (i / 4);
      var py = ty(yv);
      ctx.beginPath(); ctx.moveTo(ml, py); ctx.lineTo(ml + pw, py); ctx.stroke();
      ctx.fillText(yv.toFixed(2), ml - 6, py);
    }
    ctx.strokeStyle = pal.axis;
    ctx.beginPath(); ctx.moveTo(ml, mt); ctx.lineTo(ml, mt + ph); ctx.lineTo(ml + pw, mt + ph); ctx.stroke();

    var step = pw / bars.length;
    var bw = Math.min(54, step * 0.56);
    bars.forEach(function (b, idx) {
      var cx = ml + step * (idx + 0.5);
      var top = ty(b.val);
      ctx.fillStyle = b.col;
      ctx.fillRect(cx - bw / 2, top, bw, (mt + ph) - top);
      ctx.fillStyle = pal.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(b.val.toFixed(4), cx, top - 4);
      ctx.fillStyle = pal.muted;
      ctx.textBaseline = 'top';
      ctx.fillText(b.label, cx, mt + ph + 8);
    });

    var cap = document.getElementById('pa-bench-caption');
    if (cap) {
      if (state.split === 'ood_q35_q95') {
        cap.innerHTML = 'Out-of-distribution mass-ratio extrapolation (<em>q</em> &le; 3 &rarr; 3.5&ndash;9.5): factoring out <em>E</em> cuts Gaussian-process MAE by <strong>30.1%</strong> (0.2872 &rarr; 0.2008; median relative error 38.85% &rarr; 26.91%), while single-seed ResNet shows the opposite bias under small-sample regularization.';
      } else {
        cap.innerHTML = 'In-distribution test split (<em>q</em> &le; 3, <em>n</em> = 118): <strong>GP-Factorized</strong> achieves the lowest MAE (0.0957 vs 0.1016 for GP-Raw, 0.1180 for ResNet-Raw, and 0.1308 for ResNet-Factorized).';
      }
    }
  }

  function renderAll() {
    drawScatter();
    drawBench();
  }

  document.querySelectorAll('[data-pa-mode]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.mode = btn.getAttribute('data-pa-mode');
      document.querySelectorAll('[data-pa-mode]').forEach(function (b) { b.classList.toggle('is-active', b === btn); });
      drawScatter();
    });
  });
  document.querySelectorAll('[data-pa-group]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.group = btn.getAttribute('data-pa-group');
      document.querySelectorAll('[data-pa-group]').forEach(function (b) { b.classList.toggle('is-active', b === btn); });
      drawScatter();
    });
  });
  document.querySelectorAll('[data-pa-split]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.split = btn.getAttribute('data-pa-split');
      document.querySelectorAll('[data-pa-split]').forEach(function (b) { b.classList.toggle('is-active', b === btn); });
      drawBench();
    });
  });

  var tBtn = document.getElementById('proj-theme-toggle');
  if (tBtn) {
    tBtn.addEventListener('click', function () {
      var next = isDark() ? 'light' : 'dark';
      if (next === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
      else document.documentElement.removeAttribute('data-theme');
      try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
      syncThemeBtn();
      renderAll();
    });
  }
  window.addEventListener('storage', function (ev) {
    if (ev && ev.key === THEME_KEY) {
      if (ev.newValue === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
      else document.documentElement.removeAttribute('data-theme');
      syncThemeBtn();
      renderAll();
    }
  });
  window.addEventListener('resize', renderAll);

  syncThemeBtn();
  fetch('../data/project_a_sxs.json')
    .then(function (r) { return r.json(); })
    .then(function (d) { state.data = d; renderAll(); })
    .catch(function () {});
})();
