"""One store of the web pages saved for any topic. Look here before a web search; save every page here.   npm run page -- <command>

  find   --words "<regex>" (--people <file of ids> | --person <id>) [--out <tsv>] [--context 1]
  save   --url <address> [--url ...] | --urls <file: address[TAB]people a line>
         --topic <key> (--people "<id> <id>" | --nobody) [--dir <folder>]      looks in the store, then fetches politely, keeps, sends
         ON FILE = we had the page: nothing was opened, and the people and the topic were added to our copy. --again fetches a new copy
  save   --manifest <tsv>      pages you saved from a browser; columns: file, url, people (ids, spaces), topic, how, date
  sync   [--lists]             send what is waiting; --lists also compares both lists with the store
  check  --topic <key>         exit 1 while a saved page of this topic is not in the store (part of closing a topic)
  verify                       read every file back from the store that was not read back yet, and compare its sha256
  link   [--people <file of ids>] [--write] [--out <tsv>]     point findings at our copy of their page, where their words stand on it
  tidy   [--go] [--hours 24]   delete the originals (.html .htm .raw .pdf) in saved-pages/ that the store gave back whole; every .txt stays.
                               The same for html/orig-<hash>.html in a topic's search folder, once nothing in that folder changed for 24 hours
  original --url <address> [--quote "<words>"] --out <file>   bring back the page as it came, to look at it
  copy-of --url <address> [--quote "<words>"]     the sha256 of our copy, for a finding's provenance.saved_copy

`save` keeps the page on this computer first (.html as it came, .txt to read), then sends it to the private store. If the store
does not answer, the page waits in person-pages/waiting.jsonl and goes with the next `save` or `sync`; a search never stops for it.
It reads robots.txt first and opens no site that bars us, no VOTE411 page, and nothing behind a sign-in.
`add --manifest` is the old name of `save --manifest`.

A page with under 400 characters of text counts as UNREAD, never as read: `save` says UNREAD and does not list it as a page to
search, and `find` counts such pages for the people asked (with --out: <out>.unread.tsv). No hit on them is not "nothing found".

`find` asks the store who has pages, reads a page from this computer when it is here and from the store when it is not, and
falls back to the two local lists (person-pages/hand-pages.tsv and pages.tsv) when the store does not answer. A scanned page is
read only when its robots answer starts with "allowed"; a hand-added page always. A hit shows that a page saved for this person
has the words. It never shows who said them: read the page, and check the name, the office and the place.
`page_starts` is the top of the page. When the person's name stands there, the whole page is about them: never drop such a hit
because the name is far from the words. A questionnaire prints the name once, at the top.
Thousands of pages name nobody (a guide prints "Doe, Jane"). With --out, those that have the words go to <out>.nobody.tsv:
match them by the name in the address or on the page.
A questionnaire may print YES / NO and mark the answer with a highlight, a circle or a cross. The text copy drops that mark.
`save` says so, and `find --out` lists such pages in <out>.marks.tsv: render the original page (pdftoppm) and look.
A citation always links the original address. Our copy is private: never cite it, never show it to voters.

Originals fill the Mac (10 GB of 11 GB on 2026-12-29), and every search reads the .txt. `tidy` says what it would delete; with --go it
deletes an original only when its text stands beside it, both are in the store byte for byte, `verify` read both back, nothing of it
waits to be sent, and it is older than --hours. An original that is not on this Mac is not lost: `original` brings it back.
`clean` is `verify` and then `tidy` in one command, one at a time on this Mac. The topic runner starts it with --hours 12 --go.
"""
import argparse, csv, datetime, fcntl, hashlib, json, multiprocessing, os, re, sys, time
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import page_store as ps  # noqa: E402

csv.field_size_limit(sys.maxsize)
COLS = ['address', 'file', 'hash', 'topic', 'people', 'how', 'date_saved']
UUID = re.compile(r'[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}')
ORIGINAL = ('.html', '.htm', '.raw', '.pdf')
STORE_SINCE = '2026-12-28'   # a page file saved from this day on without a known address fails `check`; older ones are listed
CACHE = os.path.expanduser(os.environ.get('SAVED_PAGES_CACHE') or '~/.cache/ev-saved-pages')


def ids_of(cell):
    """pages.tsv parts people with commas, a manifest with spaces. Splitting on spaces alone hid every page listed for more
    than one person: 107,048 of 158,957 person-and-page pairs, until 2026-12-27."""
    return re.findall(r'[^\s,]+', cell)


def text_of(path):
    with open(path, 'rb') as f: return ps.page_text(f.read())


def marks_lost(t):
    """A paper that prints YES / NO after its questions and shows no answer in the text: the answer is a highlight, a circle or
    a cross on the page itself. The text is then never "no answer given": look at the page."""
    return len(re.findall(r'\?\s*yes\s*/\s*no\b(?![\s.:–-]*(?:yes|no)\b)', t, re.I)) >= 2


def rows(path):
    if not os.path.exists(path):
        return []
    with open(path, encoding='utf-8', newline='') as f:
        return list(csv.DictReader(f, delimiter='\t', quoting=csv.QUOTE_NONE))


