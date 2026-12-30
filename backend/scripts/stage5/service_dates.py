"""Stored votes and sponsorships that a person cannot have cast: they did not sit in that chamber in that year.

  python3 -I scripts/stage5/service_dates.py --topic <key> --people <openstates-people/data> --roster <tsv> --states ms,nc
      [--ids <member-ids.tsv>] [--store <source-store>] [--out <json>]

Why (fossil-fuels step 9, 2026-12-24): Mississippi's roll calls print a surname only. Three members held votes of an
earlier member with the same surname, and five senators held a House vote of a representative. The desk check could not
see it: the name and the vote on the page were right, the person was not. Run it before a state is coded.

--people  a local clone of github.com/openstates/people, its data folder. --roster  tab-separated, with politician_id,
full_name and state (USPS).
--ids     tab-separated politician_id, id_type, id_value (the topic's member-ids.tsv). Pass it whenever it exists: a person
with an `openstates` id is then compared with that member's own file only. By name alone, two members who share a name
vouch for each other: a Kansas senator held a House vote of a representative with the same name, and it read as a fit
(school-vouchers step 21, 2026-12-30).
Compares every act on the topic with the person's roles: the same chamber, and the year of the act inside the role.
WRONG    the person is in the list, but not in that chamber in that year.
UNKNOWN  nobody by that name in the list, or a role with no start date. Look the person up by hand; it is not a pass.
The list has gaps (it can miss an earlier term of someone who left and came back), so read each WRONG before changing
a finding. It writes no finding. Exit 0 no WRONG, 1 at least one, 2 nothing could be read.
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
import csv, glob, json, re
from _args import opt
from earlier_offices import words

USAGE = 'service_dates.py --topic <key> --people <dir> --roster <tsv> --states <xx,yy> [--ids <tsv>] [--store <dir>] [--out <json>]'
STORE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data', 'source-store')


def person_of(text):
    """The name, given names and roles of one Open States person file (its plain YAML, without a YAML library)."""
    d, key = {'id': '', 'name': '', 'given_name': '', 'roles': [], 'other_names': []}, None
    for line in text.splitlines():
        top = re.match(r'(\w+):\s*(.*)$', line)
        if top:
            key = top[1]
            if key in ('id', 'name', 'given_name'): d[key] = top[2].strip('\'"')
            continue
        item = re.match(r'(- |  )(\w+):\s*(.*)$', line)
        if item and key in ('roles', 'other_names'):
            if item[1] == '- ': d[key].append({})
            if d[key]: d[key][-1][item[2]] = item[3].strip('\'"')
    return d


def chamber(finding):
    """'lower', 'upper', or None when the bill number or the note does not tell."""
    if finding['act'] == 'sponsor':
        return {'H': 'lower', 'A': 'lower', 'S': 'upper'}.get(finding['instrument_id'].split('-')[1][:1])
    head = (finding.get('note') or '').split(',')[0]
    m = re.search(r'\b(House|Assembly|Senate)\b', head)
    return None if not m else 'upper' if m[1] == 'Senate' else 'lower'


def matches(name, listed):
    """The listed people this name can be: same surname, then the closest agreement of given names."""
    w = words(name)
    if len(w) < 2: return []
    same = [p for p in listed if words(p['name'])[-1:] == w[-1:]]
    given = lambda p: [words(p['name'])[0]] + [x[0] for x in map(words, [p['given_name']] + [o.get('name', '') for o in p['other_names']]) if x]
    return [p for p in same if w[0] in given(p)] or [p for p in same if any(g[:3] == w[0][:3] for g in given(p))]


def own_person(ids, listed):
    """The listed people whose own Open States id is one of ids."""
    return [p for p in listed if p['id'] in ids]


def verdict(finding, people):
    """'ok', 'wrong' or 'unknown' for one act of one person."""
    ch, year = chamber(finding), (finding.get('date') or '')[:4]
    roles = [r for p in people for r in p['roles'] if r.get('type') in ('lower', 'upper', 'legislature')]
    if not roles or not year: return 'unknown'
    fit = [r for r in roles if ch is None or r['type'] in (ch, 'legislature')]
    if any(r.get('start_date') and r['start_date'][:4] <= year <= (r.get('end_date') or '9999')[:4] for r in fit): return 'ok'
    return 'unknown' if any(not r.get('start_date') and year <= (r.get('end_date') or '9999')[:4] for r in fit) else 'wrong'


def main():
    need = [opt(k) for k in ('--topic', '--people', '--roster', '--states')]
    if not all(need): print(USAGE); return 2
    topic, src, roster, states = need[0], need[1], need[2], [s.lower() for s in need[3].split(',')]
    store, out, seen, n = opt('--store') or STORE, [], 0, {'ok': 0, 'wrong': 0, 'unknown': 0}
    ids = {}
    if opt('--ids'):
        for r in csv.DictReader(open(opt('--ids'), encoding='utf-8'), delimiter='\t'):
            if r['id_type'] == 'openstates': ids.setdefault(r['politician_id'], set()).add(r['id_value'])
    for st in states:
        files = [f for d in ('legislature', 'retired', 'executive') for f in glob.glob(os.path.join(src, st, d, '*.yml'))]
        if not files: print(f'NO LIST for {st}: {src}/{st} has no person files'); return 2
        listed = [person_of(open(f, encoding='utf-8').read()) for f in files]
        for r in csv.DictReader(open(roster, encoding='utf-8'), delimiter='\t'):
            f = os.path.join(store, 'findings', r['politician_id'] + '.json')
            if (r.get('state') or '').lower() != st or not os.path.exists(f): continue
            who = own_person(ids.get(r['politician_id'], ()), listed) or matches(r['full_name'], listed)
            for g in json.load(open(f, encoding='utf-8'))['findings']:
                if topic not in g['topic_keys'] or g.get('act') not in ('yea', 'nay', 'sponsor') or not (g.get('instrument_id') or '').startswith(st.upper() + '-'): continue
                v = verdict(g, who); seen += 1; n[v] += 1
                if v != 'ok':
                    out.append({'verdict': v, 'politician_id': r['politician_id'], 'name': r['full_name'], 'bill': g['instrument_id'], 'act': g['act'], 'date': g.get('date'),
                                'chamber': chamber(g), 'roles': [[x.get('type'), x.get('start_date'), x.get('end_date')] for p in who for x in p['roles']]})
    if not seen: print('NOTHING READ: no act on this topic for these states'); return 2
    for o in sorted(out, key=lambda o: (o['verdict'] != 'wrong', o['name'])):
        print(o['verdict'].upper(), o['name'], '|', o['bill'], o['act'], o['date'], o['chamber'], '| roles', o['roles'] or 'not in the list')
    if opt('--out'): json.dump(out, open(opt('--out'), 'w'), indent=1, ensure_ascii=False)
    print(f"{seen} acts read: {n['ok']} fit, {n['wrong']} wrong, {n['unknown']} unknown")
    return 1 if n['wrong'] else 0


if __name__ == '__main__': sys.exit(main())
