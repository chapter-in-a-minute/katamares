(() => {
'use strict';

const HOME = '/' + (location.pathname.split('/')[1] || '') + '/';
/* علامة البيلد اللي بتشتغل فعلاً — data-rd في HTML و data-rd-js هنا */
window.__rdBuild = 'katamares-20270102-2335';
try { document.documentElement.dataset.rdJs = 'katamares-20270102-2335'; } catch (e) {}

const HUB = 'بيت أبويا';
const INDEX = '/katamares/';   // فهرس التطبيقات
const AT_ROOT = HOME === location.pathname;

const C = Copt, S = Seasons;
const $ = (s, r = document) => r.querySelector(s);
/* ١٩ ديسمبر ٢٠٢٦ (قرار أبونا ٨): الأرقام إنجليزي في كل الواجهة — الدالة بقت تمرير مباشر */
const AR = n => String(n);
const GM = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const P = n => String(n).padStart(2, '0');
let MIN = 2026, MAX = 2035, CY0 = 1742, CY1 = 1752;   // تُضبط من بيانات days.json نفسها عند التشغيل
let D = null, V = null, M = {}, SM = {}, mode = 'g', cur = null;     // cur = {y,m,d} gregorian
let pkOpen = false;                        // date picker open/closed — must survive render(). M1: مقفول في الأول (الكالندر كان واخد أول الشاشة)
const st = { get(k, f) { try { return localStorage.getItem(k) ?? f; } catch (_) { return f; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} } };

// theme + zoom
/* أساس مقياس التكبير: اللي كان بيتعرض ١٢٠٪ هو ١٠٠٪ (طلب أبونا ١٢ ديسمبر) */
const ZBASE = 1.296;
/* المدى والخطوة على نفس أساس المعايرة: كل رقم × ١.٠٨ (نفس المدى المعروض والخطوة اللي كان عليها) */
const ZMIN = 0.756, ZMAX = 1.62, ZSTEP = 0.054;
let wheelLock = 0;
function applyPrefs() {
  const t = st.get('kat-theme', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  document.documentElement.dataset.theme = t;
  const tb = document.getElementById('th');
  if (tb) tb.setAttribute('aria-pressed', t === 'dark' ? 'true' : 'false');
  document.documentElement.style.setProperty('--z', st.get('kat-z', String(ZBASE)));
  /* ٢٤ ديسمبر ٢٠٢٦: v7.css بيثبّت --lh = --v7-lh بـ!important، فكانت بكرة التباعد
     بتحفظ القيمة ومفيش أي أثر على النص. بنكتب الاتنين من نفس المصدر — اللي في البكرة
     هو اللي بيتطبّق. */
  /* ٢٥ ديسمبر ٢٠٢٦: القيمة المحفوظة هي ارتفاع السطر الحقيقي — بنردها لشبكة البكرة (٠٫٠٥) */
  const lhRaw = +st.get('kat-lh', '1.4');
  const lhSnap = Math.round(Math.min(2.2, Math.max(1.0, Math.round(lhRaw * 20) / 20)) * 100) / 100;
  const lhNow = String(lhSnap);
  if (lhNow !== st.get('kat-lh', '1.4')) st.set('kat-lh', lhNow);
  document.documentElement.style.setProperty('--lh', lhNow);
  document.documentElement.style.setProperty('--v7-lh', lhNow);
  wheelLock = Date.now() + 700;            // the text size changed row heights: browser scroll events in this window are not user choices
  requestAnimationFrame(realignWheels); setTimeout(realignWheels, 150); setTimeout(realignWheels, 450);
}
/* الوضع الليلي التلقائي: يتبع النظام وقت التشغيل، ولا يمس أي اختيار محفوظ */
try {
  const _mq = matchMedia('(prefers-color-scheme: dark)');
  const _onSys = () => { if (!st.get('kat-theme')) applyPrefs(); };
  if (_mq.addEventListener) _mq.addEventListener('change', _onSys); else if (_mq.addListener) _mq.addListener(_onSys);
} catch (_) {}
const rowH = el => el.getBoundingClientRect().height || el.offsetHeight || 46;   // fractional height: offsetHeight rounds, and the rounding error piles up over 300 rows
/* عرض ثابت لزر اسم اليوم: نقيس أطول اسم ممكن مرة واحدة، فالزر ما يتغيّرش مقاسه ولا مكانه */
function fitDayBtn() {
  const b = document.querySelector('.daybtn'); if (!b) return;
  const fam = getComputedStyle(b).fontFamily;
  const cv = document.createElement('canvas').getContext('2d');
  cv.font = '800 17px ' + fam;
  const wd = ['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
  const od = ['الأول','الثاني','الثالث','الرابع','الخامس'];
  let max = 0;
  wd.forEach(d => od.forEach(o => { const w = cv.measureText(d + ' ' + o).width; if (w > max) max = w; }));
  if (max > 0) document.documentElement.style.setProperty('--dayw', Math.ceil(max + 72) + 'px');
}

function realignWheels() { DateWheel.realign(); }   /* عجلة التاريخ المشتركة: /shared/datewheel.js */
applyPrefs();

const today = () => { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() }; };

/* اسم اليوم: المصدر يكتبه «4 الأحد»، ويُعرض «الأحد الرابع» */
const ORD = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر', 'الحادي عشر', 'الثاني عشر'];
function dayNameOf(title, info, wd) {
  const raw = String(info || title || '').trim();
  if (!raw) return wd;                       // مفيش اسم في المصدر: يظهر اسم اليوم نفسه
  const m = raw.match(/^(\d+)\s+(\S.*)$/);
  if (m && C.WEEKDAYS.indexOf(m[2]) > -1) return m[2] + ' ' + (ORD[+m[1] - 1] || AR(+m[1]));
  return raw;
}
const iso = g => `${g.y}-${P(g.m)}-${P(g.d)}`;
const inRange = g => g.y >= MIN && g.y <= MAX;
const dayIndex = g => C.gToDay(g.y, g.m, g.d) - C.gToDay(MIN, 1, 1);

function parseRef(ref) {                    // "8:19-9:24" / "9:1-14" / "9:10,17" -> [[chapter, verse], ...] (verse 0..: end of chapter marker 999)
  const out = [];
  let m = String(ref).match(/^(\d+):(\d+)-(\d+):(\d+)$/);
  if (m) { const c1 = +m[1], v1 = +m[2], c2 = +m[3], v2 = +m[4];
    for (let c = c1; c <= c2; c++) out.push([c, c === c1 ? v1 : 1, c === c2 ? v2 : 999]);
    return out; }
  m = String(ref).match(/^(\d+):(.+)$/); if (!m) return out;
  for (const part of m[2].split(',')) {
    const r = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (r) out.push([+m[1], +r[1], r[2] ? +r[2] : +r[1]]);
  }
  return out;
}
const str = i => (i == null ? '' : D.strings[i]);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function lxx(n) {                          // Hebrew psalm number -> Greek (LXX) number; null where the mapping is not one-to-one
  if (n <= 8 || n >= 148) return n;
  if ((n >= 11 && n <= 113) || (n >= 117 && n <= 146)) return n - 1;
  return null;                              // 9-10, 114-116, 147: split or merged in the Greek numbering
}
const vnumHtml = (num) => {
  /* العزل مرة واحدة حوالين الشاهد كله (LRI…PDI): الترتيب بيتحفظ جوه السياق اللاتيني،
     وبدون span لكل مقطع (كان بيكبّر عرض الكارت ١٠px ويتقص آخر رقم على 390px) */
  const run = String(num).split(/\s*،\s*/).filter(Boolean).join('، ');
  return '<span class="vnum">' + '\u2066' + esc(run) + '\u2069' + '</span>';
};
/* عزل نصي لأي تعبير رقمي جوه نص عادي: مدى/قائمة/نسبة (كل رقم لوحده والفاصل بره) */
const isoText = t => String(t || '')
  .replace(/\b(?:PG|PL)\s*[0-9]+(?:\s*:\s*[0-9]+(?:\s*[-\u2013]\s*[0-9]+)?)?/g, m => '\u2066' + m + '\u2069')
  .replace(/[0-9\u0660-\u0669]+(?:\s*[:\uFF1A\-\u2013\/]\s*[0-9\u0660-\u0669]+)*\s*[%\u066a]?/g, m => '\u2066' + m + '\u2069');
/* نفس الشاهد بس HTML: اسم السفر نص عادي وجزء الأرقام في span.vnum ما يتلفّش */
function passageHtml(p) {
  const t = passageLabel(p);
  const m = t.match(/^(.*?)([\d٠-٩].*)$/);
  return m ? esc(m[1]) + vnumHtml(m[2]) : esc(t);
}
function passageLabel(p) {
  /* قاعدة الشواهد (RULE.md): أرقام الشاهد عربي-هندي، ومسافة بعد النقطتين بس «ف: آية»،
     ورقم الجزء اللاتيني في اسم السفر («1 يوحنا») بيبقى عربي — من غير أي override */
  let t = `${D.books[p[0]] || ''} ${AR(p[2])}`.replace(/[:\uFF1A]/g, ': ')
    .replace(/\s*[,،]\s*/g, '، ').replace(/\s*([-–])\s*/g, '$1');
  t = t.replace(/^([0-9]+)\s*/, (x, d) => EN2AR(d) + ' ');
  return t.replace(/\s+/g, ' ').trim();
}


/* ===== بكرات الأرقام: كل رقم في التطبيق يُغيَّر بالبكرة لا بالكتابة ===== */
const GY_MIN = 1900, GY_MAX = 2199, CY_MIN = 1616, CY_MAX = 1915;
const range = (a, b) => { const o = []; for (let i = a; i <= b; i++) o.push(i); return o; };

function wheelHTML(id, label, values, sel, txt) {
  return DateWheel.markup({ id: id, label: label, values: values, sel: sel, text: txt });
}

function commitWheel(kind, v) {
  /* ٢٥ ديسمبر ٢٠٢٦ · بكرة اليوم في البطل: بتغيّر اليوم على طول (مش مسوّدة) */
  if (kind === 'hd') { draft = null; pkOpen = false; setFromG({ y: cur.y, m: cur.m, d: v }); return; }
  const act = document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('wh') ? document.activeElement.id : null;
  const base = pkSel();
  if (mode === 'g') {
    let y = base.y, m = base.m, d = base.d;
    if (kind === 'gy') y = v; else if (kind === 'gm') m = v; else d = v;
    const nd = new Date(y, m, 0).getDate();
    if (d > nd) d = nd;
    if (!C.validG(y, m, d)) return;
    draft = { y, m, d };
  } else {
    const c0 = C.gregorianToCoptic(base.y, base.m, base.d);
    let y = c0.y, m = c0.m, d = c0.d;
    if (kind === 'cy') y = v; else if (kind === 'cm') m = v; else d = v;
    const ml = C.monthLength(y, m);
    if (d > ml) d = ml;
    if (!C.validC(y, m, d)) return;
    const gg = C.copticToGregorian(y, m, d);
    draft = { y: gg.y, m: gg.m, d: gg.d };
  }
  paintDayBtn();                       /* معاينة في زر التاريخ بس — الصفحة ما بتتغيّرش قبل «تطبيق» */
  if (act) { const el = document.getElementById(act); if (el) el.focus({ preventScroll: true }); }
}

/* زر التاريخ بيكتب الميلادي والقبطي للمختار الحالي (أو المسوّدة) من غير إعادة رسم الصفحة */
function paintDayBtn() {
  const b = document.getElementById('daybtn'); if (!b) return;
  const g2 = pkSel(), c2 = C.gregorianToCoptic(g2.y, g2.m, g2.d); if (!c2) return;
  const cd = b.querySelector('.cd'), gd = b.querySelector('.gd');
  if (cd) { cd.querySelector('b').textContent = String(c2.d) + ' ' + C.MONTHS[c2.m - 1]; cd.querySelector('span').textContent = String(c2.y) + ' ق'; }
  if (gd) { gd.querySelector('b').textContent = String(g2.d) + ' ' + GM[g2.m - 1]; gd.querySelector('span').textContent = String(g2.y) + ' م'; }
  b.setAttribute('aria-label', 'تغيير التاريخ — ' + AR(c2.d) + ' ' + C.MONTHS[c2.m - 1] + ' ' + AR(c2.y) + ' ق ' + AR(g2.d) + ' ' + GM[g2.m - 1] + ' ' + AR(g2.y) + ' م');   /* ٢٥ ديسمبر ٢٠٢٦ · axe: شيلنا الفاصلة بعد «ق» عشان الاسم المتاح يحتوي النص الظاهر حرفيًا */
}

function initWheels() { DateWheel.mount(document, commitWheel); }   /* السلوك من المكوّن المشترك */

/* زرار واحد لضبط الكتابة + لوحته */
/* طلب أبونا ١٢ ديسمبر: إعادة معايرة المقياس — اللي كان بيتعرض ١٢٠٪ يبقى ١٠٠٪
   بنفس الحجم المرسوم بالحرف. المعروض = الفعلي ÷ ١.٢٩٦، والمدى يترتب على كده. */
const zoomPct = () => Math.round((+st.get('kat-z', String(ZBASE))) * 100 / ZBASE) + '%';
function syncZval() { const v = document.getElementById('zval'); if (v) v.textContent = zoomPct(); const w = document.getElementById('zp2'); if (w) w.textContent = zoomPct(); }
/* ---------- زر رجوع الموبايل (٢٥ ديسمبر ٢٠٢٦، نفس حل إصحاح بالحرف) ----------
   كل فتحة جوه التطبيق (قراءة · عظة · قسم · لوحة المزيد) بتضيف history entry، وpopstate
   بيقفل اللي مفتوح بدل ما يخرج من الموقع. الزرار الداخلي «رجوع» ما اتغيرش. */
var __views = [];
let __rdClose = null;            /* ٢٨ ديسمبر ٢٠٢٦: مقفول شاشة القراءة المفتوحة دلوقتي (زرار رجوعها) */
function viewOpen(close) {
  try { history.pushState({ katView: 1 }, ''); } catch (e) { return; }
  if (typeof close === 'function') __views.push(close);
}
addEventListener('popstate', function () {
  var close = __views.pop();
  if (close) { try { close(); } catch (e) { } }
});

/* ══ ٢٨ ديسمبر ٢٠٢٦ · شاشة قراءة مستقلة (#katReader في <body>) ══
   ليه كده وليس لوحة جوّه #app:
   ١) إعادة رسم #app (وصول التأملات/العظات/تغيير اليوم) كانت بتمسح اللوحة في نص الفتح.
   ٢) المستمع بيتحط مرة واحدة على المستند (تفويض) — مفيش زرار يفضل من غير معالج بعد
      إعادة رسم، ومفيش ازدواج ربط.
   ٣) كل فتح له رقم (__rdToken): أي تحميل نص قديم بيخلص متأخر ما بيكتبش فوق اللي مفتوح.
   ٤) الرجوع بيقفل الشاشة نفسها مباشرة، ومش بيعتمد على مكدّس __views المشترك مع الأقسام. */
let __rdToken = 0;
let __rdPushed = false;
function katReader() {
  let el = document.getElementById('katReader');
  if (el) return el;
  el = document.createElement('div');
  el.id = 'katReader';
  el.className = 'katrd';
  el.hidden = true;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', 'شاشة القراءة');
  el.innerHTML = '<div class="katrd-head"><button class="katrd-back" type="button" aria-label="رجوع"><span>رجوع</span></button>'
    + '<div class="katrd-ttl"><b class="katrd-t"></b><span class="katrd-s"></span></div></div>'
    + '<div class="txt"></div>';
  el.style.cssText = 'position:fixed;inset:0;z-index:95;display:none;overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch';
  document.body.appendChild(el);
  return el;
}
function rdClose() {
  const el = document.getElementById('katReader');
  __rdToken++;
  __rdClose = null;
  if (el) { el.hidden = true; el.style.display = 'none'; el.classList.remove('on'); el.dataset.r = el.dataset.k = el.dataset.in = el.dataset.co = el.dataset.cm = el.dataset.cd = ''; }
  document.documentElement.style.overflow = '';
  document.querySelectorAll('.tiles .rd.open').forEach(t => { t.classList.remove('open'); const b = t.querySelector('button'); if (b) b.setAttribute('aria-expanded', 'false'); });
  if (__rdPushed) { __rdPushed = false; try { history.back(); } catch (e) { } }
}
function rdOpen(tile) {
  const el = katReader();
  const token = ++__rdToken;
  const kEl = $('.k', tile), rfEl = $('.refs', tile);
  const ttl = $('.katrd-t', el), sub = $('.katrd-s', el);
  if (ttl) ttl.textContent = kEl ? kEl.textContent.trim() : '';
  if (sub) sub.textContent = rfEl ? rfEl.textContent.replace(/\s+/g, ' ').trim() : '';
  const box = $('.txt', el);
  delete box.dataset.done;
  box.innerHTML = '<p class="intro">' + (tile.classList.contains('syn') ? 'بيحمّل السنكسار…' : 'بيحمّل القراءة…') + '</p>';
  el.hidden = false; el.style.display = 'block'; el.scrollTop = 0;
  document.documentElement.style.overflow = 'hidden';
  el.classList.add('on');
  __rdClose = rdClose;
  if (!__rdPushed) { try { history.pushState({ katView: 1 }, ''); __rdPushed = true; } catch (e) { } }
  const isSyn = tile.classList.contains('syn');
  const tmp = document.createElement('div');
  tmp.innerHTML = '<div class="txt"></div>';
  const paint = () => {
    if (token !== __rdToken) return;
    const src = tmp.querySelector('.txt');
    box.innerHTML = src.innerHTML;
    if (isSyn) box.insertAdjacentHTML('beforeend', SRC_NOTE);
    el.scrollTop = 0;
  };
  (async () => {
    try {
      if (isSyn) {
        Object.assign(tmp.dataset, { cm: tile.dataset.cm, cd: tile.dataset.cd });
        await fillSyn(tmp);
        paint();
      } else {
        await loadVersesFor(tile.dataset.r);
        if (token !== __rdToken) return;
        Object.assign(tmp.dataset, { r: tile.dataset.r, k: tile.dataset.k, in: tile.dataset.in, co: tile.dataset.co });
        await fill(tmp);
        paint();
      }
    } catch (e) {
      if (token === __rdToken) box.innerHTML = '<p class="intro">تعذّر تحميل النص الآن.</p>';
    }
  })();
}
/* مستمع واحد للمستند كله: بيشتغل قبل أي معالج تاني، وبيقعد بعد أي إعادة رسم */
document.addEventListener('click', function (ev) {
  const t = ev.target;
  if (!t || !t.closest) return;
  const back = t.closest('#katReader .katrd-back');
  if (back) { ev.preventDefault(); rdClose(); return; }
  const btn = t.closest('.tiles .rd.rt > button');
  if (!btn) return;
  ev.preventDefault();
  rdOpen(btn.parentElement);
}, true);
addEventListener('popstate', function () { if (__rdClose) rdClose(); });

/* ══ ٢٩ ديسمبر ٢٠٢٦ · شاشة العظة المستقلة (#sermReader في <body>) ══
   نفس نمط شاشة القراءة: العناصر جوّه «عظات» بقت سطور كتابة، والضغط على سطر بيفتح
   العظة كاملة في شاشة لوحدها (عنوان + وصف + العناصر السبعة + المقالات + مقاس الطباعة)،
   وزرار رجوع واحد بيقفلها ويرجّع للسطور. الشاشة في <body> عشان ما تتمسحش مع إعادة رسم #app. */
let __srPushed = false;
function sermReader() {
  let el = document.getElementById('sermReader');
  if (el) return el;
  el = document.createElement('div');
  el.id = 'sermReader';
  el.className = 'sermrd';
  el.hidden = true;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', 'شاشة العظة');
  el.innerHTML = '<div class="sermrd-head"><button class="sermrd-back" type="button" aria-label="رجوع"><span>رجوع</span></button><div class="sermrd-ttl"><b class="sermrd-t"></b></div></div><div class="sermrd-body"></div>';
  el.style.cssText = 'position:fixed;inset:0;z-index:96;display:none;overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;background:var(--bg,#f7f4ee)';
  document.body.appendChild(el);
  return el;
}
function sermClose() {
  const el = document.getElementById('sermReader');
  if (el) {
    el.hidden = true; el.style.display = 'none';
    const b = el.querySelector('.sermrd-body'); if (b) b.innerHTML = '';
    const t = el.querySelector('.sermrd-t'); if (t) t.textContent = '';
  }
  document.documentElement.style.overflow = '';
  if (__srPushed) { __srPushed = false; try { history.back(); } catch (e) { } }
}
function sermOpen(i) {
  const d = daySerm(cur);
  const s = d && d.sel && d.sel.sermons && d.sel.sermons[i];
  if (!s) return;
  const el = sermReader();
  const t = el.querySelector('.sermrd-t');
  if (t) t.textContent = s.t || '';
  const body = el.querySelector('.sermrd-body');
  body.innerHTML = sermInnerHtml(s);
  el.hidden = false; el.style.display = 'block'; el.scrollTop = 0;
  document.documentElement.style.overflow = 'hidden';
  bindPrint(body, s);
  if (!__srPushed) { try { history.pushState({ katView: 1 }, ''); __srPushed = true; } catch (e) { } }
}
document.addEventListener('click', function (ev) {
  const t = ev.target;
  if (!t || !t.closest) return;
  const back = t.closest('#sermReader .sermrd-back');
  if (back) { ev.preventDefault(); ev.stopPropagation(); sermClose(); return; }
  const card = t.closest('.sermbox .selsrows > .selcard');
  if (!card) return;
  ev.preventDefault(); ev.stopPropagation();
  sermOpen(parseInt(card.dataset.i, 10) || 0);
}, true);
addEventListener('popstate', function () { if (__srPushed) sermClose(); });

function closeAap() { const p = document.getElementById('aap'); if (p) p.classList.remove('on'); document.documentElement.style.overflow = ''; }
function openAap() {
  let p = document.getElementById('aap');
  const wasOn = !!(p && p.classList.contains('on'));
  if (!p) {
    p = document.createElement('div'); p.id = 'aap'; p.className = 'zpan';
    p.setAttribute('role', 'dialog'); p.setAttribute('aria-modal', 'true'); p.setAttribute('aria-label', 'المزيد');
    p.innerHTML = '<div class="zpan-bd" data-a="x"></div><div class="zpan-pn">'
      + '<div class="zpan-gr"></div>'
      + '<p class="zpan-t">تباعد الأسطر</p>'
      + '<div class="zpan-r"><button class="zbtn lhb" type="button" data-a="lc" aria-label="تباعد الأسطر"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5.5h12M9 12h12M9 18.5h12"/><path d="M4 7v10"/><path d="M1.8 9 4 6.8 6.2 9"/><path d="M1.8 15 4 17.2 6.2 15"/></svg><span>تباعد الأسطر</span></button></div>'
      + '<p class="zpan-t">العظات أوفلاين</p>'
      + '<div class="zpan-r"><button class="zbtn" type="button" data-a="dl" id="dlSerm">نزّل كل العظات للأوفلاين</button></div>'
      + '<p class="sermnone" style="margin:6px 0 0">بعد التنزيل، كل العظات تفتح بدون إنترنت.</p>'
      + '<div class="zpan-r"><a class="zbtn" href="' + INDEX + '">رجوع للفهرس</a></div>'
      + '<button class="zbtn zdone" type="button" data-a="x">تم</button></div>';
    document.body.appendChild(p);
    const zoom = k => { const z = Math.min(ZMAX, Math.max(ZMIN, +(+st.get('kat-z', String(ZBASE)) + k).toFixed(3))); st.set('kat-z', z); applyPrefs(); syncZval(); };
    p.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
      const k = b.dataset.a;
      if (k === 'x') return closeAap();
      if (k === 'zm') return zoom(-ZSTEP);
      if (k === 'zp') return zoom(ZSTEP);
      if (k === 'zr') { st.set('kat-z', String(ZBASE)); applyPrefs(); return syncZval(); }
      if (k === 'dl') return smDownloadAll();
      if (k === 'lc') { const v = +st.get('kat-lh', '1.4'); const nv = v >= 2.15 ? 1.1 : +(v + 0.15).toFixed(2); st.set('kat-lh', nv); applyPrefs(); }
    });
  }
  p.classList.add('on'); document.documentElement.style.overflow = 'hidden';
  if (!wasOn) viewOpen(() => closeAap());
  syncDl();
}
/* ٢٤ ديسمبر ٢٠٢٦ (طلب أبونا: بار موحّد في كل التطبيقات): بكرة التكبير/التباعد بقت في البار
   نفسه بدل صف الأدوات، بترتيب من اليمين للشمال: بكرة · رجوع · لوجو ٢٦ · عنوان · زر الوضع. */
function barWheels() {
  if (!window.BAWWhl) return '';
  /* ٢٥ ديسمبر ٢٠٢٦: kat-lh محفوظ بالقيمة الحقيقية (نفس --lh) — البكرة بتاخد الحقيقي
     مباشرة وبتقسّم على ١٫٤ بنفسها. كان فيه ضرب وقسمة على ١٫٤ هنا كمان،
     فالبكرة كانت بتعرض ١٫٤ بدل ١٫٠ والقيمة المطبّقة تختلف عن المعروض. */
  /* ٢٥ ديسمبر ٢٠٢٦ (بند «بكرة»): المعروض = النسبة المئوية الحقيقية عن الحجم الافتراضي
     (١٠٠٪ = kat-z الافتراضي)، والتباعد = نسبة ارتفاع السطر الحقيقية. */
  return BAWWhl.html('fs', Math.round((+st.get('kat-z', String(ZBASE))) / ZBASE * 100))
    + BAWWhl.html('lh', +st.get('kat-lh', '1.4'));
}
const BAR_T = (window.LITEHDR && window.LITEHDR.title) || 'عظات يومية';
const BAR_S = (window.LITEHDR && window.LITEHDR.sub) || '';
/* صف الأدوات: زر «المزيد» بس — التاريخ بقى في زر واحد فوق مع صف اليوم/السابق/التالي (M1) */
function toolStrip(dayName) {
  return `<div class="ktools">`
    + `<button class="kbtn" type="button" data-more aria-label="المزيد"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10"/></svg></button>`
    + `</div>`;
}

/* ===== هدف اليوم: هدف واحد + اتجاه واحد + ثمانية عناصر على ترتيب القراءات،
   والفرق واضح بين اللي له سند آبائي واللي بلا سند (١٣ ديسمبر، طلب أبونا) ===== */
let GOALS = null, goalsP = null;
function loadGoals() {
  if (GOALS) return Promise.resolve(GOALS);
  if (!goalsP) goalsP = fetch(DB + 'data/goals.json').then(r => r.json()).then(j => (GOALS = j)).catch(() => { goalsP = null; return null; });
  return goalsP;
}
const goalKey = g => g.y + '-' + String(g.m).padStart(2, '0') + '-' + String(g.d).padStart(2, '0');
/* عدد العناصر بالعربي: عنصر واحد · عنصرين · ٣ عناصر · ١١ عنصرًا */
function goalCount(n) {
  if (n === 1) return 'عنصر واحد';
  if (n === 2) return 'عنصرين';
  if (n >= 3 && n <= 10) return AR(n) + ' عناصر';
  return AR(n) + ' عنصرًا';
}
function goalSetCount(n) {
  const sc = document.querySelector('#goalsec .sc'); if (!sc) return;
  sc.textContent = 'اتجاه واحد' + (n > 0 ? ' · ' + goalCount(n) : '');
}
function goalHtml() {
  return `<section class="sec goal closed" id="goalsec"><button class="sech" aria-expanded="false"><span class="sh">هدف اليوم</span><span class="sc">اتجاه واحد</span></button><div class="secb"><div class="goalbody"><p class="gload">جارٍ تحميل هدف اليوم…</p></div></div></section>`;
}
function renderGoal(g) {
  const box = document.querySelector('#goalsec .goalbody'); if (!box) return;
  const k = goalKey(g);
  loadGoals().then(J => {
    const d = J && J.days && J.days[k];
    if (!box.isConnected) return;
    if (!d) { box.innerHTML = '<p class="gnone">لم يُكتب هدف اليوم بعد — يُكتب يومًا بيوم على قراءات اليوم نفسه.</p>'; goalSetCount(0); return; }
    /* ١٩ ديسمبر · هدف اليوم في الشكل الجديد: ٥ نقاط مرقمة بدل الاتجاه + السؤال + العناصر،
       وسطر «هدف شهر …» يفضل فوقها. الحقول القديمة (goal/direction/elements) لسه مدعومة لباقي الأيام. */
    const gMonth = d.month && J && J.month_goals ? J.month_goals[d.month] : '';
    if (Array.isArray(d.points) && d.points.length) {
      const pl = d.points.map((p, i) => `<li class="gp"><span class="gpn" aria-hidden="true">${AR(i + 1)}</span><span class="gpt">${esc(p)}</span></li>`).join('');
      box.innerHTML = (gMonth ? `<p class="gmonth" id="goalmonth">هدف شهر ${esc(d.month)}: ${esc(gMonth)}</p>` : '') + `<ol class="gpoints">${pl}</ol>`;
      const sc = document.querySelector('#goalsec .sc');
      if (sc) sc.textContent = AR(d.points.length) + ' نقاط';
      return;
    }
    const els = d.elements.map(e => {
      /* السند بقى مصفوفة (قرار أبونا ١٦ ديسمبر): بنقبل الكائن القديم والمصفوفة الجديدة، صفر ترحيل. */
      const supList = Array.isArray(e.support) ? e.support : (e.support ? [e.support] : []);
      const sups = supList.filter(s => s && (s.type === 'father' || s.type === 'writer'));
      const ok = sups.length > 0;
      const badge = !ok ? '<span class="gb no">بلا سند</span>'
        : sups[0].type === 'father' ? '<span class="gb ok">سند آبائي</span>'
        : '<span class="gb wr">من كتّاب كنيستنا</span>';
      const book = String(e.ref || '').replace(/[\s٠-٩0-9:،,\-]+$/, '').trim();
      /* سطر الموضع يتبني من العمل الحقيقي في الداتا (support.work) — ممنوع أي اسم أب ثابت هنا */
      /* قرار أبونا ١٦ ديسمبر: السند ما يظهرش للقارئ. اسم الأب بس، بلا عمل ولا موضع ولا لينك.
         الحقول فاضلة في الداتا زي ما هي، وما بنكتبهاش في الصفحة. */
      const qOf = sup => `<div class="gq"><p class="gqt">«${esc(sup.quote || '')}»</p><p class="gfa">${esc(sup.father || '')}</p></div>`;
      /* سندين ظاهرين، والباقي مقفول ورا زر «اقتباس آخر» — الصفحة تفضل مقروءة على الموبايل */
      const shown = sups.slice(0, 2).map(qOf).join('');
      const extra = sups.slice(2).map(qOf).join('');
      const more = extra ? `<div class="gqmore" hidden>${extra}</div>` : '';
      const tog = extra ? `<button class="gtog" type="button" aria-expanded="false">اقتباس آخر${sups.length > 3 ? ' (' + AR(sups.length - 2) + ')' : ''}</button>` : '';
      const refHtml = `<span class="gref">${refHtmlOf(e.ref)}${e.ref_note ? ` (${esc(e.ref_note)})` : ''}</span>`;   // نفس مُنسّق المراجع بتاع كروت القراءات
      return `<li class="gel${ok ? '' : ' nq'}"><div class="gehead"><span class="gslot">${esc(e.slot)}</span>${refHtml}${badge}${tog}</div><p class="getext">${esc(e.text)}</p>${shown}${more}</li>`;
    }).join('');
    box.innerHTML = `<p class="ggoal">${esc(d.goal)}</p><p class="gdir">${esc(d.direction)}</p><ul class="gelist">${els}</ul>`;
    /* هدف الشهر القبطي: سطر تمهيدي فوق شريط «هدف اليوم» بالكامل، ويختفي من غير فراغ لو مفيش شهر أو هدف للشهر */
    const mgText = d.month && J && J.month_goals ? J.month_goals[d.month] : '';
    const gsec = document.getElementById('goalsec');
    let ml = document.getElementById('goalmonth');
    if (mgText && gsec) {
      if (!ml) { box.insertAdjacentHTML('afterbegin', '<p class="gmonth" id="goalmonth"></p>'); ml = document.getElementById('goalmonth'); }
      ml.textContent = `هدف شهر ${d.month}: ${mgText}`;
    } else if (ml) { ml.remove(); }
    goalSetCount(Array.isArray(d.elements) ? d.elements.length : 0);
    box.querySelectorAll('.gtog').forEach(b => b.onclick = () => {
      const qbox = b.closest('.gel').querySelector('.gqmore'); if (!qbox) return;
      const open = qbox.hidden; qbox.hidden = !open;
      b.setAttribute('aria-expanded', open ? 'true' : 'false');
      b.textContent = open ? 'إخفاء' : 'اقتباس آخر';
    });
  });
}

/* الشواهد الطويلة: تصغير الخط بدرجة أو اتنين بدل القص أو اللف.
   الحد الأدنى ٨٠٪ من مقاس الكارت، واللي مايدخلش بعد كده يلف عادي. */
function fitRefs() {
  /* ٢٩ ديسمبر ٢٠٢٦: مقطع المرجع اللي أعرض من الكارت بيصغّر خطه بدل ما يتقطع أو يخرج بره */
  for (const g of document.querySelectorAll('.tiles>.rd.rt>button .refs .rg')) {
    g.style.removeProperty('font-size');
    if (g.scrollWidth <= g.clientWidth + 1) continue;
    const base = parseFloat(getComputedStyle(g).fontSize), min = Math.max(8.5, base * 0.66);
    let fs = base;
    for (let i = 0; i < 24 && g.scrollWidth > g.clientWidth + 1; i++) {
      fs = Math.max(min, fs - 0.5);
      g.style.setProperty('font-size', fs.toFixed(2) + 'px', 'important');   /* لازم important: قاعدة الـclamp في الستايل بـ!important */
      if (fs <= min) break;
    }
  }
  const els = [...document.querySelectorAll('.rd .refs span.vnum')];
  for (const e of els) {
    e.style.removeProperty('font-size');
    if (e.scrollWidth <= e.clientWidth + 1) continue;
    const base = parseFloat(getComputedStyle(e).fontSize), min = base * 0.80;
    let fs = base;
    for (let i = 0; i < 4 && e.scrollWidth > e.clientWidth + 1; i++) {
      fs = Math.max(min, fs * 0.94);
      e.style.fontSize = fs.toFixed(2) + 'px';
      if (fs <= min) break;
    }
  }
}
/* ٢٩ ديسمبر ٢٠٢٦ (قرار أبونا): عنوان الكارت ما يتقسمش في نص الكلمة — لو ما دخلش في سطر
   واحد بنصغّر خطه تدريجي لحد ما يدخل (حد أدنى 11px)، زي fitRefs بالظبط */
function fitTitles() {
  for (const k of document.querySelectorAll('.tiles>.rd.rt>button .k')) {
    k.style.removeProperty('font-size');
    if (k.scrollWidth <= k.clientWidth) continue;
    const base = parseFloat(getComputedStyle(k).fontSize), min = Math.max(11, base * 0.55);
    let fs = base;
    for (let i = 0; i < 26 && k.scrollWidth > k.clientWidth; i++) {
      fs = Math.max(min, fs - 0.5);
      k.style.setProperty('font-size', fs.toFixed(2) + 'px', 'important');
      if (fs <= min) break;
    }
  }
}
addEventListener('resize', () => { fitRefs(); fitTitles(); });
/* ٢٩ ديسمبر ٢٠٢٦: الكروت بتتبني بعد ما الداتا توصل — بنعيد الضبط مع كل رسم جديد */
(function watchRefs() {
  const kick = () => { clearTimeout(watchRefs.t); watchRefs.t = setTimeout(() => { try { fitRefs(); fitTitles(); } catch (e) { } }, 120); };
  const app = document.getElementById('app');
  if (app) new MutationObserver(kick).observe(app, { childList: true, subtree: true });
  addEventListener('load', kick);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(kick).catch(() => { });
  kick();
})();

function render() {
  const g = cur, c = C.gregorianToCoptic(g.y, g.m, g.d), wd = C.WEEKDAYS[c.wd];
  /* ٢٨ ديسمبر ٢٠٢٦ (توجيه أبونا): لو اليوم أحد، اسمه في الشهر القبطي — «الأحد الثالث من شهر كيهك».
     الترتيب من يوم الشهر القبطي نفسه: ١–٧ الأول، ٨–١٤ الثاني، ١٥–٢١ الثالث، ٢٢–٢٨ الرابع، ٢٩–٣٠ الخامس. */
  const SUN_ORD = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس'];
  const sunName = (c.wd === 0)
    ? ('الأحد ' + (SUN_ORD[Math.floor((c.d - 1) / 7)] || SUN_ORD[0]) + ' من شهر ' + (c.m === 13 ? 'النسيء' : C.MONTHS[c.m - 1]))
    : '';
  const seas = S.season(g.y, g.m, g.d);
  const has = inRange(g);
  const blk = has ? D.blocks[D.days[dayIndex(g)]] : null;
  const title = blk && blk[0] != null ? str(blk[0]) : '';
  const info = blk && blk[1] != null ? str(blk[1]) : '';
  const monthLen = C.monthLength(c.y, c.m);
  const dayName = dayNameOf(title, info, wd);
  /* M1: زر التاريخ بيعرض التاريخ المختار — أثناء فتح اللوحة بيعرض المسوّدة (معاينة) قبل «تطبيق» */
  const dg = pkSel(), dgc = C.gregorianToCoptic(dg.y, dg.m, dg.d) || { y: '', m: 1, d: '' };
  const extraPill = title && info && title !== info ? title : '';
  let h = `<header class="top"><div class="wrap ktbarwrap">
    <div class="tplhead ktbar">
      <span class="bawwhl ktb-whl" role="group" aria-label="ضبط الكتابة">${barWheels()}</span>
      <a id="backPill" class="bkhub ktb-back" href="/" aria-label="رجوع" data-back>رجوع</a>
      <img class="ktb-lg" src="${ICON}" alt="" width="26" height="26">
      <h1 class="ktb-t">${esc(BAR_T)}${BAR_S ? `<small>${esc(BAR_S)}</small>` : ''}</h1>
      <button class="tbtn thm" id="th" type="button" aria-label="تغيير الوضع" title="تغيير الوضع" aria-pressed="${document.documentElement.dataset.theme==='dark'}"><svg class="i-sun" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.4 5.4l1.6 1.6M17 17l1.6 1.6M18.6 5.4 17 7M7 17l-1.6 1.6"/></svg><svg class="i-moon" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 13.2A8.5 8.5 0 1 1 10.8 3.5a6.8 6.8 0 0 0 9.7 9.7Z"/></svg></button>
    </div>
  </div></header>
  <section class="hero"><div class="wrap col">
    <div class="heroDateRow">
    <button class="daterow datebtn" id="daybtn" type="button" data-sun="${esc(sunName)}" data-dayname="${esc(dayName)}" data-cop="${esc(String(dgc.d) + ' ' + C.MONTHS[dgc.m - 1])}" aria-expanded="${pkOpen}" aria-controls="pk" aria-label="${String(dgc.d)} ${C.MONTHS[dgc.m - 1]} ${String(dgc.y)} ق ${String(dg.d)} ${GM[dg.m - 1]} ${String(dg.y)} م — تغيير التاريخ">
      <span class="cd"><b>${String(dgc.d)} ${C.MONTHS[dgc.m - 1]}</b> <span>${String(dgc.y)} ق</span></span>
      <span class="gd"><b>${String(dg.d)} ${GM[dg.m - 1]}</b> <span>${String(dg.y)} م</span></span>
      <span class="dchev" aria-hidden="true">▾</span>
    </button>
    <div class="daywheel dw" role="group" aria-label="بكرة اليوم">${wheelHTML('hd', 'اليوم', range(1, new Date(g.y, g.m, 0).getDate()), g.d, String)}</div>
    </div>
    <div class="daynav" role="group" aria-label="التنقل بين الأيام">
      <button class="navb" type="button" data-nav="-1">السابق</button>
      <button class="navb" type="button" data-nav="0"${isTodayG(g) ? ' aria-current="date"' : ''}>اليوم</button>
      <button class="navb" type="button" data-nav="1">التالي</button>
    </div>
    <div class="tags">${extraPill ? `<span class="pill">${esc(extraPill)}</span>` : ''}${seas.map(s => `<span class="pill">${s.label}${s.week ? ' · الأسبوع ' + AR(s.week) : ''}</span>`).join('')}</div>
  </div></section>
  <main class="wrap col">
  ${toolStrip(dayName)}
  <div class="picker${pkOpen ? '' : ' closed'}" id="pk" role="dialog" aria-modal="true" aria-label="اختيار التاريخ"><div class="seg" role="group" aria-label="نوع التاريخ"><button data-m="g" aria-pressed="${mode === 'g'}">أدخل تاريخًا ميلاديًا</button><button data-m="c" aria-pressed="${mode === 'c'}">أدخل تاريخًا قبطيًا</button></div>`;
  /* البكرات بتقرأ المسوّدة (أو التاريخ الحالي) — والاختيار ما بيوصلش للصفحة غير بـ«تطبيق» */
  if (mode === 'g') {
    const nd = new Date(dg.y, dg.m, 0).getDate();
    h += `<div class="fields dw">${wheelHTML('gd', 'اليوم', range(1, nd), dg.d, String)}${wheelHTML('gm', 'الشهر', range(1, 12), dg.m, i => GM[i - 1])}${wheelHTML('gy', 'السنة', range(GY_MIN, GY_MAX), dg.y, String)}</div>`;
  } else {
    const ml = C.monthLength(dgc.y, dgc.m);
    h += `<div class="fields dw">${wheelHTML('cd', 'اليوم', range(1, ml), dgc.d, String)}${wheelHTML('cm', 'الشهر', range(1, 13), dgc.m, i => (i === 13 ? 'النسيء' : C.MONTHS[i - 1]))}${wheelHTML('cy', 'السنة القبطية', range(CY_MIN, CY_MAX), dgc.y, String)}</div>`;
  }
  /* M1 · ٢٤ ديسمبر ٢٠٢٦: بديل كيبورد للبكرات. البكرة سحب باللمس/الماوس؛ البريف بيطلب
     «ضوابط خطوات أو قوائم للكيبورد». القوائم دي بتكتب في نفس المسوّدة (commitWheel)
     بنفس قواعد التحقق، فما بتغيّرش الصفحة غير بـ«تطبيق» زي البكرة بالحرف. */
  const selOpts = (vals, sel, txt) => vals.map(v => `<option value="${v}"${String(v) === String(sel) ? ' selected' : ''}>${txt(v)}</option>`).join('');
  if (mode === 'g') {
    const nd2 = new Date(dg.y, dg.m, 0).getDate();
    h += `<div class="pksel" role="group" aria-label="اختيار التاريخ بالقوائم">
      <label>اليوم<select data-w="gd" aria-label="اليوم">${selOpts(range(1, nd2), dg.d, String)}</select></label>
      <label>الشهر<select data-w="gm" aria-label="الشهر">${selOpts(range(1, 12), dg.m, i => GM[i - 1])}</select></label>
      <label>السنة<select data-w="gy" aria-label="السنة">${selOpts(range(GY_MIN, GY_MAX), dg.y, String)}</select></label>
    </div>`;
  } else {
    const ml2 = C.monthLength(dgc.y, dgc.m);
    h += `<div class="pksel" role="group" aria-label="اختيار التاريخ بالقوائم">
      <label>اليوم<select data-w="cd" aria-label="اليوم">${selOpts(range(1, ml2), dgc.d, String)}</select></label>
      <label>الشهر<select data-w="cm" aria-label="الشهر">${selOpts(range(1, 13), dgc.m, i => (i === 13 ? 'النسيء' : C.MONTHS[i - 1]))}</select></label>
      <label>السنة القبطية<select data-w="cy" aria-label="السنة القبطية">${selOpts(range(CY_MIN, CY_MAX), dgc.y, String)}</select></label>
    </div>`;
  }
  /* M1: إلغاء بيرمي المسوّدة، وتطبيق بيثبّت الاختيار مرة واحدة (طلب البريف) */
  h += `<div class="nav"><button id="pkcancel" type="button">إلغاء</button><button id="pkapply" class="main" type="button">تطبيق</button></div>`;
  h += `</div>`;
  if (!has) {
    h += `<div class="note">قراءات القطمارس متوفرة للسنوات ${MIN} إلى ${MAX} فقط، لأن القراءات الخاصة (الصوم الكبير والخمسين وغيرها) تتبع عيد القيامة وتتغير كل سنة. التاريخ القبطي أعلاه صحيح لأي سنة.</div>`;
    /* بره مدى القراءات: مفيش قراءات، بس العظات بتتجاب من أرشيف السنة المطابقة (طلب أبونا ١٤ ديسمبر) */
    h += `<div class="sermrow">` + sermBlock(g) + `</div>`;
  } else {
    /* الترتيب (طلب أبونا): تأمل ← ثم كبسولتا «هدف اليوم» و«عظات» جنب بعض ← عن التطبيق.
       الكبسولتان بديل رأس القسم: المحتوى بيتفتح تحتهما بعرض الشاشة زي ما هو. */
    /* ١٩ ديسمبر · طلب أبونا: «عظات» واخد مكان «تأمل» (التاب العريض فوق)، و«تأمل» بقى كبسولة
       جنب «هدف اليوم». المحتوى زي ما هو، والترتيب بس اللي اتبدّل. */
    h += secHtml(blk, c) + `<div class="sermrow sermtop">` + sermBlock(g) + `</div>`;
    h += `<div class="pairrow"><button class="pairbtn" type="button" data-pair="goal" aria-expanded="false">هدف اليوم</button><button class="pairbtn" type="button" data-pair="refl" aria-expanded="false">تأمل اليوم</button></div>`;
    h += goalHtml(g) + (synHosted ? '' : synSection(c));
    h += `<div class="sermrow reflrow">` + reflBlock(blk) + `</div>`;
  }
  h += footBlock() + indexPill() + `</main>`;
  $('#app').innerHTML = h;
  fitDateBtn();
  bind();
  if (has) renderGoal(g);
  if (has) renderPrayer(g);
  if (has) synLabel();
  fitRefs();
}

/* ١٩ ديسمبر · تأمل اليوم في الشكل الجديد: صلاة واحدة بدل شروح الخانات القديمة.
   النصوص جوه goals.json days[].prayer، وبتتحط مكان محتوى صندوق التأمل لو موجودة. */
function renderPrayer(g) {
  const box = document.querySelector('.reflbox'); if (!box) return;
  const k = goalKey(g);
  loadGoals().then(J => {
    const d = J && J.days && J.days[k];
    if (!box.isConnected || !d || !Array.isArray(d.prayer) || !d.prayer.length) return;
    box.innerHTML = `<p class="prhead">صلاة</p>` + d.prayer.map(x => `<p class="prline">${esc(x)}</p>`).join('');
  });
}

const medKey = p => p[0] + '|' + p[2];
const medOf = rd => { const t = rd[2].map(p => M[medKey(p)]).filter(Boolean); return t.length === rd[2].length ? t : null; };

/* السنكسار: يُطلب مرة واحدة عند أول فتح للقسم، ثم يبقى في الذاكرة وفي تخزين عامل الخدمة للعمل بدون إنترنت */
let SYN = null, synP = null;
function loadSyn() {
  if (SYN) return Promise.resolve(SYN);
  if (!synP) synP = fetch(DB + 'data/synaxarium.json').then(r => r.json()).then(j => (SYN = j)).catch(() => { synP = null; return null; });
  return synP;
}

/* سطر «سنكسار» بيعرض اسم أول قديس في سنكسار اليوم — الاسم من بيانات تطبيق «قديسي اليوم»
   المهيكلة (saints/*-d-mM.json)، والباقي زي ما هو جوه نص اليوم. مفيش حقل «الأشهر» في
   البيانات، فبناخد الأول بترتيب الملف — من غير أي اختراع لمنطق شهرة. */
const SAINT_F = { 1: '5-d-m1.json', 2: '6-d-m2.json', 3: '7-d-m3.json', 4: '8-d-m4.json', 5: '9-d-m5.json', 6: '10-d-m6.json', 7: '11-d-m7.json', 8: '12-d-m8.json', 9: '13-d-m9.json', 10: '14-d-m10.json', 11: '15-d-m11.json', 12: '16-d-m12.json', 13: '17-d-m13.json' };
const SD = {};
/* الكاش الأول: ملفات /saints/ على جذر الموقع خارج نطاق الـSW بتاع التطبيق،
   فلو النت مقفول الطلب بيروح للشبكة ويفشل. بنقراها من الكاش الدائم الأول (١٧ ديسمبر ٢٠٢٦). */
async function cachedJson(url, cacheName) {
  const name = cacheName || 'katdata1';
  try {
    const c = await caches.open(name);
    const h = await c.match(url, { ignoreSearch: true });
    if (h) return await h.json();
  } catch (_) { }
  if (navigator.onLine === false) return null;
  try {
    const r = await fetch(url);
    if (!r || !r.ok) return null;
    try { const c = await caches.open(name); c.put(url, r.clone()).catch(() => { }); } catch (_) { }
    return await r.json();
  } catch (_) { return null; }
}
function loadSaintMonth(m) {
  const f = SAINT_F[m];
  if (!f) return Promise.resolve(null);
  if (SD[m]) return Promise.resolve(SD[m]);
  const url = '/saints/' + f;
  return cachedJson(url).then(j => (j ? (SD[m] = j) : null)).catch(() => null);
}
/* short saint name for the synaxarium row (owner rule 28 Dec 2026) */
const SYN_SHORT = {
  '1-1': 'عيد النيروز',
  '3-1': 'كليوباس الرسول',
  '4-1': 'يوأنس الثالث',
  '6-1': 'المجمع المسكوني الثاني',
  '9-1': 'ميلاد العذراء مريم',
  '2-2': 'ساويرس بطريرك أنطاكية',
  '3-2': 'بطرس الثالث',
  '5-2': 'ثاؤناس',
  '6-2': 'الأنبا بولا',
  '10-2': 'جسدي يوحنا المعمدان',
  '11-2': 'يهوذا الرسول',
  '1-3': 'مجمع الإسكندرية',
  '2-3': 'سيمون الثاني',
  '4-3': 'القديسة العذراء مريم',
  '7-3': 'الأنبا قسما',
  '8-3': 'البابا ميخائيل الثاني',
  '9-3': 'ياسون',
  '11-3': 'كيرلس الرابع والعشرين',
  '12-3': 'سمعان العمودي',
  '13-3': 'رئيس الملائكة روفائيل',
  '2-4': 'واخس',
  '3-4': 'يوحنا ويعقوب',
  '4-4': 'أندراوس الرسول',
  '6-4': 'أغابوس',
  '7-4': 'مجمع بني عمر',
  '8-4': 'شهادة بقطر وأكاكيوس',
  '9-4': 'البابا يوأنس الأول',
  '11-4': 'اباكير ويوحنا',
  '3-5': 'لونجينوس الجندي',
  '6-5': 'التسعة والأربعين شهيداً',
  '7-5': 'الأنبا صرابامون',
  '8-5': 'حزقيال النبي',
  '1-6': 'أشعياء النبي',
  '2-6': 'حنة أم صموئيل',
  '3-6': 'العذراء بدير المحرق',
  '4-6': 'ابرآم بن زرعة',
  '6-6': 'أباكير ويوحنا',
  '7-6': 'ديوسقوروس',
  '8-6': 'مريم المصرية',
  '11-6': 'أولمباس',
  '1-7': 'ديوسقوروس',
  '3-7': 'مار جرجس',
  '4-7': 'متاؤس الفاخوري',
  '6-7': 'ألكسندروس الثاني',
  '8-7': 'يواقيم',
  '9-7': 'البابا أثناسيوس الرسولي',
  '11-7': 'الأنبا شنودة',
  '12-7': 'بشارة الملاك ليواقيم',
  '3-8': 'الأربعة مخلوقات الحية',
  '5-8': 'رأس مار مرقس',
  '6-8': 'عيد دخول المسيح',
  '8-8': 'أغابي وإيريني وشيونيه',
  '9-8': 'صعود المسيح',
  '10-8': 'السيدة العذراء',
  '12-8': 'أليعازر وسالومي',
  '1-9': 'الأنبا بيسورة',
  '2-9': 'أومانيوس',
  '3-9': 'مجمع نيقية',
  '5-9': 'أبرآم',
  '6-9': 'برسوما',
  '11-9': 'سمعان بن حلفي',
  '5-10': 'برمون الغطاس',
  '8-10': 'إيساك',
  '9-10': 'الثلاثة فتية',
  '11-10': 'ثاؤدوروس',
  '3-11': 'حنة والدة العذراء',
  '5-11': 'عيد الغطاس',
  '6-11': 'يوأنس الثالث عشر',
  '7-11': 'باسيليوس أسقف أورشليم',
  '9-11': 'الأنبا بفنوتيوس',
  '11-11': 'يوحنا وسمعان',
  '1-12': 'رئيس الملائكة ميخائيل',
  '2-12': 'رئيس الملائكة ميخائيل',
  '3-12': 'رئيس الملائكة ميخائيل',
  '4-12': 'رئيس الملائكة ميخائيل',
  '5-12': 'عيد الغطاس',
  '6-12': 'رئيس الملائكة ميخائيل',
  '7-12': 'رئيس الملائكة ميخائيل',
  '8-12': 'رئيس الملائكة ميخائيل',
  '9-12': 'رئيس الملائكة ميخائيل',
  '11-12': 'رئيس الملائكة ميخائيل',
  '12-12': 'رئيس الملائكة ميخائيل',
  '1-13': 'باسيليوس الكبير',
  '3-13': 'رئيس الملائكة جبرائيل',
  '4-13': 'رئيس الملائكة رافائيل',
  '5-13': 'عرس قانا الجليل',
  '6-13': 'سرجيوس الأتريبي',
  '9-13': 'أرسانيوس',
  '10-13': 'رئيس الملائكة جبرائيل',
  '2-14': 'فيلبس',
  '7-14': 'أوجانيوس وأغانورس',
  '8-14': 'البابا مكسيموس',
  '9-14': 'الأنبا باخوميوس',
  '10-14': 'أباكير وفيلبس ويوحنا',
  '12-14': 'البابا ثاؤفيلس',
  '8-15': 'أغابوس',
  '9-15': 'سمعان الغيور',
  '10-15': 'مار مينا العجائبي',
  '2-16': 'البابا أغاثون',
  '3-16': 'بدء صوم الميلاد',
  '4-16': 'جدعون',
  '6-16': 'اليصابات',
  '7-16': 'العذراء مريم',
  '8-16': 'أنتيباس أسقف برغامس',
  '9-16': 'يوحنا الإنجيلي',
  '11-16': 'يوحنا صاحب الإنجيل',
  '12-16': 'العذراء مريم',
  '1-17': 'الصليب المجيد',
  '2-17': 'الأنبا ديوسقوروس الثاني',
  '5-17': 'دوماديوس',
  '8-17': 'يعقوب الكبير',
  '9-17': 'إبيفانيوس أسقف قبرص',
  '1-18': 'عيد الصليب',
  '2-18': 'ثاؤفيلس',
  '4-18': 'تيطس أسقف كريت',
  '7-18': 'إيسوذوروس',
  '8-18': 'أرسانيوس',
  '10-18': 'البابا داميانوس',
  '11-18': 'يعقوب الرسول',
  '1-19': 'عيد الصليب',
  '4-19': 'غبريال السادس',
  '5-19': 'أباهور وبيسوري',
  '6-19': 'مرتيانوس',
  '7-19': 'أرسطوبولس الرسول',
  '8-19': 'سمعان الأرمني',
  '11-19': 'الأنبا بضابا',
  '12-19': 'مكاريوس الكبير',
  '3-20': 'إنيانوس',
  '5-20': 'بروخورس',
  '6-20': 'بطرس الثاني',
  '7-20': 'البابا خائيل الثالث',
  '8-20': 'ببنوده',
  '9-20': 'الجنود الستة',
  '11-20': 'تادرس الشطبي',
  '12-20': 'الفتية السبعة',
  '1-21': 'العذراء مريم',
  '2-21': 'العذراء مريم',
  '3-21': 'العذراء مريم',
  '4-21': 'العذراء مريم',
  '5-21': 'العذراء مريم',
  '6-21': 'العذراء مريم',
  '7-21': 'العذراء مريم',
  '8-21': 'العذراء مريم',
  '9-21': 'العذراء مريم',
  '10-21': 'كنيسة العذراء بفيلبي',
  '12-21': 'العذراء مريم',
  '1-22': 'كوتلاس وأكسوا',
  '3-22': 'قزمان ودميان',
  '4-22': 'الملاك غبريال',
  '5-22': 'الأنبا أنطونيوس',
  '8-22': 'البابا ألكسندروس الأول',
  '10-22': 'قزمان ودميان',
  '11-22': 'مكاريوس',
  '5-23': 'تيموثاوس',
  '6-23': 'أوسابيوس',
  '7-23': 'دانيال النبي',
  '8-23': 'جورجيوس',
  '12-23': 'ثلاثين ألف مسيحي',
  '1-24': 'كودارتوس',
  '3-24': 'الأربعة والعشرين قسيساً',
  '4-24': 'أغناطيوس الثيئوفوروس',
  '7-24': 'ظهور العذراء بالزيتون',
  '8-24': 'سنا الجندي',
  '9-24': 'مجيء المسيح',
  '2-25': 'أبيب',
  '3-25': 'مرقوريوس أبي سيفين',
  '4-25': 'الأنبا يحنس كاما',
  '6-25': 'فليمون وأبفية',
  '7-25': 'فريسكا',
  '10-25': 'البابا بطرس الرابع',
  '11-25': 'مرقوريوس أبي سيفين',
  '1-26': 'بشارة زكريا',
  '2-26': 'تيمون الرسول',
  '5-26': 'التسعة والأربعين شهيداً',
  '8-26': 'سوسنيوس',
  '9-26': 'توما الرسول',
  '10-26': 'الملاك غبريال',
  '11-26': 'يوسف البار',
  '12-26': 'مويسيس وسارة',
  '4-27': 'الأنبا بساده',
  '5-27': 'رئيس الملائكة سوريال',
  '7-27': 'صلب المسيح',
  '8-27': 'بقطر بن رومانوس',
  '4-28': 'برمون الميلاد',
  '6-28': 'تاوضروس المشرقي',
  '9-28': 'إبيفانيوس أسقف قبرص',
  '10-28': 'البابا ثاؤدوسيوس',
  '12-28': 'إبراهيم وإسحاق ويعقوب',
  '1-29': 'الأعياد السيدية',
  '2-29': 'الأعياد السيدية',
  '3-29': 'الأعياد السيدية',
  '8-29': 'الأعياد السيدية',
  '9-29': 'الأعياد السيدية',
  '10-29': 'الأعياد السيدية',
  '11-29': 'الأعياد السيدية',
  '12-29': 'الأعياد السيدية',
  '1-30': 'أثناسيوس الرسولي',
  '2-30': 'رأس مار مرقس',
  '5-30': 'بيستيس وهلبيس وأغابي',
  '6-30': 'رأس يوحنا المعمدان',
  '7-30': 'رئيس الملائكة جبرائيل',
  '8-30': 'مار مرقس الرسول',
  '9-30': 'فورس الرسول',
  '10-30': 'ميلاد يوحنا المعمدان',
  '11-30': 'مرقوريوس وأفرام'
};
const SYN_FILLER = {'العظيم':1,'الكرام':1,'الجليل':1,'المكرم':1,'الطوباوي':1,'المغبوط':1};
const SYN_MARK = {'البطريرك':1,'بطريرك':1,'من':1,'بن':1,'ابن':1,'صاحب':1,'أحد':1,'إحدى':1,'أسقف':1,'مطران':1,'زوجة':1,'رفيق':1,'تلميذ':1,'في':1,'بمدينة':1,'بقرية':1,'بدير':1,'بجبل':1,'القرن':1,'سنة':1,'عام':1,'التي':1,'الذي':1,'الذين':1,'أبناء':1,'شيوخ':1,'خادم':1,'كاهن':1,'بشأن':1,'على':1,'بسبب':1,'مع':1,'رئيس':1};
const SYN_DANGLE = {'بن':1,'ابن':1,'أم':1,'أب':1,'في':1,'من':1,'على':1,'أحد':1,'إحدى':1};
function shortSaint(name, key) {
  const full = String(name || '').replace(/\s+/g, ' ').trim().replace(/[.،]$/, '');
  if (key && SYN_SHORT[key]) return SYN_SHORT[key];
  const t = full.split(' ');
  if (t.length <= 3) return full;
  const out = [];
  for (let i = 0; i < t.length; i++) {
    const w = t[i];
    if (i > 0 && SYN_FILLER[w]) continue;
    if (i >= 2 && SYN_MARK[w]) break;
    out.push(w);
    if (out.length === 3) break;
  }
  while (out.length > 1 && SYN_DANGLE[out[out.length - 1]]) out.pop();
  return out.join(' ') || full;
}
async function synLabel() {
  for (const card of document.querySelectorAll('.rd.syn[data-cm]')) {
    if (card.dataset.sl) continue;
    card.dataset.sl = '1';
    const m = +card.dataset.cm, d = +card.dataset.cd;
    const j = await loadSaintMonth(m);
    if (!j) continue;
    const row = j.find(x => x.day === m + '-' + d);
    const sp = card.querySelector('.synsub');
    if (row && row.name && sp) {
      sp.textContent = shortSaint(row.name, m + '-' + d);
      sp.title = row.name;
    }   /* مفيش مدخل؟ السطر يفضل «سير قديسي اليوم» */
  }
}
function synSection(c) {
  return `<section class="sec closed"><button class="sech" aria-expanded="false"><span class="sh">السنكسار</span><span class="sc">سير القديسين</span></button><div class="secb">
    <div class="tiles"><div class="rd syn rt" data-cm="${c.m}" data-cd="${c.d}"><button aria-expanded="false" aria-haspopup="dialog"><span class="k">سنكسار اليوم</span><span class="refs"><span class="synsub">سير قديسي اليوم</span></span><span class="go" aria-hidden="true">←</span></button></div></div>
    <div class="rdpanel" hidden><div class="rdhead"><button class="rdback" type="button" aria-label="رجوع"><span>رجوع</span></button><div class="rdttl"><b class="rdt"></b><span class="rds"></span></div></div><div class="txt"></div></div>
    <button class="xbtn srcbtn" aria-expanded="false"><span class="srct">المصدر: النص منسوب إلى طبعة اللجنة الطقسية بالمجمع المقدس 2012، كما هي منشورة على موقع مركز بوباسطس للتاريخ القبطي.</span><span class="chev">▾</span></button>
    <div class="srcbox">
      <p>النص منقول كما هو من الصفحة المنشورة على موقع مركز بوباسطس للتاريخ القبطي، وهي تنسبه إلى طبعة اللجنة الطقسية بالمجمع المقدس 2012. النسبة هنا كما وردت في المصدر، ولم يصل إلينا من جهة كنسية ما يؤكدها.</p>
      <p>الطبعة المذكورة: اللجنة الطقسية بالمجمع المقدس، 2012.</p>
      <p><a href="https://bubastis.deltamultisys.com/Synaxarium/Edition/4" target="_blank" rel="noopener">فتح صفحة المصدر</a></p>
    </div></div></section>`;
}
const SRC_NOTE = `<div class="srcnote"><p>المصدر: النص منسوب إلى طبعة اللجنة الطقسية بالمجمع المقدس 2012، كما هي منشورة على موقع مركز بوباسطس للتاريخ القبطي. النسبة هنا كما وردت في المصدر، ولم يصل إلينا من جهة كنسية ما يؤكدها.</p><p><a href="https://bubastis.deltamultisys.com/Synaxarium/Edition/4" target="_blank" rel="noopener">فتح صفحة المصدر</a></p></div>`;
async function fillSyn(card) {
  const box = $('.txt', card);
  if (box.dataset.done) return;
  const j = await loadSyn();
  if (!j) { box.innerHTML = '<p class="intro">تعذّر تحميل السنكسار الآن.</p>'; return; }
  const d = j.days[card.dataset.cm + '-' + card.dataset.cd];
  if (!d) { box.innerHTML = '<p class="intro">لا يوجد مدخل لهذا اليوم في السنكسار.</p>'; box.dataset.done = 1; return; }
  let h = `<p class="intro">${esc(d.t)}</p>`;
  d.c.forEach((cm, i) => {                      // العنوان ثم فقراته بترتيبها كما نُشرت
    if (!(i === 0 && cm[0] === d.t)) {          // لا نكرر عنوان اليوم نفسه
      if (i > 0) h += '<hr class="synsep">';    // فاصل واضح بين تذكار وتذكار (طلب أبونا ١٤ ديسمبر)
      h += `<h3 class="synh">${esc(cm[0])}</h3>`;
    }
    for (const t of cm[1]) h += `<p class="synp">${esc(t)}</p>`;
  });
  box.innerHTML = h; box.dataset.done = 1;
}
const rdCount = n => (n === 1 ? 'قراءة واحدة' : n === 2 ? 'قراءتان' : n <= 10 ? n + ' قراءات' : n + ' قراءة');
const PSALM = 19;                            // book index of the Psalms: a reading from it is the psalm, not the gospel
const ORD_M = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن'];      // مذكّر: المزمور الأول، الإنجيل الأول
const ORD_F = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة'];   // مؤنّث: النبوات الأولى
const FEM = ['النبوة'];
function rdLabel(sub, rd) {                  // the shared slot name «المزمور والإنجيل» covers two readings: name each by what it is
  const nm = str(sub[0]);
  if (!nm && rd[2].every(p => p[0] !== PSALM)) return 'النبوة';   // the Lenten prophecy readings carry no name in the source
  if (nm.includes('المزمور') && nm.includes('الإنجيل')) {
    if (rd[2].every(p => p[0] === PSALM)) return 'المزمور';
    if (!rd[2].some(p => p[0] === PSALM)) return 'الإنجيل';
  }
  return nm;
}

/* ===== عظات التأمل: مربع تفاعلي تحت القراءات، يفتح عشرين عظة، وكل عظة تفتح سبعة عناصر ===== */
const SERM_DAY = '2026-12-04';
/* lite mode: absent = unchanged behaviour */
const LITE = (typeof window !== 'undefined' && window.LITE) || null;
/* أيقونة الستارة: التطبيق المستقل بياخد أيقونته، وأي صفحة تانية (زي يومية) بتحدد أيقونتها في window.LITE.icon */
const ICON = (LITE && LITE.icon) || '/katamares/icons/icon-192.png';
const DB = (LITE && LITE.base) || '';
const SLIM = (LITE && LITE.maxSermons) || 0;
const daySerm = g => (SM && SM.days && SM.days[iso(g)]) || null;
/* العظات بقت ملف لكل يوم: بدل ما ينزل ٤ ميجا (١٧ ميجا JSON) عشان يوم واحد،
   التطبيق بيطلب يوم الشاشة بس (~١١ كيلو مضغوط) والـSW بيكاشه تلقائيًا. */
const smP = new Map();            // طلبات جارية
const smFail = new Set();         // أيام فشل طلبها (غالبًا أوفلاين)
const smFromKey = k => ({ y: +k.slice(0, 4), m: +k.slice(5, 7), d: +k.slice(8, 10) });
const smShift = (g, n) => { const t = new Date(g.y, g.m - 1, g.d + n); return { y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate() }; };
const smPending = g => !!(g && smP.has(iso(g)));
const smNoDay = new Set();        // أيام مش موجودة في المصدر (مفيش عظات عليها)
/* أرشيف السنة المطابقة: نفس اليوم القبطي (الشهر واليوم) في أقرب سنة قبطية من نفس النوع
   (الزوجية تاخد من الزوجية والفردية من الفردية)، في الاتجاهين، بخطوات سنتين. */
const smArchChain = k => {
  const y = +String(k).slice(0, 4), m = +String(k).slice(5, 7), d = +String(k).slice(8, 10);
  const c = C.gregorianToCoptic(y, m, d);
  if (!c) return [];
  const out = [];
  for (let step = 1; step <= 12; step++) {
    for (const dir of [1, -1]) {
      const cy = c.y + 2 * step * dir;
      const g = C.copticToGregorian(cy, c.m, c.d);      // ٦ النسيء مش موجود في غير السنة الكبيسة → null
      if (!g) continue;
      out.push({ key: g.y + '-' + String(g.m).padStart(2, '0') + '-' + String(g.d).padStart(2, '0'), cy: cy });
    }
  }
  return out;
};
const smStripArch = o => { if (!o || !o.__arch) return o; const c = Object.assign({}, o); delete c.__arch; return c; };
let smIdx = null;                 // فهرس التواريخ → مراجعة اليوم (null = الفهرس مش بيبعت مراجعات)
/* ٢ يناير ٢٠٢٧: الفهرس نفسه كان بيتقرا من كاش المتصفح (max-age=600)، فجهاز فتح التطبيق
   قبل النشرة كان بيشوف ستامبات قديمة ويحسب اليوم المحفوظ «حديث» وميسألش الشبكة أصلًا.
   دلوقتي الفهرس بيتطلب بـ?v=<ستامب التطبيق> وno-store، فأول فتحة بعد أي نشرة بتجيب فهرس جديد. */
const APP_VER = ((typeof document !== 'undefined' && document.querySelector && document.querySelector('meta[name="app-build"]')) || {}).content || '';
const smIndexUrl = () => DB + 'data/sermons/index.json' + (APP_VER ? ('?v=' + encodeURIComponent(APP_VER)) : '');
function smIndex() {
  if (smIdx) return Promise.resolve(smIdx);
  return fetch(smIndexUrl(), { cache: 'no-store' }).then(r => (r && r.ok ? r.json() : null))
    .then(j => {
      const m = new Map();
      ((j && j.days) || []).forEach(d => { if (d && d[0]) m.set(String(d[0]), d.length > 2 ? String(d[2]) : null); });
      smIdx = m; smPurgeStale(m); return smIdx;
    })
    .catch(() => null);           /* فشل شبكة: ما نخزّنش فهرس فاضي عشان نحاول تاني */
}
/* مخزن الأيام في IndexedDB: أوفلاين مضمون حتى قبل ما الـSW يسيطر على الصفحة */
function smDB() {
  return new Promise((res, rej) => {
    let r;
    try { r = indexedDB.open('kat-sermons', 1); } catch (e) { return rej(e); }
    r.onupgradeneeded = () => { try { r.result.createObjectStore('days'); } catch (e) { } };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function smIdbGet(k) {
  try {
    const db = await smDB();
    return await new Promise(res => {
      const q = db.transaction('days').objectStore('days').get(k);
      q.onsuccess = () => res(q.result || null);
      q.onerror = () => res(null);
    });
  } catch (e) { return null; }
}
async function smIdbPut(k, v) {
  try {
    const db = await smDB();
    await new Promise(res => {
      const q = db.transaction('days', 'readwrite').objectStore('days').put(v, k);
      q.onsuccess = () => res(1); q.onerror = () => res(0);
    });
  } catch (e) { }
}
async function smIdbDel(k) {
  try {
    const db = await smDB();
    await new Promise(res => {
      const q = db.transaction('days', 'readwrite').objectStore('days').delete(k);
      q.onsuccess = () => res(1); q.onerror = () => res(0);
    });
  } catch (e) { }
}
/* ٢ يناير ٢٠٢٧: أي يوم محفوظ بمراجعة مختلفة عن ستامب الفهرس الحالي بيتشال فورًا، فالجهاز
   يقرأ الملف الجديد من الشبكة بدل ما يفضل على القديم، والستوريج مايتضخمش بمفاتيح ميتة.
   الأيام اللي مش في الفهرس (مفيش لها ملف عظة) مااتلمستش. */
let smPurged = false;
async function smPurgeStale(m) {
  if (smPurged || !m || !m.size) return;
  smPurged = true;
  try {
    const db = await smDB();
    const keys = await new Promise(res => {
      const q = db.transaction('days').objectStore('days').getAllKeys();
      q.onsuccess = () => res(q.result || []); q.onerror = () => res([]);
    });
    for (const k of keys) {
      const want = m.get(String(k));
      if (want === undefined) continue;
      const have = smRev(await smIdbGet(k));
      if (want !== null && have !== undefined && String(have) !== String(want)) {
        await smIdbDel(k);
        if (SM && SM.days) delete SM.days[String(k)];
      }
    }
  } catch (e) { }
}
/* المخزن بقى فيه مراجعة لكل يوم: {__rev, data}. اليوم المحفوظ قبل التحديث ده
   لسه بيتقرا عادي (بنعتبره من غير مراجعة، فيتعمل له فحص حداثة أول مرة). */
const smData = r => (r && typeof r === 'object' && r.__rev !== undefined) ? r.data : r;
const smRev = r => (r && typeof r === 'object' && r.__rev !== undefined) ? r.__rev : undefined;
async function smFetchDay(k) {
  try {
    /* ٢٣ ديسمبر ٢٠٢٦: أي يوم مش في الفهرس مايتطلبش أصلًا — أول السلسلة والفجوات
       كانت بتطلّع 404 في الكونسول. لو الفهرس نفسه مش متاح، بنكمل زي الأول. */
    const idx0 = await smIndex();
    if (idx0 && idx0.size && !idx0.has(k)) return null;
    const r = await Promise.race([
      fetch(DB + 'data/sermons/' + k + '.json', { cache: 'no-store' }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 5000))
    ]);
    if (!r || !r.ok) return null;
    return await r.json();
  } catch (e) { return null; }
}
/* ٢ يناير ٢٠٢٧: أول فتحة بعد نشرة، اليوم لسه مش متنزّل، فأول طلب ساعات بيرجع فاضي
   (سباق مع تفعيل الـSW). بدل ما نعرض «غير متاحة دون اتصال» على طول، بنحاول تاني
   تلقائيًا مرتين بمهل قصيرة قبل ما نعتبره فشل. */
async function smFetchDayRetry(k) {
  for (let i = 0; i < 3; i++) {
    const j = await smFetchDay(k);
    if (j !== null) return j;
    if (i < 2) await new Promise(r => setTimeout(r, 700 * (i + 1)));
  }
  return null;
}
async function smSaveDay(k, rev, j, keep) {
  await smIdbPut(k, { __rev: (rev === undefined ? null : rev), data: j });
  if (keep) { SM.days = SM.days || {}; SM.days[k] = j; }
  smFail.delete(k);
}
/* لو اليوم اللي على الشاشة هو اللي اتحدّث، نعيد رسمه ونرجّع العظة المفتوحة زي ما هي */
function smRepaintDay(k) {
  if (!cur || iso(cur) !== k) return;
  const panel = document.querySelector('.sermbox.open .sermpanel');
  const idx = panel && panel.dataset.i;
  softRepaint();
  if (idx !== undefined && idx !== null && idx !== '') {
    const c = document.querySelector('.sermcard[data-i="' + idx + '"]');
    if (c) c.click();
  }
}
async function smRevalidate(k, want, saved, keep) {
  const j = await smFetchDay(k);
  if (j === null) return;
  const data = smData(saved), have = smRev(saved);
  if (want !== null && want !== undefined && have !== undefined && String(have) === String(want)) return;
  if ((want === null || want === undefined) && data && JSON.stringify(smStripArch(data)) === JSON.stringify(smStripArch(j))) return;
  await smSaveDay(k, (want === undefined ? null : want), j, keep);
  if (keep) smRepaintDay(k);
}
const smChecked = new Set();      // أيام اتفحصت في الجلسة دي
async function smLoad(g, keep) {
  if (!g) return null;
  const k = iso(g);
  if (keep === undefined) keep = true;
  if (SM.days && SM.days[k]) return SM.days[k];
  if (smP.has(k)) return smP.get(k);
  const p = (async () => {
    const idx = await smIndex();
    /* مفيش ملف عظة لليوم ده: بندوّر على نفس اليوم والشهر في أرشيف السنة المطابقة (قبلها بسنتين) */
    let arch = null;
    if (idx && idx.size && !idx.has(k)) {
      for (const cand of smArchChain(k)) { if (idx.has(cand.key)) { arch = cand; break; } }
      if (!arch) { smNoDay.add(k); return null; }
    }
    const want = idx && idx.has(k) ? idx.get(k) : null;   // null = الفهرس مش بيبعت مراجعة
    const saved = await smIdbGet(k);
    const data = smData(saved);
    /* سجل بصيغة قديمة (sel.v = 1، بلاطة واحدة في الصف): بنتجاهله ونقرأ من الشبكة.
       اللي فتح اليوم قبل التحويل كان بيفضل شايف الشكل القديم حتى بعد مسح الكاش،
       لأن العظة محفوظة في IndexedDB اسمه kat-sermons. */
    const legacy = !!(data && data.sel && !(Array.isArray(data.sel.sermons) && data.sel.sermons.length));
    if (data && !legacy) {
      if (keep) { SM.days = SM.days || {}; SM.days[k] = data; }
      /* أوفلاين: بنرجّع المحفوظ على طول، ومفيش أي محاولة شبكة — نفس السلوك القديم */
      const known = want && smRev(saved) !== undefined && String(smRev(saved)) === String(want);
      if (navigator.onLine !== false && !known && !smChecked.has(k)) {
        smChecked.add(k);
        await Promise.race([smRevalidate(k, want, saved, keep), new Promise(res => setTimeout(res, 900))]);
        if (keep && SM.days && SM.days[k]) return SM.days[k];
      }
      return data;
    }
    let j = await smFetchDayRetry(k);
    if (j === null && arch) { const ja = await smFetchDayRetry(arch.key); if (ja) j = Object.assign({}, ja, { __arch: arch.key, __arcy: arch.cy }); }
    if (j === null) {
      /* مفيش شبكة: بنرجع المحفوظ القديم بدل ما نعرض «مفيش عظات» */
      if (data) { if (keep) { SM.days = SM.days || {}; SM.days[k] = data; } return data; }
      smFail.add(k); return null;
    }
    if (keep) { SM.days = SM.days || {}; SM.days[k] = j; }
    smSaveDay(k, want, j, keep);
    return j;
  })();
  smP.set(k, p);
  p.then(() => smP.delete(k), () => smP.delete(k));
  return p;
}
function smPre(g) {
  if (!g || navigator.onLine === false) return;
  /* ٢٣ ديسمبر ٢٠٢٦: التنزيل المسبق لليوم اللي قبله/بعده بيتخطى اليوم اللي مش في
     الفهرس بهدوء (أول السلسلة أو أي فجوة) — بدل ما يبعت طلب بيرجع 404. */
  Promise.resolve(smIndex()).then(idx => {
    [smShift(g, -1), smShift(g, 1)].forEach(x => {
      const k = iso(x);
      if (smNoDay.has(k)) return;
      if (idx && idx.size && !idx.has(k)) { smNoDay.add(k); return; }
      smLoad(x);
    });
  }).catch(() => { });
}
function softRepaint() {
  if (!cur || !D) return;
  if (document.querySelector('.sermbox.open')) return;      // ما نعيدش الرسم وعظة مفتوحة
  const y = window.scrollY || 0;
  render();
  requestAnimationFrame(() => { window.scrollTo(0, y); });
}
function applySermParam() {
  const sq = new URLSearchParams(location.search).get('serm');
  if (sq === null) return;
  const b = $('.sermbtn:not(.reflbtn)');
  const bx = b && b.nextElementSibling;                 /* الرابط المباشر يفتح الصندوق نفسه، مش يعتمد على onclick */
  if (b && bx && b.getAttribute('aria-expanded') !== 'true') { b.setAttribute('aria-expanded', 'true'); bx.classList.add('open'); }
  const card = document.querySelector('.sermcard[data-i="' + (parseInt(sq, 10) || 0) + '"], .selcard[data-i="' + (parseInt(sq, 10) || 0) + '"]');
  if (card) card.click();
}

/* تحميل كل العظات للأوفلاين: أوتوماتيك على شبكة سريعة بعد ما التطبيق يفتح، أو بالزرار
   من «ضبط الكتابة». يوم ورا يوم، ٢ في نفس الوقت، وبيكمّل من حيث وقف. */
const SM_DL = 'kat-sermons-dl.v1';
function smDlState() { try { return JSON.parse(st.get(SM_DL, '')) || { i: 0, total: 0 }; } catch (_) { return { i: 0, total: 0 }; } }
function smDlSave(v) { st.set(SM_DL, JSON.stringify(v)); syncDl(); }
function syncDl() {
  const el = document.getElementById('dlSerm');
  if (!el) return;
  const v = smDlState();
  el.textContent = (v.total && v.i >= v.total) ? 'كل العظات متاحة أوفلاين ✓'
    : v.total ? 'نزّل كل العظات (' + v.i + ' / ' + v.total + ')'
      : 'نزّل كل العظات للأوفلاين';
}
function smDates() {
  return fetch(DB + 'data/sermons/index.json').then(r => (r && r.ok ? r.json() : null))
    .then(j => (j && j.days ? j.days.map(d => d[0]) : [])).catch(() => []);
}
async function smDlCount() {
  const days = await smDates();
  let have = 0;
  for (const k of days) { if ((SM.days && SM.days[k]) || await smIdbGet(k)) have++; }
  return { have, total: days.length };
}
let dlRun = false;
async function smDownloadAll() {
  if (dlRun) return;
  dlRun = true;
  try {
    const all = await smDates();
    if (!all.length) return;
    const v = smDlState();
    v.total = all.length;
    if (!v.i || v.i > all.length) v.i = 0;
    smDlSave(v);
    const queue = all.slice(v.i), start = v.i;
    let idx = 0, done = 0;
    const worker = async () => {
      while (idx < queue.length) {
        const k = queue[idx++];
        await smLoad(smFromKey(k), false);   // التنزيل الخلفي يكتب في المخزن بس، من غير ما يحمّل ٣٦٥ يوم في الميموري
        done++; v.i = start + done; smDlSave(v);
      }
    };
    await Promise.all([worker(), worker()]);
  } finally { dlRun = false; }
}
function katAutoSerm() {
  const cn = navigator.connection || {};
  const v = smDlState();
  if (v.total && v.i >= v.total) return;            // خلص قبل كده
  if (cn.saveData || st.get('kat-serm-auto', '1') === '0') return;
  /* المتصفح مش بيقول wifi ولا لأ؛ بنقرّب: شبكة سريعة (4g وdownlink عالي) = غالبًا wifi */
  if (!(/^4g$/.test(cn.effectiveType || '') && (+cn.downlink || 0) >= 10)) return;
  setTimeout(() => smDownloadAll(), 4000);
}
function sermSource(s, className) {
  const src = s.src;
  return typeof src === 'string' && src.trim() ? `<span class="${className}">${esc(src)}</span>` : '';
}
/* ===== العظات المختارة: سبع عظات لقراءات اليوم، واحدة لكل قراءة (١٣ ديسمبر، طلب أبونا) =====
   sel.items[]: slot القراءة · k المسمى الكنسي · v الآية · x الشرح · gl خدمة هدف اليوم
   و q + fa لقول آبائي حرفي من الكوربس، و from سجل: من أنهي عظة اتاخد العنصر وليه. */
const sermOpenParam = () => { try { return new URLSearchParams(location.search).has('serm'); } catch (e) { return false; } };
/* ٢٩ ديسمبر: حالة فتح صندوق «عظات» بتتفتكر عبر إعادة الرسم (تغيير اليوم) — الصندوق ما يقفلش لوحده */
let __sermOpen = false;
/* الشكل الجديد (sel.v = 2): ٧ كروت، كل كارت عنوان عظة، وبيفتح فكرتها + عناصرها السبعة.
   الحقول: sel.sermons[].t العنوان · .m الفكرة · .items[] = slot/ref/v/gl/x (+q/fa اختياريين).
   الشهور القديمة (sel.v = 1) لسه بترندر من sel.items — تفريع، مفيش ترحيل. */
function selHtml2(d) {
  const op = sermOpenParam() || __sermOpen;
  const sers = (d.sel && d.sel.sermons) || [];
  /* ٢٩ ديسمبر ٢٠٢٦ (قاعدة أبونا: مفيش تاب جوه تاب): «عظات» تاب المستوى الأول،
     واللي جواه كان شبكة ٩ كروت = صف اختيارات جوّه تاب. بقى سطور كتابة، والضغط على
     عظة بيفتح شاشة العظة المستقلة (#sermReader) برجوع واحد — مش جوّه نفس الشاشة. */
  const rows = sers.map((s, i) =>
    `<button class="selcard" data-i="${i}" aria-haspopup="dialog"><span class="sn" aria-hidden="true">${AR(i + 1)}</span><span class="st">${esc(s.t || '')}</span><span class="go" aria-hidden="true">←</span></button>`
  ).join('');
  return `<button class="sermbtn" aria-expanded="${op ? 'true' : 'false'}"><span class="sh">عظات</span></button>
    <div class="sermbox${op ? ' open' : ''}"><p class="sermline">${AR(sers.length)} عظات مختارة من قراءات اليوم</p>
    <div class="selsrows">${rows}</div><div class="sermpanel" hidden></div></div>`;
}
function sermInnerHtml(s) {
  const its = (s && s.items) || [];
  const body = its.map((it, i) => {
    /* سطر السند: يظهر بس لو type مش none وفيه أب + اقتباس + مصدر — مفيش سطر فاضي ولا «غير متوفر» */
    const sp0 = (it.support && typeof it.support === 'object') ? it.support : {};
    const fa = String(sp0.father || it.fa || '').trim(), qq = String(sp0.quote || it.q || '').trim();
    const src = String(sp0.source || it.src || it.work || '').trim();
    const hasSup = (sp0.type ? sp0.type !== 'none' : true) && fa && qq && src;
    /* ١٩ ديسمبر · سطر النسبة الجديد (طلب أبونا): نوع السند + اسم الأب + المكان، خط أصغر ولون أهدى.
       الأنواع: quote «سند حرفي» · malaty «شرح من تفسير …» · writer «شرح الكاتب».
       الشكل القديم (support.type = father) لسه بيرندر بصندوقه زي ما هو — مفيش تغيير ليه. */
    const kRaw = String(it.k || '').trim();
    const kKind = kRaw || (sp0.type === 'father' ? 'quote' : sp0.type === 'نص حرفي' ? 'quote' : sp0.type === 'شرح من تفسيره' ? 'malaty' : sp0.type === 'شرح الكاتب' ? 'writer' : '');
    const kPlace = String(it.where || sp0.where || '').trim();
    const kLbl = String(it.lbl || sp0.label || '').trim();
    const kName = (kKind === 'quote' ? fa : kKind === 'malaty' ? (kLbl || 'شرح من تفسير القمص تادرس يعقوب ملطي') : kKind === 'writer' ? 'شرح' : '') + (sp0.nv || it.nv ? ' · غير متحقَّق' : '');
    const kLine = kName ? `<p class="skind"><span class="skname">${esc(kName)}</span>${kPlace ? `<span class="skwhere"> · ${esc(kPlace)}</span>` : ''}</p>` : '';
    const kQuote = (kKind === 'quote' && qq && !hasSup) ? `<p class="squote">«${esc(qq)}»</p>` : '';
    /* قرار أبونا ١٦ ديسمبر: السند ما يظهرش. التحقق من وجوده فاضل زي ما هو (hasSup)،
       والعرض بقى الاسم + الاقتباس بس — بلا عمل ولا موضع ولا لينك، والاسم مرة واحدة. */
    const sup = hasSup ? `<p class="ssup"><span class="ssupfa">${esc(fa)}</span> · «${esc(qq)}»</p>` : '';
    const gl = it.gl ? `<p class="sgl">${esc(it.gl)}</p>` : '';
    const ttl = String(it.title || it.slot || '').trim();
    const verse = String(it.v || '').trim();          /* عظة السنكسار من غير آية: مفيش مربع فاضي */
    return `<article class="sel">
      <div class="selhead"><span class="selnum" aria-hidden="true">${i + 1}</span><p class="selk">${esc(ttl)}</p><p class="selmeta">${it.ref ? `<span class="sref">${refHtmlOf(it.ref)}</span>` : ''}</p></div>
      ${gl}${verse ? `<p class="sv">${esc(verse)}</p>` : ''}
      <p class="sx">${esc(it.x || '')}</p>${sup}${kLine}${kQuote}</article>`;
  }).join('');
  /* ٢٧ ديسمبر ٢٠٢٦ (طلب أبونا): قايمة أسماء العناصر في أول العظة — بعد الفكرة وقبل الشرح.
     المصدر: names على مستوى العظة (مصفوفة أسماء بالترتيب) لو موجودة، وإلا اسم كل عنصر
     للأيام القديمة. نص عادي بلا دوسة ولا تنقّل، وبعدد العناصر الفعلي — أيام أسبوع الآلام
     فيها ١٠ عظات بعناصر مختلفة، مش ٧ ثابتة. الشرح والآية والمرجع ما بيتلمسوش. */
  const nameSrc = (Array.isArray(s && s.names) && s.names.length) ? s.names : its.map(it => it.name || it.title);
  const nameList = nameSrc.map(x => String(x || '').trim()).filter(Boolean);
  const names = nameList.length
    ? `<div class="selnames"><p class="selnh">عناصر العظة</p><ol class="selnl">${nameList.map((nm, i) => `<li><span class="selnnum" aria-hidden="true">${i + 1}</span><span class="selntxt">${esc(nm)}</span></li>`).join('')}</ol></div>`
    : '';

  /* ٢٩ ديسمبر ٢٠٢٦ (أبونا): زر «طباعة» بجوار عنوان العظة على الشمال */
  const titlePrint = `<a class="pbtn sermpbtn" href="print.html" target="_blank" rel="noopener" aria-label="طباعة العظة">${PRINT_ICON}<span>طباعة</span></a>`;
  return `<div class="sermthead"><h3 class="sermt">${esc((s && s.t) || '')}</h3>${titlePrint}</div><p class="sermm">${esc((s && s.m) || '')}</p>${printBar()}${names}<div class="sels">${body}</div>`;
}
function fillSelSerm(panel, s) {
  const wasHiddenSel = panel.hidden;
  panel.innerHTML = `<div class="sermhead"><button class="sermclose" aria-label="إغلاق">✕</button></div>` + sermInnerHtml(s);
  panel.hidden = false;
  if (wasHiddenSel) viewOpen(() => { panel.hidden = true; panel.innerHTML = ''; });
  const cl = $('.sermclose', panel);
  if (cl) cl.onclick = () => { panel.hidden = true; panel.innerHTML = ''; };
  bindPrint(panel, s);
  panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function selHtml(d) {
  if (d.sel && d.sel.sermons && d.sel.sermons.length) return selHtml2(d);
  const op = sermOpenParam();
  const its = d.sel.items || [];
  const body = its.map(it => {
    const q = it.q ? `<div class="sq"><p class="sqt">«${esc(it.q)}»</p><p class="sfa">${esc(it.fa || '')}</p></div>` : '';
    const gl = it.gl ? `<p class="sgl">${esc(it.gl)}</p>` : '';
    return `<article class="sel">
      <div class="selhead"><p class="selk">${esc(it.k)}</p><p class="selmeta"><span class="sslot">${esc(it.slot)}</span>${it.ref ? `<span class="sref">${refHtmlOf(it.ref)}</span>` : ''}</p></div>
      ${gl}<p class="sv">${esc(it.v)}</p>
      <p class="sx">${esc(it.x)}</p>${q}</article>`;
  }).join('');
  return `<button class="sermbtn" aria-expanded="${op ? 'true' : 'false'}"><span class="sh">عظات</span></button>
    <div class="sermbox${op ? ' open' : ''}"><p class="sermline">سبع عظات مختارة من قراءات اليوم</p><div class="sels">${body}</div></div>`;
}
function sermBlock(g) {
  const d0 = daySerm(g);
  const d = d0 ? Object.assign({}, d0, { sermons: SLIM && d0.sermons ? d0.sermons.slice(0, SLIM) : d0.sermons }) : null;
  const archFrom = d0 && d0.__arch ? String(d0.__arch) : '';
  const archNote = archFrom
    ? `<p class="sermnote">لا توجد عظات مكتوبة لهذا اليوم، وهذه عظات اليوم القبطي نفسه من أرشيف سنة ${AR(d0.__arcy || '')} ق. <a class="serma" href="?d=${archFrom}&serm=0">العظة الأصلية</a></p>`
    : '';
  if (d && d.sel && ((d.sel.sermons && d.sel.sermons.length) || (d.sel.items && d.sel.items.length))) return archNote + selHtml(d);
  const n = d && d.sermons ? d.sermons.length : 0;
  const line = d
    ? (n === 1 ? 'عظة واحدة لقراءات اليوم' : n + ' عظة لقراءات اليوم، كل عظة تفتح عناصرها')
    : 'لم تُكتب عظات هذا اليوم بعد';
  const op = sermOpenParam();
  let h = `<button class="sermbtn" aria-expanded="${op ? 'true' : 'false'}"><span class="sh">عظات</span></button>
    <div class="sermbox${op ? ' open' : ''}">`;
  if (!d) {
    if (smPending(g)) {
      h += `<p class="sermnone">بنجهّز عظات اليوم…</p>`;
    } else if (smNoDay.has(iso(g))) {
      h += `<p class="sermnone">لم تُكتب عظات هذا اليوم بعد، ولا توجد عظة مطابقة في أرشيف السنوات التي من نفس نوع سنتها.</p>`;
    } else if (smFail.has(iso(g))) {
      h += navigator.onLine === false
        ? `<p class="sermnone">عظات هذا اليوم غير متاحة دون اتصال. اتصل بالإنترنت مرة واحدة فتُنزَّل وتبقى محفوظة.</p>`
        : `<p class="sermnone">بنجهّز عظات اليوم… لسه بنحاول نحمّلها. لو ماوصلتش في ثانية، اضغط تحديث الصفحة.</p>`;
    } else if (g.y <= 2027) {   // زر المقترح التجريبي بيودّي لـ٤ ديسمبر ٢٠٢٦: مالوش معنى برّه سنين العظات
      h += `<p class="sermnone">العظات تُكتب يومًا بيوم على قراءات اليوم نفسه. المقترح التجريبي جاهز لقراءات الجمعة ${AR(4)} ديسمبر.</p>
      <button class="sermgo" data-d="${SERM_DAY}">عرض مقترح عظات الجمعة</button>`;
    } else {
      h += `<p class="sermnone">لم تُكتب عظات هذا اليوم بعد.</p>`;
    }
  } else {
    h += `<div class="sermgrid">` + d.sermons.map((s, i) =>
      `<button class="sermcard${s.items ? ' full' : ''}" data-i="${i}"><span class="sn">${i + 1}</span><span class="st">${esc(s.t)}</span>${sermSource(s, 'ss')}</button>`
    ).join('') + `</div><div class="sermpanel" hidden></div>`;
    if (d.note) h += `<p class="sermnote">${esc(d.note)}</p>`;
  }
  return h + `</div>`;
}
/* ===== طباعة العظة (٢٧ ديسمبر ٢٠٢٦، طلب أبونا) =====
   زر «طباعة» + مقاس ورق من A6 وطالع، واللي بيتطبع هو العظة بس.
   المحرك نفسه (التوزيع والأرضية المقروئية) في print.js — نفس المحرك بتستخدمه صفحة الطباعة
   المستقلة print.html، فالورق يطلع بالحرف نفسه من التطبيق أو من اللينك.
   على iOS في وضع الأيقونة window.print() مش مضمون، فزر الطباعة بقى <a> حقيقي على print.html:
   ضغطة واحدة بتفتح صفحة الطباعة اللي بتطبع لوحدها — من غير window.open ولا popup. */
const PAPER_DIM = KPRINT.DIM, PAPER_GEOM = KPRINT.GEOM, PAPER_MIN = KPRINT.MIN, PAPER_ORDER = KPRINT.ORDER;
const PAPER_KEY = 'kat-print-paper';
const PRINT_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 9V3.8h11V9"/><path d="M6.5 17.5H4.2A1.7 1.7 0 0 1 2.5 15.8v-4.6A1.7 1.7 0 0 1 4.2 9.5h15.6a1.7 1.7 0 0 1 1.7 1.7v4.6a1.7 1.7 0 0 1-1.7 1.7h-2.3"/><path d="M6.5 14h11v6.2h-11z"/><path d="M17.6 12.4h.01"/></svg>';
function paperNow() { const v = st.get(PAPER_KEY, 'A4'); return PAPER_DIM[v] ? v : 'A4'; }
/* وضع الأيقونة على iOS: print() وwindow.open مش موثوقين — بس اللينك الحقيقي بيشتغل */
function iosStandalone() {
  try {
    if (navigator.standalone === true) return true;
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
  } catch (e) { }
  return false;
}
function printUrl(panel, s) {
  const ds = (panel && panel.dataset) || {};
  return 'print.html?d=' + encodeURIComponent(ds.d || '') + '&i=' + encodeURIComponent(ds.i || '0')
    + '&k=' + encodeURIComponent(ds.k || 'sel') + '&p=' + encodeURIComponent(paperNow())
    + '&t=' + encodeURIComponent((s && s.t) || '');
}
function printBar() {
  const p0 = paperNow();
  return `<div class="sermprint"><a class="pbtn" href="print.html" target="_blank" rel="noopener" aria-label="طباعة العظة">${PRINT_ICON}<span>طباعة</span></a>`
    + `<div class="psizes" role="group" aria-label="مقاس الورق">`
    + PAPER_ORDER.map(p => `<button class="psz${p === p0 ? ' on' : ''}" type="button" data-p="${p}" aria-pressed="${p === p0}">${p}</button>`).join('')
    + `</div></div>`;
}
function bindPrint(panel, s) {
  const wrap = $('.sermprint', panel); if (!wrap) return;
  const pbs = [...panel.querySelectorAll('.pbtn')];
  const pb = $('.pbtn', wrap);
  const syncHref = () => { pbs.forEach(x => x.setAttribute('href', printUrl(panel, s))); };
  wrap.querySelectorAll('.psz').forEach(b => {
    b.onclick = () => {
      st.set(PAPER_KEY, b.dataset.p);
      wrap.querySelectorAll('.psz').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
      syncHref();
    };
  });
  if (!pbs.length) return;
  syncHref();
  const onPrint = (pb, e) => {
    syncHref();
    /* العظة نفسها في التخزين المحلي: صفحة الطباعة تاخدها بالحرف لو نفس المتصفح */
    try { const ds = panel.dataset || {}; localStorage.setItem('kat-print-' + (ds.d || '') + '-' + (ds.i || '0'), JSON.stringify(s)); } catch (err) { }
    /* مؤشر إن الضغطة اتسجلت: نقطة بتنوّر جوّه الزرار ٤ ثواني */
    pb.classList.add('busy'); pb.setAttribute('aria-busy', 'true');
    clearTimeout(pb._bt);
    pb._bt = setTimeout(() => { pb.classList.remove('busy'); pb.removeAttribute('aria-busy'); }, 4000);
    if (iosStandalone()) return;                 /* لينك حقيقي: المتصفح يفتح صفحة الطباعة */
    if (e && e.preventDefault) e.preventDefault();
    printSermon(s, panel);
  };
  pbs.forEach(b => { b.onclick = e => onPrint(b, e); });
}
/* مسار سطح المكتب: طباعة من نفس الصفحة زي الأول */
function printSermon(s, panel) {
  if (!s || !window.KPRINT) return;
  const paper = paperNow();
  let root = document.getElementById('printroot');
  if (!root) { root = document.createElement('div'); root.id = 'printroot'; document.body.appendChild(root); }
  KPRINT.render(root, s, paper);
  let stl = document.getElementById('print-page-style');
  if (!stl) { stl = document.createElement('style'); stl.id = 'print-page-style'; document.head.appendChild(stl); }
  stl.textContent = KPRINT.pageCss(paper);
  const done = () => { root.innerHTML = ''; };
  window.addEventListener('afterprint', done, { once: true });
  requestAnimationFrame(() => requestAnimationFrame(() => {
    try { window.print(); } catch (e) { done(); printBlockedNote(panel, s); }
  }));
}
/* لو الطباعة من نفس الصفحة اتصدت: رسالة صريحة + لينك حقيقي لصفحة الطباعة (مش نسكت) */
function printBlockedNote(panel, s) {
  if (!panel) return;
  const old = $('.pnote', panel); if (old) old.remove();
  const n = document.createElement('div');
  n.className = 'pnote';
  n.innerHTML = '<span>المتصفح ما فتحش نافذة الطباعة. افتح صفحة الطباعة من الزرار ده واطبع من هناك.</span>'
    + '<a class="pnote-go" href="' + esc(printUrl(panel, s)) + '" target="_blank" rel="noopener">افتح صفحة الطباعة</a>'
    + '<button type="button" class="pnote-x" aria-label="إغلاق">✕</button>';
  const bar = $('.sermprint', panel);
  if (bar) bar.parentNode.insertBefore(n, bar.nextSibling); else panel.insertBefore(n, panel.firstChild);
  $('.pnote-x', n).onclick = () => n.remove();
}
function fillSerm(panel, s) {
  const wasHidden = panel.hidden;
  let h = `<div class="sermhead">${sermSource(s, 'ssrc')}<button class="sermclose" aria-label="إغلاق">✕</button></div>
    <h3 class="sermt">${esc(s.t)}</h3><p class="sermm">${esc(s.m)}</p>${printBar()}`;
  if (s.items && s.items.length) {
    h += `<div class="sermitems">` + s.items.map((it, i) =>
      `<div class="sermitem"><span class="si">${i + 1}</span><div><p class="sish">${esc(it.s)}</p><p class="six">${esc(it.x)}</p></div></div>`
    ).join('') + `</div>`;
  } else {
    h += `<p class="sermnone">عناصر هذه العظة قيد الإعداد، والمقترح التجريبي فيه ثلاث عظات كاملة ليعرف أبونا الشكل.</p>`;
  }
  panel.innerHTML = h;
  panel.hidden = false;
  if (wasHidden) viewOpen(() => { panel.hidden = true; panel.innerHTML = ''; });
  $('.sermclose', panel).onclick = () => { panel.hidden = true; panel.innerHTML = ''; };
  bindPrint(panel, s);
  panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
/* بنفتكر آخر كارت عظة اتفتح عشان لما اليوم يتحدّث نرجّع نفس العظة معروضة */
document.addEventListener('click', function (e) {
  const c = e.target && e.target.closest ? e.target.closest('.sermcard, .selcard') : null;
  if (!c) return;
  const box = c.closest('.sermbox'), panel = box && box.querySelector('.sermpanel');
  if (panel) {
    panel.dataset.i = c.dataset.i;
    panel.dataset.k = c.classList.contains('selcard') ? 'sel' : 'day';
    panel.dataset.d = iso(cur);
  }
}, true);
function bindSerm() {
  document.querySelectorAll('.sermbtn').forEach(btn => {
    const box = btn.nextElementSibling;
    btn.onclick = () => {
      const o = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', o); box.classList.toggle('open', o); __sermOpen = o;
      /* ٢٩ ديسمبر: صندوق «عظات» بقى زي أقسام القراءات — أكورديون من غير خطوة history،
         عشان رجوع شاشة العظة ما يقفلش الصندوق معاه (رجوع واحد = خطوة واحدة). */
    };
  });
  const d = daySerm(cur), panel = $('.sermpanel');
  if (d && panel) {
    document.querySelectorAll('.sermcard').forEach(c => c.onclick = () => fillSerm(panel, d.sermons[+c.dataset.i]));
    /* ٢٩ ديسمبر: الضغط على سطر عظة بيفتح شاشة #sermReader (مستمع مفوَّض تحت) — مفيش ربط لكل كارت */
  }
  const go = $('.sermgo');
  if (go) go.onclick = () => { const p = go.dataset.d.split('-').map(Number); setFromG({ y: p[0], m: p[1], d: p[2] }); };
  const g0 = cur;
  if (g0 && !daySerm(g0) && !smPending(g0) && !smNoDay.has(iso(g0)) && !smFail.has(iso(g0))) {
    smLoad(g0).then(j => { smPaintSerm(g0); if (j) { applySermParam(); smPre(g0); } });
  }
}
/* تحديث صندوق العظات في مكانه بعد ما اليوم يوصل (أو يفشل) — من غير إعادة رسم الصفحة */
function smPaintSerm(g) {
  if (!cur || iso(cur) !== iso(g)) return;
  const b = $('.sermbtn:not(.reflbtn)');
  if (!b || !b.nextElementSibling) return;
  const oldBox = b.nextElementSibling;
  const wasOpen = b.getAttribute('aria-expanded') === 'true';
  const tmp = document.createElement('div');
  tmp.innerHTML = sermBlock(g);
  const frag = document.createDocumentFragment();
  while (tmp.firstChild) frag.appendChild(tmp.firstChild);
  if (!frag.firstElementChild) return;
  b.replaceWith(frag);
  oldBox.remove();
  const nb = $('.sermbtn:not(.reflbtn)');
  const nbox = nb && nb.nextElementSibling;
  if (!nb || !nbox) return;
  nb.onclick = () => { const o = nb.getAttribute('aria-expanded') !== 'true'; nb.setAttribute('aria-expanded', o); if (nbox) nbox.classList.toggle('open', o); __sermOpen = o; };
  if (wasOpen) { nb.setAttribute('aria-expanded', 'true'); if (nbox) nbox.classList.add('open'); }
  const d = daySerm(g);
  if (d && nbox) {
    const panel = nbox.querySelector('.sermpanel');
    nbox.querySelectorAll('.sermcard').forEach(c => c.onclick = () => fillSerm(panel, d.sermons[+c.dataset.i]));
    /* ٢٩ ديسمبر: نفس السبب — الشاشة المستقلة بتقرأ العظة وقت الفتح من اليوم الحالي */
  }
  const go = nbox && nbox.querySelector('.sermgo');
  if (go) go.onclick = () => { const p2 = go.dataset.d.split('-').map(Number); setFromG({ y: p2[0], m: p2[1], d: p2[2] }); };
  applySermParam();   /* الرابط المباشر ?serm=N يتطبّق بعد ما اليوم يوصل وزراير الكروت تتظبط */
}
addEventListener('online', () => { smFail.clear(); softRepaint(); });


/* ===== تأمل: باب منفصل يجمع نقاط التأمل لقراءات اليوم، والقراءات نفسها للقراءة فقط ===== */
function reflBlock(blk) {
  let body = '', n = 0;
  for (const sec of blk[2]) {
    let rows = '';
    for (const sub of sec[1]) for (const rd of sub[1]) {
      const t = medOf(rd); if (!t) continue;
      n++;
      rows += `<div class="refl"><div class="rh"><b>${esc(rdLabel(sub, rd) || 'قراءة')}</b><span>${rd[2].map(passageHtml).join('، ')}</span></div>${t.map(x => `<p>${esc(x)}</p>`).join('')}</div>`;
    }
    if (rows) { const nm = secName0(sec); body += `<h4 class="rsec">${esc(nm === 'قداس' ? 'القداس' : nm)}</h4>${rows}`; }
  }
  if (!n) return '';
  return `<button class="sermbtn reflbtn" aria-expanded="false"><span class="sh">تأمل اليوم</span></button>
    <div class="sermbox reflbox">${body}</div>`;
}

function medBlock(blk) {                     // شريط تفاعلي: يفتح قائمة قراءات اليوم وما وصلها من نقاط
  const rows = [];
  for (const sec of blk[2]) for (const sub of sec[1]) for (const rd of sub[1]) {
    rows.push({ lab: rdLabel(sub, rd) || 'قراءة', ref: rd[2].map(passageLabel).join('، '), ok: !!medOf(rd) });
  }
  const have = rows.filter(r => r.ok).length;
  const line = have === rows.length
    ? 'أُضيفت نقاط التأمل لجميع قراءات اليوم.'
    : have
      ? `أُضيفت نقاط التأمل لـ ${have} من ${rows.length} قراءات اليوم، والباقي سيُضاف قريبًا.`
      : 'ستُضاف نقاط التأمل لهذا اليوم قريبًا.';
  return `<button class="xbtn medbtn" aria-expanded="false"><b>نقاط للتأمل</b><span class="chev">▾</span></button>
    <div class="medbox">${rows.map(r => `<p class="${r.ok ? 'yes' : 'no'}"><span class="dot">${r.ok ? '✦' : '○'}</span>${esc(r.lab)} · ${isoText(esc(r.ref))}</p>`).join('')}</div>`;
}

function indexPill() {                      // رجوع للفهرس في آخر اليوم
  return `<a class="kindex" href="${INDEX}"><span aria-hidden="true">→</span><span>رجوع للفهرس</span></a>`;
}

function footBlock() {                      // شريط تفاعلي: يفتح مصادر التطبيق وقاعدة التقويم
  return `<button class="xbtn footbtn" aria-expanded="false"><span class="fl">عن التطبيق ومصادره</span><span class="chev">▾</span></button>
  <div class="footbox">
    <p>القراءات من قاعدة بيانات katameros-api مفتوحة المصدر (رخصة MIT)، والنص من ترجمة فاندايك.</p>
    <p>التقويم القبطي: السنة الكبيسة عندما تساوي (السنة ÷ ٤) باقيًا ٣، ويكون النسيء ٦ أيام بدل ٥.</p>
  </div>`;
}

const secName0 = sec => str(sec[0]) || 'القراءات';
/* ٢٨ ديسمبر ٢٠٢٦: tileSpans اتشالت مع مربعات القراءات — عناصر القسم بقت سطور كتابة. */
let synHosted = false;
/* مرجع القراءة (RULE.md): اسم السفر عربي، والأرقام عربي-هندي، ومسافة حوالين النقطتين،
   وترتيب RTL طبيعي زي المطبوع — ممنوع bdi أو أي override، والآيات بترتيب المصدر كما هو */
const ARD = d => '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)];
const EN2AR = t => String(t);   /* قرار أبونا ٨: مفيش تحويل لأرقام عربية */
const A2EN = t => String(t).replace(/[٠-٩]/g, ARD);
const REF_BOOKS = ['مزامير','متى','مرقس','لوقا','يوحنا','أعمال','اعمال','رومية','كورنثوس','غلاطية','افسس','فيلبي','كولوسي','تسالونيكي','تيموثاوس','تيطس','فليمون','عبرانيين','يعقوب','بطرس','يهوذا','رؤيا'];
function refHtml(t) {
  /* ٢٩ ديسمبر ٢٠٢٦ (طلب أبونا): المرجع من غير أقواس — لا () ولا [] ولا «» */
  const s0 = String(t || '').replace(/[()\[\]\u00AB\u00BB]/g, ' ').replace(/اعمال/g, 'أعمال').replace(/\s+/g, ' ').trim();
  /* فصل المرجعين المتلاصقين: «مزامير ٨٣: ٧مزامير ٦٥: ٢» */
  const splitParts = (str) => {
    const out = []; let rest = str;
    for (let i = 1; i < rest.length; i++) {
      if (/[٠-٩0-9]/.test(rest[i - 1])) {
        const tail = rest.slice(i);
        if (REF_BOOKS.some(b => tail.startsWith(b))) { out.push(rest.slice(0, i)); rest = tail; i = 0; }
      }
    }
    out.push(rest);
    return out;
  };
  /* الفاصل «·» بين مرجعين: كل جزء يتعرض لوحده، والفاصل يظهر في العرض */
  const parts = s0.split('·').map(x => x.trim()).filter(Boolean).flatMap(splitParts);
  const one = (p) => {
    const m = p.match(/^(.*?)([\d٠-٩][\d٠-٩\s:،,؛;\-]*)$/);          // اسم السفر ثم ذيل الأرقام
    if (!m) return esc(p);
    let book = m[1].trim().replace(/^([0-9]+)\s*/, (x, d) => EN2AR(d) + ' ');  // «1 كورنثوس» ← «١ كورنثوس»
    let num = m[2].trim()
      .replace(/\s*[:\uFF1A]\s*/g, ': ')                            // مسافة حوالين النقطتين (RULE.md §٢)
      .replace(/\s*([-–])\s*/g, '$1')
      .replace(/\s*[,،]\s*/g, '،\u200B ')
      .replace(/\s*[؛;]\s*/g, '؛\u200B ')
      .replace(/([\d٠-٩]+)-\1(?![\d٠-٩])/g, '$1');                    // «٤٠-٤٠» ← «٤٠»
    num = EN2AR(num);                                                    // أي رقم لاتيني فاضل في الشاهد يبقى عربي
    const mm = num.match(/^([\d٠-٩]+): ([\d٠-٩]+(?:، [\d٠-٩]+)*)$/);
    if (mm) {                                                            // آيات متعددة: بترتيب المصدر كما هو
      const nums = mm[2].split('، ').map(x => parseInt(A2EN(x), 10)).filter(n => !isNaN(n));
      if (nums.length > 1) num = mm[1] + ': ' + nums.map(EN2AR).join('، ');
    }
    /* أرقام عربي-هندي في سياق RTL بتترتب لوحدها زي المطبوع: الإصحاح يمين والعدد شمال */
    /* ٢٩ ديسمبر ٢٠٢٦ (طلب أبونا): ممنوع أي رقم أو نطاق زي «14-15» يتقطع على سطرين —
       كل مقطع بين فاصلتين في span.rg لوحده white-space:nowrap، واللف بس بين المقاطع */
    const segs = num.split(/\s*،\s*/).filter(Boolean);
    return segs.map((x, i) => `<span class="rg">${i === 0 && book ? `<span class="refbk">${esc(book)}</span> ` : ''}<span class="refvv">\u2066${esc(x)}\u2069</span></span>`).join('، ');
  };
  /* ٢٩ ديسمبر ٢٠٢٦: الفاصل «·» ما يبدأش سطر لوحده — ملزوق بالمقطع اللي قبله بـNBSP */
  return parts.map(one).join('<span class="rfsep">\u00A0·</span> ');
}
const refHtmlOf = refHtml;   // اسم مستعار لكروت هدف اليوم
function secHtml(blk, c) {
  synHosted = false;
  if (!blk[2].length) return '<div class="note">لا توجد قراءات مسجلة لهذا اليوم في المصدر.</div>';
  let h = '', n = 0;
  for (const sec of blk[2]) {
    const items = [];
    for (const sub of sec[1]) for (const rd of sub[1]) items.push({ sub, rd, label: rdLabel(sub, rd) });
    const count = new Map();
    items.forEach(it => { if (it.label) count.set(it.label, (count.get(it.label) || 0) + 1); });
    const seen = new Map();
    const secName = secName0(sec);
    const hostSyn = secName0(sec) === 'قداس' && c;
    if (hostSyn) { synHosted = true; items.splice(Math.max(items.length - 2, 0), 0, { syn: true }); }
    /* ٢٨ ديسمبر ٢٠٢٦ (قاعدة أبونا: مفيش تاب جوه تاب): رؤوس «العشية · باكر · القداس»
       هي تابات المستوى الأول وبتفضل زي ما هي. اللي جواها (البولس · الكاثوليكون ·
       الإبركسيس · المزامير · الإنجيل · السنكسار) بقى سطر كتابة مش مربع، والضغط عليه
       بيفتح نصه في شاشة قراءة لوحدها. عشان كده مفيش صفوف مربعات ولا span للشبكة هنا. */
    /* ٢٨ ديسمبر ٢٠٢٦ (طلب أبونا): رؤوس «العشية · باكر · القداس» من غير علامة ▾ —
       نص الرأس لوحده في وسط الزر. الحجم ومسافة النص زي ما هما. */
    h += `<section class="sec reading"><button class="sech" aria-expanded="true" style="height:auto!important;min-height:0!important;padding-top:6px!important;padding-bottom:6px!important;white-space:nowrap!important"><span class="sh" style="white-space:nowrap!important;line-height:1.3!important;font-size:calc(min(17.5px,4.2vw)*var(--z,1))!important;display:block!important;text-align:center!important">${esc(secName === 'قداس' ? 'القداس' : secName)}</span></button><div class="secb"><div class="tiles">`;
    for (const it of items) {
      if (it.syn) {
        h += `<div class="rd syn rt" data-cm="${c.m}" data-cd="${c.d}"><button aria-expanded="false" aria-haspopup="dialog"><span class="k">السنكسار</span><span class="refs"><span class="synsub">سير قديسي اليوم</span></span><span class="go" aria-hidden="true">←</span></button></div>`;
        continue;
      }
      const id = n++, rd = it.rd;
      let label = it.label;
      if (label && count.get(label) > 1) {          // keep every tab name unique inside its section
        const i = seen.get(label) || 0; seen.set(label, i + 1);
        const ords = FEM.indexOf(label) > -1 ? ORD_F : ORD_M;
        label = label + ' ' + (ords[i] || AR(i + 1));
      }
      h += `<div class="rd rt" data-i="${id}" data-r='${JSON.stringify(rd[2])}' data-k="${rd[2].map(p => medKey(p)).join('+')}" data-in="${rd[0] ?? ''}" data-co="${rd[1] ?? ''}"><button aria-expanded="false" aria-haspopup="dialog"><span class="k">${esc(label)}</span><span class="refs">${rd[2].map((p, i) => `<span>${refHtml(passageLabel(p))}${i < rd[2].length - 1 ? '<span class="rfsep">\u00A0·</span> ' : ''}</span>`).join('')}</span><span class="go" aria-hidden="true">←</span></button></div>`;
    }
    h += `</div><div class="rdpanel" hidden><div class="rdhead"><button class="rdback" type="button" aria-label="رجوع"><span>رجوع</span></button><div class="rdttl"><b class="rdt"></b><span class="rds"></span></div></div><div class="txt"></div></div>`;
    h += '</div></section>';
  }
  return h;
}

async function fill(card) {
  const box = $('.txt', card);
  if (box.dataset.done) return;
  const rs = JSON.parse(card.dataset.r);
  let h = '';
  if (card.dataset.in) h += `<p class="intro">${esc(str(+card.dataset.in))}</p>`;
  for (const p of rs) {
    h += `<div class="ps">${passageHtml(p)}</div>`;
    const bk = await loadBookVerses(p[0]);
    let last = null; const seen = new Set();
    for (const [c, a, z] of parseRef(p[2])) {
      const ch = bk && bk[c]; if (!ch) continue;
      const maxV = Math.max(...Object.keys(ch).map(Number));
      const zz = z >= 999 ? maxV : z;                                  // ٩٩٩ = آخر الإصحاح
      const order = []; for (let v = a; v <= zz; v++) order.push(v);    // ترتيب المصدر كما هو، بلا ترتيب رقمي
      for (const v of order) {
        if (!ch[v] || seen.has(c + ':' + v)) continue;
        seen.add(c + ':' + v);
        if (last !== null && c !== last) h += `<div class="ps">الإصحاح ${AR(c)}</div>`;
        last = c; h += `<p><sup>${AR(v)}</sup>${esc(ch[v])}</p>`;
      }
    }
  }
  if (card.dataset.co) h += `<p class="concl">${esc(str(+card.dataset.co))}</p>`;
  if (!/<p><sup>/.test(h)) h += `<p class="nonote">النص غير متوفر حاليًا لهذه القراءة.</p>`;
  box.innerHTML = h; box.dataset.done = 1;
}

async function loadVerses() {
  if (V) return;
  try { V = await (await fetch(DB + 'data/verses.json')).json(); } catch (_) { V = {}; }
}
/* ١٩ ديسمبر ٢٠٢٦ (أداء): verses.json كان ٨.٥ ميجا (١.٩٦ م مضغوط) بينزل كله قبل أول قراءة.
   بقى لكل سفر ملفه في data/verses/<رقم السفر>.json، وبننزّل أسفار اليوم بس.
   لو ملف سفر مش موجود، بنرجع للملف الكامل مرة واحدة — فالسلوك ما يتغيّرش. */
const VB = {};
async function loadBookVerses(id) {
  const k = String(id);
  if (VB[k]) return VB[k];
  let j = null;
  try { const r = await fetch(DB + 'data/verses/' + k + '.json'); if (r.ok) j = await r.json(); } catch (_) { j = null; }
  if (!j) { await loadVerses(); j = (V && V[k]) || {}; }
  VB[k] = j; return j;
}
async function loadVersesFor(refsJson) {
  let rs = [];
  try { rs = JSON.parse(refsJson || '[]'); } catch (_) { rs = []; }
  const ids = [...new Set(rs.map(p => String(p[0])))];
  await Promise.all(ids.map(id => loadBookVerses(id).catch(() => null)));
}

function setFromG(g) { cur = g; st.set('kat-last', ''); syncURL(g); render(); }

/* M1 · التاريخ المختار في الرابط: ?d=YYYY-MM-DD، واليوم بدون ?d.
   replaceState مش pushState — كل زحلقة بكرة ما تعملش سجل جديد. باقي مكوّنات الرابط (?serm=) بتفضل زي ما هي. */
function syncURL(g) {
  try {
    const u = new URL(location.href), t = today();
    /* ٣١ ديسمبر ٢٠٢٦ (قرار المنسّق): التاريخ يفضل في العنوان دايمًا — أبونا بيبعت لينكات لأيام،
       ولازم اللينك يوصّل لليوم. قبل كده «اليوم» كان بيتشال من العنوان فيرجع /katamares/ لوحده. */
    if (g) u.searchParams.set('d', iso(g));
    else u.searchParams.delete('d');
    const q = u.searchParams.toString();
    history.replaceState(history.state, '', u.pathname + (q ? '?' + q : '') + u.hash);
  } catch (_) { }
}
const isTodayG = g => { const t = today(); return g && g.y === t.y && g.m === t.m && g.d === t.d; };
/* مسوّدة لوحة التاريخ: البكرات بتحرّك المسوّدة، والصفحة ما بتتغيّرش غير بـ«تطبيق» */
let draft = null;
const pkSel = () => draft || cur;

/* M1: ارتفاع زر التاريخ على ٣٦٠px وأقل — inline مهم لأن فيه قاعدة في ورقة تانية
   بتحط min-height:44px مهمة، والـinline المهم هو الوحيد اللي بيغلبها. */
function fitDateBtn() {
  const b = document.getElementById('daybtn');
  if (!b) return;
  /* السطران (القبطي/الميلادي) كانوا متراكبين بسبب margin-top سالب (-13px) جاي من ورقة
     مشتركة؛ بنصفّره inline مهم عشان يغلب أي قاعدة. ده في كل المقاسات لأن التراكب
     موجود عند ٣٩٠ كمان (‎-11px)، والارتفاع الزيادة على ٣٦٠ بس. */
  ['cd', 'gd'].forEach(function (k) {
    const e = b.querySelector('.' + k);
    if (!e) return;
    e.style.setProperty('margin-top', '0', 'important');
    e.style.setProperty('margin-bottom', '0', 'important');
  });
  if (window.innerWidth <= 360) {
    b.style.setProperty('min-height', '72px', 'important');
    b.style.setProperty('height', 'auto', 'important');
  } else {
    b.style.removeProperty('min-height');
    b.style.removeProperty('height');
  }
}
window.addEventListener('resize', () => { fitDateBtn(); }, { passive: true });

function bind() {
  /* M1 · ٢٤ ديسمبر ٢٠٢٦: على ٣٦٠px وأقل، سطرَي زر التاريخ (القبطي والميلادي) كانوا بيتداخلوا
     لأن الزر ٤٤px والخط ٢٣px بسطر ٢٩px. قاعدة style.css:975 (min-height:44px) بتغلب أي
     قاعدة في bar.css، والحل إن الارتفاع يتضبط inline — وبيتنادى من render() بعد كل رسم
     لأن إعادة الرسم بتبني الزر من جديد فبتشيل أي ستايل inline قديم. */
  $('#th').onclick = () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; st.set('kat-theme', t); applyPrefs(); };
  const zoom = k => { const z = Math.min(ZMAX, Math.max(ZMIN, +(+st.get('kat-z', String(ZBASE)) + k).toFixed(3))); st.set('kat-z', z); applyPrefs(); syncZval(); };
  if (window.BAWWhl) {
    /* ٢٤ ديسمبر ٢٠٢٦: تهيئة البكرة بتزحلق القايمة على القيمة المحفوظة، وكل زحلقة بتطلّع
       onChange بقيمة وسيطة — فكانت بتكتب في التخزين تكبير مش بتاع المستخدم (١٠٠٪ بقت ٥٩٪).
       البكرة ما بتتحسبش «لمس المستخدم» إلا لما حد يلمسها فعلاً. */
    const whlBox = document.querySelector('.ktb-whl');
    let whlLive = !whlBox;
    if (whlBox) ['pointerdown', 'touchstart', 'mousedown', 'keydown', 'wheel'].forEach(ev =>
      whlBox.addEventListener(ev, () => { whlLive = true; }, { passive: true }));
    /* ٢٥ ديسمبر ٢٠٢٦: بعد ما التطبيق يطبّق القيمة (وهو بيسقّفها على مداه)
       بنرجّع البكرة للقيمة المطبّقة فعلاً — فالمعروض = aria = الفعلي. */
    const syncWheelTo = (kind, real) => {
      const bx = document.querySelector('.whl[data-whl="' + kind + '"]');
      if (bx && typeof bx.__bawSet === 'function') bx.__bawSet(real);
    };
    BAWWhl.init(document, (k, v) => {
      if (!whlLive) return;
      if (k === 'fs') {
        const z = Math.min(ZMAX, Math.max(ZMIN, +(v / 100 * ZBASE).toFixed(3)));
        st.set('kat-z', z); applyPrefs(); syncZval();
        syncWheelTo('fs', Math.round(z / ZBASE * 100));
      } else {
        const n = Math.min(2.2, Math.max(1.0, Math.round(v * 20) / 20));
        st.set('kat-lh', n); applyPrefs();
        syncWheelTo('lh', n);
      }
    });
    setTimeout(() => { try { BAWWhl.realign(document); } catch (e) {} }, 700);
    setTimeout(() => { try { BAWWhl.realign(document); } catch (e) {} }, 1800);
  }
  document.querySelectorAll('.ktools [data-z]').forEach(b => b.onclick = () => {
    const k = b.dataset.z;
    if (k === '0') { st.set('kat-z', String(ZBASE)); applyPrefs(); return syncZval(); }
    zoom(+k > 0 ? ZSTEP : -ZSTEP);
  });
  const kmore = document.querySelector('.ktools [data-more]'); if (kmore) kmore.onclick = () => openAap();
  const kth = document.querySelector('.ktools [data-th]'); if (kth) kth.onclick = () => { const t = $('#th'); if (t) t.click(); };
  const lh = k => { const v = Math.min(2.2, Math.max(1.1, +(+st.get('kat-lh', '1.4') + k).toFixed(2))); st.set('kat-lh', v); applyPrefs(); };
  document.querySelectorAll('.seg button').forEach(b => { b.onclick = () => { mode = b.dataset.m; render(); }; });
  const shift = k => { const n = C.gToDay(cur.y, cur.m, cur.d) + k; const g = C.dayToG(n); setFromG({ y: g.y, m: g.m, d: g.d }); };
  const bPrev = $('#prev'), bNext = $('#next');
  if (bPrev) bPrev.onclick = () => shift(-1);
  if (bNext) bNext.onclick = () => shift(1);
  initWheels();
  /* البكرات مخفية لحد ما موضعها يستقر: بكرة الشهور بتبدأ من «يناير» وبتنزلق لشهر اليوم،
     وكانت ومضة الرسم دي بتبان فوق كارت التاريخ. */
  const whs = document.querySelectorAll('#pk .wh');
  whs.forEach(w => { w.style.visibility = 'hidden'; });
  const reveal = () => whs.forEach(w => { w.style.visibility = ''; });
  requestAnimationFrame(() => { realignWheels(); requestAnimationFrame(reveal); });
  setTimeout(reveal, 350);
  if (pkOpen) { requestAnimationFrame(realignWheels); setTimeout(realignWheels, 120); setTimeout(realignWheels, 320); }
  /* M1: صف اليوم/السابق/التالي — اليوم بيرجّع التاريخ الحيّ (وبيشيل ?d من الرابط) */
  document.querySelectorAll('.daynav [data-nav]').forEach(b => b.onclick = () => {
    const k = +b.dataset.nav;
    draft = null; pkOpen = false;
    if (!k) { setFromG(today()); return; }
    const g2 = C.dayToG(C.gToDay(cur.y, cur.m, cur.d) + k);
    setFromG({ y: g2.y, m: g2.m, d: g2.d });
  });
  const dayb = $('#daybtn'), pk = $('#pk');
  if (pk && dayb) dayb.onclick = () => {
    pkOpen = !pkOpen;
    draft = pkOpen ? { y: cur.y, m: cur.m, d: cur.d } : null;
    render();                            // إعادة الرسم بتظبّط aria-expanded والبكرات على المسوّدة
    if (pkOpen) { const p2 = $('#pk'); if (p2) p2.scrollIntoView({ block: 'nearest' }); }
  };
  const cbtn = $('#pkcancel'), abtn = $('#pkapply');
  /* M1: القوائم بتكتب في المسوّدة بنفس commitWheel، وبعد الرسم بنرجّع الفوكس لنفس القائمة */
  document.querySelectorAll('#pk select[data-w]').forEach(sel => {
    sel.onchange = () => {
      const k = sel.getAttribute('data-w'), v = +sel.value;
      commitWheel(k, v);
      render();
      const back = document.querySelector('#pk select[data-w="' + k + '"]');
      if (back) back.focus({ preventScroll: true });
    };
  });
  if (cbtn) cbtn.onclick = () => { draft = null; pkOpen = false; render(); };   /* إلغاء: المسوّدة تترمي */
  if (abtn) abtn.onclick = () => {                                              /* تطبيق: تثبيت مرة واحدة */
    const d2 = draft || cur; draft = null; pkOpen = false;
    setFromG({ y: d2.y, m: d2.m, d: d2.d });
  };
  document.querySelectorAll('.sech').forEach(b => b.onclick = () => {
    const sec = b.closest('.sec'), o = b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', o); sec.classList.toggle('closed', !o);
    if (o) viewOpen(() => { b.setAttribute('aria-expanded', 'false'); sec.classList.add('closed'); });
  });
  /* كبسولتا «هدف اليوم» و«عظات»: بيفتحوا الأقسام اللي رؤوسها اتشالت، والمحتوى بيفضل بعرض الشاشة */
  document.querySelectorAll('.pairbtn').forEach(b => b.onclick = () => {
    const src = b.dataset.pair === 'goal' ? document.querySelector('#goalsec .sech')
      : b.dataset.pair === 'refl' ? document.querySelector('.sermbtn.reflbtn')
      : document.querySelector('.sermbtn:not(.reflbtn)');
    if (!src) return;
    src.click();
    b.setAttribute('aria-expanded', src.getAttribute('aria-expanded') === 'true' ? 'true' : 'false');
  });
  document.querySelectorAll('.xbtn').forEach(b => b.onclick = () => {
    const o = b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', o); b.nextElementSibling.classList.toggle('open', o);
    if (o) viewOpen(() => { b.setAttribute('aria-expanded', 'false'); b.nextElementSibling.classList.remove('open'); });
  });
  /* ٢٨ ديسمبر ٢٠٢٦ · قاعدة أبونا: «لو مسكنا تاب زي البولس ما ينفعش يكون جواها تاب تاني.
     كل التابات اللي جواها تاب — الغي التاب الداخلية تبقى كتابة فقط، وعند الضغط عليها
     ندخل لمحتواها». يعني: سطر القراءة مش تاب، والضغط عليه بيفتح نصه في شاشة قراءة
     لوحدها (مش صندوق بينفك تحت السطور)، والرجوع منها خطوة واحدة. */
  bindSerm();
  applySermParam();   /* الرابط المباشر ?serm=N يتطبّق بعد كل رسم، مش مرة واحدة */
}

/* التأملات (٣٤٦ كيلو مضغوط) والعظات (٤ ميجا مضغوط) كانوا بينزلوا قبل أول رسم:
   الصفحة كانت تقعد سكيليتون دقايق على نت ضعيف. بقوا ينزلوا بعد الرسم، وكل واحد يوصل
   بنعيد الرسم في مكانه ونرجّع مكان التمرير زي ما كان. */
let extrasStarted = false;
function loadExtras() {
  if (extrasStarted) return;
  extrasStarted = true;
  const cn = navigator.connection || {};
  const slow = cn.saveData || /(^|-)2g$/.test(cn.effectiveType || '');
  const repaint = () => {
    if (!cur || !D) return;
    const y = window.scrollY || 0;
    render();
    requestAnimationFrame(() => { window.scrollTo(0, y); });
  };
  const get = u => fetch(DB + u).then(r => r.json()).catch(() => null);
  get('data/med.json').then(j => { if (j) { M = j; repaint(); } });
  const g0 = cur || today();
  smLoad(g0).then(j => { if (j) repaint(); else smPaintSerm(g0); }).then(() => { smPre(g0); katAutoSerm(); });
}

/* تسخين الأوفلاين: بيشتغل مع **كل فتح** للتطبيق (ومع كل رجوع للتطبيق من الخلفية)،
   مش عند التثبيت بس — طلب أبونا ١٢ ديسمبر: «التحديثات تنزل بمجرد فتح التطبيق».
   الفتح: فهرس العظات + القراءات + السنكسار + أيام النهاردة ±٢.
   الرجوع من الخلفية: فهرس العظات بس (٧ كيلو) + أي يوم ناقص من النافذة،
   فمفيش نت بيتصرف على الفاضي. كله في الخلفية وبدون أي زرار. */
let warming = false, warmDayKey = '';
function warmOffline(opts) {
  const resume = !!(opts && opts.resume);
  try {
    if (navigator.onLine === false) return;
    if (warming) return;
    const base = today();
    const key = base.y + '-' + String(base.m).padStart(2, '0') + '-' + String(base.d).padStart(2, '0');
    const newDay = key !== warmDayKey;
    const dayKeys = [];
    for (let n = -2; n <= 2; n++) {
      const t = new Date(base.y, base.m - 1, base.d + n);
      dayKeys.push(t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'));
    }
    if (cur) { const ck = cur.y + '-' + String(cur.m).padStart(2, '0') + '-' + String(cur.d).padStart(2, '0'); if (dayKeys.indexOf(ck) < 0) dayKeys.push(ck); }
    const go = async () => {
      try {
        /* واحد ورا التاني مش مع بعض، عشان ما نزحمش الشبكة */
        if (!resume || newDay) {
          /* ٢١ ديسمبر ٢٠٢٦ (قياس Slow 4G): verses.json = ١٫٩٦ م.ب = ٤٧٪ من نقل أول فتحة،
             وكان بينزل في الخمول بعد load مباشرة. بقى ما ينزلش غير لما قسم الآيات يتفتح،
             أو على شبكة سريعة (4g) ووقت خمول، عشان الفتحة الأولى تفضل خفيفة. */
          const _c = navigator.connection || {};
          const _fast = !_c.saveData && (_c.effectiveType === '4g' || _c.effectiveType === '');
          for (const u of (_fast ? ['data/verses.json', 'data/synaxarium.json'] : ['data/synaxarium.json'])) { try { await fetch(DB + u); } catch (_) { } }
          /* سنكسار الشهور: ملفات /saints/ على جذر الموقع — بتتخزن في كاش التطبيق عشان تشتغل أوفلاين */
          for (const f of Object.keys(SAINT_F).map(k => SAINT_F[k])) { try { await cachedJson('/saints/' + f); } catch (_) { } }
        }

/* ===== ١ يناير ٢٠٢٧: تسخين ملفات آيات قراءات اليوم =====
   الأوفلاين كان بيعتمد على verses.json (٨.٥ ميجا) اللي مش بيتنزّل على 3G أصلًا،
   وملفات data/verses/<سفر>.json ما كانتش بتتسخّن غير لو المستخدم فتح القراءة بنفسه. */
const VBOOK_BUDGET = 3 * 1024 * 1024;
const VBOOK_QUEUE = 'kt-vbooks-queue';
function booksOfDay(key) {
  const out = [];
  try {
    if (!D || !D.blocks || !D.days) return out;
    const parts = key.split('-').map(Number);
    const g = { y: parts[0], m: parts[1], d: parts[2] };
    if (!inRange(g)) return out;
    const idx = dayIndex(g);
    if (idx < 0 || idx >= D.days.length) return out;
    const blk = D.blocks[D.days[idx]];
    if (!blk || !blk[2]) return out;
    for (const sec of blk[2]) for (const sub of (sec[1] || [])) for (const rd of (sub[1] || []))
      for (const p of (rd[2] || [])) if (p && p[0] != null && out.indexOf(+p[0]) < 0) out.push(+p[0]);
  } catch (_) { }
  return out;
}
async function warmDayBooks(dayKeys) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  const want = [];
  for (const k of dayKeys) for (const b of booksOfDay(k)) if (want.indexOf(b) < 0) want.push(b);
  if (!want.length) return;
  let queue = [];
  try { queue = JSON.parse(localStorage.getItem(VBOOK_QUEUE) || '[]') || []; } catch (_) { queue = []; }
  const all = want.concat(queue.filter(b => want.indexOf(b) < 0));
  const todo = [];
  for (const b of all) {
    const u = DB + 'data/verses/' + b + '.json';
    let hit = null;
    try { hit = await caches.match(u, { ignoreSearch: true }); } catch (_) { }
    if (hit) continue;
    todo.push({ b: b, u: u });
  }
  if (!todo.length) { try { localStorage.removeItem(VBOOK_QUEUE); } catch (_) { } return; }
  const sized = [];
  for (const t of todo) {
    let n = 0;
    try { const h = await fetch(t.u, { method: 'HEAD', cache: 'no-cache' }); n = +(h.headers.get('Content-Length') || 0); } catch (_) { n = 0; }
    sized.push({ b: t.b, u: t.u, n: n });
  }
  sized.sort((a, b) => a.n - b.n);
  let used = 0; const rest = [];
  for (const s of sized) {
    if (s.n && used + s.n > VBOOK_BUDGET) { rest.push(s.b); continue; }
    used += s.n;
    try { await fetch(s.u); } catch (_) { }
  }
  try { localStorage.setItem(VBOOK_QUEUE, JSON.stringify(rest)); } catch (_) { }
}

        try { await fetch(DB + 'data/sermons/index.json'); } catch (_) { }
        for (const k of dayKeys) {
          const url = DB + 'data/sermons/' + k + '.json';
          if (resume && !newDay) {                       /* رجوع سريع: الناقص بس */
            try { if (await caches.match(url, { ignoreSearch: true })) continue; } catch (_) { }
          }
          try { await fetch(url); } catch (_) { }
        }
        try { await warmDayBooks(dayKeys); } catch (_) { }
        warmDayKey = key;
        /* الأوفلاين الكامل: بعد نافذة اليوم ±٢ ننزّل أيام نافذة السنتين في الخلفية.
           ده اللي كان ناقص: sermAll موجودة من ١٢ ديسمبر بس مفيش حاجة بتنادي عليها،
           فأي يوم بره ±٢ كان بيفتح فاضي أوفلاين (بلاغ أبونا ١٤ ديسمبر). */
        const cn = navigator.connection || {};
        /* ١ يناير ٢٠٢٧: مفيش تحميل كامل تلقائي تاني — مرة واحدة في العمر، وعلى شبكة كويسة وبطارية كفاية */
        const _slow = /(^|-)2g$|(^|-)3g$/.test(cn.effectiveType || '');
        if (await sermAllDone() || cn.saveData || _slow) return;
        let _battOk = true;
        try {
          if (navigator.getBattery) { const b = await navigator.getBattery(); _battOk = !(b && !b.charging && b.level < 0.2); }
        } catch (_) { }
        if (!_battOk) return;
        setTimeout(() => { sermAll(); }, 20000);
      } finally { warming = false; }
    };
    warming = true;
    if (resume) go();
    else if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 4000 });
    else setTimeout(go, 2500);
  } catch (_) { warming = false; }
}
/* الرجوع للتطبيق من الخلفية (آيفون بيعمل resume مش reload) = فتح جديد */
try {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') warmOffline({ resume: true }); });
  window.addEventListener('pageshow', e => { if (e.persisted) warmOffline({ resume: true }); });
} catch (_) { }

/* تنزيل كل العظات في الخلفية (طلب أبونا ١٢ ديسمبر: «كل العظات تنزل مش الرقم الصغير ده»).
   بيمشي يوم ورا يوم بهدوء، بيتخطى اللي متخزن، ولو النت قطع بيقف ويكمّل في الفتحة اللي بعدها
   لأنه بيقرأ الكاش الأول. مفيش أي سؤال ومفيش استثناء saveData — في كل الحالات بينزّل. */
let sermAllBusy = false;
try {
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', function (e) {
    if (e && e.data && e.data.type === 'kt-quota') { flagSet('quotaFail', 1); sermStatus('مساحة الجهاز اتملّت — التحميل وقف.'); }
  });
} catch (_) { }
/* ١ يناير ٢٠٢٧ — التحميل الأوفلاين بقى مرة واحدة في العمر، بحصة تخزين، وبإيقاف عند امتلاء المساحة.
   السبب: كان بينزل ٧٤ ميجا كل فتحة (٧٣١ ملف) من غير أي علامة إنه خلص. */
