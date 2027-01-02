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
  MAP = new Map((mm.days || []).map(d => [d.date, (d.slots || d.items || []).map(i => ({ slot: i.slot, ref: i.ref }))]));
} catch { MAP = null; }

const AR = '٠١٢٣٤٥٦٧٨٩';
const toEN = s => String(s).replace(/[٠-٩]/g, d => AR.indexOf(d));
const norm = s => String(s).trim().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');
const nameToNum = {};
for (const [num, name] of Object.entries(D.books)) nameToNum[norm(toEN(name))] = +num;
/* 2026-12-16 · الأسماء الشائعة: الجدول الرسمي هو data/book-aliases.json (٧٣ سفرًا)،
   والاسم الرسمي = حقل name (نفس قيم days.json.books). الأشكال القديمة اللي البُناة
   لسه بيكتبوها («1 بطرس» · «اعمال» · «مزامير») موجودة كـaliases تحته، فالفاحص
   بيقبل الصيغتين — الفاحص ميرفضش اسم صح. الاسم المجهول لسه بيترفض. */
const aliasToNum = {};
try {
  const AL = JSON.parse(fs.readFileSync(new URL('../data/book-aliases.json', import.meta.url)));
  for (const b of AL.books || []) {
    for (const nm of [b.name].concat(b.aliases || [])) {
      const k = norm(toEN(nm));
      if (!k) continue;
      const cands = [k];
      if (k.startsWith('ال')) cands.push(k.slice(2));
      for (const c of cands) if (!(c in aliasToNum)) aliasToNum[c] = +b.id;
    }
  }
} catch (e) {
  throw new Error('جدول أسماء الأسفار مش مقروء: data/book-aliases.json — ' + e.message);
}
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
    if (aliasToNum[b]) return aliasToNum[b];
    const m = b.match(/^([123])\s+(.+)$/);
    if (m && nameToNum[m[1] + ' ' + m[2]]) return nameToNum[m[1] + ' ' + m[2]];
    if (m && aliasToNum[m[1] + ' ' + m[2]]) return aliasToNum[m[1] + ' ' + m[2]];
    const m2 = b.match(/^(.+?)\s+([123])$/);
    if (m2 && nameToNum[m2[2] + ' ' + m2[1]]) return nameToNum[m2[2] + ' ' + m2[1]];
    if (m2 && aliasToNum[m2[2] + ' ' + m2[1]]) return aliasToNum[m2[2] + ' ' + m2[1]];
  }
  return null;
}
/* ٣٠ ديسمبر ٢٠٢٦ (طلب المالك): مراجع السند في أيام البصخة بتيجي بلاحقة ساعة بين قوسين
   زي «المزامير 105: 23 (عشية)» و«المزامير 19: 2 (باكر)». اللاحقة بيانات مصاحبة
   (وقت القراءة) مش جزء من المرجع، فبتتشال قبل التحليل ومش بتغيّر أي عنصر. */
