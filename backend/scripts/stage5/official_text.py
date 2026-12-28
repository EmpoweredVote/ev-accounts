"""Official-site bill text for TX, PA, MA and MI, with no LegiScan call (the LegiScan API and its dataset downloads are
blocked; trail D70). The text is fetched from the legislature's own site and judged by its CONTENT, never by status.

  python3 -I official_text.py locate --ids <ids.txt> --out <locate.tsv>
      One read-only, filtered query (DATABASE_URL, psql): the essentials.legislative_bills rows for the ids' numbers in
      these four states' sessions, through the session index. The row's external_id (legiscan-<bill_id>) picks the exact
      bill in the LegiScan dataset already on disk, and its title is a second identity check. The DB has no bill text.
  python3 -I official_text.py fetch --ids <ids.txt> --out <dir> [--locate <locate.tsv>] [--ds <dataset dir>]
                                    [--findings <dir>] [--log <fetch-log.tsv>] [--pace 2]
      For each id (STATE-KIND-NUMBER-YEAR, e.g. TX-HB-1040-2025): find the text URL, fetch it with the whole browser
      header set (CC_0424), check its content, and write <dir>/<id>.<version>.<ext> plus <dir>/<id>.<version>.txt whose
      first line names id, version, date, URL and sha256 (the layout of stage5/legiscan/texts, so the Stage 5 skeleton,
      fill and merge steps read it as they read any fetched text). A refused page is not kept. One row per id is
      appended to the log: id, state, status (ok | refused | failed), url, sha256, note. The note starts with
      "locator: ..." saying where the URL came from (db+dataset, dataset, db+built, built, db+bill page, bill page).

Which version: the dataset's Enrolled or Chaptered text, else its latest (the rule the KY and federal fetchers use:
enrolled text beats as-introduced). A bill missing from the dataset: Michigan's bill page lists its documents (public act,
enrolled, concurred, engrossed, introduced, in that order); Massachusetts' filed copy is at /Bills/<court>/<number>.pdf.

What the content check requires (check_content), per state:
  TX  the page <title> "<legislature>(<session>) <KIND> <n>" for the id's legislature (and the session when one is
      known), and "H.B. No. <n>" (S.B., S.C.R., ...; an enrolled resolution spells it "SENATE RESOLUTION NO. <n>"). Texas serves an 854-byte "not available" page for
      some versions: refused by size and by phrase.
  PA  "<HOUSE|SENATE> <BILL|RESOLUTION> No. <n>", "Session of <year>" with the year in the id's two-year session, and the
      printer's number the URL asked for (the current one, not a "PRIOR PRINTER'S NO.").
  MA  "<HOUSE|SENATE> . . . No. <n>" (or "HOUSE DOCKET, NO. <n>"), and "(<start>-<end>)" for the id's General Court.
  MI  "<HOUSE|SENATE> BILL NO. <n>" (or RESOLUTION); and the bill page "<House|Senate> Bill <n> of <year>"
      with the year in the id's session, which must list the fetched document (the text itself prints no session).
  all the bill's number in the document's front matter (FRONT), at least 400 characters of text, no block or
      JavaScript-wall phrase, and half or more of the title's words (not for MI: its catchline title is not in the text).
A DB row naming another LegiScan bill than the one on disk, or a number the DB holds in two sessions of one year with
no finding to pick one, is refused, never guessed.
A wrong number, chamber or session is refused. Virginia is not here: its LIS API answers 401 without a key (gap).
"""
import collections, glob, hashlib, html, json, os, re, subprocess, sys, time
from urllib.parse import urlsplit, parse_qs

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import _door  # noqa: E402
from _cited_page import BROWSER_HEADERS  # noqa: E402  the one header set (CC_0424)

