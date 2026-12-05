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
  MA  who sits: malegislature.gov/Legislators/Members/House|Senate (194th General Court); service: the Legislature's
      API member lists and records by General Court (GC n = years 2n+1637, 2n+1638) from GC 178 (1993-94), codes checked
      by name; for a member already in GC 178, the profile biography (prose) for an earlier start.
  MD  mgaleg.maryland.gov member lists (who sits; the House returns a LIST per multi-member district) and each member's
      page, the prose "Tenure" paragraph, read sentence by sentence (every sentence printed).
  ME  legislature.maine.gov: the House member list for the current Legislature and the Senate index + district pages
      (who sits); service: the "Legislative Service" Legislature numbers per chamber. Legislature n sits in December
      of 2n+1760, so ranges are [2n+1761, 2n+1762] and END on Nov 30 (hi below).
  MI  legislature.mi.gov member lists per two-year session from 1989-1990 (session Y = years Y, Y+1), both chambers;
      a member who left a chamber mid-session is listed with "*". Who sits: the current session's unstarred cards.
      Joined by name (no person key); namesakes read by hand are in MI_NAMESAKE.
  MN  the Legislative Reference Library: "Current Legislators" (who sits) and each member's record, one block per
      Legislative Session with body, district and term of office (sessions after the current year skipped).
  TX  who sits: house.texas.gov/members and senate.texas.gov/members.php; service: the Legislative Reference Library's
      member search for the current Legislature (n convenes in 2n+1847), every stint per chamber.

A reader returns, per seat, one page dict, or a LIST of them for a multi-member district (one per member there now);
the verdict code then takes the member whose name carries our surname.

