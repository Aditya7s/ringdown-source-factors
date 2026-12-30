/*
 * mergersync.js — synced duo: binary merger shader (iframe, ../binary/)
 * beside a BBH:0305 spectrogram / chirp track (canvas), one shared clock.
 *
 * SYNC MAPPING (the contract):
 *   shared timeline u in [0,1] (24 s loop at 1x); binary time t_b = u
 *   (binary coalescence flash at t_b ~= 0.66, see ../binary/README.md).
 *   Waveform time t_rel (M units, rel. |h22| peak) warps piecewise:
 *     u in [0, 0.66]    -> t_rel in [-120, 0] M
 *     u in [0.66, 1]    -> t_rel in [0, +90] M
 *   Coalescence u=0.66 <-> t_rel=0 is the alignment anchor. The binary
 *   loop is stretched/schematic; the spectrogram window is real BBH:0305
 *   time. This warp is stated on the page, not hidden.
 *
 * URL contract (for GIF capture):
 *   ?t=<0..1>     start / set u
 *   ?still=1      ONE deterministic frame (no rAF loop): drives the iframe
 *                 once it is ready and draws the playhead at t. This page's
 *                 own rAF never runs, so stills are reproducible.
 *   ?view=spec|chirp   right-panel view (default spec)
 *   window.__MSYNC_STATS__ = {playing, u, tRel, view, phase} updated per frame.
 *   window.MergerSync = {computeState(u), getState(), TOTAL_SEC, U_COINC, ...}
 *                 computeState is pure (Node-checkable via module.exports).
 *
 * Iframe driving: parent calls contentWindow.BinaryMerger.setT(u) every
 * frame once the iframe API exists (same-origin; served over http). The
 * child's own clock is paused via its #binary-playpause button and its
 * chrome (title/back-link/transport) is hidden by an injected <style>,
 * both inside try/catch so any failure degrades to "still setT-driven,
 * child may drift slightly" plus a visible fallback note if the API
 * never appears.
 *
 * Right panel data: spectrogram_grid.json (precomputed by
 * build_spectrogram_grid.py; STFT recipe of
 * visuals/scripts/make_spectrogram_horizons_gifs.py on waveform.json h22,
 * plus chirp_track.json series). No dependencies.
 */