GH = os.path.expanduser('~/Documents/GitHub')
DEFAULT_DS = f'{GH}/.planning/research/s3-prep-gun-policy/stage5/legiscan/ds'
DEFAULT_FINDINGS = os.path.join(os.path.dirname(os.path.dirname(HERE)), 'data', 'source-store', 'findings')
STATES = ('TX', 'PA', 'MA', 'MI')
JURIS = {'TX': 'texas', 'PA': 'pennsylvania', 'MA': 'massachusetts', 'MI': 'michigan'}
HOSTS = {'TX': ['capitol.texas.gov', 'legis.state.tx.us'], 'PA': ['palegis.us', 'legis.state.pa.us'],
         'MA': ['malegislature.gov'], 'MI': ['legislature.mi.gov']}
MIN_BYTES, MIN_CHARS, TITLE_SHARE = 1500, 400, 0.5
# The bill's own number must stand in the document's front matter, not anywhere in it: a body clause can name another
# bill ("proposed by H.J.R. No. 3"). Measured on the 222 texts of 2026-12-21: the first match is at most 111 characters
# in (TX, PA, MA) and 702 in Michigan (a public act opens with its sponsor list). Both bounds leave twice that or more.
FRONT = {'TX': 1500, 'PA': 1500, 'MA': 1500, 'MI': 2000}
BLOCKED = ('access denied', 'request rejected', 'captcha', 'just a moment', 'enable javascript',
           'you need to enable javascript', 'are not available. please', 'page not found', 'the resource cannot be found')
STOP = set('the and for with that this from into such under than which their other certain about relating relative '
           'provide providing provides further act acts an of to in on by or a as be is its at amends amending '
           'adds sec section'.split())
LOG_COLS = ['id', 'state', 'status', 'url', 'sha256', 'note']


class Refused(Exception):
    """The page is not this bill's text: wrong number, chamber or session, a block page, or too little text."""


class Failed(Exception):
    """No URL could be found, or the fetch did not complete."""


# ---------------------------------------------------------------- ids, sessions

def parse_id(bid):
    m = re.fullmatch(r'(TX|PA|MA|MI)-([A-Z]+)-(\d+)-(\d{4})', bid)
    if not m: raise Failed(f'not a TX/PA/MA/MI bill id: {bid}')
    return {'id': bid, 'state': m[1], 'kind': m[2], 'num': m[3], 'year': int(m[4])}


def biennium(year):
    """The two-year session holding a year (all four states start it in an odd year)."""
    start = year if year % 2 else year - 1
    return start, start + 1


def tx_legislature(year): return (biennium(year)[0] - 1847) // 2      # 2025 -> 89
def ma_court(year): return (biennium(year)[0] - 1637) // 2            # 2023 -> 193


def session_years(name):
    """Years a DB session name covers: '2023-2024 ...' -> {2023, 2024}; '2019 Texas ...' -> {2019};
    '891 Texas Special Session' (legislature 89, special 1) -> {2025}."""
    m = re.match(r'(\d{4})-(\d{4})', name)
    if m: return set(range(int(m[1]), int(m[2]) + 1))
    m = re.match(r'(\d{4})\b', name)
    if m: return {int(m[1])}
    m = re.match(r'(\d{2})(\d)\b', name)
    if m: return {1847 + 2 * int(m[1])}
    return set()


def tx_session_of(name):
    """'R' for a regular session, '1'..'4' for a special one (the code Texas prints, as in 89(1) or tlodocs/891)."""
    if re.search(r'(?i)special', name):
        m = re.match(r'\d{2}(\d)\b', name) or re.search(r'(\d)(?:st|nd|rd|th)[ _]Special', name)
        return m[1] if m else None
    return 'R'


# ---------------------------------------------------------------- locators

def load_locate(path):
    """locate.tsv -> {(state, NUMBER): [row, ...]}; NUMBER without spaces, upper case."""
    out = collections.defaultdict(list)
    if not path: return out
    for line in open(path, encoding='utf-8'):
        f = line.rstrip('\n').split('\t')
        if len(f) < 7 or f[0] == 'jurisdiction': continue
        st = {v: k for k, v in JURIS.items()}.get(f[0])
        if st: out[(st, f[2].replace(' ', '').upper())].append(dict(zip(['jurisdiction', 'session', 'number', 'external_id', 'source', 'url', 'title'], f)))
    return out


