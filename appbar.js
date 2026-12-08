/* appbar v1 — نفس سلوك الستارة العلوية في كل التطبيقات.
   لاصقة فوق، معتمة، بتختفي مع النزول وبترجع مع الطلوع، وأي شريط أدوات لاصق
   تحتها بيتحرك معاها. مفيش أي اعتماد على مكتبات. */
(function () {
  'use strict';
  var root = document.documentElement;
  var H = null, subs = [], lastY = 0, hidden = false, ticking = false, deb = null;
  var HDRS = ['header.aerf-hdr', 'header.appbar', '.appbar', 'header.top', 'header'];

  function findHdr() {
    for (var i = 0; i < HDRS.length; i++) {
      var e = document.querySelector(HDRS[i]);
      if (e) return e;
    }
    return null;
  }
  function measure() {
    if (!H || !document.body.contains(H)) return;
    var hh = Math.round(H.getBoundingClientRect().height) || 0;
    root.style.setProperty('--appbar-h', hh + 'px');
    root.style.setProperty('--top', hh + 'px');
  }
  function collectSubs() {
    var list = [].slice.call(document.querySelectorAll('.tabs,.alphabar,[data-subbar]'));
    for (var i = 0; i < list.length; i++) list[i].setAttribute('data-subbar', '');
    subs = list;
  }
  function mount() {
    var h = findHdr();
    if (h && h !== H) {
      H = h;
      H.setAttribute('data-appbar', '');
      hidden = false;
      root.classList.remove('appbar-hidden');
    }
    collectSubs();
    measure();
  }
  function show() {
    if (!hidden) return;
    hidden = false;
    root.classList.remove('appbar-hidden');
  }
  function hide() {
    if (hidden) return;
    hidden = true;
    root.classList.add('appbar-hidden');
  }
  function scrollY() {
    return window.pageYOffset || root.scrollTop || (document.body && document.body.scrollTop) || 0;
  }
  function onScroll() {
    if (ticking) return;
    ticking = true;
    var raf = window.requestAnimationFrame || function (f) { return setTimeout(f, 16); };
    raf(function () {
      ticking = false;
      var y = scrollY();
      var hh = H ? H.offsetHeight : 0;
      if (H) {
        if (y > 8) H.classList.add('appbar-scrolled'); else H.classList.remove('appbar-scrolled');
      }
      var dy = y - lastY;
      if (y <= 6) show();
      else if (dy > 6 && y > hh * 0.6) hide();
      else if (dy < -6) show();
      lastY = y;
    });
  }
  function scheduleMount() {
    if (deb) return;
    deb = setTimeout(function () { deb = null; mount(); }, 180);
  }
  function boot() {
    mount();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', function () { measure(); show(); }, { passive: true });
    window.addEventListener('orientationchange', function () {
      setTimeout(function () { measure(); show(); }, 350);
    });
    window.addEventListener('hashchange', function () { setTimeout(mount, 0); });
    window.addEventListener('load', function () { setTimeout(measure, 200); });
    try {
      new MutationObserver(function () {
        if (!H || !document.body.contains(H) || !H.hasAttribute('data-appbar')) scheduleMount();
        else scheduleMount();
      }).observe(document.body, { childList: true, subtree: true });
    } catch (e) {}
    setTimeout(measure, 400);
    setTimeout(measure, 1400);
    setTimeout(measure, 3000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