(function () {
  'use strict';

  /* ---------------- constants ---------------- */
  var TOTAL_SEC = 24.0;
  var U_COINC = 0.66;             /* binary coalescence u <-> t_rel = 0 */
  var T_MIN = -120.0, T_ZERO = 0.0, T_MAX = 90.0;
  var TRACK_END = 58.0;           /* f_inst white track stops at +58M (noise floor) */
  var CHIRP_X_MIN = -120.0, CHIRP_X_MAX = 120.0;
  var CHIRP_Y_MIN = -0.04, CHIRP_Y_MAX = 0.13;
  var REMNANT_F = 0.08846;        /* Re omega_220 / 2pi per M (labelled 0.0885/M) */
  var SPEC_F_MAX = 0.25;
  var CLIP_DB = -28.0;

  function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }

  /* ---------------- pure sync mapping (Node-checkable) ---------------- */
  function phaseOf(tRel) {
    if (tRel < -15) return { phase: 'Inspiral', phaseKey: 'inspiral' };
    if (tRel < 12) return { phase: 'Merger', phaseKey: 'merger' };
    return { phase: 'Ringdown', phaseKey: 'ringdown' };
  }
  function binaryStageOf(u) {
    if (u < 0.30) return 'orbit';
    if (u < 0.62) return 'inspiral';
    if (u < 0.70) return 'merger';
    return 'ringdown';
  }
  /* computeState(u) -> {u, t (=u, binary time), tRel, phase, phaseKey, binaryStage} */
  function computeState(u) {
    var uu = clamp((typeof u === 'number' && isFinite(u)) ? u : 0, 0, 1);
    var tRel;
    if (uu <= U_COINC) tRel = T_MIN + (T_ZERO - T_MIN) * (uu / U_COINC);
    else tRel = T_ZERO + (T_MAX - T_ZERO) * ((uu - U_COINC) / (1 - U_COINC));
    var ph = phaseOf(tRel);
    return {
      u: uu, t: uu, tRel: tRel,
      phase: ph.phase, phaseKey: ph.phaseKey,
      binaryStage: binaryStageOf(uu)
    };
  }

  function interp(xs, ys, x) {
    if (!xs || !ys || xs.length === 0 || x < xs[0] || x > xs[xs.length - 1]) return null;
    var lo = 0, hi = xs.length - 1;
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (xs[mid] <= x) lo = mid; else hi = mid; }
    var span = xs[hi] - xs[lo];
    if (span === 0) return ys[lo];
    return ys[lo] + (ys[hi] - ys[lo]) * ((x - xs[lo]) / span);
  }

  /* ---------------- viridis (11-stop approximation) ---------------- */
  var VIRIDIS_STOPS = [
    [0.000, 0x44, 0x01, 0x54], [0.125, 0x47, 0x2d, 0x7b], [0.250, 0x41, 0x44, 0x87],
    [0.375, 0x2a, 0x78, 0x8e], [0.500, 0x21, 0x91, 0x8c], [0.625, 0x22, 0xa8, 0x84],
    [0.750, 0x5e, 0xc9, 0x62], [0.875, 0xbd, 0xdf, 0x26], [1.000, 0xfd, 0xe7, 0x25]
  ];
  function viridis(s, out, idx) {
    s = clamp(s, 0, 1);
    for (var i = 1; i < VIRIDIS_STOPS.length; i++) {
      if (s <= VIRIDIS_STOPS[i][0]) {
        var a = VIRIDIS_STOPS[i - 1], b = VIRIDIS_STOPS[i];
        var f = (s - a[0]) / (b[0] - a[0]);
        out[idx] = Math.round(a[1] + (b[1] - a[1]) * f);
        out[idx + 1] = Math.round(a[2] + (b[2] - a[2]) * f);
        out[idx + 2] = Math.round(a[3] + (b[3] - a[3]) * f);
        out[idx + 3] = 255;
        return;
      }
    }
    var l = VIRIDIS_STOPS[VIRIDIS_STOPS.length - 1];
    out[idx] = l[1]; out[idx + 1] = l[2]; out[idx + 2] = l[3]; out[idx + 3] = 255;
  }
  function viridisCSS(s) {
    var tmp = [0, 0, 0, 0]; viridis(s, tmp, 0);
    return 'rgb(' + tmp[0] + ',' + tmp[1] + ',' + tmp[2] + ')';
  }

  /* ---------------- page wiring (browser only) ---------------- */
  function param(name) {
    try { return new URLSearchParams(window.location.search).get(name); } catch (e) { return null; }
  }

  function init() {
    var canvas = document.getElementById('msync-canvas');
    var chip = document.getElementById('msync-chip');
    var readout = document.getElementById('msync-readout');
    var scrub = document.getElementById('msync-scrub');
    var playBtn = document.getElementById('msync-playpause');
    var speedSel = document.getElementById('msync-speed');
    var iframe = document.getElementById('msync-binary-iframe');
    var fallback = document.getElementById('msync-binary-fallback');
    var rightTitle = document.getElementById('msync-right-title');
    var rightTag = document.getElementById('msync-right-tag');
    var rightCaption = document.getElementById('msync-right-caption');
    var viewBtns = {
      spec: document.getElementById('msync-view-spec'),
      chirp: document.getElementById('msync-view-chirp')
    };
    if (!canvas || !iframe) return;
    var ctx = canvas.getContext('2d');

    var stillMode = param('still') === '1';
    var reduced = false;
    try { reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* ignore */ }
    var tParam = parseFloat(param('t'));
    var hasT = isFinite(tParam);

    var view0 = param('view') === 'chirp' ? 'chirp' : 'spec';
    var state = {
      u: hasT ? clamp(tParam, 0, 1) : (reduced ? 0.35 : 0),
      paused: stillMode || reduced || hasT,
      speed: 1,
      view: view0
    };
    if (stillMode) state.paused = true;

    var grid = null;          /* spectrogram_grid.json contents */
    var specImg = null;       /* offscreen canvas of the STFT image */
    var dataError = null;

    /* ---------- stats / readout ---------- */
    window.__MSYNC_STATS__ = { playing: false, u: state.u, tRel: computeState(state.u).tRel, view: state.view, phase: 'Inspiral' };
    function fInstAt(tRel) {
      if (!grid) return null;
      if (state.view === 'chirp') return interp(grid.chirp_t, grid.chirp_f, tRel);
      if (tRel > TRACK_END) return null;   /* white track stopped at the noise floor */
      return interp(grid.track_t, grid.track_f, tRel);
    }
    function publish() {
      var st = computeState(state.u);
      var f = fInstAt(st.tRel);
      window.__MSYNC_STATS__.playing = !state.paused && !stillMode;
      window.__MSYNC_STATS__.u = st.u;
      window.__MSYNC_STATS__.tRel = st.tRel;
      window.__MSYNC_STATS__.view = state.view;
      window.__MSYNC_STATS__.phase = st.phase;
      var fTxt = (f === null || f === undefined) ? 'f<sub>inst</sub> = --'
        : (state.view === 'spec' && st.tRel > TRACK_END ? 'f<sub>inst</sub> = -- (noise floor)' : 'f<sub>inst</sub> = ' + f.toFixed(4) + '/M');
      if (chip) chip.innerHTML = 't<sub>rel</sub> = ' + (st.tRel >= 0 ? '+' : '') + st.tRel.toFixed(1) + 'M  |  ' + fTxt + '  |  ' + st.phase;
      if (readout) readout.innerHTML = 'u = ' + st.u.toFixed(3) + ' · t<sub>rel</sub> = ' + (st.tRel >= 0 ? '+' : '') + st.tRel.toFixed(1) + 'M · ' + st.phase + (state.view === 'chirp' ? ' · chirp view' : ' · spectrogram');
      if (scrub && document.activeElement !== scrub) scrub.value = String(Math.round(st.u * 1000));
      if (playBtn) {
        var playing = !state.paused && !stillMode;
        playBtn.textContent = playing ? 'Pause' : 'Play';
        playBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
      }
      return st;
    }

    /* ---------- iframe driving ---------- */
    var iframeReady = false, childCalmed = false;
    function calmChild(win) {
      if (childCalmed) return;
      try {
        var doc = win.document;
        if (!doc) return;
        /* hide the child's own chrome: this page owns the one transport */
        var st = doc.createElement('style');
        st.textContent = '.title-panel,.back-link,.bottom-stack{display:none!important}html,body{height:100%!important}';
        if (doc.head) doc.head.appendChild(st);
        /* pause the child's own clock so setT(u) is the only driver */
        var btn = doc.getElementById('binary-playpause');
        if (btn && btn.getAttribute('aria-pressed') === 'true') btn.click();
        childCalmed = true;
      } catch (e) { /* cross-origin etc.: setT still works, child may drift */ }
    }
    function driveBinary(u) {
      try {
        var win = iframe.contentWindow;
        if (win && win.BinaryMerger && typeof win.BinaryMerger.setT === 'function') {
          if (!iframeReady) {
            iframeReady = true;
            if (fallback) fallback.hidden = true;
            calmChild(win);
          }
          win.BinaryMerger.setT(u);
          return true;
        }
      } catch (e) { /* not ready / blocked */ }
      return false;
    }
    iframe.addEventListener('load', function () { driveBinary(state.u); });
    setTimeout(function () {
      if (!iframeReady && fallback) fallback.hidden = false;
    }, 6000);

    /* ---------- data ---------- */
    function buildSpecImage() {
      if (!grid || !grid.db || !grid.db.length) { specImg = null; return; }
      var rows = grid.db.length, cols = grid.db[0].length;
      var off = document.createElement('canvas');
      off.width = cols; off.height = rows;
      var octx = off.getContext('2d');
      var img = octx.createImageData(cols, rows);
      var rgba = new Uint8ClampedArray(4);
      for (var r = 0; r < rows; r++) {
        var y = rows - 1 - r;               /* row 0 = lowest f -> bottom */
        for (var c = 0; c < cols; c++) {
          var db = grid.db[r][c];
          var s = clamp((db - CLIP_DB) / (0 - CLIP_DB), 0, 1);
          viridis(s, rgba, 0);
          var idx = (y * cols + c) * 4;
          img.data[idx] = rgba[0]; img.data[idx + 1] = rgba[1];
          img.data[idx + 2] = rgba[2]; img.data[idx + 3] = 255;
        }
      }
      octx.putImageData(img, 0, 0);
      specImg = off;
    }
    function loadData() {
      fetch('spectrogram_grid.json', { credentials: 'same-origin' })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (d) { grid = d; buildSpecImage(); draw(); })
        .catch(function (err) {
          dataError = String(err && err.message ? err.message : err);
          draw();
        });
    }

    /* ---------- drawing helpers ---------- */
    var COLORS = {
      bg: '#060b16', plotBg: '#0d1526', grid: 'rgba(169,184,216,0.18)',
      tick: '#a9b8d8', label: '#e8eefc', yellow: '#f0e442', amber: '#ffb35c',
      accent2: '#8ec5ff', coral: '#ff8a75', inkLine: '#0e1626'
    };
    function fitCanvas() {
      var w = canvas.clientWidth || 0, h = canvas.clientHeight || 0;
      if (w <= 0 || h <= 0) return null;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w: w, h: h };
    }
    function drawAxes(plot, xMin, xMax, yMin, yMax, xTicks, yTicks, xFmt, yFmt, xlabel, ylabel) {
      ctx.save();
      ctx.strokeStyle = COLORS.grid; ctx.lineWidth = 1;
      ctx.fillStyle = COLORS.tick; ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      xTicks.forEach(function (tv) {
        var x = plot.l + (tv - xMin) / (xMax - xMin) * plot.w;
        ctx.beginPath(); ctx.moveTo(x, plot.t); ctx.lineTo(x, plot.t + plot.h); ctx.stroke();
        ctx.fillText(xFmt(tv), x, plot.t + plot.h + 5);
      });
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      yTicks.forEach(function (fv) {
        var y = plot.t + plot.h - (fv - yMin) / (yMax - yMin) * plot.h;
        ctx.beginPath(); ctx.moveTo(plot.l, y); ctx.lineTo(plot.l + plot.w, y); ctx.stroke();
        ctx.fillText(yFmt(fv), plot.l - 6, y);
      });
      ctx.fillStyle = COLORS.label; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillText(xlabel, plot.l + plot.w / 2, plot.t + plot.h + 20);
      ctx.save();
      ctx.translate(14, plot.t + plot.h / 2); ctx.rotate(-Math.PI / 2);
      ctx.fillText(ylabel, 0, 0);
      ctx.restore();
      ctx.restore();
    }
    function labelBox(x, y, text, align) {
      ctx.save();
      ctx.font = '600 11px system-ui, sans-serif';
      var tw = ctx.measureText(text).width;
      var bx = align === 'right' ? x - tw - 2 * 6 : x;
      ctx.fillStyle = 'rgba(8,14,28,0.88)';
      ctx.strokeStyle = 'rgba(150,185,255,0.4)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx, y - 9, tw + 12, 18, 5); else ctx.rect(bx, y - 9, tw + 12, 18);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = COLORS.label; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(text, bx + 6, y + 1);
      ctx.restore();
    }
    function pathSeries(xs, ys, xFn, yFn, upto) {
      ctx.beginPath();
      var started = false;
      for (var i = 0; i < xs.length; i++) {
        if (upto !== undefined && upto !== null && xs[i] > upto) break;
        var px = xFn(xs[i]), py = yFn(ys[i]);
        if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
      }
    }

    function drawSpec(st, dim) {
      var plot = { l: 56, t: 30, w: dim.w - 56 - 62, h: dim.h - 30 - 46 };
      if (plot.w < 60 || plot.h < 60) return;
      var xF = function (t) { return plot.l + (t - T_MIN) / (T_MAX - T_MIN) * plot.w; };
      var yF = function (f) { return plot.t + plot.h - (f / SPEC_F_MAX) * plot.h; };
      ctx.fillStyle = COLORS.bg; ctx.fillRect(0, 0, dim.w, dim.h);
      ctx.fillStyle = COLORS.plotBg; ctx.fillRect(plot.l, plot.t, plot.w, plot.h);

      /* clip everything data-ish to the plot */
      ctx.save();
      ctx.beginPath(); ctx.rect(plot.l, plot.t, plot.w, plot.h); ctx.clip();
      if (specImg) {
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(specImg, plot.l, plot.t, plot.w, plot.h);
      }
      /* noise-floor region past +58M */
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(xF(TRACK_END), plot.t, xF(T_MAX) - xF(TRACK_END), plot.h);
      /* future dimming (revealed left of the playhead only) */
      ctx.fillStyle = 'rgba(6,11,22,0.80)';
      ctx.fillRect(xF(st.tRel), plot.t, xF(T_MAX) - xF(st.tRel), plot.h);

      /* remnant (2,2,0) dashed line */
      ctx.strokeStyle = COLORS.yellow; ctx.lineWidth = 1.6; ctx.setLineDash([7, 5]);
      ctx.beginPath(); ctx.moveTo(plot.l, yF(REMNANT_F)); ctx.lineTo(plot.l + plot.w, yF(REMNANT_F)); ctx.stroke();
      ctx.setLineDash([]);
      /* track-stop dotted vline at +58M */
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.2; ctx.setLineDash([1.5, 4]);
      ctx.beginPath(); ctx.moveTo(xF(TRACK_END), plot.t); ctx.lineTo(xF(TRACK_END), plot.t + plot.h); ctx.stroke();
      ctx.setLineDash([]);
      /* merger vline at t=0 */
      ctx.strokeStyle = COLORS.coral; ctx.lineWidth = 1.6; ctx.setLineDash([7, 5]);
      ctx.beginPath(); ctx.moveTo(xF(0), plot.t); ctx.lineTo(xF(0), plot.t + plot.h); ctx.stroke();
      ctx.setLineDash([]);

      if (grid && grid.track_t) {
        /* future track (faint dashed) then revealed track (white on dark underlay) */
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1.4; ctx.setLineDash([4, 4]);
        ctx.beginPath();
        var startedF = false;
        for (var i = 0; i < grid.track_t.length; i++) {
          if (grid.track_t[i] < st.tRel) continue;
          var fx = xF(grid.track_t[i]), fy = yF(grid.track_f[i]);
          if (!startedF) { ctx.moveTo(fx, fy); startedF = true; } else ctx.lineTo(fx, fy);
        }
        ctx.stroke(); ctx.restore();
        var upto = Math.min(st.tRel, TRACK_END);
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.strokeStyle = COLORS.inkLine; ctx.lineWidth = 4.2;
        pathSeries(grid.track_t, grid.track_f, xF, yF, upto); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.0;
        pathSeries(grid.track_t, grid.track_f, xF, yF, upto); ctx.stroke();
        if (st.tRel >= T_MIN && st.tRel <= TRACK_END) {
          var fv = interp(grid.track_t, grid.track_f, st.tRel);
          if (fv !== null) {
            ctx.beginPath(); ctx.arc(xF(st.tRel), yF(fv), 4.5, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff'; ctx.fill();
            ctx.strokeStyle = COLORS.inkLine; ctx.lineWidth = 1.5; ctx.stroke();
          }
        }
      }
      /* playhead */
      ctx.lineCap = 'butt';
      ctx.strokeStyle = 'rgba(10,17,32,0.85)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(xF(st.tRel), plot.t); ctx.lineTo(xF(st.tRel), plot.t + plot.h); ctx.stroke();
      ctx.strokeStyle = COLORS.yellow; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(xF(st.tRel), plot.t); ctx.lineTo(xF(st.tRel), plot.t + plot.h); ctx.stroke();
      ctx.restore();

      drawAxes(plot, T_MIN, T_MAX, 0, SPEC_F_MAX,
        [-120, -90, -60, -30, 0, 30, 60, 90], [0, 0.05, 0.10, 0.15, 0.20, 0.25],
        function (v) { return String(v); },
        function (v) { return v.toFixed(2); },
        'Time from merger peak, t - t_peak [M]', 'Frequency f [1/M]');

      /* colour bar */
      var cbx = plot.l + plot.w + 12, cbw = 12, cbt = plot.t, cbh = plot.h;
      var grad = ctx.createLinearGradient(0, cbt + cbh, 0, cbt);
      VIRIDIS_STOPS.forEach(function (s) {
        grad.addColorStop(s[0], 'rgb(' + s[1] + ',' + s[2] + ',' + s[3] + ')');
      });
      ctx.fillStyle = grad; ctx.fillRect(cbx, cbt, cbw, cbh);
      ctx.strokeStyle = 'rgba(150,185,255,0.5)'; ctx.lineWidth = 1; ctx.strokeRect(cbx, cbt, cbw, cbh);
      ctx.fillStyle = COLORS.tick; ctx.font = '10px system-ui, sans-serif';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText('0', cbx + cbw + 3, cbt);
      ctx.fillText('-28', cbx + cbw + 3, cbt + cbh);
      ctx.fillText('dB', cbx, cbt - 10);

      labelBox(xF(0) + 5, plot.t + 12, 'merger t=0', 'left');
      labelBox(plot.l + plot.w - 4, yF(REMNANT_F) - 13, 'remnant (2,2,0) 0.0885/M', 'right');
      labelBox(xF(TRACK_END) - 3, plot.t + plot.h - 12, 'f_inst stops +58M', 'right');
      if (dataError) {
        ctx.fillStyle = COLORS.label; ctx.font = '13px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('Spectrogram data failed to load (' + dataError + ')', dim.w / 2, dim.h / 2);
      } else if (!grid) {
        ctx.fillStyle = COLORS.tick; ctx.font = '13px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('Loading spectrogram_grid.json …', dim.w / 2, dim.h / 2);
      }
    }

    function drawChirp(st, dim) {
      var plot = { l: 56, t: 30, w: dim.w - 56 - 18, h: dim.h - 30 - 46 };
      if (plot.w < 60 || plot.h < 60) return;
      var xF = function (t) { return plot.l + (t - CHIRP_X_MIN) / (CHIRP_X_MAX - CHIRP_X_MIN) * plot.w; };
      var yF = function (f) { return plot.t + plot.h - (f - CHIRP_Y_MIN) / (CHIRP_Y_MAX - CHIRP_Y_MIN) * plot.h; };
      ctx.fillStyle = COLORS.bg; ctx.fillRect(0, 0, dim.w, dim.h);
      ctx.fillStyle = COLORS.plotBg; ctx.fillRect(plot.l, plot.t, plot.w, plot.h);

      ctx.save();
      ctx.beginPath(); ctx.rect(plot.l, plot.t, plot.w, plot.h); ctx.clip();
      /* remnant asymptote */
      ctx.strokeStyle = COLORS.yellow; ctx.lineWidth = 1.6; ctx.setLineDash([7, 5]);
      ctx.beginPath(); ctx.moveTo(plot.l, yF(REMNANT_F)); ctx.lineTo(plot.l + plot.w, yF(REMNANT_F)); ctx.stroke();
      ctx.setLineDash([]);
      /* zero line + merger vline */
      ctx.strokeStyle = 'rgba(232,238,252,0.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(plot.l, yF(0)); ctx.lineTo(plot.l + plot.w, yF(0)); ctx.stroke();
      ctx.strokeStyle = COLORS.coral; ctx.lineWidth = 1.6; ctx.setLineDash([7, 5]);
      ctx.beginPath(); ctx.moveTo(xF(0), plot.t); ctx.lineTo(xF(0), plot.t + plot.h); ctx.stroke();
      ctx.setLineDash([]);
      /* noise-floor shading past +80M */
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(xF(80), plot.t, xF(CHIRP_X_MAX) - xF(80), plot.h);

      if (grid && grid.chirp_t) {
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        /* full raw tail, faint (future context) */
        ctx.strokeStyle = 'rgba(142,197,255,0.45)'; ctx.lineWidth = 1.5;
        pathSeries(grid.chirp_t, grid.chirp_f, xF, yF, null); ctx.stroke();
        /* revealed portion up to the playhead, bright */
        ctx.strokeStyle = COLORS.amber; ctx.lineWidth = 2.6;
        pathSeries(grid.chirp_t, grid.chirp_f, xF, yF, st.tRel); ctx.stroke();
        var fv = interp(grid.chirp_t, grid.chirp_f, st.tRel);
        if (fv !== null) {
          var cy = clamp(yF(fv), plot.t + 2, plot.t + plot.h - 2);
          ctx.beginPath(); ctx.arc(xF(st.tRel), cy, 6, 0, Math.PI * 2);
          ctx.fillStyle = COLORS.amber; ctx.fill();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
        }
      }
      /* playhead */
      ctx.strokeStyle = 'rgba(10,17,32,0.85)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(xF(st.tRel), plot.t); ctx.lineTo(xF(st.tRel), plot.t + plot.h); ctx.stroke();
      ctx.strokeStyle = COLORS.yellow; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(xF(st.tRel), plot.t); ctx.lineTo(xF(st.tRel), plot.t + plot.h); ctx.stroke();
      ctx.restore();

      drawAxes(plot, CHIRP_X_MIN, CHIRP_X_MAX, CHIRP_Y_MIN, CHIRP_Y_MAX,
        [-120, -60, 0, 60, 120], [-0.04, 0, 0.03, 0.06, 0.09, 0.12],
        function (v) { return String(v); },
        function (v) { return v.toFixed(2); },
        'Time from merger peak, t - t_peak [M]', 'f_inst [1/M]');

      labelBox(xF(0) + 5, plot.t + 12, 'merger t=0', 'left');
      labelBox(plot.l + plot.w - 4, yF(REMNANT_F) - 13, 'remnant (2,2,0) asymptote 0.0885/M', 'right');
      labelBox(plot.l + plot.w - 4, plot.t + plot.h - 12, '>+80M: noise floor', 'right');
      if (dataError) {
        ctx.fillStyle = COLORS.label; ctx.font = '13px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('Chirp data failed to load (' + dataError + ')', dim.w / 2, dim.h / 2);
      } else if (!grid) {
        ctx.fillStyle = COLORS.tick; ctx.font = '13px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('Loading spectrogram_grid.json …', dim.w / 2, dim.h / 2);
      }
    }

    function draw() {
      var st = publish();
      var dim = fitCanvas();
      if (dim) {
        if (state.view === 'chirp') drawChirp(st, dim); else drawSpec(st, dim);
      }
      driveBinary(state.u);
    }

    /* ---------- view switching ---------- */
    var CAPTIONS = {
      spec: {
        title: 'Spectrogram — real BBH:0305 data', tag: 'STFT · Hann 102.4M',
        text: 'Spectrogram of real SXS:BBH:0305 h22: dark viridis STFT power (Hann 102.4M window, 6.4M hop, clipped −28 dB); white curve = exact f_inst(t) phase track (median-deglitched, to +58M only); dashed line = remnant (2,2,0) tone at 0.0885/M. Left of the playhead is revealed; right is dimmed future.'
      },
      chirp: {
        title: 'Chirp track f_inst(t) — real BBH:0305 data', tag: 'chirp_track.json · raw tail',
        text: 'Instantaneous frequency f_inst(t) = −(1/2π) d(arg h22)/dt from chirp_track.json, raw and unsanitised to +120M (y ∈ [−0.04, 0.13]/M). The curve chirps up through merger and settles on the dashed (2,2,0) asymptote at 0.0885/M; past ~+80M it is NR noise floor (a few extreme spikes clip at the panel edge). Bright segment = revealed up to the shared playhead.'
      }
    };
    function setView(v) {
      state.view = (v === 'chirp') ? 'chirp' : 'spec';
      var c = CAPTIONS[state.view];
      if (rightTitle) rightTitle.textContent = c.title;
      if (rightTag) rightTag.textContent = c.tag;
      if (rightCaption) rightCaption.textContent = c.text;
      canvas.setAttribute('aria-label', state.view === 'chirp'
        ? 'Line chart of instantaneous frequency f_inst of BBH:0305 h22 versus time from merger peak, minus 120M to plus 120M, y from minus 0.04 to 0.13 per total mass. The frequency climbs through merger at t equals 0 and settles on the dashed remnant (2,2,0) asymptote at 0.0885 per M; a dot on the curve marks the current shared-clock time, with a yellow playhead. Space toggles play, arrow keys scrub.'
        : 'Spectrogram of SXS:BBH:0305 h22 versus time from merger peak (minus 120M to plus 90M) and frequency (0 to 0.25 per total mass), dark viridis STFT power, with a white instantaneous-frequency track to plus 58M, a dashed remnant (2,2,0) line at 0.0885 per M, a merger line at t equals 0, and a yellow playhead at the current shared-clock waveform time. Space toggles play, arrow keys scrub.');
      ['spec', 'chirp'].forEach(function (k) {
        if (viewBtns[k]) {
          viewBtns[k].classList.toggle('is-active', state.view === k);
          viewBtns[k].setAttribute('aria-pressed', state.view === k ? 'true' : 'false');
        }
      });
      draw();
    }
    if (viewBtns.spec) viewBtns.spec.addEventListener('click', function () { setView('spec'); });
    if (viewBtns.chirp) viewBtns.chirp.addEventListener('click', function () { setView('chirp'); });

    /* ---------- transport ---------- */
    var rafId = 0, lastTs = 0;
    function frame(ts) {
      rafId = 0;
      if (state.paused || stillMode || document.hidden) { lastTs = 0; return; }
      if (!lastTs) lastTs = ts;
      var dt = (ts - lastTs) / 1000; lastTs = ts;
      state.u = (state.u + dt * state.speed / TOTAL_SEC) % 1;
      draw();
      rafId = window.requestAnimationFrame(frame);
    }
    function start() {
      if (!rafId && !state.paused && !stillMode && !document.hidden) {
        lastTs = 0; rafId = window.requestAnimationFrame(frame);
      }
    }
    function stop() { if (rafId) { window.cancelAnimationFrame(rafId); rafId = 0; } lastTs = 0; }
    function setPaused(p) {
      state.paused = p;
      if (p) stop(); else { if (stillMode) stillMode = false; start(); }
      publish();
    }
    if (playBtn) playBtn.addEventListener('click', function () { setPaused(!state.paused); });
    if (scrub) scrub.addEventListener('input', function () {
      state.u = clamp(parseInt(scrub.value, 10) / 1000, 0, 1);
      if (!state.paused) setPaused(true); else draw();
    });
    if (speedSel) speedSel.addEventListener('change', function () {
      var v = parseFloat(speedSel.value);
      state.speed = isFinite(v) && v > 0 ? v : 1;
    });
    var jumpBtn = document.getElementById('msync-jump-merger');
    if (jumpBtn) jumpBtn.addEventListener('click', function () {
      state.u = U_COINC;
      if (!state.paused) setPaused(true); else draw();
    });
    document.addEventListener('keydown', function (e) {
      var tag = (e.target && e.target.tagName) || '';
      if (e.target === scrub) return;            /* slider owns its keys */
      if (e.code === 'Space' && !/BUTTON|INPUT|SELECT|TEXTAREA/.test(tag)) {
        e.preventDefault(); setPaused(!state.paused);
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        if (/INPUT|SELECT|TEXTAREA/.test(tag)) return;
        e.preventDefault();
        var step = (e.shiftKey ? 0.05 : 0.01) * (e.key === 'ArrowRight' ? 1 : -1);
        state.u = clamp(state.u + step, 0, 1);
        if (!state.paused && !stillMode) setPaused(true); else draw();
      }
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop(); else start();
    });
    window.addEventListener('resize', function () { draw(); });
    if (window.ResizeObserver) {
      try {
        var ro = new window.ResizeObserver(function () { draw(); });
        if (canvas.parentElement) ro.observe(canvas.parentElement);
      } catch (e) { /* resize listener still covers us */ }
    }

    /* ---------- public handle ---------- */
    window.MergerSync = {
      computeState: computeState,
      getState: function () { return computeState(state.u); },
      setView: setView,
      TOTAL_SEC: TOTAL_SEC, U_COINC: U_COINC,
      TRACK_END: TRACK_END, REMNANT_F: REMNANT_F
    };

    /* ---------- go ---------- */
    setView(state.view);     /* also draws the first frame + drives iframe */
    loadData();
    if (!state.paused && !stillMode) start();
    if (stillMode) {
      /* poll until the iframe API answers, then leave it set; virtual-time
         budgets (capture) fast-forward this quickly and deterministically */
      var tries = 0;
      var iv = setInterval(function () {
        tries++;
        var ok = driveBinary(state.u);
        if (ok && tries > 3) clearInterval(iv);
        if (tries > 400) clearInterval(iv);
      }, 50);
    }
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
      phaseOf: phaseOf,
      binaryStageOf: binaryStageOf,
      interp: interp,
      TOTAL_SEC: TOTAL_SEC, U_COINC: U_COINC,
      T_MIN: T_MIN, T_MAX: T_MAX, TRACK_END: TRACK_END,
      CHIRP_Y_MIN: CHIRP_Y_MIN, CHIRP_Y_MAX: CHIRP_Y_MAX,
      REMNANT_F: REMNANT_F
    };
  }
})();
