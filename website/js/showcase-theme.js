/* showcase-theme.js — syncs light/dark theme from parent page or localStorage
   into standalone and embedded showcase iframes. */
(function () {
  'use strict';
  var THEME_KEY = 'ringdown-theme';

  function detectTheme() {
    try {
      if (window.parent && window.parent !== window && window.parent.document &&
          window.parent.document.documentElement) {
        var pt = window.parent.document.documentElement.dataset.theme;
        if (pt === 'light' || pt === 'dark') return pt;
      }
    } catch (e) { /* cross-origin fallback */ }
    try {
      var saved = localStorage.getItem(THEME_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch (e) {}
    try {
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        return 'dark';
      }
    } catch (e) {}
    return 'dark';
  }

  function applyTheme(t) {
    if (t !== 'light' && t !== 'dark') return;
    document.documentElement.dataset.theme = t;
    var nested = document.getElementById('msync-binary-iframe');
    if (nested && nested.contentWindow) {
      try {
        nested.contentWindow.postMessage({ type: 'rd-theme', theme: t }, '*');
      } catch (e) {}
    }
  }

  applyTheme(detectTheme());

  window.addEventListener('message', function (ev) {
    if (ev && ev.data && ev.data.type === 'rd-theme') {
      applyTheme(ev.data.theme);
    }
  });

  window.addEventListener('storage', function (ev) {
    if (ev && ev.key === THEME_KEY) {
      applyTheme(ev.newValue);
    }
  });
})();
