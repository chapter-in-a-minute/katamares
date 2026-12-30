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

# ---- أسماء الآباء المعتمدة (٣٠ ديسمبر ٢٠٢٦) ----
APPROVED_FATHERS = [
    'القمص تادرس يعقوب ملطي', 'تادرس يعقوب ملطي',
    'البابا شنودة الثالث', 'قداسة البابا شنودة الثالث', 'شنودة الثالث',
    'يوحنا الذهبي الفم', 'القديس يوحنا الذهبي الفم', 'الذهبي الفم',
    'كيرلس الكبير', 'القديس كيرلس الكبير', 'القديس كيرلس السكندري',
    'أثناسيوس الرسولي', 'القديس أثناسيوس', 'أثناسيوس',
    'الأنبا متى المسكين', 'متى المسكين',
    'أنطونيوس فكري', 'الأنبا بيشوي', 'بيشوي',
    'الموسوعة الكنسية', 'الموسوعة الكنسية لتفسير العهد القديم',
]
_FATHER_TITLE = re.compile(r'^(?:ال)?(?:قمص|أنبا|الأنبا|قديس|القديس|بابا|البابا|أبونا|الأب|الشماس|الشمامسة)\s+')


def starts_with_full_father(src):
    """بداية السند لازم تكون اسم أب كامل: إما من القايمة المعتمدة، أو لقب + كلمتين على الأقل."""
    s = (src or '').strip()
    if not s:
        return False
    for name in APPROVED_FATHERS:
        if s.startswith(name):
            return True
    m = _FATHER_TITLE.match(s)
    if not m:
        return False
    rest = s[m.end():]
    words = [w for w in re.split(r'[\s،,.:()\[\]]+', rest) if w]
    return len(words) >= 2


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
CORPUS_N = {}          # عدد الاقتباسات المتاحة في كل مفتاح خانة
CORPUS_SEEN = []       # مسارات الكوربس اللي اتقرأت فعلًا (للرسالة التشخيصية)
_corpus_files = [f for f in os.listdir('/downloads')
                 if ('patristic-corpus' in f or 'merged-corpus' in f) and f.endswith('.json')]
for f in _corpus_files:
    CORPUS_SEEN.append('/downloads/' + f)
    for r in json.load(open('/downloads/' + f))['refs']:
        if r.get('quotes'):
            CORPUS.setdefault(r['key'], r['quotes'][0])
            CORPUS_N[r['key']] = max(CORPUS_N.get(r['key'], 0), len(r['quotes']))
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

ALIAS.update({'يوحنا اولي': '1 يوحنا', 'يوحنا ثانيه': '2 يوحنا', 'يوحنا ثالثه': '3 يوحنا',
              'بطرس اولي': '1 بطرس', 'بطرس ثانيه': '2 بطرس',
              'كورنثوس اولي': '1 كورنثوس', 'كورنثوس ثانيه': '2 كورنثوس',
              'تسالونيكي اولي': '1 تسالونيكي', 'تسالونيكي ثانيه': '2 تسالونيكي',
              'تيموثاوس اولي': '1 تيموثاوس', 'تيموثاوس ثانيه': '2 تيموثاوس',
              'اعمال رسل': 'اعمال', 'مزمور': 'مزامير'})

def _loose(nm):
    nm = norm_ar(nm)
    nm = re.sub(r'\s+', '', nm)
    if nm.startswith('ال'): nm = nm[2:]
    return nm

# ===== ١٩ ديسمبر ٢٠٢٦: أسماء الأسفار كانت بتتجاب من صفحات merged-multi بس،
# فلما الملف ده مش موجود في مجلد الفحص كان كل مرجع بيطلع «سفر-غير-معروف»
# حتى في أيام منشورة ومقبولة. المصدر الصح للأسفار موجود في الريبو نفسه.
for _b in json.load(open(REPO + '/data/book-aliases.json'))['books']:
    _bid = str(_b.get('id'))
    for _n in [_b.get('name', '')] + list(_b.get('aliases') or []):
        if _n:
            NAME2ID.setdefault(norm_ar(_n), set()).add(_bid)

