/*
 * supabase-bridge.js — Shareable view permalinks + optional Supabase Free persistence.
 *
 * Always works offline with URL query parameters (?tab=&spin=&n=&t0=) so the
 * "Share view" button copies a reproducible link even without a backend.
 * When window.RINGDOWN_CONFIG.SUPABASE_URL and SUPABASE_ANON_KEY are set:
 *   - Saves compact view snapshots to `shared_snapshots` (short ?snap=<code> URLs)
 *   - Restores `?snap=<code>` snapshots on load
 *   - Exposes `window.RingdownBackend.fetchSbiRuns()` for future live SBI cards
 */
(function () {
  'use strict';

  function cfg() {
    var c = (typeof window !== 'undefined' && window.RINGDOWN_CONFIG) || {};
    var url = (c.SUPABASE_URL || '').replace(/\/+$/, '');
    var key = c.SUPABASE_ANON_KEY || '';
    return { url: url, key: key, enabled: !!(url && key) };
  }

  function el(id) { return document.getElementById(id); }

  function collectState() {
    var activeBtn = document.querySelector('.tab-btn[aria-selected="true"]');
    var ovN = el('ov-n');
    var ovT0 = el('ov-t0');
    var spin = el('qnm-spin');
    return {
      tab: activeBtn ? activeBtn.getAttribute('data-tab') : 'overview',
      n: ovN ? parseInt(ovN.value, 10) : 7,
      t0: ovT0 ? parseFloat(ovT0.value) : 0,
      spin: spin ? parseFloat(spin.value) : 0.692085
    };
  }

  function applyState(state) {
    if (!state || typeof state !== 'object') return;
    if (state.n !== undefined && el('ov-n')) {
      el('ov-n').value = String(state.n);
      el('ov-n').dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (state.t0 !== undefined && el('ov-t0')) {
      el('ov-t0').value = String(state.t0);
      el('ov-t0').dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (state.spin !== undefined && el('qnm-spin')) {
      el('qnm-spin').value = String(state.spin);
      el('qnm-spin').dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (state.tab) {
      var tabBtn = document.getElementById('tab-' + state.tab);
      if (tabBtn) tabBtn.click();
    }
  }

  function buildPermalink(state) {
    var u = new URL(window.location.href);
    u.searchParams.delete('snap');
    u.searchParams.set('tab', state.tab || 'overview');
    u.searchParams.set('n', String(state.n));
    u.searchParams.set('t0', String(state.t0));
    u.searchParams.set('spin', String(state.spin));
    u.hash = '#tab-' + (state.tab || 'overview');
    return u.toString();
  }

  function supabaseHeaders(c) {
    return {
      'apikey': c.key,
      'Authorization': 'Bearer ' + c.key,
      'Content-Type': 'application/json'
    };
  }

  function saveSnapshot(state) {
    var c = cfg();
    if (!c.enabled) return Promise.resolve(null);
    return fetch(c.url + '/rest/v1/shared_snapshots', {
      method: 'POST',
      headers: Object.assign({ 'Prefer': 'return=representation' }, supabaseHeaders(c)),
      body: JSON.stringify({
        title: 'Ringdown view (' + state.tab + ', N=' + state.n + ')',
        state: state
      })
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (rows) {
      return rows && rows[0] && rows[0].short_code ? rows[0].short_code : null;
    });
  }

  function loadSnapshot(code) {
    var c = cfg();
    if (!c.enabled || !code) return Promise.resolve(null);
    return fetch(
      c.url + '/rest/v1/shared_snapshots?select=state&short_code=eq.' + encodeURIComponent(code) + '&limit=1',
      { headers: supabaseHeaders(c) }
    ).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (rows) {
      return rows && rows[0] ? rows[0].state : null;
    });
  }

  function fetchSbiRuns() {
    var c = cfg();
    if (!c.enabled) return Promise.resolve([]);
    return fetch(
      c.url + '/rest/v1/sbi_posterior_runs?select=*&order=created_at.desc&limit=20',
      { headers: supabaseHeaders(c) }
    ).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }

  function flashLabel(btn, msg) {
    var orig = btn.getAttribute('data-orig-label') || btn.textContent;
    btn.setAttribute('data-orig-label', orig);
    var prevTimer = btn._rdFlashTimer;
    if (prevTimer) clearTimeout(prevTimer);
    btn.textContent = msg;
    btn._rdFlashTimer = setTimeout(function () {
      btn.textContent = orig;
      btn._rdFlashTimer = null;
    }, 2200);
  }

  function init() {
    var btn = el('share-view-btn');
    if (btn) {
      btn.addEventListener('click', function () {
        var st = collectState();
        var fallbackUrl = buildPermalink(st);
        var promise = cfg().enabled
          ? saveSnapshot(st).then(function (code) {
              if (!code) return fallbackUrl;
              var u = new URL(window.location.href);
              u.search = '?snap=' + encodeURIComponent(code);
              u.hash = '';
              return u.toString();
            }).catch(function () { return fallbackUrl; })
          : Promise.resolve(fallbackUrl);

        promise.then(function (url) {
          try { window.history.replaceState(null, '', url); } catch (e) {}
          if (navigator.clipboard && navigator.clipboard.writeText) {
            return navigator.clipboard.writeText(url).then(function () {
              flashLabel(btn, 'Link copied!');
            }).catch(function () {
              flashLabel(btn, 'URL updated');
            });
          }
          flashLabel(btn, 'URL updated');
        });
      });
    }

    // Restore query-param or Supabase snapshot state after tabs initialize
    var params;
    try { params = new URLSearchParams(window.location.search || ''); } catch (e) { return; }
    function restoreFromParams() {
      if (params.has('tab') || params.has('n') || params.has('t0') || params.has('spin')) {
        applyState({
          tab: params.get('tab') || undefined,
          n: params.has('n') ? parseInt(params.get('n'), 10) : undefined,
          t0: params.has('t0') ? parseFloat(params.get('t0')) : undefined,
          spin: params.has('spin') ? parseFloat(params.get('spin')) : undefined
        });
      }
    }

    var snap = params.get('snap');
    if (snap && cfg().enabled) {
      loadSnapshot(snap).then(function (st) {
        if (st) {
          requestAnimationFrame(function () { applyState(st); });
        } else {
          restoreFromParams();
        }
      }).catch(function () {
        restoreFromParams();
      });
    } else {
      requestAnimationFrame(restoreFromParams);
    }

    var statusEl = el('sbi-live-status');
    if (statusEl && cfg().enabled) {
      fetchSbiRuns().then(function (rows) {
        if (!Array.isArray(rows)) return;
        statusEl.textContent = 'Live from Supabase (' + rows.length + ' benchmark run' + (rows.length === 1 ? '' : 's') + ' synced) · Offline fallback: data/sbi_phase2.json';
      }).catch(function () {
        // Silently keep existing fallback caption
      });
    }
  }

  window.RingdownBackend = {
    isConfigured: function () { return cfg().enabled; },
    collectState: collectState,
    applyState: applyState,
    fetchSbiRuns: fetchSbiRuns
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
