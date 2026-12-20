/* v7 — السلوك المشترك لكل تطبيقات بيت أبويا (٢٠ ديسمبر ٢٠٢٦)
   ١) تكبير رقمي --fsn (+8% للضغطة) بيأثر على نص القراءة نفسه.
   ٢) زر عودة لأعلى (لو التطبيق مش عنده واحد).
   ٣) نص القراءة: ٢٢٫٥px · line-height ١٫٤٥ · لون v7 · بلا صناديق — بفاصل hairline. */
(function () {
  var d = document.documentElement;
  var FONT = 'calc(var(--v7-fs,22.5px) * var(--fsn,100) / 100)';
  var LH = 'var(--v7-lh,1.45)';
  var VERSE = 'var(--v7-verse,#c62828)';
  var INK = 'var(--v7-ink,#800020)';

  var FS = 100;
  try { FS = parseInt(localStorage.getItem('v7.fs') || '100', 10) || 100; } catch (e) { }

  function styleAll(sel, fn) {
    var els = document.querySelectorAll(sel);
    for (var i = 0; i < els.length; i++) fn(els[i]);
  }

  function apply() {
    styleAll('#vlist .v', function (e) {
      e.style.setProperty('font-size', FONT, 'important');
      e.style.setProperty('line-height', LH, 'important');
      e.style.setProperty('color', VERSE, 'important');
      e.style.setProperty('border', '0', 'important');
      e.style.setProperty('border-bottom', '1px solid #f2ebdd', 'important');
      e.style.setProperty('border-radius', '0', 'important');
      e.style.setProperty('background', 'transparent', 'important');
      e.style.setProperty('box-shadow', 'none', 'important');
      e.style.setProperty('padding', '10px 4px', 'important');
    });
    styleAll('#vlist .v > b', function (e) { e.style.setProperty('color', INK, 'important'); });
  }

  function applyBar() {
    return; /* عظات يومية: الشريط فيه شريط التاريخ (١٨٩px) — ضغطه لـ٤٨ بيقص المحتوى. محتاج قرار. */
    var hd = document.querySelector('header.top');
    if (!hd) return;
    hd.style.setProperty('height', '48px', 'important');
    hd.style.setProperty('min-height', '0', 'important');
    hd.style.setProperty('padding', '3px 0', 'important');
    hd.style.setProperty('overflow', 'hidden', 'important');
    var im = hd.querySelector('.ib img');
    if (im) { im.style.setProperty('width', '26px', 'important'); im.style.setProperty('height', '26px', 'important'); }
    var h1 = hd.querySelector('h1');
    if (h1) { h1.style.setProperty('font-size', '16px', 'important'); h1.style.setProperty('line-height', '1.2', 'important'); }
    var sub = hd.querySelector('.ttlwrap p');
    if (sub) sub.style.setProperty('display', 'none', 'important');
    var bts = hd.querySelectorAll('.tbtn');
    for (var i = 0; i < bts.length; i++) {
      bts[i].style.setProperty('width', '30px', 'important');
      bts[i].style.setProperty('min-width', '30px', 'important');
      bts[i].style.setProperty('padding', '0', 'important');
    }
  }

  function sync() {
    d.style.setProperty('--fsn', String(FS));
    /* ممنوع نلمس --z خالص: التطبيقات بتضبطه بنفسها وكتير منها بيبدأ على ١٢٩٪ */
    try { localStorage.setItem('v7.fs', String(FS)); } catch (e) { }
    apply();
  }
  function zoom(delta) { FS = Math.min(220, Math.max(70, FS + delta)); sync(); }

  function hasOwnZoom() {
    var bs = document.querySelectorAll('button');
    for (var i = 0; i < bs.length; i++) {
      var t = (bs[i].textContent || '').trim();
      if (t === 'A+' || t === 'A−' || t === 'A-') return true;
    }
    return false;
  }
  function moveTitle() { return;
    /* اتلغى: التطبيق بيعيد رسم الهيدر فالعنوان كان بيتكرر — رجعنا لشريط التطبيق زي ما هو */
    // tslint:disable-next-line
    if (document.querySelector('.kat-title-out')) return;
    var h1 = document.querySelector('.tplhead h1');
    var m = document.querySelector('main');
    if (!h1 || !m) return;
    var box = document.createElement('div');
    box.className = 'kat-title-out';
    h1.parentNode.removeChild(h1);
    box.appendChild(h1);
    var p = document.querySelector('.tplhead p');
    if (p) { p.parentNode.removeChild(p); box.appendChild(p); }
    m.insertBefore(box, m.firstChild);
  }
  function ensure() {
    if (false) {
      var box = document.createElement('div');
      box.id = 'v7z'; box.className = 'v7zin';
      var mk = function (id, txt, dlt, label) {
        var x = document.createElement('button');
        x.id = id; x.type = 'button'; x.textContent = txt;
        x.setAttribute('aria-label', label);
        x.addEventListener('click', function () { zoom(dlt); });
        box.appendChild(x);
      };
      mk('v7fp', 'A+', 8, 'تكبير الخط');
      mk('v7fm', 'A−', -8, 'تصغير الخط');
      var row = document.querySelector('.rtools .rrow2');
      if (row) row.appendChild(box); else document.body.appendChild(box);
    }
    if (!document.getElementById('v7top') && !document.getElementById('p2top') &&
        !document.querySelector('.p2top,.totop,.backtop')) {
      var b = document.createElement('button');
      b.id = 'v7top'; b.type = 'button'; b.setAttribute('aria-label', 'عودة لأعلى'); b.textContent = '↑';
      b.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
      document.body.appendChild(b);
      window.addEventListener('scroll', function () {
        b.classList.toggle('on', (window.pageYOffset || 0) > 600);
      }, { passive: true });
    }
  }

  function boot() {
    sync(); applyBar(); ensure();
    if (document.querySelector('.tplhead')) {
      window.addEventListener('scroll', function () {
        document.body.classList.toggle('kat-min', (window.pageYOffset || 0) > 60);
      }, { passive: true });
    }
    try {
      var root = document.getElementById('app') || document.body;
      var t = null;
      new MutationObserver(function () {
        clearTimeout(t);
        t = setTimeout(function () { applyBar(); ensure(); apply(); }, 60);
      }).observe(root, { childList: true, subtree: true });
    } catch (e) { }
  }
  if (document.readyState === 'complete') boot(); else window.addEventListener('load', boot);
})();
