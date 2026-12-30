"""bill-text: the one way to get a bill's text. It is downloaded once, saved, and read from our copy ever after.

  npm run bill-text --prefix backend -- get <bill> [<bill>...] --out <dir> [--version enrolled|introduced|<name>]
        [--session 2023-2024] [--special 1] [--title "..."] [--original] [--offline] [--retry-refused "<person>"]
  npm run bill-text --prefix backend -- has <bill>...            what the store holds (no request, writes nothing)
  npm run bill-text --prefix backend -- put <bill> --file <f> --url <official address> --version <name> [--date D]
                                                              save a copy fetched by hand or by a browser
  npm run bill-text --prefix backend -- remake <bill>...         make the text again from our saved original, after a fix
                                                              to this tool (no outside request)
  npm run bill-text --prefix backend -- no-changes <bill> --version <name> --note "<how the document was checked>"

<bill> is STATE-KIND-NUMBER-YEAR (TX-SB-13-2023; US-HR-8-2019), a special session STATE-KIND-NUMBER-S1-YEAR.
Order: the store; the federal bulk files on this Mac; the state's own site (Indiana: its official API); then LegiScan's
copy, only with --allow-legiscan, only from 2026-12-24, and only through the counted gate (lib/legiscan_counted.py).
A text is saved before it is returned. A refused address is saved too, and not tried again without --retry-refused.

`get` writes <out>/<bill>.<version>.txt: a '#' line (id, version, date, address, sha256, marks) and then the text, with
struck words as [-...-] and added words as {+...+}. MARKS HAVE THREE ANSWERS: marks; no-changes (a person checked the
document); unknown. 🔴 "unknown" never means "no changes": open the original (--original writes it) before saying so.
🔴 The year is the SESSION's year. A bill filed in November or December belongs to the next session: under its filing year
Texas, Florida, Virginia, South Carolina and Missouri often hold ANOTHER bill of that number, and it comes back with no error
(50 bills, 2026-12-29). So each line ends with the bill's title: read it. For several bills, --titles <tsv: bill, title you
expect> refuses a bill whose title is another one; --title does it for one bill.
Prints one line per bill. Exit 0 all found; 1 some not found or refused; 2 usage.

Tables: essentials.bill_text_documents / _claims / _refusals (CA_0776). Files: private bucket bill-texts (CA_0777).
A bill is its session, never number + year alone: when two sessions of a year hold the number, `get` stops and lists them.
"""
import datetime, glob, hashlib, html, json, os, re, subprocess, sys, tempfile, time, urllib.error, urllib.parse, urllib.request
import urllib.robotparser, uuid, zipfile

HERE = os.path.dirname(os.path.abspath(__file__)); BACKEND = os.path.dirname(HERE)
sys.path[:0] = [os.path.join(HERE, 'stage5'), os.path.join(HERE, 'lib')]
import _door  # noqa: E402  the one door to the session folders
import bill_readers as br, marks_reach, official_text as ot  # noqa: E402
import legiscan_counted as lc  # noqa: E402
from page_store import robots_answer, robots_groups  # noqa: E402

RESEARCH = os.environ.get('BILL_TEXT_RESEARCH') or os.path.expanduser('~/Documents/GitHub/.planning/research')
DATASETS = [os.path.join(RESEARCH, 'legiscan-cache/datasets'), os.path.join(RESEARCH, 'legiscan-cache/datasets-openstates'), os.path.join(RESEARCH, 's3-prep-gun-policy/stage5/legiscan/ds')]
GOVINFO = os.path.join(RESEARCH, 'bill-text/govinfo')
LEGISCAN_FROM = datetime.date(2026, 12, 24)
UA = 'EmpoweredVoteBot/1.0'
BUCKET, TOOL, PACE = 'bill-texts', 'bill-text/11', 2.0   # /11: Arizona's plural title words; /10: Arizona's new words; /9: Hawaii's hand-stamped numbers and lost page tops; /6: Michigan's added words were read as struck; /5: one page address for every version (CA, IN), California's bulk XML; /4: MN, SC, KY, MA numbers and the session's year; /3: XML pieces kept apart; /2: Colorado's numbers
MIME = {'pdf': 'application/pdf', 'html': 'text/html', 'xml': 'application/xml', 'txt': 'text/plain'}
STATE_NAMES = dict(zip('AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND '
    'OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR'.split(), [s.replace('_', ' ') for s in
    'alabama alaska arizona arkansas california colorado connecticut delaware florida georgia hawaii idaho illinois indiana '
    'iowa kansas kentucky louisiana maine maryland massachusetts michigan minnesota mississippi missouri montana nebraska '
    'nevada new_hampshire new_jersey new_mexico new_york north_carolina north_dakota ohio oklahoma oregon pennsylvania '
    'rhode_island south_carolina south_dakota tennessee texas utah vermont virginia washington west_virginia wisconsin '
    'wyoming puerto_rico'.split()]))
KIND = {'FL': {'HB': 'H', 'SB': 'S'}, 'NC': {'HB': 'H', 'SB': 'S'}, 'SC': {'HB': 'H', 'SB': 'S'}, 'ID': {'HB': 'H', 'SB': 'S'},
        'MA': {'HB': 'H', 'SB': 'S'}, 'VA': {'HJ': 'HJR', 'SJ': 'SJR'}}
ORD = {w: str(i + 1) for i, w in enumerate('first second third fourth fifth sixth seventh eighth ninth'.split())}
ROMAN = {'i': '1', 'ii': '2', 'iii': '3', 'iv': '4', 'v': '5'}
STATE_NOTES = {'TN': 'Tennessee writes its changes in words ("by deleting ... and substituting ..."), not with marks.',
               'CO': 'Colorado PDFs mark additions only: dashed-through deletions do not reach the text.',
               'IN': 'Indiana prints added words in bold, which are NOT marked here: only deletions show. Open the original for additions.',
               'CA': "California's marks compare one bill version with the version before it, not with the law."}


class Stop(Exception):
    """No text, with a reason a person can act on."""


class Refusal(Exception):
    def __init__(self, kind, reason): super().__init__(reason); self.kind = kind


# ---------------------------------------------------------------- identity

def canon_kind(state, kind):
    kind = kind.upper()
    if state == 'WA': kind = re.sub(r'^(?:\d?[ES]|\d)+(?=(?:HB|SB)$)', '', kind) or kind   # ESSB, 2SHB: the same bill, substituted
    return KIND.get(state, {}).get(kind, kind)


def parse_id(bid):
    m = re.fullmatch(r'([A-Z]{2})-([A-Z]+)-?0*(\d+[A-Z]?|[A-Z])(?:-SP?(\d))?-(\d{4})', bid.strip().upper())
    if not m: raise Stop(f'{bid}: not a bill id (STATE-KIND-NUMBER-YEAR, or -S1-YEAR for a special session)')
    return {'id': bid.strip().upper(), 'state': m[1], 'kind': canon_kind(m[1], m[2]), 'number': m[3], 'special': m[4], 'year': int(m[5])}


def special_code(flag, name):
    """'' for a regular session, else its number ('1' when the source prints none)."""
    n = (name or '').replace('_', ' ').lower()
    if not flag and not re.search(r'special|extraordinary|called', n): return ''
    m = re.search(r'\b(\d)(?:st|nd|rd|th)\b', n) or re.match(r'\d{2}([1-9])\b', n) or re.search(r'special\s*(\d)\b', n)
    if m: return m[1]
    for w in re.findall(r'[a-z]+', n):
        if w in ORD: return ORD[w]
    m = re.search(r'(?:special|session)\s*(iv|v|i{1,3})\b', n)
    return ROMAN[m[1]] if m else '1'


def scope_of(state): return 'federal' if state == 'US' else 'state:' + state.lower()


def key_of(c): return f"{scope_of(c['state'])}/{c['start']}-{c['end']}/{c['special']}/{c['kind']}/{c['number']}"


def canon_years(state, start, end, special):
    """Texas numbers every session under its two-year legislature, whatever year a source prints for it."""
    if state == 'TX': start = start if start % 2 else start - 1; end = start + 1
    return start, max(end, start)


