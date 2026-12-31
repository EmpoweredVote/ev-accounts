#!/usr/bin/env python3
"""Find what members of Congress said on a topic, in the Congressional Record (House and Senate). No model call.

  record_speeches.py --queries q.txt --axis axis.txt --people people.tsv --out <dir> [--from 2021-01-01]

  q.txt       one search per line, words of the TOPIC and no names, in govinfo syntax:  "overturn the election" AND Trump
  axis.txt    one regex per line; a turn is kept only where one matches (put the words that carry a VIEW here)
  people.tsv  politician_id <tab> full name <tab> bioguide id (essentials.legislative_politician_id_map, id_type bioguide)

Writes <dir>/turns.json: per person the date, page address, speaker label and the words around each match. Pages are kept in
<dir>/pages, so a second run fetches only what is new. turns.json holds the turns of THIS run's searches only; the file of an
earlier run is kept as turns-1.json, turns-2.json and so on: join them when the searches differ. Needs CONGRESS_API_KEY. Exit 1 if a search or a page failed.

Put about 15 placed people whose Record pages are on file in people.tsv as a control. On asylum (2026-12-26) the first word
list found 10 of 15: the misses named the bill or said "caught and released", never "asylum". Add such words to both files,
then run again. "not a Record page" is a page the government has withdrawn or renumbered; a second run does not bring it.

A lead list, never a result: read the whole turn, then use blind readers. Traps it does not decide:
  - CHECK SPEAKER: the government's own member id is sometimes wrong. On 2021-01-19 a speech of Tim Ryan (OH) carries the id of
    Patrick Ryan (NY), who took office in 2022. The page heading "HON. TIM RYAN" shows it.
  - A search by "Mr. LASTNAME" misses pages headed "HON. FIRST M. LAST" (extensions of remarks): when you search by member, use both.
  - INSERTED: words set in by five spaces or more are a letter, an article or a bill put in the Record, not speech.
"""
import argparse, collections, concurrent.futures as cf, html, json, os, re, sys, time, unicodedata, urllib.request as U
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # -I drops the script dir
import page_scan, saved_pages  # noqa: E402

LABEL = re.compile(r"\n {1,4}(?:((?:Mr|Mrs|Ms|Miss|Dr)\.? (?:(?:Manager|Counsel) )?(?:(?:[A-Z]\.|[A-Z][A-Za-z]{0,3}[A-Z'’\-]{2,}|[A-Z'’\-]{2,}) )*"
                   r"(?:[A-Z][A-Za-z]{0,3})?[A-Z'’\-]{2,}(?: (?:of|from) [A-Z][A-Za-z ]+?)?)|The (?:[A-Za-z]+ )?(?:PRESIDING OFFICER|SPEAKER|PRESIDENT|CHAIR|CLERK)"
                   r"(?: pro tempore)?(?: \([^)]*\))?)\. ")
ascii_ = lambda s: unicodedata.normalize('NFD', s).encode('ascii', 'ignore').decode()
key = lambda s: re.sub(r'[^A-Z]', '', re.sub(r'^(MR|MRS|MS|MISS|DR)\b\.?', '', ascii_(s).upper()))

def page_topics(out):
    """The topic of the research folder `out` lies in, or none."""
    m = re.search(r'/research/([^/]+)/', os.path.realpath(out) + '/')
    return [page_scan.topic_of(m[1])] if m else []

def url(g): return f'https://www.govinfo.gov/content/pkg/{g[:15]}/html/{g}.htm'

def turns(page):
    """[(speaker label or None for the chair, text with its line breaks)] in order."""
    t = '\n' + html.unescape(re.sub(r'<[^>]+>', '', page)); t = re.sub(r'\n+\[\[Page [^\]]*\]\]\n+', '\n', t); m = list(LABEL.finditer(t))
    return [(q[1], t[q.end():m[k + 1].start() if k + 1 < len(m) else len(t)]) for k, q in enumerate(m)]

def speakers(mods):
    """label key -> member ids, from the page's metadata."""
    out = collections.defaultdict(set)
    for a, b in re.findall(r'<congMember ([^>]*)>(.*?)</congMember>', mods, re.S):
        i, n = re.search(r'bioGuideId="(\w+)"', a), re.search(r'type="parsed">([^<]*)', b)
        if i and n: out[key(html.unescape(n[1]))].add(i[1])
    return out

def find(gid, date, page, mods, people, axis, around=400):
    """[(politician_id, row)] for one page. people: bioguide -> (politician_id, name)."""
    ids, out = speakers(mods), []; head = re.search(r'\n\s+HON\. ([^\n]+)\n', page)
    for label, body in turns(page):
        who = ids.get(key(label), set()) if label else set()
        if len(who) != 1 or next(iter(who)) not in people: continue
        pid, name = people[next(iter(who))]; flat = ''; at = []   # at: offset in flat -> was the line set in?
        for line in body.split('\n'):
            at.append((len(flat), len(line) - len(line.lstrip(' ')) >= 5)); flat += re.sub(r'\s+', ' ', line).strip() + ' '
        win = []
        for h in sorted((h for a in axis for h in a.finditer(flat)), key=lambda h: h.start()):
            s, e, ins = max(0, h.start() - around), min(len(flat), h.end() + around), [i for o, i in at if o <= h.start()][-1]
            if win and s <= win[-1]['to'] and ins == win[-1]['inserted']: win[-1]['to'] = max(e, win[-1]['to'])
            else: win.append(dict(at=s, to=e, inserted=ins))
        if not win: continue
        first = ascii_(name).split()[0].upper()
        out.append((pid, dict(name=name, date=date, url=url(gid), speaker=label, check_speaker=bool(head and first not in ascii_(head[1]).upper()),
                              words=[dict(text=flat[w['at']:w['to']].strip(), inserted=w['inserted']) for w in win])))
    return out

