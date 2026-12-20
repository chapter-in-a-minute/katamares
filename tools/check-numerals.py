#!/usr/bin/env python3
# بوابة الأرقام: ترفض أي رقم عربي-هندي خارج مراجع الآيات.
# الاستخدام: python3 tools/check-numerals.py [ملف JSON ...]  (افتراضي: data/goals.json)
import json,sys,re
AR='٠١٢٣٤٥٦٧٨٩'
REF_KEYS={'ref','ref_num','r','r_','refs','verses','verse'}
# استثناءات موثّقة (قرار المالك ٢٠/١٢/٢٠٢٦): اقتباس حرفي من المصدر فيه رقم هندي.
# نص الاقتباس ممنوع يتعدّل، فالموضع ده يتسجّل هنا بسبب مكتوب. استثناء واحد لكل موضع.
EXEMPT = {
 ('2027-10-05.json','/sel/sermons[4]/items[6]/q'):
   'اقتباس حرفي من المصدر (الذهبي الفم) فيه رقم هندي داخل النص — الاقتباس ممنوع يتعدّل',
}
def exempt(f,path):
    import os
    return EXEMPT.get((os.path.basename(f),path))
def scan(obj,path='',out=None):
    if out is None: out=[]
    if isinstance(obj,dict):
        for k,v in obj.items():
            if k in REF_KEYS: continue
            scan(v,path+'/'+str(k),out)
    elif isinstance(obj,list):
        for i,v in enumerate(obj): scan(v,path+'[%d]'%i,out)
    elif isinstance(obj,str):
        if any(c in AR for c in obj): out.append((path,obj[:90]))
    return out
files=sys.argv[1:] or ['data/goals.json']
bad=0
for f in files:
    d=json.load(open(f,encoding='utf-8'))
    hits=scan(d)
    keep=[]
    for p_,t_ in hits:
        why=exempt(f,p_)
        if why: print('   استثناء موثّق:',p_,'—',why)
        else: keep.append((p_,t_))
    hits=keep
    if hits:
        bad+=len(hits)
        print('✗ %s — %d موضع بأرقام عربية-هندية'%(f,len(hits)))
        for p,t in hits[:5]: print('   ',p,'→',t)
    else:
        print('✓ %s — صفر رقم عربي-هندي خارج المراجع'%f)
print('النتيجة:','✗ = %d'%bad if bad else '✗ = 0')
sys.exit(1 if bad else 0)