const SERM_DONE_KEY = 'kt-serm-all-done-v1';
const SERM_MIN_FREE = 250 * 1024 * 1024;
/* العلامة في IndexedDB (بتتكتب على القرص فورًا) — وlocalStorage احتياط */
function idbOpen() { return new Promise(function (res, rej) { try { var r = indexedDB.open('kt-offline', 1); r.onupgradeneeded = function () { try { r.result.createObjectStore('flags'); } catch (_) { } }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; } catch (e) { rej(e); } }); }
function flagGet(k) { return idbOpen().then(function (db) { return new Promise(function (res) { try { var g = db.transaction('flags', 'readonly').objectStore('flags').get(k); g.onsuccess = function () { res(g.result); }; g.onerror = function () { res(null); }; } catch (_) { res(null); } }); }).catch(function () { return null; }); }
function flagSet(k, v) { return idbOpen().then(function (db) { return new Promise(function (res) { try { var tx = db.transaction('flags', 'readwrite'); tx.objectStore('flags').put(v, k); tx.oncomplete = function () { res(true); }; tx.onerror = function () { res(false); }; } catch (_) { res(false); } }); }).catch(function () { return false; }); }
async function sermAllDone() { if (await flagGet('sermAll') === 1) return true; try { return localStorage.getItem(SERM_DONE_KEY) === '1'; } catch (_) { return false; } }
async function sermAllMark() { await flagSet('sermAll', 1); try { localStorage.setItem(SERM_DONE_KEY, '1'); } catch (_) { } }
function sermStatus(msg) {
  try {
    var el = document.getElementById('kt-serm-note');
    if (el) { el.textContent = msg || ''; el.hidden = !msg; }
    if (msg) console.warn('[sermAll] ' + msg);
  } catch (_) { }
}
function sermProgLine() { /* السطر المرئي اتشال بطلب أبونا ١٢ ديسمبر — التنزيل شغال في الخلفية */ }
async function sermAll() {
  if (sermAllBusy || navigator.onLine === false) return;
  if (await sermAllDone()) return;
  if (await flagGet('quotaFail') === 1) { sermStatus('مساحة الجهاز اتملّت قبل كده — التحميل موقوف.'); return; }
  /* الحصة والمساحة قبل أي تنزيل */
  try {
    if (navigator.storage && navigator.storage.persist) { try { await navigator.storage.persist(); } catch (_) { } }
    if (navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      const free = (est.quota || 0) - (est.usage || 0);
      if (free > 0 && free < SERM_MIN_FREE) { sermStatus('مش فاضل مساحة كفاية للتحميل الأوفلاين — محتاج ٢٥٠ ميجا فاضية.'); return; }
    }
  } catch (_) { }
  sermAllBusy = true;
  try {
    const idx = await smIndex();
    if (!idx || !idx.size) return;
    /* نطاق السنتين المتدحرج بس (قاعدة أبونا ١٤ ديسمبر): السنة الحالية + الجاية.
       الأقدم من كده يفضل على المصدر ويتفتح وقت الطلب من الأرشيف. */
    const Y = new Date().getFullYear();
    /* توسيع النطاق لـ٣ سنين (قرار ١٧ ديسمبر ٢٠٢٦): السنة الحالية + اللي بعدها + اللي بعدها،
       عشان أبونا يفتح أي يوم بيبنيه دلوقتي (٢٠٢٨) من الموبايل من غير نت. الحجم ~٦٠ ميجا. */
    const keys = [...idx.keys()].sort().filter(k => { const y = +String(k).slice(0, 4); return y === Y || y === Y + 1 || y === Y + 2; });
    const has = async k => { try { return !!(await caches.match(DB + 'data/sermons/' + k + '.json', { ignoreSearch: true })); } catch (_) { return false; } };
    let done = 0, broke = false;
    for (const k of keys) if (await has(k)) done++;
    sermProgLine(done, keys.length);
    for (const k of keys) {
      if (navigator.onLine === false) { broke = true; break; }
      if (await has(k)) continue;
      try {
        const r = await fetch(DB + 'data/sermons/' + k + '.json');
        if (!r || !r.ok) { broke = true; break; }
      } catch (e) {
        if (e && (e.name === 'QuotaExceededError' || /quota/i.test(String(e)))) {
          sermStatus('مساحة الجهاز اتملّت — التحميل وقف وهيكمّل لما تفضى مساحة.');
        }
        broke = true; break;
      }
      done++; sermProgLine(done, keys.length);
      await new Promise(r => setTimeout(r, 100));          /* دفعات صغيرة: ما نزحمش الشبكة ولا الواجهة */
    }
    /* ١ يناير ٢٠٢٧: العلامة مش على عدد الـfetch — على قراءة الكاش الفعلية.
       الـfetch بيرجع ٢٠٠ حتى لو الـSW فشل في التخزين (حصة/خطأ)، فالعدّاد لوحده بيكذب. */
    let missing = 0;
    for (const k of keys) { if (!(await has(k))) missing++; }
    if (!broke && missing === 0 && keys.length) { await sermAllMark(); sermStatus(''); }
    else sermStatus('التحميل ناقص ' + missing + ' ملف من ' + keys.length + ' — هيكمّل في الفتحة الجاية.');
  } catch (_) { } finally { sermAllBusy = false; }
}

