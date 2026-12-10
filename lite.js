/* بيت أبويا — ضبط الستارة في الصفحات الداخلية: يضمن اسم ووصف وزرار رجوع لبيت أبويا
   في أي هيدر ترسمه التطبيقات الداخلية، وبيشتغل مع أي إعادة رسم. */
(function () {
  'use strict';
  var CFG = window.LITEHDR || {};
  function fix() {
    var h = document.querySelector('header.top');
    if (!h) return;
    var box = h.querySelector('.tplhead') || h.querySelector('.bar') || h;
    if (CFG.title && !h.querySelector('h1')) {
      var t = document.createElement('h1');
      t.textContent = CFG.title;
      if (CFG.sub) { var s = document.createElement('small'); s.textContent = CFG.sub; t.appendChild(s); }
      box.appendChild(t);
    }
    var bk = h.querySelector('a.bk,a.tbk');
    if (bk && bk.classList.contains('plain')) bk.classList.remove('plain');
    /* لو التطبيق اللي جوّه بيت أبويا حدّد بنفسه خطوة رجوع جوه التطبيق (مسار هاش أعمق من '#/')
       بنسيبها زي ما هي؛ رجوع بيت أبويا بيتحط بس لما مايكونش فيه رجوع أعمق من جذر التطبيق. */
    var href = bk ? (bk.getAttribute('href') || '') : '';
    var own = /^#\/(?!$)/.test(href);
    if (bk && CFG.back && !own && href !== CFG.back) bk.setAttribute('href', CFG.back);
    if (bk && !bk.getAttribute('aria-label')) bk.setAttribute('aria-label', 'رجوع');
  }
  function boot() {
    fix();
    try { new MutationObserver(fix).observe(document.body, { childList: true, subtree: true }); } catch (e) { }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
