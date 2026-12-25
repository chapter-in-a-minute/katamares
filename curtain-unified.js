/* ══════════════════════════════════════════════════════════════════════════
   curtain-unified.js — الستارة العلوية الموحّدة (بند ٦)
   شريط واحد في كل تطبيق: نفس اللون، نفس الارتفاع، نفس توزيع الأزرار.
   من اليمين: الرجوع · العنوان · الوضع · البحث · تباعد الأسطر ثم حجم الخط · المزيد
   مش بينشئ أزرار ولا بيغيّر نص — بيعيد ترتيب الموجود بس، وبيحطّه في خلايا
   يملكها هو، عشان أي ترتيب inline جوه التطبيق ما يقلبش التوزيع تاني.
   ══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var VER = 'cu1-20261225';
  var PER = { '/agpeya/': '.appbar', '/kapsulat/': 'header.top', '/saints/': '#saintsbar',
    '/occasions/': 'header.top', '/khoulagy/': 'header.bargrid', '/apps/': 'header.top',
    '/part4/': 'header#appbar', '/drasat/': 'header#appbar', '/khalas/': 'header#appbar',
    '/bida3/': '.bd-cur', '/defa3iyat/': '.df-toprow',
    '/riyada10/': '#curtain', '/tarbeya/': 'header.bar', '/p-oudq13o7z7f966dgwofy5pig/': 'header.hd',
    '/': 'header.aerf-hdr' };
  var SEQ = ['back', 'logo', 'title', 'theme', 'search', 'menu', 'wheels'];
  var H = 'var(--cu-h,56px)';
  var BG = 'var(--cu-bg,#672035)';
  var FG = 'var(--cu-fg,#FBF3E6)';
  var LINE = 'var(--cu-line,rgba(251,243,230,.22))';
  var BTNL = 'var(--cu-btn-line,rgba(251,243,230,.30))';
  var GOLD = 'var(--cu-gold,#C9A356)';
  var GAP = innerWidth <= 420 ? '3px' : 'var(--cu-gap,6px)';
  var R = 'var(--cu-r,12px)';

  function S(el, prop, val) {
    if (!el || !el.style) return;
    try { el.style.setProperty(prop, val, 'important'); } catch (e) {}
  }
  function textOf(el) { return (el.textContent || '').replace(/\s+/g, ' ').trim(); }

  /* عناصر الصفحة نفسها: الستارة ما تلمسهاش — لا إخفاء ولا flatten ولا تبنّي.
     ممكن تكون جوه الشريط (زي #app و#offlinebar و#syncbar وfooter.appcredit). */
  function isPageEl(el) {
    if (!el || !el.matches) return false;
    return el.matches('#app,#offlinebar,#syncbar,footer,footer.appcredit,main,[role="main"],#main');
  }

  function pickCurtain() {
    var p = location.pathname;
    for (var k in PER) {
      if (p.indexOf(k) === 0) { var e0 = document.querySelector(PER[k]); if (e0 && !e0.contains(document.querySelector('#app'))) return e0; }
    }
    var sels = ['header[data-appbar]', 'header.top', 'header', '.appbar', '[data-appbar]'];
    for (var i = 0; i < sels.length; i++) {
      var e = document.querySelector(sels[i]);
      if (!e) continue;
      if (e.classList && e.classList.contains('appbar-chip')) continue;
      if (e.contains(document.querySelector('#app'))) continue;   /* غلاف للصفحة كلها: مش ستارة */
      if (e.getBoundingClientRect().width >= 240) return e;
    }
    return null;
  }
  function insideAny(el, list) {
    for (var i = 0; i < list.length; i++) { if (list[i] && list[i] !== el && list[i].contains(el)) return true; }
    return false;
  }

  function styleCurtain(c) {
    S(c, 'position', 'sticky'); S(c, 'top', '0'); S(c, 'z-index', '60');
    S(c, 'display', 'flex'); S(c, 'flex-direction', 'row'); S(c, 'flex-wrap', 'nowrap');
    S(c, 'align-items', 'center'); S(c, 'justify-content', 'flex-start');
    S(c, 'direction', 'rtl'); S(c, 'gap', GAP);
    S(c, 'box-sizing', 'border-box');
    S(c, 'height', 'calc(' + H + ' + env(safe-area-inset-top,0px))');
    S(c, 'min-height', 'calc(' + H + ' + env(safe-area-inset-top,0px))');
    S(c, 'max-height', 'calc(' + H + ' + env(safe-area-inset-top,0px))');
    var padx = innerWidth <= 420 ? 8 : 12;
    S(c, 'padding', 'env(safe-area-inset-top,0px) ' + padx + 'px 0');
    S(c, 'background-color', BG); S(c, 'background-image', 'none');
    S(c, 'color', FG);
    S(c, 'border', '0'); S(c, 'border-bottom', '1px solid ' + LINE); S(c, 'border-radius', '0');
    S(c, 'box-shadow', '0 2px 10px -8px rgba(0,0,0,.55)');
    S(c, 'overflow', 'visible'); S(c, 'overflow-x', 'clip');
    S(c, 'transition', 'transform .24s cubic-bezier(.2,.7,.3,1)');
  }
  function bleedUnused(c) {
    var vw = document.documentElement.clientWidth || innerWidth;
    var r = c.getBoundingClientRect();
    var left = Math.round(r.left), right = Math.round(vw - r.right);
    if (left > 0 || right > 0) {
      S(c, 'width', (Math.round(r.width) + left + right) + 'px');
      S(c, 'max-width', 'none');
      S(c, 'margin-left', (-left) + 'px');
      S(c, 'margin-right', (-right) + 'px');
    }
  }
  function styleRow(r) {
    S(r, 'position', 'absolute');
    S(r, 'top', 'env(safe-area-inset-top,0px)'); S(r, 'right', '0'); S(r, 'bottom', '0'); S(r, 'left', '0');
    S(r, 'padding', '0 ' + (innerWidth <= 420 ? 8 : 12) + 'px');
    S(r, 'box-sizing', 'border-box');
    S(r, 'display', 'flex'); S(r, 'flex-direction', 'row'); S(r, 'flex-wrap', 'nowrap');
    S(r, 'align-items', 'center'); S(r, 'justify-content', 'flex-start');
    S(r, 'direction', 'rtl'); S(r, 'gap', GAP);
    S(r, 'flex', '1 1 auto'); S(r, 'width', '100%'); S(r, 'max-width', '100%'); S(r, 'height', '100%');
    S(r, 'padding', '0'); S(r, 'margin', '0'); S(r, 'box-sizing', 'border-box');
    S(r, 'background', 'transparent'); S(r, 'border', '0'); S(r, 'box-shadow', 'none');
    S(r, 'overflow', 'visible'); S(r, 'overflow-x', 'clip');
  }
  function styleCell(cell, role) {
    S(cell, 'display', 'flex'); S(cell, 'align-items', 'center'); S(cell, 'justify-content', 'center');
    S(cell, 'flex', role === 'title' ? '1 1 0px' : '0 0 auto');
    S(cell, 'min-width', role === 'title' ? '0' : 'auto');
    if (role === 'title') { S(cell, 'width', '0'); S(cell, 'max-width', '100%'); }
    S(cell, 'height', '100%'); S(cell, 'padding', '0'); S(cell, 'margin', '0');
    S(cell, 'background', 'transparent'); S(cell, 'border', '0'); S(cell, 'box-shadow', 'none');
    S(cell, 'overflow', 'visible');
  }
  function flat(el) {
    S(el, 'position', 'static'); S(el, 'inset', 'auto'); S(el, 'transform', 'none');
    S(el, 'float', 'none'); S(el, 'align-self', 'center');
  }
  function styleTitle(t) {
    flat(t);
    S(t, 'flex', '1 1 0px'); S(t, 'min-width', '0'); S(t, 'width', '0'); S(t, 'max-width', '100%');
    S(t, 'overflow', 'hidden'); S(t, 'text-overflow', 'ellipsis'); S(t, 'white-space', 'nowrap');
    S(t, 'font-size', '15px'); S(t, 'font-weight', '700'); S(t, 'line-height', '1.25');
    S(t, 'color', FG); S(t, 'text-align', 'start'); S(t, 'margin', '0'); S(t, 'padding', '0 2px');
    S(t, 'display', 'block'); S(t, 'background', 'transparent'); S(t, 'border', '0');
    S(t, '-webkit-text-fill-color', 'currentColor'); S(t, 'opacity', '1');
    var subs = t.querySelectorAll('small,p');
    for (var i = 0; i < subs.length; i++) S(subs[i], 'display', 'none');
    var inner = t.querySelectorAll('h1,span,b,strong,em');
    for (var n = 0; n < inner.length; n++) {
      S(inner[n], 'white-space', 'nowrap'); S(inner[n], 'display', 'inline');
      S(inner[n], 'font-size', 'inherit'); S(inner[n], 'font-weight', 'inherit');
      S(inner[n], 'color', 'inherit'); S(inner[n], 'margin', '0'); S(inner[n], 'padding', '0');
      S(inner[n], 'line-height', '1.25'); S(inner[n], '-webkit-text-fill-color', 'currentColor');
      S(inner[n], 'opacity', '1');
    }
  }
  function styleBtn(b, isBack) {
    flat(b);
    S(b, 'flex', '0 0 auto'); S(b, 'box-sizing', 'border-box');
    S(b, 'min-height', '44px'); S(b, 'height', '44px');
    if (isBack) { S(b, 'width', 'auto'); S(b, 'min-width', '44px'); S(b, 'padding', '0 10px'); S(b, 'font-size', '12.5px'); }
    else { S(b, 'width', '44px'); S(b, 'min-width', '44px'); S(b, 'padding', '0'); S(b, 'font-size', '13px'); }
    S(b, 'margin', '0'); S(b, 'display', 'inline-flex'); S(b, 'align-items', 'center'); S(b, 'justify-content', 'center');
    S(b, 'gap', '2px'); S(b, 'border', '1px solid ' + (isBack ? GOLD : BTNL));
    S(b, 'border-radius', R); S(b, 'background-color', 'transparent'); S(b, 'background-image', 'none');
    S(b, 'color', FG); S(b, '-webkit-text-fill-color', 'currentColor');
    S(b, 'font-weight', isBack ? '700' : '600'); S(b, 'line-height', '1');
    S(b, 'box-shadow', 'none'); S(b, 'text-decoration', 'none'); S(b, 'cursor', 'pointer'); S(b, 'opacity', '1');
    var svgs = b.querySelectorAll('svg');
    for (var vi = 0; vi < svgs.length; vi++) { S(svgs[vi], 'width', '20px'); S(svgs[vi], 'height', '20px'); }
  }
  function styleLogo(l) {
    flat(l);
    var lw = innerWidth <= 420 ? 22 : 24;
    S(l, 'flex', '0 0 auto'); S(l, 'width', lw + 'px'); S(l, 'height', lw + 'px'); S(l, 'min-width', lw + 'px');
    S(l, 'border-radius', '50%'); S(l, 'object-fit', 'cover'); S(l, 'border', '1px solid ' + BTNL);
    S(l, 'box-shadow', 'none'); S(l, 'background', 'transparent'); S(l, 'padding', '0'); S(l, 'margin', '0');
    S(l, 'display', 'block');
  }
  function styleWheels(w) {
    flat(w);
    S(w, 'flex', '0 0 auto'); S(w, 'height', '44px'); S(w, 'min-height', '44px');
    S(w, 'display', 'flex'); S(w, 'align-items', 'center'); S(w, 'justify-content', 'center');
    S(w, 'gap', '2px'); S(w, 'padding', '0'); S(w, 'margin', '0');
    S(w, 'background', 'transparent'); S(w, 'border', '0'); S(w, 'box-shadow', 'none');
    S(w, 'color', FG);
    var ws = w.querySelectorAll('.whl');
    for (var i = 0; i < ws.length; i++) {
      var kind = ws[i].getAttribute('data-whl') || '';
      if (!ws[i].getAttribute('aria-label')) {
        ws[i].setAttribute('aria-label', kind === 'lh' ? 'تباعد الأسطر' : (kind === 'fs' ? 'حجم الخط' : 'ضبط الكتابة'));
      }
      if (innerWidth <= 420) {
        S(ws[i], 'width', '42px'); S(ws[i], 'min-width', '42px'); S(ws[i], 'max-width', '42px');
        S(ws[i], 'overflow-x', 'hidden'); S(ws[i], 'overflow-y', 'auto');
      }
      S(ws[i], 'color', FG); S(ws[i], '-webkit-text-fill-color', 'currentColor');
      S(ws[i], 'background', 'transparent');
      var vals = ws[i].querySelectorAll('span');
      for (var v = 0; v < vals.length; v++) {
        S(vals[v], 'color', FG); S(vals[v], '-webkit-text-fill-color', 'currentColor');
        S(vals[v], 'opacity', '1');
      }
    }
  }

  /* ══ العنوان لازم يبان كامل — بند ٦ ══
     لو اسم التطبيق اتحشر: نوسّع المساحة الأول (مسافات أضيق، ثم النص
     الثانوي: اسم زر الرجوع وأرقام البكرات)، وبعد كده بس نصغّر خط العنوان
     درجة. ممنوع الاسم يتقص. */
  function titleOver(c) {
    var t = c.querySelector('[data-cu-role="title"]');
    if (!t) return false;
    if (t.scrollWidth - t.clientWidth > 0.5) return true;
    /* العنوان ممكن يتقص من غلافه (خليّة أو .cu-titles) مش من نفسه */
    var p = t.parentNode;
    var n = 0;
    while (p && p !== c && n < 3) {
      if (p.nodeType === 1 && p.scrollWidth - p.clientWidth > 0.5) return true;
      p = p.parentNode; n++;
    }
    return false;
  }
  function fitTitle(c) {
    var t = c.querySelector('[data-cu-role="title"]');
    if (!t) return;
    /* ٢٥ ديسمبر ٢٠٢٦ — اختياري لكل تطبيق: --cu-title-wrap:1 على الستارة
       يعني العنوان بيلتف على سطرين/تلاتة بدل ما يتقص، من غير ما البكرة تصغر.
       التطبيقات اللي ما بتحطّش المتغيّر: سلوكها زي ما هو بالحرف. */
    var wrapMode = innerWidth <= 420 &&
      (getComputedStyle(c).getPropertyValue('--cu-title-wrap') || '').trim() === '1';
    if (wrapMode) {
      var tw = t.querySelectorAll('h1,span,b,strong,em');
      /* الأول نرجّع العنوان لطبيعته (سطر واحد ١٥px) — وبعدها نقرر */
      S(t, 'white-space', 'nowrap'); S(t, 'overflow', 'hidden'); S(t, 'text-overflow', 'ellipsis');
      S(t, 'line-height', '1.25'); S(t, 'font-size', '15px');
      for (var wi = 0; wi < tw.length; wi++) {
        S(tw[wi], 'white-space', 'nowrap'); S(tw[wi], 'line-height', '1.25'); S(tw[wi], 'font-size', 'inherit');
      }
      if (!titleOver(c)) return;   /* الاسم بيبان كامل في سطر واحد — مفيش تغيير */
      /* مساحات أضيق الأول (زي مسار التصغير العادي) — بتفكّ جزء من الزنقة */
      c.setAttribute('data-cu-tight', '');
      S(t, 'padding', '0');
      S(c, 'padding', 'env(safe-area-inset-top,0px) 6px 0');
      S(c, 'gap', '2px');
      var rowT0 = c.querySelector('[data-cu-row]');
      if (rowT0) { S(rowT0, 'gap', '2px'); S(rowT0, 'padding', '0'); }
      var b0 = c.querySelector('[data-cu-role="back"]');
      if (b0 && b0.querySelector('svg')) S(b0, 'font-size', '0px');
      /* الاسم مش داخل في سطر: يلتف بدل ما يتقص، وبأكبر خط يدخل في ارتفاع الشريط */
      S(t, 'white-space', 'normal'); S(t, 'overflow', 'visible'); S(t, 'text-overflow', 'clip');
      S(t, 'line-height', '1.12');
      var rowEl = c.querySelector('[data-cu-row]') || c;
      var allow = Math.max(24, rowEl.clientHeight - 4);
      var sizes = ['13px', '12px', '11px'];
      for (var si2 = 0; si2 < sizes.length; si2++) {
        S(t, 'font-size', sizes[si2]);
        for (var wj = 0; wj < tw.length; wj++) {
          S(tw[wj], 'white-space', 'normal'); S(tw[wj], 'line-height', '1.12'); S(tw[wj], 'font-size', 'inherit');
        }
        if (t.scrollHeight <= allow) break;
      }
      return;
    }
    if (!titleOver(c)) return;   /* مش بنفكّ الوضع الضيق — فكّه بيعمل تذبذب */
    /* ١) مسافات أضيق، والعنوان بلا حواف */
    c.setAttribute('data-cu-tight', '');
    S(t, 'padding', '0');
    S(c, 'padding', 'env(safe-area-inset-top,0px) 6px 0');
    S(c, 'gap', '2px');
    var rowT = c.querySelector('[data-cu-row]');
    if (rowT) { S(rowT, 'gap', '2px'); S(rowT, 'padding', '0'); }
    if (!titleOver(c)) return;
    /* ٢) النص الثانوي: كلمة «رجوع» تسيب الشيفرون، وأرقام البكرات أصغر */
    var b = c.querySelector('[data-cu-role="back"]');
    if (b && b.querySelector('svg')) S(b, 'font-size', '0px');
    var ws = c.querySelectorAll('[data-cu-role="wheels"] .whl');
    /* الحاوية تاخد عرض أعمدةها بس — بعض التطبيقات بتحط عرض أكبر بنفسها */
    var wg = c.querySelector('[data-cu-role="wheels"]');
    if (wg) { S(wg, 'width', 'auto'); S(wg, 'min-width', '0'); S(wg, 'max-width', 'none'); }
    /* أرضية عرض البكرة: التطبيق يقدر يمنع التصغير تحت مقاسه بـ--cu-whl-min (افتراضي 28px) */
    var floor = (getComputedStyle(c).getPropertyValue('--cu-whl-min') || '').trim() || '28px';
    for (var i = 0; i < ws.length; i++) {
      S(ws[i], 'width', floor); S(ws[i], 'min-width', floor); S(ws[i], 'max-width', floor);
      if (floor === '28px') S(ws[i], 'font-size', '11px');
    }
    if (!titleOver(c)) return;
    /* ٣) وأخيرًا: خط العنوان درجة أقل */
    var sizes = ['14px', '13px'];
    for (var s = 0; s < sizes.length; s++) {
      S(t, 'font-size', sizes[s]);
      var inner = t.querySelectorAll('h1,span,b,strong,em');
      for (var n = 0; n < inner.length; n++) S(inner[n], 'font-size', 'inherit');
      if (!titleOver(c)) return;
    }
  }

  var lastSig = '';
  function apply() {
    var c = pickCurtain();
    if (!c || !document.body.contains(c)) return;
    /* لو الشريط زي ما سبناه آخر مرة: مفيش أي إعادة تنسيق (منع CLS) */
    var sig = c.childNodes.length + '|' + c.innerHTML.length + '|' + innerWidth;
    if (sig === lastSig && c.querySelector(':scope > .cu-row')) return;
    lastSig = sig;

    var roles = [];
    function add(role, el) {
      if (!el || !c.contains(el)) return;
      for (var i = 0; i < roles.length; i++) { if (roles[i].el === el) return; }
      roles.push({ role: role, el: el });
    }

    add('back', c.querySelector('a[aria-label*="رجوع"][href],a.bk[href],a.bkhub[href],a[data-back][href],a.appbar-back[href],a[aria-label*="رجوع"],button.bkhub,button.bk,button.appbar-back,button[aria-label*="رجوع"]'));
    add('theme', c.querySelector('button[aria-label*="الوضع"],.thm,[data-theme-toggle],[data-aerf-theme]'));
    add('search', c.querySelector('button[aria-label*="بحث"],a[aria-label*="بحث"],button.p-srch,input[type="search"]'));
    add('menu', c.querySelector('button[aria-label*="المزيد"],.mnu'));
    var groups = c.querySelectorAll('[role="group"]');
    for (var g = 0; g < groups.length; g++) {
      if (groups[g].querySelector('[role="spinbutton"]')) { add('wheels', groups[g]); break; }
    }
    var TITLESEL = ['#saintsTitle', '.hd', '.ttlwrap', '.ktb-t', '.tt', 'h1', '.htxt', '.bd-cur-t', '.df-cur', '.sp', '.ed-ttl', '.brand', '.titles'];
    for (var t = 0; t < TITLESEL.length; t++) {
      var el = c.querySelector(TITLESEL[t]);
      if (!el || !textOf(el)) continue;
      if (insideAny(el, roles.map(function (r) { return r.el; }))) continue;
      if (el.closest('a,button')) continue;
      add('title', el); break;
    }
    var imgs = c.querySelectorAll('img');
    for (var m = 0; m < imgs.length; m++) {
      if (insideAny(imgs[m], roles.map(function (r) { return r.el; }))) continue;
      add('logo', imgs[m]); break;
    }
    if (!roles.length) return;
    /* ما نلمسش أي عنصر مش ستارة حقيقية: لازم يكون فوق خالص وفيه رجوع أو عنوان */
    var rr0 = c.getBoundingClientRect();
    var pinned = false;
    for (var pk in PER) { if (location.pathname.indexOf(pk) === 0) pinned = true; }
    if (rr0.top > 12 && !pinned) return;
    if (!roles.some(function (r) { return r.role === 'back' || r.role === 'title'; })) return;

    if (!roles.some(function (r) { return r.role === 'logo'; })) {
      /* مفيش أيقونة جوه الستارة: نجيب أيقونة التطبيق من هيد الصفحة، ولو مفيش نسيب مكانها فاضي */
      var ic = document.querySelector('link[rel="apple-touch-icon"][href]') ||
               document.querySelector('link[rel="icon"][href][sizes="192x192"]') ||
               document.querySelector('link[rel="icon"][href]');
      if (ic) {
        var im = document.createElement('img');
        im.className = 'cu-logo-ph';
        im.setAttribute('alt', '');
        im.setAttribute('aria-hidden', 'true');
        im.src = ic.getAttribute('href');
        c.appendChild(im);
        add('logo', im);
      }
    }

    c.setAttribute('data-cu', '');
    styleCurtain(c);

    /* الصف اللي بنملكه */
    var cuRow = c.querySelector(':scope > .cu-row');
    if (!cuRow) { cuRow = document.createElement('div'); cuRow.className = 'cu-row'; c.appendChild(cuRow); }
    cuRow.setAttribute('data-cu-row', '');
    styleRow(cuRow);

    /* كل دور في خليّة خاصة بيه — أي order جوه التطبيق ما بيأثرش */
    for (var si = 0; si < SEQ.length; si++) {
      for (var ri = 0; ri < roles.length; ri++) {
        if (roles[ri].role !== SEQ[si]) continue;
        var node = roles[ri].el, role = roles[ri].role;
        var cell = (node.closest && node.closest('.cu-cell')) || null;
        if (!cell) {
          cell = document.createElement('div');
          cell.className = 'cu-cell';
          if (node.parentNode) node.parentNode.insertBefore(cell, node);
          cell.appendChild(node);
        }
        cell.setAttribute('data-cu-cell', role);
        var olds = cuRow.querySelectorAll('.cu-cell[data-cu-cell="' + role + '"]');
        for (var oi = 0; oi < olds.length; oi++) {
          if (olds[oi] !== cell && !olds[oi].contains(node)) { if (olds[oi].parentNode) olds[oi].parentNode.removeChild(olds[oi]); }
        }
        cuRow.appendChild(cell);
        styleCell(cell, role);
        node.setAttribute('data-cu-role', role);
        if (role === 'back') styleBtn(node, true);
        else if (role === 'theme' || role === 'search' || role === 'menu') {
          styleBtn(node, false);
        }
        else if (role === 'title') styleTitle(node);
        else if (role === 'logo') styleLogo(node);
        else if (role === 'wheels') styleWheels(node);
      }
    }

    var cells = cuRow.children;
    for (var k = 0; k < cells.length; k++) {
      cells[k].style.setProperty('order', String(k + 1), 'important');
    }
    /* أي حاجة جوه الصف مش خليّة دور (مسافة/عنصر الصفحة) تتشال من العرض */
    for (var ci = 0; ci < cuRow.children.length; ci++) {
      var chd = cuRow.children[ci];
      if (!chd.classList || !chd.classList.contains('cu-cell')) S(chd, 'display', 'none');
    }

    /* أي غلاف قديم فضل فاضي بعد النقل: يتشال من الحساب البصري */
    var allEl = c.querySelectorAll('*');
    for (var ai = 0; ai < allEl.length; ai++) {
      var e2 = allEl[ai];
      if (e2.classList && (e2.classList.contains('cu-cell') || e2.classList.contains('cu-row'))) continue;
      if (e2.contains(cuRow)) continue;
      if (e2.closest && e2.closest('.cu-cell')) continue;
      if (textOf(e2)) continue;
      if (e2.querySelector('img,svg,[data-cu-role],input,[role="spinbutton"]')) continue;
      S(e2, 'display', 'none');
    }

    /* السطر الفرعي (زي «إشراف القس تاوضروس…») يفضل ظاهر تحت العنوان */
    var subEl = null;
    var subCand = c.querySelector('#subline, p.subline, .subline');
    if (!subCand) {
      var ps = c.querySelectorAll('p,small');
      for (var pi = 0; pi < ps.length; pi++) {
        if (ps[pi].closest('[data-cu-role],.cu-cell')) continue;
        if (!textOf(ps[pi])) continue;
        if (ps[pi].querySelector('button,a[href]')) continue;
        subCand = ps[pi]; break;
      }
    }
    if (subCand) subEl = subCand;
    for (var hi = 0; hi < c.children.length; hi++) {
      var hk = c.children[hi];
      if (hk === cuRow) continue;
      if (isPageEl(hk)) continue;
      if (hk.contains(cuRow)) { S(hk, 'display', 'contents'); continue; }
      if (subEl && (hk === subEl || hk.contains(subEl))) continue;
      if (!subEl && /^(P|SMALL)$/.test(hk.tagName) && textOf(hk) && !hk.querySelector('button,a[href]')) { subEl = hk; continue; }
      S(hk, 'display', 'none');
    }

    var titleEl = cuRow.querySelector('.cu-cell[data-cu-cell="title"]');
    if (subEl && titleEl) {
      var box = titleEl.querySelector('.cu-titles');
      if (!box) { box = document.createElement('div'); box.className = 'cu-titles'; titleEl.appendChild(box); }
      var tNode = titleEl.querySelector('[data-cu-role="title"]');
      if (tNode && tNode.parentNode !== box) box.appendChild(tNode);
      if (subEl.parentNode !== box) box.appendChild(subEl);
      S(box, 'display', 'flex'); S(box, 'flex-direction', 'column'); S(box, 'justify-content', 'center');
      S(box, 'min-width', '0'); S(box, 'width', '100%'); S(box, 'gap', '1px');
      S(subEl, 'display', 'block'); S(subEl, 'margin', '0'); S(subEl, 'padding', '0');
      S(subEl, 'font-size', '11px'); S(subEl, 'line-height', '1.25'); S(subEl, 'font-weight', '400');
      S(subEl, 'color', FG); S(subEl, '-webkit-text-fill-color', 'currentColor'); S(subEl, 'opacity', '.82');
      S(subEl, 'white-space', 'nowrap'); S(subEl, 'overflow', 'hidden'); S(subEl, 'text-overflow', 'ellipsis');
      if (tNode) { S(tNode, 'flex', '0 0 auto'); S(tNode, 'width', '100%'); }
      var tall = 'calc(72px + env(safe-area-inset-top,0px))';
      S(c, 'height', tall); S(c, 'min-height', tall); S(c, 'max-height', tall);
      c.setAttribute('data-cu-sub', '');
    }

    /* أغلفة قديمة فاضية: تتشال من الحساب البصري */
    for (var xi = 0; xi < c.children.length; xi++) {
      var ch = c.children[xi];
      if (ch === cuRow) continue;
      if (isPageEl(ch)) continue;
      if (ch.contains(cuRow)) { S(ch, 'display', 'contents'); continue; }
      if (!textOf(ch) && !ch.querySelector('button,a[href],img,input')) S(ch, 'display', 'none');
    }

    fitTitle(c);
    /* ٢٥ ديسمبر ٢٠٢٦ — عرض العنوان بيتغيّر بعد ما الخطوط/النص يستقرّوا (من غير أي تغيير في DOM)،
       فبنعيد القياس مرتين. fitTitle بترجّع العنوان لطبيعته في أولها، فإعادة القياس آمنة. */
    try {
      setTimeout(function () { fitTitle(c); }, 400);
      setTimeout(function () { fitTitle(c); }, 1200);
    } catch (e) {}

    document.documentElement.setAttribute('data-curtain-unified', VER);
  }

  var timer = null;
  function later() { if (timer) clearTimeout(timer); timer = setTimeout(function () { timer = null; apply(); }, 350); }

  function boot() {
    apply();
    /* تنسيق مرة واحدة عند التحميل، ومرة بعد استقرار الخطوط، ومرة بعد ٧٠٠ms —
       مفيش أي إعادة تنسيق دورية: أي إعادة ترتيب بعد أول رسم بتعمل CLS. */
    try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { apply(); }); } catch (e) {}
    try {
      new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++) {
          if (muts[i].type === 'childList' && muts[i].addedNodes.length) { later(); return; }
        }
      }).observe(document.body, { childList: true, subtree: true });
    } catch (e) {}
    /* صفحة شريطها فاضي في الأول والعنوان بييجي متأخر: نستنى ظهوره ونربطه،
       ولو ما ظهرش في ٢٠ ثانية نسيبها زي ما هي. صفحات فيها عنوان أصلًا مش بتتأثر. */
    /* شريط فاضي والعنوان ممكن ييجي متأخر: نراقب مرة واحدة، وأول ما العنوان يظهر
       نربطه ونفصل المراقبة. لو ما ظهرش، مفيش أي إعادة ترتيب تانية. */
    try {
      var c0 = document.querySelector('[data-cu]');
      if (c0 && !c0.querySelector('[data-cu-role="title"]')) {
        var mo = new MutationObserver(function () {
          var cc = document.querySelector('[data-cu]');
          if (!cc) { mo.disconnect(); return; }
          if (!cc.querySelector('[data-cu-role="title"]')) return;
          mo.disconnect();
          apply();
        });
        mo.observe(c0, { childList: true, subtree: true, characterData: true });
      }
    } catch (e) {}
    addEventListener('resize', later);
    addEventListener('hashchange', later);
    addEventListener('popstate', later);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