class Lock:
    """One writer at a time for the lists in person-pages: several sessions save at once."""
    def __init__(self, root): self.path = os.path.join(root, '.lock')
    def __enter__(self): self.f = open(self.path, 'w'); fcntl.flock(self.f, fcntl.LOCK_EX)
    def __exit__(self, *a): self.f.close()


# ---------------------------------------------------------------- saving

def mixed_sites(want):
    """The same pages, one of each site in turn. A list sorted by address put all 8 workers on one site, where 7 of them only
    waited for its two-second pause (2026-12-28: 642 pages at one a second). The pause itself is the Fetcher's and stays."""
    by = {}
    for x in want: by.setdefault(ps.Fetcher.site(x[0]), []).append(x)
    return [L[n] for n in range(max(map(len, by.values()), default=0)) for L in by.values() if n < len(L)]


def original_of(path):
    """The page as it came, kept beside its text under the same name."""
    s, e = os.path.splitext(path)
    return None if e.lower() in ORIGINAL else next((s + x for x in ORIGINAL if os.path.isfile(s + x)), None)


def page_row(root, research, path, url, people, topics, how, date, lst, robots, usable, state=None, final=None, key=None):
    """(row, file rows, blobs) for page_store.send."""
    files, blobs = ps.load(path, original_of(path))
    t = files[0]['body_text']
    return ({'address': ps.clean_address(url), 'address_key': ps.address_key(url), 'final_address': ps.clean_address(final) if final else None, 'saved_on': date,
             'file_sha256': files[0]['sha256'], 'original_sha256': files[1]['sha256'] if len(files) > 1 else None, 'text_key': key or ps.text_key(t),
             'state': state or ps.state_of('', t), 'robots': robots, 'usable': usable, 'list': lst, 'how': how, 'topics': sorted(set(topics)),
             'people': sorted({p for p in people if UUID.fullmatch(p)}), 'local_file': os.path.relpath(os.path.realpath(path), os.path.realpath(research))}, files, blobs)


def waiting(root):
    p = os.path.join(root, 'waiting.jsonl')
    if not os.path.exists(p): return []
    with open(p, encoding='utf-8') as f: return [json.loads(x) for x in f if x.strip()]


def set_waiting(root, L):
    p = os.path.join(root, 'waiting.jsonl')
    with open(p + '.tmp', 'w', encoding='utf-8') as f: f.writelines(json.dumps(x) + '\n' for x in L)
    os.replace(p + '.tmp', p)


def keep(items, topics, how, lst='command'):
    """For scripts that keep pages: [(file, address, people)]. Writes them down; the next `save` or `sync` asks each site's
    robots file and sends them. Files outside the research folder (tests, scratch copies) are left alone."""
    research = os.path.realpath(os.environ.get('EV_RESEARCH') or os.path.expanduser('~/Documents/GitHub/.planning/research'))
    root, out = os.path.join(research, 'person-pages'), []
    for f, u, people in items:
        if os.path.realpath(f).startswith(research + os.sep) and re.match(r'https?://\S', u):
            day = datetime.date.fromtimestamp(os.path.getmtime(f)).isoformat()
            out.append(page_row(root, research, f, u, people, topics, how, day, lst, 'to ask', False)[0])
    if out:
        os.makedirs(root, exist_ok=True)
        with Lock(root): set_waiting(root, waiting(root) + out)
    return len(out)


def deliver(root, research, new):
    """Send `new` (rows) and whatever waits. A store that does not answer: all of it waits. Returns 1 only for a refusal."""
    with Lock(root):
        old = waiting(root); todo = old + new; seen, keep, sent, refused = set(), [], 0, 0
        todo = [r for r in todo if not ((k := (r['address'], r['file_sha256'], r['saved_on'])) in seen or seen.add(k))]; old_n = len({(r['address'], r['file_sha256'], r['saved_on']) for r in old})
        def item(r):
            p = os.path.join(research, r['local_file']); f, b = ps.load(p, original_of(p))
            if f[0]['sha256'] != r['file_sha256']: raise ps.Refused(f"{r['local_file']} changed since it was saved")
            return dict(r, original_sha256=f[1]['sha256'] if len(f) > 1 else None), f, b   # the original may have been fetched again meanwhile: name the file that is sent
        i = 0; ask = [r for r in todo if r['robots'] == 'to ask']
        if ask:
            F = ps.Fetcher()
            with ThreadPoolExecutor(8) as ex:
                for r, a in zip(ask, ex.map(lambda r: F.allowed(r['address']), ask)): r.update(robots=a, usable=a.startswith('allowed'))
        try:
            store = ps.open_store()
            for i in [*range(0, old_n, 100), *range(old_n, len(todo), 100)]:   # what waits goes apart: a page that is refused each time must not slow the new ones
                part = todo[i:min(i + 100, old_n) if i < old_n else i + 100]
                try: sent += ps.send(store, [item(r) for r in part])
                except (ps.Refused, OSError):   # one bad page must not hold the others: send this part page by page
                    for r in part:
                        try: sent += ps.send(store, [item(r)])
                        except (ps.Refused, OSError) as e: refused = 1; keep.append(r); print(f"REFUSED, still waiting: {r['address']}: {str(e)[:300]}", file=sys.stderr)
        except ps.StoreDown as e:
            keep += [r for r in todo[i:] if r not in keep]
            print(f'the store did not answer ({str(e)[:160]}): {len(keep)} page(s) wait on this computer and go with the next save or sync', file=sys.stderr)
        if keep or old: set_waiting(root, keep)
    print(f'store: {len(todo) - len(keep)} sent ({sent} new there), {len(keep)} waiting', file=sys.stderr)
    return refused


