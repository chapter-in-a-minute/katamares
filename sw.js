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
  var DEPS = ["/boot-guard.js", "/update-pill.js", "/shared/datewheel.css", "/shared/datewheel.js", "/shared/ui/wheel.css", "/shared/ui/wheel.js", "vcons.css?v=1"];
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
// Service worker: القشرة بتتثبت كاملة، والملفات الكبيرة بتتنزّل في الخلفية بعد الفتح.
const BUILD = 'katamares-20261227-1050';

/* b17: طلب متجاوز لكاش المتصفح والـCDN، والكاش احتياطي أوفلاين. */
function bustReq(req) {
  var u = req.url, sep = u.indexOf('?') < 0 ? '?' : '&';
  return new Request(u + sep + 'b=' + encodeURIComponent(BUILD), { cache: 'no-store' });
}
const CACHE = 'kat-' + BUILD;
/* كاش بيانات المحتوى: اسمه ثابت ومالوش علاقة بالبيلد، فملفات القراءات والسنكسار
   تفضل على الجهاز عبر التحديثات. القشرة بس هي اللي بتتبدّل مع كل BUILD. */
const DATA_CACHE = 'katdata1';
/* التثبيت كان بينزّل ٧.٩ ميجا (goals.json ٦.٦ + med.json ١.١) في نفس لحظة فتح التطبيق،
   فبيزاحم طلب data/days.json اللي الفتح مستنيه. اللي الفتح محتاجه فعلاً: days.json والفهرس.
   الاتنين الكبار بيتنزّلوا بعد التفعيل بهدوء، فالأوفلاين زي ما هو. */