def live_url(u):
    """The address that answers today, for moved state sites the datasets still list under the old one (checked 2026-11-14 and
    2026-11-16, data/legislatures/ky.json and oh.json; Michigan, North Carolina, Minnesota, Texas and Pennsylvania 2026-12-23; Utah 2026-12-24). Every other address comes back as it is."""
    m = re.fullmatch(r'https?://search-prod\.lis\.state\.oh\.us/solarapi/v1/general_assembly_(\d+)/(?:bills|resolutions)/([a-z]+\d+)/([A-Z]+)/(\d+)/[^/?]+\?format=pdf', u or '')
    if m: return f'https://search-prod.lis.state.oh.us/api/v2/general_assembly_{m[1]}/legislation/{m[2]}/{m[4]}_{m[3]}/pdf/'
    u = re.sub(r'^https?://(?:www\.)?legislature\.mi\.gov/', 'https://www.legislature.mi.gov/', u or '')   # http answers 404 (2026-12-23)
    u = re.sub(r'^https?://(?:www\.)?ncga\.state\.nc\.us/', 'https://www.ncleg.gov/', u)
    u = re.sub(r'^https?://(?:www\.)?malegislature\.gov/Document/Bill/(\d+)/(?:House|Senate)/([HS]\d+)\.pdf$', r'https://malegislature.gov/Bills/\1/\2.pdf', u, flags=re.I)   # the old address answers with the home page (2026-12-23)
    u = re.sub(r'^https?://(?:www\.)?legis\.state\.tx\.us/tlodocs/', 'https://capitol.texas.gov/tlodocs/', u)   # the old host only redirects (2026-12-23)
    u = re.sub(r'^https?://(?:www\.)?le\.utah\.gov/', 'https://le.utah.gov/', u)   # http does not answer any more (2026-12-24)
    u = re.sub(r'^https?://(?:www\.)?legis\.la\.gov/', 'https://www.legis.la.gov/', u)   # http does not answer any more (2026-12-29)
    pa = re.match(r'https?://(?:www\.)?legis\.state\.pa\.us/cfdocs/legis/pn/public/btcheck\.cfm\?(.+)', u, re.I)   # so does Pennsylvania's
    if pa:
        q = {k.lower(): v[0] for k, v in urllib.parse.parse_qs(pa[1]).items()}
        if all(q.get(k, '').isalnum() for k in ('sessyr', 'sessind', 'billbody', 'billtyp', 'billnbr', 'pn')):
            return f"https://www.palegis.us/legislation/bills/text/{'HTM' if q.get('txttype', '').upper() == 'HTM' else 'PDF'}/{q['sessyr']}/{q['sessind']}/{q['billbody']}{q['billtyp']}{int(q['billnbr']):04d}/PN{q['pn'].zfill(4)}"
    m = re.fullmatch(r'https?://www\.revisor\.mn\.gov/bills/text\.php\?number=([A-Z]+)(\d+)&version=(\w+)&session=ls(\d+)&session_year=(\d+)&session_number=(\d+)&type=resolution&format=pdf', u)
    if m: return f'https://www.revisor.mn.gov/bills/{m[4]}/{m[5]}/{m[6]}/{m[1]}/{m[2]}/versions/{m[3]}/pdf/'   # the old address of a resolution answers 404 (2026-12-23)
    return re.sub(r'^https?://(?:www\.)?lrc\.ky\.gov/recorddocuments/', 'https://apps.legislature.ky.gov/recorddocuments/', u or '')


def session_dirs(root, b):
    """The session folders of the bill's state in one folder of sessions. One that is not on this Mac is brought back only when its
    years can hold the bill: Open States lists Georgia's 2013-2014 session as 2013, so one year more counts."""
    if not os.path.lexists(root) and not _door.homes(root): return []
    out = []
    for r in _door.held(b['state'], root, or_none=True):
        d = os.path.join(root, r['name'])
        if not os.path.isdir(d):
            if r['year_start'] and not int(r['year_start']) <= b['year'] <= max(int(r['year_end']), int(r['year_start']) + 1): continue
            d = str(_door.session(r['name'], root))
        out += glob.glob(f"{d}/{b['state']}/*")
    return out


def dataset_candidates(b):
    """The bill in the sessions we hold (no request to a state or to LegiScan; one that is not on this Mac comes back from our storage). 9000xx folders come from Open States: no LegiScan id, but they list
    the state's own addresses too."""
    out, seen = [], set()
    for root in DATASETS:
        for d in session_dirs(root, b):
            sid = os.path.basename(os.path.dirname(os.path.dirname(d))).split('-')[-1]; name = os.path.basename(d)
            m = re.search(r'(?<!\d)(\d{4})(?:-(\d{4}))?(?!\d)', name)
            if not m or not sid.isdigit() or sid in seen: continue
            if not int(m[1]) <= b['year'] <= int(m[2] or m[1]): continue
            f = next((p for w in range(1, 6) for p in [f"{d}/bill/{b['kind']}{b['number'].zfill(w)}.json"] if os.path.exists(p)), None)
            if not f: continue
            seen.add(sid); j = json.load(open(f))['bill']; s = j['session']; own = int(sid) < 900000
            sp = special_code(s.get('special'), s.get('session_name') or name)
            a, z = canon_years(b['state'], s.get('year_start') or int(m[1]), s.get('year_end') or int(m[2] or m[1]), sp)
            out.append({'state': b['state'], 'kind': b['kind'], 'number': b['number'], 'start': a, 'end': z, 'special': sp,
                        'title': j['title'], 'title2': j.get('description') or '', 'legiscan_id': j['bill_id'] if own else None, 'session': s['session_name'],
                        'texts': [dict(t, state_link=live_url(t['state_link'])) for t in j.get('texts') or [] if t.get('state_link')]})
    return out


def federal_candidate(b):
    n = (b['year'] - 1787) // 2; a = 1787 + 2 * n   # the 116th Congress: 2019-2020
    pre = f"BILLS-{n}{b['kind'].lower()}{b['number']}"
    files = []
    for z in sorted(glob.glob(f"{GOVINFO}/BILLS-{n}-*-{b['kind'].lower()}.zip")):
        with zipfile.ZipFile(z) as zf: files += [(z, x) for x in zf.namelist() if re.fullmatch(re.escape(pre) + r'[a-z]+\d*\.xml', os.path.basename(x))]
    if not files: return []
    texts, title = [], ''
    for z, x in files:
        with zipfile.ZipFile(z) as zf: raw = zf.read(x)
        head = raw[:6000].decode('utf-8', 'replace'); code = os.path.basename(x)[len(pre):-4]
        d = re.search(r'<dc:date>(\d{4}-\d{2}-\d{2})', head) or re.search(r'date="(\d{4})(\d{2})(\d{2})"', head)
        t = re.search(r'<dc:title>[^:<]*:\s*([^<]+)', head) or re.search(r'(?s)<official-title[^>]*>(.*?)</official-title>', raw.decode('utf-8', 'replace'))
        title = title or (ot.flat(re.sub(r'<[^>]+>', ' ', t[1])) if t else '')
        ses = os.path.basename(z).split('-')[2]
        stage = next((i for i, g in enumerate((('ih', 'is'), ('rh', 'rs', 'rch', 'rcs'), ('pch', 'pcs'), ('eh', 'es', 'cph', 'cps', 'rfs', 'rfh', 'rds', 'rdh'), ('eah', 'eas'), ('enr',))) if re.sub(r'\d', '', code) in g), 1)
        texts.append({'stage': stage, 'type': {'enr': 'Enrolled', 'ih': 'Introduced', 'is': 'Introduced'}.get(code, code), 'date': '-'.join(d.groups()) if d and len(d.groups()) == 3 else d[1] if d else '',
                      'state_link': f"https://www.govinfo.gov/bulkdata/BILLS/{n}/{ses}/{b['kind'].lower()}/{os.path.basename(x)}", 'zip': (z, x)})
    # some versions print no date, so the stage decides first: introduced, reported, passed one chamber, the other, enrolled
    texts.sort(key=lambda t: (t['stage'], t['date']))
    return [{'state': 'US', 'kind': b['kind'], 'number': b['number'], 'start': a, 'end': a + 1, 'special': '', 'title': title or pre, 'title2': '',
             'legiscan_id': None, 'session': f'{n}th Congress', 'texts': texts}]


def choose(b, cands, session=None, special=None, title=None):
    """The one session bill the id names; Stop when none or several fit."""
    special = special if special is not None else b['special']
    by_key = {}
    for c in cands:
        k = key_of(c); old = by_key.get(k)
        if old and old['texts'] and not c['texts']: old.setdefault('bill_uuid', c.get('bill_uuid')); old['bill_uuid'] = old['bill_uuid'] or c.get('bill_uuid'); continue
        if old: c['bill_uuid'] = c.get('bill_uuid') or old.get('bill_uuid')
        if old and old.get('legiscan_id') and not c.get('legiscan_id'): c['legiscan_texts'] = old['texts']   # LegiScan's own document numbers, for legiscan_copy
        by_key[k] = c
    c = list(by_key.values())
    # one session printed with different years by two sources (2021-2021, 2021-2022) is one session: same title, years overlap
    for x in [y for y in c if not y['texts']]:
        twin = next((y for y in c if y is not x and y['special'] == x['special'] and y['start'] <= x['end'] and x['start'] <= y['end']
                     and (y['texts'] or y['session'] == 'our store') and (ot.title_share(x['title'], y['title']) or 0) >= .9), None)
        if twin: twin['bill_uuid'] = twin.get('bill_uuid') or x.get('bill_uuid'); c = [y for y in c if y is not x]
    for x in [y for y in c if y['texts'] and not y.get('legiscan_id')]:   # Open States' list of the session LegiScan lists too (Wisconsin, Georgia: one year long)
        twin = next((y for y in c if y is not x and y.get('legiscan_id') and y['texts'] and y['special'] == x['special'] and y['start'] <= x['end'] and x['start'] <= y['end']
                     and max(ot.title_share(x['title'], y['title']) or 0, ot.title_share(y['title'], x['title']) or 0) >= .9), None)
        if twin: twin['bill_uuid'] = twin.get('bill_uuid') or x.get('bill_uuid'); c = [y for y in c if y is not x]
    # the same when both list a text (Georgia: LegiScan 2019-2020, Open States 2019-2019): same start, same title; the longer range stays
    for x in list(c):
        twin = next((y for y in c if y is not x and y['special'] == x['special'] and y['start'] == x['start'] and y['end'] > x['end'] and y['texts']
                     and (ot.title_share(x['title'], y['title']) or 0) >= .9 and (ot.title_share(y['title'], x['title']) or 0) >= .9), None)
        if twin and not session: twin['bill_uuid'] = twin.get('bill_uuid') or x.get('bill_uuid'); c = [y for y in c if y is not x]
    if special is not None: c = [x for x in c if x['special'] == special]
    if session: c = [x for x in c if f"{x['start']}-{x['end']}" == (session if '-' in session else f'{session}-{session}')]
    shown = lambda L: '; '.join(f"{x['start']}-{x['end']}{' special ' + x['special'] if x['special'] else ''}: {x['title'][:90]}" for x in L)
    if title:
        fit = [x for x in c if max(ot.title_share(title, x['title']) or 0, ot.title_share(title, x['title2']) or 0) >= .5]
        if c and not fit: raise Stop(f"{b['id']}: the title given is not this bill's. Found: {shown(c)}")
        c = fit
    if not c: raise Stop(f"{b['id']}: no session bill found for it (datasets on this Mac, our database{', the federal bulk files' if b['state'] == 'US' else ''})")
    if len(c) > 1: raise Stop(f"{b['id']}: {len(c)} sessions hold this number. Give --session and --special ('' = regular), or --title. {shown(c)}")
    return c[0]


