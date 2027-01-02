/* ═══════════════════════════════════════════════════════════════════
   shield v1 — طبقة الحماية والفصل المشتركة لكل service workers
   تتكتب أول الملف قبل أي كود تاني. وظيفتها ٤ حاجات:
   1) ممنوع أي SW يمسح كاش مش بتاعه (حتى لو الكود بتاعه غلط).
   2) ممنوع skipWaiting قبل ما التثبيت (تخزين القشرة) يخلص.
   3) الـSW بيتعامل مع طلبات نطاقه هو بس + تبعياته المسجّلة، ومش بيرجّع
      خطأ شبكة أبدًا للصفحة (لازم Response حقيقي دايمًا).
   4) أي صفحة HTML بتخرج من الـSW بتاخد هيدرز أمان (CSP وغيره).
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var APP = 'katamares';
  var PREFIXES = ["kat-"];
  var SCOPE_PATH = '/katamares/';
  var DEPS = ["/boot-guard.js", "/update-pill.js", "/build-watch.js", "/sw-boot.js", "/v7.css", "/v7.js", "/vcons.css", "/shared/", "/fonts/"];
  var EXCLUDE = [];

  var CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' blob: data:; connect-src 'self' blob: data:; worker-src 'self' blob:; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'; frame-ancestors 'none'";
  var SEC = {
    'Content-Security-Policy': CSP,
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy': 'geolocation=(), camera=(), microphone=(), payment=(), usb=()',
    'Cross-Origin-Opener-Policy': 'same-origin'
  };

  var OFFLINE_HTML = '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>التطبيق ما فتحش</title><body style="margin:0;background:#f5efe3;color:#2b2118;font-family:system-ui,-apple-system,Tahoma,Arial,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100dvh;padding:24px"><div style="max-width:420px;text-align:center;background:#fff;border:1px solid #e2d6c3;border-radius:16px;padding:22px 18px"><div style="font-size:1.05rem;font-weight:700;margin-bottom:8px">التطبيق ما فتحش صح</div><p style="margin:0 0 16px;font-size:.9rem;line-height:1.7;color:#6b5d4d">جرّب تفتحه تاني بعد شوية. لو المشكلة فضلت، افتح التطبيق من النت مرة واحدة.</p></div></body></html>';

  function isOwn(name) {
    var n = String(name);
    for (var i = 0; i < PREFIXES.length; i++) if (n.indexOf(PREFIXES[i]) === 0) return true;
    return false;
  }
  function inScope(path) {
    if (path.indexOf(SCOPE_PATH) === 0) return true;
    for (var i = 0; i < DEPS.length; i++) if (path.indexOf(DEPS[i]) === 0) return true;
    return false;
  }
  function excluded(path) {
    for (var i = 0; i < EXCLUDE.length; i++) if (path.indexOf(EXCLUDE[i]) === 0) return true;
    return false;
  }

  /* (١) قفل المسح: أي كاش مش بتاع التطبيق ده مرفوض، والكود مايعرفش يمسحه */
  try {
    var _del = CacheStorage.prototype.delete;
    CacheStorage.prototype.delete = function (name) {
      if (!isOwn(name)) {
        try { console.warn('[shield:' + APP + '] blocked foreign cache delete: ' + name); } catch (e) { }
        return Promise.resolve(false);
      }
      return _del.call(this, name);
    };
  } catch (e) { }

  /* (٣-أ) شبكة أمان لنتيجة الطلب: مفيش Response.error ولا undefined للصفحة */
  function offlinePage() {
    return new Response(OFFLINE_HTML, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
  function failResponse(req) {
    if (req && req.mode === 'navigate') return offlinePage();
    return new Response('', { status: 504, statusText: 'offline' });
  }
  function withHeaders(res) {
    try {
      var ct = (res.headers.get('Content-Type') || '');
      if (ct.indexOf('text/html') === -1) return res;
      var h = new Headers(res.headers);
      /* الجسم هنا مفكوك بالفعل، فلازم نشيل هيدرز الضغط/الطول وإلا المتصفح يحاول يفكّه تاني */
      h.delete('Content-Encoding'); h.delete('Content-Length'); h.delete('Transfer-Encoding');
      for (var k in SEC) h.set(k, SEC[k]);
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
    } catch (e) { return res; }
  }
  function harden(req, p) {
    return Promise.resolve(p).then(function (res) {
      if (!res || typeof res !== 'object' || !('headers' in res) || res.status === 0 || res.type === 'error') {
        return failResponse(req);
      }
      return withHeaders(res);
    }, function () { return failResponse(req); });
  }

  var _add = self.addEventListener.bind(self);
  var _skip = self.skipWaiting ? self.skipWaiting.bind(self) : null;
  var readyResolve;
  var ready = new Promise(function (r) { readyResolve = r; });
  setTimeout(function () { try { readyResolve(); } catch (e) { } }, 20000);

  /* (٢) skipWaiting بعد ما التثبيت يخلص على طول — التحديث مابيستناش دوسة.
     مفيش reload للصفحة المفتوحة: أول تنقّل جديد بياخد الملفات الجديدة. */
  var skipRequested = false;
  var hadController = false;
  try { hadController = !!(self.registration && self.registration.active); } catch (e) { }
  _add('message', function (ev) {
    try {
      var d = ev && ev.data;
      if (d === 'skip' || (d && typeof d === 'object' && d.type === 'SKIP_WAITING')) skipRequested = true;
    } catch (e) { }
  });
  if (_skip) {
    self.skipWaiting = function () {
      ready.then(function () {
        try { _skip(); } catch (e) { }
      });
      return Promise.resolve();
    };
  }

  self.addEventListener = function (type, fn, opts) {
    if (typeof fn !== 'function') return _add(type, fn, opts);

    if (type === 'install') {
      return _add(type, function (ev) {
        var waits = [];
        var _w = ev.waitUntil.bind(ev);
        ev.waitUntil = function (p) { waits.push(Promise.resolve(p)); return _w(p); };
        try { fn(ev); } catch (e) { try { console.error('[shield] install error', e); } catch (e2) { } }
        Promise.all(waits).then(function () { readyResolve(); }, function () { readyResolve(); });
      }, opts);
    }

    if (type !== 'fetch') return _add(type, fn, opts);

    return _add(type, function (ev) {
      var req = ev.request;
      if (!req || req.method !== 'GET') return;
      var url;
      try { url = new URL(req.url); } catch (e) { return; }
      if (url.origin !== self.location.origin) return;      /* مش أصلنا */
      if (!inScope(url.pathname)) return;                    /* مش نطاقنا */
      if (excluded(url.pathname)) return;                    /* تطبيق تاني على نفس الأصل */
      var _resp = ev.respondWith.bind(ev);
      ev.respondWith = function (p) { _resp(harden(req, p)); };
      try { fn(ev); } catch (e) {
        try { console.error('[shield] fetch error', e); } catch (e2) { }
        _resp(Promise.resolve(failResponse(req)));
      }
    }, opts);
  };
})();