const DATA_FILES = ['data/days.json', 'data/sermons/index.json'];
const DATA_LATER = ['data/med.json', 'data/goals.json'];
const PREV = ['kat-metabuild-1922', 'kat-metabuild-1800', 'kat-metabuild-1780', 'kat-metabuild-0035', 'kat-metabuild-2680', 'kat-metabuild-2680', 'kat-metabuild-2305', 'kat-metabuild-2246', 'kat-metabuild-2238', 'kat-metabuild-1513', 'kat-metabuild-1432', 'kat-metabuild-1425', 'kat-metabuild-1402', 'kat-metabuild-1318', 'kat-metabuild-1845', 'kat-metabuild-1922', 'kat-metabuild-1780', 'kat-metabuild-1512', 'kat-metabuild-1512', 'kat-metabuild-1350', 'kat-kat-metabuild-1315', 'kat-hdrfix-4d8b62', 'kat-revert-density-1a7f30', 'kat-density-9e4b20', 'kat-prune-5a1c73', 'kat-boot-602041', 'kat-boot-6f2a18', 'kat-warm-3b7d92', 'kat-guardfix-8d3e51', 'kat-offline-2c9f57', 'kat-offline-4e81c6', 'kat-backpill-bf4344', 'kat-notoday-7c14a2', 'kat-refclean-5e2d81', 'kat-refbidi-3c5d27', 'kat-readfix-2b7c94', 'kat-fbb457271d', 'kat-1b2644cdb8', 'kat-b5d0ea1fdb', 'kat-046df9c01c', 'kat-881ad341bb', 'kat-90f8416d4b', 'kat-e54e239cdb', 'kat-281555b805', 'kat-ad4c16fda8', 'kat-1719dd4a3b', 'kat-05377f4db4', 'kat-2ed5bec98f', 'kat-37c4ef4860', 'kat-16f3ab1158', 'kat-568af8f342', 'kat-320cbef31c', 'kat-1b5d80372c', 'kat-258b0ce8b8', 'kat-0c76fdc489', 'kat-54b06bb299', 'kat-28269c8dc1', 'kat-ed46c6c0fe', 'kat-80ed86fc01', 'kat-df1c46d5d6', 'kat-4890b88cd2', 'kat-677c41d8f1', 'kat-d951e9d98b', 'kat-7a5a2d3c3a', 'kat-f857ce4811', 'kat-23f8f73466', 'kat-bd24a58b1d', 'kat-e328d101a6', 'kat-7e72df1c8a', 'kat-87a6fe325a', 'kat-eef46f0591', 'kat-ad2f6892a0', 'kat-f02eab7321', 'kat-0c93a93d04', 'kat-e8a1436317', 'kat-932a90f054', 'kat-0e277ea5bd', 'kat-e5327c5adb', 'kat-dd593bbc1e', 'kat-529c365411', 'kat-0c005b129d', 'kat-c4545b70d5', 'kat-71868de9f7', 'kat-58789fb2bc', 'kat-34942c2859', 'kat-b47ef7ff0a', 'kat-822ed68b39', 'kat-0064f9ba73', 'kat-64463eaada', 'kat-7b858c6c93', 'kat-7697fd0d0f', 'kat-2e77bbdd92', 'kat-ea38b972cd', 'kat-14a945b7f6', 'kat-88658fce7c', 'kat-95f64a7353', 'kat-f9528254d9', 'kat-a06f262c9e', 'kat-94ae5677d9', 'kat-42cae2ccd3', 'kat-5f798ee64b', 'kat-d7a0442f37', 'kat-9e7967298c', 'kat-7042a3c3bc', 'kat-d9c8a4d061', 'kat-a375ababa2', 'kat-da3cb03ccd', 'kat-96508e7183', 'kat-4bf8f1bb2a', 'kat-e9ba24f59a', 'kat-23f14e81ff', 'kat-9e94ef4d47', 'kat-562345d70f', 'kat-6a1d1fc008', 'kat-4a889d8993', 'kat-d7fc7f3cc7', 'kat-12a7763fa7', 'kat-4423e8e3a0', 'kat-19d114f824', 'kat-21ea25145d', 'kat-7c8c1c2bc5', 'kat-c2efb8a1f9', 'kat-0692e050b3', 'kat-ce25dce65e', 'kat-30345fa675', 'kat-a147aad660', 'kat-3b77c5478b', 'kat-fdc0d2a40e', 'kat-ccce0d494d', 'kat-19d8928d0e', 'kat-ec930f94c6', 'kat-35041e73bd', 'kat-2a08877eca', 'kat-dc6871116a', 'kat-e56a75bb7a', 'kat-07c4f8fb46', 'kat-570ed7303f', 'kat-675ba3e5f2', 'kat-494386919c', 'kat-4c16456ec6', 'kat-b609d45f59', 'kat-770d8884e8', 'kat-f7b05b5cb7', 'kat-614c52ba4c', 'kat-b73e48c6c5', 'kat-3c2e612afb', 'kat-70a64145a4', 'kat-afd253dd86', 'kat-02f8f67a42', 'kat-ea1a56d168', 'kat-a0950960bb', 'kat-4519731bbc', 'kat-5eb2699462', 'kat-32d649a63e', 'kat-d87d09b633', 'kat-2aee985a2a', 'kat-942a51e5dc', 'kat-299995a234', 'kat-25aae57a0a', 'kat-b32859782b', 'kat-2d03c18fed', 'kat-299995a234', 'kat-25aae57a0a', 'kat-c699982a90', 'kat-b32859782b', 'kat-2d03c18fed', 'kat-25aae57a0a', 'kat-c699982a90', 'kat-b32859782b', 'kat-2d03c18fed', 'kat-2a41f91506', 'kat-a62ee5413c', 'kat-0ac752dc0b', 'kat-b479ca2380', 'kat-3d7e7e31a4', 'kat-6a57f2ccbe', 'kat-22f10433ad', 'kat-72dd2e05ff', 'kat-1c0297970b', 'kat-45bb33cf8a', 'kat-be96c117bd', 'kat-766615fad6', 'kat-c410f4e34a', 'kat-4df8cd3c6c', 'kat-f5560cdd7b', 'kat-19f498604f', 'kat-d0a6096495', 'kat-4efbad1496', 'kat-54958b7270', 'kat-ac3d39c25d', 'kat-e4c6f78fb0', 'kat-4d11df20da', 'kat-ea2ef8a7bd', 'kat-05a28e78af', 'kat-91f12f4d0a', 'kat-94cda99f24', 'kat-daad033d4a', 'kat-bbff070204', 'kat-6eacaa7077', 'kat-cc0084a05c', 'kat-e31955ead7', 'kat-9b95a62325', 'kat-f7a9a465d4', 'kat-1150c5f5b4', 'kat-3ef804e4e3', 'kat-76e338b531', 'kat-9d5703ce37', 'kat-c0716fd552', 'kat-ce8dc05eeb', 'kat-b9700a0dc8', 'kat-b067b03a90', 'kat-041615d7d6', 'kat-34ded9d217', 'kat-7bdf3b48b1', 'kat-a15d5fd36c', 'kat-7442fc7419', 'kat-ca3d52ef53', 'kat-a62f6cff63', 'kat-6bf7136f55', 'kat-3ff336c15b', 'kat-c51d637757', 'kat-3b5d671ed1', 'kat-e677c22d0c', 'kat-d9abebe8c5', 'kat-f7d3a95b00', 'kat-300cea33dd', 'kat-7ecb717c7b', 'kat-07e17a8cd3', 'kat-3cf85ae8a1', 'kat-78052b852a', 'kat-aad4104204', 'kat-c4473e0506', 'kat-926cfd1c1c', 'kat-d05f242aa0', 'kat-8cc4599502', 'kat-24e360f7f5', 'kat-7195e7b2da', 'kat-af0a7b2db8', 'kat-2aee9c62f2', 'kat-1958af22da', 'kat-79cc10abbf', 'kat-3691557aaf', 'kat-aef083d188', 'kat-03a5543d0d', 'kat-e28ccaaedb', 'kat-a51285d65f', 'kat-8c257d9a3d', 'kat-a3d208a47b', 'kat-162d5ced2f', 'kat-9821975d33', 'kat-00c69712a1', 'kat-6f6a811aa2', 'kat-ed08b09edf', 'kat-82d8c8591a', 'kat-f04b2f8cd7', 'kat-b0595a9d2b', 'kat-bffd8b01dd', 'kat-45c4af00c2', 'kat-3234571379', 'kat-962f14832f', 'kat-27664a233c', 'kat-ed5094e8ec', 'kat-b91ceeadc5', 'kat-a9223ba56c', 'kat-123f6556f9', 'kat-617e0bcfe1', 'kat-695b43b9b3', 'kat-dd647832b0', 'kat-0f1a07d266', 'kat-277adb4780', 'kat-bc830a4550', 'kat-d6cb24eefa', 'kat-cc08c0faca', 'kat-48d5364aa4', 'kat-75edaa957a', 'kat-1bbf932263', 'kat-f89e8cb0b7', 'kat-166f6d2465', 'kat-24bbf64755', 'kat-7823d49139', 'kat-458fcb1bdc', 'kat-8dff34f022', 'kat-98e5ca20d7', 'kat-68984afc18', 'kat-4e5b94e7dc', 'kat-f38be45b66', 'kat-524dd6b306', 'kat-b44d60e161', 'kat-e58cb70652', 'kat-fd544971c3', 'kat-8612e79ceb', 'kat-71b2a9d1cf', 'kat-2d035dd35c', 'kat-fd523b64d7', 'kat-4c3892347d', 'kat-960f505fda', 'kat-78a0c3f25c', 'kat-2eaa6ddb9f', 'kat-2c75e930fe', 'kat-602b97d08c', 'kat-4974aea226', 'kat-5d1ac3b662', 'kat-23ef85a701', 'kat-fe9685e62d', 'kat-ec603053fc', 'kat-e1789d8883', 'kat-ec3ddda7de', 'kat-e8676dfb92', 'kat-69b5d15f41', 'kat-191c16b6fa', 'kat-30bd2530ea', 'kat-24117f38d1', 'kat-f33862d1a7', 'kat-b2fd632b3f', 'kat-e026bb1d6a', 'kat-3bc14e8ca0', 'kat-d53ee8fceb', 'kat-ae037ebdf9', 'kat-d5deaf2cc6', 'kat-059b729cb8', 'kat-e0bca770f8', 'kat-7e80220891', 'kat-4e0de1a73f', 'kat-dd755a7110', 'kat-236c3ccf31', 'kat-ec8b0bf42e', 'kat-8ea05c2d33', 'kat-6f6695fe34', 'kat-97a3379cde', 'kat-9cad4158e3', 'kat-ad56b0cb4b', 'kat-299790413e', 'kat-dcad0222a7', 'kat-69783ac65a', 'kat-2ddd61806a', 'kat-41f58a770c', 'kat-f93296cc74', 'kat-2f0d907adf', 'kat-232574c6e1', 'kat-0e0a5f3888', 'kat-bc70c6ae54', 'kat-3cebaee2fe', 'kat-a4a93cd512', 'kat-4839daeadb', 'kat-9a12566c44', 'kat-f7a5a5917e', 'kat-8f45a8df43', 'kat-9036980fa0', 'kat-b375b7284d', 'kat-e7e0a0a1bf', 'kat-80463d2e6f', 'kat-61690ad05d', 'kat-9cb17f289b', 'kat-352faef14e', 'kat-1dd16cbd4b', 'kat-29b1441f15', 'kat-8607567b8a', 'kat-c7dcca3a7d', 'kat-5583a3ebbb', 'kat-9c104606d3', 'kat-7b39d6d030', 'kat-7c83c9f2fe', 'kat-29bf0f4d7b', 'kat-904d8735bb', 'kat-2aa4cfc759', 'kat-f5b05fd1d0', 'kat-7bec5c57e2', 'kat-26af4775a2', 'kat-629e3b951f', 'kat-b214418802', 'kat-ec53b4f3f2', 'kat-d705c17a7d', 'kat-460e497394', 'kat-065f433a61', 'kat-c92b19a17f', 'kat-b9cf96c527', 'kat-4b151581c8', 'kat-801c42e31a', 'kat-a45307bea5', 'kat-42ea38bc53', 'kat-e9cc8ce4cd', 'kat-4bd0e816f9', 'kat-fa12135d19', 'kat-68f77aef59', 'kat-1062e05b16']; /* نسختين لورا: الصفحات المفتوحة تلاقي ملفاتها */
const FILES = ['vcons.css?v=1','./', 'index.html', '/build-watch.js?v=20261226-1700', 'ch.css', 'kt8.css?v=1', 'kt9.css?v=1', 'style.css?v=kat-20261227-perf1', 'coptic.js', 'seasons.js', 'app.js?v=katamares-20261227-1050','print.css?v=katamares-20261227-0420','print.js?v=katamares-20261227-0420','print.html', 'appbar.css', 'appbar.js', 'lite.css', 'lite.js', 'manifest.webmanifest',
  'fonts/amiri400.woff2', 'fonts/amiri700.woff2', 'fonts/ruqaa400.woff2', 'fonts/ruqaa700.woff2', 'fonts/naskh.woff', 'fonts/kufi.woff',
  'icons/icon-192.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png', '/boot-guard.js', '/update-pill.js?v=20261225-2340', '/shared/datewheel.css', '/shared/datewheel.js',
  /* ٢٢ ديسمبر ٢٠٢٦ (أوفلاين): كانوا مش في الكاش، فالـfallback كان بيرجّع HTML للمتصفح فيرفضهم —
     الوضع الليلي وطبقة v7 مش شغالين أوفلاين. */
  'dark-fix.css?v=20261217-dark1', 'v7.css?v=v7-20261220-1150', 'v7.js?v=v7-20261220-1150',
  /* ٢٤ ديسمبر ٢٠٢٦ (بار موحّد): bar.css وملفات البكرة المشتركة — البكرة بقت في البار،
     فلازم تكون في الكاش وإلا الأوفلاين يفتح البار من غير بكرة. */
  'bar.css?v=kat-20261224-b1', '/shared/ui/wheel.css?v=whl31-20261225-1225', '/shared/ui/wheel.js?v=whl31-20261225-1225', '/shared/ui/curtain-unified.js?v=cu9-20261225-2110'];