def finding_hints(ids, findings_dir):
    """{id: [url, ...]} from the store findings that name each id (a Texas finding's LegSess=88R picks the session)."""
    want, out = set(ids), collections.defaultdict(list)
    for f in glob.glob(os.path.join(findings_dir or '', '*.json')):
        raw = open(f, encoding='utf-8').read()
        if not any(i in raw for i in want): continue
        for x in json.loads(raw).get('findings', []):
            if x.get('instrument_id') in want and x.get('url'): out[x['instrument_id']].append(x['url'])
    return out


def tx_hint(urls):
    """The Texas session code a finding URL names (LegSess=88R, tlodocs/881/), or None when they disagree or say nothing."""
    got = set()
    for u in urls:
        m = re.search(r'(?i)LegSess=(\d{2})([R1-4])\b', u) or re.search(r'(?i)tlodocs/(\d{2})([R1-4])/', u)
        if m: got.add((int(m[1]), m[2].upper()))
    return got.pop() if len(got) == 1 else None


def ds_files(ds, b):
    """Dataset bill files for the id's number in sessions holding its year: [(session folder, path)]."""
    st, name = b['state'], b['kind'] + b['num']
    out = []
    for f in _door.files(ds, st, st, '*', 'bill', f'{name}.json'):
        sess = f.split('/')[-3]; m = re.match(r'(\d{4})-(\d{4})', sess)
        if m and int(m[1]) <= b['year'] <= int(m[2]): out.append((sess, f))
    return sorted(out)


def pick_text(texts):
    """Enrolled or Chaptered, else the latest."""
    return ([t for t in texts if t.get('type') in ('Enrolled', 'Chaptered')] or texts or [None])[-1]


def resolve(b, ds, locate, hints):
    """{url, version, date, doc, title, locator, session} for a bill, or Failed. Session is (legislature, code) for TX."""
    rows = [r for r in locate.get((b['state'], b['kind'] + b['num']), []) if b['year'] in session_years(r['session'])]
    files = ds_files(ds, b)
    sess = None
    if b['state'] == 'TX':   # a finding's own session code goes first: the DB holds Texas special sessions only from Open States
        h = tx_hint(hints.get(b['id'], []))
        if h:
            sess = h
            if len(files) > 1: files = [(s, f) for s, f in files if tx_session_of(s.replace('_', ' ')) == h[1]]
            rows = [r for r in rows if tx_session_of(r['session']) == h[1]] or rows
    by_id = {r['external_id'][len('legiscan-'):]: r for r in rows if r['external_id'].startswith('legiscan-')}
    if len(files) > 1 and len(rows) == 1 and by_id:   # one DB row in that year: its LegiScan id picks the dataset bill
        files = [(s, f) for s, f in files if str(json.load(open(f))['bill']['bill_id']) in by_id] or files
    if len(files) > 1:
        raise Failed(f'{len(files)} sessions hold this number in {b["year"]} ({", ".join(s for s, _ in files)}); no finding or DB row picks one')
    hinted = b['state'] == 'TX' and sess is not None
    if len(files) == 1 and by_id:   # refuse, never guess: the DB names another LegiScan bill than the only one on disk
        on_disk = str(json.load(open(files[0][1]))['bill']['bill_id'])
        if on_disk not in by_id:
            raise Failed(f'the DB row names LegiScan bill {", ".join(sorted(by_id))}, the only dataset bill on disk is {on_disk} ({files[0][0]})')
    if len(files) <= 1 and len({r['session'] for r in rows}) > 1 and not hinted:
        raise Failed(f'the DB holds this number in {len({r["session"] for r in rows})} sessions of {b["year"]} '
                     f'({"; ".join(sorted({r["session"] for r in rows}))}), the dataset {"one" if files else "none"}, and no finding names the session')
    row = by_id.get(str(json.load(open(files[0][1]))['bill']['bill_id'])) if files else None
    row = row or (rows[0] if len(rows) == 1 else None)
    via_db = bool(files and row and row['external_id'].startswith('legiscan-') and row is by_id.get(str(json.load(open(files[0][1]))['bill']['bill_id'])))
    title = (row or {}).get('title', '')
    if files:
        bill = json.load(open(files[0][1]))['bill']
        t = pick_text(bill.get('texts') or [])
        if not t or not t.get('state_link'): raise Failed('the dataset bill has no official text link')
        url = t['state_link'].replace('http://www.legis.state.tx.us/', 'https://capitol.texas.gov/')
        if b['state'] == 'TX' and not sess:
            sess = (tx_legislature(b['year']), tx_session_of(files[0][0].replace('_', ' ')))
        return {'url': url, 'version': t['type'], 'date': t.get('date', ''), 'doc': t.get('doc_id', ''),
                'title': title or bill.get('title', ''), 'title2': bill.get('description', ''),
                'locator': 'db+dataset' if via_db else ('dataset, db title' if row else 'dataset'), 'session': sess}
    tag = 'db+' if rows else ''
    if b['state'] == 'MA' and b['kind'] in ('H', 'S', 'HD', 'SD'):
        return {'url': f'https://malegislature.gov/Bills/{ma_court(b["year"])}/{b["kind"]}{b["num"]}.pdf', 'version': 'Filed',
                'date': '', 'doc': '', 'title': title, 'title2': '', 'locator': tag + 'built', 'session': None}
    if b['state'] == 'MI':
        return {'url': None, 'version': None, 'date': '', 'doc': '', 'title': title, 'title2': '', 'locator': tag + 'bill page', 'session': None}
    raise Failed('not in the dataset on disk and no official URL pattern for this state')


