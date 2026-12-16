# -*- coding: utf-8 -*-
"""بوابة الفحص الآلي قبل إرسال أي دفعة. تفشل بسرعة: أي قاعدة تفشل ← الدفعة متتبعتش.
الاستخدام: python3 check-batch.py 2027-09-14 2027-09-15 ...
"""
import json, re, sys, os, subprocess
REPO = '/home/sandbox/katamares'
AR = '٠١٢٣٤٥٦٧٨٩'
def to_en(s): return ''.join(str(AR.index(c)) if c in AR else c for c in str(s))
def strip_d(s):
    return re.sub(r'[\u064B-\u0652\u0670\u0640]', '', s).replace('ٱ','ا').replace('أ','ا').replace('إ','ا').replace('آ','ا').replace('ى','ي').replace('ة','ه').replace(' ','')
V = json.load(open(REPO + '/data/verses.json'))
CORPUS = {}
for f in os.listdir('/downloads'):
    if ('patristic-corpus' in f or 'merged-corpus' in f) and f.endswith('.json'):
        for r in json.load(open('/downloads/' + f))['refs']:
            if r.get('quotes'):
                CORPUS.setdefault(r['key'], r['quotes'][0])
M = {d['date']: d for d in json.load(open(REPO + '/data/readings-map.json'))['days']}
# مسار السند التاني: merged-multi (صفحات book|chapter بمقاطع بالآية)
MULTI = {}
MULTI_SRC = ''
for mp in ('/downloads/merged-multi.json', '/downloads/عظات/merged-multi.json', REPO + '/data/merged-multi.json'):
    if os.path.exists(mp):
        d = json.load(open(mp))
        pages = d.get('pages', d) if isinstance(d, dict) else d
        if isinstance(pages, dict):
            for k, v in pages.items(): MULTI[str(k)] = v
        else:
            for pg in pages:
                MULTI['%s|%s' % (pg.get('book'), pg.get('chapter'))] = pg
        MULTI_SRC = mp
        break

def multi_ok(book, ch, verse, sp):
    """مسار merged-multi: صفحة الكتاب/الأصحاح · مقطع يغطي الآية · نصه حرفي في الصفحة · verified"""
    if not MULTI: return False
    pg = MULTI.get('%s|%s' % (book, ch)) or MULTI.get('%s|%s' % (book, str(ch)))
    if not pg: return False
    if not (pg.get('verified') or sp.get('verified')): return False
    page = pg.get('text') or pg.get('content') or pg.get('body') or ''
    for seg in (pg.get('segments') or []):
        r = str(seg.get('verse_range') or seg.get('range') or '').strip()
        m = re.match(r'^(\d+)(?:\s*[-–]\s*(\d+))?$', to_en(r))
        if not m: continue
        a = int(m.group(1)); z = int(m.group(2) or a)
        if not (a <= verse <= z): continue
        q = seg.get('quote') or seg.get('text') or ''
        mine = sp.get('quote') or ''
        if not q or strip_d(q) not in strip_d(page): continue
        if mine and strip_d(mine) != strip_d(q): continue   # الاقتباس المذكور لازم يكون نص المقطع نفسه
        return True
    return False
fails = []
notes = []
AR2BOOK = {'متى':'40','مرقس':'41','لوقا':'42','يوحنا':'43','أعمال':'44','رومية':'45','مزامير':'19','مز':'19'}
def bad(day, rule, detail): fails.append((day, rule, detail))

def book_of(ref):
    t = to_en(ref).split(':')[0]
    for name, b in AR2BOOK.items():
        if t.startswith(name): return b
    return t.split()[0] if t.split() else ''