const OFFLINE_HTML = '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>التطبيق ما فتحش</title><body style="margin:0;background:#f5efe3;color:#2b2118;font-family:system-ui,-apple-system,Tahoma,Arial,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100dvh;padding:24px"><div style="max-width:420px;text-align:center;background:#fff;border:1px solid #e2d6c3;border-radius:16px;padding:22px 18px"><div style="font-size:1.05rem;font-weight:700;margin-bottom:8px">التطبيق ما فتحش صح</div><p style="margin:0 0 16px;font-size:.9rem;line-height:1.7;color:#6b5d4d">دوس «حدّث» وهيتنضّف الكاش ويتحمّل من جديد.</p><button onclick="fix()" style="font:inherit;font-weight:700;padding:12px 28px;border:0;border-radius:12px;background:#0e3440;color:#fff">حدّث</button></div><script>function fix(){var j=[],B="/katamares/",P=["kat-"],D="data";try{j.push(navigator.serviceWorker.getRegistrations().then(function(rs){return Promise.all(rs.filter(function(r){try{return new URL(r.scope).pathname===B}catch(e){return false}}).map(function(r){return r.unregister()}))}))}catch(e){}try{j.push(caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k.indexOf(D)<0&&P.some(function(p){return k.indexOf(p)===0})}).map(function(k){return caches.delete(k)}))}))}catch(e){}Promise.all(j).then(function(){location.reload()},function(){location.reload()})}</script>';
const offline = () => new Response(OFFLINE_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });

async function shellOf(c) {
  return (await c.match('index.html', { ignoreSearch: true })) || (await c.match('./', { ignoreSearch: true })) || null;
}
async function fromCaches(req) {
  for (const name of [CACHE].concat(PREV)) {
    try {
      if (!(await caches.has(name))) continue;      /* caches.open بينشئ الكاش لو مش موجود — من غير الشرط ده كنا بنعمل مئات الكاشات الفاضية */
      const c = await caches.open(name); const h = await c.match(req, { ignoreSearch: true }); if (h) return h;   /* ignoreSearch: ملفات القشرة بتتطلب بـ?v=<BUILD> والكاش مخزّن بالاسم من غير كويري */
    } catch (e) { }
  }
  return null;
}
/* بيانات المحتوى: كاش البيانات الثابت الأول، وبعده كاشات القشرة (ترحيلًا لملفات
   اتخزنت قبل الفصل ده). */
async function fromData(req) {
  try { if (await caches.has(DATA_CACHE)) { const d = await caches.open(DATA_CACHE); const h = await d.match(req, { ignoreSearch: true }); if (h) return h; } } catch (e) { }
  return fromCaches(req);
}
async function navigation(req) {
  const c = await caches.open(CACHE);
  /* أوفلاين: القشرة من الكاش على طول من غير أي محاولة شبكة (١٧ ديسمبر ٢٠٢٦) */
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const s0 = await shellOf(c);
    if (s0) return s0;
  }
  const net = fetch(bustReq(req)).then(r => { if (r && r.ok) { c.put('index.html', r.clone()).catch(() => { }); c.put('./', r.clone()).catch(() => { }); } return r; }).catch(() => null);
  /* القشرة المتخزنة: ١.٢ ثانية كفاية. مفيش قشرة (تثبيت جديد أو كاش اتمسح): ٨ ثواني —
     قبل كده كنا بنستسلم بعد ١.٢ ثانية ونطلع صفحة «التطبيق ما فتحش صح» على نت بطيء. */
  const early = await shellOf(c);
  const waitMs = early ? 1200 : 8000;
  const winner = await Promise.race([net, new Promise(r => setTimeout(() => r(null), waitMs))]);
  if (winner && winner.ok) return winner;
  const cached = early || await shellOf(c);
  if (cached) return cached;
  if (winner) return winner;
  return offline();
}

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(FILES.map(f => c.add(new Request(f, { cache: 'no-cache' })).catch(() => 0)));
    if (!(await shellOf(c))) throw new Error('shell incomplete');
    const d = await caches.open(DATA_CACHE);          // ملفات البيانات: نضيف الناقص بس، مش بنمسح الموجود
    await Promise.all(DATA_FILES.map(f => d.match(f, { ignoreSearch: true })
      .then(h => h || d.add(new Request(f, { cache: 'no-cache' })))
      .catch(err => console.warn('[sw] data precache failed', f, err))));
    await self.skipWaiting();
  })());
});
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });
/* حرس القشرة (١٤ ديسمبر): ممنوع يمسح كاش قديم قبل ما يتأكد إن كاش البيلد الجديد فيه index.html.
   لو الجديد فاضي (تثبيت والجهاز أوفلاين أو النت ضعيف) بينقل القشرة من أحدث كاش قديم الأول،
   عشان التنقّل ما يقعش على صفحة «التطبيق ما فتحش صح» زي ما حصل فعلًا على أجهزة المستخدمين. */