/* ===== كود التطبيق الأصلي كما هو ===== */
/* ═══════════════════════════════════════════════════════════════════
   نواة التخزين — النسخة المعيارية (٢٧ ديسمبر ٢٠٢٦)
   القاعدة اللي بتحكم كل حاجة هنا:
   • اسم الكاش = اسم البيلد بالظبط (CACHE = BUILD). مفيش كاش مشترك بين بيلدين.
   • مفتاح كل ملف في الكاش = الـURL النهائي بالظبط، بالـ?v= بتاعه.
     مفيش ignoreSearch في أي مكان: الـ?v= جزء من المفتاح، فملف اتغيّر
     الـ?v= بتاعه مبقاش ليه أي مفتاح قديم يخدمه.
   • التفعيل بيمسح كل كاش بتاع التطبيق ده مش البيلد الحالي، وبعدين clients.claim.
   • التنقّل شبكة-الأول، والكاش بديل أوفلاين.
   • كل حاجة الصفحة بتطلبها بتتخزّن بمفتاحها بالظبط، فالأوفلاين كامل بعد أول زيارة.
   ═══════════════════════════════════════════════════════════════════ */
const BUILD = 'katamares-20270102-2100';
const CACHE = 'kat-' + BUILD;                    /* اسم الكاش = اسم البيلد */
const HOME = '/katamares/';
const HOME_HTML = HOME + 'index.html';
const OWN_PREFIXES = ['kat-'];         /* بادئات كاشات التطبيق ده (نفس بادئات shield) */
const KEEP = ['katdata1', 'sw-heal'];                     /* كاشات مش مربوطة بالبيلد: بيانات/صور/علامة الإصلاح */
const SHELL = [
  '/shared/ui/family-nav.js?v=fn1-20261231-1145',
  './', 'index.html', '/shared/ui/fonts.js?v=fonts-5', 'data/synaxarium.json', 'app.js?v=katamares-20270102-2100', 'appbar.css?v=kat-20261220-2207',
  'appbar.js?v=kat-20270101-1667', 'bar.css?v=kat-20261225-0645',
  'ch.css?v=katamares-20270102-2100', 'coptic.js?v=kat-20261220-2207',
  'seasons.js?v=kat-20261220-2207', 'dark-fix.css?v=20261217-dark1', 'kt8.css?v=1',
  'kt9.css?v=1', 'style.css?v=kat-20261227-perf1', 'lite.css', 'lite.js',
  'print.css?v=katamares-20270102-2100', 'print.js?v=katamares-20270102-2100', 'print.html',
  'v7.css?v=v7-20261220-1150', 'v7.js?v=v7-20261220-1150', 'vcons.css?v=1',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/apple-touch-icon.png',
  'icons/favicon-32.png', 'fonts/amiri400.woff2', 'fonts/amiri700.woff2',
  'fonts/ruqaa400.woff2', 'fonts/ruqaa700.woff2', 'fonts/naskh.woff', 'fonts/kufi.woff',
  '/shared/datewheel.css?v=capsule-20261228-1215', '/shared/datewheel.js?v=capsule-20261228-1215',
  '/shared/ui/base.css?v=katamares-20270102-2100',
  '/shared/ui/components.css?v=katamares-20270102-2100',
  '/shared/ui/tokens.css?v=katamares-20270102-2100',
  '/shared/ui/curtain-unified.css?v=cu2-20261225-0355',
  '/shared/ui/curtain-unified.js?v=cu9-20261225-2110',
  '/shared/ui/wheel.css?v=whl31-20261225-1225', '/shared/ui/wheel.js?v=whl31-20261225-1225',
  '/boot-guard.js', '/build-watch.js?v=20261226-1700', '/update-pill.js?v=20261225-2340',
  /* ٣١ ديسمبر ٢٠٢٦: أصول مشتركة الصفحة بتطلبها ومش في التثبيت — أوفلاين بترجع فاضية */
  '/shared/ui/fab-clearance.js', '/shared/ui/wide.js'
];

