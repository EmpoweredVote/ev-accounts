"""page_store.py: the private store of saved research pages (CA_0799 to CA_0801), and the polite fetch. Used by saved_pages.py only.

Tables essentials.saved_pages (one row per saved copy of an address) and essentials.saved_page_files (one row per file, by
sha256, with its readable text); bytes in the private bucket `saved-pages`.
HTML is stored as gzip under the same name (since 2026-12-30: 21% of the size on 2,000 pages); sha256 and byte_size are those of the page. Voters never see any of it: a citation links the
original address. LiveStore is production; FolderStore keeps the same calls over a folder (SAVED_PAGES_STORE=<dir>, tests);
SAVED_PAGES_STORE=down behaves like a store that does not answer. No method reads body_text of rows it was not asked for.
"""
import gzip, hashlib, html, http.client, json, os, re, subprocess, sys, threading, time, urllib.parse, zlib
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'lib'))
import legiscan_counted as lc  # noqa: E402  (_env and _pg_env: the password never appears in argv)
from _barred import is_barred  # noqa: E402

BUCKET = 'saved-pages'
UA = 'EmpoweredVoteBot/1.0'
COUNCIL_UA = 'Mozilla/5.0'   # founder's decision of 2026-12-29, for council record sites only; the reason and the limits: src/lib/councilSites.ts
CLAUDE = ('claudebot', 'anthropic-ai', 'claude-web', 'claude-user', 'claude-searchbot')
EXT = {'html': 'html', 'text': 'txt', 'json': 'json', 'pdf': 'pdf', 'xml': 'xml', 'other': 'bin'}
MIME = {'html': 'text/html', 'text': 'text/plain', 'json': 'application/json', 'pdf': 'application/pdf', 'xml': 'application/xml', 'other': 'application/octet-stream'}
MAX_FILE = 50 * 2**20
TOO_BIG = 'Text only: the file itself ({:.0f} MB, sha256 {}) is over the limit of the store and stays on the computer that saved it.\n\n'


class StoreDown(Exception):
    """The store did not answer. The page is kept on this computer and sent later."""


class Refused(Exception):
    """The store answered and said no (a rule of the table). Sending again will not help."""


# ---------------------------------------------------------------- what a page is

def sha(b): return hashlib.sha256(b).hexdigest()


def clean_address(u):
    """An address is only an address: a space ends it for curl, so it is written %20."""
    return re.sub(r'\s', '%20', u.strip())


def address_key(u):
    """The same page under http or https, with or without www, a last slash or a #part. As canon() of page_scan/common.py."""
    p = urllib.parse.urlparse(clean_address(u).split('#')[0])
    return p.netloc.lower().removeprefix('www.').removesuffix(':80').removesuffix(':443') + p.path.rstrip('/') + ('?' + p.query if p.query else '')


def closed_site(u): return is_barred(u) or 'vote411' in u.lower()


def name_for(u):
    """Our own name, except on <city>.legistar.com and its data service (councilSites.ts holds the same rule)."""
    try: p = urllib.parse.urlsplit(u)
    except ValueError: return UA
    return COUNCIL_UA if p.scheme.lower() in ('http', 'https') and re.fullmatch(r'(?!www\.)[a-z0-9-]+\.legistar\.com', p.hostname or '') else UA


PICTURE = re.compile(rb'\x89PNG\r\n|\xff\xd8\xff|GIF8[79]a[^ -~]|RIFF.{4}WEBP', re.S)   # the first bytes of a PNG, JPEG, GIF and WebP file


def file_type(b):
    if PICTURE.match(b): return 'other'
    if b[:5].lstrip().startswith(b'%PDF'): return 'pdf'
    head = b[:20000].decode('utf-8', 'replace').lstrip('\ufeff \r\n\t')
    if head[:1] in '{[' and head:
        try: json.loads(b); return 'json'
        except ValueError: pass
    if re.search(r'<(html|head|body|div|p|!doctype html)\b', head, re.I): return 'html'
    if head.startswith('<?xml'): return 'xml'
    return 'other' if b'\0' in b[:4000] else 'text'