# ---------------------------------------------------------------- stores

def sha(b): return hashlib.sha256(b).hexdigest()


def norm_url(u):
    """For comparing addresses only; the row keeps the address as listed."""
    p = urllib.parse.urlsplit(u.strip()); return urllib.parse.urlunsplit(('https', p.netloc.lower().removeprefix('www.'), p.path, p.query, ''))


class LiveStore:
    """Production: psql for the tables, the storage REST API for the files."""
    def _q(self, sql, **v):
        rows = lc._psql_vars(sql, **{k: '' if x is None else str(x) for k, x in v.items()})
        return rows

    def _json(self, sql, **v):
        r = self._q(f"select coalesce(jsonb_agg(to_jsonb(x)), '[]') from ({sql}) x", **v); return json.loads(r[0]) if r else []

    def candidates(self, b):
        """The state's sessions first (a small table), then only the bills of the sessions that cover the year: reading every
        session's bills for each lookup was the largest reader among the research tools, 9 GB a day (2026-12-30)."""
        fit = {}
        for s in self.sessions(STATE_NAMES.get(b['state'], '')):
            years = sorted(ot.session_years(s['name'])) or ([s['y']] if s['y'] else [])
            if not years: continue
            sp = special_code(0, s['name']); a, z = canon_years(b['state'], years[0], years[-1], sp)
            if a <= b['year'] <= z: fit[s['id']] = (a, z, sp, s['name'])
        if not fit: return []
        rows = self._json("""select b.id, b.title, b.session_id from essentials.legislative_bills b where b.session_id = any(string_to_array(:'ids', ',')::uuid[])
              and replace(upper(b.number), ' ', '') ~ :'rx'""", ids=','.join(sorted(fit)), rx=f"^{b['kind']}0*{b['number']}$")
        out = []
        for r in rows:
            if not r['title']: continue
            a, z, sp, name = fit[r['session_id']]
            out.append({'state': b['state'], 'kind': b['kind'], 'number': b['number'], 'start': a, 'end': z, 'special': sp, 'title': r['title'],
                        'title2': '', 'legiscan_id': None, 'session': name, 'texts': [], 'bill_uuid': r['id']})
        return out

    def sessions(self, jurisdiction):
        return self._json("select id, name, extract(year from start_date)::int y from essentials.legislative_sessions where jurisdiction = :'j'", j=jurisdiction)

    def docs(self, key): return self._json("select * from essentials.bill_text_documents where bill_key = :'k' and superseded_by is null", k=key)
    def docs_for(self, scope, kind, number, year):
        return self._json("""select * from essentials.bill_text_documents where scope = :'s' and bill_kind = :'k' and bill_number = :'n'
            and :'y'::int between session_start and session_end and superseded_by is null""", s=scope, k=kind, n=number, y=year)

    def claim(self, key, by):
        r = self._q("select essentials.bill_text_claim(:'k', :'by')", k=key, by=by); return r[0] if r else None
    def release(self, key, token): self._q("select essentials.bill_text_release(:'k', :'t'::uuid)", k=key, t=token)

    def refusal(self, url):
        r = self._json("select * from essentials.bill_text_refusals where source_url = :'u'", u=norm_url(url)); return r[0] if r else None
    def refuse(self, url, key, kind, reason, by):
        self._q("""insert into essentials.bill_text_refusals (source_url, bill_key, kind, reason, refused_by) values (:'u', :'k', :'kind', :'r', :'by')
            on conflict (source_url) do update set bill_key = excluded.bill_key, kind = excluded.kind, reason = excluded.reason, refused_by = excluded.refused_by,
              last_refused_at = now(), retry_allowed_by = null""", u=norm_url(url), k=key, kind=kind, r=reason[:500], by=by)
    def allow_retry(self, url, who): self._q("update essentials.bill_text_refusals set retry_allowed_by = :'w' where source_url = :'u'", w=who, u=norm_url(url))

    def _http(self, method, path, data=None, ctype=None):
        k = lc._env('SUPABASE_SERVICE_ROLE_KEY'); h = {'apikey': k, 'Authorization': 'Bearer ' + k}
        if data is not None: h.update({'Content-Type': ctype, 'x-upsert': 'true'})
        req = urllib.request.Request(f"{lc._env('SUPABASE_URL').rstrip('/')}/storage/v1/object/{BUCKET}/{path}", data=data, method=method, headers=h)
        try:
            with urllib.request.urlopen(req, timeout=90) as r: return r.read()
        except urllib.error.HTTPError as e: raise Stop(f'storage {method} {path}: HTTP {e.code} {e.read()[:160].decode("utf-8", "replace")}')
    def write(self, path, data, ctype): self._http('POST', path, data, ctype)
    def read(self, path): return self._http('GET', path)

    def insert(self, d):
        """One statement: older current copies of this address point at the new row (the foreign key is checked at commit)."""
        self._q("""with j as (select :'d'::jsonb d), old as (update essentials.bill_text_documents t set superseded_by = (d->>'id')::uuid from j
              where t.bill_key = d->>'bill_key' and t.source_url = d->>'source_url' and t.superseded_by is null and t.sha256 <> d->>'sha256' returning 1)
            insert into essentials.bill_text_documents (id, scope, session_start, session_end, special, bill_kind, bill_number, title, legislative_bill_id, version_name, version_date,
              source_url, obtained_from, method, identity_evidence, fetched_at, sha256, byte_size, file_type, storage_path, marks_status, marks_struck, marks_added, marks_note, text_tool, plain_path, marked_path)
            select r.id, r.scope, r.session_start, r.session_end, r.special, r.bill_kind, r.bill_number, r.title, r.legislative_bill_id, r.version_name, r.version_date,
              r.source_url, r.obtained_from, r.method, r.identity_evidence, r.fetched_at, r.sha256, r.byte_size, r.file_type, r.storage_path, r.marks_status, r.marks_struck, r.marks_added, r.marks_note, r.text_tool, r.plain_path, r.marked_path
            from j, jsonb_populate_record(null::essentials.bill_text_documents, d) r where (select count(*) from old) >= 0
            on conflict (bill_key, source_url, sha256) do nothing""", d=json.dumps(d))
    def no_changes(self, doc_id, note):
        self._q("update essentials.bill_text_documents set marks_status = 'no-changes', marks_note = :'n' where id = :'i'::uuid and marks_status = 'unknown'", n=note, i=doc_id)

    def remade(self, doc_id, v):
        self._q("""update essentials.bill_text_documents t set marks_status = r.marks_status, marks_struck = r.marks_struck, marks_added = r.marks_added, marks_note = r.marks_note,
            text_tool = r.text_tool, plain_path = r.plain_path, marked_path = r.marked_path
            from jsonb_populate_record(null::essentials.bill_text_documents, :'d'::jsonb) r where t.id = :'i'::uuid and t.marks_status <> 'no-changes'""", d=json.dumps(v), i=doc_id)


class FolderStore:
    """The same calls over a folder: BILL_TEXT_STORE=<dir> (tests, and dry runs that must not touch production)."""
    def __init__(self, root):
        import threading
        self.root, self.lock = root, threading.RLock(); os.makedirs(root, exist_ok=True)
    def _t(self, name, default=None, save=None):
        p = os.path.join(self.root, name + '.json')
        if save is not None: json.dump(save, open(p, 'w'), indent=1); return save
        return json.load(open(p)) if os.path.exists(p) else default
    def candidates(self, b): return [dict(c, kind=b['kind'], number=b['number'], state=b['state']) for c in self._t('candidates', {}).get(f"{b['state']}-{b['kind']}-{b['number']}", []) if c['start'] <= b['year'] <= c['end']]
    def docs(self, key): return [d for d in self._t('docs', []) if d['bill_key'] == key and not d.get('superseded_by')]
    def docs_for(self, scope, kind, number, year): return [d for d in self._t('docs', []) if (d['scope'], d['bill_kind'], d['bill_number']) == (scope, kind, number) and d['session_start'] <= year <= d['session_end'] and not d.get('superseded_by')]
    def claim(self, key, by):
        with self.lock:
            c = self._t('claims', {})
            if key in c: return None
            c[key] = str(uuid.uuid4()); self._t('claims', save=c); return c[key]
    def release(self, key, token):
        with self.lock:
            c = self._t('claims', {})
            if c.get(key) == token: del c[key]; self._t('claims', save=c)
    def refusal(self, url): return self._t('refusals', {}).get(norm_url(url))
    def refuse(self, url, key, kind, reason, by):
        with self.lock: r = self._t('refusals', {}); r[norm_url(url)] = dict(bill_key=key, kind=kind, reason=reason, refused_by=by, last_refused_at='test', retry_allowed_by=None); self._t('refusals', save=r)
    def allow_retry(self, url, who):
        with self.lock:
            r = self._t('refusals', {})
            if norm_url(url) in r: r[norm_url(url)]['retry_allowed_by'] = who; self._t('refusals', save=r)
    def write(self, path, data, ctype):
        p = os.path.join(self.root, 'files', path); os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'wb').write(data)
    def read(self, path): return open(os.path.join(self.root, 'files', path), 'rb').read()
    def insert(self, d):
        with self.lock:
            L = self._t('docs', [])
            if any((x['bill_key'], x['source_url'], x['sha256']) == (d['bill_key'], d['source_url'], d['sha256']) for x in L): return
            for x in L:
                if (x['bill_key'], x['source_url']) == (d['bill_key'], d['source_url']) and not x.get('superseded_by'): x['superseded_by'] = d['id']
            self._t('docs', save=L + [d])
    def no_changes(self, doc_id, note):
        with self.lock:
            L = self._t('docs', [])
            for x in L:
                if x['id'] == doc_id and x['marks_status'] == 'unknown': x.update(marks_status='no-changes', marks_note=note)
            self._t('docs', save=L)
    def remade(self, doc_id, v):
        with self.lock: self._t('docs', save=[dict(x, **v) if x['id'] == doc_id else x for x in self._t('docs', [])])


