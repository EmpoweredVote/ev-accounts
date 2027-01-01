#!/usr/bin/env python3
"""missed_sponsors.py: sponsors of the bills that place people, on our roster, whose sponsorship is not in the act list.

An act list is built once, from one collection, against the roster of that day. People who join the roster later, a
surname of two words ("Bagnall Tudball" for Bagnall) and a sponsor list one collection holds only in part are then
missing, and nothing errors: the person looks like someone with no record. On same-sex-marriage (step 17, 2026-12-31)
42 people were about to be explained as "no answer" beside a bill they had sponsored.

  python3 -B scripts/stage5/missed_sponsors.py --tables '<stage5>/bill-table-??.json' --acts <stage5>/acts.tsv \
      --roster <stage5>/roster.tsv --ds <sessions folder> [--answered <file of ids>] [--states MD,TX] \
      --out <leads.tsv> [--twins <twins.tsv>]

A name added after filing stands only in the bill's history (Wisconsin AB 657 of 2023): those are read too, in the
wordings of Wisconsin, Indiana, Minnesota, Illinois and South Carolina. Tennessee and Texas say that names joined and not whose.
It checks sponsors only. Votes can be missed for the same reasons: STAGE5.md, "Votes missed because of a name".

--twins also lists the bills nobody sorted that carry the title of a bill that places people (the other chamber, an
earlier session), with their sponsors on the roster who have no answer. The first list cannot see them: it reads only
bills in the table. A twin places nobody until its own text is read and sorted; a shared title can hide another text.

Reads files on disk only. A lead is a lead: check the bill (session, title) and the name on the official sponsor list
before it counts; namesakes are printed too. Bills whose session is not on disk are named, never counted as read.
Exit 0 = no lead, 1 = leads or bills not on disk, 2 = nothing could be read.
"""
import argparse, collections, csv, glob, json, os, re, sys, unicodedata
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _door  # noqa: E402

SUFFIX = {'jr', 'sr', 'ii', 'iii', 'iv'}


def words(name):
    """The words of a name in plain letters, without nicknames and suffixes. A hyphen parts two words."""
    n = re.sub(r'"[^"]*"|“[^”]*”|\(.*?\)', '', name or '').replace('-', ' ')
    n = ''.join(c for c in unicodedata.normalize('NFKD', n) if not unicodedata.combining(c)).lower()
    return [w for w in re.sub(r'[^a-z ]', '', n).split() if w not in SUFFIX]


def surname_index(people):
    """Every word after the first name -> the people who carry it."""
    by = collections.defaultdict(list)
    for p in people:
        w = words(p['full_name'])
        for x in set(w[1:]):
            by[x].append((w[0], p))
    return by


def candidates(sponsor, by):
    """Roster people who share a surname word and the first letter of the first name with a printed sponsor."""
    w = words(sponsor)
    if not w:
        return []
    hit = {p['politician_id']: p for x in (w[1:] or w) for f, p in by.get(x, []) if len(w) == 1 or f[0] == w[0][0]}
    return list(hit.values())


def missed(bill_id, sponsors, by, acts, answered=frozenset()):
    """[(person, printed name)] of one bill: on the roster, not answered, and no act on this bill in the act list."""
    out = {}
    for s in sponsors:
        for p in candidates(s, by):
            i = p['politician_id']
            if i not in answered and (i, bill_id) not in acts:
                out.setdefault(i, (p, s))
    return list(out.values())


WHO = r'(?:Representatives?|Senators?) '
AS = r'(?:(?:co-?\s?|second |third )?(?:author|sponsor))s*'
CHANGES = [re.compile(p, re.I) for p in (
    rf'^{WHO}(?P<names>.+?) (?P<what>added|withdrawn|removed) as (?:an? )?{AS}\.?$',   # Wisconsin, Indiana
    rf'^(?:co-?)?(?:author|sponsor)(?:ed by|s?:) {WHO}(?P<names>.+?)\.?$',   # Indiana: "Cosponsors: Representatives Teshka J, Speedy"
    r'^authors? (?P<what>added|stricken) (?P<names>.+)$',   # Minnesota: "Author added Berg; Hanson, J. and Freiberg"
    r'^(?P<what>added|removed) (?:chief |alternate )*(?:co-)?sponsor (?:rep|sen)\. (?P<full>.+)$',   # Illinois: one full name a line
    r'^member\(s\) request name (?P<what>added|removed) as sponsor: (?P<names>.+)$')]   # South Carolina