def page_text(b):
    """The readable text, one piece of the page a line. A page kept as JSON ({"lines": [...]} or {"text": ...}) gives its lines."""
    k = file_type(b)
    if k == 'pdf':
        try: return subprocess.run(['pdftotext', '-layout', '-', '-'], input=b, capture_output=True).stdout.decode('utf-8', 'replace')
        except FileNotFoundError: return ''
    if PICTURE.match(b): return ''   # an address that leads to a picture counted as a page read: SAVED, 2,577 characters (2027-01-01)
    t = b.decode('utf-8', 'replace')
    if k == 'json':
        j = json.loads(b)
        if isinstance(j, dict) and isinstance(j.get('lines'), list): return '\n'.join(str(x) for x in j['lines'])
        if isinstance(j, dict) and isinstance(j.get('text'), str): return j['text']
        return t
    if k == 'html':
        kept = article_in_script(t); t = re.sub(r'(?is)<(script|style|noscript)\b.*?</\1\s*>', ' ', t); bare = lambda x: html.unescape(re.sub(r'<[^>]+>', '\n', x))
        t = bare(t); seen = re.sub(r'\W+', '', t)
        for x in map(bare, kept):
            if re.sub(r'\W+', '', x) not in seen: t += '\n' + x
    return t


def article_in_script(t):
    """Some sites send the article as a string inside a script and draw it later: a page of 142,000 characters read as a menu (2026-12-27)."""
    out = []
    for m in re.finditer(r'(?is)<script\b[^>]*>(.*?)</script\s*>', t):
        for s in re.finditer(r'"((?:[^"\\]|\\.)*)"', m[1]) if re.search(r'(<|\\u003c)p\b', m[1]) else ():
            if len(s[1]) < 400 or not re.search(r'(<|\\u003c)p\b', s[1]): continue
            try: x = json.loads(s[0], strict=False)
            except ValueError: continue
            if len(re.sub(r'<[^>]+>', '', x)) >= 400: out.append(x)
    return out


def text_key(t): return sha(re.sub(r'\W+', '', t.lower()).encode('utf-8', 'replace'))[:16]


WALL = re.compile(r'just a moment|are you a robot|captcha|access denied|enable javascript and cookies|verify you are human|request unsuccessful|attention required|visual verification|unusual activity from your (?:device|network)', re.I)


SHORT = 400   # a page with less text than this was not read: 21 characters ("refused") stood as a saved page until 2026-12-27


def says_gone(top):
    """An error page that answers 200 says so in its title or on a line of its own. Not: the entry "404 Not Found" that a Webflow template puts
    in the menu of every page, beside "Password Protected" or "Licenses"; not the words inside a long sentence."""
    top = re.sub(r'(?i)(password protected\s*\n)\s*404 not found\s*(?=\n)|^\s*404 not found\s*\n(?=\s*licenses\s*\n)', r'\1', top, flags=re.M)
    return any(len(l) <= 150 and re.search(r'page not found|404 not found|error 404', l, re.I) for l in (re.sub(r'\s+', ' ', x).strip() for x in top.split('\n')))


def state_of(code, t):
    """text, thin, empty, refused or gone: the same marks as page_scan/build.py."""
    n, shut = len(t.strip()), code in ('401', '403', '429', '451', '202', '503')
    words = len(re.sub(r'\s+', ' ', t).strip())   # for an answer that is an error: its menu is mostly blank space, and 1,762 characters counted as 7,579
    if len(re.sub(r'\W+', '', t)) < 40: return 'refused' if shut else 'gone' if code in ('404', '410') else 'empty'
    if code in ('404', '410'): return 'gone'
    if (shut and words < 3000) or (n < 3000 and WALL.search(t)): return 'refused'   # `words` here would shut real short pages with a captcha in a form
    if (code and code != '200' and words < 3000) or (n < 6000 and says_gone(t[:1500])): return 'gone'
    return 'thin' if n < SHORT else 'text'


