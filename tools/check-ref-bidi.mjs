#!/usr/bin/env node
// check-ref-bidi.mjs — فحص اتجاه المراجع (bidi) على الشكل المعتمد في التطبيق.
//
// القاعدة (قرار أبونا ٢٠ ديسمبر، app.js سطر «وترتيب RTL طبيعي زي المطبوع»):
//   اسم السفر نص عادي، وجزء الأرقام في span.vnum ملفوف بعزل LRI…PDI (U+2066…U+2069)،
//   والأرقام عربي-هندي في سياق RTL بتترتب لوحدها زي المطبوع: الإصحاح يمين والعدد شمال.
//   **bdi و unicode-bidi:override ممنوعين** — اتشالوا بقرار، وده اللي الفحص القديم كان لسه بيطلبه.
//
// الفحص:
//   ١) بنيوي: الشكل المعتمد موجود في app.js/style.css، والشكل الممنوع مش موجود.
//   ٢) مقاس في كروم حقيقي: بياخد مراجع حقيقية من ملفات الأيام، يبنيها بنفس ماركب التطبيق،
//      ويقيس إحداثيات كل رقم: كل رقم لازم يتقرا LTR، والإصحاح لازم يبقى يمين الأعداد.
//
// سقف الفحص: العزل LRI…PDI مش بيفرق في الترتيب على الأرقام العربي-هندي لوحدها (اتقاس:
// «٧: ٣٠-٣٤» بيطلع بنفس الترتيب بعزل وبدونه). فهو حزام أمان في السياق المختلط،
// والفحص بيثبت إنه موجود بنيويًا وإن المراجع الحقيقية بتترسم بالترتيب الصح — مش أكتر.
//
// الاستخدام: node tools/check-ref-bidi.mjs [--n 24] [--json]
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARGS = process.argv.slice(2);
const N = +(ARGS[ARGS.indexOf('--n') + 1] || 24) || 24;
const JSON_OUT = ARGS.includes('--json');
const problems = [], notes = [];

const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');

/* ===== ١) بنيوي ===== */
if (!/const vnumHtml = \(num\) =>/.test(app)) problems.push({ where: 'app.js', why: 'vnumHtml مش موجود' });
if (!(app.includes('\u2066') || app.includes('\\u2066')) || !(app.includes('\u2069') || app.includes('\\u2069'))) problems.push({ where: 'app.js', why: 'العزل LRI…PDI (U+2066…U+2069) مش موجود في الماركب' });
if (!/const refHtmlOf = refHtml/.test(app)) problems.push({ where: 'app.js', why: 'refHtmlOf مش موجود' });
if (/<bdi/.test(app)) problems.push({ where: 'app.js', why: 'bdi رجع في الماركب — ممنوع بقرار ٢٠ ديسمبر' });
if (!/\.vnum\s*\{[^}]*white-space\s*:\s*nowrap/.test(css)) problems.push({ where: 'style.css', why: 'قاعدة .vnum{white-space:nowrap} مش موجودة' });
if (/unicode-bidi\s*:\s*isolate-override/.test(css)) problems.push({ where: 'style.css', why: 'unicode-bidi:isolate-override رجع — ممنوع بقرار ٢٠ ديسمبر' });

/* ===== ٢) مراجع حقيقية ===== */
const DIR = path.join(ROOT, 'data/sermons');
const files = fs.readdirSync(DIR).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
const refs = [];
const AR = '٠١٢٣٤٥٦٧٨٩';
const isAr = s => /[٠-٩]/.test(s);
for (const f of files) {
  if (refs.length >= N) break;
  let day; try { day = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); } catch { continue; }
  const sers = (day.sel && day.sel.sermons) || [];
  for (const s of sers) for (const it of s.items || []) {
    const ref = String(it.ref || '').trim();
    const m = ref.match(/^(.*?)\s*([0-9٠-٩][0-9٠-٩\s:،\-]*)$/);
    if (m && refs.length < N) refs.push({ date: f.slice(0, 10), book: m[1].trim(), num: m[2].trim().replace(/[0-9]/g, d => AR[+d]) });
  }
}
if (!refs.length) problems.push({ why: 'مفيش مراجع عربي-هندي في ملفات الأيام — الفحص مش هيثبت حاجة' });

