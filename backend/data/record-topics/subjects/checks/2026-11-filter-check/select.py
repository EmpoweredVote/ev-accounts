import json,sys,random,glob
S=sys.argv[1]; cb=json.load(open(sys.argv[2]))
cat_id={c['title']:c['id'] for c in cb['categories']}
bykey={t['topic_key']:t for t in cb['topics']}
PAIRS=[("72dd5219-490f-48bb-986e-183a6098d602","Matt Pierce","IN House","healthcare"),
("c681f4ce-5c7a-4684-8c9f-d0c5825e0f1d","Emily Dievendorf","MI House","gun-policy"),
("1d0b1e50-5bd7-46f6-b9a9-6ca7cdfcebe6","Judith Zaffirini","TX Senate","civil-rights"),
("b333d211-ed1a-46fb-b947-427d2942acd0","Mark Pody","TN Senate","taxes"),
("4fe779de-6a47-4321-82f1-ced096543a68","Hildy Angius","AZ Senate","public-safety-approach"),
("63641ee2-bc1e-4579-bfcf-afb25331d0b3","Duane Droge","KS House","climate-change"),
("91f6d45d-5e7e-48f6-aab1-9476d81946b5","Isabel Piedmont-Smith","Bloomington council","residential-zoning"),
("85741f19-1c12-43ad-8504-d615522725d7","David R Rollo","Bloomington council","public-safety-approach"),
("7dc7e4a1-9e52-4287-a100-6e1d715b5085","Matt Flaherty","Bloomington council","taxes"),
("4aa0dadf-a3c0-41e9-a5de-66582a393622","Kate Rosenbarger","Bloomington council","housing")]
rng=random.Random(20261130)
out=[]
for i,(pid,name,seat,key) in enumerate(PAIRS,1):
  rows=json.loads(open(f"{S}/tags_{pid}.json").read())
  t=bykey[key]; cids={cat_id[c] for c in t['categories']}
  cat_topics={x['id'] for x in cb['topics'] if {cat_id[c] for c in x['categories']}&cids}
  tagged=sorted({r['bill_id'] for r in rows if r['topic_id']==t['id']})
  pool=sorted({r['bill_id'] for r in rows if r['topic_id'] in cat_topics or r['category_id'] in cids})
  assert set(tagged)<=set(pool)
  untagged=[b for b in pool if b not in set(tagged)]
  if len(pool)>30:
    nt=round(30*len(tagged)/len(pool)); st=rng.sample(tagged,nt); su=rng.sample(untagged,30-nt)
  else: st,su=tagged,untagged
  for b in st: out.append(dict(pair=i,subject=key,bill_id=b,tagged=True))
  for b in su: out.append(dict(pair=i,subject=key,bill_id=b,tagged=False))
  print(i,name,seat,key,f"tagged {len(tagged)} pool {len(pool)} -> drawn {len(st)}+{len(su)}")
json.dump(dict(pairs=[dict(pair=i,politician_id=p,name=n,seat=s,subject=k) for i,(p,n,s,k) in enumerate(PAIRS,1)],items=out),open(S+'/selection.json','w'),indent=1)
print(len(out),'items,',len({o['bill_id'] for o in out}),'distinct bills')
