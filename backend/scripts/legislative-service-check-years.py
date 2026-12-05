"""Check a legislative_service proposal against a legislature's own member pages, for states whose pages give service
as YEARS per chamber. One reader per state turns its pages into, per seat: the name the legislature shows there, and
ranges of years served in each chamber.

  KY  legislature.ky.gov member profile, one per seat (DistrictNumber = House district, or 100 + Senate district):
      "Service House 2017 - 18, House 2021 - Present".
  MS  who sits: the member gallery for the current session (www.legislature.ms.gov/member/?fiscalyear=YY&chamber=H|S);
      service: that member's billstatus.ls.state.ms.us XML, LEG_EXP/STRETCH "2016-present" (no prefix: the chamber
      the member sits in now), "State Senate 2008-2012" (the other chamber), several per stretch split on ; or ,.
      A stretch naming any other body, or one this reader cannot read, is reported and ignored.
  UT  who sits: le.utah.gov/data/legislators.json (current members, with "serviceStart", the date service began);
      service: the "Legislators by Year" roster (asp/roster/roster.asp?year=YYYY), one page per year from FIRST_UT,
      matched by surname + a first given name where one starts
      the other (Doug / Douglas). A roster is taken at the general session (Jan-Mar), so a member appointed
      later in year Y is listed from Y+1: in UT a range opens on March 1 of the year before its first year.

Verdicts, per proposal span (the TN rules, in years):
  OK             its known start falls inside a range of the same chamber: [Nov 1 of the year before the first year,
                 Dec 31 of the last year] (an appointment or an election-day start shows in the next year's record)
  OK-EXACT       (UT) its start is the very date the legislature gives as the member's service start
  UNKNOWN        its start is unknown (nothing to check)
  OUTSIDE        its known start falls inside no range of that chamber   -> the date is wrong
  WRONG-CHAMBER  the page lists no service at all in that chamber        -> the span is wrong
and per person: OFF-ROSTER (the page for our seat names someone else), and INCOMPLETE (the page's earliest service in a
chamber starts before anything we hold for it; informational: we understate, never overstate).
Bill-history task 2.2 (2026-12-05), after legislative-service-check-tn.py.

usage: python3 scripts/legislative-service-check-years.py <KY|MS|UT> <proposal.json> <cache dir> <out check.json>"""
import datetime, html, json, os, re, subprocess, sys, time
st, proposal, cache, outp = sys.argv[1].upper(), sys.argv[2], sys.argv[3], sys.argv[4]
os.makedirs(cache, exist_ok=True)
UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
NOW = datetime.date.today().year
FIRST_UT = 1975
notes = []

def fetch(url, f, min_bytes, pause):
    if os.path.exists(f) and os.path.getsize(f) >= min_bytes: return
    subprocess.run(['curl', '-sL', '-A', UA, '-H', 'Accept: */*', '-o', f, url], check=True)
    if os.path.getsize(f) < min_bytes: sys.exit(f'{url}: {os.path.getsize(f)} bytes - blocked or moved; refusing to judge')
    time.sleep(pause)

def text(f):
    t = re.sub(r'<(script|style).*?</\1>', ' ', open(f, errors='ignore').read(), flags=re.S)
    return html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', t)))

def year2(a, b):  # '2017', '18' -> 2018 ; 'present' -> NOW
    if b.lower() == 'present': return NOW
    return int(b) if len(b) == 4 else int(a[:2] + b) if int(b) >= int(a[2:]) else int(str(int(a[:2]) + 1) + b)

def seats_of(prop):
    out = set()
    for p in prop['proposals']:
        if 'seated' in p['kinds'] and p['openstates_id']:
            for s in p['spans']:
                if not s['service_end']: out.add((s['chamber'], s['district']))
    return out

