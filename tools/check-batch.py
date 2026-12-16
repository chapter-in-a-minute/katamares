# -*- coding: utf-8 -*-
"""بوابة الفحص الآلي قبل إرسال أي دفعة. تفشل بسرعة: أي قاعدة تفشل ← الدفعة متتبعتش.
الاستخدام: python3 check-batch.py 2027-09-14 2027-09-15 ...
"""
import json, re, sys, os, subprocess
REPO = '/home/sandbox/katamares'
AR = '٠١٢٣٤٥٦٧٨٩'
def to_en(s): return ''.join(str(AR.index(c)) if c in AR else c for c in str(s))
DIA = re.compile(r'[\u064B-\u0652\u0670\u0640]')
WS = re.compile(r'[\s\u00A0\u1680\u2000-\u200F\u2028\u2029\u202F\u205F\u3000\uFEFF]+')

def norm_ws(s):
    """تطبيع الفراغ فقط: كل أنواع المسافات والأسطر ← مسافة واحدة، وشيل الأطراف."""
    return WS.sub(' ', str(s)).strip()

def strip_di(s):
    """شيل التشكيل وتوحيد الحروف (بدون لمس الفراغ)."""
    return DIA.sub('', str(s)).replace('ٱ','ا').replace('أ','ا').replace('إ','ا').replace('آ','ا').replace('ى','ي').replace('ة','ه')

def eq_text(a, b):
    return norm_ws(strip_di(a)) == norm_ws(strip_di(b))

def has_text(needle, hay):
    return norm_ws(strip_di(needle)) in norm_ws(strip_di(hay))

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
import glob as _glob
_cands = ['/downloads/merged-multi.json', '/downloads/عظات/merged-multi.json', REPO + '/data/merged-multi.json']
_cands += sorted(_glob.glob('/downloads/merged-multi-*.json'))
_cands = [c for c in _cands if os.path.exists(c)]
_cands.sort(key=lambda c: os.path.getmtime(c), reverse=True)   # الأحدث الأول
for mp in _cands:
    if os.path.exists(mp):
        d = json.load(open(mp))
        pages = d.get('pages', d) if isinstance(d, dict) else d
        if isinstance(pages, dict):
            for k, v in pages.items(): MULTI[str(k)] = v
        else:
            for pg in pages:
                bk = pg.get('book_id', pg.get('book'))
                MULTI['%s|%s' % (bk, pg.get('chapter'))] = pg
        MULTI_SRC = mp
        break

STOP = set('''في من على إلى عن أن إن ما لا لم لن هو هي هم أنا نحن أنت كان كانت يكون تكون هذا هذه ذلك تلك التي الذي الذين مع كل بعض بين قد وقد ثم حتى إذا إذ كما لأن لكن بل أو و ف ب ل ك يا أي أيضا به له لها بهم منه منها عليه عليها هناك هنا الآن غير سوى بعد قبل عند لدى حين يوم كلها كله جدا نفسه نفسها'''.split())

def norm_ar(x):
    """تطبيع عربي للمقارنة: همزات · ة/ه · ى/ي · تشكيل · «ال» التعريف · «سفر»"""
    x = str(x).replace('سفر', ' ')
    x = DIA.sub('', x) if 'DIA' in globals() else re.sub(r'[\u064B-\u0652\u0670\u0640]', '', x)
    x = x.replace('أ','ا').replace('إ','ا').replace('آ','ا').replace('ٱ','ا').replace('ة','ه').replace('ى','ي')
    words = []
    for w in re.split(r'[\s\u00A0]+', x):
        w = w.strip('.:،؛؟!()«»')
        if w.startswith('ال') and len(w) > 3: w = w[2:]
        if w: words.append(w)
    return ' '.join(words)

def content_words(t):
    t = re.sub(r'[.،؛:؟!«»…()\[\]"\'\\-]', ' ', t)
    t = t.replace('ٱ','ا').replace('أ','ا').replace('إ','ا').replace('آ','ا').replace('ى','ي').replace('ة','ه')
    out = set()
    for w in t.split():
        w = strip_d(w)
        if w and w not in STOP and len(w) > 2: out.add(w)
    return out

def words_of(t):
    return [strip_d(w) for w in re.split(r'\s+', re.sub(r'[.،؛:؟!«»…]', ' ', t)) if strip_d(w)]

def ngrams(ws, n):
    out = set()
    for i in range(len(ws) - n + 1):
        seg = ws[i:i+n]
        out.add(' '.join(seg))
        if seg[0][:1] in ('و', 'ف') and len(seg[0]) > 2:
            out.add(' '.join([seg[0][1:]] + list(seg[1:])))
    return out

