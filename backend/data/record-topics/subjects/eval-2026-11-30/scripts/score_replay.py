import json,glob
from collections import Counter,defaultdict
SP="/tmp/claude-0/-home-user-ev-accounts/62d89c98-db0b-53d5-b07b-97831f0508ba/scratchpad"
cases={c['case']:c for c in json.load(open(f"{SP}/coding/replay-cases.json"))}
J={}
for j in ("opus","sonnet"):
    J[j]={}
    for f in glob.glob(f"{SP}/coding/out/judge-{j}-[12].json"): J[j].update(json.load(open(f)))
    print(j,len(J[j]),"missing",sorted(set(cases)-set(J[j])))
RANK={"map":0,"map-broad":1,"retag":2}
final={}; disagree=Counter(); dlist=[]
for cid,c in cases.items():
    o,s=J['opus'][cid],J['sonnet'][cid]
    row={"kind":c['kind'],"topic":c['topic']}
    if c['kind']=='substantive-rewrite':
        mv=bool(o.get('scope_moved')) or bool(s.get('scope_moved'))
        if bool(o.get('scope_moved'))!=bool(s.get('scope_moved')): disagree['scope_moved']+=1
        row['scope_moved']=mv
    for d in "BCD":
        vo,vs=o[d]['verdict'],s[d]['verdict']
        if c['kind']=='substantive-rewrite' and not row['scope_moved']: v='map'
        else:
            v=max(vo,vs,key=RANK.get)
            if vo!=vs: disagree[d]+=1; dlist.append((cid,d,vo,vs))
        row[d]=v; row[d+"_labels"]={"opus":o[d].get('labels'),"sonnet":s[d].get('labels')}
    row['A']='retag' if c['kind'] in('new','candidate') or row.get('scope_moved') else 'map'
    row['reason']={"opus":o.get('reason'),"sonnet":s.get('reason')}
    final[cid]=row
groups={"new topics (past)":lambda r:r['kind']=='new',"candidates (future)":lambda r:r['kind']=='candidate',
        "rewrites":lambda r:r['kind']=='substantive-rewrite',"all 73":lambda r:True}
table={}
for g,f in groups.items():
    rows=[r for r in final.values() if f(r)]
    table[g]={"n":len(rows),**{d:dict(Counter(r[d] for r in rows)) for d in "ABCD"}}
    print(g,table[g])
print("rewrites with scope moved:",sum(1 for r in final.values() if r.get('scope_moved')))
print("judge disagreements:",dict(disagree))
nc=[r for r in final.values() if r['kind'] in('new','candidate')]; rw=[r for r in final.values() if r['kind']=='substantive-rewrite']
cr1=sum(r['C']=='retag' for r in nc); cr2=sum(r['C']=='retag' for r in rw)
print(f"PASS MARK 1: C retag {cr1}/{len(nc)} new+candidate (limit {int(0.1*len(nc))}) -> {'PASS' if cr1<=0.1*len(nc) else 'FAIL'}; rewrites {cr2}/{len(rw)} -> {'PASS' if cr2<=0.1*len(rw) else 'FAIL'}")
bt=sum(r['B']=='retag' for r in final.values()); ct=sum(r['C']=='retag' for r in final.values())
print(f"PASS MARK 2: B retag {bt}, C retag {ct}, difference {bt-ct} (need >=5) -> {'PASS' if bt-ct>=5 else 'FAIL'}")
for cid,r in final.items():
    if r['C']!='map' or r['B']=='retag': print(f"  {cid:42} A={r['A']:6} B={r['B']:9} C={r['C']:9} D={r['D']:9} C:{r['C_labels']['opus']} | {(r['reason']['opus'] or '')[:110]}")
json.dump({"table":table,"final":final,"disagreements":dlist},open(f"{SP}/build/replay-results.json","w"),indent=1)