NAME2ID_L = {}
for _nm, _ids in NAME2ID.items():
    NAME2ID_L.setdefault(_loose(_nm), set()).update(_ids)
    _al = ALIAS.get(_nm)
    if _al: NAME2ID_L.setdefault(_loose(_al), set()).update(_ids)
for _k2, _v2 in ALIAS.items():
    _ids = NAME2ID.get(_k2)
    if _ids: NAME2ID_L.setdefault(_loose(_v2), set()).update(_ids)

def book_ids(nm):
    """أرقام أسفار محتملة لاسم سفر، بتسامح مع «ال» والأسماء المركبة"""
    nm = norm_ar(to_en(nm))   # «١ يوحنا» = «1 يوحنا» — الأرقام الهندية كانت بتفشل

    for _a, _b in (('الاولي', 'اولي'), ('الاولى', 'اولي'), ('الثانيه', 'ثانيه'), ('الثانية', 'ثانيه'),
                   ('الثالثه', 'ثالثه'), ('الثالثة', 'ثالثه')):
        nm = nm.replace(_a, _b)
    cands = [nm]
    if nm.startswith('ال'): cands.append(nm[2:])
    for c in list(cands):
        a = ALIAS.get(c)
        if a: cands.append(a)
    parts = nm.split()
    if parts: cands.append(parts[0])
    for c in cands:
        ids = NAME2ID_L.get(_loose(c))
        if ids: return ids
    return set()

def _strip_ref_suffix(ref):
    """٣٠ ديسمبر ٢٠٢٦: لاحقة الساعة بين قوسين في آخر المرجع («… 105: 23 (عشية)»)
    بيانات مصاحبة مش جزء من المرجع."""
    return re.sub(r'\s*\([^)]*\)\s*$', '', str(ref or '')).strip()


def ref_parts(ref):
    """السفر والأصحاح والآية من المرجع نفسه (اسم السفر مطبَّع ← رقمه)"""
    ref = _strip_ref_suffix(ref)
    head = ref.split(':')[0]
    m = re.search(r'(\d+)\s*:\s*(\d+)', to_en(ref))
    if not m: return (None, None, None)
    ch = int(m.group(1)); vs = int(m.group(2))
    nm = norm_ar(re.sub(r'[٠-٩0-9]+\s*$', '', head).strip())
    ids = book_ids(nm)
    return (sorted(ids)[0] if len(ids) == 1 else None, ch, vs)

def ref_book(ref):
    """(رقم السفر أو None, الحالة): ok · ambiguous · unknown · unparsed.
    الفاحص كان بياخد None ويسكت ويكمّل بسفر الخانة، فالمرجع اللي سفره مش معروف
    كان بيتفحص في سفر تاني من غير رسالة. دلوقتي الحالة بتتجاب صريحة والمجهول يترفض بصوت عالي."""
    s0 = to_en(str(ref)).strip()
    m = re.match(r'^(.+?)\s+([0-9]+\s*:.*)$', s0)
    if not m: return (None, 'unparsed')
    head = re.sub(r'[0-9]+\s*$', '', m.group(1)).strip()
    ids = book_ids(head)
    if not ids: return (None, 'unknown')
    if len(ids) > 1: return (None, 'ambiguous')
    return (sorted(ids)[0], 'ok')


def quote_anywhere(book, ch, quote):
    """الاقتباس موجود حرفيًا في أي مقطع من صفحة السفر — من غير شرط إن مقطع واحد بعينه يغطي آية العنصر.
    ده كان بيخلي اقتباس حقيقي يرسّب لما المقطع 4-8 والعنصر آيته ١. شرط تغطية المدى بقى للـnone-مبرر بس."""
    if not (book and ch and quote): return False
    pg = MULTI.get('%s|%s' % (book, ch)) or MULTI.get('%s|%s' % (book, str(ch)))
    if not pg: return False
    mine = norm_ws(strip_di(quote))
    if len(mine) < 25: return False
    for ex in (pg.get('segments') or pg.get('verses') or pg.get('excerpts') or []):
        seg = ex.get('quote') or ex.get('excerpt') or ex.get('text') or ''
        if seg and mine in norm_ws(strip_di(seg)): return True
    for fld in ('text', 'content', 'body'):
        page = norm_ws(strip_di(pg.get(fld) or ''))
        if page and mine in page: return True
    return False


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
        # قرار المالك ١٦ ديسمبر: الاقتباس لازم يكون مقطعًا حرفيًا داخل مقطع commentary، ٨ كلمات على الأقل
        if seg.get('kind') and seg.get('kind') != 'commentary': continue
        if mine:
            if len(mine.split()) < 8: continue
            if not has_text(mine, q): continue
        return True
    return False