def shares_run(a, b, n):
    A = words_of(a); B = words_of(b)
    if len(A) < n or len(B) < n: return False
    return bool(ngrams(A, n) & ngrams(B, n))

def sentences(t):
    return [x.strip() for x in re.split(r'[.؟!]', t) if x.strip()]

NAME2ID = {}
for _k, _pg in MULTI.items():
    _nm = norm_ar(_pg.get('book') or '')
    _id = str(_pg.get('book_id', ''))
    if _nm and _id: NAME2ID.setdefault(_nm, set()).add(_id)

ALIAS = {'مزامير':'مزمور', 'مز':'مزمور', 'اعمال':'اعمال رسل', 'أعمال':'اعمال رسل',
         'امثال':'امثال سليمان', 'الامثال':'امثال سليمان', 'نشيد الانشاد':'نشيد', 'سيراخ':'يشوع ابن سيراخ',
         'رؤيا':'رؤيا يوحنا', 'الرؤيا':'رؤيا يوحنا', '1 بطرس':'بطرس اولي', '2 بطرس':'بطرس ثانيه',
         '١ بطرس':'بطرس اولي', '٢ بطرس':'بطرس ثانيه', '١ كورنثوس':'كورنثوس اولي', '٢ كورنثوس':'كورنثوس ثانيه',
         '١ تسالونيكي':'تسالونيكي اولي', '٢ تسالونيكي':'تسالونيكي ثانيه', '١ تيموثاوس':'تيموثاوس اولي',
         '٢ تيموثاوس':'تيموثاوس ثانيه', '١ يوحنا':'يوحنا اولي', '٢ يوحنا':'يوحنا ثانيه', '٣ يوحنا':'يوحنا ثالثه'}

def book_name_ok(ref, book_id):
    head = ref.split(':')[0]
    head = re.sub(r'[٠-٩0-9]+\s*$', '', head).strip()
    nm = norm_ar(head)
    nm = ALIAS.get(nm, nm)
    ids = NAME2ID.get(nm)
    if not ids: return None            # السفر مش في الكوربس، مش نحكم
    return str(book_id) in ids

def ref_parts(ref):
    """السفر والأصحاح والآية من المرجع نفسه (اسم السفر مطبَّع ← رقمه)"""
    head = ref.split(':')[0]
    m = re.search(r'(\d+)\s*:\s*(\d+)', to_en(ref))
    if not m: return (None, None, None)
    ch = int(m.group(1)); vs = int(m.group(2))
    nm = norm_ar(re.sub(r'[٠-٩0-9]+\s*$', '', head).strip())
    nm = ALIAS.get(nm, nm)
    ids = NAME2ID.get(nm) or set()
    return (sorted(ids)[0] if len(ids) == 1 else None, ch, vs)

def multi_ok(book, ch, verse, sp):
    """مسار merged-multi: صفحة الكتاب/الأصحاح · مقطع يغطي الآية · نصه حرفي في الصفحة · verified"""
    if not MULTI: return False
    pg = MULTI.get('%s|%s' % (book, ch)) or MULTI.get('%s|%s' % (book, str(ch)))
    if not pg: return False
    segs = pg.get('segments') or pg.get('verses') or pg.get('excerpts') or []
    if not (pg.get('verified') or any(x.get('verified') for x in segs) or sp.get('verified')): return False
    page = pg.get('text') or pg.get('content') or pg.get('body') or ''
    for seg in (pg.get('segments') or pg.get('verses') or pg.get('excerpts') or []):
        r = str(seg.get('verse_range') or seg.get('range') or '').strip()
        m = re.match(r'^(\d+)(?:\s*[-–]\s*(\d+))?$', to_en(r))
        if not m: continue
        a = int(m.group(1)); z = int(m.group(2) or a)
        if not (a <= verse <= z): continue
        q = seg.get('quote') or seg.get('excerpt') or seg.get('text') or ''
        mine = sp.get('quote') or ''
        if not q: continue
        if page and not has_text(q, page): continue
        if mine and not eq_text(mine, q): continue   # الاقتباس المذكور لازم يكون نص المقطع نفسه
        return True
    return False
