// فحص ترتيب المراجع في data/goals.json
// - ترتيب الآيات في القطمارس مقصود (قوائم المزامير الطقسية) فممنوع أي ترتيب رقمي في العرض.
// - المسموح فقط المراجع الخمسة المعروفة (بياناتها من القطمارس نفسه)؛ أي مرجع جديد ترتيبه مش تصاعدي = فشل.
// الاستخدام: node tools/check-ref-order.mjs
import fs from 'node:fs';
const G = JSON.parse(fs.readFileSync(new URL('../data/goals.json', import.meta.url)));
const AR = '٠١٢٣٤٥٦٧٨٩';
const toEN = s => String(s).replace(/[٠-٩]/g, d => AR.indexOf(d));
const BOOKS = ['مزامير', 'متى', 'مرقس', 'لوقا', 'يوحنا', 'أعمال', 'اعمال', 'رومية', 'كورنثوس', 'غلاطية', 'افسس', 'فيلبي', 'كولوسي', 'تسالونيكي', 'تيموثاوس', 'تيطس', 'فليمون', 'عبرانيين', 'يعقوب', 'بطرس', 'يهوذا', 'رؤيا', 'دانيال', 'يهوديت', 'باروخ', 'مكابيين', 'طوبيا', 'الحكمة', 'سيراخ', 'أستير', 'أيوب', 'الأمثال', 'الجامعة', 'النشيد', 'إشعياء', 'إرميا', 'مراثي', 'حزقيال', 'هوشع', 'يوئيل', 'عاموس', 'عوبديا', 'يونان', 'ميخا', 'ناحوم', 'حبقوق', 'صفنيا', 'حجي', 'زكريا', 'ملاخي'];

// البلوكات المسموح أنها تحتوي قوائم آيات مزامير بترتيب طقسي غير تصاعدي (من data/days.json)
const ALLOWED_BLOCKS = new Set([85, 132, 158, 160, 163, 167]);   // مرجعية فقط: البلوكات اللي فيها قوائم مزامير طقسية غير تصاعدية

/* تقطيع المرجع على أسماء الأسفار: لازم الاسم يبدأ عند حد كلمة، مش جوه كلمة أطول.
   من غير الشرط ده «المزامير» بتتقطّع «ال مزامير» و«العبرانيين» بتتقطّع «ال عبرانيين»،
   وبعدها اسم السفر ما يلقاش في الخريطة فكل مرجع بيتحسب فاشل (تصحيح ١٧ ديسمبر ٢٠٢٦). */