# ---------------------------------------------------------------- reading a document

def file_type(blob):
    h = blob[:600].lstrip(b'\xef\xbb\xbf \r\n\t')
    if h.startswith(b'%PDF'): return 'pdf'
    if h.startswith(b'<?xml') and b'<html' not in h.lower(): return 'xml'
    return 'html' if re.search(rb'(?i)<(!doctype|html|head|body|title|meta|p|div|style|pre|table|span|center|b|font|strong)\b', h) else 'txt'


def decode(blob):
    try: return blob.decode('utf-8')
    except UnicodeDecodeError: return blob.decode('cp1252', 'replace')


XML_PIECES = r'distribution-code|calendar|congress|session|enrolled-dateline|legis-num|current-chamber|action|action-date|action-desc|legis-type|official-title|enum|header|list-item|entry|toc-entry|level-header'


def readable(blob, ftype):
    """The page to read. Congress's XML prints its pieces with nothing between them, so "1st Session" and "H. J. RES. 104" came
    out as one word and the bill's own number was not seen: a space goes after each piece that stands alone."""
    page = decode(blob)
    if ftype == 'xml' and '<caml:' in page: return re.sub(r'(</caml:\w+>)(?=\S)', r'\1 ', page)   # California's bulk files, the same trouble
    return re.sub(rf'(</(?:{XML_PIECES})>)(?=\S)', r'\1 ', page) if ftype == 'xml' else page


def change_runs(text):
    """The marked runs that are changes. Indiana's printed legend is struck itself ("deletions appear in [-this style type-]")."""
    return [x for x in br.change_runs(text) if not re.fullmatch(r'(?i)\W*this\s+style\s+type\W*', x)]


def az_new_words(page):
    """Arizona sets new words in <span class=UP> (blue capitals by its style sheet), not in <u> or <ins>, so every Arizona page came
    back with "0 added". Each such span is turned into <ins>; spans inside it are matched, so the right </span> closes it."""
    out, last, open_ = [], 0, []
    for m in re.finditer(r'(?i)<(/?)span\b([^>]*)>', page):
        if not m[1]: up = bool(re.search(r'(?i)\bclass\s*=\s*["\']?UP\b', m[2])); open_.append(up); tag = '<ins>' if up else None
        else: tag = '</ins>' if open_ and open_.pop() else None
        if tag: out += [page[last:m.start()], tag]; last = m.end()
    return ''.join(out) + page[last:]


def make_text(blob, ftype, state):
    """{plain, marked, status, struck, added, note}. status is 'marks' or 'unknown'; code never says 'no-changes'."""
    note, struck, added, marked = '', 0, 0, None
    if ftype == 'pdf':
        with tempfile.TemporaryDirectory() as t:
            p = os.path.join(t, 'x.pdf'); open(p, 'wb').write(blob)
            r = subprocess.run(['pdftotext', '-enc', 'UTF-8', '-layout', p, '-'], capture_output=True)
            if r.returncode: raise Refusal('error-page', 'the PDF could not be read')
            plain = r.stdout.decode('utf-8', 'replace')
            subprocess.run(['npx', 'tsx', 'scripts/stage5/pdf-change-marks.ts', p], cwd=BACKEND, capture_output=True)
            if os.path.exists(p + '.marks.json'):
                m = json.load(open(p + '.marks.json'))
                runs = change_runs(m['text'])
                if runs:
                    struck = sum(x.startswith('[-') for x in runs); added = len(runs) - struck; marked = m['text']
                    if m['uncertain']: note = f"{m['uncertain']} characters only partly covered by a line are shown unmarked."
            else: note = 'The PDF change-mark reader failed.'
        if len(re.sub(r'\s', '', plain)) < 200: note = (note + ' The PDF holds almost no text: it may be a scan.').strip()
    elif ftype in ('html', 'xml'):
        page = readable(blob, ftype)
        if state == 'AZ': page = az_new_words(page)
        text = re.sub(r'\n\s*\n+', '\n\n', br.html_marked(page)); a, s = marks_reach.html_counts(page)
        plain = re.sub(r'\[-.*?-\]', '', text, flags=re.S); plain = re.sub(r'\{\+(.*?)\+\}', r'\1', plain, flags=re.S)
        runs = change_runs(text); struck = sum(x.startswith('[-') for x in runs); added = len(runs) - struck
        if runs: marked = text
        # the second, independent detector: a kind of mark it sees and the text lacks is a loss, said out loud
        if (s and not struck) or (a and not added): note = f'The page shows {s} struck and {a} added runs, but the text shows {struck} and {added}: open the original.'
    else: plain = decode(blob)
    if not marked:
        a, s, why = marks_reach.legend_counts(plain)
        if a or s: marked, struck, added = 'Legend printed in this copy: ' + ' '.join(f'"{q}"' for q in br.own_legend(plain)) + '\n\n' + plain, s, a; note = f"Marked in the document's own printed style ({why})."
    note = ' '.join(x for x in (note, STATE_NOTES.get(state, '')) if x)
    return {'plain': plain, 'marked': marked, 'status': 'marks' if marked else 'unknown', 'struck': struck, 'added': added, 'note': note or None}


SPELLED = {'H': 'HOUSE', 'S': 'SENATE', 'A': 'ASSEMBLY', 'L': 'LEGISLATIVE'}


BILL_WORDS = re.compile(r'(?i)enact|amend|section|sec\.|resolv|repeal|congress disapproves|memorialists?,')


def number_seen(c, head):
    """The bill's own number in the front of the document, in any of the ways legislatures print it."""
    k, n = c['kind'], c['number']; h = re.sub(r'\s+', ' ', head)
    dotted = r'[.\s]*'.join(k); no = r'[\s.:]*(?:No\.?|Number|NO\.?|N\.)?[\s.:]*0*' + n + r'(?!\d)'
    pats = [rf'(?<![A-Za-z]){dotted}{no}']
    if len(k) <= 2 and k[0] in 'HSA' and k[-1] in 'BFHSA': pats += [rf"(?<![A-Za-z]){k[0]}[.\s]*[BF]?{no}", rf"\b{SPELLED[k[0]]}\s+(?:ENROLLED\s+)?(?:FILE|BILL|ACT){no}", rf"\b{SPELLED[k[0]]}(?:\s*\.)*{no}"]
    if c.get('state') == 'CO':   # Colorado prints the session's year before the number: HOUSE BILL 24-1247, SENATE BILL 24-049
        yy = '|'.join(f'{y % 100:02d}' for y in range(c['start'], c['end'] + 1)); full = {'B': 'BILL', 'R': 'RESOLUTION', 'JR': 'JOINT RESOLUTION', 'CR': 'CONCURRENT RESOLUTION', 'JM': 'JOINT MEMORIAL', 'M': 'MEMORIAL'}
        pats = [rf"(?<![A-Za-z])(?:{dotted}|{SPELLED[k[0]]} {full.get(k[1:], 'BILL')})\s*(?:{yy})[A-Z]?-0*{n}(?!\d)"]
    if k == 'LD': pats += [rf'(?:L\.\s?D\.|LEGISLATIVE DOCUMENT){no}']
    if k.endswith('JR') or k.endswith('CR') or k.endswith('R'): pats += [rf"\b{SPELLED.get(k[0], '#')}\s+(?:JOINT |CONCURRENT )?(?:RESOLUTION|CONSTITUTIONAL AMENDMENT){no}"]
    if k[1:] in ('JM', 'CM', 'M'): pats += [rf"\b{SPELLED.get(k[0], '#')}\s+{ {'J': 'JOINT ', 'C': 'CONCURRENT '}.get(k[1:-1], '')}MEMORIAL{no}"]   # Idaho prints no abbreviation
    if c['state'] in ('FL', 'NC') and k in ('H', 'S'): pats += [rf'(?<![A-Za-z]){k}[.\s]*(?:C[.\s]*|J[.\s]*)?[RM]{no}']   # one number series a chamber, resolutions and memorials included
    if c['state'] == 'SC' and (int(n) >= 3000) == (k[0] == 'H'): pats += [rf'\bBill 0*{n}(?!\d)']   # one number series: the House starts at 3000
    if c['state'] == 'MA' and k in ('HD', 'SD'): pats += [rf'\b{SPELLED[k[0]]} DOCKET, NO\.? 0*{n}(?!\d)']
    if c['state'] == 'TX': h = re.sub(r'\.A?\s?No\.A', '. No. ', h)   # a hard space that the PDF text gives as "A"
    return any(re.search(p, h, re.I) for p in pats)