/* بيانات الأيام لازم تفتح في كل الحالات.
   عطل ١٨ ديسمبر ٢٠٢٦: الشاشة قعدت على السكلتون والكونسول بيقول days.json unavailable —
   المحاولة كانت واحدة بمهلة ٨ ثواني، ولو فشلت مفيش بديل ولا رسالة، فالتطبيق يبان ميت.
   دلوقتي: الكاش الصالح يرسم فورًا، والشبكة محاولتين بمهلة ١٢ ثانية بينهم مراجعة كاش،
   وبعدها كارت «حاول تاني» — من غير أي مسح لكاش الجهاز. */
function daysOk(j) { return !!(j && j.days && j.days.length && j.start && j.end); }

async function daysFromCache(url) {
  try {
    const h = await caches.match(url, { ignoreSearch: true });
    if (!h) return null;
    const j = await h.json();
    return daysOk(j) ? j : null;
  } catch (_) { return null; }
}

async function bootDays() {
  const url = DB + 'data/days.json';
  const hit = await daysFromCache(url);
  if (hit) {
    /* الفتح من الكاش فورًا (أوفلاين أو نت بطيء)، وتحديثه في الخلفية بهدوء */
    if (navigator.onLine !== false) { try { fetch(url, { cache: 'no-cache', priority: 'high' }).catch(() => { }); } catch (_) { } }
    return hit;
  }
  if (navigator.onLine !== false) {
    for (let i = 0; i < 2; i++) {
      try {
        const r = await Promise.race([fetch(url, { cache: 'no-cache', priority: 'high' }), new Promise(res => setTimeout(() => res(null), 12000))]);
        if (r && r.ok) { const j = await r.json(); if (daysOk(j)) return j; }
      } catch (_) { }
      const late = await daysFromCache(url);      /* محاولة سابقة ممكن تكون وصلت للكاش */
      if (late) return late;
      if (i === 0) await new Promise(res => setTimeout(res, 800));
    }
  }
  const last = await daysFromCache(url);
  if (last) return last;
  throw new Error('days.json unavailable');
}

