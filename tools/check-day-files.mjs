// فحص ملفات الأيام في data/sermons: الشكل القديم (sel.items) والجديد (sel.sermons).
// الاستخدام: node tools/check-day-files.mjs
// يتحقق من: ٧ عظات · كل عظة ٥-٨ عناصر (عدد قراءات اليوم) · مفيش خانة فاضية · بنود كل عظة بترتيب خانات اليوم · n = الترتيب+1 · الحقول المطلوبة (slot/ref/v/x) · المرجع سليم وموجود في verses.json
// ملاحظة (قرار المالك ١٣ ديسمبر): الحد الأدنى ٤ بنود للعظة والأقصى ٨ — بنود كل عظة هي بنود عظة الكوربس نفسها، والكوربس مش دايمًا متساوي.
// ملاحظة (قرار المالك ١٣ ديسمبر): أيام البصخة ٢٦–٣٠ أبريل ٢٠٢٧ عدد البنود مفتوح (بالساعات)، والحد الأدنى ٥ بس.
// ملاحظة: gl مش مطلوب — اتشال من الشكل بقرار المالك (هدف اليوم بيظهر مرة واحدة فوق الصفحة).
import fs from 'node:fs';

const D = JSON.parse(fs.readFileSync(new URL('../data/days.json', import.meta.url)));
const V = JSON.parse(fs.readFileSync(new URL('../data/verses.json', import.meta.url)));
const G = JSON.parse(fs.readFileSync(new URL('../data/goals.json', import.meta.url)));
const DIR = new URL('../data/sermons/', import.meta.url);
/* خريطة القراءات: عدد خانات كل يوم ومراجعها — الفاحص بيقارن عناصر كل عظة بخانات اليوم نفسها
   بدل ما يفترض رقم ثابت. لو الملف مش موجود بيرجع للحدود العامة. */
let MAP = null;
try {
  const mm = JSON.parse(fs.readFileSync(new URL('../data/readings-map.json', import.meta.url)));
  MAP = new Map((mm.days || []).map(d => [d.date, (d.items || []).map(i => ({ slot: i.slot, ref: i.ref }))]));
} catch { MAP = null; }

const AR = '٠١٢٣٤٥٦٧٨٩';
const toEN = s => String(s).replace(/[٠-٩]/g, d => AR.indexOf(d));
const norm = s => String(s).trim().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');
const nameToNum = {};
for (const [num, name] of Object.entries(D.books)) nameToNum[norm(toEN(name))] = +num;
/* 2026-12-16 · إصلاح جدول أسماء الأسفار: المراجع في البيانات بتكتب «العدد» و«اللاويين»
   بينما days.json.books فيها «عدد» و«لاويين» من غير «ال»، فالمقارنة كانت بتفشل
   على أسماء سليمة عربيًا (٨ مراجع العدد + ١ اللاويين). التغيير: المقارنة بتجرّب
   الاسم زي ما هو، وبعدين من غير «ال» البادئة. البيانات نفسها ما اتلمستش. */
function findBook(raw) {
  const b0 = norm(toEN(raw));
  const variants = [b0];
  if (b0.startsWith('ال')) variants.push(b0.slice(2));
  for (const b of variants) {
    if (nameToNum[b]) return nameToNum[b];
    const m = b.match(/^([123])\s+(.+)$/);
    if (m && nameToNum[m[1] + ' ' + m[2]]) return nameToNum[m[1] + ' ' + m[2]];
    const m2 = b.match(/^(.+?)\s+([123])$/);
    if (m2 && nameToNum[m2[2] + ' ' + m2[1]]) return nameToNum[m2[2] + ' ' + m2[1]];
  }
  return null;
}
function refRanges(ref) {
  const s = toEN(String(ref)).trim().replace(/،/g, ',');
  const m = s.match(/^(.+?)\s+([0-9].*)$/);
  if (!m) return null;
  const bookRaw = m[1].trim(), nums = m[2];
  const out = []; let cur = null;
  for (const seg of nums.split(',').map(x => x.trim()).filter(Boolean)) {
    const cross = seg.match(/^(\d+)\s*:\s*(\d+)\s*-\s*(\d+)\s*:\s*(\d+)$/);
    if (cross) { const [c1, v1, c2, v2] = cross.slice(1).map(Number); for (let c = c1; c <= c2; c++) out.push([c, c === c1 ? v1 : 1, c === c2 ? v2 : 999]); continue; }
    const mm = seg.match(/^(\d+)\s*:\s*(.+)$/);
    if (mm) { cur = +mm[1]; for (const p of mm[2].split(',').map(x => x.trim())) { const r = p.match(/^(\d+)\s*-\s*(\d+)$/); if (r) out.push([cur, +r[1], +r[2]]); else if (/^\d+$/.test(p)) out.push([cur, +p, +p]); } continue; }
    if (cur !== null) { const r = seg.match(/^(\d+)\s*-\s*(\d+)$/); if (r) out.push([cur, +r[1], +r[2]]); else if (/^\d+$/.test(seg)) out.push([cur, +seg, +seg]); }
  }
  return { bookRaw, out };
}
function checkRef(ref) {
  const p = refRanges(ref);
  if (!p) return 'مرجع مش مفهوم';
  const book = findBook(p.bookRaw);
  if (!book) return 'اسم سفر غير معروف: ' + p.bookRaw;
  const bd = V[String(book)];
  if (!bd) return 'السفر مش في verses.json: ' + p.bookRaw;
  const chapters = Object.keys(bd).length;
  for (const [c, v1, v2] of p.out) {
    if (c > chapters) return `إصحاح ${c} أكبر من ${chapters} في ${p.bookRaw}`;
    const ch = bd[String(c)];
    if (!ch) return `الإصحاح ${c} مش موجود في ${p.bookRaw}`;
    const n = Object.keys(ch).length;
    if (v2 !== 999 && v2 > n) return `الآية ${v2} أكبر من ${n} في ${p.bookRaw} ${c}`;
  }
  return null;
}