NAMELESS = re.compile(r'sponsor\(s\) (?:added|authorized)\.?$', re.I)   # Tennessee, Texas: a name joined, and the line does not say whose


def nameless(history):
    """How many lines say that sponsors joined and print no name: only the sponsor list itself can show them."""
    return sum(1 for h in history or [] if NAMELESS.search((h.get('action') or '').strip()))


def added(history):
    """Names put on a bill after it was filed ("Representative Billings added as a coauthor", Wisconsin) and not taken off
    again. They stand in the bill's history and not always in its sponsor list, and each state words the line in its own
    way: a wording missing from CHANGES gives no name and no error. A surname without an initial comes back as its last
    word, so it fits every first name: a lead, not a match."""
    on = {}
    for h in history or []:
        m = next(filter(None, (p.match((h.get('action') or '').strip()) for p in CHANGES)), None)
        if not m:
            continue
        names = []
        for n in [] if 'full' in m.groupdict() else re.split(r'[,;]\s*|\s+and\s+', m['names']):
            n = re.sub(r'^([A-Z])\.(?:[A-Z]\.)*(?=[A-Z][a-z])', r'\1. ', n.strip())   # "S.Jones", "M.M.Smith"
            if re.match(r'[A-Z]\.?$', n) and names:   # "Smith, V."
                names[-1] = f'{n[0]}. {names[-1]}'
            elif t := re.match(r'(.+) ([A-Z])\.?$', n):   # "Miller D"
                names.append(f'{t[2]}. {t[1]}')
            else:
                names.append(n if re.match(r'[A-Z]\. ', n) else n.split(' ')[-1])
        for n in names or [m['full'].strip()]:
            if n and (m.groupdict().get('what') or 'added').lower() == 'added':
                on[n] = 1
            else:
                on.pop(n, None)
    return list(on)


def key(name):
    """'HB0055' and 'H55' name one bill: some collections print House bills with one letter."""
    m = re.match(r'^([A-Z]+?)0*(\d+)$', name.upper())
    return (re.sub(r'^([HS])B$', r'\1', m[1]), m[2]) if m else None


CONGRESS = {'HR': 'HB', 'HRES': 'HR', 'S': 'SB', 'SRES': 'SR'}   # LegiScan files H.R. 863 as HB863, and H.Res. 863 as HR863


def table_key(st, kind, number):
    """The key of one of our bill ids, in the spelling the session files use."""
    return key((CONGRESS.get(kind, kind) if st == 'US' else kind) + number)


def fit(year, bill):
    """2 = the year lies in the bill's session; 1 = near it (filed the autumn before, or acted on that year); 0 = another session's bill."""
    s = bill.get('session') or {}
    y0, y1 = int(s.get('year_start') or 0), int(s.get('year_end') or 0)
    return 2 if y0 <= year <= y1 else 1 if y0 - 1 == year or any((h.get('date') or '')[:4] == str(year) for h in bill.get('history', [])) else 0


def scan(st, bills, by, acts, answered, ds, mute=None):
    want = collections.defaultdict(list)
    for b in bills:
        m = re.match(r'[A-Z]{2}-([A-Z]+)-?0*(\d+)-(\d{4})$', b)
        if m:
            want[table_key(st, m[1], m[2])].append((b, int(m[3])))
    seen = collections.defaultdict(list)
    for f in _door.files(ds, st, '*', '*', 'bill', '*.json'):
        k = key(os.path.basename(f)[:-5])
        if k in want:
            j = json.loads(open(f).read())['bill']
            for b, y in want[k]:
                if fit(y, j):
                    seen[b].append((fit(y, j), j))
    rows, near = [], {}
    for b, js in seen.items():   # numbers come back every session: a near session counts only when the year's own is not on disk
        top = max(n for n, _ in js)
        if mute is not None and any(nameless(j.get('history')) for n, j in js if n == top):
            mute.append(b)
        if top == 1:
            near[b] = ' '.join(sorted({f"{j['session'].get('year_start')}-{j['session'].get('year_end')}" for n, j in js if n == 1}))
        rows += [(b, p['politician_id'], p['full_name'], p['level'], s, (j.get('title') or '')[:120])
                 for n, j in js if n == top for p, s in missed(b, [x['name'] for x in j.get('sponsors', [])] + added(j.get('history')), by, acts, answered)]
    return sorted(set(rows)), set(seen), near


