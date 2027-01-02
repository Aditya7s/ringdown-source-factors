/*
 * tabs.js — research-field tabs for the ringdown site.
 *
 * Behaviour (ARIA tabs pattern, automatic activation):
 *   - Thirteen tabs, living in the sticky header's second row
 *     (role=tablist): Overview first — its panel (#panel-overview) wraps
 *     the hero + story landing — then the nine research realms
 *     (Ringdown, Excitation, Nonlinear, Horizons, Binary, Detector,
 *     Foundations, Shadows, Surrogates), a visual divider, then
 *     Animations, Papers and Data as smaller utility tabs
 *     (class tab--utility, same mechanics).
 *   - Exactly one panel is visible at a time, Overview included:
 *     activating a field tab hides #panel-overview (and shows the
 *     #research-fields wrapper that holds the field panels); activating
 *     Overview hides every field panel (and that wrapper). Header and
 *     footer are always visible.
 *   - activate(field) unhides one panel, hides the rest, sets
 *     aria-selected / roving tabindex on the tab buttons, updates
 *     location.hash to #tab-<field> via history.replaceState (no jump),
 *     then — synchronously (rect reads force layout of the just-unhidden
 *     panel) and again in requestAnimationFrame, i.e. AFTER the panel is
 *     visible and has layout — (a) instant-scrolls the newly shown panel to the
 *     top of the viewport directly below the sticky header (measured
 *     header offsetHeight; Overview scrolls to 0, or to an in-panel
 *     target such as #story when one is given), (b) when Overview is
 *     shown, dispatches a window 'resize' event so hero/blackhole.js
 *     re-measures its canvas (it also has a ResizeObserver +
 *     IntersectionObserver resume path), and (c) dispatches window
 *     'rd-tab-change' ({detail:{tab, tabId, panelId}}) and calls
 *     window.RingdownCharts.redrawAll() if present (js/charts.js also
 *     listens for the event; both are idempotent, and hidden canvases
 *     no-op). The parallel js/tabcharts.js canvases redraw off the
 *     same event; Overview has no charts and never errors it.
 *   - Click activates; ArrowLeft/ArrowRight/Home/End on the tablist move
 *     focus AND activate (wrap-around). Every activation path (click,
 *     keyboard, nav utility links, hashchange/deep-link) scrolls the
 *     new panel to the top — there is no persistent landing to scroll
 *     past any more.
 *   - Nav links (#tab-*, #panel-*) are intercepted: activate the tab
 *     (buttons' own ids would otherwise be the scroll target). The
 *     row-1 Story link, hero scroll cue, brand and footer
 *     "Back to top" (#story / #top) activate Overview and scroll to
 *     #story / the page top respectively.
 *   - On load, #tab-*, #panel-* and legacy anchors (#binary, #overtones,
 *     #mismatch, #spectrum, #factorization, #story, #top) activate the
 *     mapped tab and then scroll (to the legacy in-panel anchor, or
 *     #story, when there is one). A load with NO hash activates
 *     Overview without touching the URL and without scrolling (the
 *     browser's own load position stands — forcing #tab-overview or a
 *     scroll there would fight native anchor/restore behaviour for no
 *     gain); explicit activations and deep links keep the replaceState
 *     normalisation to #tab-<field>.
 *   - Populates each panel's .tab-papers[data-field] row from
 *     data/papers.json using FIELD_MAP below. Unknown arXiv ids fall
 *     back to a title-keyword guess, then to 'ringdown', so every paper
 *     lands in at least one field; the Papers tab timeline (gallery.js)
 *     remains the complete list regardless.
 *   - Owns the nav theme toggle (#theme-toggle): light paper default,
 *     dark via html[data-theme="dark"], persisted in localStorage
 *     'ringdown-theme' (stored > system > light). Toggling dispatches
 *     'rd-theme-change' and redraws charts for the active tab.
 */