/* حالة تحميل حقيقية بدل سكلتون فاضي: ليها اسم ونص، فالواجهة مش بتبان ميتة،
   وboot-guard مايعتبرهاش «مفيش محتوى» فيمسح الكاش ويعمل ريلود ورا ضهرنا. */
function bootLoading() {
  const box = $('#app');
  if (!box) return;
  box.innerHTML = '<div class="wrap col" data-boot-skel="1" style="padding-top:90px">'
    + '<div style="text-align:center;font-weight:700;font-size:1.05rem;margin-bottom:10px">عظات يومية</div>'
    + '<div class="sk"></div><div class="sk"></div><div class="sk"></div>'
    + '<p class="bsk-note" style="text-align:center;font-size:.9rem;line-height:1.9;margin:14px 0 0">بيحمّل بيانات اليوم…</p></div>';
}

/* كارت فشل التحميل: رسالة عربي وزرار محاولة، من غير أي مسح للكاش. */
let bootTries = 0;
function bootFail() {
  const box = $('#app');
  if (!box) return;
  box.innerHTML = '<div class="wrap col" style="padding:64px 18px;text-align:center">'
    + '<div style="font-weight:700;font-size:1.05rem;margin-bottom:10px">التطبيق محتاج يحمّل بياناته</div>'
    + '<p style="color:#6b5d4d;line-height:1.9;margin:0 0 18px">الشبكة بطيئة الآن. اضغط «حاول مرة أخرى» — اللي محفوظ على الجهاز مش هيتأثر.</p>'
    + '<button id="kat-retry" type="button" style="font:inherit;font-weight:700;padding:12px 28px;border:0;border-radius:12px;background:#0e3440;color:#fff">حاول تاني</button></div>';
  const b = document.getElementById('kat-retry');
  if (b) b.onclick = () => { b.disabled = true; b.textContent = 'بيحاول…'; init(); };
}