/* مقارنة مرجع العظة بمرجع قراءة اليوم: نفس السفر ونفس الإصحاح، والآية جوه مدى قراءة اليوم */
function refParts(ref) {
  return String(ref).split('·').map(x => x.trim()).filter(Boolean).map(part => {
    const m = part.match(/^(.+?)\s+(\d+):\s*(.+)$/);
    if (!m) return null;
    const book = norm(toEN(m[1].trim()));
    const nums = toEN(m[3]).replace(/\s/g, '').split(',').filter(Boolean);
    const ranges = []; let chapter = +m[2];
    for (const seg of nums) {
      const r = seg.match(/^(\d+):(\d+)-(\d+)$/);
      if (r) { chapter = +r[1]; ranges.push([+r[2], +r[3]]); continue; }
      const r2 = seg.match(/^(\d+):(\d+)$/);
      if (r2) { chapter = +r2[1]; ranges.push([+r2[2], +r2[2]]); continue; }
      const r3 = seg.match(/^(\d+)-(\d+)$/);
      if (r3) { ranges.push([+r3[1], +r3[2]]); continue; }
      if (/^\d+$/.test(seg)) ranges.push([+seg, +seg]);
    }
    return { book, chapter, ranges };
  }).filter(Boolean);
}
function refInside(itemRef, dayRef) {
  const A = refParts(itemRef), B = refParts(dayRef);
  if (!A.length || !B.length) return true;
  return A.every(a => B.some(b => b.book === a.book && b.chapter === a.chapter &&
    a.ranges.every(([v1, v2]) => b.ranges.some(([d1, d2]) => v1 >= d1 && v2 <= d2))));
}

const REQ = ['slot', 'ref', 'v', 'x'];
const OPEN_COUNT = new Set(['2027-04-26', '2027-04-27', '2027-04-28', '2027-04-29', '2027-04-30']);   /* أيام البصخة: عدد البنود مفتوح */
function legacyChecks(key, sermons, add) {
  if (!sermons) { add('مفيش sermons ولا sel'); return; }
  const big = sermons.length === 7 && sermons.every(s => (s.items || []).length === 7);
  if (!big) return;   /* ملفات قديمة منشورة (٢٠ عظة × عناصر مختلفة) — بنعدّها بس */
  sermons.forEach((s, si) => {
    if (!s.t || !String(s.t).trim()) add('عظة بدون عنوان', { sermon: si + 1 });
    if (!s.m || !String(s.m).trim()) add('عظة بدون فكرة (m)', { sermon: si + 1 });
    (s.items || []).forEach((it, ii) => {
      const slot = it.slot || it.s;
      for (const k of ['ref', 'v', 'x']) if (!it[k] || !String(it[k]).trim()) add(`العنصر ناقص ${k}`, { sermon: si + 1, item: ii + 1 });
      if (!slot || !String(slot).trim()) add('العنصر ناقص خانة القراءة (s/slot)', { sermon: si + 1, item: ii + 1 });
      if (it.ref) { const e = checkRef(it.ref); if (e) add(e, { sermon: si + 1, item: ii + 1, ref: it.ref }); }
      if (it.s && !it.slot) add('الشكل القديم: خانة القراءة اسمها s مش slot', { sermon: si + 1, item: ii + 1 });
    });
  });
}
const problems = [];
const seen = [];
let v2days = 0, v1days = 0, skipped = 0, items = 0;