# ===== قواعد السند المعنوي (إضافة ١٦ ديسمبر ٢٠٢٦) =====
PRE = ('وال', 'بال', 'كال', 'فال', 'لل', 'ال')
SUF = ('هما', 'هم', 'هن', 'ها', 'ه', 'كم', 'كن', 'نا', 'ون', 'ين', 'ات', 'ة', 'ي', 'ك')

def root_of(w):
    """جذر تقريبي: شيل السوابق واللواحق المعروفة (بدون تشكيل) حتى ٣ حروف على الأقل."""
    w = re.sub(r'[\u064B-\u0652\u0670\u0640]', '', str(w))
    w = w.replace('ٱ', 'ا').replace('أ', 'ا').replace('إ', 'ا').replace('آ', 'ا').replace('ى', 'ي').replace('ة', 'ه')
    w = w.strip('.:،؛؟!()«»[]"\'')
    changed = True
    while changed:
        changed = False
        for p in PRE:
            if w.startswith(p) and len(w) - len(p) >= 3:
                w = w[len(p):]; changed = True; break
    changed = True
    while changed:
        changed = False
        for s in SUF:
            if w.endswith(s) and len(w) - len(s) >= 3:
                w = w[:-len(s)]; changed = True; break
    return w

_NAMES_RAW = """يسوع المسيح بطرس بولس موسى داود ابراهيم اسحق يعقوب يوسف يوحنا متى مرقس لوقا ايليا
اشعياء ارميا حزقيال دانيال ايوب يونان نوح ادم حواء مريم اليصابات زكريا هيرودس بيلاطس قيافا سمعان
توما اندراوس فيلبس برثولماوس متياس استفانوس غمالائيل اغريباس فيلكس فستوس تيموثاوس تيطس سيلا ليديا
بريسكلا اكيلا ابولس حنانيا سفيره انسيمس اونيسيفورس ديماس اسرائيل يهوذا لاوي ابرام هارون يشوع
صموئيل شاول سليمان اليشع نعمان حبقوق ملاخي هوشع يوئيل عاموس ميخا ناحوم صفنيا حجي عبديا"""
_SYMBOLS_RAW = """السبت الهيكل الفصح الفطير الختان الناموس البرص الشياطين الشيطان الملائكة المذبح الكرم الخبز
الخمر السمك الزيت القمح العنب الراعي الخروف الحمل الصليب القيامة المعمودية التوبة الصوم العرس
العشاء الكاهن أورشليم الناصرة الجليل السامرة الفردوس"""
ANCHOR_WORDS = {root_of(w) for w in (_NAMES_RAW + ' ' + _SYMBOLS_RAW).split()}

# أسماء الأسفار مش مراسي موضوعية (يوحنا · لوقا · مزامير ...)
BOOK_ROOTS = set()
try:
    for _b in json.load(open(REPO + '/data/book-aliases.json'))['books']:
        for _n in [_b.get('name', '')] + list(_b.get('aliases') or []):
            for _w in re.split(r'[\s ]+', str(_n)):
                if len(_w) > 2: BOOK_ROOTS.add(root_of(_w))
except Exception:
    pass

PRONOUNS = {'هو', 'هي', 'هم', 'هن', 'هما', 'الذي', 'التي', 'الذين', 'اللتين', 'نفسه', 'نفسها',
            'نفسهم', 'إياه', 'إياها', 'إياهم', 'ذاته', 'ذاتها'}

def elem_anchors(it):
    """مراسي العنصر: أسماء علم وأرقام من نص العنصر نفسه (مش من الآية)."""
    body = re.sub(r'«[^»]*»', ' ', it.get('x') or '')
    body = body + ' ' + (it.get('title') or '')
    out = set()
    for w in re.split(r'[\s\u00A0]+', body):
        raw = w.strip('.:،؛؟!()«»[]"\'')
        if not raw: continue
        if re.fullmatch(r'[\d٠-٩]+', raw):
            out.add(('num', to_en(raw)))
            continue
        r = root_of(raw)
        if r in ANCHOR_WORDS and r not in BOOK_ROOTS: out.add(('root', r))
    return out