def unnumbered_draft(c, f, url, listed):
    """Kentucky's introduced PDF prints a draft number (BR 816) and no bill number. Its address is then the proof: listed for this bill, and naming it."""
    if c['state'] == 'ME' and c['kind'] in ('HP', 'SP') and listed:   # a joint resolution prints its draft number (131LR2652) and no paper number (2026-12-23)
        leg = (c['start'] - 2023) // 2 + 131
        return bool(re.search(rf"[?&]paper={c['kind']}0*{c['number']}&.*\bsnum={leg}(?!\d)", url or '')) and bool(re.search(rf'\b{leg}LR\d+', f)) and (ot.title_share(c['title'], f) or 0) >= 0.8
    if c['state'] == 'HI' and listed:   # Hawaii stamps the number by hand and the page text loses it ("H B N _ _"); a number that reads clearly ("NO. 1488") and is another refuses it; a loose "O 11 so" is the stamp misread
        m = re.match(rf"(?i)https?://(?:data|www)\.capitol\.hawaii\.gov/sessions/session((?:19|20)\d\d)/bills/{c['kind']}0*{c['number']}(?:_[A-Z0-9_]*)?\.(?:pdf|htm)$", url or '')
        if not m or not c['start'] <= int(m[1]) <= c['end'] or 'HAWAII' not in f.upper()[:4000] or (ot.title_share(c['title'], f[:4000]) or 0) < 0.8: return False
        head = f[:600]; other = re.search(r"\b[HS][\W_]{0,3}(?:C[\W_]{0,3})?[BR][\W_]{0,4}N[O0]\.[\s_]{0,3}([1-9]\d{0,3})(?!\d)", head)
        year = re.search(r'(?i)LEGISLATURE,?\s+((?:19|20)\d\d)\b', f[:1500]); chamber = re.search(r'(HOUSE)\s*[O0]F\s*REP|THE\s*(SENATE)\b', head)   # either may be lost too: only a contradiction refuses
        if other or (year and year[1] != m[1]) or (chamber and (chamber[1] or chamber[2])[0] != c['kind'][0]): return False
        return c['kind'] in ('HB', 'SB') or len(re.findall(r"[A-Za-z]{4,}", c['title'])) >= 6   # a resolution prints no year: a long title has to match
    if c['state'] != 'KY' or not listed or not re.search(rf"/{c['start'] % 100:02d}RS/{c['kind']}0*{c['number']}/", url or '', re.I): return False
    return bool(re.search(rf"\b{c['start'] % 100:02d} RS BR \d+", f[:300])) and (ot.title_share(c['title'], f) or 0) >= 0.8


def missouri_heading(c, f):
    """Missouri's title on file is a summary line the bill does not print. Its heading ties it to one session instead: the Assembly's number and FIRST or SECOND REGULAR SESSION."""
    if c['state'] != 'MO' or c['special']: return False
    session = r'(?i)\b%s\s+REGULAR\s+SESSION\b' % ('FIRST' if c['start'] % 2 else 'SECOND')
    return bool(re.search(session, f[:1500])) and bool(re.search(rf"(?i)\b{98 + (c['start'] - 2015) // 2}(?:ST|ND|RD|TH)\s+GENERAL\s+ASSEMBLY\b", f[:1500]))


def one_form_share(title, text):
    """Arizona's title is a short label in the plural ("Empowerment scholarships; military families"); the law it amends says scholarship and family."""
    one = lambda s: {re.sub(r'(?<!s)s$', '', re.sub(r'ies$', 'y', w)) for w in re.findall(r'[a-z]{4,}', (s or '').lower()) if w not in ot.STOP}
    w = one(title)
    return len(w & one(text)) / len(w) if w else None


def check_identity(c, blob, ftype, text, url, session_proof=None):
    """Raise Refusal unless the document is this bill. Returns the evidence in words."""
    f = ot.flat(text); low = f.lower()
    raw = decode(blob) if ftype == 'html' else ''
    if len(f) < ot.MIN_CHARS: raise Refusal('error-page', f'only {len(f)} characters of text (an error page or an empty script page)')
    hit = [w for w in ot.BLOCKED if w in low[:3000]]
    if hit: raise Refusal('error-page', f'reads as a block or error page ({hit[0]!r})')
    if not BILL_WORDS.search(f): raise Refusal('wrong-document', 'no words of a bill (enact, amend, section, resolved, memorialist, Congress disapproves)')
    tm = re.search(r'(?is)<title[^>]*>(.*?)</title>', raw[:20000])   # Minnesota prints its site menu first: the page's title names the bill
    front = (html.unescape(tm[1]) + ' | ' if tm else '') + f[:4000]
    draft = not number_seen(c, front) and unnumbered_draft(c, f, url, session_proof)
    if not draft and not number_seen(c, front): raise Refusal('wrong-document', f"{c['kind']} {c['number']} is not in the front of the document")
    if c['state'] == 'TX' and raw:
        m = re.search(r'(?i)<title>\s*(\d{2})\(([R1-4])\)', raw); leg = (c['start'] - 1847) // 2
        if m and (int(m[1]), m[2].upper()) != (leg, c['special'] or 'R'): raise Refusal('wrong-document', f'the page is session {m[1]}({m[2]}), the bill is {leg}({c["special"] or "R"})')
    shares = [s for s in (ot.title_share(c['title'], f), ot.title_share(c['title2'], f)) if s is not None]
    if c['state'] == 'AZ': shares += [x for x in (one_form_share(c['title'], f), one_form_share(c['title2'], f)) if x is not None]
    share = max(shares, default=None)
    if share is not None and share < ot.TITLE_SHARE and c['state'] != 'MI' and not missouri_heading(c, f):   # Michigan's title on file is a catchline the text does not print
        raise Refusal('wrong-document', f'only {share:.0%} of the title words are in the text')
    if not session_proof:   # nothing ties this document to one session: it must say the year itself (the same number comes back every session)
        yrs = {str(y) for y in range(c['start'], c['end'] + 1)}; two = {y[2:] for y in yrs}
        inurl = {m for u in re.findall(r'(?:19|20)\d\d(?:(?:19|20)\d\d)?', url or '') for m in (u[:4], u[4:]) if m}
        seen = inurl or set(re.findall(r'(?<!\d)(?:19|20)\d\d(?!\d)', front))   # a year in the address outranks any year the page mentions
        if c['state'] == 'TX': yrs |= {f"{(c['start'] - 1847) // 2}R"}; seen |= set(re.findall(r'\b\d\dR', front + ' ' + (url or '')))
        if c['state'] == 'OH': yrs |= {f"ga{(c['start'] - 1753) // 2}"}; seen |= {f'ga{m}' for m in re.findall(r'general_assembly_(\d+)/', url or '')}   # 2017 is the 132nd
        if c['state'] == 'US': yrs |= {f"c{(c['start'] - 1787) // 2}"}; seen |= {f'c{m}' for m in re.findall(r'(?i)\b(\d{2,3})(?:st|nd|rd|th)\s+congress', front)}   # 2017 is the 115th
        if c['state'] == 'KY': seen |= {f'20{m}' for m in re.findall(r'(?<!\d)(\d\d)\s?RS\b', front + ' ' + (url or ''))}
        if c['state'] == 'CO': seen |= {f'20{m}' for m in two if re.search(rf"{m}-0*{c['number']}(?!\d)", front)}
        if not yrs & seen: raise Refusal('wrong-document', f"no year of {c['start']}-{c['end']} in its front or address: which session it is from is not proven")
    return ('draft without a bill number, its listed address names the bill' if draft else 'number in the document') + f"; title words {'n/a' if share is None else f'{share:.0%}'}; {len(f)} characters" + (f'; {session_proof}' if session_proof else '')


# ---------------------------------------------------------------- fetching

REQUESTS = []          # every outside request of this run: tests and the summary line count it
_robots, _last = {}, {}


def http_get(url, extra_ok=()):
    """(status, body, final url). One honest identity; no second try dressed as something else."""
    REQUESTS.append(url)
    host = urllib.parse.urlsplit(url).netloc; wait = _last.get(host, 0) + PACE - time.time()
    if wait > 0 and not host.startswith('127.0.0.1'): time.sleep(wait)
    _last[host] = time.time()
    with tempfile.NamedTemporaryFile() as t:
        p = subprocess.run(['curl', '-sS', '-L', '--compressed', '--max-time', '60', '--max-redirs', '5', '--max-filesize', '52428800', '-A', UA, '-o', t.name,
                            '-w', '%{http_code} %{url_effective}', '--', url], capture_output=True, text=True)
        if p.returncode: raise Stop(f'no answer from {host} (curl {p.returncode}); nothing recorded, try later')
        code, eff = p.stdout.split(' ', 1); return int(code), open(t.name, 'rb').read(), eff


