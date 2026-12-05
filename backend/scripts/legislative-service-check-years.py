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
  MO  who sits: the House roster for the current year (house.mo.gov/MemberGridCluster.aspx?year=YYYY) and the Senate
      index; service: House rosters by year from FIRST_MO, Senate "First Elected" on each senator's page (continuous).
  OH  the Legislative Information System member list per General Assembly (GA n = years 2n+1753, 2n+1754), from GA 122
      (1997-98): a member who sat in a GA gets both its years. Starts before 1997 cannot be checked.
  PA  palegis.us member lists per two-year session from 1969 (session Y = years Y, Y+1), matched by palegis member id;
      a senator's House years from the House Archives biographies (the palegis lists drop some former members).
  SC  scstatehouse.gov member lists for the newest session (who sits) and each member page's per-chamber session lists
      (session s starts in year 2s+1773), with "Service In Public Office" moving a start within its session.
  TX  who sits: house.texas.gov/members and senate.texas.gov/members.php; service: the Legislative Reference Library's
      member search for the current Legislature (n convenes in 2n+1847), every stint per chamber.

Verdicts, per proposal span (the TN rules, in years):
  OK             its known start falls inside a range of the same chamber: [Nov 1 of the year before the first year,
                 Dec 31 of the last year] (an appointment or an election-day start shows in the next year's record)
  OK-EXACT       (UT) its start is the very date the legislature gives as the member's service start
  UNKNOWN        its start is unknown (nothing to check)
  OUTSIDE        its known start falls inside no range of that chamber   -> the date is wrong
  WRONG-CHAMBER  the page lists no service at all in that chamber        -> the span is wrong
and per person: OFF-ROSTER (the page for our seat names someone else), and INCOMPLETE (the page's earliest service in a
chamber starts before anything we hold for it; informational: we understate, never overstate).
Bill-history task 2.2 (2026-12-05), after legislative-service-check-tn.py; batch 2 added MO, OH, PA, SC, TX.

usage: python3 scripts/legislative-service-check-years.py <KY|MO|MS|OH|PA|SC|TX|UT> <proposal.json> <cache dir> <out check.json>"""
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

FIRST_MO = 1996  # the House's year rosters start here (MemberGridCluster.aspx?year=1995 has no members)

def pages_mo(prop):
    # Who sits now. House: the roster of the 2026 session (house.mo.gov/MemberGridCluster.aspx?year=NOW&code=R), which
    # lists vacancies as "Vacant". The site's default roster (no year) is already the 2027 members-elect, who take
    # office in January: not used. Senate: the senator index (www.senate.mo.gov/senators/index, 103rd General Assembly)
    # and each senator's page (Senators/Member?id=N): name, district and "First Elected".
    # House years: the House roster for every year FIRST_MO..NOW, matched by surname + a first given name where one
    # starts the other (as in pages_ut); a year where two members fit is not used. Senate years: from the year after
    # "First Elected" (the same year for a special election in a month other than November) to NOW, read as continuous (the Senate pages give no ranges; MO senators are limited to two four-year terms).
    fold = lambda s: re.sub(r'[^a-z ]', ' ', html.unescape(s or '').lower().replace('-', ' ').replace("'", '')).split()
    SUF = {'jr', 'sr', 'ii', 'iii', 'iv'}
    rosters = {}
    for y in range(FIRST_MO, NOW + 1):
        f = f'{cache}/mo-house-roster-{y}.html'
        fetch(f'https://house.mo.gov/MemberGridCluster.aspx?year={y}&code=R', f, 100000, 1.5)
        rows = []
        for r in re.findall(r'<tr>(.*?)</tr>', open(f, errors='ignore').read(), flags=re.S):
            c = [html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', x))).strip() for x in re.findall(r'<td.*?</td>', r, flags=re.S)]
            if len(c) >= 4 and re.fullmatch(r'\d{1,3}', c[3]): rows.append((c[1], c[2], str(int(c[3]))))
        if not re.search(rf'MemberDetails\.aspx\?year={y}&', open(f, errors='ignore').read()): sys.exit(f'MO House roster {y}: not the {y} roster; refusing to judge')
        if len(rows) < 150: sys.exit(f'MO House roster {y}: {len(rows)} rows - not a full House; refusing to judge')
        rosters[y] = rows
    house_now = {}
    for last, first, dist in rosters[NOW]:
        if last.lower() == 'vacant': house_now.setdefault(dist, []).append(None)
        else: house_now.setdefault(dist, []).append((last, first))
    f = f'{cache}/mo-senate-index.html'; fetch('https://www.senate.mo.gov/senators/index', f, 20000, 1.5)
    t = open(f, errors='ignore').read()
    if 'One Hundred Third General Assembly' not in t: sys.exit('MO Senate index: not the 103rd General Assembly; refusing to judge')
    sen_now = {}
    for href, foot in re.findall(r'<a href="(https://www\.senate\.mo\.gov/Senators/(?:Member\?id=\d+|VacantSenator\?district=\d+))".*?card__footer[^>]*>(.*?)</div>', t, flags=re.S):
        m = re.fullmatch(r'(?:Senator (.+?)|Vacant) District (\d+)', re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', foot)).strip())
        if not m: notes.append(f'MO Senate index: card not read: {foot.strip()!r}'); continue
        sen_now.setdefault(m.group(2), []).append(None if 'Vacant' in href else (m.group(1), href))
    if len(sen_now) != 34: sys.exit(f'MO Senate index: {len(sen_now)} districts - not a full Senate; refusing to judge')

    def house_years(full):
        w = [x for x in fold(full) if x not in SUF]; years = {}
        for y, rows in rosters.items():
            hits = set()
            for last, first, d in rows:
                lw = [x for x in fold(last) if x not in SUF]; fw = fold(first)
                if not lw or not fw or len(w) < 2: continue
                if w[-len(lw):] == lw and (fw[0].startswith(w[0]) or w[0].startswith(fw[0])): hits.add((last, first, d))
            if len({(a, b) for a, b, _ in hits}) > 1: notes.append(f'MO House {y}: {full!r} fits {sorted(hits)}; year not used'); continue
            if hits: years[y] = sorted(hits)[0]
        return years

    pages = {}
    for ch, dist in sorted(seats_of(prop)):
        if ch == 'lower':
            cur = house_now.get(dist, [])
            url = f'https://house.mo.gov/MemberGridCluster.aspx?year={NOW}&code=R (district {dist}) and the House rosters {FIRST_MO}-{NOW}'
            if len(cur) != 1 or cur[0] is None:
                pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': url, 'raw': cur}; notes.append(f'MO House {dist}: {NOW} roster shows {cur or "no row"}'); continue
            name = f'{cur[0][1]} {cur[0][0]}'; ranges = {}; raw = {}
        else:
            cur = sen_now.get(dist, [])
            if len(cur) != 1 or cur[0] is None:
                pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': 'https://www.senate.mo.gov/senators/index', 'raw': cur}
                notes.append(f'MO Senate {dist}: index shows {cur or "no card"}'); continue
            name, url = cur[0]
            mf = f'{cache}/mo-senate-member-{url.rsplit("=", 1)[1]}.html'; fetch(url, mf, 15000, 1.5)
            x = open(mf, errors='ignore').read()
            lab = dict((k.strip(), html.unescape(re.sub(r'\s+', ' ', v)).strip()) for k, v in
                       re.findall(r'detail-grid__label"[^>]*>([^<]+)</span>\s*<span class="detail-grid__value"[^>]*>(.*?)</span>', x, flags=re.S))
            # '2020' (a November general election: service from January of the next year) or 'August 2017' (a special
            # election in another month: service from that year). 'November 2017' (a November special) counts as the former.
            fe = re.fullmatch(r'(?:([A-Z][a-z]+) )?(\d{4})', lab.get('First Elected', ''))
            s0 = (int(fe.group(2)) + (0 if fe.group(1) not in (None, 'November') else 1)) if fe else None
            pdist = re.search(r'(\d+)', re.sub(r'<[^>]+>', '', lab.get('District', '')))
            if not pdist or pdist.group(1) != dist: notes.append(f'MO Senate {dist}: member page {url} says district {lab.get("District")}; not used'); name = None
            prior = re.findall(r'(?:Prior|Past) Legislative Service:(.{0,160})', re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', x))))
            raw = {'First Elected': lab.get('First Elected'), 'senate page, prior service (not used)': [p.split('Statewide')[0].strip() for p in prior]}
            ranges = {'upper': [[s0, NOW]]} if fe else {}
            if not fe: notes.append(f'MO Senate {dist} {name}: no "First Elected" value ({lab.get("First Elected")!r})')
        hy = house_years(name) if name else {}
        for y in sorted(hy):
            r = ranges.setdefault('lower', [])
            if r and r[-1][1] == y - 1: r[-1][1] = y
            else: r.append([y, y])
        if ch == 'lower' and NOW not in hy: notes.append(f'MO House {dist} {name}: not found by name in the {NOW} roster (matcher)')
        if len(ranges.get('lower', [])) > 1: notes.append(f'MO {ch} {dist} {name}: House service with a gap {ranges["lower"]} - read by hand')
        if hy and min(hy) == FIRST_MO: notes.append(f'MO {ch} {dist} {name}: House service reaches {FIRST_MO}, the first roster; may start earlier')
        raw['house roster rows (first, last)'] = {y: hy[y] for y in (min(hy), max(hy))} if hy else {}
        pages[(ch, dist)] = {'name': name, 'ranges': ranges, 'url': url, 'raw': raw}
    return pages

FIRST_OH = 122  # the earliest General Assembly the LIS service holds (1997-98); GA 121 and earlier answer "Page Not Found"
oh_years = lambda g: (2 * g + 1753, 2 * g + 1754)  # GA 136 = 2025-26

def pages_oh(prop):
    # History: the Ohio General Assembly's Legislative Information System (search-prod.lis.state.oh.us/api/v2, the data
    # service ohiohouse.gov itself calls), one member list per General Assembly from FIRST_OH. A list holds everyone who
    # sat in that GA, members who left mid-term marked active=false, plus vacant-seat placeholders (lpid *_district_NN,
    # no name). A GA counts as both of its years for its chamber, so a mid-term appointee shows from the GA's first year.
    # Who sits now: the active member of the seat in the current GA's list, cross-checked with the chambers' own current
    # directories (ohiohouse.gov/members/directory, ohiosenate.gov/senators); any seat where they differ is a NOTE.
    # Identity across GAs: last name (LIS adds ", X." to tell same-surname members apart: "Hall, D.") and a given name
    # where one starts the other (Tom / Thomas, Al / Alessandro, Lou / Louis; "J. Kyle" gives "kyle"). Neither lpid nor
    # member_id is a person key: member_id changes between eras (Oelslager 9 -> 1641 -> 2897) and is reused by vacancy
    # placeholders, and an lpid stem is shared by a father and son (rep_blessing_louis_1 = Louis Blessing Jr. in GA 127-129,
    # Louis W. Blessing III from GA 130). So every GA joined under a member_id other than the current one is a NOTE:
    # it may be a namesake, and a span that is OK only because of it must be read by hand.
    cur_ga = (NOW - 1753) // 2
    gas = {}
    for g in range(FIRST_OH, cur_ga + 1):
        f = f'{cache}/oh-ga{g}.json'
        fetch(f'https://search-prod.lis.state.oh.us/api/v2/general_assembly_{g}/legislators/', f, 30000, 1.5)
        rows = json.load(open(f))
        nh = sum(1 for r in rows if r['chamber'] == 'House' and r['displayname']); ns = sum(1 for r in rows if r['chamber'] == 'Senate' and r['displayname'])
        if nh < 99 or ns < 33: sys.exit(f'OH GA {g}: {nh} House / {ns} Senate members - not a full legislature; refusing to judge')
        gas[g] = [r for r in rows if r['displayname'] and not r['lpid'].split('_', 1)[1].startswith('district_')]
    dirs = {}
    for c, url, rx, mn in (('lower', 'https://www.ohiohouse.gov/members/directory', r'text-line-1">([^<]+)</div>\s*<div class="media-overlay-caption-text-line-2">District (\d+)', 99),
                           ('upper', 'https://www.ohiosenate.gov/senators', r'text-line-1">([^<]+)</div>\s*<div class="media-overlay-caption-text-line-2"><div>District (\d+)', 33)):
        f = f'{cache}/oh-directory-{c}.html'; fetch(url, f, 50000, 1.5)
        cards = re.findall(rx, open(f, errors='ignore').read())
        if len(cards) != mn: sys.exit(f'OH directory {c}: {len(cards)} cards - not a full chamber; refusing to judge')
        for n, di in cards: dirs[(c, di)] = html.unescape(n).strip()
    chm = {'House': 'lower', 'Senate': 'upper'}
    sur = lambda r: re.sub(r'[^a-z]', '', r['lastname'].partition(',')[0].lower())
    NICK = {'tom': 'thomas', 'mike': 'michael', 'bob': 'robert', 'rob': 'robert', 'bill': 'william', 'jim': 'james',
            'joe': 'joseph', 'dave': 'david', 'ted': 'edward', 'ed': 'edward', 'dick': 'richard', 'rick': 'richard',
            'chuck': 'charles', 'larry': 'lawrence', 'jack': 'john', 'tony': 'anthony', 'steve': 'stephen', 'peggy': 'margaret'}
    def given(r):
        sn = re.sub(r'[^a-z ]', ' ', r['lastname'].partition(',')[0].lower()).split()
        ws = [w for w in re.sub(r'[^a-z ]', ' ', f"{r['firstname']} {r['middlename']} {r['displayname']}".lower()).split()
              if len(w) > 1 and w not in sn + ['jr', 'sr', 'ii', 'iii', 'iv']]
        return {NICK.get(w, w) for w in ws}
    fits = lambda r, me: sur(r) == sur(me) and any(x.startswith(y) or y.startswith(x) for x in given(r) for y in given(me))
    pages = {}
    for ch, dist in sorted(seats_of(prop)):
        cur = [r for r in gas[cur_ga] if chm[r['chamber']] == ch and r['district'] == dist and r['active']]
        dn = dirs.get((ch, dist))
        if len(cur) != 1:
            pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': None, 'raw': [r['displayname'] for r in cur]}
            notes.append(f'OH {ch} {dist}: GA {cur_ga} list shows {[r["displayname"] for r in cur] or "no active member"} (directory: {dn})'); continue
        me = cur[0]
        if not dn or sur(me) not in re.sub(r'[^a-z]', '', dn.lower()):
            notes.append(f'OH {ch} {dist}: LIS names {me["displayname"]!r}, the chamber directory names {dn!r} - read by hand')
        if not given(me): notes.append(f'OH {ch} {dist} {me["displayname"]}: no given name to match on')
        years, raw, other_ids = {}, [], []
        # A row also joins when it carries the member_id of a row that fits by name, with the same last name (the same
        # member listed under another given name: "Mike Dovilla" id 1606 in GA 129-130 is "Michael D. Dovilla" id 1606 in GA 131).
        ids = {r['member_id'] for rows in gas.values() for r in rows if fits(r, me)}
        for g, rows in gas.items():
            hits = [r for r in rows if fits(r, me) or (r['member_id'] in ids and sur(r) == sur(me))]
            # Two member_ids fitting in ONE chamber of one GA are two people (a member crossing chambers mid-GA shows once
            # in each chamber, often under a new member_id): that GA is not used.
            if any(len({r['member_id'] for r in hits if r['chamber'] == c}) > 1 for c in ('House', 'Senate')):
                notes.append(f'OH GA {g}: {me["displayname"]} fits {sorted({(r["displayname"], r["member_id"]) for r in hits})} in one chamber; GA not used'); continue
            for r in hits:
                a, b = oh_years(g)
                years.setdefault(chm[r['chamber']], set()).update((a, b))
                raw.append(f'GA{g} {r["chamber"]} {r["district"]} {r["displayname"]} id={r["member_id"]}{"" if r["active"] else " (left)"}')
                if r['member_id'] != me['member_id']: other_ids.append(f'GA{g} {r["chamber"]} {r["district"]} {r["displayname"]} id={r["member_id"]}')
        if other_ids: notes.append(f'OH {ch} {dist} {me["displayname"]} (id={me["member_id"]}): joined by name under another member_id: {other_ids} - same person or a namesake; read by hand if a verdict rests on it')
        ranges = {}
        for c, ys in years.items():
            for y in sorted(ys):
                r = ranges.setdefault(c, [])
                if r and r[-1][1] == y - 1: r[-1][1] = y
                else: r.append([y, y])
        if any(len(r) > 1 for r in ranges.values()): notes.append(f'OH {ch} {dist} {me["displayname"]}: service with a gap {ranges} - read by hand')
        if any(a == oh_years(FIRST_OH)[0] for rr in ranges.values() for a, _ in rr):
            notes.append(f'OH {ch} {dist} {me["displayname"]}: sat in GA {FIRST_OH}, the earliest list held; service before {oh_years(FIRST_OH)[0]} is not covered - a span starting earlier reads OUTSIDE wrongly')
        pages[(ch, dist)] = {'name': me['displayname'], 'ranges': ranges,
                             'url': f'https://search-prod.lis.state.oh.us/api/v2/general_assembly_{{{FIRST_OH}..{cur_ga}}}/legislators/ ({me["lpid"]})',
                             'raw': raw}
    return pages

def pages_sc(prop):
    # Who sits now: the SC Legislature's member lists (www.scstatehouse.gov/member.php?chamber=H|S). With no session
    # given they show the newest session; on 2026-12-05 that is session 127 (2027-28), the members elected
    # 2026-11-03, the same list as member.php?chamber=H&session=127. Service: each member's page
    # (member.php?code=...), two records on it, both the Legislature's own:
    #   (1) the session pickers under "Sponsored Bills in the Senate" / "Sponsored Bills in the House": one option
    #       per two-year session (126 = 2025-2026) the member served in that chamber. Structured; every member has it.
    #   (2) the "Service In Public Office" list, e.g. "House of Representatives, 1987 - 1994",
    #       "Senate, October 11, 1994 - Present". Not on every page; lines for other bodies are ignored with a note.
    # Ranges come from (1); a range from (2) that lies inside a run of (1) and starts in the second year of its first
    # session moves that run's start up (a mid-session start). Any disagreement between the two is a NOTE and (1) stands.
    lists = {}
    for ch, c, n in (('lower', 'H', 124), ('upper', 'S', 46)):
        f = f'{cache}/sc-list-{c}.html'; fetch(f'https://www.scstatehouse.gov/member.php?chamber={c}', f, 40000, 1.5)
        t = open(f, errors='ignore').read()
        if '<option value="127">127 (2027 - 2028)' not in t: sys.exit(f'SC list {c}: newest session is not 127; check which session it shows')
        rows = re.findall(r'href="/member\.php\?code=(\d+)">District (\d+)</a>.*?class="membername" href="/member\.php\?code=\1">(?:Representative|Senator) ([^<]+)</a>', t, re.S)
        if len(rows) != n: sys.exit(f'SC list {c}: {len(rows)} members, expected {n}; refusing to judge')
        lists[ch] = {}
        for code, d, nm in rows: lists[ch].setdefault(d, []).append((code, html.unescape(nm).strip()))
    yr = lambda s: 2 * s + 1773  # first year of session s (101 = 1975-1976, 126 = 2025-2026)
    pages = {}
    for ch, dist in sorted(seats_of(prop)):
        mem = lists[ch].get(dist, [])
        if len(mem) != 1:
            pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': None, 'raw': mem}
            notes.append(f'SC {ch} {dist}: list shows {mem or "no member"}'); continue
        code, name = mem[0]
        url = f'https://www.scstatehouse.gov/member.php?code={code}'
        f = f'{cache}/sc-m-{code}.html'; fetch(url, f, 20000, 1.5)
        x = open(f, errors='ignore').read()
        if f'code={code}' not in x and code[-6:] not in x: sys.exit(f'SC {code}: page does not carry its own code')
        # (1) session pickers
        sess = {}
        for hdr, c in (('Sponsored Bills in the Senate', 'upper'), ('Sponsored Bills in the House', 'lower')):
            m = re.search(re.escape(hdr) + r'</h2>(.*?)</ul>', x, re.S)
            if m: sess[c] = sorted({int(s) for s in re.findall(r'<option value="(\d{3})"', m.group(1))})
        sranges = {}
        for c, ss in sess.items():
            for s in ss:
                r = sranges.setdefault(c, [])
                if r and r[-1][2] == s - 1: r[-1][1] = yr(s) + 1; r[-1][2] = s
                else: r.append([yr(s), yr(s) + 1, s])
        sranges = {c: [[a, max(a, min(b, NOW))] for a, b, _ in r] for c, r in sranges.items()}  # 127 alone -> [2027, 2027]
        # the member's own chamber runs to NOW (some pages list session 127 already, some not yet)
        if ch in sranges and sranges[ch][-1][1] >= NOW - 1: sranges[ch][-1][1] = NOW
        if any(len(r) > 1 for r in sranges.values()): notes.append(f'SC {ch} {dist} {name}: sessions with a gap {sess} - read by hand')
        if ch not in sranges: notes.append(f'SC {ch} {dist} {name}: no session in its own chamber on the page')
        # (2) Service In Public Office
        sv = re.search(r'Service In Public Office</h2>(.*?)</ul>', x, re.S)
        lines = [html.unescape(re.sub(r'<[^>]+>', '', l)).strip() for l in re.findall(r'<li[^>]*>(.*?)</li>', sv.group(1), re.S)] if sv else []
        vranges = {}
        for l in lines:
            m = re.match(r'(?:S\.?\s?C\.?\s+|South Carolina\s+)?(House of Representatives|House|Senate)\b,?\s*(.*)$', l, re.I)
            if not m:
                if re.search(r'House|Senate|Special Election|Speaker', l, re.I): notes.append(f'SC {name}: service line not read (sessions stand): {l!r}')
                else: notes.append(f'SC {name}: service line for another body ignored: {l!r}')
                continue
            c = 'upper' if m.group(1).lower() == 'senate' else 'lower'
            body = re.sub(r'\b[A-Z][a-z]+\.?\s+\d{1,2},\s*', '', m.group(2))  # 'May 24, 2016' -> '2016'
            ys = re.findall(r'(\d{4})\s*-\s*(\d{4}|present)|(\d{4})', body, re.I)
            if not ys: notes.append(f'SC {name}: service line not read: {l!r}'); continue
            for a, b, single in ys:
                if single: vranges.setdefault(c, []).append([int(single), int(single)])
                else: vranges.setdefault(c, []).append([int(a), NOW if b.lower() == 'present' else int(b)])
            print(f'  SC service line read: {name}: {l!r} -> {c} {vranges[c]}')
        ranges = {c: [list(r) for r in rr] for c, rr in sranges.items()}
        for c, vr in vranges.items():
            for a, b in vr:
                hit = [r for r in ranges.get(c, []) if r[0] <= a and b <= r[1]]
                if hit:
                    if a == hit[0][0] + 1: hit[0][0] = a  # a start in the second year of its first session
                elif [r for r in ranges.get(c, []) if r[0] == a + 1 and b <= r[1]]:
                    [r for r in ranges.get(c, []) if r[0] == a + 1][0][0] = a  # seated in the autumn before its first session
                    notes.append(f'SC {ch} {dist} {name}: service line {c} {a}-{b} starts the year before its first {c} session; start moved to {a}')
                else: notes.append(f'SC {ch} {dist} {name}: service line {c} {a}-{b} lies outside its sessions {sranges.get(c)}; sessions kept')
        for c in sranges:
            if lines and c not in vranges: notes.append(f'SC {ch} {dist} {name}: sessions in {c} {sranges[c]} but no service line for it')
        pages[(ch, dist)] = {'name': name, 'ranges': ranges, 'url': url, 'raw': {'sessions': sess, 'service': lines}}
    return pages

def pages_tx(prop):
    # Who sits now: the chambers' own current member lists. house.texas.gov/members embeds every seat as JSON
    # (a vacant seat is "District N", active 0); senate.texas.gov/members.php shows a vacant seat as
    # "Constituent Services*". Service: the Legislative Reference Library's "Texas Legislators: Past & Present"
    # search for the 89th Legislature, one page per chamber (lrl.texas.gov/legeLeaders/members/membersearch.cfm,
    # POST leg=89&chamber=H|S). Each row lists every stint the member served, in any chamber, as
    # chamber / years / legislatures. Legislature n convenes in January of year 2n + 1847 (89th = 2025).
    # A stint's years end at the January its last term ran out (Hughes, House "2003 - 2017", 78th - 84th): when the
    # end year is the next legislature's year, the last year served is the year before it; a mid-term exit keeps
    # its year (Creighton, Senate "2014 - 2025", 83rd - 89th). A stint that runs past NOW ends at NOW.
    leg = (NOW - 1847) // 2  # 2025 and 2026 -> 89
    import unicodedata
    fl = lambda x: re.sub(r'[^a-z ]', ' ', unicodedata.normalize('NFKD', (x or '').lower().replace('-', ' ')).encode('ascii', 'ignore').decode())
    def post(url, data, f, min_bytes, must):
        if not (os.path.exists(f) and os.path.getsize(f) >= min_bytes):
            args = ['curl', '-sL', '-A', UA, '-H', 'Accept: text/html,application/xhtml+xml', '-H', 'Accept-Language: en-US,en;q=0.9',
                    '-e', 'https://lrl.texas.gov/legeLeaders/members/lrlhome.cfm', '-o', f]
            for k, v in data: args += ['--data-urlencode', f'{k}={v}']
            subprocess.run(args + [url], check=True); time.sleep(2)
        if os.path.getsize(f) < min_bytes or must not in open(f, errors='ignore').read():
            sys.exit(f'{url} {data}: {os.path.getsize(f)} bytes, or no {must!r} - blocked or moved; refusing to judge')
    # who sits now
    f = f'{cache}/tx-house-members.html'; fetch('https://house.texas.gov/members', f, 100000, 2)
    m = re.search(r':members="([^"]*)"', open(f, errors='ignore').read())
    if not m: sys.exit('TX house.texas.gov/members: no member list in the page; refusing to judge')
    house = json.loads(html.unescape(m.group(1)))
    if sorted(x['id'] for x in house) != list(range(1, 151)): sys.exit(f'TX House list: {len(house)} seats, not 1-150 once each; refusing to judge')
    sitting = {}
    for x in house:
        last, _, given = html.unescape(x['member_name']).partition(', ')
        sitting[('lower', str(x['id']))] = f'{given} {last}'.strip() if x['active'] == 1 else None
    f = f'{cache}/tx-senate-members.html'; fetch('https://senate.texas.gov/members.php', f, 15000, 2)
    sen = re.findall(r'<a href="member\.php\?d=(\d+)">(?!<img)(.*?)</a><br><span class="shrinkb">District (\d+)</span>', open(f, errors='ignore').read())
    if sorted(int(d) for d, _, d2 in sen) != list(range(1, 32)) or any(d != d2 for d, _, d2 in sen):
        sys.exit(f'TX Senate list: {len(sen)} seats, not 1-31 once each; refusing to judge')
    for d, n, _ in sen:
        n = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', n))).strip()
        sitting[('upper', d)] = None if '*' in n or 'Constituent Services' in n else n
    vac = sorted(k for k, v in sitting.items() if v is None)
    notes.append(f'TX vacant seats on the chambers\' lists {NOW}: {vac}')
    # service: LRL rows for the current legislature
    rows = {}
    for c, n_min in (('H', 150), ('S', 31)):
        f = f'{cache}/tx-lrl-{leg}-{c}.html'
        post('https://lrl.texas.gov/legeLeaders/members/membersearch.cfm', [('leg', str(leg)), ('chamber', c)], f, 50000, 'memberDisplay.cfm')
        rr = re.findall(r'<tr>\s*<th data-text=.*?</tr>', open(f, errors='ignore').read(), flags=re.S)
        if len(rr) < n_min: sys.exit(f'TX LRL {leg} {c}: {len(rr)} rows - not a full chamber; refusing to judge')
        for r in rr:
            mid = re.search(r'memberID=(\d+)', r).group(1)
            name = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', re.search(r'<div class="mobileHide">(.*?)</div>', r, re.S).group(1)))).strip()
            cells = [[re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', v))).strip() for v in re.split(r'<br\s*/?>', x)]
                     for x in re.findall(r'<td[^>]*>(.*?)</td>', r, flags=re.S)]
            if len(cells) != 8: notes.append(f'TX LRL {mid} {name}: {len(cells)} cells, row not read'); continue
            dist = cells[1][0]
            stints = []
            for ch_, yrs, legs in zip(cells[2], cells[3], cells[4]):
                if not ch_ and not yrs: continue
                ym = re.fullmatch(r'(\d{4})(?:\s*-\s*(\d{4}))?', yrs); lm = re.fullmatch(r'(\d+)\w\w(?:\s*-\s*(\d+)\w\w)?', legs)
                if ch_ not in ('H', 'S') or not ym or not lm: notes.append(f'TX LRL {mid} {name}: stint not read: {ch_!r} {yrs!r} {legs!r}'); continue
                a = int(ym.group(1)); b = int(ym.group(2) or a); last_leg = int(lm.group(2) or lm.group(1))
                if b == 2 * last_leg + 1847 + 2: b -= 1  # ran to the January the next legislature met
                stints.append(('upper' if ch_ == 'S' else 'lower', a, b, f'{ch_} {yrs} ({legs})'))
            if not stints: notes.append(f'TX LRL {mid} {name}: no stint read')
            rows.setdefault(('upper' if c == 'S' else 'lower', dist), []).append({'id': mid, 'name': name, 'stints': stints})
    pages = {}
    for ch, dist in sorted(seats_of(prop)):
        official = sitting.get((ch, dist))
        # the LRL member for the seat: one whose stint in this chamber runs past the start of this year
        cand = [r for r in rows.get((ch, dist), []) if any(c == ch and b >= NOW for c, a, b, _ in r['stints'])]
        url = 'https://house.texas.gov/members' if ch == 'lower' else 'https://senate.texas.gov/members.php'
        if official is None:
            pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': url, 'raw': [r['name'] for r in cand]}
            notes.append(f'TX {ch} {dist}: the chamber lists the seat as vacant (LRL members whose stint reaches {NOW}: {[r["name"] for r in cand]})'); continue
        osur = ([w for w in fl(official).split() if w not in ('jr', 'sr', 'ii', 'iii', 'iv', 'lll')] or [''])[-1]  # house.texas.gov writes 'Bucy lll'
        hit = [r for r in cand if osur in fl(r['name']).split() or osur in fl(r['name']).replace(' ', '')]
        if len(hit) != 1:
            pages[(ch, dist)] = {'name': official, 'ranges': {}, 'url': url, 'raw': [r['name'] for r in cand]}
            notes.append(f'TX {ch} {dist}: chamber shows {official!r}; LRL rows for the seat {[r["name"] for r in rows.get((ch, dist), [])]} - no single match, ranges not taken'); continue
        r = hit[0]; ranges = {}
        for c, a, b, sraw in r['stints']:
            if a > NOW: notes.append(f'TX {ch} {dist} {r["name"]}: future stint not served yet, ignored: {sraw}'); continue
            ranges.setdefault(c, []).append([a, min(b, NOW)])
        for c in ranges: ranges[c].sort()
        pages[(ch, dist)] = {'name': official, 'ranges': ranges, 'lrl_name': r['name'],
                             'url': f'{url} and https://lrl.texas.gov/legeLeaders/members/memberDisplay.cfm?memberID={r["id"]}',
                             'raw': [s for *_, s in r['stints']]}
    return pages

FIRST_PA = 1969  # the first two-year session under the 1968 Constitution; palegis.us serves member lists back past it

def pages_pa(prop):
    # Who sits now AND service history: the General Assembly's member lists by session, www.palegis.us/house/members
    # and /senate/members ?SessYr=Y (Y odd; Y = the 2027-2028 session holds the members whose terms began Dec 1, 2026).
    # Each card carries the seat (data-district) and the member's palegis id (/members/bio/<id>/...), so service is
    # matched by id, never by name. A session's list shows ONE member per seat, the last one: a member who left a seat
    # mid-session is missing from that session (Matt Gergely, HD 35, died Jan 2025, is not in 2025-2026), so a range can
    # start or end one session late at a chamber change; such a case is read by hand. A session Y counts as years
    # [Y, Y+1], capped at the current year (a range opens Nov 1 of Y-1, which covers the Dec 1 start of a PA term).
    # A senator's House years come instead from the House Archives, year by year (house_years).
    lists = {}
    last = NOW if NOW % 2 else NOW + 1          # the newest session (in Dec 2026: 2027-2028, already in office)
    for y in range(FIRST_PA, last + 1, 2):
        for ch, body in (('lower', 'house'), ('upper', 'senate')):
            f = f'{cache}/pa-{body}-{y}.html'
            fetch(f'https://www.palegis.us/{body}/members?SessYr={y}', f, 60000, 1.5)
            t = open(f, errors='ignore').read()
            sel = re.search(r'<option value="(\d{4})"\s+selected', t)  # the dropdown lists 2007+ only; older years select none
            if (sel.group(1) if sel else None) != (str(y) if y >= 2007 else None): sys.exit(f'PA {body} {y}: page is not the {y} session list; refusing to judge')
            cards = re.split(r'<div class="col-6 col-sm-6 col-lg-3 member mb-4"', t)[1:]
            rows = []
            for c in cards:
                dm = re.search(r'data-district="0*(\d+)"', c)
                im = re.search(rf'/{body}/members/bio/(\d+)/', c)
                nm = re.search(r'<span class="thumb-info-inner">\s*(.*?)\s*</span>', c, re.S)
                if not (dm and nm): sys.exit(f'PA {body} {y}: a card without district/name; refusing to judge')
                if not im:  # a card whose bio link is /404 has no id: it cannot be matched to anyone, so it is listed
                    notes.append(f'PA {body} {y}: card without a member id, not matched: {html.unescape(nm.group(1))} (district {dm.group(1)})'); continue
                dn = html.unescape(re.search(r'data-name="([^"]*)"', c).group(1)).split()  # "Last First Middle"
                rows.append((dm.group(1), im.group(1), html.unescape(nm.group(1)), 'elect' in c[c.find('fst-italic'):c.find('fst-italic') + 300] if 'fst-italic' in c else False, dn))
            if len(rows) < (150 if ch == 'lower' else 40): sys.exit(f'PA {body} {y}: {len(rows)} members - not a chamber list; refusing to judge')
            gone = sorted(set(range(1, 204 if ch == 'lower' else 51)) - {int(r[0]) for r in rows})
            if gone: notes.append(f'PA {body} {y}: the list shows nobody for district(s) {gone} - a member there has no {y} session')
            lists[(ch, y)] = rows
    for (ch, y), rows in lists.items():  # a list that silently fell back to the newest session would equal it
        if y != last and {r[1] for r in rows} == {r[1] for r in lists[(ch, last)]}: sys.exit(f'PA {ch} {y}: same members as {last}; refusing to judge')
    years = {}  # palegis id -> chamber -> set of session years
    for (ch, y), rows in lists.items():
        for dist, mid, nm, el, dn in rows:
            years.setdefault(mid, {}).setdefault(ch, set()).add((y, min(y + 1, max(NOW, y))))  # a session: [Y, Y+1]
    def house_years(dn, nm):
        # A senator's House service: the House Archives (archives.house.state.pa.us, the House's own historical
        # biographies, one row per year served). The palegis session lists cannot be used for it: they drop some
        # former House members (Lynda Schlegel Culver, HD 108 2011-2023, is in no House list) and give some a different
        # id in each chamber (Kristin Phillips-Hill: 1690 in the House, 1801 in the Senate). Search by surname; keep
        # results with that exact surname, a first given name where one starts the other, and service after 1968.
        last, first = dn[0].lower(), (dn[1].lower() if len(dn) > 1 else '')
        # Search surname + first name first (the site lists at most 50 rows, so "miller" alone stops at "MILLER, JOSIAH");
        # when that finds nothing (a nickname: "Jay" for John), search the surname alone, and refuse a capped list.
        for q, tag in ((f'lnme={last}&fnme={first}', f'{last}-{first}'), (f'lnme={last}', last)):
            f = f'{cache}/pa-ha-search-{tag}.html'
            fetch(f'https://archives.house.state.pa.us/people/search-results?{q}&body=H', f, 15000, 4)
            t = open(f, errors='ignore').read()
            if 'House Archives' not in t and 'House of Representatives Archives' not in t: sys.exit(f'PA House Archives search {q}: not an archive page')
            if re.search(r'class="pagination">\s*<a', t): sys.exit(f'PA House Archives search {q}: results run to more pages; refusing to judge')
            if len(set(re.findall(r'member-biography\?ID=(\d+)', t))) >= 50:
                notes.append(f'PA senator {nm}: House Archives search {q} hit the 50-row cap - House service not read'); return {}
            if 'returned 0 results' not in t: break
        gfit = lambda g: bool(g and first and (g.startswith(first) or first.startswith(g)))
        if 'Member Biography' in t and 'member-biography?ID=' not in t.split('Member Biography')[1][:2000]:
            # one hit: the site shows the biography itself; its heading names the member ("T. Milton Street")
            s = html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', re.sub(r'<(script|style).*?</\1>', ' ', t, flags=re.S))))
            head = (re.search(r'opens in a new tab ((?:(?!opens in a new tab).)*?) Home People Members of the House', s) or [None, ''])[1]
            words = [w.lower() for w in head.replace('.', ' ').split()]
            if not any(gfit(w) for w in words) or last not in words:
                notes.append(f'PA senator {nm}: House Archives search {last!r} has one member, {head!r}, not this senator - no House service read'); return {}
            hits = [('direct', t)]
        else:
            hits = []
            for tr in re.split(r'<tr[ >]', t)[1:]:
                i = re.search(r'member-biography\?ID=(\d+)', tr)
                tds = [html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', x))).strip() for x in re.findall(r'<td[^>]*>(.*?)</td>', tr, re.S)]
                if not i or len(tds) < 3: continue
                ln, _, gv = tds[0].partition(',')
                g = (gv.replace('.', ' ').split() or [''])[0].lower()
                end = max([int(x) for x in re.findall(r'\d{4}', tds[2])] or [0])
                if ln.strip().lower() == last and gfit(g) and end > 1968: hits.append((i.group(1), tds[0]))
        if not hits: notes.append(f'PA senator {nm}: no House Archives record (searched {q}) - no House service read'); return {}
        if len(hits) > 1: notes.append(f'PA senator {nm}: House Archives has {[n for _, n in hits]}; House service not read'); return {}
        if hits[0][0] == 'direct': b = hits[0][1]; url = f'https://archives.house.state.pa.us/people/search-results?{q}&body=H'
        else:
            url = f'https://archives.house.state.pa.us/people/member-biography?ID={hits[0][0]}'
            bf = f'{cache}/pa-ha-bio-{hits[0][0]}.html'; fetch(url, bf, 15000, 4); b = open(bf, errors='ignore').read()
        tb = b[b.find('bio-table'):]
        tb = tb[:tb.find('</table>')]
        ys = set()
        for yr, office in re.findall(r'<td><a [^>]*sess=\d+">\s*([\d -]+?)\s*</a></td>\s*<td>\s*([A-Za-z ]+?)\s*</td>', tb):
            if office != 'Representative': notes.append(f'PA senator {nm}: House Archives row {yr} office {office!r} ignored'); continue
            a, *z = [int(x) for x in re.findall(r'\d{4}', yr)]
            ys.update(range(a, (z[0] if z else a) + 1))
        if not ys: notes.append(f'PA senator {nm}: House Archives page {url} gave no years - read by hand'); return {}
        notes.append(f'PA senator {nm}: House years from {url}: {sorted(ys)}')
        return {'lower': {(y, y) for y in ys}}  # the archive gives single years

    pages = {}
    for ch, dist in sorted(seats_of(prop)):
        body = 'house' if ch == 'lower' else 'senate'
        cur = [r for r in lists[(ch, last)] if r[0] == dist]
        url = f'https://www.palegis.us/{body}/members?SessYr={last} (seat) and ?SessYr={FIRST_PA}..{last} (service)'
        if len(cur) != 1:
            notes.append(f'PA {ch} {dist}: the {last} list shows {[(r[2], "elect" if r[3] else "") for r in cur] or "no member"}; seat not judged')
            pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': url, 'raw': [r[2] for r in cur]}; continue
        _, mid, nm, el, dn = cur[0]
        if ch == 'upper': years[mid] = {**years[mid], **house_years(dn, nm)}  # House years from the House Archives
        ranges = {}
        for c, ys in years[mid].items():
            for a, b in sorted(ys):
                r = ranges.setdefault(c, [])
                if r and r[-1][1] >= a - 1: r[-1][1] = max(r[-1][1], b)
                else: r.append([a, b])
        if any(r[0][0] == FIRST_PA for r in ranges.values()): notes.append(f'PA {ch} {dist} {nm}: service reaches {FIRST_PA}, the first list read - earlier years not read')
        if any(len(r) > 1 for r in ranges.values()): notes.append(f'PA {ch} {dist} {nm}: service with a gap {ranges} - read by hand')
        raw = {c: sorted(ys) for c, ys in years[mid].items()}  # (first, last) year of each session or archive year
        pages[(ch, dist)] = {'name': nm, 'ranges': ranges, 'url': f'https://www.palegis.us/{body}/members/bio/{mid} ; ' + url,
                             'raw': {'palegis_id': mid, 'elect': el, 'sessions': raw}}
    return pages

READER = {'KY': (pages_ky, 'the Kentucky General Assembly member profiles (legislature.ky.gov, "Service" line)'),
          'MS': (pages_ms, 'the Mississippi Legislature member gallery for the 2026 session (www.legislature.ms.gov/member) and member files (billstatus.ls.state.ms.us/members, LEG_EXP)'),
          'UT': (pages_ut, f'the Utah Legislature member list (le.utah.gov/data/legislators.json, "serviceStart") and rosters by year (le.utah.gov/asp/roster/roster.asp, {FIRST_UT} to {NOW})'),
          'MO': (pages_mo, f'the Missouri House rosters by session year (house.mo.gov/MemberGridCluster.aspx?year=YYYY&code=R, {FIRST_MO} to {NOW}; the {NOW} roster for who sits now) and the Missouri Senate senator index and pages (www.senate.mo.gov/senators/index, Senators/Member?id=N, "First Elected")'),
          'OH': (pages_oh, f'the Ohio General Assembly Legislative Information System member lists by General Assembly (search-prod.lis.state.oh.us/api/v2/general_assembly_NNN/legislators/, GA {FIRST_OH} = 1997-98 to the current GA), cross-checked with ohiohouse.gov/members/directory and ohiosenate.gov/senators'),
          'SC': (pages_sc, 'the South Carolina Legislature member lists for the newest session (www.scstatehouse.gov/member.php?chamber=H|S, session 127) and member pages (member.php?code=..., the "Sponsored Bills in the House/Senate" session lists and "Service In Public Office")'),
          'TX': (pages_tx, 'who sits: the Texas House and Senate member lists (house.texas.gov/members, senate.texas.gov/members.php); service: the Texas Legislative Reference Library, "Texas Legislators: Past & Present" (lrl.texas.gov/legeLeaders/members/membersearch.cfm, 89th Legislature, per-chamber years and legislatures)'),
          'PA': (pages_pa, f'the Pennsylvania General Assembly member lists by session (www.palegis.us/house/members and /senate/members ?SessYr=, {FIRST_PA} to the 2027-2028 session), matched by palegis member id; a senator\'s House years from the House Archives member biographies (archives.house.state.pa.us/people)')}
d = json.load(open(proposal)); assert d['state'] == st, d['state']
pages = READER[st][0](d)
lo = (lambda a: f'{a - 1}-{UT_LO_MONTHS}') if st == 'UT' else (lambda a: f'{a - 1}-11-01')
hi = lambda b: f'{b}-12-31'
import unicodedata  # fold accents to their base letter: 'Gámez' is 'gamez', not 'g mez' (TX, 2026-12-05)
fold = lambda s: re.sub(r'[^a-z ]', ' ', unicodedata.normalize('NFKD', (s or '').lower().replace('-', ' ')).encode('ascii', 'ignore').decode())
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