def quote_anchors(q):
    out = set()
    for w in re.split(r'[\s\u00A0]+', str(q)):
        raw = w.strip('.:،؛؟!()«»[]"\'')
        if not raw: continue
        if re.fullmatch(r'[\d٠-٩]+', raw):
            out.add(('num', to_en(raw))); continue
        out.add(('root', root_of(raw)))
    return out

def has_pronoun(q):
    return any(w.strip('.:،؛؟!()«»[]"\'') in PRONOUNS for w in re.split(r'[\s\u00A0]+', str(q)))

def seg_alternatives(book, ch, verse):
    """عدد المقاطع البديلة اللي بتغطي الآية دي في صفحة الكتاب/الأصحاح."""
    if not MULTI or not book: return 0
    pg = MULTI.get('%s|%s' % (book, ch)) or MULTI.get('%s|%s' % (book, str(ch)))
    if not pg: return 0
    n = 0
    for seg in (pg.get('segments') or pg.get('verses') or pg.get('excerpts') or []):
        rr = None
        m = re.match(r'^(\d+)(?:\s*[-–]\s*(\d+))?$', to_en(str(seg.get('verse_range') or seg.get('range') or '')).strip())
        if m:
            a = int(m.group(1)); z = int(m.group(2) or a)
            rr = (a, z)
        if rr and rr[0] <= verse <= rr[1]: n += 1
    return n

# --- النسخ: مطابق لأداة audit-copy المصلَّحة (fadd0472) بالحرف ---
COPY_STOP = set('من في على إلى عن أن إن ما لا ولا هو هي هم مع هذا هذه ذلك التي الذي كل بل ثم قد كان كانت يكون لم لن إذا كما بين بعد قبل حتى أو و'.split())

def norm_seq(t):
    t = re.sub(r'[ً-ْٰـ]', '', str(t or ''))
    t = re.sub(r'[أإآ]', 'ا', t)
    t = t.replace('ة', 'ه').replace('ى', 'ي')
    t = re.sub(r'[^ء-ي\s]', ' ', t)
    return t.split()

def copy_words(t):
    return [w for w in norm_seq(t) if len(w) > 1 and w not in COPY_STOP]

def longest_run_full(bw, qw):
    """أطول تتابع متصل من bw موجود في qw (تتابع كامل بدون شيل وقف) — يرجع (العدد، المقطع)."""
    best = 0; bi = bj = 0
    for i in range(len(bw)):
        for j in range(i + best + 1, len(bw) + 1):
            seg = bw[i:j]
            if any(qw[k:k + len(seg)] == seg for k in range(len(qw) - len(seg) + 1)):
                if len(seg) > best:
                    best = len(seg); bi, bj = i, j
            else:
                break
    return best, ' '.join(bw[bi:bj])

def commentary_count(book, ch, verse):
    """عدد مقاطع commentary اللي بتغطي الآية وفيها جملة بين ٨ و٤٥ كلمة (لقاعدة none)."""
    if not MULTI or not book: return None
    pg = MULTI.get('%s|%s' % (book, ch)) or MULTI.get('%s|%s' % (book, str(ch)))
    if not pg: return None
    n = 0
    for seg in (pg.get('segments') or pg.get('verses') or pg.get('excerpts') or []):
        kind = seg.get('kind')
        if kind and kind != 'commentary': continue
        m = re.match(r'^(\d+)(?:\s*[-–]\s*(\d+))?$', to_en(str(seg.get('verse_range') or seg.get('range') or '')).strip())
        if not m: continue
        a = int(m.group(1)); z = int(m.group(2) or a)
        if not (a <= verse <= z): continue
        txt = seg.get('quote') or seg.get('excerpt') or seg.get('text') or ''
        if any(8 <= len(x.split()) <= 45 for x in re.split(r'[.؟!؛]', txt) if x.strip()):
            n += 1
    return n
