#!/usr/bin/env node
/* ═══════════════════════════════════════════════════════════════════
   بوابة النشر — النسخة اللي بتشتغل على الريبو التاني
   (bible-characters + men/ + women/، وكاتاماريس)

   الاستخدام:
     node tools/gate.mjs --dir .                 # قبل الكوميت، على الشجرة
     node tools/gate.mjs --dir . --json          # نفس الحاجة بمخرَج للماكينة
     node tools/gate.mjs --dir . --accept-baseline   # تسجيل القيم المقاسة
                                                     # (مرة واحدة على بناء معتمد)

   الفحوص الثلاثة اللي البوابة بتقفل عليها:
     ١) توازن الأقواس في كل ملف CSS لوحده + قاعدة من غير محدِّد (اسم كلاس ناقص)
     ٢) صفر خطأ JS: كل صفحة بتتحمّل في كروم حقيقي، وأي console.error أو استثناء
        غير ملتقط أو مورد محلي بيرجع خطأ = فشل
     ٣) القيم المقاسة (أبعاد/ألوان/خطوط/أعداد) مطابقة للمسجّل في
        tools/gate-baseline.json — مطابقة تامة، مش «قريب منه»

   صفر اعتماديات: Node 18+ بس (بيستخدم WebSocket المدمج في Node 22 للـCDP)
   ═══════════════════════════════════════════════════════════════════ */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ARGS = process.argv.slice(2);
const argVal = (name, dflt) => {
  const i = ARGS.indexOf(name);
  return i >= 0 && ARGS[i + 1] && !ARGS[i + 1].startsWith('--') ? ARGS[i + 1] : dflt;
};
const ROOT = path.resolve(argVal('--dir', '.'));
const JSON_OUT = ARGS.includes('--json');
const ACCEPT = ARGS.includes('--accept-baseline');
const VERBOSE = ARGS.includes('--verbose');
const CONFIG_PATH = path.join(ROOT, 'tools', 'gate.config.json');
const SHARED = argVal('--shared', ''); // نسخة من ريبو الموقع الأم للملفات المشتركة (/shared, /boot-guard.js ...)
const BASELINE_PATH = path.join(ROOT, 'tools', 'gate-baseline.json');

const pass = [];
const fail = [];
const warn = [];
const ok = (name, cond, detail = '') => {
  if (cond) pass.push(name);
  else fail.push(detail ? `${name} — ${detail}` : name);
  return !!cond;
};
const note = (s) => warn.push(s);
const log = (...a) => { if (!JSON_OUT && VERBOSE) console.log(...a); };

/* ─────────────────────────── ١) فحص CSS ─────────────────────────── */

function stripCss(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      const stop = end === -1 ? n : end + 2;
      out += ' '.repeat(stop - i);
      i = stop;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n) {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === c) break;
        if (src[j] === '\n') break; // نص مش مقفول
        j++;
      }
      out += c + c;
      i = j + 1;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

