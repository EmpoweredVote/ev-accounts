import json,random,sys,re
S,W=sys.argv[1],sys.argv[2]
sel=json.load(open(S+'/selection.json')); bills={b['id']:b for b in json.load(open(S+'/bills.json'))}
cb=json.load(open(W+'/backend/data/record-topics/codebook.json')); bykey={t['topic_key']:t for t in cb['topics']}
PLACE={'indiana':'Indiana','tennessee':'Tennessee','michigan':'Michigan','arizona':'Arizona','texas':'Texas','kansas':'Kansas','place:1805860':'Bloomington, Indiana','bloomington-in':'Bloomington, Indiana'}
items=sel['items'][:]; random.Random(4077).shuffle(items)
pub=[]
for n,it in enumerate(items,1):
  qid='q%03d'%n; it['qid']=qid; b=bills[it['bill_id']]
  title=(b['title'] or '').strip(); summ=(b['summary'] or '').strip()
  if summ and (summ==title or summ.startswith(title.rstrip('.…'))): title_show,summ_show=summ,''
  else: title_show,summ_show=title,summ
  NAME=r"[A-Z][\w\-']*"
  def red(s):
    s=re.sub(r"Councilmembers\s+"+NAME+r"(?:\s+"+NAME+r")?(?:\s*(?:,\s*and|,|and|&)\s*"+NAME+r"(?:\s+"+NAME+r")?)*","council members",s)
    s=re.sub(r"Councilmember\s+"+NAME+r"(?:\s+"+NAME+r")?","a council member",s)
    return s
  title_show,summ_show=red(title_show),red(summ_show)
  t=bykey[it['subject']]
  pub.append(dict(id=qid,subject=t['name'],include=t['include'],number=b['number'],place=PLACE[b['jurisdiction']],session=b['session'] or '',title=title_show,summary=summ_show))
json.dump(sel,open(S+'/selection.json','w'),indent=1)
open(S+'/page/items.json','w').write('[\n'+',\n'.join(json.dumps(p,ensure_ascii=False) for p in pub)+'\n]\n')
print(len(pub)); print(json.dumps(pub[0],ensure_ascii=False)[:600])
# leak check: nothing tagged / politician in public file
s=open(S+'/page/items.json').read()
for bad in ['tagged','politician']+[p['name'] for p in sel['pairs']]: assert bad not in s, bad
print('no leak')
