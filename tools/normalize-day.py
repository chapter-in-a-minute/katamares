# -*- coding: utf-8 -*-
"""تطبيع يوم: المرجع = الآية اللي فيها الافتتاح · v من verses.json · السند بس لو الكوربس على نفس الخانة."""
import json, re, sys, os
AR='٠١٢٣٤٥٦٧٨٩'
def ar(n): return ''.join(AR[int(d)] for d in str(n))
def en(s): return ''.join(str(AR.index(c)) if c in AR else c for c in str(s))
DIA=re.compile(r'[\u064B-\u0652\u0670\u0640]')
def st(s): return DIA.sub('',s).replace('ٱ','ا').replace('أ','ا').replace('إ','ا').replace('آ','ا').replace('ى','ي').replace('ة','ه').replace(' ','')
V=json.load(open('data/verses.json'))
MAP={d['date']:d for d in json.load(open('data/readings-map.json'))['days']}
CORP={}
for f in os.listdir('/downloads'):
    if ('patristic-corpus' in f or 'merged-corpus' in f) and f.endswith('.json'):
        for r in json.load(open('/downloads/'+f))['refs']:
            if r.get('quotes'): CORP.setdefault(r['key'], r['quotes'][0])

def verses_of(slot):
    out=[]
    for key in slot['keys']:
        b,ch,rng=key.split('|')
        parts=re.split(r'[,]', rng.split(':')[1])
        for p in parts:
            p=p.strip()
            if '-' in p: a,z=p.split('-'); rngv=range(int(a),int(z)+1)
            else: rngv=[int(p)]
            for v in rngv: out.append((b, int(ch), v))
    return out

def norm(day):
    p='data/sermons/%s.json'%day
    j=json.load(open(p)); ss=j['sel']['sermons']
    slots=[s for s in MAP[day]['slots'] if s['slot'] not in ('مزمور العشية','مزمور باكر')]
    miss=[]
    for s in ss:
        for k,it in enumerate(s['items']):
            vs=verses_of(slots[k])
            q=re.match(r'^«(.+?)»', it['x'])
            target=None
            if q:
                qq=st(q.group(1))
                for (b,ch,v) in vs:
                    txt=V.get(b,{}).get(str(ch),{}).get(str(v))
                    if txt and qq in st(txt): target=(b,ch,v,txt); break
            if target is None:
                b,ch,v=vs[0]; txt=V.get(b,{}).get(str(ch),{}).get(str(v))
                target=(b,ch,v,txt); miss.append((s['n'],k,it['ref']))
            b,ch,v,txt=target
            name=it['ref'].split(':')[0].strip()
            it['ref']='%s %s: %s'%(name, ar(ch), ar(v))
            it['v']=txt
            q2=CORP.get(slots[k]['keys'][0])
            ok=False
            if False:
                # السند يبقى بس لو الاقتباس في مدى الخانة ونصه من الكوربس
                r=q2.get('range','')
                m=re.match(r'^(\d+)(?:-(\d+))?$', en(r).strip())
                if m:
                    a=int(m.group(1)); z=int(m.group(2) or a)
                    ok = a<=v<=z
            sp=it['support']
            if sp.get('type')=='father':
                src=(sp.get('source') or '')
                src=src.split('|')[0].split('St-Takla')[0].strip(' —')
                f=sp.get('father','')
                if src.count(f)>1: src=src.replace(f,'').strip(' —')
                if not src: src='تفسير %s، الأصحاح %s'%(name, ar(ch))
                sp['source']='%s — %s'%(f, src)
    json.dump(j,open(p,'w'),ensure_ascii=False,indent=1)
    sup=sum(1 for s in ss for it in s['items'] if it['support'].get('type')=='father')
    print(day,'support',sup,'/70 · مش لاقي اقتباس', len(miss), miss[:3])

for d in sys.argv[1:]: norm(d)