/* كاش بيانات المحتوى: اسمه ثابت ومالوش علاقة بالبيلد، فملفات القراءات والسنكسار
   تفضل على الجهاز عبر التحديثات. القشرة بس هي اللي بتتبدّل مع كل BUILD. */
const DATA_CACHE = 'katdata1';
const DATA_FILES = ['data/days.json', 'data/sermons/index.json'];
const DATA_LATER = ['data/med.json', 'data/goals.json'];

/* ملفات البيانات اللي الفتح محتاجها: بتتخزن مع التثبيت، والناقص بس (الكاش مش بيتغير مع البيلد). */
/* ١ يناير ٢٠٢٧: فشل الحصة في cache.put ما يبقاش صامت — إشارة للصفحة + علامة في كاش */
function isQuota(e) { return !!(e && (e.name === 'QuotaExceededError' || /quota/i.test(String((e && e.message) || e)))); }
async function quotaFail(url) {
  try { var c = await caches.open('sw-heal'); await c.put('/__quota-fail', new Response(JSON.stringify({ at: Date.now(), url: String(url || '').slice(-80) }))); } catch (_) { }
  try { var cs = await self.clients.matchAll({ includeUncontrolled: true }); cs.forEach(function (cl) { try { cl.postMessage({ type: 'kt-quota' }); } catch (_) { } }); } catch (_) { }
}
async function seedData() {
  try {
    var d = await caches.open(DATA_CACHE);
    for (var i = 0; i < DATA_FILES.length; i++) {
      var f = DATA_FILES[i];
      try {
        if (await d.match(f)) continue;
        var r = await fetch(new Request(f, { cache: 'no-cache' }));
        if (r && r.ok && r.type === 'basic') await d.put(f, r);
      } catch (e) { }
    }
  } catch (e2) { }
}

/* بيانات المحتوى: الشبكة الأول دايمًا (بتتحدّث يوميًا ومالهاش ?v=)، والكاش احتياطي أوفلاين. */
async function dataAsset(req, url) {
  var hit = null;
  try { var d = await caches.open(DATA_CACHE); hit = await d.match(req); } catch (e) { }
  if (!hit) hit = await shellGet(req);
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return hit || emptyRes('application/json; charset=utf-8');
  }
  try {
    var res = await fetch(new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' }));
    if (res && res.ok && res.type === 'basic') {
      try { var d2 = await caches.open(DATA_CACHE); await d2.put(req, res.clone()); } catch (e) { if (isQuota(e)) await quotaFail(req.url); }
      return res;
    }
  } catch (e) { }
  return hit || emptyRes('application/json; charset=utf-8');
}

