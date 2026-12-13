#!/usr/bin/env node
// check-ref-bidi.mjs — فحص اتجاه المراجع (bidi).
//
// القاعدة: المرجع بيتقري من اليمين للشمال زي المطبوع — اسم السفر، وبعده الإصحاح (أقصى اليمين)،
// وبعده الأعداد بتتقدم ناحية الشمال، وكل رقم جوّاه بيتقري LTR. المدى «١٠-١١» مايتقلبش،
// والترتيب الطقسي «٦٣: ٦، ٣، ٤» بيفضل زي المصدر.
//
// الفحص بيقيس إحداثيات x الحقيقية لكل رقم في المتصفح (markup زي اللي app.js بيطلعه، وCSS بتاع التطبيق):
//   ١) جوه كل bdi: x بيكبر مع ترتيب الحروف (الرقم نفسه LTR).
//   ٢) بين الـbdi: x بيصغر مع ترتيب المرجع (الإصحاح أقصى اليمين).
// وبيتأكد كمان إن app.js/style.css لسه بيطلعوا الشكل الصح (كل رقم في bdi لوحده، margin على الأول بس).
//
// الاستخدام:
//   node tools/check-ref-bidi.mjs
//   node tools/check-ref-bidi.mjs --dates 2027-10-10,2027-09-19
// لو مفيش متصفح: الفحص البنيوي بس، والباقي «تخطي».
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const problems = [];
const notes = [];

