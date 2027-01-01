#!/usr/bin/env node
// check-where.mjs — بوابة إلزامية لحقل where في ملفات الأيام.
// بتقارن الملف اللي في الشجرة بالنسخة اللي في HEAD (آخر كوميت نضيف).
// بترفض:
//   ١) عنوان جوه «» كان فيه نص وبقى فاضي
//   ٢) نطاق أعداد (زي 36-50) اتحوّل لرقم آية واحد
// الاستخدام: node tools/check-where.mjs data/sermons/A.json data/sermons/B.json
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const EMPTY = /«\s*»/;
const RANGE = /(الأعداد|الآيات)\s*[0-9٠-٩]+\s*[-–]\s*[0-9٠-٩]+/;

function items(json) {
  const out = [];
  for (const s of (json.sel && json.sel.sermons) || []) {
    for (const it of s.items || []) out.push(it);
  }
  return out;
}

function oldJson(path) {
  try {
    const buf = execFileSync('git', ['show', `HEAD:${path}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return JSON.parse(buf);
  } catch {
    return null; // ملف جديد: مفيش نسخة قديمة نقارن بيها
  }
}

const paths = process.argv.slice(2).filter((p) => /^data\/sermons\/.+\.json$/.test(p) && !p.endsWith('index.json'));
let problems = 0;
let checked = 0;

for (const p of paths) {
  if (!fs.existsSync(p)) { console.log(`!! مش موجود: ${p}`); problems++; continue; }
  const old = oldJson(p);
  if (!old) { console.log(`   ${p}: ملف جديد — مفيش نسخة قديمة`); continue; }
  const A = items(old);
  const B = items(JSON.parse(fs.readFileSync(p, 'utf8')));
  /* ١ يناير ٢٠٢٧ (قرار الأب): اليوم اللي كل عناصره بلا where = شكل جديد بلا سند.
     where هو مكان الاقتباس في سطر السند، ومش بيتعرض أصلًا بدون k — فغيابه في اليوم
     كله مش تدهور. لو حتى عنصر واحد فيه where، الفحص بيمشي على اليوم كله زي الأول. */
  if (B.length && B.every(function (it) { return !String(it.where || '').trim(); })) {
    console.log(`   ${p}: شكل جديد — كل العناصر بلا where (تخطّي)`);
    continue;
  }
  const emptied = [];
  const collapsed = [];
  for (let i = 0; i < Math.max(A.length, B.length); i++) {
    const a = (A[i] || {}).where || '';
    const b = (B[i] || {}).where || '';
    if (a === b) continue;
    if (EMPTY.test(b) && !EMPTY.test(a)) emptied.push(i + 1);
    if (RANGE.test(a) && !RANGE.test(b)) collapsed.push(i + 1);
  }
  checked++;
  if (emptied.length || collapsed.length) {
    problems += emptied.length + collapsed.length;
    console.log(`✗ ${p}: عناوين «» فضيت ${emptied.length}${emptied.length ? ' [' + emptied.join(',') + ']' : ''} · نطاق→رقم ${collapsed.length}${collapsed.length ? ' [' + collapsed.join(',') + ']' : ''}`);
  } else {
    console.log(`✓ ${p}: where نضيف`);
  }
}

if (problems > 0) {
  console.log(`بوابة where: ${checked} ملف · ${problems} مشكلة — مفيش نشر`);
  process.exit(1);
}
console.log(`بوابة where: ${checked} ملف · 0 مشكلة`);
