import json, glob, sys
from collections import Counter, defaultdict
R="/home/user/ev-accounts/backend/data/record-topics"
SP="/tmp/claude-0/-home-user-ev-accounts/62d89c98-db0b-53d5-b07b-97831f0508ba/scratchpad"
d=json.load(open(f"{R}/subjects/draft-subject-list-2026-11-30.json"))
cb=json.load(open(f"{R}/codebook.json"))
cats=[c['title'] for c in cb['categories']]
subcat={s['key']:s['category'] for s in d['subjects']}
topcat={t['topic_key']:(t['categories'][0] if t['categories'] else None) for t in cb['topics']}
items=json.load(open(f"{R}/gold/sample-2026-11-29.json"))['bills']
strat={b['bill_id']:b['stratum'] for b in items}
def load_new(prefix):
    a={}
    for f in sorted(glob.glob(f"{SP}/coding/out/{prefix}-[1-4].json")): a.update(json.load(open(f)))
    return a
def load_old(name):
    A=json.load(open(f"{R}/gold/{name}"))['answers']
    return {k:{"ceremonial":v['answer']['ceremonial'],"none":not(v['answer']['ceremonial'] or v['answer']['topics'] or v['answer']['categories']),
               "subjects":v['answer']['topics'],"other":v['answer']['categories']} for k,v in A.items()}
sets={"v2-haiku":(load_old("model-haiku-v2-cli-batch20-2026-11-30.json"),topcat),
      "v2-opus":(load_old("model-opus-v2-cli-batch20-2026-11-30.json"),topcat),
      "draft-haiku":(load_new("haiku"),subcat),"draft-opus":(load_new("opus"),subcat)}
# validation
for n,(a,cm) in sets.items():
    bad=[k for k,v in a.items() for s in v['subjects'] if s not in cm]+[k for k,v in a.items() for c in v['other'] if c not in cats]
    print(f"{n}: {len(a)} answers, missing {len(set(strat)-set(a))}, invalid labels {len(bad)}", Counter(s for k,v in a.items() for s in v['subjects'] if s not in cm).most_common(5))
def labels(v):
    if v['ceremonial']: return {"CEREMONIAL"}
    L={"S:"+s for s in v['subjects']}|{"O:"+c for c in v['other']}
    return L or {"NONE"}
def catlabels(v,cm):
    if v['ceremonial']: return {"CEREMONIAL"}
    L={"C:"+cm[s] for s in v['subjects'] if cm.get(s)}|{"C:"+c for c in v['other']}
    return L or {"NONE"}
def bucket(v):
    if v['ceremonial']: return 'ceremonial'
    if v['subjects']: return 'has-subject'
    if v['other']: return 'other-only'
    return 'none'
out={}
print("\n== Share of items per bucket (by level) ==")
for n,(a,cm) in sets.items():
    t=defaultdict(Counter)
    for k,v in a.items():
        if k in strat: t[strat[k]][bucket(v)]+=1; t['all'][bucket(v)]+=1
    out[n]={L:dict(c) for L,c in t.items()}
    print(n, {L:f"other-only {c['other-only']}/{sum(c.values())}, has-subject {c['has-subject']}, none {c['none']}" for L,c in t.items()})
def agree(a,b,cma,cmb,fn):
    r=defaultdict(lambda:[0,0,0,0])
    for k in strat:
        if k not in a or k not in b: continue
        A=fn(a[k],cma) if fn==catlabels else fn(a[k]); B=fn(b[k],cmb) if fn==catlabels else fn(b[k])
        for L in (strat[k],'all'):
            x=r[L]; x[0]+=1; x[1]+=A==B; x[2]+=len(A&B); x[3]+=len(A|B)
    return {L:{"n":x[0],"exact":round(x[1]/x[0],3),"jaccard":round(x[2]/x[3],3)} for L,x in r.items()}
print("\n== Haiku vs Opus agreement ==")
res={}
for tag,(h,o) in {"v2":("v2-haiku","v2-opus"),"draft":("draft-haiku","draft-opus")}.items():
    (a,ca),(b,cb_)=sets[h],sets[o]
    res[tag+"-label"]=agree(a,b,ca,cb_,labels); res[tag+"-category"]=agree(a,b,ca,cb_,catlabels)
for k,v in res.items(): print(k, v)
print("\n== Control: same model, v2 vs draft, at category level (should be close to cross-model figures) ==")
for m in ("haiku","opus"):
    (a,ca),(b,cb_)=sets[f"v2-{m}"],sets[f"draft-{m}"]
    print(m, agree(a,b,ca,cb_,catlabels))
newkeys={s['key'] for s in d['subjects'] if s['origin']!='codebook-v2-topic'}
for m in ("draft-haiku","draft-opus"):
    a,_=sets[m]; u=Counter(s for v in a.values() for s in v['subjects'] if s in newkeys)
    print(m,"new subjects used:",len(u),"distinct; items with a new subject:",sum(any(s in newkeys for s in v['subjects']) for v in a.values()))
# where do v2 other-only items go under draft (opus)?
a2,_=sets["v2-opus"]; ad,_=sets["draft-opus"]; moved=Counter()
for k in strat:
    if bucket(a2[k])=='other-only': moved[bucket(ad[k])]+=1
print("v2-opus other-only items under draft-opus:",dict(moved))
a2,_=sets["v2-haiku"]; ad,_=sets["draft-haiku"]; moved=Counter()
for k in strat:
    if bucket(a2[k])=='other-only': moved[bucket(ad[k])]+=1
print("v2-haiku other-only items under draft-haiku:",dict(moved))
json.dump({"buckets":out,"agreement":res},open(f"{SP}/build/sample-results.json","w"),indent=1)