Verdicts, per proposal span (the TN rules, in years):
  OK             its known start falls inside a range of the same chamber: [Nov 1 of the year before the first year,
                 Dec 31 of the last year] (an appointment or an election-day start shows in the next year's record)
  OK-EXACT       (UT) its start is the very date the legislature gives as the member's service start
  UNKNOWN        its start is unknown (nothing to check)
  OUTSIDE        its known start falls inside no range of that chamber   -> the date is wrong
  WRONG-CHAMBER  the page lists no service at all in that chamber        -> the span is wrong
and per person: OFF-ROSTER (the page for our seat names someone else), and INCOMPLETE (the page's earliest service in a
chamber starts before anything we hold for it; informational: we understate, never overstate).
Bill-history task 2.2 (2026-12-05), after legislative-service-check-tn.py; batch 2 added MO, OH, PA, SC, TX;
batch 3 added MD, ME, MI, MN (and MA).

usage: python3 scripts/legislative-service-check-years.py <KY|MA|MD|ME|MI|MN|MO|MS|OH|PA|SC|TX|UT> <proposal.json> <cache dir> <out check.json>"""
import datetime, urllib.parse, html, json, os, re, subprocess, sys, time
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

MD_MONTHS = r'(?:January|February|March|April|May|June|July|August|September|October|November|December)'

def pages_md(prop):
    # Who sits now: the General Assembly's member lists (mgaleg.maryland.gov/mgawebsite/Members/Index/house and
    # /senate), one card per member with "District N" (a lettered subdistrict "1A" or "11B" has one or two delegates; three share a plain-number
    # district). On 2026-12-05 these list the members serving now (the 2023-2027 term), not the members-elect of
    # 2026-11-03 (who take office on 2027-01-13): every sitting member in the proposal is on them, in our seat, and
    # mid-term appointees of 2025-2026 are there (Harlan, since 2026-08-03; Coley, Moreno, Odom, since 2026-01-13).
    # Service: each member's page (Members/Details/<code>), the "Tenure" paragraph, which is prose:
    #   "First elected to the Maryland House of Delegates in 2018. Member of the House since January 9, 2019."
    #   "Member of the Maryland Senate since January 24, 2025. Member of the Maryland House of Delegates, 2019-2025."
    # Each sentence is read for one chamber: "Senate" -> upper; "House"/"Delegates" -> lower; both -> not read (NOTE);
    # neither ("Member since 2015.", "Sworn in October 21, 2013.") -> the chamber of the sentence before it (NOTE),
    # or for a first sentence the chamber the member sits in now (NOTE). In a sentence, month-day dates are cut to their
    # year, then: "Y1-Y2" / "Y1 to Y2" -> a closed range; "since|from|beginning Y" -> service open from Y; "appointed|
    # sworn ... Y" -> open from Y; "elected ... Y" -> open from Y+1 (MD has no special elections; a member elected in
    # November serves from January). A sentence about an office (President, Speaker, ...) is not read (NOTE). An open
    # start that falls inside a closed range of its chamber is part of that range; the rest give one range
    # [earliest open start, NOW] in the chamber the member sits in now. An open start in the OTHER chamber is a NOTE
    # and is not used (fail closed). Every sentence read, and every page that yields nothing, is printed.
    fold_ = lambda s: re.sub(r'\s+', ' ', html.unescape(s)).strip()
    lists = {}
    for ch, body, n in (('lower', 'house', 141), ('upper', 'senate', 47)):
        f = f'{cache}/mga-{body}.html'; fetch(f'https://mgaleg.maryland.gov/mgawebsite/Members/Index/{body}', f, 100000, 1.5)
        rows = re.findall(r'<a href="/mgawebsite/Members/Details/([^"]+)">([^<]+)</a>\s*<br />\s*District (\w+)', open(f, errors='ignore').read())
        uniq = {}
        for code, nm, d in rows: uniq[code] = (fold_(nm), d)   # leaders' cards appear twice
        if len(uniq) != n: sys.exit(f'MD {body} list: {len(uniq)} members, expected {n}; refusing to judge')
        lists[ch] = uniq
    def tenure(code):
        url = f'https://mgaleg.maryland.gov/mgawebsite/Members/Details/{code}'
        f = f'{cache}/mga-m-{code}.html'; fetch(url, f, 40000, 1.1)
        t = text(f)
        if 'Members - ' not in t: sys.exit(f'MD {code}: not a member page; refusing to judge')
        m = re.search(r' Tenure (.*?) (?:Current Assignments|Past (?:House|Senate) Service|Public Service|Memberships|Awards|Biographical Information|Last Updated)', t)
        return url, (m.group(1).strip() if m else None)
    parsed = {'sentences': 0, 'empty': 0}
    def read(code, name, ch_now, ten):
        if not ten:
            notes.append(f'MD {ch_now} {name} ({code}): no Tenure paragraph'); parsed['empty'] += 1; return {}
        closed, opens = {}, {}
        prev = None
        for s in [x.strip() for x in re.split(r'(?<=[a-z0-9])\.\s+|;\s*', ten) if x.strip()]:
            parsed['sentences'] += 1
            sen, hou = bool(re.search(r'Senate', s)), bool(re.search(r'House|Delegates', s))
            if re.search(r'\b(President|Speaker|Chair|Leader|Whip)\b', s):
                notes.append(f'MD {name}: office sentence not read: {s!r}'); print(f'  MD read {code}: {s!r} -> (office, skipped)'); continue
            if re.search(r'\b(Resigned|Retired)\b', s):  # an end of service: the closed range beside it holds it ('from' here is no start)
                notes.append(f'MD {name}: end-of-service sentence not read: {s!r}'); print(f'  MD read {code}: {s!r} -> (end of service, skipped)'); continue
            if sen and hou: notes.append(f'MD {name}: sentence names both chambers, not read: {s!r}'); print(f'  MD read {code}: {s!r} -> (both chambers, skipped)'); continue
            c = 'upper' if sen else 'lower' if hou else None
            if c is None:
                c = prev or ch_now
                notes.append(f'MD {name}: no chamber in {s!r}; read as {c} ({"the sentence before" if prev else "the seat now"})')
            prev = c
            y = re.sub(rf'\b{MD_MONTHS}\.?(?:\s+\d{{1,2}}\b)?,?\s*', '', s)            # 'January 9, 2019' -> '2019'
            got = []
            for a, b in re.findall(r'(\d{4})\s*(?:-|–|to)\s*(\d{4})', y):
                closed.setdefault(c, []).append([int(a), int(b)]); got.append(f'{c} {a}-{b}')
            y2 = re.sub(r'(\d{4})\s*(?:-|–|to)\s*(\d{4})', ' ', y)
            for kw, yr in re.findall(r'\b(since|from|beginning|[Aa]ppointed|[Ss]worn|[Ee]lected)\b[^.;]*?\b(\d{4})\b', y2):
                v = int(yr) + (1 if kw.lower() == 'elected' else 0)
                opens.setdefault(c, []).append(v); got.append(f'{c} open from {v} ({kw} {yr})')
            print(f'  MD read {code}: {s!r} -> {got or "nothing"}')
            if not got and re.search(r'\d{4}', y): notes.append(f'MD {name}: years not read in {s!r}')
        ranges = {c: [list(r) for r in rr] for c, rr in closed.items()}
        for c, vs in opens.items():
            # a start inside a closed range is that range's own start (Cardin: elected 2002, House 2003-2015); a start in
            # its LAST year carries it on ("House January 10, 2007 to January 14 2015 ... District 31B beginning January 14, 2015")
            free = [v for v in vs if not any(a <= v < b or a == v == b for a, b in closed.get(c, []))]
            if not free: continue
            if c != ch_now: notes.append(f'MD {name}: open service in {c} from {min(free)} on a {ch_now} seat; not used'); continue
            ranges.setdefault(c, []).append([min(free), NOW])
        for c in ranges:  # sort and merge overlapping or touching ranges
            out = []
            for a, b in sorted(ranges[c]):
                if out and a <= out[-1][1]: out[-1][1] = max(out[-1][1], b)
                else: out.append([a, b])
            ranges[c] = out
        if not ranges: notes.append(f'MD {ch_now} {name} ({code}): Tenure gave no ranges: {ten!r}'); parsed['empty'] += 1
        if ch_now not in ranges: notes.append(f'MD {ch_now} {name} ({code}): no service read in the chamber the member sits in now: {ten!r}')
        if any(len(r) > 1 for r in ranges.values()): notes.append(f'MD {ch_now} {name}: service with a gap {ranges} - read by hand')
        return ranges
    pages = {}
    for ch, dist in sorted(seats_of(prop)):
        mem = [(code, nm) for code, (nm, d) in lists[ch].items() if d == dist]
        if not mem:
            pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': None, 'raw': []}; notes.append(f'MD {ch} {dist}: no member on the list'); continue
        if ch == 'upper' and len(mem) != 1: sys.exit(f'MD Senate {dist}: {mem}; refusing to judge')
        if ch == 'lower' and len(mem) > (2 if re.search(r'[A-Z]$', dist) else 3): sys.exit(f'MD House {dist}: {mem} - too many; refusing to judge')
        if ch == 'lower' and not re.search(r'[A-Z]$', dist) and len(mem) != 3: notes.append(f'MD House {dist}: {len(mem)} delegates on the list (3 seats)')
        got = []
        for code, nm in mem:
            last, given, *suf = nm.split(', ') + ['']        # 'Smith, William C., Jr.' -> 'William C. Smith, Jr.'
            name = f'{given} {last}'.strip() + ''.join(f', {x}' for x in suf if x)
            url, ten = tenure(code)
            got.append({'name': name, 'ranges': read(code, name, ch, ten), 'url': url, 'raw': ten})
        pages[(ch, dist)] = got if ch == 'lower' else got[0]
    print(f'MD Tenure sentences read: {parsed["sentences"]}; pages with no ranges: {parsed["empty"]}')
    return pages

me_years = lambda n: (2 * n + 1761, 2 * n + 1762)  # Legislature n is sworn in in early December of 2n+1760 (133rd: Dec 3, 2026)

def pages_me(prop):
    # Who sits now. House: the Maine House member list for the 133rd Legislature
    # (legislature.maine.gov/house/house/MemberProfiles/List?legislature=133; sworn in Dec 3, 2026), one row per seat with
    # the member's profile id; tribal representatives sit at district 0. Senate: the 133rd senator index
    # (legislature.maine.gov/senate/senators/9536, "133rd Maine Senators") and each district's page
    # (legislature.maine.gov/DistrictN): "Sen. <name> (P-County)", "Senate District N".
    # Service: the "Legislative Service" block on each member's own page, as Legislature numbers per chamber.
    #   House profile (house/MemberProfiles/Details/<id>): "<strong>House:</strong> 130, 131, 132, 133" (and Senate: if any).
    #   Senate district page: "Legislative Service: Senate 133; House 132." (hand-written: every clause is printed).
    # Legislature n counts as years [2n+1761, 2n+1762] (a range opens Nov 1 of 2n+1760, before the December swearing-in),
    # the last year capped at max(NOW, first year): the 133rd alone is [2027, 2027], opening 2026-11-01.
    leg = (NOW - 1760) // 2  # Dec 2026 -> 133 (the check runs after the Dec 3 swearing-in)
    if NOW == 2026 and leg != 133: sys.exit('ME: legislature arithmetic broken')
    f = f'{cache}/me-house-list-{leg}.html'
    fetch(f'https://legislature.maine.gov/house/house/MemberProfiles/List?legislature={leg}', f, 300000, 1.5)
    t = open(f, errors='ignore').read()
    if f'{leg}rd Legislature' not in t and f'{leg}th Legislature' not in t: sys.exit(f'ME House list: not the {leg}th Legislature')
    rows = re.findall(r'<td data-order="[^"]*">\s*<a [^>]*href="/house/MemberProfiles/Details/(\d+)">\s*(.*?)\s*</a>(.*?)</td>\s*<td>.*?</td>\s*<td data-order="(\d+)">.*?</td>\s*<td>(.*?)</td>', t, re.S)
    house = {}
    for mid, nm, tag, d, res in rows:
        res = html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', res))).strip()
        if d == '0': d = re.sub(r'^the ', '', res)  # a tribal representative: keyed by the nation, as Open States names the seat
        house.setdefault(d, []).append((mid, html.unescape(nm).strip(), re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', tag)).strip()))
    if sorted(int(d) for d in house if d.isdigit() and 1 <= int(d) <= 151) != list(range(1, 152)) or any(len(house[str(d)]) != 1 for d in range(1, 152)):
        sys.exit(f'ME House list: {len(rows)} rows, not districts 1-151 once each; refusing to judge')
    odd = {d: v for d, v in house.items() if not (d.isdigit() and 1 <= int(d) <= 151)}
    notes.append(f'ME House list {leg}: {len(rows)} rows; rows outside districts 1-151 (tribal / other, not used): {odd}')
    f = f'{cache}/me-senate-index.html'; fetch('https://legislature.maine.gov/senate/senators/9536', f, 20000, 1.5)
    t = open(f, errors='ignore').read()
    if f'{leg}rd Maine Senators' not in t and f'{leg}th Maine Senators' not in t: sys.exit(f'ME Senate index: not the {leg}th Senate')
    def svc(raw, label):  # 'Senate 133; House 132' or 'House: 130, 131' -> {chamber: [legislature numbers]}
        out = {}
        for part in re.split(r'[;\n]|(?=\b(?:House|Senate)\b)', raw):
            part = part.strip(' .;,:')
            if not part: continue
            m = re.fullmatch(r'(House|Senate)\s*:?\s*((?:\d{3}(?:st|nd|rd|th)?(?:\s*(?:-|–|to)\s*\d{3}(?:st|nd|rd|th)?)?\s*(?:,|and|&)?\s*)+)', part, re.I)
            if not m: notes.append(f'ME {label}: service clause not read: {part!r}'); continue
            c = 'upper' if m.group(1).lower() == 'senate' else 'lower'
            for a, b in re.findall(r'(\d{3})(?:st|nd|rd|th)?(?:\s*(?:-|–|to)\s*(\d{3}))?', m.group(2)):
                out.setdefault(c, set()).update(range(int(a), int(b or a) + 1))
        return out
    def ranges_of(legs):
        ranges = {}
        for c, ns in legs.items():
            for n in sorted(ns):
                a, b = me_years(n); b = min(b, max(NOW, a))
                r = ranges.setdefault(c, [])
                if r and r[-1][1] >= a - 1: r[-1][1] = max(r[-1][1], b)
                else: r.append([a, b])
        return ranges
    pages = {}
    for ch, dist in sorted(seats_of(prop)):
        if ch == 'lower':
            if len(house.get(dist, [])) != 1:
                pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': None, 'raw': house.get(dist)}
                notes.append(f'ME House {dist!r}: the {leg} list shows {house.get(dist) or "no member"}'); continue
            mid, nm, tag = house[dist][0]
            url = f'https://legislature.maine.gov/house/house/MemberProfiles/Details/{mid}'
            f = f'{cache}/me-house-{mid}.html'; fetch(url, f, 30000, 1.5)
            x = open(f, errors='ignore').read()
            pd = re.search(r'District:</strong>\s*House District (\d+)|District: House District (\d+)', text(f))
            if dist.isdigit() and (not pd or (pd.group(1) or pd.group(2)) != dist): notes.append(f'ME House {dist}: profile {mid} says district {pd and pd.groups()}; not used'); nm = None
            if f'{leg}th Legislature' not in x and f'{leg}rd Legislature' not in x: notes.append(f'ME House {dist}: profile {mid} does not carry the {leg}th Legislature')
            blk = re.search(r'Legislative Service</h5>(.*?)</div>\s*</div>', x, re.S)
            lines = [html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', p))).strip() for p in re.findall(r'<p class="mb-2">(.*?)</p>', blk.group(1), re.S)] if blk else []
            raw = '; '.join(lines)
            if not lines: notes.append(f'ME House {dist} {nm}: no Legislative Service lines on {url}')
        else:
            url = f'https://legislature.maine.gov/District{dist}'
            f = f'{cache}/me-senate-district-{dist}.html'; fetch(url, f, 20000, 1.5)
            s = text(f)
            h1 = re.findall(r'<h1>(.*?)</h1>', open(f, errors='ignore').read(), re.S)
            m = re.search(r'Sen\. ([^()<>|]+?) \((?:D|R|I|U)\s*-\s*[A-Za-z ]+\) Senate District (\d+)',
                          ' '.join(html.unescape(re.sub(r'<[^>]+>', ' ', x)) for x in h1) + ' ' + s[s.find('Document Search'):])
            if not m or m.group(2) != dist:
                pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': url, 'raw': s[s.find('Document Search'):][:200]}
                notes.append(f'ME Senate {dist}: page names no sitting senator for the district ({m and m.groups()})'); continue
            nm = m.group(1)
            sv = re.search(r'Legislative Service\s*:\s*(.*?)(?:Committee Assignments|Maine Government Executive)', s)
            raw = sv.group(1).strip() if sv else ''
            if not sv: notes.append(f'ME Senate {dist} {nm}: no Legislative Service line')
        legs = svc(raw, f'{ch} {dist} {nm}') if raw else {}
        if legs and leg not in legs.get(ch, set()): notes.append(f'ME {ch} {dist} {nm}: service {raw!r} does not include the {leg}th in its own chamber')
        ranges = ranges_of(legs)
        if any(len(r) > 1 for r in ranges.values()): notes.append(f'ME {ch} {dist} {nm}: service with a gap {ranges} - read by hand')
        pages[(ch, dist)] = {'name': nm, 'ranges': ranges, 'url': url, 'raw': raw}
    return pages

FIRST_MI = 1989  # the earliest session list legislature.mi.gov/Legislature/Legislators serves (1989-1990)

# Sessions whose same-name card is another person, read by hand (2026-12-05) from the member's own Michigan Manual
# 2025-2026 biography (www.legislature.mi.gov/Home/GetObject?objectName=2025-mm-pNNNN-pNNNN), key (seat chamber, seat
# district, card chamber, session first year). Found by the "years served with a break" NOTE.
_CHERRY = 'a namesake: the Manual 2025-2026 p. 155 says John Cherry was born May 1985, "House of Representatives, Elected November 2018 and 2020; State Senate, Elected November 2022" (the 1989-2002 senator is John D. Cherry Jr.)'
_SCHUETTE = 'a namesake: the Manual 2025-2026 p. 279 says Bill G. Schuette was born July 1995, "House of Representatives, Elected November 2022 and 2024" (the 1995-2002 senator is his father)'
MI_NAMESAKE = {**{('upper', '27', 'upper', y): _CHERRY for y in range(1989, 2002, 2)},
               **{('lower', '95', 'upper', y): _SCHUETTE for y in range(1995, 2002, 2)}}

def pages_mi(prop):
    # Who sits now AND service history: the Michigan Legislature's member lists by two-year session
    # (www.legislature.mi.gov/Legislature/Legislators?session=Y-Y+1, Legislative Service Bureau), FIRST_MI to the current
    # session. Each list has a Senators and a Representatives section, one card per member who sat in that chamber in
    # that session; a member who left the chamber during the session is still listed, marked "*" ("no longer serving in
    # this chamber") and without a district. A member who changed chamber mid-session appears in both (Huizenga,
    # Wozniak 2021-2022). Who sits now: the one unstarred card for the seat in the current session's list (on
    # 2026-12-05 that is 2025-2026; the 2027-2028 members-elect are not listed until the session opens in January).
    # A session Y counts as years [Y, Y+1], capped at NOW. Identity across sessions: the same surname (last word, no
    # Jr./Sr./II/III) and a first given name where one starts the other, nicknames folded (Tom / Thomas); the site has no
    # person key. A session where two cards in one chamber fit is not used (a NOTE).
    import unicodedata
    SUF = {'jr', 'sr', 'ii', 'iii', 'iv'}
    NICK = {'tom': 'thomas', 'mike': 'michael', 'bob': 'robert', 'rob': 'robert', 'bill': 'william', 'jim': 'james',
            'joe': 'joseph', 'dave': 'david', 'ted': 'edward', 'ed': 'edward', 'dick': 'richard', 'rick': 'richard',
            'chuck': 'charles', 'larry': 'lawrence', 'jack': 'john', 'tony': 'anthony', 'steve': 'stephen',
            'doug': 'douglas', 'dan': 'daniel', 'matt': 'matthew', 'pat': 'patrick', 'sam': 'samuel', 'tim': 'timothy',
            'jeff': 'jeffrey', 'ken': 'kenneth', 'greg': 'gregory', 'phil': 'philip', 'brad': 'bradley', 'andy': 'andrew'}
    words = lambda s: [w for w in re.sub(r'[^a-z ]', ' ', unicodedata.normalize('NFKD', (s or '').lower().replace('-', ' ').replace("'", ''))
                                         .encode('ascii', 'ignore').decode()).split() if w not in SUF]
    def fits(a, b):  # same surname, and first given names where one starts the other (after folding nicknames)
        wa, wb = words(a), words(b)
        if len(wa) < 2 or len(wb) < 2 or wa[-1] != wb[-1] or len(wa[0]) < 2 or len(wb[0]) < 2: return False
        # the given name as written and with its nickname folded ("Sam" is "Samir" as well as "Samuel")
        return any(x.startswith(y) or y.startswith(x) for x in {wa[0], NICK.get(wa[0], wa[0])} for y in {wb[0], NICK.get(wb[0], wb[0])})
    cur_s = NOW if NOW % 2 else NOW - 1
    lists = {}
    for y in range(FIRST_MI, cur_s + 1, 2):
        sess = f'{y}-{y + 1}'
        f = f'{cache}/mi-legislators-{sess}.html'
        fetch(f'https://www.legislature.mi.gov/Legislature/Legislators?session={sess}', f, 300000, 1.5)
        t = open(f, errors='ignore').read()
        if f'<option value="{sess}" selected>' not in t: sys.exit(f'MI list {sess}: page is not the {sess} session list; refusing to judge')
        parts = re.split(r'<h2>(Senators|Representatives)</h2>', t)
        rows = []
        for i in range(1, len(parts), 2):
            ch = 'upper' if parts[i] == 'Senators' else 'lower'
            for card in re.split(r'<div style="padding-bottom: 10px;">', parts[i + 1])[1:]:
                nm = re.search(r'<span>\s*([^<]*?)\s*(<span>\*</span>\s*)?</span>', card, re.S)
                if not nm: sys.exit(f'MI list {sess}: a card without a name; refusing to judge')
                ds = re.findall(r'>\s*(Senate|House) District (\d+)\s*<', card)
                star = bool(nm.group(2))
                if ds and (ds[0][0] == 'Senate') != (ch == 'upper'): sys.exit(f'MI list {sess}: {nm.group(1)} in {parts[i]} with {ds}')
                if not star and len(ds) != 1: sys.exit(f'MI list {sess}: unstarred card {nm.group(1)!r} with districts {ds}; refusing to judge')
                rows.append((ch, html.unescape(re.sub(r'\s+', ' ', nm.group(1))), ds[0][1] if ds else None, star))
        nu = sum(1 for r in rows if r[0] == 'upper'); nl = sum(1 for r in rows if r[0] == 'lower')
        if nu < 38 or nl < 110: sys.exit(f'MI list {sess}: {nu} senators / {nl} representatives - not a full legislature; refusing to judge')
        lists[y] = rows
    pages = {}
    for ch, dist in sorted(seats_of(prop)):
        url = f'https://www.legislature.mi.gov/Legislature/Legislators?session={cur_s}-{cur_s + 1}'
        cur = [r for r in lists[cur_s] if r[0] == ch and r[2] == dist and not r[3]]
        if len(cur) != 1:
            pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': url, 'raw': [r[1] for r in cur]}
            notes.append(f'MI {ch} {dist}: the {cur_s}-{cur_s + 1} list shows {[r[1] for r in cur] or "no sitting member"}'); continue
        name = cur[0][1]; years = {}; raw = []
        for y, rows in lists.items():
            for c in ('upper', 'lower'):
                hits = [r for r in rows if r[0] == c and fits(name, r[1])]
                if (ch, dist, c, y) in MI_NAMESAKE:
                    notes.append(f'MI {ch} {dist} {name}: {y}-{y + 1} {c} card(s) {[h[1] for h in hits]} not joined - {MI_NAMESAKE[(ch, dist, c, y)]}'); continue
                if len(hits) > 1: notes.append(f'MI {y}-{y + 1} {c}: {name!r} fits {[h[1] for h in hits]}; session not used for that chamber'); continue
                if hits:
                    years.setdefault(c, set()).update(range(y, min(y + 1, NOW) + 1))
                    h = hits[0]; raw.append(f'{y}-{y + 1} {"Senate" if c == "upper" else "House"} {h[2] or "*"} {h[1]}')
                    if words(h[1])[0] != words(name)[0]: notes.append(f'MI {ch} {dist} {name}: joined by name to {y}-{y + 1} {c} card {h[1]!r}')
        ranges = {}
        for c, ys in years.items():
            for y in sorted(ys):
                r = ranges.setdefault(c, [])
                if r and r[-1][1] == y - 1: r[-1][1] = y
                else: r.append([y, y])
        if cur_s not in {int(x[:4]) for x in raw if (x.split()[1] == 'Senate') == (ch == 'upper')}: notes.append(f'MI {ch} {dist} {name}: own card not matched by the name matcher')
        if any(len(r) > 1 for r in ranges.values()): notes.append(f'MI {ch} {dist} {name}: service with a gap {ranges} - read by hand')
        allys = sorted(set().union(*years.values())) if years else []
        if allys and allys[-1] - allys[0] + 1 != len(allys):
            notes.append(f'MI {ch} {dist} {name}: years served with a break {ranges} {raw} - a returning member or a namesake; read by hand')
        if any(a == FIRST_MI for rr in ranges.values() for a, _ in rr): notes.append(f'MI {ch} {dist} {name}: service reaches {FIRST_MI}, the first list held; earlier years not read')
        pages[(ch, dist)] = {'name': name, 'ranges': ranges, 'url': url + f' (seat) and ?session={FIRST_MI}-{FIRST_MI + 1}..{cur_s}-{cur_s + 1} (service)', 'raw': raw}
    return pages

def pages_mn(prop):
    # Who sits now: the Minnesota Legislative Reference Library's "Current Legislators" (www.lrl.mn.gov/legdb/current.aspx,
    # one card per seat, with the member's LRL id). On 2026-12-05 it still lists the 94th Legislature (2025-2026), while
    # the member records already carry a "95th Legislative Session (2027-2028)" block for those re-elected; so every
    # seat is also required to hold, on the member's own record, a 94th-session block for that body and district, and
    # is cross-checked with the chambers' own current lists: house.mn.gov/members/list ("House Member Information
    # 2025 - 2026"; members-elect are a separate tab) and www.senate.mn/api/members (the data the senate.mn member page
    # loads; www.senate.mn/api/ls answers {"ls":"94"}). Any difference is a NOTE.
    # Service: the member's LRL record (www.lrl.mn.gov/legdb/fulldetail?id=N), one block per Legislative Session served,
    # "NNth Legislative Session (Y1-Y2)" with Body, District, Elected and "Term of Office: m/d/Y to m/d/Y". A block counts
    # as the years [max(Y1, term start year), min(Y2, term end year, NOW)] in its body; a session that starts after NOW
    # (the 95th, members-elect) is not served yet and is skipped. The record's summary line ("House 2019-2022 (District
    # 44B); House 2023-Present (District 45B)") is kept as raw and checked against the blocks: a disagreement is a NOTE.
    leg = (NOW - 1837) // 2  # session n convenes in January of 2n + 1837: 94th = 2025-2026
    f = f'{cache}/mn-lrl-current.html'; fetch('https://www.lrl.mn.gov/legdb/current.aspx', f, 500000, 1.5)
    cards = re.findall(r"href='/legdb/fulldetail\?id=(\d+)'><b>(Rep|Sen)\. ([^<]+)</b></a>\s*</h5>\s*<span[^>]*>District: (\w+)</span>", open(f, errors='ignore').read())
    lrl = {}
    for mid, r, n, d in cards: lrl.setdefault(('lower' if r == 'Rep' else 'upper', d.lstrip('0')), set()).add((mid, html.unescape(n).strip()))
    nh = sum(1 for k in lrl if k[0] == 'lower'); ns = sum(1 for k in lrl if k[0] == 'upper')
    if nh < 130 or ns < 65: sys.exit(f'MN LRL current: {nh} House / {ns} Senate seats - not a full legislature; refusing to judge')
    # the chambers' own current lists
    f = f'{cache}/mn-house-list.html'; fetch('https://www.house.mn.gov/members/list', f, 300000, 1.5)
    if 'House Member Information 2025 - 2026' not in text(f): sys.exit('MN house.mn.gov/members/list: not the 2025 - 2026 list; refusing to judge')
    hx = open(f, errors='ignore').read()  # the page also holds a "Members-Elect" tab (id="Elect"): read the "Alpha" tab only
    a0, a1 = hx.find('id="Alpha" role="tabpanel"'), hx.find('id="District" role="tabpanel"')
    if a0 < 0 or a1 < a0: sys.exit('MN house.mn.gov/members/list: no Alpha tab; refusing to judge')
    hs = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' | ', hx[a0:a1])))
    house = {}
    for n, d in re.findall(r"\| ([^|()]{2,60}?) \((\d{1,2}[AB]), [A-Z]{1,4}\)", hs): house.setdefault(d.lstrip('0'), []).append(n.strip())
    f = f'{cache}/mn-senate-api-members.json'; fetch('https://www.senate.mn/api/members', f, 15000, 1.5)
    sm = json.load(open(f))['members']
    f2 = f'{cache}/mn-senate-api-ls.json'; fetch('https://www.senate.mn/api/ls', f2, 5, 1.5)
    if json.load(open(f2)).get('ls') != str(leg): sys.exit(f'MN senate.mn/api/ls: not the {leg}th session; refusing to judge')
    senate = {}
    for x in sm: senate.setdefault(str(int(x['dist'])), []).append(x['preferred_full_name'])
    if len(house) < 130 or len(senate) < 65: sys.exit(f'MN chamber lists: {len(house)} House / {len(senate)} Senate seats; refusing to judge')
    sur = lambda n: ([w for w in re.sub(r'[^a-z ]', ' ', (n or '').lower().replace('-', ' ')).split() if w not in ('jr', 'sr', 'ii', 'iii', 'iv')] or [''])[-1]
    for k in sorted(set(lrl) | {('lower', d) for d in house} | {('upper', d) for d in senate}):
        a = sorted(n for _, n in lrl.get(k, [])); b = sorted((house if k[0] == 'lower' else senate).get(k[1], []))
        if len(a) != 1 or len(b) != 1 or sur(a[0]) != sur(b[0]): notes.append(f'MN {k[0]} {k[1]}: LRL current names {a}, the chamber list names {b} - read by hand')
    pages = {}
    for ch, dist in sorted(seats_of(prop)):
        cur = sorted(lrl.get((ch, dist), []))
        if len(cur) != 1:
            pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': 'https://www.lrl.mn.gov/legdb/current.aspx', 'raw': cur}
            notes.append(f'MN {ch} {dist}: LRL current shows {cur or "no member"}'); continue
        mid, name = cur[0]
        url = f'https://www.lrl.mn.gov/legdb/fulldetail?id={mid}'
        mf = f'{cache}/mn-lrl-{mid}.html'; fetch(url, mf, 60000, 1.2)
        x = open(mf, errors='ignore').read()
        if f'id={mid}' not in x or sur(name) not in text(mf).lower(): sys.exit(f'MN {url}: not the record of {name}; refusing to judge')
        summ = re.search(r'Label_service">(.*?)</span>', x, re.S)
        summ = re.sub(r'\s+', ' ', html.unescape(summ.group(1))).strip() if summ else None
        blocks = re.split(r'<h3[^>]*>\s*(?=\d+\w\w Legislative Session \()', x)[1:]
        ranges, raw, seen = {}, [], False
        for b in blocks:
            hm = re.match(r'(\d+)\w\w Legislative Session \((\d{4})-(\d{4})\)', b)
            lab = lambda k: (lambda m: re.sub(r'\s+', ' ', html.unescape(m.group(1))).strip() if m else '')(re.search(rf'_{k}">([^<]*)<', b))
            body, bd, term, el = lab('Label_body'), lab('Labeldist').lstrip('0'), lab('Labelterm'), lab('Label_elected')
            if not hm: notes.append(f'MN {name}: session block not read: {b[:80]!r}'); continue
            s, y1, y2 = int(hm.group(1)), int(hm.group(2)), int(hm.group(3))
            raw.append(f'{s} ({y1}-{y2}) {body} {bd} term {term!r} elected {el!r}')
            if s == leg and body == ('Senate' if ch == 'upper' else 'House') and bd == dist: seen = True
            if y1 > NOW: continue  # the 95th session: members-elect, not served yet
            c = {'House': 'lower', 'Senate': 'upper'}.get(body)
            if not c: notes.append(f'MN {name}: session {s} body {body!r} not read'); continue
            tm = re.fullmatch(r'\d{1,2}/\d{1,2}/(\d{4}) to \d{1,2}/\d{1,2}/(\d{4})', term)
            if tm: a, z = max(y1, int(tm.group(1))), min(y2, int(tm.group(2)), NOW)
            else:
                a, z = y1, min(y2, NOW); notes.append(f'MN {name}: session {s} ({y1}-{y2}) {body}: term {term!r} not read; session years used')
            if a > z: notes.append(f'MN {name}: session {s} {body} term {term!r} gives no year inside {y1}-{y2}; not used'); continue
            r = ranges.setdefault(c, [])
            r.append([a, z])
        for c in ranges:
            m = []
            for a, z in sorted(ranges[c]):
                if m and a <= m[-1][1] + 1: m[-1][1] = max(m[-1][1], z)
                else: m.append([a, z])
            ranges[c] = m
        if not seen: notes.append(f'MN {ch} {dist} {name}: the LRL record has no {leg}th-session block for this seat - not confirmed sitting; not judged'); name = None
        # the summary line, as a cross-check
        sr = {}
        for body, a, z in re.findall(r'(House|Senate)\s+(\d{4})\s*-\s*(\d{2,4}|Present)', summ or ''):  # 'House 1991-92'
            if int(a) > NOW: continue  # 'Senate 2027-Present': elected in 2026, not served yet
            sr.setdefault('lower' if body == 'House' else 'upper', []).append([int(a), year2(a, z)])
        if {c: min(a for a, _ in v) for c, v in sr.items()} != {c: min(a for a, _ in v) for c, v in ranges.items()}:
            notes.append(f'MN {ch} {dist} {cur[0][1]}: summary line {summ!r} and session blocks {ranges} disagree on a first year - read by hand')
        if any(len(r) > 1 for r in ranges.values()): notes.append(f'MN {ch} {dist} {cur[0][1]}: service with a gap {ranges} - read by hand')
        pages[(ch, dist)] = {'name': name, 'ranges': ranges, 'url': url, 'raw': {'summary': summ, 'sessions': raw}}
    return pages

FIRST_MA = 178  # the earliest General Court the Legislature's API lists members for (1993-94); GC 177 and earlier answer "Could not locate"
ma_years = lambda g: (2 * g + 1637, 2 * g + 1638)  # GC 194 = 2025-26

def pages_ma(prop):
    # Who sits now: the Massachusetts Legislature's current member lists (malegislature.gov/Legislators/Members/House
    # and /Senate, "The 194th General Court"; a vacant seat is a row "Vacant"). Each row carries the member code, first
    # and last name and the district, written as the proposal writes it ("7th Hampden", "Third Middlesex").
    # Service: the Legislature's public API (malegislature.gov/api, swagger at /api/swagger/v1/swagger.json):
    # GeneralCourts/{g}/LegislativeMembers lists every member code that sat in General Court g (FIRST_MA..current,
    # members who left mid-term included), and GeneralCourts/{g}/LegislativeMembers/{code} gives that member's Name and
    # Branch in g. A code is mostly per chamber (Senate codes end in 0, House codes in 1-3: Dylan Fernandes is DAF1 in the
    # House, DAF0 in the Senate), but not always (WNB1, William Brownsberger, is House in GC 185-186 and Senate in GC 187),
    # so a run whose two ends differ in Branch is read court by court. A code is reused for a later member with the same
    # initials (JMM1 is Joan Menard to GC 181, James Murphy from GC 182; AMS2 is two Alyson Sullivans), so every run of
    # consecutive courts under a code is checked by name at its first and last court, and a run whose first court names
    # someone else is searched (bisection) for the court our member takes the code over. A member whose name changed gets
    # a new code (Brandy Fluker Oakley BFO1 -> Brandy Fluker-Reid BFR1): codes of the same chamber with the same first
    # initial whose last court is the court before (or the same as) our code's first are checked by name too.
    # Name test: our first name (or its nickname) starts a given name of the record, and our surname is the record's
    # surname - or, for our own code and a same-chamber code that ends where ours starts, one word of our surname
    # appears in the record ("Susannah M. Whipps Lee", "Alyson M. Sullivan" for Sullivan-Almeida).
    # Service in the other chamber: every code of the other chamber with the same first and last initial, strict name test.
    # A General Court counts as both its years for its chamber (a mid-term arrival shows from the GC's first year, as for
    # OH). Before 1993 the API has nothing: for a member already sitting in GC 178 the profile biography
    # (Legislators/Profile/{code}/Biography) is read: its "Education & Public Service" list carries lines like
    # "Mass. House 1991 - Present", "Mass. House (1991-'94)"; a line naming the chamber of a range that starts in 1993
    # with an earlier first year moves that start back. Every such line is printed.
    import unicodedata
    fl = lambda x: re.sub(r'[^a-z ]', ' ', unicodedata.normalize('NFKD', (x or '').lower().replace('-', ' ').replace("'", '')).encode('ascii', 'ignore').decode()).split()
    SUF = {'jr', 'sr', 'ii', 'iii', 'iv'}
    NICK = {'mike': 'michael', 'bill': 'william', 'bob': 'robert', 'jim': 'james', 'joe': 'joseph', 'tom': 'thomas',
            'dan': 'daniel', 'ken': 'kenneth', 'chris': 'christopher', 'ted': 'edward', 'ed': 'edward', 'jack': 'john',
            'tony': 'antonio', 'steve': 'steven', 'dave': 'david', 'pat': 'patrick', 'kate': 'kathleen', 'liz': 'elizabeth',
            'sal': 'salvatore', 'nick': 'nicholas', 'rob': 'robert', 'tim': 'timothy', 'jon': 'jonathan', 'matt': 'matthew'}
    # who sits now
    sitting = {}
    for ch, body, n in (('lower', 'House', 160), ('upper', 'Senate', 40)):
        f = f'{cache}/ma-members-{body.lower()}.html'; fetch(f'https://malegislature.gov/Legislators/Members/{body}', f, 100000, 1.5)
        t = open(f, errors='ignore').read()
        if 'The 194th General Court' not in t and f'The {(NOW - 1637) // 2}th General Court' not in t: sys.exit(f'MA {body} list: not the current General Court; refusing to judge')
        rows = 0
        for tr in re.findall(r'<tr>(.*?)</tr>', t, re.S):
            tds = [html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', x))).strip() for x in re.findall(r'<td[^>]*>(.*?)</td>', tr, re.S)]
            if len(tds) < 5: continue
            rows += 1
            if tds[2] == 'Vacant': sitting.setdefault((ch, tds[3]), []).append(None); continue
            code = re.search(r'href="/Legislators/Profile/([^"/]+)"', tr)
            if not code: sys.exit(f'MA {body} list: a member row without a profile link: {tds[:5]}')
            sitting.setdefault((ch, tds[4]), []).append((urllib.parse.unquote(code.group(1)), tds[2], tds[3]))
        if rows != n: sys.exit(f'MA {body} list: {rows} rows, expected {n}; refusing to judge')
    vac = sorted(k for k, v in sitting.items() if v == [None])
    notes.append(f'MA vacant seats on the current member lists: {vac}')
    # service: member codes per General Court
    cur_g = (NOW - 1637) // 2
    L = {}
    for g in range(FIRST_MA, cur_g + 1):
        f = f'{cache}/ma-api-members-{g}.json'
        fetch(f'https://malegislature.gov/api/GeneralCourts/{g}/LegislativeMembers', f, 15000, 1)
        rows = json.load(open(f))
        if len(rows) < 200 or any(r['GeneralCourtNumber'] != g for r in rows): sys.exit(f'MA GC {g}: {len(rows)} members, or another court - not a full legislature; refusing to judge')
        L[g] = {r['MemberCode'] for r in rows}
    allc = {x for x in set().union(*L.values()) if re.fullmatch(r'[A-Za-z0-9_ ]+', x)}  # 'A&F7' (GC 182) is no member: its record is an error page
    notes.append(f'MA API codes not of the member shape, not used: {sorted(set().union(*L.values()) - allc)}')
    det = {}
    site_name = {c[0]: f'{c[1]} {c[2]}' for v in sitting.values() for c in v if c}
    def detail(code, g):
        if g == cur_g and code in site_name:  # the current court: the member list names the holder (the API record is ~1.7 MB)
            return (site_name[code], 'upper' if any(c and c[0] == code for (ch_, _), v in sitting.items() if ch_ == 'upper' for c in v) else 'lower')
        if (code, g) not in det:
            f = f'{cache}/ma-api-{g}-{code.replace(" ", "+")}.json'
            url = f'https://malegislature.gov/api/GeneralCourts/{g}/LegislativeMembers/{urllib.parse.quote(code)}'
            if not (os.path.exists(f) and os.path.getsize(f) >= 150):
                subprocess.run(['curl', '-sL', '--compressed', '-A', UA, '-H', 'Accept: application/json', '-o', f, url], check=True); time.sleep(1)
            if os.path.getsize(f) < 150: sys.exit(f'{url}: {os.path.getsize(f)} bytes ({open(f, errors="ignore").read()[:80]!r}) - refusing to judge')
            x = json.load(open(f))
            if x.get('MemberCode') != code or x.get('GeneralCourtNumber') != g: sys.exit(f'MA detail {code} GC {g}: wrong record {x.get("MemberCode")} {x.get("GeneralCourtNumber")}')
            det[(code, g)] = (x['Name'], {'House': 'lower', 'Senate': 'upper'}.get(x['Branch']))
        return det[(code, g)]
    def fits(name, first, last, loose=False):
        lw = [w for w in fl(last) if w not in SUF]
        nw = [w for w in fl(name) if w not in SUF]
        gv = [w for w in nw[:-len(lw)] if len(w) > 1] if lw and nw[-len(lw):] == lw else None
        if gv is None and loose and lw and any(w in nw[1:] for w in lw if len(w) > 2):
            gv = [w for w in nw if len(w) > 1 and w not in lw]
        if not gv: return False
        f0 = NICK.get(fl(first)[0], fl(first)[0]) if fl(first) else ''
        return any(NICK.get(w, w).startswith(f0) or f0.startswith(NICK.get(w, w)) for w in gv)
    def runs(code):
        gs = sorted(g for g in L if code in L[g]); out = []
        for g in gs:
            if out and out[-1][1] == g - 1: out[-1][1] = g
            else: out.append([g, g])
        return out
    def courts_of(code, first, last, tag, loose=False):
        """courts (g, chamber) in which `code` was held by our member, checked by name at each run's ends"""
        got = []
        ok = lambda n: fits(n, first, last, loose)
        for a, b in runs(code):
            na, ca = detail(code, a)
            if not ok(na):
                nb, cb = detail(code, b)
                if not ok(nb): continue  # someone else's run
                lo_, hi_ = a, b  # na is someone else, nb is ours: find the first court that is ours
                while hi_ - lo_ > 1:
                    m = (lo_ + hi_) // 2
                    if ok(detail(code, m)[0]): hi_ = m
                    else: lo_ = m
                notes.append(f'MA {tag}: code {code} held by {na!r} from GC {a}, by our member ({nb!r}) from GC {hi_}')
                a = hi_
            na, ca = detail(code, a); nb, cb = detail(code, b)
            if not ok(nb):
                notes.append(f'MA {tag}: code {code} GC {a}-{b} starts with {na!r} but ends with {nb!r}; run not used - read by hand'); continue
            if ca is None or cb is None: notes.append(f'MA {tag}: code {code} GC {a}-{b} branch {ca} -> {cb}; run not used'); continue
            if ca != cb:  # the code changed chamber inside the run: read every court of it
                per = [(g, detail(code, g)) for g in range(a, b + 1)]
                if not all(ok(n) and c for _, (n, c) in per): notes.append(f'MA {tag}: code {code} GC {a}-{b} changes chamber and a court in it names someone else; run not used'); continue
                notes.append(f'MA {tag}: code {code} changes chamber inside GC {a}-{b}: {[(g, c) for g, (n, c) in per]}')
                for g, (n, c) in per: got.append((g, g, c, code, n))
                continue
            got.append((a, b, ca, code, na))
        return got
    pages = {}
    for ch, dist in sorted(seats_of(prop)):
        cur = sitting.get((ch, dist), [])
        body = 'House' if ch == 'lower' else 'Senate'
        if len(cur) != 1 or cur[0] is None:
            pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': f'https://malegislature.gov/Legislators/Members/{body}', 'raw': cur}
            notes.append(f'MA {ch} {dist}: current list shows {cur or "no row"}'); continue
        code, first, last = cur[0]
        tag = f'{ch} {dist} {first} {last}'
        api = [x for x in L[cur_g] if x.upper() == code.upper()]  # the member list writes some codes in lower case ('jml0')
        if len(api) != 1: notes.append(f'MA {tag}: code {code} not in the GC {cur_g} API list')
        else:
            if api[0] != code: site_name[api[0]] = site_name[code]; notes.append(f'MA {tag}: member list code {code!r} is {api[0]!r} in the API')
            code = api[0]
        got = courts_of(code, first, last, tag, loose=True)
        if not got or max(b for _, b, *_ in got) != cur_g: notes.append(f'MA {tag}: own code {code} not matched by name in GC {cur_g} (runs {runs(code)})')
        own_first = min((a for a, *_ in got), default=cur_g)
        same = sorted(x for x in allc if x != code and len(x) >= 3 and x[0].upper() == code[0].upper() and ((x[-1] == '0') == (code[-1] == '0'))
                      and max(g for g in L if x in L[g]) in (own_first - 1, own_first))
        for x in same:
            o = courts_of(x, first, last, tag, loose=True)
            if o: notes.append(f'MA {tag}: same-chamber code {x} (ends where {code} starts) matched by name: {[(a, b, c, n) for a, b, c, _, n in o]}')
            got += o
        if any(c != ch for _, _, c, _, _ in got): notes.append(f'MA {tag}: own code {code} has a run in the other chamber {got}')
        other_house = code[-1:] in '0' or not code[-1:].isdigit()  # our code is a Senate code: look in the House codes, and the reverse
        cand = sorted(x for x in allc if x != code and len(x) >= 3 and x[0].upper() == code[0].upper() and x[2].upper() == code[2].upper()
                      and (not x[-1].isdigit() or ((x[-1] != '0') == other_house)))
        for x in cand:
            o = courts_of(x, first, last, tag)
            if o: notes.append(f'MA {tag}: other code {x} matched by name: {[(a, b, c, n) for a, b, c, _, n in o]}')
            got += o
        years = {}
        for a, b, c, _, _ in got:
            for g in range(a, b + 1): years.setdefault(c, set()).update(ma_years(g))
        ranges = {}
        for c, ys in years.items():
            for y in sorted(ys):
                r = ranges.setdefault(c, [])
                if r and r[-1][1] == y - 1: r[-1][1] = y
                else: r.append([y, y])
        raw = [f'GC{a}-{b} {c} {x} {n!r}' for a, b, c, x, n in sorted(got)]
        if any(len(r) > 1 for r in ranges.values()): notes.append(f'MA {tag}: service with a gap {ranges} - read by hand')
        if any(a == FIRST_MA for a, *_ in got):
            # sat in the earliest court held: read the profile biography for an earlier start
            bf = f'{cache}/ma-bio-{code.replace(" ", "+")}.html'
            burl = f'https://malegislature.gov/Legislators/Profile/{urllib.parse.quote(code)}/Biography'
            fetch(burl, bf, 50000, 1.5)
            bt = text(bf)
            if last.split()[-1] not in bt: sys.exit(f'MA {tag}: biography page does not name the member')
            bh = open(bf, errors='ignore').read()
            sec = re.search(r'<h3>Education &(?:amp;)? Public Service</h3>(.*?)</ul>', bh, re.S)
            items = [html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', x))).strip() for x in re.findall(r'<li[^>]*>(.*?)</li>', sec.group(1), re.S)] if sec else []
            sents = [x for x in items if re.search(r'House|Senate|Representative|Senator|General Court', x)]
            if not sec: notes.append(f'MA {tag}: biography has no "Education & Public Service" list')
            hit = False
            for x in sents:
                m = re.fullmatch(r"(?:Mass\.?|Massachusetts)?\s*(?:State\s+)?(House|Senate)(?: of Representatives)?,?\s*\(?\s*(\d{4})\s*-\s*('?\d{2}|\d{4}|[Pp]resent)\s*\)?\.?", x)
                print(f'  MA bio line: {first} {last}: {x!r} -> {m.groups() if m else "not read"}')
                if not m: notes.append(f'MA {tag}: biography line not read: {x!r}'); continue
                c = 'upper' if m.group(1) == 'Senate' else 'lower'; y0 = int(m.group(2))  # "House 1991 - Present": served from 1991
                r = ranges.get(c)
                if r and r[0][0] == ma_years(FIRST_MA)[0] and y0 < r[0][0]:
                    r[0][0] = y0; hit = True; notes.append(f'MA {tag}: {c} start moved to {y0} from the biography line {x!r}')
            if not hit: notes.append(f'MA {tag}: sat in GC {FIRST_MA} (the earliest held, {ma_years(FIRST_MA)[0]}); biography gave no earlier start ({len(sents)} line(s) read) - a span starting before {ma_years(FIRST_MA)[0]} reads OUTSIDE wrongly')
            raw.append({'biography': burl, 'lines': sents})
        pages[(ch, dist)] = {'name': f'{first} {last}', 'ranges': ranges,
                             'url': f'https://malegislature.gov/Legislators/Profile/{urllib.parse.quote(code)} ; api/GeneralCourts/{{{FIRST_MA}..{cur_g}}}/LegislativeMembers', 'raw': raw}
    return pages

READER = {'KY': (pages_ky, 'the Kentucky General Assembly member profiles (legislature.ky.gov, "Service" line)'),
          'MS': (pages_ms, 'the Mississippi Legislature member gallery for the 2026 session (www.legislature.ms.gov/member) and member files (billstatus.ls.state.ms.us/members, LEG_EXP)'),
          'UT': (pages_ut, f'the Utah Legislature member list (le.utah.gov/data/legislators.json, "serviceStart") and rosters by year (le.utah.gov/asp/roster/roster.asp, {FIRST_UT} to {NOW})'),
          'MO': (pages_mo, f'the Missouri House rosters by session year (house.mo.gov/MemberGridCluster.aspx?year=YYYY&code=R, {FIRST_MO} to {NOW}; the {NOW} roster for who sits now) and the Missouri Senate senator index and pages (www.senate.mo.gov/senators/index, Senators/Member?id=N, "First Elected")'),
          'OH': (pages_oh, f'the Ohio General Assembly Legislative Information System member lists by General Assembly (search-prod.lis.state.oh.us/api/v2/general_assembly_NNN/legislators/, GA {FIRST_OH} = 1997-98 to the current GA), cross-checked with ohiohouse.gov/members/directory and ohiosenate.gov/senators'),
          'SC': (pages_sc, 'the South Carolina Legislature member lists for the newest session (www.scstatehouse.gov/member.php?chamber=H|S, session 127) and member pages (member.php?code=..., the "Sponsored Bills in the House/Senate" session lists and "Service In Public Office")'),
          'TX': (pages_tx, 'who sits: the Texas House and Senate member lists (house.texas.gov/members, senate.texas.gov/members.php); service: the Texas Legislative Reference Library, "Texas Legislators: Past & Present" (lrl.texas.gov/legeLeaders/members/membersearch.cfm, 89th Legislature, per-chamber years and legislatures)'),
          'PA': (pages_pa, f'the Pennsylvania General Assembly member lists by session (www.palegis.us/house/members and /senate/members ?SessYr=, {FIRST_PA} to the 2027-2028 session), matched by palegis member id; a senator\'s House years from the House Archives member biographies (archives.house.state.pa.us/people)'),
          'MD': (pages_md, 'who sits: the Maryland General Assembly member lists (mgaleg.maryland.gov/mgawebsite/Members/Index/house and /senate, the 2023-2027 term); service: each member\'s page (mgaleg.maryland.gov/mgawebsite/Members/Details/<code>, the "Tenure" paragraph, prose read sentence by sentence)'),
          'ME': (pages_me, 'who sits: the Maine House member list for the 133rd Legislature (legislature.maine.gov/house/house/MemberProfiles/List?legislature=133) and the 133rd Maine Senate index and district pages (legislature.maine.gov/senate/senators/9536, legislature.maine.gov/DistrictN); service: the "Legislative Service" Legislature numbers per chamber on each House member profile (house/MemberProfiles/Details/<id>) and Senate district page'),
          'MI': (pages_mi, f'the Michigan Legislature member lists by session (www.legislature.mi.gov/Legislature/Legislators?session=Y-Y+1, Legislative Service Bureau, {FIRST_MI}-{FIRST_MI + 1} to the current session; the current session list, unstarred cards, for who sits now)'),
          'MN': (pages_mn, 'who sits: the Minnesota Legislative Reference Library "Current Legislators" (www.lrl.mn.gov/legdb/current.aspx), each seat confirmed by a 94th-session block on the member record and cross-checked with house.mn.gov/members/list (2025 - 2026) and www.senate.mn/api/members; service: the LRL "Minnesota Legislators Past & Present" member records (www.lrl.mn.gov/legdb/fulldetail?id=N), one block per Legislative Session with body, district and term of office'),
          'MA': (pages_ma, f'who sits: the Massachusetts Legislature current member lists (malegislature.gov/Legislators/Members/House and /Senate, 194th General Court); service: the Legislature\'s public API member lists and member records by General Court (malegislature.gov/api/GeneralCourts/NNN/LegislativeMembers[/code], GC {FIRST_MA} = 1993-94 to the current GC: Name, Branch), and for members sitting in GC {FIRST_MA} the profile biography (Legislators/Profile/code/Biography)')}
d = json.load(open(proposal)); assert d['state'] == st, d['state']
pages = READER[st][0](d)
lo = (lambda a: f'{a - 1}-{UT_LO_MONTHS}') if st == 'UT' else (lambda a: f'{a - 1}-11-01')
# ME: Legislature n sits in early December of its first year and ends when the next sits, so its last year ends before
# December: with Dec 31 a span starting at the next swearing-in passed in the outgoing chamber (Faircloth: House 116th,
# Senate 117th; Open States' House span 1994-12-07..1996-12-03 was judged OK, 2026-12-05).
hi = (lambda b: f'{b}-11-30') if st == 'ME' else (lambda b: f'{b}-12-31')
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
    if isinstance(pg, list):  # a multi-member district (MD): one page per member; ours is the one whose name has our surname
        hits = [x for x in pg if x['name'] and surname in fold(x['name']).split()]
        if len(hits) > 1:  # two members of one district share a surname (MD 34A: Andre and Steve Johnson): add the first name
            first = fold(p['full_name']).split()[0]
            hits = [x for x in hits if first in fold(x['name']).split()]
        if len(hits) > 1: notes.append(f"{p['full_name']}: {len(hits)} members of {'-'.join(seat)} share the surname; not judged")
        pg = hits[0] if len(hits) == 1 else None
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
flat = [x for v in pages.values() for x in (v if isinstance(v, list) else [v])]
print('pages', len(flat), '| with ranges', sum(1 for x in flat if x['ranges']), '| people checked', len(out))
print(json.dumps(tally, indent=0))