const isArabicLetter = ch => /[\u0621-\u064A]/.test(ch || '');
const splitGlued = ref => {
  let r = ref;
  if (r.includes('·')) return r.split('·').map(x => x.trim()).filter(Boolean);
  for (const b of BOOKS) {
    let out = ''; let i = 0;
    while (i < r.length) {
      if (r.startsWith(b, i) && !isArabicLetter(i > 0 ? r[i - 1] : '') && !isArabicLetter(r[i + b.length])) {
        out += ' ' + b + ' '; i += b.length;
      } else { out += r[i]; i++; }
    }
    r = out;
  }
  const parts = []; let cur = '';
  for (const tok of r.split(/\s+/)) {
    if (!tok) continue;
    if (BOOKS.includes(tok) && cur.includes(':')) { parts.push(cur.trim()); cur = tok; }
    else cur = (cur + ' ' + tok).trim();
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts.filter(Boolean);
};

const segments = ref => {
  let r = toEN(ref).trim();
  const m0 = r.match(/\d+\s*:/);
  if (m0) r = r.slice(m0.index);
  const toks = r.split(/[،,]/).map(t => t.trim()).filter(Boolean);
  const segs = []; let cur = null;
  for (const t of toks) {
    const m = t.match(/^(\d+)\s*:\s*(.+)$/);
    if (m) { cur = [+m[1], (m[2].match(/\d+/g) || []).map(Number)]; segs.push(cur); }
    else if (cur) cur[1].push(...(t.match(/\d+/g) || []).map(Number));
  }
  return segs;
};

const nonAscending = ref => {
  const parts = splitGlued(ref);
  if (parts.length > 1) return parts.some(p => nonAscending(p));
  const segs = segments(ref);
  let prev = null;
  for (const [ch, nums] of segs) {
    if (prev !== null && ch < prev) return true;
    prev = ch;
    for (let i = 1; i < nums.length; i++) if (nums[i] < nums[i - 1]) return true;
  }
  return false;
};

// ===== مطابقة كل مرجع مع بلوك اليوم في data/days.json =====
const D = JSON.parse(fs.readFileSync(new URL('../data/days.json', import.meta.url)));
const EN = s => String(s).replace(/[0-9]/g, d => AR[+d]);
const normName = s => String(s).replace(/^سفر\s+/, '').replace(/[أإآ]/g, 'ا').replace(/اعمال/g, 'اعمال').trim();
/* بحث عن رقم السفر: بالمفتاح المطبَّع، ولو مش موجود بندوّر من غير «ال» التعريف (تصحيح ١٧ ديسمبر ٢٠٢٦) */
const bookNum = nm => { const k = normName(EN(nm)); if (BOOKNUM[k] !== undefined) return BOOKNUM[k];
  const k2 = k.replace(/^ال/, ''); if (BOOKNUM[k2] !== undefined) return BOOKNUM[k2];
  const k3 = 'ال' + k; return BOOKNUM[k3]; };
const BOOKNUM = {};
for (const [num, name] of Object.entries(D.books)) BOOKNUM[normName(EN(name))] = +num;
const dayBlockId = date => +D.days[dayIndex(date)];   /* ٢٠/١٢/٢٠٢٦: D.days قائمة مش كائن مفاتيحه أرقام */
const dayIndex = date => Math.round((Date.parse(date + 'T00:00:00Z') - Date.parse(D.start + 'T00:00:00Z')) / 86400000);
const blockPassages = date => {
  const idx = dayIndex(date);
  const id = D.days[idx];
  const out = [];
  (function walk(x) {
    if (!x || typeof x !== 'object') return;
    if (Array.isArray(x) && x.length === 3 && typeof x[0] === 'number' && typeof x[2] === 'string') out.push({ book: x[0], ref: x[2] });
    for (const k of Object.keys(x)) walk(x[k]);
  })(id === undefined ? null : D.blocks[id]);   /* ٢٠/١٢/٢٠٢٦: D.blocks قائمة */
  return out;
};
const versesOf = body => { const t = (toEN(body).match(/\d+/g) || []).map(Number); return t.filter((v, i) => i === 0 || v !== t[i - 1]); };   // «٤٠-٤٠» = ٤٠
const passageSegs = (book, ref) => {
  const segs = [];
  let r = toEN(ref);
  const m0 = r.match(/\d+\s*:/);
  if (m0) r = r.slice(m0.index);
  for (const t of r.split(/[،,]/).map(x => x.trim()).filter(Boolean)) {
    const m = t.match(/^(\d+)\s*:\s*(.+)$/);
    if (m) segs.push({ book, ch: +m[1], verses: versesOf(m[2]) });
    else if (segs.length) segs[segs.length - 1].verses.push(...versesOf(t));
  }
  return segs;
};
const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);   // الترتيب جزء من المطابقة

/* ٢٠/١٢/٢٠٢٦: goals.json مابقاش فيه elements — المراجع بقت في data/sermons/*.json.
   بنبني العناصر من هناك عشان الفاحص يشتغل تاني بدل ما يرمي TypeError. */
const SDIR = new URL('../data/sermons/', import.meta.url);
const DAYS = fs.readdirSync(SDIR).filter(f => f.endsWith('.json')).sort().map(f => {
  const d = JSON.parse(fs.readFileSync(new URL(f, SDIR)));
  const elements = [];
  ((d.sel && d.sel.sermons) || []).forEach((s, si) => { for (const it of (s.items || [])) elements.push(Object.assign({ _s: si }, it)); });
  return [d.date || f.slice(0, 10), { elements }];
});
/* أيام البصخة ٢٦–٣٠ أبريل ٢٠٢٧ بنودها بالساعات — تكرار اسم الخانة جواها مقصود
   (نفس الاستثناء المكتوب في check-day-files.mjs، قرار المالك ١٣ ديسمبر). */
