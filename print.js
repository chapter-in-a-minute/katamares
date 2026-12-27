/* ===== محرك طباعة العظة (KPRINT) =====
   نفس المحرك بيستخدمه التطبيق (طباعة من نفس الصفحة) وصفحة الطباعة المستقلة (print.html)
   عشان الورق يطلع بالحرف نفسه في الحالتين: نفس المقاسات، نفس التوزيع، نفس الهوامش.
   اللي بيتطبع: العنوان · الفكرة · قايمة العناصر · العناصر بآياتها وشروحها — ومفيش غيرها.
   القطع بين العناصر بس (قرار أبونا ٢٧ ديسمبر): أي صفحة بعد الأولى تبدأ بعنصر كامل. */
(function (w) {
  'use strict';
  var DIM = { A6: { w: 105, h: 148 }, A5: { w: 148, h: 210 }, A4: { w: 210, h: 297 }, Letter: { w: 215.9, h: 279.4 } };
  var GEOM = { A6: { fs: 8.6, tfs: 14 }, A5: { fs: 13.3, tfs: 20.5 }, A4: { fs: 11.8, tfs: 19 }, Letter: { fs: 11.8, tfs: 19 } };
  var MIN = { A6: 6, A5: 8, A4: 9, Letter: 9 };      /* أرضية مقروئية */
  var ORDER = ['A6', 'A5', 'A4', 'Letter'];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function pageCss(paper) {
    var d = DIM[paper] || DIM.A4;
    return '@page{size:' + d.w + 'mm ' + d.h + 'mm;margin:0}';
  }
  /* أجزاء العظة: العنوان+الفكرة قطعة واحدة (ما ينفصلوش)، والقايمة قطعة، وكل عنصر قطعة */
  function buildBlocks(s) {
    var out = [];
    var its = (s && s.items) || [];
    var nm = ((Array.isArray(s && s.names) && s.names.length) ? s.names : its.map(function (it) { return it.name || it.title || it.slot || it.s; }))
      .map(function (x) { return String(x || '').trim(); }).filter(Boolean);
    /* أيام أسبوع الآلام كل عناصرها على قراءة/ساعة واحدة: السطر يتكتب مرة تحت الفكرة */
    var slots = [];
    its.forEach(function (it) {
      var v = String(it.title || it.slot || it.s || '').trim();
      if (v && slots.indexOf(v) < 0) slots.push(v);
    });
    var oneSlot = slots.length === 1 ? slots[0] : '';
    var head = document.createElement('section'); head.className = 'pr-b pr-head';
    head.innerHTML = '<h1 class="pr-t">' + esc((s && s.t) || '') + '</h1>'
      + (s && s.m ? '<p class="pr-m">' + esc(s.m) + '</p>' : '')
      + (oneSlot ? '<p class="pr-g">' + esc(oneSlot) + '</p>' : '');
    out.push(head);
    if (nm.length) {
      var box = document.createElement('section'); box.className = 'pr-b pr-names';
      box.innerHTML = '<p class="pr-nh">عناصر العظة</p><ol class="pr-nl">'
        + nm.map(function (x, i) { return '<li><span class="pr-nn">' + (i + 1) + '</span><span>' + esc(x) + '</span></li>'; }).join('')
        + '</ol>';
      out.push(box);
    }
    its.forEach(function (it, i) {
      var sec = document.createElement('section'); sec.className = 'pr-b pr-item';
      var slot = String(it.title || it.slot || it.s || '').trim();
      var name = String(it.name || '').trim();     /* على الورق: عنوان العنصر اسمه زي قايمة العناصر، والقراءة جنبه */
      var title = name || slot;
      /* المرجع: نفس طريقة الشاشة — الأرقام داخل عزل FSI/PDI عشان ترتيبها يطلع صح في العربي */
      var ref = String(it.ref || '').trim()
        .replace(/\s*:\s*/, ':')
        .replace(/^(.+?)\s*(\d+:\d+)$/, '$1 \u2068$2\u2069');
      var verse = String(it.v || '').trim();
      var gl = String(it.gl || '').trim();
      var exp = String(it.x || '').trim();
      var h = '<p class="pr-ih"><span class="pr-n">' + (i + 1) + '</span><span class="pr-slot">' + esc(title) + '</span>'
        + (slot && slot !== title && slot !== oneSlot ? '<span class="pr-sub">' + esc(slot) + '</span>' : '')
        + (ref ? '<span class="pr-ref">' + esc(ref) + '</span>' : '') + '</p>';
      if (gl) h += '<p class="pr-g">' + esc(gl) + '</p>';
      if (verse) h += '<p class="pr-v">' + esc(verse) + '</p>';
      if (exp) h += '<p class="pr-x">' + esc(exp) + '</p>';
      sec.innerHTML = h; out.push(sec);
    });
    /* التشكيل: نفس قاعدة التطبيق — النص المشكّل بخط النسخ، وبتتحط قبل القياس */
    var MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08E1\u08E3-\u08FF]/;
    var markVoc = function (el) {
      if (!el || el.nodeType !== 1 || el.classList.contains('voc')) return;
      for (var n = el.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3 && MARKS.test(n.nodeValue || '')) { el.classList.add('voc'); return; }
      }
    };
    out.forEach(function (b) { markVoc(b); b.querySelectorAll('*').forEach(markVoc); });
    return out;
  }
  /* بيرسم الصفحات جوّه root ويرجّع {pages, fs, pc} */
  function render(root, s, paper) {
    if (!root || !s) return null;
    paper = DIM[paper] ? paper : 'A4';
    var g = GEOM[paper], dim = DIM[paper], floor = MIN[paper] || 9;
    root.dataset.paper = paper;
    root.classList.add('measuring');
    /* ٢٨ ديسمبر ٢٠٢٦: القياس كله بيحصل والزوم متصفّر — القياس جوّه حاوية مزوّمة
       بيرجّع أطوال متحجّمة فالتوزيع بيحسب البلوكات أصغر والورق بيتقصّ. */
    root.style.setProperty('--pz', '1');
    root.innerHTML = '';
    var page0 = document.createElement('div'); page0.className = 'pr-page';
    var body0 = document.createElement('div'); body0.className = 'pr-body';
    page0.appendChild(body0); root.appendChild(page0);
    var blocks = buildBlocks(s);
    blocks.forEach(function (b) { body0.appendChild(b); });
    var avail = body0.clientHeight;
    /* offsetHeight مابيتأثرش بالزوم — أنضف من getBoundingClientRect هنا */
    var usedH = function (arr) { return arr.reduce(function (a, el) { return a + (el.offsetHeight || 0); }, 0); };
    var measure = function () { return blocks.map(function (b) { return b.offsetHeight || 0; }); };
    var pack = function (hs) {
      var out = [], cur = [], used = 0;
      for (var i = 0; i < hs.length; i++) {
        if (cur.length && used + hs[i] > avail + .5) { out.push(cur); cur = []; used = 0; }
        cur.push(i); used += hs[i];
      }
      if (cur.length) out.push(cur);
      return out;
    };
    var fs0 = g.fs, tfs0 = g.tfs, fs = fs0, pc = 1;
    var setSizes = function () {
      root.style.setProperty('--pfs', fs.toFixed(2) + 'pt');
      root.style.setProperty('--ptfs', (tfs0 * fs / fs0).toFixed(2) + 'pt');
      root.style.setProperty('--pc', pc.toFixed(2));
    };
    /* المقاسات بتتطبق قبل أول قياس — وإلا القياس ياخد مقاس ورقة تانية متسيّب على العنصر */
    setSizes();
    var hs = measure(), parts = pack(hs);
    /* سقف أبونا: صفحتين على أي مقاس. نصغّر المسافات الأول، وبعدها حجم الخط، لحد الأرضية */
    var shrinkTo = function (target) {
      while (parts.length > target) {
        if (pc > .35) { pc = Math.round((pc - .12) * 100) / 100; }
        else if (fs > floor + .05) { fs = Math.round((fs - .15) * 100) / 100; if (fs < floor) fs = floor; }
        else break;
        setSizes(); hs = measure(); parts = pack(hs);
      }
    };
    shrinkTo(2);
    /* عنصر أطول من صفحة كاملة: نصغّر لحد ما يدخل في صفحة واحدة (أو نوصل الأرضية) */
    while (hs.some(function (h) { return h > avail - 1; }) && fs > floor + .05) {
      fs = Math.round((fs - .15) * 100) / 100; if (fs < floor) fs = floor;
      setSizes(); hs = measure(); parts = pack(hs);
    }
    /* صفحة تانية شبه فاضية (أقل من ٣٥٪): نحاول نلمّها في صفحة واحدة طالما فوق الأرضية */
    if (parts.length === 2) {
      var lastUsed = parts[1].reduce(function (a, i) { return a + hs[i]; }, 0);
      if (lastUsed < avail * .35) shrinkTo(1);
    }
    setSizes();
    var pages = parts.map(function (list) { return list.map(function (i) { return blocks[i]; }); });
    /* ما نسيّبش عنصر يتيم لوحده في صفحة لو ينفع ننقل واحد معاه */
    for (var i = pages.length - 1; i > 0; i--) {
      if (pages[i].length !== 1 || pages[i - 1].length < 3) continue;
      var cand = pages[i - 1][pages[i - 1].length - 1];
      if (usedH([cand].concat(pages[i])) > avail + .5) continue;
      pages[i - 1].pop(); pages[i].unshift(cand);
    }
    root.innerHTML = '';
    pages.forEach(function (list, idx) {
      var pg = document.createElement('div'); pg.className = 'pr-page';
      var bd = document.createElement('div'); bd.className = 'pr-body';
      list.forEach(function (el) { bd.appendChild(el); });
      pg.appendChild(bd);
      if (pages.length > 1) {
        var ft = document.createElement('div'); ft.className = 'pr-foot';
        ft.textContent = (idx + 1) + ' / ' + pages.length;
        pg.appendChild(ft);
      }
      root.appendChild(pg);
    });
    root.classList.remove('measuring');
    return { pages: pages.length, fs: fs, pc: pc, paper: paper };
  }
  w.KPRINT = { DIM: DIM, GEOM: GEOM, MIN: MIN, ORDER: ORDER, buildBlocks: buildBlocks, render: render, pageCss: pageCss };
})(window);