# ---------------------------------------------------------------- fetch

def host_ok(state, url):
    try: u = urlsplit(url); host = (u.hostname or '').lower()
    except ValueError: return False
    return u.scheme in ('http', 'https') and any(host == h or host.endswith('.' + h) for h in HOSTS[state])


def get(url, path, state):
    """Fetch url to path with the whole browser header set. The start and the final URL (after redirects) must be on the
    state's official hosts. file:// only in test mode (STAGE5_TEST=1). Returns (bytes, final URL). Status is never read."""
    local = url.startswith('file://')
    if local and os.environ.get('STAGE5_TEST') != '1': raise Failed(f'file URL refused outside test mode: {url}')
    if not local and not host_ok(state, url): raise Refused(f'not an official {state} host: {url}')
    cmd = ['curl', '-sS', '-L', '--max-time', '90', '--max-redirs', '5', '--compressed', '-o', path, '-w', '%{url_effective}']
    for k, v in BROWSER_HEADERS.items(): cmd += ['-H', f'{k}: {v}']
    p = subprocess.run(cmd + ['--', url], capture_output=True, text=True)
    if p.returncode != 0 or not os.path.exists(path): raise Failed(f'fetch failed ({p.returncode}): {p.stderr.strip()[:200]}')
    eff = p.stdout.strip() or url
    if not local and not host_ok(state, eff):
        os.remove(path); raise Refused(f'redirected off the official {state} hosts: {eff}')
    return open(path, 'rb').read(), eff


def to_text(blob, path):
    """PDF through pdftotext -layout, which keeps NO change marks (PA and MA: run the .pdf.marks.json step before calling
    one a text fault). HTML through bill_readers.html_marked: struck words [-...-] and added words {+...+} where the page
    marks them by tag, inline style or stylesheet class (Michigan's bold span.mibillnew counts as added since 2026-12-21)."""
    if blob.startswith(b'%PDF'):
        p = subprocess.run(['pdftotext', '-enc', 'UTF-8', '-layout', path, '-'], capture_output=True)
        if p.returncode != 0: raise Refused(f'pdftotext failed: {p.stderr.decode("utf-8", "replace")[:200]}')
        return p.stdout.decode('utf-8', 'replace')
    import bill_readers
    raw = blob.decode('utf-8', 'replace')
    if raw.count('\ufffd') > 20: raw = blob.decode('cp1252', 'replace')
    return re.sub(r'\n\s*\n+', '\n\n', bill_readers.html_marked(raw))


