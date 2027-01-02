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

  function isLocalHost() {
    if (typeof window === 'undefined' || !window.location) return false;
    var h = window.location.hostname || '';
    return window.location.protocol === 'file:' || h === 'localhost' || h === '127.0.0.1' || h === '[::1]';
  }

  function prefersReducedMotion() {
    try {
      return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      return false;
    }
  }

  function posterFor(src) {
    var base = String(src || '').split('/').pop().split('?')[0].split('#')[0];
    var stem = base.replace(/\.[^.]*$/, '');
    return 'assets/posters/' + stem + '.png';
  }

  function makeVideoEl(mp4Src, posterSrc, altText) {
    var video = document.createElement('video');
    video.loop = true;
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('muted', '');
    video.preload = 'none';
    if (!prefersReducedMotion()) {
      video.autoplay = true;
      video.setAttribute('autoplay', '');
    }
    if (posterSrc) video.poster = posterSrc;
    if (altText) video.setAttribute('aria-label', altText);
    var source = document.createElement('source');
    source.src = mp4Src;
    source.type = 'video/mp4';
    video.appendChild(source);
    video.style.display = 'block';
    video.style.maxWidth = '100%';
    video.style.height = 'auto';
    return video;
  }

  function upgradeInlineGifs() {
    var imgs = document.querySelectorAll('img[data-mp4]');
    if (!imgs.length) return;
    var useVideo = !isLocalHost();
    var reduce = prefersReducedMotion();
    imgs.forEach(function (img) {
      var mp4 = img.getAttribute('data-mp4');
      var poster = img.getAttribute('data-poster') || posterFor(img.getAttribute('src'));
      if (reduce) {
        img.src = poster;
        return;
      }
      if (useVideo && mp4) {
        var v = makeVideoEl(mp4, poster, img.alt || '');
        if (img.className) v.className = img.className;
        img.parentNode.replaceChild(v, img);
      } else if (mp4) {
        img.addEventListener('error', function () {
          if (!img.parentNode) return;
          var v = makeVideoEl(mp4, poster, img.alt || '');
          img.parentNode.replaceChild(v, img);
        }, { once: true });
      }
    });
  }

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

      var useVideo = !isLocalHost() && !!item.mp4;
      var reduce = prefersReducedMotion();
      var poster = posterFor(item.src);
      if (reduce) {
        var pImg = document.createElement('img');
        pImg.src = poster;
        pImg.alt = '';
        pImg.loading = 'lazy';
        pImg.decoding = 'async';
        pImg.style.display = 'block';
        pImg.style.maxWidth = '100%';
        pImg.style.height = 'auto';
        figure.appendChild(pImg);
      } else if (useVideo) {
        figure.appendChild(makeVideoEl(String(item.mp4), poster, String(item.title)));
      } else {
        var img = document.createElement('img');
        img.src = String(item.src);
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.style.display = 'block';
        img.style.maxWidth = '100%';
        img.style.height = 'auto';
        if (item.mp4) {
          img.addEventListener('error', function () {
            if (img.parentNode === figure) {
              figure.replaceChild(makeVideoEl(String(item.mp4), poster, String(item.title)), img);
            }
          }, { once: true });
        }
        figure.appendChild(img);
      }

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
    container.style.gridTemplateColumns = 'repeat(auto-fill, minmax(min(300px, 100%), 1fr))';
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
        a.rel = 'noopener noreferrer';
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
    upgradeInlineGifs();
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