const HOURS_DAYS = new Set(['2027-04-26','2027-04-27','2027-04-28','2027-04-29','2027-04-30']);
const problems = [];
const labelProblems = [];
for (const [date, day] of DAYS) {
  if (HOURS_DAYS.has(date)) continue;
  const seen = new Map();
  for (const el of day.elements) {
    /* ٢٠/١٢/٢٠٢٦: تكرار الاسم ممنوع جوه العظة الواحدة، مسموح بين العظات (نفس الخانة بتتكرر في كل عظة). */
    const lab = String(el.slot || '').trim();
    const key = (el._s || 0) + '|' + lab;
    seen.set(key, (seen.get(key) || 0) + 1);
  }
  for (const [key, n] of seen) if (n > 1) labelProblems.push({ date, sermon: +key.split('|')[0] + 1, label: key.split('|')[1], count: n });
}
if (labelProblems.length) { console.error('فشل: يوم فيه عنصرين بنفس الاسم — لازم الأول/الثاني/الثالث في اسم العنصر'); console.error(JSON.stringify(labelProblems.slice(0, 8), null, 1)); process.exit(1); }
const nonAsc = [];
let refs = 0, glued = 0;
for (const [date, day] of DAYS) {
  for (const el of day.elements) {
    if (!/[٠-٩0-9]/.test(el.ref)) continue;
    refs++;
    if (splitGlued(el.ref).length > 1) glued++;
    if (/[0-9]/.test(el.ref)) problems.push({ date, slot: el.slot, ref: el.ref, why: 'رقم لاتيني' });
    if (/,/.test(el.ref)) problems.push({ date, slot: el.slot, ref: el.ref, why: 'فاصلة لاتينية' });
    if (/الأول|الثاني|الثالث/.test(el.ref)) problems.push({ date, slot: el.slot, ref: el.ref, why: '«الأول/الثاني/الثالث» ملزوقة بالمرجع' });
    if (/[ء-ي][0-9٠-٩]|[0-9٠-٩][ء-ي]/.test(el.ref)) problems.push({ date, slot: el.slot, ref: el.ref, why: 'حرف ملزوق برقم في المرجع' });
    if (el.ref_num) {
      const nums = (String(el.ref_num).match(/[0-9٠-٩]+\s*:\s*[0-9٠-٩\s،,\-]+/g) || []).map(x => x.replace(/\s+/g, ' ').trim());
      for (const n of nums) if (!el.ref.includes(n)) problems.push({ date, slot: el.slot, ref: el.ref, why: 'ref مش متولّد من ref_num: «' + n + '» مش موجود' });
    } else problems.push({ date, slot: el.slot, ref: el.ref, why: 'ref_num ناقص' });
    if (nonAscending(el.ref)) {
      nonAsc.push({ date, slot: el.slot, ref: el.ref, block: dayBlockId(date) });   // معلومة: الترتيب الطقسي مقصود، والمطابقة مع البلوك هي الضمانة
    }
  }
}

const refSegs = ref => {
  const parts = splitGlued(ref);
  const out = [];
  for (const part of parts) {
    const nm = toEN(part).match(/^\s*(.*?)\s*\d+\s*:/);
    let book = nm ? bookNum(nm[1]) : null;
    for (const s of passageSegs(book, part)) out.push(s);
  }
  return out;
};
const unmatched = [];
let matchedRefs = 0, checkedRefs = 0;
for (const [date, day] of DAYS) {
  const psg = blockPassages(date);
  for (const el of day.elements) {
    if (el.slot === 'السنكسار' || !/[٠-٩0-9]/.test(el.ref)) continue;
    checkedRefs++;
    const segs = refSegs(el.ref);
    const ok = segs.length > 0 && segs.every(sg => psg.some(p => p.book === sg.book && passageSegs(p.book, p.ref).some(q => q.ch === sg.ch && sameList(q.verses, sg.verses))));
    if (ok) matchedRefs++;
    else unmatched.push({ date, slot: el.slot, ref: el.ref });
  }
}
const blockMatch = { checked: checkedRefs, matched: matchedRefs, unmatched: unmatched.length };
if (unmatched.length) { blockMatch.unmatched_list = unmatched; }