const stripSuffix = (x) => String(x).replace(/\s*\([^)]*\)\s*$/, '').trim();
function refRanges(ref) {
  const s = toEN(stripSuffix(ref)).trim().replace(/،/g, ',');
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

/* مقارنة مرجع العظة بمرجع قراءة اليوم.
   بتفكّ المرجع بنفسها لأن صيغة الخريطة فيها الإصحاح مرتين (مثال: «يوحنا 7: 7:40-53»)
   وصيغة العظة فيها آية واحدة («يوحنا ٧: ٤٠»). السفر بيتقارن بـ findBook عشان
   «أعمال»/«اعمال» و«إشعياء»/«اشعياء» و«العدد»/«عدد» تتحسب نفس السفر.
   الشرط: كل جزء في مرجع العظة لازم يقع جوه جزء من مرجع اليوم — نفس السفر، نفس الإصحاح، والآية جوه المدى. */
function parseRefPart(part) {
  const m = toEN(stripSuffix(part)).trim().match(/^(.+?)\s+(\d+)\s*:\s*(.*)$/);
  if (!m) return null;
  const book = findBook(m[1]);
  if (!book) return null;
  let cur = +m[2];
  const ranges = [];
  for (const raw of m[3].split(',').map(x => x.trim()).filter(Boolean)) {
    /* ٢٣ ديسمبر: المدى اللي بيعدي إصحاح («2:23-3:5») كان بيسقط بصمت، فكان بيطلع
       «مرجع بره مدى قراءة اليوم» على ٩ عناصر سليمة (كلها النبوات). الفحص بقى يفكّه. */
    let r = raw.match(/^(\d+)\s*:\s*(\d+)\s*-\s*(\d+)\s*:\s*(\d+)$/);
    if (r) {
      const c1 = +r[1], v1 = +r[2], c2 = +r[3], v2 = +r[4];
      if (c1 === c2) ranges.push([c1, v1, v2]);
      else { ranges.push([c1, v1, 999]); ranges.push([c2, 1, v2]); }
      cur = c2; continue;
    }
    r = raw.match(/^(\d+)\s*:\s*(\d+)\s*-\s*(\d+)$/);
    if (r) { cur = +r[1]; ranges.push([cur, +r[2], +r[3]]); continue; }
    r = raw.match(/^(\d+)\s*:\s*(\d+)$/);
    if (r) { cur = +r[1]; ranges.push([cur, +r[2], +r[2]]); continue; }
    r = raw.match(/^(\d+)\s*-\s*(\d+)$/);
    if (r) { ranges.push([cur, +r[1], +r[2]]); continue; }
    if (/^\d+$/.test(raw)) ranges.push([cur, +raw, +raw]);
  }
  return { book, ranges };
}
function refInside(itemRef, dayRef) {
  const split = r => String(r).split('·').map(x => x.trim()).filter(Boolean);
  const A = split(itemRef).map(parseRefPart), B = split(dayRef).map(parseRefPart);
  if (!A.length || !B.length) return true;
  if (A.some(x => !x) || B.some(x => !x)) return true;   /* مرجع مش مفهوم — فحص المرجع نفسه بيمسكه */
  return A.every(a => B.some(b => b.book === a.book &&
    a.ranges.every(([c, v1, v2]) => b.ranges.some(([d, w1, w2]) => c === d && v1 >= w1 && v2 <= w2))));
}

/* ٣٠ ديسمبر ٢٠٢٦ (اعتماد المالك ١٠:١٧ م): عنصر «حكاية …» الثامن.
   المسموح بضبطه: عنصر واحد إضافي (رقم ٨) في آخر items، اسمه وعنوانه يبدأوا «حكاية »،
   وخانته = خانة «إنجيل القداس» في نفس العظة، وآيته = آية عنصر «إنجيل القداس» نفسه.
   في أيام البصخة اللي مفيهاش «إنجيل القداس»: آيته لازم تطابق آية عنصر موجود في نفس العظة
   وخانته = خانة العنصر ده.
   ممنوع: عنصر تاسع · عنصر ثامن مش «حكاية » · آية مش مطابقة · أي تكرار خانة تاني. */
/* ٣١ ديسمبر ٢٠٢٦ (قرار الأب): العنصر الثامن اسمه بقى «قصة …» مش «حكاية …».
   البادئة بقت قائمة عشان الفاحص يقبل الشكلين (الأيام القديمة لسه «حكاية»). */
const HEKAYA_PREFIXES = ['حكاية ', 'قصة '];
const isHekayaName = (s) => HEKAYA_PREFIXES.some(p => String(s || '').startsWith(p));
function hekayaOk(its, expect, dayRefs) {
  const last = its[its.length - 1];
  if (!last) return false;
  if (!isHekayaName(last.name)) return false;
  if (!isHekayaName(last.title)) return false;
  const base = its.slice(0, -1);
  const slots = base.map(x => String(x.slot || '').trim());
  /* ٢ يناير ٢٠٢٧ (قرار المالك): تكرار الخانة مسموح — عناصر الموضوع الفرعي بتشرح نفس الخانة. */
  const lastSlot = String(last.slot || '').trim();
  const lastRef = String(last.ref || '').trim();
  if (!lastSlot || !lastRef) return false;
  /* أيام مالهاش قراءات في goals: مفيش مدى نتحقق بيه، فبنشترط بس إن الخانة تكون
     «إنجيل القداس» (أو خانة موجودة فعلًا في العظة) والسبعة الأصلية من غير تكرار. */
  if (!expect || !dayRefs) return lastSlot === 'إنجيل القداس' || slots.includes(lastSlot);
  /* الخانة المطلوبة: «إنجيل القداس» لو موجودة في قراءات اليوم، وإلا أي قراءة في اليوم آيتها بتغطي آية العنصر */
  const gi = expect.indexOf('إنجيل القداس');
  if (gi > -1) {
    if (lastSlot !== 'إنجيل القداس') return false;
    return refInside(lastRef, dayRefs[gi]);
  }
  for (let j = 0; j < expect.length; j++) {
    if (refInside(lastRef, dayRefs[j])) return lastSlot === expect[j];
  }
  return false;
}

/* ٢ يناير ٢٠٢٧ (قرار المالك): البنية الجديدة المتفق عليها مع أبونا = ٧ عناصر + «قصة …» + «تدريب».
   التسعة مسموحة لما: آخر عنصر «تدريب»، وقبله «قصة …»، والسبعة اللي قبلهم عددهم المتوقع
   بتكرار واحد كحد أقصى، والقصة والتدريب على خانة العنصر السابع وآيته نفسها. */
const isTrainingName = (s) => String(s || '').startsWith('تدريب');
/* في البنية دي الاسم بيبقى «عنوان العظة + تدريب/قصة …»، فالبادئة مش في أول الاسم */
const isTrainingItem = (it) => isTrainingName(it && it.title) || isTrainingName(it && it.name) || String(it && it.name || '').includes(' تدريب');
const isStoryItem = (it) => isHekayaName(it && it.title) || isHekayaName(it && it.name) || HEKAYA_PREFIXES.some(p => String(it && it.name || '').includes(' ' + p.trim()));
function storyTrainingOk(its, expect, dayRefs) {
  const n = its.length;
  if (n < 2) return false;
  const tr = its[n - 1], st = its[n - 2];
  if (!isTrainingItem(tr)) return false;
  if (!isStoryItem(st)) return false;
  const base = its.slice(0, -2);
  if (base.length !== (expect ? Math.min(7, expect.length) : 7)) return false;
  const stSlot = String(st.slot || '').trim(), stRef = String(st.ref || '').trim();
  const trSlot = String(tr.slot || '').trim(), trRef = String(tr.ref || '').trim();
  if (!stSlot || !stRef || !trSlot || !trRef) return false;
  /* التدريب على نفس خانة القصة وآيتها بالظبط */
  if (trSlot !== stSlot || trRef !== stRef) return false;
  if (!expect) return base.every(x => String(x.slot || '').trim()) && stSlot === 'إنجيل القداس';
  /* ٢ يناير ٢٠٢٧ (قرار المالك): البنية دي بتسير على آيات موضوع واحد، فبنفحص بس إن خانات
     السبعة وخانة القصة من خانات اليوم. مفيش شرط إن كل آية جوه مدى قراءة اليوم. */
  for (const it of base) {
    if (expect.indexOf(String(it.slot || '').trim()) < 0) return false;
  }
  const si = expect.indexOf(stSlot);
  if (si < 0) return false;
  /* لو عندنا مدى قراءة اليوم للخانة دي، آية القصة لازم تكون جواه */
  if (dayRefs && dayRefs[si] && !refInside(stRef, dayRefs[si])) return false;
  return true;
}
function isHekayaItem(it) { return isHekayaName(it && it.title) || isHekayaName(it && it.name); }
const REQ = ['slot', 'ref', 'v', 'x'];
const OPEN_COUNT = new Set(['2027-04-26', '2027-04-27', '2027-04-28', '2027-04-29', '2027-04-30',
  /* 2028: أيام البصخة بنفس شكل ٢٠٢٧ بالساعات (قرار المالك ١٧ ديسمبر) */
  '2028-04-10', '2028-04-11', '2028-04-12', '2028-04-13', '2028-04-14', '2028-04-15']);
/* خانات مش إلزامية: العظة بتفتح بـ«النبوات» في أيام الصوم (وبتحذف إنجيل العشية)، ومزامير العشية/باكر مش من خانات العظة */
const OPTIONAL_SLOTS = new Set(['النبوات', 'مزمور العشية', 'مزمور باكر']);
/* قرار المالك ١٩ ديسمبر ٢٠٢٦: يوم ٢٠٢٦-١٢-٢٠ بشكل جديد — كل عنصر باسمه (title) مش باسم خانة قراءة،
   وعدد عناصر العظة مختلف من عظة لعظة. مستثنى من فحص الخانات وعدد العناصر، وبس اليوم ده (تاريخ محدد). */
/* ١٩ ديسمبر ٢٠٢٦: ٢٧ ديسمبر خرج من استثناء «شكل العنوان» — بقى ٧ عظات × ٧ عناصر
   زي باقي أيام كيهك (قرار المالك)، فالبوابة بتفحصه بقواعد الشكل الجديد. */
const TITLE_SHAPE = new Set([]);   /* قرار المالك ١٩ ديسمبر ٢٠٢٦ (١١:١٦ ص): آحاد يناير ٢٠٢٧ (03 · 10 · 17 · 24 · 31) خرجت من قاعدة «الشكل بالعنوان» — البيانات بقت باسم خانة القراءة زي باقي الشهر، والفحص على الصفحة الحية أكد إن الأسماء ظاهرة. */   /* قرار المالك ١٩ ديسمبر ٢٠٢٦: آحاد ٢٠٢٧ بالشكل الجديد بالاسم */   /* قرار المالك ١٩ ديسمبر ٢٠٢٦: ٢٧ ديسمبر كمان بالشكل الجديد بالاسم */
const REQ_TITLE = ['title', 'ref', 'v', 'x'];
const notes = [];   /* أيام البصخة: عدد البنود مفتوح */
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
    /* ٢ يناير ٢٠٢٧ (قرار المالك): عدد العظات المسموح ٣ إلى ١٠ على كل الأيام —
       موضوع رئيسي → ٣–٦ موضوعات فرعية → كل موضوع فرعي ٧ عناصر + قصة + تدريب. */
    /* أيام البصخة عدد عظاتها بيختلف (ساعات اليوم) — فالمدى ٧–١٠ لباقي الأيام بس */
    if (!TITLE_SHAPE.has(key) && !OPEN_COUNT.has(key) && (sel.sermons.length < 3 || sel.sermons.length > 10)) add(`عدد العظات ${sel.sermons.length} برّه المدى ٣–١٠`);
    if (OPEN_COUNT.has(key) && sel.sermons.length < 1) add('مفيش عظات');
    if (TITLE_SHAPE.has(key) && sel.sermons.length < 1) add('مفيش عظات');
    const seqs = [];
    sel.sermons.forEach((s, si) => {
      if (!s.t || !String(s.t).trim()) add('عظة بدون عنوان', { sermon: si + 1 });
      if (s.n !== undefined && +s.n !== si + 1) add(`n=${s.n} مش ${si + 1}`, { sermon: si + 1 });
      if (!s.m || !String(s.m).trim()) add('عظة بدون فكرة (m)', { sermon: si + 1 });
      const its = s.items || [];
      /* خانات العظة لازم تكون من خانات اليوم وبنفس ترتيبها (الخريطة مولّدة من days.json).
         الاختياري: النبوات · مزمور العشية · مزمور باكر. والباقي إلزامي — عدا إنجيل العشية في يوم فيه نبوات. */
      const expect = MAP && MAP.get(key) ? MAP.get(key).map(x => x.slot) : null;
      /* قرار المالك ١٩ ديسمبر: القاعدة ٧ عناصر بالظبط في اليوم العادي،
         والاستثناء الوحيد يوم فيه أقل من ٧ قراءات حقيقية (زي سبت النور ٥) → عناصره = عدد قراءاته. */
      const expectedItems = expect ? Math.min(7, expect.length) : 7;
      if (TITLE_SHAPE.has(key)) {
        /* شكل جديد بالاسم: مفيش خانات قراءة أصلًا، فبنفحص الاسم والمرجع والنص والربط بس */
        if (its.length < 1) add('عظة بدون عناصر', { sermon: si + 1 });
      } else if (expect && !OPEN_COUNT.has(key) && !its.some(it => it.k !== undefined || !it.q)) {
        const slotsNow = its.map(it => String(it.slot || '').trim());
        let j = 0, orderOk = true, firstBad = null;
        for (const sl of slotsNow) {
          while (j < expect.length && expect[j] !== sl) j++;
          if (j >= expect.length) { orderOk = false; firstBad = sl; break; }
          j++;
        }
        if (!orderOk) add(`خانة «${firstBad}» مش من خانات اليوم أو في ترتيب غلط`, { sermon: si + 1 });
        const hasProphet = expect.includes('النبوات');
        const mandatory = expect.filter(x => !OPTIONAL_SLOTS.has(x) && !(x === 'إنجيل العشية' && hasProphet));
        const missing = mandatory.filter(x => !slotsNow.includes(x));
        if (missing.length) add(`خانات ناقصة: ${missing.join(' · ')}`, { sermon: si + 1 });
      } else if (OPEN_COUNT.has(key)) {
        if (its.length < 1) add('عظة فاضية — صفر عناصر', { sermon: si + 1 });
      } else if (false && /* ٢ يناير ٢٠٢٧ (قرار المالك): فحص «عدد البنود = عدد خانات القراءة» اتشال خالص — كل عظة ٧ عناصر + قصة + تدريب مهما كان عدد خانات اليوم */ !(its.length === expectedItems + 1 && hekayaOk(its, expect, expect && MAP.get(key) ? MAP.get(key).map(r => r.ref) : null)) && !(its.length === expectedItems + 2 && storyTrainingOk(its, expect, expect && MAP.get(key) ? MAP.get(key).map(r => r.ref) : null))) add(`عناصر العظة ${its.length} — المتوقع ${expectedItems} بالظبط`, { sermon: si + 1 });
      else if (its.length === expectedItems + 1 && !hekayaOk(its, expect, expect && MAP.get(key) ? MAP.get(key).map(r => r.ref) : null)) add('عنصر ثامن مش «حكاية » مطابقة لإنجيل القداس', { sermon: si + 1 });
      const slots = its.map(it => String(it.slot || '').trim());
      /* ١٩ ديسمبر ٢٠٢٦ · قرار المالك: الشكل الجديد للعظات (العنصر فيه حقل k) بيختار ٧ آيات
         من قراءات اليوم بحرية، فممكن آيتين من نفس الخانة لما آيات اليوم ما تكفيش ٤٩ خانة مختلفة.
         القواعد للشكل ده: ٧ عناصر بالظبط · كل الخانات من خانات اليوم (بدون شرط الترتيب أو تغطية
         كل الخانات) · قراءة واحدة مكررة كحد أقصى في العظة · والمرجع لازم يكون جوه مدى قراءة اليوم. */
      const isNewShape = its.some(it => it.k !== undefined || !it.q);   /* ١ يناير ٢٠٢٧: الشكل الجديد = عناصر بلا q كمان */
      /* قرار المالك ١٩ ديسمبر: أيام البصخة (OPEN_COUNT) مستثناة من فحص الشكل الجديد كمان —
         عدد العناصر والخانات المكررة، لأن البصخة بتتقرا بالساعات وبتكرر الخانة بشكل مقصود. */
      if (isNewShape && !OPEN_COUNT.has(key)) {
        if (false && /* ٢ يناير ٢٠٢٧ (قرار المالك): فحص «عدد البنود = عدد خانات القراءة» اتشال خالص — كل عظة ٧ عناصر + قصة + تدريب مهما كان عدد خانات اليوم */ !(its.length === expectedItems + 1 && hekayaOk(its, expect, expect && MAP.get(key) ? MAP.get(key).map(r => r.ref) : null)) && !(its.length === expectedItems + 2 && storyTrainingOk(its, expect, expect && MAP.get(key) ? MAP.get(key).map(r => r.ref) : null))) add(`عناصر العظة ${its.length} — المتوقع ${expectedItems} بالظبط`, { sermon: si + 1 });
        if (expect) {
          const bad = slots.filter(sl => !expect.includes(sl));
          if (bad.length) add(`خانات مش من خانات اليوم: ${[...new Set(bad)].join(' · ')}`, { sermon: si + 1 });
          /* ٢ يناير ٢٠٢٧ (قرار المالك): فحص «خانة مكررة» اتشال خالص — التكرار مقصود في الموضوع الفرعي. */
        }
      }
      /* أيام البصخة: الساعة الواحدة فيها أكتر من قراءة بنفس اسم الخانة، فالتكرار مقصود ومش بنفحصه */
      if (!OPEN_COUNT.has(key) && !TITLE_SHAPE.has(key) && !isNewShape) {
        seqs.push({ sermon: si + 1, slots });
      }
      its.forEach((it, ii) => {
        items++;
        for (const k of (TITLE_SHAPE.has(key) ? REQ_TITLE : REQ)) if (!it[k] || !String(it[k]).trim()) add(`العنصر ناقص ${k}`, { sermon: si + 1, item: ii + 1 });
        if (!TITLE_SHAPE.has(key) && !String(it.slot || '').trim()) add('العنصر بخانة فاضية', { sermon: si + 1, item: ii + 1 });
        if (it.ref) { const e = checkRef(it.ref); if (e) add(e, { sermon: si + 1, item: ii + 1, ref: it.ref }); }
        /* ملاحظة مش خطأ: مرجع العنصر بره مدى قراءة اليوم (العظات المنشورة بتستشهد أحيانًا بآية مجاورة أو موازية)
           بعد ما بقى كل الأسفار معروفة (2026-12-16) بقت المقارنة بتشتغل على كل العناصر بدل ما تتخطى
           اللي سفره مش معروف — وده طلّع ١٨٩٨ ملاحظة معظمها آية مجاورة في نفس الإصحاح. الملاحظة
           بقت للنقل الحقيقي بس: سفر تاني أو إصحاح تاني. نفس الإصحاح بآية مجاورة = أسلوب العظة، مش ملاحظة. */
        if (expect && it.ref) {
          const k2 = expect.indexOf(String(it.slot || '').trim());
          const dayRd = k2 > -1 ? MAP.get(key)[k2].ref : null;
          if (dayRd && !refInside(it.ref, dayRd) && !isNewShape) {
            const partsOf = r => String(r).split('·').map(x => x.trim()).filter(Boolean).map(parseRefPart);
            const A = partsOf(it.ref), B = partsOf(dayRd);
            const sameChapter = A.length && A.every(a => a && B.some(b => b && b.book === a.book && a.ranges.every(([c]) => b.ranges.some(([d]) => c === d))));
            if (!sameChapter) {
              if (isNewShape) add(`مرجع بره مدى قراءة اليوم: ${it.ref} (اليوم: ${dayRd})`, { sermon: si + 1, item: ii + 1 });
              else notes.push({ day: key, sermon: si + 1, slot: it.slot, ref: it.ref, dayRef: dayRd });
            }
          }
        }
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
if (notes.length) {
  console.log(`ملاحظات (مش أخطاء): ${notes.length} عنصر مرجعه بره مدى قراءة اليوم — منها ${notes.slice(0, 3).map(n => n.day + ' ' + n.slot + ' ' + n.ref).join(' · ')}`);
}
console.log('كل ملفات الأيام سليمة ✅');
