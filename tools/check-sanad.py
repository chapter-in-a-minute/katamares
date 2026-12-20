#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""check-sanad.py — فحص سند حقيقي على كوربس تفسير القمص تادرس يعقوب ملطي.

لكل عنصر منشور فيه سند أب:
  1) الاقتباس موجود في الكوربس على نفس السفر والأصحاح؟
  2) إزاي منسوب؟ (بعد النجمة · بين قوسين · قسم بتاع الأب · قسم ملطي المرقّم)
  3) الاسم المعلن في السند مطابق لصاحب الكلام في الكوربس؟
  4) الاقتباس مش مجرد نص آية من verses.json؟

الاستخدام:
    python3 check-sanad.py [--days DIR] [--limit N] [--csv FILE] [2026-12-20 ...]
"""
import sys, os, re, json, glob, csv, importlib.util

REPO = os.environ.get('KAT_REPO') or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CORPUS_DIR = os.environ.get('CORPUS_DIR') or '/downloads'
MALATY = 'القمص تادرس يعقوب ملطي'
AR = '٠١٢٣٤٥٦٧٨٩'
DIA = re.compile('[\u064B-\u0652\u0670\u0640]')
WS = re.compile(r'[\s\u00A0\u1680\u2000-\u200F\u2028\u2029\u202F\u205F\u3000\uFEFF]+')


def to_en(s):
    return ''.join(str(AR.index(c)) if c in AR else c for c in str(s))


def norm(s):
    return WS.sub(' ', DIA.sub('', str(s or ''))).strip()


def loose(s):
    s = norm(s).replace('أ', 'ا').replace('إ', 'ا').replace('آ', 'ا').replace('ٱ', 'ا')
    s = s.replace('ى', 'ي').replace('ة', 'ه')
    return re.sub(r'\s+', '', s)


def load_star_rule():
    path = glob.glob(os.path.join(CORPUS_DIR, 'star_rule*.py'))[0]
    spec = importlib.util.spec_from_file_location('star_rule', path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


ID2ABBR = {'1': 'gen', '2': 'exo', '3': 'lev', '4': 'num', '5': 'de', '6': 'jo', '7': 'jdg', '8': 'rut',
           '9': 'sa1', '10': 'sa2', '11': 'ki1', '12': 'ki2', '13': 'chr1', '14': 'chr2', '15': 'ezr',
           '16': 'neh', '17': 'est', '18': 'job', '19': 'psa', '20': 'pro', '21': 'ecc', '22': 'sng',
           '23': 'isa', '24': 'jer', '25': 'lam', '26': 'ezk', '27': 'dan', '28': 'hos', '29': 'jol',
           '30': 'amo', '31': 'oba', '32': 'jon', '33': 'mic', '34': 'nah', '35': 'hab', '36': 'zep',
           '37': 'hag', '38': 'zec', '39': 'mal', '40': 'mat', '41': 'mar', '42': 'luk', '43': 'joh',
           '44': 'act', '45': 'rom', '46': 'co1', '47': 'co2', '48': 'gal', '49': 'eph', '50': 'php',
           '51': 'col', '52': 'th1', '53': 'th2', '54': 'ti1', '55': 'ti2', '56': 'tit', '57': 'phm',
           '58': 'heb', '59': 'jas', '60': 'pe1', '61': 'pe2', '62': 'jn1', '63': 'jn2', '64': 'jn3',
           '65': 'jud', '66': 'rev', '67': 'jdt', '68': 'tob', '69': 'bar', '70': 'mac1', '71': 'mac2',
           '72': 'wisdom', '73': 'sir'}

BOOK_NAMES = {}
for _b in json.load(open(REPO + '/data/book-aliases.json'))['books']:
    _id = str(_b['id'])
    for _n in [_b.get('name', '')] + list(_b.get('aliases') or []):
        if _n:
            BOOK_NAMES.setdefault(loose(_n), _id)


def ref_parts(ref):
    s = to_en(ref or '').strip()
    m = re.match(r'^(.+?)\s+(\d+)\s*:\s*(\d+)', s)
    if not m:
        return None
    head = re.sub(r'\d+\s*$', '', m.group(1)).strip()
    bid = BOOK_NAMES.get(loose(head))
    if not bid:
        # «1 كورنثوس» ونحوها
        bid = BOOK_NAMES.get(loose(re.sub(r'^1', '1', head)))
    return (bid, int(m.group(2)), int(m.group(3))) if bid else None


def load_corpus():
    idx = {}
    for p in sorted(glob.glob(os.path.join(CORPUS_DIR, 'corpus-part*.jsonl'))):
        with open(p, encoding='utf-8') as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                r = json.loads(line)
                idx.setdefault((r['b'], str(r['c'])), []).append(r)
    return idx


def load_verses():
    v = json.load(open(REPO + '/data/verses.json'))
    out = {}
    for bid, chs in v.items():
        for ch, vs in chs.items():
            out[(str(bid), str(ch))] = [norm(t) for t in vs.values()]
    return out



def attribute(sr, idx, abbr, ch, quote):
    """نسبة الاقتباس بتوازي النجمة: كل مقطع فردي (1,3,5…) = كلام الأب، والزوجي (0,2,…) = ملطي."""
    q = norm(quote)
    probes = [q[:60], q[:40], q[:25]]
    for sec in idx.get((abbr, str(ch)), []):
        t = norm(sec['t'])
        pos = -1
        for pr in probes:
            if len(pr) >= 15 and pr in t:
                pos = t.find(pr)
                break
        if pos < 0:
            continue
        h = (sec.get('h') or '').strip()
        segs = t.split('*')
        cum, which = 0, 0
        for i, sg in enumerate(segs):
            if cum <= pos < cum + len(sg):
                which = i
                break
            cum += len(sg) + 1
        bf = sr.bracket_father(t, pos)
        if bf:
            return {'father': bf, 'how': 'bracket', 'section': h, 'interp': sec.get('i', '')}
        if sr.is_father_title(h):
            if which % 2 == 1:
                return {'father': h, 'how': 'post-star', 'section': h, 'interp': sec.get('i', '')}
            if sec.get('i') and sec.get('i') != 'malaty' and sec.get('f'):
                return {'father': sec['f'], 'how': 'whole-section', 'section': h, 'interp': sec.get('i', '')}
            return {'father': MALATY, 'how': 'pre-star' if len(segs) > 1 else 'no-star', 'section': h,
                    'interp': sec.get('i', '')}
        if sec.get('i') and sec.get('i') != 'malaty' and sec.get('f'):
            return {'father': sec['f'], 'how': 'whole-section', 'section': h, 'interp': sec.get('i', '')}
        if which % 2 == 1:
            return {'father': sec.get('f') or MALATY, 'how': 'post-star', 'section': h, 'interp': sec.get('i', '')}
        return {'father': MALATY, 'how': 'own-section' if len(segs) == 1 else 'pre-star', 'section': h,
                'interp': sec.get('i', '')}
    return None


def attribute_all(sr, idx, abbr, ch, quote):
    """كل الأقسام اللي فيها الاقتباس، وكل واحد بنسبته — عشان لو الاقتباس موجود عند أكتر من مفسّر."""
    q = norm(quote)
    out = []
    for sec in idx.get((abbr, str(ch)), []):
        t = norm(sec['t'])
        pos = -1
        for pr in (q[:60], q[:40], q[:25]):
            if len(pr) >= 15 and pr in t:
                pos = t.find(pr)
                break
        if pos < 0:
            continue
        h = (sec.get('h') or '').strip()
        segs = t.split('*')
        cum, which = 0, 0
        for i, sg in enumerate(segs):
            if cum <= pos < cum + len(sg):
                which = i
                break
            cum += len(sg) + 1
        bf = sr.bracket_father(t, pos)
        if bf:
            out.append({'father': bf, 'how': 'bracket', 'section': h, 'interp': sec.get('i', '')})
        elif sr.is_father_title(h):
            if which % 2 == 1:
                out.append({'father': h, 'how': 'post-star', 'section': h, 'interp': sec.get('i', '')})
            elif sec.get('i') and sec['i'] != 'malaty' and sec.get('f'):
                out.append({'father': sec['f'], 'how': 'whole-section', 'section': h, 'interp': sec.get('i', '')})
            else:
                out.append({'father': MALATY, 'how': 'pre-star' if len(segs) > 1 else 'no-star', 'section': h,
                            'interp': sec.get('i', '')})
        elif sec.get('i') and sec['i'] != 'malaty' and sec.get('f'):
            out.append({'father': sec['f'], 'how': 'whole-section', 'section': h, 'interp': sec.get('i', '')})
        elif which % 2 == 1:
            out.append({'father': sec.get('f') or MALATY, 'how': 'post-star', 'section': h, 'interp': sec.get('i', '')})
        else:
            out.append({'father': MALATY, 'how': 'own-section' if len(segs) == 1 else 'pre-star', 'section': h,
                        'interp': sec.get('i', '')})
    return out

VERDICT = {
    'post-star': 'أب موثق (بعد النجمة)',
    'bracket': 'أب موثق (بين قوسين)',
    'own-section': 'قسم الأب',
    'whole-section': 'قسم الأب (interp)',
    'pre-star': 'ملطي قبل النجمة',
    'no-star': 'ملطي (قسم ملطي)',
}


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    opt = {}
    for a in sys.argv[1:]:
        if a.startswith('--'):
            k, _, v = a[2:].partition('=')
            opt[k] = v
    sr = load_star_rule()
    print('بيقرأ الكوربس…', file=sys.stderr)
    idx = load_corpus()
    verses = load_verses()
    days = args or sorted(os.path.basename(p)[:-5] for p in glob.glob(REPO + '/data/sermons/*.json'))
    limit = int(opt.get('limit') or 0)
    rows = []
    tot = dict(items=0, supports=0, father_type=0, found=0, father_ok=0, malaty=0, notfound=0,
               verse_text=0, mismatch=0, nobook=0)
    for day in days[:limit or None]:
        p = REPO + '/data/sermons/%s.json' % day
        if not os.path.exists(p):
            continue
        d = json.load(open(p))
        sel = d.get('sel') or {}
        sers = sel.get('sermons') or d.get('sermons') or []
        for s in sers:
            for it in s.get('items') or []:
                tot['items'] += 1
                sp = it.get('support')
                if sp is None and it.get('q') and it.get('k') in ('quote', 'malaty', 'writer'):
                    # سكيما الأيام القديمة: k/q/fa/where بدل support
                    sp = {'type': it.get('k'), 'quote': it.get('q'), 'source': it.get('fa') or '',
                          'where': it.get('where') or ''}
                sups = sp if isinstance(sp, list) else ([sp] if isinstance(sp, dict) else [])
                for x in sups:
                    if not isinstance(x, dict):
                        continue
                    tot['supports'] += 1
                    if x.get('type') not in ('father', 'quote', 'writer'):
                        continue
                    tot['father_type'] += 1
                    q = (x.get('quote') or '').strip()
                    declared = x.get('father') or x.get('name') or x.get('source') or ''
                    if x.get('nv') or it.get('nv'):
                        # قرار أبونا ١٩ ديسمبر (بند ٨): سند غير موجود في الكوربس يتعلَّم «غير متحقَّق» ولا يُحذف
                        tot['nv'] = tot.get('nv', 0) + 1
                        rows.append(dict(day=day, ref=it.get('ref') or '', declared=declared,
                                         quote=q[:90], how='', corpus_father='', verdict='غير متحقَّق (معلَّم)'))
                        continue
                    rp = ref_parts(it.get('ref'))
                    row = dict(day=day, ref=it.get('ref') or '', declared=declared,
                               quote=q[:90], how='', corpus_father='', verdict='')
                    if not rp:
                        tot['nobook'] += 1
                        row['verdict'] = 'سفر مش معروف'
                        rows.append(row)
                        continue
                    bid, ch, vs = rp
                    abbr = ID2ABBR.get(bid)
                    cands = attribute_all(sr, idx, abbr, ch, q) if abbr else []
                    res = None
                    if cands:
                        dl = loose(declared)
                        pick = [c for c in cands if dl and (dl in loose(c['father']) or loose(c['father']) in dl)]
                        if not pick and dl:
                            # ٢٠٢٦-١٢-٢٠: الاقتباس جوّه قسم عنوانه هو الأب المعلن (سلسلة «يقول القديس X» متداخلة)
                            pick = [dict(c, father=c.get('section') or c['father']) for c in cands
                                    if dl and (dl in loose(c.get('section') or '') or loose(c.get('section') or '') in dl)]
                        good = [c for c in cands if c['how'] in ('post-star', 'bracket', 'own-section', 'whole-section')]
                        res = (pick or good or cands)[0]
                        if pick:
                            res = dict(pick[0], how=pick[0]['how'], matched_declared=True)
                    if not res:
                        tot['notfound'] += 1
                        row['verdict'] = 'مش في الكوربس'
                        rows.append(row)
                        continue
                    tot['found'] += 1
                    row['how'] = res['how'].split(' ')[0]
                    row['corpus_father'] = res['father']
                    # نص آية؟
                    nq = norm(q)
                    if any(nq and nq in t for t in verses.get((bid, str(ch)), [])):
                        tot['verse_text'] += 1
                        row['verdict'] = 'نص آية (verses.json)'
                        rows.append(row)
                        continue
                    if row['how'] in ('post-star', 'bracket', 'own-section', 'whole-section'):
                        tot['father_ok'] += 1
                        row['verdict'] = VERDICT[row['how']]
                        if loose(declared) and loose(declared) not in loose(res['father']) \
                                and loose(res['father']) not in loose(declared):
                            tot['mismatch'] += 1
                            row['verdict'] += ' · الاسم المعلن مختلف'
                    else:
                        tot['malaty'] += 1
                        row['verdict'] = VERDICT[row['how']]
                        if loose(declared) and loose(declared) not in loose(MALATY) \
                                and loose(MALATY) not in loose(declared):
                            tot['mismatch'] += 1
                            row['verdict'] += ' · منسوب لأب والكلام لملطي'
                    rows.append(row)
    print(json.dumps(tot, ensure_ascii=False))
    if opt.get('csv'):
        with open(opt['csv'], 'w', newline='', encoding='utf-8') as fh:
            w = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
            w.writeheader()
            w.writerows(rows)
        print('csv →', opt['csv'], len(rows), file=sys.stderr)
    bad = [r for r in rows if ('مختلف' in r['verdict'] or 'نص آية' in r['verdict'] or 'مش في الكوربس' in r['verdict'])]
    print('مخالفات:', len(bad))
    for r in bad[:15]:
        print(' -', r['day'], '·', r['ref'], '·', r['verdict'], '· معلن:', r['declared'], '· كوربس:', r['corpus_father'])


if __name__ == '__main__':
    main()
