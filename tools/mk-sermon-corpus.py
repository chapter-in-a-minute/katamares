#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""يبني كوربس تفسير الآباء من بيانات موقع إصحاح × دقيقة (bundle/tafsir-*.json.gz).
الاستخدام: python3 tools/mk-sermon-corpus.py --from /path/to/site/chapter/data --out /downloads/sermon-corpus.json"""
import gzip,json,os,sys
src=sys.argv[sys.argv.index('--from')+1] if '--from' in sys.argv else '/workspace/site/chapter/data'
out=sys.argv[sys.argv.index('--out')+1] if '--out' in sys.argv else '/downloads/sermon-corpus.json'
res={}
for i in range(1,8):
    p=os.path.join(src,'bundle','tafsir-%d.json.gz'%i)
    if not os.path.exists(p): continue
    d=json.load(gzip.open(p))
    for bk,chs in d.items():
        res.setdefault(bk,{})
        for ch,node in chs.items():
            res[bk][ch]=[{'h':s.get('h') or '','t':s.get('t') or '','f':s.get('father') or '','i':s.get('interp') or ''} for s in node.get('sections',[])]
json.dump(res,open(out,'w'),ensure_ascii=False)
print('كتبت',out,'·',sum(len(v) for b in res.values() for v in b.values()),'مقطع')