async function init() {
  bootTries++;
  bootLoading();
  try { D = await bootDays(); } catch (_) { bootFail(); return; }
  MIN = +String(D.start).slice(0, 4); MAX = +String(D.end).slice(0, 4);   // السنوات اللي فيها قراءات فعلاً، من البيانات نفسها
  { const c0 = C.gregorianToCoptic(MIN, 1, 1), c1 = C.gregorianToCoptic(MAX, 12, 31);
    if (c0) CY0 = c0.y; if (c1) CY1 = c1.y; }
  const q = new URLSearchParams(location.search).get('d');
  cur = q && /^\d{4}-\d{2}-\d{2}$/.test(q) && C.validG(...q.split('-').map(Number)) ? (([y, m, d]) => ({ y, m, d }))(q.split('-').map(Number)) : today();
  syncURL(cur);                            /* تاريخ صالح في الرابط بيكسب الساعة، والتاريخ الغلط بيتشال من الرابط */
  render();
  loadExtras();                            /* التأملات والعظات بعد أول رسم، مش قبله */
  warmOffline();                           /* تسخين ملفات القراءات والسنكسار بهدوء بعد الفتح */
  /* ١ يناير ٢٠٢٧: اتشال — كان بينزّل ٧٤ ميجا كل فتحة بلا أي شرط. التحميل بقى من warmOffline بشرطه + علامة مرة واحدة. */
  fitDayBtn();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitDayBtn);
  const sq = new URLSearchParams(location.search).get('serm');       // رابط مباشر لعظة: ?serm=3
  applySermParam();
