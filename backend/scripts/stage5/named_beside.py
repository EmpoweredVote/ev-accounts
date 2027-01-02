"""named_beside.py: is anybody who stands as "nothing found", or has no result, named in a passage that carries somebody else's result?
python3 -I scripts/stage5/named_beside.py --roster <tsv> --codes <dir> --findings <dir> [--bodies <json>] [--out <tsv>]
Campaign finance step 76 (2027-01-02): three officials stood as "nothing found" beside a resolution whose own sponsor line named one as
its author, and a roll call that printed another among the ayes. Both passages were in the store, filed under colleagues only.
Two kinds of hit, each a LEAD to read, never a finding:
  FULL     given name and surname stand together in the passage, same state
  SURNAME  only the surname, in a passage that carries a result of a member of the SAME council or board (minutes print surnames).
           Needs --bodies, {office_id: body name}, from office-bodies.ts. Without it this half is not checked, and the last line says so:
           matched on the state alone, 108 of 108 were namesakes.
A person who holds a finding at the same address is left out: that page was filed for them.
Reads only. Exit 0: nobody is named. Exit 1: read each line. Exit 2: nothing could be checked."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir; _args.py sits beside this file
from _args import opt
import collections, csv, glob, json, re, unicodedata
USAGE = 'named_beside.py --roster <tsv> --codes <dir> --findings <dir> [--bodies <json>] [--out <tsv>]'


def fold(t): return re.sub(r'\s+', ' ', ''.join(c for c in unicodedata.normalize('NFKD', t or '') if not unicodedata.combining(c)).lower().replace('’', "'"))


def names(full):
    w = [x for x in re.sub(r',? (jr|sr|ii|iii|iv)\.?$', '', fold(full).strip()).split() if re.search('[a-z]', x)]   # a roster name can end in a loose dash
    return (w[0], w[-1]) if len(w) > 1 else (None, None)


def load(path):
    with open(path, encoding='utf-8') as f: return json.load(f)


def leads(roster, codes, findings, bodies=None):
    """(hits, passages read, people looked for). findings: {politician id: [finding]}"""
    body = lambda p: (bodies or {}).get(roster[p].get('office_id'))
    open_ = {p for p in roster if codes.get(p, {}).get('outcome') in (None, 'no-stance')}
    by, seen = collections.defaultdict(list), {p: {f.get('url') for f in findings.get(p, [])} for p in open_}
    for p in open_:
        g, s = names(roster[p]['full_name'])
        if s: by[s].append((p, g))
    said = collections.defaultdict(set)
    for p, c in codes.items():
        if p not in roster or c.get('outcome') in (None, 'no-stance'): continue
        for f in findings.get(p, []):
            if f.get('id') in set(c.get('finding_ids') or []) and f.get('act') and f.get('passage'): said[f['url'], f['passage']].add(p)
    out = {}
    for (u, t), who in said.items():
        z = fold(t); states = {roster[w]['state'] for w in who}; bod = {body(w) for w in who} - {None}
        for s in set(re.findall(r"[a-z'-]+", z)) & set(by):
            for p, g in by[s]:
                r = roster[p]
                if u in seen[p] or r['state'] not in states: continue
                full = re.search(r'\b' + re.escape(g) + r"\b[\w .,'\"()-]{0,25}\b" + re.escape(s) + r'\b', z)
                if full or body(p) in bod:
                    kind = 'FULL' if full else 'SURNAME'
                    if out.get((p, u), ('SURNAME',))[0] != 'FULL': out[p, u] = (kind, p, r['full_name'], r['state'], codes.get(p, {}).get('outcome') or 'no result', u, re.sub(r'\s+', ' ', t)[:200])
    return sorted(out.values()), len(said), sum(map(len, by.values()))


def main():
    ro, co, fi = (opt(k, required=True, usage=USAGE) for k in ('--roster', '--codes', '--findings')); out, bo = opt('--out'), opt('--bodies')
    with open(ro, encoding='utf-8') as f: roster = {r['politician_id']: r for r in csv.DictReader(f, delimiter='\t', quoting=csv.QUOTE_NONE)}
    codes = {os.path.basename(p)[:-5]: load(p) for p in glob.glob(os.path.join(co, '*.json'))}
    findings = {p: load(f).get('findings', []) for p in roster if os.path.exists(f := os.path.join(fi, p + '.json'))}
    hits, n, people = leads(roster, codes, findings, load(bo) if bo else None)
    if not n or not people: print(f'NOTHING CHECKED: {n} cited passages, {people} people without a result'); return 2
    rows = ['\t'.join(h) for h in hits]
    if out:
        with open(out, 'w', encoding='utf-8') as f: f.write('kind\tpolitician_id\tname\tstate\toutcome\turl\tpassage\n' + ''.join(r + '\n' for r in rows))
    for r in rows[:None if not out else 20]: print(r)
    k = collections.Counter(h[0] for h in hits); print(f'{n} cited passages, {people} people without a result: {k["FULL"]} named in full, ' + (f'{k["SURNAME"]} by surname only, same body' if bo else 'surnames NOT CHECKED (no --bodies)'))
    return 1 if hits else 0


if __name__ == '__main__': sys.exit(main())