async function __shellGuard() {
  try {
    const cur = await caches.open(CACHE);
    if ((await cur.match('index.html', { ignoreSearch: true })) || (await cur.match('./', { ignoreSearch: true }))) return true;
    const olds = (await caches.keys()).filter(k => k.indexOf('kat-') === 0 && k !== CACHE && k !== 'DATA_CACHE');
    for (const k of olds) {
      try {
        const oc = await caches.open(k);
        for (const rq of await oc.keys()) { try { const v = await oc.match(rq); if (v) await cur.put(rq, v); } catch (e) { } }
      } catch (e) { }
      if (await cur.match('index.html', { ignoreSearch: true })) return true;
    }
    return false;
  } catch (e) { return false; }
}
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    await __shellGuard();
    for (const k of await caches.keys()) if (k.startsWith('kat-') && k !== CACHE && k !== DATA_CACHE) await caches.delete(k);
    /* تنضيف الكاشات الفاضية: نسخة قديمة من fromCaches كانت بتنشئ كاش لكل اسم في PREV
       (caches.open بينشئ لو مش موجود)، فالأجهزة عندها مئات الكاشات الفاضية. بنمسحها هنا. */
    for (const k of await caches.keys()) {
      if (k !== DATA_CACHE && !k.startsWith('kat-')) continue;
      try { const c = await caches.open(k); if ((await c.keys()).length === 0) await caches.delete(k); } catch (e) { }
    }
    await self.clients.claim();
  })());
  /* الملفات الكبيرة بعد التفعيل، مش قبله: التفعيل مايستناش ٧.٩ ميجا. */
  e.waitUntil((async () => {
    try {
      const d = await caches.open(DATA_CACHE);
      for (const f of DATA_LATER) {
        try {
          if (await d.match(f, { ignoreSearch: true })) continue;
          const r = await fetch(new Request(f, { cache: 'no-cache' }));
          if (r && r.ok && r.type === 'basic') await d.put(f, r);
        } catch (err) { }
      }
    } catch (e2) { }
  })());
});