def robots_no(url):
    """Why this address is closed to us, or None. Our own name, and Claude's: a file may let everybody in and shut ClaudeBot out
    (akleg.gov, 2026-12-27: this tool had fetched two Alaska bills). The second reading is the one `npm run page` uses."""
    p = urllib.parse.urlsplit(url); root = f'{p.scheme}://{p.netloc}'
    if root not in _robots:
        rp = urllib.robotparser.RobotFileParser(); code, body, _ = http_get(root + '/robots.txt'); ok = code == 200 and file_type(body) == 'txt'
        rp.parse(body.decode('utf-8', 'replace').splitlines() if ok else [])
        _robots[root] = rp, robots_groups('200', body.decode('utf-8', 'replace')) if ok else []
    rp, groups = _robots[root]
    if robots_answer(groups, url) == 'bars Claude by name': return f"{p.hostname}'s robots.txt bars Claude by name: open the page with a person present, then `put` the saved file"
    return None if rp.can_fetch(UA, url) else f"{p.hostname}'s robots.txt does not allow this address"


def fetch(c, t):
    """(bytes, obtained_from, method, final url) for one listed text, or Refusal."""
    url = t['state_link']
    if t.get('zip'):
        with zipfile.ZipFile(t['zip'][0]) as z: return z.read(t['zip'][1]), 'federal-bulk', 'govinfo bulk zip', url
    host = urllib.parse.urlsplit(url).hostname or ''
    if 'legiscan' in host: raise Refusal('blocked', 'a LegiScan address: only the counted gate may read it')
    if host.removeprefix('www.') == 'iga.in.gov':
        with tempfile.TemporaryDirectory() as d:
            o = os.path.join(d, 'x.pdf'); REQUESTS.append(url)
            r = subprocess.run(['npx', 'tsx', '--env-file=.env', 'scripts/stage5/iga-pdf.ts', url, o, f"{c['start']}{'ss' + c['special'] if c['special'] else ''}", f"{c['kind']}{c['number'].zfill(4)}"], cwd=BACKEND, capture_output=True, text=True)
            if r.returncode == 0: return open(o, 'rb').read(), 'state-api', 'MyIGA API', url
            raise Stop('Indiana API: ' + (r.stderr.strip().splitlines() or ['no answer'])[-1][:200] + '; nothing recorded')
    if no := robots_no(url): raise Refusal('robots', no)
    code, body, eff = http_get(url)
    if code in (401, 403, 429, 451): raise Refusal('blocked', f'HTTP {code}')
    if code in (404, 410): raise Refusal('not-found', f'HTTP {code}')
    if code != 200: raise Stop(f'{host} answered HTTP {code}; nothing recorded, try later')
    a, z = (urllib.parse.urlsplit(u).hostname or '' for u in (url, eff))
    if a.split('.')[-2:] != z.split('.')[-2:]: raise Refusal('wrong-document', f'redirected to another site ({z})')
    return body, 'state-site', 'curl', eff


def legiscan_copy(c, t):
    if datetime.date.today() < LEGISCAN_FROM: raise Stop(f'LegiScan is closed to us until {LEGISCAN_FROM}: no call made')
    if not c.get('legiscan_id'):   # Open States' list: its doc_id is invented (CA AB 2223, 2026-12-24), so take LegiScan's for the same text
        t = dict(t, doc_id=next((x.get('doc_id') for x in c.get('legiscan_texts') or [] if (x['type'], x.get('date')) == (t['type'], t.get('date'))), None))
    if not t.get('doc_id'): raise Stop('LegiScan lists no document for this text: no call made')
    import base64
    REQUESTS.append('legiscan:getBillText'); d = lc.bill_text_document(t['doc_id'])['text']
    return base64.b64decode(d['doc']), 'legiscan-copy', f"legiscan getBillText {t['doc_id']}", t['state_link']


# ---------------------------------------------------------------- the store's own steps

def save(store, c, version, vdate, url, blob, obtained, method, evidence, fetched_at=None):
    """Original, made text, then the row. Read back before the row is written, so a row never names a missing file."""
    url = version_url(url, version, vdate)
    ftype, h = file_type(blob), sha(blob); m = make_text(blob, ftype, c['state'])
    base = f"{'us' if c['state'] == 'US' else c['state'].lower()}/{h}"; path = f'{base}.{ftype}'
    store.write(path, blob, MIME[ftype])
    if sha(store.read(path)) != h: raise Stop(f'{path}: the stored copy does not read back the same; no row written')
    tool = TOOL.replace('/', '-'); plain = f'{base}.{tool}.plain.txt'; store.write(plain, m['plain'].encode(), 'text/plain')
    marked = None
    if m['marked']: marked = f'{base}.{tool}.marked.txt'; store.write(marked, m['marked'].encode(), 'text/plain')
    d = {'id': str(uuid.uuid4()), 'scope': scope_of(c['state']), 'session_start': c['start'], 'session_end': c['end'], 'special': c['special'], 'bill_kind': c['kind'],
         'bill_number': c['number'], 'bill_key': key_of(c), 'title': c['title'], 'legislative_bill_id': c.get('bill_uuid'), 'version_name': version or 'unnamed',
         'version_date': vdate if re.fullmatch(r'[12]\d{3}-[01]\d-[0-3]\d', vdate or '') and '-00' not in vdate else None, 'source_url': url, 'obtained_from': obtained, 'method': method,
         'identity_evidence': evidence, 'fetched_at': fetched_at or datetime.datetime.now(datetime.timezone.utc).isoformat(), 'sha256': h, 'byte_size': len(blob),
         'file_type': ftype, 'storage_path': path, 'marks_status': m['status'], 'marks_struck': m['struck'] if m['marked'] else None, 'marks_added': m['added'] if m['marked'] else None,
         'marks_note': m['note'], 'text_tool': TOOL, 'plain_path': plain, 'marked_path': marked}
    store.insert(d); return d


def remake(store, bid):
    """Every current copy of the bill whose text comes out different with today's tool: [(version, old marks, new marks)]. A person's "no changes" stays."""
    b = parse_id(bid); out = []
    for d in store.docs_for(scope_of(b['state']), b['kind'], b['number'], b['year']):
        if d['marks_status'] == 'no-changes' or d['text_tool'] == TOOL: continue
        blob = store.read(d['storage_path'])
        if sha(blob) != d['sha256']: raise Stop(f'{bid}: the stored original no longer matches its fingerprint')
        m = make_text(blob, d['file_type'], b['state']); base = d['storage_path'].rsplit('.', 1)[0]; tool = TOOL.replace('/', '-')
        v = {'marks_status': m['status'], 'marks_struck': m['struck'] if m['marked'] else None, 'marks_added': m['added'] if m['marked'] else None, 'marks_note': m['note'],
             'text_tool': TOOL, 'plain_path': f'{base}.{tool}.plain.txt', 'marked_path': f'{base}.{tool}.marked.txt' if m['marked'] else None}
        store.write(v['plain_path'], m['plain'].encode(), 'text/plain')
        if m['marked']: store.write(v['marked_path'], m['marked'].encode(), 'text/plain')
        store.remade(d['id'], v); out.append((d['version_name'], (d['marks_struck'], d['marks_added']), (v['marks_struck'], v['marks_added'])))
    return out


def is_final(name): return bool(re.search(r'(?i)enrolled|chaptered|public ?act|enr\b', name or ''))


AMENDMENT = re.compile(r'(?i)legislature\.ky\.gov/.*/[hs][fc]a\d+\.pdf$|legislature\.idaho\.gov/.*/[hs][a-z]*\d+a\d+\.pdf$|leg\.colorado\.gov/.*_[hs]_[a-z]+_\d{3}\.pdf$|capitol\.tn\.gov/.*/Amend/|capitol\.hawaii\.gov/.*_(?:PROPOSED|[HS]FA\d+)_?\.(?:pdf|htm)$|legis\.state\.pa\.us/.*/[hs]acheck\.cfm\?|palegis\.us/legislation/amendments/text/|house\.mo\.gov/.*/(?:amendpdf|rollcalls)/|senate\.mo\.gov/.*/ShowAmendment\.aspx|leg\.state\.nv\.us/.*/Amendments/|ls\.state\.ms\.us/.*/[hs]am/|oregonlegislature\.gov/.*(?:/ProposedAmendment/|(?: |%20)Amendments(?: |%20)to(?: |%20))|le\.utah\.gov/.*(?:/[hs]billamd/|\.[HS]c?amd\.)|legis\.wisconsin\.gov/document/amends/|azleg\.gov/legtext/.*/adopted/')   # one amendment, never the bill


HI_NAME = re.compile(r'(?i)capitol\.hawaii\.gov/.*/([HS])[A-Z]*\d+_?(?:([HSC])D(\d+)_?)?\.(?:pdf|htm)$')


def hawaii_order(t):
    """Hawaii lists every version as "Introduced" with no date: the file name says which it is. As filed, the first chamber's drafts, the other's, the conference's."""
    m = HI_NAME.search(t['state_link']); return (0, 0) if not m[2] else (3 if m[2].upper() == 'C' else 1 if m[2].upper() == m[1].upper() else 2, int(m[3]))


PA_PRINT = re.compile(r'palegis\.us/legislation/bills/text/.*/PN(\d+)$')


def by_print(texts):
    """Pennsylvania's printings in order. Its printer's numbers only go up; Open States lists the newest first, undated, and calls every one Introduced."""
    n = [PA_PRINT.search(t['state_link']) for t in texts]
    if not texts or not all(n): return texts
    L = [t for _, t in sorted(zip((int(m[1]) for m in n), texts), key=lambda x: x[0])]
    return [L[0]] + [dict(t, type='Amended') if t.get('type') == 'Introduced' and t['state_link'] != L[0]['state_link'] else t for t in L[1:]]


ME_ITEM = re.compile(r'(?i)(?:mainelegislature\.org|legislature\.maine\.gov)/.*[?&]item=(\d+)')