function cssProblems(file) {
  const src = fs.readFileSync(file, 'utf8');
  const clean = stripCss(src);
  const problems = [];

  // ١أ) توازن الأقواس — لكل ملف لوحده
  let depth = 0;
  let extraClose = 0;
  for (const ch of clean) {
    if (ch === '{') depth++;
    else if (ch === '}') { depth--; if (depth < 0) { extraClose++; depth = 0; } }
  }
  const opens = (clean.match(/\{/g) || []).length;
  const closes = (clean.match(/\}/g) || []).length;
  if (opens !== closes) {
    problems.push(`أقواس مش متوازنة: ${opens} { · ${closes} }`);
  }
  if (extraClose) problems.push(`${extraClose} قوس قافل زيادة`);

  // ١ب) قاعدة من غير محدِّد — «السطر اللي ناقص فيه اسم الكلاس»
  const bare = [];
  let d = 0;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === '}') { d = Math.max(0, d - 1); continue; }
    if (ch !== '{') continue;
    let j = i - 1;
    while (j >= 0 && /\s/.test(clean[j])) j--;
    const prev = j >= 0 ? clean[j] : '';
    if (prev === '' || prev === '{' || prev === '}' || prev === ';') {
      const line = clean.slice(0, i).split('\n').length;
      bare.push(`سطر ${line}`);
    }
    d++;
  }
  if (bare.length) problems.push(`قاعدة من غير محدِّد (اسم كلاس ناقص): ${bare.slice(0, 5).join(' · ')}`);

  // ١ج) تصريح بره أي قاعدة
  {
    const stray = [];
    let dd = 0;
    const lines = clean.split('\n');
    for (const line of lines) {
      const t = line.trim();
      if (dd === 0 && /^[-a-zA-Z][-a-zA-Z0-9]*\s*:\s*[^;{}]+;/.test(t) && !t.startsWith('@')) {
        stray.push(t.slice(0, 40));
      }
      for (const ch of line) {
        if (ch === '{') dd++;
        else if (ch === '}') dd = Math.max(0, dd - 1);
      }
    }
    if (stray.length) problems.push(`تصريح بره قاعدة: ${stray.slice(0, 3).join(' · ')}`);
  }

  // ١د) نص أو قوس مش مقفول
  {
    const q1 = (clean.match(/"/g) || []).length;
    const q2 = (clean.match(/'/g) || []).length;
    if (q1 % 2 || q2 % 2) problems.push('علامة تنصيص مش مقفولة');
    let p = 0;
    for (const ch of clean) { if (ch === '(') p++; else if (ch === ')') p--; }
    if (p !== 0) problems.push('أقواس عادية مش متوازنة');
  }

  return problems;
}

function walk(dir, filter, out = [], skip = new Set(['.git', 'node_modules'])) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, filter, out, skip);
    else if (filter(e.name)) out.push(p);
  }
  return out;
}

function cssChecks() {
  const files = walk(ROOT, (n) => n.toLowerCase().endsWith('.css'));
  if (!files.length) { ok('css: فيه ملفات CSS', false); return { files: 0 }; }
  let bad = 0;
  for (const f of files) {
    const rel = path.relative(ROOT, f);
    const problems = cssProblems(f);
    if (problems.length) { bad++; ok(`css: ${rel}`, false, problems.join(' | ')); }
    else ok(`css: ${rel}`, true);
  }
  return { files: files.length, bad };
}

/* ─────────────────── ٢) كشف التطبيقات من sw.js ─────────────────── */

function findApps(ignore = []) {
  const apps = [];
  const sws = walk(ROOT, (n) => n === 'sw.js', [], new Set(['.git', 'node_modules']));
  for (const sw of sws) {
    const dir = path.dirname(sw);
    const src = fs.readFileSync(sw, 'utf8');
    const mApp = src.match(/var\s+APP\s*=\s*['"]([^'"]+)['"]/);
    const mScope = src.match(/var\s+SCOPE_PATH\s*=\s*['"]([^'"]+)['"]/);
    if (!mApp || !mScope) continue;
    if (ignore.includes(path.relative(ROOT, dir) || '.')) continue;
    const page = path.join(dir, 'index.html');
    if (!fs.existsSync(page)) continue;
    apps.push({
      name: mApp[1],
      dir,
      relDir: path.relative(ROOT, dir) || '.',
      page,
      scope: mScope[1].endsWith('/') ? mScope[1] : mScope[1] + '/',
    });
  }
  return apps.sort((a, b) => a.scope.length - b.scope.length);
}

/* ─────────────── ٣) فحص ثابت للصفحة (الملفات المشار إليها) ─────────────── */