def set_aside(f):
    """An earlier run's file gets the next free number; school vouchers lost the turns of a first run to a second one (2026-12-30)."""
    if not os.path.exists(f): return None
    b, n = f[:-len('.json')], 1
    while os.path.exists(f'{b}-{n}.json'): n += 1
    os.rename(f, f'{b}-{n}.json'); return f'{b}-{n}.json'

def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for a in ('queries', 'axis', 'people', 'out'): p.add_argument('--' + a, required=True)
    p.add_argument('--from', dest='since', default='2021-01-01'); p.add_argument('--to', default=time.strftime('%Y-%m-%d')); a = p.parse_args()
    api = os.environ.get('CONGRESS_API_KEY') or sys.exit('CONGRESS_API_KEY is not set. Nothing was searched; this is not a pass.')
    lines = lambda f: [l.strip() for l in open(f, encoding='utf-8') if l.strip()]
    axis = [re.compile(l, re.I) for l in lines(a.axis)]; people = {b: (i, n) for i, n, b in (l.split('\t') for l in lines(a.people))}
    os.makedirs(a.out + '/pages', exist_ok=True); bad, hits = [], {}
    def get(req):
        for k in range(5):
            try: return U.urlopen(req, timeout=60).read()
            except Exception as e: err = e; time.sleep(2 * (k + 1))
        raise RuntimeError(f'{type(err).__name__} {getattr(err, "code", "")}')   # never the address: it holds the key
    def search(q):
        mark, got = '*', []
        while True:
            body = json.dumps(dict(query=f'collection:CREC AND publishdate:range({a.since},{a.to}) AND ({q})', pageSize=100, offsetMark=mark, sorts=[dict(field='publishdate', sortOrder='DESC')])).encode()
            r = json.loads(get(U.Request('https://api.govinfo.gov/search?api_key=' + api, body, {'Content-Type': 'application/json'})))
            x = r.get('results') or []; got += x
            if not x or len(got) >= r['count'] or r.get('offsetMark') == mark: return r['count'], got
            mark = r['offsetMark']
    def fetch(g):
        for f, u in ((f'{a.out}/pages/{g}.htm', url(g)), (f'{a.out}/pages/{g}.xml', f'https://api.govinfo.gov/packages/{g[:15]}/granules/{g}/mods?api_key={api}')):
            if os.path.exists(f): continue
            try: b = get(U.Request(u, headers={'User-Agent': 'research-client'}))
            except RuntimeError as e: bad.append(f'{g}: {e}'); return
            if (b'<pre' if f.endswith('htm') else b'<mods') not in b.lower(): bad.append(f'{g}: not a Record page'); return
            open(f, 'wb').write(b)
    def safe(q):
        try: return search(q)
        except RuntimeError as e: bad.append(f'search {q[:60]}: {e}'); return 0, []
    qs = lines(a.queries)
    with cf.ThreadPoolExecutor(3) as x:
        for q, (n, got) in zip(qs, x.map(safe, qs)):
            new = {r['granuleId']: r['dateIssued'] for r in got if r.get('granuleId') and r['granuleId'] not in hits}; hits.update(new); print(f'{n:5} found, {len(new):5} new  {q[:90]}', flush=True)
    with cf.ThreadPoolExecutor(8) as x: list(x.map(fetch, sorted(hits)))
    P = collections.defaultdict(list)
    for g, d in sorted(hits.items(), key=lambda z: z[1]):
        f = f'{a.out}/pages/{g}'
        if os.path.exists(f + '.htm') and os.path.exists(f + '.xml'):
            for i, r in find(g, d, open(f + '.htm', encoding='utf-8', errors='replace').read(), open(f + '.xml', encoding='utf-8', errors='replace').read(), people, axis): P[i].append(r)
    old = set_aside(a.out + '/turns.json')
    if old: print(f'the turns of the run before are kept in {old}')
    json.dump(P, open(a.out + '/turns.json', 'w', encoding='utf-8'), indent=1, ensure_ascii=False); rows = [r for v in P.values() for r in v]
    who = collections.defaultdict(set)
    for pid, v in P.items():
        for r in v: who[r['url']].add(pid)
    kept = saved_pages.keep([(f'{a.out}/pages/{g}.htm', url(g), who[url(g)]) for g in hits if who[url(g)]], page_topics(a.out), 'Congressional Record page, fetched by record_speeches.py', 'record')
    print(f'{kept} pages with words of these people go to the store of saved pages with its next save or sync')
    print(f'pages {len(hits)}, people with words {len(P)} of {len(people)}, turns {len(rows)}, CHECK SPEAKER {sum(r["check_speaker"] for r in rows)}, INSERTED {sum(w["inserted"] for r in rows for w in r["words"])}')
    for b in bad[:10]: print('FAILED', b)
    sys.exit(1 if bad else 0)

if __name__ == '__main__': main()