# ---------------------------------------------------------------- robots.txt (the strict reading of page_scan/robots.py)

def rule(v):
    r = re.escape(v).replace(r'\*', '.*')
    return re.compile(r[:-2] + '$' if r.endswith(r'\$') else r)


def robots_groups(code, body):
    """[(who, rules)] for Claude's names and for everybody; None when the file did not answer."""
    if code != '200': return [] if code[:1] == '4' and code not in ('401', '403', '429') else None
    if '<html' in body[:600].lower(): return []
    g, cur = [], None
    for line in body.lstrip('\ufeff').splitlines():
        m = re.match(r'\s*(user-agent|disallow|allow)\s*:\s*([^#]*)', line, re.I)
        if not m: continue
        k, v = m[1].lower(), m[2].strip()
        if k == 'user-agent':
            if cur is None or cur[1]: cur = [[], []]; g.append(cur)
            cur[0].append(v.lower())
        elif cur: cur[1].append((k, v))
    return [('named' if any(x in CLAUDE for x in a) else 'all', [(k, len(v), rule(v)) for k, v in z if v]) for a, z in g if '*' in a or any(x in CLAUDE for x in a)]


def robots_answer(groups, url):
    """'allowed...' or why not. A group that names Claude AND the group for everybody must both let us in; the longest rule wins."""
    if closed_site(url): return 'bars Claude by name' if is_barred(url) else 'not asked: VOTE411, by its terms of use'
    if groups is None: return 'not readable'
    p = urllib.parse.urlparse(url); s = (p.path or '/') + ('?' + p.query if p.query else ''); shut = set()
    for who, rules in groups:
        best = (-1, True)
        for k, n, r in rules:
            if (n, k == 'allow') > best and r.match(s): best = (n, k == 'allow')
        if not best[1]: shut.add(who)
    return 'bars Claude by name' if 'named' in shut else 'bars every robot' if shut else 'allowed' if groups else 'allowed (no robots.txt)'


def original_site(u):
    """A copy at the Internet Archive answers to the rules of the site it was taken from."""
    m = re.match(r'https?://web\.archive\.org/web/[^/]+/(.+)$', u)
    if not m: return None
    return m[1] if '://' in m[1] else re.sub(r'^(https?):/*', r'\1://', m[1]) if m[1].startswith('http') else 'http://' + m[1]