function localRefs(html) {
  const refs = new Set();
  const re = /(?:href|src)\s*=\s*["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(html))) {
    const u = m[1].trim();
    if (!u || /^(https?:|data:|blob:|mailto:|tel:|#|javascript:)/i.test(u)) continue;
    refs.add(u.split('?')[0].split('#')[0]);
  }
  return [...refs];
}

function pageStaticChecks(app) {
  const html = fs.readFileSync(app.page, 'utf8');
  const missing = [];
  for (const ref of localRefs(html)) {
    if (ref === '/' || ref.endsWith('/')) continue; // مجلدات
    let target;
    if (ref.startsWith('/')) {
      // مسار مطلق: جوه نطاق التطبيق يتحوّل للريبو، بره النطاق = ملف الموقع الأم
      if (!ref.startsWith(app.scope)) { note(`${app.name}: ${ref} ملف مشترك بره الريبو (بيتجاهز وقت النشر)`); continue; }
      target = path.join(app.dir, ref.slice(app.scope.length));
    } else {
      target = path.join(app.dir, ref);
    }
    if (!fs.existsSync(target)) missing.push(ref);
  }
  ok(`page:${app.name}: كل ملفاته المشار إليها موجودة`, missing.length === 0, missing.slice(0, 6).join(', '));

  const hasBuild = /<meta name="app-build" content="([^"]*)">/.test(html);
  if (hasBuild) {
    const sw = fs.readFileSync(path.join(app.dir, 'sw.js'), 'utf8');
    const m = sw.match(/const BUILD = '([^']+)'/) || sw.match(/const V = '([^']+)'/);
    const b = html.match(/<meta name="app-build" content="([^"]*)">/)[1];
    if (m) ok(`page:${app.name}: الختم مطابق للـBUILD`, b === m[1], `app-build="${b}" BUILD="${m[1]}"`);
  }
}

/* ───────────────────────── ٤) سيرفر محلي ───────────────────────── */

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

const remoteCache = new Map();

function startServer(apps) {
  const byScope = [...apps].sort((a, b) => b.scope.length - a.scope.length);
  const server = http.createServer(async (req, res) => {
    const url = decodeURIComponent((req.url || '/').split('?')[0]);
    const app = byScope.find((a) => url === a.scope || url.startsWith(a.scope));
    if (app) {
      let rel = url.slice(app.scope.length);
      if (rel === '' || rel.endsWith('/')) rel += 'index.html';
      const file = path.join(app.dir, rel);
      if (!file.startsWith(app.dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('404');
        return;
      }
      const body = fs.readFileSync(file);
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(body);
      return;
    }
    // ملفات الموقع الأم المشتركة: من نسخة الموقع لو اتعرفت، وإلا بتتخدم فاضية
    if (SHARED) {
      const f = path.join(SHARED, url);
      if (f.startsWith(SHARED) && fs.existsSync(f) && !fs.statSync(f).isDirectory()) {
        res.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(fs.readFileSync(f));
        return;
      }
    }
    // آخر حل: الملف المشترك بيتجاب من الموقع الحي مرة واحدة (وبيتخزن للجلسة)
    if (!remoteCache.has(url)) {
      let got = null;
      try {
        const r = await fetch('https://chapter-in-a-minute.github.io' + url, { signal: AbortSignal.timeout(4000) });
        got = r.ok ? Buffer.from(await r.arrayBuffer()) : null;
      } catch (e) { got = null; }
      remoteCache.set(url, got);
      if (got) note(`ملف مشترك اتجاب من الموقع الحي: ${url} (أفضل: --shared على نسخة الريبو الأم)`);
    }
    const hit = remoteCache.get(url);
    if (hit) {
      res.writeHead(200, { 'Content-Type': MIME[path.extname(url).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(hit);
      return;
    }
    res.writeHead(200, { 'Content-Type': url.endsWith('.css') ? 'text/css' : 'text/javascript', 'Cache-Control': 'no-store' });
    res.end(url.startsWith('/privacy') ? '<!doctype html><title>privacy</title>' : '');
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

/* ───────────────────────── ٥) كروم + CDP ───────────────────────── */

function findChrome() {
  const cands = [process.env.CHROME, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'];
  for (const c of cands) {
    if (!c) continue;
    try {
      const r = spawn(c, ['--version'], { stdio: 'ignore' });
      r.on('error', () => {});
      if (r.pid) return c;
    } catch (e) { /* جرّب اللي بعده */ }
  }
  return null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launchChrome(bin) {
  const port = 9200 + Math.floor(Math.random() * 500);
  const profile = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'gate-chrome-'));
  const proc = spawn(bin, [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars',
    '--window-size=390,844', '--disable-extensions', 'about:blank',
  ], { stdio: 'ignore' });
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (r.ok) {
        const j = await r.json();
        return { proc, port, wsUrl: j.webSocketDebuggerUrl, profile };
      }
    } catch (e) { /* لسه بيقوم */ }
    await sleep(100);
  }
  try { proc.kill('SIGKILL'); } catch (e) {}
  throw new Error('كروم مقامش');
}

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.listeners = []; }
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = (e) => rej(new Error('ws error')); });
    const c = new CDP(ws);
    ws.onmessage = (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      if (msg.id && c.pending.has(msg.id)) {
        const { res, rej } = c.pending.get(msg.id);
        c.pending.delete(msg.id);
        msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
      } else if (msg.method) {
        for (const l of c.listeners) l(msg);
      }
    };
    return c;
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify(payload));
      setTimeout(() => {
        if (this.pending.has(id)) { this.pending.delete(id); rej(new Error(`timeout ${method}`)); }
      }, 30000);
    });
  }
  on(fn) { this.listeners.push(fn); }
  close() { try { this.ws.close(); } catch (e) {} }
}