def sentence_split(text):
    """جمل صالحة: ٨–٤٥ كلمة، مطبَّعة"""
    out = []
    for part in re.split(r'[.؟!\n]+', text or ''):
        part = part.strip()
        if 8 <= len(part.split()) <= 45:
            out.append(norm_ws(strip_di(part)))
    return out

def verse_sentences(bk, ch, verse):
    """كل الجمل الصالحة في مقاطع commentary اللي تغطي الآية"""
    out = set()
    if not bk: return out
    pg = MULTI.get('%s|%s' % (bk, ch)) or MULTI.get('%s|%s' % (bk, str(ch)))
    if not pg: return out
    for e in (pg.get('excerpts') or pg.get('verses') or pg.get('segments') or []):
        r = str(e.get('verse_range') or e.get('range') or '').strip()
        m = re.match(r'^(\d+)(?:\s*[-\u2013]\s*(\d+))?$', to_en(r))
        if not m: continue
        a = int(m.group(1)); z = int(m.group(2) or a)
        if not (a <= verse <= z): continue
        if e.get('kind') and e['kind'] != 'commentary': continue
        out |= set(sentence_split(e.get('excerpt') or e.get('quote') or e.get('text') or ''))
    return out

_ALLEX = None
def excerpt_blob():
    """كل مقاطع commentary مطبَّعة، للتحقق من الاقتباس الحرفي"""
    global _ALLEX
    if _ALLEX is None:
        parts = []
        for _k, _pg in MULTI.items():
            for _e in (_pg.get('excerpts') or _pg.get('verses') or _pg.get('segments') or []):
                if _e.get('kind') and _e['kind'] != 'commentary': continue
                _q = _e.get('excerpt') or _e.get('quote') or _e.get('text') or ''
                if _q: parts.append(norm_ws(strip_di(_q)).replace(' ', ''))
        _ALLEX = '\u0001'.join(parts)
    return _ALLEX