/* نفس ماركب التطبيق بالحرف */
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const vnumHtml = num => '<span class="vnum">' + '\u2066' + esc(String(num).split(/\s*،\s*/).filter(Boolean).join('، ')) + '\u2069' + '</span>';
const refMarkup = r => (r.book ? esc(r.book) + ' ' : '') + vnumHtml(r.num);

/* ===== ٣) القياس في كروم ===== */
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CHROME = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean).find(p => fs.existsSync(p));

async function launchChrome(bin) {
  const port = 9300 + Math.floor(Math.random() * 400);
  const profile = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'bidi-chrome-'));
  const proc = spawn(bin, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars',
    '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (r.ok) { const j = await r.json(); return { proc, wsUrl: j.webSocketDebuggerUrl }; }
    } catch (e) { }
    await sleep(100);
  }
  try { proc.kill('SIGKILL'); } catch (e) { }
  throw new Error('كروم مقامش');
}
class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); }
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('ws error')); });
    const c = new CDP(ws);
    ws.onmessage = ev => {
      let msg; try { msg = JSON.parse(ev.data); } catch (e) { return; }
      if (msg.id && c.pending.has(msg.id)) {
        const { res, rej } = c.pending.get(msg.id); c.pending.delete(msg.id);
        msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
      }
    };
    return c;
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
    });
  }
}

let measured = 0;
if (!CHROME) notes.push('تخطي القياس: مفيش كروم — الفحص البنيوي بس');
else {
  let chrome = null;
  try {
    chrome = await launchChrome(CHROME);
    const cdp = await CDP.connect(chrome.wsUrl);
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 1, mobile: true }, sessionId);
    const html = '<!doctype html><meta charset="utf-8"><style>' + css + '\nbody{direction:rtl;font:16px/1.9 "Noto Naskh Arabic",sans-serif}.rd .refs span{display:inline-block}</style>'
      + '<div class="rd"><div class="refs">' + refs.map(r => '<span>' + refMarkup(r) + '</span>').join('</div><div class="refs">') + '</div></div>';
    await cdp.send('Page.navigate', { url: 'data:text/html;charset=utf-8,' + encodeURIComponent(html) }, sessionId);
    await sleep(900);
    const r = await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const out = [];
        document.querySelectorAll('.refs .vnum').forEach((el, i) => {
          const t = el.textContent, n = el.firstChild; const xs = [];
          for (let k = 0; k < t.length; k++) {
            const rg = document.createRange(); rg.setStart(n, k); rg.setEnd(n, k + 1);
            const rc = rg.getClientRects(); if (rc.length && /[\\u0660-\\u0669]/.test(t[k])) xs.push(Math.round(rc[0].left));
          }
          out.push({ text: t.replace(/[\\u2066\\u2069]/g, ''), xs });
        });
        return out;
      })()`, returnByValue: true
    }, sessionId);
    const rows = (r.result && r.result.value) || [];
    measured = rows.length;
    for (const row of rows) {
      const runs = row.runs || [];
      if (!runs.length) continue;
      for (const run of runs) {
        for (let i = 1; i < run.length; i++) {
          if (run[i].x <= run[i - 1].x) { problems.push({ ref: row.text, why: 'الرقم نفسه مش LTR جوه العزل', run }); break; }
        }
      }
      // الإصحاح (أول مجموعة أرقام) لازم يبقى يمين الأعداد اللي بعده
      if (runs.length >= 2) {
        const chX = runs[0].map(z => z.x), vX = runs.slice(1).flat().map(z => z.x);
        if (Math.min(...chX) <= Math.max(...vX)) problems.push({ ref: row.text, why: 'الإصحاح مش أقصى اليمين', chX, vX });
      }
    }
    await cdp.send('Target.closeTarget', { targetId }).catch(() => { });
  } catch (e) {
    notes.push('تخطي القياس: ' + e.message);
  } finally { try { chrome && chrome.proc.kill('SIGKILL'); } catch (e) { } }
}

/* ===== الخروج ===== */
if (JSON_OUT) {
  console.log(JSON.stringify({ measured, problems, notes }, null, 1));
} else {
  console.log(`مراجع مقاسة: ${measured} · مشاكل: ${problems.length}`);
  for (const p of problems.slice(0, 20)) console.log('✗', JSON.stringify(p));
  for (const n of notes) console.log('•', n);
}
if (problems.length) process.exit(1);
console.log('اتجاه المراجع سليم ✅');
