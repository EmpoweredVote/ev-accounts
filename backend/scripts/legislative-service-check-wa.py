"""Check a WA legislative_service proposal against the Washington Legislature's own member lists.

Source: the Legislature's web service, SponsorService.asmx/GetSponsors?biennium=YYYY-YY (wslwebservices.leg.wa.gov),
one list per biennium from 1991-92: every member who served in it, with a stable member Id, Agency (House / Senate)
and District. It lists a member ONCE per biennium, under one Agency, so a member who moved chamber mid-biennium shows
only one of the two (Tina Orwall: House in 2023-24, though appointed to the Senate on 2024-12-10).

A member is found in the current biennium's list by Agency + District + surname; the Id then finds them in every older
list. Biennium y-(y+1) starts the second Monday of January of odd year y; a date in an even year, or in an odd year
after that Monday, belongs to the biennium that year sits in. Verdicts, per proposal span:
  OK             its known start falls in a biennium whose list shows the member in that chamber
  OK-MOVE        the list for the start's biennium shows the OTHER chamber, the next biennium shows this one, and the
                 start falls in the biennium's second year (or its first days): a mid-biennium move, consistent with the
                 source (the list cannot show both). A start in the first year of a biennium is not a move: Open States
                 labels whole House careers 'upper' (Emily Alvarado 2023-01-09), and those must fail
  OK-EARLY       the start falls at most 60 days before the next biennium opens and that biennium shows the member in
                 this chamber: an appointment to a vacancy in December, listed only in the new biennium
  UNKNOWN        its start is unknown (nothing to check)
  OUTSIDE        the member is in no list for the start's biennium, or in the other chamber without a move after it
  WRONG-CHAMBER  no list ever shows the member in that chamber
and per person: OFF-ROSTER (the current list has no member of that surname in our seat), and INCOMPLETE (a list shows
the member in a chamber in a biennium before anything we hold for it; informational: we understate, never overstate).
Bill-history task 2.2 (2026-12-05), after the TN template (legislative-service-check-tn.py).

usage: python3 scripts/legislative-service-check-wa.py <proposal.json> <cache dir> <out check.json>"""
import json, os, re, subprocess, sys, time
import xml.etree.ElementTree as ET
proposal, cache, outp = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(cache, exist_ok=True)
NS = {'w': 'http://WSLWebServices.leg.wa.gov/'}
URL = 'https://wslwebservices.leg.wa.gov/SponsorService.asmx/GetSponsors?biennium={}'
FIRST, CURRENT = 1991, 2025
bien = lambda y: f'{y}-{(y + 1) % 100:02d}'
lists = {}  # biennium start year -> {member id: (agency, district, first, last)}
for y in range(FIRST, CURRENT + 1, 2):
    f = f'{cache}/{bien(y)}.xml'
    if not (os.path.exists(f) and os.path.getsize(f) > 20000):
        subprocess.run(['curl', '-s', '-o', f, URL.format(bien(y))], check=True); time.sleep(1)
    root = ET.parse(f).getroot()
    ms = root.findall('w:Member', NS)
    # A list must hold at least one full legislature (98 House + 49 Senate); a short one is a block or an error page.
    if len(ms) < 147: sys.exit(f'{bien(y)}: {len(ms)} members - not a full list; refusing to judge')
    lists[y] = {m.findtext('w:Id', namespaces=NS): (m.findtext('w:Agency', namespaces=NS), m.findtext('w:District', namespaces=NS),
               m.findtext('w:FirstName', namespaces=NS), m.findtext('w:LastName', namespaces=NS)) for m in ms}
AG = {'upper': 'Senate', 'lower': 'House'}
def second_monday(y):
    d = 8 + (7 - __import__('datetime').date(y, 1, 8).weekday()) % 7
    return f'{y}-01-{d:02d}'
def biennium_of(d):
    y = int(d[:4])
    if y % 2 == 0: return y - 1
    return y if d >= second_monday(y) else y - 2
