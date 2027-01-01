/* appbar v2 — نفس سلوك الستارة العلوية في كل التطبيقات.
   لاصقة فوق، معتمة، بتختفي مع النزول وبترجع مع الطلوع، وأي شريط أدوات لاصق
   تحتها بيتحرك معاها. ولما الستارة تختفي بيظهر شريط رفيع فيه زر «رجوع» ثابت
   واسم الشاشة، فزر الرجوع ما يغيبش أبدًا ولو الصفحة طويلة. مفيش أي اعتماد على مكتبات. */
(function () {
  'use strict';
  var root = document.documentElement;
  var H = null, subs = [], lastY = 0, hidden = false, ticking = false, deb = null;
  var HDRS = ['header.aerf-hdr', 'header.appbar', '.appbar', 'header.top', 'header'];
  var BACKSEL = 'a.bk[href],a.tbk[href],a[data-back][href],a.back[href],a[aria-label="رجوع"][href]';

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
    ensureChip();
  }
  var chip = null, chipBack = null, chipTitle = null;
  function headerBack() {
    if (!H) return null;
    try { return H.querySelector(BACKSEL); } catch (e) { return null; }
  }
  /* الشريط الرفيع: زر رجوع ثابت + اسم الشاشة. بياخد نفس هدف زر الرجوع
     اللي في الستارة، ولو الشاشة مفيهاش رجوع بيفضل شريط الاسم بس. */
  function ensureChip() {
    if (!H) return;
    var t = H.querySelector('h1');
    /* عنوان الشريط الرفيع = نص h1 نفسه بس. العنوان جوه التطبيقات ممكن يكون
       <h1>تأملات<small>وصف</small></h1>، وtextContent بيلمّ الاتنين ورا بعض
       فيطلع سطر ملزوق. بناخد أول عقدة نصية وبس، ولو مفيش نرجع للنص الكامل. */
    var txt = '';
    if (t) {
      for (var i = 0; i < t.childNodes.length; i++) {
        var n = t.childNodes[i];
        if (n.nodeType === 3) { txt = (n.textContent || '').trim(); if (txt) break; }
      }
      if (!txt) txt = (t.textContent || '').trim();
    }
    var back = headerBack();
    if (!txt && !back) return;
    if (!chip || !document.body.contains(chip)) {
      chip = document.createElement('div');
      chip.className = 'appbar-chip';
      chipBack = document.createElement('a');
      chipBack.className = 'appbar-back';
      chipBack.setAttribute('aria-label', 'رجوع');
      chipBack.appendChild(document.createTextNode('رجوع'));
      chipBack.addEventListener('click', function () { show(); });
      chipTitle = document.createElement('span');
      chipTitle.className = 'appbar-chip-t';
      chip.appendChild(chipBack);
      chip.appendChild(chipTitle);
      document.body.appendChild(chip);
    }
    /* حارس كتابة: textContent بيتغيّر بس لو النص مختلف فعلًا.
       الكتابة بنفس القيمة بتولّد childList mutation على الشريط اللي إحنا
       بنراقبه، فالمراقب كان بيعيد تركيب الشريط كل ١٨٠ مللي بلا نهاية. */
    if (chipTitle && chipTitle.textContent !== txt) chipTitle.textContent = txt;
    var href = back ? (back.getAttribute('href') || '') : '';
    /* ١٩ ديسمبر ٢٠٢٦: تطبيقات زي «عظات يومية» الستارة فيها أيقونة التطبيق بس (مفيش لينك رجوع)،
       فالبطاقة الرفيعة كانت بتطلع بالاسم من غير رجوع — وزر الرجوع كان بيغيب خالص مع النزول
       في الصفحة. بناخد هدف حبة «رجوع» اللي في الصفحة لو الستارة مالهاش لينك. */
    if (!href) {
      var pill = document.getElementById('backPill');
      if (pill) href = pill.getAttribute('href') || '';
    }
    if (href) {
      chipBack.setAttribute('href', href);
      chip.classList.add('has-back');
      chip.removeAttribute('aria-hidden');
    } else {
      chipBack.removeAttribute('href');
      chip.classList.remove('has-back');
      chip.setAttribute('aria-hidden', 'true');
    }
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
        /* ١ يناير ٢٠٢٧ — «تقطيع» في الشريط: الكلاس كان بيتكتب مع كل فريم سكرول (٧٤ مرة في ٣ ثواني).
           بقى بحدّين مختلفين (hysteresis): يتضاف عند ١٦px ويتشال عند ٤px، ومش بيتكتب لو حالته هي هي. */
        var sc = H.classList.contains('appbar-scrolled');
        if (!sc && y > 16) H.classList.add('appbar-scrolled');
        else if (sc && y < 4) H.classList.remove('appbar-scrolled');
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