def maine_items(texts):
    """Maine lists the bill as filed as item 1 and each amendment or later paper as item 2 and up, and Open States calls all of them Introduced."""
    n = [ME_ITEM.search(t['state_link']) for t in texts]
    if not texts or not all(n): return texts
    L = sorted(zip((int(m[1]) for m in n), texts), key=lambda x: x[0])
    return [dict(t, type=f'Item {i}, not as filed') if i > 1 and t.get('type') == 'Introduced' else t for i, t in L]


CO_NAME = re.compile(r'(?i)leg\.colorado\.gov/.*/\d{4}[a-z]_(?:[a-z]+)?\d+(\w*)\.pdf$')
CO_STEP = {'_01': ('Introduced', 0), '_eng': ('Engrossed', 2), '_en2': ('Engrossed', 2), '_ren': ('Reengrossed', 3), '_rev': ('Revised', 4), '_rer': ('Rerevised', 5), '_enr': ('Enrolled', 6), '_signed': ('Enrolled, signed act', 7)}


def colorado_names(texts):
    """Colorado's file names say which version it is; Open States calls most of them Introduced, the signed act first. In the order they were made; a committee's paper is never "Introduced"."""
    n = [CO_NAME.search(t['state_link']) for t in texts]
    if not texts or not all(n): return texts
    L = [(CO_STEP.get(m[1].lower()) or ('Committee version, not as filed' if t.get('type') == 'Introduced' else t.get('type'), 1), t) for m, t in zip(n, texts)]
    return [dict(t, type=name) for (name, _), t in sorted(L, key=lambda x: x[0][1])]


OH_CODE = re.compile(r'(?i)lis\.state\.oh\.us/.*/(?:(\d\d)_([A-Z]+)|([A-Z]+)/(\d\d))(?:/|$)')


def ohio_order(texts):
    """Ohio's address says which version a text is (00_IN as filed, 02_PS passed by the Senate); the list has them in any order, undated, and calls nearly all Introduced."""
    n = [OH_CODE.search(t['state_link']) for t in texts]
    if not texts or not all(n): return texts
    L = sorted(((m[1] or m[4], (m[2] or m[3]).upper(), t) for m, t in zip(n, texts)), key=lambda x: int(x[0]))
    return [dict(t, type=f'{no}_{code}') if code != 'IN' and t.get('type') == 'Introduced' else t for no, code, t in L]


def south_dakota_dated(texts):
    """South Dakota lists amendments among the versions, as Introduced and without a date; every version of the bill has a date."""
    if not texts or not all('mylrc.sdlegislature.gov/' in t['state_link'] for t in texts): return texts
    return [t for t in texts if t.get('date')]


THREE = re.compile(r'(?i)legis\.ga\.gov/legislation/\d+/(\d+)\.pdf$|billstatus\.ls\.state\.ms\.us/.*/[HS][A-Z]\d+(IN|CS|PS|SG)\.(?:pdf|htm)$|legislature\.ky\.gov/recorddocuments/bill/\w+/\w+/((?:orig_)?bill)\.pdf$|legislature\.ky\.gov/law/acts/.*/(\d+)\.pdf$')
MS_STEP = {'IN': ('Introduced', 0), 'CS': ('Committee substitute', 1), 'PS': ('Passed first chamber', 2), 'SG': ('Sent to governor', 3)}


def ga_ms_ky_order(texts):
    """Georgia, Mississippi and Kentucky: Open States lists the newest text first, undated, and calls nearly all Introduced. The address says the order: Georgia's document
    numbers go up (one it calls Amended is a single amendment, so it is never the last), Mississippi's file ends in IN, CS, PS or SG, Kentucky's text as filed is orig_bill."""
    n = [THREE.search(t['state_link']) for t in texts]
    if not texts or not all(n) or any(t.get('date') and t['date'] != '0000-00-00' for t in texts): return texts
    if n[0][1]:
        L = [t for _, _, t in sorted(((t.get('type') != 'Amended', int(m[1]), t) for m, t in zip(n, texts)), key=lambda x: x[:2])]; I = [t for t in L if t.get('type') == 'Introduced']
        return [dict(t, type='Later version') if t in I[1:] else t for t in L]
    if n[0][2]: return [dict(t, type=MS_STEP[m[2].upper()][0]) for m, t in sorted(zip(n, texts), key=lambda x: MS_STEP[x[0][2].upper()][1])]
    return [dict(t, type='Current version') if (m[3] or '').lower() == 'bill' and t.get('type') == 'Introduced' and any((k[3] or '').lower() == 'orig_bill' for k in n) else t for m, t in sorted(zip(n, texts), key=lambda x: 2 if x[0][4] else (x[0][3].lower() == 'bill'))]


def file_stem(u): return re.sub(r'\.(?:pdf|html?)$', '', (u or '').rstrip('/').rsplit('/', 1)[-1].lstrip('#').lower())


def wanted(texts, version):
    """The listed text to read: the version asked for, else the enrolled or chaptered one, else the latest."""
    texts = [t for t in texts if not AMENDMENT.search(t['state_link'])] or texts   # Kentucky, Colorado and Pennsylvania list them beside the bill's versions, last
    texts = ga_ms_ky_order(south_dakota_dated(ohio_order(colorado_names(maine_items(by_print(texts))))))
    if texts and all(HI_NAME.search(t['state_link']) for t in texts):
        texts = [dict(t, type=f'{m[2].upper()}D{m[3]}') if (m := HI_NAME.search(t['state_link']))[2] else t for t in sorted(texts, key=hawaii_order)]
        if (version or '').lower() == 'introduced':
            if hawaii_order(texts[0]) != (0, 0): raise Stop('the text as filed is not listed, only later drafts; nothing recorded')
            return texts[0]
    if not version:
        L = [t for t in texts if is_final(t.get('type'))] or texts
        return L[-1] if L else None
    v = version.lower()
    L = [t for t in texts if v in (t.get('type') or '').lower() or f'/{v}/' in t['state_link'].lower()]   # Ohio's own code for a version is a part of its address: 02_PS
    L = L or [t for t in texts if file_stem(t['state_link']) == v]   # the file's own name (Georgia 246950, Indiana HB1005.04.ENGH): when several texts share one name such as "Comm Sub"
    if v == 'introduced' and all(t.get('date') for t in L): L = sorted(L, key=lambda t: t['date'])
    # Kentucky and North Dakota list later versions as "Introduced" too: the introduced text is the first of them, never the last.
    return (L[0] if v == 'introduced' else L[-1]) if L else None


def one_text(u):
    """The address without its file format: states publish one version as a web page and as a PDF, and either answers for the other."""
    u = norm_url(u).lower().replace('mainelegislature.org', 'legislature.maine.gov')
    u = re.sub(r'\+(pdf|hil)$', '', u) if 'legp604' in u else u
    return re.sub(r'\.(pdf|html?)$', '', re.sub(r'/(pdf|html?)/', '/', u))


WHOLE_BILL = re.compile(r'(?i)leginfo(?:\.legislature)?\.ca\.gov/faces/bill(?:Text|Nav)Client|iga\.in\.gov/legislative/\d+/bills/(?:house|senate)/\d+/?(?:#|$)')


def whole_bill(u): return bool(WHOLE_BILL.search(u or '')) and 'version=' not in u


def version_url(u, name, date):
    """California and Indiana list one page address for every version of a bill. The part after # keeps our rows apart and opens the same page."""
    return u if not whole_bill(u) or '#' in u else f"{u}#{'-'.join(x for x in (re.sub(r'[^A-Za-z0-9]+', '-', name or ''), date) if x)}"


def same_version(d, t):
    a, b = (d['version_name'] or '').lower().split(), (t.get('type') or '').lower().split()
    if not whole_bill(t['state_link']): return one_text(d['source_url']) == one_text(t['state_link'])
    fa, fb = (urllib.parse.urlsplit(u).fragment for u in (d['source_url'], t['state_link']))
    return bool(norm_url(d['source_url']) == norm_url(t['state_link']) and ((fa and fa == fb) or (a[:1] == b[:1] and str(d['version_date'] or '') == (t.get('date') or ''))))


def held(docs, t, version):
    """Our copy that answers the question, or None: the same address, the same name and date, or (no list) the best we have."""
    if t:
        for d in docs:
            if same_version(d, t) or (d['version_name'].lower() == (t.get('type') or '').lower() and d['version_date'] and d['version_date'] == t.get('date')):
                a, b = d['version_name'].lower(), (t.get('type') or '').lower()   # one document, two names for it: say so
                if a[:5] not in b and b[:5] not in a and not {a[:5], b[:5]} <= {'prefi', 'intro', 'filed'}: d['_note'] = f'The list calls this address "{t.get("type")}"; we hold it as "{d["version_name"]}": check on the page itself which version it is.'
                return d
        return None
    L = [d for d in docs if version.lower() in d['version_name'].lower()] if version else ([d for d in docs if is_final(d['version_name'])] or docs)
    return max(L, key=lambda d: d['version_date'] or '') if L else None