EARLY = 60  # days: an appointment to a vacancy in the weeks before a biennium opens is listed only in the new one
days = lambda a, b: (__import__('datetime').date.fromisoformat(b) - __import__('datetime').date.fromisoformat(a)).days
fold = lambda s: re.sub(r'[^a-z ]', ' ', (s or '').lower())
d = json.load(open(proposal))
out, tally = {}, {}
def put(v): tally[v] = tally.get(v, 0) + 1
for p in d['proposals']:
    if 'seated' not in p['kinds'] or not p['openstates_id']: continue
    cur = [s for s in p['spans'] if not s['service_end']]
    seat = f"{cur[0]['chamber']}-{cur[0]['district']}" if cur else None
    toks = fold(p['full_name']).split()
    hits = [i for i, (ag, dist, fn, ln) in lists[CURRENT].items()
            if cur and ag == AG[cur[0]['chamber']] and dist == cur[0]['district'] and all(w in toks for w in fold(ln).split())]
    rec = {'full_name': p['full_name'], 'seat': seat, 'page': None, 'page_name': None, 'page_ranges': None, 'person': None,
           'spans': [], 'incomplete': [], 'earliest_service': None}
    if len(hits) != 1:
        rec['person'] = 'OFF-ROSTER'; put('person OFF-ROSTER')
        if hits: rec['page_name'] = f'{len(hits)} members match'
    else:
        mid = hits[0]; a = lists[CURRENT][mid]
        rec.update(person='ON-ROSTER', page=URL.format(bien(CURRENT)) + f' (member Id {mid})', page_name=f'{a[2]} {a[3]}')
        served = {y: lists[y][mid][0] for y in lists if mid in lists[y]}  # biennium -> agency
        rng = {}
        for y, ag in sorted(served.items()):
            ch = 'upper' if ag == 'Senate' else 'lower'
            r = rng.setdefault(ch, [])
            if r and r[-1][1] == y - 1: r[-1][1] = y + 1
            else: r.append([y, y + 1])
        rec['page_ranges'] = rng
        rec['earliest_service'] = min(served)
        put('person ON-ROSTER')
        for s in p['spans']:
            ag = AG[s['chamber']]
            if ag not in served.values(): v = 'WRONG-CHAMBER'
            elif not s['service_start']: v = 'UNKNOWN'
            else:
                b = biennium_of(s['service_start'])
                if served.get(b) == ag: v = 'OK'
                elif b in served and served.get(b + 2) == ag and s['service_start'] >= f'{b + 1}-01-01': v = 'OK-MOVE'
                elif served.get(b + 2) == ag and days(s['service_start'], second_monday(b + 2)) <= EARLY: v = 'OK-EARLY'
                else: v = 'OUTSIDE'
            rec['spans'].append({**s, 'verdict': v}); put('span ' + v)
        for ch, r in rng.items():
            first = r[0][0]
            ours = [biennium_of(s['service_start']) for s in p['spans'] if s['chamber'] == ch and s['service_start']]
            if (not ours or min(ours) > first) and not any(s['chamber'] == ch and not s['service_start'] for s in p['spans']):
                rec['incomplete'].append(f'{ch} from {bien(first)}'); put('person INCOMPLETE')
    out[p['politician_id']] = rec
    print(f"{rec['person']:10} {p['full_name']:26} {seat or '-':9} list={rec['page_name']!s:24} ranges={rec['page_ranges']}"
          f" spans={[(s['chamber'], s['service_start'], s['service_end'], s['verdict']) for s in rec['spans']]} incomplete={rec['incomplete']}")
json.dump({'proposal': proposal, 'source': 'the Washington Legislature member lists (wslwebservices.leg.wa.gov SponsorService GetSponsors, '
           f'every biennium {bien(FIRST)} to {bien(CURRENT)})', 'source_first_year': FIRST, 'checked': len(out), 'tally': tally, 'people': out},
          open(outp, 'w'), indent=1)
print('people checked', len(out)); print(json.dumps(tally, indent=0))
