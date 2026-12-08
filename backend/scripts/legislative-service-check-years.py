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
  FL  the Legislature's per-term lists from 1998-2000: House rosters with service dates (joined by House MemberId) and
      Senate lists (joined by Senate person id, with Elected/Resigned notes); the other chamber from each member's own
      "Legislative Service" lines. Terms begin and end on general-election day: ranges END on Nov 1 (hi below).
  GA  legis.ga.gov member lists per regular session from 2001-2002, joined by member id. The lists are rendered by
      JavaScript from a token-gated service, so they are BROWSER-CAPTURED into cache/ga-list-*.json (and member pages
      into cache/ga-member-*.json); the reader stops if one is missing. Before 2001: "Sworn In" date or biography PDF.
  NC  who sits: the ncleg.gov member lists for the 2025-2026 session (cards marked Resigned/Deceased skipped); service:
      the Principal Clerks' per-session lists on the NCGA document site (Senate "Seniority", House "Members Terms"), one
      per session from 2001: a member named in session Y's list sat in that chamber in Y, Y+1. Starts before 2001 unchecked.
  TX  who sits: house.texas.gov/members and senate.texas.gov/members.php; service: the Legislative Reference Library's
      member search for the current Legislature (n convenes in 2n+1847), every stint per chamber.
  VA  who sits: house.vga.virginia.gov/members (2026 House) and the Senate of Virginia directory; House years: the House
      Clerk's history database DOME (history.house.virginia.gov, "service by session"); Senate years: each senator's
      biography "Member of the Senate: ..." clause; a senator's House years from DOME by name, else the biography.
  CO  leg.colorado.gov: the 2026 legislator list (who sits; rows marked resigned skipped); years from the per-session
      lists from 2016 (they print each person's CURRENT title, so years only); the current chamber's start from the
      Legislative Council Staff 2026 term-limit lists ("Date Sworn In"); the chamber of earlier years from the Rep./Sen.
      title on the member's bill sponsorships for that session.
  HI  data.capitol.hawaii.gov (www.capitol.hawaii.gov refuses curl): per-year member lists from 2011 (year picked by a form
      post), joined by member id and name (a member gets a new id per chamber); before 2011 the Legislature's House and
      Senate Yearbooks 1959-2014. Terms begin on general-election day, so who sits = the 2026 list updated by the State
      Office of Elections' 2026 results and confirmed on the 34th Legislature's committee-assignment lists. Ranges END Nov 1.
  ID  legislature.idaho.gov: the House and Senate membership pages (the term that began 2026-12-01; who sits) and each
      member page, "Nth term" (current unbroken stint, current chamber) and "(Served N terms, House 2004-2012)" lines for
      earlier stints, joined with the same lines in the 2026 Legislative Directory (PDF).
  KS  kslegislature.gov (browser-captured; Cloudflare refuses curl): the 2025-2026 House and Senate member lists (who sits)
      and the "Terms" card on each member page (years per chamber); a page with no Terms card falls back to the
      2023-2024 lists, and is not judged if the member is on them.
  NV  www.leg.state.nv.us: the "Current" member lists (checked equal to the 84th (2027) session lists; terms begin the day
      after the election) and each member page's "Legislative Service" lines (Legislative Counsel Bureau).
  WI  docs.legis.wisconsin.gov: the 2025 member lists (who sits) and the Legislator Histories (biennia per chamber, from
      2013); before 2013, the Blue Book 2025-2026 biographies (Legislative Reference Bureau; election years, prose).
  AK  akleg.gov BASIS (Alaska State Legislature): the 34th Legislature (2025-2026) member list (who sits; terms begin the
      third Tuesday of January, AS 24.05.080) and each member page's "Legislative Service" block (years per chamber),
      every year pair cross-checked against the member lists of every Legislature since the 1st (1959-1960).
  ND  ndlegis.gov (Legislative Council): the 70th Legislative Assembly "Members by District" page (who sits; terms
      begin Dec 1 after the election, Const. art. IV sec. 7, so ranges END on Nov 30, hi below) and each member's
      biography (every Assembly session with its chamber, from the 55th, 1997); before 1997 the Council library's
      "Dakota Lawmakers" (PDF), read only for members whose biography starts in 1997.
  OR  OLIS (api.oregonlegislature.gov OData): the 2025-2026 interim legislator list, checked seat by seat against the
      website member lists (who sits; terms begin the second Monday in January, Const. art. IV sec. 4); service from
      2007: the OLIS legislator list of every session (a cycle's lists give both its years; a start year the lists miss
      is read from that year's floor votes); before 2007: the Oregon State Archives "Oregon Legislators and Staff Guide"
      PDFs (1985-2005), matched by surname and given name.
  SD  sdlegislature.gov JSON API (Legislative Research Council): the 2026 session member list (who sits; terms begin the
      first Monday of January, SDCL 3-1-2) and every session's list from 1997, joined by PersonId (and by name where the
      API gave a returning member a new PersonId, confirmed by the historical record); before 1997 the historical
      listing (api/Historical/AllFlatMembers, api/Historical/Member/<id>).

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
batch 3 added MD, ME, MI, MN (and MA);
batch 4 added FL, GA, NC, VA, WI;
batch 5 added CO, HI, ID, KS, NV, and a given-name test (same surname, another person = OFF-ROSTER);
batch 6 added AK, ND, OR, SD (ND ranges end Nov 30), and Mike / Michael to NICK (ND House 47, Motschenbacher).

usage: python3 scripts/legislative-service-check-years.py <AK|CO|FL|GA|HI|ID|KS|KY|MA|MD|ME|MI|MN|MO|MS|NC|ND|NV|OH|OR|PA|SC|SD|TX|UT|VA|WI> <proposal.json> <cache dir> <out check.json>"""
import datetime, urllib.parse, html, json, os, re, subprocess, sys, time, unicodedata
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

GA_SESSIONS = {1: 2001, 11: 2003, 14: 2005, 18: 2007, 20: 2009, 21: 2011, 23: 2013, 24: 2015, 25: 2017, 27: 2019, 1029: 2021,
               1031: 2023, 1033: 2025}  # legis.ga.gov regular-session ids -> first year (the session list's own labels)
def pages_ga(prop):
    # legis.ga.gov (Georgia General Assembly). The member lists are rendered by JavaScript from a token-gated data
    # service, so they were captured from a browser on 2026-12-05: one file per chamber and regular session,
    # cache/ga-list-<house|senate>-<session id>.json = {url, session (the page's own session label), session_id, rows:
    # [{href '/members/<chamber>/<member id>?session=N', cells ['', name, party, district, city]}]}. A member who left
    # during a session is listed with "(Until MM/DD/YYYY)"; the member id is one person across sessions and chambers.
    # Who sits now: the 2025-2026 list (the current session; the 2027-2028 members-elect are not listed until January),
    # rows without "(Until ...)", cross-checked with the 2026 Special Session list (id 1034).
    # Service: a member listed in session Y has years [Y, Y+1] in that chamber (capped at NOW). A member who joined in
    # the second year of a session (special election) therefore reads from Y: the lower bound is a session, not a date.
    # Before 2001 (the first list held): for a member already in the 2001-2002 list, the member page's "Sworn In" date
    # (cache/ga-member-<id>.json, browser-captured) when the page's session menu shows one chamber only, else the
    # biography PDF (legis.ga.gov/api/document/docs/default-source/bios/..., prose: "elected to the Senate ... in 1992").
    lists = {}
    for c in ('house', 'senate'):
        for sid in list(GA_SESSIONS) + [1034]:
            f = f'{cache}/ga-list-{c}-{sid}.json'
            if not os.path.exists(f): sys.exit(f'GA: {f} missing - capture it from https://www.legis.ga.gov/members/{c}?session={sid}; refusing to judge')
            d = json.load(open(f))
            lab = d.get('session') or ''
            want = 'Special Session' if sid == 1034 else f'{GA_SESSIONS[sid]}-{GA_SESSIONS[sid] + 1} Regular Session'
            if str(d.get('session_id')) != str(sid) or want not in lab: sys.exit(f'GA {f}: page shows session {d.get("session_id")} {lab!r}, not {want}; refusing to judge')
            n = len(d['rows'])
            if n < (180 if c == 'house' else 55): sys.exit(f'GA {f}: {n} rows - not a full chamber; refusing to judge')
            rows = []
            for r in d['rows']:
                m = re.fullmatch(rf'/members/{c}/(\d+)\?session={sid}', r['href'])
                if not m or len(r['cells']) < 4 or not re.fullmatch(r'\d+', r['cells'][3]): sys.exit(f'GA {f}: row not read {r}; refusing to judge')
                nm = re.match(r'(.*?)\s*(\((.*)\))?$', r['cells'][1])
                rows.append({'id': m.group(1), 'name': nm.group(1), 'mark': nm.group(3), 'district': r['cells'][3]})
            lists[(c, sid)] = rows
    years = {}  # member id -> chamber -> set of years
    for (c, sid), rows in lists.items():
        if sid == 1034: continue
        ch = 'lower' if c == 'house' else 'upper'
        for r in rows: years.setdefault(r['id'], {}).setdefault(ch, set()).update(range(GA_SESSIONS[sid], min(GA_SESSIONS[sid] + 1, NOW) + 1))
    cur_s = max(GA_SESSIONS)
    pages = {}
    for ch, dist in sorted(seats_of(prop)):
        c = 'house' if ch == 'lower' else 'senate'
        url = f'https://www.legis.ga.gov/members/{c}?session={cur_s}'
        sit = [r for r in lists[(c, cur_s)] if r['district'] == dist and not (r['mark'] or '').startswith('Until')]
        if len(sit) != 1:
            pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': url, 'raw': [(r['name'], r['mark']) for r in lists[(c, cur_s)] if r['district'] == dist]}
            notes.append(f'GA {ch} {dist}: the {cur_s}-{cur_s + 1} list shows {pages[(ch, dist)]["raw"] or "no member"} - no single sitting member'); continue
        r = sit[0]
        if r['mark']: notes.append(f'GA {ch} {dist} {r["name"]}: listed with "({r["mark"]})" - kept as the member of record')
        sp = [x for x in lists[(c, 1034)] if x['district'] == dist]
        if [x['id'] for x in sp] != [r['id']]: notes.append(f'GA {ch} {dist}: 2026 Special Session list shows {[(x["name"], x["mark"]) for x in sp] or "no member"}, the {cur_s} list {r["name"]}')
        ys = years.get(r['id'], {}); raw = []
        for (cc, sid), rows in sorted(lists.items(), key=lambda kv: (kv[0][0], GA_SESSIONS.get(kv[0][1], 9999))):
            if sid == 1034: continue
            for x in rows:
                if x['id'] == r['id']: raw.append(f'{GA_SESSIONS[sid]}-{GA_SESSIONS[sid] + 1} {cc} {x["district"]} {x["name"]}' + (f' ({x["mark"]})' if x['mark'] else ''))
        ranges = {}
        for cc, s in ys.items():
            for y in sorted(s):
                rr = ranges.setdefault(cc, [])
                if rr and rr[-1][1] == y - 1: rr[-1][1] = y
                else: rr.append([y, y])
        first = min(GA_SESSIONS)
        for cc, rr in ranges.items():
            if rr[0][0] != GA_SESSIONS[first]: continue
            mf = f'{cache}/ga-member-{r["id"]}.json'
            if not os.path.exists(mf): notes.append(f'GA {ch} {dist} {r["name"]}: in the {GA_SESSIONS[first]} list (the first held), no member page captured - a {cc} span starting before {GA_SESSIONS[first]} reads OUTSIDE wrongly'); continue
            mp = json.load(open(mf))
            if r['name'].split()[-1] not in (mp.get('title') or ''): sys.exit(f'GA {mf}: page {mp.get("title")!r} is not {r["name"]}; refusing to judge')
            chs = {s.split('|')[0].split(',')[1] for s in mp.get('sessions') or []}
            sw = re.search(r'Sworn In:? (\w+ \d{1,2}, (\d{4}))', mp.get('sworn') or '')
            if sw and len(chs) == 1 and chs == {'1' if cc == 'lower' else '2'}:
                y0 = int(sw.group(2)); raw.append(f'member page: "{mp["sworn"]}"')
                if y0 < rr[0][0]: rr[0][0] = y0; notes.append(f'GA {ch} {dist} {r["name"]}: {cc} start moved to {y0} from the member page "{mp["sworn"]}" (one chamber on the page; service assumed continuous to {GA_SESSIONS[first]})')
                continue
            bios = mp.get('bio') or []
            if not bios: notes.append(f'GA {ch} {dist} {r["name"]}: in the {GA_SESSIONS[first]} list, no "Sworn In" and no biography - earlier {cc} years not read'); continue
            bf = f'{cache}/ga-bio-{r["id"]}.pdf'; fetch(bios[0], bf, 20000, 1.5)
            bt = re.sub(r'\s+', ' ', subprocess.run(['pdftotext', bf, '-'], capture_output=True, text=True, check=True).stdout)
            if '%PDF' not in open(bf, 'rb').read(8).decode('latin-1') or r['name'].split()[-1] not in bt: sys.exit(f'GA {bf}: not a PDF biography of {r["name"]}; refusing to judge')
            sents = [s for s in re.split(r'(?<=[.;])\s+', bt) if re.search(r'\b(House|Senate|General Assembly)\b', s) and re.search(r'\b(19|20)\d\d\b', s)]
            hit = False
            for s in sents:
                m = re.search(r'elected to the (?:Georgia )?(?:State )?(House|Senate)\b[^.]*?\bin (\d{4})', s)
                print(f'  GA bio sentence: {r["name"]}: {s!r} -> {m.groups() if m else "not read"}')
                if m and (m.group(1) == 'Senate') == (cc == 'upper'):
                    y0 = int(m.group(2)) + 1  # elected in November of year E: first year E+1 (range opens Nov 1 of E)
                    if y0 < rr[0][0]: rr[0][0] = y0; hit = True; notes.append(f'GA {ch} {dist} {r["name"]}: {cc} start moved to {y0} from the biography sentence {s!r} (service assumed continuous)')
            if not hit: notes.append(f'GA {ch} {dist} {r["name"]}: in the {GA_SESSIONS[first]} list; biography gave no earlier {cc} start ({len(sents)} sentence(s) read) - a span starting before {GA_SESSIONS[first]} reads OUTSIDE wrongly')
            raw.append({'biography': bios[0], 'sentences': sents})
        if any(len(rr) > 1 for rr in ranges.values()): notes.append(f'GA {ch} {dist} {r["name"]}: service with a gap {ranges}')
        pages[(ch, dist)] = {'name': r['name'], 'ranges': ranges, 'url': url + f' (seat; member id {r["id"]}) and ?session={{{",".join(map(str, GA_SESSIONS))}}} (service)', 'raw': raw}
    return pages

FIRST_FL = 1998  # the earliest two-year term both chambers' sites serve (House LegislativeTermId 78 = 1998-2000; Senate /Senators/1998-2000)

def pages_fl(prop):
    # Florida legislators' terms begin on election day (Fla. Const. art. III s. 15(c)), and each two-year Legislature
    # runs from one general election to the next: the 2026-2028 House roster dates every member "11/04/26 - 11/07/28" and
    # flsenate.gov/Senators shows the "2026-2028 Senators" (President Boyd) - the November 2026 winners already sit.
    # Who sits now AND service, from each chamber's own per-term member lists, FIRST_FL to the current term:
    #   House: www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=N (N 78 = 1998-2000, +1 per
    #     term), one card per member with the House MemberId, district and service dates in that term ("11/06/24 -
    #     11/03/26", a mid-term arrival or departure with its own date). A member is followed by MemberId.
    #   Senate: www.flsenate.gov/Senators/Y-Y+2, one row per senator with the Senate person id in the link
    #     (/Senators/Y-Y+2/S<district>/<id>; the current term's list has no id) and "Elected m/d/yyyy" / "Resigned ..." /
    #     "Died in Office ..." for a mid-term change. A sitting senator's id comes from the "Florida Senate Service" links
    #     on their page (www.flsenate.gov/Senators/2026-2028/S<d>), and the terms listed there must equal the terms found.
    #   The other chamber (a senator's House years, a representative's Senate years): the member's own "Legislative
    #     Service" lines (prose, every line printed: "House of Representatives, 2000-2008, 2010-2018"), checked against the
    #     other chamber's lists by surname + given name; they must agree on the years or the chamber is not assigned (NOTE).
    #   Before FIRST_FL: a member already listed in the 1998-2000 term gets an earlier start only from their own prose line.
    # Years (FL convention): a stint from date s to date e is [s.year + (1 if s is in Nov/Dec else 0), e.year]; a term
    # elected in November 2016 starts 2017, one that ended at the November 2024 election ends 2024 (the range ENDS on
    # Nov 1 of its last year, hi below). A prose stint "A-B" is [A + 1, B]. A current stint ends max(NOW, its first year).
    import unicodedata
    tid = 78 + (NOW - FIRST_FL) // 2  # Dec 2026 -> 92 (2026-2028)
    if NOW == 2026 and tid != 92: sys.exit('FL: term arithmetic broken')
    cur_y = FIRST_FL + 2 * (tid - 78)
    fy = lambda m, d, y: y + 1 if m >= 11 else y
    def dt(s):  # '11/06/24' or '8/25/2026' -> (m, d, yyyy)
        m, d, y = (int(x) for x in s.split('/')); return m, d, (y if y > 999 else (1900 + y if y >= 90 else 2000 + y))
    words = lambda s: re.sub(r'[^a-z ]', ' ', unicodedata.normalize('NFKD', html.unescape(s or '').lower().replace('-', ' ').replace("'", '')).encode('ascii', 'ignore').decode()).split()
    SUFFIX = ('jr', 'sr', 'ii', 'iii', 'iv', 'dr')
    def key(listname):  # 'Brannan III, Robert Charles "Chuck"' -> ('brannan', ['robert', 'charles', 'chuck'])
        last, _, given = html.unescape(listname).lstrip('* ').partition(',')
        return ' '.join(w for w in words(last) if w not in SUFFIX), [w for w in words(given) if w not in SUFFIX]
    def same(a, b):
        (la, ga), (lb, gb) = key(a), key(b)
        return la == lb and any(x.startswith(y) or y.startswith(x) for x in ga for y in gb if len(x) > 1 and len(y) > 1)
    def merge(stints):
        out = []
        for a, b in sorted(stints):
            if out and a <= out[-1][1] + 1: out[-1][1] = max(out[-1][1], b)
            else: out.append([a, b])
        return out
    # --- House per-term rosters
    house = {}  # term id -> [(member id, name, district, start, end)]
    for t in range(78, tid + 1):
        y = FIRST_FL + 2 * (t - 78)
        f = f'{cache}/fl-house-term-{t}.html'
        fetch(f'https://www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId={t}', f, 200000, 1.5)
        x = open(f, errors='ignore').read()
        sel = re.search(r'<option selected="selected"\s+value="(\d+)">\s*([^<]*?)\s*</option>', x)
        if not sel or sel.group(1) != str(t) or not sel.group(2).startswith(f'{y} - {y + 2} ('): sys.exit(f'FL House term {t}: page is not the {y}-{y + 2} roster ({sel and sel.groups()})')
        rows = re.findall(r'details\.aspx\?MemberId=(\d+)&LegislativeTermId=(\d+)".*?<h5>\s*(.*?)\s*</h5>.*?District:\s*(\d+)</span>.*?<p>\s*([\d/]+)\s*-\s*([\d/]*)\s*(?:<br\s*/?>\s*\([A-Za-z ]+\)\s*)?</p>', x, re.S)
        if any(r[1] != str(t) for r in rows) or sorted({int(r[3]) for r in rows}) != list(range(1, 121)) or len(rows) != x.count('class="team-box"'):
            sys.exit(f'FL House term {t}: {len(rows)} rows read of {x.count(chr(34) + "team-box")} cards, not districts 1-120; refusing to judge')
        house[t] = [(m, html.unescape(re.sub(r'\s+', ' ', n)).strip(), d, a, b) for m, _, n, d, a, b in rows]
    # --- Senate per-term lists
    senate = {}  # first year -> [(senator id or None, name, district, annotation)]
    for y in range(FIRST_FL, cur_y + 1, 2):
        f = f'{cache}/fl-senate-{y}-{y + 2}.html'
        fetch(f'https://www.flsenate.gov/Senators/{y}-{y + 2}', f, 60000, 1.5)
        x = open(f, errors='ignore').read()
        if f'{y}-{y + 2} Senators</h' not in x: sys.exit(f'FL Senate {y}-{y + 2}: page is not that term\'s list')
        rows = []
        for m in re.finditer(r'<th class="lefttext nowrap">\s*<a class="senatorLink" href="/Senators/(\d{4}-\d{4})/S(\d+)(?:/(\d+))?">.*?>([^<>]+)</a>(.*?)</th>\s*<td class="middle">(\d+)</td>', x, re.S):
            if m.group(1) != f'{y}-{y + 2}' or m.group(2) != m.group(6): sys.exit(f'FL Senate {y}: row link {m.group(1)} S{m.group(2)} vs district {m.group(6)}')
            rows.append((m.group(3), html.unescape(m.group(4)).strip(), m.group(6), html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', m.group(5)))).strip()))
        if len(rows) != x.count('class="senatorLink"') or not set(range(1, 41)) <= {int(r[2]) for r in rows}:
            sys.exit(f'FL Senate {y}: {len(rows)} rows of {x.count("senatorLink")} links, districts {sorted({int(r[2]) for r in rows})}; refusing to judge')
        senate[y] = rows
    annots = sorted({r[3] for rows in senate.values() for r in rows if r[3]})
    print(f'FL Senate list annotations seen ({len(annots)}): {annots}')
    def sen_stint(y, ann, who):
        a, b = y + 1, y + 2
        for kind, ds in re.findall(r'(Elected|Appointed|Sworn In|Resigned|Died in Office|Removed|Suspended)\s+(\d{1,2}/\d{1,2}/\d{4})', ann, re.I):
            m, d, yy = dt(ds)
            if kind.lower() in ('elected', 'appointed', 'sworn in'): a = fy(m, d, yy)
            else: b = yy
        if re.search(r'\b(Elected|Appointed|Resigned|Died|Removed|Suspended|Sworn)\b', ann, re.I) and not re.search(r'(Elected|Appointed|Sworn In|Resigned|Died in Office|Removed|Suspended)\s+\d', ann, re.I):
            notes.append(f'FL Senate {y} {who}: annotation {ann!r} not read')
        if y == cur_y: b = max(NOW, a)
        return [a, b]
    def house_stint(a, b):
        m, d, yy = dt(a); s = fy(m, d, yy)
        e = dt(b)[2] if b else NOW
        return [s, max(NOW, s) if e > NOW else e]
    # --- prose 'Legislative Service' lines -> {chamber: [[a, b]]}, every line printed
    prose_n = {'lines': 0, 'none': []}
    def prose(lines, tag):
        out = {}
        for ln in lines:
            prose_n['lines'] += 1
            MD = r'(?:[A-Z][a-z]+ \d{1,2}, )?'  # 'House of Representatives, 2022-September 1, 2025': the end's month and day are dropped
            m = re.fullmatch(rf'(?:Florida )?(House of Representatives|Senate)\s*,?\s*((?:\d{{4}}\s*-\s*{MD}(?:\d{{4}}|present)\s*(?:,\s*|and\s*)?)+)\.?', ln.strip(), re.I)
            got = []
            if m:
                c = 'upper' if m.group(1).lower() == 'senate' else 'lower'
                for a, b in re.findall(rf'(\d{{4}})\s*-\s*{MD}(\d{{4}}|present)', m.group(2), re.I):
                    got.append([int(a) + 1, NOW if b.lower() == 'present' else int(b)])
                out.setdefault(c, []).extend(got)
            print(f'FL prose {tag}: {ln!r} -> {(c, got) if m else "(not a service line)"}')
        return {c: merge(v) for c, v in out.items()}
    def elected_in(lines, chamber):  # 'Elected to the Senate in 2018, reelected subsequently' -> 2018
        for ln in lines:
            m = re.search(r'Elected to the (?:Florida )?(House of Representatives|Senate) in (\d{4})', ln, re.I)
            if m and (m.group(1).lower() == 'senate') == (chamber == 'upper'): return int(m.group(2))
        return None
    def cross(c, pr, by_id, tag):  # the other chamber: the member's own prose and the other chamber's lists by name
        found = {k: merge(v) for k, v in by_id.items()}
        if len(found) > 1:
            notes.append(f'FL {tag}: {len(found)} different people in the {c} lists carry this name {found}; {c} not assigned'); return None
        roster = next(iter(found.values()), [])
        if not pr and not roster: return None
        if not pr: notes.append(f'FL {tag}: {c} years {roster} from the {c} lists by name (id {next(iter(found))}); no prose line'); return roster
        if not roster: notes.append(f'FL {tag}: {c} years {pr} from the prose only; no one of this name in the {c} lists'); return pr
        if len(pr) == len(roster) and all(p[1] == r[1] and (abs(p[0] - r[0]) <= 1 or (i == 0 and r[0] == FIRST_FL + 1 and p[0] < r[0])) for i, (p, r) in enumerate(zip(pr, roster))):
            out = [list(r) for r in roster]
            if roster[0][0] == FIRST_FL + 1 and pr[0][0] < out[0][0]: out[0][0] = pr[0][0]; notes.append(f'FL {tag}: {c} start moved to {pr[0][0]} from the prose line (lists start {FIRST_FL + 1})')
            if out != pr: notes.append(f'FL {tag}: {c} prose {pr} and lists {roster} agree within a year; used {out}')
            return out
        notes.append(f'FL {tag}: {c} service disagrees - own prose {pr} vs the {c} lists by name {roster}; {c} not assigned')
        return None
    pages = {}
    cur_house = {r[2]: r for r in house[tid]}
    cur_senate = {}
    for r in senate[cur_y]: cur_senate.setdefault(r[2], []).append(r)
    for ch, dist in sorted(seats_of(prop)) + [('lower', str(d)) for d in range(1, 121) if ('lower', str(d)) not in seats_of(prop)] + [('upper', str(d)) for d in range(1, 41) if ('upper', str(d)) not in seats_of(prop)]:
        if ch == 'lower':
            r = cur_house.get(dist)
            mid, nm = r[0], r[1]
            url = f'https://www.flhouse.gov/Sections/Representatives/details.aspx?MemberId={mid}&LegislativeTermId={tid}'
            f = f'{cache}/fl-house-member-{mid}.html'; fetch(url, f, 25000, 1.5)
            x = open(f, errors='ignore').read()
            if f'MemberId={mid}' not in x or key(nm)[0].split()[-1] not in words(text(f)): sys.exit(f'FL House {dist}: {url} is not {nm}\'s page')
            if f'District: {dist} --' not in text(f): notes.append(f'FL House {dist} {nm}: member page does not say District {dist}')
            blk = re.search(r'<h2>Legislative Service</h2>\s*</div>\s*<div class="mi-content text">(.*?)</div>', x, re.S)
            lines = [html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', s))).strip() for s in re.split(r'<br\s*/?>', blk.group(1))] if blk else []
            lines = [s for s in lines if s]
            stints = {'lower': [house_stint(a, b) for t in house for m, _, _, a, b in house[t] if m == mid]}
            other_roster = {}
            for y in senate:
                for i, n, _, ann in senate[y]:
                    if y != cur_y and same(n, nm): other_roster.setdefault(i, []).append(sen_stint(y, ann, n))
            own = 'lower'
        else:
            rs = cur_senate.get(dist, [])
            if len(rs) != 1:
                pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': f'https://www.flsenate.gov/Senators/{cur_y}-{cur_y + 2}', 'raw': rs}
                notes.append(f'FL Senate {dist}: the {cur_y}-{cur_y + 2} list shows {rs or "no senator"}'); continue
            _, nm, _, ann = rs[0]
            if nm.strip().lower() == 'vacant':
                pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': f'https://www.flsenate.gov/Senators/{cur_y}-{cur_y + 2}', 'raw': rs}
                notes.append(f'FL Senate {dist}: VACANT on the {cur_y}-{cur_y + 2} list'); continue
            url = f'https://www.flsenate.gov/Senators/{cur_y}-{cur_y + 2}/S{dist}'
            f = f'{cache}/fl-senator-{cur_y}-S{dist}.html'; fetch(url, f, 40000, 1.5)
            x = open(f, errors='ignore').read()
            svc = re.search(r'Florida Senate Service</h3>(.*?)</ul>', x, re.S)
            if not svc and f'<h2>{cur_y}-{cur_y + 2}</h2>' not in x: sys.exit(f'FL Senate {dist}: {url} is not a {cur_y}-{cur_y + 2} senator page')
            if not svc: notes.append(f'FL Senate {dist} {nm}: no "Florida Senate Service" block (a first-term senator): only the {cur_y}-{cur_y + 2} term')
            ids = set(re.findall(r'href="/Senators/\d{4}-\d{4}/S\d+/(\d+)"', svc.group(1))) if svc else set()
            listed = set(re.findall(r'(\d{4})-\d{4}', re.sub(r'<[^>]+>', ' ', svc.group(1)))) if svc else {str(cur_y)}
            if len(ids) > 1: sys.exit(f'FL Senate {dist}: service links carry several ids {ids}')
            sid = ids.pop() if ids else None
            found = [(y, n, a) for y in senate for i, n, _, a in senate[y] if sid and i == sid] + [(cur_y, nm, ann)]
            if {str(y) for y, _, _ in found} != listed: notes.append(f'FL Senate {dist} {nm}: page lists terms {sorted(listed)} but the term lists hold {sorted({y for y, _, _ in found})}')
            if any(not same(n, nm) for _, n, _ in found): notes.append(f'FL Senate {dist} {nm}: senator id {sid} is listed under other names {sorted({n for _, n, _ in found})}')
            stints = {'upper': [sen_stint(y, a, nm) for y, n, a in found]}
            blk = re.search(r'<h4>Legislative Service</h4>\s*<ul[^>]*>(.*?)</ul>', x, re.S)
            lines = [html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', s))).strip() for s in re.findall(r'<li>(.*?)</li>', blk.group(1), re.S)] if blk else []
            other_roster = {}
            for t in house:
                for m_, n, _, a, b in house[t]:
                    if t != tid and same(n, nm): other_roster.setdefault(m_, []).append(house_stint(a, b))
            own = 'upper'
            m = re.search(r'<h2 class="senatorName">Senator (.+?)</h2>', x)
            if not m or key(nm)[0].split()[-1] not in words(m.group(1)): notes.append(f'FL Senate {dist}: page heading {m and m.group(1)!r} vs list {nm!r}')
        oth = 'upper' if own == 'lower' else 'lower'
        if not lines: notes.append(f'FL {ch} {dist} {nm}: no Legislative Service lines on {url}'); prose_n['none'].append(f'{ch} {dist} {nm}')
        pr = prose(lines, f'{ch} {dist} {nm}')
        ranges = {own: merge(stints[own])}
        # before FIRST_FL: only the member's own prose can move the start earlier
        if ranges[own][0][0] == FIRST_FL + 1:
            e = [a for a, _ in pr.get(own, []) if a <= FIRST_FL]
            el = elected_in(lines, own)
            if e: ranges[own][0][0] = min(e); notes.append(f'FL {ch} {dist} {nm}: {own} start moved to {min(e)} from the prose line')
            elif el and el + 1 <= FIRST_FL: ranges[own][0][0] = el + 1; notes.append(f'FL {ch} {dist} {nm}: {own} start moved to {el + 1} from "Elected ... in {el}"')
            else: notes.append(f'FL {ch} {dist} {nm}: listed in the {FIRST_FL}-{FIRST_FL + 2} term (the earliest held); prose gave no earlier start - a span before {FIRST_FL + 1} reads OUTSIDE wrongly')
        el = elected_in(lines, own)
        if el and ranges[own][0][0] > FIRST_FL + 1 and el + 1 != ranges[own][-1][0] and el + 1 != ranges[own][0][0]:
            notes.append(f'FL {ch} {dist} {nm}: prose "Elected ... in {el}" vs the {own} lists {ranges[own]}')
        if pr.get(own) and ranges[own][0][0] > FIRST_FL + 1:
            pa = pr[own][0][0]
            if pa < ranges[own][0][0]: notes.append(f'FL {ch} {dist} {nm}: own-chamber prose {pr[own]} starts before the lists {ranges[own]}')
        o = cross(oth, pr.get(oth, []), other_roster, f'{ch} {dist} {nm}')
        if o: ranges[oth] = o
        if any(len(v) > 1 for v in ranges.values()): notes.append(f'FL {ch} {dist} {nm}: service with a gap {ranges}')
        pages[(ch, dist)] = {'name': nm, 'ranges': ranges, 'url': url, 'raw': {'prose': lines, 'lists': stints}}
    print(f'FL prose: {prose_n["lines"]} Legislative Service lines read; members with none: {len(prose_n["none"])} {prose_n["none"]}')
    return pages

FIRST_NC = 2001  # the earliest session folder on the NCGA document site (www.ncleg.gov/Documents/9 House, /10 Senate)

def pages_nc(prop):
    # Who sits now: the NCGA member lists for the 2025-2026 session (www.ncleg.gov/Members/MemberList/H and /S). A card
    # marked "(Resigned m/d/yy)" or "(Deceased m/d/yy)" is a former member and is skipped; "(Appointed m/d/yy)" is kept.
    # Cross-checked with the current-only directories (Members/MemberInfoReport/H|S), which drop former members.
    # Years: the member pages give only a COUNT of terms ("Terms in Senate: 2+ ( 2 in House )"), so service comes from
    # the Principal Clerks' per-session lists on the NCGA document site, one per session from FIRST_NC: the Senate
    # "Seniority" list and the House "Members Terms" list ("terms served ... including YYYY"). A member named in the list
    # for session Y sat in that chamber in Y-Y+1. Lists are the clerk's latest edition, so a member who left before it
    # may be missing (ends only); one who joined after it shows from the next session (read OUTSIDE by hand). Names only
    # are read from the PDFs (no values paired), matched by surname + a given name where one starts the other.
    # The current session's range for the member's current chamber starts in the appointment year when the card gives one.
    SUF = {'jr', 'sr', 'ii', 'iii', 'iv', 'md', 'phd'}
    fw = lambda s: re.sub(r'[^a-z ]', ' ', html.unescape(s or '').lower().replace('-', ' ').replace("'", '').replace('.', ' ')).split()
    def ourname(full):
        w = [x for x in fw(full) if x not in SUF]
        return w[-1], [x for x in w[:-1] if len(x) > 1]
    # Given names the clerks print in full where we hold the short form (or the reverse); prefixes (Dan/Daniel) need none.
    NICK = {'bill': 'william', 'will': 'william', 'bob': 'robert', 'bobby': 'robert', 'rob': 'robert', 'jim': 'james',
            'jimmy': 'james', 'mike': 'michael', 'tom': 'thomas', 'rick': 'richard', 'dick': 'richard', 'ted': 'edward',
            'ed': 'edward', 'chuck': 'charles', 'chaz': 'charles', 'joe': 'joseph', 'jack': 'john', 'larry': 'lawrence',
            'pat': 'patricia', 'peggy': 'margaret', 'kathy': 'katherine', 'beth': 'elizabeth', 'liz': 'elizabeth'}
    def chunk_name(c):  # one column chunk of a list line -> (surname, [given names]) or None
        c = c.replace('\u201c', '"').replace('\u201d', '"')
        nick = re.findall(r'"([^"]+)"', c) + [x for x in re.findall(r'\(([A-Za-z]+)\)', c) if x.lower() not in ('sen', 'rep')]
        c = re.sub(r'\(.*?(\)|$)', ' ', c).replace('"', ' ').strip(' -')
        c = re.sub(r',\s*(Jr|Sr|II|III|IV|MD)\.?\s*$', '', c, flags=re.I)
        if ',' in c: last, _, first = c.partition(','); c = f'{first} {last}'
        w = [x for x in fw(c) if x not in SUF]
        if len(w) < 2: return None
        return w[-1], [x for x in w[:-1] if len(x) > 1] + [x for n in nick for x in fw(n)]
    def fits(our, theirs):
        (s1, g1), (s2, g2) = our, theirs
        g1 = set(g1) | {NICK[a] for a in g1 if a in NICK}; g2 = set(g2) | {NICK[b] for b in g2 if b in NICK}
        return s1 == s2 and any(a.startswith(b) or b.startswith(a) for a in g1 for b in g2)

    # who sits now
    sitting, seen = {}, {}
    for c in 'HS':
        url = f'https://www.ncleg.gov/Members/MemberList/{c}'; f = f'{cache}/nc-list-{c}.html'; fetch(url, f, 100000, 1.5)
        t = open(f, errors='ignore').read()
        if '2025-2026 Session' not in t: sys.exit(f'NC {c} member list: not the 2025-2026 session; refusing to judge')
        ch = 'lower' if c == 'H' else 'upper'
        for card in re.split(r'member-col', t)[1:]:
            m = re.search(rf'<p><a href="/Members/Biography/{c}/(\d+)">([^<]+)</a>', card)
            if not m: continue
            d = re.search(r'>District (\d+)</a>', card)
            mark = re.search(r'color:#a01c1c">\((Resigned|Deceased|Appointed) (\d+)/(\d+)/(\d+)\)', card)
            name = html.unescape(m.group(2)).strip()
            seen.setdefault(ch, []).append((name, d and d.group(1), mark and mark.group(0)))
            if mark and mark.group(1) != 'Appointed': continue
            appt = 2000 + int(mark.group(4)) if mark else None
            sitting.setdefault((ch, d.group(1) if d else None), []).append({'name': name, 'id': m.group(1), 'appointed': mark and f'{mark.group(2)}/{mark.group(3)}/{mark.group(4)}', 'appt_year': appt})
        n = len({k for k in sitting if k[0] == ch})
        if n != (120 if c == 'H' else 50): sys.exit(f'NC {c} member list: {n} seats with a sitting member - not a full chamber; refusing to judge')
        url2 = f'https://www.ncleg.gov/Members/MemberInfoReport/{c}'; f2 = f'{cache}/nc-inforeport-{c}.html'; fetch(url2, f2, 50000, 1.5)
        rep = fw(text(f2))
        for (cc, dd), v in sitting.items():
            if cc != ch: continue
            for x in v:
                s, g = ourname(x['name'])
                if s not in rep: notes.append(f'NC {ch} {dd} {x["name"]}: on the member list but not in {url2}')
        for name, dd, mark in seen[ch]:
            if mark and 'Appointed' not in mark and ourname(name)[0] in rep: notes.append(f'NC {ch} {dd} {name} {mark}: former member, but the surname is in {url2} (read by hand)')
    # per-session lists
    rosters = {}  # (chamber, Y) -> [(surname, givens, raw chunk)]
    for c, area, pick in (('S', 10, r'Seniority'), ('H', 9, r'Terms')):
        ch = 'lower' if c == 'H' else 'upper'
        f = f'{cache}/nc-docs-{area}.html'; fetch(f'https://www.ncleg.gov/Documents/{area}/', f, 30000, 1.5)
        folders = {int(y): fid for fid, y in re.findall(rf"navigateToFolder\({area}, (\d+), '(\d{{4}})-\d{{4}} Session'\)", open(f, errors='ignore').read())}
        for y in range(FIRST_NC, NOW + 1, 2):
            if y not in folders: sys.exit(f'NC {c} documents: no {y} session folder; refusing to judge')
            ff = f'{cache}/nc-docs-{area}-{folders[y]}.html'; fetch(f'https://www.ncleg.gov/Documents/{area}/{folders[y]}', ff, 30000, 1.5)
            files = [(i, html.unescape(n)) for i, n in re.findall(r'ViewDocSiteFile/(\d+)"[^>]*><i[^>]*></i>([^<]+)', open(ff, errors='ignore').read()) if re.search(pick, html.unescape(n), re.I) and n.strip().lower().endswith('.pdf')]
            if len(files) != 1: sys.exit(f'NC {c} {y}: {len(files)} "{pick}" lists in folder {folders[y]} ({files}); refusing to judge')
            pf = f'{cache}/nc-terms-{c}{y}.pdf'; fetch(f'https://webservices.ncleg.gov/ViewDocSiteFile/{files[0][0]}', pf, 5000, 1.5)
            if open(pf, 'rb').read(5) != b'%PDF-': sys.exit(f'NC {c} {y}: {pf} is not a PDF; refusing to judge')
            t = subprocess.run(['pdftotext', '-layout', pf, '-'], capture_output=True, text=True).stdout
            hdr = re.sub(r'\s+', ' ', t.upper())
            if not (re.search(rf'\b({y}|{y + 1}) SESSION\b', hdr) if c == 'S' else f'INCLUDING {y}' in hdr):
                sys.exit(f'NC {c} {y}: {files[0][1]} does not name the {y} session; refusing to judge')
            rows = []
            for line in t.splitlines():
                for chunk in re.split(r'\s{2,}', line.strip()):
                    nm = chunk_name(chunk)
                    if nm: rows.append((nm[0], nm[1], chunk))
            # Some House lists (2017, 2019) wrap a name over two lines ("Henry M." / "Michaux, Jr."): pdftotext's bounding
            # boxes keep the two lines in one block, so a line that cannot end a name (one word, a trailing initial or
            # comma) is joined with the next line of its own block. Lines are paired by block, never by stream order.
            # A block of two or three lines is also read whole (in 2017 and 2019 each block is one name). A joined
            # candidate that holds a shorter hit is dropped below, so a block of two names cannot add a namesake.
            # House lists only: the Senate lists print one member per row (name, party, terms), with no wrapping.
            bb = subprocess.run(['pdftotext', '-bbox-layout', pf, '-'], capture_output=True, text=True).stdout if c == 'H' else ''
            for blk in re.findall(r'<block[^>]*>(.*?)</block>', bb, flags=re.S):
                lines = [' '.join(html.unescape(w) for w in re.findall(r'<word[^>]*>([^<]*)</word>', ln)) for ln in re.findall(r'<line[^>]*>(.*?)</line>', blk, flags=re.S)]
                if 2 <= len(lines) <= 3:  # a name wrapped whole ('Julie von' / 'Haefen', 'Donna' / 'McDowell' / 'White')
                    joined = ' '.join(lines); nm = chunk_name(joined)
                    if nm: rows.append((nm[0], nm[1], joined))
                for i in range(len(lines) - 1):
                    a = re.sub(r'\(.*?\)', '', lines[i]).strip()
                    if len(a.split()) == 1 or re.search(r'(\b[A-Z]\.|,)$', a):
                        joined = f'{lines[i]} {lines[i + 1]}'; nm = chunk_name(joined)
                        if nm: rows.append((nm[0], nm[1], joined))
            if len(rows) < (40 if c == 'S' else 100): sys.exit(f'NC {c} {y}: {len(rows)} name chunks read - not a full list; refusing to judge')
            rosters[(ch, y)] = (rows, f'https://webservices.ncleg.gov/ViewDocSiteFile/{files[0][0]} ({files[0][1]})')

    pages = {}
    for ch, dist in sorted(seats_of(prop)):
        cur = sitting.get((ch, dist), [])
        listurl = f'https://www.ncleg.gov/Members/MemberList/{"H" if ch == "lower" else "S"} (district {dist})'
        if len(cur) != 1:
            pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': listurl, 'raw': cur}; notes.append(f'NC {ch} {dist}: member list shows {cur or "no sitting member"}'); continue
        me = cur[0]; our = ourname(me['name']); ranges = {}; raw = {'member': me, 'sessions': {}}
        for c2 in ('lower', 'upper'):
            yrs = []
            for y in range(FIRST_NC, NOW + 1, 2):
                rows, src = rosters[(c2, y)]
                hm = {}
                for r in rows:
                    if fits(our, (r[0], r[1])): hm.setdefault((r[0], tuple(r[1])), r[2])
                hits = {h for h in hm.values() if not any(o != h and o in h for o in hm.values())}  # 'Name Phil Berger' holds 'Phil Berger'
                if len(hits) > 1: notes.append(f'NC {ch} {dist} {me["name"]}: {c2} {y} list has {sorted(hits)}; session not used'); continue
                if hits: yrs.append(y); raw['sessions'][f'{c2} {y}'] = hits.pop()
            if c2 == ch and NOW - 1 - (NOW - 1 - FIRST_NC) % 2 not in yrs:
                notes.append(f'NC {ch} {dist} {me["name"]}: not found by name in the current {c2} list (matcher); current session added from the member list')
                yrs.append(NOW - 1 - (NOW - 1 - FIRST_NC) % 2)
            for y in sorted(set(yrs)):
                a, b = y, min(y + 1, NOW)
                if c2 == ch and y == max(yrs) and me['appt_year'] and y <= me['appt_year'] <= b: a = me['appt_year']
                r = ranges.setdefault(c2, [])
                if r and r[-1][1] >= a - 1: r[-1][1] = max(r[-1][1], b)
                else: r.append([a, b])
        if any(a == FIRST_NC for rr in ranges.values() for a, _ in rr):
            notes.append(f'NC {ch} {dist} {me["name"]}: in the {FIRST_NC} list, the earliest held; service before {FIRST_NC} is not covered - a span starting earlier reads OUTSIDE wrongly')
        for c2, rr in ranges.items():
            if len(rr) > 1: notes.append(f'NC {ch} {dist} {me["name"]}: {c2} service with a gap {rr} - read by hand')
        pages[(ch, dist)] = {'name': me['name'], 'ranges': ranges, 'url': f'{listurl} ; Members/Biography/{"H" if ch == "lower" else "S"}/{me["id"]} ; Principal Clerk session lists {FIRST_NC}-{NOW}', 'raw': raw}
    return pages

def pages_va(prop):
    # Who sits now: the House of Delegates member list (house.vga.virginia.gov/members, "Members of the 2026 Virginia
    # House of Delegates": name, district, member code) and the Senate of Virginia directory
    # (apps.senate.virginia.gov/Senator/index.php: name, district, member code). Both name 2026 special-election winners.
    # House years: the House Clerk's Office history database DOME (history.house.virginia.gov). The 2026 session list
    # (members?session=273) gives each 2026 delegate's DOME id and whether they still serve ("Present"); the member page
    # (members/<id>) has a "service by session" table, one row per session with its district number. A session counts
    # as its year(s) in the House (labels "2014", "1976-1977").
    # Senate years: each senator's page, biography clause "Member of the Senate: 2016-2020, 2024-" (an open end = now).
    # A senator's House years: DOME, found by name search (members?name=<surname>) and a given name; the biography clause
    # "Member of the House: 2010-2016" is the fallback when DOME gives no single match, and is compared with DOME (NOTE).
    # Matching is by surname + a given name where one starts the other; DOME ids are person keys after that.
    import unicodedata
    SUF = ('jr', 'sr', 'ii', 'iii', 'iv')
    fo = lambda s: re.sub(r'[^a-z ]', ' ', unicodedata.normalize('NFKD', (s or '').lower().replace('-', ' ')).encode('ascii', 'ignore').decode())
    toks = lambda s: [w for w in fo(s).split() if w not in SUF and len(w) > 1]
    NICK = {'tom': 'thomas', 'mike': 'michael', 'bob': 'robert', 'rob': 'robert', 'bill': 'william', 'jim': 'james',
            'joe': 'joseph', 'dave': 'david', 'dan': 'daniel', 'chris': 'christopher', 'josh': 'joshua', 'will': 'william',
            'phil': 'phillip', 'sam': 'samuel', 'ted': 'edward', 'tim': 'timothy', 'tony': 'anthony', 'dick': 'richard', 'rick': 'richard'}
    giv = lambda ws: {NICK.get(w, w) for w in ws}
    fits = lambda sur, gv, dsur, dgv: toks(sur) == toks(dsur) and any(x.startswith(y) or y.startswith(x) for x in giv(toks(gv)) for y in giv(toks(dgv)))
    cells = lambda r: [html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', re.sub(r'<br\s*/?>', '; ', c)))).strip() for c in re.findall(r'<td[^>]*>(.*?)</td>', r, flags=re.S)]
    def dome_rows(f):  # a DOME member list: (id, given, surname, member from, last served)
        out = []
        for r in re.findall(r'<tr>(.*?)</tr>', open(f, errors='ignore').read(), flags=re.S):
            m = re.search(r'href="/members/(\d+)"', r)
            if m: c = cells(r); out.append((m.group(1), c[0], c[1], c[2], c[3]))
        return out
    def dome_service(did):  # years in the House, from the member page's service-by-session table
        f = f'{cache}/va-dome-{did}.html'; url = f'https://history.house.virginia.gov/members/{did}'
        fetch(url, f, 15000, 1.5)
        t = open(f, errors='ignore').read()
        i = t.find('service by session')
        if i < 0: sys.exit(f'{url}: no "service by session" table - page changed; refusing to judge')
        rows, years = [], set()
        for r in re.findall(r'<tr>(.*?)</tr>', t[i:], flags=re.S):
            c = cells(r)
            if not c or not re.match(r'\d{4}', c[0]): continue
            ys = [int(y) for y in re.findall(r'\d{4}', c[0])]
            years.update(range(min(ys), max(ys) + 1))
            rows.append((c[0], c[2] if len(c) > 2 else ''))
        return url, rows, years
    def member_from(years, mf, who):  # DOME's "Member From" (the House's start date) moves a start the session table lacks
        # (members seated mid-term in 2014-2015 have no 2014/2015 session rows: Sullivan from September 12, 2014, Pillion
        # from December 19, 2014; their first session row is 2016)
        for seg in mf.split(';'):
            m = re.search(r'\d{4}', seg)
            if not m: notes.append(f'VA {who}: DOME "Member From" segment {seg.strip()!r} has no year; not used'); continue
            y = int(m.group())
            if y in years: continue
            later = [z for z in years if z > y]
            if not later: notes.append(f'VA {who}: DOME "Member From" {seg.strip()!r} is after every session row; not used'); continue
            years.update(range(y, min(later)))
            notes.append(f'VA {who}: DOME session rows start {min(later)}, "Member From" says {seg.strip()!r}: House years from {y}')
        return years
    def merge(ys):
        rr = []
        for y in sorted(ys):
            if rr and rr[-1][1] == y - 1: rr[-1][1] = y
            else: rr.append([y, y])
        return rr
    # who sits now
    fh = f'{cache}/va-house-index.html'; fetch('https://house.vga.virginia.gov/members', fh, 200000, 1.5)
    th = open(fh, errors='ignore').read()
    if 'Members of the 2026 Virginia House of Delegates' not in th: sys.exit('VA House list: not the 2026 House; refusing to judge')
    house = {}
    for code, nm, di in re.findall(r'href="/members/(H\d+)">([^<]+)</a>\s*</h2>.*?District:</span>\s*(\d+)', th, flags=re.S):
        sur, _, gv = html.unescape(nm).partition(',')
        house[di] = (code, sur.strip(), gv.strip(), html.unescape(nm).strip())
    if len(house) < 95: sys.exit(f'VA House list: {len(house)} delegates - not a full chamber; refusing to judge')
    fs = f'{cache}/va-senate-index.html'; fetch('https://apps.senate.virginia.gov/Senator/index.php', fs, 150000, 1.5)
    senate = {}
    for code, nm, di in re.findall(r'memberpage\.php\?id=(S\d+)\s*">\s*([^<]+?)\s*</a>\s*</h5>\s*<span class="senator-chip">\s*District (\d+)', open(fs, errors='ignore').read()):
        senate[di] = (code, html.unescape(nm).strip())
    if len(senate) < 38: sys.exit(f'VA Senate list: {len(senate)} senators - not a full chamber; refusing to judge')
    print(f'VA who sits: House list {len(house)} delegates (vacant: {[d for d in map(str, range(1, 101)) if d not in house]}), Senate list {len(senate)} senators (vacant: {[d for d in map(str, range(1, 41)) if d not in senate]})')
    fd = f'{cache}/va-dome-2026.html'; fetch('https://history.house.virginia.gov/members?session=273&per_page=200', fd, 50000, 1.5)
    if '<option value="273">2026' not in open(fd, errors='ignore').read(): sys.exit('DOME: session 273 is not 2026; refusing to judge')
    d26 = dome_rows(fd)
    present = [r for r in d26 if r[4] == 'Present']
    if len(present) < 95: sys.exit(f'DOME 2026: {len(present)} members marked Present; refusing to judge')
    print(f'VA DOME 2026 session: {len(d26)} rows, {len(present)} Present')
    pages = {}
    used = set()
    for ch, dist in sorted(seats_of(prop)):
        if ch == 'lower':
            if dist not in house:
                pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': fh, 'raw': None}; notes.append(f'VA lower {dist}: no delegate on the House list'); continue
            code, sur, gv, nm = house[dist]
            hits = [r for r in present if fits(sur, gv, r[2], r[1])]
            if len(hits) != 1:
                pages[(ch, dist)] = {'name': nm, 'ranges': {}, 'url': f'https://house.vga.virginia.gov/members/{code}', 'raw': hits}
                notes.append(f'VA lower {dist} {nm}: {len(hits)} DOME 2026 Present rows fit {hits}; no ranges'); continue
            did = hits[0][0]; used.add(did)
            url, rows, years = dome_service(did)
            years = member_from(years, hits[0][3], f'lower {dist} {nm}')
            if not rows or rows[-1][1] != dist: notes.append(f'VA lower {dist} {nm}: DOME {did} newest session row {rows[-1] if rows else None} is not district {dist} - read by hand')
            if any(not r[1] for r in rows): notes.append(f'VA lower {dist} {nm}: DOME {did} sessions without a district number: {[r[0] for r in rows if not r[1]]} (years still counted)')
            ranges = {'lower': merge(years)} if years else {}
            if len(ranges.get('lower', [])) > 1: notes.append(f'VA lower {dist} {nm}: House service with a gap {ranges["lower"]} (DOME {did})')
            pages[(ch, dist)] = {'name': nm, 'ranges': ranges, 'url': url,
                                 'raw': {'dome 2026 row': hits[0], 'sessions (label, district)': rows}}
        else:
            if dist not in senate:
                pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': fs, 'raw': None}; notes.append(f'VA upper {dist}: no senator on the Senate list'); continue
            code, nm = senate[dist]
            url = f'https://apps.senate.virginia.gov/Senator/memberpage.php?id={code}'
            f = f'{cache}/va-senate-{code}.html'; fetch(url, f, 30000, 1.5)
            t = text(f)
            if f'District {dist}' not in t: notes.append(f'VA upper {dist} {nm}: member page does not say District {dist} - read by hand')
            b = re.search(r' Biography (.*?) District \d+ Description', t)
            clauses = [c.strip() for c in re.split(r';', b.group(1)) if re.match(r'\s*Member of the (Senate|House)\s*:', c)] if b else []
            ranges, bio_house, raw = {}, [], {'bio clauses': clauses}
            for c in clauses:
                cm = re.match(r'Member of the (Senate|House)\s*:\s*(.*)$', c)
                body = cm.group(2)
                segs = re.findall(r'(\d{4})\s*(?:([-–])\s*(\d{4})?)?', body)
                if not segs or re.sub(r'[\d\s,\-–]', '', body): notes.append(f'VA upper {dist} {nm}: cannot read clause {c!r}'); continue
                rr = [[int(a), int(z) if z else (NOW if dash else int(a))] for a, dash, z in segs]
                if cm.group(1) == 'Senate': ranges.setdefault('upper', []).extend(rr)
                else: bio_house.extend(rr)
            if not clauses: notes.append(f'VA upper {dist} {nm}: no "Member of the Senate/House:" clause in the biography')
            if 'upper' not in ranges: notes.append(f'VA upper {dist} {nm}: biography gives no Senate years')
            gv, _, sur = nm.rpartition(' ')
            if sur.lower().strip('.') in SUF: gv, _, sur = gv.rpartition(' ')
            nf = f'{cache}/va-dome-name-{fo(sur).strip().replace(" ", "_")}.html'
            fetch(f'https://history.house.virginia.gov/members?name={urllib.parse.quote(sur)}&per_page=100', nf, 25000, 1.5)
            # a compound surname ("Williams Graves", "Carroll Foy"): DOME's surname is the end of the Senate's full name
            T = toks(nm)
            sfit = lambda r: (lambda S: len(S) > 0 and T[-len(S):] == S and any(x.startswith(y) or y.startswith(x) for x in giv(T[:-len(S)]) for y in giv(toks(r[1]))))(toks(r[2]))
            dh = [r for r in dome_rows(nf) if sfit(r) and re.search(r'(19[5-9]\d|20\d\d)', r[4] + r[3])]
            raw['dome name matches'] = dh; raw['bio house'] = bio_house
            if len(dh) == 1:
                durl, rows, years = dome_service(dh[0][0])
                years = member_from(years, dh[0][3], f'upper {dist} {nm}')
                ranges['lower'] = merge(years); raw['dome sessions (label, district)'] = rows; raw['dome url'] = durl
                if merge(set(y for a, z in bio_house for y in range(a, z + 1))) != ranges['lower']:
                    notes.append(f'VA upper {dist} {nm}: House years DOME {ranges["lower"]} vs biography {bio_house} (DOME {dh[0][0]} used)')
            elif bio_house:
                ranges['lower'] = bio_house
                notes.append(f'VA upper {dist} {nm}: DOME name search gave {len(dh)} fitting members {dh}; biography House years {bio_house} used')
            elif dh:
                notes.append(f'VA upper {dist} {nm}: DOME name search gave {len(dh)} fitting members {dh} and the biography names no House service; no House years')
            pages[(ch, dist)] = {'name': nm, 'ranges': ranges, 'url': url, 'raw': raw}
    left = [r for r in present if r[0] not in used]
    if left: notes.append(f'VA DOME 2026 Present rows not joined to a delegate seat we hold: {left}')
    return pages

FIRST_WI = 2013  # the earliest biennium docs.legis.wisconsin.gov/legislators/N holds ("limited to the 2013 biennium forward")
WI_BIEN = (NOW - 1) // 2 * 2 + 1  # the current biennium starts in the odd year: 2025 = 2025-2026

def pages_wi(prop):
    # Who sits now: the Legislature's member lists for the current biennium (docs.legis.wisconsin.gov/2025/legislators/
    # assembly and /senate, one card per district with the member's 2025 record id). No 2027 list exists yet
    # (docs.legis.wisconsin.gov/2027/legislators/assembly answers "Page not found" on 2026-12-05): the members elected in
    # November 2026 take office in January 2027, and the lists still show the 2025-2026 members.
    # Service, 2013 on: the Legislature's "Legislator Histories" (docs.legis.wisconsin.gov/legislators, one page per person:
    # "Representative X in 2023 Assembly District 45"), every biennium Y (odd) the person sat in, read as years [Y, Y+1].
    # Every history page in the index is read, so (a) a seat's page is the one holding the member's 2025 record id, never a
    # name match, and (b) anyone else with a 2025-biennium entry (a member who left during the term) is reported.
    # Service before 2013: the Wisconsin Blue Book 2025-2026 (Legislative Reference Bureau), chapter "State legislators"
    # (030_state_legislators.pdf), biographies, "Previous office:" and "Current office:" (prose, election years: "Elected to
    # Assembly 2010-16" = elected Nov 2010..Nov 2016 = served 2011..2018; a Senate term is 4 years; "in April 2021 special
    # election" = served from 2021). Blue Book years up to 2012 are added to the history years; Blue Book years from 2013
    # are only compared with the history pages (a disagreement is a NOTE). Every Blue Book sentence read is printed.
    # The PDF is read with pdftotext in stream order; each biography is bounded by its "Name, Assembly|Senate District N"
    # heading (located by the party line under it) and paired with its seat by that heading; its Contact e-mail must carry
    # the member's surname, and the Blue Book name must carry the roster surname.
    fold1 = lambda s: re.sub(r'[^a-z ]', ' ', html.unescape(s or '').lower().replace('-', ' ').replace('’', '').replace("'", ''))
    sur = lambda n: ([w for w in fold1(n).split() if w not in ('jr', 'sr', 'ii', 'iii', 'iv')] or [''])[-1]
    # 1. who sits now
    roster = {}
    for ch, f0 in (('lower', 'assembly'), ('upper', 'senate')):
        url = f'https://docs.legis.wisconsin.gov/{WI_BIEN}/legislators/{f0}'
        f = f'{cache}/wi-{f0}-list.html'; fetch(url, f, 80000, 1.5)
        x = open(f, errors='ignore').read()
        for b in re.split(r'<div class="rounded (?:odd|even)"', x)[1:]:
            m = re.search(r'id="district(\d+)"', b); n = re.search(r'<strong><a [^>]*>([^<]+)</a></strong>', b)
            i = re.search(rf'href="/{WI_BIEN}/legislators/{f0}/(\d+)">Details', b)
            if not (m and n and i): notes.append(f'WI {f0} list: card not read: {re.sub(r"<[^>]+>", " ", b)[:120]!r}'); continue
            last, _, first = html.unescape(n.group(1)).partition(',')
            roster.setdefault((ch, m.group(1)), []).append((f'{first.strip()} {last.strip()}', i.group(1), url))
    nh = sum(1 for k in roster if k[0] == 'lower'); ns = sum(1 for k in roster if k[0] == 'upper')
    if nh != 99 or ns != 33: sys.exit(f'WI {WI_BIEN} lists: {nh} Assembly / {ns} Senate districts - not a full legislature; refusing to judge')
    # 2. the Legislator Histories, all of them
    f = f'{cache}/wi-legislators-index.html'; fetch('https://docs.legis.wisconsin.gov/legislators', f, 25000, 1.5)
    idx = re.findall(r'href="/legislators/(\d+)">([^<]+)<', open(f, errors='ignore').read())
    if len(idx) < 300: sys.exit(f'WI legislator index: {len(idx)} people - not the full index; refusing to judge')
    hist, by_rec, empty = {}, {}, []
    for hid, hname in idx:
        hf = f'{cache}/wi-hist-{hid}.html'; fetch(f'https://docs.legis.wisconsin.gov/legislators/{hid}', hf, 9000, 1.2)
        hx = open(hf, errors='ignore').read()
        if 'has been elected to over time' not in hx: sys.exit(f'WI legislators/{hid}: not a legislator history page; refusing to judge')
        ents = re.findall(r'href="/document/legislator/(\d{4})/(\d+)">(Representative|Senator) ([^<]*?) in (\d{4}) (Assembly|Senate) District (\d+)</a>', hx)
        if not ents: empty.append(f'{hid} {html.unescape(hname)}')
        hist[hid] = (html.unescape(hname), ents)
        for y, rid, t, nm, y2, body, dist in ents:
            if y != y2 or (t == 'Senator') != (body == 'Senate'): notes.append(f'WI legislators/{hid}: entry not consistent: {(y, rid, t, nm, y2, body, dist)}')
            by_rec.setdefault((y, rid), set()).add(hid)
    if empty: notes.append(f'WI: {len(empty)} history pages list no biennium (service before {FIRST_WI} only, or not yet seated); none is a current member: {empty}')
    cur_ids = {rid for v in roster.values() for _, rid, _ in v}
    for hid, (hname, ents) in hist.items():  # a 2025-biennium entry for someone not on the current lists: left during the term
        for y, rid, t, nm, y2, body, dist in ents:
            if int(y) == WI_BIEN and rid not in cur_ids: notes.append(f'WI: {hname} (legislators/{hid}) has a {WI_BIEN} entry "{t} {nm} {body} District {dist}" but is not on the current lists - read by hand')
    # 3. the Blue Book biographies
    pf = f'{cache}/wi-bb-2025-030.pdf'
    fetch('https://docs.legis.wisconsin.gov/misc/lrb/blue_book/2025_2026/030_state_legislators.pdf', pf, 10_000_000, 1.5)
    tf = f'{cache}/wi-bb-2025-030.txt'
    if not os.path.exists(tf): subprocess.run(['pdftotext', pf, tf], check=True)
    L = [re.sub(r'[\x00-\x08\x0b-\x1f]', ' ', l).strip() for l in open(tf, errors='ignore').read().split('\n')]
    heads = []
    for i, l in enumerate(L):
        if l in ('Republican', 'Democrat', 'Independent') and i >= 1:
            prev = [j for j in range(i - 1, max(i - 6, -1), -1) if L[j]][:2]  # the 1-2 non-blank lines above
            for k in (1, 2):
                hd = ' '.join(L[j] for j in sorted(prev[:k]))
                m = re.fullmatch(r'(.+?),? (Senate|Assembly) District (\d+)', hd)
                if m: heads.append((min(prev[:k]), m)); break
            else: notes.append(f'WI Blue Book: party line {i} without a heading: {L[i - 2:i]!r}')
    bb = {}
    for k, (i, m) in enumerate(heads):
        j = heads[k + 1][0] if k + 1 < len(heads) else len(L)
        b = re.sub(r'\s+', ' ', re.sub(r'Elected officials: Legislature \| \d+|\d+ \| Wisconsin Blue Book 2025–2026', ' ', ' '.join(L[i:j])))
        pv = re.search(r'Previous office: (.*?)(?= Current office:| Contact:|$)', b)
        cu = re.search(r'Current office: (.*?)(?= Committee assignments| Leadership positions| Additional appointments| Contact:|$)', b)
        em = re.search(r'Contact: (\S+)@legis\.wisconsin\.gov', b)
        bb.setdefault(('upper' if m.group(2) == 'Senate' else 'lower', m.group(3)), []).append(
            {'name': m.group(1), 'prev': pv and pv.group(1).strip(), 'cur': cu and cu.group(1).strip(), 'email': em and em.group(1)})
    if len(bb) != 132: notes.append(f'WI Blue Book: {len(bb)} seats with a biography (132 expected)')

    def yexp(a, b):  # '2010', '16' -> 2016 ; '2005', '8' -> 2008
        return int(a[:4 - len(b)] + b)
    def bb_ranges(who, prev, cur, ch_now):
        out, said, read = {}, [], 0
        add = lambda c, a, z: out.setdefault(c, []).append([a, min(z, NOW)])
        for part, txt in (('prev', prev), ('cur', cur)):
            for sent in re.split(r'(?<=[.)])\s+(?=[A-Z])', txt or ''):
                for cl in sent.rstrip('.').split(';'):
                    cl = cl.strip()
                    if not cl: continue
                    s = re.sub(r'^(?:Elected|Reelected)(?: to)?(?: the)? ', '', cl)
                    m = re.match(r'(Assembly|Senate)\b ?(.*)', s)
                    if cl.startswith('Reelected'):
                        said.append(f'{part}: {cl!r} -> continuation, not used'); continue
                    if not m:
                        said.append(f'{part}: {cl!r} -> another body, ignored'); continue
                    c = 'upper' if m.group(1) == 'Senate' else 'lower'; T = 4 if c == 'upper' else 2; r = m.group(2).strip()
                    g = None
                    if part == 'cur' and c != ch_now: said.append(f'{part}: {cl!r} -> current office in the other chamber; not used'); continue
                    if (g := re.fullmatch(r'since (?:November )?(\d{4})', r)) and part == 'cur': add(c, int(g.group(1)) + 1, NOW)
                    elif g := re.fullmatch(r'in ([A-Z][a-z]+) (\d{4}) special election', r):
                        y = int(g.group(2)); add(c, y, NOW if part == 'cur' else y)
                        if part == 'prev': notes.append(f'WI {who}: previous-office special election {cl!r} read as the year {y} only')
                    elif g := re.fullmatch(r'(\d{4})[–-] ?(\d{1,4})(?: \(resigned \d{1,2}/\d{1,2}/(\d{2})\))?', r):
                        z = yexp(g.group(1), g.group(2)) + T
                        if g.group(3): z = 2000 + int(g.group(3))
                        add(c, int(g.group(1)) + 1, NOW if part == 'cur' else z)
                    elif re.fullmatch(r'\d{4}(?:, \d{4})*', r):
                        for y in map(int, r.split(', ')): add(c, y + 1, NOW if part == 'cur' else y + T)
                    elif g := re.fullmatch(r'(?:[A-Z][a-z]+ )?(\d{4}) \(special election\)', r):
                        y = int(g.group(1)); add(c, y, NOW if part == 'cur' else y)
                        if part == 'prev': notes.append(f'WI {who}: previous-office special election {cl!r} read as the year {y} only')
                    elif re.match(r'[A-Z][a-z]+ [A-Z]', r): said.append(f'{part}: {cl!r} -> a leadership title, not used'); continue
                    else:
                        said.append(f'{part}: {cl!r} -> NOT READ'); notes.append(f'WI {who}: Blue Book clause not read: {cl!r}'); continue
                    read += 1; said.append(f'{part}: {cl!r} -> {c} {out[c][-1]}')
        for c in out:
            mm = []
            for a, z in sorted(out[c]):
                if mm and a <= mm[-1][1] + 1: mm[-1][1] = max(mm[-1][1], z)
                else: mm.append([a, z])
            out[c] = mm
        return out, said, read

    def years(rr): return {y for a, z in rr for y in range(a, z + 1)}
    def spans(ys):
        r = []
        for y in sorted(ys):
            if r and r[-1][1] == y - 1: r[-1][1] = y
            else: r.append([y, y])
        return r
    pages, nothing = {}, []
    for ch, dist in sorted(seats_of(prop)):
        cur = roster.get((ch, dist), [])
        if len(cur) != 1:
            pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': None, 'raw': cur}; notes.append(f'WI {ch} {dist}: list shows {cur or "no member"}'); continue
        name, rid, lurl = cur[0]
        hids = sorted(by_rec.get((str(WI_BIEN), rid), set()))
        if len(hids) != 1:
            pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': lurl, 'raw': hids}
            notes.append(f'WI {ch} {dist} {name}: {len(hids)} history pages hold the {WI_BIEN} record {rid}; not judged'); continue
        hid = hids[0]; hname, ents = hist[hid]
        mine = [e for e in ents if int(e[0]) == WI_BIEN and e[1] == rid]
        if not mine or mine[0][5] != ('Senate' if ch == 'upper' else 'Assembly') or mine[0][6] != dist:
            notes.append(f'WI {ch} {dist} {name}: history page {hid} gives {mine} for the {WI_BIEN} record; not judged'); name = None
        hy = {}
        for y, _, _, _, _, body, _ in ents:
            if int(y) > NOW: continue
            c = 'upper' if body == 'Senate' else 'lower'
            hy.setdefault(c, set()).update({int(y), min(int(y) + 1, NOW)})
        # the Blue Book biography for this seat
        bs = bb.get((ch, dist), [])
        bio = [x for x in bs if sur(x['name']) == sur(name or hname) or sur(name or hname) in fold1(x['name']).split()]
        braw = None; bry = {}
        if len(bio) != 1:
            notes.append(f'WI {ch} {dist} {name}: Blue Book 2025-2026 biography for the seat: {[x["name"] for x in bs]}; pre-{FIRST_WI} years not read')
        else:
            x = bio[0]
            if not x['email'] or sur(name) not in fold1(x['email']).replace(' ', ''):
                notes.append(f'WI {ch} {dist} {name}: Blue Book Contact e-mail {x["email"]!r} lacks the surname - pairing read by hand')
            bry, said, nread = bb_ranges(f'{ch} {dist} {name}', x['prev'], x['cur'], ch)
            for s in said: print(f'  WI bio: {ch} {dist} {x["name"]}: {s}')
            if not nread: nothing.append(f'{ch} {dist} {x["name"]}'); notes.append(f'WI {ch} {dist} {name}: Blue Book biography yields no legislative years')
            braw = {'blue_book_name': x['name'], 'previous office': x['prev'], 'current office': x['cur'], 'blue book ranges': bry}
            for c in set(bry) | set(hy):  # cross-check from FIRST_WI to the year the Blue Book was written (2025)
                a = {y for y in years(bry.get(c, [])) if FIRST_WI <= y <= WI_BIEN}; b = {y for y in hy.get(c, set()) if FIRST_WI <= y <= WI_BIEN}
                if a != b: notes.append(f'WI {ch} {dist} {name}: {c} {FIRST_WI}-{WI_BIEN}: Blue Book years {spans(a)} vs history pages {spans(b)} - read by hand')
        ranges = {}
        for c in set(hy) | set(bry):
            ys = set(hy.get(c, set())) | {y for y in years(bry.get(c, [])) if y < FIRST_WI}
            # a member who entered during a biennium (special election) is listed for the whole biennium: where the Blue
            # Book's first year in the chamber is the second year of the first history biennium, start there
            if hy.get(c) and bry.get(c) and min(ys) >= FIRST_WI and bry[c][0][0] == min(ys) + 1 and min(ys) % 2 == 1:
                notes.append(f'WI {ch} {dist} {name}: {c} starts {bry[c][0][0]} (Blue Book), inside the history biennium {min(ys)}'); ys.discard(min(ys))
            if ys: ranges[c] = spans(ys)
        for c, r in ranges.items():
            if r[0][0] == FIRST_WI and not any(y < FIRST_WI for y in years(bry.get(c, []))) and len(bio) != 1:
                notes.append(f'WI {ch} {dist} {name}: {c} service reaches {FIRST_WI} (the first history biennium) and no Blue Book biography; may start earlier')
        if any(len(r) > 1 for r in ranges.values()): notes.append(f'WI {ch} {dist} {name}: service with a gap {ranges} - read by hand')
        pages[(ch, dist)] = {'name': name, 'ranges': ranges,
                             'url': f'{lurl} ; https://docs.legis.wisconsin.gov/legislators/{hid} ; Blue Book 2025-2026 030_state_legislators.pdf',
                             'raw': {'history': [f'{e[2]} {e[3]} in {e[0]} {e[5]} District {e[6]}' for e in ents], 'blue_book': braw}}
    print(f'WI Blue Book: {len(nothing)} biographies gave no legislative years: {nothing}')
    return pages

FIRST_CO = 2016  # the earliest session roster leg.colorado.gov serves (legislators?sess=2016a)
def pages_co(prop):
    # Who sits: the leg.colorado.gov legislator list for the 2026 Regular Session (75th General Assembly; the 76th is
    # sworn in January 2027); rows with a note ("resigned as of ...") are skipped. Service, three of the General
    # Assembly's own records joined by the leg.colorado.gov person slug or by seat:
    #  1. the per-session legislator lists (legislators?sess=YYYYa, 2016-2026): a person listed for session Y was a
    #     member in Y. 🔴 These older lists print each person's CURRENT title and district, not the ones held in Y
    #     (2016's list calls Jessie Danielson "Senator, 22"; she sat in the House then), so they give years, never a chamber.
    #  2. the Legislative Council Staff term-limit lists (content.leg.colorado.gov, 2026 House and Senate PDFs): the
    #     date each member was sworn in to the current chamber (kept across a district change in that chamber: Duran,
    #     McCluskie 01/04/19), plus footnotes naming earlier stints in the same chamber (Woog, House 2021-2022).
    #  3. for member years before that date, the chamber title on the member's bill sponsorships for the first and last
    #     year of each run of years (member page filtered by session: "Rep. A. Benavidez" on SB18 bills). A run whose two
    #     ends disagree, or which shows no title, is a NOTE and is not assigned.
    # The Legislator History Database (www.leg.state.co.us/lcs/leghist.nsf) sits behind a Cloudflare browser challenge
    # (HTTP 403 to curl, 2026-12-05) and is not read.
    ROW = (r'data-label="Title">\s*<span>([^<]*)</span>\s*</td>\s*<th[^>]*>\s*<span>\s*<a[^>]*href="/legislators/([^"]+)">'
           r'([^<]*)</a>\s*(?:<div class=.mb-0.>([^<]*)</div>)?\s*</span>\s*</th>\s*<td data-label="District">\s*<span>([^<]*)</span>')
    ga, rosters = {}, {}
    for y in range(FIRST_CO, NOW + 1):
        url = f'https://leg.colorado.gov/legislators?sess={y}a'
        f = f'{cache}/co-roster-{y}a.html'; fetch(url, f, 100000, 1.5)
        t = open(f, errors='ignore').read()
        sel = re.search(r'<option[^>]*selected="selected" value="/legislators\?sess=([^"]+)"', t)
        if not sel or sel.group(1) != f'{y}a': sys.exit(f'{url}: the page is not the {y} Regular Session list')
        rows = [tuple(html.unescape(x).strip() for x in r) for r in re.findall(ROW, t, re.S)]
        if len(rows) < 100: sys.exit(f'{url}: {len(rows)} members (< 100) - markup changed; refusing to judge')
        rosters[y] = rows
        for r in rows: ga.setdefault(r[1], set()).add(y)
    tl, foot = {}, {}
    for ch, name, url in (('lower', 'house', 'https://content.leg.colorado.gov/sites/default/files/2026-house-term-limits-updated-0204-accessible.pdf'),
                          ('upper', 'senate', 'https://content.leg.colorado.gov/sites/default/files/2026-senate-term-limits-updated-0326-accessible.pdf')):
        f = f'{cache}/co-2026-{name}-term-limits.pdf'; fetch(url, f, 50000, 1.5)
        t = subprocess.run(['pdftotext', '-layout', f, '-'], capture_output=True, text=True, check=True).stdout.replace('\f', '\n')
        if 'TERM LIMIT INFORMATION' not in t: sys.exit(f'{url}: not the term-limit list')
        for m in re.finditer(r'^\s*([A-Z][^\n]*?, [^\n]*?)\s{2,}(\d+)\s+(?:\d{4}\s+)?(\d\d)/(\d\d)/(\d\d)\b', t, re.M):
            tl[(ch, m.group(2))] = (m.group(1).strip(), 2000 + int(m.group(5)), m.group(0).strip(), url)
        for m in re.finditer(r'(Rep|Sen)\. ([A-Z][\w\' -]+?) served previously in the (House of Representatives|Senate)\s*\(\s*(\d{4})\s*-\s*(\d{4})\s*\)', t):
            foot[m.group(2).strip().lower()] = ('lower' if m.group(3).startswith('House') else 'upper', int(m.group(4)), int(m.group(5)), ' '.join(m.group(0).split()))
    print(f'CO term-limit lists: {len(tl)} rows; footnotes {foot}')

    def title_in(slug, last, y):  # the chamber titles on this member's bill sponsorships in session y
        url = f'https://leg.colorado.gov/legislators/{slug}'
        f = f'{cache}/co-spons-{slug}-{y}.html'
        ok = lambda t: 'Sort By:' in t and ('did not return any results' in t or re.search(r'Showing \d+ - \d+ of \d+', t))
        if not (os.path.exists(f) and ok(open(f, errors='ignore').read())):
            subprocess.run(['curl', '-sL', '-A', UA, '-H', 'Accept: text/vnd.turbo-stream.html, text/html', '-H', 'Turbo-Frame: records-search-tag',
                            '--data-urlencode', f'sessions[]={y} Regular Session', '--data-urlencode', 'show_filters=true', '-o', f, url], check=True)
            time.sleep(1.5)
        t = open(f, errors='ignore').read()
        if not ok(t): sys.exit(f'{url} (POST {y}): {len(t)} bytes, neither a result list nor "no results" - blocked; refusing to judge')
        bills = set(re.findall(r'\b[HS][BJCRM]R?(\d\d)-\d{3,4}\b', t))
        if bills - {f'{y % 100:02d}'}: notes.append(f'CO {slug} {y}: sponsorship page lists bills of other years {sorted(bills)}')
        hits = re.findall(r'\b(Rep|Sen)\. (?:[A-Z]\. ?)*' + re.escape(last) + r'\b', t)
        return {'Rep': 'lower', 'Sen': 'upper'}, sorted(set(hits)), len(hits), bills

    cur = [r for r in rosters[NOW] if not r[3]]
    gone = [r for r in rosters[NOW] if r[3]]
    print(f'CO {NOW} roster: {len(cur)} sitting, skipped {[(r[2], r[4], r[3]) for r in gone]}')
    pages = {}
    want = seats_of(prop)
    for t_, slug, name, _, dist in cur:
        ch = 'upper' if t_ == 'Senator' else 'lower'
        if (ch, dist) in pages: notes.append(f'CO {ch} {dist}: two sitting members ({pages[(ch, dist)]["name"]}, {name})')
        last = name.split(',')[0].strip()
        ys = sorted(ga.get(slug, ()))
        ranges, raw = {}, {'session_lists': ys}
        s = tl.get((ch, dist))
        if not s or last.lower() not in s[0].lower():
            notes.append(f'CO {ch} {dist} {name}: not on the 2026 term-limit list for this seat ({s and s[0]}); no sworn-in date, not assigned')
            pages[(ch, dist)] = {'name': name, 'ranges': {}, 'url': f'https://leg.colorado.gov/legislators/{slug}', 'raw': raw}; continue
        sworn = s[1]; raw['term_limits'] = s[2]
        if ys and sworn < ys[0] and ys[0] > FIRST_CO: notes.append(f'CO {name}: sworn in {sworn} but first on a session list in {ys[0]}')
        ranges[ch] = [[sworn, NOW]]
        if NOW not in ys: notes.append(f'CO {name}: not on the {NOW} session list')
        pre = [y for y in ys if y < sworn]
        fo = foot.get(last.lower())
        if fo:
            raw['footnote'] = fo[3]
            ranges.setdefault(fo[0], []).insert(0, [fo[1], fo[2]])
            pre = [y for y in pre if not fo[1] <= y <= fo[2]]
        runs = []
        for y in pre:
            if runs and y == runs[-1][-1] + 1: runs[-1].append(y)
            else: runs.append([y])
        raw['runs'] = []
        for run in runs:
            seen = {}
            for order in (run, run[::-1]):  # the first and the last year of the run that show a title
                for y in order:
                    if y in seen and seen[y]: break
                    m, tt, n, bills = title_in(slug, last, y)
                    seen[y] = tt; raw['runs'].append(f'{y}: {tt} x{n} (bill-number years {sorted(bills)})')
                    if tt: break
            seen = {y: v for y, v in seen.items() if v} or seen
            chs = {m[x] for v in seen.values() for x in v}
            if len(chs) != 1 or any(not v for v in seen.values()):
                notes.append(f'CO {name}: member {run[0]}-{run[-1]}, sponsorship titles {seen} - chamber not assigned'); continue
            c = chs.pop()
            if len(seen) == 1 and run[0] != run[-1]:
                notes.append(f'CO {name}: {c} {run[0]}-{run[-1]} from one session\'s sponsorship title ({list(seen)[0]}); the other years showed none')
            if run[-1] + 1 == sworn and c == ch:
                notes.append(f'CO {name}: {c} {run[0]}-{run[-1]} runs into the {ch} sworn-in year {sworn} without a footnote - read by hand')
            ranges.setdefault(c, []).append([run[0], run[-1]])
        for c in ranges: ranges[c].sort()
        if ys and ys[0] == FIRST_CO: notes.append(f'CO {name}: on the first session list served ({FIRST_CO}); service may start earlier')
        pages[(ch, dist)] = {'name': name, 'ranges': ranges, 'url': f'https://leg.colorado.gov/legislators/{slug} ; {s[3]} ; legislators?sess=YYYYa', 'raw': raw}
    print(f'CO seats in the proposal with no sitting member on the roster: {sorted(want - set(pages))}')
    print(f'CO roster seats not in the proposal: {sorted((k, v["name"]) for k, v in pages.items() if k not in want)}')
    return pages

def pages_id(prop):
    # Who sits now: the Idaho Legislature's House and Senate membership pages (legislature.idaho.gov/house/house-membership/
    # and /senate/senate-membership/). Idaho terms begin on December 1 after the general election (Idaho Code 67-404), so on
    # 2026-12-05 these list the members of the term 2026-12-01..2028-11-30 (the 2027-2028 Legislature): the cards carry the
    # sessioninfo/2027 directory photos, and returning members' term counts are one more than in the 2026 Legislative
    # Directory (Judy Boyle: 9th Term there, 10th term here). Service: each member page's Profile, "Nth term" (terms in the
    # member's CURRENT, unbroken stint in the chamber they sit in now; a term in which a member was appointed counts, e.g.
    # Ward-Engelking) and "(Served N terms, House|Senate YYYY-YYYY ...)" for every earlier stint (either chamber).
    # Terms are two years in both chambers, so the k-th term now means a first term from Dec 1 of 2026 - 2(k-1): range
    # [2026 - 2(k-1) + 1, NOW]. An earlier stint "House a-b" is taken as [a, b]: a is the election year for a full term
    # (Dec 1) but may be an appointment year, so the range opens on Nov 1 of a - 1 (looser by one year, never wrongly OUTSIDE).
    TERM_START = 2026  # the election year whose term began on 2026-12-01 (the term the membership pages list)
    lists = {}
    for ch, path in (('lower', 'house/house-membership'), ('upper', 'senate/senate-membership')):
        f = f'{cache}/id-{path.split("/")[1]}.html'; fetch(f'https://legislature.idaho.gov/{path}/', f, 100000, 1.5)
        t = open(f, errors='ignore').read()
        if 'sessioninfo/2027/directory/' not in t: sys.exit(f'ID {path}: no 2027 directory photos - not the 2026-2028 term; refusing to judge')
        cards = re.findall(r'<a class="gold" href="https://legislature\.idaho\.gov/legislators/([a-z0-9]+)/">([^<]+)</a>.*?<p>District (\d+)</p>\s*<p>\s*([^<]*?)\s*</p>', t, re.S)
        if len(cards) != (70 if ch == 'lower' else 35): sys.exit(f'ID {path}: {len(cards)} members - not a full chamber; refusing to judge')
        for mid, name, dist, seat in cards:
            if ch == 'lower':
                sm = re.fullmatch(r'Seat ([AB])', seat)
                if not sm: sys.exit(f'ID House card {name!r}: seat {seat!r} not read')
                dist += sm.group(1)
            lists.setdefault((ch, dist), []).append((mid, ' '.join(html.unescape(name).split())))
    # Earlier stints, second source: the 2026 Legislative Directory (the 2025-2026 term; its "(Served ...)" lines). The live
    # member pages dropped one: Ben Adams's page has no "(Served 1 term, House 2020-2022)", the 2026 Directory has it
    # (2026-12-05). Each line is tied to the name line just above it; a member page then gets the union of both.
    DIR_URL = 'https://legislature.idaho.gov/wp-content/uploads/sessioninfo/2026/directory/Legislative_Directory.pdf'
    df = f'{cache}/id-dir-2026.pdf'; fetch(DIR_URL, df, 1000000, 1.5)
    dl = subprocess.run(['pdftotext', '-layout', df, '-'], capture_output=True, text=True, check=True).stdout.split('\n')
    import unicodedata
    fold = lambda s: re.sub(r'[^a-z ]', ' ', unicodedata.normalize('NFKD', (s or '').lower().replace('-', ' ')).encode('ascii', 'ignore').decode())
    dserved = []
    for i, l in enumerate(dl):
        if '(Served' not in l: continue
        sv = re.search(r'\((Served[^)]*)\)', ' '.join(x.strip() for x in dl[i:i + 3]))
        nm = None
        for j in range(i - 1, max(i - 8, 0), -1):
            if re.search(r'\([RDI]\)', dl[j]):
                nm = dl[j].split('(')[0] if re.search(r'[A-Z][a-z]+ +\S*[A-Z]', dl[j].split('(')[0].replace('anchor', ' ')) else dl[j - 1] + ' ' + dl[j].split('(')[0]
                break
        if not sv or not nm: notes.append(f'ID 2026 Directory line {i}: "(Served" line not tied to a name: {l.strip()!r}'); continue
        dserved.append((set(fold(nm.replace('anchor', ' ')).split()), ' '.join(sv.group(1).split())))
    if len(dserved) < 15: sys.exit(f'ID 2026 Directory: {len(dserved)} "(Served" lines - not read; refusing to judge')
    pages = {}
    for ch, dist in sorted(seats_of(prop)):
        mems = lists.get((ch, dist), [])
        if len(mems) != 1:
            pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': None, 'raw': mems}
            notes.append(f'ID {ch} {dist}: membership page shows {mems or "no member"}'); continue
        mid, name = mems[0]
        url = f'https://legislature.idaho.gov/legislators/{mid}/'
        f = f'{cache}/id-member-{mid}.html'; fetch(url, f, 100000, 1.5)
        x = open(f, errors='ignore').read()
        h1 = re.search(r'<h1 class="(house|senate)">(Representative|Senator) (.+?) \(', x)
        pd = re.search(r'<section class="legislator-info" id="ProfileDiv">(.*?)</section>', x, re.S)
        if not h1 or not pd: sys.exit(f'ID {url}: no title or Profile section - page changed; refusing to judge')
        if (h1.group(2) == 'Senator') != (ch == 'upper'): notes.append(f'ID {ch} {dist}: page title {h1.group(2)} on a {ch} seat')
        prof = html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', re.sub(r'<sup>(st|nd|rd|th)</sup>', r'\1', pd.group(1))))).replace('\xa0', ' ')
        pdist = re.search(r'District (\d+)', prof); pseat = re.search(r'House Seat ([AB])', prof)
        if not pdist or pdist.group(1) + (pseat.group(1) if ch == 'lower' and pseat else '') != dist:
            notes.append(f'ID {ch} {dist} {name}: member page says {pdist and pdist.group(0)} {pseat and pseat.group(0)}; not used')
            pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': url, 'raw': prof}; continue
        ranges = {}
        tm = re.findall(r'\b(\d{1,2})(?:st|nd|rd|th) [Tt]erm\b', prof)
        if len(tm) == 1:
            k = int(tm[0]); a = TERM_START - 2 * (k - 1) + 1
            ranges.setdefault(ch, []).append([a, max(NOW, a)])
        else: notes.append(f'ID {ch} {dist} {name}: term count not read ({tm}); current stint unassigned')
        served = [' '.join(s.split()) for s in re.findall(r'\(\s*(Served[^()]*)\)', prof)]
        nw = fold(name).split()
        dsv = [s for w, s in dserved if nw[-1] in w and nw[0] in w]
        for s in dsv:
            if s not in served: notes.append(f'ID {ch} {dist} {name}: 2026 Directory has "({s})", the member page does not; used'); served.append(s)
        raw = {'term': tm, 'served': served}
        for sv in served:
            parts = re.split(r'(?=Served )', sv)
            for part in (p.strip(' ;,') for p in parts if p.strip(' ;,')):
                m = re.fullmatch(r'Served (\d+) terms?, (House|Senate) (\d{4}) ?- ?(\d{4})', part)
                if not m: notes.append(f'ID {ch} {dist} {name}: earlier-service text not read: {part!r}'); continue
                n, c, a, b = int(m.group(1)), 'upper' if m.group(2) == 'Senate' else 'lower', int(m.group(3)), int(m.group(4))
                if not (a <= b <= NOW): notes.append(f'ID {ch} {dist} {name}: earlier-service years not read: {part!r}'); continue
                if abs((b - a) - 2 * n) > 1: notes.append(f'ID {ch} {dist} {name}: {part!r}: {n} term(s) but {b - a} years - read by hand')
                ranges.setdefault(c, []).append([a, b])
        if re.search(r'\(\s*(?!Served)[^()]*\b(House|Senate)\b[^()]*\d{4}', prof.split('About ')[0]):
            notes.append(f'ID {ch} {dist} {name}: a parenthesis with House/Senate years that is not a "Served" line: {prof.split("About ")[0]!r}')
        for c in ranges: ranges[c].sort()
        pages[(ch, dist)] = {'name': h1.group(3) if h1 else name, 'ranges': ranges, 'url': url, 'raw': raw}
    return pages

KS_BIEN = 'b2025_26'   # the 2025-2026 biennium: the members sitting now (new House terms begin in January 2027)
KS_PREV = 'b2023_24'   # the biennium before, used only for a member page with no "Terms" card

def pages_ks(prop):
    # kslegislature.gov sits behind a Cloudflare JavaScript challenge that refuses curl even with a full browser header
    # set (HTTP 403 "Just a moment...", 2026-12-05), so the pages are BROWSER-CAPTURED into cache/ks-capture-<bien>.json:
    # {captured_at, rosters: {path: {status, html}}, members: {path: {status, html}}} (fetched in-page, same origin, 1.2 s
    # apart). Who sits: the cards on the 2025-2026 House "Representatives" and Senate "Senators" lists; service: the
    # "Terms" card on each member page ("House 1993–Present", "Senate 2003–2004"), years per chamber.
    def load(b):
        f = f'{cache}/ks-capture-{b}.json'
        if not os.path.exists(f): sys.exit(f'KS: {f} missing - capture it in a browser first; refusing to judge')
        d = json.load(open(f))
        return json.loads(d) if isinstance(d, str) else d
    def cards(cap, b):
        out = {}
        for ch, path in (('lower', f'/{b}/house/representatives/'), ('upper', f'/{b}/senate/senators/')):
            r = cap['rosters'].get(path)
            if not r or r['status'] != 200 or len(r['html']) < 50000: sys.exit(f'KS {path}: not captured whole; refusing to judge')
            got = re.findall(r'<a class="rep-card" href="(/' + b + r'/legislators/(?:rep|sen)_[a-z0-9_]+/)">.*?<div class="name">([^<]*)</div>.*?<div class="district">District (\d+)', r['html'], re.S)
            if len({u for u, _, _ in got}) < (120 if ch == 'lower' else 39): sys.exit(f'KS {path}: {len(got)} cards - not a full chamber; refusing to judge')
            for u, nm, dist in got: out.setdefault((ch, dist), []).append((u, html.unescape(nm)))
        return out
    cap = load(KS_BIEN); now = cards(cap, KS_BIEN); prev = cards(load(KS_PREV), KS_PREV)
    prev_urls = {u.split('/')[-2]: c for c, l in prev.items() for u, _ in l}
    print(f'KS capture {KS_BIEN} taken {cap["captured_at"]}: {sum(len(v) for v in now.values())} roster cards')
    pages = {}
    for ch, dist in sorted(seats_of(prop)):
        mems = now.get((ch, dist), [])
        if len(mems) != 1:
            pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': None, 'raw': mems}
            notes.append(f'KS {ch} {dist}: the {KS_BIEN} list shows {mems or "no member (vacant)"}'); continue
        u, card = mems[0]; url = 'https://www.kslegislature.gov' + u
        r = cap['members'].get(u)
        if not r or r['status'] != 200 or len(r['html']) < 30000 or 'leg-card' not in r['html']: sys.exit(f'KS {u}: member page not captured whole; refusing to judge')
        h = r['html']
        name = html.unescape((re.search(r'<title>(.*?) &mdash; Kansas Legislature</title>', h) or [None, ''])[1]).strip() or None
        hd = re.search(r'>\s*(House|Senate) &mdash; District (\d+)', h)
        if not hd or ('upper' if hd.group(1) == 'Senate' else 'lower') != ch or hd.group(2) != dist:
            notes.append(f'KS {ch} {dist}: member page {u} heading {hd and hd.group(0)!r} does not match the list; not used'); name = None
        tm = re.search(r'leg-card-heading">Terms</h3>(.*?)</div>\s*</div>', h, re.S)
        rows = re.findall(r'class="label">([^<]*)</span>\s*<span class="value">([^<]*)</span>', tm.group(1)) if tm else []
        ranges, raw = {}, [f'{a} {b}' for a, b in rows]
        for lab, val in rows:
            c = {'house': 'lower', 'senate': 'upper'}.get(lab.strip().lower())
            m = re.fullmatch(r'(\d{4})\s*[–-]\s*(\d{4}|Present)', val.strip())
            if not c or not m: notes.append(f'KS {u}: Terms row not read: {lab!r} {val!r}'); continue
            ranges.setdefault(c, []).append([int(m.group(1)), year2(m.group(1), m.group(2))])
        for c in ranges:  # the card repeats and overlaps rows (Sawyer: 1987–1992, 1991–1992, 1993–1998): merge
            mr = []
            for a, b in sorted(ranges[c]):
                if mr and a <= mr[-1][1] + 1: mr[-1][1] = max(mr[-1][1], b)
                else: mr.append([a, b])
            ranges[c] = mr
        if not rows:
            # No Terms card. Fall back to the biennium lists the site still serves: on the 2025-2026 list only, the member
            # served in 2025-2026 and no earlier biennium is in question; on the 2023-2024 list too, earlier service cannot
            # be read here, so fail closed.
            key = u.split('/')[-2]
            if key in prev_urls:
                notes.append(f'KS {ch} {dist} {name}: no Terms card; also on the {KS_PREV} list, earlier service unknown - not judged')
            else:
                ranges = {ch: [[2025, 2026]]}; raw = [f'no Terms card; on the {KS_BIEN} {ch} list, not on the {KS_PREV} lists']
                notes.append(f'KS {ch} {dist} {name}: no Terms card; {ch} 2025-2026 from the biennium lists only')
        if ranges and ch not in ranges: notes.append(f'KS {ch} {dist} {name}: Terms card lists no service in the chamber the member sits in')
        if any(len(rr) > 1 for rr in ranges.values()): notes.append(f'KS {ch} {dist} {name}: service with a gap {ranges} - read by hand')
        pages[(ch, dist)] = {'name': name, 'ranges': ranges, 'url': url, 'raw': raw}
    return pages

def pages_nv(prop):
    # Who sits: the Nevada Legislature's "Current" member lists (www.leg.state.nv.us/App/Legislator/A/Assembly|Senate/Current).
    # Terms begin the day after the general election (2026-11-04), so the members sitting now are the 2027 (84th) session's.
    # The reader checks that the Current list names the same member per district as the 84th2027 list (and not the
    # 83rd2025 list), and reads the list's own vacancy remarks (Senate 6: Cannizzaro resigned 2026-11-20).
    # Service: each member page's "Legislative Service" block, the Legislative Counsel Bureau's legislative-manual lines
    # "Nevada Assembly, 2015-2016 and 2021-2027 (first elected ...)" / "Nevada Senate, 2022–Present (...)". The years are
    # written two ways on one site (session years "2021-2027", or calendar years "2010–2022"); both are taken as written:
    # a range opens Nov 1 of the year before its first year, which covers an election-day start either way. Only lines
    # that begin "Nevada Senate," or "Nevada Assembly," count; leadership posts, commissions and other bodies are ignored.
    base = 'https://www.leg.state.nv.us/App/Legislator/A'
    ent = lambda s: html.unescape(s).strip()
    pages, roster = {}, {}
    for chn in ('Assembly', 'Senate'):
        lists = {}
        for sess in ('Current', '84th2027', '83rd2025'):
            f = f'{cache}/nv-list-{chn}-{sess}.html'; fetch(f'{base}/{chn}/{sess}', f, 40000, 1.5)
            rows = re.findall(r'<td data-order="([^"]*)" class="text-center">\s*(?:<span[^>]*>.*?)?</td>\s*<td data-order="[^"]*" class="text-center">.*?</td>\s*<td data-order="No\. (\d+)"', open(f, errors='ignore').read(), re.S)
            lists[sess] = {int(d): ent(n) for n, d in rows}
            if len(rows) != len(lists[sess]): sys.exit(f'NV {chn} {sess}: {len(rows)} rows for {len(lists[sess])} districts; refusing to judge')
        cur, new, old = lists['Current'], lists['84th2027'], lists['83rd2025']
        if len(cur) != (42 if chn == 'Assembly' else 21) or cur != new: sys.exit(f'NV {chn}: Current list ({len(cur)}) is not the 84th (2027) list; refusing to judge')
        changed = sorted(d for d in cur if old.get(d) != cur[d])
        print(f'NV {chn}: Current list = 84th (2027) list, {len(cur)} seats; differs from the 83rd (2025) list in districts {changed}')
        t = text(f'{cache}/nv-list-{chn}-Current.html')
        for m in re.finditer(r'Vacant No\. (\d+) (.{0,160}?(?:resigned|died|vacan)[^.]*\.)', t):
            notes.append(f'NV {chn} {m.group(1)}: vacant; the Current list says: "{m.group(2).strip()}"')
        roster[chn] = cur
    for ch, dist in sorted(seats_of(prop)):
        chn = 'Senate' if ch == 'upper' else 'Assembly'
        url = f'{base}/{chn}/Current/{dist}'
        f = f'{cache}/nv-{chn}-{dist}.html'; fetch(url, f, 8000, 1.2)
        t = text(f)
        if 'This seat is vacant' in t:
            notes.append(f'NV {chn} {dist}: the member page says the seat is vacant')
            pg = {'name': None, 'ranges': {}, 'url': url, 'raw': None}
        else:
            m = re.match(r'\s*(Assemblymember|Assemblywoman|Assemblyman|Senator) (.+?) Legislature Home', t)
            if not m: sys.exit(f'{url}: no member heading; refusing to judge')
            if (m.group(1) == 'Senator') != (ch == 'upper'): notes.append(f'NV {chn} {dist}: title {m.group(1)} on a {ch} seat')
            sv = re.search(r' Legislative Service (.+?)(?: Other Public Service | Honors and Awards | Other Achievements | Affiliations | Education | Personal | Committees Serving |$)', t)
            ranges, raw = {}, []
            if not sv: notes.append(f'NV {chn} {dist} {m.group(2)}: no Legislative Service block')
            else:
                yr = r'\d{4}(?:\s*[–-]\s*(?:\d{4}|Present))?'
                for lm in re.finditer(r'Nevada (Senate|Assembly), ((?:' + yr + r')(?:\s*(?:,|and)\s*' + yr + r')*)', sv.group(1)):
                    c = 'upper' if lm.group(1) == 'Senate' else 'lower'
                    raw.append(lm.group(0))
                    for a, b in re.findall(r'(\d{4})(?:\s*[–-]\s*(\d{4}|Present))?', lm.group(2)):
                        ranges.setdefault(c, []).append([int(a), NOW if b == 'Present' else int(b) if b else int(a)])
                n_mention = len(re.findall(r'Nevada (?:Senate|Assembly)\b', sv.group(1)))
                if n_mention != len(raw): notes.append(f'NV {chn} {dist} {m.group(2)}: {n_mention - len(raw)} "Nevada Senate/Assembly" mention(s) without readable years: {sv.group(1)[:300]!r}')
                if not raw: notes.append(f'NV {chn} {dist} {m.group(2)}: Legislative Service block has no Nevada Senate/Assembly years: {sv.group(1)[:300]!r}')
            if roster[chn].get(int(dist)) in (None, 'Vacant') or not set(fold_nv(m.group(2))) & set(fold_nv(roster[chn][int(dist)])):
                notes.append(f'NV {chn} {dist}: member page names {m.group(2)!r}, the Current list {roster[chn].get(int(dist))!r}')
            pg = {'name': m.group(2), 'ranges': ranges, 'url': url, 'raw': '; '.join(raw) or (sv and sv.group(1)[:300])}
        pages[(ch, dist)] = pg
    return pages

fold_nv = lambda s: [w for w in re.sub(r'[^a-z ]', ' ', html.unescape(s or '').lower()).split() if len(w) > 2]

FIRST_HI = 2011  # the earliest year capitol.hawaii.gov/legislature/legislators.aspx serves a member list for
HI_YB = 2014  # the House and Senate Yearbooks (1959-2014) end with this session year
# Members who sit but hold no committee seat, so the 34th-Legislature Leadership and Committee Assignments list (the
# step-3 roster in pages_hi) omits them. Keyed by seat; the value is (nkey of the member's name on the per-year list,
# evidence). Used only when the seat was NOT on the 2026 ballot and the seat's 2026 card is active (no "Term of Office
# Ended") and names exactly this person: a resignation the card records, or another name in the seat, still fails closed.
# When the member appears on the committee list, the check prints a note to remove the entry.
HI_NO_COMMITTEE = {
    # Brenton Awa (Senate 23, not on the 2026 ballot) sits as an independent (Honolulu Star-Advertiser 2026-11-12;
    # CA_0526 header). The Senate list updated 11/18/26 names the Minority Leader (DeCorte) and Minority Floor Leader
    # (McDermott) and gives him no committee; the 2026 list still shows his card in Senate 23. Found 2026-12-05
    # (task 2.9b): without this entry the check called him OFF-ROSTER on every run.
    ('upper', '23'): (('awa', 'brenton'), 'independent since Nov 2026, no committee seat; Star-Advertiser 2026-11-12'),
}

def pages_hi(prop):
    # Who sits now (5 Dec 2026). HI terms begin on general-election day (Const. art. III, sec. 4), so the members elected
    # on 2026-11-03 (the 34th Legislature, 2027-2028) hold office now. The Legislature's per-year member lists still show
    # the 2026 session, so a seat's sitting member is read in three steps:
    #   1. the 2026 list (data.capitol.hawaii.gov/legislature/legislators.aspx?chamber=S|H; www.capitol.hawaii.gov answers
    #      403 to curl, data.capitol.hawaii.gov serves the same application), seat -> member (cards without "Term of
    #      Office Ended");
    #   2. if the seat was on the 2026 ballot, the Office of Elections' 2026 results (general summary.txt; for a seat
    #      settled at the primary - Const. art. III, sec. 4, "deemed elected at the primary" - the primary summary.txt)
    #      name the winner;
    #   3. the person (holder or winner) must be on the Legislature's own 34th-Legislature Leadership and Committee
    #      Assignments list for that chamber (Senate updated 11/18/26, House 12/3/26). Not on it -> no name (fail closed).
    # Service from the per-year lists FIRST_HI..NOW (a member listed in year Y served in session Y), by member id, ids
    # joined into one person by name (a member gets a new id in each chamber). Before FIRST_HI: the House Yearbook 1959-2014 (members of each Legislature with district) and the Senate
    # Yearbook 1959-2014 index ("Senate: 1995-2014; House: 1987-1994"), both published by the Legislature
    # (sessions/session2014/docs/HouseYearBook.pdf, SenateYearBook.pdf), matched by surname + first given name, and
    # checked against the per-year lists where they overlap (2011-2014).
    import csv
    base = 'https://data.capitol.hawaii.gov'
    def post(url, src, fields, f, min_bytes):
        if os.path.exists(f) and os.path.getsize(f) >= min_bytes: return
        t = open(src, errors='ignore').read(); form = {}
        for m in re.finditer(r'<input[^>]*type="hidden"[^>]*>', t):
            n = re.search(r'name="([^"]+)"', m.group(0)); v = re.search(r'value="([^"]*)"', m.group(0))
            if n: form[n.group(1)] = html.unescape(v.group(1)) if v else ''
        form.update(fields)
        args = ['curl', '-sL', '-A', UA, '-o', f, url]
        for k, v in form.items(): args += ['--data-urlencode', f'{k}={v}']
        subprocess.run(args, check=True)
        if os.path.getsize(f) < min_bytes: sys.exit(f'{url} (POST {fields}): {os.path.getsize(f)} bytes - blocked or moved; refusing to judge')
        time.sleep(1.5)
    fl = lambda s: re.sub(r'[^a-z ]', ' ', html.unescape(s or '').lower().replace('‘', '').replace("'", '').replace('ā', 'a').replace('-', ' '))
    def nkey(last_first):  # 'Ihara, Jr., Les' / 'Richards, III, Herbert M. "Tim"' -> ('ihara', 'les')
        SUF = ('jr', 'sr', 'ii', 'iii', 'iv')
        parts = [[w for w in fl(p).split() if w not in SUF] for p in last_first.split(',')]
        parts = [p for p in parts if p]
        return (parts[0][-1], parts[1][0] if len(parts) > 1 else '')
    CH = {'S': ('upper', 'Senate', 25), 'H': ('lower', 'House', 51)}
    lists = {}  # (chamber letter, year) -> [cards]
    for c, (ch, word, nseat) in CH.items():
        url = f'{base}/legislature/legislators.aspx?chamber={c}'
        f0 = f'{cache}/hi-{c}-current.html'; fetch(url, f0, 60000, 1.5)
        x0 = open(f0, errors='ignore').read()
        years = [int(y) for y in re.findall(r'<option(?: selected="selected")? value="(\d{4})">', x0)]
        if not years or max(years) != NOW or min(years) != FIRST_HI: sys.exit(f'HI {word}: year list {years} is not {FIRST_HI}-{NOW}')
        for y in range(FIRST_HI, NOW + 1):
            f = f0 if y == NOW else f'{cache}/hi-{c}-{y}.html'
            if y != NOW: post(url, f0, {'__EVENTTARGET': 'ctl00$MainContent$DropDownListYear', '__EVENTARGUMENT': '', 'ctl00$MainContent$DropDownListYear': str(y)}, f, 60000)
            x = open(f, errors='ignore').read()
            if f'Showing {"Senators" if c == "S" else "Representatives"} for the {y} regular session' not in x: sys.exit(f'HI {word} {y}: page is not the {y} list')
            cards = []
            for p in re.split(r'<a id="member-link"', x)[1:]:
                mid = re.search(r"member=(\d+)&year=(\d+)'", p)
                nm = re.search(r'<h2 class="namecard"><strong>\s*(.*?)\s*\((?:D|R|I|G|L|N)\)\s*</strong>', p, re.S)
                di = re.search(r'(Senate|House) District (\d+)', p)
                if not (mid and nm and di) or mid.group(2) != str(y) or di.group(1) != word: sys.exit(f'HI {word} {y}: card not read: {p[:300]!r}')
                cards.append({'id': mid.group(1), 'name': html.unescape(re.sub(r'\s+', ' ', nm.group(1))), 'dist': di.group(2),
                              'notes': re.findall(r'style="color:DarkRed;">([^<]*)<', p), 'url': f'{base}/legislature/memberpage.aspx?member={mid.group(1)}&year={y}'})
            ds = {int(k['dist']) for k in cards}
            miss = sorted(set(range(1, nseat + 1)) - ds)
            if not ds <= set(range(1, nseat + 1)) or len(miss) > 2: sys.exit(f'HI {word} {y}: {len(cards)} cards, districts {sorted(ds)}; refusing to judge')
            if miss: notes.append(f'HI {word} {y}: the list shows no member for district(s) {miss}; a member of that seat may lack {y}')
            for k in cards:
                for n in k['notes']:
                    if not re.fullmatch(r'(Appointed|Elected) \d\d?/\d\d?/\d\d(?:\d\d)?|Term of Office Ended: \d\d/\d\d/\d{4}', n): notes.append(f'HI {word} {y} {k["name"]}: card note {n!r} not read')
            lists[(c, y)] = cards
    print('HI per-year lists:', {f'{c}{y}': len(v) for (c, y), v in sorted(lists.items())})
    # service by member id. A list for an election year can already hold the members elected that November (the 2024
    # House list has 63 cards: the outgoing members carry "Term of Office Ended: 11/06/2024"). A card in a seat whose
    # other card ended in November of that year began at the election: it counts from the next year (a range opens on
    # Nov 1 of the year before its first year, so the election day stays inside).
    svc, names, elect = {}, {}, []
    for (c, y), cards in lists.items():
        for k in cards:
            ended_nov = [o for o in cards if o is not k and o['dist'] == k['dist'] and any(re.fullmatch(rf'Term of Office Ended: 11/\d\d/{y}', n) for n in o['notes'])]
            if ended_nov and not any(n.startswith('Term of Office Ended') for n in k['notes']): elect.append(f'{CH[c][1]} {y} {k["dist"]} {k["name"]}'); continue
            if any(re.fullmatch(rf'Appointed 1[12]/\d\d?/(?:{y}|{y % 100:02d})', n) for n in k['notes']): elect.append(f'{CH[c][1]} {y} {k["dist"]} {k["name"]} {k["notes"]}'); continue
            svc.setdefault(k['id'], {}).setdefault(CH[c][0], set()).add(y); names.setdefault(k['id'], set()).add(k['name'])
    print(f'HI cards that began in November or December (an election-day or November end in their seat, or appointed in Nov/Dec), counted from the next year ({len(elect)}): {elect}')
    for i, ns in names.items():
        if len({nkey(n) for n in ns}) > 1: notes.append(f'HI member id {i} is listed under different names {sorted(ns)}')
    # One person can hold several member ids (a new id per chamber, and after a change of name). Join ids that carry the
    # same surname + first given name, unless two such ids sit in one year's lists at once; and ids that follow each
    # other in one seat in consecutive years under the same full given names (Cheape -> Matsumoto, House 45, 2013-2014).
    par = {i: i for i in names}
    def root(i):
        while par[i] != i: i = par[i]
        return i
    bykey = {}
    for i, ns in names.items():
        for n in ns: bykey.setdefault(nkey(n), set()).add(i)
    for k, ids in bykey.items():
        clash, switch = [], []
        for y in range(FIRST_HI, NOW + 1):
            here = [(cc, c) for cc in 'SH' for c in lists[(cc, y)] if c['id'] in ids]
            if len({c['id'] for _, c in here}) < 2: continue
            # two ids in one year: a move between chambers that year (one card ended or appointed) is one person
            if len({cc for cc, _ in here}) == len(here) and any(c['notes'] for _, c in here): switch.append((y, [(cc, c['name'], c['notes']) for cc, c in here]))
            else: clash.append(y)
        if clash: notes.append(f'HI {k}: ids {sorted(ids)} sit at once in {clash}; not joined'); continue
        if switch: print(f'HI {k}: ids {sorted(ids)} joined across a move between chambers: {switch}')
        ids = sorted(ids)
        for i in ids[1:]: par[root(i)] = root(ids[0])
    for c in 'SH':
        for y in range(FIRST_HI, NOW):
            for a in lists[(c, y)]:
                for b in lists[(c, y + 1)]:
                    ga, gb = a['name'].split(',', 1)[1].strip() if ',' in a['name'] else '', b['name'].split(',', 1)[1].strip() if ',' in b['name'] else ''
                    if a['dist'] == b['dist'] and a['id'] != b['id'] and ga and ga == gb and len(ga.split()) >= 2 and root(a['id']) != root(b['id']):
                        par[root(b['id'])] = root(a['id']); notes.append(f'HI {CH[c][1]} {a["dist"]}: {a["name"]} ({y}, id {a["id"]}) and {b["name"]} ({y + 1}, id {b["id"]}) joined as one person (same seat, same given names)')
    person = {}
    for i in names:
        r = root(i); pp = person.setdefault(r, {'ids': set(), 'names': set(), 'svc': {}})
        pp['ids'].add(i); pp['names'] |= names[i]
        for ch, ys in svc[i].items(): pp['svc'].setdefault(ch, set()).update(ys)
    pid_of = {i: root(i) for i in names}
    # a move between chambers in November or December of year Y (the old card ended then): the new chamber counts from Y+1
    for (c, y), cards in lists.items():
        for k in cards:
            if not any(re.fullmatch(rf'Term of Office Ended: 1[12]/\d\d/{y}', n) for n in k['notes']): continue
            other = 'upper' if c == 'H' else 'lower'; pp = person[pid_of[k['id']]] if k['id'] in pid_of else None
            if pp and y in pp['svc'].get(other, set()) and not any(o['id'] in pp['ids'] for o in lists[('S' if c == 'H' else 'H', y)] if o['notes'] and not o['notes'][0].startswith('Term')):
                pp['svc'][other].discard(y); print(f'HI {k["name"]}: {CH[c][1]} ended {k["notes"]}; {other} counted from {y + 1}')
    def runs(ys):
        out = []
        for y in sorted(ys):
            if out and y == out[-1][1] + 1: out[-1][1] = y
            else: out.append([y, y])
        return out
    # the Yearbooks (before FIRST_HI)
    yb = {}
    for c, nm in (('H', 'HouseYearBook'), ('S', 'SenateYearBook')):
        f = f'{cache}/hi-{nm}.pdf'; fetch(f'{base}/sessions/session2014/docs/{nm}.pdf', f, 10_000_000 if c == 'S' else 5_000_000, 1.5)
        if not os.path.exists(f[:-4] + '.txt'): subprocess.run(['pdftotext', '-layout', f, f[:-4] + '.txt'], check=True)
        yb[c] = open(f[:-4] + '.txt', errors='ignore').read().replace('‐', '-').replace('\x0c', '')
        if c == 'H':  # two rows wrap their name onto a line of its own (Cheape, Keith-Agaran): join them
            yb[c], nw = re.subn(r'^( {0,6}[A-Z][A-Za-z\'\-\. ]+?,[^\n]*?)\n\s+(D|R)(\s{2,}\d+)', r'\1  \2\3', yb[c], flags=re.M)
            print(f'HI House Yearbook: {nw} wrapped rows joined')
    hy = {}  # nkey -> {year: [row text]}  (House Yearbook)
    secs = list(re.finditer(r'([A-Z\-]+) LEGISLATURE, STATE OF HAWAII, (\d{4})-(\d{4})', yb['H']))
    if len(secs) != 27 or secs[0].group(2) != '1959' or secs[-1].group(3) != str(HI_YB): sys.exit(f'HI House Yearbook: {len(secs)} Legislature sections ({secs[0].groups() if secs else None} .. {secs[-1].groups() if secs else None}); refusing to judge')
    hrow_n = 0
    for i, m in enumerate(secs):
        a, b = int(m.group(2)), int(m.group(3))
        body = yb['H'][m.end(): secs[i + 1].start() if i + 1 < len(secs) else len(yb['H'])]
        rows = re.findall(r'^ {0,6}([A-Z][A-Za-z\'\-\. ]+?,(?: [A-Za-z\.\'\-]+)+?(?:,? (?:Jr\.|Sr\.|II|III|IV))?) *((?:\(\d{4}(?:-\d{4})?\))?\*?) {1,}(D|R|I) {2,}(\d+)\b', body, re.M)
        if not 40 <= len(rows) <= 80: sys.exit(f'HI House Yearbook {a}-{b}: {len(rows)} member rows read; refusing to judge')
        hrow_n += len(rows)
        for nm, part, party, dist in rows:
            yrs = range(a, b + 1)
            pm = re.findall(r'\d{4}', part)
            if pm: yrs = range(int(pm[0]), int(pm[-1]) + 1)
            for y in yrs: hy.setdefault(nkey(nm), {}).setdefault(y, []).append(f'{a}-{b}: {nm.strip()} {part} {party} {dist}'.replace('  ', ' '))
    print(f'HI House Yearbook: 27 Legislatures, {hrow_n} member rows')
    si = {}  # nkey -> {'upper': set, 'lower': set, 'raw': line}  (Senate Yearbook index)
    for m in re.finditer(r'^([A-Z][^\n]*?) \((?:D|R)\)[^\n]*?\.{4,}[^\n]*\n\s*((?:Senate|House): [^\n]+)', yb['S'], re.M):
        k = nkey(m.group(1)); e = {'upper': set(), 'lower': set(), 'raw': m.group(1).strip() + ': ' + m.group(2).strip()}
        body = None
        for part in m.group(2).split(';'):
            pm = re.match(r'\s*(Senate|House): (.+)', part)
            if pm: body = pm.group(1); part = pm.group(2)
            elif body and re.fullmatch(r'\s*\d{4}(?:-\d{4})?\s*', part): print(f'HI Senate Yearbook {m.group(1)}: {part.strip()!r} read as more {body} years ({m.group(2).strip()})')
            else: notes.append(f'HI Senate Yearbook {m.group(1)}: {part!r} not read'); continue
            for r in part.split(','):
                rm = re.fullmatch(r'\s*(\d{4})(?:-(\d{4}))?\s*', r)
                if not rm: notes.append(f'HI Senate Yearbook {m.group(1)}: {r!r} not read'); continue
                e['upper' if body == 'Senate' else 'lower'] |= set(range(int(rm.group(1)), int(rm.group(2) or rm.group(1)) + 1))
        if k in si: notes.append(f'HI Senate Yearbook: two index entries for {k}'); si[k] = None
        else: si[k] = e
    if len(si) < 150: sys.exit(f'HI Senate Yearbook index: {len(si)} entries read; refusing to judge')
    print(f'HI Senate Yearbook index: {len(si)} entries')
    def early(pp):  # the Yearbooks' years for person pp (every name the lists give them), and their raw rows
        got = {'upper': set(), 'lower': set()}; raw = []; seen = {'upper': False, 'lower': False}
        for k in sorted({nkey(n) for n in pp['names']}):
            if k in hy:
                seen['lower'] = True; got['lower'] |= set(hy[k]); raw += sorted({r for v in hy[k].values() for r in v})
            if si.get(k):
                seen['upper'] = True; got['upper'] |= si[k]['upper']; raw.append('Senate Yearbook: ' + si[k]['raw'])
                if si[k]['lower'] and k in hy and runs(si[k]['lower']) != runs(set(hy[k])):
                    notes.append(f'HI {k}: House years in the Senate Yearbook {runs(si[k]["lower"])} vs the House Yearbook {runs(set(hy[k]))}; used both')
                got['lower'] |= si[k]['lower']
        for ch in ('upper', 'lower'):  # the overlap with the per-year lists (FIRST_HI..HI_YB) must agree
            a = {y for y in got[ch] if FIRST_HI <= y <= HI_YB}; b = {y for y in pp['svc'].get(ch, set()) if y <= HI_YB}
            if a != b: notes.append(f'HI {sorted(pp["names"])}: {ch} years {FIRST_HI}-{HI_YB} in the Yearbooks {runs(a)} vs the per-year lists {runs(b)}')
        return {ch: {y for y in v if y < FIRST_HI} for ch, v in got.items()}, raw, seen
    # 34th Legislature lists
    l34 = {}
    for c, nm in (('S', 'docs/Senate_Leadership_Committee_Assignments.pdf'), ('H', 'docs/HouseLeadershipCommitteeAssignments.pdf')):
        f = f'{cache}/hi-34th-{c}.pdf'; fetch(f'{base}/{nm}', f, 50000, 1.5)
        subprocess.run(['pdftotext', '-layout', f, f[:-4] + '.txt'], check=True)
        t = open(f[:-4] + '.txt', errors='ignore').read()
        if 'Thirty-Fourth Legislature' not in t or '2027' not in t: sys.exit(f'HI {nm}: not the 34th Legislature list')
        if c == 'S':
            t = re.sub(r'\n\s+"Tim"', ' "Tim"', t)
            ks = {nkey(n) for n in re.findall(r'(?<![A-Za-z])([A-Z][A-Za-z]+(?: [A-Z][A-Za-z]+)*, (?:III, |Jr\., )?[A-Z][a-z][A-Za-z\.]*(?: [A-Z][A-Za-z\.]*)*)', t)}
            for lead in re.findall(r'(?:President|Leader|Whip): ([A-Z][^\n]*?)(?=\s{2,}|$)', t, re.M):
                w = lead.split(); ks.add((fl(w[-1]).split()[-1], fl(w[0]).split()[0]))
            ks = {k for k in ks if k[0] not in ('arts', 'resiliency')}
        else:
            ks = set()
            for n in re.findall(r'(?<![^\s])([A-Z][^\s,():]*(?: [A-Z][^\s,():]*)+)(?: \((?:R|G|D)\))?(?:, (?:Vice )?Chair)?(?=\s{2,}|\n|$)', t):
                w = [x for x in n.split() if x not in ('III', 'Jr.')]
                ks.add((fl(w[-1]).split()[-1], fl(w[0]).split()[0]))
            for lead in re.findall(r'(?:Speaker|Leader|Whip): ([A-Z][^\n]*?)(?=\s{2,}|$)', t, re.M):
                w = [x for x in lead.split() if x not in ('III', 'Jr.')]; ks.add((fl(w[-1]).split()[-1], fl(w[0]).split()[0]))
        ks = {k for k in ks if not {k[0], k[1]} & {'affairs', 'hawaiian', 'assignments', 'committee', 'leadership'}}
        l34[c] = ks
    print(f'HI 34th Legislature names read: Senate {len(l34["S"])} {sorted(l34["S"])}\nHouse {len(l34["H"])} {sorted(l34["H"])}')
    def on34(c, k):  # surname equal and the first given names agree on their first letter (Chris / Christopher)
        hits = [x for x in l34[c] if x[0] == k[0] and x[1][:1] == k[1][:1]]
        return hits
    # 2026 election results (Office of Elections)
    won = {}
    for kind in ('General', 'Primary'):
        f = f'{cache}/hi-elections-2026-{kind.lower()}-summary.txt'
        fetch(f'https://elections.hawaii.gov/wp-content/results/2026%20{kind}/summary.txt', f, 10000, 1.5)
        res = {}
        for r in csv.reader(open(f, errors='ignore'), delimiter='\t'):
            if len(r) < 21: continue
            m = re.fullmatch(r'"?State (Senator|Representative), Dist (\d+)(?: \(?Vacancy\)?)?"?', r[1].strip())
            if m: res.setdefault(('upper' if m.group(1) == 'Senator' else 'lower', m.group(2)), []).append((int(r[20] or 0), r[15].strip('"')))
        if len(res) < 20: sys.exit(f'HI {f}: {len(res)} legislative contests read; refusing to judge')
        for seat, cs in res.items():
            if seat in won: continue
            cs.sort(reverse=True)
            if len(cs) > 1 and cs[0][0] == cs[1][0] and kind == 'General': sys.exit(f'HI {kind} {seat}: tie {cs[:2]}')
            won[seat] = (kind, cs)
    print(f'HI 2026 elections: {len(won)} legislative seats')
    pages = {}
    for ch, dist in sorted(seats_of(prop)):
        c = 'S' if ch == 'upper' else 'H'; word = CH[c][1]
        cur = [k for k in lists[(c, NOW)] if k['dist'] == dist and not any(n.startswith('Term of Office Ended') for n in k['notes'])]
        if len(cur) > 1: sys.exit(f'HI {word} {dist}: {len(cur)} active cards on the {NOW} list')
        holder = cur[0] if cur else None
        nm, src = None, None
        if (ch, dist) in won:
            kind, cs = won[(ch, dist)]
            w = re.sub(r'^\([A-Z]\) ', '', cs[0][1]); wk = nkey(w)
            hits = on34(c, wk)
            if kind == 'Primary' and len(cs) > 1 and cs[0][0] == cs[1][0]: hits = []; notes.append(f'HI {word} {dist}: primary tie {cs[:2]}; not judged')
            if len(hits) == 1:
                nm = w; src = f'won the 2026 {kind.lower()} ({cs[0][1]} {cs[0][0]} votes) and is on the 34th Legislature list'
                if holder and nkey(holder['name'])[0] != wk[0]: notes.append(f'HI {word} {dist}: {NOW} list {holder["name"]} -> 2026 winner {w} (34th Legislature)')
            else: notes.append(f'HI {word} {dist}: 2026 {kind.lower()} winner {cs[0][1]} matched {hits} on the 34th Legislature list; no name')
        elif holder:
            hits = on34(c, nkey(holder['name']))
            ex = HI_NO_COMMITTEE.get((ch, dist))
            if len(hits) == 1:
                nm = holder['name']; src = f'on the {NOW} list, not on the 2026 ballot, and on the 34th Legislature list'
                if ex: notes.append(f'HI {word} {dist}: {holder["name"]} is now on the 34th Legislature list; remove the HI_NO_COMMITTEE entry for this seat')
            elif not hits and ex and nkey(holder['name']) == ex[0]:
                nm = holder['name']; src = f'on the {NOW} list, not on the 2026 ballot, no committee seat on the 34th Legislature list (HI_NO_COMMITTEE: {ex[1]})'
                print(f'HI {word} {dist}: {holder["name"]} seated by the HI_NO_COMMITTEE exception, not by the 34th Legislature list')
            else: notes.append(f'HI {word} {dist}: {NOW} holder {holder["name"]} not on the 34th Legislature list and the seat was not on the 2026 ballot; no name (vacant?)')
        else: notes.append(f'HI {word} {dist}: no active member on the {NOW} list and no 2026 election')
        rec = {'name': nm, 'ranges': {}, 'url': holder['url'] if holder else None, 'raw': src}
        # service: the person sitting now - the seat's 2026 card, or else found by name on the lists
        pids = []
        if nm:
            same = lambda n: nkey(n)[0] == nkey(nm)[0] and nkey(n)[1][:1] == nkey(nm)[1][:1]
            if holder and same(holder['name']): pids = [pid_of[holder['id']]]
            else:
                pids = sorted({pid_of[k['id']] for v in lists.values() for k in v if same(k['name'])})
                if pids: notes.append(f'HI {word} {dist} {nm}: service found by name on the per-year lists (another seat or chamber): {[sorted(person[q]["names"]) for q in pids]}')
        if len(pids) > 1: notes.append(f'HI {word} {dist} {nm}: several people on the lists match; not judged'); pids = []
        if nm and not pids: notes.append(f'HI {word} {dist} {nm}: on no per-year list {FIRST_HI}-{NOW} (a new member, or an appointee the lists do not show yet); no ranges')
        if pids:
            pp = person[pids[0]]; ys = {k: set(v) for k, v in pp['svc'].items()}
            raw = [f'lists {FIRST_HI}-{NOW} ids {sorted(pp["ids"])} names {sorted(pp["names"])}: ' + '; '.join(f'{k} {runs(v)}' for k, v in sorted(ys.items()))]
            e, er, seen = early(pp)
            for k2 in ('upper', 'lower'):
                if FIRST_HI in ys.get(k2, set()) and not seen[k2]:
                    notes.append(f'HI {word} {dist} {nm}: {k2} listed in {FIRST_HI} but no {"Senate Yearbook index entry" if k2 == "upper" else "House Yearbook row"} by name; a start before {FIRST_HI} may read OUTSIDE wrongly')
                if e[k2] and (FIRST_HI not in ys.get(k2, set()) or max(e[k2]) < FIRST_HI - 1):
                    notes.append(f'HI {word} {dist} {nm}: {k2} years {runs(e[k2])} before {FIRST_HI} from the Yearbooks, apart from the lists\' {k2} years {runs(ys.get(k2, set()))}')
                ys.setdefault(k2, set()).update(e[k2])
            if er: raw.append('Yearbooks: ' + ' | '.join(er))
            rec['ranges'] = {k: runs(v) for k, v in ys.items() if v}
            rec['raw'] = (src or '') + ' || ' + ' || '.join(raw)
            if len(pp['ids']) > 1: print(f'HI {word} {dist} {nm}: one person, member ids {sorted(pp["ids"])}, names {sorted(pp["names"])}')
        pages[(ch, dist)] = rec
    # every 34th-Legislature name should sit in one seat we read (a name left over is a seat we did not see)
    for c in 'SH':
        used = {nkey(p['name']) for (ch, d), p in pages.items() if p['name'] and (ch == 'upper') == (c == 'S')}
        left = [k for k in l34[c] if not any(u[0] == k[0] and u[1][:1] == k[1][:1] for u in used)]
        junk = [k for k in left if k[0] in {u[0] for u in used}]  # two names on one line read as one ('Tyson K. Miyake David Alcos III')
        if junk: print(f'HI {CH[c][1]} 34th list: parse leftovers whose surname is seated: {sorted(junk)}')
        left = [k for k in left if k not in junk]
        if left: notes.append(f'HI {CH[c][1]}: on the 34th Legislature list but not seated in any seat we read: {sorted(left)}')
    return pages

FIRST_AK = 1  # the 1st Legislature (1959-1960); BASIS serves a member list for every Legislature since statehood
AK_LEG = 34   # the 34th Legislature (2025-2026) sits until its successor's terms begin, 2027-01-19 (AS 24.05.080)
AK_TITLE = {'Representative': 'lower', 'Senator': 'upper'}
fold_ak = lambda s: ' '.join(re.sub(r'[^a-z ]', ' ', (s or '').lower().replace('-', ' ')).split())

def pages_ak(prop):
    # Who sits now (5 Dec 2026): Alaska Const. art. II, sec. 3: "Their terms begin on the fourth Monday of the January
    # following election unless otherwise provided by law", and AS 24.05.080: "The term of each member of the legislature
    # begins on the third Tuesday in January." So the members elected on 2026-11-03 take office on 2027-01-19, and the
    # 34th Legislature (2025-2026) sits now.
    # Source: the Alaska State Legislature's BASIS member information (www.akleg.gov/basis/mbr_info.asp?session=N), one
    # list per Legislature since statehood (Legislature n = years 2n+1957, 2n+1958), with notes for members who resigned,
    # died, took the oath mid-term or changed their name. Who sits: the 34th list's rows without a "Resigned", "Died" or
    # "Name Changed" note, one per seat (House 1-40, Senate A-T). Service: each sitting member's BASIS page
    # (www.akleg.gov/basis/Member/Detail/34?code=XXX), the "Legislative Service" block "1987-1990 Representative
    # 1991-1992 Senator ...", read as written; every year pair there is cross-checked against the per-Legislature lists
    # (the member's surname, in that chamber, in every Legislature of the pair), and every miss is a NOTE.
    base = 'https://www.akleg.gov/basis'
    row_re = re.compile(r'<td><nobr><a href="[^"]*">(Representative|Senator) ([^<]*?)\s*</nobr></a></td>\s*<TD align=center>\s*([^<]*?)\s*</TD><TD>[^<]*<TD>(?:<A href="/basis/Member/Detail/\d+\?code=([^#"]*)#tab7_3">Bills</a>)?</TD><TD>([^<]*)</TD>', re.S)
    lists = {}
    for n in range(FIRST_AK, AK_LEG + 1):
        f = f'{cache}/ak-list-{n}.html'; fetch(f'{base}/mbr_info.asp?session={n}', f, 15000, 1.2)
        src = open(f, errors='ignore').read()
        rows = [(code, AK_TITLE[t], nm.strip(), d.strip(), note.strip()) for t, nm, d, code, note in row_re.findall(src)]
        n_links = len(re.findall(r'<td><nobr><a href=', src))
        if 'Name</th><th>District' not in src or len(rows) < 60 or len(rows) != n_links:
            sys.exit(f'AK list {n}: {len(rows)} rows read of {n_links} member links; refusing to judge')
        lists[n] = rows
    sit = {}
    for code, ch, nm, d, note in lists[AK_LEG]:
        if re.search(r'Resigned|Died|Deceased|Name Changed', note, re.I): continue
        if (ch, d) in sit: sys.exit(f'AK {AK_LEG}: two sitting members in {ch} {d}: {sit[(ch, d)][1]} and {nm}; refusing to judge')
        sit[(ch, d)] = (code, nm, note)
    want = {('lower', str(i)) for i in range(1, 41)} | {('upper', chr(c)) for c in range(ord('A'), ord('U'))}
    if set(sit) != want: sys.exit(f'AK {AK_LEG}: sitting seats differ from House 1-40 / Senate A-T: missing {sorted(want - set(sit))}, extra {sorted(set(sit) - want)}')
    for code, ch, nm, d, note in lists[AK_LEG]:
        if note and not re.fullmatch(r'(Speaker|Senate President|(Majority|Minority) (Leader|Whip))\s*', note):
            print(f'AK {AK_LEG} list note: {"House" if ch == "lower" else "Senate"} {d} {nm} [{code}]: {note}')
    pages = {}
    for ch, dist in sorted(seats_of(prop)):
        if (ch, dist) not in sit: sys.exit(f'AK: proposal seat {ch} {dist} is not a seat of the {AK_LEG}th list; refusing to judge')
        code, lnm, note = sit[(ch, dist)]
        url = f'{base}/Member/Detail/{AK_LEG}?code={code}'
        f = f'{cache}/ak-detail-{code}.html'; fetch(url, f, 25000, 1.2)
        t = text(f)
        m = re.search(r'Member Detail .+? (HOUSE|SENATE) (.+?) \d+(?:st|nd|rd|th)-\d+(?:st|nd|rd|th) Legislature \(\d{4} ?-\d{4}\) (Representative|Senator) ', t)
        if not m: sys.exit(f'{url}: no member heading; refusing to judge')
        name = re.sub(r'\b[A-Z]\.(?=[A-Z]{2})', '', m.group(2)).title()  # the heading glues an initial to the surname: 'GARRET G.NELSON'
        if AK_TITLE[m.group(3)] != ch or (m.group(1) == 'SENATE') != (ch == 'upper'): notes.append(f'AK {ch} {dist} {name}: page title {m.group(1)}/{m.group(3)} on a {ch} seat')
        if fold_ak(lnm.split('.')[-1]).split()[-1] not in fold_ak(name).split(): sys.exit(f'{url}: page names {name!r}, the {AK_LEG}th list {lnm!r}; refusing to judge')
        dm = re.search(r' District: (\S+) ', t)
        if not dm or dm.group(1) != dist: notes.append(f'AK {ch} {dist} {name}: page District {dm and dm.group(1)!r}')
        sv = re.search(r' Legislative Service (.+?) Bio Committee Membership ', t)
        ranges, raw = {}, sv and sv.group(1)
        if not sv: notes.append(f'AK {ch} {dist} {name}: no Legislative Service block')
        else:
            pairs = re.findall(r'(\d{4})-(\d{4}) (Representative|Senator)\b', raw)
            if len(pairs) != len(re.findall(r'\b\d{4}-\d{4}\b', raw)): notes.append(f'AK {ch} {dist} {name}: a year pair without a chamber: {raw!r}')
            for a, b, ttl in pairs:
                a, b, c = int(a), int(b), AK_TITLE[ttl]
                if a < 1959 or b < a or b > NOW or (a - 1959) % 2 or (b - 1960) % 2: notes.append(f'AK {ch} {dist} {name}: odd year pair {a}-{b} {ttl}')
                ranges.setdefault(c, []).append([a, b])
                # cross-check: the member's surname in that chamber's rows of every Legislature the pair covers
                sur = fold_ak(name).split()[-1]
                for n in range((a - 1957) // 2, (b - 1958) // 2 + 1):
                    if n not in lists: continue
                    if not any(c2 == c and sur in fold_ak(nm2.split('.')[-1]).split() for _, c2, nm2, _, _ in lists[n]):
                        notes.append(f'AK {ch} {dist} {name}: page says {ttl} {a}-{b}, but the list of Legislature {n} ({2 * n + 1957}-{2 * n + 1958}) has no {ttl} {sur.title()}')
            # and the other way: a Legislature list naming the surname in a chamber the page does not give for those years
            yrs = {c: {y for a, b in r for y in range(a, b + 1)} for c, r in ranges.items()}
            for n, rows in lists.items():
                for c2, nm2, d2 in [(c2, nm2, d2) for _, c2, nm2, d2, _ in rows if fold_ak(name).split()[-1] in fold_ak(nm2.split('.')[-1]).split()]:
                    if 2 * n + 1957 not in yrs.get(c2, set()) and min((y for v in yrs.values() for y in v), default=9999) - 6 <= 2 * n + 1957 <= NOW:
                        notes.append(f'AK {ch} {dist} {name}: the list of Legislature {n} ({2 * n + 1957}-{2 * n + 1958}) has {"Representative" if c2 == "lower" else "Senator"} {nm2} ({d2}), years the page does not give in that chamber (a namesake?)')
        pages[(ch, dist)] = {'name': name, 'ranges': ranges, 'url': url, 'raw': raw}
    # the roster compared with the proposal: every seat where the names differ
    for p in prop['proposals']:
        for s in p['spans']:
            if not s['service_end'] and (s['chamber'], s['district']) in pages:
                pn = pages[(s['chamber'], s['district'])]['name']
                if fold_ak(p['full_name']).split()[-1] not in fold_ak(pn).split(): print(f'AK roster differs: {s["chamber"]} {s["district"]}: ours {p["full_name"]!r}, the Legislature {pn!r}')
    return pages


OR_API = 'https://api.oregonlegislature.gov/odata/odataservice.svc'
# The Oregon State Archives "Oregon Legislators and Staff Guide", one PDF per session (records.sos.state.or.us record ids),
# used for the years before OLIS's first session (2007).
OR_GUIDES = [6785347, 6785348, 6785349, 6785350, 6785351, 6785352, 6785353, 6785354, 6785355, 6785356, 6785357,
             6785358, 6785359, 6785360]
FIRST_OR_OLIS = 2007

def pages_or(prop):
    # Who sits now (5 Dec 2026): Oregon Constitution art. IV, sec. 4(1): "The term of each Senator and Representative shall
    # commence on the second Monday in January following his election" - the members elected on 2026-11-03 take office on
    # 2027-01-11, so the 2025-2026 (83rd Legislative Assembly) members sit now. Read from OLIS (the Legislature's own
    # Oregon Legislative Information System, api.oregonlegislature.gov OData): the Legislators list of the default
    # session, 2025I1 (the 2025-2026 interim). That list keeps a member who left (Senate 26: Bonham and his appointed
    # successor Drazan), so every seat is checked against the Legislature's website member lists
    # (oregonlegislature.gov/senate/Pages/SenatorsAll.aspx, /house/Pages/RepresentativesAll.aspx), and where the interim
    # list holds two people for one seat, the one the website names sits.
    # Service: OLIS Legislators list of every session from 2007R1 (one row per seat, as the session ended or as now); a
    # member on any list of a biennium (odd year B and B+1) is taken to have served B and B+1 (as the OH reader). A session
    # list drops a member who left mid-session (House 26: Neron, who moved to the Senate in May 2025, is on no 2025 House
    # list), so where a proposal span starts in a year (2007 on) that the lists leave out, OLIS floor votes
    # (MeasureVotes, VoteName "Rep|Sen <code>") in that chamber in that year's sessions are read, and a vote adds the year.
    # Before 2007: the Oregon State Archives (Secretary of State) "Oregon Legislators and Staff Guide", one PDF per
    # session 1985-2005, House and Senate member tables; a member there is matched by surname + a given name that agrees.
    # A regular session in odd year Y gives Y and Y+1; a special session in an even year gives that year.
    def jget(url, f, min_bytes):
        fetch(url, f, min_bytes, 1.2)
        return json.load(open(f))['value']
    gfold = lambda s: [w for w in re.sub(r'[^a-z ]', ' ', unicodedata.normalize('NFKD', (s or '').lower().replace('-', ' ')).encode('ascii', 'ignore').decode()).split() if w not in ('jr', 'sr', 'ii', 'iii', 'iv')]
    nick = {'cindy': 'cynthia', 'jack': 'john', 'tom': 'thomas', 'jim': 'james', 'bob': 'robert', 'bill': 'william',
            'dick': 'richard', 'peggy': 'margaret', 'ted': 'edward', 'chuck': 'charles', 'hank': 'henry', 'betsy': 'elizabeth'}
    def gagree(a, b):
        same = lambda x, y: x.startswith(y) or y.startswith(x) or (len(x) >= 3 and len(y) >= 3 and x[:3] == y[:3]) or nick.get(x) == y or nick.get(y) == x
        return any(same(x, y) for x in gfold(a) for y in gfold(b))
    def runs(ys):
        out = []
        for y in sorted(ys):
            if out and y == out[-1][1] + 1: out[-1][1] = y
            else: out.append([y, y])
        return out
    sess = json.load(open(cache + '/or-sessions.json'))['value'] if os.path.exists(cache + '/or-sessions.json') else None
    if not sess: sess = jget(f'{OR_API}/LegislativeSessions?$format=json', f'{cache}/or-sessions.json', 5000)
    keys = sorted(s['SessionKey'] for s in sess)
    default = [s['SessionKey'] for s in sess if s['DefaultSession']]
    if default != ['2025I1']: sys.exit(f'OR: default session is {default}, not 2025I1; refusing to judge')
    lists = {}
    for k in keys:
        rows = jget(f"{OR_API}/LegislativeSessions('{k}')/Legislators?$format=json", f'{cache}/or-leg-{k}.json', 60)
        if rows and len(rows) < 85: sys.exit(f'OR {k}: {len(rows)} legislators; refusing to judge')
        if not rows: print(f'OR {k}: OLIS lists no legislators for this session (skipped)')
        lists[k] = rows
    if min(int(k[:4]) for k in keys if lists[k]) != FIRST_OR_OLIS: sys.exit('OR: OLIS first session moved; refusing to judge')
    # the website lists (who sits now)
    site = {}
    for chn, page in (('S', 'senate/Pages/SenatorsAll.aspx'), ('H', 'house/Pages/RepresentativesAll.aspx')):
        f = f'{cache}/or-{"senators" if chn == "S" else "reps"}.html'; fetch(f'https://www.oregonlegislature.gov/{page}', f, 150000, 1.2)
        t = open(f, errors='ignore').read()
        obj, _ = json.JSONDecoder().raw_decode(t[t.index('ListData = ') + len('ListData = '):])
        for r in obj['Row']:
            b = html.unescape(re.sub(r'<[^>]+>', ' ', r.get('Quick_x0020_Contact_x0020_Inform') or r.get('MemberContact') or '')).replace('\u200b', '')
            m = re.search(r'District:\s*(\d+)', b)
            if not m: sys.exit(f'OR website {chn}: no district for {r["URL.desc"]!r}; refusing to judge')
            site.setdefault((chn, m.group(1)), []).append(re.sub(r'^(Senator|Representative)\s+', '', r['URL.desc'].replace('\u200b', '').strip()))
        if len([1 for k in site if k[0] == chn]) != (30 if chn == 'S' else 60): sys.exit(f'OR website {chn}: not every seat listed; refusing to judge')
    cur = {}
    for x in lists['2025I1']: cur.setdefault((x['Chamber'], x['DistrictNumber']), []).append(x)
    for seat, xs in sorted(cur.items()):
        w = site.get(seat, [])
        named = [x for x in xs if any(set(gfold(x['LastName'])) & set(gfold(n)) for n in w)]
        if len(xs) > 1: print(f'OR {seat}: OLIS 2025I1 lists {[x["FirstName"] + " " + x["LastName"] for x in xs]}; the website names {w}')
        if not named and len(xs) == 1:  # one member on both lists, spelled differently (S 27: website 'Braodman', OLIS 'Broadman')
            notes.append(f'OR {"-".join(seat)}: OLIS 2025I1 {xs[0]["FirstName"]} {xs[0]["LastName"]} vs website {w}: surname spelled differently; OLIS taken')
            named = xs
        if len(named) != 1: notes.append(f'OR {seat}: OLIS 2025I1 {[x["FirstName"] + " " + x["LastName"] for x in xs]} vs website {w}; seat not judged'); cur[seat] = None
        else:
            cur[seat] = named[0]
            if not gagree(named[0]['FirstName'], ' '.join(w)): notes.append(f'OR {seat}: OLIS {named[0]["FirstName"]} {named[0]["LastName"]} vs website {w}: given names differ')
            elif len(xs) > 1: notes.append(f'OR {"-".join(seat)}: the 2025-2026 interim list also holds {[x["FirstName"] + " " + x["LastName"] for x in xs if x is not named[0]]} (left); the website names {w}')
    # the State Archives guides
    guide = []  # (year set, chamber, 'Surname, Given', record id)
    for rid in OR_GUIDES:
        url = f'https://records.sos.state.or.us/ORSOSWebDrawer/Record/{rid}/File/document'
        f = f'{cache}/or-guide-{rid}.pdf'; fetch(url, f, 150000, 1.5)
        tx = f'{cache}/or-guide-{rid}.txt'
        subprocess.run(['pdftotext', '-layout', f, tx], check=True)
        yrs, sec, col0, ent, cnt = None, None, 0, None, {}
        def close():
            if ent and sec and yrs: guide.append((yrs, sec, re.sub(r'\s+', ' ', ' '.join(ent)).strip(), rid)); cnt[(min(yrs), sec)] = cnt.get((min(yrs), sec), 0) + 1
        for ln in open(tx, errors='ignore').read().split('\n'):
            h = re.match(r'\s*(\d{4}) ((?:[A-Za-z]+ )*?)Sessions? \(', ln)
            if h:
                close(); ent = None; y = int(h.group(1))
                yrs = {y, y + 1} if 'Regular' in h.group(2) and y % 2 else {y}; sec = None; continue
            if ln.strip() in ('House', 'Senate') and not ln.startswith('   '):
                close(); ent = None; sec = 'lower' if ln.strip() == 'House' else 'upper'; continue
            if re.match(r'\s*Legislator\s+Residence', ln): col0 = ln.index('Legislator'); continue
            if not sec or not ln.strip() or ln.startswith('More information'): continue
            ind = len(ln) - len(ln.lstrip())
            if ind > col0 + 3: continue
            first = re.sub(r'^\d+\s*', '', re.split(r'\s{2,}', ln.strip())[0])
            if re.search(r'\S\s{2,}\d{1,2}(?:\s{2,}|\s+[A-Z]{1,3}\s*$)', ln):
                close(); ent = [first]
            elif ent is not None and first and not first.isdigit():
                ent.append(first)
        close()
        for (y, s), n in cnt.items():
            if n < (55 if s == 'lower' else 28): sys.exit(f'OR guide {rid} {y} {s}: only {n} members read; refusing to judge')
        print(f'OR guide {rid}: ' + ', '.join(f'{y} {s} {n}' for (y, s), n in sorted(cnt.items())))
    if {min(g[0]) for g in guide} != {1985, 1987, 1989, 1990, 1991, 1992, 1993, 1995, 1996, 1997, 1999, 2001, 2002, 2003, 2005}:
        sys.exit(f'OR guides: session years read {sorted({min(g[0]) for g in guide})}; refusing to judge')
    pages = {}
    chs = {'upper': 'S', 'lower': 'H'}
    for ch, dist in sorted(seats_of(prop)):
        url = f"{OR_API}/LegislativeSessions('2025I1')/Legislators"
        me = cur.get((chs[ch], dist))
        if not me:
            pages[(ch, dist)] = {'name': None, 'ranges': {}, 'url': url, 'raw': None}; continue
        name = f"{me['FirstName']} {me['LastName']}"
        lnames = set(gfold(me['LastName']))
        ys, raw, codes = {}, {}, {'upper': set(), 'lower': set()}
        for k in keys:
            for x in lists[k]:
                if set(gfold(x['LastName'])) & lnames and gagree(x['FirstName'], me['FirstName']):
                    c = 'upper' if x['Chamber'] == 'S' else 'lower'
                    b = int(k[:4]) - (int(k[:4]) + 1) % 2
                    ys.setdefault(c, set()).update({b, b + 1})
                    raw.setdefault(c, []).append(k); codes[c].add(x['LegislatorCode'])
                    lnames |= set(gfold(x['LastName']))
        # the proposal spans for this seat's person, to find years the session lists leave out (OLIS years only)
        mine = [p for p in prop['proposals'] if 'seated' in p['kinds'] and p['openstates_id'] and any(not s['service_end'] and (s['chamber'], s['district']) == (ch, dist) for s in p['spans'])]
        for p in mine:
            for s in p['spans']:
                if not s['service_start']: continue
                y = int(s['service_start'][:4]); c = s['chamber']
                if y < FIRST_OR_OLIS or any(a - 1 <= y <= b for a, b in runs(ys.get(c, set()))): continue
                pre = 'Sen' if c == 'upper' else 'Rep'
                vn = sorted(codes[c] | {f'{pre} {x["LastName"]}' for k in keys for x in lists[k] if set(gfold(x['LastName'])) & lnames and gagree(x['FirstName'], me['FirstName'])} | {f'{pre} {me["LastName"]}'})
                for k in [k for k in keys if int(k[:4]) == y]:
                    for v in vn:
                        q = urllib.parse.quote(f"SessionKey eq '{k}' and Chamber eq '{chs[c]}' and VoteName eq '{v}'")
                        rows = jget(f'{OR_API}/MeasureVotes?$format=json&$top=1&$orderby=ActionDate&$filter={q}', f'{cache}/or-votes-{k}-{chs[c]}-{v.replace(" ", "_")}.json', 60)
                        if rows:
                            print(f'OR {ch} {dist} {name}: no {c} session list in {y}; floor vote "{v}" {rows[0]["ActionDate"]} {rows[0]["MeasurePrefix"]} {rows[0]["MeasureNumber"]} ({k}) adds {y}')
                            ys.setdefault(c, set()).add(y); raw.setdefault(c, []).append(f'{k} vote {rows[0]["ActionDate"][:10]}')
                            break
                    else: continue
                    break
                else:
                    if not any(a - 1 <= y <= b for a, b in runs(ys.get(c, set()))): print(f'OR {ch} {dist} {name}: no {c} list or floor vote in {y} (names tried {vn})')
        # before 2007: the Archives guides. The guides give no birth date or middle name, so a guide run that ends more than
        # a biennium before the person's first OLIS year may be a namesake (Senate 6: Cedric Hayden, House 1985-1996 and
        # 2001-2002 in the guides, OLIS from 2015): it is not taken, and a NOTE says so (fail closed: we lose only years).
        gl, gy = [], {}
        for yrs, c, nm, rid in guide:
            if min(yrs) >= FIRST_OR_OLIS: continue
            sur, _, giv = nm.partition(',')
            if set(gfold(sur)) & lnames and gagree(giv, me['FirstName']):
                gy.setdefault(c, set()).update(yrs); gl.append(f'{min(yrs)} {"Senate" if c == "upper" else "House"} "{nm}"')
        if gl:
            o1 = min(min(v) for v in ys.values()) if ys else None
            if o1 is None or max(max(v) for v in gy.values()) < o1 - 2:
                notes.append(f'OR {ch} {dist} {name}: Archives guide entries {gl} end before {o1 - 2 if o1 else "-"}, apart from the OLIS years (from {o1}); possibly a namesake - not taken')
            else:
                for c, v in gy.items(): ys.setdefault(c, set()).update(v)
                raw['guide'] = gl
                if min(min(v) for v in gy.values()) == 1985: notes.append(f'OR {ch} {dist} {name}: in the 1985 guide (the earliest read); service may start earlier')
            print(f'OR {ch} {dist} {name}: Archives guide entries: {gl}')
        pages[(ch, dist)] = {'name': name, 'ranges': {c: runs(v) for c, v in ys.items() if v}, 'url': url,
                             'raw': '; '.join(f'{c}: {" ".join(v)}' for c, v in raw.items())}
    return pages


FIRST_SD = 1997  # the earliest session sdlegislature.gov/api/Sessions lists (SessionId 45, the 72nd, 1997)
SD_SEAT_YEAR = 2026  # who sits: the 2026 (101st) session list; terms begin "the first Monday of January succeeding
                     # their election" (SDCL 3-1-2), so the members elected 2026-11-03 take their seats on 2027-01-04

def pages_sd(prop):
    # Who sits: the South Dakota Legislature's (Legislative Research Council) member list for the 2026 session,
    # sdlegislature.gov/api/SessionMembers/Session/<id> (rows with an InactiveDate skipped). The API already marks the
    # 2027 (102nd) session "CurrentSession", but SDCL 3-1-2 starts the new terms on the first Monday of January, so the
    # 2027 list is read only to show which seats change in January.
    # Service from FIRST_SD: the same API's member list for every session (regular and special) from 1997 to NOW, joined by
    # the API's PersonId: a person on session Y's list sat in that chamber in year Y.
    # Service before FIRST_SD: the Legislature's historical listing (sdlegislature.gov/api/Historical/AllFlatMembers, the
    # "Historical Listing" page) matched by surname + given name, then that member's record
    # (sdlegislature.gov/api/Historical/Member/<MemberId>, MemberServices: Body H|S, StartYear, EndYear). That record is
    # not kept up to date for members still serving (Amber Arlint: House 2023-2024, though she sits in 2026), so for
    # years from FIRST_SD on it is only compared with the session lists, and every disagreement is a NOTE.
    api = 'https://sdlegislature.gov/api'
    nk = lambda s: re.sub(r'[^a-z ]', ' ', html.unescape(s or '').replace('\xa0', ' ').lower().replace('-', ' ')).split()
    def runs(ys):
        out = []
        for y in sorted(ys):
            if out and y == out[-1][1] + 1: out[-1][1] = y
            else: out.append([y, y])
        return out
    nick = {'mike': 'michael', 'liz': 'elizabeth', 'jim': 'james', 'tom': 'thomas', 'bob': 'robert', 'bill': 'william',
            'dick': 'richard', 'chuck': 'charles', 'jack': 'john', 'ted': 'edward', 'peggy': 'margaret', 'hank': 'henry'}
    def given_ok(a, b):  # some given name starts the other, or the two share three letters, or a nickname pairs them
        return any(x.startswith(y) or y.startswith(x) or (len(x) >= 3 and len(y) >= 3 and x[:3] == y[:3])
                   or nick.get(x) == y or nick.get(y) == x for x in nk(a) for y in nk(b))
    f = f'{cache}/sd-sessions.json'; fetch(f'{api}/Sessions', f, 10000, 1.2)
    sess = [s for s in json.load(open(f)) if int(s['Year'][:4]) <= NOW]
    years = sorted({int(s['Year'][:4]) for s in sess})
    if years[0] != FIRST_SD or years != list(range(FIRST_SD, NOW + 1)): sys.exit(f'SD: session years {years}, not {FIRST_SD}-{NOW}; refusing to judge')
    person, lists = {}, {}
    for s in sess:
        f = f'{cache}/sd-sm-{s["SessionId"]}.json'; fetch(f'{api}/SessionMembers/Session/{s["SessionId"]}', f, 60000, 1.2)
        rows = json.load(open(f)); lists[s['SessionId']] = rows
        if sum(r['MemberType'] == 'S' for r in rows) < 35 or sum(r['MemberType'] == 'H' for r in rows) < 70:
            sys.exit(f'SD session {s["Year"]}: {len(rows)} members, fewer than 35 S + 70 H; refusing to judge')
        y = int(s['Year'][:4])
        for r in rows:
            p = person.setdefault(r['PersonId'], {'names': set(), 'svc': {}})
            p['names'].add(r['Name']); p['svc'].setdefault('upper' if r['MemberType'] == 'S' else 'lower', set()).add(y)
    by_name = {}
    for k, p in person.items():
        for n in p['names']: by_name.setdefault(n, set()).add(k)
    for n, ks in by_name.items():
        if len(ks) > 1: print(f'SD: the session lists give {n!r} several PersonIds {sorted(ks)} (their years: {[{c: runs(v) for c, v in person[k]["svc"].items()} for k in sorted(ks)]}); joined per member below')
    seat_s = [s for s in sess if s['Year'] == str(SD_SEAT_YEAR)]
    if len(seat_s) != 1: sys.exit(f'SD: no single {SD_SEAT_YEAR} regular session; refusing to judge')
    sit = [r for r in lists[seat_s[0]['SessionId']] if not r['InactiveDate']]
    left = [r for r in lists[seat_s[0]['SessionId']] if r['InactiveDate']]
    for r in left: notes.append(f'SD {SD_SEAT_YEAR} list: {r["Name"]} ({r["MemberType"]} {r["District"]}) inactive from {r["InactiveDate"]}')
    roster = {}
    for r in sit: roster.setdefault(('upper' if r['MemberType'] == 'S' else 'lower', r['District'].lstrip('0')), []).append(r)
    for (c, dd), rs in sorted(roster.items()):
        want = 1 if c == 'upper' or dd[-1:] in ('A', 'B') else 2
        if len(rs) != want: sys.exit(f'SD {c} {dd}: {len(rs)} members on the {SD_SEAT_YEAR} list, expected {want}; refusing to judge')
    if len(roster) != 35 + 37: sys.exit(f'SD: {len(roster)} seats on the {SD_SEAT_YEAR} list; refusing to judge')
    # the 2027 (102nd) list, for information: the seats that change on 2027-01-04
    nxt = [s for s in json.load(open(f'{cache}/sd-sessions.json')) if s['Year'] == str(SD_SEAT_YEAR + 1)]
    if nxt:
        f = f'{cache}/sd-sm-{nxt[0]["SessionId"]}.json'; fetch(f'{api}/SessionMembers/Session/{nxt[0]["SessionId"]}', f, 60000, 1.2)
        now_ids = {r['PersonId'] for r in sit}; new = [r for r in json.load(open(f)) if r['PersonId'] not in now_ids]
        print(f'SD: the {SD_SEAT_YEAR + 1} list (terms from 2027-01-04) has {len(new)} people not sitting now: ' + ', '.join(f'{r["MemberType"]} {r["District"]} {r["Name"]}' for r in new))
    # every seat we hold must be on the roster, and every roster seat must be one we hold
    ours = {}
    for p in prop['proposals']:
        if 'seated' in p['kinds'] and p['openstates_id']:
            for s in p['spans']:
                if not s['service_end']: ours.setdefault((s['chamber'], s['district']), []).append(p['full_name'])
    for k in sorted(set(roster) | set(ours)):
        a = sorted(nk(n)[-1] for n in ours.get(k, [])); b = sorted(nk(r['LastName'])[-1] for r in roster.get(k, []))
        if a != b: print(f'SD seat {k}: ours {ours.get(k)} vs the {SD_SEAT_YEAR} list {[r["Name"] for r in roster.get(k, [])]}')
    # the historical listing, for service before FIRST_SD
    f = f'{cache}/sd-hist-allflat.json'; fetch(f'{api}/Historical/AllFlatMembers', f, 1000000, 1.2)
    flat = [m for m in json.load(open(f)) if m['MemberType'] == 'Statehood']
    pages, n_pre, n_merged = {}, 0, 0
    for (ch, dist) in sorted(seats_of(prop)):
        out = []
        for r in roster.get((ch, dist), []):
            nm = f'{r["FirstName"]} {r["LastName"]}'.strip()
            pp = person[r['PersonId']]; ys = {c: set(v) for c, v in pp['svc'].items()}
            raw = [f'session lists {FIRST_SD}-{NOW}, PersonId {r["PersonId"]} {sorted(pp["names"])}: ' + '; '.join(f'{c} {runs(v)}' for c, v in sorted(ys.items()))]
            sur = nk(r['LastName'])[-1]; mine = set().union(*ys.values())
            # other PersonIds on the session lists with our surname and an agreeing given name: the API gives a member who
            # returns after a gap a new PersonId (Liz May: 313 for 2013-2018, 18421 from 2021), so these may be the same person
            same_name = lambda n: nk(n.split(',')[0])[-1:] == [sur] and given_ok(n.split(',', 1)[-1], r['FirstName'])
            q = {k: p for k, p in person.items() if k != r['PersonId'] and any(same_name(n) for n in p['names'])}
            for k, p in list(q.items()):
                if set().union(*p['svc'].values()) & mine:
                    notes.append(f'SD {ch} {dist} {nm}: PersonId {k} {sorted(p["names"])} sat in the same years; another person, not merged'); del q[k]
            qys = set().union(mine, *[set().union(*p['svc'].values()) for p in q.values()])
            cand = [m for m in flat if nk(m['LastName']) and nk(m['LastName'])[-1] == sur and given_ok(m['FirstName'], r['FirstName'])
                    and any(m['StartYear'] <= y <= (m['EndYear'] or NOW) for y in qys)]
            if len(cand) > 1: cand = [m for m in cand if any(m['StartYear'] <= y <= (m['EndYear'] or NOW) for y in mine)] or cand
            hys = None
            if len(cand) != 1:
                notes.append(f'SD {ch} {dist} {nm}: {len(cand)} historical-listing entries match by name and years {[(m["MemberId"], m["Name"]) for m in cand]}; service before {FIRST_SD} unchecked')
            else:
                mid = cand[0]['MemberId']
                f = f'{cache}/sd-hist-member-{mid}.json'; fetch(f'{api}/Historical/Member/{mid}', f, 300, 1.2)
                hm = json.load(open(f))
                if hm.get('MemberId') != mid or 'MemberServices' not in hm: sys.exit(f'SD historical member {mid}: unexpected record; refusing to judge')
                hraw, hys = [], {}
                for sv in hm['MemberServices']:
                    hraw.append(f'{sv["Body"]} {sv["StartYear"]}-{sv["EndYear"] or ""}')
                    if sv['Body'] not in ('H', 'S'): notes.append(f'SD {ch} {dist} {nm}: historical service {sv["StartYear"]}-{sv["EndYear"]} has body {sv["Body"]!r}; ignored'); continue
                    hys.setdefault('upper' if sv['Body'] == 'S' else 'lower', set()).update(range(sv['StartYear'], (sv['EndYear'] or NOW) + 1))
                hline = f'historical MemberId {mid} ({cand[0]["Name"].replace(chr(160), " ").strip()}): ' + ', '.join(hraw); raw.append(hline)
            # merge another PersonId only when the historical record puts this member in that chamber in every one of its years
            for k, p in q.items():
                ok = hys is not None and all(y in hys.get(c, set()) for c, v in p['svc'].items() for y in v)
                desc = f'PersonId {k} {sorted(p["names"])} ' + '; '.join(f'{c} {runs(v)}' for c, v in sorted(p['svc'].items()))
                if ok:
                    for c, v in p['svc'].items(): ys.setdefault(c, set()).update(v)
                    raw.append('merged ' + desc); n_merged += 1
                    print(f'SD {ch} {dist} {nm}: merged {desc} (same surname and given name, no shared year, inside the historical record)')
                else: notes.append(f'SD {ch} {dist} {nm}: {desc} has our name but the historical record does not cover it; not merged')
            lists_ys = {c: set(v) for c, v in ys.items()}
            if hys is not None:
                for c, v in hys.items():
                    pre = {y for y in v if y < FIRST_SD}
                    if pre: ys.setdefault(c, set()).update(pre); n_pre += 1
                    extra = sorted(y for y in v if y >= FIRST_SD and y not in lists_ys.get(c, set()))
                    if extra: notes.append(f'SD {ch} {dist} {nm}: the historical record has {c} years {runs(extra)} that the session lists do not (not used)')
                for c, v in lists_ys.items():
                    miss = sorted(y for y in v if y not in hys.get(c, set()) and y < max(hys.get(c, {0})))
                    if miss: notes.append(f'SD {ch} {dist} {nm}: the session lists have {c} years {runs(miss)} that the historical record does not')
                if FIRST_SD in set().union(*lists_ys.values()): print(f'SD {ch} {dist} {nm}: on the {FIRST_SD} list; {hline}')
            out.append({'name': nm, 'ranges': {c: runs(v) for c, v in ys.items() if v},
                        'url': f'https://sdlegislature.gov/Legislators/Profile/{r["SessionMemberId"]}/Detail', 'raw': ' || '.join(raw)})
        if not out: notes.append(f'SD {ch} {dist}: nobody on the {SD_SEAT_YEAR} list')
        pages[(ch, dist)] = out if len(out) > 1 else (out[0] if out else {'name': None, 'ranges': {}, 'url': None, 'raw': None})
    print(f'SD: {n_pre} chamber records extended before {FIRST_SD} from the historical listing; {n_merged} PersonIds merged by name')
    return pages

ND_ASM = 70  # the Legislative Assembly sitting now: terms begin December 1 after the election (Const. art. IV, sec. 7), so the
             # members elected 2026-11-03 took their seats on 2026-12-01; ndlegis.gov labels "2027-28 (70th) (Current)"
ND_BIO_FROM = 1997  # biography pages list Assemblies from the 55th (1997) on; earlier service is read from Dakota Lawmakers

def pages_nd(prop):
    # Who sits now: the Legislative Council's 70th Assembly "Members by District" page
    # (www.ndlegis.gov/assembly/70-2027/regular/members/members-by-district), one card per member: chamber, name, district
    # ("District 4B"), and a link to the member's biography. The 70th is the Assembly in office since 2026-12-01 (Const.
    # art. IV, sec. 7: "The terms of members of the legislative assembly begin on the first day of December following their
    # election"); the site's own menu marks it "(Current)", its cards mark first-term members "NEW", and it differs from the
    # 69th (2025) page in exactly the seats turned over in 2026.
    # Service: each biography (www.ndlegis.gov/biography/<slug>) lists every Assembly session the member sat in, with the
    # chamber: "69th Legislative Assembly - Regular Session (2025) Regular House of Representatives ... District 5". Assembly
    # n's regular session meets in year Y = 2n + 1887 and its members serve Dec 1 of Y-1 to Nov 30 of Y+1 (hi below), so a
    # member of Assembly n in a chamber gets [Y, Y+1] there (special sessions of the same Assembly add nothing). The set of
    # years read is checked against the page's own "Assembly Sessions by Year" list.
    # Before 1997 (the biographies start at the 55th Assembly): the Legislative Council library's "Dakota Lawmakers"
    # (www.ndlegis.gov/sites/default/files/resource/library/dakota-lawmakers.pdf, every legislator since territorial days,
    # "senate (1995-2002; 2007-"), read only for a member whose biography starts in 1997, matched by surname + a given name,
    # and only for years before 1997. Other offices it lists (speaker, governor, Congress) are ignored.
    import unicodedata
    base = 'https://www.ndlegis.gov'
    fold = lambda s: re.sub(r'[^a-z ]', ' ', unicodedata.normalize('NFKD', (s or '').lower().replace('-', ' ')).encode('ascii', 'ignore').decode())
    rf = f'{cache}/nd-mbd-{ND_ASM}.html'
    fetch(f'{base}/assembly/{ND_ASM}-{2 * ND_ASM + 1887}/regular/members/members-by-district', rf, 200000, 1.5)
    t = open(rf, errors='ignore').read()
    if f'{2 * ND_ASM + 1887}-{str(2 * ND_ASM + 1888)[2:]} ({ND_ASM}th) (Current)' not in t: sys.exit(f'ND: {rf} does not mark the {ND_ASM}th Assembly current')
    cards = re.findall(r'<a href="/biography/([a-z0-9-]+)">.*?member-chamber">(Senator|Representative)</div>\s*<div class="strong member-name">([^<]+)</div>.*?<div class="district">\s*District (\w+)', t, re.S)
    if len(cards) != 141: sys.exit(f'ND: {len(cards)} member cards on the roster, expected 141 (47 Senate + 94 House)')
    dl = None
    def dakota(name):  # pre-1997 ranges per chamber from Dakota Lawmakers, and the raw entry
        nonlocal dl
        if dl is None:
            pf = f'{cache}/nd-dakota-lawmakers.pdf'
            fetch(f'{base}/sites/default/files/resource/library/dakota-lawmakers.pdf', pf, 700000, 1.5)
            dl = subprocess.run(['pdftotext', pf, '-'], capture_output=True, text=True, check=True).stdout
            if 'DAKOTA LAWMAKERS' not in dl or 'Mathern, Tim' not in dl: sys.exit('ND: Dakota Lawmakers text not as expected')
        sur = fold(name).split()[-1]
        hits = []
        # an entry: "Surname, Given ..." then "(birth- ) Town"; stream order can glue a name to the open range before it
        # ("house (1999Porter, William H."), so the name is found anywhere, not only at a line start
        for m in re.finditer(r'([A-Z][A-Za-z\'\- ]+), ([^\n(]+)\n\((?:\d{4})?-', dl):
            giv = [w for w in fold(m.group(2)).split() if w not in ('jr', 'sr')]; ours = fold(name).split()[:-1]
            # given_agrees is defined after the readers run; the same three-letter test, inline
            if fold(m.group(1)).split()[-1:] != [sur] or not any(x[:3] == y[:3] or {x, y} == {'mike', 'michael'} for x in giv for y in ours): continue
            end = re.search(r'\n[A-Z][A-Za-z\'\- ]+, [^\n(]+\n\( ?(?:\d{4})? ?-', dl[m.end():])
            e = dl[m.start(): m.end() + (end.start() if end else 300)]
            glued = re.search(r'\(\d{4}([A-Z][A-Za-z\'\- ]+, [^\n(]+\n\((?:\d{4})?-)', e[1:])  # "house (1997Welander, Alfred"
            hits.append(e[: glued.start(1) + 1] if glued else e)
        if len(hits) != 1: return None, f'{len(hits)} Dakota Lawmakers entries'
        raw = re.sub(r'\s+', ' ', hits[0]).strip(); rg = {}
        for cm in re.finditer(r'(?<![A-Za-z.-])(house|senate) \(([0-9;\- ]+)(\)?)', raw):
            items = [x.strip() for x in cm.group(2).split(';') if x.strip()]
            for k, it in enumerate(items):
                y = re.fullmatch(r'(\d{4})(?:-(\d{2,4})?)?', it.replace(' ', ''))
                if not y: return None, f'unreadable item {it!r}'
                a = int(y.group(1))
                if y.group(2): b = year2(y.group(1), y.group(2))
                elif '-' in it or (k == len(items) - 1 and not cm.group(3)): b = NOW  # "2007-" or glued "2007pres." = open
                else: b = a
                if a < ND_BIO_FROM: rg.setdefault('lower' if cm.group(1) == 'house' else 'upper', []).append([a, min(b, ND_BIO_FROM - 1)])
        return rg, raw
    pages = {}
    for slug, title, name, dist in cards:
        ch = 'upper' if title == 'Senator' else 'lower'
        url = f'{base}/biography/{slug}'; bf = f'{cache}/nd-bio-{slug}.html'
        fetch(url, bf, 60000, 1.5)
        b = text(bf)
        if 'Assembly Sessions by Year' not in b: sys.exit(f'ND: {url} has no "Assembly Sessions by Year"')
        hdr = re.search(r'Breadcrumb Home .+? (Senator|Representative) (.+?) Biography ', b)
        if not hdr or hdr.group(1) != title: notes.append(f'ND {slug}: biography title {hdr and hdr.group(1)!r}, roster {title!r}')
        listed = {int(y) for y in re.findall(r'\b(\d{4})\b', re.search(r'Assembly Sessions by Year ((?:\d{4} )+)', b).group(1))}
        ranges, raw, seen = {}, [], set()
        for m in re.finditer(r'(\d+)(?:st|nd|rd|th) Legislative Assembly - (?:Regular|Special) Session \(([^)]*)\) (?:Regular|Special Legislative Session(?:-\d)?) (Senate|House of Representatives) ', b):
            n = int(m.group(1)); c = 'upper' if m.group(3) == 'Senate' else 'lower'; y = 2 * n + 1887
            raw.append(m.group(0).strip())
            if (n, c) in seen: continue
            seen.add((n, c)); ranges.setdefault(c, []).append([y, y + 1])
        if {y for (n, _) in seen for y in [2 * n + 1887]} != listed:
            notes.append(f'ND {slug}: Assemblies read {sorted({2 * n + 1887 for n, _ in seen})} differ from the page list {sorted(listed)}; not judged')
            ranges = {}
        if (ND_ASM, ch) not in seen: notes.append(f'ND {slug}: biography has no {ND_ASM}th Assembly {ch} entry')
        if ranges and min(a for r in ranges.values() for a, _ in r) <= ND_BIO_FROM:
            rg, dr = dakota(name)
            if rg is None: notes.append(f'ND {slug} ({name}): biography starts in {ND_BIO_FROM}; before it unread ({dr})')
            else:
                raw.append('Dakota Lawmakers: ' + dr)
                for c, r in rg.items(): ranges.setdefault(c, []).extend(r)
                print(f'ND pre-{ND_BIO_FROM} {name}: {dr!r} -> {rg}')
        for c in ranges: ranges[c].sort()
        pg = {'name': name.strip(), 'ranges': ranges, 'url': url, 'raw': ' | '.join(raw)}
        key = (ch, dist)
        if ch == 'lower' and not dist[-1].isalpha(): pages.setdefault(key, []).append(pg)  # two-member House district
        elif key in pages: sys.exit(f'ND: two members on single seat {key}')
        else: pages[key] = pg
    for k, v in pages.items():
        if isinstance(v, list) and len(v) != 2: notes.append(f'ND {k}: {len(v)} members on the roster, expected 2')
    for k in sorted(seats_of(prop) - set(pages)): notes.append(f'ND {k}: a seat in our proposal not on the {ND_ASM}th roster')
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
          'MA': (pages_ma, f'who sits: the Massachusetts Legislature current member lists (malegislature.gov/Legislators/Members/House and /Senate, 194th General Court); service: the Legislature\'s public API member lists and member records by General Court (malegislature.gov/api/GeneralCourts/NNN/LegislativeMembers[/code], GC {FIRST_MA} = 1993-94 to the current GC: Name, Branch), and for members sitting in GC {FIRST_MA} the profile biography (Legislators/Profile/code/Biography)'),
          'GA': (pages_ga, f'the Georgia General Assembly member lists by regular session (www.legis.ga.gov/members/house and /senate ?session=N, 2001-2002 to 2025-2026; browser-captured, the lists are rendered by JavaScript), joined by legis.ga.gov member id; who sits now: the 2025-2026 list without "(Until ...)" rows, cross-checked with the 2026 Special Session list; before 2001: the member page "Sworn In" date or the member biography PDF (legis.ga.gov/api/document/docs/default-source/bios/)'),
          'HI': (pages_hi, f'who sits: the Hawaii State Legislature 2026 member lists (data.capitol.hawaii.gov/legislature/legislators.aspx?chamber=S|H), updated by the 2026 results of the State Office of Elections (elections.hawaii.gov/wp-content/results/2026 General|Primary/summary.txt) and confirmed against the Legislature\'s 34th Legislature (2027-2028) Leadership and Committee Assignments lists (data.capitol.hawaii.gov/docs/Senate_Leadership_Committee_Assignments.pdf, HouseLeadershipCommitteeAssignments.pdf); service: the per-year member lists {FIRST_HI}-{NOW} (same page, year selector), joined by member id and by surname + first given name (a member gets a new id in each chamber), and before {FIRST_HI} the Legislature\'s House Yearbook and Senate Yearbook 1959-2014 (data.capitol.hawaii.gov/sessions/session2014/docs/HouseYearBook.pdf, SenateYearBook.pdf), matched by name'),
          'FL': (pages_fl, f'the Florida Legislature\'s own per-term member lists, {FIRST_FL}-{FIRST_FL + 2} to the current term: House rosters with service dates (www.flhouse.gov/Sections/Representatives/representatives.aspx?LegislativeTermId=N, joined by House MemberId) and Senate lists (www.flsenate.gov/Senators/Y-Y+2, joined by Senate person id, with Elected/Resigned dates); who sits now from the 2026-2028 lists; the other chamber from each member\'s own "Legislative Service" lines (flhouse.gov details.aspx and flsenate.gov Senators/2026-2028/S<d>), checked against the other chamber\'s lists by name'),
          'NC': (pages_nc, f'who sits: the North Carolina General Assembly member lists for the 2025-2026 session (www.ncleg.gov/Members/MemberList/H and /S; cards marked Resigned or Deceased skipped), cross-checked with Members/MemberInfoReport/H and /S; service: the House and Senate Principal Clerks\' per-session lists on the NCGA document site (www.ncleg.gov/Documents/9 and /10, one folder per session {FIRST_NC}-{NOW}: the Senate "Seniority" list and the House "Members Terms" list, webservices.ncleg.gov/ViewDocSiteFile/N), a member named in session Y\'s list served Y-Y+1'),
          'VA': (pages_va, 'who sits: the Virginia House of Delegates member list (house.vga.virginia.gov/members, 2026 House) and the Senate of Virginia directory (apps.senate.virginia.gov/Senator/index.php); House years: the House Clerk\'s Office history database DOME (history.house.virginia.gov/members?session=273 for the 2026 session, members/<id> "service by session" table); Senate years: each senator\'s page (apps.senate.virginia.gov/Senator/memberpage.php?id=S..., biography "Member of the Senate: ..."), a senator\'s House years from DOME (name search) or else the biography "Member of the House: ..."'),
          'CO': (pages_co, f'who sits: the Colorado General Assembly legislator list for the 2026 Regular Session (leg.colorado.gov/legislators?sess=2026a, 75th General Assembly; rows marked resigned skipped); years of membership: the same site\'s per-session legislator lists ({FIRST_CO} to {NOW}, legislators?sess=YYYYa; these print each person\'s current title, so years only); the current chamber\'s start: the Legislative Council Staff 2026 House and Senate term-limit lists (content.leg.colorado.gov/publications/house-term-limits and /senate-term-limits, "Date Sworn In" and footnotes); the chamber of earlier years: the Rep./Sen. title on the member\'s bill sponsorships for that session (leg.colorado.gov/legislators/<slug>, filtered by session)'),
          'ID': (pages_id, 'who sits: the Idaho Legislature House and Senate membership pages (legislature.idaho.gov/house/house-membership/ and /senate/senate-membership/, the term that began 2026-12-01); service: each member page (legislature.idaho.gov/legislators/<id>/, Profile: "Nth term" in the current chamber and "(Served N terms, House|Senate YYYY-YYYY)" for earlier stints, joined with the same lines in the 2026 Legislative Directory, legislature.idaho.gov/wp-content/uploads/sessioninfo/2026/directory/Legislative_Directory.pdf)'),
          'KS': (pages_ks, f'who sits: the Kansas Legislature member lists for the 2025-2026 biennium (www.kslegislature.gov/{KS_BIEN}/house/representatives/ and /senate/senators/); service: the "Terms" card on each member page (www.kslegislature.gov/{KS_BIEN}/legislators/<id>/, years per chamber); browser-captured, the site refuses curl behind a Cloudflare challenge; for a page with no Terms card, the {KS_PREV} lists'),
          'NV': (pages_nv, 'who sits: the Nevada Legislature current member lists (www.leg.state.nv.us/App/Legislator/A/Assembly/Current and /Senate/Current; checked equal to the 84th (2027) session lists, with the lists\' vacancy remarks); service: each member page (www.leg.state.nv.us/App/Legislator/A/Assembly|Senate/Current/<district>), the "Legislative Service" lines "Nevada Assembly, ..." / "Nevada Senate, ..." (Legislative Counsel Bureau)'),
          'WI': (pages_wi, f'who sits: the Wisconsin Legislature member lists for the {WI_BIEN} biennium (docs.legis.wisconsin.gov/{WI_BIEN}/legislators/assembly and /senate); service from {FIRST_WI}: the Legislature\'s Legislator Histories (docs.legis.wisconsin.gov/legislators/N, every biennium per chamber and district); service before {FIRST_WI}: the Wisconsin Blue Book 2025-2026 (Legislative Reference Bureau), State legislators biographies, "Previous office" and "Current office" (docs.legis.wisconsin.gov/misc/lrb/blue_book/2025_2026/030_state_legislators.pdf; prose, every sentence printed)'),
          'ND': (pages_nd, f'who sits: the North Dakota Legislative Council\'s Members by District page for the {ND_ASM}th Legislative Assembly (www.ndlegis.gov/assembly/{ND_ASM}-{2 * ND_ASM + 1887}/regular/members/members-by-district; in office since 2026-12-01, Const. art. IV, sec. 7); service: each member\'s biography (www.ndlegis.gov/biography/<slug>), every Legislative Assembly session with the chamber, from the 55th (1997); before 1997, the Legislative Council library\'s "Dakota Lawmakers" (www.ndlegis.gov/sites/default/files/resource/library/dakota-lawmakers.pdf, dated 6/15/26)'),
          'AK': (pages_ak, f'the Alaska State Legislature\'s BASIS member information: who sits, the {AK_LEG}th Legislature (2025-2026) member list (www.akleg.gov/basis/mbr_info.asp?session={AK_LEG}; rows with a Resigned or Name Changed note skipped; terms begin the third Tuesday of January, AS 24.05.080); service: each member page\'s "Legislative Service" block (www.akleg.gov/basis/Member/Detail/{AK_LEG}?code=XXX), cross-checked against the member lists of every Legislature from the 1st (1959-1960)'),
          'OR': (pages_or, f'who sits: the Oregon Legislature\'s OLIS legislator list for the 2025-2026 interim (api.oregonlegislature.gov/odata/odataservice.svc/LegislativeSessions(\'2025I1\')/Legislators, the default session; terms begin the second Monday in January, Or. Const. art. IV, sec. 4), checked seat by seat against the Legislature\'s website member lists (www.oregonlegislature.gov/senate/Pages/SenatorsAll.aspx, /house/Pages/RepresentativesAll.aspx); service from {FIRST_OR_OLIS}: the OLIS Legislators list of every session (a member on a list in a biennium served both its years), with OLIS floor votes (MeasureVotes, by VoteName) for a year a list leaves out; service before {FIRST_OR_OLIS}: the Oregon State Archives (Secretary of State) Oregon Legislators and Staff Guide, one PDF per session 1985-2005 (records.sos.state.or.us/ORSOSWebDrawer/Record/<id>/File/document), matched by surname and given name'),
          'SD': (pages_sd, f'who sits: the South Dakota Legislature (Legislative Research Council) member list for the {SD_SEAT_YEAR} session (sdlegislature.gov/api/SessionMembers/Session/71, 101st Legislature; terms begin the first Monday of January, SDCL 3-1-2); service from {FIRST_SD}: the same API\'s member list for every regular and special session {FIRST_SD}-{NOW} (sdlegislature.gov/api/Sessions, api/SessionMembers/Session/<id>), joined by PersonId; service before {FIRST_SD}: the Legislature\'s historical listing of legislators (sdlegislature.gov/api/Historical/AllFlatMembers, matched by name and years) and each member\'s historical record (sdlegislature.gov/api/Historical/Member/<MemberId>, MemberServices by body and years)')}
d = json.load(open(proposal)); assert d['state'] == st, d['state']
pages = READER[st][0](d)
lo = (lambda a: f'{a - 1}-{UT_LO_MONTHS}') if st == 'UT' else (lambda a: f'{a - 1}-11-01')
# ME: Legislature n sits in early December of its first year and ends when the next sits, so its last year ends before
# December: with Dec 31 a span starting at the next swearing-in passed in the outgoing chamber (Faircloth: House 116th,
# Senate 117th; Open States' House span 1994-12-07..1996-12-03 was judged OK, 2026-12-05).
# FL: terms begin and end on general-election day (the 2024-2026 House term ran 11/06/24 - 11/03/26), so a range's
# last year ends on Nov 1: with Dec 31 a span starting on election day passed in the outgoing chamber (planted control:
# Tom Leek, House span moved to 2024-11-05, 2026-12-05).
# ND: terms begin on Dec 1 after the election (Const. art. IV, sec. 7), so a term ends on Nov 30: with Dec 31 a span
# starting on the Dec 1 a member moved chambers passed in the outgoing chamber (planted control: Jay Fisher, a House span
# starting 2026-12-01, reads OK with Dec 31 and OUTSIDE with Nov 30, 2026-12-05).
# HI: the same - a term begins and ends on general-election day (Const. art. III, sec. 4); control: a House span for
# McKelvey starting 2022-11-08, the day he moved to the Senate, reads OK with Dec 31 and OUTSIDE with Nov 1 (2026-12-05).
hi = (lambda b: f'{b}-11-30') if st in ('ME', 'ND') else (lambda b: f'{b}-11-01') if st in ('FL', 'HI') else (lambda b: f'{b}-12-31')
import unicodedata  # fold accents to their base letter: 'Gámez' is 'gamez', not 'g mez' (TX, 2026-12-05)
fold = lambda s: re.sub(r'[^a-z ]', ' ', unicodedata.normalize('NFKD', (s or '').lower().replace('-', ' ')).encode('ascii', 'ignore').decode())
# Nicknames that share no first three letters with the name, as found in batches 1-4 (2026-12-05): MA Cindy Friedman,
# ME Jack Ducharme, MN Tom Sexton and Jimmy Gordon, WI Bob Wirch and Bob Wittke;
# batch 6: ND Mike Motschenbacher (the Legislature: Michael).
NICK = {'cindy': 'cynthia', 'jack': 'john', 'tom': 'thomas', 'jimmy': 'james', 'jim': 'james', 'bob': 'robert',
        'bill': 'william', 'mike': 'michael', 'dick': 'richard', 'peggy': 'margaret', 'ted': 'edward', 'chuck': 'charles', 'hank': 'henry'}
def given_agrees(ours, theirs, surname):
    # Some given name, initial or nickname in quotes on one side starts a word on the other ("Rob" / "Robert", "J." / "John"),
    # or the two share their first three letters (Dave / David, Patti / Patricia), or NICK pairs them. Name order does not
    # matter ("Weissman, Mike"); a page name that is the surname alone cannot disagree. Tested on all 3,154 ON-ROSTER
    # members of batches 1-4: no namesake there, and every nickname passes.
    words = lambda s: [w for w in fold(s).split() if w not in (surname, 'jr', 'sr', 'ii', 'iii', 'iv')]
    a, b = words(ours), words(theirs)
    same = lambda x, y: x.startswith(y) or y.startswith(x) or (len(x) >= 3 and len(y) >= 3 and x[:3] == y[:3]) or NICK.get(x) == y or NICK.get(y) == x
    return not a or not b or any(same(x, y) for x in a for y in b)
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
    if pg and pg['name'] and surname in fold(pg['name']).split() and not given_agrees(p['full_name'], pg['name'], surname):
        # Same surname, another person: ID House 1A, Mark Sauter (ours) vs Jane L. Sauter (sworn in 2026-12-01), which the
        # surname test alone passed as ON-ROSTER and then judged his span OUTSIDE (2026-12-05). Fail closed, and print it:
        # a nickname the prefix rule cannot see (Bill / William) shows here and is read by hand.
        notes.append(f"{p['full_name']}: the legislature names {pg['name']!r} in {'-'.join(seat)}; same surname, no given name agrees - OFF-ROSTER")
        pg = None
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
