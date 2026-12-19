#!/usr/bin/env python3
# بوابة الأرقام: ترفض أي رقم عربي-هندي خارج مراجع الآيات.
# الاستخدام: python3 tools/check-numerals.py [ملف JSON ...]  (افتراضي: data/goals.json)
import json,sys,re
AR='٠١٢٣٤٥٦٧٨٩'
REF_KEYS={'ref','ref_num','r','r_','refs','verses','verse'}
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
    if hits:
        bad+=len(hits)
        print('✗ %s — %d موضع بأرقام عربية-هندية'%(f,len(hits)))
        for p,t in hits[:5]: print('   ',p,'→',t)
    else:
        print('✓ %s — صفر رقم عربي-هندي خارج المراجع'%f)
print('النتيجة:','✗ = %d'%bad if bad else '✗ = 0')
sys.exit(1 if bad else 0)
