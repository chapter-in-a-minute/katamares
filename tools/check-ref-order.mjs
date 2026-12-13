// فحص ترتيب المراجع في data/goals.json
// - ترتيب الآيات في القطمارس مقصود (قوائم المزامير الطقسية) فممنوع أي ترتيب رقمي في العرض.
// - المسموح فقط المراجع الخمسة المعروفة (بياناتها من القطمارس نفسه)؛ أي مرجع جديد ترتيبه مش تصاعدي = فشل.
// الاستخدام: node tools/check-ref-order.mjs
import fs from 'node:fs';
const G = JSON.parse(fs.readFileSync(new URL('../data/goals.json', import.meta.url)));
const AR = '٠١٢٣٤٥٦٧٨٩';
const toEN = s => String(s).replace(/[٠-٩]/g, d => AR.indexOf(d));
const BOOKS = ['مزامير', 'متى', 'مرقس', 'لوقا', 'يوحنا', 'أعمال', 'اعمال', 'رومية', 'كورنثوس', 'غلاطية', 'افسس', 'فيلبي', 'كولوسي', 'تسالونيكي', 'تيموثاوس', 'تيطس', 'فليمون', 'عبرانيين', 'يعقوب', 'بطرس', 'يهوذا', 'رؤيا', 'دانيال', 'يهوديت', 'باروخ', 'مكابيين', 'طوبيا', 'الحكمة', 'سيراخ', 'أستير', 'أيوب', 'الأمثال', 'الجامعة', 'النشيد', 'إشعياء', 'إرميا', 'مراثي', 'حزقيال', 'هوشع', 'يوئيل', 'عاموس', 'عوبديا', 'يونان', 'ميخا', 'ناحوم', 'حبقوق', 'صفنيا', 'حجي', 'زكريا', 'ملاخي'];

// المراجع المسموح أنها غير تصاعدية (من بيانات القطمارس، بلوكات 158/160/163/167/132)
const ALLOWED = new Set([
  'مزامير ٨٤: ٨، ٤',
  'مزامير ٦٩: ٣٢، ٣٣، ٣٠',
  'مزامير ٣١: ٢٣، ١٩',
  'مزامير ٥٢: ٩، ٨',
  'مزامير ٣٣: ٢٢، ١٨',
]);

const splitGlued = ref => {
  let r = ref;
  for (const b of BOOKS) r = r.split(b).join(' ' + b + ' ');
  const parts = []; let cur = '';
  for (const tok of r.split(/\s+/)) {
    if (!tok) continue;
    if (BOOKS.includes(tok) && cur.trim()) { parts.push(cur.trim()); cur = tok; }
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

const problems = [];
const nonAsc = [];
let refs = 0, glued = 0;
for (const [date, day] of Object.entries(G.days)) {
  for (const el of day.elements) {
    if (!/[٠-٩0-9]/.test(el.ref)) continue;
    refs++;
    if (splitGlued(el.ref).length > 1) glued++;
    if (/[0-9]/.test(el.ref)) problems.push({ date, slot: el.slot, ref: el.ref, why: 'رقم لاتيني' });
    if (/,/.test(el.ref)) problems.push({ date, slot: el.slot, ref: el.ref, why: 'فاصلة لاتينية' });
    if (nonAscending(el.ref)) {
      nonAsc.push({ date, slot: el.slot, ref: el.ref });
      if (!ALLOWED.has(el.ref)) problems.push({ date, slot: el.slot, ref: el.ref, why: 'ترتيب مش تصاعدي وليس في القائمة المسموحة' });
    }
  }
}
const out = {
  refs_with_digits: refs,
  glued_refs: glued,
  non_ascending_count: nonAsc.length,
  non_ascending: nonAsc,
  problems: problems.length,
  problem_list: problems,
};
console.log(JSON.stringify(out, null, 1));
if (problems.length) { console.error('فشل: ' + problems.length + ' مشكلة في المراجع'); process.exit(1); }
if (nonAsc.length !== ALLOWED.size) { console.error('فشل: عدد المراجع غير التصاعدية تغيّر (' + nonAsc.length + ')'); process.exit(1); }
console.log('نجح: ' + refs + ' مرجع · ' + nonAsc.length + ' غير تصاعدي (كلهم في القائمة المسموحة) · 0 مشكلة');