def main(days):
    for day in days:
        p = REPO + '/data/sermons/%s.json' % day
        if not os.path.exists(p): bad(day, 'ملف', 'مش موجود'); continue
        j = json.load(open(p))
        ss = (j.get('sel') or {}).get('sermons') or []
        slots = [s for s in M[day]['slots'] if s['slot'] not in ('مزمور العشية', 'مزمور باكر')]
        refs = {}
        for s in ss:
            txt = ' '.join(it['x'] for it in s['items'])
            if txt.count('ليس') > 2: bad(day, 'قالب-ليس', 'عظة %d: %d' % (s['n'], txt.count('ليس')))
            if txt.count('فمن') > 1: bad(day, 'قالب-فمن', 'عظة %d: %d' % (s['n'], txt.count('فمن')))
            starts = {}
            for it in s['items']:
                pt = [q.strip() for q in re.split(r'[.؟!]', it['x']) if q.strip()]
                key = ' '.join(pt[-1].split()[:2]) if pt else ''
                starts[key] = starts.get(key, 0) + 1
            for key, c in starts.items():
                if c >= 3: bad(day, 'ختام-مكرر', 'عظة %d: «%s» × %d' % (s['n'], key, c))
            ops = [re.match(r'^«(.+?)»', it['x']).group(1) for it in s['items'] if re.match(r'^«(.+?)»', it['x'])]
            if len(ops) != len(set(ops)): bad(day, 'افتتاح-مكرر-داخل-العظة', 'عظة %d' % s['n'])
            if len(s['items']) != len(slots): bad(day, 'عدد-الخانات', 'عظة %d: %d' % (s['n'], len(s['items'])))
            for k, it in enumerate(s['items']):
                body = re.sub(r'«[^»]*»', '', it['x'])   # الاقتباس الحرفي مش كلام الشارح
                if len(re.findall(r'(?<![\u0621-\u064A])لأن', body)) > 1: bad(day, 'قالب-لأن-مكرر', 'عظة %d · %s' % (s['n'], it['ref']))
                if len(re.findall(r'(?:^|[.؟!:]\s*)وال\S', it['x'])) > 1: bad(day, 'قالب-وال-مكرر', 'عظة %d · %s' % (s['n'], it['ref']))
                refs[(k, it['ref'])] = refs.get((k, it['ref']), 0) + 1
                # المرجع: آية واحدة بأرقام عربية
                if re.search(r'\d+:\s*\d+:\d+', it['ref']) or '·' in it['ref']:
                    bad(day, 'صيغة-المرجع', it['ref'])
                # الآية المعروضة موجودة حرفيًا في verses.json
                mm = re.search(r'(\d+)\s*:\s*(\d+)', to_en(it['ref']))
                nums = [int(mm.group(1)), int(mm.group(2))] if mm else []
                b = slots[k]['keys'][0].split('|')[0] if k < len(slots) else None
                txt_v = V.get(b, {}).get(str(nums[0]), {}).get(str(nums[1]), None) if b and len(nums) > 1 else None
                if txt_v is None: bad(day, 'آية-مش-في-verses', it['ref'])
                elif strip_d(it['v']) != strip_d(txt_v): bad(day, 'v-مختلف-عن-verses', it['ref'])
                # الافتتاح المقتبس موجود في الآية
                m = re.match(r'^«(.+?)»', it['x'])
                if m and strip_d(m.group(1))[:22] not in strip_d(it['v']): bad(day, 'افتتاح-مش-في-الآية', it['ref'])
                # السند: لازم يكون من الكوربس على نفس الخانة، أو none
                sp = it['support']
                if sp.get('type') == 'father':
                    key = slots[k]['keys'][0] if k < len(slots) else None
                    q = CORPUS.get(key)
                    bk = key.split('|')[0] if key else ''
                    verse_no = nums[1] if len(nums) > 1 else 0
                    okA = bool(q) and q['quote'] == sp.get('quote')
                    okB = multi_ok(bk, nums[0] if nums else 0, verse_no, sp)
                    if not (okA or okB): bad(day, 'سند-مش-في-الكوربس', it['ref'])
                    src = sp.get('source','') or ''
                    f = sp.get('father','') or ''
                    if re.search(r'https?://|www\.|St-Takla|st-takla|\.org|\.com|\.net', src):
                        bad(day, 'مصدر-قبيح', 'اسم موقع أو رابط: ' + src)
                    if f and src.count(f) > 1:
                        bad(day, 'مصدر-مكرر', src)
                    BASE = 'القمص تادرس يعقوب ملطي'
                    if f and not src.startswith(f):
                        bad(day, 'مصدر-بلا-اسم', src)
                    if f and f != BASE and not src.startswith(BASE):
                        bad(day, 'مصدر-بلا-اسم', src)
                    if f and f != BASE and 'نقلًا عن' not in src:
                        bad(day, 'مصدر-بلا-نقل', src)
        # الآية المكررة: تفشل لو الكوربس عنده أكتر من اقتباسين في مدى الخانة (يعني التوزيع ممكن)،
        # وتبقى ملاحظة لو الكوربس عنده اقتباس واحد (قيد كوربس، مش اختيارنا).
        for (k, ref), n in refs.items():
            if n > 2:
                keys = slots[k]['keys'] if k < len(slots) else []
                alt = sum(1 for kk in keys if kk in CORPUS)
                if alt >= 3: bad(day, 'آية-مكررة', '%s × %d (الكوربس عنده %d اقتباسات في الخانة)' % (ref, n, alt))
                else: notes.append((day, 'آية-مكررة (قيد كوربس)', '%s × %d — اقتباس واحد للخانة' % (ref, n)))
    # الفاحص العام
    r = subprocess.run(['node', REPO + '/tools/check-day-files.mjs'], cwd=REPO, capture_output=True, text=True)
    if r.returncode != 0: bad('كل الملفات', 'الفاحص', r.stdout.strip().splitlines()[-1] if r.stdout else '')
    if fails:
        print('❌ الدفعة مرفوضة — %d مخالفة:' % len(fails))
        for f in fails[:40]: print('  -', ' · '.join(map(str, f)))
        sys.exit(1)
    print('✅ الدفعة عدّت كل الفحوص: %d يوم' % len(days))
    for nt in notes[:12]: print('  ملاحظة:', ' · '.join(map(str, nt)))

if __name__ == '__main__':
    main(sys.argv[1:])