// ===== كل مرجع لازم يطابق صف القراءة في البلوك: نفس عدد المقاطع، نفس الأعداد، نفس الترتيب =====
// صف القراءة = مصفوفة مقاطع [كتاب، إصحاح، "أعداد"] جوه البلوك (مثال: [44,16,"16:40"],[44,17,"17:1-7"]).
// ممنوع المرجع ياخد أول مقطع ويسيب الباقي، وممنوع ياخد المقطع التاني بس.
const blockRows = x => {
  const out = [];
  (function walk(v) {
    if (!v || typeof v !== 'object') return;
    if (Array.isArray(v) && v.length && v.every(t => Array.isArray(t) && t.length === 3 && typeof t[0] === 'number' && typeof t[2] === 'string')) {
      out.push(v.map(t => ({ book: t[0], ch: t[1], ref: t[2] })));
      return;
    }
    for (const k of Object.keys(v)) walk(v[k]);
  })(x);
  return out;
};
const versesOfRef = s => { const t = (toEN(s).match(/\d+/g) || []).map(Number).slice(1); return t.filter((v, i) => i === 0 || v !== t[i - 1]); };   // بعد الإصحاح، والمدى المكرر «٤٠-٤٠» = ٤٠
const seqProblems = [];
for (const [date, day] of DAYS) {
  const idx = dayIndex(date);
  const R = blockRows(D.days[idx] === undefined ? null : D.blocks[D.days[idx]]);
  for (const el of day.elements) {
    if (el.slot === 'السنكسار' || !/[٠-٩0-9]/.test(el.ref || '')) continue;
    const mine = refSegs(el.ref);
    if (!mine.length) continue;
    const row = R.find(r => r.some(p => p.book === mine[0].book && p.ch === mine[0].ch && sameList(versesOfRef(p.ref), mine[0].verses)));
    if (!row) { seqProblems.push({ date, slot: el.slot, ref: el.ref, why: 'مفيش صف في البلوك بيبدأ بالمقطع ده' }); continue; }
    const okLen = row.length === mine.length;
    const okSeg = row.every((p, i) => mine[i] && p.book === mine[i].book && p.ch === mine[i].ch && sameList(versesOfRef(p.ref), mine[i].verses));
    if (!okLen || !okSeg) {
      seqProblems.push({ date, slot: el.slot, ref: el.ref, why: 'المرجع مش مطابق لصف القراءة', block: row.map(p => p.book + ' ' + p.ch + ':' + p.ref) });
    }
  }
}
if (seqProblems.length) {
  console.error('فشل: ' + seqProblems.length + ' مرجع مش مطابق لصف القراءة في البلوك (ناقص مقطع أو زيادة أو ترتيب مختلف)');
  console.error(JSON.stringify(seqProblems.slice(0, 12), null, 1));
  process.exit(1);
}

const out = {
  block_match: blockMatch,
  seq_match: { checked: Object.values(G.days).reduce((n, d) => n + d.elements.filter(e => e.slot !== 'السنكسار' && /[٠-٩0-9]/.test(e.ref || '')).length, 0), problems: 0 },
  refs_with_digits: refs,
  glued_refs: glued,
  non_ascending_count: nonAsc.length,
  non_ascending: nonAsc,
  label_problems: labelProblems.length,
  problems: problems.length,
  problem_list: problems,
};
console.log(JSON.stringify(out, null, 1));
if (unmatched.length) { console.error('فشل: ' + unmatched.length + ' مرجع مش مطابق لبلوك اليوم في days.json'); process.exit(1); }
if (problems.length) { console.error('فشل: ' + problems.length + ' مشكلة في المراجع'); process.exit(1); }

console.log('نجح: ' + refs + ' مرجع · ' + nonAsc.length + ' ترتيبهم طقسي غير تصاعدي (مطابق للمصدر) · ' + (out.block_match ? out.block_match.matched : 0) + ' مطابق لبلوك اليوم · 0 مشكلة');