def flat(s): return re.sub(r'\s+', ' ', html.unescape(s or '')).strip()


def visible(raw):
    return flat(re.sub(r'(?s)<[^>]+>', ' ', re.sub(r'(?is)<(script|style)\b.*?</\1\s*>', ' ', raw)))


def words(s): return {w for w in re.findall(r'[a-z]{4,}', (s or '').lower()) if w not in STOP}


def title_share(title, text):
    w = words(title)
    if not w: return None
    t = words(text)
    return len(w & t) / len(w)


def _no(n): return rf'No\.?\s*0*{n}(?!\d)'


def check_content(b, text, raw='', meta=None, page=''):
    """Raise Refused unless text is the bill b names, in its session. raw: the fetched HTML (TX reads its <title>);
    meta: resolve()'s dict (url, title, session); page: Michigan's bill page HTML. Returns the evidence string."""
    meta = meta or {}
    st, kind, n, y = b['state'], b['kind'], b['num'], b['year']
    f = flat(text); low = f.lower()
    if len(f) < MIN_CHARS: raise Refused(f'only {len(f)} characters of text')
    hit = [w for w in BLOCKED if w in low[:3000]]
    if hit: raise Refused(f'reads as a block or error page ({hit[0]!r})')
    ev = []
    if st == 'TX':
        dotted = r'\.\s*'.join(kind) + r'\.'
        body = {'H': 'HOUSE', 'S': 'SENATE'}.get(kind[0], '?')
        typ = {'B': 'BILL', 'R': 'RESOLUTION', 'CR': 'CONCURRENT RESOLUTION', 'JR': 'JOINT RESOLUTION'}.get(kind[1:], '?')
        spelled = rf'\b{body}\s+{typ}\s+{_no(n)}'   # an enrolled resolution prints "SENATE RESOLUTION NO. 174"
        head = f[:FRONT[st]]
        if not (re.search(rf'\b{dotted}\s*{_no(n)}', head) or re.search(spelled, head, re.I)):
            raise Refused(f'no "{".".join(kind)}. No. {n}" (or "{body} {typ} No. {n}") in the first {FRONT[st]} characters')
        m = re.search(r'(?i)<title>\s*(\d{2})\(([R1-4])\)\s+([A-Z]+)\s+(\d+)\b', raw or '')
        if not m: raise Refused('no "<legislature>(<session>) <bill>" page title')
        if (m[3], m[4].lstrip('0')) != (kind, n.lstrip('0')): raise Refused(f'page title names {m[3]} {m[4]}, not {kind} {n}')
        want = meta.get('session') or (tx_legislature(y), None)
        if int(m[1]) != want[0]: raise Refused(f'page title is the {m[1]}th Legislature, the id is the {want[0]}th')
        if want[1] and m[2] != want[1]: raise Refused(f'page title is session {m[2]}, the bill is session {want[1]}')
        ev.append(f'title tag {m[1]}({m[2]}) {m[3]} {m[4]}')
    elif st == 'PA':
        body = {'H': 'HOUSE', 'S': 'SENATE'}[kind[0]]; typ = {'B': 'BILL', 'R': 'RESOLUTION'}.get(kind[1:], None)
        if not typ: raise Refused(f'unknown PA kind {kind}')
        if not re.search(rf'\b{body}\s+{typ}\s+{_no(n)}', f[:FRONT[st]]): raise Refused(f'no "{body} {typ} No. {n}" in the first {FRONT[st]} characters')
        s = re.search(r'Session of\s+(\d{4})', f[:FRONT[st]])
        if not s or int(s[1]) not in biennium(y): raise Refused(f'session {s[1] if s else "missing"}, the id is {biennium(y)[0]}-{biennium(y)[1]}')
        pn = re.search(r'(?i)(?:/PN|[?&]pn=)(\d+)', meta.get('url') or '')
        if pn:
            # an amended bill prints "PRIOR PRINTER'S NO. 301 PRINTER'S NO. 1090": the current one is the one not marked prior
            got = re.search(r"(?<!PRIOR )PRINTER'S\s+NO\.\s*(\d+)", f)
            if not got or int(got[1]) != int(pn[1]): raise Refused(f"printer's number {got[1] if got else 'missing'}, the URL asked for {pn[1]}")
        ev.append(f'{body} {typ} No. {n}; Session of {s[1]}' + (f'; PN {pn[1]}' if pn else ''))
    elif st == 'MA':
        body = {'H': 'HOUSE', 'S': 'SENATE'}[kind[0]]
        if kind.endswith('D'): pat = rf'\b{body}\s+DOCKET,?\s+{_no(n)}'
        else: pat = rf'\b{body}\s*(?:\.\s*)+{_no(n)}'
        if not re.search(pat, f[:FRONT[st]], re.I): raise Refused(f'no "{body} ... No. {n}" in the first {FRONT[st]} characters')
        a, z = biennium(y)
        if not re.search(rf'\(\s*{a}\s*-\s*{z}\s*\)', f): raise Refused(f'no "({a}-{z})" General Court line')
        ev.append(f'{body}{" DOCKET" if kind.endswith("D") else ""} No. {n}; ({a}-{z})')
    elif st == 'MI':
        body = {'H': 'HOUSE', 'S': 'SENATE'}[kind[0]]
        typ = {'B': 'BILL', 'R': 'RESOLUTION', 'CR': 'CONCURRENT RESOLUTION', 'JR': 'JOINT RESOLUTION'}.get(kind[1:])
        if not typ: raise Refused(f'unknown MI kind {kind}')
        if not re.search(rf'\b{body}\s+{typ}\s+{_no(n)}', f[:FRONT[st]], re.I): raise Refused(f'no "{body} {typ} No. {n}" in the first {FRONT[st]} characters')
        t = re.search(r'(?i)<title>\s*(House|Senate)\s+(Bill|Resolution|Concurrent Resolution|Joint Resolution)\s+(\d+)\s+of\s+(\d{4})', page or '')
        if not t: raise Refused('no Michigan bill page title to confirm the session')
        if (t[1].upper(), t[2].upper(), t[3]) != (body, typ, n.lstrip('0')): raise Refused(f'bill page is {t[1]} {t[2]} {t[3]}, not {body} {typ} {n}')
        if int(t[4]) not in biennium(y): raise Refused(f'bill page is of {t[4]}, the id is {biennium(y)[0]}-{biennium(y)[1]}')
        path = urlsplit(meta.get('url') or '').path
        if not path or path.lower() not in (page or '').lower(): raise Refused(f'the bill page does not list {path}')
        ev.append(f'{body} {typ} No. {n}; bill page {t[1]} {t[2]} {t[3]} of {t[4]} lists the document')
    if st == 'MI':
        # Not used for Michigan: its title on file is a catchline ("Crimes: weapons; ...") the text does not print, so on
        # the document alone 5 of 19 correctly fetched MI bills scored under half (2026-12-21); the bill page always holds
        # it, so counting the page proved nothing. Michigan's identity rests on the number and the bill page above.
        ev.append('title words: not used (MI)')
    else:
        share = max([s for s in (title_share(meta.get('title'), f), title_share(meta.get('title2'), f)) if s is not None], default=None)
        if share is not None and share < TITLE_SHARE: raise Refused(f'only {share:.0%} of the title words are in the text')
        ev.append('title words ' + ('n/a' if share is None else f'{share:.0%}'))
    ev.append(f'{len(f)} chars')
    return '; '.join(ev)


