"""Votes and sponsorships a person cast in an EARLIER office that the store's bills name but the person's findings do not hold.

  python3 -I scripts/stage5/earlier_offices.py --topic <key> --stage5 <stage5> --homes <tsv> [--store <source-store>]
      [--level federal] [--out <json>]

Why (fossil-fuels step 21 and gun-policy step 42, 2026-12-24): the pre-fill matches a vote only to the people of the
unit it runs for, so a member of Congress who sat in a state legislature had none of those votes on file, and evidence
from the whole career counts (ruling coding.whole-career). Reading essentials.legislative_votes is not enough: it holds
few former members. In fossil-fuels it gave 152 acts for 29 members of Congress; the names in our own instruments gave
112 more for 41.

--homes  tab-separated politician_id and state (USPS), one row per seat held or sought: export it from
         essentials.office_terms joined to offices and districts. The home state is what keeps namesakes out.
Reads every bill with a rung in <stage5>/bill-table-<xx>.json, and its instrument's sponsors and roll calls. A name is a
match when surname, first three letters of the given name and home state all agree and the name is not already filed to
another person. A surname match with another given name is printed apart (nicknames, e.g. "Greg" for W. Gregory).
Prints counts and every match; --out saves them. It writes no finding: copy the shape (tally, gate, motion) from the same
roll call already in the store. Exit 0 nothing missing, 1 at least one act missing, 2 nothing could be read,
3 nothing found but some roll calls could not show it: many instruments list only people already linked to our roster, so a
person not linked then is not named there (education-library-books step 12, 2026-12-27: this tool found 0, the roll calls on
disk named 18 people with a missing act). Printed as BLIND: compare those with the LegiScan / Open States files on disk.
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
import collections, csv, glob, json, re, unicodedata
from _args import opt

USAGE = 'earlier_offices.py --topic <key> --stage5 <dir> --homes <tsv> [--store <dir>] [--level federal] [--out <json>]'
STORE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data', 'source-store')


def words(name):
    """'Robert F. Onder, Jr.' -> ['robert', 'f', 'onder']"""
    s = re.sub(r',?\s+(Jr|Sr|II|III|IV)\.?$', '', name.strip())
    return re.sub(r'[^a-z ]', '', unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()).split()


def rows_of(table):
    b = table.get('bills', table)
    return b.items() if isinstance(b, dict) else [(r['bill'], r) for r in b]


def missing(people, homes, instruments, have):
    """people: {id: full name}; homes: {id: {state}}; instruments: {bill id: instrument}; have: {(id, bill id)}.
    Returns (acts, near): exact matches with no finding, and surname matches with another given name."""
    sur = collections.defaultdict(list)
    for i, name in people.items():
        w = words(name)
        for st in homes.get(i, ()):
            if len(w) > 1: sur[(st, w[-1])].append((i, w[0]))
    acts, near = [], set()
    for bill, d in instruments.items():
        ev = [('sponsor', s, {}) for s in d.get('sponsors') or []]
        ev += [(m.get('vote'), m, v) for v in d.get('votes') or [] for m in v.get('members') or []]
        for act, m, v in ev:
            w = words(m['name'])
            if len(w) < 2 or act not in ('sponsor', 'yea', 'nay'): continue
            for i, given in sur.get((bill.split('-')[0], w[-1]), []):
                if (i, bill) in have or (m.get('politician_id') or i) != i: continue
                if w[0][:3] != given[:3]: near.add((people[i], m['name'], bill)); continue
                acts.append({'politician_id': i, 'name': people[i], 'printed': m['name'], 'bill': bill, 'act': act,
                             'date': v.get('date'), 'motion': v.get('motion'), 'yes': v.get('yes'), 'no': v.get('no')})
    return acts, sorted(near)


def blind(instruments):
    """[(bill, date, listed, cast)]: roll calls that name fewer voters than voted and only people already linked. A missing person cannot show there."""
    out = []
    for bill, d in instruments.items():
        for v in d.get('votes') or []:
            m = [x for x in v.get('members') or [] if x.get('vote') in ('yea', 'nay')]; cast = (v.get('yes') or 0) + (v.get('no') or 0)
            if len(m) < cast and all(x.get('politician_id') for x in m): out.append((bill, v.get('date'), len(m), cast))
    return out


def main():
    topic, s5, homes_f = (opt(f, required=True, usage=USAGE) for f in ('--topic', '--stage5', '--homes'))
    store, level, out = opt('--store', STORE), opt('--level', 'federal'), opt('--out')
    people = {r['politician_id']: r['full_name'] for r in csv.DictReader(open(os.path.join(s5, 'roster.tsv')), delimiter='\t') if r['level'] == level}
    homes = collections.defaultdict(set)
    for r in csv.DictReader(open(homes_f), delimiter='\t'):
        if r['politician_id'] in people and r['state']: homes[r['politician_id']].add(r['state'].upper())
    rung = {b for f in glob.glob(os.path.join(s5, 'bill-table-??.json')) for b, r in rows_of(json.load(open(f))) if r.get('rung')}
    inst = {}
    for f in glob.glob(os.path.join(store, 'instruments', '*', '*.json')):
        b = os.path.basename(f)[:-5]
        if b in rung and not b.startswith('US-'): inst[b] = json.load(open(f))
    if not homes or not inst: print(f'nothing to read: {len(homes)} people with a home state, {len(inst)} state bills'); return 2
    have = set()
    for i in people:
        f = os.path.join(store, 'findings', i + '.json')
        if os.path.exists(f): have |= {(i, g.get('instrument_id')) for g in json.load(open(f))['findings'] if topic in (g.get('topic_keys') or [])}
    acts, near = missing(people, homes, inst, have)
    for a in acts: print(f"MISSING {a['name']} | {a['bill']} | {a['act']} | {a['date'] or ''} | {a['motion'] or ''}"[:200])
    for n in near: print('other given name, read by hand:', *n, sep=' | ')
    if out: json.dump(acts, open(out, 'w'), indent=1)
    print(f'{len(acts)} act(s) of {len({a["politician_id"] for a in acts})} people missing; {len(near)} surname-only; '
          f'read {len(inst)} state bills, {len(homes)} of {len(people)} people with a home state')
    dark = blind(inst)
    for b, day, n, cast in dark: print(f'BLIND {b} | {day} | names {n} of {cast} voters, all already linked')
    if dark: print(f'{len(dark)} roll call(s) cannot show a missing person: compare them with the full roll calls on disk before saying "nothing missing"')
    return 1 if acts else 3 if dark else 0


if __name__ == '__main__': sys.exit(main())