def pages_ky(prop):
    pages = {}
    for ch, dist in sorted(seats_of(prop)):
        n = int(dist) + (100 if ch == 'upper' else 0)
        url = f'https://legislature.ky.gov/Legislators/Pages/Legislator-Profile.aspx?DistrictNumber={n}'
        f = f'{cache}/ky-{n}.html'; fetch(url, f, 30000, 1.5)
        t = text(f)
        m = re.search(r'(Representative|Senator) (.+?) \((?:R|D|I)\)', t)
        sv = re.search(r' Service (.+?) Committees ', t)
        ranges = {}
        if sv:
            for cm in re.finditer(r'(House|Senate) (\d{4})(?: ?- ?(\d{2,4}|Present))?', sv.group(1), re.I):
                c = 'lower' if cm.group(1).lower() == 'house' else 'upper'
                a = int(cm.group(2)); b = year2(cm.group(2), cm.group(3)) if cm.group(3) else a
                ranges.setdefault(c, []).append([a, b])
        else: notes.append(f'KY {n}: no Service line')
        if m and ((m.group(1) == 'Senator') != (ch == 'upper')): notes.append(f'KY {n}: title {m.group(1)} on a {ch} seat')
        pages[(ch, dist)] = {'name': m.group(2) if m else None, 'ranges': ranges, 'url': url, 'raw': sv.group(1) if sv else None}
    return pages

def pages_ms(prop):
    # Who sits in each seat: the Legislature's member gallery for the current session (www.legislature.ms.gov/member,
    # fiscal year = session year). The older billstatus lists (hr_membs.xml / ss_membs.xml) were stale on 2026-12-05:
    # they still named the members replaced in the 2025 special elections and omitted the winners.
    fy = NOW % 100
    gallery = {}
    for ch, c in (('lower', 'H'), ('upper', 'S')):
        f = f'{cache}/ms-gallery-{fy}-{c}.html'
        fetch(f'https://www.legislature.ms.gov/member/?fiscalyear={fy}&chamber={c}', f, 50000, 2)
        cards = re.findall(r'data-district="\s*(\d+)"\s+data-fiscal_year="\d+"\s+data-chamber="([HS])"\s+data-mem_name="([^"]*)"', open(f, errors='ignore').read())
        if len(cards) < (100 if c == 'H' else 45): sys.exit(f'MS gallery {c}: {len(cards)} cards - not a full chamber; refusing to judge')
        for dist, cc, mem in cards:
            gallery.setdefault((ch, dist), []).append(mem.strip())
    pages = {}
    for ch, dist in sorted(seats_of(prop)):
        mems = gallery.get((ch, dist), [])
        if len(mems) != 1:
            pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': None, 'raw': mems}
            notes.append(f'MS {ch} {dist}: gallery shows {mems or "no member"}'); continue
        ln = f"{'senate' if ch == 'upper' else 'house'}/{mems[0].lower().replace(" ", "_")}.xml"
        url = f'http://billstatus.ls.state.ms.us/members/{ln}'
        mf = f'{cache}/ms-{ln.replace("/", "-")}'; fetch(url, mf, 500, 1)
        x = open(mf, errors='ignore').read()
        fdist = (re.search(r'<DISTRICT>\s*(\d+)\s*</DISTRICT>', x) or [None, None])[1]
        name = (re.search(r'<DISP_NAME>([^<]+)</DISP_NAME>', x) or [None, None])[1]
        if fdist != dist: notes.append(f'MS {ch} {dist}: member file {ln} says district {fdist}; not used'); name = None
        ranges = {}
        for sraw in re.findall(r'<STRETCH>([^<]*)</STRETCH>', x):
            for s in re.split(r'[;,]', sraw):
                s = s.strip()
                if not s: continue
                m = re.fullmatch(r'(.*?)\s*(\d{4})\s*-\s*(\d{4}|present)', s, re.I) or re.fullmatch(r'(.*?)\s*(\d{4})()', s)
                if not m: notes.append(f'MS {ln}: stretch not read: {s!r}'); continue
                pre = m.group(1).strip(' ,:;-').lower()
                if pre == '': c = ch
                elif re.fullmatch(r'(ms |mississippi )?(state )?senate', pre): c = 'upper'
                elif re.fullmatch(r'(ms |mississippi )?(state )?house( of representatives)?', pre): c = 'lower'
                else: notes.append(f'MS {ln}: stretch for another body ignored: {s!r}'); continue
                a = int(m.group(2)); b = year2(m.group(2), m.group(3)) if m.group(3) else a
                ranges.setdefault(c, []).append([a, b])
        pages[(ch, dist)] = {'name': name, 'ranges': ranges, 'url': url, 'raw': re.findall(r'<STRETCH>([^<]*)</STRETCH>', x)}
    return pages