MI_ORDER = ('publicact', 'billenrolled', 'billconcurred', 'billengrossed', 'billintroduced',
            'resolutionenrolled', 'resolutionadopted', 'resolutionintroduced')


def mi_pick(page):
    """(url, version) of the document to read from a Michigan bill page: the first kind in MI_ORDER it lists (HTML copy).
    The page writes its links unquoted (href=/documents/2023-2024/...), so the match takes either form."""
    links = re.findall(r'''(?i)href=["']?(/?documents/\d{4}-\d{4}/[^"'\s>]+\.htm)''', page or '')
    for kind in MI_ORDER:
        hit = [u for u in links if f'/{kind}/' in u.lower()]
        if hit: return 'https://legislature.mi.gov/' + hit[-1].lstrip('/'), kind
    return None, None


def mi_page(b, out, pace):
    """Michigan's bill page for the id (tried for the id's year, then the other year of its session): (html, url)."""
    word = {'HB': 'HB', 'SB': 'SB', 'HR': 'HR', 'SR': 'SR', 'HCR': 'HCR', 'SCR': 'SCR', 'HJR': 'HJR', 'SJR': 'SJR'}.get(b['kind'], b['kind'])
    tried = []
    for yy in [b['year']] + [x for x in biennium(b['year']) if x != b['year']]:
        url = f'https://legislature.mi.gov/Bills/Bill?ObjectName={yy}-{word}-{int(b["num"]):04d}'
        if os.environ.get('STAGE5_TEST') == '1' and os.environ.get('STAGE5_TEST_MI_PAGE'): url = os.environ['STAGE5_TEST_MI_PAGE']
        p = os.path.join(out, f'.{b["id"]}.billpage.part')
        try:
            blob, _ = get(url, p, 'MI')
        finally:
            if os.path.exists(p): os.remove(p)
        time.sleep(pace)
        page = blob.decode('utf-8', 'replace')
        if re.search(r'(?i)<title>\s*(House|Senate)\s+\w', page): return page, url
        tried.append(url)
    raise Failed(f'no Michigan bill page at {", ".join(tried)}')