def to_hand_list(root, new):
    out = os.path.join(root, 'hand-pages.tsv')
    with Lock(root):
        have = rows(out)
        seen = {(r['address'], r['hash']) for r in have}
        add_ = [r for r in new if not ((k := (r['address'], r['hash'])) in seen or seen.add(k))]
        with open(out + '.tmp', 'w', encoding='utf-8', newline='') as f:
            # no csv writer: it escapes a backslash or a quote, `rows` does not take that back, and each save doubled them (5.4 GB, 2026-12-28)
            f.writelines('\t'.join(re.sub(r'[\t\r\n]+', ' ', r[c] or '') for c in COLS) + '\n' for r in [dict(zip(COLS, COLS)), *have, *add_])
        os.replace(out + '.tmp', out)
    print(f'{len(add_)} added, {len(have) + len(add_)} in {out}')


def hand_row(root, research, r):
    return page_row(root, research, os.path.join(research, r['file']), r['address'], ids_of(r['people']), ids_of(r['topic']), r['how'], r['date_saved'], 'hand', 'not recorded: saved by hand', True)


def names_for(path, research):
    """{id: name} from the first roster.tsv above the file: an id alone does not show that it is the wrong person's."""
    d, top = os.path.dirname(path), os.path.realpath(research)
    while d.startswith(top + os.sep):
        if os.path.exists(os.path.join(d, 'roster.tsv')): return {r['politician_id']: r['full_name'] for r in rows(os.path.join(d, 'roster.tsv'))}
        d = os.path.dirname(d)
    return {}


def add(root, research, manifest):
    new, sent = [], []
    for r in rows(manifest):
        p = os.path.realpath(r['file'])
        if not p.startswith(os.path.realpath(research) + os.sep):
            sys.exit(f'outside the research folder: {p}')
        if not ids_of(r['people']) or not re.match(r'https?://\S', r['url']) or not r['how'].strip():
            sys.exit(f'people, url and how are needed: {r["file"]}')
        try: datetime.date.fromisoformat(r['date'])
        except ValueError: sys.exit(f'date must be the day it was saved, YYYY-MM-DD: {r["file"]}')
        with open(p, 'rb') as f: body = f.read()
        if not ps.page_text(body).strip():
            sys.exit(f'no text in {p}: save the text beside a PDF or picture and add that file')
        if (names := names_for(p, research)): print(f'FOR\t{os.path.basename(p)}\t' + '; '.join(names.get(i) or f'{i} (not on the roster)' for i in ids_of(r['people'])))
        new.append(dict(zip(COLS, [r['url'].strip(), os.path.relpath(p, os.path.realpath(research)), ps.sha(body), r['topic'], ' '.join(ids_of(r['people'])), r['how'], r['date']])))
    to_hand_list(root, new)
    return deliver(root, research, [hand_row(root, research, r)[0] for r in new])


def already(research, want, topic):
    """Says which pages are on file, adds their people and topic there, and returns only the ones to fetch."""
    store = ps.open_store(); key = lambda u: ps.address_key(ps.clean_address(u))
    try:
        have = store.on_file(sorted({key(u) for u, _ in want})); more = {}
        for u, p in want:
            if key(u) in have:
                x, day, s, _ = have[key(u)]; r = more.setdefault(s + x, dict(address=x, saved_on=day, file_sha256=s, people=[], topics=[topic]))
                r['people'] = sorted({*r['people'], *(i for i in ids_of(p) if UUID.fullmatch(i))})
        if more: store.also_for(list(more.values())); from_store([r['file_sha256'] for r in more.values()])
    except ps.StoreDown as e: print(f'the store did not answer ({str(e)[:160]}): not known whether these pages are on file, so they are opened', file=sys.stderr); return want
    for u, _ in want:
        if key(u) not in have: continue
        _, day, s, f = have[key(u)]; here = os.path.join(research, f or '')
        print(f"ON FILE\t{u}\tsaved {day}\t{here if here.endswith('.txt') and os.path.exists(here) else os.path.join(CACHE, s)}", flush=True)
    return [x for x in want if key(x[0]) not in have]