async function inspectPage(cdp, url, probes) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const errors = [];
  const netFail = [];
  const netBad = [];

  cdp.on((msg) => {
    if (msg.sessionId !== sessionId) return;
    const p = msg.params || {};
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = p.exceptionDetails || {};
      errors.push('استثناء: ' + ((d.exception && (d.exception.description || d.exception.value)) || d.text || '?').split('\n')[0]);
    } else if (msg.method === 'Runtime.consoleAPICalled' && p.type === 'error') {
      errors.push('console.error: ' + (p.args || []).map((a) => a.value ?? a.description ?? a.type).join(' ').split('\n')[0]);
    } else if (msg.method === 'Log.entryAdded' && p.entry && p.entry.level === 'error') {
      const t = (p.entry.text || '') + ' ' + (p.entry.url || '');
      if (/favicon\.ico/.test(t)) return;
      // 404 لمورد بيتغطى في فحص «مورد محلي فاشل» — مش خطأ JS مكرر
      if (/Failed to load resource/i.test(t)) return;
      errors.push('log: ' + t.trim().slice(0, 200));
    } else if (msg.method === 'Network.loadingFailed') {
      if (p.errorText === 'net::ERR_ABORTED') return;
      netFail.push(`${p.errorText}`);
    } else if (msg.method === 'Network.responseReceived') {
      const r = p.response || {};
      if (r.status >= 400) netBad.push(`${r.status} ${String(r.url).replace(/^https?:\/\/[^/]+/, '')}`);
    }
  });

  await cdp.send('Runtime.enable', {}, sessionId);
  await cdp.send('Log.enable', {}, sessionId);
  await cdp.send('Network.enable', {}, sessionId);
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }, sessionId);

  const loaded = new Promise((res) => {
    const t = setTimeout(res, 20000);
    cdp.on((msg) => {
      if (msg.sessionId === sessionId && msg.method === 'Page.loadEventFired') { clearTimeout(t); res(); }
    });
  });
  await cdp.send('Page.navigate', { url }, sessionId);
  await loaded;
  await sleep(1500);

  // استنى لحد ما #app يبقى فيه محتوى (أو ٨ ثواني)
  for (let i = 0; i < 16; i++) {
    const r = await cdp.send('Runtime.evaluate', {
      expression: `(()=>{const a=document.getElementById('app');return a? a.children.length : 0})()`,
      returnByValue: true,
    }, sessionId);
    if (r.result && r.result.value > 0) break;
    await sleep(500);
  }
  await sleep(300);

  const measureExpr = `(() => {
    const probes = ${JSON.stringify(probes)};
    const out = {};
    const g = (el, p) => el ? getComputedStyle(el).getPropertyValue(p).trim() : null;
    const r2 = (n) => Math.round(n * 10) / 10;
    out['@title'] = document.title;
    out['@body.bg'] = g(document.body, 'background-color');
    out['@body.color'] = g(document.body, 'color');
    out['@body.font'] = g(document.body, 'font-family');
    out['@body.fontSize'] = g(document.body, 'font-size');
    out['@html.dir'] = document.documentElement.getAttribute('dir');
    const rs = getComputedStyle(document.documentElement);
    for (const v of ['--bg','--ink','--brand','--surface','--gold','--r','--z']) {
      const val = rs.getPropertyValue(v).trim();
      if (val) out['@var' + v] = val;
    }
    out['@appChildren'] = (document.getElementById('app') || {children:{length:0}}).children.length;
    for (const sel of probes) {
      const els = document.querySelectorAll(sel);
      out[sel + '.count'] = els.length;
      if (!els.length) continue;
      const el = els[0];
      const cs = getComputedStyle(el);
      const b = el.getBoundingClientRect();
      out[sel + '.w'] = r2(b.width);
      out[sel + '.h'] = r2(b.height);
      out[sel + '.bg'] = cs.backgroundColor;
      out[sel + '.color'] = cs.color;
      out[sel + '.font'] = cs.fontFamily;
      out[sel + '.fontSize'] = cs.fontSize;
      out[sel + '.radius'] = cs.borderTopLeftRadius;
      out[sel + '.display'] = cs.display;
    }
    return out;
  })()`;

  const measured = await cdp.send('Runtime.evaluate', { expression: measureExpr, returnByValue: true, awaitPromise: true }, sessionId);
  const values = (measured.result && measured.result.value) || {};

  if (process.argv.includes('--dump')) {
    const dump = await cdp.send('Runtime.evaluate', {
      expression: `(()=>{const c={};document.querySelectorAll('#app *').forEach(e=>{const k=e.tagName.toLowerCase()+(e.className&&typeof e.className==='string'?'.'+e.className.trim().split(/\\s+/).join('.'):'');c[k]=(c[k]||0)+1});return Object.entries(c).sort((a,b)=>b[1]-a[1]).slice(0,30)})()`,
      returnByValue: true,
    }, sessionId);
    console.log('DUMP', JSON.stringify(dump.result && dump.result.value));
  }

  await cdp.send('Target.closeTarget', { targetId }).catch(() => {});
  return { errors, netFail, netBad, values };
}