def fetch_one(b, meta, out, pace=2.0):
    """Fetch, check and write one bill. Returns (status, url, sha256, note)."""
    page = ''
    if b['state'] == 'MI':
        page, purl = mi_page(b, out, pace)
        if not meta.get('url'):
            meta['url'], meta['version'] = mi_pick(page)
            if not meta.get('url'): raise Failed(f'the bill page lists no bill document ({purl})')
    url = meta['url']
    tag = re.sub(r'[^a-z0-9]+', '-', (meta.get('version') or 'text').lower()).strip('-')
    ext = 'pdf' if url.lower().endswith('.pdf') or '/pdf/' in url.lower() or 'txttype=pdf' in url.lower() else 'htm'
    part = os.path.join(out, f'.{b["id"]}.part')
    try:
        blob, eff = get(url, part, b['state'])
        if blob.startswith(b'%PDF'): ext = 'pdf'
        if len(blob) < MIN_BYTES: raise Refused(f'body is {len(blob)} bytes (a block or "not available" page is short)')
        text = to_text(blob, part)
        ev = check_content(b, text, '' if ext == 'pdf' else blob.decode('utf-8', 'replace'), meta, page)
        sha = hashlib.sha256(blob).hexdigest()
        dest = os.path.join(out, f'{b["id"]}.{tag}.{ext}')
        os.replace(part, dest)
        doc = f' (dataset doc {meta["doc"]})' if meta.get('doc') else ''
        open(os.path.join(out, f'{b["id"]}.{tag}.txt'), 'w', encoding='utf-8').write(
            f'# {b["id"]} | {meta.get("version") or ""} | {meta.get("date") or ""} | official copy, {eff}{doc} | sha256 {sha}\n' + text)
        return 'ok', eff, sha, ev
    finally:
        if os.path.exists(part): os.remove(part)