/* إصلاح ذاتي للقشرة: iOS بيمسح الكاش من غير ما يمسح الـSW. لو التنقل لقى القشرة ناقصة،
   بنعيد تعبئتها مرة واحدة. العلامة بتتحفظ في كاش منفصل (sw-heal) وبتتشال بعد النجاح،
   فمفيش تكرار في كل تنقل — ولو الكاش اتمسح تاني، العلامة بتكون اتمسحت معاه فيشتغل تاني. */
let healing = false;
async function healShell() {
  if (healing) return;
  healing = true;
  try {
    const c = await caches.open(CACHE);
    const has = (await c.match('index.html', { ignoreSearch: true })) || (await c.match('./', { ignoreSearch: true }));
    if (has) return;
    const fc = await caches.open('sw-heal');
    const flag = 'kat-4f9a2c1b73';
    const prev = await fc.match(flag);
    const last = prev ? +(await prev.text() || 0) : 0;
    if (last && Date.now() - last < 6 * 3600e3) return;
    await fc.put(flag, new Response(String(Date.now())));
    try {
      const c2 = await caches.open(CACHE);
      await Promise.all(FILES.map(u => c2.add(new Request(u, { cache: 'no-cache' })).catch(() => 0)));
    } catch (e) { }
  } catch (e) { } finally { healing = false; }
}

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  /* ٢٥ ديسمبر ٢٠٢٦: فحص البيلد يقرأ الشبكة مش الكاش، والرد الطازة بيصلّح القشرة تحت المفتاحين. */
  if (r.headers.get('X-Build-Check') === '1') {
    e.respondWith(fetch(new Request(r.url, { cache: 'no-store' })).then(n => {
      if (n && n.ok) { const a = n.clone(), b = n.clone(); caches.open(CACHE).then(c => { c.put('index.html', a).catch(() => { }); c.put('./', b).catch(() => { }); }).catch(() => { }); }
      return n;
    }).catch(() => caches.open(CACHE).then(c => c.match('index.html', { ignoreSearch: true })).then(h => h || Response.error())));
    return;
  }
  if (r.mode === 'navigate') {
    /* ٢٧ ديسمبر ٢٠٢٦: صفحة الطباعة المستقلة ملف لوحده مش قشرة التطبيق — أوفلاين تيجي من الكاش
       (قبل كده كل تنقّل كان بيرجّع index.html، فصفحة الطباعة كانت تفتح على التطبيق). */
    if (/\/print\.html$/.test(new URL(r.url).pathname)) {
      e.respondWith((async () => {
        try { const c = await caches.open(CACHE); const hit = await c.match('print.html', { ignoreSearch: true }); if (hit) return hit; } catch (err) { }
        try { const res = await fetch(r, { cache: 'no-cache' }); if (res && res.ok) return res; } catch (err) { }
        return offline();
      })());
      return;
    }
    healShell(); e.respondWith(navigation(r)); return;
  }
  e.respondWith((async () => {
    /* كل ملفات البيانات (data/): الشبكة الأول دايمًا، والكاش احتياطي أوفلاين.
       كانت العظات بس هي اللي كده، وباقي ملفات data/ كانت الكاش الأول، فأي تحديث
       في verses.json أو days.json كان ممكن ما يوصلش لجهاز عنده كاش قديم.
       العظات محفوظة كمان في IndexedDB بمراجعة، فمفيش تعارض. */
    if (new URL(r.url).pathname.indexOf('/data/') !== -1) {
      /* أوفلاين: كاش على طول، من غير أي محاولة شبكة تفشل (١٧ ديسمبر ٢٠٢٦) */
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        const c0 = await fromData(r);
        return c0 || new Response('{}', { status: 504, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
      }
      try {
        const res = await fetch(r, { cache: 'no-cache' });
        if (res && res.ok && res.type === 'basic') {
          /* الكتابة لازم تخلص قبل ما الرد يرجع: من غير await كان الـSW بيتقفل
             والكتابة بتضيع، فالصفحة تشتغل أونلاين والملف ما يدخلش الكاش. */
          try { const d = await caches.open(DATA_CACHE); await d.put(r, res.clone()); }
          catch (err) { console.warn('[sw] data put failed', r.url, err); }
          return res;
        }
      } catch (_) { }
      const old = await fromData(r);
      return old || new Response('{}', { status: 504, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
    }
    /* b17: الكود (CSS/JS) الشبكة الأول بمهلة، والكاش احتياطي. */
    if (/\.(css|js)$/.test(new URL(r.url).pathname)) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        let off = null;
        try { const c0 = await caches.open(CACHE); off = await c0.match(r, { ignoreSearch: true }); } catch (err) { }
        if (!off) off = await fromCaches(r);
        /* ٢٢ ديسمبر ٢٠٢٦: كان بيرجّع offline() (HTML) لأصل CSS/JS → المتصفح يرفضه.
           بقى يرجّع رد فاضي بنوعه الصح. */
        return off || new Response('', { status: 504, headers: { 'Content-Type': /\.css$/.test(new URL(r.url).pathname) ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8' } });
      }
      try {
        const res = await Promise.race([
          fetch(bustReq(r)),
          new Promise((_, rej) => setTimeout(() => rej(new Error('net-timeout')), 1200))
        ]);
        if (res && res.ok && res.type === 'basic') {
          try { const c = await caches.open(CACHE); await c.put(r, res.clone()); } catch (err) { }
          return res;
        }
      } catch (_) { }
      /* الأوفلاين: ملفات الكود بتتاخد من كاش البيلد الحالي بس، عشان مايحصلش خلط
         نسخة جديدة من index.html مع app.js قديم من كاش بيلد سابق. */
      let cached = null;
      try { const c = await caches.open(CACHE); cached = await c.match(r, { ignoreSearch: true }); } catch (err) { }
      if (!cached) cached = await fromCaches(r);
      return cached || offline();
    }
    const hit = await fromCaches(r);
    if (hit) return hit;
    try {
      const res = await fetch(r);
      if (res && res.ok && res.type === 'basic') {
        try { const c = await caches.open(CACHE); await c.put(r, res.clone()); }
        catch (err) { console.warn('[sw] shell put failed', r.url, err); }
      }
      return res;
    } catch (_) { return offline(); }
  })());
});