if ('serviceWorker' in navigator) {
    var swBase = (window.LITE && window.LITE.base) ? window.LITE.base : '';
    /* نسخة جديدة خدت المكان (skipWaiting + clients.claim في sw.js): تحديث واحد للصفحة
       عشان أبونا يشوف الشكل الجديد من غير ما يمسح أي حاجة بإيده. */
    var hadCtl = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadCtl || window.__swReloaded) return;
      window.__swReloaded = 1;
      location.reload();
    });
    navigator.serviceWorker.register(swBase + 'sw.js', { updateViaCache: 'none' }).then(function (r) {
      try { r.update(); } catch (e) { }
      if (r.waiting) { try { r.waiting.postMessage('skip'); } catch (e) { } }
      r.addEventListener('updatefound', function () {
        var nw = r.installing;
        if (!nw) return;
        nw.addEventListener('statechange', function () {
          if (nw.state === 'installed') { try { nw.postMessage('skip'); } catch (e) { } }
        });
      });
      return r;
    }).catch(() => {});
  }
}
init();
})();

/* زر «أعلى» للصفحات الطويلة — يظهر بعد التمرير ويرجع لأول الصفحة */
(function () {
  var b = document.createElement('button');
  b.type = 'button'; b.className = 'totop'; b.id = 'toTop';
  b.setAttribute('aria-label', 'العودة إلى أعلى الصفحة');
  /* ٢١/١٢/٢٠٢٦ (أبونا): السهم النصي «↑» كان بيبان زي الرقم «١» في مربع أبيض.
     بقى SVG واضح في دايرة بلون الهوية، والكلمة «أعلى» تفضل للشاشات العريضة. */
  b.innerHTML = '<span class="tarr" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="M6 11l6-6 6 6"/></svg></span><span class="ttl">\u0623\u0639\u0644\u0649</span>';
  b.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
  function upd() { b.classList.toggle('on', (window.scrollY || window.pageYOffset || 0) > 480); }
  function mount() { if (!document.body.contains(b)) document.body.appendChild(b); upd(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  addEventListener('scroll', upd, { passive: true });
})();

function closeAa() { const p = document.getElementById('aap'); if (p) p.classList.remove('on'); const a = document.getElementById('aa'); if (a) a.setAttribute('aria-expanded', 'false'); }

/* ===== قاعدة الشواهد (RULE.md) على الصفحة الحيّة =====
   الشاهد: أرقام عربي-هندي + مسافة بعد النقطتين بس «ف: آية» + ترتيب RTL طبيعي بلا أي override.
   كل مقطع لاتيني جوه نص عربي بيتعزل LRI…PDI، والتحويل idempotent وبيتابع characterData كمان.
   الأرقام اللي مش شواهد (سنين، أعداد، تواريخ، أرقام صفحات) بتفضل إنجليزي زي ما هي. */
(function () {
  'use strict';
  var LRI = '\u2066', PDI = '\u2069';
  var CTRL = /[\u202A-\u202E\u2066-\u2069]/g;
  var ARD = '٠١٢٣٤٥٦٧٨٩';
  /* ١٩ ديسمبر ٢٠٢٦ (قرار أبونا ٨ المعدّل): كل الأرقام إنجليزي — الشواهد كمان. قاعدة RULE.md القديمة (عربي-هندي للشواهد) اتلغت. */
  var toAR = function (s) { return s; };
  /* أسماء وأختصارات الأسفار اللي بييجي قبلها رقم جزء لاتيني («1 بط» · «2كو») */
  var BOOKS = ['تكوين','خروج','لاويين','عدد','تثنية','يشوع','قضاة','راعوث','صموئيل','ملوك','أخبار','عزرا','نحميا','أستير','أيوب','مزامير','مزمور','أمثال','جامعة','نشيد','أشعياء','إرميا','مراثي','حزقيال','دانيال','هوشع','يوئيل','عاموس','عوبديا','يونان','ميخا','ناحوم','حبقوق','صفنيا','حجي','زكريا','ملاخي','متى','مرقس','لوقا','يوحنا','أعمال','رومية','كورنثوس','غلاطية','أفسس','فيلبي','كولوسي','تسالونيكي','تيموثاوس','تيطس','فليمون','عبرانيين','يعقوب','بطرس','يهوذا','رؤيا',
    'مت','مر','لو','يو','أع','اع','رو','كو','غل','أف','اف','في','تس','تي','عب','يع','بط','رؤ','تك','خر','لا','عد','تث','يش','قض','را','صم','مل','أخ','عز','نح','أس','أي','أى','مز','أم','جا','نش','إش','إر','حز','دا','هو','عا','يون','مي','نا','حب','صف','حج','زك','ملا','كو','أف'];
  var reEsc = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
  var BOOK_ALT = BOOKS.slice().sort(function (a, b) { return b.length - a.length; }).map(reEsc).join('|');
  /* شاهد: «ف:آية» + مدى/قائمة، ومدى بين إصحاحين «8:19-9:24» */
  var REF = /[0-9٠-٩]{1,3}[\s ]*[:：][\s ]*[0-9٠-٩]{1,3}(?:[\s ]*[-–][\s ]*[0-9٠-٩]{1,3}[\s ]*[:：][\s ]*[0-9٠-٩]{1,3}|[\s ]*[-–,،؛;][\s ]*[0-9٠-٩]{1,3}(?:[\s ]*[:：][\s ]*[0-9٠-٩]{1,3})?|[\s ]*(?:ل|و|إلى|إلي|الي)[\s ]*[0-9٠-٩]{1,3})*/g;
  /* رقم جزء لاتيني قبل اسم سفر معروف + شاهد (بقى عربي بعد الخطوة الأولى) */
  var PART = new RegExp('(^|[^0-9\u0660-\u0669])' + '([1-3])' + '([\\s\u00A0]*)' + '(' + BOOK_ALT + ')' + '([\\s\u00A0]*[\u0660-\u0669]{1,3}[\\s\u00A0]*:)', 'g');
  var LAT = /[A-Za-z][A-Za-z0-9 '"()\[\]=.,:_\-\/&%+@~]*/g;

  function trimRun(s) {                       // بنشيل الفراغ وعلامات الترقيم اللي في آخر المقطع اللاتيني
    var t = s.replace(/[\s,;:.=+&%\-_]+$/, '');
    for (var i = 0; i < 6 && /[)\]"]$/.test(t); i++) {
      var o = (t.match(/[(\[]/g) || []).length, c = (t.match(/[)\]]/g) || []).length;
      if (c > o) t = t.slice(0, -1).replace(/[\s,;:.=+&%\-_]+$/, ''); else break;
    }
    return t;
  }
  function fixRefs(seg) {                     // نص عربي (خارج المقاطع اللاتينية)
    seg = seg.replace(REF, function (m) {
      return toAR(m.replace(/[\s\u00A0]*[:\uFF1A][\s\u00A0]*/g, ': ')
        .replace(/[\s\u00A0]*([-–])[\s\u00A0]*/g, '$1')
        .replace(/[\s\u00A0]+/g, ' '));
    });
    seg = seg.replace(PART, function (m, pre, d, sp, bk, tail) { return pre + toAR(d) + ' ' + bk + tail; });
    /* «يوحنا 16: العدد 33» — أرقام الشاهد عربي والكلام زي ما هو بالحرف (قرار أبونا ١٦ ديسمبر) */
    seg = seg.replace(/[0-9]{1,3}[\s ]*[:：][\s ]*(?:العدد|الأعداد)[\s ]*[0-9]{1,3}(?:[\s ]*(?:إلى|إلي|و|،)[\s ]*[0-9]{1,3})*/g, function (m) { return toAR(m); });
    /* رقم جزء الكتاب قبل اسم سفر («تفسير 2كورنثوس» ← «تفسير ٢ كورنثوس») */
    seg = seg.replace(new RegExp('(^|[^0-9٠-٩])([1-3])[\s ]*(' + BOOK_ALT + ')', 'g'),
      function (m, pre, d, bk) { return pre + toAR(d) + ' ' + bk; });
    return seg;
  }
  function vrefText(s) {
    var t = String(s).replace(CTRL, '');      // بنشيل أي عزل قديم الأول عشان التحويل يبقى idempotent
    var out = '', last = 0, m;
    LAT.lastIndex = 0;
    while ((m = LAT.exec(t))) {
      var run = trimRun(m[0]);
      if (!run) { continue; }
      if (m.index > last) out += fixRefs(t.slice(last, m.index));
      out += LRI + run + PDI;
      last = m.index + run.length;
      LAT.lastIndex = last;
    }
    out += fixRefs(t.slice(last));
    return out;
  }
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, OPTION: 1, TITLE: 1, NOSCRIPT: 1 };
  /* جزء أرقام الشاهد بس هو اللي عليه nowrap؛ اسم السفر يفضل نص عادي ينفع يتلف لوحده */
  function wrapNums(node, text) {
    var frag = document.createDocumentFragment(), last = 0, m, any = false;
    REF.lastIndex = 0;
    while ((m = REF.exec(text))) {
      if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
      var bits = m[0].split(/\s*،\s*/);
      for (var bi = 0; bi < bits.length; bi++) {
        if (!bits[bi]) continue;
        if (bi) frag.appendChild(document.createTextNode(' '));
        var sp = document.createElement('span');
        sp.className = 'vnum';
        sp.textContent = '\u2066' + bits[bi] + '\u2069' + (bi < bits.length - 1 ? '،' : '');
        frag.appendChild(sp);
      }
      last = m.index + m[0].length;
      any = true;
    }
    REF.lastIndex = 0;
    if (!any) return;
    if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
    node.parentNode.replaceChild(frag, node);
  }
  function vrefNode(node) {
    var s = node.nodeValue;
    if (!s || !/[0-9\u0660-\u0669\u2066\u2069]/.test(s)) return;
    var t = vrefText(s);
    var p = node.parentNode;
    if (p && p.className === 'vnum') {          /* نصوص الشاهد: العزل يتعاد بعد ما CTRL بيتشال، والفاصل يفضل بره */
      var raw = String(t).replace(CTRL, '');
      var mm = raw.match(/^([\s\S]*?)([\s،,؛;]*)$/);
      var core = mm ? mm[1].replace(/^\s+|\s+$/g, '') : raw;
      var tail = mm ? mm[2] : '';
      var v = core ? LRI + core + PDI + tail : raw;
      if (node.nodeValue !== v) node.nodeValue = v;
      return;
    }
    if (t !== s) node.nodeValue = t;
    REF.lastIndex = 0;
    var has = REF.test(t);
    REF.lastIndex = 0;
    if (has && p) wrapNums(node, t);
  }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { vrefNode(root); return; }
    if (root.nodeType !== 1) return;
    if (SKIP[root.nodeName]) return;
    var tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        var p = n.parentNode;
        if (!p || SKIP[p.nodeName]) return NodeFilter.FILTER_REJECT;
        return /[0-9\u0660-\u0669\u2066\u2069]/.test(n.nodeValue || '') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    var n; while ((n = tw.nextNode())) vrefNode(n);
  }
  var pending = [], raf = 0, applying = false;
  function queue(n) { if (!n) return; pending.push(n); if (!raf) raf = requestAnimationFrame(flush); }
  function flush() {
    raf = 0;
    var list = pending; pending = [];
    applying = true;
    for (var i = 0; i < list.length; i++) { try { walk(list[i]); } catch (e) { } }
    applying = false;
  }
  function boot() {
    walk(document.body);
    try {
      new MutationObserver(function (muts) {
        if (applying) return;
        for (var i = 0; i < muts.length; i++) {
          var mu = muts[i];
          if (mu.type === 'characterData') queue(mu.target);
          else for (var j = 0; j < mu.addedNodes.length; j++) queue(mu.addedNodes[j]);
        }
      }).observe(document.body, { childList: true, subtree: true, characterData: true });
    } catch (e) { }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.__vrefText = vrefText;               // للتأكد الآلي في الفحوص
})();

/* ── التشكيل ── أي عنصر نصه فيه حركات بيتحط عليه .voc فيتعرض بخط BCX Naskh
   (Amiri بيرسم التشكيل مفصول عن الحروف، فالنص المشكّل بيطلع متفرتك) */
(function () {
  'use strict';
  var MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08E1\u08E3-\u08FF]/;
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, OPTION: 1, TITLE: 1, NOSCRIPT: 1 };
  function mark(el) {
    if (!el || el.nodeType !== 1 || SKIP[el.nodeName]) return;
    if (el.classList.contains('voc')) return;
    for (var n = el.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 3 && MARKS.test(n.nodeValue || '')) { el.classList.add('voc'); return; }
    }
  }
  function scan(root) {
    if (!root) return;
    if (root.nodeType === 3) { mark(root.parentNode); return; }
    if (root.nodeType !== 1) return;
    mark(root);
    var all = root.querySelectorAll('*');
    for (var i = 0; i < all.length; i++) mark(all[i]);
  }
  var pending = [], raf = 0, applying = false;
  function queue(n) { if (!n) return; pending.push(n); if (!raf) raf = requestAnimationFrame(flush); }
  function flush() {
    raf = 0;
    var list = pending; pending = [];
    applying = true;
    for (var i = 0; i < list.length; i++) { try { scan(list[i]); } catch (e) { } }
    applying = false;
  }
  function boot() {
    scan(document.body);
    try {
      new MutationObserver(function (muts) {
        if (applying) return;
        for (var i = 0; i < muts.length; i++) {
          var mu = muts[i];
          if (mu.type === 'characterData') queue(mu.target.parentNode || mu.target);
          else for (var j = 0; j < mu.addedNodes.length; j++) queue(mu.addedNodes[j]);
        }
      }).observe(document.body, { childList: true, subtree: true, characterData: true });
    } catch (e) { }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.__vocMark = scan;                    // للتأكد الآلي في الفحوص
})();

