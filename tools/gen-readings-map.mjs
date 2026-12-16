/* readings-map.json من data/days.json مباشرة — بنفس منطق عرض التطبيق في app.js (secHtml + rdLabel + الترقيم).
   مفيش استنتاج: الأقسام والأسماء والترتيب والمراجع كلها من days.json. */
import fs from 'node:fs';
const d = JSON.parse(fs.readFileSync('data/days.json', 'utf8'));
const str = i => (i == null ? '' : (d.strings[i] ?? ''));
const PSALM = 19;
const ORD_M = ['الأول','الثاني','الثالث','الرابع','الخامس','السادس','السابع','الثامن'];
const ORD_F = ['الأولى','الثانية','الثالثة','الرابعة','الخامسة','السادسة','السابعة','الثامنة'];
const FEM = ['النبوة'];
function rdLabel(sub, rd) {
  const nm = str(sub[0]);
  const passages = rd[2];
  if (!nm && passages.every(p => p[0] !== PSALM)) return 'النبوة';
  if (nm.includes('المزمور') && nm.includes('الإنجيل')) {
    if (passages.every(p => p[0] === PSALM)) return 'المزمور';
    if (!passages.some(p => p[0] === PSALM)) return 'الإنجيل';
  }
  return nm;
}
const books = d.books;
const refOf = p => `${books[String(p[0])] ?? p[0]} ${p[1]}: ${p[2]}`;
const keyOf = p => `${p[0]}|${p[1]}|${p[2]}`;
const secName0 = sec => str(sec[0]) || 'القراءات';
const startMs = Date.parse(d.start + 'T00:00:00Z');
function sectionsOf(date) {
  const i = Math.round((Date.parse(date + 'T00:00:00Z') - startMs) / 86400000);
  const blk = d.blocks[d.days[i]];
  if (!blk || !Array.isArray(blk[2])) return [];
  const out = [];
  for (const sec of blk[2]) {
    const items = [];
    for (const sub of sec[1]) for (const rd of sub[1]) items.push({ sub, rd, label: rdLabel(sub, rd) });
    const count = new Map(); items.forEach(it => { if (it.label) count.set(it.label, (count.get(it.label) || 0) + 1); });
    const seen = new Map();
    const readings = items.map(it => {
      let label = it.label;
      if (label && count.get(label) > 1) {
        const n = seen.get(label) || 0; seen.set(label, n + 1);
        const ords = FEM.indexOf(label) > -1 ? ORD_F : ORD_M;
        label = label + ' ' + (ords[n] || String(n + 1));
      }
      return { label, ref: it.rd[2].map(refOf).join(' · '), keys: it.rd[2].map(keyOf) };
    });
    out.push({ name: secName0(sec) === 'قداس' ? 'القداس' : secName0(sec), readings });
  }
  return out;
}
/* تحويل أقسام التطبيق لخانات العظة.
   التصنيف بالدور مش بالاسم: الأسفار 40-43 إنجيل، 19 مزمور، ورسائل الأقسام بأسمائها (البولس/الكاثوليتيكون/الابركسيس)،
   وأي قراءة تانية في العشية/باكر/ساعات البصخة = نبوات.
   الخانة المتكررة بتتجمّع مرة واحدة في أول ظهور لها ومراجعها بتتجمّع بـ« · » — ده الشكل اللي العظات مكتوبة بيه. */
const GOSPELS = new Set([40, 41, 42, 43]);
function slotsOf(sections) {
  const out = [];
  const bySlot = new Map();
  const add = (slot, rd) => {
    if (bySlot.has(slot)) { const cur = bySlot.get(slot); cur.ref += ' · ' + rd.ref; cur.keys.push(...rd.keys); return; }
    const rec = { slot, ref: rd.ref, keys: [...rd.keys] };
    bySlot.set(slot, rec); out.push(rec);
  };
  for (const sec of sections) {
    for (const rd of sec.readings) {
      const books = rd.keys.map(k => +k.split('|')[0]);
      const isPsalm = books.every(b => b === PSALM);
      const isGospel = books.every(b => GOSPELS.has(b));
      let slot = null;
      if (sec.name === 'القداس') {
        if (rd.label.includes('كاثوليك')) slot = str(12);        /* اسم التطبيق نفسه، مش كتابة إيد */
        else if (rd.label.includes('بولس')) slot = str(9);
        else if (rd.label.includes('ابركسيس')) slot = str(15);
        else if (isPsalm) slot = 'مزمور القداس';
        else if (isGospel) slot = 'إنجيل القداس';
      } else if (sec.name === 'باكر') {
        if (isPsalm) slot = 'مزمور باكر';
        else if (isGospel) slot = 'إنجيل باكر';
      } else if (sec.name === 'العشية') {
        if (isPsalm) slot = 'مزمور العشية';
        else if (isGospel) slot = 'إنجيل العشية';
      }
      if (!slot) slot = isPsalm ? 'مزمور' : (isGospel ? 'إنجيل' : 'النبوات');
      add(slot, rd);
    }
  }
  return out;
}
const end = d.end ? Date.parse(d.end + 'T00:00:00Z') : startMs;
const days = [];
const weird = [];
for (let t = startMs; t <= end; t += 86400000) {
  const date = new Date(t).toISOString().slice(0, 10);
  const sections = sectionsOf(date);
  if (!sections.length) { weird.push({ date, why: 'مفيش أقسام قراءات في days.json' }); continue; }
  const slots = slotsOf(sections);
  if (!slots.length) { weird.push({ date, why: 'أقسام موجودة بس مفيش قراءات' }); continue; }
  days.push({ date, sections, slots });
}
fs.writeFileSync('data/readings-map.json', JSON.stringify({ generated_from: 'data/days.json', generator: 'tools/gen-readings-map.mjs (نفس منطق app.js: secHtml + rdLabel + الترقيم)', day_count: days.length, days }, null, 0) + '\n');
const c = {};
for (const day of days) { const n = day.slots.length; c[n] = (c[n] || 0) + 1; }
console.log('أيام:', days.length, '· توزيع عدد الخانات:', JSON.stringify(c));
const names = {};
for (const day of days) for (const s of day.slots) names[s.slot] = (names[s.slot] || 0) + 1;
console.log('أسماء الخانات:', JSON.stringify(names, null, 0));
console.log('أيام غريبة:', weird.length, JSON.stringify(weird.slice(0, 5)));