for (const f of fs.readdirSync(DIR).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort()) {
  const key = f.replace('.json', '');
  const j = JSON.parse(fs.readFileSync(new URL(f, DIR)));
  const sel = j.sel;
  const add = (why, extra = {}) => problems.push({ day: key, why, ...extra });
  const legacy = Array.isArray(j.sermons) ? j.sermons : null;
  if (!sel && !legacy) { skipped++; continue; }
  if (sel && !sel.items && !sel.sermons) {
    add('sel موجود بس مفيهوش items ولا sermons — الشكل مش معروف');
    skipped++;
    continue;
  }
  if (!sel) {
    // شكل قديم: عظات في sermons العلوي بس
    legacyChecks(key, legacy, add);
    skipped++;
    continue;
  }
  if (!sel.goal_key) add('مفيش goal_key');
  else if (!(sel.goal_key in (G.days || {}))) add('goal_key مش في goals.json: ' + sel.goal_key);

  if (sel.sermons) {
    v2days++;
    /* عدد العظات المسموح ٧ إلى ١٠: الأيام القديمة ٧، والشكل الجديد المعتمد ١٠ */
    if (sel.sermons.length < 7 || sel.sermons.length > 10) add(`عدد العظات ${sel.sermons.length} برّه المدى ٧–١٠`);
    const seqs = [];
    sel.sermons.forEach((s, si) => {
      if (!s.t || !String(s.t).trim()) add('عظة بدون عنوان', { sermon: si + 1 });
      if (s.n !== undefined && +s.n !== si + 1) add(`n=${s.n} مش ${si + 1}`, { sermon: si + 1 });
      if (!s.m || !String(s.m).trim()) add('عظة بدون فكرة (m)', { sermon: si + 1 });
      const its = s.items || [];
      /* عدد العناصر = عدد قراءات اليوم نفسه من خريطة القراءات، والخانات بترتيبها ومراجعها */
      const expect = MAP && MAP.get(key) ? MAP.get(key) : null;
      if (expect && !OPEN_COUNT.has(key)) {
        if (its.length !== expect.length) add(`عناصر العظة ${its.length} مش ${expect.length} (عدد قراءات اليوم)`, { sermon: si + 1 });
        else its.forEach((it, ii) => {
          if (String(it.slot || '').trim() !== expect[ii].slot) add(`خانة ${ii + 1} اسمها «${it.slot}» والمتوقّع «${expect[ii].slot}»`, { sermon: si + 1 });
          else if (!refInside(it.ref, expect[ii].ref)) add(`مرجع الخانة ${ii + 1} بره قراءة اليوم (${expect[ii].ref})`, { sermon: si + 1, ref: it.ref });
        });
      } else if (OPEN_COUNT.has(key)) {
        if (its.length < 5) add(`عناصر العظة ${its.length} أقل من ٥`, { sermon: si + 1 });
      } else if (its.length < 4 || its.length > 8) add(`عناصر العظة ${its.length} بره المدى ٤-٨`, { sermon: si + 1 });
      const slots = its.map(it => String(it.slot || '').trim());
      /* أيام البصخة: الساعة الواحدة فيها أكتر من قراءة بنفس اسم الخانة، فالتكرار مقصود ومش بنفحصه */
      if (!OPEN_COUNT.has(key)) {
        if (new Set(slots).size !== slots.length) add('خانة مكررة جوه العظة', { sermon: si + 1 });
        seqs.push({ sermon: si + 1, slots });
      }
      its.forEach((it, ii) => {
        items++;
        for (const k of REQ) if (!it[k] || !String(it[k]).trim()) add(`العنصر ناقص ${k}`, { sermon: si + 1, item: ii + 1 });
        if (!String(it.slot || '').trim()) add('العنصر بخانة فاضية', { sermon: si + 1, item: ii + 1 });
        if (it.ref) { const e = checkRef(it.ref); if (e) add(e, { sermon: si + 1, item: ii + 1, ref: it.ref }); }
      });
    });
    /* ترتيب الخانات: كل عظة لازم تمشي بنفس ترتيب خانات اليوم. لو عظتين اختلفوا في الترتيب بيظهر تعارض (دايرة) */
    const edges = new Map();
    for (const { slots } of seqs) for (let i = 0; i + 1 < slots.length; i++) {
      if (!edges.has(slots[i])) edges.set(slots[i], new Set());
      edges.get(slots[i]).add(slots[i + 1]);
    }
    const state = new Map();  /* 1 = في الطريق · 2 = خلص */
    let cycle = null;
    const walk = (n, trail) => {
      if (cycle) return;
      state.set(n, 1);
      for (const m of edges.get(n) || []) {
        if (state.get(m) === 1) { cycle = [...trail, n, m]; return; }
        if (!state.get(m)) walk(m, [...trail, n]);
        if (cycle) return;
      }
      state.set(n, 2);
    };
    for (const n of edges.keys()) { if (!state.get(n)) walk(n, []); if (cycle) break; }
    if (cycle) add(`ترتيب الخانات متعارض بين العظات: ${cycle.join(' ← ')}`);
    seen.push(key);
  } else {
    v1days++;
    if (sel.items.length !== 7) add(`عدد العناصر ${sel.items.length} مش ٧`);
    sel.items.forEach((it, ii) => {
      items++;
      for (const k of REQ) if (!it[k] || !String(it[k]).trim()) add(`العنصر ناقص ${k}`, { item: ii + 1 });
      if (it.ref) { const e = checkRef(it.ref); if (e) add(e, { item: ii + 1, ref: it.ref }); }
    });
    seen.push(key);
  }
}
console.log(`ملفات: ${v1days} بالشكل القديم · ${v2days} بالشكل الجديد · ${skipped} من غير عظات · عناصر ${items}`);
if (problems.length) {
  for (const p of problems.slice(0, 40)) console.log('✗', JSON.stringify(p));
  console.log(`\n${problems.length} مشكلة ❌`);
  process.exit(1);
}
console.log('كل ملفات الأيام سليمة ✅');