/* ===== رجوع خطوة واحدة جوه التطبيق (طلب أبونا ١٩ ديسمبر ٢٠٢٦) =====
   كان زر «رجوع» رايح على بيت أبويا على طول: الواحد يقرا عظة أو يفتح سنكسار،
   يدوس رجوع، يطلع برة التطبيق ويضيّع اليوم اللي هو فيه، وما فيش أي خطوة جوه.
   دلوقتي الزر بيقفل آخر حاجة اتفتحت الأول — عظة ← صندوق العظات ← قراءة/سنكسار
   ← تأمل/هدف — وبعد ما صفحة اليوم ترجع زي ما هي، بيسيب الرابط يروح بيت أبويا. */
(function () {
  'use strict';
  var SEL = '#backPill, .appbar-back';
  function shown(el) { return !!(el && !el.hidden && el.getClientRects().length); }
  function to(el) { if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { } } }

  function step() {
    /* ١) عظة مفتوحة جوه صندوق العظات: نقفلها ونرجّع لكارت العظة اللي كانت مفتوحة */
    var panels = [].filter.call(document.querySelectorAll('.sermpanel'), shown);
    var panel = panels[panels.length - 1];
    if (panel) {
      var box = panel.closest('.sermbox'), i = panel.dataset.i || '';
      var card = box && (box.querySelector('.sermcard[data-i="' + i + '"]') || box.querySelector('.selcard[data-i="' + i + '"]'));
      panel.hidden = true; panel.innerHTML = '';
      to(card || box);
      return true;
    }
    /* ٢) قراءة أو سنكسار مفتوح — وبنشوف الكارت اتقفل فعلًا قبل ما نعتبره خطوة */
    var rd = document.querySelector('.rd.open');
    if (rd) {
      var rb = rd.querySelector('button');
      if (rb) { rb.click(); if (!rd.classList.contains('open')) { to(rd); return true; } }
    }
    /* ٣) صندوق العظات نفسه (أو التأمل) */
    var sb = document.querySelector('.sermbox.open');
    if (sb) {
      var sbtn = sb.previousElementSibling;
      if (sbtn && sbtn.classList.contains('sermbtn')) {
        sbtn.click();
        if (!sb.classList.contains('open')) { to(sbtn); return true; }
      }
    }
    /* ٤) «نقاط للتأمل» أو صندوق المصدر */
    var xb = document.querySelector('.xbtn[aria-expanded="true"]');
    if (xb) { xb.click(); if (xb.getAttribute('aria-expanded') !== 'true') { to(xb); return true; } }
    /* ٥) قسم فتحه هو بنفسه (القراءات مفتوحة أصلًا، فمش بنقفلها) */
    var sec = document.querySelector('.sec:not(.reading):not(.closed) > .sech[aria-expanded="true"]');
    if (sec) { sec.click(); if (sec.getAttribute('aria-expanded') !== 'true') { to(sec); return true; } }
    return false;
  }

  /* على window وفي مرحلة الالتقاط: بيمسك الضغطة قبل سكربت التنقّل القديم،
     وإلا كان history.back() بياخدها ويطلع لصفحة تانية. */
  window.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var t = e.target && e.target.closest ? e.target.closest(SEL) : null;
    if (!t) return;
    if (!step()) return;                 /* مفيش حاجة مفتوحة: الرابط يروح بيت أبويا زي الأصل */
    e.preventDefault();                  /* بنمنع التنقّل، وبنسيب باقي المستمعين يشوفوا إنه اتمنع */
  }, true);
})();

/* ==== kat-orbs: الفاب العائم + دواير «المزيد» + بكرات الحجم والتباعد (١٢٣) ==== */


/* ══════════════════════════════════════════════════════════════════════════════
   ٢٧ ديسمبر ٢٠٢٦ (توجيه أبونا): زر «المزيد» العائم + ستارة الدواير صف واحد
   + بكرة حجم الخط والتباعد (خطوة ٥٪ و٠٫١) — نفس شكل بدع وهرطقات وإصحاح بالحرف.
   مفيش أي لمس للبار العلوي ولا لزرار «أعلى» ولا للنصوص.
   ══════════════════════════════════════════════════════════════════════════════ */