(function () {
  'use strict';

  if (typeof document === 'undefined') return;

  var FIELDS = ['overview', 'ringdown', 'excitation', 'nonlinear', 'horizons',
                'binary', 'detector', 'foundations', 'shadows',
                'surrogates', 'animations', 'papers', 'data'];

  /* Legacy section anchors -> owning field (pre-tabs URLs). The old
   * standalone sections #gallery/#papers/#data are now the animations/
   * papers/data panels; #story and #top (hero) belong to the overview
   * panel, which wraps the landing they used to anchor into. */
  var LEGACY = {
    binary: 'binary',
    overtones: 'ringdown',
    mismatch: 'ringdown',
    spectrum: 'ringdown',
    factorization: 'excitation',
    factorisation: 'excitation',
    gallery: 'animations',
    papers: 'papers',
    data: 'data',
    story: 'overview',
    top: 'overview'
  };

  /*
   * FIELD_MAP — arXiv id -> research fields it appears under.
   * Assignments follow docs/04-current-research-and-web-patterns.md
   * Part A (A1–A7 + A8 table) and references/modern-papers-research.md,
   * cross-checked against the stage folders in reproduction/03_modern_papers/.
   * Ids not (yet) in data/papers.json are included so that when the main
   * timeline gains those papers they slot into their tabs automatically;
   * unmatched ids simply never render.
   */
  var FIELD_MAP = {
    /* --- currently in data/papers.json (stage-3 ten) --- */
    '2310.04489': ['nonlinear', 'ringdown'],        /* Cheung 2024: quadratic + retrograde catalog fits (A3) */
    '2411.11269': ['ringdown', 'nonlinear'],        /* Giesler 2024: early overtones + 2nd-order in (2,2) (A1/A3) */
    '2407.02563': ['excitation', 'ringdown'],       /* Oshita & Cardoso 2025: QNEF reconstruction, t0 meaning (A2) */
    '2408.05276': ['surrogates'],                   /* Pacilio postmerger GP surrogate (A5, stage 3.7) */
    '2408.05300': ['surrogates', 'foundations'],    /* NRSur3dq8_RD: CCE/superrest frame + mixing handled (A5) */
    '2504.00084': ['excitation', 'foundations'],    /* Lo et al.: GN formalism QNEF tables (A2, stage 3.1) */
    '2502.15921': ['ringdown', 'detector'],         /* Gao robustness / greedy fits (A1, stage 3.2) */
    '2509.06411': ['excitation', 'foundations'],    /* Kubota & Motohashi benchmark, E by construction (A2) */
    '2509.08099': ['detector'],                     /* LVK GW250114 spectroscopy (A6) */
    '2505.13378': ['surrogates', 'binary'],         /* SXS catalog v3 (A5/A7, stage 3.10) */
    /* --- Nonlinear (A3) --- */
    '2208.07380': ['nonlinear'],                    /* Mitman et al. PRL: (4,4) quadratic mode */
    '2208.07374': ['nonlinear'],                    /* Cheung et al. PRL companion */
    '2405.06012': ['nonlinear', 'foundations'],     /* Bucciotti Schwarzschild quadratic QNMs */
    '2406.14611': ['nonlinear', 'foundations'],     /* Bucciotti amplitudes/polarizations companion */
    '2507.01919': ['nonlinear', 'foundations'],     /* Penrose-limit Kerr nonlinearities */
    '2503.09350': ['nonlinear'],                    /* Penrose-limit Schwarzschild companion */
    '2601.05734': ['nonlinear', 'detector'],        /* Wang GW250114 nonlinear-voice claim (A8) */
    '2609.28953': ['nonlinear', 'detector'],        /* Yang coupling-coefficient measurement (A8) */
    '2612.13626': ['nonlinear', 'foundations'],     /* Khera & Yang, nonlinear QNMs of Kerr (A8) */
    /* --- Ringdown / foundations background (A1, A4) --- */
    '2510.13954': ['ringdown', 'nonlinear'],        /* Dyer & Moore Bayesian catalog audit (A1) */
    '2510.11783': ['ringdown'],                     /* Dyer & Moore methods companion (A1) */
    '2502.03155': ['ringdown', 'detector', 'foundations'], /* qnmfits / KerrRingdown greedy fitters (A8) */
    '1908.10377': ['foundations', 'ringdown'],      /* Stein qnm package (mixing coefficients) */
    '0905.2975': ['foundations', 'ringdown'],       /* Berti, Cardoso & Starinets review */
    '2010.08602': ['foundations', 'ringdown'],      /* Dhani mirror modes */
    '2107.14195': ['foundations', 'ringdown'],      /* Dhani & Sathyaprakash: mirror + mixing */
    '2110.15922': ['foundations', 'surrogates', 'ringdown'], /* multimode fits, BMS/superrest frames */
    '2407.18644': ['excitation', 'foundations'],    /* Chen eikonal-regime QNEFs (a=0 check) */
    '2404.11110': ['foundations', 'excitation'],    /* Silva et al. beyond-GR QNMs + excitation factors */
    '2609.25281': ['foundations'],                  /* BHPT low-frequency/PN expansions, MST coeffs (A8) */
    /* --- Surrogates / binary (A5, A7, A8) --- */
    '2504.17021': ['surrogates', 'binary'],         /* Nobili precessing ringdown amplitudes */
    '2510.00106': ['binary', 'surrogates'],         /* Nee eccentric NR surrogates (A8) */
    '2605.28715': ['binary'],                       /* SEOBNRv6EHM eccentric model (A8) */
    '2609.07873': ['surrogates', 'binary'],         /* NRSur7dq4v2 precessing surrogate (A8) */
    '2504.10130': ['binary', 'detector'],           /* pSEOBNRv5PHM parametrized precession */
    '2512.05193': ['binary', 'detector'],           /* GW190521 precessing ringdown-only analysis */
    /* --- Horizons & thermodynamics (docs/05 §2, §4.4) --- */
    '2012.04486': ['horizons', 'detector'],         /* Isi et al. GW150914 area law (97%) — not yet in papers.json */
    '1602.07309': ['shadows', 'horizons'],          /* Cardoso, Franzin & Pani: light ring != horizon proof (docs/05 §3) */
    /* --- Shadows & geodesics (docs/05 §3, §4.8) --- */
    '0812.1806': ['shadows', 'foundations'],        /* Cardoso et al.: eikonal QNMs from circular null geodesics / Lyapunov */
    /* --- Detector (A6, A8) --- */
    '2509.08054': ['horizons', 'detector'],         /* LVK GW250114 area-law companion (docs/05 §4.4/§4.6) */
    '2605.03576': ['detector'],                     /* Suzuki orthonormal-mode basis (A8) */
    '2604.17558': ['detector'],                     /* Li GW250114 trust regions (A8) */
    '2510.01001': ['detector', 'foundations'],      /* Lu direct-wave/horizon claim (A8) */
    '2606.25021': ['detector'],                     /* Dyer, Chung & Moore direct-wave modelling (A8) */
    '2607.02380': ['detector'],                     /* Kankani & McWilliams direct-wave critique (A8) */
    '2610.25176': ['detector', 'foundations'],      /* Dyer et al. light-ring reinterpretation (A8) */
    '2611.26591': ['detector', 'foundations'],      /* Abedi & Afshordi horizon modes (A8) */
    '2511.00834': ['detector'],                     /* Lai gap-filling ringdown reconstruction */
    '2605.27225': ['detector', 'binary'],            /* GWTC-5.0 catalog context (A8) */
    /* --- Stage-05 additions: Baibhav et al. systematics --- */
    '1710.02156': ['detector', 'ringdown'],          /* Baibhav et al.: spectroscopy systematics, overtone horizons */
    '1809.03500': ['detector']                       /* Baibhav et al.: multimode spectroscopy */
  };

  var PAPERS_URL = 'data/papers.json';

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = String(text);
    return node;
  }

  /* Accept 'ringdown', 'tab-ringdown', 'panel-ringdown' or a legacy id.
   * Panel-top landings are always instant scrolls (no animated travel),
   * which is also the reduced-motion-friendly behaviour. */
  function normalizeField(value) {
    if (!value) return null;
    var v = String(value).replace(/^#/, '');
    if (LEGACY[v]) return LEGACY[v];
    if (v.indexOf('tab-') === 0) v = v.slice(4);
    else if (v.indexOf('panel-') === 0) v = v.slice(6);
    return FIELDS.indexOf(v) !== -1 ? v : null;
  }

  function fieldFromHash(hash) {
    return normalizeField(hash || '');
  }

  var tabs = [];
  var panelsByField = {};
  var currentField = null;

  /* Sticky-header height, measured live (two-row header: the value
   * differs between desktop and wrapped mobile widths, so never hardcode). */
  function headerHeight() {
    var h = document.querySelector('.site-nav') || document.querySelector('header');
    return h ? h.offsetHeight : 0;
  }

  function instantScrollTo(y) {
    var top = Math.max(0, Math.round(y) || 0);
    try {
      window.scrollTo({ top: top, left: 0, behavior: 'instant' });
    } catch (e) {
      window.scrollTo(0, top); /* engines without 'instant': positional fallback */
    }
  }

  /* Document Y that puts `el` directly below the sticky header. */
  function scrollYFor(el) {
    return el.getBoundingClientRect().top + window.scrollY - headerHeight();
  }

  var activationSeq = 0;

  function activate(fieldOrId, opts) {
    var field = normalizeField(fieldOrId);
    if (!field || !panelsByField[field]) return false;
    opts = opts || {};
    /* Scroll the newly shown panel to the top by default (every caller
     * path: click, keyboard, nav links, hashchange, deep-link). Opt out
     * with {scroll:false} (clean no-hash load); aim at an in-panel
     * element (#story, legacy anchors) with {scrollTarget: el}. A
     * string opts.scroll other than 'top' is still accepted as a
     * selector for such a target. */
    var wantScroll = opts.scroll !== false;
    var scrollTarget = null;
    if (opts.scrollTarget) scrollTarget = opts.scrollTarget;
    else if (opts.scroll && typeof opts.scroll === 'object') scrollTarget = opts.scroll;
    else if (typeof opts.scroll === 'string' && opts.scroll !== 'top' && opts.scroll !== 'tabs') {
      scrollTarget = document.querySelector(opts.scroll);
    }
    currentField = field;

    tabs.forEach(function (btn) {
      var selected = btn.getAttribute('data-tab') === field;
      btn.setAttribute('aria-selected', selected ? 'true' : 'false');
      btn.tabIndex = selected ? 0 : -1;
      btn.classList.toggle('is-active', selected);
    });
    FIELDS.forEach(function (f) {
      var panel = panelsByField[f];
      if (panel) panel.hidden = f !== field;
    });
    /* The field panels' wrapper must not linger as an empty band below
     * the story while Overview is active (print CSS overrides this). */
    var tabsSection = document.getElementById('research-fields');
    if (tabsSection) tabsSection.hidden = field === 'overview';

    if (opts.focus) {
      var btn = document.getElementById('tab-' + field);
      if (btn) {
        try { btn.focus({ preventScroll: true }); } catch (e) { btn.focus(); }
        /* The tab bar scrolls horizontally in the sticky header: bring
         * the newly focused tab into view inside that container
         * (block:'nearest' keeps the page itself put). */
        try {
          btn.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
        } catch (e2) { /* best-effort */ }
      }
    }

    if (opts.updateHash !== false) {
      try {
        history.replaceState(null, '', '#tab-' + field);
      } catch (e) { /* sandboxed iframe: leave the hash alone */ }
    }

    /* Panel-top scroll + hero resize. Applied twice: once synchronously
     * right after unhiding (the getBoundingClientRect reads force a
     * layout of the now-visible panel, so the landing is already correct
     * before first paint — this also keeps the landing correct in
     * frame-starved environments), and again in the rAF below (the
     * prescribed post-layout point; idempotent, and it re-lands if
     * anything shifted layout in between). */
    function applyScrollAndHeroFit() {
      if (wantScroll) {
        if (scrollTarget) instantScrollTo(scrollYFor(scrollTarget));
        else if (field === 'overview') instantScrollTo(0); /* hero is first content */
        else instantScrollTo(scrollYFor(panelsByField[field]));
      }
      if (field === 'overview') {
        /* Hero canvas correctness across hide/show: hero/blackhole.js
         * sizes from canvas clientWidth/Height (0 while hidden) and has
         * a ResizeObserver on the canvas+parent plus an
         * IntersectionObserver that pauses offscreen and resumes on
         * re-entry — that path re-measures on unhide. Dispatching a
         * window resize anyway is a cheap belt-and-braces re-fit: its
         * onResize refits the backing store when the size changed and
         * invalidates a frame (playing loop resumes via the observer,
         * a paused hero redraws its deferred dirty frame). Harmless
         * when the size is unchanged (no draw). */
        try { window.dispatchEvent(new Event('resize')); } catch (e4) { /* best-effort */ }
      }
    }
    applyScrollAndHeroFit();

    /* Redraw AFTER the panel is visible (hidden canvases measure 0). The
     * seq guard drops callbacks superseded by a rapid re-activation so an
     * older panel never wins the final scroll/redraw. */
    var seq = ++activationSeq;
    requestAnimationFrame(function () {
      if (seq !== activationSeq) return;
      applyScrollAndHeroFit();
      try {
        window.dispatchEvent(new CustomEvent('rd-tab-change', {
          detail: { tab: field, tabId: 'tab-' + field, panelId: 'panel-' + field }
        }));
      } catch (e) { /* very old engine: event is best-effort */ }
      try {
        if (window.RingdownCharts && typeof window.RingdownCharts.redrawAll === 'function') {
          window.RingdownCharts.redrawAll();
        }
      } catch (e2) { /* charts redraw is guarded in charts.js itself */ }
      try {
        if (window.RingdownTabCharts && typeof window.RingdownTabCharts.redrawAll === 'function') {
          window.RingdownTabCharts.redrawAll();
        }
      } catch (e3) { /* tabcharts.js is optional/parallel-owned */ }
    });
    return true;
  }

  /* ---------------------------------------------------------------- theme
   * Light (paper) default; dark (warm ink) via html[data-theme="dark"]
   * CSS-variable overrides in css/style.css. Resolution order:
   * stored localStorage 'ringdown-theme' > prefers-color-scheme > light.
   * The inline <head> script in index.html already applied this before
   * first paint; here we only sync the toggle button and handle clicks.
   * On toggle: set data-theme, persist, sync button, dispatch
   * 'rd-theme-change', then redraw charts (charts.js reads CSS vars at
   * draw time) and dispatch 'rd-tab-change' for the active tab so
   * tabcharts.js (its rd-tab-change listener) redraws too. */
  var THEME_KEY = 'ringdown-theme';

  function storedTheme() {
    try {
      var t = window.localStorage.getItem(THEME_KEY);
      return (t === 'dark' || t === 'light') ? t : null;
    } catch (e) { return null; }
  }

  function systemTheme() {
    try {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch (e) { return 'light'; }
  }

  function currentTheme() {
    var t = document.documentElement.dataset.theme;
    if (t === 'dark' || t === 'light') return t;
    t = storedTheme() || systemTheme();
    document.documentElement.dataset.theme = t;
    return t;
  }

  function syncThemeToggle() {
    var btn = document.getElementById('theme-toggle');
    if (!btn) return;
    var dark = currentTheme() === 'dark';
    btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
    btn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    btn.textContent = dark ? 'Light mode' : 'Dark mode';
  }

  function redrawChartsForTheme() {
    try {
      if (window.RingdownCharts && typeof window.RingdownCharts.redrawAll === 'function') {
        window.RingdownCharts.redrawAll();
      }
    } catch (e) { /* charts redraw is best-effort */ }
    try {
      if (window.RingdownTabCharts && typeof window.RingdownTabCharts.redrawAll === 'function') {
        window.RingdownTabCharts.redrawAll();
      }
    } catch (e2) { /* tabcharts.js is optional/parallel-owned */ }
    if (currentField) {
      try {
        window.dispatchEvent(new CustomEvent('rd-tab-change', {
          detail: { tab: currentField, tabId: 'tab-' + currentField, panelId: 'panel-' + currentField }
        }));
      } catch (e3) { /* best-effort */ }
    }
  }

  function setTheme(theme, opts) {
    var t = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = t;
    if (!opts || opts.persist !== false) {
      try { window.localStorage.setItem(THEME_KEY, t); } catch (e) { /* private mode */ }
    }
    syncThemeToggle();
    try {
      var frames = document.querySelectorAll('iframe');
      for (var i = 0; i < frames.length; i++) {
        if (frames[i].contentWindow) {
          frames[i].contentWindow.postMessage({ type: 'rd-theme', theme: t }, '*');
        }
      }
    } catch (e0) { /* best-effort */ }
    if (opts && opts.redraw === false) return t;
    try {
      window.dispatchEvent(new CustomEvent('rd-theme-change', { detail: { theme: t } }));
    } catch (e2) { /* best-effort */ }
    redrawChartsForTheme();
    return t;
  }

  function toggleTheme() {
    return setTheme(currentTheme() === 'dark' ? 'light' : 'dark');
  }

  function statusClass(status) {
    var s = String(status || '').toUpperCase();
    if (s.indexOf('REPRODUCED') === 0) return 'status-reproduced';
    if (s.indexOf('PARTIAL') === 0) return 'status-partial';
    if (s.indexOf('SCAFFOLD') === 0) return 'status-scaffold';
    return 'status-unknown';
  }

  /* Last-resort assignment for arXiv ids missing from FIELD_MAP:
   * keyword guess on the title, else the default field. Keeps the
   * "every paper in ≥1 field" invariant for future papers.json edits. */
  function guessFields(paper) {
    var t = String((paper && paper.title) || '').toLowerCase();
    if (/surrogate|catalog/.test(t)) return ['surrogates'];
    if (/eccentric|precess/.test(t)) return ['binary', 'surrogates'];
    if (/gw250114|detector|spectroscopy/.test(t)) return ['detector'];
    if (/nonlinear|quadratic|second-order/.test(t)) return ['nonlinear'];
    if (/excitation|source factor|factorisation|factorization/.test(t)) return ['excitation'];
    if (/shadow|light ring|geodesic/.test(t)) return ['shadows'];
    if (/horizon|area law|surface gravity|thermodynamic/.test(t)) return ['horizons'];
    if (/teukolsky|perturbation|photon/.test(t)) return ['foundations'];
    return ['ringdown'];
  }

  function fieldsFor(paper) {
    var id = paper && paper.arxiv ? String(paper.arxiv).trim() : '';
    if (id && FIELD_MAP[id]) return FIELD_MAP[id];
    return guessFields(paper);
  }

  function renderTabPapers(papers) {
    var byField = {};
    FIELDS.forEach(function (f) { byField[f] = []; });
    (papers || []).forEach(function (paper) {
      if (!paper || !paper.title) return;
      fieldsFor(paper).forEach(function (f) {
        if (byField[f]) byField[f].push(paper);
      });
    });

    var containers = document.querySelectorAll('.tab-papers[data-field]');
    Array.prototype.forEach.call(containers, function (container) {
      var field = container.getAttribute('data-field');
      var items = byField[field] || [];
      container.textContent = '';
      if (!items.length) {
        container.appendChild(el('p', 'tab-papers-empty',
          'No papers mapped to this field yet — see the complete timeline below.'));
        return;
      }
      var list = el('ul', 'tab-papers-list');
      items.forEach(function (paper) {
        var li = el('li', 'tab-paper');
        var href = paper.url ||
          (paper.arxiv ? 'https://arxiv.org/abs/' + String(paper.arxiv)
                       : (paper.doi ? 'https://doi.org/' + String(paper.doi) : null));
        if (href) {
          var a = document.createElement('a');
          a.href = String(href);
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.textContent = String(paper.title);
          if (paper.arxiv) a.setAttribute('aria-label', String(paper.title) + ' (arXiv:' + String(paper.arxiv) + ')');
          li.appendChild(a);
        } else {
          li.appendChild(el('span', null, paper.title));
        }
        if (paper.year != null) li.appendChild(el('span', 'tab-paper-year', paper.year));
        if (paper.status) {
          li.appendChild(el('span', 'paper-status ' + statusClass(paper.status), paper.status));
        }
        list.appendChild(li);
      });
      container.appendChild(list);
    });
  }

  function loadTabPapers() {
    var containers = document.querySelectorAll('.tab-papers[data-field]');
    if (!containers.length || typeof fetch !== 'function') return;
    fetch(PAPERS_URL).then(function (resp) {
      if (!resp.ok) throw new Error(PAPERS_URL + ' HTTP ' + resp.status);
      return resp.json();
    }).then(function (data) {
      if (!Array.isArray(data)) throw new Error(PAPERS_URL + ' is not an array');
      renderTabPapers(data);
    }).catch(function () {
      Array.prototype.forEach.call(containers, function (container) {
        container.textContent = '';
        container.appendChild(el('p', 'tab-papers-error',
          'Papers for this field could not be loaded — see the complete timeline below.'));
      });
    });
  }

  function bindEvents() {
    var themeBtn = document.getElementById('theme-toggle');
    if (themeBtn) {
      themeBtn.addEventListener('click', function () { toggleTheme(); });
    }

    tabs.forEach(function (btn) {
      btn.addEventListener('click', function () {
        activate(btn.getAttribute('data-tab'));
      });
    });

    var tablist = document.querySelector('[role="tablist"]');
    if (tablist) {
      tablist.addEventListener('keydown', function (ev) {
        var idx = tabs.indexOf(document.activeElement);
        if (idx === -1) idx = tabs.indexOf(tabs.filter(function (b) {
          return b.getAttribute('data-tab') === currentField;
        })[0]);
        if (idx === -1) return;
        var next = null;
        if (ev.key === 'ArrowRight') next = (idx + 1) % tabs.length;
        else if (ev.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
        else if (ev.key === 'Home') next = 0;
        else if (ev.key === 'End') next = tabs.length - 1;
        else return;
        ev.preventDefault();
        activate(tabs[next].getAttribute('data-tab'), { focus: true });
      });
    }

    /* Nav (and any in-page) links to #tab-* / #panel-*: activate the tab
     * and land on the panel top (the buttons' own ids would otherwise
     * be the scroll target). */
    var navAnchors = document.querySelectorAll('a[href^="#tab-"], a[href^="#panel-"]');
    Array.prototype.forEach.call(navAnchors, function (a) {
      a.addEventListener('click', function (ev) {
        var field = fieldFromHash(a.getAttribute('href') || '');
        if (!field) return;
        ev.preventDefault();
        activate(field);
      });
    });

    /* Landing anchors: row-1 Story + hero scroll cue (#story), brand and
     * footer "Back to top" (#top). From a field tab these must bring the
     * Overview panel back first, then land on #story / the page top. */
    var landingAnchors = document.querySelectorAll('a[href="#story"], a[href="#top"]');
    Array.prototype.forEach.call(landingAnchors, function (a) {
      a.addEventListener('click', function (ev) {
        var raw = (a.getAttribute('href') || '').replace(/^#/, '');
        var field = fieldFromHash(raw);
        if (!field) return;
        ev.preventDefault();
        activate(field, {
          scrollTarget: raw === 'story' ? document.getElementById('story') : null
        });
      });
    });

    window.addEventListener('hashchange', function () {
      var raw = (window.location.hash || '').replace(/^#/, '');
      var field = fieldFromHash(raw);
      if (!field || field === currentField && !LEGACY[raw]) return;
      var target = LEGACY[raw] && raw !== 'top' ? document.getElementById(raw) : null;
      activate(field, { scrollTarget: target });
    });
  }

  function init() {
    var tablist = document.querySelector('[role="tablist"]');
    if (!tablist) return;
    tabs = Array.prototype.slice.call(tablist.querySelectorAll('[role="tab"][data-tab]'));
    if (!tabs.length) return;
    FIELDS.forEach(function (f) {
      var panel = document.getElementById('panel-' + f);
      if (panel) panelsByField[f] = panel;
    });

    bindEvents();
    syncThemeToggle();
    loadTabPapers();

    /* Initial tab from the URL hash, then scroll. The hash is normalised
     * to #tab-<field> (replaceState, no jump); a legacy sub-anchor
     * (#overtones etc., #story) is captured first and scrolled to after
     * the panel is visible. Deep links land on the panel top directly
     * below the sticky header via activate()'s instant scroll. */
    var raw = (window.location.hash || '').replace(/^#/, '');
    var fromHash = fieldFromHash(raw);
    if (fromHash) {
      var legacyTarget = LEGACY[raw] && raw !== 'top' ? document.getElementById(raw) : null;
      activate(fromHash, { updateHash: true, scrollTarget: legacyTarget });
    } else {
      /* Clean landing (no hash): Overview selected, URL left untouched
       * and no scroll forced — the browser's load position stands. */
      activate(tabs[0].getAttribute('data-tab'), { updateHash: false, scroll: false });
    }
  }

  /* Small public surface for tests / the parallel tabcharts agent. */
  if (typeof window !== 'undefined') {
    window.RingdownTabs = {
      activate: activate,
      fields: FIELDS.slice(),
      fieldMap: FIELD_MAP,
      fieldFromHash: fieldFromHash,
      setTheme: setTheme,
      toggleTheme: toggleTheme,
      currentTheme: currentTheme
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