/* الملفات الكبيرة بعد التفعيل، مش قبله: التفعيل مايستناش ٧.٩ ميجا. */
async function warmData() {
  try {
    var d = await caches.open(DATA_CACHE);
    for (var i = 0; i < DATA_LATER.length; i++) {
      var f = DATA_LATER[i];
      try {
        if (await d.match(f)) continue;
        var r = await fetch(new Request(f, { cache: 'no-cache' }));
        if (r && r.ok && r.type === 'basic') await d.put(f, r);
      } catch (e) { }
    }
    /* ١ يناير ٢٠٢٧: قراءات النهارده وبكرة — ملف اليوم (~٤٠ كيلو) هو اللي بيخلي التطبيق
       يفتح أوفلاين بنص كامل بعد التسليح من البيت، بدل ما يفضل على «بيحمّل بيانات اليوم…».
       البيانات بتتخزن في نفس كاش البيانات (katdata1) اللي مش بيتغير مع البيلد. */
    try {
      var now = Date.now();
      for (var n = 0; n < 2; n++) {
        var key = 'data/sermons/' + new Date(now + n * 864e5).toISOString().slice(0, 10) + '.json';
        try {
          if (await d.match(key)) continue;
          var rr = await fetch(new Request(key, { cache: 'no-cache' }));
          if (rr && rr.ok && rr.type === 'basic') await d.put(key, rr);
        } catch (e3) { }
      }
    } catch (e4) { }
  } catch (e2) { }
}

/* صفحة الطباعة المستقلة ملف لوحده مش قشرة التطبيق — أوفلاين تيجي من الكاش. */
async function printPage(req) {
  var hit = await shellGet(HOME + 'print.html');
  if (hit) return hit;
  try { var r = await fetch(fresh(req)); if (r && r.ok) return r; } catch (e) { }
  return offline();
}

const NAV_MS = 2500;                       /* مهلة التنقّل قبل ما نرجع الكاش */