UT_LO_MONTHS = '03-01'  # the general session ends in early March; a later appointment is listed only next year

def pages_ut(prop):
    # Who sits now: le.utah.gov/data/legislators.json (current; it carries the 2026-05-06 appointees, whom the 2026
    # roster, taken at the session, does not). History: the roster for each year, keyed by surname + first given name, one
    # starting the other ("Welton, Douglas R." in 2021-24 is "Welton, Doug" now); a year where two members fit is not used.
    f = f'{cache}/legislators.json'; fetch('https://le.utah.gov/data/legislators.json', f, 100000, 10)
    cur_list = json.load(open(f))['legislators']
    if len(cur_list) < 100: sys.exit(f'UT legislators.json: {len(cur_list)} members - not a full legislature; refusing to judge')
    rosters = {}
    for y in range(FIRST_UT, NOW + 1):
        f = f'{cache}/roster-{y}.html'; fetch(f'https://le.utah.gov/asp/roster/roster.asp?year={y}', f, 20000, 10)
        rows = re.findall(r'<tr><td>(?:<a [^>]*>)?([^<]+)(?:</a>)?</td><td>(Representative|Senator)</td><td>[^<]*</td><td>(\d+)</td>', open(f, errors='ignore').read())
        if len(rows) < 104: sys.exit(f'UT roster {y}: {len(rows)} rows - not a full legislature; refusing to judge')
        rosters[y] = [(html.unescape(n), 'upper' if r == 'Senator' else 'lower', d) for n, r, d in rows]
    def key(n):
        last, _, given = n.partition(',')
        g = [w for w in given.replace('.', ' ').split() if len(w) > 1] or given.replace('.', ' ').split() or ['']
        return (last.strip().lower(), g[0][0].lower() if g[0] else '')
    first = lambda n: ([w for w in n.partition(',')[2].replace('.', ' ').split() if len(w) > 1] or [''])[0].lower()
    def exact(t):
        m = re.search(r'([A-Z][a-z]+) (\d{1,2}), (\d{4})', t or '')
        try: return datetime.datetime.strptime(' '.join(m.groups()), '%B %d %Y').date().isoformat() if m else None
        except ValueError: return None
    pages = {}
    for ch, dist in sorted(seats_of(prop)):
        cur = [l for l in cur_list if l['house'] == ('S' if ch == 'upper' else 'H') and l['district'] == dist]
        if len(cur) != 1: pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': None, 'raw': [l['formatName'] for l in cur]}; continue
        k = key(cur[0]['fullName']); years = {}
        for y, rows in rosters.items():
            # Same surname, and first given names where one starts the other (Doug / Douglas). An initial alone is not
            # enough: it gave Doug Owens the 2016-20 House years of Derrin Owens.
            f0 = first(cur[0]['fullName'])
            hits = [(n, c) for n, c, d in rows if key(n) == k and (first(n).startswith(f0) or f0.startswith(first(n))) and first(n) and f0]
            if len({n for n, c in hits}) > 1: notes.append(f'UT {y}: key {k} names {sorted({n for n, c in hits})}; year not used for {cur[0]["formatName"]}'); continue
            for n, c in hits: years.setdefault(c, set()).add(y)
        ranges = {}
        for c, ys in years.items():
            for y in sorted(ys):
                r = ranges.setdefault(c, [])
                if r and r[-1][1] == y - 1: r[-1][1] = y
                else: r.append([y, y])
        if any(len(r) > 1 for r in ranges.values()): notes.append(f'UT {ch} {dist} {cur[0]["formatName"]}: service with a gap {ranges} - read by hand')
        pages[(ch, dist)] = {'name': cur[0]['formatName'], 'ranges': ranges, 'exact_start': exact(cur[0]['serviceStart']),
                             'url': f'https://le.utah.gov/data/legislators.json ({cur[0]["id"]}) and the rosters by year {FIRST_UT}-{NOW}',
                             'raw': cur[0]['serviceStart']}
    return pages