def network_was_down(F, silent):
    """Many addresses gave no answer: was it this computer's network, or the sites? Down when the control address is silent, or when a site that was silent answers now (a short drop)."""
    hosts = list(dict.fromkeys(f'{(p := urlsplit(u)).scheme}://{p.netloc}/robots.txt' for u in silent)); some = hosts[::max(1, len(hosts) // 40)]
    ok = lambda u: ps.robots_groups(*(lambda c, b, _: (c, b.decode('utf-8', 'replace')))(*F.get(u))) is not None
    if not ok(os.environ.get('SAVED_PAGES_CONTROL', 'https://example.com/')): return True
    with ThreadPoolExecutor(8) as ex: back = sum(ex.map(ok, some))
    return back * 4 >= len(some)   # one or two that come back are slow sites, not a drop


def save(root, research, a, fetcher=None):
    """Fetch, keep, send. One line a page: SAVED, or why not. `fetcher`: for a command that has read the page already (council/ask.py)."""
    want = [(u, a.people or '') for u in a.url or []]
    if a.urls:
        with open(a.urls, encoding='utf-8') as f: want += [((x := l.rstrip('\n').split('\t'))[0].strip(), x[1] if len(x) > 1 else a.people or '') for l in f if l.strip()]
    if not a.topic: sys.exit('--topic is needed')
    for u, p in want:
        if not re.match(r'https?://\S', u): sys.exit(f'not an address: {u!r}')
        if not a.nobody and not [x for x in ids_of(p) if UUID.fullmatch(x)]: sys.exit(f'name the people the page is saved for (--people), or --nobody: {u}')
    one_each = {}   # an address listed for two people is one page: two fetches at once overwrite each other
    for u, p in want: one_each.setdefault(u, []).extend(ids_of(p))
    want = [(u, ' '.join(dict.fromkeys(p))) for u, p in one_each.items()]
    if not a.again: want = already(research, want, a.topic)
    if not want: return deliver(root, research, []) if waiting(root) else 0
    today = datetime.date.today().isoformat()
    d = os.path.realpath(a.dir or os.path.join(research, 'saved-pages', a.topic))
    if not d.startswith(os.path.realpath(research) + os.sep): sys.exit(f'--dir must be inside the research folder: {d}')
    os.makedirs(d, exist_ok=True); F = fetcher or ps.Fetcher(); out, hand = [], []; dead = []

    def one(x):
        u, p = x; robots, code, body, final = F.page(ps.clean_address(u))
        if body is None: return f'NOT OPENED\t{u}\t{robots}', None, None
        if code == '000': return f'NO ANSWER\t{u}', None, None
        k = ps.file_type(body); name = os.path.join(d, hashlib.sha256(u.encode()).hexdigest()[:16] + '.' + today)
        t = ps.page_text(body); state = ps.state_of(code, t); ext = {'pdf': '.pdf', 'text': '.raw', 'json': '.raw', 'xml': '.raw', 'other': '.raw'}.get(k, '.html')
        with open(name + ext, 'wb') as f: f.write(body)
        with open(name + '.txt', 'w', encoding='utf-8') as f: f.write(f'Address: {u}\nOpened: {today} by saved_pages.py; ended on {final}; HTTP {code}\n\n' + re.sub(r'\n\s*\n+', '\n', ps.safe(t)))
        how = f'fetched by saved_pages.py, robots file {robots}'; ids = ids_of(p)
        row = page_row(root, research, name + '.txt', u, ids, [a.topic], how, today, 'command', robots, state in ('text', 'thin'), state, final if final != u else None, ps.text_key(t))[0]
        h = dict(zip(COLS, [u, row['local_file'], row['file_sha256'], a.topic, ' '.join(ids), how, today])) if state == 'text' and ids else None
        if marks_lost(t): print(f'🔴 MARKS NOT IN THE TEXT\t{u}\tthe answers are marked on the page itself: look at the original', file=sys.stderr, flush=True)
        return f'{"SAVED" if state == "text" else "UNREAD (short)" if state == "thin" else state.upper()}\t{u}\t{len(t.strip())} characters\t{name}.txt', row, h
    with ThreadPoolExecutor(8) as ex:
        for said, row, h in ex.map(one, mixed_sites(want)):
            print(said, flush=True); out += [row] if row else []; hand += [h] if h else []
            if said.startswith('NO ANSWER') or '\tnot readable' in said: dead.append(said.split('\t')[1])
    if hand: to_hand_list(root, hand)
    done = deliver(root, research, out) if out or waiting(root) else 0
    if len(dead) >= 20 and len(dead) * 2 > len(want) and network_was_down(ps.Fetcher(), dead):
        print(f'NOT A RESULT: {len(dead)} of {len(want)} addresses gave no answer, and the network was down. Ask for them again; nobody here may be called "nothing found".', file=sys.stderr); return 3
    return done


def scan_ok(r):
    """May a page of the scanned list be read as a source? VOTE411 never, by its terms of use."""
    return r['robots'].startswith('allowed') and 'vote411' not in r['address'].lower()


def scan_row(root, research, r):
    return page_row(root, research, os.path.join(research, r['file']), r['address'], ids_of(r['people']), ids_of(r['topic']), 'saved by a script of ' + (r.get('run') or r['topic'])[:300],
                    r['date_saved'], 'scan', r['robots'], scan_ok(r), r['state'], None, r['hash'])


def list_job(j):
    kind, root, research, r = j
    try: return (hand_row if kind == 'hand' else scan_row)(root, research, r)
    except OSError as e: return f"file gone: {r['file']} ({e.__class__.__name__})"
    except ps.Refused as e: return str(e)


def missing_lines(root, held):
    """Lines of the two lists that the store does not have, or has without some of their people: [('hand' or 'scan', line)]."""
    have = {}
    for h in held:
        for k in ((h[0], h[1]), (h[5], h[2]), (h[5], h[4])): have.setdefault(k, set()).update(h[7])
    def lacks(k, r):   # by its text or bytes; a file over the store's limit is known by its place on this computer
        k = k if k in have else (ps.clean_address(r['address']), r['file'])
        return k not in have or {p for p in ids_of(r['people']) if UUID.fullmatch(p)} - have[k]
    return ([('hand', r) for r in rows(os.path.join(root, 'hand-pages.tsv')) if lacks((ps.clean_address(r['address']), r['hash']), r)]
            + [('scan', r) for r in rows(os.path.join(root, 'pages.tsv')) if lacks((ps.address_key(r['address']), r['hash']), r)])


def send_apart(store, items):
    """(new rows, [what was refused and why]). A batch the store refuses is halved until the refused page stands alone; the others still go."""
    big = [x for x in items if any(len(b) > ps.MAX_FILE for _, b in x[2].values())]   # a text copy can be over the limit too: never send 50 MB to hear "no"
    if big:
        n, no = send_apart(store, [x for x in items if not any(x is y for y in big)])
        return n, no + [f"{x[0]['address']} ({x[0].get('local_file')}): over the limit of the store, also as text" for x in big]
    if not items: return 0, []
    try: return ps.send(store, items), []
    except ps.Refused as e:
        if len(items) == 1: return 0, [f"{items[0][0]['address']} ({items[0][0].get('local_file')}): {e}"]
        h = len(items) // 2; a, b = send_apart(store, items[:h]), send_apart(store, items[h:])
        return a[0] + b[0], a[1] + b[1]


def sync(root, research, a):
    left = deliver(root, research, []) if waiting(root) else 0
    if waiting(root) and not (left and a.lists): return 1   # a refused page waits for its own topic and must not hold back the lists; a store that is down stops here
    if not a.lists: print('nothing waits'); return 0
    gate = open(os.path.join(root, '.sync-lists'), 'w')   # on 2026-12-27 two sessions sent the same 40,000 lines side by side
    try: fcntl.flock(gate, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError: print('another session is comparing the lists now: waiting for it, then sending what is left', flush=True); fcntl.flock(gate, fcntl.LOCK_EX)
    store = ps.open_store(); todo = missing_lines(root, store.held())
    todo = todo[:a.limit] if a.limit else todo
    print(f'{len(todo)} list lines are not in the store', flush=True); new, bad = 0, []
    with multiprocessing.get_context('spawn').Pool(6) as pool:
        for i in range(0, len(todo), 400):
            items = []
            for x in pool.imap(list_job, [(k, root, research, r) for k, r in todo[i:i + 400]], 10): bad.append(x) if isinstance(x, str) else items.append(x)
            n, no = send_apart(store, items); new += n; bad += no
            print(f'{min(i + 400, len(todo))}/{len(todo)} read, {new} new in the store, {len(bad)} could not go', flush=True)
    for x in bad[:20]: print('NOT SENT', x)
    return 1 if bad or left else 0


def verify(a):
    store = ps.open_store(); todo = store.unverified(); wrong = []; n = 0

    def one(x):
        try: return x[0], ps.sha(store.read(x[0], x[1])) == x[0]
        except ps.Refused: return x[0], False
    with ThreadPoolExecutor(24) as ex:
        for i in range(0, len(todo), 2000):
            got = list(ex.map(one, todo[i:i + 2000])); good = [s for s, ok in got if ok]; wrong += [s for s, ok in got if not ok]; n += len(good)
            if good: store.verified(good)
            print(f'{i + len(got)}/{len(todo)} read back, {n} match, {len(wrong)} do not', flush=True)
    for s in wrong[:20]: print('DOES NOT MATCH', s)
    if not todo: print('every file was read back before')
    return 1 if wrong else 0


def copy_of(a):
    """The newest usable copy of an address, on which --quote stands. Prints path and sha256, or exits 1."""
    store = ps.open_store(); key = ps.address_key(a.url[0]); flat = lambda t: re.sub(r'\W+', ' ', t.lower()).strip()
    hits = sorted((h for h in store.copies(key) if h[8]), key=lambda h: h[6], reverse=True)
    for h in hits:
        if not a.quote or flat(a.quote) in flat(store.texts([h[2]])[h[2]] or ''): print(json.dumps({'path': f'saved-pages/{h[2]}', 'sha256': h[2]})); return 0
    print('no copy' if not hits else 'the words are on none of our copies', file=sys.stderr); return 1


SEARCH_ORIGINAL = re.compile(r'orig-[0-9a-f]{24}\.html$')   # <unit>/html/orig-<hash of the address>.html, kept by a topic's search for the links on the page
QUIET = 24 * 3600


def search_originals(research):
    """(path, None or why it stays) of the page originals that topics' searches keep outside saved-pages/. The scripts fetch a missing one from the
    store before they read it (need_links), but not in the middle of a run: a unit where any file changed in the last 24 hours is left alone."""
    for d, ds, fs in os.walk(os.path.realpath(research)):
        ds[:] = [x for x in ds if x not in ('saved-pages', 'legiscan-cache', 'bill-history', 'node_modules') and not x.startswith('.')]
        mine = [f for f in fs if SEARCH_ORIGINAL.match(f)] if os.path.basename(d) == 'html' else []
        if not mine: continue
        newest = 0
        for u, _, names in os.walk(os.path.dirname(d)):
            for x in names:
                try: newest = max(newest, os.lstat(os.path.join(u, x)).st_mtime)
                except FileNotFoundError: newest = time.time()   # it went away while we looked: somebody works here
        busy = 'a search worked here in the last 24 hours' if time.time() - newest < QUIET else None
        for f in mine: p = os.path.join(d, f); yield p, 'a link' if os.path.islink(p) else busy


def tidy(root, research, a):
    """Delete originals that the store holds and gave back whole. Anything else stays, and is counted by its reason."""
    top = os.path.join(os.path.realpath(research), 'saved-pages'); store = ps.open_store(); todo, stay = [], {}
    def stays(p, why): n = stay.setdefault(why, [0, 0, p]); n[0] += 1; n[1] += os.lstat(p).st_size
    wait = {os.path.splitext(r['local_file'])[0] for r in waiting(root)}; young = time.time() - a.hours * 3600
    for d, ds, fs in os.walk(top):
        names = set(fs)
        for f in fs:
            p = os.path.join(d, f); s, e = os.path.splitext(p)
            if e.lower() not in ORIGINAL: continue
            if os.path.islink(p): stays(p, 'a link')
            elif os.path.basename(s) + '.txt' not in names: stays(p, 'no text beside it')
            elif os.path.relpath(s, os.path.realpath(research)) in wait: stays(p, 'waits for the store')
            elif os.lstat(p).st_mtime > young: stays(p, f'saved in the last {a.hours:g} hours')
            else: todo.append(p)
    search = set()
    for p, why in search_originals(research):
        if why: stays(p, why)
        else: search.add(p); todo.append(p)
    def shas(p):
        out = []
        for x in (p,) if p in search else (p, os.path.splitext(p)[0] + '.txt'):   # a search original has no text of the same name; its own bytes are the proof
            with open(x, 'rb') as f: out.append(hashlib.file_digest(f, 'sha256').hexdigest())
        return out
    unread = {s for s, _ in store.unverified()}; n = size = 0
    with ThreadPoolExecutor(6) as ex:
        for i in range(0, len(todo), 1000):
            part = todo[i:i + 1000]; got = list(ex.map(shas, part)); known = store.known_files(sorted({s for g in got for s in g}))
            for p, g in zip(part, got):
                if not os.path.getsize(p) or not set(g) <= known: stays(p, 'not in the store')
                elif set(g) & unread: stays(p, 'not read back yet: run `verify`')
                else:
                    n += 1; size += os.path.getsize(p)
                    if a.go: os.remove(p)
    print(f"{'deleted' if a.go else 'would delete'} {n} originals ({size / 1e9:.2f} GB); every .txt stays" + ('' if a.go else '; --go deletes them'))
    for why, (k, b, p) in sorted(stay.items()): print(f'STAYS\t{k} ({b / 1e9:.2f} GB)\t{why}\t{os.path.relpath(p, top)}')
    return 0


def clean(root, research, a):
    """`verify`, then `tidy`, as one command that several topic runners may start: only one works at a time on this Mac, the others leave at once."""
    with open(os.path.join(root, 'clean.lock'), 'w') as f:
        try: fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError: print('a cleanup is already running: nothing to do'); return 0
        wrong = verify(a)   # a file that did not come back whole stays unread, so tidy leaves its original here
        return tidy(root, research, a) or wrong


def original(a):
    """Bring back the page as it came: the newest copy that has an original, on whose text --quote stands."""
    store = ps.open_store(); flat = lambda t: re.sub(r'\W+', ' ', t.lower()).strip()
    for h in sorted((h for h in store.copies(ps.address_key(a.url[0])) if h[3]), key=lambda h: h[6], reverse=True):
        if a.quote and flat(a.quote) not in flat(store.texts([h[2]])[h[2]] or ''): continue
        for kind in ps.EXT:
            try: b = store.read(h[3], kind)
            except (ps.Refused, OSError): continue
            if ps.sha(b) != h[3]: print(f'the store gave other bytes than were saved: {h[3]}', file=sys.stderr); return 1
            with open(a.out, 'xb') as f: f.write(b)
            print(f'{a.out}\t{kind}\tsaved {h[6]}\tsha256 {h[3]}'); return 0
    print('the store has no original for this address' + (' with these words' if a.quote else ''), file=sys.stderr); return 1


# ---------------------------------------------------------------- finding

def scan(job):
    path, words, ctx = job
    try:
        lines = [x.strip() for x in text_of(path).split('\n') if x.strip()]
    except OSError:
        return None
    hits = [i for i, x in enumerate(lines) if re.search(words, x, re.I)]
    top = ' / '.join(x for x in lines[:8] if not x.startswith(('Address:', 'Opened:')))[:200]
    return [(' / '.join(lines[max(0, i - ctx):i + ctx + 1])[:600], top) for i in hits[:5]]


def from_store(shas):
    """Texts that are not on this computer: read once from the store, then kept in a cache."""
    os.makedirs(CACHE, exist_ok=True); need = [s for s in shas if not os.path.exists(os.path.join(CACHE, s))]
    for i in range(0, len(need), 300):
        for s, t in ps.open_store().texts(need[i:i + 300]).items():
            with open(os.path.join(CACHE, s + '.tmp'), 'w', encoding='utf-8') as f: f.write(t or '')
            os.replace(os.path.join(CACHE, s + '.tmp'), os.path.join(CACHE, s))


def body_length(path):
    """Characters of the page itself, without the two lines our own tools write above it. 0 when the file is gone."""
    try: return len('\n'.join(l for l in text_of(path).split('\n') if not l.startswith(('Address:', 'Opened:'))).strip())
    except (OSError, ValueError, ps.Refused): return 0


MOVED = re.compile(r'https?://(?:www\.)?votesmart\.org/', re.I)   # its old addresses answer 404; the pages stand on justfacts.votesmart.org, which bars us


def short_pages(root, research):
    """{address key: dict(url, people, why, date)}: pages of the two lists that no copy, under any spelling of the address, let anybody
    read. A page that is gone (404) is not one of them: there is nothing left to open. A page that only MOVED to a closed address is."""
    read, bad = set(), {}
    def short(r, why, date):
        g = bad.setdefault(ps.address_key(r['address']), dict(url=r['address'], people=set(), why=why, date=date)); g['people'] |= set(ids_of(r['people']))
    for r in rows(os.path.join(root, 'pages.tsv')):
        if r['state'] == 'text': read.add(ps.address_key(r['address']))
        elif r['state'] == 'gone' and MOVED.match(r['address']): short(r, 'moved to justfacts.votesmart.org, which bars us: a person has to open it', r.get('date_saved') or '')
        elif r['state'] != 'gone': short(r, f"saved with only {r.get('chars') or 0} characters ({r['state']}; robots file: {r['robots']})", r.get('date_saved') or '')
    for r in rows(os.path.join(root, 'hand-pages.tsv')):
        n = body_length(os.path.join(research, r['file']))
        if n >= ps.SHORT or not os.path.exists(os.path.join(research, r['file'])): read.add(ps.address_key(r['address']))   # a file gone from here stands in the store
        else: short(r, f'saved with only {n} characters', r['date_saved'])
    return {k: g for k, g in bad.items() if k not in read}


def find(root, research, words, people, ctx, out):
    todo, nobody, where = [], [], {}
    for r in rows(os.path.join(root, 'hand-pages.tsv')):
        todo += [(p, r['address'], r['file'], r['how']) for p in ids_of(r['people']) if p in people]
    for r in rows(os.path.join(root, 'pages.tsv')):
        if r['best'] == 'yes' and r['state'] == 'text' and scan_ok(r):
            todo += [(p, r['address'], r['file'], r['topic']) for p in ids_of(r['people']) if p in people]
            if not ids_of(r['people']):
                nobody.append(('', r['address'], r['file'], r['topic']))
    try:
        store = ps.open_store(); got_ = store.pages_for({p for p in people if UUID.fullmatch(p) or not isinstance(store, ps.LiveStore)}); none = store.nobody()
        # A list line whose file is gone from this computer must not hide the copy in the store.
        away = {f for f in {t[2] for t in todo + nobody} if not os.path.exists(os.path.join(research, f))}
        seen = {(t[0], ps.address_key(t[1])) for t in todo if t[2] not in away}; seen0 = {ps.address_key(t[1]) for t in nobody if t[2] not in away}; missing = []
        for r in got_ + none:
            f = r['local_file'] if r['local_file'] and os.path.exists(os.path.join(research, r['local_file'])) else 'store:' + r['file_sha256']
            new = [(p, r['address'], f, r['how'] if r['list'] == 'hand' else ','.join(r['topics'])) for p in r['people'] if p in people and (p, ps.address_key(r['address'])) not in seen]
            todo += new
            if not r['people'] and ps.address_key(r['address']) not in seen0: new = [('', r['address'], f, ','.join(r['topics']))]; nobody += new
            if new and f.startswith('store:'): missing.append(r['file_sha256'])
        from_store(sorted(set(missing)))
        came = {(t[0], ps.address_key(t[1])) for t in todo if t[2] not in away}; came0 = {ps.address_key(t[1]) for t in nobody if t[2] not in away}
        todo = [t for t in todo if t[2] not in away or (t[0], ps.address_key(t[1])) not in came]
        nobody = [t for t in nobody if t[2] not in away or ps.address_key(t[1]) not in came0]
    except ps.StoreDown as e:
        print(f'🔴 the store did not answer ({str(e)[:120]}): only the pages listed on this computer were searched', file=sys.stderr)
    place = lambda f: os.path.join(CACHE, f[6:]) if f.startswith('store:') else os.path.join(research, f)
    files = sorted({t[2] for t in todo + nobody})
    with multiprocessing.Pool() as pool:
        got = dict(zip(files, pool.map(scan, [(place(f), words, ctx) for f in files], 50)))
    gone = [f for f in files if got[f] is None]
    lines, apart = ([(p, a, f, s, *h) for p, a, f, s in dict.fromkeys(t) for h in (got[f] or [])] for t in (todo, nobody))
    for name, found in ((out, lines), (out and out + '.nobody.tsv', apart)):
        if found is apart and not out:
            continue
        with (open(name, 'w', encoding='utf-8') if name else os.fdopen(os.dup(1), 'w', encoding='utf-8')) as dest:
            print('politician_id\taddress\tfile\tsaved_for\twords\tpage_starts', file=dest)
            for x in found:
                print('\t'.join(' '.join(re.split(r'[\t\r\n\v\f\x85\u2028\u2029]', y)) for y in x), file=dest)   # a bare line break in a page would cut the row in two
    hit = {ps.address_key(x[1]) for x in lines}; have = {ps.address_key(t[1]) for t in todo if t[2].startswith('store:')}
    unread = [(p, g['url'], g['why'], g['date']) for k, g in sorted(short_pages(root, research).items()) if k not in hit | have for p in sorted(g['people'] & set(people))]
    if out:
        with open(out + '.unread.tsv', 'w', encoding='utf-8') as f: f.writelines('\t'.join(x) + '\n' for x in [('politician_id', 'address', 'why', 'date'), *unread])
    blind = [x for x in dict.fromkeys((x[0], x[1], x[2]) for x in lines) if marks_lost(text_of(place(x[2])))]
    if out:
        with open(out + '.marks.tsv', 'w', encoding='utf-8') as f: f.writelines('\t'.join(x) + '\n' for x in [('politician_id', 'address', 'file'), *blind])
    if blind:
        print(f'🔴 {len({x[1] for x in blind})} pages print YES / NO without the answer: the mark is on the original page only. Look at the page before anybody is called "no answer"'
              + (f'; see {out}.marks.tsv' if out else '; --out lists them'), file=sys.stderr)
    if unread:
        print(f'🔴 {len({x[1] for x in unread})} pages were NEVER READ (under {ps.SHORT} characters came), about {len({x[0] for x in unread})} of these people: '
              f'no hit there is not "nothing found"' + (f'; see {out}.unread.tsv' if out else '; --out lists them'), file=sys.stderr)
    far = len({x[2] for x in lines if x[2].startswith('store:')})
    if far:
        print(f'🔴 {far} pages with hits are not files here (`store:` in the file column): a script of your own reads them with saved_pages.text_of(os.path.join(saved_pages.CACHE, name[6:])), or it skips them', file=sys.stderr)
    print(f'{len(people)} people asked, {len({t[0] for t in todo})} have saved pages, {len({t[2] for t in todo})} pages read, '
          f'{len({x[0] for x in lines})} people with the words, {len(gone)} files gone; '
          f'{len({x[1] for x in apart})} pages with the words name nobody' + (f', see {out}.nobody.tsv' if out else ''), file=sys.stderr)


def check(root, research, a):
    import page_scan
    return page_scan.check(root, research, a.topic, waiting(root), missing_lines, ps.open_store(), STORE_SINCE)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('cmd', choices=['add', 'find', 'save', 'sync', 'check', 'verify', 'copy-of', 'link', 'tidy', 'clean', 'original'])
    ap.add_argument('--research', default=os.environ.get('EV_RESEARCH') or os.path.expanduser('~/Documents/GitHub/.planning/research'))
    ap.add_argument('--root', help='default: <research>/person-pages')
    for o in ('--manifest', '--words', '--people', '--person', '--out', '--urls', '--topic', '--dir', '--quote'):
        ap.add_argument(o)
    ap.add_argument('--url', action='append')
    ap.add_argument('--nobody', action='store_true')
    ap.add_argument('--lists', action='store_true')
    ap.add_argument('--again', action='store_true', help='save: open the page even when we have a copy (it may have changed)')
    ap.add_argument('--write', action='store_true')
    ap.add_argument('--findings', default=os.path.join(HERE, '..', '..', 'data', 'source-store', 'findings'))
    ap.add_argument('--go', action='store_true', help='tidy, clean: delete, not only say')
    ap.add_argument('--hours', type=float, default=24, help='tidy, clean: leave originals younger than this')
    ap.add_argument('--limit', type=int)
    ap.add_argument('--context', type=int, default=1)
    a = ap.parse_args()
    root = a.root or os.path.join(a.research, 'person-pages')
    os.makedirs(root, exist_ok=True)
    try:
        if a.cmd == 'add' or a.cmd == 'save' and a.manifest:
            if not a.manifest:
                ap.error('add needs --manifest')
            return add(root, a.research, a.manifest)
        if a.cmd == 'save':
            if not a.url and not a.urls: ap.error('save needs --url, --urls or --manifest')
            return save(root, a.research, a)
        if a.cmd == 'sync': return sync(root, a.research, a)
        if a.cmd == 'verify': return verify(a)
        if a.cmd == 'tidy': return tidy(root, a.research, a)
        if a.cmd == 'clean': return clean(root, a.research, a)
        if a.cmd == 'original':
            if not a.url or not a.out: ap.error('original needs --url and --out')
            return original(a)
        if a.cmd == 'check':
            if not a.topic: ap.error('check needs --topic')
            return check(root, a.research, a)
        if a.cmd == 'link':
            import link_copies
            ids = {x.split('\t')[0].strip() for x in open(a.people, encoding='utf-8')} if a.people else None
            return link_copies.link(a.research, a.findings, ps.open_store(), ids, a.write, a.out)
        if a.cmd == 'copy-of':
            if not a.url: ap.error('copy-of needs --url')
            return copy_of(a)
    except ps.StoreDown as e:
        print(f'the store did not answer: {e}', file=sys.stderr); return 1
    if not a.words or not (a.people or a.person):
        ap.error('find needs --words and --people or --person')
    ids = {a.person} if a.person else {x.split('\t')[0].strip() for x in open(a.people, encoding='utf-8') if x.strip()}
    find(root, a.research, a.words, ids, a.context, a.out)


if __name__ == '__main__':
    sys.exit(main())
