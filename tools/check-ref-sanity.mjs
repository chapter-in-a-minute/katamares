// فحص سلامة المراجع: سفر + إصحاح + أعداد داخل حدود السفر والإصحاح
// الاستخدام: node tools/check-ref-sanity.mjs
// يفحص كل عناصر data/goals.json (ref و ref_num) مقابل data/verses.json و data/days.json
import fs from 'node:fs';

const R = f => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const G = R('goals.json'), V = R('verses.json'), D = R('days.json');

const AR = '٠١٢٣٤٥٦٧٨٩';
const toEN = s => String(s).replace(/[٠-٩]/g, d => AR.indexOf(d));
const norm = s => String(s).trim().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');

const nameToNum = {};
for (const [num, name] of Object.entries(D.books)) nameToNum[norm(name)] = +num;

function findBook(bookRaw) {
  const b = toEN(bookRaw).trim();
  const direct = nameToNum[norm(b)];
  if (direct) return direct;
  const m = b.match(/^([12])\s+(.+)$/);
  if (m) {
    const withNum = nameToNum[norm(m[1] + ' ' + m[2])];
    if (withNum) return withNum;
  }
  return null;
}

// «٨٩: ٥، ١٥» · «١: ١٢-١٨، ٢: ١-١٠» · «٨: ١٩-٩: ٢٤»
function parseNumbers(numRaw, where, problems) {
  /* ٣٠ ديسمبر ٢٠٢٦: لاحقة ساعة بين قوسين في آخر المرجع مش جزء من الأعداد. */
  const s = toEN(String(numRaw).replace(/\s*\([^)]*\)\s*$/, '')).trim().replace(/،/g, ',');
  const chapters = new Set();
  const verses = [];
  const segs = s.split(',').map(x => x.trim()).filter(Boolean);
  let cur = null;
  const addVerses = seg => {
    for (const part of seg.split(',')) {
      const p = part.trim();
      if (!p) continue;
      const r = p.match(/^(\d+)\s*-\s*(\d+)$/);
      if (r) {
        if (+r[2] < +r[1]) problems.push({ ...where, why: 'أعداد متنازلة', raw: numRaw });
        verses.push([cur, +r[1]], [cur, +r[2]]);
      } else if (/^\d+$/.test(p)) {
        verses.push([cur, +p]);
      } else {
        problems.push({ ...where, why: 'جزء أعداد غير مفهوم', raw: numRaw, part: p });
      }
    }
  };
  let first = true;
  for (const seg of segs) {
    const cross = seg.match(/^(\d+)\s*:\s*(\d+)\s*-\s*(\d+)\s*:\s*(\d+)$/);
    if (cross) {
      const [c1, v1, c2, v2] = cross.slice(1).map(Number);
      if (c2 < c1) problems.push({ ...where, why: 'الإصحاحات متنازلة', raw: numRaw });
      for (let c = c1; c <= c2; c++) {
        chapters.add(c);
        if (c === c1) verses.push([c, v1]);
        if (c === c2) verses.push([c, v2]);
      }
      first = false;
      continue;
    }
    const m = seg.match(/^(\d+)\s*:\s*(.+)$/);
    if (m) {
      cur = +m[1];
      chapters.add(cur);
      addVerses(m[2]);
      first = false;
      continue;
    }
    if (first) { problems.push({ ...where, why: 'مفيش إصحاح:أعداد', raw: numRaw }); first = false; continue; }
    if (cur === null) { problems.push({ ...where, why: 'أعداد من غير إصحاح', raw: numRaw, part: seg }); continue; }
    addVerses(seg);
  }
  return { chapters, verses };
}

function checkOne(where, bookRaw, numRaw, problems) {
  const book = findBook(bookRaw);
  if (!book) { problems.push({ ...where, why: 'اسم سفر غير معروف', book: bookRaw }); return; }
  const { chapters, verses } = parseNumbers(numRaw, { ...where, book: bookRaw }, problems);
  const bookData = V[String(book)];
  if (!bookData) { problems.push({ ...where, why: 'السفر مش موجود في verses.json', book: bookRaw, book_num: book }); return; }
  const chapterCount = Object.keys(bookData).length;
  for (const ch of chapters) {
    if (ch > chapterCount) {
      problems.push({ ...where, why: 'الإصحاح أكبر من عدد إصحاحات السفر', book: bookRaw, chapter: ch, book_chapters: chapterCount });
      continue;
    }
    const chData = bookData[String(ch)];
    if (!chData) { problems.push({ ...where, why: 'الإصحاح مش موجود في verses.json', book: bookRaw, chapter: ch }); continue; }
    const verseCount = Object.keys(chData).length;
    for (const [c, v] of verses.filter(x => x[0] === ch)) {
      if (v > verseCount) {
        problems.push({ ...where, why: 'الآية أكبر من عدد آيات الإصحاح', book: bookRaw, chapter: ch, verse: v, chapter_verses: verseCount });
      }
    }
  }
}

const problems = [];
let checked = 0;
for (const [date, day] of Object.entries(G.days)) {
  for (const el of day.elements || []) {
    const refParts = String(el.ref || '').split('·').map(x => x.trim()).filter(Boolean);
    const numParts = String(el.ref_num || '').split('·').map(x => x.trim()).filter(Boolean);
    refParts.forEach((part, i) => {
      if (!/[\d٠-٩]/.test(part)) return;
      checked++;
      const m = part.match(/^(.*?)([\d٠-٩][\d٠-٩\s:،,\-]*)$/);
      const where = { date, slot: el.slot, field: 'ref', ref: el.ref, ref_num: el.ref_num, part };
      if (!m) { problems.push({ ...where, why: 'مش قادر أفصل اسم السفر عن الأرقام' }); return; }
      checkOne(where, m[1].trim(), m[2].trim(), problems);
      if (numParts[i] && /[\d٠-٩]/.test(numParts[i])) {
        checked++;
        checkOne({ date, slot: el.slot, field: 'ref_num', ref: el.ref, ref_num: el.ref_num, part: numParts[i] },
                 m[1].trim(), numParts[i], problems);
      }
    });
  }
}

console.log(JSON.stringify({ refs_checked: checked, problems: problems.length, problem_list: problems.slice(0, 60) }, null, 1));
if (problems.length) { console.error('فشل: ' + problems.length + ' مشكلة في المراجع'); process.exit(1); }
console.log('نجح: ' + checked + ' مرجع · 0 مشكلة');