fails = []
notes = []
pending = []
reflected = []
waqf = []
total_sup = [0]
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
        closings = {}
        for s in ss:
            txt = ' '.join(it['x'] for it in s['items'])
            if txt.count('ليس') > 2: bad(day, 'قالب-ليس', 'عظة %d: %d' % (s['n'], txt.count('ليس')))
            if txt.count('فمن') > 1: bad(day, 'قالب-فمن', 'عظة %d: %d' % (s['n'], txt.count('فمن')))
            for it in s['items']:
                pt = [q.strip() for q in re.split(r'[.؟!]', it['x']) if q.strip()]
                key = norm_ws(strip_di(pt[-1])) if pt else ''
                if key: closings.setdefault(key, []).append((s['n'], it['ref']))
            ops = [re.match(r'^«(.+?)»', it['x']).group(1) for it in s['items'] if re.match(r'^«(.+?)»', it['x'])]
            if len(ops) != len(set(ops)): bad(day, 'افتتاح-مكرر-داخل-العظة', 'عظة %d' % s['n'])
            if len(s['items']) != len(slots): bad(day, 'عدد-الخانات', 'عظة %d: %d' % (s['n'], len(s['items'])))
            for k, it in enumerate(s['items']):
                body = re.sub(r'«[^»]*»', '', it['x'])   # الاقتباس الحرفي مش كلام الشارح
                _keys = slots[k]['keys'] if k < len(slots) else []
                _bids = [x.split('|')[0] for x in _keys]
                _rb2 = ref_parts(it['ref'])[0]
                if _rb2 and _bids and _rb2 not in _bids:
                    bad(day, 'سفر-المرجع', 'عظة %d · %s (الخانة أسفار %s)' % (s['n'], it['ref'], ','.join(_bids)))
                elif not _rb2:
                    _bn = book_name_ok(it['ref'], _bids[0]) if _bids else None
                    if _bn is False:
                        bad(day, 'سفر-المرجع', 'عظة %d · %s (الخانة سفر %s)' % (s['n'], it['ref'], _bids[0]))
                body_q = re.sub(r'«[^»]*»', ' ', it['x'])      # الاقتباس المعلَّم مش كلامنا
                W = content_words(body_q); Vv = content_words(it['v'])
                if len(W) >= 8:
                    ratio = len(W & Vv) / len(W)
                    if ratio > 0.45:
                        bad(day, 'إعادة-صياغة', 'عظة %d · %s · %.0f%% من كلمات العنصر من الآية' % (s['n'], it['ref'], ratio * 100))
                if it['support'].get('type') == 'father' and it['support'].get('quote'):
                    total_sup[0] += 1
                    shared = len(W & content_words(it['support']['quote']))
                    if shared <= 1:
                        reflected.append((day, s['n'], it['ref'], shared))
                wc = len(it['x'].split())
                if wc < 25 or wc > 55: bad(day, 'طول-العنصر', 'عظة %d · %s · %d كلمة' % (s['n'], it['ref'], wc))
                ss_ = sentences(it['x'])
                dup = any(shares_run(ss_[i], ss_[j], 5) for i in range(len(ss_)) for j in range(i+1, len(ss_)))
                if len(ss_) >= 2 and shares_run(ss_[-2], ss_[-1], 5): dup = True
                if dup: bad(day, 'جملة-مكررة', 'عظة %d · %s' % (s['n'], it['ref']))
                q_ = (it['support'].get('quote') or '').strip()
                if it['support'].get('type') == 'father' and q_:
                    if q_.startswith('…') or q_.startswith('...') or re.match(r'^(و|ف|ثم|بل|لكن)\s', q_):
                        bad(day, 'سند-مبتور', 'عظة %d · %s' % (s['n'], it['ref']))
                    if q_.endswith('…') or q_.endswith('...'):
                        pending.append((day, s['n'], it['ref'], k))
                if len(re.findall(r'(?<![\u0621-\u064A])لأن', body)) > 1: bad(day, 'قالب-لأن-مكرر', 'عظة %d · %s' % (s['n'], it['ref']))
                if len(re.findall(r'(?:^|[.؟!:]\s*)وال\S', it['x'])) > 1: bad(day, 'قالب-وال-مكرر', 'عظة %d · %s' % (s['n'], it['ref']))
                refs[(k, it['ref'])] = refs.get((k, it['ref']), 0) + 1
                # المرجع: آية واحدة بأرقام عربية
                if re.search(r'\d+:\s*\d+:\d+', it['ref']) or '·' in it['ref']:
                    bad(day, 'صيغة-المرجع', it['ref'])
                # الآية المعروضة موجودة حرفيًا في verses.json
                mm = re.search(r'(\d+)\s*:\s*(\d+)', to_en(it['ref']))
                nums = [int(mm.group(1)), int(mm.group(2))] if mm else []
                _rb0 = ref_parts(it['ref'])[0]
                _keys0 = slots[k]['keys'] if k < len(slots) else []
                b = _rb0 or (_keys0[0].split('|')[0] if _keys0 else None)
                txt_v = V.get(b, {}).get(str(nums[0]), {}).get(str(nums[1]), None) if b and len(nums) > 1 else None
                if txt_v is None: bad(day, 'آية-مش-في-verses', it['ref'])
                elif not eq_text(it['v'], txt_v): bad(day, 'v-مختلف-عن-verses', it['ref'])
                # الافتتاح المقتبس موجود في الآية
                m = re.match(r'^«(.+?)»', it['x'])
                if m and not has_text(norm_ws(m.group(1))[:60], it['v']): bad(day, 'افتتاح-مش-في-الآية', it['ref'])
                # السند: لازم يكون من الكوربس على نفس الخانة، أو none
                sp = it['support']
                _rb, _rc, _rv = ref_parts(it['ref'])
                if sp.get('type') == 'father':
                    key = slots[k]['keys'][0] if k < len(slots) else None
                    q = CORPUS.get(key)
                    for _k2 in (slots[k]['keys'] if k < len(slots) else []):
                        _kb = _k2.split('|')[0]
                        if _rb and _kb != _rb: continue      # سفر تاني، متدورش فيه
                        if CORPUS.get(_k2) and CORPUS[_k2]['quote'] == (sp.get('quote') or ''):
                            q = CORPUS[_k2]; key = _k2; break
                    bk = _rb or (key.split('|')[0] if key else '')
                    verse_no = _rv or (nums[1] if len(nums) > 1 else 0)
                    if _rc: ch_for_multi = _rc
                    else: ch_for_multi = nums[0] if nums else 0
                    mine = norm_ws(sp.get('quote') or '')
                    okA = bool(q) and (eq_text(q['quote'], mine) or (
                        len(mine) >= 60 and mine.endswith('.') and norm_ws(strip_di(q['quote'])).startswith(norm_ws(strip_di(mine)))))
                    if okA:   # الكوربس بيقول الاقتباس على أنهي آية؟ لازم يغطي آية العنصر
                        _r = re.match(r'^(\d+)(?:\s*[-–]\s*(\d+))?$', to_en(str(q.get('range', ''))).strip())
                        if _r:
                            _a = int(_r.group(1)); _z = int(_r.group(2) or _a)
                            if verse_no and not (_a <= verse_no <= _z): okA = False
                    okB = multi_ok(bk, ch_for_multi, verse_no, sp)
                    if not (okA or okB): bad(day, 'سند-مش-في-الكوربس', it['ref'])
                    if mine.endswith('…') or mine.endswith('...'):
                        if not (okA or okB):   # «…» مقبول لو جاي من المصدر، ومرفوض لو إحنا اللي قاصرينه
                            bad(day, 'سند-مبتور', 'عظة %d · %s' % (s['n'], it['ref']))
                        else:
                            waqf.append((day, s['n'], it['ref']))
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
        for key, where in closings.items():
            if len(where) > 1:
                bad(day, 'ختام-مكرر', 'متطابق حرفيًا: «%s» × %d: %s' % (key[:40], len(where), ' · '.join('عظة %d' % w[0] for w in where)))
        _cl = list(closings.keys())
        for _i in range(len(_cl)):
            for _j in range(_i + 1, len(_cl)):
                if _cl[_i] != _cl[_j] and shares_run(_cl[_i], _cl[_j], 5):
                    bad(day, 'ختام-مكرر', '٥ كلمات مشتركة: «%s» / «%s»' % (_cl[_i][:35], _cl[_j][:35]))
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
    print('البوابة بتضمن الشكل والسند الحرفي؛ المعنى مراجعة بشرية.')
    if waqf:
        print('تحذير سند-منتهي-بوقف: %d عنصر سنده مقتبس من مقطع منتهي بـ«…» (القطع من المصدر مش مننا):' % len(waqf))
        for w in waqf[:40]:
            print('  - %s · عظة %d · %s' % (w[0], w[1], w[2]))
    if reflected:
        print('تحذير سند-مش-منعكس: %d عنصر من %d عندهم صفر أو كلمة واحدة مشتركة مع السند:' % (len(reflected), total_sup[0]))
        for r in reflected[:40]:
            print('  - %s · عظة %d · %s · مشترك %d' % (r[0], r[1], r[2], r[3]))
    if MULTI_SRC:
        print('الكوربس: %s · %d صفحة · %d مقطع' % (MULTI_SRC, len(MULTI),
              sum(len(p.get('excerpts') or p.get('verses') or p.get('segments') or []) for p in MULTI.values())))
    print('✅ الدفعة عدّت كل الفحوص: %d يوم' % len(days))
    for nt in notes[:12]: print('  ملاحظة:', ' · '.join(map(str, nt)))

if __name__ == '__main__':
    main(sys.argv[1:])
