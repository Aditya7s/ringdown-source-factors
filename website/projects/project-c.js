/* project-c.js — interactive Canvas2D charts for Kerr Excitation (kerr-qnef) */
(function () {
  'use strict';

  var THEME_KEY = 'ringdown-theme';
  var state = { data: null, view: 'spin', spin: '0.7' };
  var excCanvas = document.getElementById('pc-exc-canvas');
  var gbCanvas = document.getElementById('pc-gb-canvas');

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
      blue: '#4f6d8f',
      clay: '#c75b39',
      gold: '#a97b1f'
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

  function drawExcitation() {
    var s = setupCanvas(excCanvas);
    if (!s || !state.data) return;
    var ctx = s.ctx, w = s.w, h = s.h, pal = palette();
    ctx.fillStyle = pal.panel;
    ctx.fillRect(0, 0, w, h);

    var ml = 54, mr = 18, mt = 20, mb = 42;
    var pw = w - ml - mr, ph = h - mt - mb;

    if (state.view === 'spin') {
      var rows = state.data.spin_sweep || [];
      var maxY = 9.0, minX = 0.0, maxX = 0.85;
      function tx(v) { return ml + ((v - minX) / (maxX - minX)) * pw; }
      function ty(v) { return mt + ph - (v / maxY) * ph; }

      ctx.strokeStyle = pal.grid;
      ctx.font = '10.5px ui-monospace, SFMono-Regular, monospace';
      ctx.fillStyle = pal.muted;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (var yi = 0; yi <= 4; yi++) {
        var yv = maxY * (yi / 4);
        ctx.beginPath(); ctx.moveTo(ml, ty(yv)); ctx.lineTo(ml + pw, ty(yv)); ctx.stroke();
        ctx.fillText(yv.toFixed(1), ml - 6, ty(yv));
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (var xi = 0; xi <= 4; xi++) {
        var xv = maxX * (xi / 4);
        ctx.beginPath(); ctx.moveTo(tx(xv), mt); ctx.lineTo(tx(xv), mt + ph); ctx.stroke();
        ctx.fillText(xv.toFixed(2), tx(xv), mt + ph + 6);
      }
      ctx.strokeStyle = pal.axis;
      ctx.beginPath(); ctx.moveTo(ml, mt); ctx.lineTo(ml, mt + ph); ctx.lineTo(ml + pw, mt + ph); ctx.stroke();

      // BBH:0305 spin marker
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = pal.gold;
      ctx.beginPath(); ctx.moveTo(tx(0.6921), mt); ctx.lineTo(tx(0.6921), mt + ph); ctx.stroke();
      ctx.restore();

      function line(key, col) {
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        rows.forEach(function (r, idx) {
          var x = tx(r.a), y = ty(r[key]);
          if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.stroke();
      }
      line('ratio_o', pal.blue);
      line('ratio_zb', pal.clay);

      ctx.fillStyle = pal.muted;
      ctx.textAlign = 'center';
      ctx.fillText('Kerr dimensionless spin a = J/M\u00b2', ml + pw / 2, h - 16);

      var cap = document.getElementById('pc-exc-caption');
      if (cap) {
        cap.innerHTML = 'As Kerr spin increases, the overtone excitation ratio |<em>E</em><sub>221</sub>/<em>E</em><sub>220</sub>| climbs sharply in both Oshita and Zhang&ndash;Berti&ndash;Cardoso conventions (dashed gold line marks BBH:0305 at <em>a</em> = 0.6921).';
      }
    } else {
      var lad = state.data.ladder || [];
      var maxL = 38.0;
      function tyL(v) { return mt + ph - (v / maxL) * ph; }
      ctx.strokeStyle = pal.grid;
      ctx.font = '10.5px ui-monospace, SFMono-Regular, monospace';
      ctx.fillStyle = pal.muted;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (var j = 0; j <= 4; j++) {
        var lv = maxL * (j / 4);
        ctx.beginPath(); ctx.moveTo(ml, tyL(lv)); ctx.lineTo(ml + pw, tyL(lv)); ctx.stroke();
        ctx.fillText(lv.toFixed(0), ml - 6, tyL(lv));
      }
      ctx.strokeStyle = pal.axis;
      ctx.beginPath(); ctx.moveTo(ml, mt); ctx.lineTo(ml, mt + ph); ctx.lineTo(ml + pw, mt + ph); ctx.stroke();

      var step = pw / (lad.length + 1);
      var bw = Math.min(20, step * 0.34);
      lad.forEach(function (r, i) {
        var cx = ml + step * (i + 0.5);
        ctx.fillStyle = pal.blue;
        ctx.fillRect(cx - bw - 1, tyL(r.e_ratio), bw, (mt + ph) - tyL(r.e_ratio));
        ctx.fillStyle = pal.clay;
        ctx.fillRect(cx + 1, tyL(r.c_ratio), bw, (mt + ph) - tyL(r.c_ratio));
        ctx.fillStyle = pal.muted;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText('n=' + r.n, cx, mt + ph + 7);
      });
      // Ordinary n=8 marker
      var x8 = ml + step * (lad.length + 0.5);
      var o8 = state.data.ordinary_n8;
      ctx.fillStyle = pal.gold;
      ctx.fillRect(x8 - bw / 2, tyL(o8.abs_e_zb), bw, (mt + ph) - tyL(o8.abs_e_zb));
      ctx.fillStyle = pal.muted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('n=8*', x8, mt + ph + 7);

      var capL = document.getElementById('pc-exc-caption');
      if (capL) {
        capL.innerHTML = 'BBH:0305 overtone ladder: intrinsic Kerr excitation <em>E<sub>n</sub></em>/<em>E</em><sub>0</sub> (blue) accounts for the dramatic peak around <em>n</em> = 4&ndash;5, while the source factor <em>T<sub>n</sub></em> remains O(1). Gold bar shows the ordinary <em>n</em> = 8 branch anchor (<em>a</em> = 0.7, |<em>E</em><sub>228</sub>| = 1.48 / 1.92).';
      }
    }
  }

  function drawGreybody() {
    var s = setupCanvas(gbCanvas);
    if (!s || !state.data || !state.data.greybody) return;
    var ctx = s.ctx, w = s.w, h = s.h, pal = palette();
    ctx.fillStyle = pal.panel;
    ctx.fillRect(0, 0, w, h);

    var entry = state.data.greybody[state.spin];
    if (!entry) return;
    var pts = entry.points;
    var ml = 54, mr = 18, mt = 20, mb = 42;
    var pw = w - ml - mr, ph = h - mt - mb;
    var minX = 0.04, maxX = 1.10, minY = -0.35, maxY = 1.35;
    function tx(v) { return ml + ((v - minX) / (maxX - minX)) * pw; }
    function ty(v) { return mt + ph - ((v - minY) / (maxY - minY)) * ph; }

    // Superradiant band shading
    if (entry.super_edge > minX) {
      var xEdge = tx(Math.min(entry.super_edge, maxX));
      ctx.fillStyle = 'rgba(169, 123, 31, 0.14)';
      ctx.fillRect(ml, mt, xEdge - ml, ph);
    }

    ctx.strokeStyle = pal.grid;
    ctx.font = '10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = pal.muted;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    [-0.2, 0.0, 0.5, 1.0, 1.2].forEach(function (yv) {
      ctx.beginPath(); ctx.moveTo(ml, ty(yv)); ctx.lineTo(ml + pw, ty(yv)); ctx.stroke();
      ctx.fillText(yv.toFixed(1), ml - 6, ty(yv));
    });
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [0.2, 0.4, 0.6, 0.8, 1.0].forEach(function (xv) {
      ctx.beginPath(); ctx.moveTo(tx(xv), mt); ctx.lineTo(tx(xv), mt + ph); ctx.stroke();
      ctx.fillText(xv.toFixed(1), tx(xv), mt + ph + 6);
    });
    ctx.strokeStyle = pal.axis;
    ctx.beginPath(); ctx.moveTo(ml, mt); ctx.lineTo(ml, mt + ph); ctx.lineTo(ml + pw, mt + ph); ctx.stroke();

    function curve(key, col) {
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      pts.forEach(function (p, i) {
        var x = tx(p.w), y = ty(p[key]);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
    curve('gamma', pal.blue);
    curve('r', pal.clay);

    ctx.fillStyle = pal.muted;
    ctx.textAlign = 'center';
    ctx.fillText('Real frequency M\u03c9', ml + pw / 2, h - 16);

    var cap = document.getElementById('pc-gb-caption');
    if (cap) {
      if (entry.a === 0) {
        cap.innerHTML = 'For Schwarzschild (<em>a</em> = 0), horizon angular velocity &Omega;<sub><em>H</em></sub> = 0 so there is no superradiant band: 0 &le; &Gamma;(&omega;) &le; 1 and &Gamma; + <em>R</em> = 1 everywhere.';
      } else {
        cap.innerHTML = 'For Kerr spin <em>a</em> = ' + entry.a.toFixed(1) + ', the shaded superradiant band spans 0 &lt; &omega; &lt; 2&Omega;<sub><em>H</em></sub> = ' + entry.super_edge.toFixed(3) + '/<em>M</em>, where wave scattering extracts rotational energy (&Gamma; &lt; 0, <em>R</em> &gt; 1) while preserving &Gamma; + <em>R</em> = 1.';
      }
    }
  }

  function renderAll() {
    drawExcitation();
    drawGreybody();
  }

  document.querySelectorAll('[data-pc-view]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.view = btn.getAttribute('data-pc-view');
      document.querySelectorAll('[data-pc-view]').forEach(function (b) { b.classList.toggle('is-active', b === btn); });
      drawExcitation();
    });
  });
  document.querySelectorAll('[data-pc-spin]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.spin = btn.getAttribute('data-pc-spin');
      document.querySelectorAll('[data-pc-spin]').forEach(function (b) { b.classList.toggle('is-active', b === btn); });
      drawGreybody();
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
  fetch('../data/project_c_qnef.json')
    .then(function (r) { return r.json(); })
    .then(function (d) { state.data = d; renderAll(); })
    .catch(function () {});
})();