def cmd_fetch(a):
    if os.environ.get('STAGE5_TEST') != '1':   # one door for bill texts (CA_0776): this fetched to a topic folder, so the next topic fetched again
        raise SystemExit('official_text.py fetch is closed: run `npm run bill-text --prefix backend -- get <bill>... --out <dir>`. '
                         'It reads the shared store first, saves what it downloads, and writes the same file layout.')
    ids = [l.strip() for l in open(a['--ids']) if l.strip() and not l.startswith('#')]
    out = a['--out']; os.makedirs(out, exist_ok=True)
    locate = load_locate(a.get('--locate'))
    hints = finding_hints(ids, a.get('--findings', DEFAULT_FINDINGS))
    ds = a.get('--ds', DEFAULT_DS); pace = float(a.get('--pace', 2))
    log = a.get('--log') or os.path.join(out, 'fetch-log.tsv')
    new = not os.path.exists(log)
    counts = collections.Counter()
    with open(log, 'a', encoding='utf-8') as lf:
        if new: lf.write('\t'.join(LOG_COLS) + '\n')
        for bid in ids:
            url = sha = ''; loc = ''
            try:
                b = parse_id(bid)
                meta = resolve(b, ds, locate, hints); loc = meta['locator']; url = meta.get('url') or ''
                status, url, sha, note = fetch_one(b, meta, out, pace)
            except Refused as e: status, note = 'refused', str(e)
            except Failed as e: status, note = 'failed', str(e)
            except Exception as e:   # one bad bill never stops the run: it is a failed row with the error named
                status, note = 'failed', f'unexpected {type(e).__name__}: {e}'
            st = bid.split('-')[0]
            counts[(st, status)] += 1
            lf.write('\t'.join([bid, st, status, url, sha, f'locator: {loc or "none"}; {note}'.replace('\t', ' ').replace('\n', ' ')]) + '\n'); lf.flush()
            print(status, bid, note[:160], flush=True)
            time.sleep(pace)
    for k in sorted(counts): print(*k, counts[k])
    return 0


def cmd_locate(a):
    """The one read-only query: bills with the ids' numbers, in these states' sessions, through the session index."""
    ids = [parse_id(l.strip()) for l in open(a['--ids']) if l.strip() and not l.startswith('#')]
    nums = sorted({b['kind'] + b['num'] for b in ids})
    states = sorted({JURIS[b['state']] for b in ids})
    lit = lambda xs: ','.join("'" + re.sub(r'[^A-Za-z0-9]', '', x) + "'" for x in xs)
    q = ("select s.jurisdiction, s.name, b.number, b.external_id, b.source, b.url, regexp_replace(coalesce(b.title,''), '[\\t\\n]', ' ', 'g') "
         "from essentials.legislative_bills b join essentials.legislative_sessions s on s.id = b.session_id "
         f"where b.session_id in (select id from essentials.legislative_sessions where jurisdiction in ({lit(states)})) "
         f"and upper(replace(b.number, ' ', '')) in ({lit(nums)})")
    db = os.environ.get('DATABASE_URL')
    if not db: sys.exit('DATABASE_URL is not set (run from backend/ with its .env loaded)')
    p = subprocess.run(['psql', db, '-X', '-q', '-A', '-t', '-F', '\t', '-v', 'ON_ERROR_STOP=1',
                        '-c', "set default_transaction_read_only = on; set statement_timeout = '30s';", '-c', q],
                       capture_output=True, text=True)
    if p.returncode != 0: sys.exit(p.stderr[-500:])
    rows = [l for l in p.stdout.splitlines() if l.count('\t') >= 6]
    open(a['--out'], 'w', encoding='utf-8').write('jurisdiction\tsession\tnumber\texternal_id\tsource\turl\ttitle\n' + '\n'.join(rows) + '\n')
    print(f'{len(rows)} rows -> {a["--out"]}')
    return 0


def main(argv):
    if not argv or argv[0] not in ('fetch', 'locate'): sys.exit(__doc__)
    a = {}; it = iter(argv[1:])
    for k in it: a[k] = next(it, '')
    need = ['--ids', '--out']
    if any(k not in a for k in need): sys.exit(f'{argv[0]} needs ' + ' '.join(need))
    return cmd_fetch(a) if argv[0] == 'fetch' else cmd_locate(a)


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