// ===== ١) فحص بنيوي على الكود =====
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
if (/'<bdi dir="ltr">' \+ esc\(num\) \+ '<\/bdi>'/.test(app)) problems.push({ where: 'app.js', why: 'المرجع كله في bdi واحد — لازم كل رقم في bdi لوحده' });
if (!/num\.split\(\/\(\\s\*\[:،\]/.test(app)) problems.push({ where: 'app.js', why: 'مفيش تقسيم المرجع لأرقام مستقلة' });
if (!/unicode-bidi:isolate-override!important/.test(css)) problems.push({ where: 'style.css', why: 'قاعدة isolate-override مش موجودة' });
if (/\.sec\.goal \.gref bdi\{margin-inline-start:\.3em\}/.test(css)) problems.push({ where: 'style.css', why: 'margin على كل bdi — لازم على أول واحد بس (:first-of-type)' });

// ===== ٢) المراجع الحقيقية من goals.json =====
const G = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/goals.json'), 'utf8'));
const argIdx = process.argv.indexOf('--dates');
const DATES = (argIdx > -1 ? process.argv[argIdx + 1] || '' : '').split(',').map(s => s.trim()).filter(Boolean);
const dates = DATES.length ? DATES : Object.keys(G.days).slice(-4);
const refs = [];
for (const d of dates) {
  const day = G.days[d];
  if (!day) { problems.push({ where: d, why: 'اليوم مش موجود في goals.json' }); continue; }
  for (const el of day.elements) {
    const ref = String(el.ref || '').trim();
    if (!/[٠-٩]/.test(ref)) continue;
    const m = ref.match(/^(.*?)\s*([٠-٩][٠-٩\s:،\-]*)$/);
    if (!m) { problems.push({ where: d + ' / ' + el.slot, ref, why: 'مش قادر أفصل اسم السفر عن الأرقام' }); continue; }
    refs.push({ date: d, slot: el.slot, book: m[1], num: m[2] });
  }
}

// نفس اللي app.js بيعمله: كل رقم في bdi لوحده، والفواصل نص عادي
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const refMarkup = ({ book, num }) => esc(book) + ' ' + num.split(/(\s*[:،]\s*)/).filter(x => x !== '')
  .map(x => /[٠-٩0-9]/.test(x) ? '<bdi dir="ltr">' + esc(x.trim()) + '</bdi>' : x).join('');

// ===== ٣) القياس في المتصفح =====
const loadPuppeteer = () => {
  for (const c of [process.env.PUPPETEER_MODULE, 'puppeteer-core', 'puppeteer', '/tmp/pp/node_modules/puppeteer-core'].filter(Boolean)) {
    try { return require(c); } catch { }
  }
  return null;
};
const CHROME = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean).find(p => fs.existsSync(p));
const pp = loadPuppeteer();

if (!pp || !CHROME || !refs.length) {
  notes.push('تخطي القياس: ' + (!pp ? 'مكتبة المتصفح مش متاحة' : !CHROME ? 'مفيش متصفح' : 'مفيش مراجع') + ' — الفحص البنيوي اشتغل بس');
} else {
  const html = '<!doctype html><meta charset="utf-8"><style>' + css +
    '\nbody{direction:rtl;font:16px/1.9 "Noto Naskh Arabic",sans-serif}</style>' +
    '<div class="sec goal"><ul class="gelist">' + refs.map(r =>
      '<li class="gel"><span class="gslot">' + esc(r.slot) + '</span><span class="gref">' + refMarkup(r) + '</span></li>').join('') +
    '</ul></div><div class="rd">' + refs.map(r => '<span class="refs"><span>' + refMarkup(r) + '</span></span>').join('') + '</div>' +
    // الشكل الغلط (مرجع كله في bdi واحد) — للتحقق إن الفحص فعلًا بيكشف القلب
    '<div class="sec goal"><ul class="gelist">' + refs.map(r =>
      '<li class="gel"><span class="gslot">bad</span><span class="gref">' + esc(r.book) + ' <bdi dir="ltr">' + esc(r.num) + '</bdi></span></li>').join('') + '</ul></div>';
  const browser = await pp.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 900, deviceScaleFactor: 1 });
    await page.setContent(html, { waitUntil: 'load' });
    const rows = await page.evaluate(() => {
      const out = [];
      document.querySelectorAll('.gref, .refs').forEach((g, gi) => {
        const bds = [...g.querySelectorAll('bdi')];
        if (bds.length < 2) return;
        out.push({
          i: gi, ref: g.textContent.replace(/\s+/g, ' ').trim(),
          boxes: bds.map(bd => {
            const t = bd.textContent, n = bd.firstChild, xs = [];
            for (let i = 0; i < t.length; i++) {
              const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1);
              const rc = r.getClientRects();
              xs.push(rc.length ? Math.round(rc[0].left) : null);
            }
            return { text: t, xs, left: Math.round(bd.getBoundingClientRect().left) };
          })
        });
      });
      return out;
    });
    let n = 0;
    for (const row of rows) {
      n++;
      row.boxes.forEach(b => {
        const xs = b.xs.filter(x => x !== null);
        for (let i = 1; i < xs.length; i++) if (xs[i] <= xs[i - 1]) { problems.push({ ref: row.ref, why: 'الرقم نفسه مش LTR جوه bdi «' + b.text + '»', xs: b.xs }); break; }
      });
      for (let i = 1; i < row.boxes.length; i++) if (row.boxes[i].left >= row.boxes[i - 1].left) {
        problems.push({ ref: row.ref, why: 'الإصحاح مش أقصى اليمين', lefts: row.boxes.map(b => b.text + '@' + b.left) });
        break;
      }
    }
    notes.push('اتقاس ' + n + ' مرجع (هدف اليوم + القراءات) من ' + dates.join(' · '));
    // تحقق إن الفحص مش فاضي: الشكل القديم (bdi واحد) لازم يطلع الإصحاح على الشمال
    const blind = await page.evaluate(() => {
      const out = [];
      document.querySelectorAll('.gref').forEach(g => {
        const bd = g.querySelector('bdi');
        const slotEl = g.querySelector('.gslot');
        if (!bd || g.querySelectorAll('bdi').length !== 1 || !slotEl || slotEl.textContent.trim() !== 'bad') return;
        const t = bd.textContent, n = bd.firstChild, xs = [];
        for (let i = 0; i < t.length; i++) {
          const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1);
          const rc = r.getClientRects();
          if (rc.length) xs.push(Math.round(rc[0].left));
        }
        if (xs.length) out.push({ ref: t, first: xs[0], min: Math.min(...xs), max: Math.max(...xs) });
      });
      return out;
    });
    const notDetected = blind.filter(b => b.first > b.min);
    if (blind.length && notDetected.length === 0) {
      problems.push({ why: 'الفحص مش بيكشف القلب: الشكل القديم (bdi واحد) ماطلعش الإصحاح على الشمال', sample: blind.slice(0, 3) });
    }
  } finally {
    await browser.close();
  }
}

if (problems.length) {
  console.error('فشل: ' + problems.length + ' مشكلة في اتجاه المراجع');
  console.error(JSON.stringify(problems.slice(0, 12), null, 1));
  process.exit(1);
}
console.log(notes.join('\n'));
console.log('نجح: كل رقم LTR جوه bdi، والإصحاح أقصى اليمين، والترتيب زي المصدر · 0 مشكلة');