class Fetcher:
    """One page at a time per site, one honest name (name_for), robots.txt first, also for the place a redirect ends.
    Members' own sites on one server count as one site (SHARED). After STOP_AFTER refusals in a row a site is asked nothing more: on
    2026-12-29 a run asked hundreds of <member>.house.gov sites side by side, the server shut us out, and about 2,000 more requests followed.
    The same after STOP_AFTER requests in a row without any answer: each can hang for 60 seconds, and pages of other sites wait behind it."""
    PACE, STOP_AFTER, SHARED = 2.0, 5, ('house.gov', 'senate.gov', 'senate.ca.gov', 'asmdc.org')

    def __init__(self): self.robots, self.last, self.lock, self.hosts, self.no, self.mute = {}, {}, threading.Lock(), {}, {}, {}

    @classmethod
    def site(cls, url):
        h = urllib.parse.urlsplit(url).netloc.lower()
        return next((s for s in cls.SHARED if h == s or h.endswith('.' + s)), h)

    def get(self, url, data=None):
        name = name_for(url); own = name == UA
        for _ in range(6):   # under another name curl follows nothing by itself: the name must not reach another site
            r = subprocess.run(['curl', '-sS', *(['-L', '--max-redirs', '5'] if own else []), '--compressed', '--max-time', '60', '--max-filesize', str(MAX_FILE), '-A', name, *(['-H', 'Content-Type: application/json; charset=utf-8', '--data-raw', json.dumps(data)] if data is not None else []),
                                '-w', '\n%{http_code} %{url_effective} %{redirect_url}', '--', url], capture_output=True)
            body, _, tail = r.stdout.rpartition(b'\n')
            code, eff, to = (tail.decode('utf-8', 'replace').split(' ') + ['', '', ''])[:3]
            if r.returncode and code[:1] == '3': return 'DEAD END', b'', eff or url   # led to a server that never answered
            if own or not to: break
            if name_for(to) == UA: return '000', b'', url   # leads off the council sites: not followed, no page
            url = to
        return code or '000', body, eff or url

    def _polite(self, url, data=None):
        host = self.site(url)
        with self.lock: hl = self.hosts.setdefault(host, threading.Lock())
        with hl:
            if self.no.get(host, 0) >= self.STOP_AFTER or self.is_mute(url): return 'STOP', b'', url
            wait = self.last.get(host, 0) + self.PACE - time.time()
            if wait > 0: time.sleep(wait)
            try: r = self.get(url) if data is None else self.get(url, data)
            finally: self.last[host] = time.time()
            if not url.endswith('/robots.txt'):
                self.no[host] = self.no.get(host, 0) + 1 if r[0] in ('401', '403', '429') else 0
                part = self.part(url)   # a dead end shuts only its part of the site (/directory/...), the rest may answer
                self.mute[host] = self.mute.get(host, 0) + 1 if r[0] == '000' else 0
                self.mute[part] = self.mute.get(part, 0) + 1 if r[0] == 'DEAD END' else 0
            return r

    def allowed(self, url):
        out, sites = [], [u for u in (url, original_site(url)) if u]
        for u in sites:   # a closed site is refused before any request, its archive copies too
            if closed_site(u): return robots_answer(None, u)
        for u in sites:
            p = urllib.parse.urlsplit(u); root = f'{p.scheme}://{p.netloc}'
            if root not in self.robots:
                code, body, _ = self._polite(root + '/robots.txt')
                if code == 'STOP': return self.stopped(root)
                self.robots[root] = robots_groups(code, body.decode('utf-8', 'replace'))
            out.append(robots_answer(self.robots.get(root), u))
        return next((a for a in out if not a.startswith('allowed')), out[0])

    @classmethod
    def part(cls, url): return cls.site(url), (urllib.parse.urlsplit(url).path.split('/') + ['', ''])[1]

    def is_mute(self, url): return max(self.mute.get(self.site(url), 0), self.mute.get(self.part(url), 0)) >= self.STOP_AFTER

    def stopped(self, url):
        if self.is_mute(url): return f'not readable: the site gave no answer {self.STOP_AFTER} times in a row'
        return f'not asked: the site had refused {self.STOP_AFTER} pages in a row'

    def page(self, url, data=None):
        """(robots answer, code, bytes or None, final address). `data`: a question that the site takes only as JSON (eSCRIBE's list of meetings)."""
        a = self.allowed(url)
        if not a.startswith('allowed'): return a, '', None, None
        code, body, eff = self._polite(url, data)
        if code == 'STOP': return self.stopped(url), '', None, None
        if code == 'DEAD END': return 'not readable (where the address leads)', '', None, None
        if urllib.parse.urlsplit(eff).netloc != urllib.parse.urlsplit(url).netloc:
            b = self.allowed(eff)
            if not b.startswith('allowed'): return b + ' (where the address leads)', '', None, None
        return a, code, body, eff


# ---------------------------------------------------------------- stores

def safe(s): return s.replace('\0', '').encode('utf-8', 'replace').decode('utf-8')


