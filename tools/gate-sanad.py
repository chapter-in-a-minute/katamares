#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""بوابة السند — الشكل المعتمد ٧×٧.

القواعد (كل واحدة بتوقف الدفع):
  ١) طول العنصر ٤–٤٥ كلمة (الشكل المعتمد ٧×٧: المدى المرصود ٤–٤١ كلمة، والبوابة تقفل برة ٤–٤٥).
  ٢) أي عنصر نوعه quote: الاقتباس لازم يكون حرفيًا في تفسير ملطي جوه مقطع بيغطي آية العنصر.
  ٣) أي عنصر نوعه malaty: الاقتباس لازم يكون حرفيًا في نفس الأصحاح (سند على الأصحاح).
  ٤) عنصر نوعه none: بيعدّي، ويتحسب في التقرير — مش معناه إنه مقبول.
  ٥) الاسم المعلن لازم يطابق صاحب المقطع في المصدر.

الكوربس: /downloads/sermon-corpus.json (أو --corpus) — {book:{chapter:[{h,t,f,i}]}}
"""
import json,re,sys,os,glob,collections
REPO=os.environ.get('KAT_REPO') or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AR='٠١٢٣٤٥٦٧٨٩'; DIA=re.compile('[\u064B-\u0652\u0670\u0640]'); WS=re.compile(r'[\s\u00A0\u2000-\u200F\u2028\u2029\u202F\u205F\u3000\uFEFF]+')
def to_en(s): return ''.join(str(AR.index(c)) if c in AR else c for c in str(s))
def norm(s): return WS.sub(' ',DIA.sub('',str(s or ''))).strip()
def loose(s):
    s=norm(s).replace('أ','ا').replace('إ','ا').replace('آ','ا').replace('ٱ','ا').replace('ى','ي').replace('ة','ه')
    return re.sub(r'\s+','',s)
ID2ABBR={'1':'gen','2':'exo','3':'lev','4':'num','5':'de','6':'jo','7':'jdg','8':'rut','9':'sa1','10':'sa2','11':'ki1','12':'ki2','13':'chr1','14':'chr2','15':'ezr','16':'neh','17':'est','18':'job','19':'psa','20':'pro','21':'ecc','22':'sng','23':'isa','24':'jer','25':'lam','26':'ezk','27':'dan','28':'hos','29':'jol','30':'amo','31':'oba','32':'jon','33':'mic','34':'nah','35':'hab','36':'zep','37':'hag','38':'zec','39':'mal','40':'mat','41':'mar','42':'luk','43':'joh','44':'act','45':'rom','46':'co1','47':'co2','48':'gal','49':'eph','50':'php','51':'col','52':'th1','53':'th2','54':'ti1','55':'ti2','56':'tit','57':'phm','58':'heb','59':'jas','60':'pe1','61':'pe2','62':'jn1','63':'jn2','64':'jn3','65':'jud','66':'rev','67':'jdt','68':'tob','69':'bar','70':'mac1','71':'mac2','72':'wisdom','73':'sir'}
BOOKS={}
for b in json.load(open(REPO+'/data/book-aliases.json'))['books']:
    for n in [b.get('name','')]+list(b.get('aliases') or []):
        if n: BOOKS.setdefault(loose(n),str(b['id']))
def ref_parts(ref):
    s=to_en(ref or '').strip(); m=re.match(r'^(.+?)\s+(\d+)\s*:\s*(\d+)',s)
    if not m: return None
    bid=BOOKS.get(loose(re.sub(r'\d+\s*$','',m.group(1)).strip()))
    return (ID2ABBR.get(bid),int(m.group(2)),int(m.group(3))) if bid else None
def label(sec):
    i=sec.get('i') or ''; f=(sec.get('f') or '').strip()
    if i=='malaty' or 'ملطي' in f: return 'القمص تادرس يعقوب ملطي'
    if i=='fakhry': return 'الأب أنطونيوس فكري'
    return f or 'القمص تادرس يعقوب ملطي'
def build_ranges(corpus):
    r={}
    for bk,chs in corpus.items():
        for ch,secs in chs.items():
            starts=[]
            for s in secs:
                v=None; h=s.get('h') or ''
                m=re.match(r'^الآي[ةا]ت?\s*([٠-٩0-9]+)',h)
                if m: v=int(to_en(m.group(1)))
                else:
                    m=re.match(r'^([٠-٩0-9]+)\s',s.get('t') or '')
                    if m: v=int(to_en(m.group(1)))
                    else:
                        m=re.match(r'^([٠-٩0-9]+)\s*[\.\-\)]',h)
                        if m: v=int(to_en(m.group(1)))
                starts.append((v,s))
            r[(bk,str(ch))]=starts
    return r
def main():
    args=sys.argv[1:]; corpus_path='/downloads/sermon-corpus.json'
    if '--corpus' in args: corpus_path=args[args.index('--corpus')+1]
    days=[a for a in args if re.match(r'^\d{4}-\d{2}-\d{2}$',a)]
    if not days: days=sorted(os.path.basename(p)[:-5] for p in glob.glob(REPO+'/data/sermons/*.json'))
    if not os.path.exists(corpus_path):
        print('⛔ الكوربس مش موجود: %s — من غير تفسير المصدر مفيش تحقق سند.'%corpus_path); return 1
    corpus=json.load(open(corpus_path)); R=build_ranges(corpus)
    fails=[]; cnt=collections.Counter()
    for day in days:
        p=REPO+'/data/sermons/%s.json'%day
        if not os.path.exists(p): fails.append((day,'ملف','مش موجود')); continue
        j=json.load(open(p))
        for s in (j.get('sel') or {}).get('sermons') or []:
            for it in s.get('items',[]):
                x=(it.get('x') or ''); wc=len(x.split()); q=norm(it.get('q')); k=(it.get('k') or '')
                if wc<4 or wc>45: fails.append((day,'طول-العنصر','%s · %d كلمة'%(it.get('ref'),wc)))
                if not q:
                    if k not in ('','none'): fails.append((day,'نوع-بلا-اقتباس',it.get('ref')))
                    cnt['none']+=1; continue
                rp=ref_parts(it.get('ref'))
                if not rp: fails.append((day,'مرجع-غير-مقروء',it.get('ref'))); continue
                bk,ch,v=rp
                if bk=='psa':
                    cnt['psa']+=1; continue   # ترقيم المزامير مختلف — متلمستش، ومتحسبش سند على الآية
                chs=corpus.get(bk,{}).get(str(ch),[])
                if not chs: fails.append((day,'أصحاح-مش-في-الكوربس',it.get('ref'))); continue
                if k=='quote':
                    secs=[s2 for sv,s2 in R.get((bk,str(ch)),[]) if sv is not None]
                    hit=[s2 for s2 in secs if loose(q) in loose(s2.get('t'))]
                    if not hit: fails.append((day,'سند-مش-على-الآية',it.get('ref'))); continue
                    if it.get('fa') not in {label(z) for z in hit}: fails.append((day,'اسم-غير-مطابق',it.get('ref')))
                    cnt['A']+=1
                elif k=='malaty':
                    if not any(loose(q) in loose(s2.get('t')) for s2 in chs): fails.append((day,'سند-مش-في-الأصحاح',it.get('ref'))); continue
                    cnt['B']+=1
                else:
                    fails.append((day,'نوع-غير-معروف',str(k))); cnt['other']+=1
    print('— بوابة السند · الشكل ٧×٧ —')
    print('الأيام: %d · العناصر: %d'%(len(days),sum(cnt.values())))
    print('أ سند على الآية: %d · ب سند على الأصحاح: %d · بلا سند (بيعدّي ومترصد): %d · مزامير متلمستش: %d'%(cnt['A'],cnt['B'],cnt['none'],cnt['psa']))
    if fails:
        print('\n⛔ فشل: %d'%len(fails))
        for f in fails[:40]: print('  - %s · %s · %s'%f)
        return 1
    print('\nالبوابة مفتوحة ✅ (بلا سند مش مقبول — هو مترصد)')
    return 0
if __name__=='__main__': sys.exit(main())