READER = {'KY': (pages_ky, 'the Kentucky General Assembly member profiles (legislature.ky.gov, "Service" line)'),
          'MS': (pages_ms, 'the Mississippi Legislature member gallery for the 2026 session (www.legislature.ms.gov/member) and member files (billstatus.ls.state.ms.us/members, LEG_EXP)'),
          'UT': (pages_ut, f'the Utah Legislature member list (le.utah.gov/data/legislators.json, "serviceStart") and rosters by year (le.utah.gov/asp/roster/roster.asp, {FIRST_UT} to {NOW})')}
d = json.load(open(proposal)); assert d['state'] == st, d['state']
pages = READER[st][0](d)
lo = (lambda a: f'{a - 1}-{UT_LO_MONTHS}') if st == 'UT' else (lambda a: f'{a - 1}-11-01')
hi = lambda b: f'{b}-12-31'
fold = lambda s: re.sub(r'[^a-z ]', ' ', (s or '').lower().replace('-', ' '))
out, tally = {}, {}
def put(v): tally[v] = tally.get(v, 0) + 1
for p in d['proposals']:
    if 'seated' not in p['kinds'] or not p['openstates_id']: continue
    cur = [s for s in p['spans'] if not s['service_end']]
    seat = (cur[0]['chamber'], cur[0]['district']) if cur else None
    pg = pages.get(seat) if seat else None
    surname = [w for w in fold(p['full_name']).split() if w not in ('jr', 'sr', 'ii', 'iii', 'iv')][-1]
    rec = {'full_name': p['full_name'], 'seat': seat and '-'.join(seat), 'page': pg and pg['url'], 'page_name': pg and pg['name'],
           'page_ranges': pg and pg['ranges'], 'page_raw': pg and pg['raw'], 'person': None, 'spans': [], 'incomplete': [], 'earliest_service': None}
    if not pg or not pg['name'] or surname not in fold(pg['name']).split():
        rec['person'] = 'OFF-ROSTER'; put('person OFF-ROSTER')
    else:
        rec['person'] = 'ON-ROSTER'; put('person ON-ROSTER')
        if not pg['ranges']: put('person page-without-ranges')
        else: rec['earliest_service'] = min(a for rr in pg['ranges'].values() for a, _ in rr)
        for s in p['spans']:
            rng = pg['ranges'].get(s['chamber'], [])
            if not rng: v = 'WRONG-CHAMBER' if pg['ranges'] else 'UNCHECKED'
            elif not s['service_start']: v = 'UNKNOWN'
            elif s['service_start'] == pg.get('exact_start'): v = 'OK-EXACT'
            else: v = 'OK' if any(lo(a) <= s['service_start'] <= hi(b) for a, b in rng) else 'OUTSIDE'
            rec['spans'].append({**s, 'verdict': v}); put('span ' + v)
        for ch, rng in pg['ranges'].items():
            first = min(a for a, _ in rng)
            ours = [s['service_start'] for s in p['spans'] if s['chamber'] == ch and s['service_start']]
            if (not ours or min(ours) > hi(first)) and not any(s['chamber'] == ch and not s['service_start'] for s in p['spans']):
                rec['incomplete'].append(f'{ch} from {first}'); put('person INCOMPLETE')
    out[p['politician_id']] = rec
    print(f"{rec['person']:10} {p['full_name']:26} {rec['seat'] or '-':9} page={rec['page_name']!s:26} ranges={rec['page_ranges']}"
          f" spans={[(s['chamber'], s['service_start'], s['service_end'], s['verdict']) for s in rec['spans']]} incomplete={rec['incomplete']}")
for n in notes: print('NOTE', n)
json.dump({'proposal': proposal, 'source': READER[st][1], 'checked': len(out), 'tally': tally, 'notes': notes, 'people': out}, open(outp, 'w'), indent=1)
print('pages', len(pages), '| with ranges', sum(1 for x in pages.values() if x['ranges']), '| people checked', len(out))
print(json.dumps(tally, indent=0))
