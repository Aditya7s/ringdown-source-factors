/* Gallery + papers timeline (Agent D).
 * Fetches data/media.json and data/papers.json (relative to index.html),
 * populates #gallery-grid and #papers-grid. Graceful no-op when a container
 * is absent; shows a short .gallery-error message when a fetch fails.
 * All data text is inserted with textContent (no innerHTML with data).
 *
 * Class names emitted (for the CSS agent):
 *   gallery: .gallery-card (figure, data-kind attr, tabindex=0, role=button,
 *            aria-label "Enlarge <title>", data-index), .gallery-title (strong),
 *            .gallery-caption (span), .gallery-enlarge-hint (span, "⤢ Enlarge")
 *   Lightbox: init() dynamically loads css/animations.css + js/lightbox.js
 *            (guarded against double-load) and calls
 *            window.RingdownLightbox.init(items) after rendering; if the
 *            lightbox fails to load the cards remain plain figures.
 *   papers:  .paper-card (article, data-status attr), .paper-year (span),
 *            .paper-status + .status-reproduced/.status-partial/.status-scaffold
 *            (span; .status-unknown fallback), .authors (p), .blurb (p)
 *   errors:  .gallery-error (p; papers errors also .papers-error)
 * A few inline styles set only the critical grid/img layout so the page reads
 * sensibly before stylesheet rules for the classes above are added.
 */
(function () {
  'use strict';

  if (typeof document === 'undefined') return;

  var MEDIA_URL = 'data/media.json';
  var PAPERS_URL = 'data/papers.json';

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = String(text);
    return node;
  }

  function showError(container, message, extraClass) {
    var p = el('p', 'gallery-error' + (extraClass ? ' ' + extraClass : ''), message);
    container.appendChild(p);
  }

  function fetchArray(url) {
    return fetch(url).then(function (resp) {
      if (!resp.ok) throw new Error(url + ' HTTP ' + resp.status);
      return resp.json();
    }).then(function (data) {
      if (!Array.isArray(data)) throw new Error(url + ' is not an array');
      return data;
    });
  }

  function statusClass(status) {
    var s = String(status || '').toUpperCase();
    if (s.indexOf('REPRODUCED') === 0) return 'status-reproduced';
    if (s.indexOf('PARTIAL') === 0) return 'status-partial';
    if (s.indexOf('SCAFFOLD') === 0) return 'status-scaffold';
    return 'status-unknown';
  }

  function renderMedia(container, items) {
    container.style.display = 'grid';
    container.style.gridTemplateColumns = 'repeat(auto-fill, minmax(min(420px, 100%), 1fr))';
    container.style.gap = '1.5rem';

    var rendered = 0;
    items.forEach(function (item) {
      if (!item || !item.src || !item.title) return;
      var figure = el('figure', 'gallery-card');
      if (item.kind) figure.setAttribute('data-kind', String(item.kind));
      figure.setAttribute('data-index', String(rendered));
      figure.setAttribute('tabindex', '0');
      figure.setAttribute('role', 'button');
      figure.setAttribute('aria-label', 'Enlarge ' + String(item.title));

      var img = document.createElement('img');
      img.src = String(item.src);
      img.alt = String(item.title);
      img.loading = 'lazy';
      img.decoding = 'async';
      img.style.display = 'block';
      img.style.maxWidth = '100%';
      img.style.height = 'auto';
      figure.appendChild(img);

      var caption = document.createElement('figcaption');
      caption.appendChild(el('strong', 'gallery-title', item.title));
      if (item.caption) {
        caption.appendChild(el('span', 'gallery-caption', item.caption));
      }
      figure.appendChild(caption);
      var hint = el('span', 'gallery-enlarge-hint', '⤢ Enlarge');
      hint.setAttribute('aria-hidden', 'true');
      figure.appendChild(hint);
      container.appendChild(figure);
      rendered += 1;
    });

    if (rendered === 0) {
      showError(container, 'No media items to display.');
    }
  }

  function renderPapers(container, items) {
    container.style.display = 'grid';
    container.style.gridTemplateColumns = 'repeat(auto-fill, minmax(300px, 1fr))';
    container.style.gap = '1.25rem';

    var rendered = 0;
    items.forEach(function (item) {
      if (!item || !item.title) return;

      var article = el('article', 'paper-card');
      if (item.status) article.setAttribute('data-status', String(item.status));

      var header = document.createElement('header');
      if (item.year != null) {
        header.appendChild(el('span', 'paper-year', item.year));
      }
      if (item.status) {
        header.appendChild(el('span', 'paper-status ' + statusClass(item.status), item.status));
      }
      article.appendChild(header);

      article.appendChild(el('h3', null, item.title));
      if (item.authors) article.appendChild(el('p', 'authors', item.authors));
      if (item.blurb) article.appendChild(el('p', 'blurb', item.blurb));

      var href = item.url || (item.doi ? 'https://doi.org/' + item.doi : null);
      if (href) {
        var a = document.createElement('a');
        a.href = String(href);
        a.target = '_blank';
        a.rel = 'noopener';
        a.textContent = item.arxiv ? 'arXiv:' + String(item.arxiv)
          : (item.doi ? 'DOI:' + String(item.doi) : String(href));
        article.appendChild(a);
      }

      container.appendChild(article);
      rendered += 1;
    });

    if (rendered === 0) {
      showError(container, 'No papers to display.', 'papers-error');
    }
  }

  var pendingMediaItems = null;
  var lightboxRetries = 0;

  function ensureAnimationsCss() {
    if (document.querySelector('link[data-rd-animations-css], link#rd-animations-css, link[href*="animations.css"]')) return;
    var link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'css/animations.css';
    link.id = 'rd-animations-css';
    link.setAttribute('data-rd-animations-css', '');
    (document.head || document.documentElement).appendChild(link);
  }

  function tryInitLightbox() {
    if (!pendingMediaItems) return;
    if (window.RingdownLightbox && window.RingdownLightbox.init) {
      window.RingdownLightbox.init(pendingMediaItems);
      return;
    }
    if (lightboxRetries < 40) {
      lightboxRetries += 1;
      setTimeout(tryInitLightbox, 50);
    }
  }

  function ensureLightboxScript() {
    if (window.RingdownLightbox) return;
    if (document.querySelector('script[data-rd-lightbox-js], script#rd-lightbox-js, script[src*="lightbox.js"]')) return;
    var script = document.createElement('script');
    script.src = 'js/lightbox.js';
    script.async = true;
    script.id = 'rd-lightbox-js';
    script.setAttribute('data-rd-lightbox-js', '');
    script.addEventListener('load', tryInitLightbox);
    script.addEventListener('error', function () { /* cards remain plain figures */ });
    (document.head || document.body || document.documentElement).appendChild(script);
  }

  function init() {
    var gallery = document.getElementById('gallery-grid');
    var papers = document.getElementById('papers-grid');
    if (!gallery && !papers) return;

    if (gallery) {
      ensureAnimationsCss();
      ensureLightboxScript();
      fetchArray(MEDIA_URL).then(function (items) {
        renderMedia(gallery, items);
        pendingMediaItems = items;
        lightboxRetries = 0;
        tryInitLightbox();
      }).catch(function () {
        showError(gallery, 'Gallery items could not be loaded. Serve this site over HTTP (python -m http.server) and try again.');
      });
    }

    if (papers) {
      fetchArray(PAPERS_URL).then(function (items) {
        renderPapers(papers, items);
      }).catch(function () {
        showError(papers, 'Paper entries could not be loaded. Serve this site over HTTP (python -m http.server) and try again.', 'papers-error');
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
