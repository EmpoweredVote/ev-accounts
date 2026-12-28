"""Check a wave helper's file: python3 -I wave_check.py <agent>  (run from school-evidence/). Coverage, by-name searches, quotes on page, and every book line in the saved text."""
import json,re,sys,os,html,collections,unicodedata
a=sys.argv[1];d=json.load(open(f'out/{a}.json'));R=json.load(open(f'rosters/{a}.json'));C=d['coverage']
fold=lambda s:re.sub(r'\s+',' ',unicodedata.normalize('NFKD',html.unescape(s)).encode('ascii','ignore').decode().lower());nz=lambda s:re.sub(r'[^a-z0-9]','',fold(s))
N=[(s,b,n) for s,x in R.items() for b,v in x.items() for n in v];last=lambda n:fold(re.sub(r',? (jr|sr|ii|iii|iv)\.?$','',n,flags=re.I)).split()[-1]
c=collections.Counter();named=[]
for s,b,n in N:
    v=C.get(f'{s}|{n}')
    if v is None:c['NO COVERAGE ENTRY']+=1;continue
    q=[x for x in v.get('searches') or [] if last(n) in fold(x)];c['document' if v.get('documents') else 'searched by name, no document' if q else 'board search only' if v.get('searches') else 'not reached']+=1
print(len(N),dict(c),'websearches',d.get('websearches'))
P=f'out/pages/{a}/';T={f:re.sub(r'<(script|style).*?</\1>|<[^>]+>',' ',open(P+f,errors='replace').read(),flags=re.S) for f in os.listdir(P) if f.endswith(('.txt','.html','.htm'))}
for x in d['records']:
    p=os.path.basename(x['saved_page']);t=nz(T.get(p,''));q=[nz(z) for z in re.split(r'\.\.\.|…|\[[^\]]*\]',x['quote']) if len(nz(z))>8];print('RECORD','OK' if q and all(z in t for z in q) else 'NOT ON PAGE',x['state'],x['board'],x['name'],x['date'],x['source_type'],'|',x['quote'][:600],'|',x.get('context','')[:200],x['url'][:120])
K=re.compile(r'librar\w*|\bbooks?\b|\bban(s|ned|ning)?\b|censor\w*|reading material|sensitive material|explicit|pornograph\w*|obscen\w*',re.I);NO=re.compile(r'facebook|book ?drop|public library|yearbook|textbook|bookkeep|chromebook|macbook|library of congress|bookmark',re.I)
DOCS=collections.defaultdict(list)
for k,v in C.items():
    for x in v.get('documents') or []:DOCS[re.sub(r'\.(html?|pdf)$','.txt',os.path.basename(x.get('saved_page') or ''))].append(k)
miss=[k for k,v in C.items() for x in v.get('documents') or [] if not os.path.isfile(P+os.path.basename(x.get('saved_page') or ''))]
print('documents whose page is not saved',miss[:20])
bo=[k for k,v in C.items() if not v.get('documents') and not any(last(k) in fold(q) for q in v.get('searches') or [])]
json.dump(bo,open(f'out/{a}-topup.json','w'));print('top-up',len(bo),bo)
print('files',len(T),'chars',{f:len(t) for f,t in T.items() if len(t)<600})
for f,t in sorted(T.items()):
    if f.endswith(('.html','.htm')) and re.sub(r'\.html?$','.txt',f) in T:continue
    t=re.sub(r'\s+',' ',t);e=-1
    H=[]
    for m in K.finditer(t):
        w=t[max(0,m.start()-110):m.end()+110]
        if m.start()>e and not NO.search(w):H.append(w);e=m.end()+110
    who=[n for s,b,n in N if re.search(r'\b'+re.escape(fold(n).split()[0])+r'\W+(\S+\W+)?'+re.escape(last(n))+r'\b',fold(t))]+[k.split('|')[1] for k in DOCS.get(f,[])]
    who=sorted(set(who))
    if H and who:print('==',f,who[:8]);[print('   -',h) for h in dict.fromkeys(H)]
