// فحص ختامات العناصر: تنوّع الشكل النحوي ومنع القالب المتكرر
// الاستخدام: node tools/check-closings.mjs [ملف-يوم ...]
// الحدود محسوبة على المنشور ٢٠٢٧ (٣٦٥ يوم):
//   · القالب الممنوع (و/فـ + اسم + الذي/التي + فعل): متوسط المنشور ١.٥٪ ← الحد ٥٪ (خطأ)
//   · أكثر فتحة ختام متكررة في اليوم (top unigram): المنشور median ١٠.٢٪ · p90 ٧٧.٦٪ ← الحد ٨٠٪ (خطأ)
//   · أكثر أول كلمتين تكرارًا (top bigram): ملاحظة فقط (المنشور p90 = ٢٨)
//   · نسبة الختامات اللي تبدأ بحرف عطف: ملاحظة فقط (المنشور median ٥٧٪)
import fs from 'node:fs';
import path from 'node:path';

const DIR = new URL('../data/sermons/', import.meta.url);
const FORBID_MAX = 5;   // %
const TOP_UNI_MAX = 50; // %

const FORBID = /^[وف]?\s*\S+\s+(الذي|التي|الذين)\b/;

function closingOf(x) {
  const parts = String(x).split(/[،:]/).map((s) => s.trim()).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : String(x);
}

function itemsOf(day) {
  const sel = day.sel || day;
  const out = [];
  for (const s of sel.sermons || []) for (const it of s.items || []) out.push(it);
  return out;
}

function analyse(file) {
  const day = JSON.parse(fs.readFileSync(file, 'utf8'));
  const closings = itemsOf(day).map((it) => closingOf(it.x));
  const n = closings.length || 1;
  const uni = new Map(), bi = new Map();
  let forb = 0, conj = 0;
  for (const c of closings) {
    if (FORBID.test(c)) forb++;
    if (/^[وف]/.test(c)) conj++;
    const w = c.split(/\s+/);
    uni.set(w[0], (uni.get(w[0]) || 0) + 1);
    const b = w.slice(0, 2).join(' ');
    bi.set(b, (bi.get(b) || 0) + 1);
  }
  const topU = [...uni.entries()].sort((a, b) => b[1] - a[1])[0] || ['—', 0];
  const topB = [...bi.entries()].sort((a, b) => b[1] - a[1])[0] || ['—', 0];
  return {
    date: day.date || path.basename(file, '.json'),
    items: closings.length,
    forb_pct: +((100 * forb) / n).toFixed(1),
    top_uni: topU[0],
    top_uni_pct: +((100 * topU[1]) / n).toFixed(1),
    top_bi: topB[0],
    top_bi_count: topB[1],
    conj_pct: +((100 * conj) / n).toFixed(1),
  };
}

const args = process.argv.slice(2);
const files = args.length
  ? args
  : fs
      .readdirSync(DIR)
      .filter((f) => f.endsWith('.json'))
      .map((f) => new URL(f, DIR).pathname)
      .filter((p) => {
        try { return itemsOf(JSON.parse(fs.readFileSync(p, 'utf8'))).length > 0; } catch { return false; }
      });

const rows = files.map(analyse);
const bad = rows.filter((r) => r.forb_pct >= FORBID_MAX || r.top_uni_pct >= TOP_UNI_MAX);
const notes = rows.filter((r) => !bad.includes(r) && (r.top_bi_count > 3 || r.conj_pct > 50));
const tot = rows.reduce((a, r) => a + r.items, 0);

console.log(`أيام مفحوصة: ${rows.length} · عناصر: ${tot}`);
if (bad.length) {
  console.log(`\nأيام خارج الحد (${bad.length}):`);
  for (const r of bad) {
    const why = [];
    if (r.forb_pct >= FORBID_MAX) why.push(`القالب الممنوع ${r.forb_pct}%`);
    if (r.top_uni_pct >= TOP_UNI_MAX) why.push(`«${r.top_uni}» في ${r.top_uni_pct}% من الختامات`);
    console.log(`  ${r.date} · ${r.items} عنصر · ${why.join(' · ')}`);
  }
  process.exitCode = 1;
} else {
  console.log('كل الأيام داخل الحد ✅');
}
if (notes.length) {
  console.log(`\nملاحظات (مش أخطاء) في ${notes.length} يوم: أكتر أول كلمتين متكررة أو نسبة عطف عالية.`);
}