class LiveStore:
    """Production. Tables through psql, files through the storage REST API with one open connection per thread."""
    def __init__(self, jobs=16): self.jobs, self.local = jobs, threading.local()

    def sql(self, statement, rows=None, timeout=120):
        """_sql, asked once more when the connection was lost: each call is one transaction and safe to repeat."""
        try: return self._sql(statement, rows, timeout)
        except StoreDown as e:
            if not re.search(r'connection|SSL|closed|lost', str(e)): raise
            time.sleep(3); return self._sql(statement, rows, timeout)

    def _sql(self, statement, rows=None, timeout=120):
        """One transaction. `rows` (dicts) arrive as temp table j(d jsonb), through stdin: no value is pasted into the SQL."""
        a = ['psql', '-X', '-A', '-t', '-q', '-1', '-v', 'ON_ERROR_STOP=1']
        if rows is not None:
            a += ['-c', 'create temp table j (d jsonb) on commit drop', '-c', r"\copy j from pstdin with (format csv, delimiter E'\x02', quote E'\x01')", '-c', 'analyze j']
        try: r = subprocess.run(a + ['-c', statement], input='\n'.join(json.dumps(x) for x in rows or []) + '\n', env=dict(lc._pg_env(), PGCONNECT_TIMEOUT='15'), capture_output=True, text=True, timeout=timeout)
        except subprocess.TimeoutExpired: raise StoreDown('the database did not answer in time')
        except RuntimeError as e: raise StoreDown(str(e))   # no DATABASE_URL on this computer
        except FileNotFoundError: raise StoreDown('psql is not installed')
        if r.returncode:
            said = r.stderr.strip()[:400]
            raise (Refused if re.search(r'violates|invalid input|syntax error|does not exist|permission denied', said) else StoreDown)(said)
        return [json.loads(x) for x in r.stdout.split('\n') if x.strip()]   # not splitlines(): a page's text can hold U+2028

    def http(self, method, path, body=None, ctype=None):
        """(status, bytes). Three tries for a lost connection, 429 or 5xx."""
        try: host, key = urllib.parse.urlsplit(lc._env('SUPABASE_URL')).netloc, lc._env('SUPABASE_SERVICE_ROLE_KEY')
        except RuntimeError as e: raise StoreDown(str(e))
        h = {'apikey': key, 'Authorization': 'Bearer ' + key}
        if body is not None: h |= {'Content-Type': ctype, 'x-upsert': 'false'}
        said = ''
        for wait in (0, 1, 4):
            time.sleep(wait)
            try:
                c = getattr(self.local, 'c', None)
                if c is None: c = self.local.c = http.client.HTTPSConnection(host, timeout=90)
                c.request(method, f'/storage/v1/object/{BUCKET}/{path}', body, h)
                r = c.getresponse(); b = r.read()
                if r.status < 500 and r.status != 429: return r.status, b
                said = f'HTTP {r.status} {b[:120]!r}'
            except (OSError, http.client.HTTPException) as e:
                self.local.c = None; said = str(e)[:200]
        raise StoreDown(f'storage {method}: {said}')

    def known_files(self, shas):
        return set(self.sql("select to_jsonb(f.sha256) from essentials.saved_page_files f join j on f.sha256 = j.d #>> '{}'", list(shas))) if shas else set()

    def known_bills(self, shas):
        """Which of these files are in the store of bill texts (`npm run bill-text`), which records each one's own address."""
        return set(self.sql("select to_jsonb(b.sha256) from essentials.bill_text_documents b join j on b.sha256 = j.d #>> '{}'", list(shas))) if shas else set()

    def put(self, files):
        """files: {sha256: (type, bytes)}. Bytes first, so a row in the table always has its file."""
        def one(x):
            s, (k, b) = x
            if not b: return
            z = pack(k, b); status, said = self.http('POST', path_of(s, k), z, MIME[k] if z is b else 'application/gzip')
            if status != 200 and not (status in (400, 409) and re.search(rb'exists|Duplicate', said)): raise Refused(f'storage refused {s[:12]}: {status} {said[:160]!r}')
        with ThreadPoolExecutor(self.jobs) as ex: list(ex.map(one, files.items()))

    def add(self, pages, files):
        """files: rows of saved_page_files. A copy already there gains the new people and topics."""
        return self.sql("""
          insert into essentials.saved_page_files (sha256, byte_size, file_type, storage_path, body_text)
            select d->>'sha256', (d->>'byte_size')::int, d->>'file_type', d->>'storage_path', d->>'body_text' from j where d ? 'byte_size'
            on conflict (sha256) do nothing;
          with p as (
            insert into essentials.saved_pages as t (address, address_key, final_address, saved_on, file_sha256, original_sha256, text_key, state, robots, usable, list, how, topics, people, local_file)
            select r.address, r.address_key, r.final_address, r.saved_on, r.file_sha256, r.original_sha256, r.text_key, r.state, r.robots, r.usable, r.list, r.how, r.topics, r.people, r.local_file
              from j, jsonb_populate_record(null::essentials.saved_pages, j.d) r where not j.d ? 'byte_size'
            on conflict (address, file_sha256, saved_on) do update set
              people = (select coalesce(array_agg(distinct x), '{}') from unnest(t.people || excluded.people) x),
              topics = (select coalesce(array_agg(distinct x), '{}') from unnest(t.topics || excluded.topics) x),
              final_address = coalesce(t.final_address, excluded.final_address), original_sha256 = coalesce(t.original_sha256, excluded.original_sha256),
              list = case when excluded.list = 'hand' then 'hand' else t.list end, how = case when excluded.list = 'hand' then excluded.how else t.how end,
              usable = t.usable or excluded.usable
            returning (xmax = 0) as fresh)
          select to_jsonb(count(*) filter (where fresh)) from p""", files + pages, timeout=300)[0]

    COLS = "id, address, final_address, saved_on, file_sha256, original_sha256, state, usable, list, how, topics, people, local_file"

    def pages_for(self, people):
        return self.sql(f"""select to_jsonb(x) from (select {self.COLS} from essentials.saved_pages
          where usable and state = 'text' and people && (select array_agg((d #>> '{{}}')::uuid) from j)) x""", sorted(people), timeout=300)

    def nobody(self):
        return self.sql(f"select to_jsonb(x) from (select {self.COLS} from essentials.saved_pages where usable and state = 'text' and people = '{{}}'::uuid[]) x")

    def texts(self, shas):
        return {x['s']: x['t'] for x in self.sql("select jsonb_build_object('s', f.sha256, 't', f.body_text) from essentials.saved_page_files f join j on f.sha256 = j.d #>> '{}'", list(shas), timeout=300)}

    HELD = "select jsonb_build_array(address_key, text_key, file_sha256, original_sha256, local_file, address, saved_on, people, usable, list) from essentials.saved_pages"

    def held(self, topic=None):
        """What the store has, without the texts: for comparing with this computer's lists."""
        return self.sql(self.HELD + (" where topics && (select array_agg(d #>> '{}') from j)" if topic else ''), [topic] if topic else None, timeout=300)

    def held_at(self, keys):
        """held(), for these address keys only: each is one index lookup, where the whole index is 160 MB."""
        return self.sql(self.HELD + " where address_key in (select d #>> '{}' from j)", sorted(set(keys)), timeout=300) if keys else []

    def copies(self, key): return self.held_at([key])

    def on_file(self, keys):
        """{address_key: [address, saved_on, file_sha256, local_file]}: the newest copy we may read, asked before any page is opened."""
        return {x[0]: x[1:] for x in self.sql("""select jsonb_build_array(k, address, saved_on, file_sha256, local_file) from (
          select distinct on (address_key) address_key k, address, saved_on, file_sha256, local_file from essentials.saved_pages
          where usable and state = 'text' and address_key in (select d #>> '{}' from j) order by address_key, saved_on desc, id) x""", list(keys))} if keys else {}

    def also_for(self, rows):
        """rows: one {address, saved_on, file_sha256, people, topics} a page. A page on file gains the new people and topics."""
        self.sql("""update essentials.saved_pages t set
            people = (select coalesce(array_agg(distinct x), '{}') from unnest(t.people || array(select jsonb_array_elements_text(d->'people'))::uuid[]) x),
            topics = (select coalesce(array_agg(distinct x), '{}') from unnest(t.topics || array(select jsonb_array_elements_text(d->'topics'))) x)
          from j where t.address = d->>'address' and t.saved_on = (d->>'saved_on')::date and t.file_sha256 = d->>'file_sha256'""", rows)

    def unverified(self): return self.sql("select jsonb_build_array(sha256, file_type) from essentials.saved_page_files where verified_at is null and byte_size > 0")
    def verified(self, shas): self.sql("update essentials.saved_page_files f set verified_at = now() from j where f.sha256 = j.d #>> '{}'", list(shas))
    def originals(self, shas, kind):
        """{sha256: bytes} of the files of this type among them."""
        return {s: self.read(s, kind) for s in self.sql("select to_jsonb(sha256) from essentials.saved_page_files where file_type = '%s' and byte_size > 0 and sha256 in (select d #>> '{}' from j)" % kind, list(shas))} if shas else {}
    def read(self, s, k):
        status, b = self.http('GET', path_of(s, k))
        if status != 200: raise Refused(f'read {s[:12]}: {status}')
        return unpack(s, b)


