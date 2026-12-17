// فحص أعداد آيات الأسفار القانونية الثانية (المرجع: data/verse-counts-deutero.json من سانت تكلا)
// الاستخدام: node tools/check-verse-counts.mjs
import fs from 'node:fs';
const R = JSON.parse(fs.readFileSync(new URL('../data/verse-counts-deutero.json', import.meta.url)));
const D = JSON.parse(fs.readFileSync(new URL('../data/days.json', import.meta.url)));
const V = JSON.parse(fs.readFileSync(new URL('../data/verses.json', import.meta.url)));
const ref = R.books;
const passages = new Set();
(function walk(x) {
  if (!x || typeof x !== 'object') return;
  if (Array.isArray(x) && x.length === 3 && typeof x[0] === 'number' && typeof x[2] === 'string') passages.add(x[0] + '|' + x[2]);
  for (const k of Object.keys(x)) walk(x[k]);
})(D.blocks);
let checked = 0, bad = [];
for (const p of passages) {
  const [b, r] = p.split('|');
  if (!ref[b]) continue;
  checked++;
  const chs = r.match(/(\d+)\s*:\s*([\d,\-\s]+)/g) || [];
  let ch = null;
  for (const seg of chs) {
    const m = seg.match(/^(\d+)\s*:\s*(.+)$/);
    if (!m) continue;
    ch = +m[1];
    const nums = (m[2].match(/\d+/g) || []).map(Number);
    const max = nums.length ? Math.max(...nums) : 0;
    const cnt = ref[b].per_chapter[ch];
    if (!cnt) bad.push({ book: ref[b].name, ref: r, why: 'إصحاح غير موجود في المرجع' });
    else if (max > cnt) bad.push({ book: ref[b].name, ref: r, why: `آية ${max} > ${cnt}` });
  }
  const has = V[b] && V[b][ch];
  if (!has) bad.push({ book: ref[b].name, ref: r, why: 'النص غير موجود في verses.json' });
}
console.log(JSON.stringify({ source: R.source, books: Object.keys(ref).length, passages_checked: checked, violations: bad.length, sample: bad.slice(0, 8) }, null, 1));