/* ───────────────────────── ٦) المقارنة ───────────────────────── */

function loadBaseline() {
  try { return JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8')); } catch (e) { return null; }
}

function compare(appName, values, baseline) {
  if (!baseline || !baseline.apps || !baseline.apps[appName]) {
    ok(`قيم:${appName}: مسجّلة`, false, 'مفيش سجل — شغّل --accept-baseline على بناء معتمد الأول');
    return 0;
  }
  const exp = baseline.apps[appName];
  let diffs = 0;
  const keys = new Set([...Object.keys(exp), ...Object.keys(values)]);
  for (const k of keys) {
    const a = exp[k];
    const b = values[k];
    if (a === undefined) { diffs++; ok(`قيم:${appName}:${k}`, false, `جديد: ${JSON.stringify(b)}`); continue; }
    if (b === undefined) { diffs++; ok(`قيم:${appName}:${k}`, false, `ماتقاسش (المتوقع ${JSON.stringify(a)})`); continue; }
    const same = JSON.stringify(a) === JSON.stringify(b);
    if (!same) diffs++;
    ok(`قيم:${appName}:${k}`, same, same ? '' : `المتوقع ${JSON.stringify(a)} · المقاس ${JSON.stringify(b)}`);
  }
  return diffs;
}

/* ─────────────────────────── التشغيل ─────────────────────────── */

const config = fs.existsSync(CONFIG_PATH) ? JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')) : {};
const apps = findApps(config.ignore || []);
if (!apps.length) {
  console.error('مالقيتش أي تطبيق (sw.js فيه APP وSCOPE_PATH + index.html) في ' + ROOT);
  process.exit(2);
}

const probesFor = (name) => (config.probes && config.probes[name]) || ['.top', '.card'];
const routeFor = (name) => (config.routes && config.routes[name]) || '';

console.log(`— البوابة على ${ROOT}`);
console.log(`— التطبيقات: ${apps.map((a) => `${a.name} (${a.scope})`).join(' · ')}`);
{
  const all = walk(ROOT, () => true, [], new Set(['.git', 'node_modules'])).length;
  const cssN = walk(ROOT, (n) => n.toLowerCase().endsWith('.css'), [], new Set(['.git', 'node_modules'])).length;
  console.log(`— التغطية: ${cssN} ملف CSS · ${apps.length} صفحة تطبيق · ${all} ملف في الشجرة`);
}

// ١) CSS
const css = cssChecks();

// ٢) ثابت للصفحات
for (const a of apps) pageStaticChecks(a);

// ٣) كروم
const chromeBin = findChrome();
let measuredAll = {};
if (!chromeBin) {
  ok('browser: كروم موجود', false, 'مالقيتش كروم على الجهاز');
} else {
  const { server, port } = await startServer(apps);
  const { proc, wsUrl } = await launchChrome(chromeBin);
  try {
    const cdp = await CDP.connect(wsUrl);
    for (const a of apps) {
      const url = `http://127.0.0.1:${port}${a.scope}${routeFor(a.name)}`;
      let res;
      try {
        res = await inspectPage(cdp, url, probesFor(a.name));
      } catch (e) {
        ok(`js:${a.name}: الصفحة اتحمّلت`, false, String(e.message || e));
        continue;
      }
      const appErrors = res.errors.slice();
      const hardNet = res.netBad.filter((x) => !/^4\d\d \/data\//.test(x));
      ok(`js:${a.name}: صفر خطأ JS`, appErrors.length === 0, appErrors.slice(0, 5).join(' | '));
      ok(`js:${a.name}: صفر مورد محلي فاشل`, hardNet.length === 0, hardNet.slice(0, 5).join(' | '));
      if (res.netBad.length !== hardNet.length) note(`${a.name}: مورد data/ رجع خطأ (اختياري، مش فشل): ${res.netBad.filter((x) => /\/data\//.test(x)).slice(0, 3).join(' · ')}`);
      if (res.netFail.length) note(`${a.name}: طلبات اتقطعت: ${[...new Set(res.netFail)].join(' · ')}`);
      const rendered = (res.values['@appChildren'] || 0) > 0;
      ok(`js:${a.name}: التطبيق رسم محتوى`, rendered, `عناصر #app = ${res.values['@appChildren']}`);
      measuredAll[a.name] = res.values;
    }
    cdp.close();
  } finally {
    try { proc.kill('SIGKILL'); } catch (e) {}
    server.close();
  }
}

// ٤) المقارنة بالسجل
if (ACCEPT) {
  const data = { note: 'قيم مقاسة على بناء معتمد — تتغيّر بالـ--accept-baseline بس', captured: new Date().toISOString(), apps: measuredAll };
  fs.writeFileSync(BASELINE_PATH, JSON.stringify(data, null, 1) + '\n', 'utf8');
  console.log(`— السجل اتكتب: ${path.relative(ROOT, BASELINE_PATH)} (${Object.keys(measuredAll).length} تطبيق)`);
} else {
  const baseline = loadBaseline();
  if (!baseline) {
    // أول تشغيل على ريبو مفيهوش سجل: بنسجّل القيم وبنسيب الباب مقفول،
    // لحد ما حد يراجعها ويعملها كوميت مع البوابة.
    fs.writeFileSync(BASELINE_PATH, JSON.stringify({
      note: 'قيم مقاسة — راجعها واعملها كوميت مع البوابة',
      captured: new Date().toISOString(), apps: measuredAll,
    }, null, 1) + '\n', 'utf8');
    ok('قيم: السجل موجود', false, `اتسجل دلوقتي في ${path.relative(ROOT, BASELINE_PATH)} — راجعه، شغّل البوابة تاني، واعمله كوميت`);
  } else {
    for (const a of apps) if (measuredAll[a.name]) compare(a.name, measuredAll[a.name], baseline);
  }
}

// ─────────────── الخلاصة ───────────────
if (JSON_OUT) {
  console.log(JSON.stringify({
    root: ROOT, apps: apps.map((a) => ({ name: a.name, scope: a.scope, dir: a.relDir })),
    cssFiles: css.files, pass: pass.length, fail: fail.length, fails: fail, warnings: warn,
    measured: measuredAll,
  }, null, 1));
} else {
  console.log('');
  if (warn.length) { console.log('— تنبيهات (مش فشل) —'); warn.forEach((w) => console.log('  · ' + w)); console.log(''); }
  if (fail.length) {
    console.log('— اللي فشل —');
    fail.forEach((f) => console.log('  ✗ ' + f));
    console.log('');
  }
  console.log(`${pass.length} نجح · ${fail.length} فشل`);
  console.log(fail.length ? 'الباب مقفول — النشر مرفوض ⛔' : 'البوابة مفتوحة ✅');
}
process.exit(fail.length ? 1 : 0);