def pack(k, b):
    """What goes to the store: HTML as gzip when that is smaller, anything else as it is (a PDF only shrinks to 93%)."""
    z = gzip.compress(b, 6, mtime=0) if k == 'html' else b
    return z if len(z) < len(b) else b


def unpack(s, b):
    """The page as it came. Files stored before 2026-12-30, and pages that were gzip themselves, already have the sha256 they are named after."""
    if b[:2] != b'\x1f\x8b' or sha(b) == s: return b
    try: return gzip.decompress(b)
    except (OSError, EOFError, zlib.error) as e: raise Refused(f'read {s[:12]}: the compressed copy is damaged ({e})')


def path_of(s, k): return f'{s[:2]}/{s}.{EXT[k]}'


class FolderStore:
    """The same calls over a folder, with the table's own refusals, for tests."""
    def __init__(self, root): self.root = root; os.makedirs(os.path.join(root, 'files'), exist_ok=True)
    def _t(self, name, save=None):
        p = os.path.join(self.root, name + '.json')
        if save is not None:
            with open(p, 'w') as f: json.dump(save, f)
            return save
        return json.load(open(p)) if os.path.exists(p) else {}
    def known_files(self, shas): return set(shas) & set(self._t('files'))
    def known_bills(self, shas): return set(shas) & set(self._t('bills'))
    def put(self, files):
        for s, (k, b) in files.items():
            if b:
                if len(b) > int(os.environ.get('SAVED_PAGES_TEST_LIMIT') or MAX_FILE): raise Refused(f'storage refused {s[:12]}: 400 Payload too large')
                with open(os.path.join(self.root, 'files', f'{s}.{EXT[k]}'), 'wb') as f: f.write(pack(k, b))
    def add(self, pages, files):
        F, P, fresh = self._t('files'), self._t('pages'), 0
        for f in files: F.setdefault(f['sha256'], f)
        for r in pages:
            if not re.match(r'https?://\S+$', r['address'] or ''): raise Refused('violates check constraint: address')
            if not r['saved_on']: raise Refused('violates not-null constraint: saved_on')
            if r['usable'] and r['list'] != 'hand' and (r['robots'].startswith('bars') or 'vote411' in r['address']): raise Refused('violates saved_pages_closed_not_usable')
            assert r['file_sha256'] in F
            if r['original_sha256'] and r['original_sha256'] not in F: raise Refused('violates foreign key constraint saved_pages_original_sha256_fkey')
            k = '|'.join((r['address'], r['file_sha256'], r['saved_on'])); old = P.get(k)
            if old: old.update(people=sorted({*old['people'], *r['people']}), topics=sorted({*old['topics'], *r['topics']}), usable=old['usable'] or r['usable'])
            else: P[k] = dict(r, id=k); fresh += 1
        self._t('files', F); self._t('pages', P); return fresh
    def pages_for(self, people): return [r for r in self._t('pages').values() if r['usable'] and r['state'] == 'text' and set(r['people']) & set(people)]
    def nobody(self): return [r for r in self._t('pages').values() if r['usable'] and r['state'] == 'text' and not r['people']]
    def texts(self, shas): F = self._t('files'); return {s: F[s]['body_text'] for s in shas if s in F}
    def held(self, topic=None):
        return [[r['address_key'], r['text_key'], r['file_sha256'], r['original_sha256'], r['local_file'], r['address'], r['saved_on'], r['people'], r['usable'], r['list']]
                for r in self._t('pages').values() if not topic or topic in r['topics']]
    def held_at(self, keys): return [h for h in FolderStore.held(self) if h[0] in set(keys)] if keys else []
    def copies(self, key): return self.held_at([key])
    def on_file(self, keys):
        P = sorted((r for r in self._t('pages').values() if r['usable'] and r['state'] == 'text' and r['address_key'] in keys), key=lambda r: r['saved_on'])
        return {r['address_key']: [r['address'], r['saved_on'], r['file_sha256'], r['local_file']] for r in P}
    def also_for(self, rows): P = self._t('pages'); self.add([dict(P['|'.join((r['address'], r['file_sha256'], r['saved_on']))], people=r['people'], topics=r['topics']) for r in rows], [])
    def unverified(self): return [[s, f['file_type']] for s, f in self._t('files').items() if not f.get('verified_at') and f['byte_size']]
    def verified(self, shas): F = self._t('files'); [F[s].update(verified_at='x') for s in shas]; self._t('files', F)
    def originals(self, shas, kind): F = self._t('files'); return {s: self.read(s, kind) for s in shas if F[s]['file_type'] == kind}
    def read(self, s, k):
        with open(os.path.join(self.root, 'files', f'{s}.{EXT[k]}'), 'rb') as f: return unpack(s, f.read())