function bustReq(req) {
  var u = req.url, sep = u.indexOf('?') < 0 ? '?' : '&';
  return new Request(u + sep + 'b=' + encodeURIComponent(BUILD), { cache: 'no-store' });
}
function offline() {
  return new Response(OFFLINE_HTML, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
function emptyRes(type) {
  return new Response('', { status: 504, statusText: 'offline', headers: { 'Content-Type': type } });
}
function isHtml(res) {
  try { return ((res.headers.get('Content-Type') || '').toLowerCase().indexOf('text/html') === 0); } catch (e) { return false; }
}
function later(ms, v) { return new Promise(function (r) { setTimeout(function () { r(v); }, ms); }); }
function fresh(req) { return new Request(req.url, { cache: 'no-store', credentials: 'same-origin' }); }
function ownName(n) {
  for (var i = 0; i < OWN_PREFIXES.length; i++) if (String(n).indexOf(OWN_PREFIXES[i]) === 0) return true;
  return false;
}
function isHomeUrl(url) { return url.pathname === HOME || url.pathname === HOME_HTML; }

/* (٣) القراءة من كاش البيلد بمفتاح بالظبط — من غير ignoreSearch */
async function shellGet(key) {
  try { var c = await caches.open(CACHE); return (await c.match(key)) || null; } catch (e) { return null; }
}
async function shellPut(key, res) {
  try { var c = await caches.open(CACHE); await c.put(key, res); } catch (e) { }
}
async function shellOf() { return (await shellGet(HOME_HTML)) || (await shellGet(HOME)); }

/* (١) المسح: كل كاش بتاع التطبيق ده ومش البيلد الحالي بيتشال.
   كاشات التطبيقات التانية على نفس الأصل عمرها ما بتتلمس، والكاشات اللي في KEEP بتفضل. */
async function sweep() {
  var keep = [CACHE].concat(KEEP);
  var names = await caches.keys();
  await Promise.all(names.map(function (n) {
    if (keep.indexOf(n) >= 0) return null;
    if (!ownName(n)) return null;
    return caches.delete(n).catch(function () { return false; });
  }));
}

/* حرس القشرة (١٤ ديسمبر ٢٠٢٦): ممنوع نمسح كاش قديم قبل ما نتأكد إن كاش البيلد الجديد
   فيه صفحة البيت. لو التثبيت رجع ناقص (نت ضعيف/أوفلاين) بننقل القشرة من أحدث كاش قديم
   الأول، عشان التنقّل ما يقعش على صفحة «التطبيق ما فتحش صح». */
async function shellGuard() {
  try {
    if (await shellOf()) return true;
    var olds = (await caches.keys()).filter(function (k) { return ownName(k) && k !== CACHE; });
    for (var i = 0; i < olds.length; i++) {
      try {
        var oc = await caches.open(olds[i]);
        var keys = await oc.keys();
        for (var j = 0; j < keys.length; j++) {
          try { var v = await oc.match(keys[j]); if (v && v.ok) await shellPut(keys[j], v); } catch (e) { }
        }
      } catch (e) { }
      if (await shellOf()) return true;
    }
    return false;
  } catch (e) { return false; }
}

/* إصلاح ذاتي للقشرة: iOS بيمسح الكاش من غير ما يمسح الـSW. لو التنقّل لقى القشرة ناقصة،
   بنعيد تعبئتها مرة واحدة كل ٦ ساعات (العلامة في كاش sw-heal اللي في KEEP). */
var healing = false;
async function healShell() {
  if (healing) return;
  healing = true;
  try {
    if (await shellOf()) return;
    var fc = await caches.open('sw-heal');
    var flag = 'heal-' + BUILD;
    var prev = await fc.match(flag);
    var last = prev ? +(await prev.text() || 0) : 0;
    if (last && Date.now() - last < 6 * 3600e3) return;
    await fc.put(flag, new Response(String(Date.now())));
    var c = await caches.open(CACHE);
    await Promise.all(SHELL.map(function (u) { return c.add(new Request(u, { cache: 'no-cache' })).catch(function () { }); }));
  } catch (e) { } finally { healing = false; }
}

/* (٤) التثبيت: القشرة بالـURLs النهائية بالظبط، وكل ملف لوحده (ملف ناقص مايفشلش التثبيت كله) */
self.addEventListener('install', function (e) {
  e.waitUntil((async function () {
    var c = await caches.open(CACHE);
    await Promise.all(SHELL.map(function (u) {
      return c.add(new Request(u, { cache: 'reload' })).catch(function () { });
    }));
    await shellGuard();
    await seedData();
    /* (٢) skipWaiting بعد ما القشرة خلصت — shield بيأجّلها لآخر التثبيت */
    await self.skipWaiting();
  })());
});

self.addEventListener('message', function (e) {
  try { if (e.data === 'skip' || (e.data && e.data.type === 'SKIP_WAITING')) self.skipWaiting(); } catch (x) { }
});

/* (١+٢) التفعيل: حرس القشرة، مسح كل كاش مش البيلد الحالي، وبعدين التحكم في الصفحات */
self.addEventListener('activate', function (e) {
  e.waitUntil((async function () {
    await shellGuard();
    await sweep();
    await self.clients.claim();
    /* الملفات الكبيرة بعد التفعيل، مش قبله: التفعيل مايستناش ٧.٩ ميجا. */
    try { e.waitUntil(warmData()); } catch (x) { }
  })());
});

/* فحص البيلد (build-watch): لازم يقرأ الشبكة مش الكاش، والرد الطازة بيصلّح القشرة تحت مفتاحيها */
async function buildProbe(req, url) {
  try {
    var n = await fetch(fresh(req));
    if (n && n.ok && isHtml(n) && isHomeUrl(url)) {
      await shellPut(HOME_HTML, n.clone());
      await shellPut(HOME, n.clone());
    }
    return n;
  } catch (e) {
    var h = await shellOf();
    return h || emptyRes('text/html; charset=utf-8');
  }
}

/* (٥) التنقّل: شبكة-الأول، والكاش بديل. أوفلاين: الكاش على طول من غير محاولة شبكة. */
async function shellFromAnyCache() {
  try {
    var names = await caches.keys();
    for (var i = 0; i < names.length; i++) {
      var n = String(names[i]);
      if (n.indexOf('kat-') !== 0 || n === CACHE) continue;
      try {
        var c = await caches.open(n);
        var hit = (await c.match(HOME_HTML)) || (await c.match(HOME));
        if (hit) return hit;
      } catch (e) { }
    }
  } catch (e2) { }
  return null;
}

async function navigation(req) {
  var cached = await shellOf();
  if (!cached) cached = await shellFromAnyCache();   /* ← السطر الجديد */
  if (!cached) healShell();
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return cached || offline();
  var net = fetch(bustReq(req)).then(function (r) {
    if (r && r.ok && isHtml(r)) {
      shellPut(HOME_HTML, r.clone());
      shellPut(HOME, r.clone());
    }
    return r;
  }).catch(function () { return null; });
  if (!cached) {
    var only = await net;
    return (only && only.ok) ? only : offline();
  }
  var winner = await Promise.race([net, later(NAV_MS * 4, null)]);
  if (winner && winner.ok) return winner;
  return cached || offline();
}

/* الملفات: الكاش بمفتاحه بالظبط، والشبكة لو المفتاح مش موجود.
   البيلد الجديد = كاش جديد = تنزيل، فالملفات اللي في الكاش مضمونة إنها بتاعة البيلد ده. */
async function asset(req, url) {
  var c;
  try { c = await caches.open(CACHE); } catch (e) { return emptyRes('text/plain; charset=utf-8'); }
  var hit = null;
  try { hit = await c.match(req); } catch (e) { }
  if (hit) return hit;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    var off = await anyCached(url);
    return off || missFor(url);
  }
  try {
    var res = await fetch(fresh(req));
    if (res && res.ok && res.type === 'basic') {
      try { await c.put(req, res.clone()); } catch (e) { if (isQuota(e)) await quotaFail(req.url); }
      return res;
    }
  } catch (e) { }
  try {
    var res2 = await fetch(fresh(req));
    if (res2 && res2.ok && res2.type === 'basic') {
      try { await c.put(req, res2.clone()); } catch (e) { if (isQuota(e)) await quotaFail(req.url); }
      return res2;
    }
  } catch (e) { }
  var near = await anyCached(url);
  return near || missFor(url);
}
/* ٣١ ديسمبر ٢٠٢٦: مفتاح مش موجود والشبكة فشلت → أقرب نسخة مخزّنة من نفس المسار
   من كاش البيلد الحالي، بدل رد فاضي (سكربت فاضي = تطبيق أبيض من غير أي خطأ). */
async function anyCached(url, cacheName) {
  try {
    var target = (url instanceof Request) ? new URL(url.url) : ((typeof url === 'string') ? new URL(url, self.location.href) : url);
    var c = await caches.open(cacheName || CACHE);
    var keys = await c.keys();
    for (var i = keys.length - 1; i >= 0; i--) {
      var u; try { u = new URL(keys[i].url); } catch (e) { continue; }
      if (u.pathname === target.pathname) { var hit = await c.match(keys[i]); if (hit) return hit; }
    }
  } catch (e) { }
  return null;
}
function missFor(url) {
  var p = url.pathname;
  if (/\.css$/i.test(p)) return emptyRes('text/css; charset=utf-8');
  if (/\.m?js$/i.test(p)) return emptyRes('text/javascript; charset=utf-8');
  if (/\.json$/i.test(p)) return emptyRes('application/json; charset=utf-8');
  if (/\.webmanifest$/i.test(p)) return emptyRes('application/manifest+json; charset=utf-8');
  if (/\.(woff2?|ttf|otf)$/i.test(p)) return emptyRes('font/woff2');
  if (/\.(png|webp|jpe?g|gif|svg|ico)$/i.test(p)) return emptyRes('image/png');
  if (/\.html$/i.test(p)) return offline();
  return emptyRes('application/octet-stream');
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (x) { return; }
  if (url.origin !== location.origin) return;

  /* ٢٥ ديسمبر ٢٠٢٦: فحص البيلد لازم يقرأ الشبكة — الـSW كان بيرد من الكاش،
     فالمقارنة تبقى «قديم × قديم» والجهاز يعلق على بيلد قديم. */
  var probe = false;
  try {
    probe = req.headers.get('X-Build-Check') === '1' || req.cache === 'no-store' ||
      req.cache === 'reload' || req.cache === 'no-cache';
  } catch (x) { }
  if (probe) { e.respondWith(buildProbe(req, url)); return; }

  if (req.mode === 'navigate') {
    /* صفحة الطباعة المستقلة ملف لوحده مش قشرة التطبيق */
    if (/\/print\.html$/.test(url.pathname)) { e.respondWith(printPage(req)); return; }
    e.respondWith(navigation(req)); return;
  }
  /* كل ملفات البيانات (data/): الشبكة الأول دايمًا، والكاش احتياطي أوفلاين. */
  if (url.pathname.indexOf('/data/') !== -1) { e.respondWith(dataAsset(req, url)); return; }
  e.respondWith(asset(req, url));
});