(function () {
  if (window.__ktOrbs) return;
  window.__ktOrbs = 1;

  var ZB = 1.296;                       /* نفس ZBASE في app.js: النسبة المعروضة = kat-z / ZB */
  var ZMIN = 0.756, ZMAX = 1.62;        /* نفس مدى app.js */
  var PSTEP = 5, LMIN = 1, LMAX = 2.2, LSTEP = 0.1;
  var PMIN = Math.ceil(ZMIN / ZB * 100 / PSTEP) * PSTEP;   /* ٦٠٪ */
  var PMAX = Math.floor(ZMAX / ZB * 100 / PSTEP) * PSTEP;  /* ١٢٥٪ */
  /* تخزين مستقل عن نطاق app.js — نفس المفاتيح بالحرف */
  var LS = {
    get: function (k, f) { try { var v = localStorage.getItem(k); return v == null ? f : v; } catch (e) { return f; } },
    set: function (k, v) { try { localStorage.setItem(k, String(v)); } catch (e) { } }
  };
  function syncPct() {
    var t = Math.round(+LS.get('kat-z', String(ZB)) / ZB * 100) + '%';
    ['zval', 'zp2'].forEach(function (id) { var e = document.getElementById(id); if (e) e.textContent = t; });
  }
  /* بار التطبيق فيه بكرة نسبة مشتركة — نحرّكها لنفس الرقم بدل ما تفضل على القديم */
  function syncBar(z) {
    var pct = Math.round(z / ZB * 100);
    var ws = document.querySelectorAll('.whl[data-whl="fs"]');
    for (var i = 0; i < ws.length; i++) {
      if (fab && fab.contains(ws[i])) continue;
      if (typeof ws[i].__bawSet === 'function') ws[i].__bawSet(pct);
      else ws[i].setAttribute('aria-valuenow', String(pct));
    }
  }
  function indexHref() { try { return (INDEX || 'index.html'); } catch (e) { return 'index.html'; } }
  var SVG = function (d) {
    return '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  };
  var IC = {
    fs: '<path d="M4 19 9.5 5h1.6L16.6 19"/><path d="M6.3 14.4h8"/>',
    lh: '<path d="M9 5.5h12M9 12h12M9 18.5h12"/><path d="M4 7v10"/><path d="M1.8 9 4 6.8 6.2 9"/><path d="M1.8 15 4 17.2 6.2 15"/>',
    moon: '<path d="M20.5 13.2A8.5 8.5 0 1 1 10.8 3.5a6.8 6.8 0 0 0 9.7 9.7Z"/>',
    up: '<path d="M12 19V5"/><path d="M5.5 11.5 12 5l6.5 6.5"/>',
    today: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M8 3v4M16 3v4M3.5 10.5h17"/>',
    index: '<path d="M4 6h16M4 12h16M4 18h10"/>',
    print: '<path d="M6.5 9V3.8h11V9"/><path d="M6.5 17.5H4.2A1.7 1.7 0 0 1 2.5 15.8v-4.6A1.7 1.7 0 0 1 4.2 9.5h15.6a1.7 1.7 0 0 1 1.7 1.7v4.6a1.7 1.7 0 0 1-1.7 1.7h-2.3"/><path d="M6.5 14h11v6.2h-11z"/>'
  };

  /* ── القيم ── */
  function getP() {
    var z = +LS.get('kat-z', String(ZB));
    if (!isFinite(z) || !z) z = ZB;
    return Math.max(PMIN, Math.min(PMAX, Math.round(z / ZB * 100)));
  }
  function setP(p) {
    p = Math.max(PMIN, Math.min(PMAX, Math.round(p)));
    var z = Math.min(ZMAX, Math.max(ZMIN, +(p / 100 * ZB).toFixed(4)));
    LS.set('kat-z', z);
    document.documentElement.style.setProperty('--z', z);
    syncPct();
    syncBar(z);
    paintPop();
  }
  function getL() {
    var v = +LS.get('kat-lh', '1.4');
    if (!isFinite(v)) v = 1.4;
    return Math.max(LMIN, Math.min(LMAX, Math.round(v * 10) / 10));
  }
  function setL(v) {
    v = Math.round(Math.max(LMIN, Math.min(LMAX, v)) * 10) / 10;
    LS.set('kat-lh', v);
    document.documentElement.style.setProperty('--lh', String(v));
    document.documentElement.style.setProperty('--v7-lh', String(v));
    try { if (window.BAWWhl) BAWWhl.realign(); } catch (e) { }
    paintPop();
  }

  /* ── البكرة ── */
  var SPEC = { fs: { min: PMIN, max: PMAX, step: PSTEP, suf: '%' }, lh: { min: LMIN, max: LMAX, step: LSTEP, suf: '' } };
  function num(kind, v) { return kind === 'lh' ? (Math.round(v * 10) / 10).toFixed(1) : String(Math.round(v)); }
  function idxOf(kind, v) {
    var sp = SPEC[kind], n = Math.round((sp.max - sp.min) / sp.step);
    var i = Math.round((Number(v) - sp.min) / sp.step);
    return Math.max(0, Math.min(n, isFinite(i) ? i : 0));
  }
  function at(kind, i) {
    var sp = SPEC[kind];
    return kind === 'lh' ? Math.round((sp.min + i * sp.step) * 10) / 10 : sp.min + i * sp.step;
  }
  function wheelHTML(kind, val) {
    var sp = SPEC[kind], h = '';
    for (var i = 0; sp.min + i * sp.step <= sp.max + 1e-9; i++) {
      var v = at(kind, i);
      h += '<span data-v="' + v + '">' + num(kind, v) + sp.suf + '</span>';
    }
    return '<div class="kt-whl" data-whl="' + kind + '" role="spinbutton" tabindex="0"' +
      ' aria-valuemin="' + sp.min + '" aria-valuemax="' + sp.max + '" aria-valuenow="' + at(kind, idxOf(kind, val)) + '"' +
      ' aria-label="' + (kind === 'fs' ? 'حجم الخط' : 'التباعد') + '" style="visibility:hidden">' +
      '<div class="kt-whl-in">' + h + '</div></div>';
  }
  function wheelSet(w, val) {
    if (!w || !w.isConnected) return;
    var kind = w.getAttribute('data-whl'), sp = SPEC[kind], rows = w.querySelectorAll('.kt-whl-in > span');
    if (!sp || !rows.length) return;
    var n = Number(val);
    if (!isFinite(n)) return;
    if (n < sp.min - 1e-9 || n > sp.max + 1e-9) return;
    var i = idxOf(kind, n);
    w.__i = i;
    w.setAttribute('aria-valuenow', String(at(kind, i)));
    for (var k = 0; k < rows.length; k++) rows[k].classList.toggle('on', k === i);
    w.__prog = (w.__prog || 0) + 1;
    w.scrollTop = i * rows[0].offsetHeight;
    w.__prog--;
    w.__userTs = -1e9;
    w.style.visibility = 'visible';
  }
  function wheelWire(w, onChange) {
    if (!w || w.__wired) return;
    w.__wired = 1;
    var kind = w.getAttribute('data-whl');
    var rows = function () { return w.querySelectorAll('.kt-whl-in > span'); };
    var rowH = function () { var a = rows(); return a.length ? a[0].offsetHeight : 0; };
    var startSt = null, startIdx = -1, lastSt = null, lastUser = null, tmr = null;
    w.__userTs = -1e9;
    ['pointerdown', 'touchstart', 'mousedown', 'wheel', 'keydown'].forEach(function (ev) {
      try {
        w.addEventListener(ev, function () {
          w.__userTs = performance.now();
          startSt = w.scrollTop;
          startIdx = (w.__i != null) ? w.__i : idxOf(kind, w.getAttribute('aria-valuenow'));
          lastSt = w.scrollTop; lastUser = w.scrollTop;
        }, { passive: true });
      } catch (e) { }
    });
    w.addEventListener('scroll', function () {
      if (w.__prog > 0) return;
      if (startSt === null) { wheelSet(w, w.getAttribute('aria-valuenow')); return; }
      if (w.__userTs < 0 || performance.now() - w.__userTs > 2000) {
        startSt = null; startIdx = -1; lastSt = null; lastUser = null;
        wheelSet(w, w.getAttribute('aria-valuenow'));
        return;
      }
      w.__userTs = performance.now();
      var h = rowH();
      if (h && lastSt !== null && Math.abs(w.scrollTop - lastSt) > 5 * h) { startSt = w.scrollTop; lastUser = w.scrollTop; }
      else lastUser = w.scrollTop;
      lastSt = w.scrollTop;
      if (tmr) clearTimeout(tmr);
      tmr = setTimeout(function () {
        var h2 = rowH(), a = rows();
        if (!h2 || !a.length) return;
        var cur = (lastUser !== null) ? lastUser : w.scrollTop;
        var i = (startSt !== null && startIdx >= 0) ? startIdx + Math.round((cur - startSt) / h2) : Math.round(cur / h2);
        i = Math.max(0, Math.min(a.length - 1, i));
        startSt = null; startIdx = -1; lastUser = null;
        var v = at(kind, i);
        wheelSet(w, v);
        onChange(kind, v);
      }, 110);
    }, { passive: true });
    wheelSet(w, w.getAttribute('aria-valuenow'));
    requestAnimationFrame(function () { wheelSet(w, w.getAttribute('aria-valuenow')); });
    setTimeout(function () { wheelSet(w, w.getAttribute('aria-valuenow')); }, 250);
  }

  /* ── CSS ── */
  function ensureCSS() {
    var s = document.getElementById('kt-orbs-css');
    if (s && s.getAttribute('data-v') === '5') return;
    if (!s) { s = document.createElement('style'); s.id = 'kt-orbs-css'; (document.head || document.documentElement).appendChild(s); }
    var CARD = 'var(--card,#FFFDF7)', GOLD = 'var(--gold,#C8A24A)', ACC = 'var(--acc,#6E1A24)', BG = 'var(--bg,#FFFDF7)';
    s.textContent = [
      '.kt-fab{position:fixed;z-index:9999;left:10px;bottom:calc(10px + env(safe-area-inset-bottom,0px));width:52px;height:52px;pointer-events:none}',
      '.kt-orbs,.kt-c,.kt-pop,.kt-pop *{pointer-events:auto}',
      '.kt-fab[hidden]{display:none!important}',
      '.kt-f{pointer-events:auto;width:52px;height:52px;border-radius:50%;display:grid;place-items:center;font-family:inherit;font-size:23px;line-height:1;color:#f7efe1;background:#6E1A24;border:1px solid #C8A24A;box-shadow:0 12px 26px -14px rgba(110,26,36,.6),0 2px 6px rgba(110,26,36,.07);transition:transform .22s ease;-webkit-tap-highlight-color:transparent}',
      '.kt-fab.open .kt-f{transform:rotate(45deg)}',
      '.kt-scrim{position:fixed;z-index:9998;inset:0;padding:0;margin:0;border:0;background:transparent;-webkit-tap-highlight-color:transparent}',
      '.kt-scrim[hidden]{display:none!important}',
      '.kt-orbs{position:absolute;left:0;bottom:60px;display:grid;grid-auto-flow:column;grid-template-rows:auto;gap:7px 9px;padding:9px 8px 14px;border-radius:20px;background:' + CARD + ';border:1px solid ' + GOLD + ';box-shadow:0 14px 34px -18px rgba(110,26,36,.5);width:max-content;max-width:calc(100vw - 24px);box-sizing:border-box}',
      '.kt-orbs[hidden]{display:none!important}',
      '.kt-c{position:relative;display:flex;flex-direction:column;align-items:center;gap:5px;padding:0;margin:0;width:auto;min-width:0;background:none;border:0;font-family:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}',
      '.kt-orb{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;padding:0;margin:0;font-family:inherit;font-size:17px;font-weight:700;line-height:1;color:' + ACC + ';background:' + BG + ';border:1px solid ' + GOLD + ';box-shadow:0 6px 14px -12px rgba(110,26,36,.7);-webkit-tap-highlight-color:transparent}',
      '.kt-orb svg{width:21px;height:21px;display:block}',
      '.kt-c:active .kt-orb{transform:scale(.94)}',
      '.kt-lb{font-size:10px;font-weight:700;line-height:1.45;color:' + ACC + ';white-space:nowrap;max-width:100%;overflow:visible;text-shadow:0 0 3px ' + CARD + ',0 0 4px ' + CARD + '}',
      '.kt-pop{position:absolute;left:0;bottom:148px;z-index:5;display:flex;flex-direction:column;align-items:stretch;gap:6px;padding:7px 8px;min-width:120px;border-radius:18px;background:' + CARD + ';border:1px solid rgba(200,162,74,.62);box-shadow:0 12px 28px -16px rgba(110,26,36,.65)}',
      '.kt-whl{width:80px;min-width:80px;max-width:80px;height:72px;overflow-y:auto;overflow-x:hidden;touch-action:pan-y;-webkit-overflow-scrolling:touch;scrollbar-width:none;-ms-overflow-style:none;border:0;background:transparent;box-shadow:none;color:' + ACC + ';border-radius:14px}',
      '.kt-whl::-webkit-scrollbar{display:none}',
      '.kt-whl .kt-whl-in{display:block;padding:24px 0}',
      '.kt-whl .kt-whl-in > span{display:flex;align-items:center;justify-content:center;height:24px;line-height:24px;font-size:12.5px;font-weight:700;color:inherit;opacity:.6;transition:opacity .12s ease,transform .12s ease}',
      '.kt-whl .kt-whl-in > span.on{opacity:1;transform:scale(1.12)}',
      '@media (max-height:430px){.kt-lb{display:none}.kt-orbs{gap:5px 8px;padding:7px 7px}}',
      /* ٢٧ ديسمبر ٢٠٢٦: على الشاشات الضيقة الصف كله يدخل — دواير أصغر ومسافات أقل، مفيش قصّ */
      '@media (max-width:380px){.kt-orbs{gap:4px 6px;padding:7px 6px 12px}.kt-orb{width:40px;height:40px}.kt-orb svg{width:19px;height:19px}.kt-lb{font-size:9px}}',
      '@media (max-width:344px){.kt-orbs{gap:4px 5px;padding:6px 5px 11px}.kt-orb{width:38px;height:38px}.kt-orb svg{width:18px;height:18px}.kt-lb{font-size:8.5px}}',
      /* إلغاء التكرار (توجيه أبونا ٢٧ ديسمبر): كل وظيفة ليها مدخل واحد — الدايرة */
      '.kt-empty{display:none!important}',
      '.kt-c[hidden]{display:none!important}',
      '.kt-pp{display:flex;flex-direction:column;gap:7px;align-items:stretch;min-width:132px}',
      '.kt-psz-row{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}',
      '.kt-psz{flex:1 1 40px;min-height:44px;border-radius:13px;border:1px solid rgba(200,162,74,.62);background:rgba(0,0,0,.04);color:' + ACC + ';font-family:inherit;font-size:14px;font-weight:800;cursor:pointer}',
      '.kt-psz[aria-pressed="true"]{background:#6E1A24;color:#fbf3e6;border-color:#6E1A24}',
      '.kt-pgo{min-height:44px;border-radius:13px;border:1px solid rgba(200,162,74,.62);background:#6E1A24;color:#fbf3e6;font-family:inherit;font-size:15px;font-weight:800;cursor:pointer}'
    ].join('');
    s.setAttribute('data-v', '5');
  }

  /* ── الواجهة ── */
  var fab, scrim, panel, pop, popKind = null;
  function build() {
    ensureCSS();
    if (fab) return;
    fab = document.createElement('div');
    fab.className = 'kt-fab';
    scrim = document.createElement('button');
    scrim.className = 'kt-scrim'; scrim.type = 'button'; scrim.hidden = true; scrim.setAttribute('aria-label', 'إغلاق');
    panel = document.createElement('div');
    panel.className = 'kt-orbs'; panel.hidden = true;
    var f = document.createElement('button');
    f.className = 'kt-f'; f.type = 'button'; f.setAttribute('aria-label', 'المزيد'); f.setAttribute('aria-expanded', 'false');
    f.innerHTML = '···';
    f.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); toggle(); });
    panel.appendChild(cell('night', 'الوضع', IC.moon));
    panel.appendChild(cell('fs', 'حجم الخط', IC.fs));
    panel.appendChild(cell('lh', 'التباعد', IC.lh));
    /* ٢٨ ديسمبر ٢٠٢٦ (توجيه أبونا): زر الطباعة انتقل من «أدوات العظة» للدايرة — نسخة واحدة. */
    /* ٢٩ ديسمبر ٢٠٢٦: زر الطباعة بقى ظاهر في آخر صفحة العظة — النسخة اللي هنا اتشالت */
    panel.appendChild(cell('up', 'لفوق', IC.up));
    fab.appendChild(panel);
    fab.appendChild(f);
    document.body.appendChild(scrim);
    document.body.appendChild(fab);
    scrim.addEventListener('click', function (ev) { ev.preventDefault(); closeAll(); });
    window.addEventListener('resize', place, { passive: true });
    place();
    setTimeout(place, 400); setTimeout(place, 1200);
  }
  function cell(k, lb, ic) {
    var c = document.createElement('button');
    c.type = 'button'; c.className = 'kt-c'; c.setAttribute('data-kt', k);
    c.innerHTML = '<span class="kt-orb">' + SVG(ic) + '</span><span class="kt-lb" aria-hidden="true">' + lb + '</span>';
    c.addEventListener('click', function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      if (k === 'fs' || k === 'lh' || k === 'print') { togglePop(k, c); return; }
      closeAll();
      if (k === 'night') { var th = document.getElementById('th'); if (th) th.click(); }
      else if (k === 'up') { var tp = document.getElementById('toTop'); if (tp) tp.click(); else window.scrollTo({ top: 0, behavior: 'smooth' }); }
    });
    return c;
  }
  /* إلغاء التكرار: بنخفي النسخة القديمة في مكانها بـinline !important والـnode بيفضل
     موجود عشان دوال التطبيق والدايرات تشتغل زي ما هي. ولو الخانة اللي شايلاها فضلت
     فاضية بنخفيها كمان عشان مايبقاش في فراغ في البار. */
  function hideDups() {
    /* ٢٨ ديسمبر ٢٠٢٦: «الفهرس» اتشال من الدواير، فحبة «رجوع للفهرس» في آخر الصفحة
       رجعت ظاهرة — هي البديل الوحيد ليه (زر الرجوع فوق بيروح للبيت مش للفهرس). */
    var sel = ['#th', '#ktTodayBar', '#toTop', '.bawwhl .whl[data-whl]'];   /* ٢٩ ديسمبر ٢٠٢٦ (طلب أبونا): .sermprint مبقاش يتخفي — اختيار مقاس الورق لازم يبان */
    for (var i = 0; i < sel.length; i++) {
      var ns = document.querySelectorAll(sel[i]);
      for (var j = 0; j < ns.length; j++) {
        var n = ns[j];
        if (n.style.getPropertyValue('display') !== 'none') n.style.setProperty('display', 'none', 'important');
        var cell = n.closest ? n.closest('.cu-cell') : null;
        if (cell && cell.style.getPropertyValue('display') !== 'none') cell.style.setProperty('display', 'none', 'important');
      }
    }
    /* أي خانة في البار فضلت من غير أي طفل ظاهر تتشال (الستارة بتبني الخانات بنفسها) */
    var cells = document.querySelectorAll('.cu-row > .cu-cell');
    for (var ci = 0; ci < cells.length; ci++) {
      var kids = cells[ci].children, liveKid = 0;
      for (var kj = 0; kj < kids.length; kj++) {
        var kd = getComputedStyle(kids[kj]).display;
        if (kd !== 'none') liveKid++;
      }
      var gone = !kids.length || liveKid === 0;
      /* حرس: نكتب بس لما الحالة مختلفة — المراقب تحت بيشغّل hideDups على كل تغيير،
         والكتابة المتكررة من غير الحرس بتلف في حلقة. */
      if (gone) { if (cells[ci].style.getPropertyValue('display') !== 'none') cells[ci].style.setProperty('display', 'none', 'important'); }
      else if (cells[ci].style.getPropertyValue('display') === 'none') cells[ci].style.removeProperty('display');
    }
    try { syncPrint(); } catch (e) { }
    /* حاوية بكرات البار: لو فضلت فاضية تتشال */
    var boxes = document.querySelectorAll('.bawwhl');
    for (var k = 0; k < boxes.length; k++) {
      var ws = boxes[k].querySelectorAll('.whl');
      var live = 0;
      for (var w = 0; w < ws.length; w++) if (getComputedStyle(ws[w]).display !== 'none') live++;
      var empty = live === 0;
      if (boxes[k].classList.contains('kt-empty') !== empty) boxes[k].classList.toggle('kt-empty', empty);
    }
  }
  /* ١ يناير ٢٠٢٧ (قرار أبونا: «أقصى اليسار مع أقصى نقطة بالأسفل»): الزر العائم بيقيس أي
     شريط سفلي ثابت ظاهر ويقعد فوقه بـ١٠px، ولو مفيش شريط يبقى ١٠px من تحت — ويتحرك معاه
     لو ظهر/اختفى. */
  function barH() {
    var H = window.innerHeight, best = 0, els = document.querySelectorAll('body *');
    for (var i = 0; i < els.length; i++) {
      var e = els[i];
      if (e.nodeType !== 1 || (e.matches && e.matches('.kt-fab'))) continue;
      var cn = '' + (e.className && e.className.baseVal === undefined ? e.className : '');
      if (/kt-orbs|kt-pop|kt-scrim/.test(cn)) continue;
      var cs; try { cs = getComputedStyle(e); } catch (er) { continue; }
      if (cs.position !== 'fixed' && cs.position !== 'sticky') continue;
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
      var r = e.getBoundingClientRect();
      if (r.height < 18 || r.width < window.innerWidth * 0.6) continue;
      if (r.bottom < H - 6) continue;
      var t = Math.round(H - r.top);
      if (t > best) best = t;
    }
    return best;
  }
  function place() {
    if (!fab) return;
    var b = barH();
    window.__fabB = b;
    fab.style.setProperty('bottom', (b ? b + 10 : 10) + 'px', 'important');
    fab.style.setProperty('left', '10px', 'important');
    fitLabels();
  }
  /* الليبل بكلمته الكاملة: لو أعرض من الدايرة بنصغّر الخط بدل ما نقصّ الكلمة،
     وبنضمن إنه ما يلمسش حد الدايرة ولا حد الستارة. */
  function fitLabels() {
    var cells = panel ? panel.querySelectorAll('.kt-c') : [];
    for (var i = 0; i < cells.length; i++) {
      var orb = cells[i].querySelector('.kt-orb');
      var lb = cells[i].querySelector('.kt-lb');
      if (!orb || !lb || !lb.offsetParent) continue;
      lb.style.fontSize = '';
      var max = Math.round(orb.getBoundingClientRect().width) - 3;
      var size = parseFloat(getComputedStyle(lb).fontSize) || 10;
      var guard = 0;
      while (lb.getBoundingClientRect().width > max && size > 6.5 && guard++ < 20) {
        size = Math.round((size - 0.25) * 100) / 100;
        lb.style.fontSize = size + 'px';
      }
    }
  }
  function toggle() {
    if (!panel.hidden) { closeAll(); return; }
    ensureCSS();
    panel.hidden = false; scrim.hidden = false;
    fab.classList.add('open');
    var f = fab.querySelector('.kt-f');
    if (f) f.setAttribute('aria-expanded', 'true');
    place();
  }
  function closeAll() {
    if (!fab) return;
    if (pop && pop.parentNode) pop.parentNode.removeChild(pop);
    pop = null; popKind = null;
    panel.hidden = true; scrim.hidden = true;
    fab.classList.remove('open');
    var f = fab.querySelector('.kt-f');
    if (f) f.setAttribute('aria-expanded', 'false');
  }
  function togglePop(kind, cellEl) {
    if (pop && popKind === kind) { closePop(); return; }
    closePop();
    popKind = kind;
    pop = document.createElement('div');
    pop.className = 'kt-pop';
    pop.setAttribute('data-kind', kind);
    if (kind === 'print') { pop.innerHTML = printPopHTML(); }
    else { pop.innerHTML = '<div class="kt-whl-host"></div>'; }
    fab.appendChild(pop);
    if (kind === 'print') wirePrintPop(); else paintPop();
    placePop(cellEl);
  }
  function closePop() {
    if (pop && pop.parentNode) pop.parentNode.removeChild(pop);
    pop = null; popKind = null;
  }
  /* ── نافذة الطباعة: مقاس الورق + «اطبع» ──
     المقاسات والحالة والرابط كلهم من بلوك الطباعة الأصلي (اللي بقى مخفي) —
     مفيش منطق مكرر هنا، إحنا بس بنضغط على نفس الأزرار ونفتح نفس الرابط. */
  function printPopHTML() {
    var chips = document.querySelectorAll('.sermprint .psz');
    var h = '<div class="kt-pp"><div class="kt-psz-row" role="group" aria-label="مقاس الورق">';
    for (var i = 0; i < chips.length; i++) {
      var p = chips[i].getAttribute('data-p') || '';
      h += '<button type="button" class="kt-psz" data-p="' + p + '" aria-pressed="' + (chips[i].getAttribute('aria-pressed') === 'true') + '">' + p + '</button>';
    }
    h += '</div><button type="button" class="kt-pgo">اطبع</button></div>';
    return h;
  }
  function wirePrintPop() {
    if (!pop) return;
    var chips = pop.querySelectorAll('.kt-psz');
    for (var i = 0; i < chips.length; i++) {
      chips[i].addEventListener('click', function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        var p = this.getAttribute('data-p');
        var src = document.querySelector('.sermprint .psz[data-p="' + p + '"]');
        if (src) src.click();
        var all = pop ? pop.querySelectorAll('.kt-psz') : [];
        for (var j = 0; j < all.length; j++) all[j].setAttribute('aria-pressed', String(all[j] === this));
      });
    }
    var go = pop.querySelector('.kt-pgo');
    if (go) go.addEventListener('click', function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      var a = document.querySelector('.sermprint .pbtn');
      var href = a ? a.getAttribute('href') : '';
      closePop(); closeAll();
      if (href) window.open(href, '_blank', 'noopener');
    });
  }
  /* الدايرة بتظهر بس لما تكون عظة مفتوحة (مفيش بلوك طباعة = مفيش حاجة تتطبع) */
  function syncPrint() {
    if (!panel) return;
    var c = panel.querySelector('.kt-c[data-kt="print"]');
    if (!c) return;
    var has = !!document.querySelector('.sermprint');
    if (c.hidden !== !has) c.hidden = !has;
  }
  function paintPop() {
    if (!pop) return;
    var box = pop.querySelector('.kt-whl-host');
    if (!box) return;
    var kind = popKind, val = kind === 'fs' ? getP() : getL();
    var w0 = box.querySelector('.kt-whl');
    if (box.getAttribute('data-wk') === kind && w0 && w0.getAttribute('data-whl') === kind) { wheelSet(w0, val); return; }
    box.setAttribute('data-wk', kind);
    box.innerHTML = wheelHTML(kind, val);
    wheelWire(box.querySelector('.kt-whl'), function (k, v) {
      if (k === 'fs') setP(v); else setL(v);
    });
  }
  function placePop(cellEl) {
    /* البوب جوّه الفاب (position:fixed) → الإحداثيات بالنسبة للفاب نفسه.
       بيقعد فوق الستارة، والستارة فوق الفاب — فمفيش أي حساب للشاشة ولا للـRTL. */
    if (!pop) return;
    var ph = panel ? panel.offsetHeight : 77;
    pop.style.left = '0px';
    pop.style.bottom = Math.round(60 + ph + 8) + 'px';
    pop.style.top = 'auto';
  }

  function start() {
    build();
    /* الستارة بتتبني بعد كل رسم للصفحة (التطبيق بيعيد رسم الأقسام) — الفاب نفسه ثابت */
    try { hideDups(); } catch (e) { }
    /* ٢٨ ديسمبر ٢٠٢٦ — الستارة الموحّدة بتعيد تنسيق نفسها بعد كل رسم أو تغيير مسار،
       وبتكتب display:flex!important على الأزرار اللي إحنا مخفيينها؛ التايمر لوحده كان
       بيسيبها ظاهرة لحد ١٥٠٠ms (وميض الأيقونات اللي أبونا شافه). بنشغّل hideDups في أول
       فريم بعد أي تغيير — قبل الرسم — فالستارة ثابتة من أول لحظة. */
    try {
      /* ١ يناير ٢٠٢٧ — «تقطيع» في رئيسية عظات يومية: hideDups بتكتب style، والمراقب ده كان
         شايف style/class، فبتتنادى تاني كل فريم وتخفي/تظهر خلية في الستارة ٦٠ مرة في الثانية
         (قياس: ١٥٠ كتابة + ١٥٠ إزالة في ٢٫٥ ثانية، و٣٧١ تغيير style في ٣ ثواني سكون).
         بقى بيتنادى على تغيير التركيب بس (childList + علامات الخلايا)، ومع حارس إعادة دخول.
         الحاجة الوحيدة اللي كانت محتاجة style/class هي وميض الأيقونات بعد إعادة بناء الستارة،
         والبناء نفسه بيولّد childList — فالتغطية زي ما هي. */
      var hdRaf = 0, hdBusy = false;
      var hdSoon = function () {
        if (hdRaf || hdBusy) return;
        hdRaf = requestAnimationFrame(function () {
          hdRaf = 0; hdBusy = true;
          try { hideDups(); } catch (e) { } finally { hdBusy = false; }
        });
      };
      new MutationObserver(hdSoon).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-cu-cell', 'data-cu-role', 'hidden'] });
    } catch (e) { }
    setInterval(function () { if (!document.querySelector('.kt-fab')) { fab = null; build(); } try { hideDups(); } catch (e) { } }, 1500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
