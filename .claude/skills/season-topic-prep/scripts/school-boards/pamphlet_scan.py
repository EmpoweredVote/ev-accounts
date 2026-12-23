"""Find roster members' pages in saved voter pamphlets and list every line on them about books, libraries, bans or censorship.
Usage: python3 -I pamphlet_scan.py <roster.json {board:[names]}> <pages dir> <out.json> [known hit names, comma separated]
Exits 1 if a known hit is not found: a silent miss looks exactly like "nothing on books"."""
import re,sys,json,os,unicodedata,collections
R=json.load(open(sys.argv[1]));P=sys.argv[2];known=[k for k in (sys.argv[4] if len(sys.argv)>4 else '').split(',') if k]
fold=lambda s:unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()
def dec(l): # some PDFs store bold text shifted by 29
    return ''.join(chr(ord(c)+29) if 3<=ord(c)<=0x5d else c for c in l) if re.search(r'WKH|DQG|6FKRRO|VWXGHQW|OLEUDU|ERRN|FHQVRU|IXUQLVKHG',l) else l
KW=re.compile(r'\blibrar|\bbooks?\b|\bbann?(ed|ing|s)?\b|censor|reading material',re.I)
NO=re.compile(r'drop site|book drop|ballot|public library|library board|scholastic',re.I)
pages=[]
for f in sorted(os.listdir(P)):
    if f.endswith('.txt') and 'layout' not in f:
        for i,t in enumerate(open(os.path.join(P,f),errors='replace').read().split('\f')):pages.append((f,i+1,[dec(l) for l in t.split('\n')]))
out={}
for b,ns in R.items():
    for n in ns:
        w=[x for x in re.sub(r'"[^"]*"','',fold(n)).replace('jr.','').split() if len(x)>1];last=w[-1];hit=[];pg=[]
        for f,i,L in pages:
            t=fold(' '.join(L));own=[m for m in re.findall(r'furnished by ([^)]{3,60})\)',t)]
            head={fold(l).strip() for l in L} # a statement is headed by the name on its own line, or the surname under the first name
            if any(re.search(r'\b'+re.escape(last)+r'\b',o) for o in own) or ' '.join(w) in head or (last in head and any(h.split()[:1]==[w[0]] for h in head)):
                pg.append((f,i));hit+=[(f,i,l.strip()) for l in L if KW.search(l) and not NO.search(l)]
        out[n]=dict(board=b,pages=pg,hits=hit)
json.dump(out,open(sys.argv[3],'w'),indent=1,ensure_ascii=False)
c=collections.Counter('statement page with a book line' if v['hits'] else 'statement page, no book line' if v['pages'] else 'no statement page' for v in out.values());print(dict(c),'pages scanned',len(pages))
for n,v in out.items():
    if v['hits']:print(n,'|',v['board'],'|',[h[2][:110] for h in v['hits']][:6],v['hits'][0][:2])
print('NO PAGE:',[n for n,v in out.items() if not v['pages']])
bad=[k for k in known if not out.get(k,{}).get('hits')]
if bad:print('KNOWN HITS MISSED',bad);sys.exit(1)
print('known hits all found:',known)
