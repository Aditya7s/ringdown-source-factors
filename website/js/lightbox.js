/* Click-to-expand lightbox for the animation gallery.
 * Exposes globalThis.RingdownLightbox = { init, open, close, next, prev }.
 * Self-contained: builds its DOM on init/first open, expects the caller
 * (gallery.js) to have loaded css/animations.css. All media text is inserted
 * with textContent. If this script never loads, gallery cards stay plain
 * figures (gallery.js guards every call).
 *
 * DOM/CSS hooks (defined in css/animations.css):
 *   .rd-lightbox-overlay (.is-open), .rd-lightbox, .rd-lightbox-topbar,
 *   .rd-lightbox-counter, .rd-lightbox-close, .rd-lightbox-main,
 *   .rd-lightbox-nav (.rd-lightbox-prev/.rd-lightbox-next),
 *   .rd-lightbox-media-wrap, .rd-lightbox-media, .rd-lightbox-text,
 *   .rd-lightbox-title (#rd-lightbox-title), .rd-lightbox-caption,
 *   .rd-lightbox-details, .rd-lightbox-controls, .rd-lightbox-playpause,
 *   .rd-lightbox-restart, .rd-lightbox-hint; body.rd-lightbox-open locks scroll.
 */
(function () {
  'use strict';

  if (typeof document === 'undefined') return;

  var items = [];
  var built = false;
  var listening = false;
  var isOpen = false;
  var paused = false;
  var currentIndex = 0;
  var lastFocus = null;

  var overlay = null;
  var dialog = null;
  var imgEl = null;
  var videoEl = null;
  var titleEl = null;
  var captionEl = null;
  var detailsEl = null;
  var counterEl = null;
  var closeBtn = null;
  var prevBtn = null;
  var nextBtn = null;
  var playBtn = null;
  var restartBtn = null;

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = String(text);
    return node;
  }

  function validItems(list) {
    var out = [];
    (list || []).forEach(function (item) {
      if (item && item.src && item.title) out.push(item);
    });
    return out;
  }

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

  function useVideoFor(item) {
    return !!(item && item.mp4 && !isLocalHost() && !prefersReducedMotion());
  }

  function isAnimated(item) {
    if (!item) return false;
    if (item.kind && /anim/i.test(String(item.kind))) return true;
    return /\.(gif|mp4)($|\?|#)/i.test(String(item.src || '')) || !!item.mp4;
  }

  function posterUrl(item) {
    var base = String(item.src).split('/').pop().split('?')[0].split('#')[0];
    var stem = base.replace(/\.[^.]*$/, '');
    return 'assets/posters/' + stem + '.png';
  }

  function focusNode(node) {
    if (!node) return;
    try {
      node.focus({ preventScroll: true });
    } catch (e) {
      try { node.focus(); } catch (ignored) { /* detached node */ }
    }
  }

  function updatePlayButton() {
    playBtn.textContent = paused ? '▶ Play' : '❚❚ Pause';
    playBtn.setAttribute('aria-label', paused ? 'Play animation' : 'Pause animation');
    playBtn.setAttribute('aria-pressed', paused ? 'true' : 'false');
  }

  function togglePlay() {
    var item = items[currentIndex];
    if (!item || !isAnimated(item)) return;
    if (videoEl && !videoEl.hidden) {
      if (paused) {
        try { videoEl.play(); } catch (e) {}
        paused = false;
      } else {
        try { videoEl.pause(); } catch (e) {}
        paused = true;
      }
      updatePlayButton();
      return;
    }
    if (paused) {
      imgEl.src = String(item.src);
      paused = false;
    } else {
      imgEl.src = posterUrl(item);
      paused = true;
    }
    updatePlayButton();
  }

  function restartAnimation() {
    var item = items[currentIndex];
    if (!item || !isAnimated(item)) return;
    paused = false;
    updatePlayButton();
    if (videoEl && !videoEl.hidden) {
      videoEl.currentTime = 0;
      try { videoEl.play(); } catch (e) {}
      return;
    }
    var src = String(item.src);
    imgEl.src = src + (src.indexOf('?') >= 0 ? '&' : '?') + 'rd-restart=' + Date.now();
  }

  function show(index) {
    if (!items.length) return;
    var len = items.length;
    currentIndex = ((index % len) + len) % len;
    var item = items[currentIndex];
    var animated = isAnimated(item);

    titleEl.textContent = String(item.title);
    imgEl.alt = String(item.title);

    captionEl.textContent = item.caption ? String(item.caption) : '';
    captionEl.hidden = !item.caption;
    detailsEl.textContent = item.details ? String(item.details) : '';
    detailsEl.hidden = !item.details;

    playBtn.hidden = !animated;
    restartBtn.hidden = !animated;
    paused = false;
    updatePlayButton();
    if (useVideoFor(item) && videoEl) {
      imgEl.hidden = true;
      videoEl.hidden = false;
      videoEl.poster = posterUrl(item);
      videoEl.src = String(item.mp4);
      videoEl.setAttribute('aria-label', String(item.title));
      videoEl.currentTime = 0;
      try { videoEl.play(); } catch (e) {}
    } else {
      if (videoEl) {
        try { videoEl.pause(); } catch (e) {}
        videoEl.hidden = true;
      }
      imgEl.hidden = false;
      imgEl.src = prefersReducedMotion() && animated ? posterUrl(item) : String(item.src);
    }

    counterEl.textContent = (currentIndex + 1) + ' / ' + len;
    if (dialog.scrollTop != null) dialog.scrollTop = 0;
  }

  function open(index, origin) {
    if (!items.length) return false;
    if (!built && !build()) return false;
    lastFocus = origin || document.activeElement || null;
    show(typeof index === 'number' ? index : 0);
    isOpen = true;
    overlay.hidden = false;
    overlay.classList.add('is-open');
    document.body.classList.add('rd-lightbox-open');
    focusNode(closeBtn);
    return true;
  }

  function close() {
    if (!isOpen || !overlay) return;
    isOpen = false;
    overlay.hidden = true;
    overlay.classList.remove('is-open');
    document.body.classList.remove('rd-lightbox-open');
    paused = false;
    if (lastFocus && document.contains(lastFocus)) focusNode(lastFocus);
    lastFocus = null;
  }

  function step(delta) {
    if (!isOpen) return;
    show(currentIndex + delta);
  }

  function focusableControls() {
    var nodes = dialog.querySelectorAll('button, [href], input, [tabindex]:not([tabindex="-1"])');
    var out = [];
    for (var i = 0; i < nodes.length; i += 1) {
      var node = nodes[i];
      if (!node.hidden && node.getClientRects().length) out.push(node);
    }
    return out;
  }

  function onKeydown(event) {
    if (!isOpen) return;
    var key = event.key || '';
    if (!key) {
      if (event.keyCode === 27) key = 'Escape';
      else if (event.keyCode === 37) key = 'ArrowLeft';
      else if (event.keyCode === 39) key = 'ArrowRight';
      else if (event.keyCode === 9) key = 'Tab';
    }
    if (key === 'Escape') {
      event.preventDefault();
      close();
    } else if (key === 'ArrowLeft') {
      event.preventDefault();
      step(-1);
    } else if (key === 'ArrowRight') {
      event.preventDefault();
      step(1);
    } else if (key === 'Tab') {
      var controls = focusableControls();
      if (!controls.length) return;
      var first = controls[0];
      var last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        focusNode(last);
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        focusNode(first);
      } else if (controls.indexOf(document.activeElement) === -1) {
        event.preventDefault();
        focusNode(first);
      }
    }
  }

  function build() {
    if (built) return true;
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', function () { build(); });
      return false;
    }
    built = true;

    overlay = el('div', 'rd-lightbox-overlay');
    overlay.hidden = true;

    dialog = el('div', 'rd-lightbox');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'rd-lightbox-title');

    var topbar = el('div', 'rd-lightbox-topbar');
    counterEl = el('span', 'rd-lightbox-counter', '');
    counterEl.setAttribute('aria-live', 'polite');
    closeBtn = el('button', 'rd-lightbox-close', '×');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close enlarged view');
    topbar.appendChild(counterEl);
    topbar.appendChild(closeBtn);

    var main = el('div', 'rd-lightbox-main');
    prevBtn = el('button', 'rd-lightbox-nav rd-lightbox-prev', '‹');
    prevBtn.type = 'button';
    prevBtn.setAttribute('aria-label', 'Previous media');
    var wrap = el('div', 'rd-lightbox-media-wrap');
    imgEl = el('img', 'rd-lightbox-media');
    imgEl.alt = '';
    wrap.appendChild(imgEl);
    videoEl = document.createElement('video');
    videoEl.className = 'rd-lightbox-media';
    videoEl.loop = true;
    videoEl.muted = true;
    videoEl.playsInline = true;
    videoEl.setAttribute('playsinline', '');
    videoEl.setAttribute('muted', '');
    videoEl.hidden = true;
    wrap.appendChild(videoEl);
    nextBtn = el('button', 'rd-lightbox-nav rd-lightbox-next', '›');
    nextBtn.type = 'button';
    nextBtn.setAttribute('aria-label', 'Next media');
    main.appendChild(prevBtn);
    main.appendChild(wrap);
    main.appendChild(nextBtn);

    var text = el('div', 'rd-lightbox-text');
    titleEl = el('h2', 'rd-lightbox-title', '');
    titleEl.id = 'rd-lightbox-title';
    captionEl = el('p', 'rd-lightbox-caption', '');
    detailsEl = el('p', 'rd-lightbox-details', '');
    text.appendChild(titleEl);
    text.appendChild(captionEl);
    text.appendChild(detailsEl);

    var controls = el('div', 'rd-lightbox-controls');
    playBtn = el('button', 'rd-lightbox-playpause', '❚❚ Pause');
    playBtn.type = 'button';
    restartBtn = el('button', 'rd-lightbox-restart', '↺ Restart');
    restartBtn.type = 'button';
    restartBtn.setAttribute('aria-label', 'Restart animation');
    var hint = el('span', 'rd-lightbox-hint', '← → to browse · Esc to close');
    controls.appendChild(playBtn);
    controls.appendChild(restartBtn);
    controls.appendChild(hint);

    dialog.appendChild(topbar);
    dialog.appendChild(main);
    dialog.appendChild(text);
    dialog.appendChild(controls);
    overlay.appendChild(dialog);
    document.body.appendChild(overlay);

    closeBtn.addEventListener('click', close);
    prevBtn.addEventListener('click', function () { step(-1); });
    nextBtn.addEventListener('click', function () { step(1); });
    playBtn.addEventListener('click', togglePlay);
    restartBtn.addEventListener('click', restartAnimation);
    overlay.addEventListener('click', function (event) {
      if (event.target === overlay) close();
    });
    overlay.addEventListener('keydown', onKeydown);
    return true;
  }

  function closestCard(node, grid) {
    var current = node;
    while (current && current !== grid) {
      if (current.classList && current.classList.contains('gallery-card')) return current;
      current = current.parentNode;
    }
    return null;
  }

  function cardIndex(card, grid) {
    var cards = grid.querySelectorAll('.gallery-card');
    for (var i = 0; i < cards.length; i += 1) {
      if (cards[i] === card) return i;
    }
    var fromData = parseInt(card.getAttribute('data-index') || '', 10);
    return isNaN(fromData) ? -1 : fromData;
  }

  function enhanceCards() {
    var grid = document.getElementById('gallery-grid');
    if (!grid) return;
    var cards = grid.querySelectorAll('.gallery-card');
    for (var i = 0; i < cards.length; i += 1) {
      var card = cards[i];
      var item = items[i];
      if (card.getAttribute('tabindex') === null) card.setAttribute('tabindex', '0');
      if (!card.getAttribute('role')) card.setAttribute('role', 'button');
      if (!card.getAttribute('aria-label') && item) {
        card.setAttribute('aria-label', 'Enlarge ' + String(item.title));
      }
      if (!card.querySelector('.gallery-enlarge-hint')) {
        card.appendChild(el('span', 'gallery-enlarge-hint', '⤢ Enlarge'));
      }
    }
    if (!listening) {
      listening = true;
      grid.addEventListener('click', function (event) {
        var card = closestCard(event.target, grid);
        if (!card) return;
        var index = cardIndex(card, grid);
        if (index >= 0) open(index, card);
      });
      grid.addEventListener('keydown', function (event) {
        var card = closestCard(event.target, grid);
        if (!card) return;
        if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
          event.preventDefault();
          var index = cardIndex(card, grid);
          if (index >= 0) open(index, card);
        }
      });
    }
  }

  function init(list) {
    if (list) items = validItems(list);
    build();
    enhanceCards();
  }

  globalThis.RingdownLightbox = {
    init: init,
    open: open,
    close: close,
    next: function () { step(1); },
    prev: function () { step(-1); }
  };
})();