def get(store, bid, version=None, session=None, special=None, title=None, offline=False, retry=None, allow_legiscan=False, by='bill-text', wait_s=150):
    """(doc row, how) for a bill. how: 'held' or 'fetched'. Raises Stop. No outside request when the text is held."""
    b = parse_id(bid)
    c = choose(b, (federal_candidate(b) if b['state'] == 'US' else dataset_candidates(b)) + store.candidates(b) + held_candidates(store, b), session, special, title)
    key = key_of(c); t = wanted(c['texts'], version); docs = store.docs(key)
    d = held(docs, t, version)
    if d: return d, 'held'
    best = held(docs, None, version)   # another version we hold: the answer of last resort, never silently
    def fallback(why):
        if best: best['_note'] = f"{why}. This is the version we hold."; return best, 'held'
        raise Stop(f"{b['id']}: {why}")
    if not t: return fallback(f"no {version or ''} text address is listed for {key}".replace('  ', ' ') + '; find the official address and use `put`')
    if offline and not t.get('zip'): return fallback(f"{t['type']} text not held, and --offline")
    if whole_bill(t['state_link']) and c['state'] == 'CA' and t is not c['texts'][-1]: return fallback(f"the {t['type']} text of {t.get('date') or 'an unknown date'} is not held, and the state's page shows only the newest version")
    url = t['state_link']; r = store.refusal(url)
    if r and retry: store.allow_retry(url, retry); r = None
    lane = fetch
    # "wrong document" is this tool's own judgment of this bill: another bill, or a later version of the tool, may look again
    if r and not r.get('retry_allowed_by') and (r['kind'] != 'wrong-document' or (r['bill_key'] == key and r['refused_by'].startswith(TOOL))):
        if not allow_legiscan: return fallback(f"{url} refused us before ({r['kind']}: {r['reason']}, {str(r['last_refused_at'])[:10]}); not tried again")
        lane = legiscan_copy
    end = time.time() + wait_s
    while not (token := store.claim(key, by)):   # another run is fetching it: wait for its copy, never fetch beside it
        time.sleep(.3 if isinstance(store, FolderStore) else 4)
        d = held(store.docs(key), t, version)
        if d: return d, 'held'
        if time.time() > end: raise Stop(f"{b['id']}: another run is fetching this bill; try again in a few minutes")
    try:
        d = held(store.docs(key), t, version)   # it may have landed between our look and our claim
        if d: return d, 'held'
        try:
            blob, src, method, eff = lane(c, t)
            text = make_text_for_check(blob, c['state'])
            ev = check_identity(c, blob, file_type(blob), text, url, f"address listed for {c['session']}")
        except Refusal as e:
            store.refuse(url, key, e.kind, str(e), f'{TOOL} {by}'); return fallback(f'{url} refused ({e.kind}: {e})')
        return save(store, c, t['type'], t.get('date'), url, blob, src, method, ev), 'fetched'
    finally: store.release(key, token)


def make_text_for_check(blob, state):
    ft = file_type(blob)
    if ft == 'pdf':
        with tempfile.NamedTemporaryFile(suffix='.pdf') as t:
            t.write(blob); t.flush(); r = subprocess.run(['pdftotext', '-enc', 'UTF-8', '-layout', t.name, '-'], capture_output=True)
            return r.stdout.decode('utf-8', 'replace')
    return br.html_marked(readable(blob, ft)) if ft in ('html', 'xml') else decode(blob)


def held_candidates(store, b):
    """The sessions our own saved copies name for this number."""
    return [{'state': b['state'], 'kind': b['kind'], 'number': b['number'], 'start': d['session_start'], 'end': d['session_end'], 'special': d['special'], 'title': d['title'],
             'title2': '', 'legiscan_id': None, 'session': 'our store', 'texts': [], 'bill_uuid': d.get('legislative_bill_id')} for d in store.docs_for(scope_of(b['state']), b['kind'], b['number'], b['year'])]


def put(store, bid, blob, url, version, date=None, session=None, special=None, title=None, method='hand-saved', by='bill-text', evidence=None, fetched_at=None, obtained='state-site'):
    b = parse_id(bid); c = choose(b, (federal_candidate(b) if b['state'] == 'US' else dataset_candidates(b)) + store.candidates(b) + held_candidates(store, b), session, special, title)
    if 'legiscan' in (urllib.parse.urlsplit(url).hostname or ''): raise Stop('give the state\'s own address, not LegiScan\'s')
    try: ev = evidence or check_identity(c, blob, file_type(blob), make_text_for_check(blob, c['state']), url)
    except Refusal as e: raise Stop(f'{bid}: not saved ({e.kind}: {e})')
    have = [d for d in store.docs(key_of(c)) if norm_url(d['source_url']) == norm_url(url) and d['sha256'] == sha(blob)]
    return (have[0], 'held') if have else (save(store, c, version, date, url, blob, obtained, method, ev, fetched_at), 'saved')


def write_out(store, bid, d, out, original):
    os.makedirs(out, exist_ok=True); tag = re.sub(r'[^a-z0-9]+', '-', d['version_name'].lower()).strip('-')
    body = store.read(d['marked_path'] or d['plain_path']).decode('utf-8'); p = os.path.join(out, f'{bid}.{tag}.txt')
    marks = {'marks': f"marks: {d['marks_struck']} struck, {d['marks_added']} added", 'no-changes': 'marks: checked, no changes', 'unknown': 'marks: NOT KNOWN (never read as "no changes")'}[d['marks_status']]
    open(p, 'w', encoding='utf-8').write(f"# {bid} | {d['version_name']} | {d['version_date'] or ''} | {d['obtained_from']}, {d['source_url']} | sha256 {d['sha256']} | {marks}{' ' + d['marks_note'] if d['marks_note'] else ''}\n{body}")
    if original:
        blob = store.read(d['storage_path'])
        if sha(blob) != d['sha256']: raise Stop(f"{bid}: the stored original no longer matches its fingerprint")
        open(os.path.join(out, f"{bid}.{tag}.{d['file_type']}"), 'wb').write(blob)
    return p, marks


def main(argv):
    import argparse
    ap = argparse.ArgumentParser(prog='bill-text', description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('cmd', choices=['get', 'has', 'put', 'no-changes', 'remake']); ap.add_argument('bills', nargs='+')
    for o in ('out', 'version', 'session', 'special', 'title', 'titles', 'retry-refused', 'file', 'url', 'date', 'note'): ap.add_argument('--' + o)
    for o in ('original', 'offline', 'allow-legiscan'): ap.add_argument('--' + o, action='store_true')
    a = ap.parse_args(argv)
    need = {'get': ['out'], 'put': ['file', 'url', 'version'], 'no-changes': ['version', 'note'], 'has': [], 'remake': []}[a.cmd]
    if any(not getattr(a, n) for n in need): ap.error(f"{a.cmd} needs " + ', '.join('--' + n for n in need))
    for o in ('out', 'file', 'titles'):   # npm --prefix runs from backend/, so a relative path lands in the wrong folder
        if getattr(a, o) and not os.path.isabs(getattr(a, o)): ap.error(f'--{o} must be an absolute path')
    if len(a.bills) > 1 and (a.session or a.special or a.title or a.cmd in ('put', 'no-changes')): ap.error('one bill at a time with these options')
    if a.title and a.titles: ap.error('--title or --titles, not both')
    titles = {}
    if a.titles:
        for l in open(a.titles, encoding='utf-8'):
            if l.strip(): i, _, t = l.rstrip('\n').partition('\t'); titles[i.strip().upper()] = t.strip()
        gone = [x for x in a.bills if not titles.get(x.strip().upper())]
        if gone: ap.error('--titles has no title for ' + ', '.join(gone))
    root = os.environ.get('BILL_TEXT_STORE'); store = FolderStore(root) if root else LiveStore()
    by, bad = f"bill-text {os.uname().nodename.split('.')[0]} {os.getpid()}", 0
    for bid in a.bills:
        try:
            if a.cmd == 'has':
                b = parse_id(bid); L = store.docs_for(scope_of(b['state']), b['kind'], b['number'], b['year']); bad += not L
                print(f'{bid}: ' + ('; '.join(f"{d['session_start']}-{d['session_end']}{' special ' + d['special'] if d['special'] else ''} {d['version_name']} {d['version_date'] or ''} ({d['marks_status']})" for d in L) or 'not held')); continue
            if a.cmd == 'remake': print(f'{bid}: ' + ('; '.join(f'{n}: struck/added {o[0]}/{o[1]} -> {w[0]}/{w[1]}' for n, o, w in remake(store, bid)) or 'nothing to remake'), flush=True); continue
            if a.cmd == 'put': d, how = put(store, bid, open(a.file, 'rb').read(), a.url, a.version, a.date, a.session, a.special, a.title, by=by); print(f"{how} {bid} {d['version_name']} marks={d['marks_status']}"); continue
            if a.cmd == 'no-changes':
                d, _ = get(store, bid, a.version, a.session, a.special, a.title, offline=True)
                if d.get('_note') or d['marks_status'] != 'unknown': raise Stop(f"{bid}: {d.get('_note') or 'marks are already ' + d['marks_status']}")
                store.no_changes(d['id'], a.note); print(f'{bid}: recorded as checked, no changes'); continue
            d, how = get(store, bid, a.version, a.session, a.special, a.title or titles.get(bid.strip().upper()), a.offline, a.retry_refused, a.allow_legiscan, by)
            p, marks = write_out(store, bid, d, a.out, a.original)
            print(f"{how} {bid} {d['version_name']} {d['version_date'] or ''} | {marks} | {p} | title: {(d.get('title') or 'none on file')[:120]}" + (f" | ⚠ {d['_note']}" if d.get('_note') else ''), flush=True)
        except (Stop, RuntimeError) as e: bad += 1; print(f'NOT FOUND {e}', flush=True)
    print(f'{len(a.bills)} bill(s), {bad} without a text, {len(REQUESTS)} outside request(s)')
    return 1 if bad else 0


if __name__ == '__main__': sys.exit(main(sys.argv[1:]))