fails = []
notes = []
skips = {}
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
    if not CORPUS and not MULTI:
        _near = [f for f in os.listdir('/downloads') if 'corpus' in f.lower() or 'multi' in f.lower()]
        bad('كل الملفات', 'كوربس-مش-محمّل',
            'دوّرت في /downloads على ملفات فيها «patristic-corpus» أو «merged-corpus» وملقيتش. '
            'ملفات مرشّحة موجودة: ' + (', '.join(_near[:8]) if _near else '(مفيش ولا ملف اسمه فيه corpus أو multi)'))
    for day in days:
        p = REPO + '/data/sermons/%s.json' % day
        if not os.path.exists(p): bad(day, 'ملف', 'مش موجود'); continue
        j = json.load(open(p))
        ss = (j.get('sel') or {}).get('sermons') or []
        slots = [s for s in M[day]['slots'] if s['slot'] not in ('مزمور العشية', 'مزمور باكر')]
        # الرموز الشائعة في قراءات اليوم مش مرساة (يسوع · الله بيبقوا في كل آية)
        _day_txt = []
        for _sl in M[day]['slots']:
            for _k in _sl.get('keys') or []:
                _p = str(_k).split('|')
                if len(_p) < 3: continue
                _m = re.match(r'^(\d+)(?:\s*[-–]\s*(\d+))?$', to_en(_p[2]).strip())
                if not _m: continue
                _a = int(_m.group(1)); _z = int(_m.group(2) or _a)
                for _v in range(_a, _z + 1):
                    _t = (V.get(_p[0]) or {}).get(str(_p[1]), {}).get(str(_v))
                    if _t: _day_txt.append(_t)
        _cnt = {}
        for _t in _day_txt:
            for _r in {root_of(w) for w in re.split(r'[\s\u00A0]+', _t)}:
                if _r in ANCHOR_WORDS: _cnt[_r] = _cnt.get(_r, 0) + 1
        _generic = {_r for _r, _c in _cnt.items() if _c > 2}
        refs = {}
        closings = {}
        DAYV = {}
        for _s0 in ss:
            for _it0 in _s0['items']:
                DAYV[_it0['ref']] = _it0['v']
        SLOTSENT = {}
        USED = set()
        for _s0 in ss:
            for _k0, _it0 in enumerate(_s0['items']):
                _sp0 = _it0.get('support') or {}
                if _sp0.get('type') == 'father' and _sp0.get('quote'):
                    USED |= set(sentence_split(_sp0['quote']))
                _rb0, _rc0, _rv0 = ref_parts(_it0['ref'])
                _bk0 = _rb0 or (slots[_k0]['keys'][0].split('|')[0] if _k0 < len(slots) and slots[_k0]['keys'] else '')
                if _bk0 and _rc0 and _rv0:
                    SLOTSENT.setdefault(_k0, set()).update(verse_sentences(_bk0, _rc0, _rv0))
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
                _rb2, _rst = ref_book(it['ref'])
                if _rst == 'unknown':
                    bad(day, 'سفر-غير-معروف', 'عظة %d · %s — الاسم مش في جدول الأسفار (data/book-aliases.json)' % (s['n'], it['ref']))
                elif _rst == 'ambiguous':
                    bad(day, 'سفر-ملتبس', 'عظة %d · %s' % (s['n'], it['ref']))
                elif _rst == 'unparsed':
                    bad(day, 'مرجع-مش-مفهوم', 'عظة %d · %s' % (s['n'], it['ref']))
                elif _rb2 and _bids and _rb2 not in _bids:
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
                if (it.get('support') or {}).get('type') == 'father' and (it.get('support') or {}).get('quote'):
                    total_sup[0] += 1
                    shared = len(W & content_words((it.get('support') or {}).get('quote') or ''))
                    if shared <= 1:
                        reflected.append((day, s['n'], it['ref'], shared))
                wc = len(it['x'].split())
                if wc < 25 or wc > 55: bad(day, 'طول-العنصر', 'عظة %d · %s · %d كلمة' % (s['n'], it['ref'], wc))
                ss_ = sentences(it['x'])
                dup = any(shares_run(ss_[i], ss_[j], 5) for i in range(len(ss_)) for j in range(i+1, len(ss_)))
                if len(ss_) >= 2 and shares_run(ss_[-2], ss_[-1], 5): dup = True
                if dup: bad(day, 'جملة-مكررة', 'عظة %d · %s' % (s['n'], it['ref']))
                q_ = ((it.get('support') or {}).get('quote') or '').strip()
                if (it.get('support') or {}).get('type') == 'father' and q_:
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
                _rb0, _rst0 = ref_book(it['ref'])
                _keys0 = slots[k]['keys'] if k < len(slots) else []
                if _rst0 in ('unknown', 'ambiguous', 'unparsed'):
                    b = None   # مفيش «سفر الخانة» بديلًا — الخطأ اتقال فوق، ومش بنحكم على آية في سفر تاني
                else:
                    b = _rb0 or (_keys0[0].split('|')[0] if _keys0 else None)
                if b is not None:
                    txt_v = V.get(b, {}).get(str(nums[0]), {}).get(str(nums[1]), None) if len(nums) > 1 else None
                    if txt_v is None: bad(day, 'آية-مش-في-verses', it['ref'])
                    elif not eq_text(it['v'], txt_v): bad(day, 'v-مختلف-عن-verses', it['ref'])
                # الافتتاح المقتبس موجود في الآية
                m = re.match(r'^«(.+?)»', it['x'])
                if m and not has_text(norm_ws(m.group(1))[:60], it['v']): bad(day, 'افتتاح-مش-في-الآية', it['ref'])
                # السند: لازم يكون من الكوربس على نفس الخانة، أو none
                sp = it.get('support') or {}
                _rb, _rc, _rv = ref_parts(it['ref'])
                _rbst = ref_book(it['ref'])[1]
                mine = ''
                if sp.get('type') == 'father' and _rbst in ('unknown', 'ambiguous', 'unparsed'):
                    pass   # السفر نفسه اتقال إنه غلط فوق — مش هندوّر في سفر الخانة ونسكت
                elif sp.get('type') == 'father':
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
                    okB = multi_ok(bk, ch_for_multi, verse_no, sp) or quote_anywhere(bk, ch_for_multi, mine)
                    # ===== قواعد السند المعنوي =====
                    # ٢) سند-مرساة: رمز مشترك (اسم علم/رقم من نص العنصر) — مطابقة بالجذر
                    _an = {a for a in elem_anchors(it) if not (a[0] == 'root' and a[1] in _generic)}
                    _have = quote_anchors(mine) | elem_anchors({'x': it.get('v') or '', 'title': ''})
                    if _an:
                        if not (_an & _have):
                            # ملاحظة للمراجعة، مش رفض: العنصر ممكن يجيب الرمز من سياق القراءة
                            notes.append((day, 'سند-مرساة', 'عظة %d · %s · مفيش رمز مشترك (%s)%s — مراجعة'
                                          % (s['n'], it['ref'], ' · '.join(sorted(a[1] for a in _an))[:40],
                                             ' · فيه ضمير' if has_pronoun(mine) else '')))
                    else:
                        skips['سند-مرساة'] = skips.get('سند-مرساة', 0) + 1
                    # ٣) سند-طويل: العدّ بالمقاطع لمعرفة لو فيه بديل في الخانة
                    _alt = seg_alternatives(bk, ch_for_multi, verse_no)
                    if not _alt:
                        _alt = sum(CORPUS_N.get(_kk, 0) for _kk in (slots[k]['keys'] if k < len(slots) else []))
                    _wq = len(mine.split())
                    if _wq > 250:
                        if _alt <= 1:
                            notes.append((day, 'سند-طويل (قيد كوربس)', '%s — %d كلمة ومفيش بديل في الخانة' % (it['ref'], _wq)))
                        else:
                            bad(day, 'سند-طويل', 'عظة %d · %s · %d كلمة' % (s['n'], it['ref'], _wq))
                    # ٥) عنصر-منقول-من-السند: النسبة بعد شيل الوقف · أطول مقطع على التتابع الكامل
                    _body5 = re.sub(r'«[^»]*»', ' ', it['x'])
                    _W5 = copy_words(_body5)
                    if _W5:
                        _Q5 = set(copy_words(mine))
                        _ov = len([w for w in _W5 if w in _Q5]) / len(_W5)
                        _best, _seg5 = longest_run_full(norm_seq(_body5), norm_seq(mine))
                        if _best >= 6:
                            bad(day, 'عنصر-منقول-من-السند', 'عظة %d · %s · تقاطع %d%% · أطول مقطع %d كلمة: «%s»'
                                % (s['n'], it['ref'], round(_ov * 100), _best, _seg5))
                        elif _ov > 0.40:
                            notes.append((day, 'عنصر-منقول (نسبة)', 'عظة %d · %s · تقاطع %d%% · أطول مقطع %d كلمة'
                                          % (s['n'], it['ref'], round(_ov * 100), _best)))
                    if not (okA or okB): bad(day, 'سند-مش-في-الكوربس', it['ref'])
                    # ٧) سند-هو-نص-الآية: الاقتباس لازم يكون شرحًا مش تكرارًا لنص آية
                    _qw = copy_words(mine)
                    if _qw:
                        _vset = set(copy_words(it['v']))
                        _r1 = len([w for w in _qw if w in _vset]) / len(_qw)
                        _r2 = 0.0; _rk = ''
                        for _vk, _vt in DAYV.items():
                            _s2 = set(copy_words(_vt))
                            _rr = len([w for w in _qw if w in _s2]) / len(_qw)
                            if _rr > _r2: _r2 = _rr; _rk = _vk
                        if _r1 >= 0.60 or _r2 >= 0.60:
                            bad(day, 'سند-هو-نص-الآية', 'عظة %d · %s · تطابق %d%% مع %s'
                                % (s['n'], it['ref'], round(max(_r1, _r2) * 100), it['ref'] if _r1 >= _r2 else _rk))
                        if len(_qw) < 12:
                            notes.append((day, 'سند-قصير', '%s — %d كلمة' % (it['ref'], len(_qw))))
                    # ٨) اقتباس-ملفّق: الاقتباس لازم يكون حرفيًا في الكوربس
                    _needle = norm_ws(strip_di(mine)).replace(' ', '')
                    while _needle and _needle[-1] in '….':
                        _needle = _needle[:-1]
                    _first = (it['x'].split(':')[0] or '').strip()
                    _fs = sentence_split(_first) or ([norm_ws(strip_di(_first))] if _first else [])
                    if _fs and set(_fs) & set(sentence_split(mine)):
                        bad(day, 'عنصر-مبتدئ-بجملة-السند', 'عظة %d · %s' % (s['n'], it['ref']))
                    if len(_needle) >= 20 and _needle not in excerpt_blob():
                        bad(day, 'اقتباس-ملفّق', 'عظة %d · %s · مش حرفي في الكوربس' % (s['n'], it['ref']))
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
                    # ٣٠ ديسمبر ٢٠٢٦ (قرار المالك): مش شرط يكون ملطي. أي أب بالاسم الكامل
                    # مقبول كبداية للسند، وملطي بيفضل الأول لما النص بتاعه.
                    if f and not starts_with_full_father(src):
                        bad(day, 'مصدر-بلا-اسم', src)
                    if re.search(r'(مجموعة\s*"|صورة\s*\(|صور\s+سفر|St-Takla|صورة في موقع|أيقونة)', mine[:80]):
                        bad(day, 'سند-وصف-صورة', it['ref'])
                    if mine.count('تادرس') > 1:
                        bad(day, 'سند-اسم-مكرر', 'اسم الأب متكرر جوّه الاقتباس')
                    if f and not src.startswith(f):
                        bad(day, 'مصدر-بلا-اسم', src)
                    if f and f != BASE and 'نقلًا عن' not in src:
                        bad(day, 'مصدر-بلا-نقل', src)
                elif sp.get('type') in (None, 'none'):
                    # ٦) none-مبرر: فاضل جمل صالحة في الخانة بعد اللي اتستخدم؟
                    _iw = set(copy_words(it['x']))
                    _bk6, _rc6, _rv6 = ref_parts(it['ref'])
                    if not _bk6 and k < len(slots) and slots[k]['keys']:
                        _bk6 = slots[k]['keys'][0].split('|')[0]
                    _rem = {x for x in (verse_sentences(_bk6, _rc6, _rv6) - USED)
                            if len(set(copy_words(x)) & _iw) >= 2}
                    if len(_rem) < 3:
                        notes.append((day, 'none-مبرر', '%s — %d جملة متاحة بعد المستخدم' % (it['ref'], len(_rem))))
                    else:
                        bad(day, 'none-مش-مبرر', 'عظة %d · %s · %d جملة متاحة مش مستخدمة'
                            % (s['n'], it['ref'], len(_rem)))
        # الآية المكررة: تفشل لو الكوربس عنده أكتر من اقتباسين في مدى الخانة (يعني التوزيع ممكن)،
        # وتبقى ملاحظة لو الكوربس عنده اقتباس واحد (قيد كوربس، مش اختيارنا).
        _qseen = {}
        for _s in ss:
            for _it in _s['items']:
                _sp = _it.get('support') or {}
                if _sp.get('type') == 'father' and _sp.get('quote'):
                    _k = norm_ws(strip_di(_sp['quote']))
                    _qseen.setdefault(_k, []).append((_s['n'], _it['ref']))
        for _k, _w in _qseen.items():
            _refs = {x[1] for x in _w}
            if len(_refs) > 1 or len(_w) > 2:
                bad(day, 'سند-مكرر', 'نفس الاقتباس تحت %d عناصر: %s' % (len(_w), ' · '.join('عظة %d' % x[0] for x in _w)))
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
    if skips:
        print('تخطّي (ظاهر مش مخفي): ' + ' · '.join('%s: %d عنصر' % (k, v) for k, v in sorted(skips.items())))
    if notes:
        print('ملاحظات (%d) — مش أخطاء، بس محتاجة عين:' % len(notes))
        for nt in notes[:60]: print('  ملاحظة:', ' · '.join(map(str, nt)))
        if len(notes) > 60: print('  ... و%d ملاحظة كمان' % (len(notes) - 60))
    if fails:
        print('❌ الدفعة مرفوضة — %d مخالفة:' % len(fails))
        for f in fails[:60]: print('  -', ' · '.join(map(str, f)))
        if len(fails) > 60: print('  ... و%d مخالفة كمان' % (len(fails) - 60))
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

if __name__ == '__main__':
    main(sys.argv[1:])
