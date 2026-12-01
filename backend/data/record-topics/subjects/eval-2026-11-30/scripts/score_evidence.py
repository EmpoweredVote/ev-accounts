import json,glob
from collections import Counter,defaultdict
SP="/tmp/claude-0/-home-user-ev-accounts/62d89c98-db0b-53d5-b07b-97831f0508ba/scratchpad"
R="/home/user/ev-accounts/backend/data/record-topics"
key=json.load(open(f"{SP}/coding/evidence-key.json"))
items={x['bill_id']:x for b in (1,2) for x in json.load(open(f"{SP}/coding/evidence-batch-{b}.json"))}
d=json.load(open(f"{R}/subjects/draft-subject-list-2026-11-30.json")); cb=json.load(open(f"{R}/codebook.json"))
subcat={s['key']:s['category'] for s in d['subjects']}; topcat={t['topic_key']:t['categories'][0] for t in cb['topics'] if t['categories']}
def load(p):
    a={}
    for f in glob.glob(f"{SP}/coding/out/{p}-[12].json"): a.update(json.load(open(f)))
    return a
V2=load("ev-v2"); DR=load("ev-subj")
print("answers",len(V2),len(DR),"missing",len(set(key)-set(V2)),len(set(key)-set(DR)))
MAPS={"v2 (topic tag)":(V2,{"gun-policy":{"gun-policy"},"voting-rights":{"voting-rights"}},topcat),
      "draft, 1:1 mapping":(DR,{"gun-policy":{"gun-policy"},"voting-rights":{"voting-rights"}},subcat),
      "draft, widened mapping":(DR,{"gun-policy":{"gun-policy"},"voting-rights":{"voting-rights","election-administration"}},subcat)}
res={}
for name,(A,M,cm) in MAPS.items():
    r=defaultdict(lambda:Counter())
    for b,topics in key.items():
        for t in topics:
            if t not in M: continue
            v=A[b]; hit=bool(set(v['subjects'])&M[t])
            cat=topcat[t]; incat=hit or cat in v['other'] or any(cm.get(s)==cat for s in v['subjects'])
            r[t]['n']+=1; r[t]['found']+=hit; r[t]['in_category']+=incat
    res[name]={t:dict(c) for t,c in r.items()}
    print(name,{t:f"found {c['found']}/{c['n']}, in topic's category {c['in_category']}/{c['n']}" for t,c in r.items()})
# misses under draft widened for inspection
for t in ("gun-policy","voting-rights"):
    print("\nMISSES",t)
    for b,topics in key.items():
        if t in topics:
            v=DR[b]; M=MAPS["draft, widened mapping"][1][t]
            if not set(v['subjects'])&M: print("  draft:",v['subjects'],v['other'],'none' if v['none'] else '','| v2:',V2[b]['subjects'],V2[b]['other'],'|',items[b]['title'][:90])
json.dump(res,open(f"{SP}/build/evidence-results.json","w"),indent=1)