class DownStore:
    def __getattr__(self, name):
        def down(*a, **k): raise StoreDown('SAVED_PAGES_STORE=down')
        return down


def open_store():
    w = os.environ.get('SAVED_PAGES_STORE')
    return DownStore() if w == 'down' else FolderStore(w) if w else LiveStore()


# ---------------------------------------------------------------- sending

def load(path, original=None):
    """(rows of saved_page_files, {sha256: (type, bytes)}) for a page's file and, when kept, the page as it came."""
    rows, blobs = [], {}
    for p in filter(None, (path, original)):
        with open(p, 'rb') as f: b = f.read()
        if len(b) > MAX_FILE: b = TOO_BIG.format(len(b) / 1e6, sha(b)).encode() + page_text(b).encode('utf-8', 'replace')   # Storage takes 50 MB a file: keep the text
        s, k = sha(b), file_type(b)
        if s in blobs: continue
        blobs[s] = (k, b)
        rows.append({'sha256': s, 'byte_size': len(b), 'file_type': k, 'storage_path': path_of(s, k) if b else None, 'body_text': safe(page_text(b))})
    return rows, blobs


def send(store, items):
    """items: [(page row, file rows, blobs)]. Files first, then the rows, in one transaction. Returns the number of new rows."""
    files, blobs, pages = {}, {}, {}
    for r, f, b in items:
        for x in f: files.setdefault(x['sha256'], x)
        blobs |= b
        k = (r['address'], r['file_sha256'], r['saved_on']); old = pages.get(k)
        if old is None: pages[k] = dict(r)
        else:
            hand = r if r['list'] == 'hand' else old
            pages[k] = dict(old, list=hand['list'], how=hand['how'], usable=old['usable'] or r['usable'], people=sorted({*old['people'], *r['people']}), topics=sorted({*old['topics'], *r['topics']}))
    have = store.known_files(list(files))
    store.put({s: b for s, b in blobs.items() if s not in have})
    return store.add(list(pages.values()), [f for s, f in files.items() if s not in have])