def title_key(t):
    """A title in plain words; '' when it is too short to name one bill ("Elections", "Relating to marriage")."""
    n = re.sub(r'\W+', ' ', (t or '').lower()).strip()
    return n if len(n) > 24 else ''


def twins(st, bills, sorted_bills, by, answered, ds):
    """[(unsorted bill, twin in the table, id, name, level, printed, title)]: same title as a bill that places people."""
    num = lambda b: re.match(r'[A-Z]{2}-([A-Z]+)-?0*(\d+)-(\d{4})$', b)
    known = collections.defaultdict(list)
    for b in sorted_bills:
        if num(b):
            known[table_key(st, num(b)[1], num(b)[2])].append((b, int(num(b)[3])))
    titles, rest = {}, []
    for f in _door.files(ds, st, '*', '*', 'bill', '*.json'):
        n = os.path.basename(f)[:-5]
        j = json.loads(open(f).read())['bill']
        t, mine = title_key(j.get('title')), [b for b, y in known.get(key(n), []) if fit(y, j) == 2]
        for b in mine:
            if t and b in bills:
                titles[t] = b
        if t and not mine:
            rest.append((n, t, j))
    rows = set()
    for n, t, j in rest:
        if t in titles:
            m = re.match(r'([A-Z]+?)0*(\d+)$', n.upper())
            b = f"{st}-{m[1]}-{m[2]}-{j['session']['year_start']}" if m else n
            rows |= {(b, titles[t], p['politician_id'], p['full_name'], p['level'], s, (j.get('title') or '')[:120])
                     for p, s in missed(b, [x['name'] for x in j.get('sponsors', [])], by, set(), answered)}
    return sorted(rows)


def main(argv=None):
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for x in ('--tables', '--acts', '--roster', '--ds', '--out'):
        a.add_argument(x, required=True)
    a.add_argument('--answered'); a.add_argument('--states'); a.add_argument('--twins')
    a = a.parse_args(argv)
    every = {}
    for f in glob.glob(a.tables):
        every.update(json.load(open(f))['bills'])
    T = {b: v for b, v in every.items() if v.get('rung')}
    RO = list(csv.DictReader(open(a.roster), delimiter='\t'))
    acts = {(r['politician_id'], r['bill']) for r in csv.DictReader(open(a.acts), delimiter='\t', quoting=3)}
    ok = set(open(a.answered).read().replace(',', ' ').split()) if a.answered else set()
    sts = a.states.split(',') if a.states else sorted({b[:2] for b in T})
    rows, found, near, bills, tw, mute = [], set(), {}, [], [], []
    for st in sts:
        b = [x for x in T if x[:2] == st]; bills += b
        by = surname_index([r for r in RO if r['state'] == st or (st == 'US' and r['level'] == 'federal')])
        r, f, n = scan(st, b, by, acts, ok, a.ds, mute); rows += r; found |= f; near.update(n)
        if a.twins:
            tw += twins(st, set(b), [x for x in every if x[:2] == st], by, ok, a.ds)
    with open(a.out, 'w') as w:
        w.write('bill\tpolitician_id\tfull_name\tlevel\tprinted\ttitle\n')
        w.writelines('\t'.join(r) + '\n' for r in rows)
    if a.twins:
        with open(a.twins, 'w') as w:
            w.write('bill\ttwin\tpolitician_id\tfull_name\tlevel\tprinted\ttitle\n')
            w.writelines('\t'.join(r) + '\n' for r in tw)
        print(f'{len({r[0] for r in tw})} unsorted bills share a title with one that places people; {len({r[2] for r in tw})} people')
    gone = sorted(set(bills) - found)
    print(f'{len(bills)} bills that place people, {len(found)} read; {len(rows)} leads, {len({r[1] for r in rows})} people')
    if near:   # Washington, 2027-01-01: the number of 2024 named another bill of 2025-26
        print(f'FROM THE NEIGHBOURING SESSION, its own is not on disk: {len(near)}; the same number may be another bill, check the title: ' + ' '.join(f'{b} ({n})' for b, n in sorted(near.items())))
    if mute:
        print(f'NAMES NOT PRINTED: the history of {len(mute)} bills says that sponsors joined, not who; read the sponsor list on file as the only source: ' + ' '.join(sorted(mute)))
    if gone:
        print(f'NOT READ, no session on disk: {len(gone)}: ' + ' '.join(gone[:40]))
    return 2 if not found else 1 if rows or tw or gone else 0


if __name__ == '__main__':
    sys.exit(main())
