// Service worker: يخزّن التطبيق كله عند أول فتح ليعمل بدون إنترنت.
const BUILD = 'e5a8b2d3f2';
const CACHE = 'kat-' + BUILD;
const FILES = ['./', 'index.html', 'style.css', 'coptic.js', 'seasons.js', 'app.js', 'appbar.css', 'appbar.js', 'manifest.webmanifest',
  'data/days.json', 'fonts/amiri400.woff2', 'fonts/amiri700.woff2', 'fonts/ruqaa400.woff2', 'fonts/ruqaa700.woff2', 'fonts/naskh.woff', 'fonts/kufi.woff',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png'];
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'no-cache'})))));
});
/* الملفات الكبيرة (٢٠ ميجا) ما بقتش في التثبيت: بتتنزّل في الخلفية واحد ورا التاني بعد ما الصفحة تفتح،
   فمابتزاحمش رسم الصفحة ولا أول فتح. اللي يتطلب قبل كده بيجي من الشبكة وبيتخزن زي ما هو. */
const LAZY = ['data/med.json', 'data/verses.json', 'data/sermons.json'];
async function fillLazy() {
  const c = await caches.open(CACHE);
  for (const f of LAZY) {
    try {
      const hit = await c.match(f, { ignoreSearch: true });
      if (hit) continue;
      const r = await fetch(new Request(f));
      if (r && r.ok) await c.put(f, r.clone());
    } catch (err) { }
  }
}
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('kat-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
    await new Promise(r => setTimeout(r, 8000));
    await fillLazy();
  })());
});
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(r, {ignoreSearch: true});
    if (hit) return hit;
    try {
      const res = await fetch(r);
      if (res && res.ok && res.type === 'basic') c.put(r, res.clone());   // ما يُطلب لاحقًا (السنكسار) يُخزَّن ليعمل بدون إنترنت
      return res;
    }
    catch (_) { return (r.mode === 'navigate' && await c.match('index.html')) || Response.error(); }
  })());
});
